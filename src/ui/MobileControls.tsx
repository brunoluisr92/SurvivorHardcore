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
  const [skillPage, setSkillPage] = useState<0 | 1>(0);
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
  const arcSlots: string[] =
    skillPage === 0
      ? [allSlots[1] ?? allSlots[0]!, allSlots[2] ?? 'rune_fireball', allSlots[3] ?? 'rune_barrier']
      : [
          allSlots[4] ?? 'rune_death',
          allSlots[5] ?? 'rune_fireball',
          allSlots[6] ?? 'rune_barrier',
        ];

  const hpPots =
    (hud.backpack.find((s) => s.itemId === 'strong_health_potion')?.count ?? 0) +
    (hud.backpack.find((s) => s.itemId === 'health_potion')?.count ?? 0);
  const mpPots =
    (hud.backpack.find((s) => s.itemId === 'strong_mana_potion')?.count ?? 0) +
    (hud.backpack.find((s) => s.itemId === 'mana_potion')?.count ?? 0);
  const wallRunes = hud.backpack.find((s) => s.itemId === 'rune_barrier')?.count ?? 0;
  const fireballRunes = hud.backpack.find((s) => s.itemId === 'rune_fireball')?.count ?? 0;
  const deathRunes = hud.backpack.find((s) => s.itemId === 'rune_death')?.count ?? 0;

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

  return (
    <>
      {/* Gentle Rotate-to-Landscape Suggestion on Narrow Portrait Phones */}
      {isPortrait && !dismissRotateHint && (
        <div
          className="rpg-gold-frame"
          style={{
            position: 'fixed',
            top: '56px',
            left: '50%',
            transform: 'translateX(-50%)',
            zIndex: 40,
            padding: '6px 12px',
            background: 'rgba(18, 13, 26, 0.96)',
            display: 'flex',
            alignItems: 'center',
            gap: '10px',
            fontSize: '9px',
            color: '#fef08a',
            maxWidth: '90vw',
          }}
        >
          <span>ROTATE TO LANDSCAPE FOR TWIN-THUMB ARPG CONTROLS</span>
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
        onMove={onVirtualMove}
        onQuickTap={(cx, cy) => onTapLockScreen(cx, cy)}
      />

      {/* BOTTOM-CENTER: Compact Sculpted Liquid LIFE & MANA Orbs + XP Bar */}
      <div
        style={{
          position: 'fixed',
          left: '50%',
          bottom: '10px',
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
          size={58}
          lowAlert={hud.hp / Math.max(1, hud.maxHp) < 0.32}
        />

        <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '4px', marginBottom: '4px' }}>
          <div style={{ fontSize: '8px', color: '#fef08a', textShadow: '1px 1px 0 #000' }}>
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
          size={58}
          arcaneShieldActive={arcaneActive}
        />
      </div>

      {/* RIGHT HALF: Curved Baroque Thumb Skill Arc (Diablo Immortal / Wild Rift Style) */}
      <div
        style={{
          position: 'fixed',
          right: '14px',
          bottom: '12px',
          width: '238px',
          height: '220px',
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
              top: '-36px',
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

        <div style={{ position: 'relative', width: '100%', height: '100%', pointerEvents: 'auto' }}>
          {/* Primary Attack Core Orb (Bottom-Right Anchor, 64px) */}
          {renderSkillOrb(primaryAction, 64, { right: '4px', bottom: '6px' }, 'ATK', '#f0c75e')}

          {/* Curved Inner Combat Arc (3 x 52px Orbs around Core) */}
          {renderSkillOrb(arcSlots[0]!, 52, { right: '80px', bottom: '6px' }, skillPage === 0 ? '2' : '5')}
          {renderSkillOrb(arcSlots[1]!, 52, { right: '68px', bottom: '68px' }, skillPage === 0 ? '3' : '6')}
          {renderSkillOrb(arcSlots[2]!, 52, { right: '8px', bottom: '82px' }, skillPage === 0 ? '4' : '7')}

          {/* Prominent Emerald HEAL Orb (inner-left thumb reach, 50px) */}
          {renderSkillOrb(healId, 50, { right: '142px', bottom: '12px' }, 'HEAL', '#4ade80')}

          {/* Quick Wall / Haste Utility Orb (44px) */}
          {renderSkillOrb(
            skillPage === 0 ? 'haste' : 'rune_barrier',
            44,
            { right: '130px', bottom: '72px' },
            skillPage === 0 ? 'HASTE' : 'WALL',
            skillPage === 0 ? '#38bdf8' : '#93c5fd',
          )}

          {/* Cycle Target (TAB equivalent) Button — 44px */}
          <button
            type="button"
            aria-label="Cycle Target"
            onPointerDown={(e) => {
              e.stopPropagation();
              onCycleTarget();
            }}
            style={{
              position: 'absolute',
              right: '78px',
              bottom: '130px',
              width: '44px',
              height: '44px',
              borderRadius: '50%',
              background: 'radial-gradient(circle, #381a24 0%, #160c12 100%)',
              border: '2px solid #ef4444',
              color: '#fecaca',
              fontSize: '8px',
              display: 'grid',
              placeItems: 'center',
              cursor: 'pointer',
              boxShadow: '0 3px 10px rgba(0,0,0,0.8)',
              touchAction: 'none',
            }}
          >
            LOCK
          </button>

          {/* Skill Page Switcher (I / II) — 40px */}
          <button
            type="button"
            aria-label="Switch Skill Page"
            onPointerDown={(e) => {
              e.stopPropagation();
              setSkillPage((p) => (p === 0 ? 1 : 0));
            }}
            style={{
              position: 'absolute',
              right: '14px',
              bottom: '144px',
              width: '40px',
              height: '40px',
              borderRadius: '50%',
              background: skillPage === 1 ? '#3b2e16' : 'rgba(22, 18, 30, 0.92)',
              border: '2px solid #c89b3c',
              color: '#fef08a',
              fontSize: '10px',
              display: 'grid',
              placeItems: 'center',
              cursor: 'pointer',
              touchAction: 'none',
            }}
          >
            {skillPage === 0 ? 'I/II' : 'II/II'}
          </button>

          {/* Compact HP & MP Potion Pills (top-left of arc, 42px each) */}
          <button
            type="button"
            aria-label="Health Potion"
            onPointerDown={(e) => {
              e.stopPropagation();
              onTriggerAction('use_hp_potion');
            }}
            style={{
              position: 'absolute',
              right: '184px',
              bottom: '74px',
              width: '42px',
              height: '42px',
              borderRadius: '50%',
              background: 'radial-gradient(circle, #3a1722 0%, #170b10 100%)',
              border: '2px solid #ef4444',
              opacity: hpPots > 0 ? 1 : 0.42,
              display: 'grid',
              placeItems: 'center',
              padding: 0,
              cursor: 'pointer',
              touchAction: 'none',
            }}
          >
            <img src={getItemIconUrl('health_potion')} alt="HP" style={{ width: '24px', height: '24px', imageRendering: 'pixelated' }} />
            <span style={{ position: 'absolute', bottom: '-3px', right: '0', fontSize: '9px', background: '#0c0a0e', padding: '0 3px', borderRadius: '6px', color: '#fecaca' }}>
              {hpPots}
            </span>
          </button>

          <button
            type="button"
            aria-label="Mana Potion"
            onPointerDown={(e) => {
              e.stopPropagation();
              onTriggerAction('use_mp_potion');
            }}
            style={{
              position: 'absolute',
              right: '136px',
              bottom: '126px',
              width: '42px',
              height: '42px',
              borderRadius: '50%',
              background: 'radial-gradient(circle, #172747 0%, #0b1121 100%)',
              border: '2px solid #3b82f6',
              opacity: mpPots > 0 ? 1 : 0.42,
              display: 'grid',
              placeItems: 'center',
              padding: 0,
              cursor: 'pointer',
              touchAction: 'none',
            }}
          >
            <img src={getItemIconUrl('mana_potion')} alt="MP" style={{ width: '24px', height: '24px', imageRendering: 'pixelated' }} />
            <span style={{ position: 'absolute', bottom: '-3px', right: '0', fontSize: '9px', background: '#0c0a0e', padding: '0 3px', borderRadius: '6px', color: '#bfdbfe' }}>
              {mpPots}
            </span>
          </button>
        </div>
      </div>
    </>
  );
}
