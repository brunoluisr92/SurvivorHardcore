import { useRef, useState } from 'react';
import { getSpellDef } from '../data/spells';
import { getVocationActionSlots, getVocationHealSpell } from '../input/inputManager';
import type { AimPreviewState } from '../render/gameRenderer';
import { VitalOrb } from './BaroqueFrame';
import { FloatingJoystick } from './FloatingJoystick';
import type { HudSnapshot } from './hudSnapshot';
import { getActionIconUrl, getItemIconUrl } from './spellIcons';

interface MobileControlsProps {
  hud: HudSnapshot;
  isPortrait: boolean;
  playerWorldPos: () => { x: number; y: number };
  onVirtualMove: (mx: number, my: number) => void;
  onTapLockScreen: (sx: number, sy: number) => void;
  onCycleTarget: () => void;
  onTriggerAction: (
    actionId: string,
    overrideAimWorld?: { x: number; y: number; manual: boolean },
  ) => void;
  onAimPreview: (preview: AimPreviewState | null) => void;
}

interface ActiveDragState {
  pointerId: number;
  actionId: string;
  startX: number;
  startY: number;
  curX: number;
  curY: number;
  draggingAim: boolean;
  cancelled: boolean;
  aimWorldX: number;
  aimWorldY: number;
}

const DRAG_THRESHOLD = 16;
const DRAG_MAX = 72;

function isAimableSpell(actionId: string): boolean {
  const sp = getSpellDef(actionId);
  if (!sp) return false;
  return (
    sp.shape === 'cone' ||
    sp.shape === 'beam' ||
    sp.shape === 'aoe_cursor' ||
    sp.shape === 'tile_wall' ||
    sp.shape === 'projectile'
  );
}

/**
 * Landscape ARPG Twin-Thumb Touch HUD (Diablo Immortal / Wild Rift style):
 * - Left half: Floating 360° virtual joystick + quick tap-to-lock on monsters
 * - Bottom-center: Compact Sculpted Crimson LIFE & Sapphire MANA Orbs + XP Strip
 * - Right half: Curved Baroque Thumb Skill Arc with Tap-to-Cast (Smart Auto-Lock)
 *   AND Press-and-Drag Live Arena Aim Preview (with drag-to-Cancel badge!)
 */
