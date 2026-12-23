#!/usr/bin/env node
/**
 * SurvivorHardcore — Hardened Real-Time Ashgate Temple Sanctuary Server
 * Implements RFC 6455 WebSockets over Node built-in `http` + `crypto`.
 *
 * Security & Anti-Cheat Hardening (Milestones 4.0 + 4.5A):
 *  - Persistent disk-backed unique hero name registry with constant-time SHA-256 token verification
 *  - Server-bound WS identity (1 join per socket, online name impersonation blocked, no client `announce`)
 *  - Authoritative UTC dateKey + server-recomputed tier & score sanity bounds on Daily Sunken Gauntlet
 *  - Non-boss killer & floor-tiered equipment allowlists + anti-self-consecration on Fallen Hero Graves
 *  - Compact async atomic disk writes (zero event-loop freeze), per-endpoint rate limits with GC,
 *    byte-bounded JSON body parsing, RFC 6455 control-frame <= 125B & slow-reader backpressure protection.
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
const TRUST_PROXY = process.env.TRUST_PROXY === '1' || process.env.TRUST_PROXY === 'true';
const WS_GUID = '258EAFA5-E914-47DA-95CA-C5AB0DC85B11';

const SANCTUARY_MIN_X = 176;
const SANCTUARY_MAX_X = 868;
const SANCTUARY_MIN_Y = 178;
const SANCTUARY_MAX_Y = 508;
const ALLOWED_EMOTES = new Set(['cheer', 'salute', 'kneel', 'toast']);
const ALLOWED_CLOAKS = new Set(['crimson', 'sapphire', 'emerald', 'amber', 'obsidian']);
const CHAT_BLOCKLIST = /\b(f+u+c+k+|s+h+i+t+|b+i+t+c+h+|n+i+g+g+[ae]+r*|f+a+g+g*o*t*|k+y+s+|c+u+n+t+)\b/gi;

const MAX_CLIENTS = 200;
const MAX_CLIENTS_PER_IP = 8;
const MAX_BUFFER_BYTES = 65536;
const MAX_FRAME_BYTES = 16384;
const MAX_CONTROL_FRAME_BYTES = 125;
const MAX_SOCKET_BACKPRESSURE = 65536;
const MAX_CLAIMED_NAMES = 50000;
const MAX_PENDING_TRIBUTES = 10000;
const IDLE_TIMEOUT_MS = 5 * 60 * 1000;
const UNJOINED_TIMEOUT_MS = 15_000;
const MIN_GRAVE_AGE_FOR_CONSECRATE_MS = 20_000;

const ALLOWED_ORIGINS = new Set(
  (
    process.env.SANCTUARY_ALLOWED_ORIGINS ||
    'http://localhost:5173,http://127.0.0.1:5173,http://localhost:4173,http://127.0.0.1:4173'
  )
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean),
);

const ALLOWED_GRAVE_KILLERS = new Set([
  'rat',
  'carrion_wyrm',
  'poison_spider',
  'skeleton',
  'minotaur_archer',
  'cyclops',
  'dread_eye',
  'giant_spider',
  'dragon',
  'vampire',
  'necromancer',
  'banshee',
  'magma_elemental',
  'venom_wyvern',
  'hellhound',
  'shadow_warlock',
]);

const ALLOWED_GRAVE_ITEMS_BY_MAX_FLOOR = new Map([
  ['serpent_sword', 1],
  ['knight_armor', 1],
  ['dragon_shield', 1],
  ['hunting_bow', 1],
  ['elven_crossbow', 1],
  ['time_ring', 1],
  ['dwarven_ring', 1],
  ['energy_ring', 1],
  ['boots_of_haste', 1],
  ['vampire_shield', 2],
  ['fire_sword', 2],
  ['wand_of_inferno', 2],
  ['stealth_ring', 2],
  ['might_ring', 2],
  ['dragon_scale_mail', 2],
  ['aegis_greatshield', 3],
  ['infernal_arbalest', 3],
  ['scepter_of_storms', 3],
  ['frostspire_rod', 3],
  ['runed_plate_armor', 3],
  ['abyssal_blade', 4],
  ['whispering_boots', 4],
]);

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const DATA_DIR = path.join(__dirname, 'data');
const NAMES_FILE = path.join(DATA_DIR, 'names.json');
const GRAVES_FILE = path.join(DATA_DIR, 'graves.json');
const GAUNTLET_FILE = path.join(DATA_DIR, 'gauntlet.json');
const OATH_FILE = path.join(DATA_DIR, 'oath.json');

let nextClientId = 1;
/** @type {Map<string, { id: string; ip: string; socket: import('node:net').Socket; peer: any; buffer: Buffer; connectedAt: number; lastSeen: number; chatTimes: number[]; moveTimes: number[]; profileTimes: number[]; pingTimes: number[] }>} */
const clients = new Map();
/** @type {Map<string, number>} */
const connectionsByIp = new Map();
/** @type {Map<string, Map<string, number[]>>} */
const rateBuckets = new Map();

/**
 * Persistent unique hero name registry:
 * lowercase key -> { name: string, tokenHash: string, claimedAt: number }
 * @type {Map<string, { name: string; tokenHash: string; claimedAt: number }>}
 */
const claimedNames = new Map();

function hashToken(token) {
  return crypto.createHash('sha256').update(String(token)).digest('hex');
}

function tokensEqual(rawToken, expectedHexHash) {
  if (typeof rawToken !== 'string' || rawToken.length < 16 || typeof expectedHexHash !== 'string') {
    return false;
  }
  const actualBuf = Buffer.from(hashToken(rawToken), 'hex');
  const expectedBuf = Buffer.from(expectedHexHash, 'hex');
  if (actualBuf.length !== expectedBuf.length || actualBuf.length === 0) return false;
  return crypto.timingSafeEqual(actualBuf, expectedBuf);
}

