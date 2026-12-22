#!/usr/bin/env node
/**
 * SurvivorHardcore — Zero-Dependency Real-Time Ashgate Temple Sanctuary Server
 * Implements RFC 6455 WebSockets over Node built-in `http` + `crypto`.
 * Syncs real connected players walking, swapping vocations, chatting in yellow
 * overhead Tibia speech bubbles, and broadcasting Raid Boss / Extraction feats!
 *
 * Usage:
 *   npm run dev:server   (default ws://localhost:8787)
 */
import crypto from 'node:crypto';
import http from 'node:http';

const PORT = Number(process.env.SANCTUARY_PORT || process.env.PORT || 8787);
const WS_GUID = '258EAFA5-E914-47DA-95CA-C5AB0DC85B11';

let nextClientId = 1;
/** @type {Map<string, { id: string; socket: import('node:net').Socket; peer: any; buffer: Buffer }>} */
const clients = new Map();
/** Registry of unique claimed hero names (lowercase key -> display name) for online play & friend adds */
const claimedNames = new Map();

function encodeWsFrame(payloadBuf, opcode = 0x1) {
  const len = payloadBuf.length;
  let header;
  if (len < 126) {
    header = Buffer.alloc(2);
    header[0] = 0x80 | opcode;
    header[1] = len;
  } else if (len < 65536) {
    header = Buffer.alloc(4);
    header[0] = 0x80 | opcode;
    header[1] = 126;
    header.writeUInt16BE(len, 2);
  } else {
    header = Buffer.alloc(10);
    header[0] = 0x80 | opcode;
    header[1] = 127;
    header.writeBigUInt64BE(BigInt(len), 2);
  }
  return Buffer.concat([header, payloadBuf]);
}

function sendJson(client, obj) {
  if (!client.socket.writable) return;
  try {
    const buf = Buffer.from(JSON.stringify(obj), 'utf8');
    client.socket.write(encodeWsFrame(buf, 0x1));
  } catch {
    // Ignore transient closed socket writes
  }
}

function broadcast(obj, excludeId = null) {
  const frame = encodeWsFrame(Buffer.from(JSON.stringify(obj), 'utf8'), 0x1);
  for (const [id, c] of clients) {
    if (id === excludeId || !c.socket.writable) continue;
    try {
      c.socket.write(frame);
    } catch {
      // Ignore write failures
    }
  }
}

function sanitizeStr(val, maxLen, fallback = '') {
  if (typeof val !== 'string') return fallback;
  return val.replace(/[\r\n\t]/g, ' ').trim().slice(0, maxLen) || fallback;
}

function sanitizeVoc(v) {
  return v === 'adventurer' || v === 'sorcerer' || v === 'paladin' || v === 'druid' ? v : 'knight';
}

function sanitizeFacing(f) {
  return f === 'up' || f === 'left' || f === 'right' ? f : 'down';
}

function handleMessage(client, rawText) {
  let msg;
  try {
    msg = JSON.parse(rawText);
  } catch {
    return;
  }
  if (!msg || typeof msg.type !== 'string') return;

  if (msg.type === 'join') {
    client.peer = {
      id: client.id,
      name: sanitizeStr(msg.name, 18, 'Adventurer'),
      title: sanitizeStr(msg.title, 24, ''),
      vocationId: sanitizeVoc(msg.vocationId),
      isPromoted: Boolean(msg.isPromoted),
      x: Math.max(100, Math.min(680, Number(msg.x) || 384)),
      y: Math.max(100, Math.min(460, Number(msg.y) || 278)),
      facing: sanitizeFacing(msg.facing),
      isMoving: false,
    };
    const otherPeers = [];
    for (const [id, c] of clients) {
      if (id !== client.id && c.peer) otherPeers.push(c.peer);
    }
    sendJson(client, { type: 'welcome', selfId: client.id, peers: otherPeers });
    broadcast({ type: 'peer_join', peer: client.peer }, client.id);
    return;
  }

  if (!client.peer) return;

  if (msg.type === 'move') {
    client.peer.x = Math.max(100, Math.min(680, Number(msg.x) || client.peer.x));
    client.peer.y = Math.max(100, Math.min(460, Number(msg.y) || client.peer.y));
    client.peer.facing = sanitizeFacing(msg.facing);
    client.peer.isMoving = Boolean(msg.isMoving);
    broadcast(
      {
        type: 'peer_state',
        id: client.id,
        x: client.peer.x,
        y: client.peer.y,
        facing: client.peer.facing,
        isMoving: client.peer.isMoving,
      },
      client.id,
    );
    return;
  }

  if (msg.type === 'profile') {
    client.peer.name = sanitizeStr(msg.name, 18, client.peer.name);
    client.peer.title = sanitizeStr(msg.title, 24, '');
    client.peer.vocationId = sanitizeVoc(msg.vocationId);
    client.peer.isPromoted = Boolean(msg.isPromoted);
    broadcast(
      {
        type: 'peer_profile',
        id: client.id,
        name: client.peer.name,
        title: client.peer.title,
        vocationId: client.peer.vocationId,
        isPromoted: client.peer.isPromoted,
      },
      client.id,
    );
    return;
  }

  if (msg.type === 'chat') {
    const text = sanitizeStr(msg.text, 100, '');
    if (!text) return;
    broadcast(
      {
        type: 'peer_chat',
        id: client.id,
        name: client.peer.name,
        text,
      },
      client.id,
    );
    return;
  }

  if (msg.type === 'announce') {
    const text = sanitizeStr(msg.text, 140, '');
    if (!text) return;
    broadcast({ type: 'hall_announce', text }, null);
  }
}

