import { getKarmaTier, pickGraveForFloor } from '../data/graves';
import { getItemDef, pickSmartBiasedRelic } from '../data/items';
import { computeSealModifiers } from '../data/seals';
import { applyDamageToMonster, applyDamageToPlayer, applyStatus, hasStatus, removeStatus } from './combat';
import type { GameSimulation } from './engine';
import type { DungeonPropEntity, DungeonPropKind } from './types';

const FLOOR_CURSED_GUARDIANS: Record<number, string[]> = {
  1: ['skeleton', 'minotaur_archer', 'cyclops', 'dread_eye'],
  2: ['vampire', 'necromancer', 'banshee', 'skeleton'],
  3: ['magma_elemental', 'venom_wyvern', 'dragon', 'cyclops'],
  4: ['hellhound', 'shadow_warlock', 'vampire', 'dragon'],
};

const FLOOR_CURSED_RELICS: Record<number, string[]> = {
  1: [
    'serpent_sword',
    'dragon_shield',
    'boots_of_haste',
    'wand_of_inferno',
    'elven_crossbow',
    'glacial_rod',
    'dwarven_ring',
    'cinderweave_mantle',
    'tome_of_embers',
    'hawkeye_brigandine',
    'barbed_quiver',
    'thornbark_mantle',
    'blight_bone_totem',
  ],
  2: [
    'vampire_shield',
    'knight_armor',
    'boots_of_haste',
    'energy_ring',
    'time_ring',
    'stealth_ring',
    'stormcaller_vestments',
    'codex_of_the_tempest',
    'seraphim_scale_mail',
    'sanctified_bolt_case',
    'glacierhide_coat',
    'heartwood_chalice',
  ],
  3: [
    'fire_sword',
    'dragon_scale_mail',
    'might_ring',
    'vampire_shield',
    'whispering_boots',
    'voidsilk_archrobe',
    'valkyrie_cuirass',
    'starfall_quiver',
    'elderwood_shroud',
    'thornbound_demonplate',
    'inferno_spellblade',
    'whispering_caltrop_quiver',
    'rod_of_the_blighted_grove',
    'mantle_of_chain_conduit',
    'dawnbreaker_spear',
  ],
  4: [
    'runed_plate_armor',
    'abyssal_blade',
    'scepter_of_storms',
    'infernal_arbalest',
    'frostspire_rod',
    'aegis_greatshield',
    'whispering_boots',
    'thornbound_demonplate',
    'executioners_cleaver',
    'bastion_of_the_martyr',
    'inferno_spellblade',
    'grimoire_of_blood_oaths',
    'mantle_of_chain_conduit',
    'whispering_caltrop_quiver',
    'dawnbreaker_spear',
    'inquisitors_aegis_buckler',
    'rod_of_the_blighted_grove',
    'shroud_of_the_plaguewalker',
    'chalice_of_eternal_winter',
  ],
};

const SHRINE_CATALOG: Array<{ kind: DungeonPropKind; label: string }> = [
  { kind: 'shrine_heal', label: 'Healing Fountain' },
  { kind: 'shrine_mana', label: 'Arcane Mana Well' },
  { kind: 'shrine_fury', label: 'Shrine of Fury' },
];

