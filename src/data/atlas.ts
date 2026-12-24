export type AtlasBranchId = 'hunter' | 'greedlord' | 'sovereign';

export type AtlasNodeId =
  // Branch 1: Path of the Hunter (Elites & Treasure Goblins)
  | 'pack_bloodlust'
  | 'gilded_trails'
  | 'honed_spoils'
  | 'orb_hoarders'
  | 'twin_champions'
  | 'apex_predator'
  // Branch 2: Path of the Greedlord (Strongboxes, Breaches & Greed Altar)
  | 'vault_rumors'
  | 'arcanist_coffers'
  | 'widening_tears'
  | 'lingering_rifts'
  | 'blood_tribute'
  | 'lord_of_avarice'
  // Branch 3: Path of the Sovereign (Bosses, Terrorized & Pinnacles)
  | 'terror_escalation'
  | 'ember_harvest'
  | 'sovereigns_tribute'
  | 'keymasters_instinct'
  | 'pinnacle_fortune'
  | 'twin_throne';

export interface AtlasNodeDef {
  id: AtlasNodeId;
  branch: AtlasBranchId;
  tier: 1 | 2 | 3 | 4 | 5 | 6;
  requires?: AtlasNodeId;
  isKeystone?: boolean;
  name: string;
  shortEffect: string;
  description: string;
}

export const ATLAS_RESPEC_GOLD_COST = 500;
export const MAX_ATLAS_POINTS = 18;

export const ATLAS_BRANCHES: Array<{
  id: AtlasBranchId;
  name: string;
  subtitle: string;
  accentColor: string;
}> = [
  {
    id: 'hunter',
    name: 'Path of the Hunter',
    subtitle: 'Elites, Twin Champions & Treasure Goblins',
    accentColor: '#fbbf24',
  },
  {
    id: 'greedlord',
    name: 'Path of the Greedlord',
    subtitle: 'Strongboxes, Breach Tears & Greed Altar',
    accentColor: '#c084fc',
  },
  {
    id: 'sovereign',
    name: 'Path of the Sovereign',
    subtitle: 'Terrorized Biomes, Bosses & Pinnacles',
    accentColor: '#f87171',
  },
];

