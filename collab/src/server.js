
/* eslint-disable no-console */
require('dotenv').config();

const http = require('http');
const { randomUUID } = require('crypto');
const jwt = require('jsonwebtoken');
const jwksClient = require('jwks-rsa');
const { WebSocketServer } = require('ws');
const Redis = require('ioredis');
const { setupWSConnection, docs: yjsDocs } = require('y-websocket/bin/utils');
const pg = require('pg');
const Y = require('yjs');
const { Buffer } = require('buffer');
const HOST = process.env.CANVAS_COLLAB_HOST || '127.0.0.1';
const PORT = Number(process.env.CANVAS_COLLAB_PORT || 8002);
const JWT_ALGORITHMS = (process.env.CANVAS_COLLAB_JWT_ALGORITHMS || 'RS256')
  .split(',')
  .map((s) => s.trim())
  .filter(Boolean);

const KEYCLOAK_URL = process.env.KEYCLOAK_URL || '';
const KEYCLOAK_REALM = process.env.KEYCLOAK_REALM || '';
const KEYCLOAK_CLIENT_ID = process.env.KEYCLOAK_CLIENT_ID || '';
const KEYCLOAK_CLIENT_AUDIENCE = process.env.KEYCLOAK_CLIENT_AUDIENCE || '';
const KEYCLOAK_VERIFY_SSL = true;

const REDIS_URL = process.env.CANVAS_COLLAB_REDIS_URL || 'redis://localhost:6379';
const REDIS_CHANNEL_PREFIX = process.env.CANVAS_COLLAB_REDIS_PREFIX || 'canvas:collab';
const REDIS_ROOM_STATE_TTL = Number(process.env.CANVAS_COLLAB_REDIS_TTL || 3600); // 1 hour
const INSTANCE_ID = process.env.CANVAS_COLLAB_INSTANCE_ID || randomUUID();
const HEARTBEAT_MS = Number(process.env.CANVAS_COLLAB_HEARTBEAT_MS || 30000);
const ENVIRONMENT_URL = process.env.ENVIRONMENT_URL || 'http://host.docker.internal:8000';
const BFF_SESSION_COOKIE_NAME = 'canvas_bff_session';
const BACKEND_ROOT_PATH = '/riai/canvas-backend';
const NORMALIZED_ENVIRONMENT_URL = ENVIRONMENT_URL.replace(/\/$/, '');
const BACKEND_BASE_URL = NORMALIZED_ENVIRONMENT_URL.endsWith(BACKEND_ROOT_PATH)
  ? NORMALIZED_ENVIRONMENT_URL
  : `${NORMALIZED_ENVIRONMENT_URL}${BACKEND_ROOT_PATH}`;
const AUTHZ_URL_TEMPLATE = `${BACKEND_BASE_URL}/v1/visualization/{step_id}/can-edit`;
const AUTH_TOKEN_URL = `${BACKEND_BASE_URL}/v1/auth/token`;
const AUTOSAVE_DEBOUNCE_MS = Number(process.env.CANVAS_COLLAB_AUTOSAVE_MS || 5000);
const ROOM_IDLE_TIMEOUT_MS = Number(process.env.CANVAS_COLLAB_IDLE_TIMEOUT_MS || 900000);

// PostgreSQL connection
const DB_HOST = process.env.DB_HOST || 'localhost';
const DB_PORT = Number(process.env.DB_PORT || 5432);
const DB_NAME = process.env.DB_NAME || 'canvas_db';
const DB_USER = process.env.DB_USER || 'admin';
const DB_PASSWORD = process.env.DB_PASSWORD || '';
const DB_SSLMODE = String(process.env.DB_SSLMODE || 'disable').toLowerCase();

const REDIS_BATCH_MS = 50;
const REDIS_BATCH_MAX = 64;
const REDIS_MAX_PENDING_FRAMES = 1024;
const Y_TEXT_KEY = 'content';
const LEGACY_Y_TEXT_KEY = 'shared';

if (!KEYCLOAK_URL || !KEYCLOAK_REALM) {
  throw new Error(
    'Missing Keycloak configuration for collab auth. Set KEYCLOAK_URL and KEYCLOAK_REALM.'
  );
}

const KEYCLOAK_ISSUER = `${KEYCLOAK_URL.replace(/\/$/, '')}/realms/${KEYCLOAK_REALM}`;
const KEYCLOAK_JWKS_URI = `${KEYCLOAK_ISSUER}/protocol/openid-connect/certs`;

const keycloakJwks = jwksClient({
  jwksUri: KEYCLOAK_JWKS_URI,
  cache: true,
  cacheMaxEntries: 10,
  cacheMaxAge: 10 * 60 * 1000,
  timeout: 10000,
  strictSsl: KEYCLOAK_VERIFY_SSL,
});

// PostgreSQL pool
const pgPool = new pg.Pool({
  host: DB_HOST,
  port: DB_PORT,
  database: DB_NAME,
  user: DB_USER,
  password: DB_PASSWORD,
  ssl:
    DB_SSLMODE === 'disable'
      ? false
      : {
          rejectUnauthorized: DB_SSLMODE === 'verify-full' || DB_SSLMODE === 'verify-ca',
        },
  max: 10,
  idleTimeoutMillis: 30000,
  connectionTimeoutMillis: 2000,
});

pgPool.on('error', (err) => {
  console.error('[collab] PostgreSQL pool error:', err);
});

