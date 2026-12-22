import { useState } from 'react';
import {
  ALL_BESTIARY_IDS,
  BESTIARY_FLOORS,
  CODEX_RELIC_IDS,
  getBestiaryThresholds,
  getBestiaryTier,
  SANCTUARY_TITLES,
} from '../data/bestiary';
import { getItemDef } from '../data/items';
import { getMonsterDef } from '../data/monsters';
import type { DepotState } from '../storage/persistence';
import { getItemIconUrl } from './spellIcons';

interface BestiaryDrawerProps {
  depot: DepotState;
  onUpdateProfile: (patch: { heroName?: string; activeTitle?: string }) => void;
  onInspectItem?: (itemId: string | null) => void;
  onTabChange?: (tab: 'monsters' | 'codex') => void;
}

const RARITY_BORDER: Record<string, string> = {
  common: '#5c5566',
  uncommon: '#4ade80',
  rare: '#60a5fa',
  epic: '#c084fc',
  legendary: '#f0c75e',
};

const TIER_LABEL: Record<0 | 1 | 2 | 3, { text: string; color: string }> = {
  0: { text: 'UNDISCOVERED', color: '#7c728d' },
  1: { text: 'I • SCOUT', color: '#60a5fa' },
  2: { text: 'II • HUNTER (+5% DMG)', color: '#c084fc' },
  3: { text: 'III • MASTER (+10% DMG • +15% LOOT)', color: '#f0c75e' },
};