function getServerUtcDateKey(nowMs = Date.now()) {
  const d = new Date(nowMs);
  const y = d.getUTCFullYear();
  const m = String(d.getUTCMonth() + 1).padStart(2, '0');
  const day = String(d.getUTCDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

function computeServerGauntletTier(score) {
  if (score >= 4500) return 'gold';
  if (score >= 2600) return 'silver';
  if (score >= 1200) return 'bronze';
  return 'none';
}

function getServerGauntletStartingFloor(dateKey) {
  const [y, m, d] = dateKey.split('-').map((n) => Number(n));
  const epochDays = Math.floor(Date.UTC(y || 2026, (m || 1) - 1, d || 1) / 86_400_000);
  return ((epochDays % 3) + 3) % 3 + 1;
}

function getServerIsoWeekKey(nowMs = Date.now()) {
  const d = new Date(nowMs);
  const utc = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()));
  const dayNum = utc.getUTCDay() || 7;
  utc.setUTCDate(utc.getUTCDate() + 4 - dayNum);
  const yearStart = new Date(Date.UTC(utc.getUTCFullYear(), 0, 1));
  const weekNo = Math.ceil(((utc.getTime() - yearStart.getTime()) / 86_400_000 + 1) / 7);
  return `${utc.getUTCFullYear()}-W${String(weekNo).padStart(2, '0')}`;
}

function getWeeklyOathMetricAndGoal(weekKey) {
  let hash = 2166136261 >>> 0;
  for (let i = 0; i < weekKey.length; i++) {
    hash ^= weekKey.charCodeAt(i);
    hash = Math.imul(hash, 16777619) >>> 0;
  }
  const pool = [
    { metric: 'kills', goal: 2500 },
    { metric: 'bosses', goal: 45 },
    { metric: 'kills', goal: 3000 },
    { metric: 'bosses', goal: 50 },
  ];
  return pool[hash % pool.length];
}

// Queued async atomic JSON writer (prevents blocking the event loop on large writes!)
const pendingWrites = new Map();
function scheduleAtomicWrite(filePath, getPayloadString) {
  const existing = pendingWrites.get(filePath);
  if (existing) {
    existing.dirty = true;
    existing.getPayloadString = getPayloadString;
    return;
  }
  const state = { dirty: true, getPayloadString };
  pendingWrites.set(filePath, state);

  const flush = async () => {
    while (state.dirty) {
      state.dirty = false;
      try {
        await fs.promises.mkdir(DATA_DIR, { recursive: true });
        const tmp = `${filePath}.tmp`;
        const content = state.getPayloadString();
        await fs.promises.writeFile(tmp, content, 'utf8');
        await fs.promises.rename(tmp, filePath);
      } catch {
        // Ignore disk persistence errors in restricted environments
      }
    }
    pendingWrites.delete(filePath);
  };
  void flush();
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
  scheduleAtomicWrite(NAMES_FILE, () => JSON.stringify(Object.fromEntries(claimedNames.entries())));
}

loadPersistedNames();

/** @type {Array<{ id: string; heroName: string; level: number; vocationId: string; floorNumber: number; killerId: string; killerName: string; droppedItemId: string; goldValue: number; createdAt: number; creatorIp?: string }>} */
let fallenGraves = [];
/** @type {Map<string, { gold: number; consecrators: string[] }>} */
const pendingTributes = new Map();

function loadPersistedGraves() {
  try {
    if (!fs.existsSync(GRAVES_FILE)) return;
    const raw = JSON.parse(fs.readFileSync(GRAVES_FILE, 'utf8'));
    if (Array.isArray(raw?.graves)) {
      fallenGraves = raw.graves
        .filter(
          (g) =>
            g &&
            typeof g.id === 'string' &&
            typeof g.heroName === 'string' &&
            ALLOWED_GRAVE_KILLERS.has(g.killerId) &&
            ALLOWED_GRAVE_ITEMS_BY_MAX_FLOOR.has(g.droppedItemId),
        )
        .slice(0, 60);
    }
    if (raw?.tributes && typeof raw.tributes === 'object') {
      for (const [k, v] of Object.entries(raw.tributes)) {
        if (pendingTributes.size >= MAX_PENDING_TRIBUTES) break;
        if (typeof v === 'number') {
          const n = Math.max(0, Math.min(50000, Math.floor(v) || 0));
          if (n > 0) pendingTributes.set(k.toLowerCase(), { gold: n, consecrators: [] });
        } else if (v && typeof v === 'object') {
          const n = Math.max(0, Math.min(50000, Math.floor(Number(v.gold) || 0)));
          const consecrators = Array.isArray(v.consecrators)
            ? v.consecrators.filter((s) => typeof s === 'string').map((s) => s.slice(0, 18)).slice(0, 8)
            : [];
          if (n > 0) pendingTributes.set(k.toLowerCase(), { gold: n, consecrators });
        }
      }
    }
  } catch {
    // Ignore corrupt local grave file
  }
}

function savePersistedGraves() {
  scheduleAtomicWrite(GRAVES_FILE, () =>
    JSON.stringify({
      graves: fallenGraves.slice(0, 60).map(({ creatorIp: _ip, ...pub }) => pub),
      tributes: Object.fromEntries(pendingTributes.entries()),
    }),
  );
}

loadPersistedGraves();

/** @type {{ weekKey: string; progress: number; contributors: string[] }} */
let weeklyOathState = { weekKey: getServerIsoWeekKey(), progress: 0, contributors: [] };

function ensureCurrentWeeklyOath() {
  const wk = getServerIsoWeekKey();
  if (weeklyOathState.weekKey !== wk) {
    weeklyOathState = { weekKey: wk, progress: 0, contributors: [] };
  }
}