const redisPub = new Redis(REDIS_URL);
const redisSub = new Redis(REDIS_URL);
const roomConnections = new Map();
const subscribedRooms = new Set();
const roomPublishQueues = new Map();
const roomState = new Map(); // room state with last activity tracking
const autosaveTimers = new Map(); // autosave debounce timers per room
const roomIdleTimers = new Map(); // idle detection timers

function roomChannel(roomName) {
  return `${REDIS_CHANNEL_PREFIX}:room:${roomName}`;
}

function roomStateKey(roomName) {
  return `${REDIS_CHANNEL_PREFIX}:state:${roomName}`;
}

function roomPresenceKey(roomName) {
  return `${REDIS_CHANNEL_PREFIX}:presence:${roomName}`;
}

function getRoomConnectionSet(roomName) {
  if (!roomConnections.has(roomName)) {
    roomConnections.set(roomName, new Set());
  }
  return roomConnections.get(roomName);
}

function removeRoomConnection(roomName, conn) {
  const set = roomConnections.get(roomName);
  if (!set) {
    return;
  }
  set.delete(conn);
  if (set.size === 0) {
    roomConnections.delete(roomName);
  }
}

async function ensureRoomSubscription(roomName) {
  if (subscribedRooms.has(roomName)) {
    return;
  }
  await redisSub.subscribe(roomChannel(roomName));
  subscribedRooms.add(roomName);
}

async function maybeUnsubscribeRoom(roomName) {
  const set = roomConnections.get(roomName);
  if (set && set.size > 0) {
    return;
  }
  if (!subscribedRooms.has(roomName)) {
    return;
  }
  await redisSub.unsubscribe(roomChannel(roomName));
  subscribedRooms.delete(roomName);
}

function broadcastRedisFrame(roomName, encodedPayload, senderConnId) {
  const conns = roomConnections.get(roomName);
  if (!conns || conns.size === 0) {
    return;
  }

  const frame = Buffer.from(encodedPayload, 'base64');
  for (const conn of conns) {
    if (conn.readyState !== conn.OPEN) {
      continue;
    }
    if (senderConnId && conn.collabConnId === senderConnId) {
      continue;
    }
    conn.send(frame, { binary: true });
  }
}

function broadcastRedisBatch(roomName, frames) {
  if (!Array.isArray(frames) || frames.length === 0) {
    return;
  }
  for (const frame of frames) {
    if (!frame || typeof frame.payload !== 'string') {
      continue;
    }
    broadcastRedisFrame(roomName, frame.payload, frame.senderConnId || null);
  }
}

function broadcastTextMessage(roomName, messageObj, senderConnId) {
  const conns = roomConnections.get(roomName);
  if (!conns || conns.size === 0) {
    return;
  }

  const payload = JSON.stringify(messageObj);
  for (const conn of conns) {
    if (conn.readyState !== conn.OPEN) {
      continue;
    }
    if (senderConnId && conn.collabConnId === senderConnId) {
      continue;
    }
    try {
      conn.send(payload);
    } catch (_err) {
      // Ignore socket send errors
    }
  }
}

function normalizeDocTextKey(yDoc) {
  const canonicalText = yDoc.getText(Y_TEXT_KEY);
  const legacyText = yDoc.getText(LEGACY_Y_TEXT_KEY);

  if (canonicalText.length === 0 && legacyText.length > 0) {
    canonicalText.insert(0, legacyText.toString());
    legacyText.delete(0, legacyText.length);
    return true;
  }

  return false;
}

function previewContent(value, limit = 160) {
  if (typeof value !== 'string') {
    return '';
  }

  const normalized = value.replace(/\s+/g, ' ').trim();
  if (normalized.length <= limit) {
    return normalized;
  }

  return `${normalized.slice(0, limit)}…`;
}

function attachRoomDocLogging(roomName) {
  const state = roomState.get(roomName);
  const yDoc = yjsDocs.get(roomName);
  if (!state || !yDoc || state.yjsLoggingAttached) {
    return;
  }

  const yText = yDoc.getText(Y_TEXT_KEY);
  state.lastLoggedContent = yText.toString();
  state.yjsLoggingAttached = true;

  yText.observe((event, transaction) => {
    const previousContent = typeof state.lastLoggedContent === 'string' ? state.lastLoggedContent : '';
    const nextContent = yText.toString();
    state.lastLoggedContent = nextContent;

    const delta = Array.isArray(event.delta) ? event.delta : [];
    const changed = previousContent !== nextContent;
    if (!changed && delta.length === 0) {
      return;
    }

    console.log(
      '[collab:yjs-change]',
      JSON.stringify({
        room: roomName,
        version: state.version,
        local: Boolean(transaction?.local),
        delta,
        previousLength: previousContent.length,
        nextLength: nextContent.length,
        previousPreview: previewContent(previousContent),
        nextPreview: previewContent(nextContent),
        ts: Date.now(),
      })
    );
  });
}

function markRoomActivity(roomName) {
  const state = roomState.get(roomName);
  if (!state) {
    return;
  }

  state.lastActivityAt = Date.now();
  redisPub.expire(roomStateKey(roomName), REDIS_ROOM_STATE_TTL).catch(() => undefined);
  redisPub.expire(roomPresenceKey(roomName), REDIS_ROOM_STATE_TTL).catch(() => undefined);
  scheduleIdleDetection(roomName);
}

function closeRoomConnections(roomName, code = 1001, reason = 'Room idle timeout') {
  const conns = roomConnections.get(roomName);
  if (!conns || conns.size === 0) {
    return;
  }

  for (const conn of Array.from(conns)) {
    try {
      conn.close(code, reason);
    } catch (_err) {
      try {
        conn.terminate();
      } catch (_terminateErr) {
        // ignore terminate errors
      }
    }
  }
}