export function spawnFloorProps(sim: GameSimulation): void {
  sim.props = [];
  const map = sim.map;
  const ts = map.tileSize;
  const center = map.getCenterPx();

  const placed: Array<{ x: number; y: number }> = [{ x: center.x, y: center.y }];

  const pickSpot = (minDistCenter: number, minDistProp: number): { x: number; y: number } | null => {
    for (let attempt = 0; attempt < 90; attempt++) {
      const tx = sim.rng.int(3, map.widthTiles - 4);
      const ty = sim.rng.int(3, map.heightTiles - 4);
      if (map.isTileBlocked(tx, ty)) continue;
      // Keep 1-tile breathing room from wall corners so chests/shrines are always reachable
      if (
        map.isTileBlocked(tx - 1, ty) &&
        map.isTileBlocked(tx + 1, ty) &&
        map.isTileBlocked(tx, ty - 1) &&
        map.isTileBlocked(tx, ty + 1)
      ) {
        continue;
      }
      const x = tx * ts + ts * 0.5;
      const y = ty * ts + ts * 0.5;
      if (Math.hypot(x - center.x, y - center.y) < minDistCenter) continue;
      if (placed.some((p) => Math.hypot(x - p.x, y - p.y) < minDistProp)) continue;
      placed.push({ x, y });
      return { x, y };
    }
    return null;
  };

  // 1. Spawn 2 (+ Atlas Vault Rumors) Cursed Strongboxes (Hardcore Strongbox ambush chests)
  const strongboxCount = 2 + (sim.atlasMods?.extraStrongboxes ?? 0);
  for (let i = 0; i < strongboxCount; i++) {
    const pos = pickSpot(150, 180);
    if (!pos) continue;
    sim.props.push({
      id: sim.allocateEntityId(),
      kind: 'cursed_chest',
      x: pos.x,
      y: pos.y,
      radius: 18,
      state: 'intact',
      guardiansRemaining: 0,
      label: 'Cursed Strongbox',
    });
  }

  // 1a. Optional Abyssal Breach Tear (50% base chance; 100% with Widening Tears Atlas node!)
  if (!sim.gauntletMeta && sim.pinnacleMode !== 'demon_crucible') {
    const breachChance = Math.min(1, 0.5 * (sim.atlasMods?.breachSpawnMult ?? 1));
    if (sim.rng.chance(breachChance)) {
      const breachPos = pickSpot(155, 175);
      if (breachPos) {
        sim.props.push({
          id: sim.allocateEntityId(),
          kind: 'breach_tear',
          x: breachPos.x,
          y: breachPos.y,
          radius: 22,
          state: 'intact',
          guardiansRemaining: 0,
          label: 'Abyssal Breach Tear',
        });
      }
    }
  }

  // 1b. Spawn 1 Fallen Hero Tombstone (Solo / Online Grave guarded by its Enraged Killer!)
  const tombPos = pickSpot(145, 165);
  if (tombPos) {
    const grave = pickGraveForFloor(sim.floor.floorNumber, sim.availableGraves, (len) =>
      sim.rng.int(0, Math.max(0, len - 1)),
    );
    sim.props.push({
      id: sim.allocateEntityId(),
      kind: 'tombstone',
      x: tombPos.x,
      y: tombPos.y,
      radius: 19,
      state: 'intact',
      guardiansRemaining: 0,
      grave,
      label: `Grave of ${grave.heroName}`,
    });
  }

  // 2. Spawn 2 distinct 1-Time Dungeon Buff Shrines
  const shuffledShrines = [...SHRINE_CATALOG];
  for (let i = shuffledShrines.length - 1; i > 0; i--) {
    const j = sim.rng.int(0, i);
    [shuffledShrines[i], shuffledShrines[j]] = [shuffledShrines[j]!, shuffledShrines[i]!];
  }
  for (let i = 0; i < 2; i++) {
    const pick = shuffledShrines[i]!;
    const pos = pickSpot(135, 165);
    if (!pos) continue;
    sim.props.push({
      id: sim.allocateEntityId(),
      kind: pick.kind,
      x: pos.x,
      y: pos.y,
      radius: 18,
      state: 'intact',
      guardiansRemaining: 0,
      label: pick.label,
    });
  }

  // 3. Spawn 8 Destructible Barrels / Crypt Urns across dungeon corridors
  for (let i = 0; i < 8; i++) {
    const pos = pickSpot(95, 92);
    if (!pos) continue;
    sim.props.push({
      id: sim.allocateEntityId(),
      kind: 'barrel',
      x: pos.x,
      y: pos.y,
      radius: 15,
      state: 'intact',
      guardiansRemaining: 0,
      label: 'Supply Barrel',
    });
  }

  // 4. Biome-Signature Interactive Hazards & Tactical Props (M5.0B)
  const floorNum = sim.floor.floorNumber;
  if (floorNum === 1) {
    // Floor -1 Catacombs: 3 Explosive Oil Casks (detonate on hit for 115px blast!)
    for (let i = 0; i < 3; i++) {
      const pos = pickSpot(120, 140);
      if (!pos) continue;
      sim.props.push({
        id: sim.allocateEntityId(),
        kind: 'oil_cask',
        x: pos.x,
        y: pos.y,
        radius: 16,
        state: 'intact',
        guardiansRemaining: 0,
        label: 'Explosive Oil Cask',
      });
    }
  } else if (floorNum === 2) {
    // Floor -2 Necropolis: 2 Sanctifiable Crypt Braziers (light to strip -20% enemy resist in 190px!)
    for (let i = 0; i < 2; i++) {
      const pos = pickSpot(125, 190);
      if (!pos) continue;
      sim.props.push({
        id: sim.allocateEntityId(),
        kind: 'crypt_brazier',
        x: pos.x,
        y: pos.y,
        radius: 18,
        state: 'intact',
        guardiansRemaining: 0,
        label: 'Crypt Brazier',
      });
    }
  } else if (floorNum >= 4) {
    // Floor -4 Abyssal Sanctum: 2 Risk-Reward Power Sigils (+30% outgoing / +15% incoming dmg!)
    for (let i = 0; i < 2; i++) {
      const pos = pickSpot(120, 210);
      if (!pos) continue;
      sim.props.push({
        id: sim.allocateEntityId(),
        kind: 'abyssal_sigil',
        x: pos.x,
        y: pos.y,
        radius: 26,
        state: 'intact',
        guardiansRemaining: 0,
        label: 'Abyssal Power Sigil',
      });
    }
  }
}

