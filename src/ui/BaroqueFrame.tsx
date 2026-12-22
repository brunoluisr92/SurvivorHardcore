import { useEffect, useState } from 'react';

/**
 * Sculpted Baroque medieval RPG decorative overlays:
 * 1) Forged-gold corner filigree clasps (`BaroqueCorners`)
 * 2) Liquid Crimson HP & Sapphire Mana Orbs (`VitalOrb`) inspired by Diablo II x Tibia
 */
export function BaroqueCorners({ color = '#f0c75e', size = 10 }: { color?: string; size?: number }) {
  const cornerStyle = (pos: 'tl' | 'tr' | 'bl' | 'br'): React.CSSProperties => ({
    position: 'absolute',
    width: `${size}px`,
    height: `${size}px`,
    pointerEvents: 'none',
    zIndex: 5,
    top: pos.startsWith('t') ? '-2px' : undefined,
    bottom: pos.startsWith('b') ? '-2px' : undefined,
    left: pos.endsWith('l') ? '-2px' : undefined,
    right: pos.endsWith('r') ? '-2px' : undefined,
    transform:
      pos === 'tr'
        ? 'scaleX(-1)'
        : pos === 'bl'
          ? 'scaleY(-1)'
          : pos === 'br'
            ? 'scale(-1)'
            : undefined,
  });

  return (
    <>
      {(['tl', 'tr', 'bl', 'br'] as const).map((pos) => (
        <svg
          key={pos}
          viewBox="0 0 12 12"
          shapeRendering="crispEdges"
          style={cornerStyle(pos)}
        >
          <rect x="0" y="0" width="10" height="2" fill={color} />
          <rect x="0" y="0" width="2" height="10" fill={color} />
          <rect x="2" y="2" width="3" height="3" fill="#fef08a" />
          <rect x="3" y="3" width="1" height="1" fill="#7c5215" />
        </svg>
      ))}
    </>
  );
}

interface VitalOrbProps {
  kind: 'hp' | 'mp';
  current: number;
  max: number;
  size?: number;
  arcaneShieldActive?: boolean;
  lowAlert?: boolean;
}

export function VitalOrb({
  kind,
  current,
  max,
  size = 86,
  arcaneShieldActive = false,
  lowAlert = false,
}: VitalOrbProps) {
  const pct = Math.max(0, Math.min(100, (current / Math.max(1, max)) * 100));
  const isHp = kind === 'hp';
  const [ghostPct, setGhostPct] = useState(pct);

  useEffect(() => {
    if (pct >= ghostPct) {
      setGhostPct(pct);
      return;
    }
    const timer = window.setTimeout(() => setGhostPct(pct), 240);
    return () => window.clearTimeout(timer);
  }, [pct, ghostPct]);

  const liquidBg = isHp
    ? 'linear-gradient(180deg, #ff5c5c 0%, #dc2626 24%, #991b1b 70%, #4c0909 100%)'
    : 'linear-gradient(180deg, #60a5fa 0%, #2563eb 28%, #1e40af 72%, #0f1c59 100%)';

  const waveColor = isHp ? 'rgba(254, 202, 202, 0.55)' : 'rgba(186, 230, 253, 0.62)';

  return (
    <div
      style={{
        position: 'relative',
        width: `${size}px`,
        height: `${size}px`,
        flexShrink: 0,
        display: 'grid',
        placeItems: 'center',
      }}
      title={isHp ? `Health: ${current} / ${max}` : `Mana: ${current} / ${max}`}
    >
      {/* Forged Brass Claw Ring Bezel */}
      <div
        className={`rpg-orb-bezel ${!isHp && arcaneShieldActive ? 'rpg-orb-arcane' : ''}`}
        style={{
          width: `${size}px`,
          height: `${size}px`,
          boxShadow: lowAlert
            ? '0 0 0 2px #09070c, 0 0 24px rgba(239, 68, 68, 0.9), 0 6px 18px rgba(0,0,0,0.9)'
            : undefined,
        }}
      >
        <div className="rpg-orb-cavity">
          {/* Delayed Gold/White Burst-Damage Ghost Trail */}
          {isHp && ghostPct > pct + 1 && (
            <div
              style={{
                position: 'absolute',
                left: 0,
                right: 0,
                bottom: 0,
                height: `${ghostPct}%`,
                background: 'linear-gradient(180deg, rgba(254, 240, 138, 0.85) 0%, rgba(248, 113, 113, 0.55) 100%)',
                transition: 'height 420ms ease-out',
              }}
            />
          )}
          {/* Dynamic Liquid Level */}
          <div
            style={{
              position: 'absolute',
              left: 0,
              right: 0,
              bottom: 0,
              height: `${pct}%`,
              background: liquidBg,
              transition: 'height 90ms linear',
            }}
          >
            {pct > 4 && pct < 99 && (
              <div className="rpg-orb-wave" style={{ background: waveColor }} />
            )}
          </div>

          {/* Specular Glass Dome Reflection */}
          <div className="rpg-orb-glass" />

          {/* Crisp Centered Vitals Readout */}
          <div
            style={{
              position: 'absolute',
              inset: 0,
              display: 'flex',
              flexDirection: 'column',
              alignItems: 'center',
              justifyContent: 'center',
              pointerEvents: 'none',
              zIndex: 2,
              textShadow: '1px 1px 0 #000, -1px -1px 0 #000, 0 2px 4px #000',
            }}
          >
            <span style={{ fontSize: '11px', color: '#ffffff', lineHeight: 1.05 }}>
              {current}
            </span>
            <span style={{ fontSize: '8px', color: isHp ? '#fecaca' : '#bfdbfe', opacity: 0.92 }}>
              / {max}
            </span>
          </div>
        </div>
      </div>

      {/* Forged Bottom Brass Nameplate */}
      <div
        style={{
          position: 'absolute',
          bottom: '-5px',
          left: '50%',
          transform: 'translateX(-50%)',
          background: 'linear-gradient(180deg, #3b3248 0%, #14101a 100%)',
          border: `1px solid ${isHp ? '#ef4444' : arcaneShieldActive ? '#60a5fa' : '#c89b3c'}`,
          padding: '1px 7px',
          fontSize: '8px',
          color: isHp ? '#fca5a5' : arcaneShieldActive ? '#bae6fd' : '#93c5fd',
          letterSpacing: '1px',
          boxShadow: '0 2px 5px #000',
          zIndex: 4,
          whiteSpace: 'nowrap',
        }}
      >
        {isHp ? 'LIFE' : arcaneShieldActive ? 'SHIELD' : 'MANA'}
      </div>
    </div>
  );
}