async function flushRoomQueue(roomName) {
  const queue = roomPublishQueues.get(roomName);
  if (!queue) {
    return;
  }

  if (queue.timer) {
    clearTimeout(queue.timer);
    queue.timer = null;
  }

  if (queue.flushing || queue.frames.length === 0) {
    return;
  }

  queue.flushing = true;
  const frames = queue.frames.splice(0, queue.frames.length);
  try {
    await redisPub.publish(
      roomChannel(roomName),
      JSON.stringify({
        type: 'yjs.frame.batch',
        room: roomName,
        instanceId: INSTANCE_ID,
        frames,
        ts: Date.now(),
      })
    );
  } finally {
    queue.flushing = false;
    if (queue.frames.length > 0 && !queue.timer) {
      queue.timer = setTimeout(() => {
        flushRoomQueue(roomName).catch((err) => {
          console.error('[collab] Failed to flush redis batch:', err.message);
        });
      }, REDIS_BATCH_MS);
    }
  }
}

function enqueueRedisFrame(roomName, senderConnId, payload) {
  let queue = roomPublishQueues.get(roomName);
  if (!queue) {
    queue = { frames: [], timer: null, flushing: false };
    roomPublishQueues.set(roomName, queue);
  }

  if (queue.frames.length >= REDIS_MAX_PENDING_FRAMES) {
    throw new Error('Redis room queue overflow');
  }

  queue.frames.push({ senderConnId, payload });

  if (queue.frames.length >= REDIS_BATCH_MAX) {
    return flushRoomQueue(roomName);
  }

  if (!queue.timer) {
    queue.timer = setTimeout(() => {
      flushRoomQueue(roomName).catch((err) => {
        console.error('[collab] Failed to flush redis batch:', err.message);
      });
    }, REDIS_BATCH_MS);
  }

  return Promise.resolve();
}

/**
 * Prepares room metadata and optional hydration update payload.
 * The Y.Doc is created by y-websocket during setupWSConnection.
 *
 * Redis cache stores: { visualizationId, version, yjsState } where yjsState is a
 * base64-encoded Y.encodeStateAsUpdate binary blob.
 */
async function hydrateRoom(roomName, stepId) {
  // If y-websocket already has a live doc for this room (another user is active),
  // just update lastActivityAt metadata and return.
  if (yjsDocs.has(roomName)) {
    if (roomState.has(roomName)) {
      roomState.get(roomName).lastActivityAt = Date.now();
    }
    return;
  }

  let visualizationId = null;
  let version = 1;
  let pendingHydrationUpdate = null;
  let redisCachedState = null;

  let visualization = null;
  try {
    const result = await pgPool.query(
      `SELECT visualization_id, data, raw_output, version
       FROM visualization
       WHERE step_id = $1
       ORDER BY created_at DESC
       LIMIT 1`,
      [stepId]
    );
    if (result.rows.length > 0) {
      visualization = result.rows[0];
    }
  } catch (err) {
    console.error('[collab] Failed to fetch visualization from Postgres:', err.message);
  }

  // ── 1. Warm start: try Redis binary Yjs state ──────────────────────────────
  try {
    const cached = await redisPub.get(roomStateKey(roomName));
    if (cached) {
      const parsed = JSON.parse(cached);
      if (parsed && typeof parsed.yjsState === 'string') {
        redisCachedState = {
          visualizationId: parsed.visualizationId || null,
          version: Number(parsed.version || 1),
          yjsState: parsed.yjsState,
        };
      }
    }
  } catch (err) {
    console.warn('[collab] Failed to read Redis Yjs state:', err.message);
  }

  const dbVersion = visualization
    ? Number(visualization.raw_output?.version || visualization.version || 1)
    : 0;
  const redisVersion = redisCachedState ? Number(redisCachedState.version || 1) : 0;
  const dbVisualizationId = visualization?.visualization_id || null;
  const redisVisualizationId = redisCachedState?.visualizationId || null;

  // ── Choose hydration source with DB authority and safe continuity ─────────
  // Use Redis when:
  //  - DB row does not exist, or
  //  - Redis is strictly newer AND points to the same visualization row.
  // This prevents stale Redis state from overriding a new append-only DB row.
  const sameVisualizationRow = Boolean(
    dbVisualizationId &&
    redisVisualizationId &&
    redisVisualizationId === dbVisualizationId
  );
  const redisStrictlyNewerForSameRow = sameVisualizationRow && redisVersion > dbVersion;

  const shouldUseRedis = Boolean(
    redisCachedState?.yjsState &&
      (!visualization || redisStrictlyNewerForSameRow)
  );

  if (shouldUseRedis) {
    visualizationId = redisVisualizationId;
    version = redisVersion || 1;
    const tempDoc = new Y.Doc();
    Y.applyUpdate(tempDoc, Buffer.from(redisCachedState.yjsState, 'base64'));
    normalizeDocTextKey(tempDoc);
    pendingHydrationUpdate = Buffer.from(Y.encodeStateAsUpdate(tempDoc)).toString('base64');
    tempDoc.destroy();
    console.log(`[collab] Warm start from Redis: room=${roomName} version=${version}`);
  } else if (visualization) {
    visualizationId = visualization.visualization_id;
    version = dbVersion || 1;
    const persistedContent = visualization.data?.content || visualization.data?.visualization_output || '';

    console.log(
      `[collab] Cold start from Postgres: room=${roomName} viz_id=${visualization.visualization_id} version=${version}`
    );

    const snapshot = visualization.raw_output?.yjs_snapshot || visualization.raw_output?.doc_state;
    if (snapshot) {
      const tempDoc = new Y.Doc();
      Y.applyUpdate(tempDoc, Buffer.from(snapshot, 'base64'));
      normalizeDocTextKey(tempDoc);
      const snapshotContent = tempDoc.getText(Y_TEXT_KEY).toString();

      if (persistedContent && snapshotContent !== persistedContent) {
        console.warn(
          `[collab] Snapshot/content mismatch. Rebuilding from markdown: room=${roomName} viz_id=${visualization.visualization_id} version=${version}`
        );
        tempDoc.getText(Y_TEXT_KEY).delete(0, tempDoc.getText(Y_TEXT_KEY).length);
        tempDoc.getText(Y_TEXT_KEY).insert(0, persistedContent);
      }

      pendingHydrationUpdate = Buffer.from(Y.encodeStateAsUpdate(tempDoc)).toString('base64');
      tempDoc.destroy();
      console.log(`[collab] Restored Y.Doc from Yjs snapshot: room=${roomName}`);
    } else {
      if (persistedContent) {
        const tempDoc = new Y.Doc();
        tempDoc.getText(Y_TEXT_KEY).insert(0, persistedContent);
        pendingHydrationUpdate = Buffer.from(Y.encodeStateAsUpdate(tempDoc)).toString('base64');
        tempDoc.destroy();
        console.log(`[collab] Initialised Y.Doc from markdown: room=${roomName}`);
      }
    }

    // Cache binary Yjs state in Redis so subsequent warm starts are fast
    if (pendingHydrationUpdate) {
      try {
        await redisPub.setex(
          roomStateKey(roomName),
          REDIS_ROOM_STATE_TTL,
          JSON.stringify({ visualizationId, version, yjsState: pendingHydrationUpdate })
        );
      } catch (err) {
        console.warn('[collab] Failed to cache Yjs state in Redis:', err.message);
      }
    }
  }

  if (!roomState.has(roomName)) {
    roomState.set(roomName, {
      roomName,
      stepId,
      visualizationId,
      version,
      lastActivityAt: Date.now(),
      lastSaveAt: Date.now(),
      participants: new Map(),
      awareness: new Map(),
      finalizing: false,
      pendingHydrationUpdate,
    });
  }
}

