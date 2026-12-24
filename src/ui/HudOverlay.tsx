import { useEffect, useRef, useState } from 'react';
import { BLESSINGS } from '../data/blessings';
import { canVocationEquip, formatVocationReqLabel, getItemDef } from '../data/items';
import { ABYSSAL_SEALS } from '../data/seals';
import { countEquippedSetPieces, getItemRelicSet, RELIC_SET_LIST, RELIC_SETS } from '../data/sets';
import type { EquipmentSlot, ItemDef } from '../data/types';
import { UPGRADES } from '../data/upgrades';
import { getVocationDef } from '../data/vocations';
import type { AimPreviewState } from '../render/gameRenderer';
import type { GameSimulation } from '../sim/engine';
import { TILE_WALL } from '../sim/mapGrid';
import type { KeybindPreset } from '../storage/persistence';
import { ActionBar } from './ActionBar';
import { BaroqueCorners } from './BaroqueFrame';
import type { HudSnapshot, ServerLogLine } from './hudSnapshot';
import { MobileControls } from './MobileControls';
import {
  AnvilIcon,
  GearIcon,
  HelpIcon,
  MapIcon,
  ShieldIcon,
  SkullIcon,
  SoundIcon,
  StarIcon,
  SwordIcon,
} from './PixelIcons';
import { getItemIconUrl } from './spellIcons';

interface HudOverlayProps {
  hud: HudSnapshot;
  heroName: string;
  simRef: React.RefObject<GameSimulation | null>;
  serverLog: ServerLogLine[];
  chatOpen: boolean;
  onChatOpenChange: (open: boolean) => void;
  onSendChat: (text: string) => void;
  muted: boolean;
  keybindPreset?: KeybindPreset;
  touchControlsActive: boolean;
  isCompactViewport: boolean;
  isPortrait: boolean;
  onTriggerAction: (
    actionId: string,
    overrideAimWorld?: { x: number; y: number; manual: boolean },
  ) => void;
  onVirtualMove: (mx: number, my: number) => void;
  onTapLockScreen: (sx: number, sy: number) => void;
  onCycleTarget: () => void;
  onAimPreview: (preview: AimPreviewState | null) => void;
  onEquipFromBackpack: (itemId: string) => void;
  onOpenShrine: () => void;
  onToggleMute: () => void;
  controlsOpen: boolean;
  onControlsOpenChange: (open: boolean) => void;
  onTogglePause: () => void;
}

function formatTime(sec: number): string {
  const m = Math.floor(sec / 60);
  const s = Math.floor(sec % 60);
  return `${m}:${s < 10 ? '0' : ''}${s}`;
}

const STATUS_LABELS: Record<string, { label: string; color: string }> = {
  magic_shield: { label: 'SHIELD', color: '#6ba0d4' },
  haste: { label: 'HASTE', color: '#78b8cf' },
  blood_rage: { label: 'RAGE', color: '#cf5348' },
  iron_guard: { label: 'GUARD', color: '#c7bba6' },
  eagle_eye: { label: 'EAGLE EYE', color: '#d4a857' },
  radiant_ward: { label: 'WARD', color: '#e6c16c' },
  regen: { label: 'REGEN', color: '#72b586' },
  light: { label: 'LANTERN +8% CRIT', color: '#e6c16c' },
  purify_ward: { label: 'PURIFIED', color: '#72b586' },
  shrine_fury: { label: 'FURY +20% CRIT', color: '#de8747' },
  shrine_mana: { label: 'MANA WELL', color: '#78b8cf' },
  paralyze: { label: 'PARALYZED', color: '#ad84c7' },
  poison: { label: 'POISONED', color: '#72b586' },
  burn: { label: 'BURNING', color: '#de8747' },
  drunk: { label: 'DRUNK', color: '#c98b3a' },
  abyssal_surge: { label: 'SIGIL +30% DMG', color: '#c084fc' },
};

// Clean 6-slot Paper-Doll matching Ashgate Temple 1:1 (zero dead HELM/LEGS slots!)
const PAPER_DOLL_SLOTS: EquipmentSlot[] = ['amulet', 'ring', 'boots', 'weapon', 'armor', 'shield'];

const RARITY_BORDER: Record<string, string> = {
  common: '#52473d',
  uncommon: '#5b9a72',
  rare: '#5885b3',
  epic: '#8d63a8',
  legendary: '#c89b3c',
};

function computeStatDiffs(candidate: ItemDef, equipped: ItemDef | undefined): Array<{ label: string; delta: number }> {
  const diffs: Array<{ label: string; delta: number }> = [];
  const cs = candidate.stats ?? {};
  const es = equipped?.stats ?? {};
  const keys: Array<[keyof typeof cs, string]> = [
    ['attackBonus', 'ATK'],
    ['armor', 'ARM'],
    ['shieldDef', 'DEF'],
    ['magicLevelBonus', 'ML'],
    ['speedBonus', 'SPD'],
    ['maxHpBonus', 'HP'],
    ['maxManaBonus', 'MP'],
  ];
  for (const [k, label] of keys) {
    const d = (Number(cs[k] ?? 0) || 0) - (Number(es[k] ?? 0) || 0);
    if (d !== 0) diffs.push({ label, delta: d });
  }
  return diffs;
}

