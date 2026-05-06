/* eslint-disable no-console */
require('dotenv').config();

const http = require('http');
const { randomUUID } = require('crypto');
const jwt = require('jsonwebtoken');
const jwksClient = require('jwks-rsa');
const { WebSocketServer } = require('ws');
const Redis = require('ioredis');
const { setupWSConnection } = require('y-websocket/bin/utils');

const HOST = process.env.CANVAS_COLLAB_HOST || '0.0.0.0';
const PORT = Number(process.env.CANVAS_COLLAB_PORT || 1234);
const JWT_ALGORITHMS = (process.env.CANVAS_COLLAB_JWT_ALGORITHMS || 'RS256')
  .split(',')
  .map((s) => s.trim())
  .filter(Boolean);

const KEYCLOAK_URL = process.env.KEYCLOAK_URL || '';
const KEYCLOAK_REALM = process.env.KEYCLOAK_REALM || '';
const KEYCLOAK_CLIENT_ID = process.env.KEYCLOAK_CLIENT_ID || '';
const KEYCLOAK_CLIENT_AUDIENCE = process.env.KEYCLOAK_CLIENT_AUDIENCE || '';
const KEYCLOAK_VERIFY_SSL = String(process.env.KEYCLOAK_VERIFY_SSL || 'true').toLowerCase() !== 'false';

const REDIS_URL = process.env.CANVAS_COLLAB_REDIS_URL || 'redis://localhost:6379';
const REDIS_CHANNEL_PREFIX = process.env.CANVAS_COLLAB_REDIS_PREFIX || 'canvas:collab';
const INSTANCE_ID = process.env.CANVAS_COLLAB_INSTANCE_ID || randomUUID();
const HEARTBEAT_MS = Number(process.env.CANVAS_COLLAB_HEARTBEAT_MS || 30000);
const AUTHZ_URL_TEMPLATE =
  process.env.CANVAS_COLLAB_AUTHZ_URL_TEMPLATE ||
  'http://host.docker.internal:8000/v1/visualization/{step_id}/can-edit';
const REDIS_BATCH_MS = 50;
const REDIS_BATCH_MAX = 64;
const REDIS_MAX_PENDING_FRAMES = 1024;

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

const redisPub = new Redis(REDIS_URL);
const redisSub = new Redis(REDIS_URL);
const roomConnections = new Map();
const subscribedRooms = new Set();
const roomPublishQueues = new Map();

function roomChannel(roomName) {
  return `${REDIS_CHANNEL_PREFIX}:room:${roomName}`;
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

redisSub.on('message', (channel, rawMessage) => {
  try {
    const payload = JSON.parse(rawMessage);
    if (!payload || (payload.type !== 'yjs.frame' && payload.type !== 'yjs.frame.batch')) {
      return;
    }

    if (payload.instanceId === INSTANCE_ID) {
      return;
    }

    const roomName = payload.room;
    if (!roomName || channel !== roomChannel(roomName)) {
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
  try {
    const roomName = getRoomFromRequest(req);
    if (!roomName || !roomName.startsWith('visualization:')) {
      return closeUnauthorized(socket, 'Invalid room path. Expected /visualization:<step_id>.');
    }

    const token = String(getTokenFromRequest(req) || '').trim();
    const claims = await verifyToken(token);
    await verifyStepPermission(token, roomName);
    req.collabAuth = claims;
    req.collabRoom = roomName;

    wss.handleUpgrade(req, socket, head, (ws) => {
      wss.emit('connection', ws, req);
    });
  } catch (err) {
    return closeUnauthorized(socket, err instanceof Error ? err.message : 'Unauthorized');
  }
});

wss.on('connection', async (conn, req) => {
  const roomName = req.collabRoom || 'unknown';
  const userId = String(req.collabAuth?.sub || req.collabAuth?.user_id || 'anonymous');
  const connId = randomUUID();
  conn.collabConnId = connId;
  conn.isAlive = true;
  conn.on('pong', () => {
    conn.isAlive = true;
  });
  getRoomConnectionSet(roomName).add(conn);

  try {
    await ensureRoomSubscription(roomName);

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
    console.error('[collab] Redis setup failed:', err);
    removeRoomConnection(roomName, conn);
    conn.close(1011, 'Redis unavailable');
    return;
  }

  console.log(`[collab] connected   user=${userId} room=${roomName} connId=${connId}`);
  setupWSConnection(conn, req, { gc: true });

  conn.on('message', async (message, isBinary) => {
    if (!isBinary) {
      return;
    }
    try {
      const encoded = Buffer.from(message).toString('base64');
      await enqueueRedisFrame(roomName, connId, encoded);
    } catch (err) {
      console.error('[collab] Failed to publish Yjs frame:', err.message);
      if (String(err && err.message).includes('overflow')) {
        conn.close(1013, 'Server overloaded. Please reconnect.');
      }
    }
  });

  conn.on('close', async () => {
    console.log(`[collab] disconnected user=${userId} room=${roomName} connId=${connId}`);
    removeRoomConnection(roomName, conn);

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
  });
});

server.listen(PORT, HOST, () => {
  console.log(`[collab] y-websocket server listening on ws://${HOST}:${PORT}`);
  console.log(`[collab] redis adapter bootstrap active via ${REDIS_URL}`);
});

function shutdown() {
  clearInterval(heartbeatTimer);
  for (const queue of roomPublishQueues.values()) {
    if (queue.timer) {
      clearTimeout(queue.timer);
    }
  }
  Promise.allSettled([redisPub.quit(), redisSub.quit()]).finally(() => {
    server.close(() => process.exit(0));
  });
}

process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);