/**
 * Updates participant presence (awareness)
 */
async function updateParticipantPresence(roomName, userId, data, senderConnId = null) {
  const state = roomState.get(roomName);
  if (!state) return;

  if (!state.awareness.has(userId)) {
    state.awareness.set(userId, {});
  }

  const presence = state.awareness.get(userId);
  Object.assign(presence, data, { updatedAt: Date.now() });

  const presenceKey = roomPresenceKey(roomName);
  try {
    await redisPub.hset(presenceKey, userId, JSON.stringify(presence));
    await redisPub.expire(presenceKey, REDIS_ROOM_STATE_TTL);
  } catch (err) {
    console.warn('[collab] Failed to cache presence in Redis:', err.message);
  }

  await redisPub
    .publish(
      roomChannel(roomName),
      JSON.stringify({
        type: 'awareness.update',
        room: roomName,
        userId,
        data: presence,
        instanceId: INSTANCE_ID,
        senderConnId,
        ts: Date.now(),
      })
    )
    .catch(() => undefined);

  // Broadcast presence to all participants in room
  broadcastTextMessage(
    roomName,
    {
    type: 'awareness.update',
    userId,
    data: presence,
    },
    senderConnId
  );
}

/**
 * Persists the current Y.Doc to Postgres (markdown + Yjs snapshot + version++)
 * and refreshes the Redis binary cache so warm restarts stay current.
 */
async function persistRoomState(roomName) {
  const state = roomState.get(roomName);
  if (!state) return;

  const yDoc = yjsDocs.get(roomName);
  if (!yDoc) return;

  try {
    normalizeDocTextKey(yDoc);
    const markdown = yDoc.getText(Y_TEXT_KEY).toString();
    const newVersion = state.version + 1;
    const yjsState = Buffer.from(Y.encodeStateAsUpdate(yDoc)).toString('base64');
    const now = new Date().toISOString();

    if (state.visualizationId) {
      // Persist markdown, Yjs snapshot, and incremented version to Postgres
      const result = await pgPool.query(
        `UPDATE visualization
         SET data       = jsonb_set(
                            jsonb_set(COALESCE(data, '{}'::jsonb), '{content}', $1::jsonb),
                            '{visualization_output}',
                            $1::jsonb
                          ),
             raw_output = COALESCE(raw_output, '{}'::jsonb)
                          || jsonb_build_object(
                               'yjs_snapshot', $2::text,
                               'version',      $3::int
                             ),
             created_at = $4
         WHERE visualization_id = $5
         RETURNING visualization_id`,
        [JSON.stringify(markdown), yjsState, newVersion, now, state.visualizationId]
      );

      if (result.rowCount > 0) {
        console.log(`[collab] Persisted: room=${roomName} viz_id=${state.visualizationId} version=${newVersion}`);
        state.version = newVersion;
        state.lastSaveAt = Date.now();
      }
    }

    // Update Redis cache with latest binary Yjs state
    await redisPub.setex(
      roomStateKey(roomName),
      REDIS_ROOM_STATE_TTL,
      JSON.stringify({ visualizationId: state.visualizationId, version: state.version, yjsState })
    );
  } catch (err) {
    console.error('[collab] Failed to persist room state:', err.message);
  }
}

