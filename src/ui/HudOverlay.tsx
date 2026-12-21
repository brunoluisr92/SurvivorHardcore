import { useEffect, useRef, useState } from 'react';
import { getItemDef } from '../data/items';
import type { EquipmentSlot } from '../data/types';
import { UPGRADES } from '../data/upgrades';
import type { GameSimulation } from '../sim/engine';
import { TILE_WALL } from '../sim/mapGrid';
import { ActionBar } from './ActionBar';
import type { HudSnapshot, ServerLogLine } from './hudSnapshot';
import { getItemIconUrl } from './spellIcons';

interface HudOverlayProps {
  hud: HudSnapshot;
  simRef: React.RefObject<GameSimulation | null>;
  serverLog: ServerLogLine[];
  muted: boolean;
  onTriggerAction: (actionId: string) => void;
  onEquipFromBackpack: (itemId: string) => void;
  onOpenShrine: () => void;
  onToggleMute: () => void;
  onTogglePause: () => void;
}

function formatTime(sec: number): string {
  const m = Math.floor(sec / 60);
  const s = Math.floor(sec % 60);
  return `${m}:${s < 10 ? '0' : ''}${s}`;
}

const STATUS_LABELS: Record<string, { label: string; color: string }> = {
  magic_shield: { label: 'SHIELD', color: '#3b82f6' },
  haste: { label: 'HASTE', color: '#38bdf8' },
  blood_rage: { label: 'RAGE', color: '#ef4444' },
  iron_guard: { label: 'GUARD', color: '#cbd5e1' },
  eagle_eye: { label: 'EAGLE EYE', color: '#f59e0b' },
  radiant_ward: { label: 'WARD', color: '#fde047' },
  regen: { label: 'REGEN', color: '#34d399' },
  light: { label: 'LIGHT', color: '#facc15' },
  paralyze: { label: 'PARALYZED', color: '#a855f7' },
  poison: { label: 'POISONED', color: '#4ade80' },
  burn: { label: 'BURNING', color: '#f97316' },
  drunk: { label: 'DRUNK', color: '#d97706' },
};

const PAPER_DOLL_GRID: Array<EquipmentSlot | null> = [
  'amulet',
  'helmet',
  'ring',
  'weapon',
  'armor',
  'shield',
  null,
  'legs',
  'boots',
];

const RARITY_BORDER: Record<string, string> = {
  common: '#5c5566',
  uncommon: '#4ade80',
  rare: '#60a5fa',
  epic: '#c084fc',
  legendary: '#f0c75e',
};