export function spawnBossBell(sim: GameSimulation): DungeonPropEntity | null {
  const map = sim.map;
  const ts = map.tileSize;
  const center = map.getCenterPx();
  for (let attempt = 0; attempt < 60; attempt++) {
    const tx = sim.rng.int(4, map.widthTiles - 5);
    const ty = sim.rng.int(4, map.heightTiles - 5);
    if (map.isTileBlocked(tx, ty)) continue;
    const x = tx * ts + ts * 0.5;
    const y = ty * ts + ts * 0.5;
    const distCenter = Math.hypot(x - center.x, y - center.y);
    if (distCenter > 260) continue;
    if (sim.props.some((pr) => Math.hypot(pr.x - x, pr.y - y) < 80)) continue;
    const prop: DungeonPropEntity = {
      id: sim.allocateEntityId(),
      kind: 'boss_bell',
      x,
      y,
      radius: 18,
      state: 'intact',
      guardiansRemaining: 0,
      label: 'Blood Bell (Summon Boss)',
    };
    sim.props.push(prop);
    sim.emit({
      type: 'server_log',
      tone: 'raid',
      text: 'A Blood Bell tolls in the chamber — ring it to summon the Raid Boss early!',
    });
    return prop;
  }
  return null;
}

export function spawnCrackedWaygate(sim: GameSimulation): DungeonPropEntity | null {
  const map = sim.map;
  const ts = map.tileSize;
  const p = sim.player;
  let bestPos: { x: number; y: number } | null = null;
  let bestDist = 0;
  for (let attempt = 0; attempt < 80; attempt++) {
    const tx = sim.rng.int(3, map.widthTiles - 4);
    const ty = sim.rng.int(3, map.heightTiles - 4);
    if (map.isTileBlocked(tx, ty)) continue;
    const x = tx * ts + ts * 0.5;
    const y = ty * ts + ts * 0.5;
    if (sim.props.some((pr) => Math.hypot(pr.x - x, pr.y - y) < 85)) continue;
    const dist = Math.hypot(x - p.x, y - p.y);
    if (dist > bestDist) {
      bestDist = dist;
      bestPos = { x, y };
    }
  }
  if (!bestPos) return null;
  const prop: DungeonPropEntity = {
    id: sim.allocateEntityId(),
    kind: 'waygate',
    x: bestPos.x,
    y: bestPos.y,
    radius: 22,
    state: 'intact',
    guardiansRemaining: 0,
    label: 'Cracked Waygate (5s Escape)',
  };
  sim.props.push(prop);
  sim.emit({ type: 'waygate_opened', x: bestPos.x, y: bestPos.y });
  sim.emit({
    type: 'server_log',
    tone: 'system',
    text: 'CRACKED WAYGATE OPENED! Stand inside to extract early — channeling draws nearby foes!',
  });
  return prop;
}

/**
 * Spawns an unmistakable glowing Sanctuary Descent Shrine & Guide Portal right in the cleared
 * boss chamber (offset ~120px from hero so you can loot first, then walk right in or click it!).
 */
export function spawnDescentShrine(sim: GameSimulation, anchorX?: number, anchorY?: number): DungeonPropEntity {
  const existing = sim.props.find((pr) => pr.kind === 'descent_shrine');
  if (existing) {
    existing.state = 'intact';
    existing.channelProgress = 0;
    return existing;
  }
  const p = sim.player;
  const center = sim.map.getCenterPx();
  const baseX = anchorX ?? center.x;
  const baseY = anchorY ?? center.y;
  let pos = sim.map.snapToOpenPosition(baseX, baseY, 22);
  if (Math.hypot(pos.x - p.x, pos.y - p.y) < 95) {
    const dirAng = Math.atan2(center.y - p.y, center.x - p.x) || 0;
    pos = sim.map.snapToOpenPosition(p.x + Math.cos(dirAng) * 125, p.y + Math.sin(dirAng) * 125, 22);
  }
  const prop: DungeonPropEntity = {
    id: sim.allocateEntityId(),
    kind: 'descent_shrine',
    x: pos.x,
    y: pos.y,
    radius: 22,
    state: 'intact',
    guardiansRemaining: 0,
    label: 'Sanctuary Guide Portal',
  };
  sim.props.push(prop);
  return prop;
}