async function persistRoomStateFromRedis(roomName) {
  const state = roomState.get(roomName);
  if (!state) return;

  try {
    const cached = await redisPub.get(roomStateKey(roomName));
    if (!cached) {
      await persistRoomState(roomName);
      return;
    }

    const parsed = JSON.parse(cached);
    if (!parsed || typeof parsed.yjsState !== 'string') {
      await persistRoomState(roomName);
      return;
    }

    const tempDoc = new Y.Doc();
    Y.applyUpdate(tempDoc, Buffer.from(parsed.yjsState, 'base64'));
    normalizeDocTextKey(tempDoc);

    const markdown = tempDoc.getText(Y_TEXT_KEY).toString();
    const baseVersion = Number(parsed.version || state.version || 1);
    const newVersion = baseVersion + 1;
    const yjsState = Buffer.from(Y.encodeStateAsUpdate(tempDoc)).toString('base64');
    const now = new Date().toISOString();
    tempDoc.destroy();

    if (state.visualizationId) {
      const result = await pgPool.query(
        `UPDATE visualization
         SET data       = jsonb_set(
                            jsonb_set(COALESCE(data, '{}'::jsonb), '{content}', $1::jsonb),
                            '{visualization_output}',
                            $1::jsonb
                          ),
             raw_output = COALESCE(raw_output, '{}'::jsonb)
                          || jsonb_build_object(
                               'yjs_snapshot', $2::text,
                               'version',      $3::int
                             ),
             created_at = $4
         WHERE visualization_id = $5
         RETURNING visualization_id`,
        [JSON.stringify(markdown), yjsState, newVersion, now, state.visualizationId]
      );

      if (result.rowCount > 0) {
        state.version = newVersion;
        state.lastSaveAt = Date.now();
        console.log(
          `[collab] Persisted from Redis: room=${roomName} viz_id=${state.visualizationId} version=${newVersion}`
        );
      }
    }

    await redisPub.setex(
      roomStateKey(roomName),
      REDIS_ROOM_STATE_TTL,
      JSON.stringify({ visualizationId: state.visualizationId, version: state.version, yjsState })
    );
  } catch (err) {
    console.error('[collab] Failed to persist room state from Redis:', err.message);
  }
}

async function finalizeRoom(roomName, options = {}) {
  const { closeConnections = false, reason = 'Room finalization' } = options;
  const state = roomState.get(roomName);
  if (!state) {
    return;
  }

  if (state.finalizing) {
    return;
  }

  state.finalizing = true;
  console.log(`[collab] ${reason}: room=${roomName}`);

  try {
    await persistRoomStateFromRedis(roomName);
    if (closeConnections) {
      closeRoomConnections(roomName);
    }
    await cleanupRoom(roomName);
  } catch (err) {
    state.finalizing = false;
    console.error('[collab] Room finalization failed:', err.message);
  }
}

/**
 * Schedules autosave with debouncing
 */
function scheduleAutosave(roomName) {
  if (autosaveTimers.has(roomName)) {
    clearTimeout(autosaveTimers.get(roomName));
  }

  const timer = setTimeout(() => {
    persistRoomState(roomName)
      .catch((err) => console.error('[collab] Autosave failed:', err.message))
      .finally(() => autosaveTimers.delete(roomName));
  }, AUTOSAVE_DEBOUNCE_MS);

  autosaveTimers.set(roomName, timer);
}

/**
 * Schedules room idle detection and cleanup
 */
function scheduleIdleDetection(roomName) {
  if (roomIdleTimers.has(roomName)) {
    clearTimeout(roomIdleTimers.get(roomName));
  }

  const timer = setTimeout(() => {
    const state = roomState.get(roomName);
    if (!state) {
      roomIdleTimers.delete(roomName);
      return;
    }

    if (state.finalizing) {
      roomIdleTimers.delete(roomName);
      return;
    }

    const idleForMs = Date.now() - state.lastActivityAt;
    if (idleForMs < ROOM_IDLE_TIMEOUT_MS) {
      scheduleIdleDetection(roomName);
      return;
    }

    finalizeRoom(roomName, {
      closeConnections: true,
      reason: `Room idle for ${idleForMs}ms, persisting Redis state and destroying room`,
    }).catch((err) => console.error('[collab] Final idle save failed:', err.message));

    roomIdleTimers.delete(roomName);
  }, ROOM_IDLE_TIMEOUT_MS);

  roomIdleTimers.set(roomName, timer);
}

/**
 * Cleanups ephemeral room state from Redis and memory
 */
async function cleanupRoom(roomName) {
  try {
    // Cancel autosave timer
    if (autosaveTimers.has(roomName)) {
      clearTimeout(autosaveTimers.get(roomName));
      autosaveTimers.delete(roomName);
    }

    // Cancel idle timer
    if (roomIdleTimers.has(roomName)) {
      clearTimeout(roomIdleTimers.get(roomName));
      roomIdleTimers.delete(roomName);
    }

    // Remove from memory (including the y-websocket internal doc)
    yjsDocs.delete(roomName);
    roomState.delete(roomName);
    roomPublishQueues.delete(roomName);
    roomConnections.delete(roomName);

    if (subscribedRooms.has(roomName)) {
      await redisSub.unsubscribe(roomChannel(roomName));
      subscribedRooms.delete(roomName);
    }

    // Delete from Redis
    await redisPub.del(roomStateKey(roomName));
    await redisPub.del(roomPresenceKey(roomName));

    console.log(`[collab] Cleaned up room: room=${roomName}`);
  } catch (err) {
    console.error('[collab] Cleanup error:', err.message);
  }
}

