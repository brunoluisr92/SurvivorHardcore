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
import { getActiveCharacter, type DepotState } from '../storage/persistence';
import { CrownIcon, StarIcon } from './PixelIcons';
import { getItemIconUrl } from './spellIcons';

interface BestiaryDrawerProps {
  depot: DepotState;
  onUpdateProfile: (patch: { heroName?: string; activeTitle?: string }) => void;
  onInspectItem?: (itemId: string | null) => void;
  onTabChange?: (tab: 'monsters' | 'codex') => void;
}

const RARITY_BORDER: Record<string, string> = {
  common: '#52473d',
  uncommon: '#5b9a72',
  rare: '#5885b3',
  epic: '#8d63a8',
  legendary: '#c89b3c',
};

const TIER_LABEL: Record<0 | 1 | 2 | 3, { text: string; color: string }> = {
  0: { text: 'UNDISCOVERED', color: '#857867' },
  1: { text: 'I • SCOUT', color: '#7ba7cf' },
  2: { text: 'II • HUNTER (+5% DMG)', color: '#ad84c7' },
  3: { text: 'III • MASTER (+10% DMG • +15% LOOT)', color: '#d4a857' },
};

export function BestiaryDrawer({ depot, onUpdateProfile, onInspectItem, onTabChange }: BestiaryDrawerProps) {
  const [tab, setTab] = useState<'monsters' | 'codex'>('monsters');
  const [nameDraft, setNameDraft] = useState(depot.heroName);
  const activeChar = getActiveCharacter(depot);
  const isOnlineLockedName = Boolean(activeChar?.nameToken);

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
            className={tab === 'monsters' ? 'rpg-btn-brass' : 'rpg-btn-iron'}
            style={{
              padding: '7px 14px',
              fontFamily: 'var(--font-title)',
              fontSize: '10px',
              fontWeight: 700,
              letterSpacing: '0.7px',
            }}
          >
            BESTIARY &amp; CHARMS ({totalDiscoveredMonsters}/{ALL_BESTIARY_IDS.length})
          </button>
          <button
            type="button"
            onClick={() => switchTab('codex')}
            className={tab === 'codex' ? 'rpg-btn-brass' : 'rpg-btn-iron'}
            style={{
              padding: '7px 14px',
              fontFamily: 'var(--font-title)',
              fontSize: '10px',
              fontWeight: 700,
              letterSpacing: '0.7px',
            }}
          >
            RELIC CODEX &amp; TITLES ({depot.discoveredRelics.length}/{CODEX_RELIC_IDS.length})
          </button>
        </div>

        <div style={{ fontFamily: 'var(--font-title)', fontSize: '10px', fontWeight: 700, letterSpacing: '0.8px', color: '#d4a857' }}>
          MASTERED CHARMS: {totalMastered} / {ALL_BESTIARY_IDS.length}
        </div>
      </div>

      {tab === 'monsters' ? (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
          {BESTIARY_FLOORS.map((group) => (
            <div key={group.floor} className="rpg-iron-panel" style={{ padding: '10px' }}>
              <div style={{ fontFamily: 'var(--font-title)', fontSize: '12px', color: 'var(--ui-gold-bright)', marginBottom: '8px', letterSpacing: '1px' }}>
                {group.title.toUpperCase()}
              </div>
              <div className="rpg-grid-2" style={{ gap: '8px' }}>
                {group.monsterIds.map((mid) => {
                  const def = getMonsterDef(mid);
                  const kills = depot.bestiaryKills[mid] ?? 0;
                  const tier = getBestiaryTier(mid, kills);
                  const th = getBestiaryThresholds(mid);
                  const nextGoal = tier === 0 ? th.scout : tier === 1 ? th.hunter : th.master;
                  const pct = Math.min(100, (kills / Math.max(1, nextGoal)) * 100);
                  const tInfo = TIER_LABEL[tier];

                  const resistances = Object.entries(def.resistances)
                    .filter(([, v]) => (v ?? 0) >= 0.25)
                    .map(([k, v]) =>
                      (v ?? 0) >= 1 ? `${k.toUpperCase()} IMMUNE` : `${k.toUpperCase()} ${Math.round((v ?? 0) * 100)}%`,
                    );
                  const weaknesses = Object.entries(def.resistances)
                    .filter(([, v]) => (v ?? 0) < 0)
                    .map(([k, v]) => `${k.toUpperCase()} +${Math.round(Math.abs(v ?? 0) * 100)}%`);

                  return (
                    <div
                      key={mid}
                      className="rpg-well"
                      style={{
                        padding: '9px 10px',
                        display: 'flex',
                        gap: '10px',
                        alignItems: 'center',
                        borderLeft: `3px solid ${tier >= 3 ? '#d4a857' : tier >= 2 ? '#8d63a8' : tier >= 1 ? '#5885b3' : def.isBoss ? '#9e2420' : '#4a3f34'}`,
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
                          borderColor: def.isBoss ? '#9e2420' : undefined,
                        }}
                      >
                        <img
                          src={`/assets/sprites/${mid}.png`}
                          alt={def.name}
                          style={{
                            width: '48px',
                            height: '48px',
                            objectFit: 'contain',
                            filter: kills === 0 ? 'brightness(0.28) contrast(1.25)' : 'none',
                          }}
                        />
                      </div>

                      <div style={{ flex: 1, minWidth: 0 }}>
                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', gap: '6px' }}>
                          <span style={{ fontFamily: 'var(--font-title)', fontSize: '13.5px', fontWeight: 700, color: def.isBoss ? '#de786d' : '#f2e5c6', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis', display: 'inline-flex', alignItems: 'center', gap: '5px' }}>
                            {def.isBoss && <CrownIcon size={12} color="#d4a857" />}
                            {def.name}
                          </span>
                          <span style={{ fontSize: '10px', fontWeight: 700, color: '#c2b49a', flexShrink: 0 }}>
                            {kills} / {nextGoal}
                          </span>
                        </div>

                        <div style={{ fontSize: '10px', fontWeight: 700, letterSpacing: '0.4px', color: tInfo.color, marginTop: '2px' }}>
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
                          <div style={{ fontFamily: 'var(--font-lore)', fontSize: '14px', color: '#c2b49a', marginTop: '4px', lineHeight: 1.18 }}>
                            HP {def.maxHp} • XP {def.xp}
                            {weaknesses.length > 0 && (
                              <span style={{ color: '#72b586' }}> • Weak: {weaknesses.join(', ')}</span>
                            )}
                            {resistances.length > 0 && (
                              <span style={{ color: '#d46b60' }}> • Res: {resistances.join(', ')}</span>
                            )}
                          </div>
                        ) : (
                          <div style={{ fontFamily: 'var(--font-lore)', fontSize: '13.5px', color: '#857867', marginTop: '4px' }}>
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
        <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
          {/* Hero Name & Sanctuary Hall Title Picker */}
          <div className="rpg-iron-panel" style={{ padding: '10px', display: 'flex', flexDirection: 'column', gap: '8px' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '10px', flexWrap: 'wrap' }}>
              <span style={{ fontSize: '10px', color: 'var(--ui-gold-bright)' }}>
                SANCTUARY IDENTITY &amp; HALL TITLES
              </span>
              <form onSubmit={handleSaveName} style={{ display: 'flex', gap: '6px', alignItems: 'center', flexWrap: 'wrap' }}>
                <label htmlFor="hero-name-input" style={{ fontSize: '10px', color: '#c2b49a', fontWeight: 700 }}>
                  HERO NAME:
                </label>
                <input
                  id="hero-name-input"
                  name="heroName"
                  type="text"
                  maxLength={18}
                  disabled={isOnlineLockedName}
                  value={nameDraft}
                  onChange={(e) => setNameDraft(e.target.value)}
                  title={isOnlineLockedName ? 'Registered online names are permanently locked to protect leaderboard identity.' : 'Change local hero name'}
                  style={{
                    background: '#0c0a09',
                    border: '1px solid #9e7840',
                    color: isOnlineLockedName ? '#9c8d77' : '#f0d794',
                    fontFamily: 'var(--font-ui)',
                    fontSize: '11px',
                    padding: '4px 8px',
                    width: '148px',
                    opacity: isOnlineLockedName ? 0.72 : 1,
                  }}
                />
                {isOnlineLockedName ? (
                  <span className="rpg-tag-iron" style={{ fontSize: '10px', color: '#d4a857' }}>
                    REGISTERED ONLINE
                  </span>
                ) : (
                  <button
                    type="submit"
                    className="rpg-btn-brass"
                    style={{ padding: '4px 10px', fontFamily: 'var(--font-title)', fontSize: '10px', fontWeight: 700 }}
                  >
                    SAVE
                  </button>
                )}
              </form>
            </div>

            <div className="rpg-grid-4" style={{ gap: '6px' }}>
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
                      padding: '7px',
                      textAlign: 'left',
                      cursor: unlocked ? 'pointer' : 'not-allowed',
                      opacity: unlocked ? 1 : 0.45,
                    }}
                  >
                    <div style={{ fontSize: '10px', fontWeight: 700, color: unlocked ? t.color : '#857867', display: 'inline-flex', alignItems: 'center', gap: '4px' }}>
                      {equipped && <StarIcon size={10} color="#e6c16c" />}
                      {t.label}
                    </div>
                    <div style={{ fontFamily: 'var(--font-log)', fontSize: '13.5px', color: '#c2b49a', marginTop: '2px', lineHeight: 1.15 }}>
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
            <div className="rpg-grid-6" style={{ gap: '6px' }}>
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
                        width: '36px',
                        height: '36px',
                        objectFit: 'contain',
                        filter: found ? 'none' : 'brightness(0.28) contrast(1.2)',
                      }}
                    />
                    <span style={{ fontSize: '9.5px', color: found ? def.colorHex : '#857867', textAlign: 'center', lineHeight: 1.15 }}>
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
