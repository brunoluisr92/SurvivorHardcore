import type { Direction4, VocationId } from '../data/types';
import type { RunSummary } from '../sim/engine';

export type SanctuaryStationId =
  | 'vault'
  | 'merchant'
  | 'vocation'
  | 'blessings'
  | 'forge'
  | 'gauntlet'
  | 'bestiary'
  | 'stairs';

export interface SanctuaryPeer {
  id: string;
  name: string;
  title?: string;
  vocationId: VocationId;
  isPromoted?: boolean;
  isRemotePlayer?: boolean;
  x: number;
  y: number;
  facing: Direction4;
  isMoving: boolean;
  animTimer: number;
  isNpc?: boolean;
  speechText?: string;
  speechRemaining: number;
  /** Target patrol or network interpolation coordinates */
  targetX: number;
  targetY: number;
  waitTimer: number;
  chatTimer: number;
}

export interface SanctuaryChatMessage {
  id: number;
  sender: string;
  tone: 'player' | 'npc' | 'adventurer' | 'system' | 'announce';
  text: string;
}

export interface LocalPlayerSyncState {
  name: string;
  nameToken?: string;
  title: string;
  vocationId: VocationId;
  isPromoted: boolean;
  x: number;
  y: number;
  facing: Direction4;
  isMoving: boolean;
}

/**
 * Pluggable transport interface for Ashgate Temple Sanctuary presence & chat.
 * Backed by `HybridSanctuaryTransport` (live WebSocket multiplayer server with automatic
 * seamless fallback to `LocalSanctuaryTransport` when offline!).
 */
export interface SanctuaryPresenceTransport {
  getPeers(): SanctuaryPeer[];
  getMessages(): SanctuaryChatMessage[];
  getConnectionMode(): 'online' | 'local';
  getHallCount(): number;
  sendPlayerChat(playerName: string, text: string): { openStation?: SanctuaryStationId };
  syncLocalPlayer(state: LocalPlayerSyncState): void;
  broadcastAnnouncement(text: string): void;
  tick(dt: number): void;
  destroy(): void;
}

const WAYPOINTS: Array<{ x: number; y: number }> = [
  { x: 256, y: 318 },
  { x: 342, y: 248 },
  { x: 512, y: 236 },
  { x: 512, y: 332 },
  { x: 716, y: 306 },
  { x: 512, y: 422 },
  { x: 368, y: 386 },
  { x: 654, y: 386 },
];

const ADVENTURER_LINES = [
  'Stand diagonally against Dragons or their Fire Wave will fry you!',
  'Reach Level 8 in the Catacombs to awaken your permanent Vocation at the Oracle!',
  'Buying Amulet of Loss 650 gp — never descending unprotected again.',
  'Just extracted a Vampire Shield from Floor -2 Cursed Necropolis!',
  'Watch out for Dread Eyes... they drained my Arcane Shield to 0 MP.',
  'Tip: Master a species in your Bestiary Tome for +10% damage & +15% rare loot!',
  'Briar Wall seals catacomb corridors without spending runes!',
  'Priestess Lyssa sells the Phoenix Blessing—saved my life in Obsidian Caldera!',
];

function createNpcPeers(): SanctuaryPeer[] {
  return [
    {
      id: 'npc_aldric',
      name: 'Merchant Aldric',
      vocationId: 'sorcerer',
      x: 862,
      y: 318,
      facing: 'left',
      isMoving: false,
      animTimer: 0,
      isNpc: true,
      speechText: 'Frost Nova, Vitality Runes & Amulet of Loss! Say "trade" or click my stall.',
      speechRemaining: 6.5,
      targetX: 862,
      targetY: 318,
      waitTimer: 999,
      chatTimer: 18,
    },
    {
      id: 'npc_lyssa',
      name: 'Priestess Lyssa',
      vocationId: 'druid',
      x: 782,
      y: 214,
      facing: 'left',
      isMoving: false,
      animTimer: 0,
      isNpc: true,
      speechRemaining: 0,
      targetX: 782,
      targetY: 214,
      waitTimer: 999,
      chatTimer: 26,
    },
    {
      id: 'npc_vorak',
      name: 'Blacksmith Vorak',
      vocationId: 'knight',
      x: 290,
      y: 222,
      facing: 'right',
      isMoving: false,
      animTimer: 0,
      isNpc: true,
      speechRemaining: 0,
      targetX: 290,
      targetY: 222,
      waitTimer: 999,
      chatTimer: 24,
    },
    {
      id: 'npc_chronicler',
      name: 'Warden Vael',
      vocationId: 'sorcerer',
      x: 766,
      y: 486,
      facing: 'right',
      isMoving: false,
      animTimer: 0,
      isNpc: true,
      speechRemaining: 0,
      targetX: 766,
      targetY: 486,
      waitTimer: 999,
      chatTimer: 21,
    },
  ];
}