export const ATLAS_NODES: Record<AtlasNodeId, AtlasNodeDef> = {
  // ── PATH OF THE HUNTER ──
  pack_bloodlust: {
    id: 'pack_bloodlust',
    branch: 'hunter',
    tier: 1,
    name: 'Pack Bloodlust',
    shortEffect: '+25% Elite Frequency',
    description: 'Elite Champions spawn 25% more frequently across every floor and Endless Depth.',
  },
  gilded_trails: {
    id: 'gilded_trails',
    branch: 'hunter',
    tier: 2,
    requires: 'pack_bloodlust',
    name: 'Gilded Trails',
    shortEffect: '+100% Goblin Chance',
    description: 'Doubles the chance for a Covetous Treasure Goblin to appear during your expedition.',
  },
  honed_spoils: {
    id: 'honed_spoils',
    branch: 'hunter',
    tier: 3,
    requires: 'gilded_trails',
    name: 'Honed Spoils',
    shortEffect: '+2 Item Level (Elites/Goblins)',
    description: 'Gear dropped by Elite Champions and Treasure Goblins rolls +2 higher Item Level for Tier 4–5 affixes.',
  },
  orb_hoarders: {
    id: 'orb_hoarders',
    branch: 'hunter',
    tier: 4,
    requires: 'honed_spoils',
    name: 'Orb Hoarders',
    shortEffect: '+35% Elite Orb Drops',
    description: 'Increases Chaos Reforge and Exalted Ember Slam drop odds from Elite Champions by +35%.',
  },
  twin_champions: {
    id: 'twin_champions',
    branch: 'hunter',
    tier: 5,
    requires: 'orb_hoarders',
    name: 'Twin Champions',
    shortEffect: '25% Twin Elite Pairs',
    description: '25% chance whenever an Elite spawns to summon a lethal Twin Elite partner for double loot & XP.',
  },
  apex_predator: {
    id: 'apex_predator',
    branch: 'hunter',
    tier: 6,
    requires: 'twin_champions',
    isKeystone: true,
    name: 'Apex Predator',
    shortEffect: 'KEYSTONE: Guaranteed Goblin Orb + Unique • +40% Elite Uniques',
    description:
      'Covetous Treasure Goblins guarantee a Chaos/Exalt Orb plus an Epic/Unique roll; Elites gain +15% HP & +40% Unique odds.',
  },

  // ── PATH OF THE GREEDLORD ──
  vault_rumors: {
    id: 'vault_rumors',
    branch: 'greedlord',
    tier: 1,
    name: 'Vault Rumors',
    shortEffect: '+1 Extra Cursed Strongbox',
    description: 'Every floor spawns +1 additional Cursed Strongbox guarded by ambush packs.',
  },
  arcanist_coffers: {
    id: 'arcanist_coffers',
    branch: 'greedlord',
    tier: 2,
    requires: 'vault_rumors',
    name: 'Arcanist Coffers',
    shortEffect: '35% Strongbox Orb Cache',
    description: 'Unsealing any Cursed Strongbox has a 35% chance to award a Chaos Orb or Exalted Ember Slam.',
  },
  widening_tears: {
    id: 'widening_tears',
    branch: 'greedlord',
    tier: 3,
    requires: 'arcanist_coffers',
    name: 'Widening Tears',
    shortEffect: '+100% Abyssal Breach Chance',
    description: 'Doubles the spawn rate of optional Abyssal Breach Tears inside the Catacombs & Endless Depths.',
  },
  lingering_rifts: {
    id: 'lingering_rifts',
    branch: 'greedlord',
    tier: 4,
    requires: 'widening_tears',
    name: 'Lingering Rifts',
    shortEffect: '+4s Breach • +30% Coffer Loot',
    description: 'Abyssal Breach Tears last 24s instead of 20s and pay +30% richer Breach Coffer rewards.',
  },
  blood_tribute: {
    id: 'blood_tribute',
    branch: 'greedlord',
    tier: 5,
    requires: 'lingering_rifts',
    name: 'Blood Tribute',
    shortEffect: 'Greed Altar +1 Extra Key',
    description: 'Surviving the 35s Double-or-Nothing Greed Altar awards +1 additional Abyssal Seal Key.',
  },
  lord_of_avarice: {
    id: 'lord_of_avarice',
    branch: 'greedlord',
    tier: 6,
    requires: 'blood_tribute',
    isKeystone: true,
    name: 'Lord of Avarice',
    shortEffect: 'KEYSTONE: Greed Altar Guarantees Corruption Orb + 2.5× Gold',
    description:
      'Greed Altar guarantees an Abyssal Corruption Orb and pays 2.5× Run Gold (instead of 2×), but the Blood Ring shrinks 15% faster!',
  },

  // ── PATH OF THE SOVEREIGN ──
  terror_escalation: {
    id: 'terror_escalation',
    branch: 'sovereign',
    tier: 1,
    name: 'Terror Escalation',
    shortEffect: '+25% Terrorized Unique/Key Odds',
    description: 'Rotating Terrorized Biomes grant an extra +25% Class Unique and Abyssal Seal Key drop bonus.',
  },
  ember_harvest: {
    id: 'ember_harvest',
    branch: 'sovereign',
    tier: 2,
    requires: 'terror_escalation',
    name: 'Ember Harvest',
    shortEffect: '+1 Extra Boss Ember',
    description: 'Every slain Raid Boss awards +1 additional Boss Ember for Blacksmith Vorak’s Forge.',
  },
  sovereigns_tribute: {
    id: 'sovereigns_tribute',
    branch: 'sovereign',
    tier: 3,
    requires: 'ember_harvest',
    name: 'Sovereign’s Tribute',
    shortEffect: '35% Boss Exalt/Corruption Orb',
    description: 'Every Raid Boss gains +35% bonus chance to drop an Exalted Ember Slam or Abyssal Corruption Orb.',
  },
  keymasters_instinct: {
    id: 'keymasters_instinct',
    branch: 'sovereign',
    tier: 4,
    requires: 'sovereigns_tribute',
    name: 'Keymaster’s Instinct',
    shortEffect: '+25% Floor -1..-3 Key Chance',
    description: 'Adds +25% Abyssal Seal Key drop chance to Floor -1, -2, and -3 Raid Bosses.',
  },
  pinnacle_fortune: {
    id: 'pinnacle_fortune',
    branch: 'sovereign',
    tier: 5,
    requires: 'keymasters_instinct',
    name: 'Pinnacle Fortune',
    shortEffect: '+1 Crucible Choice / +1 Labyrinth Ember',
    description: 'Demon Crucible offers 4 Class Unique choices (when available) and Cinder Labyrinth drops +1 extra Boss Ember.',
  },
  twin_throne: {
    id: 'twin_throne',
    branch: 'sovereign',
    tier: 6,
    requires: 'pinnacle_fortune',
    isKeystone: true,
    name: 'Twin Throne',
    shortEffect: 'KEYSTONE: 20% Twin Raid Bosses on Depth -5+ for 2× Spoils',
    description:
      'On Endless Depth -5+, 20% chance to summon a deadly Twin Raid Boss pair — slaying both awards 2× Keys, 2× Embers & a Guaranteed Class Unique!',
  },
};