/**
 * Spawns 4 quadrant Blood Seals for The Cinder Labyrinth Pinnacle Portal.
 * Lighting all 4 seals unleashes the Uber Overlord!
 */
export function spawnCinderLabyrinthSeals(sim: GameSimulation): void {
  const map = sim.map;
  const ts = map.tileSize;
  const quadrants: Array<[number, number, string]> = [
    [Math.round(map.widthTiles * 0.2), Math.round(map.heightTiles * 0.22), 'North-West Blood Seal'],
    [Math.round(map.widthTiles * 0.8), Math.round(map.heightTiles * 0.22), 'North-East Blood Seal'],
    [Math.round(map.widthTiles * 0.2), Math.round(map.heightTiles * 0.78), 'South-West Blood Seal'],
    [Math.round(map.widthTiles * 0.8), Math.round(map.heightTiles * 0.78), 'South-East Blood Seal'],
  ];
  for (const [tx, ty, label] of quadrants) {
    const pt = map.snapToOpenPosition(tx * ts + ts * 0.5, ty * ts + ts * 0.5, 20);
    sim.props.push({
      id: sim.allocateEntityId(),
      kind: 'blood_seal',
      x: pt.x,
      y: pt.y,
      radius: 20,
      state: 'intact',
      guardiansRemaining: 0,
      label,
    });
  }
}

export function tryBreakBarrelsInArea(
  sim: GameSimulation,
  cx: number,
  cy: number,
  radius: number,
): number {
  let broken = 0;
  for (const prop of sim.props) {
    if ((prop.kind !== 'barrel' && prop.kind !== 'oil_cask') || prop.state !== 'intact') continue;
    const dist = Math.hypot(prop.x - cx, prop.y - cy);
    if (dist <= radius + prop.radius) {
      prop.state = 'destroyed';
      broken += 1;
      sim.emit({ type: 'prop_destroyed', kind: prop.kind, x: prop.x, y: prop.y });

      if (prop.kind === 'oil_cask') {
        // Explosive Oil Cask: 115px fire blast hitting enemies hard + scorching hero if point-blank!
        sim.emit({ type: 'molten_explosion', x: prop.x, y: prop.y, radius: 115 });
        const blastRadius = 115;
        for (const m of sim.monsters) {
          if (m.hp <= 0) continue;
          const md = Math.hypot(m.x - prop.x, m.y - prop.y);
          if (md <= blastRadius + m.radius) {
            const ang = Math.atan2(m.y - prop.y, m.x - prop.x);
            const dealt = applyDamageToMonster(sim, m, 90, 'fire', ang, 125, false, true);
            if (dealt > 0 && m.hp > 0) {
              applyStatus(m.statuses, 'burn', 4.0, 14);
            }
          }
        }
        const playerDist = Math.hypot(sim.player.x - prop.x, sim.player.y - prop.y);
        if (playerDist <= 74) {
          applyDamageToPlayer(sim, 26, 'fire', false, 'Oil Cask Blast');
        }
        sim.emit({
          type: 'server_log',
          tone: 'raid',
          text: 'Oil Cask detonates in a roaring fireball!',
        });
        // Chain-detonate adjacent casks/barrels
        broken += tryBreakBarrelsInArea(sim, prop.x, prop.y, 92);
        continue;
      }

      // Drop emergency Gold, Food, or Potion! (Respect Seal of Arcane Drought, Delve Streak & Gold mult)
      const sealMods = computeSealModifiers(sim.activeSeals);
      const delveGoldMult = 1 + sim.delveStreak * 0.25;
      const roll = sim.rng.next();
      if (roll < 0.42) {
        const gold = Math.round(
          (sim.rng.int(10, 26) + (sim.floor.floorNumber - 1) * 8) * sealMods.goldMult * delveGoldMult,
        );
        sim.spawnLootDrop(prop.x, prop.y, 'gold', gold, true);
      } else if (roll < 0.74) {
        const foodId = sim.rng.chance(0.5) ? 'meat' : 'ham';
        sim.spawnLootDrop(prop.x, prop.y, foodId, 1, false);
      } else {
        const potId = sealMods.blockManaPotDrops
          ? 'health_potion'
          : sim.rng.chance(0.55)
            ? 'health_potion'
            : 'mana_potion';
        sim.spawnLootDrop(prop.x, prop.y, potId, 1, false);
      }
    }
  }
  return broken;
}

export function findNearestInteractableProp(
  sim: GameSimulation,
  maxDist = 82,
): DungeonPropEntity | null {
  let best: DungeonPropEntity | null = null;
  let bestDist = maxDist;
  for (const prop of sim.props) {
    if (
      prop.kind === 'barrel' ||
      prop.kind === 'oil_cask' ||
      prop.kind === 'abyssal_sigil' ||
      prop.state !== 'intact'
    ) {
      continue;
    }
    const d = Math.hypot(prop.x - sim.player.x, prop.y - sim.player.y);
    if (d <= bestDist) {
      bestDist = d;
      best = prop;
    }
  }
  return best;
}