export class LocalSanctuaryTransport implements SanctuaryPresenceTransport {
  protected npcPeers: SanctuaryPeer[] = [];
  protected ambientPeers: SanctuaryPeer[] = [];
  protected messages: SanctuaryChatMessage[] = [];
  protected nextMsgId = 1;
  private lineCursor = 0;

  constructor(runHistory: RunSummary[] = []) {
    this.npcPeers = createNpcPeers();

    const roster: Array<{ name: string; voc: VocationId; x: number; y: number }> = [
      { name: 'Sir Gareth', voc: 'knight', x: 312, y: 296 },
      { name: 'Lyra Ember', voc: 'sorcerer', x: 642, y: 254 },
      { name: 'Kaelen Swift', voc: 'paladin', x: 408, y: 394 },
      { name: 'Sylva Frost', voc: 'druid', x: 636, y: 382 },
    ];

    if (runHistory.length > 0) {
      const top = runHistory[0]!;
      roster[0] = {
        name: `Echo Lv.${top.level}`,
        voc: top.vocationId,
        x: 312,
        y: 296,
      };
    }

    roster.forEach((r, idx) => {
      const wp = WAYPOINTS[(idx * 2 + 1) % WAYPOINTS.length]!;
      this.ambientPeers.push({
        id: `adv_${idx}`,
        name: r.name,
        vocationId: r.voc,
        x: r.x,
        y: r.y,
        facing: idx % 2 === 0 ? 'right' : 'left',
        isMoving: false,
        animTimer: idx * 1.1,
        speechRemaining: 0,
        targetX: wp.x,
        targetY: wp.y,
        waitTimer: 1.5 + idx * 1.4,
        chatTimer: 7.0 + idx * 9.5,
      });
    });

    this.pushMessage(
      'Sanctuary',
      'system',
      'Welcome to Ashgate Temple Sanctuary! Walk with WASD, press [E] at stations, or type "hi", "trade", "forge", "gauntlet", "bless", "bestiary", or "help".',
    );
  }

  protected pushMessage(sender: string, tone: SanctuaryChatMessage['tone'], text: string): void {
    this.messages.push({ id: this.nextMsgId++, sender, tone, text });
    if (this.messages.length > 44) {
      this.messages.shift();
    }
  }

  getConnectionMode(): 'online' | 'local' {
    return 'local';
  }

  getPeers(): SanctuaryPeer[] {
    return [...this.npcPeers, ...this.ambientPeers];
  }

  getHallCount(): number {
    return this.getPeers().length + 1;
  }

  getMessages(): SanctuaryChatMessage[] {
    return this.messages;
  }

  syncLocalPlayer(_state: LocalPlayerSyncState): void {
    // No-op in offline local transport
  }

  broadcastAnnouncement(text: string): void {
    this.pushMessage('Hall Herald', 'announce', text);
  }