export function BestiaryDrawer({ depot, onUpdateProfile, onInspectItem, onTabChange }: BestiaryDrawerProps) {
  const [tab, setTab] = useState<'monsters' | 'codex'>('monsters');
  const [nameDraft, setNameDraft] = useState(depot.heroName);

  const switchTab = (next: 'monsters' | 'codex') => {
    setTab(next);
    onInspectItem?.(null);
    onTabChange?.(next);
  };

  const totalMastered = ALL_BESTIARY_IDS.filter(
    (id) => getBestiaryTier(id, depot.bestiaryKills[id] ?? 0) >= 3,
  ).length;
  const totalDiscoveredMonsters = ALL_BESTIARY_IDS.filter(
    (id) => (depot.bestiaryKills[id] ?? 0) > 0,
  ).length;

  const handleSaveName = (e: React.FormEvent) => {
    e.preventDefault();
    const clean = nameDraft.trim().slice(0, 18);
    if (clean) {
      onUpdateProfile({ heroName: clean });
    }
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
      {/* Sub-Tabs & Account Summary */}
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '10px', flexWrap: 'wrap' }}>
        <div style={{ display: 'flex', gap: '6px' }}>
          <button
            type="button"
            onClick={() => switchTab('monsters')}
            className={tab === 'monsters' ? 'rpg-gold-frame' : 'rpg-well'}
            style={{
              padding: '6px 14px',
              fontSize: '9px',
              color: tab === 'monsters' ? '#fef08a' : '#b5acc2',
              cursor: 'pointer',
            }}
          >
            BESTIARY &amp; CHARMS ({totalDiscoveredMonsters}/{ALL_BESTIARY_IDS.length})
          </button>
          <button
            type="button"
            onClick={() => switchTab('codex')}
            className={tab === 'codex' ? 'rpg-gold-frame' : 'rpg-well'}
            style={{
              padding: '6px 14px',
              fontSize: '9px',
              color: tab === 'codex' ? '#fef08a' : '#b5acc2',
              cursor: 'pointer',
            }}
          >
            RELIC CODEX &amp; TITLES ({depot.discoveredRelics.length}/{CODEX_RELIC_IDS.length})
          </button>
        </div>

        <div style={{ fontSize: '9px', color: '#f0c75e' }}>
          MASTERED CHARMS: {totalMastered} / {ALL_BESTIARY_IDS.length}
        </div>
      </div>

      {tab === 'monsters' ? (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '12px', maxHeight: 'calc(100vh - 230px)', overflowY: 'auto', paddingRight: '4px' }}>
          {BESTIARY_FLOORS.map((group) => (
            <div key={group.floor} className="rpg-iron-panel" style={{ padding: '10px' }}>
              <div style={{ fontFamily: 'var(--font-title)', fontSize: '12px', color: 'var(--ui-gold-bright)', marginBottom: '8px', letterSpacing: '1px' }}>
                {group.title.toUpperCase()}
              </div>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, 1fr)', gap: '8px' }}>
                {group.monsterIds.map((mid) => {
                  const def = getMonsterDef(mid);
                  const kills = depot.bestiaryKills[mid] ?? 0;
                  const tier = getBestiaryTier(mid, kills);
                  const th = getBestiaryThresholds(mid);
                  const nextGoal = tier === 0 ? th.scout : tier === 1 ? th.hunter : th.master;
                  const pct = Math.min(100, (kills / Math.max(1, nextGoal)) * 100);
                  const tInfo = TIER_LABEL[tier];

                  const immunities = Object.entries(def.resistances)
                    .filter(([, v]) => (v ?? 0) >= 1)
                    .map(([k]) => k.toUpperCase());
                  const weaknesses = Object.entries(def.resistances)
                    .filter(([, v]) => (v ?? 0) < 0)
                    .map(([k]) => k.toUpperCase());

                  return (
                    <div
                      key={mid}
                      className="rpg-well"
                      style={{
                        padding: '8px',
                        display: 'flex',
                        gap: '10px',
                        alignItems: 'center',
                        borderColor: tier >= 3 ? '#f0c75e' : tier >= 2 ? '#c084fc' : def.isBoss ? '#7f1d1d' : undefined,
                      }}
                    >
                      <div
                        className="rpg-slot"
                        style={{
                          width: '54px',
                          height: '54px',
                          display: 'grid',
                          placeItems: 'center',
                          flexShrink: 0,
                          borderColor: def.isBoss ? '#ef4444' : undefined,
                        }}
                      >
                        <img
                          src={`/assets/sprites/${mid}.png`}
                          alt={def.name}
                          style={{
                            width: '44px',
                            height: '44px',
                            imageRendering: 'pixelated',
                            objectFit: 'contain',
                            filter: kills === 0 ? 'brightness(0.18) contrast(1.4)' : 'none',
                          }}
                        />
                      </div>

                      <div style={{ flex: 1, minWidth: 0 }}>
                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '4px' }}>
                          <span style={{ fontSize: '10px', color: def.isBoss ? '#f87171' : '#fef08a', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                            {def.isBoss ? '♛ ' : ''}
                            {def.name}
                          </span>
                          <span style={{ fontSize: '8px', color: '#d4cedb', flexShrink: 0 }}>
                            {kills} / {nextGoal}
                          </span>
                        </div>

                        <div style={{ fontSize: '8px', color: tInfo.color, marginTop: '2px' }}>
                          {tInfo.text}
                        </div>

                        <div className="rpg-bar-track" style={{ height: '5px', marginTop: '4px' }}>
                          <div
                            style={{
                              width: `${pct}%`,
                              height: '100%',
                              background: tInfo.color,
                            }}
                          />
                        </div>

                        {tier >= 1 ? (
                          <div style={{ fontFamily: 'var(--font-log)', fontSize: '13px', color: '#c4bcd0', marginTop: '4px', lineHeight: 1.12 }}>
                            HP {def.maxHp} • XP {def.xp}
                            {weaknesses.length > 0 && (
                              <span style={{ color: '#4ade80' }}> • Weak: {weaknesses.join(', ')}</span>
                            )}
                            {immunities.length > 0 && (
                              <span style={{ color: '#f87171' }}> • Immune: {immunities.join(', ')}</span>
                            )}
                          </div>
                        ) : (
                          <div style={{ fontFamily: 'var(--font-log)', fontSize: '13px', color: '#7c728d', marginTop: '4px' }}>
                            Slay {th.scout} to unlock elemental weaknesses &amp; drop intel.
                          </div>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          ))}
        </div>
      ) : (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '10px', maxHeight: 'calc(100vh - 295px)', overflowY: 'auto', paddingRight: '4px' }}>
          {/* Hero Name & Sanctuary Hall Title Picker */}
          <div className="rpg-iron-panel" style={{ padding: '10px', display: 'flex', flexDirection: 'column', gap: '8px' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '10px', flexWrap: 'wrap' }}>
              <span style={{ fontSize: '10px', color: 'var(--ui-gold-bright)' }}>
                SANCTUARY IDENTITY &amp; HALL TITLES
              </span>
              <form onSubmit={handleSaveName} style={{ display: 'flex', gap: '6px', alignItems: 'center' }}>
                <label htmlFor="hero-name-input" style={{ fontSize: '8px', color: '#b5acc2' }}>
                  HERO NAME:
                </label>
                <input
                  id="hero-name-input"
                  name="heroName"
                  type="text"
                  maxLength={18}
                  value={nameDraft}
                  onChange={(e) => setNameDraft(e.target.value)}
                  style={{
                    background: '#0d0a12',
                    border: '1px solid #c89b3c',
                    color: '#fef08a',
                    fontFamily: 'var(--font-pixel)',
                    fontSize: '9px',
                    padding: '4px 8px',
                    width: '148px',
                  }}
                />
                <button
                  type="submit"
                  className="rpg-well"
                  style={{ padding: '4px 10px', fontSize: '8px', color: '#4ade80', borderColor: '#4ade80', cursor: 'pointer' }}
                >
                  SAVE
                </button>
              </form>
            </div>

            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: '6px' }}>
              {SANCTUARY_TITLES.map((t) => {
                const unlocked = t.isUnlocked({
                  bestiaryKills: depot.bestiaryKills,
                  discoveredRelics: depot.discoveredRelics,
                  promotedVocations: depot.promotedVocations,
                  unlockedMaxFloor: depot.unlockedMaxFloor,
                });
                const equipped = depot.activeTitle === t.id;
                return (
                  <button
                    key={t.id || 'none'}
                    type="button"
                    aria-disabled={!unlocked}
                    onClick={() => unlocked && onUpdateProfile({ activeTitle: t.id })}
                    className={equipped ? 'rpg-gold-frame' : 'rpg-well'}
                    style={{
                      padding: '6px',
                      textAlign: 'left',
                      cursor: unlocked ? 'pointer' : 'not-allowed',
                      opacity: unlocked ? 1 : 0.45,
                    }}
                  >
                    <div style={{ fontSize: '9px', color: unlocked ? t.color : '#7c728d' }}>
                      {equipped ? '★ ' : ''}
                      {t.label}
                    </div>
                    <div style={{ fontFamily: 'var(--font-log)', fontSize: '13px', color: '#b5acc2', marginTop: '2px', lineHeight: 1.1 }}>
                      {t.requirement}
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Relic Codex Discovery Grid */}
          <div className="rpg-iron-panel" style={{ padding: '10px' }}>
            <div style={{ fontSize: '10px', color: 'var(--ui-gold-bright)', marginBottom: '8px' }}>
              DISCOVERED RELICS ({depot.discoveredRelics.length} / {CODEX_RELIC_IDS.length})
            </div>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(6, 1fr)', gap: '6px' }}>
              {CODEX_RELIC_IDS.map((rid) => {
                const def = getItemDef(rid);
                if (!def) return null;
                const found = depot.discoveredRelics.includes(rid);
                return (
                  <div
                    key={rid}
                    className="rpg-slot"
                    onMouseEnter={() => found && onInspectItem?.(rid)}
                    onMouseLeave={() => onInspectItem?.(null)}
                    title={found ? `${def.name}: ${def.description}` : `Undiscovered Relic (${def.rarity.toUpperCase()})`}
                    style={{
                      padding: '7px 4px',
                      display: 'flex',
                      flexDirection: 'column',
                      alignItems: 'center',
                      gap: '4px',
                      cursor: found ? 'help' : 'default',
                      borderColor: found ? RARITY_BORDER[def.rarity] : undefined,
                      opacity: found ? 1 : 0.42,
                    }}
                  >
                    <img
                      src={getItemIconUrl(rid)}
                      alt={def.name}
                      style={{
                        width: '32px',
                        height: '32px',
                        imageRendering: 'pixelated',
                        objectFit: 'contain',
                        filter: found ? 'none' : 'brightness(0.18)',
                      }}
                    />
                    <span style={{ fontSize: '9px', color: found ? def.colorHex : '#7c728d', textAlign: 'center', lineHeight: 1.15 }}>
                      {found ? def.name : '???'}
                    </span>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
