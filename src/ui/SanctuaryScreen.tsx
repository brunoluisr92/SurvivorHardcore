import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  formatAffixRoll,
  formatCorruptedImplicit,
  getGearInstanceScore,
  rollGearInstance,
  type GearInstance,
} from '../data/affixes';
import {
  ATLAS_BRANCHES,
  ATLAS_RESPEC_GOLD_COST,
  getAtlasBranchNodes,
  MAX_ATLAS_POINTS,
} from '../data/atlas';
import {
  BLESSING_LIST,
  getWaypointStartLevel,
  PROMOTION_COST,
  PROMOTION_PASSIVES,
} from '../data/blessings';
import { TEMPLE_EMOTES, type TempleEmoteId } from '../data/bounties';
import {
  buildEndlessFloorDef,
  getActiveTerrorizedBiome,
  PINNACLE_PORTAL_LIST,
  PINNACLE_PORTALS,
} from '../data/endgame';
import { FLOORS, getFloorDef } from '../data/floors';
import { getDailyGauntletSpec, type GauntletLeaderboardEntry } from '../data/gauntlet';
import { getKarmaTier } from '../data/graves';
import { canVocationEquip, formatVocationReqLabel, getItemDef } from '../data/items';
import {
  getMasteriesForVocation,
  type MasteryTierLevel,
} from '../data/masteries';
import { getMonsterDef } from '../data/monsters';
import { ABYSSAL_SEAL_LIST, computeSealModifiers, MAX_ACTIVE_SEALS } from '../data/seals';
import { getItemRelicSet } from '../data/sets';
import {
  ABYSSAL_CONTRACTS,
  CODEX_CRAFT_DUST_COST,
  CODEX_CRAFT_GOLD_COST,
  getSmugglerOffers,
  getUnownedCodexRelics,
  KARMA_REROLL_TOKEN_COST,
  SMUGGLER_REROLL_COST,
} from '../data/smuggler';
import { getSpellDef } from '../data/spells';
import { reportVerifiedHeraldMilestone } from '../sanctuary/bountyService';
import { claimOnlineTributes } from '../sanctuary/graveService';
import type {
  AbyssalSealId,
  BlessingId,
  EquipmentSlot,
  ItemDef,
  PinnacleMode,
  SpellDef,
  VocationId,
} from '../data/types';
import { VOCATIONS } from '../data/vocations';
import {
  SanctuaryRenderer,
  type SanctuaryStationZone,
} from '../sanctuary/sanctuaryRenderer';
import {
  HybridSanctuaryTransport,
  type SanctuaryChatMessage,
  type SanctuaryPeer,
  type SanctuaryPresenceTransport,
  type SanctuaryStationId,
} from '../sanctuary/sanctuaryTransport';
import type { InventoryStack } from '../sim/types';
import {
  addItemToStash,
  allocateAtlasNode,
  applyCharacterVocationChoice,
  bulkSalvageDuplicateGear,
  bulkSalvageOffClassGear,
  bulkSellCommonUncommonGear,
  buyKarmaRerollToken,
  buySmugglerItem,
  claimAbyssalContract,
  computeEarnedAtlasPoints,
  craftUnownedCodexRelic,
  type CloakAccentId,
  decodeRecoveryRune,
  encodeRecoveryRune,
  getActiveCharacter,
  getKarmaBlessingDiscountPct,
  hasActiveGauntletCrown,
  removeItemFromStash,
  rerollSmugglerStock,
  respecAtlasTree,
  salvageGearInstance,
  saveDepot,
  sellGearInstance,
  setActiveCharacterBlessings,
  setCharacterMasteryChoice,
  spendAbyssalKeys,
  toggleGearFavorite,
  type DepotState,
} from '../storage/persistence';
import { BaroqueCorners } from './BaroqueFrame';
import { BestiaryDrawer } from './BestiaryDrawer';
import { FloatingJoystick } from './FloatingJoystick';
import { ForgeDrawer } from './ForgeDrawer';
import { GauntletDrawer } from './GauntletDrawer';
import { VocationAwakeningModal } from './Modals';
import { CrownIcon, FlameIcon, ShieldIcon, SkullIcon, SoundIcon, SwordIcon } from './PixelIcons';
import { getActionIconUrl, getItemIconUrl } from './spellIcons';

export interface SanctuaryScreenProps {
  depot: DepotState;
  touchControlsActive?: boolean;
  musicMuted?: boolean;
  initialDrawer?: SanctuaryStationId | 'gauntlet' | 'forge' | null;
  onToggleMusic?: () => void;
  onBackToTitle: () => void;
  onOpenHeroes: () => void;
  onUpdateDepot: (next: DepotState | ((prev: DepotState) => DepotState)) => void;
  onStartRun: (
    vocationId: VocationId,
    carriedEquipment: Partial<Record<EquipmentSlot, string>>,
    carriedBackpack: InventoryStack[],
    floorNumber: number,
    activeSeals: AbyssalSealId[],
    extra?: {
      terrorized?: boolean;
      pinnacleMode?: PinnacleMode;
      carriedGearInstances?: Partial<Record<EquipmentSlot, GearInstance>>;
    },
  ) => void;
  onStartGauntlet: (isOfficial: boolean, onlineEntries: GauntletLeaderboardEntry[]) => void;
}

type DrawerId = SanctuaryStationId | 'gauntlet' | 'forge' | null;

const TEMPLE_SHOP_IDS = [
  'health_potion',
  'strong_health_potion',
  'mana_potion',
  'strong_mana_potion',
  'ham',
  'dragon_ham',
  'rune_fireball',
  'rune_frost_nova',
  'rune_vitality',
  'rune_death',
  'rune_barrier',
  'amulet_of_loss',
];

const RARITY_BORDER: Record<string, string> = {
  common: '#52473d',
  uncommon: '#5b9a72',
  rare: '#5885b3',
  epic: '#8d63a8',
  legendary: '#c89b3c',
};

const PREVIEW_SLOTS: EquipmentSlot[] = ['amulet', 'weapon', 'armor', 'shield', 'ring', 'boots'];

function formatItemStats(def: ItemDef): string {
  const parts: string[] = [];
  const s = def.stats;
  if (s) {
    if (s.attackBonus) parts.push(`+${s.attackBonus} ATK`);
    if (s.armor) parts.push(`+${s.armor} ARM`);
    if (s.shieldDef) parts.push(`+${s.shieldDef} DEF`);
    if (s.magicLevelBonus) parts.push(`+${s.magicLevelBonus} ML`);
    if (s.maxHpBonus) parts.push(`+${s.maxHpBonus} HP`);
    if (s.maxManaBonus) parts.push(`+${s.maxManaBonus} MP`);
    if (s.speedBonus) parts.push(`${s.speedBonus > 0 ? '+' : ''}${s.speedBonus} SPD`);
    if (s.fireResist) parts.push(`+${Math.round(s.fireResist * 100)}% Fire Res`);
    if (s.earthResist) parts.push(`+${Math.round(s.earthResist * 100)}% Earth Res`);
    if (s.energyResist) parts.push(`+${Math.round(s.energyResist * 100)}% Energy Res`);
    if (s.deathResist) parts.push(`+${Math.round(s.deathResist * 100)}% Death Res`);
    if (s.physicalResist) parts.push(`+${Math.round(s.physicalResist * 100)}% Phys Res`);
    if (s.hpRegenBonus) parts.push(`+${s.hpRegenBonus} HP/s`);
    if (s.manaRegenBonus) parts.push(`+${s.manaRegenBonus} MP/s`);
    if (s.hybridElement) parts.push(`30% ${s.hybridElement.toUpperCase()}`);
    if (s.wandManaCost) parts.push(`${s.wandManaCost} MP/shot`);
    if (s.grantsStealth) parts.push('Stealth (T1–2)');
    if (s.magicShieldOnEquip) parts.push('Arcane Shield');
    if (s.preventsDrunk) parts.push('Drunk Immune');
    if (s.heavyArmor) parts.push('Heavy Plate');
  }
  return parts.join(' • ');
}