redisSub.on('message', (channel, rawMessage) => {
  try {
    const payload = JSON.parse(rawMessage);
    if (!payload || !payload.type) {
      return;
    }

    const roomName = payload.room;
    if (!roomName || channel !== roomChannel(roomName)) {
      return;
    }

    if (payload.instanceId === INSTANCE_ID) {
      return;
    }

    if (payload.type === 'yjs.frame' || payload.type === 'yjs.frame.batch' || payload.type === 'awareness.update' || payload.type === 'presence.join' || payload.type === 'presence.leave') {
      markRoomActivity(roomName);
    }

    if (payload.type === 'awareness.update') {
      const state = roomState.get(roomName);
      if (state && payload.userId) {
        state.awareness.set(payload.userId, payload.data || {});
      }
      broadcastTextMessage(
        roomName,
        {
          type: 'awareness.update',
          userId: payload.userId,
          data: payload.data || {},
        },
        payload.senderConnId || null
      );
      return;
    }

    if (payload.type === 'presence.join' || payload.type === 'presence.leave') {
      broadcastTextMessage(roomName, payload, payload.senderConnId || null);
      return;
    }

    if (payload.type !== 'yjs.frame' && payload.type !== 'yjs.frame.batch') {
      return;
    }

    if (payload.type === 'yjs.frame') {
      if (typeof payload.payload !== 'string') {
        return;
      }
      broadcastRedisFrame(roomName, payload.payload, payload.senderConnId || null);
      return;
    }

    broadcastRedisBatch(roomName, payload.frames || []);
  } catch (err) {
    console.error('[collab] Failed to process redis message:', err.message);
  }
});

redisPub.on('error', (err) => {
  console.error('[collab] Redis pub error:', err.message);
});

redisSub.on('error', (err) => {
  console.error('[collab] Redis sub error:', err.message);
});

const server = http.createServer();
const wss = new WebSocketServer({ noServer: true });

server.on('request', (req, res) => {
  const method = String(req.method || 'GET').toUpperCase();
  const url = new URL(req.url || '/', `http://${req.headers.host || 'localhost'}`);

  if (method === 'GET' && url.pathname === '/') {
    res.writeHead(200, { 'Content-Type': 'application/json' });
    res.end(
      JSON.stringify({
        status: 'ok',
        service: 'canvas-collab',
        ts: Date.now(),
      })
    );
    return;
  }

  res.writeHead(404, { 'Content-Type': 'application/json' });
  res.end(JSON.stringify({ error: 'Not found' }));
});

const heartbeatTimer = setInterval(() => {
  for (const conn of wss.clients) {
    if (conn.isAlive === false) {
      conn.terminate();
      continue;
    }
    conn.isAlive = false;
    try {
      conn.ping();
    } catch (_err) {
      conn.terminate();
    }
  }
}, HEARTBEAT_MS);

function getRoomFromRequest(req) {
  const url = new URL(req.url || '/', `http://${req.headers.host || 'localhost'}`);
  const parts = url.pathname.split('/').filter(Boolean);
  return parts.length > 0 ? parts[parts.length - 1] : '';
}

function getTokenFromRequest(req) {
  const url = new URL(req.url || '/', `http://${req.headers.host || 'localhost'}`);
  return (
    url.searchParams.get('token') ||
    url.searchParams.get('yauth') ||
    req.headers['x-collab-token'] ||
    ''
  );
}

function getSessionIdFromCookieHeader(cookieHeader) {
  if (!cookieHeader || typeof cookieHeader !== 'string') {
    return '';
  }

  const entries = cookieHeader.split(';');
  for (const entry of entries) {
    const [rawKey, ...rawValueParts] = entry.trim().split('=');
    if (rawKey === BFF_SESSION_COOKIE_NAME) {
      return rawValueParts.join('=').trim();
    }
  }

  return '';
}

async function resolveTokenFromCookieSession(req) {
  const cookieHeader = String(req.headers.cookie || '').trim();
  const hasCookieHeader = cookieHeader.length > 0;
  if (!cookieHeader) {
    return {
      token: '',
      source: 'cookie-session',
      status: 'missing-cookie-header',
      hasCookieHeader,
      hasSessionCookie: false,
    };
  }

  const headers = { cookie: cookieHeader };
  const sessionId = getSessionIdFromCookieHeader(cookieHeader);
  const hasSessionCookie = sessionId.length > 0;
  if (sessionId) {
    headers['x-session-id'] = sessionId;
  }

  try {
    const response = await fetch(AUTH_TOKEN_URL, {
      method: 'GET',
      headers,
    });

    if (!response.ok) {
      return {
        token: '',
        source: 'cookie-session',
        status: `token-endpoint-${response.status}`,
        hasCookieHeader,
        hasSessionCookie,
      };
    }

    const body = await response.json();
    const token = typeof body?.access_token === 'string' ? body.access_token.trim() : '';
    return {
      token,
      source: 'cookie-session',
      status: token ? 'ok' : 'missing-access-token',
      hasCookieHeader,
      hasSessionCookie,
    };
  } catch (_err) {
    return {
      token: '',
      source: 'cookie-session',
      status: 'token-endpoint-error',
      hasCookieHeader,
      hasSessionCookie,
    };
  }
}

async function resolveTokenFromRequest(req) {
  const explicitToken = String(getTokenFromRequest(req) || '').trim();
  if (explicitToken) {
    return {
      token: explicitToken,
      source: 'explicit-token',
      status: 'ok',
      hasCookieHeader: String(req.headers.cookie || '').trim().length > 0,
      hasSessionCookie: getSessionIdFromCookieHeader(String(req.headers.cookie || '').trim()).length > 0,
    };
  }

  return resolveTokenFromCookieSession(req);
}