export const ATLAS_NODE_LIST: AtlasNodeDef[] = Object.values(ATLAS_NODES);

export function getAtlasBranchNodes(branch: AtlasBranchId): AtlasNodeDef[] {
  return ATLAS_NODE_LIST.filter((n) => n.branch === branch).sort((a, b) => a.tier - b.tier);
}

export function isValidAtlasNodeId(id: unknown): id is AtlasNodeId {
  return typeof id === 'string' && Object.hasOwn(ATLAS_NODES, id);
}

/**
 * Sanitizes allocated Atlas nodes enforcing strict sequential prerequisites along each branch.
 */
export function sanitizeAtlasNodes(raw: unknown, maxPoints = MAX_ATLAS_POINTS): AtlasNodeId[] {
  if (!Array.isArray(raw)) return [];
  const rawSet = new Set<AtlasNodeId>();
  for (const x of raw) {
    if (isValidAtlasNodeId(x)) rawSet.add(x);
  }
  const clean: AtlasNodeId[] = [];
  for (const branch of ATLAS_BRANCHES) {
    for (const node of getAtlasBranchNodes(branch.id)) {
      if (!rawSet.has(node.id)) break; // Stop along this branch if prerequisite missing!
      if (clean.length >= maxPoints) break;
      clean.push(node.id);
    }
  }
  return clean;
}

export interface AtlasModifiers {
  eliteRateMult: number;
  goblinSpawnMult: number;
  eliteGoblinIlvlBonus: number;
  eliteOrbMult: number;
  twinEliteChance: number;
  apexPredator: boolean;
  extraStrongboxes: number;
  arcanistStrongboxChance: number;
  breachSpawnMult: number;
  breachDurationBonus: number;
  breachLootMult: number;
  greedExtraKeys: number;
  lordOfAvarice: boolean;
  terrorExtraMult: number;
  extraBossEmbers: number;
  bossOrbBonusChance: number;
  earlyBossKeyBonus: number;
  pinnacleFortune: boolean;
  twinThroneChance: number;
}

export function computeAtlasModifiers(nodes: readonly AtlasNodeId[] | undefined): AtlasModifiers {
  const has = (id: AtlasNodeId) => Boolean(nodes?.includes(id));
  return {
    eliteRateMult: has('pack_bloodlust') ? 1.25 : 1.0,
    goblinSpawnMult: has('gilded_trails') ? 2.0 : 1.0,
    eliteGoblinIlvlBonus: has('honed_spoils') ? 2 : 0,
    eliteOrbMult: has('orb_hoarders') ? 1.35 : 1.0,
    twinEliteChance: has('twin_champions') ? 0.25 : 0,
    apexPredator: has('apex_predator'),
    extraStrongboxes: has('vault_rumors') ? 1 : 0,
    arcanistStrongboxChance: has('arcanist_coffers') ? 0.35 : 0,
    breachSpawnMult: has('widening_tears') ? 2.0 : 1.0,
    breachDurationBonus: has('lingering_rifts') ? 4 : 0,
    breachLootMult: has('lingering_rifts') ? 1.3 : 1.0,
    greedExtraKeys: has('blood_tribute') ? 1 : 0,
    lordOfAvarice: has('lord_of_avarice'),
    terrorExtraMult: has('terror_escalation') ? 0.25 : 0,
    extraBossEmbers: has('ember_harvest') ? 1 : 0,
    bossOrbBonusChance: has('sovereigns_tribute') ? 0.35 : 0,
    earlyBossKeyBonus: has('keymasters_instinct') ? 0.25 : 0,
    pinnacleFortune: has('pinnacle_fortune'),
    twinThroneChance: has('twin_throne') ? 0.2 : 0,
  };
}
