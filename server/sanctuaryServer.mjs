#!/usr/bin/env node
/**
 * SurvivorHardcore — Hardened Real-Time Ashgate Temple Sanctuary Server
 * Implements RFC 6455 WebSockets over Node built-in `http` + `crypto`.
 *
 * Security & Anti-Cheat Hardening (Milestone 4.0):
 *  - Persistent disk-backed unique hero name registry with cryptographic ownership tokens
 *  - Server-bound WS identity (blocks hero impersonation & client-side rename bypass)
 *  - Removed client-triggered global `announce` (blocks forged Hall Herald broadcasts)
 *  - Origin allowlist, per-IP connection & HTTP/WS rate limits, idle timeouts,
 *    pre-frame buffer caps, and strict RFC 6455 masking/FIN enforcement.
 *
 * Usage:
 *   npm run dev:server   (default ws://127.0.0.1:8787)
 */
import crypto from 'node:crypto';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const PORT = Number(process.env.SANCTUARY_PORT || process.env.PORT || 8787);
const HOST = process.env.SANCTUARY_HOST || '127.0.0.1';
const WS_GUID = '258EAFA5-E914-47DA-95CA-C5AB0DC85B11';

const MAX_CLIENTS = 200;
const MAX_CLIENTS_PER_IP = 8;
const MAX_BUFFER_BYTES = 65536;
const MAX_FRAME_BYTES = 16384;
const MAX_CLAIMED_NAMES = 50000;
const IDLE_TIMEOUT_MS = 5 * 60 * 1000;

const ALLOWED_ORIGINS = new Set(
  (
    process.env.SANCTUARY_ALLOWED_ORIGINS ||
    'http://localhost:5173,http://127.0.0.1:5173,http://localhost:4173,http://127.0.0.1:4173'
  )
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean),
);

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const DATA_DIR = path.join(__dirname, 'data');
const NAMES_FILE = path.join(DATA_DIR, 'names.json');
const GRAVES_FILE = path.join(DATA_DIR, 'graves.json');
const GAUNTLET_FILE = path.join(DATA_DIR, 'gauntlet.json');

let nextClientId = 1;
/** @type {Map<string, { id: string; ip: string; socket: import('node:net').Socket; peer: any; buffer: Buffer; lastSeen: number; chatTimes: number[]; moveTimes: number[]; profileTimes: number[] }>} */
const clients = new Map();
/** @type {Map<string, number>} */
const connectionsByIp = new Map();
/** @type {Map<string, number[]>} */
const httpClaimRateByIp = new Map();

/**
 * Persistent unique hero name registry:
 * lowercase key -> { name: string, tokenHash: string, claimedAt: number }
 * @type {Map<string, { name: string; tokenHash: string; claimedAt: number }>}
 */
const claimedNames = new Map();

function hashToken(token) {
  return crypto.createHash('sha256').update(String(token)).digest('hex');
}

function loadPersistedNames() {
  try {
    if (!fs.existsSync(NAMES_FILE)) return;
    const raw = JSON.parse(fs.readFileSync(NAMES_FILE, 'utf8'));
    if (raw && typeof raw === 'object') {
      for (const [key, entry] of Object.entries(raw)) {
        if (entry && typeof entry.name === 'string' && typeof entry.tokenHash === 'string') {
          claimedNames.set(key.toLowerCase(), {
            name: entry.name.slice(0, 18),
            tokenHash: entry.tokenHash,
            claimedAt: Number(entry.claimedAt) || Date.now(),
          });
        }
      }
    }
  } catch {
    // Ignore corrupt local registry file cleanly
  }
}

function savePersistedNames() {
  try {
    fs.mkdirSync(DATA_DIR, { recursive: true });
    const obj = Object.fromEntries(claimedNames.entries());
    const tmp = `${NAMES_FILE}.tmp`;
    fs.writeFileSync(tmp, JSON.stringify(obj, null, 2), 'utf8');
    fs.renameSync(tmp, NAMES_FILE);
  } catch {
    // Ignore disk persistence errors in restricted environments
  }
}