function loadPersistedOath() {
  try {
    if (!fs.existsSync(OATH_FILE)) return;
    const raw = JSON.parse(fs.readFileSync(OATH_FILE, 'utf8'));
    if (raw && typeof raw.weekKey === 'string' && raw.weekKey === getServerIsoWeekKey()) {
      weeklyOathState = {
        weekKey: raw.weekKey,
        progress: Math.max(0, Math.min(1_000_000, Math.floor(Number(raw.progress) || 0))),
        contributors: Array.isArray(raw.contributors)
          ? raw.contributors.filter((s) => typeof s === 'string').slice(0, 500)
          : [],
      };
    }
  } catch {
    // Ignore corrupt local oath file
  }
}

function savePersistedOath() {
  scheduleAtomicWrite(OATH_FILE, () => JSON.stringify(weeklyOathState));
}

loadPersistedOath();

/**
 * Daily Sunken Gauntlet Leaderboard + Compact Haunted Ghost Trails (keyed by UTC date YYYY-MM-DD)
 * @type {Record<string, Array<any>>}
 */
let gauntletByDate = {};

function pruneGauntletDates() {
  const today = getServerUtcDateKey();
  const validKeys = Object.keys(gauntletByDate)
    .filter((k) => /^\d{4}-\d{2}-\d{2}$/.test(k) && k <= today)
    .sort()
    .slice(-7);
  const trimmed = {};
  for (const k of validKeys) trimmed[k] = gauntletByDate[k];
  gauntletByDate = trimmed;
}

function loadPersistedGauntlet() {
  try {
    if (!fs.existsSync(GAUNTLET_FILE)) return;
    const raw = JSON.parse(fs.readFileSync(GAUNTLET_FILE, 'utf8'));
    if (raw && typeof raw === 'object') {
      gauntletByDate = raw;
      pruneGauntletDates();
    }
  } catch {
    gauntletByDate = {};
  }
}

function savePersistedGauntlet() {
  pruneGauntletDates();
  scheduleAtomicWrite(GAUNTLET_FILE, () => JSON.stringify(gauntletByDate));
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
  if (TRUST_PROXY) {
    const xff = req.headers['x-forwarded-for'];
    if (typeof xff === 'string' && xff.trim()) {
      const first = xff.split(',')[0].trim();
      if (first) return first.slice(0, 64);
    }
  }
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

function allowIpBucket(bucketName, ip, maxCount, windowMs) {
  let bucket = rateBuckets.get(bucketName);
  if (!bucket) {
    bucket = new Map();
    rateBuckets.set(bucketName, bucket);
  }
  const times = bucket.get(ip) ?? [];
  const ok = allowSlidingRate(times, maxCount, windowMs);
  bucket.set(ip, times);
  return ok;
}

function readJsonBody(req, res, corsHeaders, maxBytes, onParsed) {
  /** @type {Buffer[]} */
  const chunks = [];
  let totalBytes = 0;
  let aborted = false;

  req.on('data', (chunk) => {
    if (aborted) return;
    const buf = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk);
    totalBytes += buf.length;
    if (totalBytes > maxBytes) {
      aborted = true;
      res.writeHead(413, corsHeaders);
      res.end(JSON.stringify({ ok: false, reason: 'payload_too_large' }));
      req.destroy();
      return;
    }
    chunks.push(buf);
  });

  req.on('end', () => {
    if (aborted) return;
    try {
      const text = Buffer.concat(chunks, totalBytes).toString('utf8');
      const parsed = JSON.parse(text || '{}');
      onParsed(parsed);
    } catch {
      res.writeHead(400, corsHeaders);
      res.end(JSON.stringify({ ok: false, reason: 'bad_json' }));
    }
  });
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
  if (!client.socket.writable || client.socket.writableLength > MAX_SOCKET_BACKPRESSURE) return;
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
    if (c.socket.writableLength > MAX_SOCKET_BACKPRESSURE) {
      c.socket.destroy();
      continue;
    }
    try {
      c.socket.write(frame);
    } catch {
      // Ignore write failures
    }
  }
}

function sanitizeStr(val, maxLen, fallback = '') {
  if (typeof val !== 'string') return fallback;
  return (
    val
      .replace(/[\r\n\t\x00-\x1f\u202a-\u202e\u2066-\u2069]/g, ' ')
      .trim()
      .slice(0, maxLen) || fallback
  );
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
    if (tokensEqual(nameToken, record.tokenHash)) {
      return record.name;
    }
    return `Guest_${fallbackId.slice(-4)}`;
  }
  // Prevent impersonating another currently online player whose name wasn't registered yet
  const takenOnline = Array.from(clients.values()).some((c) => c.peer?.name?.toLowerCase() === key);
  if (takenOnline) {
    return `Guest_${fallbackId.slice(-4)}`;
  }
  return cleaned;
}

function sanitizeChatText(val) {
  const cleaned = sanitizeStr(val, 100, '');
  if (!cleaned) return '';
  return cleaned.replace(CHAT_BLOCKLIST, (m) => '*'.repeat(Math.min(6, m.length)));
}

function sanitizeCloak(val) {
  return typeof val === 'string' && ALLOWED_CLOAKS.has(val) ? val : 'crimson';
}

function sanitizePeerExtras(msg) {
  return {
    level: Math.max(1, Math.min(200, Math.floor(Number(msg.level) || 1))),
    cloakAccent: sanitizeCloak(msg.cloakAccent),
    hasKarmaHalo: Boolean(msg.hasKarmaHalo),
    hasGauntletCrown: Boolean(msg.hasGauntletCrown),
    karma: Math.max(0, Math.min(99999, Math.floor(Number(msg.karma) || 0))),
    bestFloor: Math.max(1, Math.min(4, Math.floor(Number(msg.bestFloor) || 1))),
    weaponId: sanitizeStr(msg.weaponId, 36, ''),
    armorId: sanitizeStr(msg.armorId, 36, ''),
  };
}