function extractStepIdFromRoom(roomName) {
  if (!roomName || !roomName.startsWith('visualization:')) {
    return '';
  }
  return roomName.slice('visualization:'.length).trim();
}

function buildCanEditUrl(stepId) {
  return AUTHZ_URL_TEMPLATE.replace('{step_id}', encodeURIComponent(stepId));
}

function closeUnauthorized(socket, reason) {
  console.warn('[collab] Closing unauthorized connection:', reason);
  socket.once('error', () => {}); // suppress unhandled error events on forced destroy
  socket.write('HTTP/1.1 401 Unauthorized\r\n\r\n');
  socket.destroy();
}

function verifyWithKeycloakJwks(token) {
  return new Promise((resolve, reject) => {
    const getKey = (header, callback) => {
      if (!keycloakJwks) {
        callback(new Error('Keycloak JWKS client is not configured'));
        return;
      }
      keycloakJwks.getSigningKey(header.kid, (err, key) => {
        if (err) {
          callback(err);
          return;
        }
        const signingKey = key.getPublicKey();
        callback(null, signingKey);
      });
    };

    const audienceCandidates = [KEYCLOAK_CLIENT_ID, KEYCLOAK_CLIENT_AUDIENCE].filter(Boolean);
    jwt.verify(
      token,
      getKey,
      {
        algorithms: JWT_ALGORITHMS,
        issuer: KEYCLOAK_ISSUER,
        audience: audienceCandidates.length > 0 ? audienceCandidates : undefined,
      },
      (err, decoded) => {
        if (err) {
          reject(err);
          return;
        }
        resolve(decoded);
      }
    );
  });
}

async function verifyToken(rawToken) {
  const token = String(rawToken || '').trim();
  if (!token) {
    throw new Error('Missing JWT token in query param `token` (or `yauth`).');
  }

  return verifyWithKeycloakJwks(token);
}

async function verifyStepPermission(token, roomName) {
  const stepId = extractStepIdFromRoom(roomName);
  if (!stepId) {
    throw new Error('Invalid room path. Missing step id.');
  }

  const response = await fetch(buildCanEditUrl(stepId), {
    method: 'GET',
    headers: {
      Authorization: `Bearer ${token}`,
    },
  });

  if (!response.ok) {
    throw new Error(`Permission check failed (${response.status})`);
  }

  const body = await response.json();
  if (!body || body.can_edit !== true) {
    throw new Error('Permission denied for visualization room');
  }
}

server.on('upgrade', async (req, socket, head) => {
  const requestedUrl = new URL(req.url || '/', `http://${req.headers.host || 'localhost'}`);
  const roomName = getRoomFromRequest(req);
  let tokenSource = 'none';

  console.log('[collab][upgrade] incoming websocket request', {
    rawUrl: req.url || '',
    pathname: requestedUrl.pathname,
    roomName,
    host: String(req.headers.host || ''),
    origin: String(req.headers.origin || ''),
    xForwardedHost: String(req.headers['x-forwarded-host'] || ''),
    xForwardedProto: String(req.headers['x-forwarded-proto'] || ''),
    hasCookieHeader: String(req.headers.cookie || '').trim().length > 0,
  });

  try {
    if (!roomName || !roomName.startsWith('visualization:')) {
      return closeUnauthorized(socket, 'Invalid room path. Expected /visualization:<step_id>.');
    }

    const stepId = extractStepIdFromRoom(roomName);
    const tokenResolution = await resolveTokenFromRequest(req);
    tokenSource = tokenResolution.source;
    const token = String(tokenResolution.token || '').trim();
    if (!token) {
      throw new Error(`Unable to resolve auth token (${tokenResolution.status})`);
    }

    console.log('[collab][upgrade] token resolution result', {
      roomName,
      tokenSource: tokenResolution.source,
      tokenStatus: tokenResolution.status,
      hasCookieHeader: tokenResolution.hasCookieHeader,
      hasSessionCookie: tokenResolution.hasSessionCookie,
      tokenLength: token.length,
    });

    const canEditUrl = buildCanEditUrl(stepId);
    console.log('[collab][upgrade] permission check request', {
      roomName,
      stepId,
      canEditUrl,
      tokenSource,
    });

    const claims = await verifyToken(token);
    await verifyStepPermission(token, roomName);
    req.collabAuth = claims;
    req.collabRoom = roomName;

    console.log('[collab][upgrade] authorization succeeded', {
      roomName,
      stepId,
      userId: String(claims?.sub || claims?.user_id || 'unknown'),
      tokenSource,
    });

    wss.handleUpgrade(req, socket, head, (ws) => {
      wss.emit('connection', ws, req);
    });
  } catch (err) {
    console.warn('[collab][upgrade] authorization failed', {
      roomName,
      tokenSource,
      error: err instanceof Error ? err.message : String(err),
    });
    return closeUnauthorized(socket, err instanceof Error ? err.message : 'Unauthorized');
  }
});

