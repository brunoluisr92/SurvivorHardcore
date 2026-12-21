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

  // Trigger golden HUD surge whenever level advances!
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

    ctx.fillStyle = '#15121a';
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
        padding: '10px',
        zIndex: 10,
      }}
    >
      {/* TOP BAR ROW */}
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: '10px' }}>
        {/* Top-Left: Classic RPG Vitals with Golden Level-Up Surge */}
        <div
          className={levelFlash ? 'rpg-gold-frame' : 'rpg-frame'}
          style={{
            padding: '8px 10px',
            width: '264px',
            pointerEvents: 'auto',
            boxShadow: levelFlash
              ? '0 0 22px rgba(240, 199, 94, 0.65), inset 0 0 12px rgba(240, 199, 94, 0.25)'
              : undefined,
            transition: 'box-shadow 300ms ease',
          }}
        >
          {/* Golden Level-Up Celebration Ribbon */}
          {levelFlash && (
            <div
              style={{
                background: 'linear-gradient(90deg, #92400e, #f0c75e, #92400e)',
                color: '#0c0a0e',
                fontSize: '9px',
                fontWeight: 'bold',
                textAlign: 'center',
                padding: '2px 4px',
                marginBottom: '6px',
                letterSpacing: '1px',
              }}
            >
              ★ LEVEL {hud.level} ADVANCEMENT! ★
            </div>
          )}

          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: '10px', marginBottom: '6px' }}>
            <span style={{ color: 'var(--ui-gold-bright)', display: 'flex', alignItems: 'center', gap: '6px' }}>
              <img
                src={`/assets/sprites/${hud.vocationId}.png`}
                alt={hud.vocationId}
                style={{ width: '18px', height: '18px', imageRendering: 'pixelated' }}
              />
              {hud.vocationId.toUpperCase()} LV.{hud.level}
            </span>
            <span style={{ color: '#f0c75e', display: 'flex', alignItems: 'center', gap: '4px' }}>
              <img src="/assets/loot/loot_gold.png" alt="gp" style={{ width: '12px', height: '12px', imageRendering: 'pixelated' }} />
              {hud.gold} gp
            </span>
          </div>

          {/* HP Bar */}
          <div className="rpg-well" style={{ height: '16px', position: 'relative', marginBottom: '5px' }}>
            <div
              style={{
                width: `${hpPct}%`,
                height: '100%',
                background: 'linear-gradient(180deg, var(--ui-hp-hi) 0%, var(--ui-hp-lo) 100%)',
                transition: 'width 80ms linear',
              }}
            />
            <span
              style={{
                position: 'absolute',
                inset: 0,
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                fontSize: '9px',
                textShadow: '1px 1px 0 #000',
              }}
            >
              HP {hud.hp} / {hud.maxHp}
            </span>
          </div>

          {/* Mana Bar */}
          <div className="rpg-well" style={{ height: '15px', position: 'relative', marginBottom: '5px' }}>
            <div
              style={{
                width: `${mpPct}%`,
                height: '100%',
                background: 'linear-gradient(180deg, var(--ui-mp-hi) 0%, var(--ui-mp-lo) 100%)',
                transition: 'width 80ms linear',
              }}
            />
            <span
              style={{
                position: 'absolute',
                inset: 0,
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                fontSize: '9px',
                textShadow: '1px 1px 0 #000',
              }}
            >
              MP {hud.mana} / {hud.maxMana}
            </span>
          </div>

          {/* Upgraded XP Progress Bar with XP readout */}
          <div
            className="rpg-well"
            style={{
              height: '10px',
              position: 'relative',
              marginBottom: '6px',
              borderColor: levelFlash ? '#f0c75e' : undefined,
            }}
          >
            <div
              style={{
                width: `${levelFlash ? 100 : xpPct}%`,
                height: '100%',
                background: levelFlash
                  ? 'linear-gradient(90deg, #f59e0b, #fef08a, #f59e0b)'
                  : 'linear-gradient(90deg, var(--ui-xp-fill), var(--ui-xp-hi))',
                transition: 'width 120ms ease',
              }}
            />
            <span
              style={{
                position: 'absolute',
                inset: 0,
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                fontSize: '7px',
                color: '#fefce8',
                textShadow: '1px 1px 0 #000',
              }}
            >
              XP {Math.floor(xpPct)}%
            </span>
          </div>

          {/* Mini stats + Food */}
          <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '9px', color: '#b5acc2' }}>
            <span>KILLS: {hud.kills}</span>
            <span style={{ color: hud.foodTimer > 0 ? '#4ade80' : '#f87171' }}>
              {hud.foodTimer > 0 ? `FED ${Math.ceil(hud.foodTimer)}s` : 'HUNGRY'}
            </span>
          </div>

          {/* Active Status Badges & Shield-Break Alert */}
          {(hud.statuses.length > 0 || hud.shieldedHitsThisCycle >= 3) && (
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: '4px', marginTop: '6px' }}>
              {hud.shieldedHitsThisCycle >= 3 && (
                <span
                  style={{
                    fontSize: '8px',
                    padding: '2px 5px',
                    background: '#7f1d1d',
                    border: '1px solid #ef4444',
                    color: '#fecaca',
                  }}
                >
                  SHIELD BREAK!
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
                      background: '#141118',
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

        {/* Top-Center: Floor Timer / Boss HP / Enter Shrine Banner */}
        <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '6px', pointerEvents: 'auto' }}>
          <div className="rpg-frame" style={{ padding: '6px 14px', textAlign: 'center', minWidth: '240px' }}>
            <div style={{ fontSize: '10px', color: 'var(--ui-gold-bright)' }}>
              FLOOR -{hud.floorNumber}: {hud.floorName.toUpperCase()}
            </div>
            <div style={{ fontSize: '9px', color: '#c4bcd0', marginTop: '3px' }}>
              {hud.bossDefeated
                ? 'FLOOR BOSS SLAIN — SANCTUARY OPEN'
                : hud.bossSpawned
                  ? 'RAID IN PROGRESS!'
                  : `RAID BOSS IN ${formatTime(Math.max(0, hud.bossSpawnTime - hud.floorTime))}`}
            </div>
          </div>

          {hud.bossSpawned && !hud.bossDefeated && hud.bossMaxHp > 0 && (
            <div className="rpg-gold-frame" style={{ padding: '6px 12px', width: '340px' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '10px', color: '#ff4d4d', marginBottom: '4px' }}>
                <span>☠ {hud.bossName}</span>
                <span>
                  {hud.bossHp} / {hud.bossMaxHp}
                </span>
              </div>
              <div className="rpg-well" style={{ height: '12px' }}>
                <div
                  style={{
                    width: `${Math.max(0, (hud.bossHp / hud.bossMaxHp) * 100)}%`,
                    height: '100%',
                    background: 'linear-gradient(180deg, #ef4444 0%, #7f1d1d 100%)',
                  }}
                />
              </div>
            </div>
          )}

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
              }}
            >
              ★ ENTER NPC SHRINE (SHOP / EXTRACT / DESCEND)
            </button>
          )}
        </div>

        {/* Top-Right: Tabbed Visual Paper-Doll & Live Skills Panel */}
        <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-end', gap: '6px', pointerEvents: 'auto' }}>
          <div style={{ display: 'flex', gap: '4px' }}>
            <button
              type="button"
              onClick={onToggleMute}
              className="rpg-frame"
              style={{ padding: '5px 8px', fontSize: '9px', color: '#ede7f3', cursor: 'pointer' }}
            >
              {muted ? 'SFX OFF' : 'SFX ON'}
            </button>
            <button
              type="button"
              onClick={() => setPanelOpen((v) => !v)}
              className="rpg-frame"
              style={{ padding: '5px 8px', fontSize: '9px', color: 'var(--ui-gold-bright)', cursor: 'pointer' }}
            >
              {panelOpen ? 'HIDE PANEL' : 'SHOW PANEL'}
            </button>
            <button
              type="button"
              onClick={onTogglePause}
              className="rpg-frame"
              style={{ padding: '5px 8px', fontSize: '9px', color: '#ede7f3', cursor: 'pointer' }}
            >
              ESC
            </button>
          </div>

          {panelOpen && (
            <div className="rpg-frame" style={{ width: '218px', padding: '8px', display: 'flex', flexDirection: 'column', gap: '8px' }}>
              {/* Live Minimap */}
              <div>
                <div style={{ fontSize: '8px', color: '#9c92aa', marginBottom: '3px' }}>MINIMAP</div>
                <div className="rpg-well" style={{ padding: '2px' }}>
                  <canvas ref={minimapRef} width={196} height={110} style={{ display: 'block', width: '100%' }} />
                </div>
              </div>

              {/* [GEAR | SKILLS] Live Tab Switcher */}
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
                  {/* Visual 3x3 Medieval RPG Paper-Doll */}
                  <div>
                    <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '8px', color: '#9c92aa', marginBottom: '4px' }}>
                      <span>PAPER-DOLL</span>
                      <span>ARM {hud.stats.armor} • DEF {hud.stats.shieldDef}</span>
                    </div>
                    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: '4px' }}>
                      {PAPER_DOLL_GRID.map((slot, idx) => {
                        if (!slot) {
                          return (
                            <div
                              key={`center_${idx}`}
                              style={{
                                height: '44px',
                                display: 'grid',
                                placeItems: 'center',
                                opacity: 0.7,
                              }}
                            >
                              <img
                                src={`/assets/sprites/${hud.vocationId}.png`}
                                alt={hud.vocationId}
                                style={{ width: '38px', height: '38px', imageRendering: 'pixelated', objectFit: 'contain' }}
                              />
                            </div>
                          );
                        }
                        const id = hud.equipment[slot];
                        const def = id ? getItemDef(id) : undefined;
                        return (
                          <div
                            key={slot}
                            className="rpg-well"
                            title={def ? `${def.name}: ${def.description}` : `Empty ${slot}`}
                            style={{
                              height: '44px',
                              position: 'relative',
                              display: 'grid',
                              placeItems: 'center',
                              borderColor: def ? RARITY_BORDER[def.rarity] : undefined,
                            }}
                          >
                            {def ? (
                              <img
                                src={getItemIconUrl(def.id)}
                                alt={def.name}
                                style={{ width: '34px', height: '34px', imageRendering: 'pixelated', objectFit: 'contain' }}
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

                  {/* Visual Backpack with Item Icons */}
                  <div>
                    <div style={{ fontSize: '8px', color: '#9c92aa', marginBottom: '3px' }}>
                      BACKPACK (CLICK GEAR TO EQUIP)
                    </div>
                    <div className="rpg-well" style={{ padding: '4px', maxHeight: '116px', overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: '3px' }}>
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
                /* LIVE SKILLS & RESISTANCES TAB */
                <div style={{ display: 'flex', flexDirection: 'column', gap: '7px' }}>
                  <div className="rpg-well" style={{ padding: '7px', display: 'flex', flexDirection: 'column', gap: '6px' }}>
                    <div style={{ fontSize: '8px', color: 'var(--ui-gold-bright)' }}>COMBAT SKILLS (LIVE)</div>
                    <SkillBarRow
                      label="Melee Fighting"
                      value={hud.stats.meleeSkill}
                      progress={hud.skillProgress.melee}
                      color="#ef4444"
                    />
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
                      color="#a855f7"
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

      {/* BOTTOM-LEFT: Compact Server Log */}
      <div style={{ display: 'flex', justifyContent: 'flex-start', alignItems: 'flex-end' }}>
        <div
          className="rpg-frame"
          style={{
            width: '320px',
            maxHeight: '108px',
            padding: '6px 8px',
            overflowY: 'auto',
            pointerEvents: 'auto',
            backgroundColor: 'rgba(18, 15, 23, 0.86)',
          }}
        >
          <div style={{ fontSize: '8px', color: '#8f869e', marginBottom: '3px' }}>SERVER LOG</div>
          <div style={{ fontFamily: 'var(--font-log)', fontSize: '15px', lineHeight: 1.15 }}>
            {serverLog.slice(-6).map((line) => (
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