export function SanctuaryScreen({
  depot,
  touchControlsActive = false,
  musicMuted = false,
  initialDrawer = null,
  onToggleMusic,
  onBackToTitle,
  onOpenHeroes,
  onUpdateDepot,
  onStartRun,
  onStartGauntlet,
}: SanctuaryScreenProps) {
  const activeChar = getActiveCharacter(depot);
  const [vocationId, setVocationId] = useState<VocationId>(
    activeChar?.vocationId ?? depot.lastVocation,
  );
  const [showOracleModal, setShowOracleModal] = useState(false);
  const [selectedFloor, setSelectedFloor] = useState<number>(1);
  // Transactional staging: NEVER mutates depot.stash / depot.gearStash until handleLaunch()!
  const [stagedEquipment, setStagedEquipment] = useState<Partial<Record<EquipmentSlot, string>>>({});
  const [stagedGearInstances, setStagedGearInstances] = useState<Partial<Record<EquipmentSlot, GearInstance>>>({});
  const [stagedBackpack, setStagedBackpack] = useState<InventoryStack[]>([]);
  const [vaultTab, setVaultTab] = useState<'all' | 'uniques' | 'weapons' | 'armor' | 'supplies'>('all');
  const [onlyMyClass, setOnlyMyClass] = useState<boolean>(false);
  const [activeDrawer, setActiveDrawer] = useState<DrawerId>(initialDrawer);
  const [bestiaryTab, setBestiaryTab] = useState<'monsters' | 'codex'>('monsters');
  const [merchantTab, setMerchantTab] = useState<'apothecary' | 'smuggler'>('apothecary');
  const [stairsTab, setStairsTab] = useState<'depths' | 'pinnacles' | 'atlas'>('depths');
  const [endlessDepth, setEndlessDepth] = useState<number>(() => Math.max(5, depot.unlockedMaxFloor));
  const [terrorTick, setTerrorTick] = useState<number>(() => Date.now());
  useEffect(() => {
    const id = window.setInterval(() => setTerrorTick(Date.now()), 15000);
    return () => window.clearInterval(id);
  }, []);
  const activeTerror = useMemo(() => getActiveTerrorizedBiome(terrorTick), [terrorTick]);
  const [drawerNotice, setDrawerNotice] = useState('');
  useEffect(() => {
    setDrawerNotice('');
  }, [activeDrawer]);
  const [selectedSeals, setSelectedSeals] = useState<AbyssalSealId[]>([]);
  const [chatExpanded, setChatExpanded] = useState(false);
  const [inspectedPeer, setInspectedPeer] = useState<SanctuaryPeer | null>(null);
  const [showRecoveryModal, setShowRecoveryModal] = useState(false);
  const [recoveryInput, setRecoveryInput] = useState('');
  const [recoveryFeedback, setRecoveryFeedback] = useState('');
  const [nearestStation, setNearestStation] = useState<SanctuaryStationZone | null>(null);
  const [chatInput, setChatInput] = useState('');
  const [chatMessages, setChatMessages] = useState<SanctuaryChatMessage[]>([]);
  const [peerCount, setPeerCount] = useState(5);
  const [connectionMode, setConnectionMode] = useState<'online' | 'local'>('local');
  const [inspected, setInspected] = useState<
    | { kind: 'item'; def: ItemDef; hint: string; instance?: GearInstance }
    | { kind: 'spell'; spell: SpellDef }
    | null
  >(null);

  const hostRef = useRef<HTMLDivElement | null>(null);
  const rendererRef = useRef<SanctuaryRenderer | null>(null);
  const transportRef = useRef<SanctuaryPresenceTransport | null>(null);
  const keysRef = useRef<Set<string>>(new Set());
  const virtualMoveRef = useRef<{ x: number; y: number }>({ x: 0, y: 0 });
  const activeDrawerRef = useRef<DrawerId>(null);
  const chatInputRef = useRef<HTMLInputElement | null>(null);
  const chatScrollRef = useRef<HTMLDivElement | null>(null);

  activeDrawerRef.current = activeDrawer;

  const voc = VOCATIONS[vocationId];
  const hasAoL = stagedEquipment.amulet === 'amulet_of_loss';
  const riskedItemCount =
    Object.keys(stagedEquipment).length +
    stagedBackpack.reduce((acc, s) => acc + s.count, 0);

  const stagedGearUids = useMemo(() => {
    const s = new Set<string>();
    for (const g of Object.values(stagedGearInstances)) {
      if (g) s.add(g.uid);
    }
    return s;
  }, [stagedGearInstances]);

  // Compute remaining consumable Vault view dynamically by subtracting staged backpack from depot.stash
  const displayedStash = useMemo(() => {
    let view = depot.stash.map((s) => ({ ...s }));
    for (const stack of stagedBackpack) {
      view = removeItemFromStash(view, stack.itemId, stack.count);
    }
    return view;
  }, [depot.stash, stagedBackpack]);

  const displayedGear = useMemo(() => {
    return [...(depot.gearStash ?? [])]
      .filter((g) => !stagedGearUids.has(g.uid))
      .sort((a, b) => {
        if (Boolean(a.favorite) !== Boolean(b.favorite)) return a.favorite ? -1 : 1;
        return getGearInstanceScore(b) - getGearInstanceScore(a);
      });
  }, [depot.gearStash, stagedGearUids]);

  const previewGear: Partial<Record<EquipmentSlot, string>> = useMemo(
    () => ({
      weapon: voc.startingWeaponId,
      armor: voc.startingArmorId,
      ...(voc.startingShieldId ? { shield: voc.startingShieldId } : {}),
      ...stagedEquipment,
    }),
    [voc, stagedEquipment],
  );

  // Commit safe vault deductions ONLY when descending into the Catacombs — and strictly reconcile against real stash!
  const handleLaunch = useCallback(
    (floorOverride?: number, extra?: { terrorized?: boolean; pinnacleMode?: PinnacleMode }) => {
      const pinnacleMode = extra?.pinnacleMode;
      if (pinnacleMode) {
        const portal = PINNACLE_PORTALS[pinnacleMode];
        if ((depot.abyssalKeys ?? 0) < portal.keyCost) {
          setDrawerNotice(`Requires ${portal.keyCost} Abyssal Seal Key${portal.keyCost > 1 ? 's' : ''} (Held: ${depot.abyssalKeys ?? 0}).`);
          return;
        }
      }
      const targetFloor = pinnacleMode
        ? 5
        : Math.max(1, Math.min(depot.unlockedMaxFloor, floorOverride ?? selectedFloor));
      const isTerrorizedRun =
        !pinnacleMode && (extra?.terrorized ?? targetFloor === activeTerror.floorNumber);
      let remaining = depot.stash.map((s) => ({ ...s }));
      let remainingGear = [...(depot.gearStash ?? [])];
      const verifiedEquip: Partial<Record<EquipmentSlot, string>> = {};
      const verifiedGearInstances: Partial<Record<EquipmentSlot, GearInstance>> = {};
      for (const [slot, itemId] of Object.entries(stagedEquipment) as Array<[EquipmentSlot, string | undefined]>) {
        if (!itemId) continue;
        const stagedInst = stagedGearInstances[slot];
        if (stagedInst) {
          const gIdx = remainingGear.findIndex((g) => g.uid === stagedInst.uid);
          if (gIdx >= 0) {
            const [picked] = remainingGear.splice(gIdx, 1);
            if (picked) {
              verifiedEquip[slot] = picked.itemId;
              verifiedGearInstances[slot] = picked;
              continue;
            }
          }
        }
        const avail = remaining.find((s) => s.itemId === itemId)?.count ?? 0;
        if (avail >= 1) {
          remaining = removeItemFromStash(remaining, itemId, 1);
          verifiedEquip[slot] = itemId;
        }
      }
      const verifiedPack: InventoryStack[] = [];
      for (const stack of stagedBackpack) {
        const avail = remaining.find((s) => s.itemId === stack.itemId)?.count ?? 0;
        const take = Math.min(avail, stack.count);
        if (take > 0) {
          remaining = removeItemFromStash(remaining, stack.itemId, take);
          verifiedPack.push({ itemId: stack.itemId, count: take });
        }
      }
      let nextDepot: DepotState = {
        ...depot,
        stash: remaining,
        gearStash: remainingGear,
        lastVocation: vocationId,
      };
      if (pinnacleMode) {
        const spent = spendAbyssalKeys(nextDepot, PINNACLE_PORTALS[pinnacleMode].keyCost);
        if (!spent.ok) {
          setDrawerNotice(spent.reason ?? 'Not enough Abyssal Seal Keys.');
          return;
        }
        nextDepot = spent.nextDepot;
      }
      saveDepot(nextDepot);
      onUpdateDepot(nextDepot);
      onStartRun(vocationId, verifiedEquip, verifiedPack, targetFloor, pinnacleMode ? [] : selectedSeals, {
        terrorized: isTerrorizedRun,
        pinnacleMode,
        carriedGearInstances: verifiedGearInstances,
      });
    },
    [
      depot,
      vocationId,
      selectedFloor,
      selectedSeals,
      activeTerror.floorNumber,
      onUpdateDepot,
      onStartRun,
      stagedEquipment,
      stagedGearInstances,
      stagedBackpack,
    ],
  );

  const toggleSeal = (sealId: AbyssalSealId) => {
    setSelectedSeals((prev) => {
      if (prev.includes(sealId)) return prev.filter((id) => id !== sealId);
      if (prev.length >= MAX_ACTIVE_SEALS) return prev;
      return [...prev, sealId];
    });
  };

  const handleLaunchRef = useRef(handleLaunch);
  handleLaunchRef.current = handleLaunch;

  const activateStation = useCallback(
    (stationId: SanctuaryStationId) => {
      setInspected(null);
      setActiveDrawer(stationId);
    },
    [],
  );

  const karmaDiscountPct = getKarmaBlessingDiscountPct(depot.consecrationKarma);
  const getDiscountedBlessingCost = (baseCost: number) =>
    Math.max(50, Math.round(baseCost * (1 - karmaDiscountPct / 100)));

  const buyBlessing = (blessingId: BlessingId) => {
    const def = BLESSING_LIST.find((b) => b.id === blessingId);
    if (!def || depot.activeBlessings.includes(blessingId)) return;
    const effCost = getDiscountedBlessingCost(def.cost);
    if (depot.gold < effCost) return;
    const withBlessings = setActiveCharacterBlessings(depot, [...depot.activeBlessings, blessingId]);
    const next: DepotState = {
      ...withBlessings,
      gold: depot.gold - effCost,
    };
    saveDepot(next);
    onUpdateDepot(next);
  };

  const handleBuyKarmaReroll = () => {
    const res = buyKarmaRerollToken(depot);
    if (!res.ok) {
      setDrawerNotice(res.reason ?? 'Not enough Consecration Karma.');
      return;
    }
    onUpdateDepot(res.nextDepot);
    setDrawerNotice('Acquired +1 Sanctified Reroll Token for your next Catacombs run!');
  };

  const handleSelectMastery = (tier: MasteryTierLevel, masteryId: string) => {
    const cid = activeChar?.id ?? depot.activeCharacterId;
    if (!cid) return;
    const res = setCharacterMasteryChoice(depot, cid, tier, masteryId);
    if (!res.ok) {
      setDrawerNotice(res.reason ?? 'Cannot select mastery yet.');
      return;
    }
    onUpdateDepot(res.nextDepot);
    setDrawerNotice(`Inscribed Lv.${tier} Vocation Mastery permanently onto ${activeHeroName}!`);
  };

  const purchasePromotion = (vid: VocationId) => {
    const eligible = depot.cinderlordDefeated || activeHeroLevel >= 20;
    if (!eligible || depot.promotedVocations.includes(vid) || depot.gold < PROMOTION_COST) {
      return;
    }
    const next: DepotState = {
      ...depot,
      gold: depot.gold - PROMOTION_COST,
      promotedVocations: [...depot.promotedVocations, vid],
    };
    saveDepot(next);
    onUpdateDepot(next);
  };

  const activateStationRef = useRef(activateStation);
  activateStationRef.current = activateStation;

  const selectVocation = useCallback(
    (vid: VocationId) => {
      setVocationId(vid);
      rendererRef.current?.setPlayerVocation(vid);
      rendererRef.current?.setPlayerIdentity(
        depot.heroName,
        depot.activeTitle,
        depot.promotedVocations.includes(vid),
      );
    },
    [depot.heroName, depot.activeTitle, depot.promotedVocations],
  );

  const updateProfile = useCallback(
    (patch: { heroName?: string; activeTitle?: string }) => {
      const nextName = patch.heroName ? patch.heroName.trim().slice(0, 18) : depot.heroName;
      const nextTitle = patch.activeTitle !== undefined ? patch.activeTitle : depot.activeTitle;
      const characters = depot.characters.map((c) =>
        c.id === depot.activeCharacterId
          ? {
              ...c,
              ...(patch.heroName && !c.nameToken ? { name: nextName } : {}),
              activeTitle: nextTitle,
            }
          : c,
      );
      const next: DepotState = {
        ...depot,
        heroName: nextName,
        activeTitle: nextTitle,
        characters,
      };
      saveDepot(next);
      onUpdateDepot(next);
      rendererRef.current?.setPlayerIdentity(
        nextName,
        nextTitle,
        next.promotedVocations.includes(vocationId),
      );
    },
    [depot, onUpdateDepot, vocationId],
  );

  const activeHeroName = activeChar?.name ?? depot.heroName;
  const activeHeroLevel = activeChar?.level ?? 1;
  const karmaTier = getKarmaTier(depot.consecrationKarma);
  const hasKarmaHalo = Boolean(karmaTier?.hasSanctuaryHalo);
  const hasGauntletCrown = hasActiveGauntletCrown(depot);
  const gauntletOfficialReady =
    depot.dailyGauntlet.lastOfficialDate !== getDailyGauntletSpec().dateKey;
  const displayedTitle = depot.activeTitle || karmaTier?.title || '';
  const cloakHexMap: Record<CloakAccentId, string> = {
    crimson: '#dc2626',
    sapphire: '#2563eb',
    emerald: '#16a34a',
    amber: '#d97706',
    obsidian: '#7c3aed',
  };
  const activeCloakHex = activeChar?.cloakAccent ? cloakHexMap[activeChar.cloakAccent] : '#c89b3c';
  const canAwakenAtOracle = Boolean(
    activeChar && activeChar.vocationId === 'adventurer' && activeChar.level >= 8,
  );

  useEffect(() => {
    const nextVoc = activeChar?.vocationId ?? depot.lastVocation;
    setVocationId(nextVoc);
    // Strip any staged equipment that violates strict vocation locks when switching characters!
    setStagedEquipment((prev) => {
      let changed = false;
      const cleaned: Partial<Record<EquipmentSlot, string>> = {};
      for (const [slot, id] of Object.entries(prev) as Array<[EquipmentSlot, string | undefined]>) {
        if (!id) continue;
        if (canVocationEquip(nextVoc, id, cleaned).ok) {
          cleaned[slot] = id;
        } else {
          changed = true;
        }
      }
      return changed ? cleaned : prev;
    });
    rendererRef.current?.setPlayerVocation(nextVoc);
    rendererRef.current?.setPlayerIdentity(
      activeHeroName,
      displayedTitle,
      nextVoc !== 'adventurer' && depot.promotedVocations.includes(nextVoc),
      activeCloakHex,
      activeChar?.nameToken,
      hasKarmaHalo,
      hasGauntletCrown,
      {
        level: activeHeroLevel,
        cloakAccent: activeChar?.cloakAccent ?? 'crimson',
        karma: depot.consecrationKarma,
        bestFloor: depot.unlockedMaxFloor,
        weaponId: stagedEquipment.weapon ?? '',
        armorId: stagedEquipment.armor ?? '',
      },
    );
  }, [
    activeChar?.vocationId,
    activeChar?.nameToken,
    activeChar?.cloakAccent,
    activeHeroLevel,
    depot.lastVocation,
    depot.consecrationKarma,
    depot.unlockedMaxFloor,
    stagedEquipment.weapon,
    stagedEquipment.armor,
    activeHeroName,
    displayedTitle,
    depot.promotedVocations,
    activeCloakHex,
    hasKarmaHalo,
    hasGauntletCrown,
  ]);

  // Claim any online Consecration Gold tributes atomically and credit the actual rescuer(s)!
  useEffect(() => {
    let cancelled = false;
    void claimOnlineTributes(activeHeroName, activeChar?.nameToken).then(({ gold: tributeGold, consecrators }) => {
      if (cancelled || tributeGold <= 0) return;
      onUpdateDepot((prev) => {
        const next: DepotState = {
          ...prev,
          gold: Math.min(9_999_999, prev.gold + tributeGold),
        };
        saveDepot(next);
        return next;
      });
      const helperText =
        consecrators.length > 0 ? consecrators.join(', ') : 'A fellow adventurer';
      transportRef.current?.broadcastAnnouncement(
        `${helperText} consecrated your Fallen Hero Grave — +${tributeGold} gp tribute delivered to your Vault!`,
      );
    });
    return () => {
      cancelled = true;
    };
  }, [activeHeroName, activeChar?.nameToken, onUpdateDepot]);

  // Auto-scroll Sanctuary Chat whenever new lines arrive
  useEffect(() => {
    const el = chatScrollRef.current;
    if (el) el.scrollTop = el.scrollHeight;
  }, [chatMessages]);

  // Mount Walkable 2.5D Ashgate Temple Sanctuary PixiJS Hall
  useEffect(() => {
    const hostEl = hostRef.current;
    if (!hostEl) return;

    let cancelled = false;
    let rafId = 0;

    const transport = new HybridSanctuaryTransport(depot.runHistory);
    transport.setMutedPlayers(depot.mutedPlayers ?? []);
    transportRef.current = transport;
    setChatMessages([...transport.getMessages()]);
    setPeerCount(transport.getHallCount());
    setConnectionMode(transport.getConnectionMode());

    const onKeyDown = (e: KeyboardEvent) => {
      const targetTag = (e.target as HTMLElement | null)?.tagName;
      const inInput = targetTag === 'INPUT' || targetTag === 'TEXTAREA';

      if (e.code === 'Escape') {
        if (inInput) {
          chatInputRef.current?.blur();
          return;
        }
        if (activeDrawerRef.current !== null) {
          e.preventDefault();
          setActiveDrawer(null);
          setInspected(null);
        }
        return;
      }

      if (inInput) {
        // Pressing Enter on an empty Sanctuary chat input immediately closes/disables chat!
        if (e.code === 'Enter' && e.target === chatInputRef.current) {
          const val = (chatInputRef.current?.value ?? '').trim();
          if (!val) {
            e.preventDefault();
            chatInputRef.current?.blur();
          }
        }
        return;
      }

      if (e.code === 'Enter' && activeDrawerRef.current === null) {
        e.preventDefault();
        setChatExpanded(true);
        window.setTimeout(() => chatInputRef.current?.focus(), 0);
        return;
      }

      if (e.code === 'KeyE' && activeDrawerRef.current === null && !e.repeat) {
        const nearest = rendererRef.current?.getNearestStation();
        if (nearest) {
          e.preventDefault();
          activateStationRef.current(nearest.id);
        }
        return;
      }

      keysRef.current.add(e.code);
    };

    const onKeyUp = (e: KeyboardEvent) => {
      keysRef.current.delete(e.code);
    };

    const onBlur = () => {
      keysRef.current.clear();
    };

    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    window.addEventListener('blur', onBlur);

    let onCanvasClick: ((ev: MouseEvent) => void) | null = null;

    void SanctuaryRenderer.create(hostEl, vocationId).then((renderer) => {
      if (cancelled) {
        renderer.destroy();
        return;
      }
      rendererRef.current = renderer;
      renderer.setPlayerIdentity(
        activeHeroName,
        displayedTitle,
        vocationId !== 'adventurer' && depot.promotedVocations.includes(vocationId),
        activeCloakHex,
        activeChar?.nameToken,
        hasKarmaHalo,
        hasGauntletCrown,
        {
          level: activeHeroLevel,
          cloakAccent: activeChar?.cloakAccent ?? 'crimson',
          karma: depot.consecrationKarma,
          bestFloor: depot.unlockedMaxFloor,
          weaponId: stagedEquipment.weapon ?? '',
          armorId: stagedEquipment.armor ?? '',
        },
      );

      const canvas = renderer.getCanvas();
      onCanvasClick = (ev: MouseEvent) => {
        if (activeDrawerRef.current !== null) return;
        const rect = canvas.getBoundingClientRect();
        const sx = ev.clientX - rect.left;
        const sy = ev.clientY - rect.top;
        const pickedPeer = renderer.pickPeerAtScreen(sx, sy, transport.getPeers());
        if (pickedPeer) {
          setInspectedPeer(pickedPeer);
          return;
        }
        setInspectedPeer(null);
        const station = renderer.pickStationAtScreen(sx, sy);
        if (station) {
          activateStationRef.current(station);
        }
      };
      canvas.addEventListener('click', onCanvasClick);

      let lastTime = performance.now();
      let lastNearestId: SanctuaryStationId | null = null;
      let lastMsgId = transport.getMessages().at(-1)?.id ?? 0;
      let lastHallCount = transport.getHallCount();
      let lastConnMode = transport.getConnectionMode();
      setPeerCount(lastHallCount);
      setConnectionMode(lastConnMode);
      setChatMessages([...transport.getMessages()]);

      const loop = (now: number) => {
        if (cancelled) return;
        rafId = requestAnimationFrame(loop);

        const dt = Math.min(0.05, (now - lastTime) / 1000);
        lastTime = now;

        const typing =
          document.activeElement?.tagName === 'INPUT' ||
          document.activeElement?.tagName === 'TEXTAREA';

        let mx = 0;
        let my = 0;
        if (activeDrawerRef.current === null && !typing) {
          mx = virtualMoveRef.current.x;
          my = virtualMoveRef.current.y;
          const k = keysRef.current;
          if (k.has('KeyW') || k.has('ArrowUp')) my -= 1;
          if (k.has('KeyS') || k.has('ArrowDown')) my += 1;
          if (k.has('KeyA') || k.has('ArrowLeft')) mx -= 1;
          if (k.has('KeyD') || k.has('ArrowRight')) mx += 1;
        }

        renderer.tickAndRender(dt, mx, my, transport);

        const nearest = renderer.getNearestStation();
        const nearestId = nearest?.id ?? null;
        if (nearestId !== lastNearestId) {
          lastNearestId = nearestId;
          setNearestStation(nearest);
        }

        const msgs = transport.getMessages();
        const newestId = msgs.at(-1)?.id ?? 0;
        if (newestId !== lastMsgId) {
          lastMsgId = newestId;
          setChatMessages([...msgs]);
        }

        const hc = transport.getHallCount();
        if (hc !== lastHallCount) {
          lastHallCount = hc;
          setPeerCount(hc);
        }

        const cm = transport.getConnectionMode();
        if (cm !== lastConnMode) {
          lastConnMode = cm;
          setConnectionMode(cm);
        }
      };

      rafId = requestAnimationFrame(loop);
    });

    return () => {
      cancelled = true;
      cancelAnimationFrame(rafId);
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      window.removeEventListener('blur', onBlur);
      if (onCanvasClick && rendererRef.current) {
        rendererRef.current.getCanvas().removeEventListener('click', onCanvasClick);
      }
      transport.destroy();
      rendererRef.current?.destroy();
      rendererRef.current = null;
      transportRef.current = null;
      if (hostEl) hostEl.innerHTML = '';
    };
    // Mount once per Sanctuary visit; vocation updates live via selectVocation()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleSendChat = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = chatInput.trim();
    if (!trimmed || !transportRef.current) return;

    const playerName = depot.heroName || voc.name;
    const res = transportRef.current.sendPlayerChat(playerName, trimmed);
    rendererRef.current?.showPlayerSpeech(trimmed);
    setChatMessages([...transportRef.current.getMessages()]);
    setChatInput('');
    chatInputRef.current?.blur();

    if (res.openStation) {
      activateStation(res.openStation);
    }
  };

  // Depot economy actions (identical transactional guarantees to DepotScreen)
  const buyTempleItem = (itemId: string, alsoStage = false) => {
    const def = getItemDef(itemId);
    if (!def || depot.gold < def.shopPrice) return;
    let mintedGear: GearInstance | null = null;
    if (def.category === 'equipment') {
      mintedGear = rollGearInstance(itemId, Math.max(2, depot.unlockedMaxFloor * 2));
    }
    const next: DepotState = {
      ...depot,
      gold: depot.gold - def.shopPrice,
      stash: mintedGear ? depot.stash : addItemToStash(depot.stash, itemId, 1),
      gearStash: mintedGear ? [...(depot.gearStash ?? []), mintedGear] : (depot.gearStash ?? []),
    };
    saveDepot(next);
    onUpdateDepot(next);
    if (alsoStage) {
      if (def.category === 'equipment' && def.slot && mintedGear) {
        const check = canVocationEquip(vocationId, itemId, stagedEquipment);
        if (check.ok) {
          const captured = mintedGear;
          setStagedEquipment((prev) => {
            const updated: Partial<Record<EquipmentSlot, string>> = { ...prev, [def.slot!]: itemId };
            if (def.slot === 'weapon' && def.isTwoHanded && updated.shield) {
              const offDef = getItemDef(updated.shield);
              if (offDef?.offhandKind === 'shield') delete updated.shield;
            }
            return updated;
          });
          setStagedGearInstances((prev) => {
            const updated: Partial<Record<EquipmentSlot, GearInstance>> = { ...prev, [def.slot!]: captured };
            if (def.slot === 'weapon' && def.isTwoHanded && updated.shield) {
              const offDef = getItemDef(updated.shield.itemId);
              if (offDef?.offhandKind === 'shield') delete updated.shield;
            }
            return updated;
          });
        } else {
          setInspected({ kind: 'item', def, hint: check.reason ?? 'Incompatible with current vocation.', instance: mintedGear });
        }
      } else {
        setStagedBackpack((prev) => {
          const copy = prev.map((s) => ({ ...s }));
          const found = copy.find((s) => s.itemId === itemId);
          if (found) found.count += 1;
          else copy.push({ itemId, count: 1 });
          return copy;
        });
      }
    }
  };

  const sellFromVault = (itemId: string, instance?: GearInstance) => {
    if (instance) {
      const res = sellGearInstance(depot, instance.uid);
      if (!res.ok) {
        setDrawerNotice(res.reason ?? 'Cannot sell this item.');
        return;
      }
      onUpdateDepot(res.nextDepot);
      setDrawerNotice(`Sold ${getItemDef(instance.itemId)?.name ?? instance.itemId} for +${res.goldGained} gp.`);
      setInspected(null);
      return;
    }
    const def = getItemDef(itemId);
    if (!def || def.sellValue <= 0) return;
    const avail = displayedStash.find((s) => s.itemId === itemId)?.count ?? 0;
    if (avail <= 0) return;
    const next: DepotState = {
      ...depot,
      gold: depot.gold + def.sellValue,
      stash: removeItemFromStash(depot.stash, itemId, 1),
    };
    saveDepot(next);
    onUpdateDepot(next);
  };

  const stageGearInstanceFromVault = (inst: GearInstance) => {
    const def = getItemDef(inst.itemId);
    if (!def || def.category !== 'equipment' || !def.slot) return;
    const check = canVocationEquip(vocationId, inst.itemId, stagedEquipment);
    if (!check.ok) {
      setInspected({
        kind: 'item',
        def,
        hint: check.reason ?? 'Cannot be equipped by this vocation.',
        instance: inst,
      });
      return;
    }
    setStagedEquipment((prev) => {
      const updated: Partial<Record<EquipmentSlot, string>> = { ...prev, [def.slot!]: inst.itemId };
      if (def.slot === 'weapon' && def.isTwoHanded && updated.shield) {
        const offDef = getItemDef(updated.shield);
        if (offDef?.offhandKind === 'shield') delete updated.shield;
      }
      return updated;
    });
    setStagedGearInstances((prev) => {
      const updated: Partial<Record<EquipmentSlot, GearInstance>> = { ...prev, [def.slot!]: inst };
      if (def.slot === 'weapon' && def.isTwoHanded && updated.shield) {
        const offDef = getItemDef(updated.shield.itemId);
        if (offDef?.offhandKind === 'shield') delete updated.shield;
      }
      return updated;
    });
  };

  const stageFromVault = (itemId: string, instance?: GearInstance) => {
    if (instance) {
      stageGearInstanceFromVault(instance);
      return;
    }
    const def = getItemDef(itemId);
    if (!def) return;
    const avail = displayedStash.find((s) => s.itemId === itemId)?.count ?? 0;
    if (avail <= 0) return;

    if (def.category === 'equipment' && def.slot) {
      const check = canVocationEquip(vocationId, itemId, stagedEquipment);
      if (!check.ok) {
        setInspected({
          kind: 'item',
          def,
          hint: check.reason ?? 'Cannot be equipped by this vocation.',
        });
        return;
      }
      setStagedEquipment((prev) => {
        const updated: Partial<Record<EquipmentSlot, string>> = { ...prev, [def.slot!]: itemId };
        if (def.slot === 'weapon' && def.isTwoHanded && updated.shield) {
          const offDef = getItemDef(updated.shield);
          if (offDef?.offhandKind === 'shield') delete updated.shield;
        }
        return updated;
      });
    } else {
      setStagedBackpack((prev) => {
        const copy = prev.map((s) => ({ ...s }));
        const found = copy.find((s) => s.itemId === itemId);
        if (found) found.count += 1;
        else copy.push({ itemId, count: 1 });
        return copy;
      });
    }
  };

  const unstageEquipment = (slot: EquipmentSlot) => {
    if (!stagedEquipment[slot]) return;
    setStagedEquipment((prev) => {
      const next = { ...prev };
      delete next[slot];
      return next;
    });
    setStagedGearInstances((prev) => {
      const next = { ...prev };
      delete next[slot];
      return next;
    });
  };

  const unstageBackpack = (itemId: string) => {
    setStagedBackpack((prev) => {
      const copy = prev.map((s) => ({ ...s }));
      const idx = copy.findIndex((s) => s.itemId === itemId);
      if (idx === -1) return prev;
      copy[idx]!.count -= 1;
      if (copy[idx]!.count <= 0) copy.splice(idx, 1);
      return copy;
    });
  };

  const depotCells: Array<InventoryStack | null> = [...displayedStash];
  while (depotCells.length < 18) depotCells.push(null);

  const packCells: Array<InventoryStack | null> = [...stagedBackpack];
  while (packCells.length < 12) packCells.push(null);

  return (
    <div
      style={{
        position: 'relative',
        width: '100vw',
        height: '100vh',
        overflow: 'hidden',
        backgroundColor: '#070606',
      }}
    >
      {/* Live Walkable 2.5D Ashgate Temple Sanctuary PixiJS Canvas */}
      <div ref={hostRef} style={{ width: '100%', height: '100%' }} />

      {/* Mobile Touch Joystick inside Walkable Sanctuary Hall */}
      {touchControlsActive && activeDrawer === null && (
        <FloatingJoystick
          restingLeft={22}
          restingBottom={58}
          onMove={(mx, my) => {
            virtualMoveRef.current = { x: mx, y: my };
          }}
        />
      )}

      {/* TOP BAROQUE QUICK-ACCESS STRIP */}
      <header
        style={{
          position: 'fixed',
          top: 'max(10px, env(safe-area-inset-top))',
          left: 'max(12px, env(safe-area-inset-left))',
          right: 'max(12px, env(safe-area-inset-right))',
          zIndex: 12,
          pointerEvents: 'none',
          display: 'flex',
          justifyContent: 'center',
        }}
      >
        <div
          className="rpg-cathedral-bar rpg-temple-bar"
          style={{
            pointerEvents: 'auto',
            width: '100%',
            maxWidth: '1380px',
            padding: '8px 14px',
          }}
        >
          <BaroqueCorners size={13} />

          {/* Left: Back + Heroes Roster + Temple Emblem */}
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexShrink: 0 }}>
            <button
              type="button"
              onClick={onBackToTitle}
              className="rpg-btn-iron"
              style={{ height: '30px', padding: '0 9px', fontFamily: 'var(--font-title)', fontSize: '10px', fontWeight: 700, letterSpacing: '0.6px' }}
            >
              ← TITLE
            </button>
            <button
              type="button"
              onClick={onOpenHeroes}
              className="rpg-btn-iron"
              style={{
                height: '30px',
                padding: '0 10px',
                fontFamily: 'var(--font-title)',
                fontSize: '10px',
                fontWeight: 700,
                letterSpacing: '0.6px',
                color: '#d4c6ae',
                whiteSpace: 'nowrap',
              }}
              title="Switch Hero or Create a New Unique Character"
            >
              HEROES ({depot.characters.length})
            </button>
            <div>
              <div
                style={{
                  fontFamily: 'var(--font-title)',
                  fontSize: '15px',
                  fontWeight: 700,
                  letterSpacing: '1.6px',
                  color: 'var(--ui-gold-bright)',
                  textShadow: '0 2px 6px #070606',
                  lineHeight: 1.05,
                  whiteSpace: 'nowrap',
                }}
              >
                ASHGATE TEMPLE
              </div>
              <div style={{ fontSize: '9.5px', color: '#c2b49a', marginTop: '2px', whiteSpace: 'nowrap' }}>
                {activeHeroName} • Lv.{activeHeroLevel} {voc.name}
                {karmaTier && (
                  <span
                    style={{ color: karmaTier.color, marginLeft: '5px', fontWeight: 700 }}
                    title={`Consecration Karma: ${depot.consecrationKarma} (${karmaTier.title}${karmaTier.shrineHealBonusPct > 0 ? ' • +5% Healing Fountain efficacy' : ''})`}
                  >
                    • {karmaTier.title}
                  </span>
                )}
              </div>
            </div>
          </div>

          {/* Center: 1-Click Cohesive Forged-Iron Station Tabs */}
          <div className="rpg-temple-stations">
            {(
              [
                { id: 'vault' as const, label: 'VAULT', badge: riskedItemCount > 0 ? `+${riskedItemCount}` : null },
                { id: 'merchant' as const, label: 'MERCHANT', badge: null },
                {
                  id: 'vocation' as const,
                  label: 'ORACLE',
                  badge: canAwakenAtOracle
                    ? 'AWAKEN'
                    : vocationId === 'adventurer'
                      ? `LV.${activeHeroLevel}/8`
                      : voc.name.toUpperCase(),
                },
                { id: 'blessings' as const, label: 'BLESSINGS', badge: `${depot.activeBlessings.length}/3` },
                {
                  id: 'forge' as const,
                  label: 'FORGE',
                  badge:
                    Object.keys(depot.forge.activeImbuements).length > 0
                      ? `${Object.keys(depot.forge.activeImbuements).length}/3`
                      : depot.forge.bossEmbers > 0
                        ? `ember:${depot.forge.bossEmbers}`
                        : null,
                },
                { id: 'bestiary' as const, label: 'BESTIARY', badge: null },
                {
                  id: 'gauntlet' as const,
                  label: 'GAUNTLET',
                  badge: hasGauntletCrown ? 'crown' : gauntletOfficialReady ? 'DAILY' : null,
                },
              ]
            ).map((btn) => {
              const active = activeDrawer === btn.id;
              return (
                <button
                  key={btn.id}
                  type="button"
                  onClick={() => {
                    setInspected(null);
                    setActiveDrawer((cur) => (cur === btn.id ? null : btn.id));
                  }}
                  className={active ? 'rpg-btn-brass' : 'rpg-btn-iron'}
                  style={{
                    padding: '6px 9px',
                    fontFamily: 'var(--font-title)',
                    fontSize: '9.5px',
                    fontWeight: 700,
                    letterSpacing: '0.6px',
                    color: active ? '#f8ecd0' : '#d6c8b0',
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: '5px',
                    whiteSpace: 'nowrap',
                    flexShrink: 0,
                  }}
                >
                  <span>{btn.label}</span>
                  {btn.badge && (
                    <span
                      style={{
                        fontFamily: 'var(--font-ui)',
                        fontSize: '8px',
                        fontWeight: 700,
                        padding: '1px 4px',
                        background: 'rgba(10, 8, 7, 0.88)',
                        border: `1px solid ${active ? '#d4a857' : '#6b5944'}`,
                        color: '#e6c16c',
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: '2px',
                      }}
                    >
                      {btn.badge === 'crown' ? (
                        <CrownIcon size={10} color="#e6c16c" />
                      ) : btn.badge.startsWith('ember:') ? (
                        <>
                          <FlameIcon size={9} color="#de8747" />
                          {btn.badge.slice(6)}
                        </>
                      ) : (
                        btn.badge
                      )}
                    </span>
                  )}
                </button>
              );
            })}
          </div>

          {/* Right: Music Toggle + Recovery Rune + Vault Gold + Direct Catacombs Descent CTA */}
          <div style={{ display: 'flex', alignItems: 'center', gap: '6px', flexShrink: 0 }}>
            <button
              type="button"
              onClick={() => {
                setRecoveryFeedback('');
                setRecoveryInput('');
                setShowRecoveryModal(true);
              }}
              className="rpg-btn-iron"
              title="Hero Recovery Rune — Export or Restore your Vault, Name Token & Heroes across browsers"
              style={{
                padding: '6px 8px',
                fontFamily: 'var(--font-title)',
                fontSize: '9px',
                fontWeight: 700,
                color: '#d4a857',
                display: 'inline-flex',
                alignItems: 'center',
                gap: '4px',
                whiteSpace: 'nowrap',
              }}
            >
              <ShieldIcon size={11} color="#d4a857" />
              RUNE
            </button>
            {onToggleMusic && (
              <button
                type="button"
                onClick={onToggleMusic}
                className="rpg-icon-btn"
                title={musicMuted ? 'Unmute In-Run Dungeon Music' : 'Mute In-Run Dungeon Music'}
              >
                <SoundIcon size={14} muted={musicMuted} />
              </button>
            )}
            <div
              className="rpg-well"
              style={{
                padding: '5px 9px',
                display: 'flex',
                alignItems: 'center',
                gap: '6px',
                borderColor: '#9e7840',
                whiteSpace: 'nowrap',
              }}
            >
              <img
                src="assets/loot/loot_gold.png"
                alt="Gold"
                style={{ width: '18px', height: '18px', objectFit: 'contain' }}
              />
              <span style={{ fontSize: '11px', fontWeight: 700, color: 'var(--ui-gold-bright)' }}>{depot.gold.toLocaleString()} gp</span>
            </div>

            {(() => {
              const riskedNoAoL = riskedItemCount > 0 && stagedEquipment.amulet !== 'amulet_of_loss';
              const readinessHint = riskedNoAoL
                ? 'Risking relics without an Amulet of Loss!'
                : canAwakenAtOracle
                  ? 'Level 8 Oracle Awakening ready!'
                  : depot.forge.bossEmbers > 0
                    ? `${depot.forge.bossEmbers} unspent Boss Ember(s) at the Forge`
                    : 'Choose Descent Floor & Abyssal Seals';
              return (
                <button
                  type="button"
                  onClick={() => setActiveDrawer('stairs')}
                  title={readinessHint}
                  className="rpg-btn-crimson rpg-cta"
                  style={{
                    padding: '7px 12px',
                    fontFamily: 'var(--font-title)',
                    fontSize: '9.5px',
                    fontWeight: 700,
                    letterSpacing: '0.8px',
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: '6px',
                    whiteSpace: 'nowrap',
                  }}
                >
                  <SwordIcon size={11} color="#f0d794" />
                  <span>
                    {selectedSeals.length > 0
                      ? `DESCEND (-${selectedFloor} • ${selectedSeals.length}S)`
                      : `DESCEND (-${selectedFloor})`}
                  </span>
                  {riskedNoAoL && (
                    <span
                      style={{
                        fontFamily: 'var(--font-ui)',
                        fontSize: '8px',
                        padding: '1px 4px',
                        background: 'rgba(127,29,29,0.9)',
                        border: '1px solid #facc15',
                        color: '#fef08a',
                      }}
                    >
                      NO AoL
                    </span>
                  )}
                  {!riskedNoAoL && canAwakenAtOracle && (
                    <span
                      style={{
                        fontFamily: 'var(--font-ui)',
                        fontSize: '8px',
                        padding: '1px 4px',
                        background: 'rgba(138,98,28,0.85)',
                        border: '1px solid #fef08a',
                        color: '#fef08a',
                      }}
                    >
                      LV.8!
                    </span>
                  )}
                </button>
              );
            })()}
          </div>
        </div>
      </header>

      {/* BOTTOM-LEFT: COLLAPSIBLE SANCTUARY CHAT + TEMPLE EMOTES (auto-minimized when solo so cathedral stays clean!) */}
      {!chatExpanded && (touchControlsActive || (connectionMode === 'online' && peerCount <= 1) || connectionMode === 'local') ? (
        <div
          style={{
            position: 'fixed',
            left: '14px',
            bottom: '14px',
            zIndex: 12,
            display: 'flex',
            alignItems: 'center',
            gap: '6px',
          }}
        >
          <button
            type="button"
            onClick={() => setChatExpanded(true)}
            className="rpg-cathedral-bar"
            style={{
              padding: '7px 12px',
              fontSize: '10px',
              fontWeight: 700,
              color: '#f0d794',
              cursor: 'pointer',
              display: 'inline-flex',
              alignItems: 'center',
              gap: '7px',
            }}
          >
            <span style={{ color: connectionMode === 'online' ? '#72b586' : '#7ba7cf' }}>●</span>
            <span>
              CHAT ({connectionMode === 'online' ? `ONLINE • ${peerCount}` : `LOCAL • ${peerCount}`})
            </span>
            {!touchControlsActive && <span className="rpg-keycap" style={{ fontSize: '8.5px' }}>ENTER</span>}
          </button>
        </div>
      ) : (
      <aside
        className="rpg-cathedral-bar"
        style={{
          position: 'fixed',
          left: '14px',
          bottom: '14px',
          width: '376px',
          maxWidth: 'calc(100vw - 28px)',
          zIndex: touchControlsActive ? 22 : 12,
          padding: '9px 10px',
          display: 'flex',
          flexDirection: 'column',
          gap: '6px',
        }}
      >
        <BaroqueCorners size={12} />
        <div
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            fontFamily: 'var(--font-title)',
            fontSize: '9.5px',
            fontWeight: 700,
            letterSpacing: '0.9px',
            color: 'var(--ui-gold-bright)',
            padding: '0 2px',
            gap: '6px',
          }}
        >
          <span>SANCTUARY CHAT</span>
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
            <span
              style={{
                fontFamily: 'var(--font-ui)',
                color: connectionMode === 'online' ? '#72b586' : '#7ba7cf',
                fontSize: '8.5px',
              }}
            >
              {connectionMode === 'online'
                ? `● ONLINE • ${peerCount} PLAYER${peerCount === 1 ? '' : 'S'}`
                : `● LOCAL HALL • ${peerCount}`}
            </span>
            <button
              type="button"
              onClick={() => setChatExpanded(false)}
              title="Minimize Sanctuary Chat"
              style={{
                background: 'none',
                border: 'none',
                color: '#c89b3c',
                fontSize: '11px',
                cursor: 'pointer',
                padding: '0 2px',
              }}
            >
              —
            </button>
          </div>
        </div>

        {/* Quick Temple Emote Strip */}
        <div style={{ display: 'flex', gap: '4px', flexWrap: 'wrap' }}>
          {TEMPLE_EMOTES.map((em) => (
            <button
              key={em.id}
              type="button"
              onClick={() => {
                const tr = transportRef.current;
                if (!tr) return;
                tr.sendEmote(activeHeroName, em.id as TempleEmoteId);
                rendererRef.current?.showPlayerSpeech(`*${em.badge}*`);
                setChatMessages([...tr.getMessages()]);
              }}
              className="rpg-btn-iron"
              style={{ padding: '2px 7px', fontSize: '9px', color: '#e6d7bd' }}
            >
              {em.command}
            </button>
          ))}
        </div>

        <div
          ref={chatScrollRef}
          className="rpg-well"
          style={{
            height: '112px',
            overflowY: 'auto',
            padding: '6px 9px',
            fontFamily: 'var(--font-lore)',
            fontSize: '14.5px',
            lineHeight: 1.24,
          }}
        >
          {chatMessages.map((msg) => (
            <div
              key={msg.id}
              style={{
                marginBottom: '2px',
                wordBreak: 'break-word',
                color:
                  msg.tone === 'player'
                    ? '#f0d794'
                    : msg.tone === 'npc'
                      ? '#8bc49b'
                      : msg.tone === 'announce'
                        ? '#de8747'
                        : msg.tone === 'adventurer'
                          ? '#9bbce0'
                          : '#b5a790',
              }}
            >
              <strong style={{ color: msg.tone === 'player' ? '#e6c16c' : undefined }}>
                {msg.sender}:
              </strong>{' '}
              {msg.text}
            </div>
          ))}
        </div>

        <form onSubmit={handleSendChat} style={{ display: 'flex', gap: '5px' }}>
          <input
            ref={chatInputRef}
            id="sanctuary-chat-input"
            name="sanctuaryChat"
            type="text"
            value={chatInput}
            onChange={(e) => setChatInput(e.target.value)}
            maxLength={96}
            placeholder='Press [Enter] to chat ("hi", "forge", "trade", "help")'
            style={{
              flex: 1,
              background: '#0c0a09',
              border: '1px solid rgba(158, 120, 64, 0.45)',
              borderRadius: '2px',
              color: '#f0d794',
              fontFamily: 'var(--font-ui)',
              fontSize: '12px',
              padding: '5px 9px',
              outline: 'none',
            }}
          />
          <button
            type="submit"
            className="rpg-btn-brass"
            style={{
              padding: '4px 10px',
              fontFamily: 'var(--font-title)',
              fontSize: '9.5px',
              fontWeight: 700,
              letterSpacing: '0.6px',
            }}
          >
            SAY
          </button>
        </form>
      </aside>
      )}

      {/* BOTTOM-CENTER: CLEAN CONTEXTUAL STATION PROMPT (NO REDUNDANT HERO CHROME!) */}
      <div
        style={{
          position: 'fixed',
          left: '50%',
          bottom: '16px',
          transform: 'translateX(-50%)',
          zIndex: 11,
          pointerEvents: 'none',
        }}
      >
        {nearestStation ? (
          <button
            type="button"
            onClick={() => activateStation(nearestStation.id)}
            className="rpg-gold-frame rpg-cta"
            style={{
              pointerEvents: 'auto',
              padding: '9px 18px',
              background: 'rgba(18, 13, 26, 0.94)',
              color: '#fef08a',
              display: 'inline-flex',
              alignItems: 'center',
              gap: '10px',
              cursor: 'pointer',
              boxShadow: '0 6px 24px rgba(0, 0, 0, 0.78)',
            }}
          >
            {!touchControlsActive && <span className="rpg-keycap" style={{ fontSize: '11px', padding: '2px 7px' }}>E</span>}
            <span style={{ fontFamily: 'var(--font-title)', fontSize: '14px', fontWeight: 700, letterSpacing: '0.8px' }}>
              {nearestStation.label}
            </span>
            <span style={{ fontSize: '11px', color: '#d4cedb' }}>• {nearestStation.sublabel.replace(/^\[E\]\s*/, '')}</span>
          </button>
        ) : !touchControlsActive ? (
          <div
            className="rpg-cathedral-bar"
            style={{
              padding: '6px 14px',
              fontSize: '11px',
              color: '#d4cedb',
              letterSpacing: '0.5px',
              whiteSpace: 'nowrap',
            }}
          >
            <strong>WASD</strong> Walk • <strong>Click / [E]</strong> at Stations • <strong>[Enter]</strong> Chat
          </div>
        ) : null}
      </div>

      {/* MODAL BAROQUE STATION DRAWERS */}
      {activeDrawer !== null && (
        <div
          className="rpg-drawer-backdrop"
          onClick={(e) => {
            if (e.target === e.currentTarget) {
              setActiveDrawer(null);
              setInspected(null);
            }
          }}
          style={{
            position: 'fixed',
            inset: 0,
            zIndex: 30,
            background: 'rgba(6, 4, 10, 0.72)',
            display: 'grid',
            placeItems: 'center',
            padding: '74px 18px 22px',
          }}
        >
          <div
            className="rpg-baroque-console"
            style={{
              width: '100%',
              maxWidth: activeDrawer === 'vocation' ? '920px' : '860px',
              maxHeight: '100%',
              overflow: 'hidden',
              display: 'flex',
              flexDirection: 'column',
            }}
          >
            <BaroqueCorners size={16} />

            {/* Inner scroll container so wrought-iron corner clasps & sticky footer never scroll or clip! */}
            <div
              style={{
                overflowY: 'auto',
                padding: '12px 14px',
                display: 'flex',
                flexDirection: 'column',
                gap: '10px',
                flex: 1,
                minHeight: 0,
              }}
            >

            {/* Compact Dark-Medieval Station Header Banner (76-88px so Forge & Gauntlet fit cleanly above the fold!) */}
            <div
              className="rpg-window-banner"
              style={{
                backgroundImage:
                  activeDrawer === 'vault'
                    ? 'url(assets/sanctuary/vault_banner.jpg)'
                    : activeDrawer === 'merchant'
                      ? 'url(assets/sanctuary/merchant_banner.jpg)'
                      : activeDrawer === 'blessings'
                        ? 'url(assets/sanctuary/blessings_banner.jpg)'
                        : activeDrawer === 'vocation'
                          ? 'url(assets/sanctuary/oracle_banner.jpg)'
                          : activeDrawer === 'forge'
                            ? 'url(assets/sanctuary/forge_banner.jpg)'
                            : activeDrawer === 'bestiary'
                              ? 'url(assets/sanctuary/bestiary_banner.jpg)'
                              : activeDrawer === 'gauntlet'
                                ? 'url(assets/sanctuary/gauntlet_banner.jpg)'
                                : 'url(assets/sanctuary/stairs_banner.jpg)',
                padding: '10px 16px',
                minHeight: '72px',
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
                gap: '12px',
              }}
            >
              <div>
                <h2
                  style={{
                    fontFamily: 'var(--font-title)',
                    fontSize: '20px',
                    fontWeight: 700,
                    color: '#f7ebd0',
                    margin: 0,
                    letterSpacing: '1.1px',
                    textShadow: '0 2px 10px rgba(0,0,0,0.96)',
                  }}
                >
                  {activeDrawer === 'vault'
                    ? 'IRON DEPOT VAULT & EXPEDITION PACK'
                    : activeDrawer === 'merchant'
                      ? 'MERCHANT ALDRIC — TEMPLE APOTHECARY'
                      : activeDrawer === 'blessings'
                        ? 'PRIESTESS LYSSA — BLESSINGS SHRINE'
                        : activeDrawer === 'forge'
                          ? 'BLACKSMITH VORAK — TEMPLE FORGE'
                          : activeDrawer === 'bestiary'
                            ? 'BESTIARY TOME & RELIC CODEX'
                            : activeDrawer === 'gauntlet'
                              ? 'WARDEN VAEL — GAUNTLET & BOUNTIES'
                              : activeDrawer === 'stairs'
                                ? 'CATACOMBS STAIRS — DESCENT FLOOR'
                                : 'ORACLE OF ASHGATE — VOCATIONS'}
                </h2>
                <div style={{ fontFamily: 'var(--font-lore)', fontSize: '13.5px', fontWeight: 500, color: '#ddd0ba', marginTop: '2px', textShadow: '0 1px 6px #000' }}>
                  {activeDrawer === 'vault'
                    ? 'Safe Vault Loadout — Stashed relics stay protected until you descend into the Catacombs'
                    : activeDrawer === 'merchant'
                      ? 'Every potion, rune, and Amulet of Loss is delivered safely to your Iron Vault'
                      : activeDrawer === 'blessings'
                        ? 'Per-run divine protections — consumed only if you fall in the depths'
                        : activeDrawer === 'forge'
                          ? 'Salvage duplicate Vault relics into Abyssal Dust & forge Tier I–III Runic Imbuements with Boss Embers'
                          : activeDrawer === 'bestiary'
                            ? 'Permanent account progression — master monsters for +10% damage & +15% rare loot'
                            : activeDrawer === 'gauntlet'
                              ? 'Shared UTC Seed • Balanced Lv.10 Mirror Kit • Haunted Run Ghosts • Zero Vault Gear Risked'
                              : activeDrawer === 'stairs'
                                ? 'Descend directly to any unlocked biome or Ironman from Floor -1'
                                : 'Reach Level 8 to swear your Vocation Oath, or Level 20 / slay Cinderlord to purchase Promotion'}
                </div>
              </div>

              <button
                type="button"
                onClick={() => {
                  setActiveDrawer(null);
                  setInspected(null);
                }}
                className="rpg-btn-iron"
                style={{
                  padding: '7px 13px',
                  fontFamily: 'var(--font-title)',
                  fontSize: '10.5px',
                  fontWeight: 700,
                  letterSpacing: '0.8px',
                  color: '#f0d794',
                  borderColor: '#9e7840',
                  flexShrink: 0,
                }}
              >
                ✕ CLOSE (ESC)
              </button>
            </div>

            {/* 5-TAB ORGANIZED IRON DEPOT VAULT DRAWER */}
            {activeDrawer === 'vault' && (() => {
              const filteredGear = displayedGear.filter((g) => {
                const def = getItemDef(g.itemId);
                if (!def) return false;
                if (onlyMyClass && !canVocationEquip(vocationId, g.itemId, stagedEquipment).ok) return false;
                if (vaultTab === 'uniques') return Boolean(def.isClassUnique || getItemRelicSet(g.itemId));
                if (vaultTab === 'weapons') return def.slot === 'weapon' || def.slot === 'shield';
                if (vaultTab === 'armor') return def.slot === 'armor' || def.slot === 'boots' || def.slot === 'ring' || def.slot === 'amulet';
                return true;
              });
              const supplyCells = displayedStash;
              return (
              <div className="rpg-grid-2col-split">
                <div className="rpg-iron-panel" style={{ padding: '12px', display: 'flex', flexDirection: 'column', gap: '8px' }}>
                  {/* 5 Categorized Vault Tabs + Only My Class Filter */}
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '5px', flexWrap: 'wrap' }}>
                    <div style={{ display: 'flex', gap: '4px', flexWrap: 'wrap' }}>
                      {(
                        [
                          ['all', `ALL GEAR (${displayedGear.length})`],
                          ['uniques', 'UNIQUES & SETS'],
                          ['weapons', 'WEAPONS'],
                          ['armor', 'ARMOR & JEWELRY'],
                          ['supplies', `SUPPLIES (${supplyCells.length})`],
                        ] as const
                      ).map(([tid, label]) => (
                        <button
                          key={tid}
                          type="button"
                          onClick={() => setVaultTab(tid)}
                          className={vaultTab === tid ? 'rpg-btn-brass' : 'rpg-btn-iron'}
                          style={{ padding: '4px 7px', fontSize: '8.5px', fontWeight: 700 }}
                        >
                          {label}
                        </button>
                      ))}
                    </div>
                    {vaultTab !== 'supplies' && (
                      <button
                        type="button"
                        onClick={() => setOnlyMyClass((v) => !v)}
                        className={onlyMyClass ? 'rpg-btn-brass' : 'rpg-btn-iron'}
                        style={{ padding: '4px 7px', fontSize: '8.5px', fontWeight: 700, color: onlyMyClass ? '#fef08a' : '#c4bcd0' }}
                      >
                        {onlyMyClass ? '✓ ONLY MY CLASS' : 'ONLY MY CLASS'}
                      </button>
                    )}
                  </div>

                  {/* 1-Click Bulk Cleanup Actions (Always protects ★ Favorites, Staged Gear & Corrupted Implicits!) */}
                  {vaultTab !== 'supplies' && (
                    <div style={{ display: 'flex', gap: '5px', flexWrap: 'wrap' }}>
                      <button
                        type="button"
                        onClick={() => {
                          const res = bulkSellCommonUncommonGear(depot, stagedGearUids);
                          if (res.sold > 0) {
                            onUpdateDepot(res.nextDepot);
                            setDrawerNotice(`Sold ${res.sold} Common/Uncommon item(s) → +${res.goldGained} gp (★ Favorites protected).`);
                          } else {
                            setDrawerNotice('No unfavorited Common/Uncommon gear to sell.');
                          }
                        }}
                        className="rpg-btn-iron"
                        style={{ padding: '3px 7px', fontSize: '8.5px', color: '#facc15' }}
                      >
                        SELL COMMON/UNCOMMON
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          const res = bulkSalvageDuplicateGear(depot, stagedGearUids);
                          if (res.salvaged > 0) {
                            onUpdateDepot(res.nextDepot);
                            setDrawerNotice(`Salvaged ${res.salvaged} duplicate(s) → +${res.dustGained} Abyssal Dust (kept best roll + ★ Favorites).`);
                          } else {
                            setDrawerNotice('No duplicate unfavorited gear to salvage.');
                          }
                        }}
                        className="rpg-btn-iron"
                        style={{ padding: '3px 7px', fontSize: '8.5px', color: '#c4a1db' }}
                      >
                        SALVAGE DUPLICATES (+DUST)
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          const res = bulkSalvageOffClassGear(depot, vocationId, stagedGearUids);
                          if (res.salvaged > 0) {
                            onUpdateDepot(res.nextDepot);
                            setDrawerNotice(`Salvaged ${res.salvaged} off-class non-Unique item(s) → +${res.dustGained} Abyssal Dust.`);
                          } else {
                            setDrawerNotice('No unfavorited off-class non-Unique gear to salvage.');
                          }
                        }}
                        className="rpg-btn-iron"
                        style={{ padding: '3px 7px', fontSize: '8.5px', color: '#fca5a5' }}
                      >
                        SALVAGE OFF-CLASS
                      </button>
                    </div>
                  )}

                  {drawerNotice && (
                    <div className="rpg-well" style={{ padding: '5px 8px', borderColor: '#f59e0b', color: '#fef08a', fontSize: '10.5px' }}>
                      {drawerNotice}
                    </div>
                  )}

                  {vaultTab === 'supplies' ? (
                    <>
                      {/* Live Crafting Orb Pouch */}
                      <div className="rpg-well" style={{ padding: '6px 9px', display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '8px', flexWrap: 'wrap', fontSize: '10px' }}>
                        <span style={{ color: '#f3d078', fontWeight: 700 }}>CRAFTING ORBS &amp; KEYS:</span>
                        <div style={{ display: 'flex', gap: '9px', alignItems: 'center', flexWrap: 'wrap' }}>
                          <span style={{ color: '#f59e0b', display: 'inline-flex', alignItems: 'center', gap: '3px' }}>
                            <img src="assets/items/orb_chaos.png" alt="Chaos" style={{ width: '16px', height: '16px' }} /> {depot.forge.chaosOrbs ?? 0} Chaos
                          </span>
                          <span style={{ color: '#fef08a', display: 'inline-flex', alignItems: 'center', gap: '3px' }}>
                            <img src="assets/items/orb_exalt.png" alt="Exalt" style={{ width: '16px', height: '16px' }} /> {depot.forge.exaltOrbs ?? 0} Exalt
                          </span>
                          <span style={{ color: '#fca5a5', display: 'inline-flex', alignItems: 'center', gap: '3px' }}>
                            <img src="assets/items/orb_corruption.png" alt="Corrupt" style={{ width: '16px', height: '16px' }} /> {depot.forge.corruptionOrbs ?? 0} Corrupt
                          </span>
                          <span style={{ color: '#fbbf24' }}>{depot.abyssalKeys ?? 0} Keys</span>
                        </div>
                      </div>
                      <div className="rpg-grid-6" style={{ maxHeight: '164px', overflowY: 'auto' }}>
                        {Array.from({ length: Math.max(12, supplyCells.length) }, (_, i) => supplyCells[i] ?? null).map((stack, i) => {
                          const def = stack ? getItemDef(stack.itemId) : undefined;
                          const isSelected = inspected?.kind === 'item' && !inspected.instance && def && inspected.def.id === def.id;
                          return (
                            <button
                              key={stack ? stack.itemId : `empty_sup_${i}`}
                              type="button"
                              aria-disabled={!stack}
                              onClick={() =>
                                stack &&
                                def &&
                                setInspected({
                                  kind: 'item',
                                  def,
                                  hint: `Selected — click PACK 1 below or double-click.`,
                                })
                              }
                              onDoubleClick={() => stack && stageFromVault(stack.itemId)}
                              className="rpg-slot"
                              style={{
                                height: '46px',
                                position: 'relative',
                                display: 'grid',
                                placeItems: 'center',
                                cursor: stack ? 'pointer' : 'default',
                                borderColor: isSelected ? '#fef08a' : def ? RARITY_BORDER[def.rarity] : undefined,
                                opacity: stack ? 1 : 0.45,
                              }}
                            >
                              {stack && def && (
                                <>
                                  <img src={getItemIconUrl(stack.itemId)} alt={def.name} style={{ width: '36px', height: '36px', objectFit: 'contain' }} />
                                  <span style={{ position: 'absolute', bottom: '1px', right: '2px', fontSize: '9px', color: '#fef08a', background: 'rgba(10,8,14,0.75)', padding: '0 2px' }}>
                                    {stack.count}
                                  </span>
                                </>
                              )}
                            </button>
                          );
                        })}
                      </div>
                    </>
                  ) : (
                    <div className="rpg-grid-6" style={{ maxHeight: '188px', overflowY: 'auto' }}>
                      {Array.from({ length: Math.max(18, filteredGear.length) }, (_, i) => filteredGear[i] ?? null).map((inst, i) => {
                        const def = inst ? getItemDef(inst.itemId) : undefined;
                        const isSelected = Boolean(inst && inspected?.kind === 'item' && inspected.instance?.uid === inst.uid);
                        const equipAllowed =
                          !def || canVocationEquip(vocationId, def.id, stagedEquipment).ok;
                        return (
                          <button
                            key={inst ? inst.uid : `empty_gear_${i}`}
                            type="button"
                            aria-disabled={!inst}
                            onClick={() => {
                              if (!inst || !def) return;
                              const eqCheck = canVocationEquip(vocationId, def.id, stagedEquipment);
                              setInspected({
                                kind: 'item',
                                def,
                                instance: inst,
                                hint: eqCheck.ok
                                  ? `iLvl ${inst.itemLevel} • Double-click or use bar to Equip & Risk.`
                                  : eqCheck.reason ?? 'Locked to another vocation.',
                              });
                            }}
                            onDoubleClick={() => inst && stageGearInstanceFromVault(inst)}
                            onMouseEnter={() => {
                              if (!inst || !def) return;
                              const eqCheck = canVocationEquip(vocationId, def.id, stagedEquipment);
                              setInspected({
                                kind: 'item',
                                def,
                                instance: inst,
                                hint: eqCheck.ok
                                  ? `iLvl ${inst.itemLevel} • Double-click to Equip & Risk.`
                                  : eqCheck.reason ?? 'Off-class gear.',
                              });
                            }}
                            className="rpg-slot"
                            style={{
                              height: '48px',
                              position: 'relative',
                              display: 'grid',
                              placeItems: 'center',
                              cursor: inst ? 'pointer' : 'default',
                              borderColor: isSelected
                                ? '#fef08a'
                                : inst?.corrupted
                                  ? '#ef4444'
                                  : def
                                    ? !equipAllowed
                                      ? 'rgba(239, 68, 68, 0.45)'
                                      : def.isClassUnique
                                        ? '#fbbf24'
                                        : RARITY_BORDER[def.rarity]
                                    : undefined,
                              boxShadow: isSelected
                                ? '0 0 10px rgba(254, 240, 138, 0.4)'
                                : def?.isClassUnique && equipAllowed
                                  ? 'inset 0 0 10px rgba(251, 191, 36, 0.22)'
                                  : undefined,
                              opacity: inst ? (equipAllowed ? 1 : 0.56) : 0.45,
                            }}
                          >
                            {inst && def && (
                              <>
                                <img
                                  src={getItemIconUrl(inst.itemId)}
                                  alt={def.name}
                                  style={{
                                    width: '36px',
                                    height: '36px',
                                    objectFit: 'contain',
                                    filter: equipAllowed ? undefined : 'saturate(0.5)',
                                  }}
                                />
                                {inst.favorite && (
                                  <span style={{ position: 'absolute', top: '1px', left: '2px', fontSize: '9px', color: '#facc15', textShadow: '1px 1px 0 #000' }}>
                                    ★
                                  </span>
                                )}
                                {!inst.favorite && !equipAllowed && (
                                  <span style={{ position: 'absolute', top: '1px', left: '2px', fontSize: '7.5px', fontWeight: 700, color: '#fca5a5', background: 'rgba(127,29,29,0.88)', padding: '0 3px' }}>
                                    ALT
                                  </span>
                                )}
                                {!inst.favorite && def.isClassUnique && equipAllowed && (
                                  <span style={{ position: 'absolute', top: '1px', left: '2px', fontSize: '7.5px', fontWeight: 700, color: '#fef08a', background: 'rgba(120,53,15,0.9)', padding: '0 3px' }}>
                                    UNQ
                                  </span>
                                )}
                                {inst.corrupted && (
                                  <span style={{ position: 'absolute', top: '1px', right: '2px', fontSize: '7px', fontWeight: 700, color: '#fca5a5', background: 'rgba(127,29,29,0.92)', padding: '0 2px' }}>
                                    COR
                                  </span>
                                )}
                                <span style={{ position: 'absolute', bottom: '1px', right: '2px', fontSize: '8px', color: '#86efac', background: 'rgba(10,8,14,0.82)', padding: '0 2px' }}>
                                  {inst.affixes.length}A
                                </span>
                              </>
                            )}
                          </button>
                        );
                      })}
                    </div>
                  )}

                  <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '9px', marginTop: '4px' }}>
                    <span style={{ color: '#f87171' }}>EXTRA RUN PACK (RISKED)</span>
                    <span style={{ color: '#b5acc2' }}>CLICK TO RETURN</span>
                  </div>
                  <div style={{ display: 'grid', gridTemplateColumns: 'repeat(6, 1fr)', gap: '5px' }}>
                    {packCells.map((stack, i) => {
                      const def = stack ? getItemDef(stack.itemId) : undefined;
                      return (
                        <button
                          key={stack ? stack.itemId : `empty_pack_${i}`}
                          type="button"
                          aria-disabled={!stack}
                          onClick={() => stack && unstageBackpack(stack.itemId)}
                          onMouseEnter={() =>
                            def &&
                            setInspected({
                              kind: 'item',
                              def,
                              hint: 'Risked on this run! Click to return safely to Depot Vault.',
                            })
                          }
                          onMouseLeave={() => setInspected(null)}
                          className="rpg-slot"
                          style={{
                            height: '46px',
                            position: 'relative',
                            display: 'grid',
                            placeItems: 'center',
                            cursor: stack ? 'pointer' : 'default',
                            borderColor: stack ? '#c89b3c' : undefined,
                            opacity: stack ? 1 : 0.45,
                          }}
                        >
                          {stack && def && (
                            <>
                              <img
                                src={getItemIconUrl(stack.itemId)}
                                alt={def.name}
                                style={{ width: '36px', height: '36px', objectFit: 'contain' }}
                              />
                              <span
                                style={{
                                  position: 'absolute',
                                  bottom: '1px',
                                  right: '2px',
                                  fontSize: '9px',
                                  color: '#fef08a',
                                  background: 'rgba(10,8,14,0.75)',
                                  padding: '0 2px',
                                }}
                              >
                                {stack.count}
                              </span>
                            </>
                          )}
                        </button>
                      );
                    })}
                  </div>
                  <div style={{ fontFamily: 'var(--font-log)', fontSize: '14px', color: '#b5acc2' }}>
                    + Free starter kit: 4 HP pots, {vocationId === 'sorcerer' || vocationId === 'druid' ? '5' : vocationId === 'paladin' ? '4' : '3'} MP pots, 2 Fireball Runes, 2 Arcane Walls.
                  </div>
                </div>

                {/* Right column: Equipped Loadout + AoL Seal + Recent Expeditions */}
                <div className="rpg-iron-panel" style={{ padding: '12px', display: 'flex', flexDirection: 'column', gap: '10px' }}>
                  <div style={{ fontSize: '9px', color: 'var(--ui-gold-bright)' }}>
                    EQUIPPED LOADOUT (GOLD = RISKED DEPOT GEAR)
                  </div>
                  <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: '6px' }}>
                    {PREVIEW_SLOTS.map((slot) => {
                      const itemId = previewGear[slot];
                      const def = itemId ? getItemDef(itemId) : undefined;
                      const isRisked = Boolean(stagedEquipment[slot]);
                      return (
                        <button
                          key={slot}
                          type="button"
                          onClick={() => isRisked && unstageEquipment(slot)}
                          onMouseEnter={() =>
                            def &&
                            setInspected({
                              kind: 'item',
                              def,
                              hint: isRisked
                                ? 'Risked Depot Relic — click to return safely to Vault.'
                                : 'Starter vocation equipment (free).',
                            })
                          }
                          onMouseLeave={() => setInspected(null)}
                          className="rpg-slot"
                          style={{
                            height: '48px',
                            display: 'grid',
                            placeItems: 'center',
                            cursor: isRisked ? 'pointer' : 'help',
                            borderColor: isRisked ? '#f0c75e' : def ? RARITY_BORDER[def.rarity] : undefined,
                            boxShadow: isRisked ? 'inset 0 0 8px rgba(240,199,94,0.32)' : undefined,
                          }}
                        >
                          {def ? (
                            <img
                              src={getItemIconUrl(def.id)}
                              alt={def.name}
                              style={{ width: '38px', height: '38px', objectFit: 'contain' }}
                            />
                          ) : (
                            <span style={{ fontSize: '9px', color: '#7c728d' }}>
                              {slot.slice(0, 4).toUpperCase()}
                            </span>
                          )}
                        </button>
                      );
                    })}
                  </div>

                  <div
                    className="rpg-well"
                    style={{
                      padding: '8px 10px',
                      borderColor: hasAoL ? '#4ade80' : '#ef4444',
                    }}
                  >
                    <div style={{ fontSize: '9px', color: hasAoL ? '#4ade80' : '#ff4d4d', display: 'flex', alignItems: 'center', gap: '6px' }}>
                      {hasAoL ? <ShieldIcon size={12} color="#4ade80" /> : <SkullIcon size={12} color="#ff4d4d" />}
                      {hasAoL ? 'PROTECTED BY AMULET OF LOSS' : 'UNPROTECTED HARDCORE DESCENT'}
                    </div>
                    <div style={{ fontFamily: 'var(--font-log)', fontSize: '14px', color: '#d4c6ae', marginTop: '2px', lineHeight: 1.18 }}>
                      {hasAoL
                        ? 'Shatters on death to save equipped gear & backpack to Vault (Tier II–III Imbuements still need Vorak’s Soul-Anchor).'
                        : 'Dying destroys risked gear, backpack loot, and unbanked Gold; Tier II–III Imbuements decay 1 tier without Soul-Anchor.'}
                    </div>
                  </div>

                  <div style={{ fontSize: '9.5px', fontWeight: 700, letterSpacing: '0.8px', color: '#a89982' }}>RECENT EXPEDITIONS</div>
                  <div className="rpg-well" style={{ padding: '8px 10px', height: '98px', overflowY: 'auto', fontFamily: 'var(--font-lore)', fontSize: '14.5px', lineHeight: 1.28 }}>
                    {depot.runHistory.length === 0 ? (
                      <div style={{ color: '#857867' }}>No expeditions yet. Descend and survive!</div>
                    ) : (
                      depot.runHistory.slice(0, 6).map((r, idx) => (
                        <div key={idx} style={{ color: r.killerName ? '#d46b60' : '#72b586', marginBottom: '3px' }}>
                          {r.vocationId.toUpperCase()} Lv.{r.level} • {r.kills} kills —{' '}
                          {r.killerName ? `Slain by ${r.killerName}` : 'Extracted!'}
                        </div>
                      ))
                    )}
                  </div>
                </div>
              </div>
              );
            })()}

            {/* MERCHANT ALDRIC & ASHGATE SMUGGLER DRAWER */}
            {activeDrawer === 'merchant' && (() => {
              const smugglerOffers = getSmugglerOffers(depot.smugglerSeed ?? 1, depot.unlockedMaxFloor);
              const unownedCodex = getUnownedCodexRelics(depot.discoveredRelics);
              const canCraftCodex =
                unownedCodex.length > 0 &&
                depot.gold >= CODEX_CRAFT_GOLD_COST &&
                depot.forge.abyssalDust >= CODEX_CRAFT_DUST_COST;
              return (
              <div className="rpg-iron-panel" style={{ padding: '14px', display: 'flex', flexDirection: 'column', gap: '12px' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '12px', flexWrap: 'wrap' }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                    <div className="rpg-slot" style={{ width: '48px', height: '48px', display: 'grid', placeItems: 'center', borderColor: '#4ade80', flexShrink: 0 }}>
                      <img src="assets/sprites/merchant_aldric.png" alt="Merchant Aldric" style={{ width: '42px', height: '42px', objectFit: 'contain' }} />
                    </div>
                    <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap' }}>
                      <button
                        type="button"
                        onClick={() => {
                          setMerchantTab('apothecary');
                          setDrawerNotice('');
                        }}
                        className={merchantTab === 'apothecary' ? 'rpg-btn-brass' : 'rpg-btn-iron'}
                        style={{ padding: '6px 12px', fontFamily: 'var(--font-title)', fontSize: '10.5px', fontWeight: 700 }}
                      >
                        APOTHECARY
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setMerchantTab('smuggler');
                          setDrawerNotice('');
                        }}
                        className={merchantTab === 'smuggler' ? 'rpg-btn-brass' : 'rpg-btn-iron'}
                        style={{ padding: '6px 12px', fontFamily: 'var(--font-title)', fontSize: '10.5px', fontWeight: 700 }}
                      >
                        SMUGGLER &amp; CONTRACTS
                      </button>
                    </div>
                  </div>
                  <div style={{ display: 'flex', gap: '6px', alignItems: 'center' }}>
                    <div className="rpg-well" style={{ padding: '5px 10px', borderColor: '#c89b3c', display: 'flex', alignItems: 'center', gap: '6px' }}>
                      <img src="assets/loot/loot_gold.png" alt="Gold" style={{ width: '18px', height: '18px', objectFit: 'contain' }} />
                      <span style={{ fontSize: '12px', fontWeight: 700, color: 'var(--ui-gold-bright)' }}>{depot.gold.toLocaleString()} gp</span>
                    </div>
                    <div className="rpg-well" style={{ padding: '5px 10px', borderColor: '#7b5594', fontSize: '11px', fontWeight: 700, color: '#c4a1db' }}>
                      {depot.forge.abyssalDust} DUST
                    </div>
                  </div>
                </div>

                {drawerNotice && (
                  <div className="rpg-well" style={{ padding: '7px 12px', borderColor: '#5b9a72', color: '#b7dec2', fontSize: '11.5px', fontWeight: 700 }}>
                    {drawerNotice}
                  </div>
                )}

                {merchantTab === 'apothecary' ? (
                <div className="rpg-grid-4" style={{ gap: '10px' }}>
                  {TEMPLE_SHOP_IDS.map((id) => {
                    const def = getItemDef(id);
                    if (!def) return null;
                    const canAfford = depot.gold >= def.shopPrice;
                    const vaultCount = displayedStash.find((s) => s.itemId === id)?.count ?? 0;
                    const packCount =
                      stagedBackpack.find((s) => s.itemId === id)?.count ??
                      (def.slot && stagedEquipment[def.slot] === id ? 1 : 0);
                    return (
                      <div
                        key={id}
                        onMouseEnter={() =>
                          setInspected({
                            kind: 'item',
                            def,
                            hint: canAfford
                              ? `Buy for ${def.shopPrice} gp into Vault or Pack straight into your next run!`
                              : `Need ${def.shopPrice} gp (you currently hold ${depot.gold} gp).`,
                          })
                        }
                        onMouseLeave={() => setInspected(null)}
                        className="rpg-slot"
                        style={{
                          padding: '10px 8px 8px',
                          display: 'flex',
                          flexDirection: 'column',
                          alignItems: 'center',
                          gap: '5px',
                          position: 'relative',
                          borderColor: canAfford ? RARITY_BORDER[def.rarity] : 'rgba(105, 92, 78, 0.45)',
                          background: 'rgba(18, 15, 12, 0.94)',
                        }}
                      >
                        {(vaultCount > 0 || packCount > 0) && (
                          <span
                            style={{
                              position: 'absolute',
                              top: '5px',
                              right: '6px',
                              fontSize: '10px',
                              fontWeight: 700,
                              color: '#e6c16c',
                              background: 'rgba(12, 10, 8, 0.92)',
                              border: '1px solid rgba(158, 120, 64, 0.45)',
                              padding: '1px 5px',
                            }}
                          >
                            Own {vaultCount + packCount}
                          </span>
                        )}
                        <img
                          src={getItemIconUrl(id)}
                          alt={def.name}
                          style={{ width: '40px', height: '40px', objectFit: 'contain' }}
                        />
                        <span
                          style={{
                            fontSize: '12px',
                            fontWeight: 700,
                            color: def.colorHex,
                            textAlign: 'center',
                            lineHeight: 1.2,
                          }}
                        >
                          {def.name}
                        </span>
                        <span
                          style={{
                            fontSize: '10.5px',
                            color: '#c9c1d6',
                            textAlign: 'center',
                            lineHeight: 1.25,
                            display: '-webkit-box',
                            WebkitLineClamp: 2,
                            WebkitBoxOrient: 'vertical',
                            overflow: 'hidden',
                            minHeight: '26px',
                          }}
                        >
                          {def.description}
                        </span>
                        <span
                          style={{
                            fontSize: '11.5px',
                            fontWeight: 700,
                            color: canAfford ? '#f0c75e' : '#f87171',
                          }}
                        >
                          {def.shopPrice} gp
                        </span>
                        <div style={{ display: 'flex', gap: '5px', width: '100%', marginTop: '2px' }}>
                          <button
                            type="button"
                            disabled={!canAfford}
                            onClick={() => canAfford && buyTempleItem(id, false)}
                            className="rpg-well"
                            style={{
                              flex: 1,
                              padding: '5px 4px',
                              fontSize: '10.5px',
                              fontWeight: 600,
                              color: canAfford ? '#e2dce9' : '#6c637a',
                              opacity: canAfford ? 1 : 0.55,
                              cursor: canAfford ? 'pointer' : 'not-allowed',
                            }}
                          >
                            VAULT
                          </button>
                          <button
                            type="button"
                            disabled={!canAfford}
                            onClick={() => canAfford && buyTempleItem(id, true)}
                            className="rpg-well"
                            style={{
                              flex: 1,
                              padding: '5px 4px',
                              fontSize: '10.5px',
                              fontWeight: 700,
                              color: canAfford ? '#86efac' : '#6c637a',
                              background: canAfford ? 'rgba(22, 101, 52, 0.35)' : undefined,
                              borderColor: canAfford ? '#4ade80' : undefined,
                              opacity: canAfford ? 1 : 0.55,
                              cursor: canAfford ? 'pointer' : 'not-allowed',
                            }}
                          >
                            {def.category === 'equipment' ? '+EQUIP' : '+PACK'}
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
                ) : (
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '11px' }}>
                    {/* ASHGATE SMUGGLER ROTATING STOCK */}
                    <div className="rpg-well" style={{ padding: '10px 12px', borderColor: '#c89b3c', display: 'flex', flexDirection: 'column', gap: '9px' }}>
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
                        <div>
                          <div style={{ fontFamily: 'var(--font-title)', fontSize: '13px', fontWeight: 700, color: '#e6c16c' }}>
                            ASHGATE SMUGGLER — ROTATING RELIC CACHE
                          </div>
                          <div style={{ fontSize: '10.5px', color: '#c2b49a' }}>
                            Refreshes automatically after every extraction, or bribe the Smuggler to restock now.
                          </div>
                        </div>
                        <button
                          type="button"
                          disabled={depot.gold < SMUGGLER_REROLL_COST}
                          onClick={() => {
                            const res = rerollSmugglerStock(depot);
                            if (res.ok) {
                              onUpdateDepot(res.nextDepot);
                              setDrawerNotice('Smuggler unveiled 3 fresh relics!');
                            } else {
                              setDrawerNotice(res.reason ?? 'Cannot reroll stock.');
                            }
                          }}
                          className={depot.gold >= SMUGGLER_REROLL_COST ? 'rpg-btn-brass' : 'rpg-btn-iron'}
                          style={{
                            padding: '6px 10px',
                            fontSize: '10px',
                            fontWeight: 700,
                            opacity: depot.gold >= SMUGGLER_REROLL_COST ? 1 : 0.5,
                            cursor: depot.gold >= SMUGGLER_REROLL_COST ? 'pointer' : 'not-allowed',
                          }}
                        >
                          REROLL STOCK ({SMUGGLER_REROLL_COST} GP)
                        </button>
                      </div>

                      <div className="rpg-grid-3" style={{ gap: '8px' }}>
                        {smugglerOffers.map((offer) => {
                          const def = getItemDef(offer.itemId);
                          if (!def) return null;
                          const bought = (depot.smugglerBoughtKeys ?? []).includes(offer.slotKey);
                          const canAfford = !bought && depot.gold >= offer.price;
                          return (
                            <div
                              key={offer.slotKey}
                              onMouseEnter={() =>
                                setInspected({
                                  kind: 'item',
                                  def,
                                  hint: bought
                                    ? 'Already purchased from this shipment.'
                                    : `Smuggler Price: ${offer.price} gp`,
                                })
                              }
                              className="rpg-slot"
                              style={{
                                padding: '9px',
                                borderColor: bought ? '#4ade80' : (RARITY_BORDER[def.rarity] ?? '#c89b3c'),
                                display: 'flex',
                                flexDirection: 'column',
                                alignItems: 'center',
                                gap: '5px',
                                background: 'rgba(17, 14, 11, 0.95)',
                              }}
                            >
                              <img src={getItemIconUrl(def.id)} alt={def.name} style={{ width: '36px', height: '36px', objectFit: 'contain' }} />
                              <div style={{ fontSize: '11.5px', fontWeight: 700, color: def.colorHex, textAlign: 'center' }}>
                                {def.name}
                              </div>
                              <div style={{ fontSize: '10px', color: '#c2b49a', textAlign: 'center', minHeight: '24px' }}>
                                {formatItemStats(def) || def.description.slice(0, 46)}
                              </div>
                              <button
                                type="button"
                                disabled={!canAfford}
                                onClick={() => {
                                  const res = buySmugglerItem(depot, offer.itemId, offer.price, offer.slotKey);
                                  if (res.ok) {
                                    onUpdateDepot(res.nextDepot);
                                    setDrawerNotice(`Smuggled ${def.name} into your Iron Vault.`);
                                  } else {
                                    setDrawerNotice(res.reason ?? 'Cannot purchase.');
                                  }
                                }}
                                className={bought ? 'rpg-well' : canAfford ? 'rpg-btn-brass' : 'rpg-btn-iron'}
                                style={{
                                  width: '100%',
                                  padding: '5px 6px',
                                  fontSize: '10px',
                                  fontWeight: 700,
                                  color: bought ? '#72b586' : canAfford ? '#f6e6be' : '#9c8d77',
                                  opacity: bought || canAfford ? 1 : 0.55,
                                  cursor: canAfford ? 'pointer' : 'not-allowed',
                                }}
                              >
                                {bought ? '✓ PURCHASED' : `BUY (${offer.price} GP)`}
                              </button>
                            </div>
                          );
                        })}
                      </div>

                      {/* Guaranteed Unowned Codex Relic Craft */}
                      <div
                        className="rpg-slot"
                        style={{
                          padding: '9px 12px',
                          borderColor: '#8d63a8',
                          display: 'flex',
                          justifyContent: 'space-between',
                          alignItems: 'center',
                          gap: '10px',
                          flexWrap: 'wrap',
                        }}
                      >
                        <div>
                          <div style={{ fontFamily: 'var(--font-title)', fontSize: '12px', fontWeight: 700, color: '#d8bceb' }}>
                            SMUGGLE UNOWNED CODEX RELIC ({unownedCodex.length} REMAINING)
                          </div>
                          <div style={{ fontSize: '10.5px', color: '#c2b49a' }}>
                            Guarantees an undiscovered Codex Relic delivered straight to your Iron Vault.
                          </div>
                        </div>
                        <button
                          type="button"
                          disabled={!canCraftCodex}
                          onClick={() => {
                            const res = craftUnownedCodexRelic(depot);
                            if (res.ok && res.itemId) {
                              onUpdateDepot(res.nextDepot);
                              const d = getItemDef(res.itemId);
                              setDrawerNotice(`Smuggled undiscovered Codex Relic: ${d?.name ?? res.itemId}!`);
                            } else {
                              setDrawerNotice(res.reason ?? 'Cannot craft unowned relic.');
                            }
                          }}
                          className={canCraftCodex ? 'rpg-btn-brass' : 'rpg-btn-iron'}
                          style={{
                            padding: '6px 11px',
                            fontSize: '10px',
                            fontWeight: 700,
                            opacity: canCraftCodex ? 1 : 0.5,
                            cursor: canCraftCodex ? 'pointer' : 'not-allowed',
                          }}
                        >
                          {unownedCodex.length === 0
                            ? '✓ CODEX COMPLETE'
                            : `CRAFT (${CODEX_CRAFT_GOLD_COST} GP • ${CODEX_CRAFT_DUST_COST} DUST)`}
                        </button>
                      </div>
                    </div>

                    {/* 4 ABYSSAL CONTRACTS */}
                    <div className="rpg-well" style={{ padding: '10px 12px', borderColor: 'rgba(180, 62, 54, 0.45)', display: 'flex', flexDirection: 'column', gap: '8px' }}>
                      <div style={{ fontFamily: 'var(--font-title)', fontSize: '13px', fontWeight: 700, color: '#de786d' }}>
                        ABYSSAL CONTRACTS — BOUNTY LEDGER
                      </div>
                      <div className="rpg-grid-2" style={{ gap: '8px' }}>
                        {ABYSSAL_CONTRACTS.map((c) => {
                          const claimed = (depot.completedContracts ?? []).includes(c.id);
                          const progress = c.checkProgress(
                            depot.bestiaryKills,
                            depot.runHistory.length,
                            depot.consecrationKarma,
                          );
                          const done = progress >= c.targetCount;
                          return (
                            <div
                              key={c.id}
                              className="rpg-slot"
                              style={{
                                padding: '8px 10px',
                                borderColor: claimed ? '#4ade80' : done ? '#facc15' : 'rgba(110,95,80,0.45)',
                                display: 'flex',
                                flexDirection: 'column',
                                gap: '4px',
                              }}
                            >
                              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                                <span style={{ fontFamily: 'var(--font-title)', fontSize: '11.5px', fontWeight: 700, color: claimed ? '#86efac' : '#fef08a' }}>
                                  {c.title}
                                </span>
                                <span style={{ fontSize: '9.5px', fontWeight: 700, color: '#c4bcd0' }}>
                                  {Math.min(c.targetCount, progress)} / {c.targetCount}
                                </span>
                              </div>
                              <div style={{ fontSize: '10.5px', color: '#d4cedb' }}>{c.description}</div>
                              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginTop: '3px', gap: '6px' }}>
                                <span style={{ fontSize: '9.5px', color: '#f0c75e', fontWeight: 700 }}>
                                  {c.rewardGold > 0 ? `+${c.rewardGold} gp ` : ''}
                                  {c.rewardDust > 0 ? `+${c.rewardDust} Dust ` : ''}
                                  {c.rewardEmbers > 0 ? `+${c.rewardEmbers} Ember` : ''}
                                </span>
                                {claimed ? (
                                  <span style={{ fontSize: '9.5px', fontWeight: 700, color: '#4ade80' }}>✓ CLAIMED</span>
                                ) : (
                                  <button
                                    type="button"
                                    disabled={!done}
                                    onClick={() => {
                                      const res = claimAbyssalContract(depot, c.id);
                                      if (res.ok) {
                                        onUpdateDepot(res.nextDepot);
                                        setDrawerNotice(`Claimed Contract "${c.title}"!`);
                                      }
                                    }}
                                    className={done ? 'rpg-btn-brass' : 'rpg-btn-iron'}
                                    style={{
                                      padding: '4px 9px',
                                      fontSize: '9.5px',
                                      fontWeight: 700,
                                      opacity: done ? 1 : 0.45,
                                      cursor: done ? 'pointer' : 'not-allowed',
                                    }}
                                  >
                                    {done ? 'CLAIM →' : 'IN PROGRESS'}
                                  </button>
                                )}
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  </div>
                )}
              </div>
              );
            })()}

            {/* ORACLE OF ASHGATE — LV.8 VOCATION AWAKENING & PROMOTION ALTAR DRAWER */}
            {activeDrawer === 'vocation' && (
              <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
                {vocationId === 'adventurer' ? (
                  <div
                    className="rpg-gold-frame"
                    style={{
                      padding: '14px 16px',
                      display: 'flex',
                      justifyContent: 'space-between',
                      alignItems: 'center',
                      gap: '14px',
                      flexWrap: 'wrap',
                      background:
                        'linear-gradient(90deg, rgba(158, 120, 64, 0.18) 0%, rgba(17, 14, 11, 0.96) 100%)',
                    }}
                  >
                    <div>
                      <div style={{ fontFamily: 'var(--font-title)', fontSize: '14px', fontWeight: 700, color: '#e6c16c' }}>
                        {canAwakenAtOracle
                          ? 'LEVEL 8 REACHED — THE ORACLE AWAITS YOUR OATH'
                          : `ASHGATE NOVICE TRIAL — LEVEL ${activeHeroLevel} / 8`}
                      </div>
                      <div style={{ fontFamily: 'var(--font-log)', fontSize: '15px', color: '#d4c6ae', marginTop: '3px' }}>
                        {canAwakenAtOracle
                          ? `${activeHeroName} is ready to permanently ascend into a Knight, Sorcerer, Paladin, or Druid.`
                          : `Hunt in Floor -1 Sewers & Catacombs until Level 8 to awaken your permanent Vocation.`}
                      </div>
                    </div>
                    {canAwakenAtOracle ? (
                      <button
                        type="button"
                        onClick={() => {
                          setActiveDrawer(null);
                          setShowOracleModal(true);
                        }}
                        className="rpg-btn-crimson rpg-cta"
                        style={{
                          padding: '10px 18px',
                          fontFamily: 'var(--font-title)',
                          fontSize: '12px',
                          fontWeight: 700,
                        }}
                      >
                        AWAKEN VOCATION NOW →
                      </button>
                    ) : (
                      <button
                        type="button"
                        onClick={onOpenHeroes}
                        className="rpg-btn-iron"
                        style={{
                          padding: '8px 14px',
                          fontSize: '10px',
                          fontWeight: 700,
                          color: '#ebe1cd',
                        }}
                      >
                        SWITCH / CREATE HERO
                      </button>
                    )}
                  </div>
                ) : (
                  <div
                    className="rpg-well"
                    style={{
                      padding: '10px 14px',
                      display: 'flex',
                      justifyContent: 'space-between',
                      alignItems: 'center',
                      gap: '12px',
                      flexWrap: 'wrap',
                    }}
                  >
                    <div style={{ fontFamily: 'var(--font-log)', fontSize: '15px', color: '#d4c6ae' }}>
                      <strong style={{ color: '#e6c16c' }}>{activeHeroName}</strong> is permanently sworn to the{' '}
                      <strong style={{ color: voc.accentColor }}>{voc.name}</strong> order (Lv.{activeHeroLevel}).
                      Want to play another Vocation? Switch or forge another Hero in your Roster.
                    </div>
                    <button
                      type="button"
                      onClick={onOpenHeroes}
                      className="rpg-btn-iron"
                      style={{
                        padding: '7px 12px',
                        fontSize: '10px',
                        fontWeight: 700,
                        color: '#ebe1cd',
                      }}
                    >
                      HERO ROSTER →
                    </button>
                  </div>
                )}

                <div className="rpg-grid-4 rpg-grid-4-xs1" style={{ gap: '10px' }}>
                  {(['knight', 'sorcerer', 'paladin', 'druid'] as VocationId[]).map((vid) => {
                    const v = VOCATIONS[vid];
                    const selected = vocationId === vid;
                    const promoted = depot.promotedVocations.includes(vid);
                    const promoInfo = PROMOTION_PASSIVES[vid];
                    const promoEligible = depot.cinderlordDefeated || activeHeroLevel >= 20;
                    const canPromote =
                      selected &&
                      promoEligible &&
                      !promoted &&
                      depot.gold >= PROMOTION_COST;
                    const starterSpells = v.startingSpells
                      .filter((id) => id !== 'cure_poison' && id !== 'lantern_light' && id !== 'haste')
                      .map((id) => getSpellDef(id))
                      .filter((s): s is SpellDef => Boolean(s))
                      .slice(0, 4);

                    return (
                      <div
                        key={vid}
                        onClick={() => {
                          if (!activeChar) selectVocation(vid);
                        }}
                        className={selected ? 'rpg-gold-frame' : 'rpg-iron-panel'}
                        style={{
                          padding: '12px 10px',
                          cursor: !activeChar ? 'pointer' : 'default',
                          display: 'flex',
                          flexDirection: 'column',
                          alignItems: 'center',
                          gap: '7px',
                          opacity: activeChar && !selected && vocationId !== 'adventurer' ? 0.65 : 1,
                          background: selected
                            ? 'radial-gradient(circle at 50% 35%, rgba(158, 120, 64, 0.22) 0%, rgba(20, 17, 14, 0.96) 72%)'
                            : undefined,
                        }}
                      >
                        <div style={{ fontFamily: 'var(--font-title)', fontSize: '14px', fontWeight: 700, color: selected ? '#e6c16c' : v.accentColor, letterSpacing: '1px', textAlign: 'center' }}>
                          {promoted ? promoInfo.title.toUpperCase() : v.name.toUpperCase()}
                        </div>
                        <img
                          src={`assets/sprites/${vid}.png`}
                          alt={v.name}
                          style={{ width: '82px', height: '82px', objectFit: 'contain' }}
                        />
                        <div style={{ fontFamily: 'var(--font-log)', fontSize: '14px', color: '#d4c6ae', textAlign: 'center', lineHeight: 1.2, minHeight: '46px' }}>
                          {v.tagline}
                        </div>
                        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '4px', width: '100%', fontSize: '10px', fontWeight: 600, textAlign: 'center' }}>
                          <div className="rpg-slot" style={{ padding: '3px', color: '#de786d' }}>HP {v.baseHp}</div>
                          <div className="rpg-slot" style={{ padding: '3px', color: '#7ba7cf' }}>MP {v.baseMana}</div>
                        </div>
                        <div style={{ display: 'flex', gap: '4px', marginTop: '2px' }}>
                          {starterSpells.map((sp) => (
                            <div
                              key={sp.id}
                              onMouseEnter={() => setInspected({ kind: 'spell', spell: sp })}
                              onMouseLeave={() => setInspected(null)}
                              className="rpg-slot"
                              style={{ width: '28px', height: '28px', display: 'grid', placeItems: 'center', borderColor: sp.colorHex }}
                            >
                              <img src={getActionIconUrl(sp.id)} alt={sp.name} style={{ width: '22px', height: '22px', objectFit: 'contain' }} />
                            </div>
                          ))}
                        </div>
                        <div className="rpg-well" style={{ padding: '6px 7px', width: '100%', fontFamily: 'var(--font-log)', fontSize: '13.5px', color: promoted ? '#f0d794' : '#c2b49a', textAlign: 'center', lineHeight: 1.15, borderColor: promoted ? '#d4a857' : undefined }}>
                          <div style={{ fontSize: '10px', fontWeight: 700, color: promoted ? '#72b586' : '#d4a857', marginBottom: '2px' }}>
                            {promoted ? 'PROMOTED PERMANENTLY' : promoInfo.title.toUpperCase()}
                          </div>
                          {promoInfo.bonus}
                        </div>
                        {!promoted && selected && (
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              if (canPromote) purchasePromotion(vid);
                            }}
                            aria-disabled={!canPromote}
                            className={canPromote ? 'rpg-btn-brass' : 'rpg-btn-iron'}
                            style={{
                              width: '100%',
                              padding: '6px 4px',
                              fontSize: '10px',
                              fontWeight: 700,
                              cursor: canPromote ? 'pointer' : 'not-allowed',
                              opacity: canPromote ? 1 : 0.6,
                            }}
                          >
                            {!promoEligible
                              ? 'LV.20 OR SLAY CINDERLORD'
                              : `PROMOTE (${PROMOTION_COST} GP)`}
                          </button>
                        )}
                        <div style={{ fontSize: '10px', fontWeight: 700, color: selected ? '#72b586' : '#9c8d77' }}>
                          {selected
                            ? 'YOUR SWORN ORDER'
                            : vocationId === 'adventurer'
                              ? 'AWAKEN AT LEVEL 8'
                              : 'OTHER ORDER'}
                        </div>
                      </div>
                    );
                  })}
                </div>

                {/* PERMANENT VOCATION MASTERIES (Lv.12 / Lv.16 / Lv.20) */}
                {vocationId !== 'adventurer' && (
                  <div className="rpg-iron-panel" style={{ padding: '12px 14px', display: 'flex', flexDirection: 'column', gap: '9px' }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '8px' }}>
                      <div>
                        <div style={{ fontFamily: 'var(--font-title)', fontSize: '14px', fontWeight: 700, color: '#e6c16c', letterSpacing: '0.8px' }}>
                          PERMANENT {voc.name.toUpperCase()} MASTERIES (LV.12 / LV.16 / LV.20)
                        </div>
                        <div style={{ fontSize: '11px', color: '#c2b49a' }}>
                          Choose 1 permanent passive per unlocked tier — free to re-attune at the Oracle anytime.
                        </div>
                      </div>
                      <span className="rpg-tag-iron" style={{ fontSize: '10px', color: '#f0d794', padding: '3px 8px' }}>
                        {activeHeroName}: LV.{activeHeroLevel}
                      </span>
                    </div>

                    {drawerNotice && (
                      <div className="rpg-well" style={{ padding: '6px 10px', borderColor: '#5b9a72', color: '#b7dec2', fontSize: '11px', fontWeight: 700 }}>
                        {drawerNotice}
                      </div>
                    )}

                    <div className="rpg-grid-3" style={{ gap: '9px' }}>
                      {([12, 16, 20] as const).map((tier: MasteryTierLevel) => {
                        const unlocked = activeHeroLevel >= tier;
                        const options = getMasteriesForVocation(vocationId).filter((m) => m.tier === tier);
                        const chosenId = activeChar?.masteries?.[tier];
                        return (
                          <div
                            key={tier}
                            className="rpg-well"
                            style={{
                              padding: '9px',
                              borderColor: unlocked ? 'rgba(240,199,94,0.55)' : 'rgba(92,79,65,0.35)',
                              opacity: unlocked ? 1 : 0.62,
                              display: 'flex',
                              flexDirection: 'column',
                              gap: '6px',
                            }}
                          >
                            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                              <span style={{ fontFamily: 'var(--font-title)', fontSize: '11.5px', fontWeight: 700, color: unlocked ? '#facc15' : '#9c92aa' }}>
                                TIER LV.{tier}
                              </span>
                              <span style={{ fontSize: '9px', fontWeight: 700, color: unlocked ? '#4ade80' : '#f87171' }}>
                                {unlocked ? (chosenId ? '✓ ATTUNED' : 'SELECT 1') : `LOCKED (LV.${tier})`}
                              </span>
                            </div>
                            {options.map((m) => {
                              const picked = chosenId === m.id;
                              return (
                                <button
                                  key={m.id}
                                  type="button"
                                  disabled={!unlocked}
                                  onClick={() => unlocked && handleSelectMastery(tier, m.id)}
                                  className={picked ? 'rpg-gold-frame' : 'rpg-slot'}
                                  style={{
                                    padding: '7px 8px',
                                    textAlign: 'left',
                                    cursor: unlocked ? 'pointer' : 'not-allowed',
                                    borderColor: picked ? '#4ade80' : undefined,
                                    background: picked ? 'rgba(22, 101, 52, 0.32)' : 'rgba(14, 11, 18, 0.9)',
                                  }}
                                >
                                  <div style={{ fontSize: '11px', fontWeight: 700, color: picked ? '#86efac' : '#fef08a' }}>
                                    {picked ? '✓ ' : ''}{m.name}
                                  </div>
                                  <div style={{ fontSize: '10px', color: '#d4cedb', marginTop: '2px', lineHeight: 1.25 }}>
                                    {m.description}
                                  </div>
                                </button>
                              );
                            })}
                          </div>
                        );
                      })}
                    </div>
                  </div>
                )}
              </div>
            )}

            {/* PRIESTESS LYSSA — TEMPLE BLESSINGS DRAWER */}
            {activeDrawer === 'blessings' && (
              <div className="rpg-iron-panel" style={{ padding: '14px', display: 'flex', flexDirection: 'column', gap: '12px' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '12px', flexWrap: 'wrap' }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                    <div className="rpg-slot" style={{ width: '52px', height: '52px', display: 'grid', placeItems: 'center', borderColor: '#f97316', flexShrink: 0 }}>
                      <img src="assets/sprites/priestess_lyssa.png" alt="Priestess Lyssa" style={{ width: '44px', height: '44px', objectFit: 'contain' }} />
                    </div>
                    <div>
                      <div style={{ fontSize: '11px', color: '#f97316' }}>PRIESTESS LYSSA OF ASHGATE</div>
                      <div style={{ fontFamily: 'var(--font-log)', fontSize: '15px', color: '#e2dce9' }}>
                        "The deeper floors show no mercy. Receive Ashgate's Blessings before descending into the Necropolis or Abyss."
                      </div>
                    </div>
                  </div>
                  <div style={{ display: 'flex', gap: '6px', alignItems: 'center' }}>
                    <div className="rpg-well" style={{ padding: '5px 10px', borderColor: '#d4a857', fontSize: '11.5px', fontWeight: 700, color: '#e6c16c' }}>
                      {depot.consecrationKarma} KARMA{karmaDiscountPct > 0 ? ` (-${karmaDiscountPct}%)` : ''}
                    </div>
                    <div className="rpg-well" style={{ padding: '5px 10px', borderColor: '#9e7840', display: 'flex', alignItems: 'center', gap: '6px' }}>
                      <img src="assets/loot/loot_gold.png" alt="Gold" style={{ width: '18px', height: '18px', objectFit: 'contain' }} />
                      <span style={{ fontSize: '12px', fontWeight: 700, color: 'var(--ui-gold-bright)' }}>{depot.gold.toLocaleString()} gp</span>
                    </div>
                  </div>
                </div>

                {drawerNotice && (
                  <div className="rpg-well" style={{ padding: '7px 12px', borderColor: '#5b9a72', color: '#b7dec2', fontSize: '11.5px', fontWeight: 700 }}>
                    {drawerNotice}
                  </div>
                )}

                <div className="rpg-grid-3" style={{ gap: '10px' }}>
                  {BLESSING_LIST.map((b) => {
                    const owned = depot.activeBlessings.includes(b.id);
                    const effCost = getDiscountedBlessingCost(b.cost);
                    const canAfford = !owned && depot.gold >= effCost;
                    return (
                      <div
                        key={b.id}
                        className={owned ? 'rpg-gold-frame' : 'rpg-well'}
                        style={{
                          padding: '12px',
                          display: 'flex',
                          flexDirection: 'column',
                          gap: '8px',
                          borderColor: owned ? '#4ade80' : b.accentColor,
                        }}
                      >
                        <div style={{ fontSize: '11px', color: b.accentColor }}>{b.name}</div>
                        <div style={{ fontFamily: 'var(--font-log)', fontSize: '15px', color: '#e2dce9', lineHeight: 1.2, flex: 1 }}>
                          {b.description}
                        </div>
                        <button
                          type="button"
                          aria-disabled={!canAfford}
                          onClick={() => canAfford && buyBlessing(b.id)}
                          className={owned ? 'rpg-well' : canAfford ? 'rpg-gold-frame rpg-cta' : 'rpg-well'}
                          style={{
                            padding: '7px',
                            fontSize: '10px',
                            color: owned ? '#72b586' : canAfford ? '#f6e6be' : '#9c8d77',
                            cursor: canAfford ? 'pointer' : 'default',
                            opacity: owned || canAfford ? 1 : 0.55,
                          }}
                        >
                          {owned
                            ? '✓ BLESSING ACTIVE'
                            : karmaDiscountPct > 0
                              ? `RECEIVE (${effCost} GP • WAS ${b.cost})`
                              : `RECEIVE (${effCost} GP)`}
                        </button>
                      </div>
                    );
                  })}
                </div>

                {/* SPENDABLE CONSECRATION KARMA: SANCTIFIED REROLL TOKENS */}
                <div
                  className="rpg-well"
                  style={{
                    padding: '10px 14px',
                    borderColor: '#9e7840',
                    background: 'linear-gradient(90deg, rgba(138, 98, 28, 0.22), rgba(14, 12, 10, 0.96))',
                    display: 'flex',
                    justifyContent: 'space-between',
                    alignItems: 'center',
                    gap: '12px',
                    flexWrap: 'wrap',
                  }}
                >
                  <div>
                    <div style={{ fontFamily: 'var(--font-title)', fontSize: '13px', fontWeight: 700, color: '#e6c16c' }}>
                      SANCTIFIED REROLL TOKEN (HELD: {activeChar?.rerollTokens ?? 0})
                    </div>
                    <div style={{ fontSize: '11px', color: '#d4c6ae', marginTop: '2px' }}>
                      Spend Consecration Karma from honored Fallen Hero Graves to reroll 3 Arcana or Keystone cards mid-run.
                      {karmaDiscountPct > 0
                        ? ` Current Karma Discount: -${karmaDiscountPct}% off Blessings (caps at -25%).`
                        : ' Consecrate Fallen Hero Graves to earn Karma & unlock up to -25% Blessing discounts.'}
                    </div>
                  </div>
                  <button
                    type="button"
                    disabled={depot.consecrationKarma < KARMA_REROLL_TOKEN_COST}
                    onClick={handleBuyKarmaReroll}
                    className={depot.consecrationKarma >= KARMA_REROLL_TOKEN_COST ? 'rpg-btn-brass' : 'rpg-btn-iron'}
                    style={{
                      padding: '7px 12px',
                      fontSize: '10px',
                      fontWeight: 700,
                      opacity: depot.consecrationKarma >= KARMA_REROLL_TOKEN_COST ? 1 : 0.5,
                      cursor: depot.consecrationKarma >= KARMA_REROLL_TOKEN_COST ? 'pointer' : 'not-allowed',
                      whiteSpace: 'nowrap',
                    }}
                  >
                    EXCHANGE ({KARMA_REROLL_TOKEN_COST} KARMA → +1 TOKEN)
                  </button>
                </div>
              </div>
            )}

            {/* CATACOMBS STAIRS — CAMPAIGN, TERRORIZED BIOMES, ENDLESS ABYSSAL DEPTHS & PINNACLE PORTALS */}
            {activeDrawer === 'stairs' && (() => {
              const sealMods = computeSealModifiers(selectedSeals);
              const goldPct = Math.round((sealMods.goldMult - 1) * 100);
              const xpPct = Math.round((sealMods.xpMult - 1) * 100);
              const relicPct = Math.round((sealMods.rareLootMult - 1) * 100);
              const terrorMins = Math.floor(activeTerror.remainingSeconds / 60);
              const terrorSecs = activeTerror.remainingSeconds % 60;
              const terrorTimerLabel = `${terrorMins}:${terrorSecs < 10 ? '0' : ''}${terrorSecs}`;
              const endlessUnlocked = depot.unlockedMaxFloor >= 5;
              const clampedEndlessDepth = Math.max(5, Math.min(Math.max(5, depot.unlockedMaxFloor), endlessDepth));
              const endlessDef = buildEndlessFloorDef(clampedEndlessDepth);
              const targetFloorDef = getFloorDef(selectedFloor);
              const selectedIsTerrorized = selectedFloor === activeTerror.floorNumber;
              const earnedAtlasPts = computeEarnedAtlasPoints(depot);
              const spentAtlasPts = (depot.atlasNodes ?? []).length;
              const availableAtlasPts = Math.max(0, earnedAtlasPts - spentAtlasPts);
              return (
                <div className="rpg-iron-panel" style={{ padding: '14px', display: 'flex', flexDirection: 'column', gap: '12px' }}>
                  {/* 3-Tab Stairs Selector: Depths, Boss-Key Pinnacle Portals & Abyssal Atlas Tree */}
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
                    <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap' }}>
                      <button
                        type="button"
                        onClick={() => setStairsTab('depths')}
                        className={stairsTab === 'depths' ? 'rpg-btn-brass' : 'rpg-btn-iron'}
                        style={{ padding: '7px 14px', fontFamily: 'var(--font-title)', fontSize: '11.5px', fontWeight: 700 }}
                      >
                        CAMPAIGN &amp; ENDLESS DEPTHS
                      </button>
                      <button
                        type="button"
                        onClick={() => setStairsTab('pinnacles')}
                        className={stairsTab === 'pinnacles' ? 'rpg-btn-crimson' : 'rpg-btn-iron'}
                        style={{ padding: '7px 14px', fontFamily: 'var(--font-title)', fontSize: '11.5px', fontWeight: 700 }}
                      >
                        PINNACLE PORTALS ({depot.abyssalKeys ?? 0} KEY{(depot.abyssalKeys ?? 0) === 1 ? '' : 'S'})
                      </button>
                      <button
                        type="button"
                        onClick={() => setStairsTab('atlas')}
                        className={stairsTab === 'atlas' ? 'rpg-btn-brass' : 'rpg-btn-iron'}
                        style={{
                          padding: '7px 14px',
                          fontFamily: 'var(--font-title)',
                          fontSize: '11.5px',
                          fontWeight: 700,
                          borderColor: availableAtlasPts > 0 ? '#facc15' : undefined,
                          color: availableAtlasPts > 0 && stairsTab !== 'atlas' ? '#fef08a' : undefined,
                        }}
                      >
                        ABYSSAL ATLAS ({availableAtlasPts > 0 ? `${availableAtlasPts} PTS READY` : `${spentAtlasPts}/${earnedAtlasPts}`})
                      </button>
                    </div>
                    <div style={{ fontSize: '10.5px', color: '#fca5a5', fontWeight: 700 }}>
                      ☠ TERRORIZED: FLOOR -{activeTerror.floorNumber} ({terrorTimerLabel})
                    </div>
                  </div>

                  {drawerNotice && (
                    <div className="rpg-well" style={{ padding: '6px 10px', borderColor: '#ef4444', color: '#fca5a5', fontSize: '11.5px' }}>
                      {drawerNotice}
                    </div>
                  )}

                  {stairsTab === 'depths' && (
                    <>
                      <div className="rpg-grid-2" style={{ gap: '10px' }}>
                        {FLOORS.map((fl) => {
                          const unlocked = fl.floorNumber <= depot.unlockedMaxFloor;
                          const chosen = selectedFloor === fl.floorNumber;
                          const isTerror = fl.floorNumber === activeTerror.floorNumber;
                          const startLvl = getWaypointStartLevel(fl.floorNumber);
                          const bossDef = getMonsterDef(fl.bossId);
                          return (
                            <button
                              key={fl.id}
                              type="button"
                              aria-disabled={!unlocked}
                              onClick={() => {
                                if (!unlocked) return;
                                setSelectedFloor(fl.floorNumber);
                              }}
                              className={chosen ? 'rpg-gold-frame' : 'rpg-well'}
                              style={{
                                padding: '11px 12px',
                                textAlign: 'left',
                                cursor: unlocked ? 'pointer' : 'not-allowed',
                                opacity: unlocked ? 1 : 0.48,
                                display: 'flex',
                                flexDirection: 'column',
                                gap: '4px',
                                borderColor: isTerror ? (chosen ? '#fef08a' : '#dc2626') : undefined,
                                background: isTerror
                                  ? 'linear-gradient(135deg, rgba(127, 29, 29, 0.34) 0%, rgba(18, 13, 12, 0.96) 72%)'
                                  : undefined,
                              }}
                            >
                              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '6px' }}>
                                <span style={{ fontFamily: 'var(--font-title)', fontSize: '13.5px', color: unlocked ? '#fef08a' : '#9c92aa' }}>
                                  FLOOR -{fl.floorNumber} • {fl.name.toUpperCase()}
                                </span>
                                <span style={{ fontSize: '8.5px', fontWeight: 700, color: isTerror ? '#fca5a5' : unlocked ? '#4ade80' : '#f87171', whiteSpace: 'nowrap' }}>
                                  {isTerror
                                    ? `☠ TERRORIZED (${terrorTimerLabel})`
                                    : unlocked
                                      ? `PAR LV.${startLvl}`
                                      : `CLEAR -${fl.floorNumber - 1}`}
                                </span>
                              </div>
                              <div style={{ fontFamily: 'var(--font-log)', fontSize: '14px', color: '#d4cedb' }}>
                                {fl.subtitle} • Boss: <strong style={{ color: '#f87171' }}>{bossDef.name}</strong>
                              </div>
                              {isTerror && unlocked && (
                                <div style={{ fontSize: '10px', fontWeight: 700, color: '#fbbf24' }}>
                                  Scales to Hero Lv.+2 • +45% Class Unique &amp; Abyssal Key Odds
                                </div>
                              )}
                            </button>
                          );
                        })}
                      </div>

                      {/* OFFICIAL ENDLESS ABYSSAL DEPTHS (-5, -6, -7...) */}
                      <div
                        className={selectedFloor >= 5 ? 'rpg-gold-frame' : 'rpg-well'}
                        style={{
                          padding: '11px 14px',
                          borderColor: endlessUnlocked ? (selectedFloor >= 5 ? '#fef08a' : '#a855f7') : 'rgba(148, 163, 184, 0.3)',
                          background: endlessUnlocked
                            ? 'linear-gradient(90deg, rgba(88, 28, 135, 0.34) 0%, rgba(16, 12, 20, 0.96) 62%, rgba(127, 29, 29, 0.28) 100%)'
                            : 'rgba(15, 13, 14, 0.72)',
                          display: 'flex',
                          justifyContent: 'space-between',
                          alignItems: 'center',
                          gap: '12px',
                          flexWrap: 'wrap',
                        }}
                      >
                        <div style={{ flex: '1 1 320px' }}>
                          <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
                            <span style={{ fontFamily: 'var(--font-title)', fontSize: '14px', fontWeight: 700, color: endlessUnlocked ? '#e9d5ff' : '#9c92aa' }}>
                              ENDLESS ABYSSAL DEPTHS (FLOOR -5+)
                            </span>
                            {endlessUnlocked && (
                              <span style={{ fontSize: '9.5px', fontWeight: 700, padding: '1px 7px', background: 'rgba(168,85,247,0.28)', border: '1px solid #c084fc', color: '#f3e8ff' }}>
                                MAX UNLOCKED: -{depot.unlockedMaxFloor} • DEEPEST CLEAR: -{depot.deepestAbyssDepth ?? 4}
                              </span>
                            )}
                          </div>
                          <div style={{ fontFamily: 'var(--font-log)', fontSize: '14.5px', color: endlessUnlocked ? '#e2d9f3' : '#9c92aa', marginTop: '3px' }}>
                            {endlessUnlocked
                              ? `${endlessDef.subtitle} • +${(clampedEndlessDepth - 4) * 20}% Class Unique Odds • Guaranteed Abyssal Seal Key on Boss kill`
                              : 'Slay the Abyssal Overlord on Floor -4 to shatter the seal and unlock infinite escalating Abyssal Depths (-5, -6, -7...).'}
                          </div>
                        </div>

                        {endlessUnlocked && (
                          <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                            <button
                              type="button"
                              disabled={clampedEndlessDepth <= 5}
                              onClick={() => {
                                const next = Math.max(5, clampedEndlessDepth - 1);
                                setEndlessDepth(next);
                                setSelectedFloor(next);
                              }}
                              className="rpg-btn-iron"
                              style={{ padding: '5px 10px', fontSize: '12px', fontWeight: 700, opacity: clampedEndlessDepth <= 5 ? 0.4 : 1 }}
                            >
                              −
                            </button>
                            <button
                              type="button"
                              onClick={() => setSelectedFloor(clampedEndlessDepth)}
                              className={selectedFloor >= 5 ? 'rpg-btn-brass' : 'rpg-btn-iron'}
                              style={{ padding: '6px 12px', fontFamily: 'var(--font-title)', fontSize: '12px', fontWeight: 700, color: '#fef08a' }}
                            >
                              DEPTH -{clampedEndlessDepth}
                            </button>
                            <button
                              type="button"
                              disabled={clampedEndlessDepth >= depot.unlockedMaxFloor}
                              onClick={() => {
                                const next = Math.min(depot.unlockedMaxFloor, clampedEndlessDepth + 1);
                                setEndlessDepth(next);
                                setSelectedFloor(next);
                              }}
                              className="rpg-btn-iron"
                              style={{ padding: '5px 10px', fontSize: '12px', fontWeight: 700, opacity: clampedEndlessDepth >= depot.unlockedMaxFloor ? 0.4 : 1 }}
                            >
                              +
                            </button>
                          </div>
                        )}
                      </div>

                      {/* OPTIONAL 0–5 STACKABLE LETHAL CURSED SEALS (ZERO HIDDEN BUFFS) */}
                      <div className="rpg-well" style={{ padding: '10px 12px', borderColor: selectedSeals.length > 0 ? 'rgba(239, 68, 68, 0.7)' : 'rgba(200, 155, 60, 0.35)' }}>
                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '8px', flexWrap: 'wrap', marginBottom: '8px' }}>
                          <div>
                            <div style={{ fontFamily: 'var(--font-title)', fontSize: '13px', fontWeight: 700, color: '#fca5a5', letterSpacing: '1px' }}>
                              LETHAL CURSED SEALS ({selectedSeals.length} / {MAX_ACTIVE_SEALS})
                            </div>
                            <div style={{ fontSize: '11px', color: '#c4bcd0' }}>
                              Pure hardcore curses with zero hidden buffs — stack up to 5 for massive Gold, XP &amp; Class Unique odds.
                            </div>
                          </div>
                          {selectedSeals.length > 0 ? (
                            <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap', fontSize: '10px', fontWeight: 700 }}>
                              <span style={{ padding: '2px 7px', background: 'rgba(240,199,94,0.14)', border: '1px solid #f0c75e', color: '#fef08a' }}>
                                +{goldPct}% GOLD
                              </span>
                              <span style={{ padding: '2px 7px', background: 'rgba(74,222,128,0.14)', border: '1px solid #4ade80', color: '#86efac' }}>
                                +{xpPct}% XP
                              </span>
                              <span style={{ padding: '2px 7px', background: 'rgba(192,132,252,0.16)', border: '1px solid #c084fc', color: '#e9d5ff' }}>
                                +{relicPct}% UNIQUES
                              </span>
                            </div>
                          ) : (
                            <span style={{ fontSize: '10px', color: '#9c92aa' }}>STANDARD DESCENT (0 SEALS)</span>
                          )}
                        </div>

                        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: '8px' }}>
                          {ABYSSAL_SEAL_LIST.map((seal) => {
                            const active = selectedSeals.includes(seal.id);
                            const maxed = !active && selectedSeals.length >= MAX_ACTIVE_SEALS;
                            return (
                              <button
                                key={seal.id}
                                type="button"
                                aria-pressed={active}
                                disabled={maxed}
                                onClick={() => toggleSeal(seal.id)}
                                className={active ? 'rpg-gold-frame' : 'rpg-frame'}
                                style={{
                                  padding: '8px 10px',
                                  textAlign: 'left',
                                  cursor: maxed ? 'not-allowed' : 'pointer',
                                  opacity: maxed ? 0.45 : 1,
                                  borderColor: active ? seal.accentColor : undefined,
                                  background: active
                                    ? `linear-gradient(180deg, rgba(127, 29, 29, 0.36) 0%, rgba(16, 13, 11, 0.96) 100%)`
                                    : 'rgba(15, 13, 11, 0.92)',
                                  display: 'flex',
                                  flexDirection: 'column',
                                  gap: '3px',
                                }}
                              >
                                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '6px' }}>
                                  <span style={{ fontFamily: 'var(--font-title)', fontSize: '11.5px', fontWeight: 700, color: active ? '#e6c16c' : seal.accentColor }}>
                                    {active ? '✓ ' : ''}{seal.name.toUpperCase()}
                                  </span>
                                  <span style={{ fontSize: '9.5px', fontWeight: 700, color: '#d4a857', whiteSpace: 'nowrap' }}>
                                    +{Math.round(seal.goldBonus * 100)}% GP
                                  </span>
                                </div>
                                <div style={{ fontSize: '11px', color: '#fecaca', lineHeight: 1.24 }}>
                                  <strong>Curse:</strong> {seal.penalty}
                                </div>
                                <div style={{ fontSize: '10.5px', color: '#d4c6ae', lineHeight: 1.22 }}>
                                  {seal.twist}
                                </div>
                              </button>
                            );
                          })}
                        </div>
                      </div>

                      <button
                        type="button"
                        onClick={() => handleLaunch(selectedFloor)}
                        className="rpg-btn-crimson rpg-cta"
                        style={{
                          padding: '13px',
                          fontFamily: 'var(--font-title)',
                          fontSize: '12px',
                          fontWeight: 700,
                          letterSpacing: '1px',
                        }}
                      >
                        DESCEND INTO FLOOR -{selectedFloor}: {targetFloorDef.name.toUpperCase()}
                        {selectedIsTerrorized ? ' • ☠ TERRORIZED' : ''}
                        {selectedSeals.length > 0
                          ? ` • ${selectedSeals.length} CURSED SEAL${selectedSeals.length > 1 ? 'S' : ''} →`
                          : ' →'}
                      </button>
                    </>
                  )}

                  {stairsTab === 'pinnacles' && (
                    <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
                      <div className="rpg-well" style={{ padding: '10px 14px', display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '8px', borderColor: '#fbbf24' }}>
                        <div>
                          <div style={{ fontFamily: 'var(--font-title)', fontSize: '13.5px', fontWeight: 700, color: '#fef08a' }}>
                            ABYSSAL SEAL KEYS HELD: {depot.abyssalKeys ?? 0}
                          </div>
                          <div style={{ fontFamily: 'var(--font-log)', fontSize: '14px', color: '#d4c6ae', marginTop: '2px' }}>
                            Earn Keys from Floor -4 Overlord (100%), Endless Depth -5+ Bosses (100%), Greed Altar (100%), and Terrorized Bosses (45%).
                          </div>
                        </div>
                        <span style={{ fontSize: '10px', fontWeight: 700, color: '#fca5a5', border: '1px solid #ef4444', padding: '3px 8px' }}>
                          HARDCORE PINNACLE STAKES APPLY
                        </span>
                      </div>

                      <div className="rpg-grid-2" style={{ gap: '12px' }}>
                        {PINNACLE_PORTAL_LIST.map((portal) => {
                          const keysHeld = depot.abyssalKeys ?? 0;
                          const canAfford = keysHeld >= portal.keyCost;
                          const clears = depot.pinnacleClears?.[portal.id] ?? 0;
                          return (
                            <div
                              key={portal.id}
                              className="rpg-gold-frame"
                              style={{
                                padding: '14px',
                                display: 'flex',
                                flexDirection: 'column',
                                gap: '8px',
                                borderColor: portal.accentColor,
                                background:
                                  'radial-gradient(ellipse at 50% 0%, rgba(127, 29, 29, 0.28) 0%, rgba(15, 11, 12, 0.98) 70%)',
                              }}
                            >
                              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '8px' }}>
                                <span style={{ fontFamily: 'var(--font-title)', fontSize: '15px', fontWeight: 700, color: '#fef08a' }}>
                                  {portal.name.toUpperCase()}
                                </span>
                                <span style={{ fontSize: '10px', fontWeight: 700, padding: '2px 7px', border: `1px solid ${portal.accentColor}`, color: portal.accentColor }}>
                                  {portal.keyCost} KEY{portal.keyCost > 1 ? 'S' : ''}
                                </span>
                              </div>
                              <div style={{ fontSize: '10.5px', fontWeight: 700, color: '#fbbf24' }}>
                                {portal.subtitle}
                              </div>
                              <div style={{ fontFamily: 'var(--font-log)', fontSize: '14.5px', color: '#e2dce9', lineHeight: 1.32, flex: 1 }}>
                                {portal.description}
                              </div>
                              <div className="rpg-well" style={{ padding: '7px 9px', fontSize: '11px', color: '#86efac' }}>
                                <strong>Rewards:</strong> {portal.rewardSummary}
                                {clears > 0 && (
                                  <div style={{ color: '#fef08a', marginTop: '2px' }}>
                                    ✓ Conquered {clears}×
                                  </div>
                                )}
                              </div>
                              <button
                                type="button"
                                disabled={!canAfford}
                                onClick={() => handleLaunch(5, { pinnacleMode: portal.id })}
                                className={canAfford ? 'rpg-btn-crimson rpg-cta' : 'rpg-btn-iron'}
                                style={{
                                  padding: '10px',
                                  fontFamily: 'var(--font-title)',
                                  fontSize: '11.5px',
                                  fontWeight: 700,
                                  opacity: canAfford ? 1 : 0.48,
                                  cursor: canAfford ? 'pointer' : 'not-allowed',
                                }}
                              >
                                {canAfford
                                  ? `ENTER ${portal.name.toUpperCase()} (${portal.keyCost} KEY${portal.keyCost > 1 ? 'S' : ''}) →`
                                  : `NEED ${portal.keyCost} KEY${portal.keyCost > 1 ? 'S' : ''} (HAVE ${keysHeld})`}
                              </button>
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  )}

                  {stairsTab === 'atlas' && (
                    <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
                      {/* Atlas Header & Respec Bar */}
                      <div
                        className="rpg-well"
                        style={{
                          padding: '9px 12px',
                          display: 'flex',
                          justifyContent: 'space-between',
                          alignItems: 'center',
                          flexWrap: 'wrap',
                          gap: '8px',
                          borderColor: availableAtlasPts > 0 ? '#facc15' : '#574a3a',
                        }}
                      >
                        <div>
                          <div style={{ fontFamily: 'var(--font-title)', fontSize: '13px', fontWeight: 700, color: '#fef08a' }}>
                            ACCOUNT-WIDE ABYSSAL ATLAS • {availableAtlasPts} UNSPENT ({spentAtlasPts}/{earnedAtlasPts} EARNED • MAX {MAX_ATLAS_POINTS})
                          </div>
                          <div style={{ fontFamily: 'var(--font-log)', fontSize: '13.5px', color: '#d4c6ae', marginTop: '1px' }}>
                            Earn +1 Atlas Point per unique Floor, Endless Depth, or Pinnacle Portal conquered. Active across all normal expeditions (disabled in Daily Gauntlet).
                          </div>
                        </div>
                        <button
                          type="button"
                          disabled={spentAtlasPts === 0 || depot.gold < ATLAS_RESPEC_GOLD_COST}
                          onClick={() => {
                            const res = respecAtlasTree(depot);
                            if (res.ok) {
                              onUpdateDepot(res.nextDepot);
                              setDrawerNotice(`Abyssal Atlas reset for ${ATLAS_RESPEC_GOLD_COST} gp — all ${earnedAtlasPts} points refunded!`);
                            } else if (res.reason) {
                              setDrawerNotice(res.reason);
                            }
                          }}
                          className="rpg-btn-iron"
                          style={{
                            padding: '6px 12px',
                            fontFamily: 'var(--font-title)',
                            fontSize: '10.5px',
                            fontWeight: 700,
                            borderColor: spentAtlasPts > 0 && depot.gold >= ATLAS_RESPEC_GOLD_COST ? '#f59e0b' : undefined,
                            opacity: spentAtlasPts > 0 && depot.gold >= ATLAS_RESPEC_GOLD_COST ? 1 : 0.48,
                            cursor: spentAtlasPts > 0 && depot.gold >= ATLAS_RESPEC_GOLD_COST ? 'pointer' : 'not-allowed',
                          }}
                        >
                          RESPEC ALL ({ATLAS_RESPEC_GOLD_COST} gp)
                        </button>
                      </div>

                      {/* 3 Specialization Branches (18 Nodes Total) */}
                      <div
                        style={{
                          display: 'grid',
                          gridTemplateColumns: 'repeat(3, minmax(0, 1fr))',
                          gap: '10px',
                        }}
                      >
                        {ATLAS_BRANCHES.map((branch) => {
                          const nodes = getAtlasBranchNodes(branch.id);
                          const branchAllocatedCount = nodes.filter((n) => (depot.atlasNodes ?? []).includes(n.id)).length;
                          return (
                            <div
                              key={branch.id}
                              className="rpg-gold-frame"
                              style={{
                                padding: '9px',
                                borderColor: branchAllocatedCount > 0 ? branch.accentColor : '#4b3f35',
                                background: 'linear-gradient(180deg, rgba(22,17,15,0.96), rgba(11,9,9,0.98))',
                                display: 'flex',
                                flexDirection: 'column',
                                gap: '5px',
                              }}
                            >
                              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', gap: '4px' }}>
                                <span style={{ fontFamily: 'var(--font-title)', fontSize: '12px', fontWeight: 700, color: branch.accentColor }}>
                                  {branch.name.toUpperCase()}
                                </span>
                                <span style={{ fontSize: '10px', fontWeight: 700, color: '#cbd5e1' }}>
                                  {branchAllocatedCount}/6
                                </span>
                              </div>
                              <div style={{ fontSize: '10px', color: '#a89f91', marginBottom: '2px' }}>
                                {branch.subtitle}
                              </div>

                              {nodes.map((node) => {
                                const allocated = (depot.atlasNodes ?? []).includes(node.id);
                                const prereqMet = !node.requires || (depot.atlasNodes ?? []).includes(node.requires);
                                const canAlloc = !allocated && prereqMet && availableAtlasPts > 0;
                                return (
                                  <button
                                    key={node.id}
                                    type="button"
                                    disabled={!canAlloc}
                                    title={node.description}
                                    onClick={() => {
                                      const res = allocateAtlasNode(depot, node.id);
                                      if (res.ok) {
                                        onUpdateDepot(res.nextDepot);
                                        setDrawerNotice(`Allocated ${node.name}: ${node.shortEffect}`);
                                      } else if (res.reason) {
                                        setDrawerNotice(res.reason);
                                      }
                                    }}
                                    style={{
                                      textAlign: 'left',
                                      padding: node.isKeystone ? '7px 8px' : '5px 7px',
                                      borderRadius: '3px',
                                      border: allocated
                                        ? `1.5px solid ${branch.accentColor}`
                                        : canAlloc
                                          ? '1.5px solid #facc15'
                                          : node.isKeystone
                                            ? '1px solid #785a28'
                                            : '1px solid #322a24',
                                      background: allocated
                                        ? 'linear-gradient(90deg, rgba(64,45,16,0.72), rgba(28,20,16,0.92))'
                                        : canAlloc
                                          ? 'rgba(42,33,19,0.78)'
                                          : 'rgba(16,13,12,0.78)',
                                      opacity: allocated || canAlloc ? 1 : 0.56,
                                      cursor: canAlloc ? 'pointer' : 'default',
                                      display: 'flex',
                                      flexDirection: 'column',
                                      gap: '2px',
                                    }}
                                  >
                                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '4px' }}>
                                      <span
                                        style={{
                                          fontFamily: 'var(--font-title)',
                                          fontSize: node.isKeystone ? '11px' : '10.5px',
                                          fontWeight: 700,
                                          color: allocated
                                            ? '#fef08a'
                                            : node.isKeystone
                                              ? '#fbbf24'
                                              : canAlloc
                                                ? '#f8fafc'
                                                : '#b6aba0',
                                        }}
                                      >
                                        {node.isKeystone ? `★ ${node.name}` : `T${node.tier}. ${node.name}`}
                                      </span>
                                      <span
                                        style={{
                                          fontSize: '9px',
                                          fontWeight: 700,
                                          color: allocated ? '#86efac' : canAlloc ? '#fde047' : '#78716c',
                                        }}
                                      >
                                        {allocated ? '✓ ACTIVE' : canAlloc ? '+ ALLOCATE' : 'LOCKED'}
                                      </span>
                                    </div>
                                    <div style={{ fontSize: '10px', color: allocated ? '#e5e7eb' : '#a8a29e', lineHeight: 1.22 }}>
                                      {node.shortEffect}
                                    </div>
                                  </button>
                                );
                              })}
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  )}
                </div>
              );
            })()}

            {/* BESTIARY & RELIC CODEX DRAWER */}
            {activeDrawer === 'bestiary' && (
              <BestiaryDrawer
                depot={depot}
                onUpdateProfile={updateProfile}
                onTabChange={(t) => setBestiaryTab(t)}
                onInspectItem={(rid) => {
                  if (!rid) {
                    setInspected(null);
                    return;
                  }
                  const def = getItemDef(rid);
                  if (def) {
                    setInspected({ kind: 'item', def, hint: 'Permanent Relic Codex Discovery' });
                  }
                }}
              />
            )}

            {activeDrawer === 'gauntlet' && (
              <GauntletDrawer
                depot={depot}
                heroName={activeHeroName}
                onStartGauntlet={onStartGauntlet}
                onInspectItem={(def, hint) => setInspected({ kind: 'item', def, hint })}
                onUpdateDepot={onUpdateDepot}
                onHuntBountyFloor={(floorNum) => {
                  setSelectedFloor(Math.min(depot.unlockedMaxFloor, Math.max(1, floorNum)));
                  setActiveDrawer('stairs');
                }}
              />
            )}

            {activeDrawer === 'forge' && (
              <ForgeDrawer
                depot={depot}
                availableStash={displayedStash}
                stagedGearUids={stagedGearUids}
                onUpdateDepot={onUpdateDepot}
                onInspectItem={(def, hint, instance) => setInspected({ kind: 'item', def, hint, instance })}
              />
            )}
            </div>

            {/* Sticky Tap-to-Inspect Footer Bar (always visible below scroll area — zero hover/RMB dependency!) */}
            {(activeDrawer === 'vault' ||
              activeDrawer === 'merchant' ||
              activeDrawer === 'vocation' ||
              activeDrawer === 'forge' ||
              activeDrawer === 'gauntlet' ||
              (activeDrawer === 'bestiary' && bestiaryTab === 'codex')) && (
            <div
              className="rpg-well"
              style={{
                padding: '8px 14px',
                minHeight: '54px',
                display: 'flex',
                alignItems: 'center',
                gap: '12px',
                borderTop: '1px solid #8a7352',
                borderLeft: 'none',
                borderRight: 'none',
                borderBottom: 'none',
                background: 'rgba(13, 10, 9, 0.98)',
                flexShrink: 0,
              }}
            >
              {inspected?.kind === 'item' ? (
                <>
                  <div
                    className="rpg-slot"
                    style={{
                      width: '38px',
                      height: '38px',
                      display: 'grid',
                      placeItems: 'center',
                      borderColor: RARITY_BORDER[inspected.def.rarity],
                      flexShrink: 0,
                    }}
                  >
                    <img src={getItemIconUrl(inspected.def.id)} alt={inspected.def.name} style={{ width: '32px', height: '32px', objectFit: 'contain' }} />
                  </div>
                  <div style={{ minWidth: 0, flex: 1 }}>
                    <div style={{ fontSize: '10.5px', color: inspected.def.colorHex, display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
                      <strong>{inspected.def.name}</strong>
                      <span style={{ fontSize: '9px', color: '#b5acc2' }}>[{inspected.def.rarity.toUpperCase()}]</span>
                      {inspected.def.category === 'equipment' && (
                        <span
                          style={{
                            fontSize: '8.5px',
                            fontWeight: 700,
                            padding: '0 5px',
                            border: `1px solid ${canVocationEquip(vocationId, inspected.def.id, stagedEquipment).ok ? '#c89b3c' : '#ef4444'}`,
                            color: canVocationEquip(vocationId, inspected.def.id, stagedEquipment).ok ? '#f3d078' : '#fca5a5',
                            background: canVocationEquip(vocationId, inspected.def.id, stagedEquipment).ok
                              ? 'rgba(120, 82, 24, 0.25)'
                              : 'rgba(127, 29, 29, 0.4)',
                          }}
                        >
                          {formatVocationReqLabel(inspected.def)}
                        </span>
                      )}
                      {inspected.def.isClassUnique && (
                        <span style={{ fontSize: '8.5px', fontWeight: 700, padding: '0 5px', border: '1px solid #fbbf24', color: '#fef08a', background: 'rgba(146, 64, 14, 0.45)' }}>
                          CLASS UNIQUE
                        </span>
                      )}
                      {formatItemStats(inspected.def) && (
                        <span style={{ fontSize: '9.5px', color: '#4ade80' }}>{formatItemStats(inspected.def)}</span>
                      )}
                      {(() => {
                        const rset = getItemRelicSet(inspected.def.id);
                        return rset ? (
                          <span style={{ fontSize: '9px', color: rset.accentColor, border: `1px solid ${rset.accentColor}`, padding: '0 5px' }}>
                            SET: {rset.name.toUpperCase()} (2pc: {rset.bonus2pcLabel})
                          </span>
                        ) : null;
                      })()}
                    </div>
                    <div style={{ fontFamily: 'var(--font-lore)', fontSize: '14px', color: '#e2dce9', marginTop: '1px' }}>
                      {inspected.instance && (
                        <div style={{ display: 'flex', flexWrap: 'wrap', gap: '6px', marginBottom: '2px', fontFamily: 'var(--font-ui)', fontSize: '10px' }}>
                          <span style={{ color: '#b5acc2' }}>iLvl {inspected.instance.itemLevel}</span>
                          {inspected.instance.corruptedImplicit && (
                            <span style={{ color: '#fef08a', background: 'rgba(127,29,29,0.65)', border: '1px solid #ef4444', padding: '0 5px', fontWeight: 700 }}>
                              ☠ {formatCorruptedImplicit(inspected.instance.corruptedImplicit)}
                            </span>
                          )}
                          {inspected.instance.affixes.map((r) => (
                            <span
                              key={r.affixId}
                              style={{
                                color: r.isSuperTier ? '#fef08a' : r.tier >= 4 ? '#93c5fd' : '#86efac',
                                fontWeight: r.isSuperTier ? 700 : 600,
                              }}
                            >
                              ✦ {formatAffixRoll(r)}
                            </span>
                          ))}
                        </div>
                      )}
                      {inspected.def.uniqueSummary ? (
                        <>
                          <span style={{ color: '#fde68a' }}>{inspected.def.uniqueSummary}</span>{' '}
                          <span style={{ color: '#fca5a5' }}>{inspected.def.uniqueTradeoff}</span>{' '}
                          <span style={{ color: '#b5acc2' }}>({inspected.hint})</span>
                        </>
                      ) : (
                        <>
                          {inspected.def.description}{' '}
                          <span style={{ color: '#f0c75e' }}>({inspected.hint})</span>
                        </>
                      )}
                    </div>
                  </div>
                  {activeDrawer === 'vault' &&
                    (inspected.instance
                      ? displayedGear.some((g) => g.uid === inspected.instance!.uid)
                      : (displayedStash.find((s) => s.itemId === inspected.def.id)?.count ?? 0) > 0) && (
                      <div style={{ display: 'flex', gap: '6px', flexShrink: 0, flexWrap: 'wrap' }}>
                        {inspected.instance && (
                          <button
                            type="button"
                            onClick={() => {
                              const nextDepot = toggleGearFavorite(depot, inspected.instance!.uid);
                              onUpdateDepot(nextDepot);
                              const updatedInst = nextDepot.gearStash.find((g) => g.uid === inspected.instance!.uid);
                              if (updatedInst) setInspected({ ...inspected, instance: updatedInst });
                            }}
                            className="rpg-btn-iron"
                            style={{ padding: '6px 9px', fontSize: '10px', fontWeight: 700, color: inspected.instance.favorite ? '#facc15' : '#b5acc2' }}
                            title="Star-lock this item against Bulk Salvage & Quick-Sell"
                          >
                            {inspected.instance.favorite ? '★ STARRED' : '☆ STAR'}
                          </button>
                        )}
                        {(() => {
                          const canStage =
                            inspected.def.category !== 'equipment' ||
                            canVocationEquip(vocationId, inspected.def.id, stagedEquipment).ok;
                          return (
                            <button
                              type="button"
                              disabled={!canStage}
                              onClick={() => stageFromVault(inspected.def.id, inspected.instance)}
                              className={canStage ? 'rpg-btn-brass' : 'rpg-btn-iron'}
                              style={{
                                padding: '6px 10px',
                                fontSize: '10px',
                                fontWeight: 700,
                                whiteSpace: 'nowrap',
                                opacity: canStage ? 1 : 0.55,
                                cursor: canStage ? 'pointer' : 'not-allowed',
                              }}
                            >
                              {inspected.def.category === 'equipment'
                                ? canStage
                                  ? 'EQUIP & RISK'
                                  : 'WRONG CLASS'
                                : 'PACK 1'}
                            </button>
                          );
                        })()}
                        {inspected.instance && !inspected.instance.favorite && (
                          <button
                            type="button"
                            onClick={() => {
                              const res = salvageGearInstance(depot, inspected.instance!.uid);
                              if (res.ok) {
                                onUpdateDepot(res.nextDepot);
                                setDrawerNotice(`Salvaged ${inspected.def.name} → +${res.dustGained} Abyssal Dust.`);
                                setInspected(null);
                              }
                            }}
                            className="rpg-btn-iron"
                            style={{ padding: '6px 9px', fontSize: '10px', fontWeight: 700, color: '#c4a1db', whiteSpace: 'nowrap' }}
                          >
                            SALVAGE
                          </button>
                        )}
                        {inspected.def.sellValue > 0 && !inspected.instance?.favorite && (
                          <button
                            type="button"
                            onClick={() => sellFromVault(inspected.def.id, inspected.instance)}
                            className="rpg-btn-iron"
                            style={{
                              padding: '6px 10px',
                              fontSize: '10px',
                              fontWeight: 700,
                              color: '#facc15',
                              borderColor: '#c89b3c',
                              whiteSpace: 'nowrap',
                            }}
                          >
                            SELL (+{inspected.def.sellValue + (inspected.instance ? inspected.instance.affixes.length * 10 : 0)} gp)
                          </button>
                        )}
                      </div>
                    )}
                </>
              ) : inspected?.kind === 'spell' ? (
                <>
                  <div className="rpg-slot" style={{ width: '38px', height: '38px', display: 'grid', placeItems: 'center', borderColor: inspected.spell.colorHex, flexShrink: 0 }}>
                    <img src={getActionIconUrl(inspected.spell.id)} alt={inspected.spell.name} style={{ width: '30px', height: '30px', objectFit: 'contain' }} />
                  </div>
                  <div>
                    <div style={{ fontSize: '10.5px', color: inspected.spell.glowHex, display: 'flex', alignItems: 'center', gap: '8px' }}>
                      <strong>{inspected.spell.name}</strong>
                      <span style={{ fontSize: '9.5px', color: '#93c5fd' }}>{inspected.spell.manaCost} MP</span>
                      <span style={{ fontSize: '9.5px', color: '#b5acc2' }}>CD {inspected.spell.cooldown.toFixed(1)}s</span>
                    </div>
                    <div style={{ fontFamily: 'var(--font-lore)', fontSize: '14px', color: '#e2dce9', marginTop: '1px' }}>
                      {inspected.spell.description}
                    </div>
                  </div>
                </>
              ) : (
                <div style={{ fontFamily: 'var(--font-lore)', fontSize: '14px', color: '#a89982' }}>
                  Tap or hover any relic, potion, rune, or spell icon to inspect stats and take action.
                </div>
              )}
            </div>
            )}
          </div>
        </div>
      )}

      {/* CLICK-A-HERO SANCTUARY INSPECT SHEET */}
      {inspectedPeer && (
        <div
          onClick={(e) => {
            if (e.target === e.currentTarget) setInspectedPeer(null);
          }}
          style={{
            position: 'fixed',
            inset: 0,
            zIndex: 35,
            background: 'rgba(6, 4, 8, 0.56)',
            display: 'grid',
            placeItems: 'center',
            padding: '16px',
          }}
        >
          <div
            className="rpg-baroque-console"
            style={{ width: '360px', maxWidth: '94vw', padding: '16px', position: 'relative' }}
          >
            <BaroqueCorners size={12} />
            <div style={{ display: 'flex', alignItems: 'center', gap: '12px', marginBottom: '12px' }}>
              <div
                className="rpg-slot"
                style={{ width: '56px', height: '56px', display: 'grid', placeItems: 'center', borderColor: '#c89b3c', flexShrink: 0 }}
              >
                <img
                  src={`assets/sprites/${inspectedPeer.vocationId}.png`}
                  alt={inspectedPeer.name}
                  style={{ width: '48px', height: '48px', objectFit: 'contain' }}
                />
              </div>
              <div style={{ minWidth: 0, flex: 1 }}>
                <div style={{ fontFamily: 'var(--font-title)', fontSize: '17px', color: '#fef08a', fontWeight: 700, display: 'flex', alignItems: 'center', gap: '6px' }}>
                  <span>{inspectedPeer.name}</span>
                  {inspectedPeer.hasGauntletCrown && <CrownIcon size={13} color="#facc15" />}
                </div>
                {inspectedPeer.title && (
                  <div style={{ fontSize: '10.5px', color: '#d4a857' }}>&lt;{inspectedPeer.title}&gt;</div>
                )}
                <div style={{ fontSize: '11px', color: '#c4bcd0', marginTop: '2px' }}>
                  Lv.{inspectedPeer.level ?? 1} {VOCATIONS[inspectedPeer.vocationId].name}
                  {inspectedPeer.isPromoted ? ' • Promoted' : ''}
                  {inspectedPeer.isRemotePlayer ? ' • Live Player' : ' • Ashgate Pilgrim'}
                </div>
              </div>
            </div>

            <div className="rpg-grid-3" style={{ gap: '6px', marginBottom: '10px', textAlign: 'center' }}>
              <div className="rpg-well" style={{ padding: '6px' }}>
                <div style={{ fontSize: '8.5px', color: '#a89982' }}>BEST FLOOR</div>
                <div style={{ fontFamily: 'var(--font-title)', fontSize: '14px', color: '#fef08a' }}>
                  -{inspectedPeer.bestFloor ?? 1}
                </div>
              </div>
              <div className="rpg-well" style={{ padding: '6px' }}>
                <div style={{ fontSize: '8.5px', color: '#a89982' }}>KARMA</div>
                <div style={{ fontFamily: 'var(--font-title)', fontSize: '14px', color: '#86efac' }}>
                  {inspectedPeer.karma ?? 0}
                </div>
              </div>
              <div className="rpg-well" style={{ padding: '6px' }}>
                <div style={{ fontSize: '8.5px', color: '#a89982' }}>CLOAK</div>
                <div style={{ fontFamily: 'var(--font-title)', fontSize: '12px', color: '#e6d7bd', textTransform: 'uppercase' }}>
                  {inspectedPeer.cloakAccent ?? 'crimson'}
                </div>
              </div>
            </div>

            {(inspectedPeer.weaponId || inspectedPeer.armorId) && (
              <div className="rpg-well" style={{ padding: '8px 10px', marginBottom: '10px', fontSize: '11px', color: '#d4c6ae' }}>
                <div style={{ fontSize: '9px', color: '#a89982', marginBottom: '4px' }}>STAGED EQUIPMENT</div>
                {inspectedPeer.weaponId && getItemDef(inspectedPeer.weaponId) && (
                  <div>Weapon: <strong style={{ color: getItemDef(inspectedPeer.weaponId)!.colorHex }}>{getItemDef(inspectedPeer.weaponId)!.name}</strong></div>
                )}
                {inspectedPeer.armorId && getItemDef(inspectedPeer.armorId) && (
                  <div>Armor: <strong style={{ color: getItemDef(inspectedPeer.armorId)!.colorHex }}>{getItemDef(inspectedPeer.armorId)!.name}</strong></div>
                )}
              </div>
            )}

            <div style={{ display: 'flex', justifyContent: 'space-between', gap: '8px' }}>
              {inspectedPeer.isRemotePlayer && (
                <button
                  type="button"
                  onClick={() => {
                    const lower = inspectedPeer.name.toLowerCase();
                    const currentlyMuted = (depot.mutedPlayers ?? []).includes(lower);
                    const nextMuted = currentlyMuted
                      ? (depot.mutedPlayers ?? []).filter((m) => m !== lower)
                      : [...(depot.mutedPlayers ?? []), lower];
                    const nextDepot: DepotState = { ...depot, mutedPlayers: nextMuted };
                    saveDepot(nextDepot);
                    onUpdateDepot(nextDepot);
                    transportRef.current?.setMutedPlayers?.(nextMuted);
                    setInspectedPeer(null);
                  }}
                  className="rpg-btn-iron"
                  style={{ padding: '7px 12px', fontSize: '10px', color: '#fca5a5' }}
                >
                  {(depot.mutedPlayers ?? []).includes(inspectedPeer.name.toLowerCase()) ? 'UNMUTE CHAT' : 'MUTE CHAT'}
                </button>
              )}
              <button
                type="button"
                onClick={() => setInspectedPeer(null)}
                className="rpg-btn-brass"
                style={{ marginLeft: 'auto', padding: '7px 16px', fontSize: '10.5px', fontWeight: 700 }}
              >
                CLOSE
              </button>
            </div>
          </div>
        </div>
      )}

      {/* HERO RECOVERY RUNE (PORTABLE EXPORT / RESTORE BACKUP MODAL) */}
      {showRecoveryModal && (
        <div
          onClick={(e) => {
            if (e.target === e.currentTarget) setShowRecoveryModal(false);
          }}
          style={{
            position: 'fixed',
            inset: 0,
            zIndex: 36,
            background: 'rgba(6, 4, 8, 0.76)',
            display: 'grid',
            placeItems: 'center',
            padding: '16px',
          }}
        >
          <div className="rpg-baroque-console" style={{ width: '540px', maxWidth: '94vw', padding: '18px', position: 'relative' }}>
            <BaroqueCorners size={14} />
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '10px' }}>
              <h3 style={{ fontFamily: 'var(--font-title)', fontSize: '18px', color: '#fef08a', margin: 0 }}>
                HERO RECOVERY RUNE (PORTABLE BACKUP)
              </h3>
              <button
                type="button"
                onClick={() => setShowRecoveryModal(false)}
                className="rpg-btn-iron"
                style={{ padding: '4px 10px', fontSize: '10px' }}
              >
                ✕
              </button>
            </div>
            <div style={{ fontFamily: 'var(--font-lore)', fontSize: '14.5px', color: '#d4c6ae', marginBottom: '12px', lineHeight: 1.35 }}>
              Copy your checksummed Recovery Rune to safeguard your claimed Hero Name tokens, Iron Vault relics, Forge Embers, and Consecration Karma across browsers or cleared storage.
            </div>
            <div style={{ display: 'flex', gap: '8px', marginBottom: '12px' }}>
              <button
                type="button"
                onClick={async () => {
                  const code = encodeRecoveryRune(depot);
                  setRecoveryInput(code);
                  try {
                    await navigator.clipboard.writeText(code);
                    setRecoveryFeedback('Copied checksummed Hero Recovery Rune to clipboard!');
                  } catch {
                    setRecoveryFeedback('Generated Recovery Rune below — select all and copy it safely.');
                  }
                }}
                className="rpg-btn-brass"
                style={{ flex: 1, padding: '8px 12px', fontSize: '10.5px', fontWeight: 700 }}
              >
                COPY MY RECOVERY RUNE
              </button>
              <button
                type="button"
                onClick={() => {
                  const res = decodeRecoveryRune(recoveryInput);
                  if (!res.ok) {
                    setRecoveryFeedback(`Restore failed: ${res.reason}`);
                    return;
                  }
                  saveDepot(res.depot);
                  onUpdateDepot(res.depot);
                  setRecoveryFeedback('Recovery Rune verified & restored! All heroes and Vault items loaded.');
                }}
                className="rpg-btn-iron"
                style={{ flex: 1, padding: '8px 12px', fontSize: '10.5px', fontWeight: 700, color: '#86efac', borderColor: '#4ade80' }}
              >
                RESTORE FROM RUNE
              </button>
            </div>
            <textarea
              value={recoveryInput}
              onChange={(e) => setRecoveryInput(e.target.value)}
              rows={4}
              placeholder="Paste an ASHGATE-RUNE-V2:... string here to restore, or click COPY MY RECOVERY RUNE above..."
              style={{
                width: '100%',
                boxSizing: 'border-box',
                background: '#0c0a09',
                border: '1px solid #7c5e32',
                color: '#f0d794',
                fontFamily: 'monospace',
                fontSize: '11px',
                padding: '8px',
                resize: 'vertical',
              }}
            />
            {recoveryFeedback && (
              <div style={{ marginTop: '8px', fontSize: '11.5px', color: recoveryFeedback.startsWith('Restore failed') ? '#fca5a5' : '#86efac', fontWeight: 600 }}>
                {recoveryFeedback}
              </div>
            )}
          </div>
        </div>
      )}

      {showOracleModal && (
        <VocationAwakeningModal
          heroName={activeHeroName}
          level={activeHeroLevel}
          onCancel={() => setShowOracleModal(false)}
          onChoose={(chosen) => {
            const cid = activeChar?.id ?? depot.activeCharacterId;
            const next = cid ? applyCharacterVocationChoice(depot, cid, chosen) : depot;
            onUpdateDepot(next);
            setVocationId(chosen);
            rendererRef.current?.setPlayerVocation(chosen);
            setShowOracleModal(false);
            transportRef.current?.broadcastAnnouncement(
              `${activeHeroName} swore the Level 8 Oath of Ashgate and awakened as a ${VOCATIONS[chosen].name}!`,
            );
            void reportVerifiedHeraldMilestone({
              heroName: activeHeroName,
              nameToken: activeChar?.nameToken,
              kind: 'awakening',
              detail: VOCATIONS[chosen].name,
            });
          }}
        />
      )}
    </div>
  );
}