function processBuffer(client) {
  let buf = client.buffer;
  while (buf.length >= 2) {
    const opcode = buf[0] & 0x0f;
    const masked = (buf[1] & 0x80) !== 0;
    let payloadLen = buf[1] & 0x7f;
    let offset = 2;

    if (payloadLen === 126) {
      if (buf.length < 4) break;
      payloadLen = buf.readUInt16BE(2);
      offset = 4;
    } else if (payloadLen === 127) {
      if (buf.length < 10) break;
      payloadLen = Number(buf.readBigUInt64BE(2));
      offset = 10;
    }

    if (payloadLen > 16384) {
      client.socket.destroy();
      return;
    }

    const maskSize = masked ? 4 : 0;
    if (buf.length < offset + maskSize + payloadLen) break;

    const maskKey = masked ? buf.subarray(offset, offset + 4) : null;
    const dataStart = offset + maskSize;
    const payload = Buffer.from(buf.subarray(dataStart, dataStart + payloadLen));
    if (maskKey) {
      for (let i = 0; i < payload.length; i++) {
        payload[i] ^= maskKey[i % 4];
      }
    }

    buf = buf.subarray(dataStart + payloadLen);

    if (opcode === 0x8) {
      // Close frame
      client.socket.end();
      break;
    } else if (opcode === 0x9) {
      // Ping -> Pong
      if (client.socket.writable) client.socket.write(encodeWsFrame(payload, 0xA));
    } else if (opcode === 0x1) {
      handleMessage(client, payload.toString('utf8'));
    }
  }
  client.buffer = buf;
}

const server = http.createServer((req, res) => {
  const url = new URL(req.url || '/', `http://127.0.0.1:${PORT}`);
  const corsHeaders = {
    'Content-Type': 'application/json',
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type',
  };

  if (req.method === 'OPTIONS') {
    res.writeHead(204, corsHeaders);
    res.end();
    return;
  }

  if (url.pathname === '/health') {
    res.writeHead(200, corsHeaders);
    res.end(JSON.stringify({ status: 'ok', online: clients.size, registeredHeroes: claimedNames.size }));
    return;
  }

  if (url.pathname === '/api/names/check') {
    const raw = sanitizeStr(url.searchParams.get('name') || '', 18, '');
    const key = raw.toLowerCase();
    const valid = /^[a-zA-Z][a-zA-Z0-9 _-]{2,17}$/.test(raw);
    const takenOnline = Array.from(clients.values()).some((c) => c.peer?.name?.toLowerCase() === key);
    const available = valid && !claimedNames.has(key) && !takenOnline;
    res.writeHead(200, corsHeaders);
    res.end(JSON.stringify({ name: raw, valid, available }));
    return;
  }

  if (url.pathname === '/api/names/claim' && req.method === 'POST') {
    let body = '';
    req.on('data', (chunk) => {
      body += chunk;
      if (body.length > 2048) req.destroy();
    });
    req.on('end', () => {
      try {
        const parsed = JSON.parse(body || '{}');
        const raw = sanitizeStr(parsed.name || '', 18, '');
        const key = raw.toLowerCase();
        const valid = /^[a-zA-Z][a-zA-Z0-9 _-]{2,17}$/.test(raw);
        if (!valid) {
          res.writeHead(400, corsHeaders);
          res.end(JSON.stringify({ ok: false, reason: 'invalid' }));
          return;
        }
        if (claimedNames.has(key) && claimedNames.get(key) !== raw) {
          res.writeHead(409, corsHeaders);
          res.end(JSON.stringify({ ok: false, reason: 'taken' }));
          return;
        }
        claimedNames.set(key, raw);
        res.writeHead(200, corsHeaders);
        res.end(JSON.stringify({ ok: true, name: raw }));
      } catch {
        res.writeHead(400, corsHeaders);
        res.end(JSON.stringify({ ok: false, reason: 'bad_json' }));
      }
    });
    return;
  }

  res.writeHead(200, { 'Content-Type': 'text/plain' });
  res.end('Ashgate Temple Sanctuary WebSocket Server\n');
});

server.on('upgrade', (req, socket) => {
  const key = req.headers['sec-websocket-key'];
  if (!key) {
    socket.destroy();
    return;
  }
  const accept = crypto
    .createHash('sha1')
    .update(key + WS_GUID)
    .digest('base64');

  socket.write(
    'HTTP/1.1 101 Switching Protocols\r\n' +
      'Upgrade: websocket\r\n' +
      'Connection: Upgrade\r\n' +
      `Sec-WebSocket-Accept: ${accept}\r\n\r\n`,
  );

  const id = `player_${nextClientId++}`;
  const client = { id, socket, peer: null, buffer: Buffer.alloc(0) };
  clients.set(id, client);

  socket.on('data', (chunk) => {
    client.buffer = Buffer.concat([client.buffer, chunk]);
    processBuffer(client);
  });

  const cleanup = () => {
    if (!clients.has(id)) return;
    clients.delete(id);
    if (client.peer) {
      broadcast({ type: 'peer_leave', id }, id);
    }
  };
  socket.on('close', cleanup);
  socket.on('error', cleanup);
});

server.listen(PORT, '127.0.0.1', () => {
  console.log(`[SanctuaryServer] Listening on ws://127.0.0.1:${PORT} (health: /health)`);
});