loadPersistedNames();

/** @type {Array<{ id: string; heroName: string; level: number; vocationId: string; floorNumber: number; killerId: string; killerName: string; droppedItemId: string; goldValue: number; createdAt: number }>} */
let fallenGraves = [];
/** @type {Map<string, number>} */
const pendingTributes = new Map();

function loadPersistedGraves() {
  try {
    if (!fs.existsSync(GRAVES_FILE)) return;
    const raw = JSON.parse(fs.readFileSync(GRAVES_FILE, 'utf8'));
    if (Array.isArray(raw?.graves)) {
      fallenGraves = raw.graves.slice(0, 60);
    }
    if (raw?.tributes && typeof raw.tributes === 'object') {
      for (const [k, v] of Object.entries(raw.tributes)) {
        const n = Math.max(0, Math.min(50000, Math.floor(Number(v) || 0)));
        if (n > 0) pendingTributes.set(k.toLowerCase(), n);
      }
    }
  } catch {
    // Ignore corrupt local grave file
  }
}

function savePersistedGraves() {
  try {
    fs.mkdirSync(DATA_DIR, { recursive: true });
    const tmp = `${GRAVES_FILE}.tmp`;
    fs.writeFileSync(
      tmp,
      JSON.stringify(
        { graves: fallenGraves.slice(0, 60), tributes: Object.fromEntries(pendingTributes.entries()) },
        null,
        2,
      ),
      'utf8',
    );
    fs.renameSync(tmp, GRAVES_FILE);
  } catch {
    // Ignore persistence errors
  }
}

loadPersistedGraves();

/**
 * Daily Sunken Gauntlet Leaderboard + Compact Haunted Ghost Trails (keyed by UTC date YYYY-MM-DD)
 * @type {Record<string, Array<any>>}
 */
let gauntletByDate = {};

function loadPersistedGauntlet() {
  try {
    if (!fs.existsSync(GAUNTLET_FILE)) return;
    const raw = JSON.parse(fs.readFileSync(GAUNTLET_FILE, 'utf8'));
    if (raw && typeof raw === 'object') {
      gauntletByDate = raw;
    }
  } catch {
    gauntletByDate = {};
  }
}

function savePersistedGauntlet() {
  try {
    fs.mkdirSync(DATA_DIR, { recursive: true });
    // Retain only the 7 most recent UTC dates to bound disk footprint cleanly
    const keys = Object.keys(gauntletByDate).sort().slice(-7);
    const trimmed = {};
    for (const k of keys) trimmed[k] = gauntletByDate[k];
    gauntletByDate = trimmed;
    const tmp = `${GAUNTLET_FILE}.tmp`;
    fs.writeFileSync(tmp, JSON.stringify(gauntletByDate, null, 2), 'utf8');
    fs.renameSync(tmp, GAUNTLET_FILE);
  } catch {
    // Ignore disk errors
  }
}

loadPersistedGauntlet();

function isAllowedOrigin(origin) {
  if (!origin) return true; // Direct non-browser health checks / curl
  return ALLOWED_ORIGINS.has(origin);
}

function getCorsHeaders(origin) {
  const allowOrigin = origin && ALLOWED_ORIGINS.has(origin) ? origin : 'http://localhost:5173';
  return {
    'Content-Type': 'application/json',
    'Access-Control-Allow-Origin': allowOrigin,
    'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type',
    Vary: 'Origin',
  };
}

function getClientIp(req) {
  return String(req.socket.remoteAddress || '127.0.0.1');
}

function allowSlidingRate(timestamps, maxCount, windowMs) {
  const now = Date.now();
  while (timestamps.length > 0 && now - timestamps[0] > windowMs) {
    timestamps.shift();
  }
  if (timestamps.length >= maxCount) return false;
  timestamps.push(now);
  return true;
}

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
  return val.replace(/[\r\n\t\x00-\x1f]/g, ' ').trim().slice(0, maxLen) || fallback;
}