function emitHallHerald(text) {
  const clean = sanitizeStr(text, 160, '');
  if (!clean) return;
  broadcast({ type: 'hall_announce', text: clean });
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
    // Enforce strictly 1 join per WebSocket connection (blocks re-join chat-spam & rename bypass!)
    if (client.peer !== null) return;
    const verifiedName = resolveVerifiedHeroName(msg.name, msg.nameToken, client.id);
    const rx = Number(msg.x);
    const ry = Number(msg.y);
    const extras = sanitizePeerExtras(msg);
    client.peer = {
      id: client.id,
      name: verifiedName,
      title: sanitizeStr(msg.title, 24, ''),
      vocationId: sanitizeVoc(msg.vocationId),
      isPromoted: Boolean(msg.isPromoted),
      ...extras,
      x: Math.max(SANCTUARY_MIN_X, Math.min(SANCTUARY_MAX_X, Number.isFinite(rx) ? rx : 512)),
      y: Math.max(SANCTUARY_MIN_Y, Math.min(SANCTUARY_MAX_Y, Number.isFinite(ry) ? ry : 332)),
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
    const rx = Number(msg.x);
    const ry = Number(msg.y);
    if (Number.isFinite(rx)) client.peer.x = Math.max(SANCTUARY_MIN_X, Math.min(SANCTUARY_MAX_X, rx));
    if (Number.isFinite(ry)) client.peer.y = Math.max(SANCTUARY_MIN_Y, Math.min(SANCTUARY_MAX_Y, ry));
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
    const extras = sanitizePeerExtras(msg);
    client.peer.title = sanitizeStr(msg.title, 24, '');
    client.peer.vocationId = sanitizeVoc(msg.vocationId);
    client.peer.isPromoted = Boolean(msg.isPromoted);
    Object.assign(client.peer, extras);
    broadcast(
      {
        type: 'peer_profile',
        id: client.id,
        name: client.peer.name,
        title: client.peer.title,
        vocationId: client.peer.vocationId,
        isPromoted: client.peer.isPromoted,
        ...extras,
      },
      client.id,
    );
    return;
  }

  if (msg.type === 'emote') {
    if (!allowSlidingRate(client.chatTimes, 4, 5000)) return;
    const emote = typeof msg.emote === 'string' ? msg.emote.toLowerCase() : '';
    if (!ALLOWED_EMOTES.has(emote)) return;
    broadcast(
      {
        type: 'peer_emote',
        id: client.id,
        name: client.peer.name,
        emote,
      },
      client.id,
    );
    return;
  }

  if (msg.type === 'chat') {
    if (!allowSlidingRate(client.chatTimes, 3, 2500)) return;
    const text = sanitizeChatText(msg.text);
    if (!text) return;
    if (client.lastChatText === text && Date.now() - (client.lastChatAt || 0) < 4000) return;
    client.lastChatText = text;
    client.lastChatAt = Date.now();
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
}

function processBuffer(client) {
  let buf = client.buffer;
  while (buf.length >= 2) {
    const fin = (buf[0] & 0x80) !== 0;
    const opcode = buf[0] & 0x0f;
    const masked = (buf[1] & 0x80) !== 0;
    let payloadLen = buf[1] & 0x7f;
    let offset = 2;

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

    // RFC 6455 §5.5: Control frames (opcode >= 0x8) MUST have payload <= 125 bytes
    if ((opcode >= 0x8 && payloadLen > MAX_CONTROL_FRAME_BYTES) || payloadLen > MAX_FRAME_BYTES) {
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
      if (allowSlidingRate(client.pingTimes, 6, 10_000) && client.socket.writable) {
        client.socket.write(encodeWsFrame(payload, 0xA));
      }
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

  let url;
  try {
    url = new URL(req.url || '/', `http://${HOST}:${PORT}`);
  } catch {
    res.writeHead(400, corsHeaders);
    res.end(JSON.stringify({ ok: false, reason: 'bad_url' }));
    return;
  }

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
        pulseApi: true,
        oathApi: true,
      }),
    );
    return;
  }

  if (url.pathname === '/api/pulse' && req.method === 'GET') {
    ensureCurrentWeeklyOath();
    const todayKey = getServerUtcDateKey();
    const todayEntries = Array.isArray(gauntletByDate[todayKey]) ? gauntletByDate[todayKey] : [];
    const top = [...todayEntries].sort((a, b) => b.score - a.score)[0];
    const latest = fallenGraves[0];
    const oathSpec = getWeeklyOathMetricAndGoal(weeklyOathState.weekKey);
    res.writeHead(200, corsHeaders);
    res.end(
      JSON.stringify({
        online: clients.size,
        registeredHeroes: claimedNames.size,
        ...(top ? { topGauntlet: { heroName: top.heroName, score: top.score, vocationId: top.vocationId } } : {}),
        ...(latest
          ? {
              latestGrave: {
                heroName: latest.heroName,
                level: latest.level,
                floorNumber: latest.floorNumber,
                killerName: latest.killerName,
              },
            }
          : {}),
        worldOath: {
          weekKey: weeklyOathState.weekKey,
          progress: weeklyOathState.progress,
          goal: oathSpec.goal,
        },
      }),
    );
    return;
  }

  if (url.pathname === '/api/oath/weekly' && req.method === 'GET') {
    ensureCurrentWeeklyOath();
    const oathSpec = getWeeklyOathMetricAndGoal(weeklyOathState.weekKey);
    res.writeHead(200, corsHeaders);
    res.end(
      JSON.stringify({
        weekKey: weeklyOathState.weekKey,
        metric: oathSpec.metric,
        goal: oathSpec.goal,
        progress: weeklyOathState.progress,
        contributors: weeklyOathState.contributors.length,
      }),
    );
    return;
  }

  if (url.pathname === '/api/oath/progress' && req.method === 'POST') {
    if (!isAllowedOrigin(origin)) {
      res.writeHead(403, corsHeaders);
      res.end(JSON.stringify({ ok: false, reason: 'origin_denied' }));
      return;
    }
    if (!allowIpBucket('oath_progress', getClientIp(req), 12, 60_000)) {
      res.writeHead(429, corsHeaders);
      res.end(JSON.stringify({ ok: false, reason: 'rate_limited' }));
      return;
    }
    readJsonBody(req, res, corsHeaders, 1024, (p) => {
      ensureCurrentWeeklyOath();
      const heroName = sanitizeStr(p.heroName, 18, '');
      const record = heroName ? claimedNames.get(heroName.toLowerCase()) : null;
      if (record && !tokensEqual(p.nameToken, record.tokenHash)) {
        res.writeHead(403, corsHeaders);
        res.end(JSON.stringify({ ok: false, reason: 'unauthorized' }));
        return;
      }
      const oathSpec = getWeeklyOathMetricAndGoal(weeklyOathState.weekKey);
      const rawDelta =
        oathSpec.metric === 'bosses'
          ? Math.max(0, Math.min(4, Math.floor(Number(p.bossesDelta) || 0)))
          : Math.max(0, Math.min(250, Math.floor(Number(p.killsDelta) || 0)));
      const wasComplete = weeklyOathState.progress >= oathSpec.goal;
      if (rawDelta > 0) {
        weeklyOathState.progress = Math.min(1_000_000, weeklyOathState.progress + rawDelta);
        if (heroName && !weeklyOathState.contributors.includes(heroName) && weeklyOathState.contributors.length < 500) {
          weeklyOathState.contributors.push(heroName);
        }
        savePersistedOath();
        if (!wasComplete && weeklyOathState.progress >= oathSpec.goal) {
          emitHallHerald(`Weekly World Oath fulfilled! Ashgate united to complete ${weeklyOathState.weekKey} — claim your crest at Warden Vael!`);
        }
      }
      res.writeHead(200, corsHeaders);
      res.end(
        JSON.stringify({
          ok: true,
          progress: weeklyOathState.progress,
          goal: oathSpec.goal,
          contributors: weeklyOathState.contributors.length,
        }),
      );
    });
    return;
  }

  if (url.pathname === '/api/herald/milestone' && req.method === 'POST') {
    if (!isAllowedOrigin(origin)) {
      res.writeHead(403, corsHeaders);
      res.end(JSON.stringify({ ok: false, reason: 'origin_denied' }));
      return;
    }
    if (!allowIpBucket('herald_milestone', getClientIp(req), 6, 60_000)) {
      res.writeHead(429, corsHeaders);
      res.end(JSON.stringify({ ok: false, reason: 'rate_limited' }));
      return;
    }
    readJsonBody(req, res, corsHeaders, 1024, (p) => {
      const heroName = sanitizeStr(p.heroName, 18, '');
      const kind = sanitizeStr(p.kind, 24, '');
      const detail = sanitizeStr(p.detail, 48, '');
      if (!heroName) {
        res.writeHead(400, corsHeaders);
        res.end(JSON.stringify({ ok: false, reason: 'invalid' }));
        return;
      }
      const record = claimedNames.get(heroName.toLowerCase());
      if (record && !tokensEqual(p.nameToken, record.tokenHash)) {
        res.writeHead(403, corsHeaders);
        res.end(JSON.stringify({ ok: false, reason: 'unauthorized' }));
        return;
      }
      if (kind === 'awakening' && detail) {
        emitHallHerald(`${heroName} swore the Level 8 Oath of the ${detail}!`);
      } else if (kind === 'boss_kill' && detail) {
        emitHallHerald(`${heroName} vanquished ${detail} in the Sunken Depths!`);
      } else if (kind === 'bounty_avenged' && detail) {
        emitHallHerald(`${heroName} claimed a Revenge Bounty, avenging ${detail}!`);
      } else if (kind === 'oath_claimed' && detail) {
        emitHallHerald(`${heroName} earned the Weekly World Oath title "${detail}"!`);
      } else {
        res.writeHead(400, corsHeaders);
        res.end(JSON.stringify({ ok: false, reason: 'unknown_kind' }));
        return;
      }
      res.writeHead(200, corsHeaders);
      res.end(JSON.stringify({ ok: true }));
    });
    return;
  }

  const ip = getClientIp(req);

  if (url.pathname === '/api/names/check') {
    if (!allowIpBucket('names_check', ip, 40, 60_000)) {
      res.writeHead(429, corsHeaders);
      res.end(JSON.stringify({ ok: false, reason: 'rate_limited' }));
      return;
    }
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
    if (!allowIpBucket('names_claim', ip, 12, 60_000)) {
      res.writeHead(429, corsHeaders);
      res.end(JSON.stringify({ ok: false, reason: 'rate_limited' }));
      return;
    }

    readJsonBody(req, res, corsHeaders, 2048, (parsed) => {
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
        if (tokensEqual(parsed.token, existing.tokenHash)) {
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
    });
    return;
  }

  if (url.pathname === '/api/graves' && req.method === 'GET') {
    if (!allowIpBucket('graves_get', ip, 30, 60_000)) {
      res.writeHead(429, corsHeaders);
      res.end(JSON.stringify({ ok: false, reason: 'rate_limited' }));
      return;
    }
    const pubGraves = fallenGraves.slice(0, 40).map(({ creatorIp: _ip, ...pub }) => pub);
    res.writeHead(200, corsHeaders);
    res.end(JSON.stringify({ graves: pubGraves }));
    return;
  }

  if (url.pathname === '/api/graves' && req.method === 'POST') {
    if (!isAllowedOrigin(origin)) {
      res.writeHead(403, corsHeaders);
      res.end(JSON.stringify({ ok: false, reason: 'origin_denied' }));
      return;
    }
    if (!allowIpBucket('graves_post', ip, 10, 60_000)) {
      res.writeHead(429, corsHeaders);
      res.end(JSON.stringify({ ok: false, reason: 'rate_limited' }));
      return;
    }

    readJsonBody(req, res, corsHeaders, 2048, (g) => {
      const heroName = sanitizeStr(g.heroName, 18, '');
      const floorNumber = Math.max(1, Math.min(4, Math.floor(Number(g.floorNumber) || 1)));
      const droppedItemId = sanitizeStr(g.droppedItemId, 40, '');
      const killerId = sanitizeStr(g.killerId, 32, 'cyclops');
      const itemMinFloor = ALLOWED_GRAVE_ITEMS_BY_MAX_FLOOR.get(droppedItemId);

      // Strict non-boss monster allowlist & floor-tiered equipment allowlist!
      if (!heroName || !ALLOWED_GRAVE_KILLERS.has(killerId) || itemMinFloor === undefined || itemMinFloor > floorNumber) {
        res.writeHead(400, corsHeaders);
        res.end(JSON.stringify({ ok: false, reason: 'invalid' }));
        return;
      }

      // If heroName is registered, verify caller owns its token!
      const record = claimedNames.get(heroName.toLowerCase());
      if (record && !tokensEqual(g.nameToken, record.tokenHash)) {
        res.writeHead(403, corsHeaders);
        res.end(JSON.stringify({ ok: false, reason: 'unauthorized' }));
        return;
      }

      const level = Math.max(1, Math.min(200, Math.floor(Number(g.level) || 1)));
      // Server-bounded goldValue based on floor & level (prevents forged 1200 gp Floor -1 graves!)
      const maxFloorGold = floorNumber * 220 + level * 10;
      const clientGold = Math.floor(Number(g.goldValue) || 100);
      const goldValue = Math.max(50, Math.min(Math.min(1000, maxFloorGold), clientGold));

      const entry = {
        id: `og_${Date.now()}_${crypto.randomBytes(3).toString('hex')}`,
        heroName,
        level,
        vocationId: sanitizeVoc(g.vocationId),
        floorNumber,
        killerId,
        killerName: sanitizeStr(g.killerName, 40, 'the Catacombs'),
        droppedItemId,
        goldValue,
        createdAt: Date.now(),
        creatorIp: ip,
      };
      fallenGraves.unshift(entry);
      fallenGraves = fallenGraves.slice(0, 60);
      savePersistedGraves();
      const { creatorIp: _ip, ...pub } = entry;
      res.writeHead(200, corsHeaders);
      res.end(JSON.stringify({ ok: true, grave: pub }));
    });
    return;
  }

  if (url.pathname === '/api/graves/consecrate' && req.method === 'POST') {
    if (!isAllowedOrigin(origin)) {
      res.writeHead(403, corsHeaders);
      res.end(JSON.stringify({ ok: false, reason: 'origin_denied' }));
      return;
    }
    if (!allowIpBucket('graves_consecrate', ip, 12, 60_000)) {
      res.writeHead(429, corsHeaders);
      res.end(JSON.stringify({ ok: false, reason: 'rate_limited' }));
      return;
    }

    readJsonBody(req, res, corsHeaders, 1024, (parsed) => {
      const graveId = sanitizeStr(parsed.graveId, 48, '');
      const consecratorName = sanitizeStr(parsed.consecratorName, 18, '');
      const idx = fallenGraves.findIndex((g) => g.id === graveId);
      if (idx === -1) {
        res.writeHead(200, corsHeaders);
        res.end(JSON.stringify({ ok: true, tribute: 0 }));
        return;
      }
      const target = fallenGraves[idx];
      // Block self-consecration gold farming (same hero, same IP, or freshly minted <20s grave!)
      const sameHero = consecratorName && consecratorName.toLowerCase() === target.heroName.toLowerCase();
      const sameIp = target.creatorIp && target.creatorIp === ip;
      const tooFresh = Date.now() - (target.createdAt || 0) < MIN_GRAVE_AGE_FOR_CONSECRATE_MS;
      if (sameHero || sameIp || tooFresh) {
        res.writeHead(200, corsHeaders);
        res.end(JSON.stringify({ ok: true, tribute: 0 }));
        return;
      }

      const [removed] = fallenGraves.splice(idx, 1);
      const tribute = Math.max(25, Math.min(500, Math.round(removed.goldValue * 0.5)));
      const key = removed.heroName.toLowerCase();
      const rescuerLabel = consecratorName || 'A fellow delver';
      if (claimedNames.has(key)) {
        if (!pendingTributes.has(key) && pendingTributes.size >= MAX_PENDING_TRIBUTES) {
          const oldestKey = pendingTributes.keys().next().value;
          if (oldestKey) pendingTributes.delete(oldestKey);
        }
        const prev = pendingTributes.get(key) || { gold: 0, consecrators: [] };
        const nextConsecrators = prev.consecrators.includes(rescuerLabel)
          ? prev.consecrators
          : [...prev.consecrators, rescuerLabel].slice(-8);
        pendingTributes.set(key, {
          gold: Math.min(50000, prev.gold + tribute),
          consecrators: nextConsecrators,
        });
      }
      savePersistedGraves();
      emitHallHerald(
        `${rescuerLabel} consecrated ${removed.heroName}'s Fallen Hero Grave on Floor -${removed.floorNumber} (+${tribute} gp tribute)!`,
      );
      res.writeHead(200, corsHeaders);
      res.end(JSON.stringify({ ok: true, tribute }));
    });
    return;
  }

  if (url.pathname === '/api/graves/tributes' && req.method === 'POST') {
    if (!isAllowedOrigin(origin)) {
      res.writeHead(403, corsHeaders);
      res.end(JSON.stringify({ ok: false, reason: 'origin_denied' }));
      return;
    }
    if (!allowIpBucket('graves_tributes', ip, 12, 60_000)) {
      res.writeHead(429, corsHeaders);
      res.end(JSON.stringify({ ok: false, gold: 0, reason: 'rate_limited' }));
      return;
    }

    readJsonBody(req, res, corsHeaders, 1024, (parsed) => {
      const name = sanitizeStr(parsed.name, 18, '');
      const key = name.toLowerCase();
      const record = claimedNames.get(key);
      // Require registered hero + matching token so strangers can never steal tributes!
      if (!record || !tokensEqual(parsed.token, record.tokenHash)) {
        res.writeHead(403, corsHeaders);
        res.end(JSON.stringify({ ok: false, gold: 0 }));
        return;
      }
      const entry = pendingTributes.get(key);
      const gold = entry?.gold || 0;
      const consecrators = entry?.consecrators || [];
      if (gold > 0) {
        pendingTributes.delete(key);
        savePersistedGraves();
      }
      res.writeHead(200, corsHeaders);
      res.end(JSON.stringify({ ok: true, gold, consecrators }));
    });
    return;
  }

  if (url.pathname === '/api/gauntlet/daily' && req.method === 'GET') {
    if (!allowIpBucket('gauntlet_get', ip, 30, 60_000)) {
      res.writeHead(429, corsHeaders);
      res.end(JSON.stringify({ ok: false, reason: 'rate_limited' }));
      return;
    }
    const reqDate = sanitizeStr(url.searchParams.get('date') || '', 12, '');
    const dateKey = /^\d{4}-\d{2}-\d{2}$/.test(reqDate) ? reqDate : getServerUtcDateKey();
    const entries = Array.isArray(gauntletByDate[dateKey]) ? gauntletByDate[dateKey] : [];
    const sorted = [...entries]
      .sort((a, b) => b.score - a.score)
      .slice(0, 20)
      .map((e, idx) => (idx < 3 ? e : { ...e, ghost: undefined }));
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
    if (!allowIpBucket('gauntlet_post', ip, 10, 60_000)) {
      res.writeHead(429, corsHeaders);
      res.end(JSON.stringify({ ok: false, reason: 'rate_limited' }));
      return;
    }

    readJsonBody(req, res, corsHeaders, 48_000, (p) => {
      const serverToday = getServerUtcDateKey();
      const dateKey = sanitizeStr(p.dateKey || '', 12, '');
      const heroName = sanitizeStr(p.heroName || '', 18, '');
      // Enforce authoritative server UTC dateKey (blocks future-date wipe DoS!)
      if (dateKey !== serverToday || !heroName) {
        res.writeHead(400, corsHeaders);
        res.end(JSON.stringify({ ok: false, reason: 'invalid_date_or_name' }));
        return;
      }

      // Prevent impersonating another player's claimed hero name on the daily leaderboard!
      const record = claimedNames.get(heroName.toLowerCase());
      if (record && !tokensEqual(p.nameToken, record.tokenHash)) {
        res.writeHead(403, corsHeaders);
        res.end(JSON.stringify({ ok: false, reason: 'unauthorized' }));
        return;
      }

      const list = Array.isArray(gauntletByDate[dateKey]) ? gauntletByDate[dateKey] : [];
      if (list.some((e) => e.heroName.toLowerCase() === heroName.toLowerCase())) {
        const sorted = [...list].sort((a, b) => b.score - a.score);
        const rank = sorted.findIndex((e) => e.heroName.toLowerCase() === heroName.toLowerCase()) + 1;
        res.writeHead(200, corsHeaders);
        res.end(
          JSON.stringify({
            ok: true,
            alreadySubmitted: true,
            rank,
            entries: sorted.slice(0, 20).map((e, i) => (i < 3 ? e : { ...e, ghost: undefined })),
          }),
        );
        return;
      }

      const rawSamples = Array.isArray(p.ghost?.samples) ? p.ghost.samples.slice(0, 960) : [];
      const cleanSamples = [];
      let lastT = -1;
      for (const s of rawSamples) {
        if (!s || !Number.isFinite(Number(s.t)) || !Number.isFinite(Number(s.x)) || !Number.isFinite(Number(s.y))) {
          continue;
        }
        const t = Math.max(0, Math.min(600, Number(s.t)));
        if (t < lastT) continue;
        lastT = t;
        cleanSamples.push({
          t,
          x: Math.max(0, Math.min(2400, Math.round(Number(s.x)))),
          y: Math.max(0, Math.min(2400, Math.round(Number(s.y)))),
          facing: sanitizeFacing(s.facing),
          floor: Math.max(1, Math.min(8, Math.floor(Number(s.floor) || 1))),
        });
      }

      const startingFloor = getServerGauntletStartingFloor(dateKey);
      const elapsedSeconds = Math.max(1, Math.min(1800, Math.round(Number(p.elapsedSeconds) || 0)));
      // Trajectory plausibility: if ghost samples exist, enforce span matches elapsed time within tolerance
      if (cleanSamples.length >= 4) {
        const span = cleanSamples[cleanSamples.length - 1].t - cleanSamples[0].t;
        if (span > elapsedSeconds + 15) {
          res.writeHead(400, corsHeaders);
          res.end(JSON.stringify({ ok: false, reason: 'invalid_trajectory' }));
          return;
        }
      }
      // Realistic per-second combat/loot ceilings preventing spoofed 2500-kill / 100k-gold POSTs
      const maxPlausibleKills = Math.min(1400, Math.floor(elapsedSeconds * 3.2 + 25));
      const maxPlausibleGold = Math.min(18_000, Math.floor(elapsedSeconds * 28 + 300));
      const kills = Math.max(0, Math.min(maxPlausibleKills, Math.floor(Number(p.kills) || 0)));
      const gold = Math.max(0, Math.min(maxPlausibleGold, Math.floor(Number(p.gold) || 0)));
      const floorReached = Math.max(startingFloor, Math.min(startingFloor + 4, Math.floor(Number(p.floorReached) || startingFloor)));
      const bossDefeated = Boolean(p.bossDefeated) && elapsedSeconds >= 45;
      const extracted = Boolean(p.extracted) && bossDefeated;

      // Server-recomputed score matching `src/data/gauntlet.ts:computeGauntletScore` 1:1!
      const floorsCleared = Math.max(0, floorReached - startingFloor) + (bossDefeated ? 1 : 0);
      const killPts = kills * 18;
      const goldPts = Math.round(gold * 2);
      const bossPts = bossDefeated ? 2500 : 0;
      const floorPts = floorsCleared * 900;
      const extractPts = extracted ? 600 : 0;
      const speedBonus = bossDefeated
        ? Math.max(0, Math.round((240 - Math.min(240, elapsedSeconds)) * 6))
        : 0;
      const computedScore = Math.max(0, killPts + goldPts + bossPts + floorPts + extractPts + speedBonus);
      const clientScore = Math.max(0, Math.floor(Number(p.score) || 0));
      const score = Math.min(computedScore, clientScore > 0 ? clientScore : computedScore);
      // Recompute tier strictly server-side from validated score!
      const tier = computeServerGauntletTier(score);

      const rd = p.ghost?.diedAt;
      const cleanDiedAt =
        rd && Number.isFinite(Number(rd.x)) && Number.isFinite(Number(rd.y))
          ? {
              x: Math.max(0, Math.min(2400, Math.round(Number(rd.x)))),
              y: Math.max(0, Math.min(2400, Math.round(Number(rd.y)))),
              floor: Math.max(1, Math.min(8, Math.floor(Number(rd.floor) || 1))),
              killerName: sanitizeStr(rd.killerName, 40, 'Catacombs'),
              t: Math.max(0, Math.min(600, Number(rd.t) || 0)),
            }
          : undefined;

      const entry = {
        id: `gd_${Date.now()}_${crypto.randomBytes(3).toString('hex')}`,
        dateKey,
        heroName,
        vocationId: sanitizeVoc(p.vocationId),
        score,
        tier,
        floorReached,
        kills,
        gold,
        elapsedSeconds,
        bossDefeated,
        createdAt: Date.now(),
        ghost:
          cleanSamples.length > 2
            ? {
                id: `gh_${Date.now()}_${crypto.randomBytes(2).toString('hex')}`,
                heroName,
                vocationId: sanitizeVoc(p.vocationId),
                score,
                tier,
                diedAt: cleanDiedAt,
                samples: cleanSamples,
              }
            : undefined,
      };
      list.push(entry);
      list.sort((a, b) => b.score - a.score);
      gauntletByDate[dateKey] = list.slice(0, 40);
      savePersistedGauntlet();
      const rank = gauntletByDate[dateKey].findIndex((e) => e.id === entry.id) + 1;
      if (rank === 1 && score >= 1200) {
        emitHallHerald(
          `${heroName} claimed #1 on today's Daily Sunken Gauntlet (${score.toLocaleString()} pts)!`,
        );
      }
      res.writeHead(200, corsHeaders);
      res.end(
        JSON.stringify({
          ok: true,
          rank,
          entries: gauntletByDate[dateKey].slice(0, 20).map((e, i) => (i < 3 ? e : { ...e, ghost: undefined })),
        }),
      );
    });
    return;
  }

  res.writeHead(404, corsHeaders);
  res.end(JSON.stringify({ ok: false, reason: 'not_found' }));
});

