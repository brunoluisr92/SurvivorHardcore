import { getItemDef } from '../data/items';
import { getSpellDef } from '../data/spells';
import type { UpgradeDef } from '../data/types';
import type { UserSettings } from '../storage/persistence';
import type { HudSnapshot } from './hudSnapshot';
import { getActionIconUrl, getItemIconUrl } from './spellIcons';

const SHRINE_ITEMS = [
  'health_potion',
  'strong_health_potion',
  'mana_potion',
  'strong_mana_potion',
  'dragon_ham',
  'rune_death',
  'rune_fireball',
  'rune_barrier',
  'dragon_shield',
  'boots_of_haste',
  'amulet_of_loss',
];

const TAG_STYLE: Record<string, { color: string; icon: string }> = {
  offense: { color: '#ef4444', icon: '⚔' },
  defense: { color: '#60a5fa', icon: '🛡' },
  utility: { color: '#38bdf8', icon: '✦' },
  mastery: { color: '#f0c75e', icon: '★' },
};

export function LevelUpModal({
  hud,
  choices,
  onSelect,
}: {
  hud: HudSnapshot;
  choices: UpgradeDef[];
  onSelect: (id: string) => void;
}) {
  return (
    <div style={backdropStyle}>
      <div
        className="rpg-gold-frame"
        style={{
          padding: '22px',
          width: '740px',
          maxWidth: '95vw',
          boxShadow: '0 0 40px rgba(240, 199, 94, 0.25), 0 12px 32px rgba(0,0,0,0.9)',
        }}
      >
        {/* Golden Level-Up Header with Stat Deltas */}
        <div style={{ textAlign: 'center', marginBottom: '14px' }}>
          <div style={{ fontSize: '10px', letterSpacing: '3px', color: '#4ade80' }}>
            ★ LEVEL ADVANCEMENT ★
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
          <div style={{ display: 'flex', justifyContent: 'center', gap: '16px', fontSize: '10px' }}>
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

        {/* Newly Unlocked Milestone Spell Showcase (if any!) */}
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
            <div style={{ fontSize: '9px', color: '#fef08a', letterSpacing: '1px' }}>
              ✦ NEW SPELL UNLOCKED ON YOUR ACTION BAR:
            </div>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: '12px' }}>
              {hud.lastLevelUnlockedSpells.map((sid) => {
                const spell = getSpellDef(sid);
                if (!spell) return null;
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
                      <div style={{ fontSize: '11px', color: spell.glowHex }}>
                        {spell.name} <span style={{ color: '#93c5fd', fontSize: '9px' }}>({spell.manaCost} MP)</span>
                      </div>
                      <div style={{ fontFamily: 'var(--font-log)', fontSize: '15px', color: '#d4cedb', lineHeight: 1.1 }}>
                        {spell.description}
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        <div style={{ fontFamily: 'var(--font-log)', fontSize: '16px', color: '#c4bcd0', textAlign: 'center', marginBottom: '10px' }}>
          Select 1 tactical mastery (Press 1, 2, or 3):
        </div>

        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: '10px' }}>
          {choices.map((u, idx) => {
            const st = TAG_STYLE[u.tag] ?? { color: '#f0c75e', icon: '★' };
            const currentStacks = hud.upgradeStacks[u.id] ?? 0;
            const pips = `${'★'.repeat(currentStacks + 1)}${'☆'.repeat(Math.max(0, u.maxStacks - currentStacks - 1))}`;
            return (
              <button
                key={u.id}
                type="button"
                onClick={() => onSelect(u.id)}
                className="rpg-slot"
                style={{
                  padding: '14px 12px',
                  textAlign: 'left',
                  cursor: 'pointer',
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
                      fontSize: '8px',
                      padding: '2px 5px',
                      border: `1px solid ${st.color}`,
                      color: st.color,
                    }}
                  >
                    {st.icon} {u.tag.toUpperCase()}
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
  onBuy,
  onExtract,
  onDescend,
}: {
  hud: HudSnapshot;
  onBuy: (itemId: string) => void;
  onExtract: () => void;
  onDescend: () => void;
}) {
  return (
    <div style={backdropStyle}>
      <div className="rpg-gold-frame" style={{ padding: '20px', width: '760px', maxWidth: '95vw' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '12px' }}>
          <div>
            <div style={{ fontSize: '10px', color: '#4ade80' }}>SANCTUARY SHRINE — FLOOR -{hud.floorNumber} CLEARED</div>
            <h2 style={{ fontFamily: 'var(--font-title)', color: 'var(--ui-gold-bright)', margin: '4px 0 0', fontSize: '22px' }}>
              RESUPPLY &amp; CHOOSE YOUR FATE
            </h2>
          </div>
          <div style={{ fontSize: '16px', color: 'var(--ui-gold-bright)' }}>{hud.gold} gp</div>
        </div>

        <div className="rpg-well" style={{ padding: '10px', display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '6px', maxHeight: '280px', overflowY: 'auto' }}>
          {SHRINE_ITEMS.map((id) => {
            const def = getItemDef(id);
            if (!def) return null;
            const canAfford = hud.gold >= def.shopPrice;
            return (
              <button
                key={id}
                type="button"
                disabled={!canAfford}
                onClick={() => onBuy(id)}
                className="rpg-frame"
                style={{
                  padding: '8px 10px',
                  textAlign: 'left',
                  cursor: canAfford ? 'pointer' : 'not-allowed',
                  opacity: canAfford ? 1 : 0.45,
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
                  <div style={{ fontSize: '10px', color: def.colorHex }}>{def.name}</div>
                  <div style={{ fontFamily: 'var(--font-log)', fontSize: '14px', color: '#b5acc2' }}>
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
            className="rpg-gold-frame"
            style={{
              padding: '14px',
              background: 'linear-gradient(180deg, #166534 0%, #14532d 100%)',
              color: '#dcfce7',
              cursor: 'pointer',
              fontSize: '12px',
            }}
          >
            ✦ EXTRACT TO TEMPLE DEPOT
            <div style={{ fontFamily: 'var(--font-log)', fontSize: '14px', marginTop: '4px', color: '#bbf7d0' }}>
              Bank all Gold, rare gear &amp; supplies safely!
            </div>
          </button>

          <button
            type="button"
            onClick={onDescend}
            className="rpg-gold-frame"
            style={{
              padding: '14px',
              background: 'linear-gradient(180deg, #991b1b 0%, #5c1111 100%)',
              color: '#fef08a',
              cursor: 'pointer',
              fontSize: '12px',
            }}
          >
            ☠ DESCEND TO FLOOR -{hud.floorNumber + 1}
            <div style={{ fontFamily: 'var(--font-log)', fontSize: '14px', marginTop: '4px', color: '#fecaca' }}>
              Rarer loot &amp; harder waves—risk everything you carry!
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
  return (
    <div style={backdropStyle}>
      <div className="rpg-gold-frame" style={{ padding: '20px', width: '480px', maxWidth: '92vw' }}>
        <h2 style={{ fontFamily: 'var(--font-title)', color: 'var(--ui-gold-bright)', margin: '0 0 12px', textAlign: 'center' }}>
          PAUSED — CHARACTER SHEET
        </h2>

        <div className="rpg-well" style={{ padding: '10px', fontFamily: 'var(--font-log)', fontSize: '17px', display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '4px 12px', marginBottom: '12px' }}>
          <div>Vocation: {hud.vocationId.toUpperCase()}</div>
          <div>Level: {hud.level}</div>
          <div>Melee Skill: {hud.stats.meleeSkill}</div>
          <div>Shielding: {hud.stats.shieldingSkill}</div>
          <div>Magic Level: {hud.stats.magicLevel}</div>
          <div>Speed: {Math.round(hud.stats.speed)}</div>
          <div>Armor / Shield: {hud.stats.armor} / {hud.stats.shieldDef}</div>
          <div>Fire Resist: {Math.round(hud.stats.fireResist * 100)}%</div>
        </div>

        <div style={{ display: 'flex', flexDirection: 'column', gap: '8px', marginBottom: '14px', fontSize: '10px' }}>
          <label style={{ display: 'flex', justifyContent: 'space-between', cursor: 'pointer' }}>
            <span>SFX AUDIO</span>
            <input
              type="checkbox"
              checked={!settings.muted}
              onChange={(e) => onUpdateSettings({ muted: !e.target.checked })}
            />
          </label>
          <label style={{ display: 'flex', justifyContent: 'space-between', cursor: 'pointer' }}>
            <span>CAMERA KICK / SHAKE</span>
            <input
              type="checkbox"
              checked={settings.screenShake}
              onChange={(e) => onUpdateSettings({ screenShake: e.target.checked })}
            />
          </label>
          <label style={{ display: 'flex', justifyContent: 'space-between', cursor: 'pointer' }}>
            <span>HEAVY SPELL HIT-STOP</span>
            <input
              type="checkbox"
              checked={settings.hitStop}
              onChange={(e) => onUpdateSettings({ hitStop: e.target.checked })}
            />
          </label>
        </div>

        <div style={{ display: 'flex', gap: '10px' }}>
          <button
            type="button"
            onClick={onResume}
            className="rpg-gold-frame"
            style={{ flex: 1, padding: '10px', color: '#fef08a', cursor: 'pointer', fontSize: '11px' }}
          >
            RESUME (ESC)
          </button>
          <button
            type="button"
            onClick={onAbandon}
            className="rpg-frame"
            style={{ padding: '10px 14px', color: '#f87171', cursor: 'pointer', fontSize: '10px' }}
          >
            ABANDON RUN
          </button>
        </div>
      </div>
    </div>
  );
}

export function RunEndModal({
  hud,
  onReturnToDepot,
}: {
  hud: HudSnapshot;
  onReturnToDepot: () => void;
}) {
  const extracted = hud.phase === 'extracted';

  return (
    <div style={backdropStyle}>
      <div className="rpg-gold-frame" style={{ padding: '26px', width: '520px', maxWidth: '92vw', textAlign: 'center' }}>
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

        <div className="rpg-well" style={{ padding: '12px', margin: '16px 0', display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '6px', fontSize: '11px' }}>
          <div>VOCATION: {hud.vocationId.toUpperCase()}</div>
          <div>LEVEL: {hud.level}</div>
          <div>FLOOR: -{hud.floorNumber}</div>
          <div>MONSTERS SLAIN: {hud.kills}</div>
          <div style={{ gridColumn: '1 / -1', color: 'var(--ui-gold-bright)' }}>
            GOLD CARRIED: {hud.gold} gp
          </div>
        </div>

        <button
          type="button"
          onClick={onReturnToDepot}
          className="rpg-gold-frame"
          style={{
            padding: '12px 26px',
            background: 'linear-gradient(180deg, #3b3248 0%, #201a28 100%)',
            color: '#fef08a',
            fontSize: '12px',
            cursor: 'pointer',
          }}
        >
          RETURN TO TEMPLE DEPOT
        </button>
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