  protected handleLocalCommand(playerName: string, text: string): { openStation?: SanctuaryStationId } {
    const lower = text.toLowerCase();
    const aldric = this.npcPeers.find((p) => p.id === 'npc_aldric');
    const lyssa = this.npcPeers.find((p) => p.id === 'npc_lyssa');

    if (lower === 'hi' || lower === 'hello' || lower === 'hail') {
      const reply = `Greetings, ${playerName}! Step up to my stall or say "trade" to stock up before descending.`;
      if (aldric) {
        aldric.speechText = reply;
        aldric.speechRemaining = 5.5;
      }
      this.pushMessage('Merchant Aldric', 'npc', reply);
      return {};
    }

    if (lower === 'trade' || lower === 'buy' || lower === 'shop' || lower === 'offer') {
      const reply = 'Finest potions, runes, and Amulets of Loss in Ashgate—take a look!';
      if (aldric) {
        aldric.speechText = reply;
        aldric.speechRemaining = 4.5;
      }
      this.pushMessage('Merchant Aldric', 'npc', reply);
      return { openStation: 'merchant' };
    }

    if (lower === 'vault' || lower === 'depot' || lower === 'stash') {
      this.pushMessage('Sanctuary', 'system', 'Opening your Iron Depot Vault...');
      return { openStation: 'vault' };
    }

    if (lower === 'vocation' || lower === 'class' || lower === 'altar' || lower === 'promote') {
      this.pushMessage('Sanctuary', 'system', 'Approaching the Vocation & Promotion Altar...');
      return { openStation: 'vocation' };
    }

    if (lower === 'bless' || lower === 'blessing' || lower === 'blessings' || lower === 'lyssa' || lower === 'phoenix') {
      const reply = 'May Ashgate shield your soul—choose your Temple Blessings before descending.';
      if (lyssa) {
        lyssa.speechText = reply;
        lyssa.speechRemaining = 5.0;
      }
      this.pushMessage('Priestess Lyssa', 'npc', reply);
      return { openStation: 'blessings' };
    }

    if (lower === 'bestiary' || lower === 'codex' || lower === 'tome' || lower === 'charms') {
      this.pushMessage('Sanctuary', 'system', 'Opening your Bestiary & Relic Codex Tome...');
      return { openStation: 'bestiary' };
    }

    if (lower === 'forge' || lower === 'vorak' || lower === 'imbue' || lower === 'salvage' || lower === 'anvil') {
      const reply = 'Bring me duplicate relics or Boss Embers — we will temper steel worthy of the Abyss!';
      const vorak = this.npcPeers.find((p) => p.id === 'npc_vorak');
      if (vorak) {
        vorak.speechText = reply;
        vorak.speechRemaining = 5.0;
      }
      this.pushMessage('Blacksmith Vorak', 'npc', reply);
      return { openStation: 'forge' };
    }

    if (
      lower === 'gauntlet' ||
      lower === 'daily' ||
      lower === 'seed' ||
      lower === 'ghost' ||
      lower === 'ghosts' ||
      lower === 'obelisk' ||
      lower === 'chronicler' ||
      lower === 'vael'
    ) {
      const reply = 'One daily seed, one mirrored kit, zero vault risk — race the Haunted Ghosts for the Champion Crown!';
      const chronicler = this.npcPeers.find((p) => p.id === 'npc_chronicler');
      if (chronicler) {
        chronicler.speechText = reply;
        chronicler.speechRemaining = 5.2;
      }
      this.pushMessage('Warden Vael', 'npc', reply);
      return { openStation: 'gauntlet' };
    }

    if (lower === 'descend' || lower === 'hunt') {
      return { openStation: 'stairs' };
    }

    if (lower === 'heal' || lower === 'exura') {
      const reply = 'The Temple Altar keeps every adventurer at full health & mana inside these walls!';
      if (aldric) {
        aldric.speechText = reply;
        aldric.speechRemaining = 5.0;
      }
      this.pushMessage('Merchant Aldric', 'npc', reply);
      return {};
    }

    if (lower === 'help') {
      this.pushMessage(
        'Sanctuary',
        'system',
        'Commands: "hi", "trade", "vault", "forge", "gauntlet", "vocation", "bless", "bestiary", "descend", "heal" — or press [E] at any station.',
      );
      return {};
    }

    return {};
  }

  sendPlayerChat(playerName: string, rawText: string): { openStation?: SanctuaryStationId } {
    const text = rawText.trim();
    if (!text) return {};
    this.pushMessage(playerName, 'player', text);
    return this.handleLocalCommand(playerName, text);
  }