export function tryInteractPropAtWorld(
  sim: GameSimulation,
  worldX: number,
  worldY: number,
): boolean {
  for (const prop of sim.props) {
    if (
      prop.kind === 'barrel' ||
      prop.kind === 'oil_cask' ||
      prop.kind === 'abyssal_sigil' ||
      prop.state !== 'intact'
    ) {
      continue;
    }
    const clickDist = Math.hypot(prop.x - worldX, prop.y - worldY);
    if (clickDist <= prop.radius + 20) {
      const playerDist = Math.hypot(prop.x - sim.player.x, prop.y - sim.player.y);
      if (playerDist <= 115) {
        return activateProp(sim, prop);
      }
      sim.emit({
        type: 'cast_failed',
        reason: 'blocked',
        x: prop.x,
        y: prop.y,
        label: 'MOVE CLOSER!',
      });
      return true;
    }
  }
  return false;
}

export function tryInteractNearestProp(sim: GameSimulation): boolean {
  const nearest = findNearestInteractableProp(sim, 88);
  if (!nearest) return false;
  return activateProp(sim, nearest);
}

/**
 * Zero-click laptop/trackpad-friendly dungeon prop interaction:
 * - Buff Shrines (Healing Fountain, Arcane Mana Well, Shrine of Fury) activate smoothly on walk-over
 *   (skipping auto-trigger only if already at full HP/MP so you never waste a Fountain accidentally).
 * - Cursed Strongboxes unseal automatically after standing inside their ring for 0.65s
 *   (brushing past while kiting drains progress back to 0 so you never trigger an accidental ambush).
 */
