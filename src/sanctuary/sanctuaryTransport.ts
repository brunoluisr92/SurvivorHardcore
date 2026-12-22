import type { Direction4, VocationId } from '../data/types';
import type { RunSummary } from '../sim/engine';

export type SanctuaryStationId = 'vault' | 'merchant' | 'vocation' | 'blessings' | 'stairs';

export interface SanctuaryPeer {
  id: string;
  name: string;
  vocationId: VocationId;
  x: number;
  y: number;
  facing: Direction4;
  isMoving: boolean;
  animTimer: number;
  isNpc?: boolean;
  speechText?: string;
  speechRemaining: number;
  /** Target patrol waypoint (used by local ambient adventurers) */
  targetX: number;
  targetY: number;
  waitTimer: number;
  chatTimer: number;
}

export interface SanctuaryChatMessage {
  id: number;
  sender: string;
  tone: 'player' | 'npc' | 'adventurer' | 'system';
  text: string;
}

/**
 * Pluggable transport interface for Ashgate Temple Sanctuary presence & chat.
 * Today backed by `LocalSanctuaryTransport` (ambient adventurers + echoes of your past runs);
 * ready to swap in a real-time WebSocket multiplayer room without changing Sanctuary UI or Renderer!
 */
export interface SanctuaryPresenceTransport {
  getPeers(): SanctuaryPeer[];
  getMessages(): SanctuaryChatMessage[];
  sendPlayerChat(playerName: string, text: string): { openStation?: SanctuaryStationId };
  tick(dt: number): void;
}

const WAYPOINTS: Array<{ x: number; y: number }> = [
  { x: 176, y: 256 }, // Near Depot Vault Chests
  { x: 240, y: 200 }, // West carpet corridor
  { x: 384, y: 184 }, // North Vocation Altar dais
  { x: 384, y: 280 }, // Sanctuary center hall
  { x: 544, y: 248 }, // Near Merchant Aldric counter
  { x: 384, y: 392 }, // Near Catacombs Descent Stairs
  { x: 288, y: 344 }, // South-west pillar
  { x: 480, y: 344 }, // South-east pillar
];

const ADVENTURER_LINES = [
  'Stand diagonally against Dragons or their Fire Wave will fry you!',
  'Buying Amulet of Loss 650 gp — never descending unprotected again.',
  'Just extracted a Dragon Shield from Floor -1!',
  'Watch out for Dread Eyes... they drained my Arcane Shield to 0 MP.',
  'Tip: Right-click unwanted gear in your Iron Vault to sell for Gold.',
  'Briar Wall seals catacomb corridors without spending runes!',
  'Three monsters on you at once breaks your shield—keep moving!',
  'Merchant Aldric sells fresh Death Runes before the Cinderlord raid.',
];

export class LocalSanctuaryTransport implements SanctuaryPresenceTransport {
  private peers: SanctuaryPeer[] = [];
  private messages: SanctuaryChatMessage[] = [];
  private nextMsgId = 1;
  private lineCursor = 0;