  protected tickNpcs(dt: number): void {
    for (const peer of this.npcPeers) {
      if (peer.speechRemaining > 0) {
        peer.speechRemaining = Math.max(0, peer.speechRemaining - dt);
        if (peer.speechRemaining === 0) peer.speechText = undefined;
      }
      peer.chatTimer -= dt;
      if (peer.chatTimer <= 0) {
        peer.chatTimer =
          peer.id === 'npc_lyssa'
            ? 28
            : peer.id === 'npc_chronicler'
              ? 27
              : peer.id === 'npc_vorak'
                ? 25
                : 22;
        peer.speechText =
          peer.id === 'npc_lyssa'
            ? 'Seek the Phoenix & Preservation Blessings before Floors -2 to -4!'
            : peer.id === 'npc_vorak'
              ? 'Salvage duplicate relics into Abyssal Dust — say "forge" anytime!'
              : peer.id === 'npc_chronicler'
                ? 'Today’s Sunken Seed awaits — say "gauntlet" or "seed" to race the Haunted Ghosts!'
                : 'Fresh Frost Nova & Vitality Runes! Say "trade" anytime.';
        peer.speechRemaining = 5.0;
      }
    }
  }

  tick(dt: number): void {
    this.tickNpcs(dt);

    for (const peer of this.ambientPeers) {
      if (peer.speechRemaining > 0) {
        peer.speechRemaining = Math.max(0, peer.speechRemaining - dt);
        if (peer.speechRemaining === 0) peer.speechText = undefined;
      }

      peer.chatTimer -= dt;
      if (peer.chatTimer <= 0) {
        const anotherSpeaking = this.ambientPeers.some(
          (p) => p.id !== peer.id && p.speechRemaining > 0,
        );
        if (anotherSpeaking) {
          peer.chatTimer = 3.2;
        } else {
          peer.chatTimer = 20 + ((this.lineCursor * 4) % 9);
          const line = ADVENTURER_LINES[this.lineCursor % ADVENTURER_LINES.length]!;
          this.lineCursor += 1;
          peer.speechText = line;
          peer.speechRemaining = 5.2;
          this.pushMessage(peer.name, 'adventurer', line);
        }
      }

      if (peer.waitTimer > 0) {
        peer.waitTimer -= dt;
        peer.isMoving = false;
        continue;
      }

      const dx = peer.targetX - peer.x;
      const dy = peer.targetY - peer.y;
      const dist = Math.hypot(dx, dy);
      if (dist < 8) {
        peer.isMoving = false;
        peer.waitTimer = 2.6 + (this.lineCursor % 4) * 0.9;
        const nextWp = WAYPOINTS[Math.floor(Math.random() * WAYPOINTS.length)]!;
        peer.targetX = nextWp.x + (Math.random() - 0.5) * 28;
        peer.targetY = nextWp.y + (Math.random() - 0.5) * 22;
      } else {
        const speed = 52;
        const nx = dx / dist;
        const ny = dy / dist;
        peer.x += nx * speed * dt;
        peer.y += ny * speed * dt;
        peer.isMoving = true;
        peer.animTimer += dt;
        peer.facing = Math.abs(nx) >= Math.abs(ny) ? (nx > 0 ? 'right' : 'left') : ny > 0 ? 'down' : 'up';
      }
    }
  }

  destroy(): void {
    // No network resources to release
  }
}

/**
 * Live WebSocket Multiplayer Sanctuary Transport with seamless offline fallback!
 * Connects to `wsUrl` (default `ws://127.0.0.1:8787` or `VITE_SANCTUARY_WS_URL`).
 * When connected, renders real remote human players alongside Merchant Aldric & Priestess Lyssa;
 * when offline, gracefully runs `LocalSanctuaryTransport` ambient adventurers with zero errors.
 */
