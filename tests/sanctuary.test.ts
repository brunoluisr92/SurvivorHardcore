import { describe, expect, it } from 'vitest';
import { LocalSanctuaryTransport } from '../src/sanctuary/sanctuaryTransport';

describe('Ashgate Temple Sanctuary presence & chat transport', () => {
  it('spawns Merchant Aldric, Priestess Lyssa, Blacksmith Vorak, Warden Vael, plus 4 ambient adventurers and promotes runHistory echoes', () => {
    const fresh = new LocalSanctuaryTransport([]);
    expect(fresh.getPeers().length).toBe(8);
    expect(fresh.getPeers().find((p) => p.id === 'npc_aldric')?.isNpc).toBe(true);
    expect(fresh.getPeers().find((p) => p.id === 'npc_lyssa')?.isNpc).toBe(true);
    expect(fresh.getPeers().find((p) => p.id === 'npc_vorak')?.isNpc).toBe(true);
    expect(fresh.getPeers().find((p) => p.id === 'npc_chronicler')?.isNpc).toBe(true);
    expect(fresh.getMessages().length).toBe(1);

    const withHistory = new LocalSanctuaryTransport([
      {
        vocationId: 'paladin',
        level: 9,
        elapsedSeconds: 215,
        kills: 42,
        gold: 180,
        floorNumber: 2,
        bossDefeated: true,
        protectedByAoL: false,
      },
    ]);
    const echo = withHistory.getPeers().find((p) => p.name === 'Echo Lv.9');
    expect(echo).toBeDefined();
    expect(echo?.vocationId).toBe('paladin');
  });

  it('routes Tibia-style Sanctuary chat commands to stations and Merchant Aldric replies', () => {
    const transport = new LocalSanctuaryTransport([]);

    const hiRes = transport.sendPlayerChat('Knight', 'hi');
    expect(hiRes.openStation).toBeUndefined();
    expect(transport.getMessages().some((m) => m.tone === 'npc' && m.text.includes('Greetings, Knight'))).toBe(true);

    expect(transport.sendPlayerChat('Knight', 'trade').openStation).toBe('merchant');
    expect(transport.sendPlayerChat('Knight', 'forge').openStation).toBe('forge');
    expect(transport.sendPlayerChat('Knight', 'seed').openStation).toBe('gauntlet');
    expect(transport.sendPlayerChat('Knight', 'vault').openStation).toBe('vault');
    expect(transport.sendPlayerChat('Knight', 'vocation').openStation).toBe('vocation');
    expect(transport.sendPlayerChat('Knight', 'bless').openStation).toBe('blessings');
    expect(transport.sendPlayerChat('Knight', 'descend').openStation).toBe('stairs');
    expect(transport.sendPlayerChat('Knight', 'help').openStation).toBeUndefined();
    expect(transport.getMessages().some((m) => m.text.includes('Commands:'))).toBe(true);
  });

  it('ticks ambient adventurer patrol movement and chat banter over time', () => {
    const transport = new LocalSanctuaryTransport([]);
    const firstAdv = transport.getPeers().find((p) => !p.isNpc)!;
    const startX = firstAdv.x;
    const startY = firstAdv.y;

    for (let i = 0; i < 120; i++) {
      transport.tick(0.1);
    }

    const moved = Math.hypot(firstAdv.x - startX, firstAdv.y - startY);
    expect(moved).toBeGreaterThan(10);
    expect(transport.getMessages().some((m) => m.tone === 'adventurer')).toBe(true);
  });
});
