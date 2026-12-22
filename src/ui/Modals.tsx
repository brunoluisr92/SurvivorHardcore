import { useEffect, useState } from 'react';
import { getFloorDef } from '../data/floors';
import { getItemDef } from '../data/items';
import { getSpellDef } from '../data/spells';
import type { UpgradeDef } from '../data/types';
import { getSpellHotkeyLabel } from '../input/inputManager';
import type { UserSettings } from '../storage/persistence';
import { BaroqueCorners } from './BaroqueFrame';
import type { HudSnapshot } from './hudSnapshot';
import { ShieldIcon, SkullIcon, StarIcon, SwordIcon } from './PixelIcons';
import { getActionIconUrl, getItemIconUrl } from './spellIcons';

const SHRINE_ITEMS = [
  'health_potion',
  'strong_health_potion',
  'mana_potion',
  'strong_mana_potion',
  'dragon_ham',
  'rune_death',
  'rune_fireball',
  'rune_frost_nova',
  'rune_vitality',
  'rune_barrier',
  'stealth_ring',
  'serpent_sword',
  'wand_of_inferno',
  'elven_crossbow',
  'glacial_rod',
  'dragon_shield',
  'boots_of_haste',
  'amulet_of_loss',
];

const TAG_COLOR: Record<string, string> = {
  offense: '#ef4444',
  defense: '#60a5fa',
  utility: '#38bdf8',
  mastery: '#f0c75e',
};

function renderTagIcon(tag: string, color: string) {
  if (tag === 'offense') return <SwordIcon size={11} color={color} />;
  if (tag === 'defense') return <ShieldIcon size={11} color={color} />;
  return <StarIcon size={11} color={color} />;
}