export function HudOverlay({
  hud,
  heroName,
  simRef,
  serverLog,
  chatOpen,
  onChatOpenChange,
  onSendChat,
  muted,
  keybindPreset = 'classic',
  touchControlsActive,
  isCompactViewport,
  isPortrait,
  onTriggerAction,
  onVirtualMove,
  onTapLockScreen,
  onCycleTarget,
  onAimPreview,
  onEquipFromBackpack,
  onOpenShrine,
  onToggleMute,
  controlsOpen,
  onControlsOpenChange,
  onTogglePause,
}: HudOverlayProps) {
  const [panelOpen, setPanelOpen] = useState(!isCompactViewport);
  const [chatText, setChatText] = useState('');
  const chatInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (isCompactViewport) setPanelOpen(false);
  }, [isCompactViewport]);

  // Enter-to-open & Enter-again-to-close/send Catacombs Chat toggle!
  useEffect(() => {
    if (hud.phase !== 'playing') return;
    const onKey = (e: KeyboardEvent) => {
      if (e.code === 'Enter') {
        if (!chatOpen) {
          e.preventDefault();
          onChatOpenChange(true);
          window.setTimeout(() => chatInputRef.current?.focus(), 0);
        } else {
          e.preventDefault();
          const trimmed = (chatInputRef.current?.value ?? '').trim();
          if (trimmed) {
            onSendChat(trimmed);
            setChatText('');
          }
          chatInputRef.current?.blur();
          onChatOpenChange(false);
        }
      } else if (e.code === 'Escape' && chatOpen) {
        e.preventDefault();
        e.stopPropagation();
        chatInputRef.current?.blur();
        onChatOpenChange(false);
      }
    };
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  }, [hud.phase, chatOpen, onChatOpenChange, onSendChat]);
  const [sideTab, setSideTab] = useState<'gear' | 'skills'>('gear');
  const [hoveredItem, setHoveredItem] = useState<{ def: ItemDef; isFromBag: boolean; topPx: number } | null>(null);
  const [levelFlash, setLevelFlash] = useState(false);
  const prevLevelRef = useRef(hud.level);
  const minimapRef = useRef<HTMLCanvasElement | null>(null);
  const logContainerRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (hud.level > prevLevelRef.current) {
      prevLevelRef.current = hud.level;
      setLevelFlash(true);
      const t = window.setTimeout(() => setLevelFlash(false), 3200);
      return () => window.clearTimeout(t);
    }
    prevLevelRef.current = hud.level;
    return undefined;
  }, [hud.level]);

  // Always auto-scroll Combat Chronicle to the latest line so wrapped warnings never clip!
  useEffect(() => {
    const el = logContainerRef.current;
    if (el) {
      el.scrollTop = el.scrollHeight;
    }
  }, [serverLog]);

  // Draw crisp live Minimap (with walls, Briar/Arcane walls, rare drops, monsters, boss, player!)
  useEffect(() => {
    const canvas = minimapRef.current;
    const sim = simRef.current;
    if (!canvas || !sim || !panelOpen) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const map = sim.map;
    const scaleX = canvas.width / map.widthTiles;
    const scaleY = canvas.height / map.heightTiles;

    ctx.fillStyle = '#0c0a09';
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    ctx.fillStyle = '#453c33';
    for (let ty = 0; ty < map.heightTiles; ty++) {
      for (let tx = 0; tx < map.widthTiles; tx++) {
        if (map.tiles[ty * map.widthTiles + tx] === TILE_WALL) {
          ctx.fillRect(tx * scaleX, ty * scaleY, Math.ceil(scaleX), Math.ceil(scaleY));
        }
      }
    }

    for (const w of map.tempWalls) {
      ctx.fillStyle = w.kind === 'wild_growth' ? '#4ade80' : '#38bdf8';
      ctx.fillRect(w.tx * scaleX, w.ty * scaleY, Math.ceil(scaleX), Math.ceil(scaleY));
    }

    // Plot intact Cursed Chests, Fallen Hero Tombstones, Waygate, Blood Bell, Descent Shrine & Blood Seals on the minimap
    for (const prop of sim.props) {
      if (prop.kind === 'barrel' || prop.kind === 'oil_cask' || prop.state === 'destroyed') continue;
      if (prop.state === 'used' && prop.kind !== 'crypt_brazier' && prop.kind !== 'blood_seal') continue;
      const rx = (prop.x / map.widthPx) * canvas.width;
      const ry = (prop.y / map.heightPx) * canvas.height;
      ctx.fillStyle =
        prop.kind === 'descent_shrine'
          ? '#fef08a'
          : prop.kind === 'blood_seal'
            ? prop.state === 'used'
              ? '#4ade80'
              : '#ef4444'
            : prop.kind === 'waygate'
              ? '#38bdf8'
              : prop.kind === 'boss_bell'
                ? '#ef4444'
                : prop.kind === 'abyssal_sigil' || prop.kind === 'breach_tear'
                  ? '#e879f9'
                  : prop.kind === 'crypt_brazier'
                    ? '#fef08a'
                    : prop.kind === 'cursed_chest'
                      ? '#f97316'
                      : prop.kind === 'tombstone'
                        ? '#93c5fd'
                        : prop.kind === 'shrine_heal'
                          ? '#4ade80'
                          : prop.kind === 'shrine_mana'
                            ? '#38bdf8'
                            : '#facc15';
      const sz =
        prop.kind === 'descent_shrine'
          ? 6.5
          : prop.kind === 'waygate' || prop.kind === 'boss_bell' || prop.kind === 'blood_seal' || prop.kind === 'breach_tear'
            ? 5.5
            : 4;
      ctx.fillRect(rx - sz / 2, ry - sz / 2, sz, sz);
    }

    // Plot rare floor loot as gleaming golden pips
    for (const drop of sim.lootDrops) {
      if (!drop.isRare) continue;
      const lx = (drop.x / map.widthPx) * canvas.width;
      const ly = (drop.y / map.heightPx) * canvas.height;
      ctx.fillStyle = '#fef08a';
      ctx.fillRect(lx - 1.5, ly - 1.5, 3, 3);
    }

    for (const m of sim.monsters) {
      const mx = (m.x / map.widthPx) * canvas.width;
      const my = (m.y / map.heightPx) * canvas.height;
      ctx.fillStyle = m.isBoss
        ? '#facc15'
        : m.isTreasureGoblin
          ? '#fde047'
          : m.eliteAffix
            ? '#c084fc'
            : '#ef4444';
      const sz = m.isBoss || m.isTreasureGoblin ? 5.5 : m.eliteAffix ? 4 : 2.5;
      ctx.fillRect(mx - sz / 2, my - sz / 2, sz, sz);
    }

    const px = (sim.player.x / map.widthPx) * canvas.width;
    const py = (sim.player.y / map.heightPx) * canvas.height;
    ctx.fillStyle = '#4ade80';
    ctx.fillRect(px - 2.5, py - 2.5, 5, 5);
  }, [hud, panelOpen, simRef]);

  const hpPct = Math.max(0, Math.min(100, (hud.hp / Math.max(1, hud.maxHp)) * 100));
  const wavePct = Math.max(0, Math.min(100, (hud.floorTime / Math.max(1, hud.bossSpawnTime)) * 100));
  const isLowHp = hud.phase === 'playing' && hpPct > 0 && hpPct <= 30;
  const activeUpgrades = Object.entries(hud.upgradeStacks).filter(([, count]) => count > 0);

  return (
    <>
      {/* Pulsing Hardcore Red Edge Vignette when HP <= 30% */}
      {isLowHp && <div className="low-hp-vignette" />}

      <div
        style={{
          position: 'fixed',
          inset: 0,
          boxSizing: 'border-box',
          pointerEvents: 'none',
          display: 'flex',
          flexDirection: 'column',
          justifyContent: 'space-between',
          padding: isCompactViewport
            ? 'max(6px, env(safe-area-inset-top)) max(8px, env(safe-area-inset-right)) max(8px, env(safe-area-inset-bottom)) max(8px, env(safe-area-inset-left))'
            : '12px 14px',
          overflow: 'hidden',
          zIndex: 10,
        }}
      >
        {/* TOP BAR ROW */}
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: isCompactViewport ? '6px' : '10px', width: '100%' }}>
          {/* TOP-LEFT: Compact Baroque Hero Crest Medallion + Gold/Kills/Food Plate */}
          <div style={{ display: 'flex', flexDirection: 'column', gap: '5px', pointerEvents: 'auto', minWidth: 0 }}>
            <div style={{ display: 'flex', alignItems: 'center' }}>
              <div
                className="rpg-medallion"
                style={{
                  width: isCompactViewport ? '44px' : '60px',
                  height: isCompactViewport ? '44px' : '60px',
                  position: 'relative',
                  zIndex: 2,
                  display: 'grid',
                  placeItems: 'center',
                  flexShrink: 0,
                  borderColor: isLowHp ? '#ef4444' : undefined,
                  boxShadow: levelFlash
                    ? '0 0 22px rgba(240, 199, 94, 0.85), inset 0 0 12px rgba(240, 199, 94, 0.4)'
                    : isLowHp
                      ? '0 0 16px rgba(239, 68, 68, 0.85)'
                      : undefined,
                }}
              >
                <img
                  src={`assets/sprites/${hud.vocationId}.png`}
                  alt={hud.vocationId}
                  style={{ width: isCompactViewport ? '38px' : '52px', height: isCompactViewport ? '38px' : '52px', objectFit: 'contain' }}
                />
                <div
                  style={{
                    position: 'absolute',
                    bottom: '-7px',
                    left: '50%',
                    transform: 'translateX(-50%)',
                    background: levelFlash
                      ? 'linear-gradient(180deg, #f0d794 0%, #9e7430 100%)'
                      : 'linear-gradient(180deg, #2b231d 0%, #110e0c 100%)',
                    border: '1px solid #b88b3d',
                    padding: isCompactViewport ? '0px 5px' : '1px 7px',
                    fontSize: isCompactViewport ? '8px' : '9px',
                    fontWeight: 700,
                    color: levelFlash ? '#0d0b0a' : '#f0d794',
                    whiteSpace: 'nowrap',
                    boxShadow: '0 2px 4px #000',
                  }}
                >
                  LV.{hud.level}
                </div>
              </div>

              <div
                className={levelFlash ? 'rpg-gold-frame' : 'rpg-iron-panel'}
                style={{
                  marginLeft: '-4px',
                  padding: isCompactViewport ? '5px 8px 5px 10px' : '8px 12px 8px 14px',
                  minWidth: isPortrait ? '110px' : isCompactViewport ? '148px' : '188px',
                  maxWidth: isPortrait ? '38vw' : undefined,
                }}
              >
                <BaroqueCorners size={8} />
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: isCompactViewport ? '3px' : '5px', gap: '6px' }}>
                  <span
                    style={{
                      fontFamily: 'var(--font-title)',
                      fontSize: isCompactViewport ? '11px' : '14px',
                      fontWeight: 700,
                      color: 'var(--ui-gold-bright)',
                      letterSpacing: '0.6px',
                      whiteSpace: 'nowrap',
                      overflow: 'hidden',
                      textOverflow: 'ellipsis',
                    }}
                  >
                    {isPortrait
                      ? heroName
                      : `${heroName} • ${
                          hud.isPromoted
                            ? getVocationDef(hud.vocationId).promotedName
                            : getVocationDef(hud.vocationId).name
                        }`}
                  </span>
                  {levelFlash && (
                    <span style={{ fontSize: '8px', color: '#0c0a0e', background: '#f0c75e', padding: '1px 4px' }}>
                      LVL UP!
                    </span>
                  )}
                </div>

                {/* Compact Icon Stat Strip */}
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: isCompactViewport ? '6px' : '12px', fontSize: isCompactViewport ? '8.5px' : '9px' }}>
                  <span style={{ color: '#f0c75e', display: 'flex', alignItems: 'center', gap: '3px' }} title="Gold carried this run">
                    <img src="assets/loot/loot_gold.png" alt="gp" style={{ width: isCompactViewport ? '12px' : '15px', height: isCompactViewport ? '12px' : '15px', objectFit: 'contain' }} />
                    {hud.gold}
                  </span>
                  <span style={{ color: '#d4cedb', display: 'flex', alignItems: 'center', gap: '3px' }} title="Monsters slain this run">
                    <SkullIcon size={10} color="#d4cedb" />
                    {hud.kills}
                  </span>
                  {!isPortrait && (
                    <span
                      style={{ color: hud.foodTimer > 0 ? '#4ade80' : '#f87171', display: 'flex', alignItems: 'center', gap: '4px', cursor: 'help' }}
                      title={
                        hud.foodTimer > 0
                          ? `Fed Regen Active (${Math.ceil(hud.foodTimer)}s left): steadily regenerating HP & Mana. Collect dropped Cheese/Meat/Ham to extend!`
                          : 'Hungry: HP & Mana food regen paused. Collect Cheese, Meat, or Ham from slain enemies or Barrels!'
                      }
                    >
                      <img src="assets/loot/loot_meat.png" alt="food" style={{ width: '15px', height: '15px', objectFit: 'contain' }} />
                      {hud.foodTimer > 0 ? `FED ${Math.ceil(hud.foodTimer)}s` : 'HUNGRY'}
                    </span>
                  )}
                </div>

                {/* Decoupled Per-Run Expedition Rank Bar (guarantees fast Arcana & Keystones at any Character Level!) */}
                <div
                  style={{ marginTop: '4px', display: 'flex', alignItems: 'center', gap: '6px' }}
                  title={`Expedition Rank ${hud.expeditionRank} (${hud.expeditionXp}/${hud.expeditionXpToNext} XP) — Ranks 2, 4 & 6 guarantee Golden Keystones!`}
                >
                  <span style={{ fontSize: '8px', fontWeight: 700, color: '#facc15', whiteSpace: 'nowrap' }}>
                    RANK {hud.expeditionRank}
                  </span>
                  <div className="rpg-bar-track" style={{ flex: 1, height: '4px' }}>
                    <div
                      style={{
                        width: `${Math.min(100, (hud.expeditionXp / Math.max(1, hud.expeditionXpToNext)) * 100)}%`,
                        height: '100%',
                        background: 'linear-gradient(90deg, #b8860b, #fef08a)',
                        transition: 'width 180ms ease',
                      }}
                    />
                  </div>
                </div>
              </div>
            </div>

            {/* Active Status Pills, Blessings, Blood Frenzy & Prominent Shield-Break Alert */}
            {(hud.statuses.length > 0 ||
              hud.activeBlessings.length > 0 ||
              hud.bloodPactActive ||
              hud.shieldedHitsThisCycle > hud.stats.maxShieldTargets) && (
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: '4px', maxWidth: '300px', paddingLeft: '4px' }}>
                {hud.bloodPactActive && (
                  <span
                    style={{
                      fontSize: '9px',
                      padding: '2px 7px',
                      background: 'rgba(127, 29, 29, 0.94)',
                      border: '1px solid #facc15',
                      color: '#fef08a',
                      fontWeight: 700,
                      boxShadow: '0 0 10px rgba(239,68,68,0.65)',
                    }}
                    title="Blood Pact Frenzy active: +35% attack speed & 20% life leech until healed above 65% HP"
                  >
                    BLOOD FRENZY
                  </span>
                )}
                {hud.shieldedHitsThisCycle > hud.stats.maxShieldTargets && (
                  <span
                    style={{
                      fontSize: '9px',
                      padding: '2px 7px',
                      background: '#7f1d1d',
                      border: '1px solid #ef4444',
                      color: '#fecaca',
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: '5px',
                      boxShadow: '0 0 10px rgba(239,68,68,0.7)',
                    }}
                  >
                    <ShieldIcon size={11} color="#fecaca" />
                    SHIELD BROKEN!
                  </span>
                )}
                {hud.activeBlessings.map((bid) => {
                  const b = BLESSINGS[bid];
                  const sparkUsed = bid === 'phoenix' && !hud.phoenixSparkAvailable;
                  return (
                    <span
                      key={bid}
                      style={{
                        fontSize: '8px',
                        padding: '2px 5px',
                        background: 'rgba(18, 15, 23, 0.92)',
                        border: `1px solid ${sparkUsed ? '#655b75' : b.accentColor}`,
                        color: sparkUsed ? '#9c92aa' : b.accentColor,
                      }}
                      title={b.description}
                    >
                      ✦ {b.shortLabel}
                    </span>
                  );
                })}
                {hud.statuses.map((st) => {
                  const info = STATUS_LABELS[st.type];
                  if (!info) return null;
                  return (
                    <span
                      key={st.type}
                      style={{
                        fontSize: '9px',
                        padding: '2px 5px',
                        background: 'rgba(18, 15, 23, 0.92)',
                        border: `1px solid ${info.color}`,
                        color: info.color,
                      }}
                    >
                      {info.label} {Math.ceil(st.remaining)}s
                    </span>
                  );
                })}
              </div>
            )}
          </div>

          {/* TOP-CENTER: Dungeon Crest + Live Wave-to-Boss Bar */}
          <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '5px', pointerEvents: 'auto', minWidth: 0, flexShrink: 1 }}>
            <div
              className="rpg-iron-panel"
              style={{
                padding: isCompactViewport ? '5px 10px' : '7px 18px',
                minWidth: isPortrait ? '116px' : isCompactViewport ? '196px' : '296px',
                textAlign: 'center',
              }}
            >
              <BaroqueCorners size={8} />
              <div
                style={{
                  fontFamily: 'var(--font-title)',
                  fontSize: isCompactViewport ? '10px' : '12px',
                  letterSpacing: isCompactViewport ? '0.8px' : '1.5px',
                  color: 'var(--ui-gold-bright)',
                  textShadow: '1px 1px 0 #09070c',
                  whiteSpace: 'nowrap',
                }}
              >
                {isPortrait ? `FLOOR -${hud.floorNumber}` : `FLOOR -${hud.floorNumber} • ${hud.floorName.toUpperCase()}`}
              </div>

              {(hud.delveStreak > 0 || hud.waygateActive || hud.bossBellActive) && (
                <div style={{ display: 'flex', justifyContent: 'center', gap: '5px', flexWrap: 'wrap', marginTop: '3px' }}>
                  {hud.delveStreak > 0 && (
                    <span style={{ fontSize: '8px', fontWeight: 700, padding: '1px 5px', background: 'rgba(138, 98, 28, 0.35)', border: '1px solid #f0c75e', color: '#fef08a' }}>
                      STREAK ×{hud.delveStreak} (+{hud.delveStreak * 25}% GP)
                    </span>
                  )}
                  {hud.bossBellActive && !hud.bossSpawned && (
                    <span style={{ fontSize: '8px', fontWeight: 700, padding: '1px 5px', background: 'rgba(127, 29, 29, 0.5)', border: '1px solid #f87171', color: '#fecaca' }}>
                      BLOOD BELL READY
                    </span>
                  )}
                  {hud.waygateActive && !hud.bossDefeated && (
                    <span style={{ fontSize: '8px', fontWeight: 700, padding: '1px 5px', background: 'rgba(12, 74, 110, 0.55)', border: '1px solid #38bdf8', color: '#bae6fd' }}>
                      WAYGATE OPEN
                    </span>
                  )}
                </div>
              )}

              {!hud.bossSpawned && !hud.bossDefeated && hud.pinnacleMode === 'demon_crucible' && (
                <div style={{ fontSize: isCompactViewport ? '8px' : '9px', color: '#fca5a5', marginTop: '3px', letterSpacing: '0.8px', fontWeight: 700 }}>
                  6×6 KILLBOX — SLAY ALL 4 ABYSSAL DEMON LORDS
                </div>
              )}

              {!hud.bossSpawned && !hud.bossDefeated && hud.pinnacleMode === 'cinder_labyrinth' && (
                <div style={{ fontSize: isCompactViewport ? '8px' : '9px', color: '#fbbf24', marginTop: '3px', letterSpacing: '0.8px', fontWeight: 700 }}>
                  BLOOD SEALS IGNITED: {hud.labyrinthSealsLit} / 4 (FOLLOW RED BEACON)
                </div>
              )}

              {!hud.bossSpawned && !hud.bossDefeated && !hud.pinnacleMode && (
                <div style={{ marginTop: '3px' }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: isCompactViewport ? '8px' : '9px', color: '#c4bcd0', marginBottom: '2px', gap: '6px' }}>
                    {!isPortrait && <span>WAVE ESCALATION</span>}
                    <span style={{ color: '#f87171', display: 'inline-flex', alignItems: 'center', gap: '3px', marginLeft: isPortrait ? 'auto' : undefined, marginRight: isPortrait ? 'auto' : undefined }}>
                      <SkullIcon size={9} color="#f87171" />
                      {formatTime(Math.max(0, hud.bossSpawnTime - hud.floorTime))}
                    </span>
                  </div>
                  <div className="rpg-bar-track" style={{ height: isCompactViewport ? '4px' : '6px' }}>
                    <div
                      style={{
                        width: `${wavePct}%`,
                        height: '100%',
                        background: 'linear-gradient(90deg, #991b1b, #f97316, #facc15)',
                        transition: 'width 200ms linear',
                      }}
                    />
                  </div>
                </div>
              )}

              {hud.bossDefeated && !hud.greedAltar.active && (
                <div style={{ fontSize: isCompactViewport ? '8px' : '9px', color: '#4ade80', marginTop: '3px', letterSpacing: '0.8px' }}>
                  {isPortrait ? 'PRIESTESS LYSSA OPEN' : 'CHAMBER CLEARED — WALK TO PRIESTESS LYSSA OR PRESS [T]'}
                </div>
              )}
            </div>

            {/* Active Terrorized Biome Crimson Stamp */}
            {hud.isTerrorized && (
              <div
                className="rpg-tag-iron"
                style={{
                  fontSize: '9.5px',
                  fontWeight: 700,
                  letterSpacing: '0.9px',
                  padding: '2px 11px',
                  background: 'linear-gradient(90deg, rgba(127,29,29,0.95), rgba(185,28,28,0.92), rgba(127,29,29,0.95))',
                  borderColor: '#f87171',
                  color: '#fef08a',
                  boxShadow: '0 2px 10px rgba(220,38,38,0.45)',
                }}
              >
                ☠ TERRORIZED BIOME • +45% CLASS UNIQUE &amp; ABYSSAL KEY ODDS
              </div>
            )}

            {/* Active Double-or-Nothing Greed Altar Live Countdown Banner */}
            {hud.greedAltar.active && hud.phase === 'playing' && (
              <div
                className="rpg-gold-frame"
                style={{
                  padding: '6px 14px',
                  minWidth: '280px',
                  background: 'linear-gradient(90deg, rgba(127,29,29,0.96), rgba(44,10,12,0.98), rgba(127,29,29,0.96))',
                  borderColor: '#ef4444',
                  boxShadow: '0 0 22px rgba(239, 68, 68, 0.55)',
                  textAlign: 'center',
                }}
              >
                <div style={{ fontFamily: 'var(--font-title)', fontSize: '12px', fontWeight: 700, color: '#fef08a', letterSpacing: '1px' }}>
                  GREED ALTAR • STAY INSIDE BLOOD RING • {Math.ceil(hud.greedAltar.remaining)}s
                </div>
                <div className="rpg-bar-track" style={{ height: '6px', marginTop: '4px' }}>
                  <div
                    style={{
                      width: `${Math.max(0, Math.min(100, (1 - hud.greedAltar.remaining / Math.max(1, hud.greedAltar.duration)) * 100))}%`,
                      height: '100%',
                      background: 'linear-gradient(90deg, #dc2626, #f97316, #fef08a)',
                    }}
                  />
                </div>
              </div>
            )}

            {/* Active Abyssal Breach Tear Live Tier I-IV Tracker */}
            {hud.breachEvent.active && hud.phase === 'playing' && (
              <div
                className="rpg-gold-frame"
                style={{
                  padding: '6px 14px',
                  minWidth: '285px',
                  background: 'linear-gradient(90deg, rgba(76,29,149,0.95), rgba(30,10,58,0.98), rgba(76,29,149,0.95))',
                  borderColor: '#e879f9',
                  boxShadow: '0 0 20px rgba(217, 70, 239, 0.45)',
                  textAlign: 'center',
                }}
              >
                <div style={{ fontFamily: 'var(--font-title)', fontSize: '11.5px', fontWeight: 700, color: '#f5d0fe', letterSpacing: '0.9px' }}>
                  ABYSSAL BREACH • TIER {hud.breachEvent.tier === 4 ? 'IV' : hud.breachEvent.tier === 3 ? 'III' : hud.breachEvent.tier === 2 ? 'II' : 'I'} • {hud.breachEvent.kills} KILLS • {Math.ceil(hud.breachEvent.remaining)}s
                </div>
                <div className="rpg-bar-track" style={{ height: '6px', marginTop: '4px' }}>
                  <div
                    style={{
                      width: `${Math.max(0, Math.min(100, (hud.breachEvent.remaining / Math.max(1, hud.breachEvent.duration)) * 100))}%`,
                      height: '100%',
                      background: 'linear-gradient(90deg, #9333ea, #e879f9, #fef08a)',
                    }}
                  />
                </div>
              </div>
            )}

            {/* Live Covetous Treasure Goblin Alert & Escape Countdown */}
            {hud.activeGoblin && hud.phase === 'playing' && (
              <div
                className="rpg-gold-frame"
                style={{
                  padding: '5px 14px',
                  minWidth: '270px',
                  background: 'linear-gradient(90deg, rgba(120,53,15,0.95), rgba(45,22,8,0.98), rgba(120,53,15,0.95))',
                  borderColor: '#facc15',
                  boxShadow: '0 0 18px rgba(250, 204, 21, 0.5)',
                  textAlign: 'center',
                }}
              >
                <div style={{ fontFamily: 'var(--font-title)', fontSize: '11px', fontWeight: 700, color: '#fef08a', letterSpacing: '0.8px' }}>
                  TREASURE GOBLIN • {hud.activeGoblin.alerted ? `ESCAPES IN ${Math.ceil(hud.activeGoblin.escapeRemaining)}s` : 'TRACK THE GOLDEN GLINT!'}
                </div>
                <div className="rpg-bar-track" style={{ height: '5px', marginTop: '3px' }}>
                  <div
                    style={{
                      width: `${Math.max(0, Math.min(100, (hud.activeGoblin.hp / Math.max(1, hud.activeGoblin.maxHp)) * 100))}%`,
                      height: '100%',
                      background: 'linear-gradient(90deg, #d97706, #facc15, #fef9c3)',
                    }}
                  />
                </div>
              </div>
            )}

            {/* Active Daily Sunken Gauntlet Live Score & Tier Banner */}
            {hud.gauntlet && (
              <div
                className="rpg-tag-iron"
                style={{
                  fontSize: '10px',
                  fontWeight: 700,
                  letterSpacing: '0.8px',
                  padding: '3px 12px',
                  background: 'linear-gradient(90deg, rgba(66,42,16,0.94), rgba(118,74,22,0.94), rgba(66,42,16,0.94))',
                  borderColor: '#d4a857',
                  color: '#f0d794',
                  boxShadow: '0 2px 10px rgba(0,0,0,0.82)',
                }}
              >
                {hud.gauntlet.isOfficial ? 'DAILY GAUNTLET' : 'GAUNTLET PRACTICE'} •{' '}
                {hud.gauntlet.score.toLocaleString()} PTS
                {hud.gauntlet.tier !== 'none' ? ` • ${hud.gauntlet.tier.toUpperCase()}` : ''}
              </div>
            )}

            {/* Active Abyssal Seal Crimson Wax-Seal Stamps */}
            {hud.activeSeals.length > 0 && (
              <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'center', gap: '5px' }}>
                {hud.activeSeals.map((sid) => {
                  const seal = ABYSSAL_SEALS[sid];
                  return (
                    <span
                      key={sid}
                      className="rpg-tag-iron"
                      title={`${seal.name}: ${seal.penalty} | Twist: ${seal.twist} (+${Math.round(seal.goldBonus * 100)}% Gold, +${Math.round(seal.xpBonus * 100)}% XP, +${Math.round(seal.rareLootBonus * 100)}% Relics)`}
                      style={{
                        fontSize: '9px',
                        fontWeight: 700,
                        letterSpacing: '0.7px',
                        padding: '2px 8px',
                        background: 'linear-gradient(180deg, rgba(105,24,20,0.94) 0%, rgba(44,10,9,0.97) 100%)',
                        borderColor: seal.accentColor,
                        color: '#f0d794',
                        cursor: 'help',
                      }}
                    >
                      {seal.shortLabel}
                    </span>
                  );
                })}
              </div>
            )}

            {hud.activeImbuements.length > 0 && !hud.gauntlet && (
              <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'center', gap: '5px' }}>
                {hud.activeImbuements.map((im) => (
                  <span
                    key={im.slot}
                    title={`Active Temple Forge Imbuement (${im.slot.toUpperCase()}): ${im.name} ${im.roman}`}
                    style={{
                      fontSize: '9px',
                      fontWeight: 700,
                      letterSpacing: '0.6px',
                      padding: '2px 7px',
                      borderRadius: '2px',
                      background: 'rgba(16, 13, 11, 0.94)',
                      border: `1px solid ${im.colorHex}`,
                      color: im.colorHex,
                      boxShadow: '0 2px 6px rgba(0,0,0,0.65)',
                      cursor: 'help',
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: '4px',
                    }}
                  >
                    <AnvilIcon size={9} color={im.colorHex} />
                    {im.shortTag} {im.roman}
                  </span>
                ))}
              </div>
            )}

            {/* In-Flow Raid Boss HP Bar (stacks cleanly below Floor/Seals/Imbuements with ZERO overlap!) */}
            {hud.bossSpawned && !hud.bossDefeated && hud.bossMaxHp > 0 && hud.phase === 'playing' && (
              <div
                style={{
                  width: isPortrait ? 'min(88vw, 320px)' : 'min(88vw, 410px)',
                  pointerEvents: 'none',
                  marginTop: '2px',
                }}
              >
                <div
                  className="rpg-gold-frame"
                  style={{
                    padding: isCompactViewport ? '5px 9px' : '7px 13px',
                    backgroundColor: hud.bossPhase === 2 ? 'rgba(34, 10, 11, 0.96)' : 'rgba(18, 13, 11, 0.95)',
                    boxShadow:
                      hud.bossPhase === 2
                        ? '0 0 22px rgba(200, 56, 46, 0.5)'
                        : '0 6px 20px rgba(0, 0, 0, 0.72)',
                    position: 'relative',
                    display: 'flex',
                    alignItems: 'center',
                    gap: isCompactViewport ? '8px' : '11px',
                  }}
                >
                  <BaroqueCorners size={9} />
                  {hud.bossDefId && (
                    <div
                      className="rpg-well"
                      style={{
                        width: isCompactViewport ? '34px' : '44px',
                        height: isCompactViewport ? '34px' : '44px',
                        flexShrink: 0,
                        display: 'grid',
                        placeItems: 'center',
                        borderColor: hud.bossPhase === 2 ? '#c84b3e' : '#9e7840',
                        background: 'radial-gradient(circle, rgba(127,29,29,0.5) 0%, #0d0b0a 85%)',
                      }}
                    >
                      <img
                        src={`assets/sprites/${hud.bossDefId}.png`}
                        alt={hud.bossName}
                        style={{ width: isCompactViewport ? '28px' : '38px', height: isCompactViewport ? '28px' : '38px', objectFit: 'contain' }}
                      />
                    </div>
                  )}
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '3px', gap: '6px', flexWrap: 'wrap' }}>
                      <span
                        style={{
                          display: 'inline-flex',
                          alignItems: 'center',
                          gap: '5px',
                          fontFamily: 'var(--font-title)',
                          fontSize: isCompactViewport ? '11px' : '13px',
                          fontWeight: 700,
                          letterSpacing: '0.6px',
                          color: hud.bossPhase === 2 ? '#f0a69e' : '#de786d',
                        }}
                      >
                        <SkullIcon size={11} color="#c84b3e" />
                        {hud.bossName}
                        {hud.bossPhase === 2 && (
                          <span
                            style={{
                              fontFamily: 'var(--font-ui)',
                              fontSize: '9px',
                              padding: '1px 5px',
                              background: hud.bossPhaseInvuln ? '#785016' : '#8c231e',
                              border: `1px solid ${hud.bossPhaseInvuln ? '#d4a857' : '#de786d'}`,
                              color: '#f5ebd6',
                              letterSpacing: '0.4px',
                            }}
                          >
                            {hud.bossPhaseInvuln ? 'INVULNERABLE' : 'PHASE II'}
                          </span>
                        )}
                      </span>
                      <span style={{ fontSize: '10px', color: '#ebe1cd', fontWeight: 700 }}>
                        {hud.bossHp} / {hud.bossMaxHp}
                      </span>
                    </div>
                    <div className="rpg-bar-track" style={{ height: isCompactViewport ? '8px' : '11px', position: 'relative' }}>
                      <div
                        style={{
                          width: `${Math.max(0, (hud.bossHp / hud.bossMaxHp) * 100)}%`,
                          height: '100%',
                          background:
                            hud.bossPhase === 2
                              ? 'linear-gradient(90deg, #7f1d1d, #dc2626, #e6c16c)'
                              : 'linear-gradient(90deg, #7f1d1d, #b8332a, #de8747)',
                          transition: 'width 120ms linear',
                        }}
                      />
                      <div
                        style={{
                          position: 'absolute',
                          left: '50%',
                          top: 0,
                          bottom: 0,
                          width: '2px',
                          background: '#d4a857',
                          opacity: 0.85,
                        }}
                      />
                    </div>
                  </div>
                </div>
              </div>
            )}

            {/* In-Flow Compact Touch Combat Toast Strip (never collides with Boss Bar!) */}
            {touchControlsActive && isCompactViewport && serverLog.length > 0 && (
              <div
                style={{
                  width: 'min(88vw, 330px)',
                  display: 'flex',
                  flexDirection: 'column',
                  alignItems: 'center',
                  gap: '2px',
                  pointerEvents: 'none',
                  marginTop: '1px',
                }}
              >
                {serverLog.slice(-2).map((line) => (
                  <div
                    key={line.id}
                    style={{
                      background: 'rgba(11, 9, 8, 0.84)',
                      border: `1px solid ${
                        line.tone === 'loot'
                          ? 'rgba(212, 168, 87, 0.55)'
                          : line.tone === 'raid' || line.tone === 'danger'
                            ? 'rgba(200, 75, 62, 0.65)'
                            : 'rgba(120, 104, 84, 0.4)'
                      }`,
                      padding: '2px 8px',
                      fontSize: '10px',
                      color:
                        line.tone === 'loot'
                          ? 'var(--log-loot)'
                          : line.tone === 'raid' || line.tone === 'danger'
                            ? 'var(--log-raid)'
                            : '#e6dcc8',
                      textShadow: '1px 1px 2px #000',
                      maxWidth: '100%',
                      whiteSpace: 'nowrap',
                      overflow: 'hidden',
                      textOverflow: 'ellipsis',
                    }}
                  >
                    {line.text}
                  </div>
                ))}
              </div>
            )}

            {hud.bossDefeated && !hud.greedAltar.active && hud.phase === 'playing' && (
              <button
                type="button"
                onClick={onOpenShrine}
                className="rpg-gold-frame rpg-cta"
                style={{
                  padding: isCompactViewport ? '7px 12px' : '9px 22px',
                  background: 'linear-gradient(180deg, #166534 0%, #14532d 100%)',
                  color: '#fef08a',
                  fontSize: isCompactViewport ? '9.5px' : '11px',
                  cursor: 'pointer',
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '7px',
                  boxShadow: '0 0 20px rgba(74, 222, 128, 0.45)',
                }}
              >
                <StarIcon size={12} color="#fef08a" />
                {touchControlsActive
                  ? 'PRIESTESS LYSSA SHRINE'
                  : 'PRIESTESS LYSSA SHRINE (WALK IN OR [T])'}
              </button>
            )}
          </div>

          {/* TOP-RIGHT: Compact Pixel Icon Bar + Compass Minimap + Unified Gear/Skills Panel */}
          <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-end', gap: '6px', pointerEvents: 'auto' }}>
            <div style={{ display: 'flex', gap: '4px' }}>
              <button
                type="button"
                onClick={() => onControlsOpenChange(!controlsOpen)}
                className="rpg-icon-btn"
                title="Quick Controls Reference (Pauses Game)"
              >
                <HelpIcon size={14} color={controlsOpen ? '#4ade80' : '#f0c75e'} />
              </button>
              <button
                type="button"
                onClick={onToggleMute}
                className="rpg-icon-btn"
                title={muted ? 'Unmute Audio' : 'Mute Audio'}
              >
                <SoundIcon size={14} muted={muted} />
              </button>
              <button
                type="button"
                onClick={() => setPanelOpen((v) => !v)}
                className="rpg-icon-btn"
                title={panelOpen ? 'Collapse Side Panel' : 'Expand Side Panel'}
              >
                <MapIcon size={14} color={panelOpen ? '#f0c75e' : '#e2dce9'} />
              </button>
              <button
                type="button"
                onClick={onTogglePause}
                className="rpg-icon-btn"
                title="Pause / Settings (ESC)"
              >
                <GearIcon size={14} />
              </button>
            </div>

            {controlsOpen && (
              <div
                className="rpg-gold-frame"
                style={{
                  width: '295px',
                  padding: '10px 12px',
                  backgroundColor: 'rgba(14, 12, 10, 0.98)',
                  fontFamily: 'var(--font-ui)',
                  fontSize: '12px',
                  color: '#ebe1cd',
                  lineHeight: 1.4,
                  boxShadow: '0 10px 28px rgba(0,0,0,0.85)',
                }}
              >
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '6px' }}>
                  <span style={{ fontFamily: 'var(--font-title)', fontSize: '14px', fontWeight: 700, color: 'var(--ui-gold-bright)' }}>
                    QUICK CONTROLS
                  </span>
                  <span style={{ fontSize: '10px', fontWeight: 700, color: '#4ade80', border: '1px solid #4ade80', padding: '1px 6px' }}>
                    GAME PAUSED
                  </span>
                </div>
                <div>• <strong>WASD / Arrows</strong>: Move &amp; Dodge</div>
                <div>• <strong>LMB / TAB</strong>: Lock &amp; Cycle Target</div>
                <div>• <strong>{keybindPreset === 'compact' ? '1–4 / Q E R F' : '1–8'}</strong>: Combat Spells • <strong>SPACE / RMB</strong>: Heal</div>
                <div>• <strong>{keybindPreset === 'compact' ? 'Z / X' : 'Q / E'}</strong>: Health / Mana Potions</div>
                <div>• <strong>T / Walk / 0.6s</strong>: Unseal Chests, Graves &amp; Boss Shrine</div>
                <div>• <strong>{keybindPreset === 'compact' ? 'C / 5' : 'X / C'}</strong>: Fireball / Arcane Wall Runes</div>
                <div>• <strong>V</strong>: Purify • <strong>{keybindPreset === 'compact' ? 'G' : 'F'}</strong>: Radiant Lantern • <strong>SHIFT</strong>: Haste</div>
                <div>• <strong>ENTER</strong>: Toggle Chat • <strong>ESC</strong>: Pause Tome</div>
                <button
                  type="button"
                  onClick={() => onControlsOpenChange(false)}
                  className="rpg-gold-frame"
                  style={{
                    marginTop: '8px',
                    width: '100%',
                    padding: '6px 0',
                    background: 'rgba(200,155,60,0.16)',
                    color: '#fef08a',
                    fontSize: '11px',
                    fontWeight: 700,
                    cursor: 'pointer',
                  }}
                >
                  RESUME COMBAT
                </button>
              </div>
            )}

            {panelOpen && (
              <div
                className="rpg-iron-panel"
                style={{
                  padding: '8px',
                  width: '214px',
                  maxWidth: 'calc(100vw - 28px)',
                  maxHeight: 'calc(100dvh - 58px)',
                  overflowY: 'auto',
                  flexShrink: 0,
                  display: 'flex',
                  flexDirection: 'column',
                  gap: '7px',
                  position: 'relative',
                }}
              >
                <BaroqueCorners size={8} />
                {/* Rich Gothic Stat & Resistance Tooltip for Hovered Equipment / Backpack Items */}
                {hoveredItem && (() => {
                  const item = hoveredItem.def;
                  const s = item.stats ?? {};
                  const statBadges: Array<{ text: string; color: string }> = [];
                  if (s.attackBonus) statBadges.push({ text: `+${s.attackBonus} ATK`, color: '#f87171' });
                  if (s.armor) statBadges.push({ text: `+${s.armor} ARM`, color: '#cbd5e1' });
                  if (s.shieldDef) statBadges.push({ text: `+${s.shieldDef} DEF`, color: '#93c5fd' });
                  if (s.magicLevelBonus) statBadges.push({ text: `+${s.magicLevelBonus} ML`, color: '#c084fc' });
                  if (s.speedBonus) statBadges.push({ text: `+${s.speedBonus} SPD`, color: '#38bdf8' });
                  if (s.maxHpBonus) statBadges.push({ text: `+${s.maxHpBonus} HP`, color: '#4ade80' });
                  if (s.maxManaBonus) statBadges.push({ text: `+${s.maxManaBonus} MP`, color: '#60a5fa' });
                  if (s.fireResist) statBadges.push({ text: `FIRE RES +${Math.round(s.fireResist * 100)}%`, color: '#fb923c' });
                  if (s.earthResist) statBadges.push({ text: `EARTH RES +${Math.round(s.earthResist * 100)}%`, color: '#4ade80' });
                  if (s.deathResist) statBadges.push({ text: `DEATH RES +${Math.round(s.deathResist * 100)}%`, color: '#d8b4fe' });
                  if (s.energyResist) statBadges.push({ text: `ENERGY RES +${Math.round(s.energyResist * 100)}%`, color: '#38bdf8' });
                  if (s.physicalResist) statBadges.push({ text: `PHYS RES +${Math.round(s.physicalResist * 100)}%`, color: '#e2e8f0' });
                  if (s.grantsStealth) statBadges.push({ text: 'STEALTH CLOAK', color: '#a855f7' });
                  if (s.magicShieldOnEquip) statBadges.push({ text: 'ARCANE SHIELD', color: '#60a5fa' });
                  if (s.protectsLootOnDeath) statBadges.push({ text: 'SAVES LOOT ON DEATH', color: '#facc15' });
                  if (s.preventsDrunk) statBadges.push({ text: 'ANTI-DRUNK', color: '#fde047' });

                  const diffs =
                    hoveredItem.isFromBag && item.category === 'equipment' && item.slot
                      ? computeStatDiffs(
                          item,
                          hud.equipment[item.slot] ? getItemDef(hud.equipment[item.slot]!) : undefined,
                        )
                      : [];

                  return (
                    <div
                      className="rpg-gold-frame"
                      style={{
                        position: 'fixed',
                        right: '234px',
                        top: `${Math.max(54, Math.min((typeof window !== 'undefined' ? window.innerHeight : 800) - 240, hoveredItem.topPx - 12))}px`,
                        width: '264px',
                        padding: '10px 12px',
                        backgroundColor: 'rgba(14, 11, 9, 0.98)',
                        pointerEvents: 'none',
                        zIndex: 60,
                        boxShadow: '0 10px 28px rgba(0,0,0,0.88)',
                      }}
                    >
                      <BaroqueCorners size={8} />
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '6px' }}>
                        <span style={{ fontFamily: 'var(--font-title)', fontSize: '13px', fontWeight: 700, color: item.colorHex }}>
                          {item.name}
                        </span>
                        <span
                          style={{
                            fontSize: '8px',
                            padding: '1px 5px',
                            border: `1px solid ${RARITY_BORDER[item.rarity] ?? '#5c5566'}`,
                            color: RARITY_BORDER[item.rarity] ?? '#d4cedb',
                            textTransform: 'uppercase',
                          }}
                        >
                          {item.rarity}
                        </span>
                      </div>
                      <div style={{ fontSize: '9px', color: '#9c92aa', marginTop: '2px', textTransform: 'uppercase', display: 'flex', alignItems: 'center', gap: '5px', flexWrap: 'wrap' }}>
                        <span>
                          {item.slot ? `${item.slot} • ` : ''}
                          {item.category}
                          {item.shopPrice > 0 ? ` • ${item.shopPrice} gp` : ''}
                        </span>
                        {item.category === 'equipment' && (
                          <span
                            style={{
                              fontSize: '8px',
                              fontWeight: 700,
                              padding: '0 4px',
                              border: `1px solid ${canVocationEquip(hud.vocationId, item.id, hud.equipment).ok ? '#c89b3c' : '#ef4444'}`,
                              color: canVocationEquip(hud.vocationId, item.id, hud.equipment).ok ? '#f3d078' : '#fca5a5',
                            }}
                          >
                            {formatVocationReqLabel(item)}
                          </span>
                        )}
                      </div>

                      {statBadges.length > 0 && (
                        <div style={{ display: 'flex', flexWrap: 'wrap', gap: '4px', marginTop: '6px' }}>
                          {statBadges.map((b) => (
                            <span
                              key={b.text}
                              style={{
                                fontSize: '9px',
                                padding: '1px 5px',
                                background: 'rgba(28, 22, 38, 0.92)',
                                border: `1px solid ${b.color}55`,
                                color: b.color,
                                fontWeight: 600,
                              }}
                            >
                              {b.text}
                            </span>
                          ))}
                        </div>
                      )}

                      {item.uniqueSummary && (
                        <div
                          style={{
                            marginTop: '6px',
                            padding: '5px 7px',
                            background: 'rgba(120, 53, 15, 0.25)',
                            border: '1px solid rgba(251, 191, 36, 0.5)',
                            fontSize: '11px',
                            lineHeight: 1.35,
                          }}
                        >
                          <div style={{ color: '#fde68a', fontWeight: 600 }}>{item.uniqueSummary}</div>
                          {item.uniqueTradeoff && (
                            <div style={{ color: '#fca5a5', fontSize: '10px', marginTop: '2px' }}>{item.uniqueTradeoff}</div>
                          )}
                        </div>
                      )}

                      <div style={{ fontFamily: 'var(--font-lore)', fontSize: '14px', color: '#ddd0ba', marginTop: '6px', lineHeight: 1.3 }}>
                        {item.description}
                      </div>

                      {hoveredItem.isFromBag &&
                        item.category === 'equipment' &&
                        !canVocationEquip(hud.vocationId, item.id, hud.equipment).ok && (
                          <div
                            style={{
                              marginTop: '6px',
                              padding: '4px 6px',
                              background: 'rgba(127, 29, 29, 0.45)',
                              border: '1px solid rgba(239, 68, 68, 0.6)',
                              color: '#fecaca',
                              fontSize: '10px',
                              lineHeight: 1.3,
                            }}
                          >
                            {canVocationEquip(hud.vocationId, item.id, hud.equipment).reason}
                          </div>
                        )}

                      {(() => {
                        const rset = getItemRelicSet(item.id);
                        if (!rset) return null;
                        const worn = countEquippedSetPieces(hud.equipment, rset.id);
                        const isActive = worn >= 2;
                        return (
                          <div
                            style={{
                              borderTop: '1px solid rgba(200,155,60,0.28)',
                              paddingTop: '5px',
                              marginTop: '6px',
                              fontSize: '9.5px',
                            }}
                          >
                            <div style={{ display: 'flex', justifyContent: 'space-between', color: rset.accentColor, fontWeight: 700 }}>
                              <span>SET: {rset.name.toUpperCase()}</span>
                              <span style={{ color: isActive ? '#4ade80' : '#9c92aa' }}>
                                {worn}/2 {isActive ? '✦ ACTIVE' : ''}
                              </span>
                            </div>
                            <div style={{ color: isActive ? '#86efac' : '#9c92aa', marginTop: '2px', lineHeight: 1.25 }}>
                              (2pc) {rset.bonus2pcLabel}
                            </div>
                          </div>
                        );
                      })()}

                      {hoveredItem.isFromBag && item.category === 'equipment' && item.slot && (
                        <div style={{ borderTop: '1px solid rgba(200,155,60,0.28)', paddingTop: '5px', marginTop: '6px', display: 'flex', flexWrap: 'wrap', gap: '6px', fontSize: '9px' }}>
                          {diffs.map((d) => (
                            <span key={d.label} style={{ color: d.delta > 0 ? '#4ade80' : '#f87171', fontWeight: 700 }}>
                              {d.delta > 0 ? `+${d.delta}` : d.delta} {d.label}
                            </span>
                          ))}
                          <span style={{ color: '#f0c75e', width: '100%' }}>Click in Backpack to equip</span>
                        </div>
                      )}
                    </div>
                  );
                })()}

                {/* Compass-Framed Live Minimap */}
                <div style={{ position: 'relative' }}>
                  <div
                    className="rpg-well"
                    style={{
                      padding: '2px',
                      borderColor: '#c89b3c',
                      boxShadow: 'inset 0 0 8px rgba(0,0,0,0.9)',
                    }}
                  >
                    <canvas
                      ref={minimapRef}
                      width={194}
                      height={104}
                      style={{ display: 'block', width: '194px', height: '104px', imageRendering: 'pixelated' }}
                    />
                  </div>
                  <span
                    style={{
                      position: 'absolute',
                      top: '-1px',
                      left: '50%',
                      transform: 'translateX(-50%)',
                      fontFamily: 'var(--font-title)',
                      fontSize: '9px',
                      fontWeight: 700,
                      color: '#f0d794',
                      background: '#14110f',
                      padding: '0 5px',
                      border: '1px solid #9e7840',
                    }}
                  >
                    N
                  </span>
                </div>

                {/* Unified Side Panel Tabs: GEAR | SKILLS */}
                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '4px' }}>
                  <button
                    type="button"
                    onClick={() => setSideTab('gear')}
                    className={sideTab === 'gear' ? 'rpg-btn-brass' : 'rpg-btn-iron'}
                    style={{
                      padding: '5px 4px',
                      fontFamily: 'var(--font-title)',
                      fontSize: '9px',
                      fontWeight: 700,
                      letterSpacing: '0.6px',
                      display: 'inline-flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      gap: '5px',
                    }}
                  >
                    <SwordIcon size={11} color={sideTab === 'gear' ? '#f0d794' : '#a89982'} />
                    GEAR
                  </button>
                  <button
                    type="button"
                    onClick={() => setSideTab('skills')}
                    className={sideTab === 'skills' ? 'rpg-btn-brass' : 'rpg-btn-iron'}
                    style={{
                      padding: '5px 4px',
                      fontFamily: 'var(--font-title)',
                      fontSize: '9px',
                      fontWeight: 700,
                      letterSpacing: '0.6px',
                      display: 'inline-flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      gap: '5px',
                    }}
                  >
                    <StarIcon size={11} color={sideTab === 'skills' ? '#f0d794' : '#a89982'} />
                    SKILLS
                  </button>
                </div>

                {sideTab === 'gear' ? (
                  <>
                    {/* Clean 6-Slot Visual Paper-Doll (matching Temple 1:1!) */}
                    <div>
                      <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '11px', fontWeight: 700, color: '#d4c6ae', marginBottom: '4px' }}>
                        <span>EQUIPMENT</span>
                        <span
                          style={{ color: '#e6c16c', cursor: 'help' }}
                          title={`ARM reduces incoming physical hit damage; DEF determines Shield block strength against up to ${hud.stats.maxShieldTargets} surrounding attackers per cycle.`}
                        >
                          ARM {hud.stats.armor} • DEF {hud.stats.shieldDef}
                        </span>
                      </div>
                      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: '4px' }}>
                        {PAPER_DOLL_SLOTS.map((slot) => {
                          const itemId = hud.equipment[slot];
                          const def = itemId ? getItemDef(itemId) : undefined;
                          return (
                            <div
                              key={slot}
                              className="rpg-slot"
                              onMouseEnter={(e) =>
                                def && setHoveredItem({ def, isFromBag: false, topPx: e.currentTarget.getBoundingClientRect().top })
                              }
                              onMouseLeave={() => setHoveredItem(null)}
                              style={{
                                height: '42px',
                                display: 'grid',
                                placeItems: 'center',
                                borderColor: def ? RARITY_BORDER[def.rarity] : undefined,
                                cursor: def ? 'help' : 'default',
                              }}
                            >
                              {def ? (
                                <img
                                  src={getItemIconUrl(def.id)}
                                  alt={def.name}
                                  style={{ width: '34px', height: '34px', objectFit: 'contain' }}
                                />
                              ) : (
                                <span style={{ fontSize: '9.5px', fontWeight: 700, letterSpacing: '0.5px', color: '#6b5e4f' }}>
                                  {slot.slice(0, 4).toUpperCase()}
                                </span>
                              )}
                            </div>
                          );
                        })}
                      </div>
                    </div>

                    {(() => {
                      const gearStacks = hud.backpack.filter((s) => getItemDef(s.itemId)?.category === 'equipment');
                      const supplyStacks = hud.backpack.filter((s) => getItemDef(s.itemId)?.category !== 'equipment');
                      return (
                        <div>
                          {gearStacks.length > 0 && (
                            <div style={{ marginBottom: '6px' }}>
                              <div style={{ fontSize: '10.5px', fontWeight: 700, color: '#f3d078', marginBottom: '3px' }}>
                                GEAR (CLICK TO EQUIP)
                              </div>
                              <div className="rpg-well" style={{ padding: '4px', maxHeight: '76px', overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: '3px' }}>
                                {gearStacks.map((stack) => {
                                  const def = getItemDef(stack.itemId);
                                  if (!def) return null;
                                  const canEq = canVocationEquip(hud.vocationId, stack.itemId, hud.equipment).ok;
                                  return (
                                    <button
                                      key={stack.itemId}
                                      type="button"
                                      onClick={() => onEquipFromBackpack(stack.itemId)}
                                      onMouseEnter={(e) =>
                                        setHoveredItem({ def, isFromBag: true, topPx: e.currentTarget.getBoundingClientRect().top })
                                      }
                                      onMouseLeave={() => setHoveredItem(null)}
                                      style={{
                                        background: '#1c1713',
                                        border: `1px solid ${canEq ? RARITY_BORDER[def.rarity] : 'rgba(239, 68, 68, 0.45)'}`,
                                        padding: '4px 6px',
                                        display: 'flex',
                                        justifyContent: 'space-between',
                                        alignItems: 'center',
                                        fontSize: '11px',
                                        color: canEq ? def.colorHex : '#fca5a5',
                                        opacity: canEq ? 1 : 0.62,
                                        cursor: canEq ? 'pointer' : 'not-allowed',
                                        textAlign: 'left',
                                      }}
                                    >
                                      <span style={{ display: 'flex', alignItems: 'center', gap: '6px', overflow: 'hidden' }}>
                                        <img
                                          src={getItemIconUrl(stack.itemId)}
                                          alt={def.name}
                                          style={{ width: '18px', height: '18px', objectFit: 'contain', flexShrink: 0 }}
                                        />
                                        <span style={{ whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                                          {def.name}
                                        </span>
                                      </span>
                                      <span style={{ color: canEq ? '#e2dce9' : '#fca5a5', marginLeft: '4px', fontSize: canEq ? '11px' : '9px' }}>
                                        {canEq ? `x${stack.count}` : 'ALT'}
                                      </span>
                                    </button>
                                  );
                                })}
                              </div>
                            </div>
                          )}

                          <div style={{ fontSize: '10.5px', fontWeight: 700, color: '#c4bcd0', marginBottom: '3px' }}>
                            SUPPLIES &amp; RUNES
                          </div>
                          <div className="rpg-well" style={{ padding: '4px', maxHeight: gearStacks.length > 0 ? '86px' : '128px', overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: '3px' }}>
                            {supplyStacks.map((stack) => {
                              const def = getItemDef(stack.itemId);
                              if (!def) return null;
                              return (
                                <div
                                  key={stack.itemId}
                                  onMouseEnter={(e) =>
                                    setHoveredItem({ def, isFromBag: true, topPx: e.currentTarget.getBoundingClientRect().top })
                                  }
                                  onMouseLeave={() => setHoveredItem(null)}
                                  style={{
                                    background: 'rgba(17, 14, 12, 0.78)',
                                    border: '1px solid #302922',
                                    padding: '4px 6px',
                                    display: 'flex',
                                    justifyContent: 'space-between',
                                    alignItems: 'center',
                                    fontSize: '11px',
                                    color: def.colorHex,
                                    cursor: 'help',
                                  }}
                                >
                                  <span style={{ display: 'flex', alignItems: 'center', gap: '6px', overflow: 'hidden' }}>
                                    <img
                                      src={getItemIconUrl(stack.itemId)}
                                      alt={def.name}
                                      style={{ width: '18px', height: '18px', objectFit: 'contain', flexShrink: 0 }}
                                    />
                                    <span style={{ whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                                      {def.name}
                                    </span>
                                  </span>
                                  <span style={{ color: '#e2dce9', marginLeft: '4px' }}>x{stack.count}</span>
                                </div>
                              );
                            })}
                          </div>
                        </div>
                      );
                    })()}
                  </>
                ) : (
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '7px' }}>
                    <div className="rpg-well" style={{ padding: '7px', display: 'flex', flexDirection: 'column', gap: '6px' }}>
                      <div style={{ fontSize: '9px', color: 'var(--ui-gold-bright)' }}>COMBAT SKILLS (LIVE)</div>
                      {hud.vocationId === 'paladin' ? (
                        <SkillBarRow
                          label="Distance Fighting"
                          value={hud.stats.distanceSkill}
                          progress={hud.skillProgress.distance}
                          color="#facc15"
                        />
                      ) : (
                        <SkillBarRow
                          label="Melee Fighting"
                          value={hud.stats.meleeSkill}
                          progress={hud.skillProgress.melee}
                          color="#ef4444"
                        />
                      )}
                      <SkillBarRow
                        label="Shielding"
                        value={hud.stats.shieldingSkill}
                        progress={hud.skillProgress.shielding}
                        color="#94a3b8"
                      />
                      <SkillBarRow
                        label="Magic Level"
                        value={hud.stats.magicLevel}
                        progress={hud.skillProgress.magicLevel}
                        color={hud.vocationId === 'druid' ? '#38bdf8' : '#a855f7'}
                      />
                    </div>

                    <div className="rpg-well" style={{ padding: '7px', display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '5px', fontSize: '9px' }}>
                      <div style={{ color: '#cbd5e1' }}>ARMOR: <strong style={{ color: '#fff' }}>{hud.stats.armor}</strong></div>
                      <div style={{ color: '#cbd5e1' }}>SHIELD: <strong style={{ color: '#fff' }}>{hud.stats.shieldDef}</strong></div>
                      <div style={{ color: '#38bdf8' }}>SPEED: <strong style={{ color: '#fff' }}>{Math.round(hud.stats.speed)}</strong></div>
                      <div style={{ color: '#facc15' }}>CD: <strong style={{ color: '#fff' }}>{Math.round(hud.stats.cooldownMult * 100)}%</strong></div>
                    </div>

                    <div className="rpg-well" style={{ padding: '7px', display: 'flex', flexDirection: 'column', gap: '4px', fontSize: '9px' }}>
                      <div style={{ color: '#b5acc2' }}>RESISTANCES</div>
                      <div style={{ display: 'flex', justifyContent: 'space-between', color: '#fb923c' }}>
                        <span>Fire Resist</span>
                        <strong>{Math.round(hud.stats.fireResist * 100)}%</strong>
                      </div>
                      <div style={{ display: 'flex', justifyContent: 'space-between', color: '#4ade80' }}>
                        <span>Poison / Earth</span>
                        <strong>{Math.round(hud.stats.earthResist * 100)}%</strong>
                      </div>
                      <div style={{ display: 'flex', justifyContent: 'space-between', color: '#e2e8f0' }}>
                        <span>Physical Ward</span>
                        <strong>{Math.round(hud.stats.physicalResist * 100)}%</strong>
                      </div>
                      <div style={{ display: 'flex', justifyContent: 'space-between', color: '#c084fc' }}>
                        <span>Death Ward</span>
                        <strong>{Math.round(hud.stats.deathResist * 100)}%</strong>
                      </div>
                      <div style={{ display: 'flex', justifyContent: 'space-between', color: '#38bdf8' }}>
                        <span>Energy Ward</span>
                        <strong>{Math.round(hud.stats.energyResist * 100)}%</strong>
                      </div>
                    </div>

                    {(() => {
                      const wornSets = RELIC_SET_LIST.map((s) => ({
                        def: s,
                        count: countEquippedSetPieces(hud.equipment, s.id),
                      })).filter((entry) => entry.count > 0);
                      if (wornSets.length === 0) return null;
                      return (
                        <div className="rpg-well" style={{ padding: '6px', fontSize: '9px', display: 'flex', flexDirection: 'column', gap: '4px' }}>
                          <div style={{ color: 'var(--ui-gold-bright)' }}>RELIC SETS</div>
                          {wornSets.map(({ def, count }) => {
                            const active = count >= 2;
                            return (
                              <div key={def.id} style={{ lineHeight: 1.25 }}>
                                <div style={{ display: 'flex', justifyContent: 'space-between', color: def.accentColor, fontWeight: 700 }}>
                                  <span>{def.name}</span>
                                  <span style={{ color: active ? '#4ade80' : '#9c92aa' }}>
                                    {count}/2{active ? ' ✦' : ''}
                                  </span>
                                </div>
                                <div style={{ color: active ? '#86efac' : '#8a809c', fontSize: '8.5px' }}>
                                  {RELIC_SETS[def.id].bonus2pcLabel}
                                </div>
                              </div>
                            );
                          })}
                        </div>
                      );
                    })()}

                    {activeUpgrades.length > 0 && (
                      <div className="rpg-well" style={{ padding: '6px', maxHeight: '86px', overflowY: 'auto', fontSize: '9px' }}>
                        <div style={{ color: 'var(--ui-gold-bright)', marginBottom: '3px' }}>ACTIVE MASTERIES</div>
                        {activeUpgrades.map(([uid, count]) => {
                          const def = UPGRADES.find((u) => u.id === uid);
                          const isKs = Boolean(def?.isKeystone);
                          return (
                            <div
                              key={uid}
                              style={{
                                display: 'flex',
                                justifyContent: 'space-between',
                                color: isKs ? '#fef08a' : '#d4cedb',
                                fontWeight: isKs ? 700 : 400,
                                marginBottom: '2px',
                              }}
                            >
                              <span>{def?.name ?? uid}</span>
                              <span style={{ color: '#d4a857' }}>{isKs ? 'KEYSTONE' : `${count}×`}</span>
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </div>
                )}
              </div>
            )}
          </div>
        </div>

        {/* BOTTOM-LEFT: Auto-Scrolling Translucent Combat Chronicle + Enter-Toggle Chat Input */}
        {!(touchControlsActive && isCompactViewport) && (
          <div className="rpg-combat-chronicle" style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-start', gap: '5px' }}>
            <div
              ref={logContainerRef}
              className="rpg-chronicle"
              style={{
                width: '100%',
                maxHeight: '116px',
                overflowY: 'auto',
                padding: '8px 10px',
                fontFamily: 'var(--font-lore)',
                fontSize: '13.5px',
                lineHeight: 1.28,
                pointerEvents: 'auto',
                maskImage: serverLog.length > 5 ? undefined : 'none',
                WebkitMaskImage: serverLog.length > 5 ? undefined : 'none',
              }}
            >
              {serverLog.slice(-14).map((line) => (
                <div
                  key={line.id}
                  style={{
                    color:
                      line.tone === 'loot'
                        ? 'var(--log-loot)'
                        : line.tone === 'raid' || line.tone === 'danger'
                          ? 'var(--log-raid)'
                          : line.text.startsWith('Unlocked')
                            ? 'var(--log-spell)'
                            : line.text.startsWith(`${heroName}:`)
                              ? '#fef08a'
                              : 'var(--log-system)',
                    textShadow: '1px 1px 2px #000',
                    marginBottom: '2px',
                    wordBreak: 'break-word',
                  }}
                >
                  {line.text}
                </div>
              ))}
            </div>

            {chatOpen ? (
              <div
                className="rpg-cathedral-bar"
                style={{
                  width: '100%',
                  padding: '5px 8px',
                  display: 'flex',
                  alignItems: 'center',
                  gap: '6px',
                  pointerEvents: 'auto',
                }}
              >
                <span style={{ fontSize: '10px', fontWeight: 700, color: '#f3d078' }}>SAY:</span>
                <input
                  ref={chatInputRef}
                  type="text"
                  value={chatText}
                  onChange={(e) => setChatText(e.target.value)}
                  onBlur={() => onChatOpenChange(false)}
                  maxLength={96}
                  placeholder="Type message... [Enter] Send / Close"
                  style={{
                    flex: 1,
                    background: 'transparent',
                    border: 'none',
                    color: '#fef08a',
                    fontFamily: 'var(--font-ui)',
                    fontSize: '12px',
                    outline: 'none',
                  }}
                />
              </div>
            ) : (
              <div
                style={{
                  fontSize: '11px',
                  color: '#e2dce9',
                  background: 'rgba(12, 9, 18, 0.72)',
                  border: '1px solid rgba(200,155,60,0.32)',
                  padding: '2px 8px',
                  textShadow: '0 1px 2px #000',
                }}
              >
                Press <strong>[Enter]</strong> to chat
              </div>
            )}
          </div>
        )}
      </div>

      {/* Unmistakable Shield Break Alert Banner when surrounded by 3+ enemies */}
      {hud.phase === 'playing' && hud.shieldedHitsThisCycle > hud.stats.maxShieldTargets && (
        <div
          style={{
            position: 'fixed',
            left: '50%',
            bottom: touchControlsActive ? (isPortrait ? '248px' : '126px') : '158px',
            transform: 'translateX(-50%)',
            zIndex: 19,
            pointerEvents: 'none',
            maxWidth: 'min(92vw, 560px)',
          }}
        >
          <div
            style={{
              padding: '6px 14px',
              background: 'rgba(127, 29, 29, 0.94)',
              border: '1.5px solid #f87171',
              color: '#fef08a',
              fontFamily: 'var(--font-title)',
              fontSize: isCompactViewport ? '11px' : '13px',
              fontWeight: 700,
              letterSpacing: '0.7px',
              display: 'inline-flex',
              alignItems: 'center',
              justifyContent: 'center',
              textAlign: 'center',
              gap: '7px',
              boxShadow: '0 0 22px rgba(239, 68, 68, 0.75)',
              whiteSpace: 'normal',
            }}
          >
            <ShieldIcon size={14} color="#fecaca" />
            SHIELD SHATTERED! MOVE AWAY FROM THE SWARM!
          </div>
        </div>
      )}

      {/* Proximity Interact Banner for Cursed Strongboxes & Dungeon Buff Shrines */}
      {hud.nearestPropLabel && hud.phase === 'playing' && (
        <div
          style={{
            position: 'fixed',
            left: '50%',
            bottom: touchControlsActive ? (isPortrait ? '210px' : '94px') : '126px',
            transform: 'translateX(-50%)',
            zIndex: 18,
            pointerEvents: 'none',
            maxWidth: 'min(92vw, 560px)',
          }}
        >
          <div
            className="rpg-cathedral-bar"
            style={{
              padding: '6px 14px',
              fontSize: isCompactViewport ? '10px' : '11.5px',
              fontWeight: 700,
              color:
                hud.nearestPropKind === 'cursed_chest' || hud.nearestPropKind === 'tombstone'
                  ? '#fca5a5'
                  : '#fef08a',
              borderColor:
                hud.nearestPropKind === 'cursed_chest' || hud.nearestPropKind === 'tombstone'
                  ? '#ef4444'
                  : '#f0c75e',
              letterSpacing: '0.5px',
              textAlign: 'center',
              whiteSpace: 'normal',
            }}
          >
            {hud.nearestPropKind === 'cursed_chest'
              ? touchControlsActive
                ? `STAND INSIDE RING (0.6s) — UNSEAL ${hud.nearestPropLabel.toUpperCase()} (AMBUSH!)`
                : `STAND INSIDE RING (0.6s) OR PRESS [T] — UNSEAL ${hud.nearestPropLabel.toUpperCase()} (AMBUSH!)`
              : hud.nearestPropKind === 'tombstone'
                ? touchControlsActive
                  ? `STAND INSIDE RING (0.6s) — DISTURB ${hud.nearestPropLabel.toUpperCase()} (GUARDIAN AMBUSH!)`
                  : `STAND INSIDE RING (0.6s) OR PRESS [T] — DISTURB ${hud.nearestPropLabel.toUpperCase()} (ELITE GUARDIAN AMBUSH!)`
                : hud.nearestPropKind === 'boss_bell'
                  ? touchControlsActive
                    ? `STAND INSIDE RING — RING ${hud.nearestPropLabel.toUpperCase()} (SUMMON BOSS)`
                    : `STAND INSIDE RING OR PRESS [T] — RING ${hud.nearestPropLabel.toUpperCase()} (SUMMON BOSS)`
                  : hud.nearestPropKind === 'waygate'
                    ? `HOLD INSIDE RING (5s) — EXTRACT VIA ${hud.nearestPropLabel.toUpperCase()}`
                    : hud.nearestPropKind === 'crypt_brazier'
                      ? `WALK ONTO BRAZIER — IGNITE ${hud.nearestPropLabel.toUpperCase()}`
                      : touchControlsActive
                        ? `WALK ONTO BASIN — ACTIVATE ${hud.nearestPropLabel.toUpperCase()}`
                        : `WALK ONTO BASIN OR PRESS [T] — ACTIVATE ${hud.nearestPropLabel.toUpperCase()}`}
          </div>
        </div>
      )}

      {/* BOTTOM CONTROLS: Desktop Baroque Action Bar OR Landscape Mobile Twin-Thumb Touch HUD */}
      {touchControlsActive ? (
        <MobileControls
          hud={hud}
          isPortrait={isPortrait}
          playerWorldPos={() => ({
            x: simRef.current?.player.x ?? 0,
            y: simRef.current?.player.y ?? 0,
          })}
          onVirtualMove={onVirtualMove}
          onTapLockScreen={onTapLockScreen}
          onCycleTarget={onCycleTarget}
          onTriggerAction={onTriggerAction}
          onAimPreview={onAimPreview}
        />
      ) : (
        <ActionBar hud={hud} keybindPreset={keybindPreset} onTriggerAction={(id) => onTriggerAction(id)} />
      )}
    </>
  );
}

function SkillBarRow({
  label,
  value,
  progress,
  color,
}: {
  label: string;
  value: number;
  progress: number;
  color: string;
}) {
  return (
    <div>
      <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '9px', marginBottom: '2px' }}>
        <span style={{ color: '#d4cedb' }}>{label}</span>
        <strong style={{ color }}>{value}</strong>
      </div>
      <div className="rpg-bar-track" style={{ height: '6px' }}>
        <div
          style={{
            width: `${Math.max(4, Math.min(100, progress * 100))}%`,
            height: '100%',
            background: color,
            transition: 'width 120ms linear',
          }}
        />
      </div>
    </div>
  );
}
