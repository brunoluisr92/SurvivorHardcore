interface IconProps {
  size?: number;
  color?: string;
}

export function SwordIcon({ size = 14, color = 'currentColor' }: IconProps) {
  return (
    <svg width={size} height={size} viewBox="0 0 16 16" fill="none" shapeRendering="crispEdges" style={{ display: 'inline-block', verticalAlign: 'middle', flexShrink: 0 }}>
      <rect x="11" y="2" width="3" height="3" fill={color} />
      <rect x="9" y="4" width="3" height="3" fill={color} />
      <rect x="7" y="6" width="3" height="3" fill={color} />
      <rect x="5" y="8" width="3" height="3" fill={color} />
      <rect x="3" y="7" width="2" height="2" fill="#f0c75e" />
      <rect x="7" y="11" width="2" height="2" fill="#f0c75e" />
      <rect x="5" y="10" width="2" height="2" fill="#f0c75e" />
      <rect x="2" y="12" width="3" height="2" fill="#b45309" />
    </svg>
  );
}

export function SkullIcon({ size = 13, color = '#e2dce9' }: IconProps) {
  return (
    <svg width={size} height={size} viewBox="0 0 16 16" fill="none" shapeRendering="crispEdges" style={{ display: 'inline-block', verticalAlign: 'middle', flexShrink: 0 }}>
      <rect x="4" y="2" width="8" height="2" fill={color} />
      <rect x="3" y="4" width="10" height="6" fill={color} />
      <rect x="5" y="10" width="6" height="3" fill={color} />
      <rect x="5" y="6" width="2" height="2" fill="#120f17" />
      <rect x="9" y="6" width="2" height="2" fill="#120f17" />
      <rect x="7" y="9" width="2" height="1" fill="#120f17" />
      <rect x="6" y="12" width="1" height="2" fill="#120f17" />
      <rect x="9" y="12" width="1" height="2" fill="#120f17" />
    </svg>
  );
}

export function LockIcon({ size = 12, color = '#c89b3c' }: IconProps) {
  return (
    <svg width={size} height={size} viewBox="0 0 16 16" fill="none" shapeRendering="crispEdges" style={{ display: 'inline-block', verticalAlign: 'middle', flexShrink: 0 }}>
      <rect x="5" y="2" width="6" height="2" fill={color} />
      <rect x="4" y="4" width="2" height="3" fill={color} />
      <rect x="10" y="4" width="2" height="3" fill={color} />
      <rect x="3" y="7" width="10" height="7" fill={color} />
      <rect x="7" y="9" width="2" height="3" fill="#120f17" />
    </svg>
  );
}

export function SoundIcon({ size = 14, muted = false, color = '#e2dce9' }: IconProps & { muted?: boolean }) {
  return (
    <svg width={size} height={size} viewBox="0 0 16 16" fill="none" shapeRendering="crispEdges" style={{ display: 'inline-block', verticalAlign: 'middle' }}>
      <rect x="2" y="6" width="3" height="4" fill={color} />
      <rect x="5" y="4" width="2" height="8" fill={color} />
      <rect x="7" y="3" width="2" height="10" fill={color} />
      {muted ? (
        <>
          <rect x="11" y="5" width="2" height="2" fill="#ef4444" />
          <rect x="13" y="7" width="2" height="2" fill="#ef4444" />
          <rect x="11" y="9" width="2" height="2" fill="#ef4444" />
          <rect x="13" y="5" width="2" height="2" fill="#ef4444" />
          <rect x="11" y="7" width="2" height="2" fill="#ef4444" />
          <rect x="13" y="9" width="2" height="2" fill="#ef4444" />
        </>
      ) : (
        <>
          <rect x="11" y="6" width="1" height="4" fill="#f0c75e" />
          <rect x="13" y="4" width="1" height="8" fill="#f0c75e" />
        </>
      )}
    </svg>
  );
}

export function MapIcon({ size = 14, color = '#e2dce9' }: IconProps) {
  return (
    <svg width={size} height={size} viewBox="0 0 16 16" fill="none" shapeRendering="crispEdges" style={{ display: 'inline-block', verticalAlign: 'middle' }}>
      <rect x="2" y="3" width="4" height="10" fill={color} />
      <rect x="6" y="4" width="4" height="10" fill="#a89fb5" />
      <rect x="10" y="2" width="4" height="10" fill={color} />
      <rect x="7" y="7" width="2" height="2" fill="#4ade80" />
    </svg>
  );
}

