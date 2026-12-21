import { useEffect, useRef, useState } from 'react';
import { getItemDef } from '../data/items';
import { getSpellDef } from '../data/spells';
import type { EquipmentSlot } from '../data/types';
import { getVocationActionSlots, getVocationHealSpell } from '../input/inputManager';
import type { GameSimulation } from '../sim/engine';
import { TILE_WALL } from '../sim/mapGrid';
import type { HudSnapshot, ServerLogLine } from './hudSnapshot';
import { getActionIconUrl } from './spellIcons';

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

function getBackpackCount(hud: HudSnapshot, itemId: string): number {
  return hud.backpack.filter((s) => s.itemId === itemId).reduce((a, b) => a + b.count, 0);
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

const PAPER_DOLL_SLOTS: EquipmentSlot[] = [
  'amulet',
  'helmet',
  'armor',
  'weapon',
  'shield',
  'legs',
  'ring',
  'boots',
];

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
  const minimapRef = useRef<HTMLCanvasElement | null>(null);

  // Draw crisp live Tibia minimap whenever HUD snapshot ticks (~15 Hz)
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

    // Walls
    ctx.fillStyle = '#4c4559';
    for (let ty = 0; ty < map.heightTiles; ty++) {
      for (let tx = 0; tx < map.widthTiles; tx++) {
        if (map.tiles[ty * map.widthTiles + tx] === TILE_WALL) {
          ctx.fillRect(tx * scaleX, ty * scaleY, Math.ceil(scaleX), Math.ceil(scaleY));
        }
      }
    }

    // Magic walls
    ctx.fillStyle = '#38bdf8';
    for (const w of map.tempWalls) {
      ctx.fillRect(w.tx * scaleX, w.ty * scaleY, Math.ceil(scaleX), Math.ceil(scaleY));
    }

    // Monsters & Boss
    for (const m of sim.monsters) {
      const mx = (m.x / map.widthPx) * canvas.width;
      const my = (m.y / map.heightPx) * canvas.height;
      ctx.fillStyle = m.isBoss ? '#facc15' : '#ef4444';
      const sz = m.isBoss ? 5 : 2.5;
      ctx.fillRect(mx - sz / 2, my - sz / 2, sz, sz);
    }

    // Player cross
    const px = (sim.player.x / map.widthPx) * canvas.width;
    const py = (sim.player.y / map.heightPx) * canvas.height;
    ctx.fillStyle = '#4ade80';
    ctx.fillRect(px - 2.5, py - 2.5, 5, 5);
  }, [hud, panelOpen, simRef]);

  const hpPct = Math.max(0, Math.min(100, (hud.hp / Math.max(1, hud.maxHp)) * 100));
  const mpPct = Math.max(0, Math.min(100, (hud.mana / Math.max(1, hud.maxMana)) * 100));
  const xpPct = Math.max(0, Math.min(100, (hud.xp / Math.max(1, hud.xpToNext)) * 100));

  const healSpellId = getVocationHealSpell(hud.vocationId, hud.unlockedSpells);
  const actionSlots = getVocationActionSlots(hud.vocationId);

  const hpPotCount =
    getBackpackCount(hud, 'health_potion') + getBackpackCount(hud, 'strong_health_potion');
  const mpPotCount =
    getBackpackCount(hud, 'mana_potion') + getBackpackCount(hud, 'strong_mana_potion');
  const deathRuneCount = getBackpackCount(hud, 'rune_death');
  const fireballRuneCount = getBackpackCount(hud, 'rune_fireball');
  const wallRuneCount = getBackpackCount(hud, 'rune_barrier');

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
        {/* Top-Left: Classic Tibia Vitals */}
        <div className="rpg-frame" style={{ padding: '8px 10px', width: '252px', pointerEvents: 'auto' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '10px', marginBottom: '6px' }}>
            <span style={{ color: 'var(--ui-gold-bright)' }}>
              {hud.vocationId.toUpperCase()} LV.{hud.level}
            </span>
            <span style={{ color: '#f0c75e' }}>{hud.gold} gp</span>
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

          {/* Slim XP Bar */}
          <div className="rpg-well" style={{ height: '6px', marginBottom: '6px' }}>
            <div
              style={{
                width: `${xpPct}%`,
                height: '100%',
                background: 'linear-gradient(90deg, var(--ui-xp-fill), var(--ui-xp-hi))',
              }}
            />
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

        {/* Top-Right: Compact Toggleable Tibia Side Panel */}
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
            <div className="rpg-frame" style={{ width: '208px', padding: '8px', display: 'flex', flexDirection: 'column', gap: '8px' }}>
              {/* Live Minimap */}
              <div>
                <div style={{ fontSize: '8px', color: '#9c92aa', marginBottom: '3px' }}>MINIMAP</div>
                <div className="rpg-well" style={{ padding: '2px' }}>
                  <canvas ref={minimapRef} width={186} height={112} style={{ display: 'block', width: '100%' }} />
                </div>
              </div>

              {/* Compact Classic Tibia Paper-Doll */}
              <div>
                <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '8px', color: '#9c92aa', marginBottom: '3px' }}>
                  <span>EQUIPMENT</span>
                  <span>ARM {hud.stats.armor} | DEF {hud.stats.shieldDef}</span>
                </div>
                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '3px' }}>
                  {PAPER_DOLL_SLOTS.map((slot) => {
                    const id = hud.equipment[slot];
                    const def = id ? getItemDef(id) : undefined;
                    return (
                      <div
                        key={slot}
                        className="rpg-well"
                        title={def ? `${def.name}: ${def.description}` : `Empty ${slot}`}
                        style={{
                          padding: '3px 5px',
                          fontSize: '8px',
                          color: def ? def.colorHex : '#554d63',
                          whiteSpace: 'nowrap',
                          overflow: 'hidden',
                          textOverflow: 'ellipsis',
                        }}
                      >
                        {def ? def.name.slice(0, 12) : slot.toUpperCase()}
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* Backpack (click equipment to equip!) */}
              <div>
                <div style={{ fontSize: '8px', color: '#9c92aa', marginBottom: '3px' }}>
                  BACKPACK (CLICK GEAR TO EQUIP)
                </div>
                <div className="rpg-well" style={{ padding: '4px', maxHeight: '100px', overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: '2px' }}>
                  {hud.backpack.map((stack) => {
                    const def = getItemDef(stack.itemId);
                    if (!def) return null;
                    const isGear = def.category === 'equipment';
                    return (
                      <button
                        key={stack.itemId}
                        type="button"
                        onClick={() => isGear && onEquipFromBackpack(stack.itemId)}
                        style={{
                          background: isGear ? '#2f2838' : 'transparent',
                          border: isGear ? '1px solid #5c5566' : 'none',
                          padding: '2px 4px',
                          display: 'flex',
                          justifyContent: 'space-between',
                          fontSize: '8px',
                          color: def.colorHex,
                          cursor: isGear ? 'pointer' : 'default',
                          textAlign: 'left',
                        }}
                      >
                        <span>{def.name}</span>
                        <span style={{ color: '#c4bcd0' }}>x{stack.count}</span>
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>
          )}
        </div>
      </div>

      {/* BOTTOM ROW: Server Log + Action Bar */}
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-end', gap: '12px' }}>
        {/* Classic Tibia Server Log */}
        <div
          className="rpg-frame"
          style={{
            width: '340px',
            maxHeight: '112px',
            padding: '6px 8px',
            overflowY: 'auto',
            pointerEvents: 'auto',
            backgroundColor: 'rgba(20, 17, 24, 0.88)',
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

        {/* Pixel-Icon RPG Action Bar */}
        <div
          className="rpg-frame"
          style={{
            padding: '5px 7px',
            display: 'flex',
            alignItems: 'center',
            gap: '4px',
            pointerEvents: 'auto',
            marginRight: 'auto',
          }}
        >
          {/* Quick Heal + Cure Poison */}
          <SpellSlotButton
            hotkey="SPC"
            spellId={healSpellId}
            hud={hud}
            onClick={() => onTriggerAction(healSpellId)}
          />
          <SpellSlotButton
            hotkey="V"
            spellId="cure_poison"
            hud={hud}
            onClick={() => onTriggerAction('cure_poison')}
          />

          <div style={{ width: '2px', height: '42px', background: '#352f3f' }} />

          {/* 8 Vocation Spells */}
          {actionSlots.map((spellId, idx) => (
            <SpellSlotButton
              key={spellId}
              hotkey={`${idx + 1}`}
              spellId={spellId}
              hud={hud}
              onClick={() => onTriggerAction(spellId)}
            />
          ))}

          {/* Dedicated Utility: Torchlight (F) + Haste (SHF for Sorcerer) */}
          <SpellSlotButton
            hotkey="F"
            spellId="lantern_light"
            hud={hud}
            onClick={() => onTriggerAction('lantern_light')}
          />
          {hud.vocationId === 'sorcerer' && (
            <SpellSlotButton
              hotkey="SHF"
              spellId="haste"
              hud={hud}
              onClick={() => onTriggerAction('haste')}
            />
          )}

          <div style={{ width: '2px', height: '42px', background: '#352f3f' }} />

          {/* Potions */}
          <UtilitySlotButton
            actionId="use_hp_potion"
            hotkey="Q"
            label="HP"
            count={hpPotCount}
            color="#ef4444"
            cd={hud.groupCooldowns.potion}
            onClick={() => onTriggerAction('use_hp_potion')}
          />
          <UtilitySlotButton
            actionId="use_mp_potion"
            hotkey="E"
            label="MP"
            count={mpPotCount}
            color="#3b82f6"
            cd={hud.groupCooldowns.potion}
            onClick={() => onTriggerAction('use_mp_potion')}
          />

          <div style={{ width: '2px', height: '42px', background: '#352f3f' }} />

          {/* Runes & Ring Swap */}
          <UtilitySlotButton
            actionId="rune_death"
            hotkey="Z"
            label="DTH"
            count={deathRuneCount}
            color="#c084fc"
            cd={hud.groupCooldowns.attack}
            onClick={() => onTriggerAction('rune_death')}
          />
          <UtilitySlotButton
            actionId="rune_fireball"
            hotkey="X"
            label="FBL"
            count={fireballRuneCount}
            color="#fb923c"
            cd={hud.groupCooldowns.attack}
            onClick={() => onTriggerAction('rune_fireball')}
          />
          <UtilitySlotButton
            actionId="rune_barrier"
            hotkey="C"
            label="WLL"
            count={wallRuneCount}
            color="#38bdf8"
            cd={hud.groupCooldowns.support}
            onClick={() => onTriggerAction('rune_barrier')}
          />
          <UtilitySlotButton
            actionId="quick_swap_ring"
            hotkey="R"
            label="RNG"
            count={
              hud.backpack.filter((s) => getItemDef(s.itemId)?.slot === 'ring').length
            }
            color="#f0c75e"
            cd={0}
            onClick={() => onTriggerAction('quick_swap_ring')}
          />
        </div>
      </div>
    </div>
  );
}

function SpellSlotButton({
  hotkey,
  spellId,
  hud,
  onClick,
}: {
  hotkey: string;
  spellId: string;
  hud: HudSnapshot;
  onClick: () => void;
}) {
  const spell = getSpellDef(spellId);
  if (!spell) return null;

  const unlocked = hud.unlockedSpells.includes(spellId);
  const spellCd = hud.spellCooldowns[spellId] ?? 0;
  const groupCd = hud.groupCooldowns[spell.group];
  const activeCd = Math.max(spellCd, groupCd);
  const manaCost = Math.round(spell.manaCost * hud.stats.manaCostMult);
  const enoughMana = hud.mana >= manaCost;
  const iconUrl = getActionIconUrl(spellId);

  return (
    <button
      type="button"
      onClick={onClick}
      disabled={!unlocked}
      title={`${spell.name} (${manaCost} MP) — ${spell.description}`}
      className="rpg-well"
      style={{
        width: '48px',
        height: '48px',
        position: 'relative',
        padding: '2px',
        display: 'flex',
        flexDirection: 'column',
        justifyContent: 'space-between',
        alignItems: 'center',
        cursor: unlocked ? 'pointer' : 'not-allowed',
        opacity: !unlocked ? 0.35 : enoughMana ? 1 : 0.6,
        borderColor: unlocked && activeCd <= 0 && enoughMana ? spell.colorHex : undefined,
        overflow: 'hidden',
      }}
    >
      <img
        src={iconUrl}
        alt={spell.name}
        style={{
          position: 'absolute',
          inset: '3px',
          width: 'calc(100% - 6px)',
          height: 'calc(100% - 6px)',
          imageRendering: 'pixelated',
          opacity: unlocked ? 0.92 : 0.35,
          pointerEvents: 'none',
        }}
      />
      <div
        style={{
          position: 'relative',
          zIndex: 1,
          width: '100%',
          display: 'flex',
          justifyContent: 'space-between',
          fontSize: '7px',
          color: '#f8fafc',
          textShadow: '1px 1px 0 #000',
        }}
      >
        <span>{hotkey}</span>
        <span style={{ color: '#93c5fd' }}>{manaCost}</span>
      </div>
      <div
        style={{
          position: 'relative',
          zIndex: 1,
          fontSize: '7px',
          color: '#fefce8',
          textAlign: 'center',
          lineHeight: 1,
          background: 'rgba(12, 10, 14, 0.72)',
          padding: '1px 2px',
          width: '100%',
        }}
      >
        {unlocked ? spell.shortLabel : `LV.${spell.unlockLevel}`}
      </div>
      {activeCd > 0 && unlocked && (
        <div
          style={{
            position: 'absolute',
            inset: 0,
            zIndex: 2,
            background: 'rgba(12, 10, 14, 0.74)',
            display: 'grid',
            placeItems: 'center',
            fontSize: '10px',
            color: '#f8fafc',
          }}
        >
          {activeCd.toFixed(1)}
        </div>
      )}
    </button>
  );
}

function UtilitySlotButton({
  actionId,
  hotkey,
  label,
  count,
  color,
  cd,
  onClick,
}: {
  actionId: string;
  hotkey: string;
  label: string;
  count: number;
  color: string;
  cd: number;
  onClick: () => void;
}) {
  const iconUrl = getActionIconUrl(actionId);
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={count <= 0}
      className="rpg-well"
      style={{
        width: '44px',
        height: '48px',
        position: 'relative',
        padding: '2px',
        display: 'flex',
        flexDirection: 'column',
        justifyContent: 'space-between',
        alignItems: 'center',
        cursor: count > 0 ? 'pointer' : 'not-allowed',
        opacity: count > 0 ? 1 : 0.35,
        overflow: 'hidden',
      }}
    >
      <img
        src={iconUrl}
        alt={label}
        style={{
          position: 'absolute',
          inset: '3px',
          width: 'calc(100% - 6px)',
          height: 'calc(100% - 6px)',
          imageRendering: 'pixelated',
          opacity: 0.9,
          pointerEvents: 'none',
        }}
      />
      <span
        style={{
          position: 'relative',
          zIndex: 1,
          fontSize: '7px',
          color: '#f8fafc',
          alignSelf: 'flex-start',
          textShadow: '1px 1px 0 #000',
        }}
      >
        {hotkey}
      </span>
      <span
        style={{
          position: 'relative',
          zIndex: 1,
          fontSize: '8px',
          color,
          background: 'rgba(12, 10, 14, 0.75)',
          padding: '1px 3px',
          width: '100%',
          textAlign: 'center',
        }}
      >
        x{count}
      </span>
      {cd > 0 && count > 0 && (
        <div
          style={{
            position: 'absolute',
            inset: 0,
            zIndex: 2,
            background: 'rgba(12, 10, 14, 0.74)',
            display: 'grid',
            placeItems: 'center',
            fontSize: '9px',
            color: '#fff',
          }}
        >
          {cd.toFixed(1)}
        </div>
      )}
    </button>
  );
}
