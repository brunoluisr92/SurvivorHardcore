import { useCallback, useEffect, useRef, useState } from 'react';
import { DarkMedievalMusicEngine, type MusicTheme } from './audio/music';
import { RetroSfxEngine } from './audio/sfx';
import type { GearInstance } from './data/affixes';
import { buildPinnacleFloorDef } from './data/endgame';
import { getFloorDef } from './data/floors';
import type { ActiveImbuement, ImbuementSlot } from './data/forge';
import {
  getDailyGauntletSpec,
  getGauntletTierForScore,
  type GauntletLeaderboardEntry,
  type HauntedGhostTrail,
} from './data/gauntlet';
import type { FallenHeroGrave } from './data/graves';
import type { MasteryTierLevel } from './data/masteries';
import type { AbyssalSealId, BlessingId, EquipmentSlot, PinnacleMode, VocationId } from './data/types';
import { InputManager } from './input/inputManager';
import { GameRenderer } from './render/gameRenderer';
import { reportVerifiedHeraldMilestone, reportWeeklyOathProgress } from './sanctuary/bountyService';
import { submitDailyGauntletRun } from './sanctuary/gauntletService';
import { fetchOnlineGraves, notifyGraveConsecrated, publishOnlineGrave } from './sanctuary/graveService';
import { computePlayerStats } from './sim/combat';
import { FIXED_DT, GameSimulation } from './sim/engine';
import type { InventoryStack, RunPhase } from './sim/types';
import {
  applyCharacterVocationChoice,
  bankRunLootToDepot,
  consumeCharacterRerollToken,
  createNewCharacterProfile,
  getActiveCharacter,
  loadDepot,
  recordDailyGauntletResult,
  saveDepot,
  selectActiveCharacter,
  type DepotState,
  type UserSettings,
} from './storage/persistence';
import { CharacterCreateScreen } from './ui/CharacterCreateScreen';
import { HudOverlay } from './ui/HudOverlay';
import { buildHudSnapshot, type HudSnapshot, type ServerLogLine } from './ui/hudSnapshot';
import { LandingScreen } from './ui/LandingScreen';
import {
  LevelUpModal,
  PauseModal,
  PinnacleRewardModal,
  RunEndModal,
  ShrineModal,
  TombstoneChoiceModal,
  VocationAwakeningModal,
} from './ui/Modals';
import { SanctuaryScreen } from './ui/SanctuaryScreen';
import { useTouchControls } from './ui/useTouchControls';

interface ActiveRunConfig {
  characterId?: string;
  heroName: string;
  vocationId: VocationId;
  startingLevel: number;
  startingXp: number;
  startingSkills?: {
    meleeSkill: number;
    distanceSkill: number;
    shieldingSkill: number;
    magicLevel: number;
  };
  carriedEquipment: Partial<Record<EquipmentSlot, string>>;
  carriedGearInstances?: Partial<Record<EquipmentSlot, GearInstance>>;
  carriedBackpack: InventoryStack[];
  floorNumber: number;
  seed?: number;
  isPromoted: boolean;
  activeBlessings: BlessingId[];
  activeSeals: AbyssalSealId[];
  terrorized?: boolean;
  pinnacleMode?: PinnacleMode;
  activeImbuements?: Partial<Record<ImbuementSlot, ActiveImbuement>>;
  masteries?: Partial<Record<MasteryTierLevel, string>>;
  rerollTokens?: number;
  gauntletMeta?: {
    dateKey: string;
    seedCode: string;
    title: string;
    isOfficial: boolean;
    startingFloor: number;
  };
  hauntedGhosts?: HauntedGhostTrail[];
  runId: number;
}