function sanitizeVoc(v) {
  return v === 'adventurer' || v === 'sorcerer' || v === 'paladin' || v === 'druid' ? v : 'knight';
}

function sanitizeFacing(f) {
  return f === 'up' || f === 'left' || f === 'right' ? f : 'down';
}

function resolveVerifiedHeroName(requestedName, nameToken, fallbackId) {
  const cleaned = sanitizeStr(requestedName, 18, '');
  if (!cleaned) return `Wanderer_${fallbackId.slice(-4)}`;
  const key = cleaned.toLowerCase();
  const record = claimedNames.get(key);
  if (record) {
    if (typeof nameToken === 'string' && nameToken.length >= 16 && hashToken(nameToken) === record.tokenHash) {
      return record.name;
    }
    // Block impersonation of another player's claimed hero name!
    return `Guest_${fallbackId.slice(-4)}`;
  }
  return cleaned;
}

function handleMessage(client, rawText) {
  client.lastSeen = Date.now();
  let msg;
  try {
    msg = JSON.parse(rawText);
  } catch {
    return;
  }
  if (!msg || typeof msg.type !== 'string') return;

  if (msg.type === 'join') {
    const verifiedName = resolveVerifiedHeroName(msg.name, msg.nameToken, client.id);
    client.peer = {
      id: client.id,
      name: verifiedName,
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
    if (!allowSlidingRate(client.moveTimes, 25, 1000)) return;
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
    if (!allowSlidingRate(client.profileTimes, 4, 1000)) return;
    // Server-bound identity: clients can update vocation/title but CANNOT spoof or rename to another player's name!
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
    if (!allowSlidingRate(client.chatTimes, 3, 2000)) return;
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

  // Client-triggered global `announce` is intentionally disabled to prevent forged Hall Herald broadcasts.
}

function processBuffer(client) {
  let buf = client.buffer;
  while (buf.length >= 2) {
    const fin = (buf[0] & 0x80) !== 0;
    const opcode = buf[0] & 0x0f;
    const masked = (buf[1] & 0x80) !== 0;
    let payloadLen = buf[1] & 0x7f;
    let offset = 2;

    // Enforce RFC 6455: client-to-server frames MUST be masked and non-fragmented
    if (!masked || !fin) {
      client.socket.destroy();
      return;
    }

    if (payloadLen === 126) {
      if (buf.length < 4) break;
      payloadLen = buf.readUInt16BE(2);
      offset = 4;
    } else if (payloadLen === 127) {
      if (buf.length < 10) break;
      payloadLen = Number(buf.readBigUInt64BE(2));
      offset = 10;
    }

    if (payloadLen > MAX_FRAME_BYTES) {
      client.socket.destroy();
      return;
    }

    if (buf.length < offset + 4 + payloadLen) break;

    const maskKey = buf.subarray(offset, offset + 4);
    const dataStart = offset + 4;
    const payload = Buffer.from(buf.subarray(dataStart, dataStart + payloadLen));
    for (let i = 0; i < payload.length; i++) {
      payload[i] ^= maskKey[i % 4];
    }

    buf = buf.subarray(dataStart + payloadLen);

    if (opcode === 0x8) {
      client.socket.end();
      break;
    } else if (opcode === 0x9) {
      if (client.socket.writable) client.socket.write(encodeWsFrame(payload, 0xA));
    } else if (opcode === 0xA) {
      client.lastSeen = Date.now();
    } else if (opcode === 0x1) {
      handleMessage(client, payload.toString('utf8'));
    }
  }
  client.buffer = buf;
}

const server = http.createServer((req, res) => {
  const origin = req.headers.origin;
  const corsHeaders = getCorsHeaders(origin);
  const url = new URL(req.url || '/', `http://${HOST}:${PORT}`);

  if (req.method === 'OPTIONS') {
    if (!isAllowedOrigin(origin)) {
      res.writeHead(403, corsHeaders);
      res.end(JSON.stringify({ ok: false, reason: 'origin_denied' }));
      return;
    }
    res.writeHead(204, corsHeaders);
    res.end();
    return;
  }

  if (url.pathname === '/health') {
    res.writeHead(200, corsHeaders);
    res.end(
      JSON.stringify({
        status: 'ok',
        online: clients.size,
        registeredHeroes: claimedNames.size,
        gravesApi: true,
        gauntletApi: true,
      }),
    );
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
    if (!isAllowedOrigin(origin)) {
      res.writeHead(403, corsHeaders);
      res.end(JSON.stringify({ ok: false, reason: 'origin_denied' }));
      return;
    }
    const ip = getClientIp(req);
    const ipTimes = httpClaimRateByIp.get(ip) ?? [];
    if (!allowSlidingRate(ipTimes, 12, 60_000)) {
      res.writeHead(429, corsHeaders);
      res.end(JSON.stringify({ ok: false, reason: 'rate_limited' }));
      return;
    }
    httpClaimRateByIp.set(ip, ipTimes);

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
        const existing = claimedNames.get(key);
        if (existing) {
          // Only allow re-confirming ownership if caller proves possession of the original token!
          if (typeof parsed.token === 'string' && hashToken(parsed.token) === existing.tokenHash) {
            res.writeHead(200, corsHeaders);
            res.end(JSON.stringify({ ok: true, name: existing.name, token: parsed.token }));
            return;
          }
          res.writeHead(409, corsHeaders);
          res.end(JSON.stringify({ ok: false, reason: 'taken' }));
          return;
        }
        if (claimedNames.size >= MAX_CLAIMED_NAMES) {
          res.writeHead(503, corsHeaders);
          res.end(JSON.stringify({ ok: false, reason: 'registry_full' }));
          return;
        }
        const token = crypto.randomBytes(24).toString('hex');
        claimedNames.set(key, { name: raw, tokenHash: hashToken(token), claimedAt: Date.now() });
        savePersistedNames();
        res.writeHead(200, corsHeaders);
        res.end(JSON.stringify({ ok: true, name: raw, token }));
      } catch {
        res.writeHead(400, corsHeaders);
        res.end(JSON.stringify({ ok: false, reason: 'bad_json' }));
      }
    });
    return;
  }

  if (url.pathname === '/api/graves' && req.method === 'GET') {
    res.writeHead(200, corsHeaders);
    res.end(JSON.stringify({ graves: fallenGraves.slice(0, 40) }));
    return;
  }

  if (url.pathname === '/api/graves' && req.method === 'POST') {
    if (!isAllowedOrigin(origin)) {
      res.writeHead(403, corsHeaders);
      res.end(JSON.stringify({ ok: false, reason: 'origin_denied' }));
      return;
    }
    const ip = getClientIp(req);
    const ipTimes = httpClaimRateByIp.get(ip) ?? [];
    if (!allowSlidingRate(ipTimes, 15, 60_000)) {
      res.writeHead(429, corsHeaders);
      res.end(JSON.stringify({ ok: false, reason: 'rate_limited' }));
      return;
    }
    httpClaimRateByIp.set(ip, ipTimes);

    let body = '';
    req.on('data', (chunk) => {
      body += chunk;
      if (body.length > 2048) req.destroy();
    });
    req.on('end', () => {
      try {
        const g = JSON.parse(body || '{}');
        const heroName = sanitizeStr(g.heroName, 18, '');
        const droppedItemId = sanitizeStr(g.droppedItemId, 40, '');
        const killerId = sanitizeStr(g.killerId, 32, 'cyclops');
        if (!heroName || !droppedItemId) {
          res.writeHead(400, corsHeaders);
          res.end(JSON.stringify({ ok: false, reason: 'invalid' }));
          return;
        }
        const entry = {
          id: `og_${Date.now()}_${crypto.randomBytes(3).toString('hex')}`,
          heroName,
          level: Math.max(1, Math.min(200, Math.floor(Number(g.level) || 1))),
          vocationId: sanitizeVoc(g.vocationId),
          floorNumber: Math.max(1, Math.min(4, Math.floor(Number(g.floorNumber) || 1))),
          killerId,
          killerName: sanitizeStr(g.killerName, 40, 'the Catacombs'),
          droppedItemId,
          goldValue: Math.max(50, Math.min(1200, Math.floor(Number(g.goldValue) || 100))),
          createdAt: Date.now(),
        };
        fallenGraves.unshift(entry);
        fallenGraves = fallenGraves.slice(0, 60);
        savePersistedGraves();
        res.writeHead(200, corsHeaders);
        res.end(JSON.stringify({ ok: true, grave: entry }));
      } catch {
        res.writeHead(400, corsHeaders);
        res.end(JSON.stringify({ ok: false, reason: 'bad_json' }));
      }
    });
    return;
  }

  if (url.pathname === '/api/graves/consecrate' && req.method === 'POST') {
    if (!isAllowedOrigin(origin)) {
      res.writeHead(403, corsHeaders);
      res.end(JSON.stringify({ ok: false, reason: 'origin_denied' }));
      return;
    }
    let body = '';
    req.on('data', (chunk) => {
      body += chunk;
      if (body.length > 1024) req.destroy();
    });
    req.on('end', () => {
      try {
        const parsed = JSON.parse(body || '{}');
        const graveId = sanitizeStr(parsed.graveId, 48, '');
        const idx = fallenGraves.findIndex((g) => g.id === graveId);
        if (idx !== -1) {
          const [removed] = fallenGraves.splice(idx, 1);
          const tribute = Math.max(25, Math.min(600, Math.round(removed.goldValue * 0.5)));
          const key = removed.heroName.toLowerCase();
          pendingTributes.set(key, Math.min(50000, (pendingTributes.get(key) || 0) + tribute));
          savePersistedGraves();
          res.writeHead(200, corsHeaders);
          res.end(JSON.stringify({ ok: true, tribute }));
          return;
        }
        res.writeHead(200, corsHeaders);
        res.end(JSON.stringify({ ok: true, tribute: 0 }));
      } catch {
        res.writeHead(400, corsHeaders);
        res.end(JSON.stringify({ ok: false }));
      }
    });
    return;
  }

  if (url.pathname === '/api/graves/tributes' && req.method === 'POST') {
    if (!isAllowedOrigin(origin)) {
      res.writeHead(403, corsHeaders);
      res.end(JSON.stringify({ ok: false, reason: 'origin_denied' }));
      return;
    }
    let body = '';
    req.on('data', (chunk) => {
      body += chunk;
      if (body.length > 1024) req.destroy();
    });
    req.on('end', () => {
      try {
        const parsed = JSON.parse(body || '{}');
        const name = sanitizeStr(parsed.name, 18, '');
        const key = name.toLowerCase();
        const record = claimedNames.get(key);
        if (record && (!parsed.token || hashToken(parsed.token) !== record.tokenHash)) {
          res.writeHead(403, corsHeaders);
          res.end(JSON.stringify({ ok: false, gold: 0 }));
          return;
        }
        const gold = pendingTributes.get(key) || 0;
        if (gold > 0) {
          pendingTributes.delete(key);
          savePersistedGraves();
        }
        res.writeHead(200, corsHeaders);
        res.end(JSON.stringify({ ok: true, gold }));
      } catch {
        res.writeHead(400, corsHeaders);
        res.end(JSON.stringify({ ok: false, gold: 0 }));
      }
    });
    return;
  }

  if (url.pathname === '/api/gauntlet/daily' && req.method === 'GET') {
    const dateKey = sanitizeStr(url.searchParams.get('date') || '', 12, '');
    const entries = Array.isArray(gauntletByDate[dateKey]) ? gauntletByDate[dateKey] : [];
    const sorted = [...entries].sort((a, b) => b.score - a.score).slice(0, 20);
    res.writeHead(200, corsHeaders);
    res.end(JSON.stringify({ dateKey, entries: sorted }));
    return;
  }

  if (url.pathname === '/api/gauntlet/daily' && req.method === 'POST') {
    if (!isAllowedOrigin(origin)) {
      res.writeHead(403, corsHeaders);
      res.end(JSON.stringify({ ok: false, reason: 'origin_denied' }));
      return;
    }
    const ip = getClientIp(req);
    const ipTimes = httpClaimRateByIp.get(ip) ?? [];
    if (!allowSlidingRate(ipTimes, 12, 60_000)) {
      res.writeHead(429, corsHeaders);
      res.end(JSON.stringify({ ok: false, reason: 'rate_limited' }));
      return;
    }
    httpClaimRateByIp.set(ip, ipTimes);

    let body = '';
    req.on('data', (chunk) => {
      body += chunk;
      if (body.length > 48_000) req.destroy();
    });
    req.on('end', () => {
      try {
        const p = JSON.parse(body || '{}');
        const dateKey = sanitizeStr(p.dateKey || '', 12, '');
        const heroName = sanitizeStr(p.heroName || '', 18, '');
        if (!/^\d{4}-\d{2}-\d{2}$/.test(dateKey) || !heroName) {
          res.writeHead(400, corsHeaders);
          res.end(JSON.stringify({ ok: false, reason: 'invalid' }));
          return;
        }
        const list = Array.isArray(gauntletByDate[dateKey]) ? gauntletByDate[dateKey] : [];
        // Enforce 1 official leaderboard entry per heroName per UTC day!
        if (list.some((e) => e.heroName.toLowerCase() === heroName.toLowerCase())) {
          const sorted = [...list].sort((a, b) => b.score - a.score);
          const rank = sorted.findIndex((e) => e.heroName.toLowerCase() === heroName.toLowerCase()) + 1;
          res.writeHead(200, corsHeaders);
          res.end(JSON.stringify({ ok: true, alreadySubmitted: true, rank, entries: sorted.slice(0, 20) }));
          return;
        }
        const rawSamples = Array.isArray(p.ghost?.samples) ? p.ghost.samples.slice(0, 960) : [];
        const cleanSamples = rawSamples
          .filter((s) => s && Number.isFinite(Number(s.t)) && Number.isFinite(Number(s.x)) && Number.isFinite(Number(s.y)))
          .map((s) => ({
            t: Math.max(0, Math.min(600, Number(s.t))),
            x: Math.max(0, Math.min(2400, Math.round(Number(s.x)))),
            y: Math.max(0, Math.min(2400, Math.round(Number(s.y)))),
            facing: sanitizeFacing(s.facing),
            floor: Math.max(1, Math.min(8, Math.floor(Number(s.floor) || 1))),
          }));

        const score = Math.max(0, Math.min(250_000, Math.floor(Number(p.score) || 0)));
        const tier = p.tier === 'gold' || p.tier === 'silver' || p.tier === 'bronze' ? p.tier : 'none';
        const entry = {
          id: `gd_${Date.now()}_${crypto.randomBytes(3).toString('hex')}`,
          dateKey,
          heroName,
          vocationId: sanitizeVoc(p.vocationId),
          score,
          tier,
          floorReached: Math.max(1, Math.min(10, Math.floor(Number(p.floorReached) || 1))),
          kills: Math.max(0, Math.min(9999, Math.floor(Number(p.kills) || 0))),
          gold: Math.max(0, Math.min(999_999, Math.floor(Number(p.gold) || 0))),
          elapsedSeconds: Math.max(0, Math.min(3600, Math.round(Number(p.elapsedSeconds) || 0))),
          bossDefeated: Boolean(p.bossDefeated),
          createdAt: Date.now(),
          ghost:
            cleanSamples.length > 2
              ? {
                  id: `gh_${Date.now()}_${crypto.randomBytes(2).toString('hex')}`,
                  heroName,
                  vocationId: sanitizeVoc(p.vocationId),
                  score,
                  tier,
                  diedAt:
                    p.ghost?.diedAt && Number.isFinite(Number(p.ghost.diedAt.x))
                      ? {
                          x: Math.round(Number(p.ghost.diedAt.x)),
                          y: Math.round(Number(p.ghost.diedAt.y)),
                          floor: Math.max(1, Math.min(8, Math.floor(Number(p.ghost.diedAt.floor) || 1))),
                          killerName: sanitizeStr(p.ghost.diedAt.killerName, 40, 'Catacombs'),
                          t: Math.max(0, Math.min(600, Number(p.ghost.diedAt.t) || 0)),
                        }
                      : undefined,
                  samples: cleanSamples,
                }
              : undefined,
        };
        list.push(entry);
        list.sort((a, b) => b.score - a.score);
        gauntletByDate[dateKey] = list.slice(0, 40);
        savePersistedGauntlet();
        const rank = gauntletByDate[dateKey].findIndex((e) => e.id === entry.id) + 1;
        res.writeHead(200, corsHeaders);
        res.end(JSON.stringify({ ok: true, rank, entries: gauntletByDate[dateKey].slice(0, 20) }));
      } catch {
        res.writeHead(400, corsHeaders);
        res.end(JSON.stringify({ ok: false, reason: 'bad_json' }));
      }
    });
    return;
  }

  res.writeHead(404, corsHeaders);
  res.end(JSON.stringify({ ok: false, reason: 'not_found' }));
});