export function updatePropProximityInteractions(sim: GameSimulation, dt: number): void {
  const p = sim.player;
  for (const prop of sim.props) {
    if (prop.kind === 'barrel' || prop.kind === 'oil_cask' || prop.state !== 'intact') {
      prop.channelProgress = 0;
      continue;
    }

    const dist = Math.hypot(prop.x - p.x, prop.y - p.y);

    // Abyssal Power Sigil (Floor -4): standing in ring grants +30% outgoing / +15% incoming dmg!
    if (prop.kind === 'abyssal_sigil') {
      if (dist <= 54) {
        applyStatus(p.statuses, 'abyssal_surge', 1.1, 1);
      }
      continue;
    }

    // Cracked Waygate (90s early extraction): 5.0s noisy channel (9.0s under Seal of the Closing Dark!)
    if (prop.kind === 'waygate') {
      const wgDur = computeSealModifiers(sim.activeSeals).waygateDuration;
      if (dist <= 58) {
        const prev = prop.channelProgress ?? 0;
        const next = Math.min(1, prev + dt / wgDur);
        prop.channelProgress = next;
        if (prev === 0 && next > 0) {
          sim.emit({
            type: 'server_log',
            tone: 'raid',
            text: `Waygate humming loudly! Hold position for ${Math.round(wgDur)}s to extract — monsters are converging!`,
          });
        }
        // Pull nearby monsters slightly faster toward the channeling hero
        for (const m of sim.monsters) {
          if (m.hp <= 0) continue;
          const md = Math.hypot(p.x - m.x, p.y - m.y);
          if (md > 24 && md <= 360) {
            m.vx += ((p.x - m.x) / md) * 42 * dt;
            m.vy += ((p.y - m.y) / md) * 42 * dt;
          }
        }
        if (next >= 1) {
          prop.channelProgress = 0;
          prop.state = 'used';
          sim.emit({
            type: 'prop_activated',
            kind: 'waygate',
            x: prop.x,
            y: prop.y,
            label: 'EARLY EXTRACTION!',
          });
          sim.emit({
            type: 'server_log',
            tone: 'system',
            text: 'Cracked Waygate stabilized! Escaped to Ashgate Temple with carried loot!',
          });
          sim.extractToDepot();
        }
      } else if ((prop.channelProgress ?? 0) > 0) {
        prop.channelProgress = Math.max(0, prop.channelProgress! - dt * 1.4);
      }
      continue;
    }

    // Post-Boss Sanctuary Descent Portal: walk right in (0.45s channel) OR press [T] / click to open Shrine!
    if (prop.kind === 'descent_shrine') {
      if (!sim.bossDefeated || sim.greedAltar.active) {
        prop.channelProgress = 0;
        continue;
      }
      if (dist <= 56) {
        const next = Math.min(1, (prop.channelProgress ?? 0) + dt / 0.45);
        prop.channelProgress = next;
        if (next >= 1) {
          prop.channelProgress = 0;
          sim.openShrine();
        }
      } else if ((prop.channelProgress ?? 0) > 0) {
        prop.channelProgress = Math.max(0, prop.channelProgress! - dt * 2.5);
      }
      continue;
    }

    // The Cinder Labyrinth: 4 timed Blood Seals (1.2s channel or [T])
    if (prop.kind === 'blood_seal') {
      if (dist <= 54) {
        const next = Math.min(1, (prop.channelProgress ?? 0) + dt / 1.2);
        prop.channelProgress = next;
        if (next >= 1) {
          prop.channelProgress = 0;
          activateProp(sim, prop);
        }
      } else if ((prop.channelProgress ?? 0) > 0) {
        prop.channelProgress = Math.max(0, prop.channelProgress! - dt * 2.0);
      }
      continue;
    }

    // Blood Bell (90s/35-kill early boss summon): 0.8s stand-channel or instant [T]
    if (prop.kind === 'boss_bell') {
      if (sim.bossSpawned) {
        prop.state = 'used';
        prop.channelProgress = 0;
        continue;
      }
      if (dist <= 50) {
        const next = Math.min(1, (prop.channelProgress ?? 0) + dt / 0.8);
        prop.channelProgress = next;
        if (next >= 1) {
          prop.channelProgress = 0;
          activateProp(sim, prop);
        }
      } else if ((prop.channelProgress ?? 0) > 0) {
        prop.channelProgress = Math.max(0, prop.channelProgress! - dt * 2.5);
      }
      continue;
    }

    if (prop.kind === 'cursed_chest' || prop.kind === 'tombstone') {
      if (dist <= 54) {
        const next = Math.min(1, (prop.channelProgress ?? 0) + dt / 0.65);
        prop.channelProgress = next;
        if (next >= 1) {
          prop.channelProgress = 0;
          activateProp(sim, prop);
        }
      } else if ((prop.channelProgress ?? 0) > 0) {
        prop.channelProgress = Math.max(0, prop.channelProgress! - dt * 2.6);
      }
      continue;
    }

    // Abyssal Breach Tear: 0.45s walk-on channel (or click / [T]) unleashes a 20s-24s expanding Breach Swarm!
    if (prop.kind === 'breach_tear') {
      if (sim.breachEvent.active || sim.greedAltar.active) {
        prop.channelProgress = 0;
        continue;
      }
      if (dist <= 54) {
        const next = Math.min(1, (prop.channelProgress ?? 0) + dt / 0.45);
        prop.channelProgress = next;
        if (next >= 1) {
          prop.channelProgress = 0;
          activateProp(sim, prop);
        }
      } else if ((prop.channelProgress ?? 0) > 0) {
        prop.channelProgress = Math.max(0, prop.channelProgress! - dt * 2.6);
      }
      continue;
    }

    // Crypt Brazier (Floor -2): walk directly over to ignite permanent golden sanctuary aura
    if (prop.kind === 'crypt_brazier' && dist <= 44) {
      activateProp(sim, prop);
      continue;
    }

    // Buff Shrines: walk directly onto the basin (dist <= 40px) for zero-click activation
    if (dist <= 40) {
      if (prop.kind === 'shrine_fury') {
        activateProp(sim, prop);
      } else if (prop.kind === 'shrine_heal') {
        const hasAilment =
          hasStatus(p.statuses, 'poison') ||
          hasStatus(p.statuses, 'burn') ||
          hasStatus(p.statuses, 'drunk') ||
          hasStatus(p.statuses, 'paralyze');
        if (p.hp < p.maxHp || hasAilment) {
          activateProp(sim, prop);
        }
      } else if (prop.kind === 'shrine_mana') {
        if (p.mana < p.maxMana * 0.96) {
          activateProp(sim, prop);
        }
      }
    }
  }
}