export function HudOverlay({
  hud,
  simRef,
  serverLog,
  muted,
  onTriggerAction,
  onEquipFromBackpack,
  onOpenShrine,
  onToggleMute,
  onTogglePause,
}: HudOverlayProps) {
  const [panelOpen, setPanelOpen] = useState(true);
  const [sideTab, setSideTab] = useState<'gear' | 'skills'>('gear');
  const [levelFlash, setLevelFlash] = useState(false);
  const prevLevelRef = useRef(hud.level);
  const minimapRef = useRef<HTMLCanvasElement | null>(null);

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

  // Draw crisp live Minimap
  useEffect(() => {
    const canvas = minimapRef.current;
    const sim = simRef.current;
    if (!canvas || !sim || !panelOpen) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const map = sim.map;
    const scaleX = canvas.width / map.widthTiles;
    const scaleY = canvas.height / map.heightTiles;

    ctx.fillStyle = '#120f17';
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    ctx.fillStyle = '#4c4559';
    for (let ty = 0; ty < map.heightTiles; ty++) {
      for (let tx = 0; tx < map.widthTiles; tx++) {
        if (map.tiles[ty * map.widthTiles + tx] === TILE_WALL) {
          ctx.fillRect(tx * scaleX, ty * scaleY, Math.ceil(scaleX), Math.ceil(scaleY));
        }
      }
    }

    ctx.fillStyle = '#38bdf8';
    for (const w of map.tempWalls) {
      ctx.fillRect(w.tx * scaleX, w.ty * scaleY, Math.ceil(scaleX), Math.ceil(scaleY));
    }

    for (const m of sim.monsters) {
      const mx = (m.x / map.widthPx) * canvas.width;
      const my = (m.y / map.heightPx) * canvas.height;
      ctx.fillStyle = m.isBoss ? '#facc15' : '#ef4444';
      const sz = m.isBoss ? 5 : 2.5;
      ctx.fillRect(mx - sz / 2, my - sz / 2, sz, sz);
    }

    const px = (sim.player.x / map.widthPx) * canvas.width;
    const py = (sim.player.y / map.heightPx) * canvas.height;
    ctx.fillStyle = '#4ade80';
    ctx.fillRect(px - 2.5, py - 2.5, 5, 5);
  }, [hud, panelOpen, simRef]);

  const hpPct = Math.max(0, Math.min(100, (hud.hp / Math.max(1, hud.maxHp)) * 100));
  const mpPct = Math.max(0, Math.min(100, (hud.mana / Math.max(1, hud.maxMana)) * 100));
  const xpPct = Math.max(0, Math.min(100, (hud.xp / Math.max(1, hud.xpToNext)) * 100));
  const wavePct = Math.max(0, Math.min(100, (hud.floorTime / Math.max(1, hud.bossSpawnTime)) * 100));

  const activeUpgrades = Object.entries(hud.upgradeStacks).filter(([, count]) => count > 0);

  return (
    <div
      style={{
        position: 'fixed',
        inset: 0,
        pointerEvents: 'none',
        display: 'flex',
        flexDirection: 'column',
        justifyContent: 'space-between',
        padding: '12px',
        zIndex: 10,
      }}
    >
      {/* TOP BAR ROW */}
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: '10px' }}>
        {/* TOP-LEFT: Hero Portrait Medallion + Linked Metallic Vitals */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: '6px', pointerEvents: 'auto' }}>
          <div style={{ display: 'flex', alignItems: 'center' }}>
            {/* Ornate Gold-Framed Hero Portrait Medallion + Level Shield */}
            <div
              className="rpg-medallion"
              style={{
                width: '64px',
                height: '64px',
                position: 'relative',
                zIndex: 2,
                display: 'grid',
                placeItems: 'center',
                flexShrink: 0,
                boxShadow: levelFlash
                  ? '0 0 22px rgba(240, 199, 94, 0.85), inset 0 0 12px rgba(240, 199, 94, 0.4)'
                  : undefined,
              }}
            >
              <img
                src={`/assets/sprites/${hud.vocationId}.png`}
                alt={hud.vocationId}
                style={{ width: '54px', height: '54px', imageRendering: 'pixelated', objectFit: 'contain' }}
              />
              {/* Level Crest Shield */}
              <div
                style={{
                  position: 'absolute',
                  bottom: '-7px',
                  left: '50%',
                  transform: 'translateX(-50%)',
                  background: levelFlash
                    ? 'linear-gradient(180deg, #fef08a 0%, #d97706 100%)'
                    : 'linear-gradient(180deg, #3b3248 0%, #17131e 100%)',
                  border: '1px solid #f0c75e',
                  padding: '1px 7px',
                  fontSize: '8px',
                  color: levelFlash ? '#0c0a0e' : '#fef08a',
                  whiteSpace: 'nowrap',
                  boxShadow: '0 2px 4px #000',
                }}
              >
                LV.{hud.level}
              </div>
            </div>

            {/* Linked Iron & Gold Vitals Plate */}
            <div
              className={levelFlash ? 'rpg-gold-frame' : 'rpg-iron-panel'}
              style={{
                marginLeft: '-4px',
                padding: '7px 10px 7px 12px',
                width: '222px',
              }}
            >
              {levelFlash && (
                <div
                  style={{
                    background: 'linear-gradient(90deg, #92400e, #f0c75e, #92400e)',
                    color: '#0c0a0e',
                    fontSize: '8px',
                    fontWeight: 'bold',
                    textAlign: 'center',
                    padding: '1px 4px',
                    marginBottom: '4px',
                  }}
                >
                  ★ LEVEL {hud.level} ADVANCEMENT! ★
                </div>
              )}

              {/* Metallic HP Track */}
              <div className="rpg-bar-track" style={{ height: '16px', marginBottom: '4px' }}>
                <div
                  style={{
                    width: `${hpPct}%`,
                    height: '100%',
                    background: 'linear-gradient(180deg, #ef4444 0%, #b91c1c 60%, #7f1d1d 100%)',
                    transition: 'width 80ms linear',
                  }}
                />
                <span style={barTextStyle}>
                  {hud.hp} / {hud.maxHp}
                </span>
              </div>

              {/* Metallic Mana Track */}
              <div className="rpg-bar-track" style={{ height: '14px', marginBottom: '4px' }}>
                <div
                  style={{
                    width: `${mpPct}%`,
                    height: '100%',
                    background: 'linear-gradient(180deg, #3b82f6 0%, #1d4ed8 60%, #1e3a8a 100%)',
                    transition: 'width 80ms linear',
                  }}
                />
                <span style={barTextStyle}>
                  {hud.mana} / {hud.maxMana}
                </span>
              </div>

              {/* Slim Molten-Gold XP Track */}
              <div className="rpg-bar-track" style={{ height: '8px', marginBottom: '5px' }}>
                <div
                  style={{
                    width: `${levelFlash ? 100 : xpPct}%`,
                    height: '100%',
                    background: 'linear-gradient(90deg, #b45309, #f0c75e, #fef08a)',
                    transition: 'width 120ms ease',
                  }}
                />
              </div>

              {/* Compact Icon Stat Strip */}
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: '8px' }}>
                <span style={{ color: '#f0c75e', display: 'flex', alignItems: 'center', gap: '3px' }}>
                  <img src="/assets/loot/loot_gold.png" alt="gp" style={{ width: '11px', height: '11px', imageRendering: 'pixelated' }} />
                  {hud.gold}
                </span>
                <span style={{ color: '#d4cedb' }}>☠ {hud.kills}</span>
                <span style={{ color: hud.foodTimer > 0 ? '#4ade80' : '#f87171', display: 'flex', alignItems: 'center', gap: '3px' }}>
                  <img src="/assets/loot/loot_meat.png" alt="food" style={{ width: '11px', height: '11px', imageRendering: 'pixelated' }} />
                  {hud.foodTimer > 0 ? `${Math.ceil(hud.foodTimer)}s` : 'LOW'}
                </span>
              </div>
            </div>
          </div>

          {/* Active Status Pills & Shield-Break Alert */}
          {(hud.statuses.length > 0 || hud.shieldedHitsThisCycle >= 3) && (
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: '4px', maxWidth: '286px', paddingLeft: '4px' }}>
              {hud.shieldedHitsThisCycle >= 3 && (
                <span
                  style={{
                    fontSize: '8px',
                    padding: '2px 6px',
                    background: '#7f1d1d',
                    border: '1px solid #ef4444',
                    color: '#fecaca',
                    boxShadow: '0 0 8px rgba(239,68,68,0.6)',
                  }}
                >
                  ⚠ SHIELD BREAK!
                </span>
              )}
              {hud.statuses.map((st) => {
                const info = STATUS_LABELS[st.type];
                if (!info) return null;
                return (
                  <span
                    key={st.type}
                    style={{
                      fontSize: '8px',
                      padding: '2px 5px',
                      background: 'rgba(18, 15, 23, 0.9)',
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

        {/* TOP-CENTER: Ornate Dungeon Crest + Live Wave-to-Boss Progress Bar */}
        <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '6px', pointerEvents: 'auto' }}>
          <div
            className="rpg-iron-panel"
            style={{
              padding: '6px 16px 8px',
              minWidth: '290px',
              textAlign: 'center',
              borderColor: hud.bossSpawned && !hud.bossDefeated ? '#ef4444' : '#756b84',
            }}
          >
            <div
              style={{
                fontFamily: 'var(--font-title)',
                fontSize: '12px',
                letterSpacing: '1.5px',
                color: 'var(--ui-gold-bright)',
                textShadow: '1px 1px 0 #09070c',
              }}
            >
              FLOOR -{hud.floorNumber} • {hud.floorName.toUpperCase()}
            </div>

            {!hud.bossSpawned && !hud.bossDefeated && (
              <div style={{ marginTop: '5px' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '8px', color: '#c4bcd0', marginBottom: '3px' }}>
                  <span>WAVE ESCALATION</span>
                  <span style={{ color: '#fca5a5' }}>
                    ☠ RAID IN {formatTime(Math.max(0, hud.bossSpawnTime - hud.floorTime))}
                  </span>
                </div>
                <div className="rpg-bar-track" style={{ height: '6px' }}>
                  <div
                    style={{
                      width: `${wavePct}%`,
                      height: '100%',
                      background: 'linear-gradient(90deg, #b45309 0%, #ea580c 60%, #dc2626 100%)',
                      transition: 'width 200ms linear',
                    }}
                  />
                </div>
              </div>
            )}

            {hud.bossSpawned && !hud.bossDefeated && hud.bossMaxHp > 0 && (
              <div style={{ marginTop: '5px' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '9px', color: '#ff4d4d', marginBottom: '3px' }}>
                  <span>☠ {hud.bossName}</span>
                  <span>
                    {hud.bossHp} / {hud.bossMaxHp}
                  </span>
                </div>
                <div className="rpg-bar-track" style={{ height: '12px', borderColor: '#ef4444' }}>
                  <div
                    style={{
                      width: `${Math.max(0, (hud.bossHp / hud.bossMaxHp) * 100)}%`,
                      height: '100%',
                      background: 'linear-gradient(180deg, #ef4444 0%, #991b1b 70%, #450a0a 100%)',
                    }}
                  />
                </div>
              </div>
            )}

            {hud.bossDefeated && (
              <div style={{ fontSize: '9px', color: '#4ade80', marginTop: '4px' }}>
                ✦ BOSS SLAIN — SANCTUARY PORTAL OPEN ✦
              </div>
            )}
          </div>

          {hud.bossDefeated && (
            <button
              type="button"
              onClick={onOpenShrine}
              className="rpg-gold-frame"
              style={{
                padding: '9px 18px',
                background: 'linear-gradient(180deg, #b45309 0%, #78350f 100%)',
                color: '#fef08a',
                fontSize: '11px',
                cursor: 'pointer',
                boxShadow: '0 0 18px rgba(240,199,94,0.45)',
              }}
            >
              ★ ENTER NPC SHRINE (SHOP / EXTRACT / DESCEND)
            </button>
          )}
        </div>

        {/* TOP-RIGHT: Icon Controls + Compass Minimap + Unified Gear/Skills Panel */}
        <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-end', gap: '6px', pointerEvents: 'auto' }}>
          <div style={{ display: 'flex', gap: '5px' }}>
            <button
              type="button"
              onClick={onToggleMute}
              title={muted ? 'Unmute Audio' : 'Mute Audio'}
              className="rpg-icon-btn"
            >
              {muted ? '🔇' : '🔊'}
            </button>
            <button
              type="button"
              onClick={() => setPanelOpen((v) => !v)}
              title={panelOpen ? 'Collapse Side Panel' : 'Expand Side Panel'}
              className="rpg-icon-btn"
              style={{ color: panelOpen ? '#fef08a' : '#9c92aa' }}
            >
              🗺
            </button>
            <button
              type="button"
              onClick={onTogglePause}
              title="Pause / Settings (ESC)"
              className="rpg-icon-btn"
            >
              ⚙
            </button>
          </div>

          {panelOpen && (
            <div className="rpg-iron-panel" style={{ width: '214px', padding: '8px', display: 'flex', flexDirection: 'column', gap: '8px' }}>
              {/* Compass-Framed Live Minimap */}
              <div style={{ position: 'relative' }}>
                <div
                  className="rpg-well"
                  style={{
                    padding: '2px',
                    borderColor: '#c89b3c',
                    position: 'relative',
                  }}
                >
                  <canvas ref={minimapRef} width={192} height={106} style={{ display: 'block', width: '100%' }} />
                  <span style={{ position: 'absolute', top: '2px', left: '50%', transform: 'translateX(-50%)', fontSize: '7px', color: '#f0c75e', textShadow: '1px 1px 0 #000' }}>
                    N
                  </span>
                </div>
              </div>

              {/* [⚔ GEAR | ★ SKILLS] Live Tab Switcher */}
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '4px' }}>
                <button
                  type="button"
                  onClick={() => setSideTab('gear')}
                  className={sideTab === 'gear' ? 'rpg-gold-frame' : 'rpg-well'}
                  style={{
                    padding: '5px',
                    fontSize: '9px',
                    color: sideTab === 'gear' ? '#fef08a' : '#9c92aa',
                    cursor: 'pointer',
                  }}
                >
                  ⚔ GEAR
                </button>
                <button
                  type="button"
                  onClick={() => setSideTab('skills')}
                  className={sideTab === 'skills' ? 'rpg-gold-frame' : 'rpg-well'}
                  style={{
                    padding: '5px',
                    fontSize: '9px',
                    color: sideTab === 'skills' ? '#fef08a' : '#9c92aa',
                    cursor: 'pointer',
                  }}
                >
                  ★ SKILLS
                </button>
              </div>

              {sideTab === 'gear' ? (
                <>
                  <div>
                    <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '8px', color: '#9c92aa', marginBottom: '4px' }}>
                      <span>EQUIPMENT</span>
                      <span style={{ color: '#e2dce9' }}>ARM {hud.stats.armor} • DEF {hud.stats.shieldDef}</span>
                    </div>
                    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: '4px' }}>
                      {PAPER_DOLL_GRID.map((slot, idx) => {
                        if (!slot) {
                          return (
                            <div
                              key={`center_${idx}`}
                              style={{ height: '42px', display: 'grid', placeItems: 'center', opacity: 0.75 }}
                            >
                              <img
                                src={`/assets/sprites/${hud.vocationId}.png`}
                                alt={hud.vocationId}
                                style={{ width: '36px', height: '36px', imageRendering: 'pixelated', objectFit: 'contain' }}
                              />
                            </div>
                          );
                        }
                        const id = hud.equipment[slot];
                        const def = id ? getItemDef(id) : undefined;
                        return (
                          <div
                            key={slot}
                            className="rpg-slot"
                            title={def ? `${def.name}: ${def.description}` : `Empty ${slot}`}
                            style={{
                              height: '42px',
                              display: 'grid',
                              placeItems: 'center',
                              borderColor: def ? RARITY_BORDER[def.rarity] : undefined,
                            }}
                          >
                            {def ? (
                              <img
                                src={getItemIconUrl(def.id)}
                                alt={def.name}
                                style={{ width: '32px', height: '32px', imageRendering: 'pixelated', objectFit: 'contain' }}
                              />
                            ) : (
                              <span style={{ fontSize: '7px', color: '#534a61' }}>
                                {slot.slice(0, 4).toUpperCase()}
                              </span>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  </div>

                  <div>
                    <div style={{ fontSize: '8px', color: '#9c92aa', marginBottom: '3px' }}>
                      BACKPACK (CLICK GEAR TO EQUIP)
                    </div>
                    <div className="rpg-well" style={{ padding: '4px', maxHeight: '112px', overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: '3px' }}>
                      {hud.backpack.map((stack) => {
                        const def = getItemDef(stack.itemId);
                        if (!def) return null;
                        const isGear = def.category === 'equipment';
                        return (
                          <button
                            key={stack.itemId}
                            type="button"
                            onClick={() => isGear && onEquipFromBackpack(stack.itemId)}
                            title={def.description}
                            style={{
                              background: isGear ? '#2f2838' : 'rgba(20,17,24,0.65)',
                              border: isGear ? `1px solid ${RARITY_BORDER[def.rarity]}` : '1px solid #2b2633',
                              padding: '3px 5px',
                              display: 'flex',
                              justifyContent: 'space-between',
                              alignItems: 'center',
                              fontSize: '8px',
                              color: def.colorHex,
                              cursor: isGear ? 'pointer' : 'default',
                              textAlign: 'left',
                            }}
                          >
                            <span style={{ display: 'flex', alignItems: 'center', gap: '5px', overflow: 'hidden' }}>
                              <img
                                src={getItemIconUrl(stack.itemId)}
                                alt={def.name}
                                style={{ width: '16px', height: '16px', imageRendering: 'pixelated', flexShrink: 0 }}
                              />
                              <span style={{ whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                                {def.name}
                              </span>
                            </span>
                            <span style={{ color: '#e2dce9', marginLeft: '4px' }}>x{stack.count}</span>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                </>
              ) : (
                <div style={{ display: 'flex', flexDirection: 'column', gap: '7px' }}>
                  <div className="rpg-well" style={{ padding: '7px', display: 'flex', flexDirection: 'column', gap: '6px' }}>
                    <div style={{ fontSize: '8px', color: 'var(--ui-gold-bright)' }}>COMBAT SKILLS (LIVE)</div>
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

                  <div className="rpg-well" style={{ padding: '7px', display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '5px', fontSize: '8px' }}>
                    <div style={{ color: '#cbd5e1' }}>ARMOR: <strong style={{ color: '#fff' }}>{hud.stats.armor}</strong></div>
                    <div style={{ color: '#cbd5e1' }}>SHIELD: <strong style={{ color: '#fff' }}>{hud.stats.shieldDef}</strong></div>
                    <div style={{ color: '#38bdf8' }}>SPEED: <strong style={{ color: '#fff' }}>{Math.round(hud.stats.speed)}</strong></div>
                    <div style={{ color: '#facc15' }}>CD: <strong style={{ color: '#fff' }}>{Math.round(hud.stats.cooldownMult * 100)}%</strong></div>
                  </div>

                  <div className="rpg-well" style={{ padding: '7px', display: 'flex', flexDirection: 'column', gap: '4px', fontSize: '8px' }}>
                    <div style={{ color: '#9c92aa' }}>RESISTANCES</div>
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
                  </div>

                  {activeUpgrades.length > 0 && (
                    <div className="rpg-well" style={{ padding: '6px', maxHeight: '80px', overflowY: 'auto', fontSize: '8px' }}>
                      <div style={{ color: 'var(--ui-gold-bright)', marginBottom: '3px' }}>ACTIVE MASTERIES</div>
                      {activeUpgrades.map(([uid, count]) => {
                        const def = UPGRADES.find((u) => u.id === uid);
                        return (
                          <div key={uid} style={{ display: 'flex', justifyContent: 'space-between', color: '#d4cedb', marginBottom: '2px' }}>
                            <span>{def?.name ?? uid}</span>
                            <span style={{ color: '#f0c75e' }}>{'★'.repeat(count)}</span>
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

      {/* BOTTOM-LEFT: Sleek Translucent Combat Chronicle (fades cleanly into dungeon corner) */}
      <div style={{ display: 'flex', justifyContent: 'flex-start', alignItems: 'flex-end' }}>
        <div
          className="rpg-chronicle"
          style={{
            width: '325px',
            maxHeight: '116px',
            padding: '10px 12px 6px 10px',
            overflow: 'hidden',
            pointerEvents: 'none',
          }}
        >
          <div style={{ fontFamily: 'var(--font-log)', fontSize: '15px', lineHeight: 1.18, textShadow: '1px 1px 2px #000' }}>
            {serverLog.slice(-5).map((line) => (
              <div
                key={line.id}
                style={{
                  color:
                    line.tone === 'loot'
                      ? 'var(--log-loot)'
                      : line.tone === 'raid' || line.tone === 'danger'
                        ? 'var(--log-raid)'
                        : 'var(--log-system)',
                }}
              >
                {line.text}
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* BOTTOM-CENTER: Ornate 2-Row Medieval Pixel-Icon Action Bar */}
      <ActionBar hud={hud} onTriggerAction={onTriggerAction} />
    </div>
  );
}

const barTextStyle: React.CSSProperties = {
  position: 'absolute',
  inset: 0,
  display: 'flex',
  alignItems: 'center',
  justifyContent: 'center',
  fontSize: '9px',
  color: '#ffffff',
  textShadow: '1px 1px 0 #000, -1px 0 0 #000',
  zIndex: 1,
};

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
  const pct = Math.max(2, Math.min(100, Math.round(progress * 100)));
  return (
    <div>
      <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '8px', marginBottom: '2px' }}>
        <span style={{ color: '#d4cedb' }}>{label}</span>
        <strong style={{ color }}>{value}</strong>
      </div>
      <div style={{ height: '5px', background: '#0e0c12', border: '1px solid #352f3f' }}>
        <div style={{ width: `${pct}%`, height: '100%', background: color, transition: 'width 120ms linear' }} />
      </div>
    </div>
  );
}
