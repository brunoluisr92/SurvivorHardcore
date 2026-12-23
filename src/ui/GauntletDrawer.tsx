import { useEffect, useState } from 'react';
import { buildRevengeBounties, type RevengeBountyEntry } from '../data/bounties';
import { getFloorDef } from '../data/floors';
import {
  formatUtcCountdown,
  GAUNTLET_TIERS,
  getDailyGauntletSpec,
  getMsUntilNextUtcReset,
  type GauntletLeaderboardEntry,
} from '../data/gauntlet';
import { getItemDef } from '../data/items';
import { ABYSSAL_SEALS } from '../data/seals';
import type { ItemDef } from '../data/types';
import { VOCATIONS } from '../data/vocations';
import {
  fetchWeeklyOathStatus,
  reportVerifiedHeraldMilestone,
  type WeeklyOathStatus,
} from '../sanctuary/bountyService';
import { fetchDailyGauntletLeaderboard } from '../sanctuary/gauntletService';
import { fetchOnlineGraves } from '../sanctuary/graveService';
import { getActiveCharacter, hasActiveGauntletCrown, saveDepot, type DepotState } from '../storage/persistence';
import { CrownIcon, SkullIcon, SwordIcon } from './PixelIcons';
import { getItemIconUrl } from './spellIcons';

