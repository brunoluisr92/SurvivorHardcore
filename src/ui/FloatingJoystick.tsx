import { useRef, useState } from 'react';

interface FloatingJoystickProps {
  onMove: (mx: number, my: number) => void;
  /** Optional quick-tap handler (e.g. tap monster on left half of screen to lock target) */
  onQuickTap?: (clientX: number, clientY: number) => void;
  /** Safe bottom offset so it never collides with chat/pills */
  restingLeft?: number;
  restingBottom?: number;
  captureWidth?: string;
  captureHeight?: string;
}

const MAX_RADIUS = 46;
const DEADZONE = 6;

/**
 * Floating 360-degree ARPG Virtual Movement Joystick.
 * Captures touch/pointer anywhere on the left movement zone, centers cleanly under
 * the thumb, and supports simultaneous multi-touch alongside the right skill arc.
 */
export function FloatingJoystick({
  onMove,
  onQuickTap,
  restingLeft = 36,
  restingBottom = 30,
  captureWidth = '44vw',
  captureHeight = '66vh',
}: FloatingJoystickProps) {
  const pointerIdRef = useRef<number | null>(null);
  const originRef = useRef<{ x: number; y: number; downAt: number; moved: boolean }>({
    x: 0,
    y: 0,
    downAt: 0,
    moved: false,
  });

  const [active, setActive] = useState(false);
  const [origin, setOrigin] = useState({ x: 0, y: 0 });
  const [knob, setKnob] = useState({ dx: 0, dy: 0 });

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (pointerIdRef.current !== null) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    pointerIdRef.current = e.pointerId;
    originRef.current = { x: e.clientX, y: e.clientY, downAt: performance.now(), moved: false };
    setOrigin({ x: e.clientX, y: e.clientY });
    setKnob({ dx: 0, dy: 0 });
    setActive(true);
    onMove(0, 0);
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (pointerIdRef.current !== e.pointerId) return;
    const rawDx = e.clientX - originRef.current.x;
    const rawDy = e.clientY - originRef.current.y;
    const dist = Math.hypot(rawDx, rawDy);

    if (dist > 10) originRef.current.moved = true;

    if (dist <= DEADZONE) {
      setKnob({ dx: 0, dy: 0 });
      onMove(0, 0);
      return;
    }

    const clamped = Math.min(MAX_RADIUS, dist);
    const nx = rawDx / dist;
    const ny = rawDy / dist;
    setKnob({ dx: nx * clamped, dy: ny * clamped });
    const strength = Math.min(1, (dist - DEADZONE) / (MAX_RADIUS - DEADZONE));
    onMove(nx * strength, ny * strength);
  };

  const endPointer = (e: React.PointerEvent<HTMLDivElement>) => {
    if (pointerIdRef.current !== e.pointerId) return;
    const elapsed = performance.now() - originRef.current.downAt;
    const wasQuickTap = !originRef.current.moved && elapsed < 240;
    pointerIdRef.current = null;
    setActive(false);
    setKnob({ dx: 0, dy: 0 });
    onMove(0, 0);

    if (wasQuickTap && onQuickTap) {
      onQuickTap(e.clientX, e.clientY);
    }
  };

  return (
    <>
      {/* Left-half invisible touch-capture zone */}
      <div
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={endPointer}
        onPointerCancel={endPointer}
        style={{
          position: 'fixed',
          left: 0,
          bottom: 0,
          width: captureWidth,
          height: captureHeight,
          zIndex: 16,
          touchAction: 'none',
          userSelect: 'none',
          pointerEvents: 'auto',
        }}
      />

      {/* Visual Joystick Base & Forged-Gold Thumb Puck */}
      <div
        style={{
          position: 'fixed',
          left: active ? `${origin.x - 54}px` : `max(${restingLeft}px, env(safe-area-inset-left))`,
          top: active ? `${origin.y - 54}px` : undefined,
          bottom: active ? undefined : `max(${restingBottom}px, env(safe-area-inset-bottom))`,
          width: '108px',
          height: '108px',
          borderRadius: '50%',
          background: active
            ? 'radial-gradient(circle, rgba(28,22,38,0.68) 0%, rgba(12,9,16,0.42) 72%, rgba(200,155,60,0.12) 100%)'
            : 'radial-gradient(circle, rgba(24,19,32,0.38) 0%, rgba(12,9,16,0.22) 100%)',
          border: active ? '2px solid rgba(240, 199, 94, 0.78)' : '2px solid rgba(200, 155, 60, 0.34)',
          boxShadow: active ? '0 0 18px rgba(240, 199, 94, 0.25), inset 0 0 12px rgba(0,0,0,0.75)' : 'inset 0 0 10px rgba(0,0,0,0.55)',
          pointerEvents: 'none',
          zIndex: 17,
          display: 'grid',
          placeItems: 'center',
          transition: active ? undefined : 'opacity 180ms ease',
        }}
      >
        {/* Subtle cardinal compass ticks */}
        <div style={{ position: 'absolute', top: '6px', width: '4px', height: '4px', background: 'rgba(240,199,94,0.55)', borderRadius: '50%' }} />
        <div style={{ position: 'absolute', bottom: '6px', width: '4px', height: '4px', background: 'rgba(240,199,94,0.55)', borderRadius: '50%' }} />
        <div style={{ position: 'absolute', left: '6px', width: '4px', height: '4px', background: 'rgba(240,199,94,0.55)', borderRadius: '50%' }} />
        <div style={{ position: 'absolute', right: '6px', width: '4px', height: '4px', background: 'rgba(240,199,94,0.55)', borderRadius: '50%' }} />

        {/* Movable Forged-Brass Thumb Puck */}
        <div
          style={{
            width: '44px',
            height: '44px',
            borderRadius: '50%',
            transform: `translate(${knob.dx}px, ${knob.dy}px)`,
            background: active
              ? 'radial-gradient(circle at 35% 32%, #fef08a 0%, #c89b3c 45%, #5c3d10 100%)'
              : 'radial-gradient(circle at 35% 32%, rgba(240,199,94,0.62) 0%, rgba(92,61,16,0.58) 100%)',
            border: '2px solid #09070c',
            boxShadow: '0 3px 10px rgba(0,0,0,0.85)',
          }}
        />
      </div>
    </>
  );
}