export class HybridSanctuaryTransport extends LocalSanctuaryTransport {
  private ws: WebSocket | null = null;
  private online = false;
  private remotePeers = new Map<string, SanctuaryPeer>();
  private lastLocalState: LocalPlayerSyncState | null = null;
  private lastMoveSentAt = 0;
  private lastProfileKey = '';
  private destroyed = false;
  private wsUrl: string;

  constructor(runHistory: RunSummary[] = [], wsUrl?: string) {
    super(runHistory);
    const envUrl =
      typeof import.meta !== 'undefined' &&
      (import.meta as unknown as { env?: Record<string, string | undefined> }).env?.VITE_SANCTUARY_WS_URL;
    this.wsUrl = wsUrl || envUrl || 'ws://127.0.0.1:8787';
    this.connect();
  }

  private connect(): void {
    if (this.destroyed || typeof WebSocket === 'undefined') return;
    try {
      const ws = new WebSocket(this.wsUrl);
      this.ws = ws;

      ws.addEventListener('open', () => {
        if (this.destroyed) {
          ws.close();
          return;
        }
        this.online = true;
        this.pushMessage('Sanctuary', 'system', 'Connected to Live Ashgate Sanctuary Hall!');
        if (this.lastLocalState) {
          this.sendWs({ type: 'join', ...this.lastLocalState });
          this.lastProfileKey = `${this.lastLocalState.name}|${this.lastLocalState.title}|${this.lastLocalState.vocationId}|${this.lastLocalState.isPromoted}`;
        }
      });

      ws.addEventListener('message', (ev) => {
        if (typeof ev.data !== 'string') return;
        this.handleWsMessage(ev.data);
      });

      ws.addEventListener('close', () => {
        this.online = false;
        this.remotePeers.clear();
        if (this.ws === ws) this.ws = null;
      });

      ws.addEventListener('error', () => {
        // Silent graceful fallback to LocalSanctuaryTransport
        this.online = false;
      });
    } catch {
      this.online = false;
    }
  }

  private sendWs(payload: Record<string, unknown>): void {
    if (!this.ws || this.ws.readyState !== WebSocket.OPEN) return;
    try {
      this.ws.send(JSON.stringify(payload));
    } catch {
      // Ignore transient send errors
    }
  }

  private handleWsMessage(raw: string): void {
    let msg: Record<string, unknown>;
    try {
      msg = JSON.parse(raw) as Record<string, unknown>;
    } catch {
      return;
    }

    if (msg.type === 'welcome' && Array.isArray(msg.peers)) {
      this.remotePeers.clear();
      for (const p of msg.peers as Array<Record<string, unknown>>) {
        this.upsertRemotePeer(p);
      }
      return;
    }

    if (msg.type === 'peer_join' && msg.peer && typeof msg.peer === 'object') {
      const p = msg.peer as Record<string, unknown>;
      this.upsertRemotePeer(p);
      this.pushMessage('Sanctuary', 'system', `${String(p.name ?? 'Adventurer')} entered Ashgate Temple.`);
      return;
    }

    if (msg.type === 'peer_state') {
      const peer = this.remotePeers.get(String(msg.id));
      if (peer) {
        peer.targetX = Number(msg.x) || peer.targetX;
        peer.targetY = Number(msg.y) || peer.targetY;
        peer.facing = (msg.facing as Direction4) || peer.facing;
        peer.isMoving = Boolean(msg.isMoving);
      }
      return;
    }

    if (msg.type === 'peer_profile') {
      const peer = this.remotePeers.get(String(msg.id));
      if (peer) {
        peer.name = String(msg.name ?? peer.name);
        peer.title = String(msg.title ?? '');
        peer.vocationId = (msg.vocationId as VocationId) || peer.vocationId;
        peer.isPromoted = Boolean(msg.isPromoted);
      }
      return;
    }

    if (msg.type === 'peer_chat') {
      const peer = this.remotePeers.get(String(msg.id));
      const text = String(msg.text ?? '');
      if (peer && text) {
        peer.speechText = text;
        peer.speechRemaining = 5.4;
      }
      if (text) {
        this.pushMessage(String(msg.name ?? 'Adventurer'), 'adventurer', text);
      }
      return;
    }

    if (msg.type === 'peer_leave') {
      this.remotePeers.delete(String(msg.id));
      return;
    }

    if (msg.type === 'hall_announce' && typeof msg.text === 'string') {
      this.pushMessage('Hall Herald', 'announce', msg.text);
    }
  }