export function activateProp(sim: GameSimulation, prop: DungeonPropEntity): boolean {
  if (prop.state !== 'intact' || prop.kind === 'barrel' || prop.kind === 'oil_cask') return false;
  const p = sim.player;

  if (prop.kind === 'descent_shrine') {
    if (sim.bossDefeated && !sim.greedAltar.active) {
      sim.openShrine();
      return true;
    }
    return false;
  }

  if (prop.kind === 'breach_tear') {
    return sim.igniteBreachTear(prop);
  }

  if (prop.kind === 'blood_seal') {
    prop.state = 'used';
    sim.emit({
      type: 'prop_activated',
      kind: 'blood_seal',
      x: prop.x,
      y: prop.y,
      label: 'BLOOD SEAL IGNITED!',
    });
    sim.handleLabyrinthSealLit();
    return true;
  }

  if (prop.kind === 'crypt_brazier') {
    prop.state = 'used';
    sim.emit({
      type: 'prop_activated',
      kind: 'crypt_brazier',
      x: prop.x,
      y: prop.y,
      label: 'SANCTUARY BRAZIER LIT!',
    });
    sim.emit({
      type: 'server_log',
      tone: 'system',
      text: 'Crypt Brazier ignited! Undead inside its golden glow lose 20% elemental resistance!',
    });
    return true;
  }

  if (prop.kind === 'boss_bell') {
    if (sim.bossSpawned) {
      prop.state = 'used';
      return false;
    }
    prop.state = 'used';
    sim.emit({
      type: 'prop_activated',
      kind: 'boss_bell',
      x: prop.x,
      y: prop.y,
      label: 'BLOOD BELL RUNG!',
    });
    sim.summonBossEarly();
    return true;
  }

  if (prop.kind === 'waygate') {
    sim.emit({
      type: 'server_log',
      tone: 'system',
      text: 'Stand inside the Cracked Waygate for 5 seconds to complete early extraction!',
    });
    return true;
  }

  if (prop.kind === 'shrine_heal') {
    prop.state = 'used';
    const karmaTier = getKarmaTier(sim.consecrationKarma + sim.consecratedThisRun);
    const healPct = 0.7 + (karmaTier?.shrineHealBonusPct ?? 0);
    const healAmt = Math.round(p.maxHp * healPct);
    p.hp = Math.min(p.maxHp, p.hp + healAmt);
    removeStatus(p.statuses, 'poison');
    removeStatus(p.statuses, 'burn');
    removeStatus(p.statuses, 'drunk');
    removeStatus(p.statuses, 'paralyze');
    sim.emit({ type: 'heal', target: 'player', x: p.x, y: p.y, amount: healAmt });
    sim.emit({ type: 'prop_activated', kind: prop.kind, x: prop.x, y: prop.y, label: 'HEALING FOUNTAIN!' });
    sim.emit({
      type: 'server_log',
      tone: 'system',
      text: `Healing Fountain restores +${healAmt} HP and cleanses all afflictions!`,
    });
    return true;
  }

  if (prop.kind === 'shrine_mana') {
    prop.state = 'used';
    const mpAmt = Math.round(p.maxMana * 0.75);
    p.mana = Math.min(p.maxMana, p.mana + mpAmt);
    applyStatus(p.statuses, 'shrine_mana', 12.0, 18);
    sim.emit({ type: 'potion_used', kind: 'mp', x: p.x, y: p.y, amount: mpAmt });
    sim.emit({ type: 'prop_activated', kind: prop.kind, x: prop.x, y: prop.y, label: 'ARCANE MANA WELL!' });
    sim.emit({
      type: 'server_log',
      tone: 'system',
      text: `Arcane Mana Well restores +${mpAmt} MP and surges Mana Regen for 12s!`,
    });
    return true;
  }

  if (prop.kind === 'shrine_fury') {
    prop.state = 'used';
    applyStatus(p.statuses, 'shrine_fury', 20.0, 0.2);
    sim.emit({ type: 'prop_activated', kind: prop.kind, x: prop.x, y: prop.y, label: 'SHRINE OF FURY!' });
    sim.emit({
      type: 'server_log',
      tone: 'raid',
      text: 'Shrine of Fury ignites! +25% Movement Speed & +20% Critical Strike chance for 20s!',
    });
    return true;
  }

  if (prop.kind === 'cursed_chest') {
    prop.state = 'active_ambush';
    const floorIdx = Math.max(1, Math.min(4, sim.floor.floorNumber));
    const pool = FLOOR_CURSED_GUARDIANS[floorIdx] ?? FLOOR_CURSED_GUARDIANS[1]!;
    const count = floorIdx >= 3 ? 4 : 3;
    prop.guardiansRemaining = count;

    for (let i = 0; i < count; i++) {
      const a = (i * Math.PI * 2) / count + sim.rng.range(-0.25, 0.25);
      const gx = prop.x + Math.cos(a) * 62;
      const gy = prop.y + Math.sin(a) * 62;
      const defId = sim.rng.pick(pool);
      const m = sim.spawnMonster(defId, gx, gy);
      m.cursedChestId = prop.id;
    }

    sim.emit({ type: 'prop_activated', kind: prop.kind, x: prop.x, y: prop.y, label: 'CURSED AMBUSH!' });
    sim.emit({
      type: 'server_log',
      tone: 'raid',
      text: `CURSED STRONGBOX UNSEALED! Slay all ${count} Cursed Guardians to unlock its Relic!`,
    });
    return true;
  }

  if (prop.kind === 'tombstone' && prop.grave) {
    prop.state = 'active_ambush';
    prop.guardiansRemaining = 1;
    const grave = prop.grave;
    const a = sim.rng.range(0, Math.PI * 2);
    const gx = prop.x + Math.cos(a) * 62;
    const gy = prop.y + Math.sin(a) * 62;
    const affix = sim.rng.chance(0.5) ? 'hasted' : 'vampiric';
    const killer = sim.spawnEliteMonster(grave.killerId, gx, gy, affix);
    killer.tombstonePropId = prop.id;
    sim.emit({
      type: 'prop_activated',
      kind: prop.kind,
      x: prop.x,
      y: prop.y,
      label: `ENRAGED KILLER AWAKENS!`,
    });
    sim.emit({
      type: 'server_log',
      tone: 'raid',
      text: `FALLEN HERO GRAVE: "${grave.heroName} (Lv.${grave.level}) — Slain by ${grave.killerName}." Defeat the Enraged Killer!`,
    });
    return true;
  }

  return false;
}