export function LevelUpModal({
  hud,
  choices,
  onSelect,
}: {
  hud: HudSnapshot;
  choices: UpgradeDef[];
  onSelect: (id: string) => void;
}) {
  // 550ms input grace lockout matching App.tsx so combat spell spam can't click/select accidentally
  const [ready, setReady] = useState(false);

  useEffect(() => {
    setReady(false);
    const t = window.setTimeout(() => setReady(true), 550);
    return () => window.clearTimeout(t);
  }, [hud.level]);

  return (
    <div style={backdropStyle}>
      <div
        className="rpg-gold-frame"
        style={{
          position: 'relative',
          padding: '22px',
          width: '740px',
          maxWidth: '95vw',
          maxHeight: '92vh',
          overflowY: 'auto',
          boxShadow: '0 0 40px rgba(240, 199, 94, 0.25), 0 12px 32px rgba(0,0,0,0.9)',
        }}
      >
        <BaroqueCorners size={10} />
        <div style={{ textAlign: 'center', marginBottom: '14px' }}>
          <div style={{ fontSize: '10px', letterSpacing: '3px', color: '#4ade80', display: 'inline-flex', alignItems: 'center', gap: '6px' }}>
            <StarIcon size={11} color="#4ade80" />
            LEVEL ADVANCEMENT
            <StarIcon size={11} color="#4ade80" />
          </div>
          <h2
            style={{
              fontFamily: 'var(--font-title)',
              color: 'var(--ui-gold-bright)',
              margin: '4px 0 8px',
              fontSize: '28px',
              textShadow: '2px 2px 0 #09070c',
            }}
          >
            ADVANCED TO LEVEL {hud.level}
          </h2>
          <div style={{ display: 'flex', justifyContent: 'center', gap: '14px', fontSize: '10px', flexWrap: 'wrap' }}>
            {hud.lastLevelHpGain > 0 && (
              <span className="rpg-well" style={{ padding: '4px 10px', color: '#f87171' }}>
                +{hud.lastLevelHpGain} MAX HP
              </span>
            )}
            {hud.lastLevelManaGain > 0 && (
              <span className="rpg-well" style={{ padding: '4px 10px', color: '#60a5fa' }}>
                +{hud.lastLevelManaGain} MAX MP
              </span>
            )}
            <span className="rpg-well" style={{ padding: '4px 10px', color: '#4ade80' }}>
              +25% VITALS RESTORED
            </span>
          </div>
        </div>

        {/* Newly Unlocked Milestone Spell Showcase with exact Hotkey badge */}
        {hud.lastLevelUnlockedSpells.length > 0 && (
          <div
            className="rpg-well"
            style={{
              padding: '10px 14px',
              marginBottom: '14px',
              borderColor: '#f0c75e',
              display: 'flex',
              flexDirection: 'column',
              gap: '8px',
            }}
          >
            <div style={{ fontSize: '9px', color: '#fef08a', letterSpacing: '1px', display: 'flex', alignItems: 'center', gap: '6px' }}>
              <StarIcon size={11} color="#fef08a" />
              NEW SPELL UNLOCKED ON YOUR ACTION BAR:
            </div>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: '12px' }}>
              {hud.lastLevelUnlockedSpells.map((sid) => {
                const spell = getSpellDef(sid);
                if (!spell) return null;
                const keyLabel = getSpellHotkeyLabel(hud.vocationId, sid);
                return (
                  <div key={sid} style={{ display: 'flex', alignItems: 'center', gap: '10px', flex: '1 1 260px' }}>
                    <div
                      className="rpg-slot"
                      style={{ width: '44px', height: '44px', flexShrink: 0, display: 'grid', placeItems: 'center', borderColor: spell.colorHex }}
                    >
                      <img
                        src={getActionIconUrl(sid)}
                        alt={spell.name}
                        style={{ width: '38px', height: '38px', imageRendering: 'pixelated' }}
                      />
                    </div>
                    <div>
                      <div style={{ fontSize: '11px', color: spell.glowHex, display: 'flex', alignItems: 'center', gap: '6px', flexWrap: 'wrap' }}>
                        <span>{spell.name}</span>
                        {keyLabel && <span className="rpg-keycap">{keyLabel}</span>}
                        <span style={{ color: '#93c5fd', fontSize: '9px' }}>({spell.manaCost} MP)</span>
                      </div>
                      <div style={{ fontFamily: 'var(--font-log)', fontSize: '15px', color: '#d4cedb', lineHeight: 1.15, marginTop: '2px' }}>
                        {spell.description}
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        <div style={{ fontFamily: 'var(--font-log)', fontSize: '16px', color: ready ? '#c4bcd0' : '#f0c75e', textAlign: 'center', marginBottom: '10px' }}>
          {ready
            ? 'Select 1 tactical mastery (Click or Press 1, 2, or 3):'
            : 'Preparing tactical mastery choices...'}
        </div>

        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: '10px', opacity: ready ? 1 : 0.72, transition: 'opacity 140ms ease' }}>
          {choices.map((u, idx) => {
            const color = TAG_COLOR[u.tag] ?? '#f0c75e';
            const currentStacks = hud.upgradeStacks[u.id] ?? 0;
            const pips = `${'★'.repeat(currentStacks + 1)}${'☆'.repeat(Math.max(0, u.maxStacks - currentStacks - 1))}`;
            return (
              <button
                key={u.id}
                type="button"
                onClick={() => ready && onSelect(u.id)}
                className="rpg-slot rpg-cta"
                style={{
                  padding: '14px 12px',
                  textAlign: 'left',
                  cursor: ready ? 'pointer' : 'wait',
                  display: 'flex',
                  flexDirection: 'column',
                  gap: '8px',
                  color: '#ede7f3',
                }}
              >
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                  <span className="rpg-keycap">[{idx + 1}]</span>
                  <span
                    style={{
                      fontSize: '9px',
                      padding: '2px 5px',
                      border: `1px solid ${color}`,
                      color,
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: '4px',
                    }}
                  >
                    {renderTagIcon(u.tag, color)}
                    {u.tag.toUpperCase()}
                  </span>
                </div>
                <div style={{ fontSize: '12px', color: '#fef08a' }}>{u.name}</div>
                <div style={{ fontFamily: 'var(--font-log)', fontSize: '16px', color: '#d4cedb', lineHeight: 1.2, flex: 1 }}>
                  {u.description}
                </div>
                <div style={{ fontSize: '10px', color: '#f0c75e', letterSpacing: '2px', borderTop: '1px solid #352f3f', paddingTop: '6px' }}>
                  {pips}
                </div>
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
}

export function ShrineModal({
  hud,
  onClose,
  onBuy,
  onExtract,
  onDescend,
}: {
  hud: HudSnapshot;
  onClose: () => void;
  onBuy: (itemId: string) => void;
  onExtract: () => void;
  onDescend: () => void;
}) {
  const getOwnedCount = (itemId: string) => {
    const inBag = hud.backpack.filter((s) => s.itemId === itemId).reduce((a, s) => a + s.count, 0);
    const equipped = Object.values(hud.equipment).includes(itemId);
    return { inBag, equipped };
  };

  return (
    <div style={backdropStyle}>
      <div className="rpg-gold-frame" style={{ position: 'relative', padding: '20px', width: '780px', maxWidth: '95vw', maxHeight: '92vh', overflowY: 'auto' }}>
        <BaroqueCorners size={10} />
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '12px', gap: '12px', flexWrap: 'wrap' }}>
          <div>
            <div style={{ fontSize: '10px', color: '#4ade80' }}>SANCTUARY SHRINE — FLOOR -{hud.floorNumber} CLEARED</div>
            <h2 style={{ fontFamily: 'var(--font-title)', color: 'var(--ui-gold-bright)', margin: '4px 0 0', fontSize: '22px' }}>
              RESUPPLY &amp; CHOOSE YOUR FATE
            </h2>
          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
            <div className="rpg-well" style={{ padding: '5px 12px', fontSize: '14px', color: 'var(--ui-gold-bright)', borderColor: '#c89b3c' }}>
              {hud.gold} gp
            </div>
            <button
              type="button"
              onClick={onClose}
              className="rpg-icon-btn"
              style={{ width: 'auto', padding: '0 10px', fontSize: '9px' }}
              title="Return to Arena to finish collecting floor loot (ESC)"
            >
              ← BACK TO FLOOR (ESC)
            </button>
          </div>
        </div>

        <div className="rpg-well" style={{ padding: '10px', display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '6px', maxHeight: '290px', overflowY: 'auto' }}>
          {SHRINE_ITEMS.map((id) => {
            const def = getItemDef(id);
            if (!def) return null;
            const canAfford = hud.gold >= def.shopPrice;
            const { inBag, equipped } = getOwnedCount(id);
            return (
              <button
                key={id}
                type="button"
                aria-disabled={!canAfford}
                onClick={() => canAfford && onBuy(id)}
                className="rpg-frame"
                style={{
                  padding: '8px 10px',
                  textAlign: 'left',
                  cursor: canAfford ? 'pointer' : 'not-allowed',
                  opacity: canAfford ? 1 : 0.48,
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  gap: '8px',
                }}
              >
                <img
                  src={getItemIconUrl(id)}
                  alt={def.name}
                  style={{ width: '28px', height: '28px', imageRendering: 'pixelated', flexShrink: 0 }}
                />
                <div style={{ flex: 1 }}>
                  <div style={{ fontSize: '10px', color: def.colorHex, display: 'flex', alignItems: 'center', gap: '6px', flexWrap: 'wrap' }}>
                    <span>{def.name}</span>
                    {equipped && (
                      <span style={{ fontSize: '8px', color: '#4ade80', border: '1px solid #4ade80', padding: '0 4px' }}>
                        EQUIPPED
                      </span>
                    )}
                    {inBag > 0 && (
                      <span style={{ fontSize: '8px', color: '#fef08a', background: '#262030', padding: '0 4px' }}>
                        OWNED x{inBag}
                      </span>
                    )}
                  </div>
                  <div style={{ fontFamily: 'var(--font-log)', fontSize: '14px', color: '#c4bcd0', lineHeight: 1.15 }}>
                    {def.description}
                  </div>
                </div>
                <span style={{ fontSize: '10px', color: 'var(--ui-gold-bright)', whiteSpace: 'nowrap' }}>
                  {def.shopPrice} gp
                </span>
              </button>
            );
          })}
        </div>

        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '12px', marginTop: '14px' }}>
          <button
            type="button"
            onClick={onExtract}
            className="rpg-gold-frame rpg-cta"
            style={{
              padding: '14px',
              background: 'linear-gradient(180deg, #166534 0%, #14532d 100%)',
              color: '#dcfce7',
              cursor: 'pointer',
              fontSize: '12px',
            }}
          >
            <span style={{ display: 'inline-flex', alignItems: 'center', gap: '7px' }}>
              <StarIcon size={13} color="#4ade80" />
              EXTRACT TO TEMPLE DEPOT
            </span>
            <div style={{ fontFamily: 'var(--font-log)', fontSize: '14px', marginTop: '4px', color: '#bbf7d0' }}>
              Bank all Gold, rare gear &amp; supplies safely!
            </div>
          </button>

          <button
            type="button"
            onClick={onDescend}
            className="rpg-gold-frame rpg-cta"
            style={{
              padding: '14px',
              background: 'linear-gradient(180deg, #991b1b 0%, #5c1111 100%)',
              color: '#fef08a',
              cursor: 'pointer',
              fontSize: '12px',
            }}
          >
            <span style={{ display: 'inline-flex', alignItems: 'center', gap: '7px' }}>
              <SkullIcon size={13} color="#fef08a" />
              DESCEND TO FLOOR -{hud.floorNumber + 1}:{' '}
              {hud.floorNumber < 4
                ? getFloorDef(hud.floorNumber + 1).name.toUpperCase()
                : `ABYSSAL DEPTHS`}
            </span>
            <div style={{ fontFamily: 'var(--font-log)', fontSize: '14px', marginTop: '4px', color: '#fecaca' }}>
              {hud.floorNumber < 4
                ? `New Biome, Monsters & Raid Boss — risk everything for legendary Tier ${Math.min(4, hud.floorNumber + 2)} Relics!`
                : '+12% Endless scaling — test your promoted hero against the deepest Abyss!'}
            </div>
          </button>
        </div>
      </div>
    </div>
  );
}

export function PauseModal({
  hud,
  settings,
  onUpdateSettings,
  onResume,
  onAbandon,
}: {
  hud: HudSnapshot;
  settings: UserSettings;
  onUpdateSettings: (patch: Partial<UserSettings>) => void;
  onResume: () => void;
  onAbandon: () => void;
}) {
  const [confirmAbandon, setConfirmAbandon] = useState(false);
  const hasAoL = hud.stats.protectsLootOnDeath;

  const primarySkillLabel =
    hud.vocationId === 'paladin'
      ? `Distance Fighting: ${hud.stats.distanceSkill}`
      : hud.vocationId === 'knight'
        ? `Melee Fighting: ${hud.stats.meleeSkill}`
        : `Magic Level: ${hud.stats.magicLevel}`;

  return (
    <div style={backdropStyle}>
      <div className="rpg-gold-frame" style={{ position: 'relative', padding: '20px', width: '540px', maxWidth: '94vw', maxHeight: '92vh', overflowY: 'auto' }}>
        <BaroqueCorners size={10} />
        <h2 style={{ fontFamily: 'var(--font-title)', color: 'var(--ui-gold-bright)', margin: '0 0 12px', textAlign: 'center', fontSize: '22px' }}>
          PAUSED — CHARACTER SHEET
        </h2>

        <div className="rpg-well" style={{ padding: '10px 12px', fontFamily: 'var(--font-log)', fontSize: '17px', display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '4px 14px', marginBottom: '12px' }}>
          <div>Vocation: <strong style={{ color: '#fef08a' }}>{hud.vocationId.toUpperCase()}</strong></div>
          <div>Level: <strong style={{ color: '#fff' }}>{hud.level}</strong></div>
          <div>{primarySkillLabel}</div>
          <div>Shielding: {hud.stats.shieldingSkill}</div>
          <div>Magic Level: {hud.stats.magicLevel}</div>
          <div>Speed: {Math.round(hud.stats.speed)}</div>
          <div>Armor / Shield: {hud.stats.armor} / {hud.stats.shieldDef}</div>
          <div>Fire / Earth Res: {Math.round(hud.stats.fireResist * 100)}% / {Math.round(hud.stats.earthResist * 100)}%</div>
        </div>

        {/* Custom Gothic Audio & Feel Settings */}
        <div className="rpg-well" style={{ padding: '10px 12px', display: 'flex', flexDirection: 'column', gap: '8px', marginBottom: '12px', fontSize: '10px' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <span>SFX AUDIO</span>
            <TogglePill active={!settings.muted} onClick={() => onUpdateSettings({ muted: !settings.muted })} />
          </div>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '12px' }}>
            <span>SFX VOLUME ({Math.round(settings.sfxVolume * 100)}%)</span>
            <input
              type="range"
              min={0}
              max={1}
              step={0.05}
              value={settings.sfxVolume}
              onChange={(e) => onUpdateSettings({ sfxVolume: Number(e.target.value) })}
              style={{ width: '150px', accentColor: '#c89b3c', cursor: 'pointer' }}
            />
          </div>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <span>DUNGEON MUSIC</span>
            <TogglePill active={!settings.musicMuted} onClick={() => onUpdateSettings({ musicMuted: !settings.musicMuted })} />
          </div>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '12px' }}>
            <span>MUSIC VOLUME ({Math.round(settings.musicVolume * 100)}%)</span>
            <input
              type="range"
              min={0}
              max={1}
              step={0.05}
              value={settings.musicVolume}
              onChange={(e) => onUpdateSettings({ musicVolume: Number(e.target.value) })}
              style={{ width: '150px', accentColor: '#c89b3c', cursor: 'pointer' }}
            />
          </div>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <span>CAMERA KICK / SHAKE</span>
            <TogglePill active={settings.screenShake} onClick={() => onUpdateSettings({ screenShake: !settings.screenShake })} />
          </div>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <span>HEAVY SPELL HIT-STOP</span>
            <TogglePill active={settings.hitStop} onClick={() => onUpdateSettings({ hitStop: !settings.hitStop })} />
          </div>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <span>AUTO-LOCK NEAREST TARGET</span>
            <TogglePill
              active={settings.autoLockTarget}
              onClick={() => onUpdateSettings({ autoLockTarget: !settings.autoLockTarget })}
            />
          </div>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <span>MOBILE TOUCH CONTROLS</span>
            <div style={{ display: 'flex', gap: '4px' }}>
              {(['auto', 'on', 'off'] as const).map((m) => (
                <button
                  key={m}
                  type="button"
                  onClick={() => onUpdateSettings({ touchControlsMode: m })}
                  className="rpg-frame"
                  style={{
                    padding: '3px 8px',
                    fontSize: '9px',
                    cursor: 'pointer',
                    color: settings.touchControlsMode === m ? '#fef08a' : '#9c92aa',
                    borderColor: settings.touchControlsMode === m ? '#f0c75e' : '#4a4357',
                    background: settings.touchControlsMode === m ? 'rgba(200, 155, 60, 0.25)' : '#120f17',
                  }}
                >
                  {m.toUpperCase()}
                </button>
              ))}
            </div>
          </div>
        </div>

        {/* Quick Controls Reminder */}
        <div className="rpg-well" style={{ padding: '8px 12px', marginBottom: '14px', fontFamily: 'var(--font-log)', fontSize: '15px', color: '#c4bcd0', lineHeight: 1.25 }}>
          <strong style={{ color: 'var(--ui-gold-bright)', fontFamily: 'var(--font-pixel)', fontSize: '9px' }}>CONTROLS: </strong>
          WASD Move • LMB / TAB Lock &amp; Cycle Target • Mouse Aim • SPACE/RMB Heal • 1–8 Spells • SHIFT Haste • V Cure Poison • F Torchlight • Q/E Potions • Z/X/C Runes • R Swap Ring
        </div>

        {confirmAbandon && (
          <div className="rpg-well" style={{ padding: '8px 12px', marginBottom: '10px', borderColor: '#ef4444', fontFamily: 'var(--font-log)', fontSize: '15px', color: '#fecaca' }}>
            {hasAoL
              ? 'Abandoning counts as death. Your Amulet of Loss will shatter to save equipped gear & backpack back to Depot.'
              : 'WARNING: Abandoning counts as Hardcore Death — ALL carried gear, backpack items & unbanked Gold will be permanently destroyed!'}
          </div>
        )}

        <div style={{ display: 'flex', gap: '10px' }}>
          <button
            type="button"
            onClick={onResume}
            className="rpg-gold-frame rpg-cta"
            style={{ flex: 1, padding: '10px', color: '#fef08a', cursor: 'pointer', fontSize: '11px' }}
          >
            RESUME (ESC)
          </button>
          {!confirmAbandon ? (
            <button
              type="button"
              onClick={() => setConfirmAbandon(true)}
              className="rpg-frame rpg-cta"
              style={{ padding: '10px 14px', color: '#f87171', cursor: 'pointer', fontSize: '10px' }}
            >
              ABANDON RUN
            </button>
          ) : (
            <button
              type="button"
              onClick={onAbandon}
              className="rpg-gold-frame rpg-cta"
              style={{
                padding: '10px 14px',
                background: 'linear-gradient(180deg, #991b1b 0%, #5c1111 100%)',
                color: '#fef08a',
                cursor: 'pointer',
                fontSize: '10px',
              }}
            >
              CONFIRM FORFEIT
            </button>
          )}
        </div>
      </div>
    </div>
  );
}

function TogglePill({ active, onClick }: { active: boolean; onClick: () => void }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="rpg-frame"
      style={{
        padding: '3px 10px',
        fontSize: '9px',
        cursor: 'pointer',
        color: active ? '#4ade80' : '#9c92aa',
        borderColor: active ? '#4ade80' : '#4a4357',
        background: active ? 'rgba(20, 83, 45, 0.45)' : '#120f17',
      }}
    >
      {active ? 'ON' : 'OFF'}
    </button>
  );
}