  constructor(runHistory: RunSummary[] = []) {
    // 1. Stationary Temple Merchant NPC (East Alcove)
    this.peers.push({
      id: 'npc_aldric',
      name: 'Merchant Aldric',
      vocationId: 'sorcerer',
      x: 618,
      y: 252,
      facing: 'left',
      isMoving: false,
      animTimer: 0,
      isNpc: true,
      speechText: 'Potions, runes & Amulets of Loss! Say "trade" or click my stall.',
      speechRemaining: 6.5,
      targetX: 618,
      targetY: 252,
      waitTimer: 999,
      chatTimer: 16,
    });

    // 1b. Stationary Temple Priestess Lyssa (North-East Blessings Shrine)
    this.peers.push({
      id: 'npc_lyssa',
      name: 'Priestess Lyssa',
      vocationId: 'druid',
      x: 616,
      y: 118,
      facing: 'left',
      isMoving: false,
      animTimer: 0,
      isNpc: true,
      speechRemaining: 0,
      targetX: 616,
      targetY: 118,
      waitTimer: 999,
      chatTimer: 26,
    });

    // 2. Lively Sanctuary Adventurers (blending veteran townsfolk with echoes of your past runs!)
    const roster: Array<{ name: string; voc: VocationId; x: number; y: number }> = [
      { name: 'Sir Gareth', voc: 'knight', x: 224, y: 240 },
      { name: 'Lyra Ember', voc: 'sorcerer', x: 468, y: 204 },
      { name: 'Kaelen Swift', voc: 'paladin', x: 320, y: 340 },
      { name: 'Sylva Frost', voc: 'druid', x: 488, y: 332 },
    ];

    // If player has recorded expeditions, promote top echo into the hall!
    if (runHistory.length > 0) {
      const top = runHistory[0]!;
      roster[0] = {
        name: `Echo Lv.${top.level}`,
        voc: top.vocationId,
        x: 224,
        y: 240,
      };
    }

    roster.forEach((r, idx) => {
      const wp = WAYPOINTS[(idx * 2 + 1) % WAYPOINTS.length]!;
      this.peers.push({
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
      'Welcome to Ashgate Temple Sanctuary! Walk with WASD, press [E] at stations, or type "hi" / "trade" / "help".',
    );
  }

  private pushMessage(sender: string, tone: SanctuaryChatMessage['tone'], text: string): void {
    this.messages.push({ id: this.nextMsgId++, sender, tone, text });
    if (this.messages.length > 36) {
      this.messages.shift();
    }
  }

  getPeers(): SanctuaryPeer[] {
    return this.peers;
  }

  getMessages(): SanctuaryChatMessage[] {
    return this.messages;
  }

  sendPlayerChat(playerName: string, rawText: string): { openStation?: SanctuaryStationId } {
    const text = rawText.trim();
    if (!text) return {};
    this.pushMessage(playerName, 'player', text);

    const lower = text.toLowerCase();
    const aldric = this.peers.find((p) => p.id === 'npc_aldric');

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
      const lyssa = this.peers.find((p) => p.id === 'npc_lyssa');
      const reply = 'May Ashgate shield your soul—choose your Temple Blessings before descending.';
      if (lyssa) {
        lyssa.speechText = reply;
        lyssa.speechRemaining = 5.0;
      }
      this.pushMessage('Priestess Lyssa', 'npc', reply);
      return { openStation: 'blessings' };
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
        'Commands: "hi", "trade", "vault", "vocation", "bless", "descend", "heal" — or press [E] at any station.',
      );
      return {};
    }

    return {};
  }

  tick(dt: number): void {
    for (const peer of this.peers) {
      if (peer.speechRemaining > 0) {
        peer.speechRemaining = Math.max(0, peer.speechRemaining - dt);
        if (peer.speechRemaining === 0) peer.speechText = undefined;
      }

      if (peer.isNpc) {
        peer.chatTimer -= dt;
        if (peer.chatTimer <= 0) {
          peer.chatTimer = peer.id === 'npc_lyssa' ? 28 : 22;
          peer.speechText =
            peer.id === 'npc_lyssa'
              ? 'Seek the Phoenix & Preservation Blessings before Floors -2 to -4!'
              : 'Fresh Frost Nova & Vitality Runes! Say "trade" anytime.';
          peer.speechRemaining = 5.0;
        }
        continue;
      }

      // Ambient adventurer chatter (max 1 ambient adventurer speaking at once so speech bubbles never pile up!)
      peer.chatTimer -= dt;
      if (peer.chatTimer <= 0) {
        const anotherSpeaking = this.peers.some(
          (p) => !p.isNpc && p.id !== peer.id && p.speechRemaining > 0,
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

      // Smooth patrol walking between Sanctuary points of interest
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
}
