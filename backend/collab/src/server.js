/* eslint-disable no-console */
require('dotenv').config();

const http = require('http');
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

redisPub.on('error', (err) => {
  console.error('[collab] Redis pub error:', err.message);
});

const server = http.createServer();
const wss = new WebSocketServer({ noServer: true });

function getRoomFromRequest(req) {
  const url = new URL(req.url || '/', `http://${req.headers.host || 'localhost'}`);
  // Accept /visualization:<step_id> or /ws/visualization:<step_id>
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

function closeUnauthorized(socket, reason) {
  socket.write('HTTP/1.1 401 Unauthorized\\r\\n\\r\\n');
  socket.destroy(new Error(reason));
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

server.on('upgrade', async (req, socket, head) => {
  try {
    const roomName = getRoomFromRequest(req);
    if (!roomName || !roomName.startsWith('visualization:')) {
      return closeUnauthorized(socket, 'Invalid room path. Expected /visualization:<step_id>.');
    }

    const claims = await verifyToken(getTokenFromRequest(req));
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

  try {
    await redisPub.publish(
      `${REDIS_CHANNEL_PREFIX}:room:${roomName}`,
      JSON.stringify({
        type: 'presence.join',
        room: roomName,
        userId,
        ts: Date.now(),
      })
    );
  } catch (err) {
    console.error('[collab] Redis setup failed:', err);
    conn.close(1011, 'Redis unavailable');
    return;
  }

  // y-websocket handles CRDT sync + awareness for all clients in this process.
  setupWSConnection(conn, req, { gc: true });

  conn.on('close', async () => {
    await redisPub
      .publish(
        `${REDIS_CHANNEL_PREFIX}:room:${roomName}`,
        JSON.stringify({
          type: 'presence.leave',
          room: roomName,
          userId,
          ts: Date.now(),
        })
      )
      .catch(() => undefined);
  });
});

server.listen(PORT, HOST, () => {
  console.log(`[collab] y-websocket server listening on ws://${HOST}:${PORT}`);
  console.log(`[collab] redis adapter bootstrap active via ${REDIS_URL}`);
});