export function MobileControls({
  hud,
  isPortrait,
  playerWorldPos,
  onVirtualMove,
  onTapLockScreen,
  onCycleTarget,
  onTriggerAction,
  onAimPreview,
}: MobileControlsProps) {
  const [skillPage, setSkillPage] = useState<0 | 1 | 2>(0);
  const [dismissRotateHint, setDismissRotateHint] = useState(false);
  const [dragVisual, setDragVisual] = useState<{
    actionId: string;
    dx: number;
    dy: number;
    cancelled: boolean;
  } | null>(null);

  const dragRef = useRef<ActiveDragState | null>(null);
  const cancelBtnRef = useRef<HTMLDivElement | null>(null);

  const allSlots = getVocationActionSlots(hud.vocationId);
  const healId = getVocationHealSpell(hud.vocationId, hud.unlockedSpells);

  const primaryAction = allSlots[0] ?? 'whirlwind_cleave';
  // Page 0: Core Combat (2, 3, 4) + Haste
  // Page 1: High-Tier Combat (5, 6, 7) + Slot 8 (Arcane Shield / Wrath of Roots!) or Cure Poison
  // Page 2: Tactical Runes (Frost Nova, Fireball, Death) + Arcane Wall / Vitality Rune
  const hasSlot8 = Boolean(allSlots[7]);
  const arcSlots: string[] =
    skillPage === 0
      ? [allSlots[1] ?? allSlots[0]!, allSlots[2] ?? 'rune_fireball', allSlots[3] ?? 'rune_barrier']
      : skillPage === 1
        ? [
            allSlots[4] ?? 'rune_death',
            allSlots[5] ?? 'rune_fireball',
            allSlots[6] ?? 'rune_barrier',
          ]
        : ['rune_frost_nova', 'rune_fireball', 'rune_death'];
  const utilityOrbAction =
    skillPage === 0
      ? 'haste'
      : skillPage === 1
        ? hasSlot8
          ? allSlots[7]!
          : 'cure_poison'
        : 'rune_barrier';
  const utilityOrbLabel =
    skillPage === 0
      ? 'HASTE'
      : skillPage === 1
        ? hasSlot8
          ? getSpellDef(allSlots[7]!)?.shortLabel ?? '8'
          : 'CURE'
        : 'WALL';

  const hpPots =
    (hud.backpack.find((s) => s.itemId === 'strong_health_potion')?.count ?? 0) +
    (hud.backpack.find((s) => s.itemId === 'health_potion')?.count ?? 0);
  const mpPots =
    (hud.backpack.find((s) => s.itemId === 'strong_mana_potion')?.count ?? 0) +
    (hud.backpack.find((s) => s.itemId === 'mana_potion')?.count ?? 0);
  const wallRunes = hud.backpack.find((s) => s.itemId === 'rune_barrier')?.count ?? 0;
  const fireballRunes = hud.backpack.find((s) => s.itemId === 'rune_fireball')?.count ?? 0;
  const deathRunes = hud.backpack.find((s) => s.itemId === 'rune_death')?.count ?? 0;
  const frostRunes = hud.backpack.find((s) => s.itemId === 'rune_frost_nova')?.count ?? 0;
  const vitalRunes = hud.backpack.find((s) => s.itemId === 'rune_vitality')?.count ?? 0;
  const potionCd = hud.groupCooldowns.potion;

  const isLockedSpell = (actionId: string): boolean => {
    const sp = getSpellDef(actionId);
    if (!sp) return false;
    if (sp.runeItemId) return false;
    return !hud.unlockedSpells.includes(actionId);
  };

  const getCooldownLeft = (actionId: string): number => {
    if (actionId === 'use_hp_potion' || actionId === 'use_mp_potion') {
      return hud.groupCooldowns.potion;
    }
    const sp = getSpellDef(actionId);
    if (!sp) return 0;
    return Math.max(hud.spellCooldowns[actionId] ?? 0, hud.groupCooldowns[sp.group] ?? 0);
  };

  const getRuneCount = (actionId: string): number | null => {
    if (actionId === 'rune_barrier') return wallRunes;
    if (actionId === 'rune_fireball') return fireballRunes;
    if (actionId === 'rune_death') return deathRunes;
    if (actionId === 'rune_frost_nova') return frostRunes;
    if (actionId === 'rune_vitality') return vitalRunes;
    return null;
  };

  const checkInsideCancel = (clientX: number, clientY: number): boolean => {
    const el = cancelBtnRef.current;
    if (!el) return false;
    const r = el.getBoundingClientRect();
    return clientX >= r.left - 18 && clientX <= r.right + 18 && clientY >= r.top - 18 && clientY <= r.bottom + 18;
  };

  const beginSkillPointer = (actionId: string, e: React.PointerEvent<HTMLButtonElement>) => {
    e.stopPropagation();
    if (isLockedSpell(actionId)) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    const pos = playerWorldPos();
    dragRef.current = {
      pointerId: e.pointerId,
      actionId,
      startX: e.clientX,
      startY: e.clientY,
      curX: e.clientX,
      curY: e.clientY,
      draggingAim: false,
      cancelled: false,
      aimWorldX: pos.x,
      aimWorldY: pos.y,
    };
  };

  const moveSkillPointer = (e: React.PointerEvent<HTMLButtonElement>) => {
    const d = dragRef.current;
    if (!d || d.pointerId !== e.pointerId) return;
    d.curX = e.clientX;
    d.curY = e.clientY;

    if (!isAimableSpell(d.actionId)) return;

    const rawDx = e.clientX - d.startX;
    const rawDy = e.clientY - d.startY;
    const dist = Math.hypot(rawDx, rawDy);

    if (dist >= DRAG_THRESHOLD) {
      d.draggingAim = true;
      const angle = Math.atan2(rawDy, rawDx);
      const frac = Math.min(1, dist / DRAG_MAX);
      const sp = getSpellDef(d.actionId)!;
      const p = playerWorldPos();
      const range = Math.max(72, sp.range || 160);
      const placeDist = sp.shape === 'aoe_cursor' || sp.shape === 'tile_wall' ? range * Math.max(0.28, frac) : range;
      d.aimWorldX = p.x + Math.cos(angle) * placeDist;
      d.aimWorldY = p.y + Math.sin(angle) * placeDist;
      d.cancelled = checkInsideCancel(e.clientX, e.clientY);

      setDragVisual({
        actionId: d.actionId,
        dx: Math.cos(angle) * Math.min(34, dist),
        dy: Math.sin(angle) * Math.min(34, dist),
        cancelled: d.cancelled,
      });

      onAimPreview({
        shape: sp.shape as AimPreviewState['shape'],
        angle,
        targetX: d.aimWorldX,
        targetY: d.aimWorldY,
        range,
        spread: sp.spread,
        colorHex: sp.glowHex || sp.colorHex || '#f0c75e',
        cancelled: d.cancelled,
      });
    }
  };

  const endSkillPointer = (e: React.PointerEvent<HTMLButtonElement>) => {
    const d = dragRef.current;
    if (!d || d.pointerId !== e.pointerId) return;
    dragRef.current = null;
    setDragVisual(null);
    onAimPreview(null);

    if (d.draggingAim) {
      if (!d.cancelled) {
        onTriggerAction(d.actionId, {
          x: d.aimWorldX,
          y: d.aimWorldY,
          manual: true,
        });
      }
      return;
    }

    // Quick tap -> cast using Smart Auto-Lock / Smart Aim Assist!
    onTriggerAction(d.actionId);
  };

  const renderSkillOrb = (
    actionId: string,
    size: number,
    stylePos: React.CSSProperties,
    badgeText?: string,
    accentOverride?: string,
  ) => {
    const sp = getSpellDef(actionId);
    const locked = isLockedSpell(actionId);
    const cd = getCooldownLeft(actionId);
    const runeCount = getRuneCount(actionId);
    const noMana = sp ? hud.mana < Math.round(sp.manaCost * hud.stats.manaCostMult) : false;
    const outOfRunes = runeCount !== null && runeCount <= 0;
    const isDraggingThis = dragVisual?.actionId === actionId;
    const borderCol = isDraggingThis
      ? dragVisual.cancelled
        ? '#ef4444'
        : '#fef08a'
      : accentOverride ?? sp?.colorHex ?? '#c89b3c';

    return (
      <button
        key={`${actionId}_${badgeText ?? ''}`}
        type="button"
        aria-label={sp?.name ?? actionId}
        onPointerDown={(e) => beginSkillPointer(actionId, e)}
        onPointerMove={moveSkillPointer}
        onPointerUp={endSkillPointer}
        onPointerCancel={endSkillPointer}
        style={{
          position: 'absolute',
          width: `${size}px`,
          height: `${size}px`,
          borderRadius: '50%',
          background: locked
            ? 'radial-gradient(circle, #18141f 0%, #0d0a12 100%)'
            : 'radial-gradient(circle at 35% 30%, #342c44 0%, #17131f 70%, #0b090f 100%)',
          border: `2px solid ${locked ? '#3d364a' : borderCol}`,
          boxShadow: isDraggingThis
            ? `0 0 18px ${dragVisual.cancelled ? 'rgba(239,68,68,0.85)' : 'rgba(254,240,138,0.75)'}`
            : '0 4px 12px rgba(0,0,0,0.82), inset 0 0 8px rgba(0,0,0,0.7)',
          opacity: locked || noMana || outOfRunes ? 0.5 : 1,
          display: 'grid',
          placeItems: 'center',
          padding: 0,
          touchAction: 'none',
          userSelect: 'none',
          cursor: 'pointer',
          ...stylePos,
        }}
      >
        <img
          src={getActionIconUrl(actionId)}
          alt={sp?.name ?? actionId}
          style={{
            width: `${Math.round(size * 0.6)}px`,
            height: `${Math.round(size * 0.6)}px`,
            imageRendering: 'pixelated',
            pointerEvents: 'none',
            transform: isDraggingThis ? `translate(${dragVisual.dx * 0.35}px, ${dragVisual.dy * 0.35}px)` : undefined,
          }}
        />

        {cd > 0.05 && !locked && (
          <div
            style={{
              position: 'absolute',
              inset: 0,
              borderRadius: '50%',
              background: 'rgba(8, 6, 12, 0.72)',
              display: 'grid',
              placeItems: 'center',
              fontSize: '11px',
              color: '#fef08a',
              textShadow: '1px 1px 0 #000',
              pointerEvents: 'none',
            }}
          >
            {cd.toFixed(1)}
          </div>
        )}

        {locked && sp && (
          <div
            style={{
              position: 'absolute',
              inset: 0,
              borderRadius: '50%',
              background: 'rgba(8, 6, 12, 0.66)',
              display: 'grid',
              placeItems: 'center',
              fontSize: '8px',
              color: '#b5acc2',
              pointerEvents: 'none',
            }}
          >
            LV.{sp.unlockLevel}
          </div>
        )}

        {runeCount !== null && (
          <span
            style={{
              position: 'absolute',
              bottom: '-2px',
              right: '0px',
              fontSize: '9px',
              padding: '0 4px',
              background: '#0d0a12',
              border: '1px solid #c89b3c',
              borderRadius: '6px',
              color: runeCount > 0 ? '#fef08a' : '#f87171',
              pointerEvents: 'none',
            }}
          >
            {runeCount}
          </span>
        )}

        {badgeText && (
          <span
            style={{
              position: 'absolute',
              bottom: '-5px',
              left: '50%',
              transform: 'translateX(-50%)',
              fontSize: '7px',
              padding: '0 4px',
              background: '#130f1a',
              border: '1px solid #c89b3c',
              color: '#fef08a',
              whiteSpace: 'nowrap',
              pointerEvents: 'none',
            }}
          >
            {badgeText}
          </span>
        )}
      </button>
    );
  };

  const xpPct = Math.max(0, Math.min(100, (hud.xp / Math.max(1, hud.xpToNext)) * 100));
  const arcaneActive = hud.statuses.some((s) => s.type === 'magic_shield');
  const hasAilment = hud.statuses.some(
    (s) => s.type === 'poison' || s.type === 'burn' || s.type === 'drunk' || s.type === 'paralyze',
  );
  const lanternActive = hud.statuses.some((s) => s.type === 'light');
  const hasExtraRing = hud.backpack.some((s) => s.itemId.endsWith('_ring'));
  const [utilTrayOpen, setUtilTrayOpen] = useState(false);

  return (
    <>
      {/* Gentle Rotate-to-Landscape Suggestion Positioned Cleanly Above Thumb Zone (Zero Top/Toast Overlap!) */}
      {isPortrait && !dismissRotateHint && (
        <div
          className="rpg-gold-frame"
          style={{
            position: 'fixed',
            bottom: 'max(214px, calc(env(safe-area-inset-bottom) + 210px))',
            left: '50%',
            transform: 'translateX(-50%)',
            zIndex: 30,
            padding: '5px 10px',
            background: 'rgba(18, 13, 22, 0.96)',
            display: 'flex',
            alignItems: 'center',
            gap: '8px',
            fontSize: '9.5px',
            color: '#fef08a',
            maxWidth: '92vw',
          }}
        >
          <span>ROTATE TO LANDSCAPE FOR TWIN-THUMB CONTROLS</span>
          <button
            type="button"
            onClick={() => setDismissRotateHint(true)}
            style={{
              background: '#2a2236',
              border: '1px solid #c89b3c',
              color: '#fef08a',
              fontSize: '9px',
              padding: '2px 6px',
              cursor: 'pointer',
            }}
          >
            OK
          </button>
        </div>
      )}

      {/* LEFT HALF: Floating 360° Movement Joystick (+ Quick Tap Monster Lock) */}
      <FloatingJoystick
        restingLeft={isPortrait ? 14 : 32}
        restingBottom={isPortrait ? 18 : 26}
        captureWidth={isPortrait ? '42vw' : '44vw'}
        captureHeight={isPortrait ? '46vh' : '64vh'}
        onMove={onVirtualMove}
        onQuickTap={(cx, cy) => onTapLockScreen(cx, cy)}
      />

      {/* VITALS HUD: Slim top-center bar on Portrait (zero bottom collision!) or sculpted bottom-center Orbs on Landscape */}
      {isPortrait ? (
        <div
          className="rpg-iron-panel"
          style={{
            position: 'fixed',
            top: 'max(64px, calc(env(safe-area-inset-top) + 58px))',
            left: '50%',
            transform: 'translateX(-50%)',
            zIndex: 18,
            padding: '5px 10px',
            width: 'min(92vw, 310px)',
            display: 'flex',
            flexDirection: 'column',
            gap: '4px',
            pointerEvents: 'none',
          }}
        >
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '8px' }}>
            <div>
              <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '9px', color: '#fecaca', marginBottom: '2px' }}>
                <span>HP</span>
                <strong>{Math.ceil(hud.hp)}/{hud.maxHp}</strong>
              </div>
              <div className="rpg-bar-track" style={{ height: '7px' }}>
                <div
                  style={{
                    width: `${Math.max(0, Math.min(100, (hud.hp / Math.max(1, hud.maxHp)) * 100))}%`,
                    height: '100%',
                    background: 'linear-gradient(90deg, #991b1b, #ef4444)',
                  }}
                />
              </div>
            </div>
            <div>
              <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '9px', color: arcaneActive ? '#fef08a' : '#bfdbfe', marginBottom: '2px' }}>
                <span>{arcaneActive ? 'SHIELD MP' : 'MP'}</span>
                <strong>{Math.floor(hud.mana)}/{hud.maxMana}</strong>
              </div>
              <div className="rpg-bar-track" style={{ height: '7px' }}>
                <div
                  style={{
                    width: `${Math.max(0, Math.min(100, (hud.mana / Math.max(1, hud.maxMana)) * 100))}%`,
                    height: '100%',
                    background: arcaneActive
                      ? 'linear-gradient(90deg, #2563eb, #38bdf8, #fef08a)'
                      : 'linear-gradient(90deg, #1d4ed8, #3b82f6)',
                  }}
                />
              </div>
            </div>
          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
            <span style={{ fontSize: '8.5px', color: '#fef08a', fontWeight: 700 }}>LV.{hud.level}</span>
            <div style={{ flex: 1, height: '4px', background: '#0b0810', border: '1px solid #7c5c22', overflow: 'hidden' }}>
              <div style={{ width: `${xpPct}%`, height: '100%', background: 'linear-gradient(90deg, #b45309, #facc15, #fef08a)' }} />
            </div>
          </div>
        </div>
      ) : (
        <div
          style={{
            position: 'fixed',
            left: '50%',
            bottom: 'max(10px, env(safe-area-inset-bottom))',
            transform: 'translateX(-50%)',
            zIndex: 18,
            display: 'flex',
            alignItems: 'flex-end',
            gap: '10px',
            pointerEvents: 'none',
          }}
        >
          <VitalOrb
            kind="hp"
            current={Math.ceil(hud.hp)}
            max={hud.maxHp}
            size={54}
            lowAlert={hud.hp / Math.max(1, hud.maxHp) < 0.32}
          />

          <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '4px', marginBottom: '4px' }}>
            <div style={{ fontSize: '8.5px', color: '#fef08a', textShadow: '1px 1px 0 #000' }}>
              LV.{hud.level}
            </div>
            <div
              style={{
                width: '86px',
                height: '6px',
                background: '#0b0810',
                border: '1px solid #7c5c22',
                overflow: 'hidden',
              }}
            >
              <div
                style={{
                  width: `${xpPct}%`,
                  height: '100%',
                  background: 'linear-gradient(90deg, #b45309, #facc15, #fef08a)',
                }}
              />
            </div>
          </div>

          <VitalOrb
            kind="mp"
            current={Math.floor(hud.mana)}
            max={hud.maxMana}
            size={54}
            arcaneShieldActive={arcaneActive}
          />
        </div>
      )}

      {/* RIGHT HALF: Decluttered 6-Button Core Arc + 2-Pill Potion Stack + Contextual Auto-Popping Utility Chips */}
      <div
        style={{
          position: 'fixed',
          right: 'max(10px, env(safe-area-inset-right))',
          bottom: 'max(10px, env(safe-area-inset-bottom))',
          width: '216px',
          height: '190px',
          zIndex: 18,
          pointerEvents: 'none',
          touchAction: 'none',
          userSelect: 'none',
        }}
      >
        {/* Drag-to-Cancel Zone (appears smoothly while drag-aiming a skill!) */}
        {dragVisual && (
          <div
            ref={cancelBtnRef}
            style={{
              position: 'absolute',
              top: '-34px',
              right: '4px',
              padding: '6px 12px',
              borderRadius: '18px',
              background: dragVisual.cancelled ? '#991b1b' : 'rgba(24, 14, 18, 0.92)',
              border: `2px solid ${dragVisual.cancelled ? '#fca5a5' : '#ef4444'}`,
              color: '#fecaca',
              fontSize: '9px',
              boxShadow: '0 0 14px rgba(239,68,68,0.55)',
              pointerEvents: 'none',
            }}
          >
            ✕ CANCEL CAST
          </div>
        )}

        <div style={{ position: 'relative', width: '100%', height: '100%', pointerEvents: 'none' }}>
          {/* 1. Primary Attack Core Orb (Bottom-Right Anchor, 62px) */}
          {renderSkillOrb(primaryAction, 62, { right: '4px', bottom: '6px', pointerEvents: 'auto' }, 'ATK', '#f0c75e')}

          {/* 2–4. Curved Inner Combat Arc (3 x 50px Orbs around Core) */}
          {renderSkillOrb(
            arcSlots[0]!,
            50,
            { right: '76px', bottom: '6px', pointerEvents: 'auto' },
            skillPage === 0 ? '2' : skillPage === 1 ? '5' : 'ICE',
          )}
          {renderSkillOrb(
            arcSlots[1]!,
            50,
            { right: '64px', bottom: '64px', pointerEvents: 'auto' },
            skillPage === 0 ? '3' : skillPage === 1 ? '6' : 'FIRE',
          )}
          {renderSkillOrb(
            arcSlots[2]!,
            50,
            { right: '6px', bottom: '76px', pointerEvents: 'auto' },
            skillPage === 0 ? '4' : skillPage === 1 ? '7' : 'SD',
          )}

          {/* 5. Prominent Emerald HEAL Orb (48px — or Vitality Rune on Page III!) */}
          {renderSkillOrb(
            skillPage === 2 && vitalRunes > 0 ? 'rune_vitality' : healId,
            48,
            { right: '134px', bottom: '10px', pointerEvents: 'auto' },
            skillPage === 2 && vitalRunes > 0 ? 'UH' : 'HEAL',
            '#4ade80',
          )}

          {/* 6. 3-Page Skill & Rune Switcher (I / II / RUNE) + Compact Target Lock */}
          <button
            type="button"
            aria-label="Switch Skill Page"
            onPointerDown={(e) => {
              e.stopPropagation();
              setSkillPage((p) => ((p + 1) % 3) as 0 | 1 | 2);
            }}
            style={{
              position: 'absolute',
              right: '10px',
              bottom: '136px',
              width: '44px',
              height: '40px',
              borderRadius: '14px',
              background: skillPage > 0 ? '#3b2e16' : 'rgba(20, 16, 14, 0.94)',
              border: '2px solid #c89b3c',
              color: '#fef08a',
              fontSize: '9.5px',
              fontWeight: 700,
              display: 'grid',
              placeItems: 'center',
              cursor: 'pointer',
              pointerEvents: 'auto',
              touchAction: 'none',
            }}
          >
            {skillPage === 0 ? 'I/III' : skillPage === 1 ? 'II/III' : 'RUNE'}
          </button>

          <button
            type="button"
            aria-label="Cycle Target"
            onPointerDown={(e) => {
              e.stopPropagation();
              onCycleTarget();
            }}
            style={{
              position: 'absolute',
              right: '62px',
              bottom: '124px',
              width: '44px',
              height: '38px',
              borderRadius: '14px',
              background: 'radial-gradient(circle, #381a24 0%, #160c12 100%)',
              border: '1.5px solid #ef4444',
              color: '#fecaca',
              fontSize: '9px',
              fontWeight: 700,
              display: 'grid',
              placeItems: 'center',
              cursor: 'pointer',
              boxShadow: '0 3px 10px rgba(0,0,0,0.8)',
              pointerEvents: 'auto',
              touchAction: 'none',
            }}
          >
            LOCK
          </button>

          {/* Docked 2-Pill Potion Stack (HP & MP with Icons + Live Cooldown Sweep) */}
          <div
            style={{
              position: 'absolute',
              right: '136px',
              bottom: '66px',
              display: 'flex',
              flexDirection: 'column',
              gap: '6px',
              pointerEvents: 'auto',
            }}
          >
            <button
              type="button"
              aria-label="Health Potion"
              onPointerDown={(e) => {
                e.stopPropagation();
                onTriggerAction('use_hp_potion');
              }}
              style={{
                position: 'relative',
                width: '54px',
                height: '34px',
                borderRadius: '17px',
                background: 'linear-gradient(180deg, #3a1722 0%, #170b10 100%)',
                border: '1.5px solid #ef4444',
                opacity: hpPots > 0 ? 1 : 0.42,
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                gap: '4px',
                padding: '0 6px',
                cursor: 'pointer',
                overflow: 'hidden',
                touchAction: 'none',
              }}
            >
              <img src={getItemIconUrl('health_potion')} alt="HP" style={{ width: '20px', height: '20px', objectFit: 'contain' }} />
              <span style={{ fontSize: '10px', fontWeight: 700, color: '#fecaca' }}>{hpPots}</span>
              {potionCd > 0 && (
                <span style={{ position: 'absolute', inset: 0, background: 'rgba(9,7,13,0.72)', display: 'grid', placeItems: 'center', fontSize: '9.5px', color: '#fff' }}>
                  {potionCd.toFixed(1)}
                </span>
              )}
            </button>

            <button
              type="button"
              aria-label="Mana Potion"
              onPointerDown={(e) => {
                e.stopPropagation();
                onTriggerAction('use_mp_potion');
              }}
              style={{
                position: 'relative',
                width: '54px',
                height: '34px',
                borderRadius: '17px',
                background: 'linear-gradient(180deg, #172747 0%, #0b1121 100%)',
                border: '1.5px solid #3b82f6',
                opacity: mpPots > 0 ? 1 : 0.42,
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                gap: '4px',
                padding: '0 6px',
                cursor: 'pointer',
                overflow: 'hidden',
                touchAction: 'none',
              }}
            >
              <img src={getItemIconUrl('mana_potion')} alt="MP" style={{ width: '20px', height: '20px', objectFit: 'contain' }} />
              <span style={{ fontSize: '10px', fontWeight: 700, color: '#bfdbfe' }}>{mpPots}</span>
              {potionCd > 0 && (
                <span style={{ position: 'absolute', inset: 0, background: 'rgba(9,7,13,0.72)', display: 'grid', placeItems: 'center', fontSize: '9.5px', color: '#fff' }}>
                  {potionCd.toFixed(1)}
                </span>
              )}
            </button>
          </div>

          {/* Contextual Auto-Popping Cure Chip (appears immediately when poisoned/burning/paralyzed!) */}
          {hasAilment && (
            <button
              type="button"
              aria-label="Cure Ailment"
              onPointerDown={(e) => {
                e.stopPropagation();
                onTriggerAction('cure_poison');
              }}
              style={{
                position: 'absolute',
                right: '116px',
                bottom: '146px',
                width: '40px',
                height: '40px',
                borderRadius: '50%',
                background: 'radial-gradient(circle, rgba(20,83,45,0.95) 0%, #0d1912 100%)',
                border: '2px solid #4ade80',
                boxShadow: '0 0 14px rgba(74, 222, 128, 0.75)',
                display: 'grid',
                placeItems: 'center',
                cursor: 'pointer',
                pointerEvents: 'auto',
                touchAction: 'none',
              }}
            >
              <img src={getActionIconUrl('cure_poison')} alt="Purify" style={{ width: '26px', height: '26px', objectFit: 'contain' }} />
            </button>
          )}

          {/* Collapsible Icon-Based Utility Pill (Haste/Wall/Lantern/Ring — zero 7.5px text circles!) */}
          <button
            type="button"
            aria-label="Toggle Utility Tray"
            onPointerDown={(e) => {
              e.stopPropagation();
              setUtilTrayOpen((v) => !v);
            }}
            style={{
              position: 'absolute',
              right: '152px',
              bottom: '146px',
              width: '38px',
              height: '32px',
              borderRadius: '10px',
              background: utilTrayOpen ? 'rgba(138,98,28,0.45)' : 'rgba(20, 16, 14, 0.9)',
              border: '1.5px solid #8a7352',
              color: '#f0d794',
              fontSize: '9px',
              fontWeight: 700,
              display: 'grid',
              placeItems: 'center',
              cursor: 'pointer',
              pointerEvents: 'auto',
              touchAction: 'none',
            }}
          >
            {utilTrayOpen ? '✕' : 'UTIL'}
          </button>

          {utilTrayOpen && (
            <div
              className="rpg-iron-panel"
              style={{
                position: 'absolute',
                right: '10px',
                bottom: '184px',
                padding: '5px',
                display: 'flex',
                gap: '6px',
                pointerEvents: 'auto',
                zIndex: 25,
              }}
            >
              <button
                type="button"
                aria-label={utilityOrbLabel}
                onPointerDown={(e) => {
                  e.stopPropagation();
                  onTriggerAction(utilityOrbAction);
                  setUtilTrayOpen(false);
                }}
                style={{
                  width: '38px',
                  height: '38px',
                  borderRadius: '8px',
                  background: '#16121c',
                  border: '1.5px solid #38bdf8',
                  display: 'grid',
                  placeItems: 'center',
                  cursor: 'pointer',
                }}
              >
                <img src={getActionIconUrl(utilityOrbAction)} alt={utilityOrbLabel} style={{ width: '26px', height: '26px', objectFit: 'contain' }} />
              </button>
              <button
                type="button"
                aria-label="Radiant Lantern"
                onPointerDown={(e) => {
                  e.stopPropagation();
                  onTriggerAction('lantern_light');
                  setUtilTrayOpen(false);
                }}
                style={{
                  width: '38px',
                  height: '38px',
                  borderRadius: '8px',
                  background: lanternActive ? 'rgba(113,63,18,0.9)' : '#16121c',
                  border: '1.5px solid #facc15',
                  display: 'grid',
                  placeItems: 'center',
                  cursor: 'pointer',
                }}
              >
                <img src={getActionIconUrl('lantern_light')} alt="Lantern" style={{ width: '26px', height: '26px', objectFit: 'contain' }} />
              </button>
              <button
                type="button"
                aria-label="Purify"
                onPointerDown={(e) => {
                  e.stopPropagation();
                  onTriggerAction('cure_poison');
                  setUtilTrayOpen(false);
                }}
                style={{
                  width: '38px',
                  height: '38px',
                  borderRadius: '8px',
                  background: '#122018',
                  border: '1.5px solid #4ade80',
                  display: 'grid',
                  placeItems: 'center',
                  cursor: 'pointer',
                }}
              >
                <img src={getActionIconUrl('cure_poison')} alt="Purify" style={{ width: '26px', height: '26px', objectFit: 'contain' }} />
              </button>
              {hasExtraRing && (
                <button
                  type="button"
                  aria-label="Quick Swap Ring"
                  onPointerDown={(e) => {
                    e.stopPropagation();
                    onTriggerAction('quick_swap_ring');
                    setUtilTrayOpen(false);
                  }}
                  style={{
                    width: '38px',
                    height: '38px',
                    borderRadius: '8px',
                    background: '#1c1528',
                    border: '1.5px solid #c084fc',
                    display: 'grid',
                    placeItems: 'center',
                    cursor: 'pointer',
                  }}
                >
                  <img src={getActionIconUrl('quick_swap_ring')} alt="Ring" style={{ width: '26px', height: '26px', objectFit: 'contain' }} />
                </button>
              )}
            </div>
          )}
        </div>
      </div>
    </>
  );
}