wss.on('connection', async (conn, req) => {
  const roomName = req.collabRoom || 'unknown';
  const stepId = extractStepIdFromRoom(roomName);
  const userId = String(req.collabAuth?.sub || req.collabAuth?.user_id || 'anonymous');
  const connId = randomUUID();
  conn.collabConnId = connId;
  conn.collabUserId = userId;
  conn.isAlive = true;
  conn.on('pong', () => {
    conn.isAlive = true;
  });
  getRoomConnectionSet(roomName).add(conn);

  try {
    // Hydrate Y.Doc into y-websocket's docs map BEFORE setupWSConnection is called.
    // This ensures the Yjs sync protocol sends the correct persisted state to the client.
    await hydrateRoom(roomName, stepId);
    const state = roomState.get(roomName);

    // Register participant
    if (!state.participants.has(userId)) {
      state.participants.set(userId, {
        userId,
        connId,
        joinedAt: Date.now(),
        awareness: {},
      });
    } else {
      const participant = state.participants.get(userId);
      participant.connId = connId;
      participant.lastActivityAt = Date.now();
    }

    await ensureRoomSubscription(roomName);

    setupWSConnection(conn, req, { gc: true });

    const docForRoom = yjsDocs.get(roomName);
    if (state.pendingHydrationUpdate && docForRoom) {
      Y.applyUpdate(docForRoom, Buffer.from(state.pendingHydrationUpdate, 'base64'));
      normalizeDocTextKey(docForRoom);
      state.pendingHydrationUpdate = null;
    }

    attachRoomDocLogging(roomName);

    // Broadcast join presence
    markRoomActivity(roomName);
    await updateParticipantPresence(
      roomName,
      userId,
      {
        status: 'joined',
        userName: req.collabAuth?.name || userId,
      },
      connId
    );

    await redisPub.publish(
      roomChannel(roomName),
      JSON.stringify({
        type: 'presence.join',
        room: roomName,
        userId,
        instanceId: INSTANCE_ID,
        senderConnId: connId,
        ts: Date.now(),
      })
    );
  } catch (err) {
    console.error('[collab] Redis/DB setup failed:', err);
    removeRoomConnection(roomName, conn);
    conn.close(1011, 'Setup failed');
    return;
  }

  console.log(`[collab] connected   user=${userId} room=${roomName} connId=${connId}`);
  
  // Send metadata hydration message so the UI knows current participants/version.
  // The Yjs binary state itself is synced automatically by setupWSConnection below.
  setImmediate(() => {
    const state = roomState.get(roomName);
    const yDoc = yjsDocs.get(roomName);
    if (state && yDoc) {
      const hydrationMsg = {
        type: 'room.hydration',
        room: roomName,
        participants: Array.from(state.participants.values()).map((p) => ({
          userId: p.userId,
          status: 'active',
          awareness: state.awareness.get(p.userId) || {},
        })),
        markdown: yDoc.getText(Y_TEXT_KEY).toString(),
        version: state.version,
        ts: Date.now(),
      };
      try {
        conn.send(JSON.stringify(hydrationMsg));
      } catch (err) {
        console.error('[collab] Failed to send hydration:', err.message);
      }
    }
  });

  conn.on('message', async (message, isBinary) => {
    // Handle both binary Yjs frames and text awareness messages
    if (isBinary) {
      try {
        markRoomActivity(roomName);
        scheduleAutosave(roomName);

        const encoded = Buffer.from(message).toString('base64');
        await enqueueRedisFrame(roomName, connId, encoded);
      } catch (err) {
        console.error('[collab] Failed to publish Yjs frame:', err.message);
        if (String(err && err.message).includes('overflow')) {
          conn.close(1013, 'Server overloaded. Please reconnect.');
        }
      }
    } else {
      // Handle text messages (awareness/presence updates)
      try {
        const msgObj = JSON.parse(message.toString());
        if (msgObj.type === 'awareness.update') {
          markRoomActivity(roomName);
          await updateParticipantPresence(roomName, userId, msgObj.data || {}, connId);
        }
      } catch (err) {
        // Ignore JSON parse errors for non-JSON messages
      }
    }
  });

  conn.on('close', async () => {
    console.log(`[collab] disconnected user=${userId} room=${roomName} connId=${connId}`);
    removeRoomConnection(roomName, conn);

    const state = roomState.get(roomName);
    if (state) {
      state.participants.delete(userId);
      state.awareness.delete(userId);
    }

    await redisPub
      .publish(
        roomChannel(roomName),
        JSON.stringify({
          type: 'presence.leave',
          room: roomName,
          userId,
          instanceId: INSTANCE_ID,
          senderConnId: connId,
          ts: Date.now(),
        })
      )
      .catch(() => undefined);

    await maybeUnsubscribeRoom(roomName).catch(() => undefined);

    const remainingConnections = roomConnections.get(roomName);
    if (!remainingConnections || remainingConnections.size === 0) {
      await finalizeRoom(roomName, {
        closeConnections: false,
        reason: 'All users disconnected, persisting Redis state and deleting room instantly',
      }).catch((err) => console.error('[collab] Final disconnect save failed:', err.message));
      return;
    }

    scheduleIdleDetection(roomName);
  });
});

server.listen(PORT, HOST, () => {
  console.log(`[collab] y-websocket server listening on ws://${HOST}:${PORT}`);
  console.log(`[collab] redis adapter bootstrap active via ${REDIS_URL}`);
  console.log(`[collab] postgres connection pool ready for ${DB_HOST}:${DB_PORT}/${DB_NAME}`);
});

function shutdown() {
  clearInterval(heartbeatTimer);
  for (const queue of roomPublishQueues.values()) {
    if (queue.timer) {
      clearTimeout(queue.timer);
    }
  }
  for (const timer of autosaveTimers.values()) {
    clearTimeout(timer);
  }
  for (const timer of roomIdleTimers.values()) {
    clearTimeout(timer);
  }
  Promise.allSettled([
    redisPub.quit(),
    redisSub.quit(),
    pgPool.end(),
  ]).finally(() => {
    server.close(() => process.exit(0));
  });
}

process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);
