import { useEffect, useState } from 'react';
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
import { VOCATIONS } from '../data/vocations';
import { fetchDailyGauntletLeaderboard } from '../sanctuary/gauntletService';
import { hasActiveGauntletCrown, type DepotState } from '../storage/persistence';
import { CrownIcon } from './PixelIcons';
import { getItemIconUrl } from './spellIcons';

export function GauntletDrawer({
  depot,
  heroName,
  onStartGauntlet,
}: {
  depot: DepotState;
  heroName: string;
  onStartGauntlet: (isOfficial: boolean, onlineEntries: GauntletLeaderboardEntry[]) => void;
}) {
  const spec = getDailyGauntletSpec();
  const floorDef = getFloorDef(spec.floorNumber);
  const vocDef = VOCATIONS[spec.vocationId];
  const [countdown, setCountdown] = useState(() => formatUtcCountdown(getMsUntilNextUtcReset()));
  const [entries, setEntries] = useState<GauntletLeaderboardEntry[]>([]);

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
    return () => {
      cancelled = true;
    };
  }, [spec.dateKey]);

  const dg = depot.dailyGauntlet;
  const officialUsedToday = dg.lastOfficialDate === spec.dateKey;
  const crownActive = hasActiveGauntletCrown(depot);

  // Build visible Top-8 Leaderboard blending live server entries, local official score & Rival Pace-Setters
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

  // Always show deterministic Rival Pace-Setter Ghost benchmarks so solo players have clear targets!
  boardRows.push(
    { id: 'rival_gold', name: 'Gold Champion (Ghost)', score: 4820, tier: 'gold', tag: 'Gold Benchmark' },
    { id: 'rival_bronze', name: 'Bronze Echo (Ghost)', score: 1480, tier: 'bronze', tag: 'Bronze Benchmark' },
  );
  boardRows.sort((a, b) => b.score - a.score);

  const kitItems = [
    ...Object.values(spec.presetEquipment).filter((id): id is string => Boolean(id)),
    ...spec.presetBackpack.map((s) => s.itemId),
  ];

  return (
    <div className="rpg-iron-panel" style={{ padding: '14px', display: 'flex', flexDirection: 'column', gap: '12px' }}>
      {/* Chronicle Warden Vael Portrait + Streak & Crown Strip */}
      <div
        className="rpg-well"
        style={{
          padding: '10px 14px',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: '12px',
          flexWrap: 'wrap',
          borderColor: 'rgba(184, 139, 61, 0.52)',
          background:
            'linear-gradient(90deg, rgba(66,46,20,0.34) 0%, rgba(15,12,10,0.96) 55%, rgba(44,30,14,0.36) 100%)',
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: '10px', flex: '1 1 280px' }}>
          <div
            className="rpg-slot"
            style={{
              width: '52px',
              height: '52px',
              display: 'grid',
              placeItems: 'center',
              borderColor: '#c89b3c',
              flexShrink: 0,
            }}
          >
            <img
              src="/assets/sprites/gauntlet_chronicler.png"
              alt="Warden Vael"
              style={{ width: '44px', height: '44px', objectFit: 'contain' }}
            />
          </div>
          <div>
            <div style={{ fontFamily: 'var(--font-title)', fontSize: '11.5px', fontWeight: 700, letterSpacing: '0.8px', color: '#d4a857' }}>
              CHRONICLE WARDEN VAEL
            </div>
            <div style={{ fontFamily: 'var(--font-lore)', fontSize: '14.5px', color: '#d4c6ae', lineHeight: 1.2 }}>
              "One daily seed, one mirrored kit, and the haunted ghosts of those who fell before you. Touch the obelisk to enter."
            </div>
          </div>
        </div>

        <div style={{ display: 'flex', gap: '8px', alignItems: 'center', flexWrap: 'wrap' }}>
          <div className="rpg-slot" style={{ padding: '5px 10px', textAlign: 'center' }}>
            <div style={{ fontSize: '8.5px', color: '#8f806c' }}>STREAK</div>
            <div style={{ fontFamily: 'var(--font-title)', fontSize: '15px', color: '#e6c16c' }}>
              {dg.streak}d
            </div>
          </div>
          {crownActive && (
            <div
              className="rpg-tag-iron"
              style={{
                padding: '6px 10px',
                fontSize: '10px',
                fontWeight: 700,
                color: '#f0d794',
                borderColor: '#d4a857',
                background: 'linear-gradient(180deg, rgba(118,84,28,0.45) 0%, rgba(36,24,10,0.85) 100%)',
              }}
              title="24-hour Golden Gauntlet Champion Crown Aura active in Ashgate Temple!"
            >
              <CrownIcon size={12} color="#e6c16c" /> CHAMPION CROWN ACTIVE
            </div>
          )}
        </div>
      </div>

      {/* Top Hero Header: Featured Vocation + Seed + UTC Reset Countdown */}
      <div
        className="rpg-well"
        style={{
          padding: '12px 14px',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: '14px',
          flexWrap: 'wrap',
          borderColor: '#9e7840',
          background:
            'radial-gradient(ellipse at 12% 50%, rgba(212, 168, 87, 0.14) 0%, rgba(14, 11, 9, 0.97) 65%)',
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
          <div
            className="rpg-slot"
            style={{
              width: '62px',
              height: '62px',
              display: 'grid',
              placeItems: 'center',
              borderColor: vocDef.accentColor,
              flexShrink: 0,
            }}
          >
            <img
              src={`/assets/sprites/${spec.vocationId}.png`}
              alt={vocDef.name}
              style={{ width: '54px', height: '54px', objectFit: 'contain' }}
            />
          </div>
          <div>
            <div style={{ fontSize: '10px', fontWeight: 700, letterSpacing: '1.8px', color: '#facc15' }}>
              ✦ {spec.dateKey} • SEED {spec.seedCode} • RESETS IN {countdown}
            </div>
            <div style={{ fontFamily: 'var(--font-title)', fontSize: '20px', color: '#fff6d6', marginTop: '2px' }}>
              {spec.title.toUpperCase()}
            </div>
            <div style={{ fontSize: '12px', color: '#dcd5e6', marginTop: '2px' }}>
              Featured Order: <strong style={{ color: vocDef.accentColor }}>Lv.{spec.startingLevel} {vocDef.name}</strong> •
              Starts <strong style={{ color: '#fef08a' }}>Floor -{spec.floorNumber}: {floorDef.name}</strong> •{' '}
              <span style={{ color: '#86efac' }}>Zero Vault Risk</span>
            </div>
          </div>
        </div>

        <div
          className="rpg-slot"
          style={{ width: '54px', height: '54px', display: 'grid', placeItems: 'center', borderColor: '#9e7840', flexShrink: 0 }}
          title="Sunken Gauntlet Trial Obelisk"
        >
          <img
            src="/assets/sprites/gauntlet_obelisk.png"
            alt="Gauntlet Obelisk"
            style={{ width: '44px', height: '48px', objectFit: 'contain' }}
          />
        </div>
      </div>

      {/* 2-Column Body: Preset Kit + Fixed Seals + Bounties (Left) | Live Daily Leaderboard (Right) */}
      <div className="rpg-grid-2col-split">
        <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
          {/* Fixed Daily Seals */}
          <div className="rpg-well" style={{ padding: '10px 12px', borderColor: 'rgba(239, 68, 68, 0.45)' }}>
            <div style={{ fontSize: '10px', fontWeight: 700, color: '#fca5a5', letterSpacing: '1px', marginBottom: '6px' }}>
              FIXED DAILY ABYSSAL SEALS ({spec.activeSeals.length})
            </div>
            <div style={{ display: 'flex', flexDirection: 'column', gap: '5px' }}>
              {spec.activeSeals.map((sid) => {
                const seal = ABYSSAL_SEALS[sid];
                return (
                  <div key={sid} style={{ fontSize: '11.5px', color: '#e2dce9', lineHeight: 1.25 }}>
                    <strong style={{ color: seal.accentColor }}>✦ {seal.name}:</strong> {seal.penalty}{' '}
                    <span style={{ color: '#86efac' }}>({seal.twist})</span>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Balanced Mirror-Match Preset Kit */}
          <div className="rpg-well" style={{ padding: '10px 12px' }}>
            <div style={{ fontSize: '10px', fontWeight: 700, color: '#f3d078', letterSpacing: '1px', marginBottom: '6px' }}>
              FAIR MIRROR-MATCH PRESET KIT (LV.{spec.startingLevel})
            </div>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: '6px' }}>
              {kitItems.map((itemId, idx) => {
                const def = getItemDef(itemId);
                if (!def) return null;
                const stackCount = spec.presetBackpack.find((s) => s.itemId === itemId)?.count;
                return (
                  <div
                    key={`${itemId}_${idx}`}
                    className="rpg-slot"
                    title={`${def.name}: ${def.description}`}
                    style={{
                      width: '40px',
                      height: '40px',
                      position: 'relative',
                      display: 'grid',
                      placeItems: 'center',
                      borderColor: def.colorHex,
                    }}
                  >
                    <img
                      src={getItemIconUrl(itemId)}
                      alt={def.name}
                      style={{ width: '32px', height: '32px', objectFit: 'contain' }}
                    />
                    {stackCount && stackCount > 1 && (
                      <span style={{ position: 'absolute', bottom: '1px', right: '3px', fontSize: '9.5px', fontWeight: 700, color: '#fef08a', textShadow: '1px 1px 0 #000' }}>
                        {stackCount}
                      </span>
                    )}
                  </div>
                );
              })}
            </div>
          </div>

          {/* Bronze / Silver / Gold Daily Vault Gold Bounty Tiers */}
          <div className="rpg-well" style={{ padding: '10px 12px' }}>
            <div style={{ fontSize: '10px', fontWeight: 700, color: '#86efac', letterSpacing: '1px', marginBottom: '6px' }}>
              1×/DAY VAULT BOUNTY TIERS (GOLD TIER = 24H CROWN AURA)
            </div>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: '6px' }}>
              {GAUNTLET_TIERS.map((t) => {
                const achieved =
                  officialUsedToday &&
                  ((dg.claimedTier === 'gold') ||
                    (dg.claimedTier === 'silver' && t.id !== 'gold') ||
                    (dg.claimedTier === 'bronze' && t.id === 'bronze'));
                return (
                  <div
                    key={t.id}
                    className="rpg-slot"
                    style={{
                      padding: '7px 6px',
                      textAlign: 'center',
                      borderColor: achieved ? '#4ade80' : t.color,
                      background: achieved ? 'rgba(22, 101, 52, 0.28)' : undefined,
                    }}
                  >
                    <div style={{ fontSize: '10px', fontWeight: 700, color: achieved ? '#4ade80' : t.color }}>
                      {achieved ? '✓ ' : ''}{t.label}
                    </div>
                    <div style={{ fontSize: '11px', color: '#fff', fontWeight: 700 }}>{t.minScore}+ pts</div>
                    <div style={{ fontSize: '10px', color: '#f0c75e' }}>+{t.goldBounty} gp</div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>

        {/* Right Column: Live Daily Leaderboard & Haunted Ghosts */}
        <div className="rpg-well" style={{ padding: '10px 12px', display: 'flex', flexDirection: 'column', gap: '6px' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <span style={{ fontSize: '10px', fontWeight: 700, color: '#fef08a', letterSpacing: '1px' }}>
              DAILY LEADERBOARD &amp; GHOSTS
            </span>
            <span style={{ fontSize: '9.5px', color: '#7dd3fc' }}>Up to 3 Ghosts Active</span>
          </div>
          <div style={{ display: 'flex', flexDirection: 'column', gap: '4px', maxHeight: '220px', overflowY: 'auto' }}>
            {boardRows.slice(0, 8).map((row, idx) => (
              <div
                key={row.id}
                style={{
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  padding: '5px 8px',
                  background: row.isSelf ? 'rgba(158, 120, 64, 0.2)' : 'rgba(13, 11, 9, 0.9)',
                  border: `1px solid ${row.isSelf ? '#d4a857' : 'rgba(92, 79, 65, 0.42)'}`,
                  fontSize: '11px',
                }}
              >
                <div style={{ display: 'flex', alignItems: 'center', gap: '7px', minWidth: 0 }}>
                  <span style={{ color: idx === 0 ? '#facc15' : '#9c92aa', fontWeight: 700, width: '18px' }}>
                    #{idx + 1}
                  </span>
                  <div style={{ minWidth: 0 }}>
                    <div style={{ color: row.isSelf ? '#fef08a' : '#e2dce9', fontWeight: 700, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                      {row.name}
                    </div>
                    <div style={{ fontSize: '9.5px', color: '#9c92aa' }}>{row.tag}</div>
                  </div>
                </div>
                <strong style={{ color: row.tier === 'gold' ? '#facc15' : row.tier === 'silver' ? '#e2e8f0' : '#fdba74' }}>
                  {row.score.toLocaleString()}
                </strong>
              </div>
            ))}
          </div>
          <div style={{ fontSize: '10.5px', color: '#9c92aa', marginTop: 'auto', lineHeight: 1.3 }}>
            Translucent Haunted Ghosts of today’s leaders &amp; your own PB flicker through corridors — toggle anytime in ESC Settings.
          </div>
        </div>
      </div>

      {/* Primary Official / Practice Launch CTA */}
      <button
        type="button"
        onClick={() => onStartGauntlet(!officialUsedToday, entries)}
        className={officialUsedToday ? 'rpg-btn-iron rpg-cta' : 'rpg-btn-crimson rpg-cta'}
        style={{
          padding: '13px',
          borderColor: officialUsedToday ? '#5885b3' : '#c99443',
          color: '#f5ebd6',
          fontFamily: 'var(--font-title)',
          fontSize: '13px',
          fontWeight: 700,
          letterSpacing: '1.2px',
        }}
      >
        {officialUsedToday
          ? `ENTER UNSCORED PRACTICE RUN (OFFICIAL SCORE: ${dg.officialScore.toLocaleString()}) →`
          : `ENTER TODAY’S OFFICIAL SUNKEN GAUNTLET (1 LIFE • 0 VAULT RISK) →`}
      </button>
    </div>
  );
}