server.on('upgrade', (req, socket) => {
  const origin = req.headers.origin;
  const key = req.headers['sec-websocket-key'];
  const ip = getClientIp(req);
  const ipCount = connectionsByIp.get(ip) ?? 0;

  if (!key || !isAllowedOrigin(origin) || clients.size >= MAX_CLIENTS || ipCount >= MAX_CLIENTS_PER_IP) {
    socket.write('HTTP/1.1 403 Forbidden\r\nConnection: close\r\n\r\n');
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
  const client = {
    id,
    ip,
    socket,
    peer: null,
    buffer: Buffer.alloc(0),
    lastSeen: Date.now(),
    chatTimes: [],
    moveTimes: [],
    profileTimes: [],
  };
  clients.set(id, client);
  connectionsByIp.set(ip, ipCount + 1);

  socket.on('data', (chunk) => {
    if (client.buffer.length + chunk.length > MAX_BUFFER_BYTES) {
      socket.destroy();
      return;
    }
    client.buffer = Buffer.concat([client.buffer, chunk]);
    processBuffer(client);
  });

  const cleanup = () => {
    if (!clients.has(id)) return;
    clients.delete(id);
    const prev = connectionsByIp.get(ip) ?? 1;
    if (prev <= 1) connectionsByIp.delete(ip);
    else connectionsByIp.set(ip, prev - 1);
    if (client.peer) {
      broadcast({ type: 'peer_leave', id }, id);
    }
  };
  socket.on('close', cleanup);
  socket.on('error', cleanup);
});

// Evict stale idle sockets cleanly every 60s
setInterval(() => {
  const now = Date.now();
  for (const c of clients.values()) {
    if (now - c.lastSeen > IDLE_TIMEOUT_MS) {
      c.socket.destroy();
    } else if (c.socket.writable) {
      try {
        c.socket.write(encodeWsFrame(Buffer.alloc(0), 0x9));
      } catch {
        // Ignore
      }
    }
  }
}, 60_000).unref();

server.listen(PORT, HOST, () => {
  console.log(
    `[SanctuaryServer] Hardened WS listening on ws://${HOST}:${PORT} (${claimedNames.size} persisted hero names)`,
  );
});