server.requestTimeout = 10_000;
server.headersTimeout = 5_000;

server.on('upgrade', (req, socket) => {
  const origin = req.headers.origin;
  const key = req.headers['sec-websocket-key'];
  const upgradeHeader = String(req.headers.upgrade || '').toLowerCase();
  const wsVersion = String(req.headers['sec-websocket-version'] || '');
  const ip = getClientIp(req);
  const ipCount = connectionsByIp.get(ip) ?? 0;

  if (
    !key ||
    upgradeHeader !== 'websocket' ||
    wsVersion !== '13' ||
    !isAllowedOrigin(origin) ||
    clients.size >= MAX_CLIENTS ||
    ipCount >= MAX_CLIENTS_PER_IP
  ) {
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
  const now = Date.now();
  const client = {
    id,
    ip,
    socket,
    peer: null,
    buffer: Buffer.alloc(0),
    connectedAt: now,
    lastSeen: now,
    chatTimes: [],
    moveTimes: [],
    profileTimes: [],
    pingTimes: [],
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

// Evict stale idle / unjoined sockets & prune expired rate-limit IP entries cleanly every 60s
setInterval(() => {
  const now = Date.now();
  for (const c of clients.values()) {
    if (
      now - c.lastSeen > IDLE_TIMEOUT_MS ||
      (!c.peer && now - c.connectedAt > UNJOINED_TIMEOUT_MS)
    ) {
      c.socket.destroy();
    } else if (c.socket.writable) {
      try {
        c.socket.write(encodeWsFrame(Buffer.alloc(0), 0x9));
      } catch {
        // Ignore
      }
    }
  }
  for (const [bName, bucket] of rateBuckets) {
    for (const [ipKey, times] of bucket) {
      while (times.length > 0 && now - times[0] > 60_000) times.shift();
      if (times.length === 0) bucket.delete(ipKey);
    }
    if (bucket.size === 0) rateBuckets.delete(bName);
  }
}, 60_000).unref();

server.listen(PORT, HOST, () => {
  console.log(
    `[SanctuaryServer] Hardened WS listening on ws://${HOST}:${PORT} (${claimedNames.size} persisted hero names)`,
  );
});