  private upsertRemotePeer(p: Record<string, unknown>): void {
    const id = String(p.id ?? '');
    if (!id) return;
    const x = Number(p.x) || 512;
    const y = Number(p.y) || 332;
    this.remotePeers.set(id, {
      id,
      name: String(p.name ?? 'Adventurer'),
      title: String(p.title ?? ''),
      vocationId: (p.vocationId as VocationId) || 'knight',
      isPromoted: Boolean(p.isPromoted),
      isRemotePlayer: true,
      x,
      y,
      targetX: x,
      targetY: y,
      facing: (p.facing as Direction4) || 'down',
      isMoving: Boolean(p.isMoving),
      animTimer: 0,
      speechRemaining: 0,
      waitTimer: 0,
      chatTimer: 999,
    });
  }

  override getConnectionMode(): 'online' | 'local' {
    return this.online ? 'online' : 'local';
  }

  override getPeers(): SanctuaryPeer[] {
    if (this.online) {
      return [...this.npcPeers, ...this.remotePeers.values()];
    }
    return super.getPeers();
  }

  override getHallCount(): number {
    if (this.online) {
      return this.remotePeers.size + 1;
    }
    return super.getHallCount();
  }

  override syncLocalPlayer(state: LocalPlayerSyncState): void {
    const wasUnjoined = this.lastLocalState === null;
    this.lastLocalState = { ...state };
    if (!this.online) return;

    if (wasUnjoined) {
      this.sendWs({ type: 'join', ...state });
      this.lastProfileKey = `${state.name}|${state.title}|${state.vocationId}|${state.isPromoted}`;
      return;
    }

    const pKey = `${state.name}|${state.title}|${state.vocationId}|${state.isPromoted}`;
    if (pKey !== this.lastProfileKey) {
      this.lastProfileKey = pKey;
      this.sendWs({
        type: 'profile',
        name: state.name,
        title: state.title,
        vocationId: state.vocationId,
        isPromoted: state.isPromoted,
      });
    }

    const now = performance.now();
    if (now - this.lastMoveSentAt >= 65) {
      this.lastMoveSentAt = now;
      this.sendWs({
        type: 'move',
        x: Math.round(state.x),
        y: Math.round(state.y),
        facing: state.facing,
        isMoving: state.isMoving,
      });
    }
  }

  override sendPlayerChat(playerName: string, rawText: string): { openStation?: SanctuaryStationId } {
    const text = rawText.trim();
    if (!text) return {};
    this.pushMessage(playerName, 'player', text);
    if (this.online) {
      this.sendWs({ type: 'chat', text });
    }
    return this.handleLocalCommand(playerName, text);
  }

  override broadcastAnnouncement(text: string): void {
    // Hall Herald broadcasts are strictly server-authoritative when online; log locally only
    super.broadcastAnnouncement(text);
  }

  override tick(dt: number): void {
    if (!this.online) {
      super.tick(dt);
      return;
    }
    this.tickNpcs(dt);
    // Smoothly interpolate live remote multiplayer peers
    const lerp = Math.min(1, dt * 14);
    for (const peer of this.remotePeers.values()) {
      if (peer.speechRemaining > 0) {
        peer.speechRemaining = Math.max(0, peer.speechRemaining - dt);
        if (peer.speechRemaining === 0) peer.speechText = undefined;
      }
      const dx = peer.targetX - peer.x;
      const dy = peer.targetY - peer.y;
      peer.x += dx * lerp;
      peer.y += dy * lerp;
      if (Math.hypot(dx, dy) > 1.5 || peer.isMoving) {
        peer.animTimer += dt;
      }
    }
  }

  override destroy(): void {
    this.destroyed = true;
    if (this.ws) {
      try {
        this.ws.close();
      } catch {
        // Ignore
      }
      this.ws = null;
    }
  }
}