export function GearIcon({ size = 14, color = '#e2dce9' }: IconProps) {
  return (
    <svg width={size} height={size} viewBox="0 0 16 16" fill="none" shapeRendering="crispEdges" style={{ display: 'inline-block', verticalAlign: 'middle' }}>
      <rect x="7" y="2" width="2" height="2" fill={color} />
      <rect x="7" y="12" width="2" height="2" fill={color} />
      <rect x="2" y="7" width="2" height="2" fill={color} />
      <rect x="12" y="7" width="2" height="2" fill={color} />
      <rect x="4" y="4" width="8" height="8" fill={color} />
      <rect x="6" y="6" width="4" height="4" fill="#17141d" />
    </svg>
  );
}

export function HelpIcon({ size = 14, color = '#f0c75e' }: IconProps) {
  return (
    <svg width={size} height={size} viewBox="0 0 16 16" fill="none" shapeRendering="crispEdges" style={{ display: 'inline-block', verticalAlign: 'middle' }}>
      <rect x="5" y="2" width="6" height="2" fill={color} />
      <rect x="4" y="4" width="2" height="2" fill={color} />
      <rect x="10" y="4" width="2" height="3" fill={color} />
      <rect x="7" y="7" width="3" height="2" fill={color} />
      <rect x="7" y="9" width="2" height="2" fill={color} />
      <rect x="7" y="12" width="2" height="2" fill={color} />
    </svg>
  );
}

export function ShieldIcon({ size = 13, color = '#ef4444' }: IconProps) {
  return (
    <svg width={size} height={size} viewBox="0 0 16 16" fill="none" shapeRendering="crispEdges" style={{ display: 'inline-block', verticalAlign: 'middle', flexShrink: 0 }}>
      <rect x="3" y="2" width="10" height="7" fill={color} />
      <rect x="4" y="9" width="8" height="3" fill={color} />
      <rect x="6" y="12" width="4" height="2" fill={color} />
      <rect x="7" y="4" width="2" height="6" fill="#120f17" />
      <rect x="6" y="6" width="4" height="2" fill="#120f17" />
    </svg>
  );
}

export function StarIcon({ size = 12, color = '#f0c75e' }: IconProps) {
  return (
    <svg width={size} height={size} viewBox="0 0 16 16" fill="none" shapeRendering="crispEdges" style={{ display: 'inline-block', verticalAlign: 'middle', flexShrink: 0 }}>
      <rect x="7" y="2" width="2" height="12" fill={color} />
      <rect x="2" y="7" width="12" height="2" fill={color} />
      <rect x="5" y="5" width="6" height="6" fill={color} />
    </svg>
  );
}

export function CrownIcon({ size = 13, color = '#facc15' }: IconProps) {
  return (
    <svg width={size} height={size} viewBox="0 0 16 16" fill="none" shapeRendering="crispEdges" style={{ display: 'inline-block', verticalAlign: 'middle', flexShrink: 0 }}>
      <rect x="2" y="4" width="2" height="6" fill={color} />
      <rect x="7" y="2" width="2" height="8" fill="#fef08a" />
      <rect x="12" y="4" width="2" height="6" fill={color} />
      <rect x="4" y="7" width="3" height="3" fill={color} />
      <rect x="9" y="7" width="3" height="3" fill={color} />
      <rect x="2" y="10" width="12" height="3" fill="#b45309" />
      <rect x="3" y="10" width="10" height="2" fill={color} />
      <rect x="7" y="10" width="2" height="2" fill="#ef4444" />
    </svg>
  );
}

export function FlameIcon({ size = 13, color = '#fb923c' }: IconProps) {
  return (
    <svg width={size} height={size} viewBox="0 0 16 16" fill="none" shapeRendering="crispEdges" style={{ display: 'inline-block', verticalAlign: 'middle', flexShrink: 0 }}>
      <rect x="7" y="2" width="2" height="3" fill="#fef08a" />
      <rect x="5" y="4" width="6" height="4" fill={color} />
      <rect x="4" y="7" width="8" height="5" fill="#ef4444" />
      <rect x="6" y="7" width="4" height="4" fill={color} />
      <rect x="7" y="9" width="2" height="3" fill="#fef08a" />
      <rect x="5" y="12" width="6" height="2" fill="#b91c1c" />
    </svg>
  );
}

export function AnvilIcon({ size = 13, color = '#f59e0b' }: IconProps) {
  return (
    <svg width={size} height={size} viewBox="0 0 16 16" fill="none" shapeRendering="crispEdges" style={{ display: 'inline-block', verticalAlign: 'middle', flexShrink: 0 }}>
      <rect x="2" y="5" width="12" height="3" fill="#cbd5e1" />
      <rect x="1" y="5" width="3" height="2" fill="#94a3b8" />
      <rect x="5" y="8" width="6" height="3" fill="#64748b" />
      <rect x="3" y="11" width="10" height="2" fill="#475569" />
      <rect x="7" y="2" width="2" height="2" fill={color} />
      <rect x="10" y="3" width="2" height="1" fill="#fef08a" />
    </svg>
  );
}
