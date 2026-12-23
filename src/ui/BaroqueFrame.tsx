import { useEffect, useState } from 'react';

/**
 * Sculpted Dark-Medieval RPG decorative overlays:
 * 1) Forged wrought-iron & riveted oxidized-brass corner clasps (`BaroqueCorners`)
 * 2) Cast-iron clawed Liquid Crimson HP & Sapphire Mana Orbs (`VitalOrb`)
 */
export function BaroqueCorners({
  color,
  size = 16,
  variant = 'brass',
}: {
  color?: string;
  size?: number;
  variant?: 'brass' | 'iron' | 'blood';
}) {
  const palette =
    variant === 'blood'
      ? { primary: color ?? '#b84237', hi: '#e8a28e', dark: '#3d1210', rivet: '#d4a857' }
      : variant === 'iron'
        ? { primary: color ?? '#7d6e5f', hi: '#b8a895', dark: '#211c18', rivet: '#9e7840' }
        : { primary: color ?? '#b88b3d', hi: '#f0d794', dark: '#453116', rivet: '#f0d794' };

  const renderSize = Math.max(12, size);
  const cornerStyle = (pos: 'tl' | 'tr' | 'bl' | 'br'): React.CSSProperties => ({
    position: 'absolute',
    width: `${renderSize}px`,
    height: `${renderSize}px`,
    pointerEvents: 'none',
    zIndex: 6,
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
        <svg key={pos} viewBox="0 0 22 22" style={cornerStyle(pos)}>
          {/* Outer dark iron silhouette */}
          <path d="M0 0 H18 L15 3 H5 L3 5 V15 L0 18 Z" fill="#090706" />
          {/* Forged metal L-bracket */}
          <path d="M1 1 H16 L13.5 3.5 H4.5 L3.5 4.5 V13.5 L1 16 Z" fill={palette.primary} />
          {/* Top-left burnished specular ridge */}
          <path d="M1.5 1.5 H14.5 L13.5 2.5 H3.5 L2.5 3.5 V13.5 L1.5 14.5 Z" fill={palette.hi} opacity="0.65" />
          {/* Riveted diamond clasp stud */}
          <polygon points="5.5,2.5 8.5,5.5 5.5,8.5 2.5,5.5" fill={palette.dark} />
          <polygon points="5.5,3.4 7.6,5.5 5.5,7.6 3.4,5.5" fill={palette.rivet} />
          <circle cx="5.5" cy="5.5" r="0.9" fill={palette.dark} />
          {/* Inner spear filigree prong */}
          <path d="M9 9 L12.5 9 L9 12.5 Z" fill={palette.primary} opacity="0.78" />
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
              textShadow: '0 1px 0 #000, 0 2px 5px #000, 1px 0 2px #000, -1px 0 2px #000',
            }}
          >
            <span
              style={{
                fontSize: size >= 80 ? '15px' : '12px',
                fontWeight: 800,
                color: '#f5ebd6',
                lineHeight: 1.0,
              }}
            >
              {current}
            </span>
            <span
              style={{
                fontSize: size >= 80 ? '10px' : '8.5px',
                fontWeight: 600,
                color: isHp ? '#f2bdb8' : '#b7d4f2',
                opacity: 0.92,
                marginTop: '1px',
              }}
            >
              / {max}
            </span>
          </div>
        </div>

        {/* Cast-Iron & Brass Cardinal Claw Studs */}
        <svg
          viewBox="0 0 100 100"
          style={{
            position: 'absolute',
            inset: '-2px',
            width: 'calc(100% + 4px)',
            height: 'calc(100% + 4px)',
            pointerEvents: 'none',
            zIndex: 3,
          }}
        >
          {[0, 90, 180, 270].map((deg) => (
            <g key={deg} transform={`rotate(${deg} 50 50)`}>
              <polygon points="46,1 54,1 52,7 48,7" fill="#171310" stroke="#9e7840" strokeWidth="0.9" />
              <circle cx="50" cy="4" r="1.3" fill="#e6c16c" />
            </g>
          ))}
        </svg>
      </div>

      {/* Forged Soot-Iron Bottom Nameplate */}
      <div
        style={{
          position: 'absolute',
          bottom: '-6px',
          left: '50%',
          transform: 'translateX(-50%)',
          background: 'linear-gradient(180deg, #2b241e 0%, #110e0c 100%)',
          border: `1px solid ${isHp ? '#9e322a' : arcaneShieldActive ? '#5a94c9' : '#9e7840'}`,
          borderRadius: '2px',
          padding: '1px 8px',
          fontFamily: 'var(--font-title)',
          fontSize: '8.5px',
          fontWeight: 700,
          color: isHp ? '#e8b3ab' : arcaneShieldActive ? '#cfe5f7' : '#d9c6a0',
          letterSpacing: '1.1px',
          boxShadow: 'inset 0 1px 0 rgba(240,215,148,0.18), 0 2px 6px #000',
          zIndex: 4,
          whiteSpace: 'nowrap',
        }}
      >
        {isHp ? 'LIFE' : arcaneShieldActive ? 'SHIELD' : 'MANA'}
      </div>
    </div>
  );
}