export function handleTombstoneGuardianKilled(sim: GameSimulation, propId: number): void {
  const tomb = sim.props.find((p) => p.id === propId && p.kind === 'tombstone');
  if (!tomb || tomb.state !== 'active_ambush' || !tomb.grave) return;
  tomb.guardiansRemaining = Math.max(0, tomb.guardiansRemaining - 1);
  if (tomb.guardiansRemaining > 0) return;

  sim.pendingTombstonePropId = tomb.id;
  if (sim.phase === 'playing') {
    sim.phase = 'tombstone_choice';
  }
  sim.emit({
    type: 'server_log',
    tone: 'loot',
    text: `You avenged ${tomb.grave.heroName}! Choose to Plunder their Relic or Consecrate their Grave.`,
  });
}

export function handleCursedGuardianKilled(sim: GameSimulation, chestId: number): void {
  const chest = sim.props.find((p) => p.id === chestId && p.kind === 'cursed_chest');
  if (!chest || chest.state !== 'active_ambush') return;

  chest.guardiansRemaining = Math.max(0, chest.guardiansRemaining - 1);
  if (chest.guardiansRemaining > 0) return;

  // All Cursed Guardians slain — unlock the Strongbox & burst out guaranteed Relic + Gold + Runes!
  chest.state = 'used';
  sim.emit({ type: 'cursed_chest_unlocked', x: chest.x, y: chest.y });

  const floorIdx = Math.max(1, Math.min(4, sim.floor.floorNumber));
  const relicPool = FLOOR_CURSED_RELICS[floorIdx] ?? FLOOR_CURSED_RELICS[1]!;
  const relicId = pickSmartBiasedRelic(relicPool, sim.player.vocationId, () => sim.rng.next(), 0.65);
  const relicDef = getItemDef(relicId);

  const sealMods = computeSealModifiers(sim.activeSeals);
  const delveGoldMult = 1 + sim.delveStreak * 0.25;
  const goldAmt = Math.round((sim.rng.int(65, 115) + (floorIdx - 1) * 45) * sealMods.goldMult * delveGoldMult);
  sim.spawnLootDrop(chest.x - 16, chest.y + 8, 'gold', goldAmt, true);

  const runeId = sim.rng.pick(['rune_fireball', 'rune_frost_nova', 'rune_death', 'rune_vitality']);
  sim.spawnLootDrop(chest.x + 16, chest.y + 8, runeId, 2, false);

  if (relicDef) {
    sim.spawnLootDrop(chest.x, chest.y - 10, relicDef.id, 1, false, { isElite: true });
    sim.emit({ type: 'loot_dropped', itemId: relicDef.id, isRare: true, x: chest.x, y: chest.y - 10 });
  }

  let orbNote = '';
  if (!sim.gauntletMeta && (sim.atlasMods?.arcanistStrongboxChance ?? 0) > 0 && sim.rng.chance(sim.atlasMods.arcanistStrongboxChance)) {
    if (sim.rng.chance(0.65)) {
      sim.orbsEarned.chaos_orb += 1;
      orbNote = ' +1 Chaos Orb (Arcanist Coffers)!';
    } else {
      sim.orbsEarned.exalt_orb += 1;
      orbNote = ' +1 Exalt Slam (Arcanist Coffers)!';
    }
  }

  sim.emit({
    type: 'server_log',
    tone: 'loot',
    text: `CURSED STRONGBOX UNLOCKED! Claim your ${relicDef?.name ?? 'Relic'}, ${goldAmt} gp, and runes!${orbNote}`,
  });
}