export function RunEndModal({
  hud,
  onQuickRedescend,
  onReturnToDepot,
}: {
  hud: HudSnapshot;
  onQuickRedescend: () => void;
  onReturnToDepot: () => void;
}) {
  const extracted = hud.phase === 'extracted';
  const savedItems = extracted || hud.protectedByAoL;
  const carriedPreview = [
    ...Object.values(hud.equipment)
      .filter((id): id is string => Boolean(id))
      .map((itemId) => ({ itemId, count: 1 })),
    ...hud.backpack,
  ].slice(0, 10);

  return (
    <div style={backdropStyle}>
      <div className="rpg-gold-frame" style={{ position: 'relative', padding: '26px', width: '560px', maxWidth: '94vw', maxHeight: '92vh', overflowY: 'auto', textAlign: 'center' }}>
        <BaroqueCorners size={10} />
        <h2
          style={{
            fontFamily: 'var(--font-title)',
            fontSize: '28px',
            margin: 0,
            color: extracted ? '#4ade80' : '#ef4444',
          }}
        >
          {extracted ? 'EXTRACTED TO TEMPLE' : 'YOU ARE DEAD.'}
        </h2>
        <div style={{ fontFamily: 'var(--font-log)', fontSize: '18px', color: '#d4cedb', marginTop: '8px' }}>
          {extracted
            ? 'All Gold, rare gear, and supplies have been safely banked into your Depot!'
            : hud.protectedByAoL
              ? `Slain by ${hud.killerName}. Your Amulet of Loss shattered—your gear and backpack were saved to Depot!`
              : `Slain by ${hud.killerName}. All carried gear, backpack items, and unbanked Gold were lost.`}
        </div>

        <div className="rpg-well" style={{ padding: '12px', margin: '14px 0', display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '6px', fontSize: '11px' }}>
          <div>VOCATION: {hud.vocationId.toUpperCase()}</div>
          <div>LEVEL: {hud.level}</div>
          <div>FLOOR: -{hud.floorNumber}</div>
          <div>MONSTERS SLAIN: {hud.kills}</div>
          <div style={{ gridColumn: '1 / -1', color: 'var(--ui-gold-bright)' }}>
            GOLD {savedItems ? 'BANKED' : 'LOST'}: {hud.gold} gp
          </div>
        </div>

        {carriedPreview.length > 0 && (
          <div className="rpg-well" style={{ padding: '8px 10px', marginBottom: '16px' }}>
            <div style={{ fontSize: '9px', color: savedItems ? '#4ade80' : '#f87171', marginBottom: '6px' }}>
              {savedItems ? 'RELICS & SUPPLIES BANKED TO DEPOT:' : 'ITEMS LOST IN THE CATACOMBS:'}
            </div>
            <div style={{ display: 'flex', justifyContent: 'center', flexWrap: 'wrap', gap: '6px' }}>
              {carriedPreview.map((s, i) => {
                const def = getItemDef(s.itemId);
                if (!def) return null;
                return (
                  <div
                    key={`${s.itemId}_${i}`}
                    className="rpg-slot"
                    title={def.name}
                    style={{
                      width: '36px',
                      height: '36px',
                      position: 'relative',
                      display: 'grid',
                      placeItems: 'center',
                      opacity: savedItems ? 1 : 0.55,
                      filter: savedItems ? 'none' : 'grayscale(0.7)',
                    }}
                  >
                    <img src={getItemIconUrl(s.itemId)} alt={def.name} style={{ width: '28px', height: '28px', imageRendering: 'pixelated' }} />
                    {s.count > 1 && (
                      <span style={{ position: 'absolute', bottom: '1px', right: '2px', fontSize: '8px', color: '#fef08a', textShadow: '1px 1px 0 #000' }}>
                        {s.count}
                      </span>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        )}

        <div style={{ display: 'flex', gap: '10px', justifyContent: 'center', flexWrap: 'wrap' }}>
          <button
            type="button"
            onClick={onReturnToDepot}
            className="rpg-gold-frame rpg-cta"
            style={{
              padding: '12px 22px',
              background: 'linear-gradient(180deg, #3b3248 0%, #201a28 100%)',
              color: '#fef08a',
              fontSize: '11px',
              cursor: 'pointer',
            }}
          >
            RETURN TO TEMPLE DEPOT
          </button>
          <button
            type="button"
            onClick={onQuickRedescend}
            className="rpg-gold-frame rpg-cta"
            style={{
              padding: '12px 22px',
              background: 'linear-gradient(180deg, #a82020 0%, #641111 100%)',
              color: '#fef08a',
              fontSize: '11px',
              cursor: 'pointer',
            }}
          >
            QUICK RE-DESCEND ({hud.vocationId.toUpperCase()}) →
          </button>
        </div>
      </div>
    </div>
  );
}

const backdropStyle: React.CSSProperties = {
  position: 'fixed',
  inset: 0,
  background: 'rgba(8, 6, 11, 0.78)',
  display: 'grid',
  placeItems: 'center',
  zIndex: 40,
};