export function GauntletDrawer({
  depot,
  heroName,
  onStartGauntlet,
  onInspectItem,
  onUpdateDepot,
  onHuntBountyFloor,
}: {
  depot: DepotState;
  heroName: string;
  onStartGauntlet: (isOfficial: boolean, onlineEntries: GauntletLeaderboardEntry[]) => void;
  onInspectItem?: (def: ItemDef, hint: string) => void;
  onUpdateDepot?: (next: DepotState) => void;
  onHuntBountyFloor?: (floorNumber: number) => void;
}) {
  const spec = getDailyGauntletSpec();
  const floorDef = getFloorDef(spec.floorNumber);
  const vocDef = VOCATIONS[spec.vocationId];
  const [subTab, setSubTab] = useState<'gauntlet' | 'bounties'>('gauntlet');
  const [countdown, setCountdown] = useState(() => formatUtcCountdown(getMsUntilNextUtcReset()));
  const [entries, setEntries] = useState<GauntletLeaderboardEntry[]>([]);
  const [bounties, setBounties] = useState<RevengeBountyEntry[]>(() =>
    buildRevengeBounties(depot.fallenGraves),
  );
  const [oathStatus, setOathStatus] = useState<WeeklyOathStatus | null>(null);
  const [claimNotice, setClaimNotice] = useState('');

  useEffect(() => {
    const id = window.setInterval(() => {
      setCountdown(formatUtcCountdown(getMsUntilNextUtcReset()));
    }, 1000);
    return () => window.clearInterval(id);
  }, []);

  useEffect(() => {
    let cancelled = false;
    void fetchDailyGauntletLeaderboard(spec.dateKey).then((list) => {
      if (!cancelled) setEntries(list);
    });
    void fetchOnlineGraves().then((onlineGraves) => {
      if (cancelled) return;
      const merged = [...onlineGraves, ...depot.fallenGraves];
      setBounties(buildRevengeBounties(merged));
    });
    const localKills = Object.values(depot.bestiaryKills).reduce((a, b) => a + b, 0);
    void fetchWeeklyOathStatus(localKills).then((st) => {
      if (!cancelled) setOathStatus(st);
    });
    return () => {
      cancelled = true;
    };
  }, [spec.dateKey, depot.fallenGraves, depot.bestiaryKills]);

  const dg = depot.dailyGauntlet;
  const officialUsedToday = dg.lastOfficialDate === spec.dateKey;
  const crownActive = hasActiveGauntletCrown(depot);

  const boardRows: Array<{
    id: string;
    name: string;
    score: number;
    tier: string;
    tag: string;
    isSelf?: boolean;
  }> = [
    ...entries.map((e) => ({
      id: e.id,
      name: e.heroName,
      score: e.score,
      tier: e.tier,
      tag: e.bossDefeated ? `Boss • F-${e.floorReached}` : `F-${e.floorReached}`,
      isSelf: e.heroName.toLowerCase() === heroName.toLowerCase(),
    })),
  ];

  if (
    officialUsedToday &&
    dg.officialScore > 0 &&
    !boardRows.some((r) => r.name.toLowerCase() === heroName.toLowerCase())
  ) {
    boardRows.push({
      id: 'local_self',
      name: heroName,
      score: dg.officialScore,
      tier: dg.claimedTier,
      tag: 'Your Official Run',
      isSelf: true,
    });
  }

  boardRows.push(
    { id: 'rival_gold', name: 'Gold Champion (Ghost)', score: 4820, tier: 'gold', tag: 'Gold Benchmark' },
    { id: 'rival_bronze', name: 'Bronze Echo (Ghost)', score: 1480, tier: 'bronze', tag: 'Bronze Benchmark' },
  );
  boardRows.sort((a, b) => b.score - a.score);

  const kitItems = [
    ...Object.values(spec.presetEquipment).filter((id): id is string => Boolean(id)),
    ...spec.presetBackpack.map((s) => s.itemId),
  ];

  const oathClaimed = Boolean(oathStatus && depot.claimedWorldOaths.includes(oathStatus.oath.weekKey));

  const handleClaimWorldOath = () => {
    if (!oathStatus || !oathStatus.completed || oathClaimed || !onUpdateDepot) return;
    const activeChar = getActiveCharacter(depot);
    const rewardTitle = oathStatus.oath.rewardTitle;
    const nextChars = depot.characters.map((c) =>
      c.id === depot.activeCharacterId ? { ...c, activeTitle: rewardTitle } : c,
    );
    const next: DepotState = {
      ...depot,
      activeTitle: rewardTitle,
      characters: nextChars,
      claimedWorldOaths: [...depot.claimedWorldOaths, oathStatus.oath.weekKey],
    };
    saveDepot(next);
    onUpdateDepot(next);
    setClaimNotice(`Claimed Weekly World Oath prestige title "<${rewardTitle}>"!`);
    void reportVerifiedHeraldMilestone({
      heroName,
      nameToken: activeChar?.nameToken,
      kind: 'oath_claimed',
      detail: rewardTitle,
    });
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '9px' }}>
      {/* Compact Unified Warden Vael Bar: Portrait + Mode Tabs + Streak & Crown */}
      <div
        className="rpg-well"
        style={{
          padding: '7px 12px',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: '10px',
          flexWrap: 'wrap',
          borderColor: 'rgba(184, 139, 61, 0.52)',
          background:
            'linear-gradient(90deg, rgba(66,46,20,0.3) 0%, rgba(15,12,10,0.96) 55%, rgba(44,30,14,0.32) 100%)',
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: '9px' }}>
          <div
            className="rpg-slot"
            style={{
              width: '38px',
              height: '38px',
              display: 'grid',
              placeItems: 'center',
              borderColor: '#c89b3c',
              flexShrink: 0,
            }}
          >
            <img
              src="/assets/sprites/gauntlet_chronicler.png"
              alt="Warden Vael"
              style={{ width: '32px', height: '32px', objectFit: 'contain' }}
            />
          </div>
          <div style={{ display: 'flex', gap: '6px' }}>
            <button
              type="button"
              onClick={() => setSubTab('gauntlet')}
              className={subTab === 'gauntlet' ? 'rpg-btn-brass' : 'rpg-btn-iron'}
              style={{ padding: '6px 11px', fontFamily: 'var(--font-title)', fontSize: '10.5px', fontWeight: 700 }}
            >
              DAILY GAUNTLET
            </button>
            <button
              type="button"
              onClick={() => setSubTab('bounties')}
              className={subTab === 'bounties' ? 'rpg-btn-brass' : 'rpg-btn-iron'}
              style={{ padding: '6px 11px', fontFamily: 'var(--font-title)', fontSize: '10.5px', fontWeight: 700 }}
            >
              BOUNTIES &amp; WORLD OATH
            </button>
          </div>
        </div>

        <div style={{ display: 'flex', gap: '8px', alignItems: 'center', flexWrap: 'wrap' }}>
          <div className="rpg-tag-iron" style={{ padding: '3px 8px', fontSize: '10.5px', color: '#e6c16c' }}>
            STREAK: <strong>{dg.streak}d</strong>
          </div>
          <div className="rpg-tag-iron" style={{ padding: '3px 8px', fontSize: '10.5px', color: '#c4bcd0' }}>
            RESET: <strong>{countdown}</strong>
          </div>
          {crownActive && (
            <div
              className="rpg-tag-iron"
              style={{
                padding: '3px 8px',
                fontSize: '10px',
                fontWeight: 700,
                color: '#f0d794',
                borderColor: '#d4a857',
                background: 'linear-gradient(180deg, rgba(118,84,28,0.45) 0%, rgba(36,24,10,0.85) 100%)',
              }}
            >
              <CrownIcon size={11} color="#e6c16c" /> CROWN ACTIVE
            </div>
          )}
        </div>
      </div>

      {subTab === 'gauntlet' ? (
        <>
          {/* Compact Seed & Featured Order Banner */}
          <div
            className="rpg-well"
            style={{
              padding: '9px 12px',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              gap: '12px',
              flexWrap: 'wrap',
              borderColor: '#9e7840',
              background:
                'radial-gradient(ellipse at 12% 50%, rgba(212, 168, 87, 0.14) 0%, rgba(14, 11, 9, 0.97) 65%)',
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
              <div
                className="rpg-slot"
                style={{
                  width: '50px',
                  height: '50px',
                  display: 'grid',
                  placeItems: 'center',
                  borderColor: vocDef.accentColor,
                  flexShrink: 0,
                }}
              >
                <img
                  src={`/assets/sprites/${spec.vocationId}.png`}
                  alt={vocDef.name}
                  style={{ width: '44px', height: '44px', objectFit: 'contain' }}
                />
              </div>
              <div>
                <div style={{ fontSize: '9.5px', fontWeight: 700, letterSpacing: '1.4px', color: '#facc15' }}>
                  {spec.dateKey} • SEED {spec.seedCode}
                </div>
                <div style={{ fontFamily: 'var(--font-title)', fontSize: '17px', color: '#fff6d6', marginTop: '1px' }}>
                  {spec.title.toUpperCase()}
                </div>
                <div style={{ fontSize: '11.5px', color: '#dcd5e6' }}>
                  <strong style={{ color: vocDef.accentColor }}>Lv.{spec.startingLevel} {vocDef.name}</strong> •{' '}
                  <strong style={{ color: '#fef08a' }}>Floor -{spec.floorNumber}: {floorDef.name}</strong> •{' '}
                  <span style={{ color: '#86efac' }}>Zero Vault Risk</span>
                </div>
              </div>
            </div>

            <div
              className="rpg-slot"
              style={{ width: '44px', height: '44px', display: 'grid', placeItems: 'center', borderColor: '#9e7840', flexShrink: 0 }}
            >
              <img
                src="/assets/sprites/gauntlet_obelisk.png"
                alt="Gauntlet Obelisk"
                style={{ width: '36px', height: '40px', objectFit: 'contain' }}
              />
            </div>
          </div>

          {/* 2-Column Body: Preset Kit + Fixed Seals + Bounties (Left) | Live Daily Leaderboard (Right) */}
          <div className="rpg-grid-2col-split">
            <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
              <div className="rpg-well" style={{ padding: '8px 10px', borderColor: 'rgba(239, 68, 68, 0.45)' }}>
                <div style={{ fontSize: '9.5px', fontWeight: 700, color: '#fca5a5', letterSpacing: '1px', marginBottom: '4px' }}>
                  FIXED DAILY ABYSSAL SEALS ({spec.activeSeals.length})
                </div>
                <div style={{ display: 'flex', flexDirection: 'column', gap: '4px' }}>
                  {spec.activeSeals.map((sid) => {
                    const seal = ABYSSAL_SEALS[sid];
                    return (
                      <div key={sid} style={{ fontSize: '11px', color: '#e2dce9', lineHeight: 1.25 }}>
                        <strong style={{ color: seal.accentColor }}>{seal.name}:</strong> {seal.penalty}{' '}
                        <span style={{ color: '#86efac' }}>({seal.twist})</span>
                      </div>
                    );
                  })}
                </div>
              </div>

              <div className="rpg-well" style={{ padding: '8px 10px' }}>
                <div style={{ fontSize: '9.5px', fontWeight: 700, color: '#f3d078', letterSpacing: '1px', marginBottom: '5px' }}>
                  MIRROR-MATCH PRESET KIT (TAP / HOVER TO INSPECT)
                </div>
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: '6px' }}>
                  {kitItems.map((itemId, idx) => {
                    const def = getItemDef(itemId);
                    if (!def) return null;
                    const stackCount = spec.presetBackpack.find((s) => s.itemId === itemId)?.count;
                    return (
                      <button
                        key={`${itemId}_${idx}`}
                        type="button"
                        onMouseEnter={() =>
                          onInspectItem?.(def, `Included in today's Lv.${spec.startingLevel} Mirror Preset Kit`)
                        }
                        onClick={() =>
                          onInspectItem?.(def, `Included in today's Lv.${spec.startingLevel} Mirror Preset Kit`)
                        }
                        className="rpg-slot"
                        style={{
                          width: '38px',
                          height: '38px',
                          position: 'relative',
                          display: 'grid',
                          placeItems: 'center',
                          borderColor: def.colorHex,
                          cursor: 'pointer',
                          padding: 0,
                        }}
                      >
                        <img
                          src={getItemIconUrl(itemId)}
                          alt={def.name}
                          style={{ width: '30px', height: '30px', objectFit: 'contain' }}
                        />
                        {stackCount && stackCount > 1 && (
                          <span style={{ position: 'absolute', bottom: '1px', right: '3px', fontSize: '9.5px', fontWeight: 700, color: '#fef08a', textShadow: '1px 1px 0 #000' }}>
                            {stackCount}
                          </span>
                        )}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="rpg-well" style={{ padding: '8px 10px' }}>
                <div style={{ fontSize: '9.5px', fontWeight: 700, color: '#86efac', letterSpacing: '1px', marginBottom: '5px' }}>
                  1×/DAY VAULT BOUNTY TIERS (GOLD = 24H CROWN)
                </div>
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: '6px' }}>
                  {GAUNTLET_TIERS.map((t) => {
                    const achieved =
                      officialUsedToday &&
                      (dg.claimedTier === 'gold' ||
                        (dg.claimedTier === 'silver' && t.id !== 'gold') ||
                        (dg.claimedTier === 'bronze' && t.id === 'bronze'));
                    return (
                      <div
                        key={t.id}
                        className="rpg-slot"
                        style={{
                          padding: '5px 6px',
                          textAlign: 'center',
                          borderColor: achieved ? '#4ade80' : t.color,
                          background: achieved ? 'rgba(22, 101, 52, 0.28)' : undefined,
                        }}
                      >
                        <div style={{ fontSize: '10px', fontWeight: 700, color: achieved ? '#72b586' : t.color }}>
                          {achieved ? '✓ ' : ''}{t.label}
                        </div>
                        <div style={{ fontSize: '11px', color: '#ebe1cd', fontWeight: 700 }}>{t.minScore}+ pts</div>
                        <div style={{ fontSize: '10px', color: '#d4a857' }}>+{t.goldBounty} gp</div>
                      </div>
                    );
                  })}
                </div>
                {/* Daily Streak Milestone Rewards (M5.0B) */}
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '6px', marginTop: '6px', paddingTop: '5px', borderTop: '1px solid rgba(158,120,64,0.28)', fontSize: '10px', flexWrap: 'wrap' }}>
                  <span style={{ color: dg.streak >= 3 ? '#72b586' : '#c2b49a' }}>
                    {dg.streak >= 3 ? '✓ ' : ''}Day 3: <strong style={{ color: '#ad84c7' }}>+35 Dust</strong>
                  </span>
                  <span style={{ color: dg.streak >= 5 ? '#72b586' : '#c2b49a' }}>
                    {dg.streak >= 5 ? '✓ ' : ''}Day 5: <strong style={{ color: '#de8747' }}>+1 Ember</strong>
                  </span>
                  <span style={{ color: dg.streak >= 7 ? '#72b586' : '#c2b49a' }}>
                    {dg.streak >= 7 ? '✓ ' : ''}Day 7: <strong style={{ color: '#e6c16c' }}>+120 Dust &amp; Relic</strong>
                  </span>
                </div>
              </div>
            </div>

            {/* Right Column: Live Daily Leaderboard & Haunted Ghosts */}
            <div className="rpg-well" style={{ padding: '8px 10px', display: 'flex', flexDirection: 'column', gap: '5px' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <span style={{ fontSize: '10px', fontWeight: 700, color: '#e6c16c', letterSpacing: '1px' }}>
                  DAILY LEADERBOARD &amp; GHOSTS
                </span>
                <span style={{ fontSize: '10px', color: '#7ba7cf' }}>Up to 3 Ghosts</span>
              </div>
              <div style={{ display: 'flex', flexDirection: 'column', gap: '4px', maxHeight: '200px', overflowY: 'auto' }}>
                {boardRows.slice(0, 8).map((row, idx) => (
                  <div
                    key={row.id}
                    style={{
                      display: 'flex',
                      justifyContent: 'space-between',
                      alignItems: 'center',
                      padding: '4px 8px',
                      background: row.isSelf ? 'rgba(158, 120, 64, 0.2)' : 'rgba(13, 11, 9, 0.9)',
                      border: `1px solid ${row.isSelf ? '#d4a857' : 'rgba(92, 79, 65, 0.42)'}`,
                      fontSize: '11px',
                    }}
                  >
                    <div style={{ display: 'flex', alignItems: 'center', gap: '7px', minWidth: 0 }}>
                      <span style={{ color: idx === 0 ? '#e6c16c' : '#9c8d77', fontWeight: 700, width: '18px' }}>
                        #{idx + 1}
                      </span>
                      <div style={{ minWidth: 0 }}>
                        <div style={{ color: row.isSelf ? '#f0d794' : '#ebe1cd', fontWeight: 700, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                          {row.name}
                        </div>
                        <div style={{ fontSize: '10px', color: '#9c8d77' }}>{row.tag}</div>
                      </div>
                    </div>
                    <strong style={{ color: row.tier === 'gold' ? '#e6c16c' : row.tier === 'silver' ? '#d8d0c4' : '#de8747' }}>
                      {row.score.toLocaleString()}
                    </strong>
                  </div>
                ))}
              </div>
              <div style={{ fontSize: '10px', color: '#9c8d77', marginTop: 'auto', lineHeight: 1.3 }}>
                Haunted Ghosts of today’s leaders &amp; your PB flicker through corridors (toggle in ESC Settings).
              </div>
            </div>
          </div>

          <button
            type="button"
            onClick={() => onStartGauntlet(!officialUsedToday, entries)}
            className={officialUsedToday ? 'rpg-btn-iron rpg-cta' : 'rpg-btn-crimson rpg-cta'}
            style={{
              padding: '11px',
              borderColor: officialUsedToday ? '#5885b3' : '#c99443',
              color: '#f5ebd6',
              fontFamily: 'var(--font-title)',
              fontSize: '12.5px',
              fontWeight: 700,
              letterSpacing: '1.1px',
            }}
          >
            {officialUsedToday
              ? `PRACTICE GAUNTLET (OFFICIAL: ${dg.officialScore.toLocaleString()} PTS) →`
              : `ENTER OFFICIAL DAILY GAUNTLET (0 VAULT RISK) →`}
          </button>
        </>
      ) : (
        /* TAB 2: WARDEN'S REVENGE BOUNTY BOARD & WEEKLY SERVER-WIDE WORLD OATH */
        <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
          {claimNotice && (
            <div className="rpg-well" style={{ padding: '7px 12px', borderColor: '#5b9a72', color: '#b7dec2', fontSize: '11.5px', fontWeight: 700 }}>
              {claimNotice}
            </div>
          )}

          {/* Weekly Server-Wide World Oath */}
          {oathStatus && (
            <div
              className="rpg-well"
              style={{
                padding: '12px 14px',
                borderColor: oathStatus.completed ? '#5b9a72' : '#9e7840',
                background: 'linear-gradient(135deg, rgba(64,44,18,0.34) 0%, rgba(14,11,9,0.96) 65%)',
                display: 'flex',
                flexDirection: 'column',
                gap: '7px',
              }}
            >
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
                <div>
                  <div style={{ fontSize: '10px', fontWeight: 700, color: '#d4a857', letterSpacing: '1.4px' }}>
                    WEEKLY WORLD OATH • {oathStatus.oath.weekKey} ({oathStatus.source === 'online' ? `${oathStatus.contributors} DELVERS` : 'LOCAL SANCTUARY'})
                  </div>
                  <div style={{ fontFamily: 'var(--font-title)', fontSize: '17px', color: '#f5ebd6', marginTop: '2px' }}>
                    {oathStatus.oath.title.toUpperCase()}
                  </div>
                </div>
                <div className="rpg-tag-iron" style={{ padding: '4px 9px', borderColor: '#d4a857', color: '#f0d794', fontSize: '10px' }}>
                  PRESTIGE REWARD: &lt;{oathStatus.oath.rewardTitle}&gt;
                </div>
              </div>
              <div style={{ fontSize: '11.5px', color: '#c2b49a' }}>{oathStatus.oath.subtitle}</div>
              <div className="rpg-bar-track" style={{ height: '10px' }}>
                <div
                  style={{
                    width: `${Math.min(100, (oathStatus.progress / Math.max(1, oathStatus.oath.goal)) * 100)}%`,
                    height: '100%',
                    background: oathStatus.completed
                      ? 'linear-gradient(90deg, #27593d, #72b586)'
                      : 'linear-gradient(90deg, #7c5b28, #d4a857)',
                  }}
                />
              </div>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '8px', fontSize: '11px' }}>
                <span style={{ color: '#e6c16c', fontWeight: 700 }}>
                  {oathStatus.progress.toLocaleString()} / {oathStatus.oath.goal.toLocaleString()}{' '}
                  {oathStatus.oath.metric === 'bosses' ? 'Raid Bosses Slain' : 'Monsters Slain'}
                </span>
                {oathClaimed ? (
                  <span style={{ color: '#72b586', fontWeight: 700 }}>✓ OATH TITLE CLAIMED</span>
                ) : oathStatus.completed ? (
                  <button
                    type="button"
                    onClick={handleClaimWorldOath}
                    className="rpg-btn-brass"
                    style={{ padding: '5px 12px', fontSize: '10.5px', fontWeight: 700 }}
                  >
                    CLAIM &lt;{oathStatus.oath.rewardTitle.toUpperCase()}&gt; →
                  </button>
                ) : (
                  <span style={{ color: '#a89982' }}>Every Catacombs run advances Ashgate’s Oath</span>
                )}
              </div>
            </div>
          )}

          {/* Warden's Revenge Bounty Board */}
          <div className="rpg-iron-panel" style={{ padding: '11px 12px', display: 'flex', flexDirection: 'column', gap: '8px' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
              <div style={{ fontFamily: 'var(--font-title)', fontSize: '13.5px', color: '#de786d', letterSpacing: '1px', display: 'inline-flex', alignItems: 'center', gap: '6px' }}>
                <SkullIcon size={13} color="#de786d" />
                WARDEN’S REVENGE BOUNTY BOARD
              </div>
              <span style={{ fontSize: '10px', color: '#a89982' }}>
                Consecrate fallen graves in-run for Karma &amp; Herald fame
              </span>
            </div>
            <div className="rpg-grid-3" style={{ gap: '8px' }}>
              {bounties.map((b) => (
                <div
                  key={b.id}
                  className="rpg-well"
                  style={{
                    padding: '9px 10px',
                    borderColor: b.isLiveGrave ? 'rgba(200, 75, 62, 0.58)' : 'rgba(120, 104, 84, 0.45)',
                    display: 'flex',
                    flexDirection: 'column',
                    gap: '5px',
                  }}
                >
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '4px' }}>
                    <span style={{ fontFamily: 'var(--font-title)', fontSize: '12px', color: '#e6c16c', fontWeight: 700 }}>
                      {b.fallenHero}
                    </span>
                    <span className="rpg-tag-iron" style={{ fontSize: '10px', padding: '1px 5px', color: b.isLiveGrave ? '#de786d' : '#c2b49a' }}>
                      {b.isLiveGrave ? `LIVE • F-${b.floorNumber}` : `LEGEND • F-${b.floorNumber}`}
                    </span>
                  </div>
                  <div style={{ fontSize: '10.5px', color: '#d4c6ae', lineHeight: 1.3 }}>
                    Lv.{b.level} • Slain by <strong style={{ color: '#de786d' }}>{b.killerName}</strong>
                  </div>
                  <div style={{ fontSize: '10px', color: '#a89982' }}>
                    Relic at Grave: <strong style={{ color: '#e6c16c' }}>{b.droppedItemName}</strong>
                  </div>
                  <div style={{ fontSize: '10px', color: '#72b586', fontWeight: 700 }}>
                    Consecrate: +{b.bonusKarma} Karma • 50% Gold Tribute
                  </div>
                  {onHuntBountyFloor && (
                    <button
                      type="button"
                      onClick={() => onHuntBountyFloor(b.floorNumber)}
                      className="rpg-btn-iron"
                      style={{
                        marginTop: 'auto',
                        padding: '5px 8px',
                        fontSize: '10px',
                        fontWeight: 700,
                        color: '#f0d794',
                        display: 'inline-flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        gap: '5px',
                      }}
                    >
                      <SwordIcon size={10} color="#d4a857" />
                      STAGE FLOOR -{b.floorNumber} →
                    </button>
                  )}
                </div>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