export function App() {
  const [depot, setDepot] = useState<DepotState>(() => loadDepot());
  const [screen, setScreen] = useState<'landing' | 'characters' | 'depot'>('landing');
  const [templeInitialDrawer, setTempleInitialDrawer] = useState<'gauntlet' | null>(null);
  const [activeRun, setActiveRun] = useState<ActiveRunConfig | null>(null);
  const [hud, setHud] = useState<HudSnapshot | null>(null);
  const [gauntletReward, setGauntletReward] = useState<{
    bountyAwarded: number;
    earnedCrown: boolean;
    rank?: number;
  } | null>(null);
  const [paused, setPaused] = useState(false);
  const [controlsOpen, setControlsOpen] = useState(false);
  const [chatOpen, setChatOpen] = useState(false);
  const [serverLog, setServerLog] = useState<ServerLogLine[]>([]);
  const [onlineGraves, setOnlineGraves] = useState<FallenHeroGrave[]>([]);
  const touchInfo = useTouchControls(depot.settings.touchControlsMode);

  useEffect(() => {
    void fetchOnlineGraves().then((graves) => {
      if (graves.length > 0) setOnlineGraves(graves);
    });
    // Handle deep-linked challenge URLs (?gauntlet=YYYY-MM-DD or ?avenge=<graveId>)
    if (typeof window !== 'undefined' && window.location.search) {
      const params = new URLSearchParams(window.location.search);
      if (params.get('gauntlet')) {
        setTempleInitialDrawer('gauntlet');
        if (depot.characters.length > 0) {
          setScreen('depot');
        }
      } else if (params.get('avenge')) {
        setTempleInitialDrawer('gauntlet');
        if (depot.characters.length > 0) {
          setScreen('depot');
        }
      }
    }
  }, []);

  const hostRef = useRef<HTMLDivElement | null>(null);
  const simRef = useRef<GameSimulation | null>(null);
  const rendererRef = useRef<GameRenderer | null>(null);
  const inputRef = useRef<InputManager>(new InputManager());
  const sfxRef = useRef<RetroSfxEngine>(new RetroSfxEngine());
  const musicRef = useRef<DarkMedievalMusicEngine>(new DarkMedievalMusicEngine());
  const pausedRef = useRef(false);
  const bankedRef = useRef(false);
  const logIdRef = useRef(1);
  const lastGauntletEntriesRef = useRef<GauntletLeaderboardEntry[]>([]);
  const settingsRef = useRef<UserSettings>(depot.settings);

  const finalizeRun = useCallback(
    (sim: GameSimulation, phaseAfter: 'dead' | 'extracted', runCfg: ActiveRunConfig) => {
      if (bankedRef.current) return;
      bankedRef.current = true;
      const activeHeroToken = getActiveCharacter(depot)?.nameToken;

      if (phaseAfter === 'extracted') {
        musicRef.current.playVictoryFanfare();
      } else {
        musicRef.current.playDeathRequiem();
      }

      if (sim.gauntletMeta) {
        const score = sim.getGauntletScore();
        const tier = getGauntletTierForScore(score);
        const ghost = sim.buildRecordedGhost(runCfg.heroName);
        const { dateKey, isOfficial } = sim.gauntletMeta;
        setDepot((prev) => {
          const { nextDepot, bountyAwarded, earnedCrown } = recordDailyGauntletResult(prev, {
            dateKey,
            isOfficial,
            score,
            tier,
            ghost,
          });
          setGauntletReward({ bountyAwarded, earnedCrown });
          return nextDepot;
        });
        if (isOfficial) {
          void submitDailyGauntletRun({
            dateKey,
            heroName: runCfg.heroName,
            nameToken: activeHeroToken,
            vocationId: sim.player.vocationId === 'adventurer' ? 'knight' : sim.player.vocationId,
            score,
            tier,
            floorReached: sim.floor.floorNumber,
            kills: sim.totalKills,
            gold: sim.player.gold,
            elapsedSeconds: Math.round(sim.elapsedTime),
            bossDefeated: sim.bossDefeated,
            extracted: phaseAfter === 'extracted',
            ghost,
          }).then((res) => {
            if (res.entries.length > 0) {
              lastGauntletEntriesRef.current = res.entries;
            }
            if (res.rank) {
              setGauntletReward((cur) =>
                cur
                  ? { ...cur, rank: res.rank }
                  : { bountyAwarded: 0, earnedCrown: res.rank === 1, rank: res.rank },
              );
            }
          });
        }
        setHud(buildHudSnapshot(sim));
        return;
      }

      const saveItems = phaseAfter === 'extracted' || sim.protectedByAoL;
      const preservationActive = sim.player.activeBlessings.includes('preservation');
      for (const remoteGrave of sim.consecratedRemoteGraves) {
        void notifyGraveConsecrated(remoteGrave.id, runCfg.heroName, activeHeroToken);
      }
      // Report collective Weekly World Oath progress & verified Boss Kill Herald announcements!
      void reportWeeklyOathProgress({
        heroName: runCfg.heroName,
        nameToken: activeHeroToken,
        killsDelta: sim.totalKills,
        bossesDelta: sim.bossDefeated ? 1 : 0,
      });
      if (sim.bossDefeated && phaseAfter === 'extracted') {
        void reportVerifiedHeraldMilestone({
          heroName: runCfg.heroName,
          nameToken: activeHeroToken,
          kind: 'boss_kill',
          detail: getFloorDef(sim.floor.floorNumber).name,
        });
      }
      setDepot((prev) => {
        const updated = bankRunLootToDepot(
          prev,
          sim.player.gold,
          sim.player.equipment,
          sim.player.backpack,
          sim.getSummary(),
          saveItems,
          {
            died: phaseAfter === 'dead',
            preservationActive,
            runBestiaryKills: sim.runBestiaryKills,
            runDiscoveredRelics: [...sim.runDiscoveredRelics],
            consecratedCount: sim.consecratedThisRun,
            bossEmbersEarned: sim.bossEmbersEarned,
            abyssalKeysEarned: sim.abyssalKeysEarned,
            pinnacleCleared: sim.pinnacleCleared,
            orbsEarned: { ...sim.orbsEarned },
            equippedInstances: { ...(sim.player.equippedInstances ?? {}) },
            gearBackpack: [...(sim.player.gearBackpack ?? [])],
            heroName: runCfg.heroName,
            characterProgress: {
              level: sim.player.level,
              xp: sim.player.xp,
              xpToNext: sim.player.xpToNext,
              vocationId: sim.player.vocationId,
              meleeSkill: sim.player.meleeSkill,
              distanceSkill: sim.player.distanceSkill,
              shieldingSkill: sim.player.shieldingSkill,
              magicLevel: sim.player.magicLevel,
            },
          },
        );
        if (phaseAfter === 'dead' && !saveItems && updated.fallenGraves[0]) {
          void publishOnlineGrave(updated.fallenGraves[0], activeHeroToken);
        }
        return updated;
      });
      setHud(buildHudSnapshot(sim));
    },
    [depot],
  );
  const finalizeRunRef = useRef(finalizeRun);
  finalizeRunRef.current = finalizeRun;

  const levelUpUnlockAtRef = useRef<number>(0);
  const prevPhaseRef = useRef<RunPhase | null>(null);

  useEffect(() => {
    pausedRef.current = paused || controlsOpen;
    const sim = simRef.current;
    const isPlaying = !paused && !controlsOpen && !chatOpen && sim?.phase === 'playing';
    inputRef.current.setInputEnabled(isPlaying);
    if (!isPlaying) {
      sim?.clearActionBuffer();
    }
  }, [paused, controlsOpen, chatOpen, hud?.phase]);

  useEffect(() => {
    const unlock = () => musicRef.current.unlock();
    window.addEventListener('pointerdown', unlock, { passive: true });
    window.addEventListener('keydown', unlock, { passive: true });
    return () => {
      window.removeEventListener('pointerdown', unlock);
      window.removeEventListener('keydown', unlock);
      musicRef.current.destroy();
    };
  }, []);

  useEffect(() => {
    settingsRef.current = depot.settings;
    sfxRef.current.muted = depot.settings.muted;
    sfxRef.current.volume = depot.settings.sfxVolume;
    musicRef.current.updateSettings(depot.settings.musicMuted, depot.settings.musicVolume);
    if (rendererRef.current) {
      rendererRef.current.enableShake = depot.settings.screenShake;
      rendererRef.current.enableHitStop = depot.settings.hitStop;
      rendererRef.current.reducedMotion = depot.settings.reducedMotion;
      rendererRef.current.enableHauntedGhosts = depot.settings.showHauntedGhosts;
      rendererRef.current.lootFilterMode = depot.settings.lootFilter ?? 'all';
    }
    if (simRef.current) {
      simRef.current.autoLockTarget = depot.settings.autoLockTarget;
    }
    inputRef.current.setKeybindPreset(depot.settings.keybindPreset ?? 'classic');
  }, [depot.settings]);

  // Adaptive Dark-Medieval Soundtrack theme switcher (Silent on Title/Temple -> Biome -1..-4 -> Raid Boss I/II!)
  useEffect(() => {
    let desired: MusicTheme = 'silent';
    if (!activeRun) {
      desired = 'silent';
    } else if (hud?.phase === 'dead' || hud?.phase === 'extracted') {
      desired = 'silent';
    } else if (hud?.bossSpawned && !hud?.bossDefeated) {
      desired = hud?.bossPhase === 2 ? 'boss_phase2' : 'boss';
    } else {
      const fl = getFloorDef(hud?.floorNumber ?? activeRun.floorNumber);
      desired = fl.biome;
    }
    musicRef.current.setTheme(desired);
  }, [activeRun, hud?.phase, hud?.bossSpawned, hud?.bossDefeated, hud?.bossPhase, hud?.floorNumber]);

  const updateSettings = useCallback((patch: Partial<UserSettings>) => {
    setDepot((prev) => {
      const next: DepotState = {
        ...prev,
        settings: { ...prev.settings, ...patch },
      };
      saveDepot(next);
      return next;
    });
  }, []);

  // Record 550ms input grace lockout whenever LevelUpModal opens (prevents 1/2/3 combat spell spam from auto-picking!)
  useEffect(() => {
    const phase = hud?.phase ?? null;
    if (phase === 'level_up' && prevPhaseRef.current !== 'level_up') {
      levelUpUnlockAtRef.current = performance.now() + 550;
      inputRef.current.setInputEnabled(false);
      simRef.current?.clearActionBuffer();
    }
    prevPhaseRef.current = phase;
  }, [hud?.phase]);

  // Keyboard shortcuts 1/2/3 & F1/F2/F3 inside LevelUpModal (protected by 550ms lockout against combat spam!)
  useEffect(() => {
    if (!hud || hud.phase !== 'level_up') return;
    const onKey = (e: KeyboardEvent) => {
      if (e.repeat) return;
      if (performance.now() < levelUpUnlockAtRef.current) return;
      const idx =
        e.code === 'F1' || e.code === 'Digit1'
          ? 0
          : e.code === 'F2' || e.code === 'Digit2'
            ? 1
            : e.code === 'F3' || e.code === 'Digit3'
              ? 2
              : -1;
      const choice = idx >= 0 ? hud.pendingUpgradeChoices[idx] : undefined;
      if (choice && simRef.current) {
        e.preventDefault();
        simRef.current.applyUpgradeChoice(choice.id);
        simRef.current.clearActionBuffer();
        inputRef.current.clearInputs();
        setHud(buildHudSnapshot(simRef.current));
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [hud]);

  // Mount PixiJS renderer + 60 Hz fixed-timestep game loop when a run starts
  useEffect(() => {
    if (!activeRun || !hostRef.current) return;

    let cancelled = false;
    let rafId = 0;
    let detachInput: (() => void) | null = null;
    bankedRef.current = false;
    setPaused(false);
    setControlsOpen(false);
    setChatOpen(false);

    const sim = new GameSimulation({
      vocationId: activeRun.vocationId,
      seed: activeRun.seed,
      carriedEquipment: activeRun.carriedEquipment,
      carriedGearInstances: activeRun.carriedGearInstances,
      carriedBackpack: activeRun.carriedBackpack,
      floorNumber: activeRun.floorNumber,
      startingLevel: activeRun.startingLevel,
      startingXp: activeRun.startingXp,
      startingSkills: activeRun.startingSkills,
      isPromoted: activeRun.isPromoted,
      activeBlessings: activeRun.activeBlessings,
      activeSeals: activeRun.activeSeals,
      terrorized: activeRun.terrorized,
      pinnacleMode: activeRun.pinnacleMode,
      activeImbuements: activeRun.activeImbuements,
      masteries: activeRun.masteries,
      rerollTokens: activeRun.rerollTokens,
      bestiaryKills: depot.bestiaryKills,
      availableGraves: [...onlineGraves, ...depot.fallenGraves],
      consecrationKarma: depot.consecrationKarma,
      gauntletMeta: activeRun.gauntletMeta,
      hauntedGhosts: activeRun.hauntedGhosts,
      atlasNodes: activeRun.gauntletMeta ? [] : depot.atlasNodes,
    });
    sim.autoLockTarget = settingsRef.current.autoLockTarget;
    simRef.current = sim;
    inputRef.current.setVocation(sim.player.vocationId);
    inputRef.current.setUnlockedSpells(sim.player.unlockedSpells);

    const startFloorDef = activeRun.pinnacleMode
      ? buildPinnacleFloorDef(activeRun.pinnacleMode)
      : getFloorDef(activeRun.floorNumber);
    const floorTip =
      activeRun.pinnacleMode === 'demon_crucible'
        ? '6×6 No-Kite Iron Killbox! Slay all 4 Abyssal Demon Lords to claim 1 of 3 Build-Defining Class Uniques!'
        : activeRun.pinnacleMode === 'cinder_labyrinth'
          ? 'Ignite all 4 Blood Seals (follow the red beacon!) while surviving rear ambushes to face the Uber Overlord!'
          : activeRun.terrorized
            ? 'TERRORIZED BIOME: Enemies scale to your level +2 for +45% Class Unique & Abyssal Seal Key odds!'
            : activeRun.vocationId === 'adventurer'
              ? 'Ashgate Novice Trial: Reach Level 8 to awaken your permanent Vocation at the Oracle!'
              : activeRun.floorNumber >= 5
                ? `Endless Abyssal Depth -${activeRun.floorNumber}: Every Boss kill guarantees an Abyssal Seal Key and unlocks Depth -${activeRun.floorNumber + 1}!`
                : activeRun.floorNumber >= 4
                  ? 'Reveal Shadow Warlocks with AoE and dodge the Abyssal Overlord!'
                  : activeRun.floorNumber === 3
                    ? 'Use Frost Nova Runes against Fire-immunes and dodge Pyre Wyrm Ignis!'
                    : activeRun.floorNumber === 2
                      ? 'Swap Dwarven Ring [R] vs Drunk Banshees and watch Arch-Lich Malakor!'
                      : 'Stand diagonally against Dragons — and never let 3+ enemies surround you and shatter your shield!';
    setServerLog([
      {
        id: logIdRef.current++,
        tone: 'system',
        text: `Welcome, ${activeRun.heroName} (Lv.${sim.player.level} ${activeRun.vocationId.toUpperCase()}). Floor -${startFloorDef.floorNumber}: ${startFloorDef.name} — ${floorTip}`,
      },
    ]);
    setHud(buildHudSnapshot(sim));

    const hostEl = hostRef.current;

    void GameRenderer.create(hostEl).then((renderer) => {
      if (cancelled) {
        renderer.destroy();
        return;
      }

      rendererRef.current = renderer;
      renderer.enableShake = settingsRef.current.screenShake;
      renderer.enableHitStop = settingsRef.current.hitStop;
      renderer.reducedMotion = settingsRef.current.reducedMotion;
      renderer.enableHauntedGhosts = settingsRef.current.showHauntedGhosts;
      renderer.lootFilterMode = settingsRef.current.lootFilter ?? 'all';

      detachInput = inputRef.current.attach(
        renderer.getCanvas(),
        activeRun.vocationId,
        () => {
          if (sim.phase === 'shrine') {
            sim.closeShrine();
            setHud(buildHudSnapshot(sim));
          } else if (sim.phase === 'playing') {
            setPaused((p) => !p);
          }
        },
      );

      let lastTime = performance.now();
      let accumulator = 0;
      let hudSyncAccum = 0;

      const tickLoop = (now: number) => {
        if (cancelled) return;
        rafId = requestAnimationFrame(tickLoop);

        const rawDt = Math.min(0.05, (now - lastTime) / 1000);
        lastTime = now;

        // Subtle toggleable hit-stop freeze on heavy spells
        if (renderer.hitStopRemaining > 0) {
          renderer.hitStopRemaining = Math.max(0, renderer.hitStopRemaining - rawDt);
          renderer.render(sim, 0);
          return;
        }

        if (!pausedRef.current && sim.phase === 'playing') {
          accumulator += rawDt;
          while (accumulator >= FIXED_DT) {
            inputRef.current.setUnlockedSpells(sim.player.unlockedSpells);
            const frame = inputRef.current.sampleInput(
              (sx, sy) => renderer.screenToWorld(sx, sy),
              { x: sim.player.x, y: sim.player.y },
            );
            sim.step(frame, FIXED_DT);
            accumulator -= FIXED_DT;
            if (sim.phase !== 'playing') break;
          }

          const events = sim.drainEvents();
          sfxRef.current.setListenerX(renderer.cameraX);
          sfxRef.current.tickLowHpHeartbeat(sim.player.hp / Math.max(1, sim.player.maxHp));
          if (events.length > 0) {
            renderer.consumeEvents(events);
            const newLogLines: ServerLogLine[] = [];
            for (const ev of events) {
              sfxRef.current.handleEvent(ev);
              if (ev.type === 'server_log') {
                newLogLines.push({
                  id: logIdRef.current++,
                  tone: ev.tone,
                  text: ev.text,
                });
              }
            }
            if (newLogLines.length > 0) {
              setServerLog((prev) => [...prev.slice(-24), ...newLogLines]);
            }
          }

          // Handle terminal run end banking immediately once through the unified finalizer
          const phaseAfter = sim.phase as RunPhase;
          if ((phaseAfter === 'dead' || phaseAfter === 'extracted') && !bankedRef.current) {
            finalizeRunRef.current(sim, phaseAfter, activeRun);
          }
        }

        renderer.setCursorScreen(inputRef.current.mouseScreenX, inputRef.current.mouseScreenY);
        renderer.render(sim, pausedRef.current ? 0 : rawDt);

        hudSyncAccum += rawDt;
        if (hudSyncAccum >= 0.065 || sim.phase !== 'playing') {
          hudSyncAccum = 0;
          setHud(buildHudSnapshot(sim));
        }
      };

      rafId = requestAnimationFrame(tickLoop);
    });

    return () => {
      cancelled = true;
      cancelAnimationFrame(rafId);
      detachInput?.();
      rendererRef.current?.destroy();
      rendererRef.current = null;
      simRef.current = null;
      if (hostEl) hostEl.innerHTML = '';
    };
  }, [activeRun]);

  const activeChar = getActiveCharacter(depot);

  const launchActiveRun = (
    vocationId: VocationId,
    carriedEquipment: Partial<Record<EquipmentSlot, string>>,
    carriedBackpack: InventoryStack[],
    floorNumber: number,
    activeSeals: AbyssalSealId[] = [],
    extra?: {
      terrorized?: boolean;
      pinnacleMode?: PinnacleMode;
      carriedGearInstances?: Partial<Record<EquipmentSlot, GearInstance>>;
    },
  ) => {
    setGauntletReward(null);
    const ch = getActiveCharacter(depot);
    const vocToUse = ch ? ch.vocationId : vocationId;
    setActiveRun({
      characterId: ch?.id,
      heroName: ch?.name ?? depot.heroName,
      vocationId: vocToUse,
      startingLevel: ch?.level ?? 1,
      startingXp: ch?.xp ?? 0,
      startingSkills: ch
        ? {
            meleeSkill: ch.meleeSkill,
            distanceSkill: ch.distanceSkill,
            shieldingSkill: ch.shieldingSkill,
            magicLevel: ch.magicLevel,
          }
        : undefined,
      carriedEquipment,
      carriedGearInstances: extra?.carriedGearInstances,
      carriedBackpack,
      floorNumber,
      isPromoted: vocToUse !== 'adventurer' && depot.promotedVocations.includes(vocToUse),
      activeBlessings: [...depot.activeBlessings],
      activeSeals,
      terrorized: extra?.terrorized,
      pinnacleMode: extra?.pinnacleMode,
      activeImbuements: { ...depot.forge.activeImbuements },
      masteries: ch?.masteries ? { ...ch.masteries } : {},
      rerollTokens: ch?.rerollTokens ?? 0,
      runId: Date.now(),
    });
  };

  const launchGauntletRun = (isOfficial: boolean, onlineEntries: GauntletLeaderboardEntry[] = []) => {
    setGauntletReward(null);
    if (onlineEntries.length > 0) {
      lastGauntletEntriesRef.current = onlineEntries;
    }
    const entriesToUse = onlineEntries.length > 0 ? onlineEntries : lastGauntletEntriesRef.current;
    const spec = getDailyGauntletSpec();
    const ch = getActiveCharacter(depot);
    const heroName = ch?.name ?? depot.heroName;
    const ghosts: HauntedGhostTrail[] = [];
    // Include personal prior attempt Ghost on Practice runs so you race yourself!
    if (
      depot.dailyGauntlet.savedGhost &&
      depot.dailyGauntlet.lastOfficialDate === spec.dateKey
    ) {
      ghosts.push({ ...depot.dailyGauntlet.savedGhost, isPersonalBest: true });
    }
    for (const e of entriesToUse) {
      if (ghosts.length >= 3) break;
      if (e.ghost && e.ghost.samples.length > 2) {
        ghosts.push(e.ghost);
      }
    }
    setActiveRun({
      characterId: ch?.id,
      heroName,
      vocationId: spec.vocationId,
      seed: spec.seed,
      startingLevel: spec.startingLevel,
      startingXp: 0,
      carriedEquipment: spec.presetEquipment,
      carriedBackpack: spec.presetBackpack,
      floorNumber: spec.floorNumber,
      isPromoted: false,
      activeBlessings: [],
      activeSeals: spec.activeSeals,
      gauntletMeta: {
        dateKey: spec.dateKey,
        seedCode: spec.seedCode,
        title: spec.title,
        isOfficial,
        startingFloor: spec.floorNumber,
      },
      hauntedGhosts: ghosts,
      runId: Date.now(),
    });
  };

  const launchProvisionalFirstRun = () => {
    const trialHero = createNewCharacterProfile('Nameless Delver', 'crimson', undefined, true);
    const withTrial = selectActiveCharacter(
      { ...depot, characters: [...depot.characters, trialHero] },
      trialHero.id,
    );
    setDepot(withTrial);
    setActiveRun({
      characterId: trialHero.id,
      heroName: trialHero.name,
      vocationId: 'adventurer',
      startingLevel: 1,
      startingXp: 0,
      carriedEquipment: {},
      carriedBackpack: [],
      floorNumber: 1,
      isPromoted: false,
      activeBlessings: [],
      activeSeals: [],
      activeImbuements: {},
      runId: Date.now(),
    });
  };

  if (!activeRun) {
    if (screen === 'landing') {
      return (
        <LandingScreen
          depot={depot}
          onEnterTemple={() => {
            setTempleInitialDrawer(null);
            setScreen(depot.characters.length === 0 ? 'characters' : 'depot');
          }}
          onOpenCharacters={() => setScreen('characters')}
          onOpenDailyGauntlet={() => {
            if (depot.characters.length === 0) {
              // Let cold visitors experience today's Daily Gauntlet immediately!
              const trialHero = createNewCharacterProfile('Nameless Delver', 'amber', undefined, true);
              const withTrial = selectActiveCharacter(
                { ...depot, characters: [...depot.characters, trialHero] },
                trialHero.id,
              );
              setDepot(withTrial);
              setTempleInitialDrawer('gauntlet');
              setScreen('depot');
              return;
            }
            setTempleInitialDrawer('gauntlet');
            setScreen('depot');
          }}
          onQuickDescend={() => {
            if (!activeChar) {
              // 1-Click "Play in 5 Seconds" First-Run Hook — straight into Lv.1 Catacombs combat!
              launchProvisionalFirstRun();
              return;
            }
            launchActiveRun(activeChar.vocationId, {}, [], 1);
          }}
          onRestoreDepot={(restored) => {
            setDepot(restored);
            if (restored.characters.length > 0) {
              setScreen('depot');
            }
          }}
        />
      );
    }
    if (screen === 'characters') {
      return (
        <CharacterCreateScreen
          depot={depot}
          onUpdateDepot={setDepot}
          onEnterSanctuary={() => {
            setTempleInitialDrawer(null);
            setScreen('depot');
          }}
          onBackToTitle={() => setScreen('landing')}
        />
      );
    }
    return (
      <SanctuaryScreen
        depot={depot}
        touchControlsActive={touchInfo.showTouchControls}
        musicMuted={depot.settings.musicMuted}
        initialDrawer={templeInitialDrawer}
        onToggleMusic={() => updateSettings({ musicMuted: !depot.settings.musicMuted })}
        onBackToTitle={() => {
          setTempleInitialDrawer(null);
          setScreen('landing');
        }}
        onOpenHeroes={() => setScreen('characters')}
        onUpdateDepot={setDepot}
        onStartRun={(vocationId, carriedEquipment, carriedBackpack, floorNumber, activeSeals, extra) =>
          launchActiveRun(vocationId, carriedEquipment, carriedBackpack, floorNumber, activeSeals, extra)
        }
        onStartGauntlet={(isOfficial, entries) => launchGauntletRun(isOfficial, entries)}
      />
    );
  }

  return (
    <div style={{ position: 'relative', width: '100vw', height: '100vh', overflow: 'hidden' }}>
      <div ref={hostRef} style={{ width: '100%', height: '100%' }} />

      {hud && (
        <HudOverlay
          hud={hud}
          heroName={activeRun.heroName}
          simRef={simRef}
          serverLog={serverLog}
          chatOpen={chatOpen}
          onChatOpenChange={setChatOpen}
          onSendChat={(text) => {
            setServerLog((prev) => [
              ...prev.slice(-24),
              { id: logIdRef.current++, tone: 'system', text: `${activeRun.heroName}: ${text}` },
            ]);
            rendererRef.current?.showHeroSpeech(text);
          }}
          muted={depot.settings.muted}
          keybindPreset={depot.settings.keybindPreset ?? 'classic'}
          touchControlsActive={touchInfo.showTouchControls}
          isCompactViewport={touchInfo.isCompactViewport}
          isPortrait={touchInfo.isPortrait}
          onTriggerAction={(id, overrideAim) => inputRef.current.triggerAction(id, overrideAim)}
          onVirtualMove={(mx, my) => inputRef.current.setVirtualMove(mx, my)}
          onTapLockScreen={(sx, sy) => inputRef.current.triggerTapLockScreen(sx, sy)}
          onCycleTarget={() => inputRef.current.triggerCycleTarget()}
          onAimPreview={(preview) => rendererRef.current?.setAimPreview(preview)}
          onEquipFromBackpack={(itemId) => {
            if (simRef.current?.equipFromBackpack(itemId)) {
              setHud(buildHudSnapshot(simRef.current));
            }
          }}
          onOpenShrine={() => {
            if (simRef.current) {
              simRef.current.openShrine();
              setHud(buildHudSnapshot(simRef.current));
            }
          }}
          onToggleMute={() => updateSettings({ muted: !depot.settings.muted })}
          controlsOpen={controlsOpen}
          onControlsOpenChange={setControlsOpen}
          onTogglePause={() => {
            if (simRef.current?.phase === 'playing') {
              setControlsOpen(false);
              setPaused((p) => !p);
            }
          }}
        />
      )}

      {hud && hud.phase === 'level_up' && (
        <LevelUpModal
          hud={hud}
          choices={hud.pendingUpgradeChoices}
          keybindPreset={depot.settings.keybindPreset ?? 'classic'}
          onSelect={(upgradeId) => {
            if (simRef.current) {
              simRef.current.applyUpgradeChoice(upgradeId);
              setHud(buildHudSnapshot(simRef.current));
            }
          }}
          onReroll={() => {
            if (simRef.current?.rerollUpgradeChoices()) {
              setDepot((prev) => {
                const cid = activeRun.characterId ?? prev.activeCharacterId;
                return cid ? consumeCharacterRerollToken(prev, cid) : prev;
              });
              setHud(buildHudSnapshot(simRef.current));
            }
          }}
        />
      )}

      {hud && hud.phase === 'vocation_awakening' && (
        <VocationAwakeningModal
          heroName={activeRun.heroName}
          level={hud.level}
          onChoose={(chosen) => {
            if (simRef.current) {
              simRef.current.chooseVocation(chosen);
              inputRef.current.setVocation(chosen);
              inputRef.current.setUnlockedSpells(simRef.current.player.unlockedSpells);
              simRef.current.clearActionBuffer();
              inputRef.current.clearInputs();
              setDepot((prev) => {
                const cid = activeRun.characterId ?? prev.activeCharacterId;
                return cid ? applyCharacterVocationChoice(prev, cid, chosen) : prev;
              });
              setHud(buildHudSnapshot(simRef.current));
            }
          }}
        />
      )}

      {hud && hud.phase === 'tombstone_choice' && hud.pendingTombstone && (
        <TombstoneChoiceModal
          grave={hud.pendingTombstone.grave}
          currentKarma={depot.consecrationKarma + hud.consecratedThisRun}
          onChoose={(choice) => {
            if (simRef.current) {
              simRef.current.resolveTombstoneChoice(choice);
              simRef.current.clearActionBuffer();
              inputRef.current.clearInputs();
              setHud(buildHudSnapshot(simRef.current));
            }
          }}
        />
      )}

      {hud && hud.phase === 'shrine' && (
        <ShrineModal
          hud={hud}
          onClose={() => {
            if (simRef.current) {
              simRef.current.closeShrine();
              setHud(buildHudSnapshot(simRef.current));
            }
          }}
          onBuy={(itemId) => {
            if (simRef.current?.buyShrineItem(itemId)) {
              setHud(buildHudSnapshot(simRef.current));
            }
          }}
          onExtract={() => {
            if (simRef.current && !bankedRef.current) {
              simRef.current.extractToDepot();
              finalizeRun(simRef.current, 'extracted', activeRun);
            }
          }}
          onDescend={(extraSeals) => {
            if (simRef.current) {
              simRef.current.descendDeeper(extraSeals);
              setHud(buildHudSnapshot(simRef.current));
            }
          }}
          onIgniteGreed={() => {
            if (simRef.current?.igniteGreedAltar()) {
              simRef.current.clearActionBuffer();
              inputRef.current.clearInputs();
              setHud(buildHudSnapshot(simRef.current));
            }
          }}
        />
      )}

      {hud && hud.phase === 'pinnacle_reward' && hud.pinnacleRewardChoices.length > 0 && (
        <PinnacleRewardModal
          hud={hud}
          onClaim={(itemId) => {
            if (simRef.current && !bankedRef.current && simRef.current.claimPinnacleUnique(itemId)) {
              finalizeRun(simRef.current, 'extracted', activeRun);
            }
          }}
        />
      )}

      {paused && hud && hud.phase === 'playing' && (
        <PauseModal
          hud={hud}
          heroName={activeRun.heroName}
          settings={depot.settings}
          onUpdateSettings={updateSettings}
          onResume={() => setPaused(false)}
          onAbandon={() => {
            if (simRef.current && !bankedRef.current) {
              const hasAoL = computePlayerStats(simRef.current.player).protectsLootOnDeath;
              simRef.current.handlePlayerDeath('Abandonment', hasAoL);
              finalizeRun(simRef.current, 'dead', activeRun);
            }
            setPaused(false);
            setControlsOpen(false);
            setChatOpen(false);
          }}
        />
      )}

      {hud && (hud.phase === 'dead' || hud.phase === 'extracted') && (
        <RunEndModal
          hud={hud}
          heroName={activeRun.heroName}
          consecrationKarma={depot.consecrationKarma}
          gauntletReward={gauntletReward}
          onQuickRedescend={() => {
            setPaused(false);
            setControlsOpen(false);
            setChatOpen(false);
            if (activeRun.gauntletMeta) {
              launchGauntletRun(false, lastGauntletEntriesRef.current);
            } else {
              launchActiveRun(hud.vocationId, {}, [], 1);
            }
          }}
          onReturnToDepot={() => {
            setPaused(false);
            setControlsOpen(false);
            setChatOpen(false);
            const curHero = getActiveCharacter(depot);
            const shouldClaimName = Boolean(
              curHero?.isProvisional && (hud.phase === 'extracted' || hud.level >= 3),
            );
            setTempleInitialDrawer(activeRun.gauntletMeta ? 'gauntlet' : null);
            setScreen(shouldClaimName ? 'characters' : 'depot');
            setActiveRun(null);
          }}
        />
      )}
    </div>
  );
}
