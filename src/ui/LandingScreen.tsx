import { useEffect, useState } from 'react';
import { getDailyGauntletSpec } from '../data/gauntlet';
import { VOCATIONS } from '../data/vocations';
import { fetchSanctuaryPulse, type SanctuaryPulseSummary } from '../sanctuary/bountyService';
import {
  decodeRecoveryRune,
  getActiveCharacter,
  hasActiveGauntletCrown,
  saveDepot,
  type DepotState,
} from '../storage/persistence';
import { BaroqueCorners } from './BaroqueFrame';
import { CrownIcon, ShieldIcon, StarIcon, SwordIcon } from './PixelIcons';

interface LandingScreenProps {
  depot: DepotState;
  onEnterTemple: () => void;
  onOpenCharacters: () => void;
  onQuickDescend: () => void;
  onOpenDailyGauntlet: () => void;
  onRestoreDepot?: (next: DepotState) => void;
}

export function LandingScreen({
  depot,
  onEnterTemple,
  onOpenCharacters,
  onQuickDescend,
  onOpenDailyGauntlet,
  onRestoreDepot,
}: LandingScreenProps) {
  const activeChar = getActiveCharacter(depot);
  const dailySpec = getDailyGauntletSpec();
  const dailyVoc = VOCATIONS[dailySpec.vocationId];
  const officialAvailable = depot.dailyGauntlet.lastOfficialDate !== dailySpec.dateKey;
  const hasCrown = hasActiveGauntletCrown(depot);
  const [pulse, setPulse] = useState<SanctuaryPulseSummary | null>(null);
  const [showRestore, setShowRestore] = useState(false);
  const [runeInput, setRuneInput] = useState('');
  const [runeFeedback, setRuneFeedback] = useState('');

  useEffect(() => {
    let cancelled = false;
    void fetchSanctuaryPulse().then((p) => {
      if (!cancelled && p) setPulse(p);
    });
    return () => {
      cancelled = true;
    };
  }, []);

  const bestRun = depot.runHistory.reduce<{ level: number; kills: number } | null>((best, r) => {
    if (!best || r.level > best.level || (r.level === best.level && r.kills > best.kills)) {
      return { level: r.level, kills: r.kills };
    }
    return best;
  }, null);

  return (
    <div
      className="rpg-landing-shell"
      style={{
        position: 'relative',
        width: '100vw',
        height: '100dvh',
        overflowX: 'hidden',
        overflowY: 'auto',
        backgroundColor: '#070606',
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        justifyContent: 'space-between',
        padding:
          'max(18px, env(safe-area-inset-top)) max(16px, env(safe-area-inset-right)) max(18px, env(safe-area-inset-bottom)) max(16px, env(safe-area-inset-left))',
        gap: '14px',
      }}
    >
      {/* Full-bleed Dark-Medieval Catacombs Gatehouse Key Art Backdrop */}
      <div
        style={{
          position: 'absolute',
          inset: 0,
          backgroundImage: 'url(/assets/landing_bg.jpg)',
          backgroundSize: 'cover',
          backgroundPosition: 'center',
          filter: 'brightness(0.66) contrast(1.06)',
          zIndex: 0,
        }}
      />
      <div
        style={{
          position: 'absolute',
          inset: 0,
          background:
            'radial-gradient(ellipse at 50% 42%, rgba(12,9,7,0.18) 0%, rgba(9,7,6,0.74) 68%, rgba(6,5,5,0.96) 100%)',
          zIndex: 1,
        }}
      />

      {/* TOP: Subtle Expedition Strip + Live Sanctuary Pulse */}
      <div style={{ position: 'relative', zIndex: 2, display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '6px' }}>
        <div
          className="rpg-frame"
          style={{
            padding: '7px 16px',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            flexWrap: 'wrap',
            gap: '6px 14px',
            maxWidth: 'calc(100vw - 24px)',
            fontSize: '10.5px',
            letterSpacing: '0.6px',
            backgroundColor: 'rgba(13, 11, 9, 0.92)',
          }}
        >
          <span style={{ color: '#b8aa92' }}>
            HERO:{' '}
            <strong style={{ color: '#ebe1cd' }}>
              {activeChar
                ? `${activeChar.name} (Lv.${activeChar.level} ${activeChar.vocationId.toUpperCase()})`
                : 'NEW ADVENTURER'}
            </strong>
          </span>
          <span style={{ color: '#7a5d32', fontSize: '8px' }}>◆</span>
          <span style={{ color: '#b8aa92' }}>
            DEPOT GOLD: <strong style={{ color: 'var(--ui-gold-bright)' }}>{depot.gold.toLocaleString()} gp</strong>
          </span>
          <span style={{ color: '#7a5d32', fontSize: '8px' }}>◆</span>
          <span style={{ color: '#b8aa92' }}>
            STASH: <strong style={{ color: '#ebe1cd' }}>{depot.stash.reduce((a, s) => a + s.count, 0)}</strong>
          </span>
          {bestRun && (
            <>
              <span style={{ color: '#7a5d32', fontSize: '8px' }}>◆</span>
              <span style={{ color: '#b8aa92' }}>
                BEST RUN: <strong style={{ color: '#72b586' }}>LV.{bestRun.level} ({bestRun.kills} KILLS)</strong>
              </span>
            </>
          )}
        </div>

        {/* Live Sanctuary Server Pulse Chip (Online Delvers, #1 Gauntlet Leader, Latest Fallen) */}
        {pulse && (
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              flexWrap: 'wrap',
              gap: '8px 14px',
              padding: '4px 12px',
              background: 'rgba(12, 10, 8, 0.84)',
              border: '1px solid rgba(158, 120, 64, 0.38)',
              fontSize: '10px',
              color: '#c4bcd0',
            }}
          >
            <span style={{ color: '#72b586', fontWeight: 700 }}>
              ● LIVE SANCTUARY • {pulse.online} ONLINE ({pulse.registeredHeroes} HEROES)
            </span>
            {pulse.topGauntlet && (
              <span>
                #1 GAUNTLET: <strong style={{ color: '#facc15' }}>{pulse.topGauntlet.heroName}</strong> ({pulse.topGauntlet.score.toLocaleString()} pts)
              </span>
            )}
            {pulse.latestGrave && (
              <span style={{ color: '#fca5a5' }}>
                FALLEN: {pulse.latestGrave.heroName} (Lv.{pulse.latestGrave.level}, F-{pulse.latestGrave.floorNumber})
              </span>
            )}
          </div>
        )}
      </div>

      {/* CENTER: Iconic Burnished-Brass Crest Title + Strict 1-Primary / 1-Secondary CTA Hierarchy */}
      <div
        style={{
          position: 'relative',
          zIndex: 2,
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'center',
          textAlign: 'center',
          maxWidth: '760px',
        }}
      >
        <div
          style={{
            fontFamily: 'var(--font-title)',
            fontSize: '11px',
            fontWeight: 700,
            letterSpacing: '4.5px',
            color: '#d4a857',
            textShadow: '0 2px 6px #060505',
            marginBottom: '6px',
          }}
        >
          HARDCORE EXTRACTION SURVIVOR
        </div>

        <h1
          className="rpg-landing-title"
          style={{
            fontFamily: 'var(--font-title)',
            fontSize: 'clamp(32px, 5.8vw, 66px)',
            fontWeight: 800,
            letterSpacing: '4px',
            margin: 0,
            lineHeight: 1.04,
            background: 'linear-gradient(180deg, #f7ebd0 0%, #d4a857 52%, #875e25 100%)',
            WebkitBackgroundClip: 'text',
            WebkitTextFillColor: 'transparent',
            filter: 'drop-shadow(0 4px 0 #070606) drop-shadow(0 12px 26px rgba(0,0,0,0.94))',
          }}
        >
          SURVIVOR HARDCORE
        </h1>

        <div
          className="rpg-landing-divider"
          style={{
            width: '340px',
            maxWidth: '75vw',
            height: '2px',
            margin: '12px 0 14px',
            background: 'linear-gradient(90deg, transparent, #7d5b28 22%, #e6c16c 50%, #7d5b28 78%, transparent)',
          }}
        />

        <p
          className="rpg-landing-subtitle"
          style={{
            fontFamily: 'var(--font-lore)',
            fontSize: '20px',
            fontWeight: 500,
            color: '#e8dec9',
            textShadow: '0 2px 6px #000',
            margin: '0 0 20px',
            padding: '9px 22px',
            maxWidth: '640px',
            lineHeight: 1.28,
            background:
              'linear-gradient(90deg, transparent 0%, rgba(12, 10, 8, 0.82) 18%, rgba(12, 10, 8, 0.82) 82%, transparent 100%)',
            borderTop: '1px solid rgba(158, 120, 64, 0.25)',
            borderBottom: '1px solid rgba(158, 120, 64, 0.25)',
          }}
        >
          Descend into cursed catacombs, outmaneuver relentless monster swarms, defeat brutal Raid
          Bosses, and extract your relics alive — or leave your grave behind.
        </p>

        {/* PRIMARY CTA (Single Unambiguous Focus!) */}
        <button
          type="button"
          onClick={activeChar ? onEnterTemple : onQuickDescend}
          className="rpg-btn-crimson rpg-cta"
          style={{
            padding: '15px 38px',
            fontFamily: 'var(--font-title)',
            fontSize: '15px',
            fontWeight: 700,
            letterSpacing: '1.8px',
            display: 'inline-flex',
            alignItems: 'center',
            gap: '10px',
            boxShadow: '0 0 28px rgba(176, 40, 32, 0.42), 0 8px 22px rgba(0,0,0,0.85)',
          }}
        >
          <SwordIcon size={16} color="#f0d794" />
          {activeChar ? 'ENTER ASHGATE TEMPLE' : 'PLAY LV.1 TRIAL NOW →'}
        </button>

        {/* SECONDARY UTILITY ROW (Clean Subordinate Weight) */}
        <div
          style={{
            display: 'flex',
            gap: '10px',
            flexWrap: 'wrap',
            justifyContent: 'center',
            marginTop: '11px',
          }}
        >
          {activeChar ? (
            <>
              <button
                type="button"
                onClick={onQuickDescend}
                className="rpg-btn-iron rpg-cta"
                style={{
                  padding: '9px 18px',
                  color: '#ebe1cd',
                  fontFamily: 'var(--font-title)',
                  fontSize: '11px',
                  fontWeight: 700,
                  letterSpacing: '1px',
                }}
              >
                QUICK DESCEND ({activeChar.name.toUpperCase()}) →
              </button>
              <button
                type="button"
                onClick={onOpenCharacters}
                className="rpg-btn-iron rpg-cta"
                style={{
                  padding: '9px 16px',
                  color: '#e6c16c',
                  fontFamily: 'var(--font-title)',
                  fontSize: '11px',
                  fontWeight: 700,
                  letterSpacing: '1px',
                }}
              >
                HEROES ({depot.characters.length})
              </button>
            </>
          ) : (
            <>
              <button
                type="button"
                onClick={onEnterTemple}
                className="rpg-btn-iron rpg-cta"
                style={{
                  padding: '9px 18px',
                  color: '#e6c16c',
                  fontFamily: 'var(--font-title)',
                  fontSize: '11px',
                  fontWeight: 700,
                  letterSpacing: '1px',
                }}
              >
                CREATE NAMED HERO
              </button>
              {onRestoreDepot && (
                <button
                  type="button"
                  onClick={() => {
                    setRuneFeedback('');
                    setRuneInput('');
                    setShowRestore(true);
                  }}
                  className="rpg-btn-iron rpg-cta"
                  style={{
                    padding: '9px 16px',
                    color: '#c4bcd0',
                    fontFamily: 'var(--font-title)',
                    fontSize: '11px',
                    fontWeight: 700,
                    letterSpacing: '1px',
                  }}
                >
                  RESTORE RECOVERY RUNE
                </button>
              )}
            </>
          )}
        </div>

        {/* Daily Seeded Sunken Gauntlet Compact Stamp */}
        <button
          type="button"
          onClick={onOpenDailyGauntlet}
          className="rpg-gold-frame rpg-cta"
          style={{
            marginTop: '14px',
            padding: '8px 18px',
            background:
              'linear-gradient(90deg, rgba(66,42,16,0.82) 0%, rgba(19,15,12,0.95) 50%, rgba(66,42,16,0.82) 100%)',
            color: '#f0d794',
            cursor: 'pointer',
            display: 'inline-flex',
            alignItems: 'center',
            gap: '9px',
            flexWrap: 'wrap',
            justifyContent: 'center',
          }}
        >
          <span
            style={{
              fontFamily: 'var(--font-title)',
              fontSize: '11.5px',
              fontWeight: 700,
              letterSpacing: '1.2px',
              color: '#e6c16c',
              display: 'inline-flex',
              alignItems: 'center',
              gap: '6px',
            }}
          >
            {hasCrown ? <CrownIcon size={13} color="#e6c16c" /> : <StarIcon size={11} color="#e6c16c" />} DAILY SUNKEN GAUNTLET
          </span>
          <span style={{ fontSize: '11.5px', color: '#d4c6ae' }}>
            {dailySpec.title} • <strong style={{ color: '#ebe1cd' }}>Lv.{dailySpec.startingLevel} {dailyVoc.name}</strong>
          </span>
          <span
            className="rpg-tag-iron"
            style={{
              borderColor: officialAvailable ? '#5b9a72' : '#5885b3',
              color: officialAvailable ? '#9ed4ae' : '#9cc2e3',
            }}
          >
            {officialAvailable ? 'OFFICIAL READY' : `PRACTICE • ${depot.dailyGauntlet.officialScore.toLocaleString()} PTS`}
          </span>
        </button>
      </div>

      {/* BOTTOM: 3 Plain-English Hardcore Survival Pillars */}
      <div
        className="rpg-landing-pillars"
        style={{
          position: 'relative',
          zIndex: 2,
          display: 'grid',
          gridTemplateColumns: 'repeat(3, 1fr)',
          gap: '12px',
          maxWidth: '960px',
          width: '100%',
        }}
      >
        {[
          {
            title: 'TACTICAL SURVIVAL COMBAT',
            body: 'Monsters physically block your escape and punish reckless positioning. Kite bosses, raise barriers, and manage every potion.',
            accent: '#c84b3e',
            variant: 'blood' as const,
            icon: <ShieldIcon size={12} color="#c84b3e" />,
          },
          {
            title: 'FOUR DISTINCT ORDERS',
            body: 'Survive your novice trial to Level 8, then swear your permanent Oath as a Knight, Sorcerer, Paladin, or Druid.',
            accent: '#d4a857',
            variant: 'brass' as const,
            icon: <StarIcon size={12} color="#d4a857" />,
          },
          {
            title: 'TRUE EXTRACTION STAKES',
            body: 'Extract past the Raid Boss to bank rare relics in Ashgate Depot and imbue your steel—or risk losing carried gear on death.',
            accent: '#5b9a72',
            variant: 'brass' as const,
            icon: <CrownIcon size={12} color="#72b586" />,
          },
        ].map((card) => (
          <div
            key={card.title}
            className="rpg-iron-panel"
            style={{
              position: 'relative',
              padding: '13px 16px',
              backgroundColor: 'rgba(13, 11, 10, 0.92)',
              borderTopColor: card.accent,
              borderTopWidth: '2px',
            }}
          >
            <BaroqueCorners size={10} variant={card.variant} />
            <div
              style={{
                fontFamily: 'var(--font-title)',
                fontSize: '12px',
                fontWeight: 700,
                color: card.accent,
                marginBottom: '6px',
                letterSpacing: '1.1px',
                display: 'inline-flex',
                alignItems: 'center',
                gap: '6px',
              }}
            >
              {card.icon}
              <span>{card.title}</span>
            </div>
            <div
              style={{
                fontFamily: 'var(--font-lore)',
                fontSize: '15px',
                color: '#d8cbb4',
                lineHeight: 1.32,
              }}
            >
              {card.body}
            </div>
          </div>
        ))}
      </div>

      {/* Recovery Rune Restore Modal on Landing Screen */}
      {showRestore && onRestoreDepot && (
        <div
          onClick={(e) => {
            if (e.target === e.currentTarget) setShowRestore(false);
          }}
          style={{
            position: 'fixed',
            inset: 0,
            zIndex: 40,
            background: 'rgba(6, 4, 8, 0.78)',
            display: 'grid',
            placeItems: 'center',
            padding: '16px',
          }}
        >
          <div className="rpg-baroque-console" style={{ width: '500px', maxWidth: '94vw', padding: '18px', position: 'relative' }}>
            <BaroqueCorners size={14} />
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '10px' }}>
              <h3 style={{ fontFamily: 'var(--font-title)', fontSize: '17px', color: '#fef08a', margin: 0 }}>
                RESTORE HERO RECOVERY RUNE
              </h3>
              <button type="button" onClick={() => setShowRestore(false)} className="rpg-btn-iron" style={{ padding: '4px 9px', fontSize: '10px' }}>
                ✕
              </button>
            </div>
            <textarea
              value={runeInput}
              onChange={(e) => setRuneInput(e.target.value)}
              rows={4}
              placeholder="Paste your ASHGATE-RUNE-V2:... string here"
              style={{
                width: '100%',
                boxSizing: 'border-box',
                background: '#0c0a09',
                border: '1px solid #7c5e32',
                color: '#f0d794',
                fontFamily: 'monospace',
                fontSize: '11px',
                padding: '8px',
              }}
            />
            {runeFeedback && (
              <div style={{ marginTop: '8px', fontSize: '11.5px', color: '#fca5a5', fontWeight: 600 }}>{runeFeedback}</div>
            )}
            <button
              type="button"
              onClick={() => {
                const res = decodeRecoveryRune(runeInput);
                if (!res.ok) {
                  setRuneFeedback(res.reason);
                  return;
                }
                saveDepot(res.depot);
                onRestoreDepot(res.depot);
                setShowRestore(false);
              }}
              className="rpg-btn-brass"
              style={{ marginTop: '10px', width: '100%', padding: '9px', fontSize: '11px', fontWeight: 700 }}
            >
              VERIFY &amp; RESTORE VAULT →
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
