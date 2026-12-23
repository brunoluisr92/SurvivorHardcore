import { getDailyGauntletSpec } from '../data/gauntlet';
import { VOCATIONS } from '../data/vocations';
import { getActiveCharacter, hasActiveGauntletCrown, type DepotState } from '../storage/persistence';
import { BaroqueCorners } from './BaroqueFrame';
import { CrownIcon, ShieldIcon, StarIcon, SwordIcon } from './PixelIcons';

interface LandingScreenProps {
  depot: DepotState;
  onEnterTemple: () => void;
  onOpenCharacters: () => void;
  onQuickDescend: () => void;
  onOpenDailyGauntlet: () => void;
}

export function LandingScreen({
  depot,
  onEnterTemple,
  onOpenCharacters,
  onQuickDescend,
  onOpenDailyGauntlet,
}: LandingScreenProps) {
  const activeChar = getActiveCharacter(depot);
  const dailySpec = getDailyGauntletSpec();
  const dailyVoc = VOCATIONS[dailySpec.vocationId];
  const officialAvailable = depot.dailyGauntlet.lastOfficialDate !== dailySpec.dateKey;
  const hasCrown = hasActiveGauntletCrown(depot);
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
        backgroundColor: '#09070c',
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        justifyContent: 'space-between',
        padding: 'max(18px, env(safe-area-inset-top)) max(16px, env(safe-area-inset-right)) max(18px, env(safe-area-inset-bottom)) max(16px, env(safe-area-inset-left))',
        gap: '14px',
      }}
    >
      {/* Full-bleed AI Catacombs Key Art Backdrop */}
      <div
        style={{
          position: 'absolute',
          inset: 0,
          backgroundImage: 'url(/assets/landing_bg.jpg)',
          backgroundSize: 'cover',
          backgroundPosition: 'center',
          filter: 'brightness(0.62) contrast(1.08)',
          zIndex: 0,
        }}
      />
      {/* Cinematic Dark Vignette so Title & Buttons pop cleanly */}
      <div
        style={{
          position: 'absolute',
          inset: 0,
          background:
            'radial-gradient(ellipse at 50% 42%, rgba(12,9,16,0.18) 0%, rgba(10,7,14,0.72) 68%, rgba(7,5,10,0.96) 100%)',
          zIndex: 1,
        }}
      />

      {/* TOP: Subtle Expedition & Banked Gold Strip */}
      <div
        className="rpg-frame"
        style={{
          position: 'relative',
          zIndex: 2,
          padding: '7px 14px',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          flexWrap: 'wrap',
          gap: '6px 14px',
          maxWidth: 'calc(100vw - 24px)',
          fontSize: '10px',
          backgroundColor: 'rgba(18, 15, 23, 0.88)',
        }}
      >
        <span style={{ color: '#c4bcd0' }}>
          HERO:{' '}
          <strong style={{ color: '#86efac' }}>
            {activeChar
              ? `${activeChar.name} (Lv.${activeChar.level} ${activeChar.vocationId.toUpperCase()})`
              : 'NEW ADVENTURER'}
          </strong>
        </span>
        <span style={{ color: '#5c5566' }}>|</span>
        <span style={{ color: '#c4bcd0' }}>
          DEPOT GOLD: <strong style={{ color: 'var(--ui-gold-bright)' }}>{depot.gold} gp</strong>
        </span>
        <span style={{ color: '#5c5566' }}>|</span>
        <span style={{ color: '#c4bcd0' }}>
          STASHED ITEMS: <strong style={{ color: '#f8fafc' }}>{depot.stash.reduce((a, s) => a + s.count, 0)}</strong>
        </span>
        {bestRun && (
          <>
            <span style={{ color: '#5c5566' }}>|</span>
            <span style={{ color: '#c4bcd0' }}>
              BEST RUN: <strong style={{ color: '#4ade80' }}>LV.{bestRun.level} ({bestRun.kills} KILLS)</strong>
            </span>
          </>
        )}
      </div>

      {/* CENTER: Iconic Gold-Crest Title + Hero Duo Preview + Primary CTAs */}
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
            fontSize: '10px',
            letterSpacing: '4px',
            color: '#f59e3d',
            textShadow: '2px 2px 0 #09070c',
            marginBottom: '6px',
          }}
        >
          HARDCORE EXTRACTION SURVIVOR
        </div>

        <h1
          className="rpg-landing-title"
          style={{
            fontFamily: 'var(--font-title)',
            fontSize: 'clamp(32px, 5.8vw, 68px)',
            fontWeight: 900,
            letterSpacing: '4px',
            margin: 0,
            lineHeight: 1.04,
            background: 'linear-gradient(180deg, #fff3c4 0%, #f0c75e 48%, #a6731f 100%)',
            WebkitBackgroundClip: 'text',
            WebkitTextFillColor: 'transparent',
            filter: 'drop-shadow(0 5px 0 #09070c) drop-shadow(0 12px 24px rgba(0,0,0,0.9))',
          }}
        >
          SURVIVOR HARDCORE
        </h1>

        <div
          className="rpg-landing-divider"
          style={{
            width: '320px',
            maxWidth: '75vw',
            height: '3px',
            margin: '12px 0 14px',
            background: 'linear-gradient(90deg, transparent, #c89b3c 25%, #fef08a 50%, #c89b3c 75%, transparent)',
          }}
        />

        <p
          className="rpg-landing-subtitle"
          style={{
            fontFamily: 'var(--font-log)',
            fontSize: '20px',
            color: '#f3eef9',
            textShadow: '0 2px 6px #000, 1px 1px 0 #09070c',
            margin: '0 0 22px',
            padding: '8px 18px',
            maxWidth: '660px',
            lineHeight: 1.24,
            background: 'radial-gradient(ellipse at center, rgba(10, 7, 16, 0.78) 0%, rgba(10, 7, 16, 0.45) 75%, transparent 100%)',
            borderRadius: '6px',
          }}
        >
          Body-blocking swarms, 2-target shield breaks, and Dragon fire waves. Manage your Mana,
          extract rare relics to your Depot, or lose everything.
        </p>

        {/* Primary Action Buttons */}
        <div style={{ display: 'flex', gap: '12px', flexWrap: 'wrap', justifyContent: 'center' }}>
          <button
            type="button"
            onClick={onEnterTemple}
            className="rpg-gold-frame rpg-cta"
            style={{
              padding: '15px 32px',
              background: 'linear-gradient(180deg, #a82020 0%, #661010 100%)',
              color: '#fef08a',
              fontFamily: 'var(--font-title)',
              fontSize: '14px',
              fontWeight: 700,
              letterSpacing: '1.6px',
              cursor: 'pointer',
              display: 'inline-flex',
              alignItems: 'center',
              gap: '9px',
              boxShadow: '0 0 28px rgba(201, 42, 42, 0.45), 0 8px 22px rgba(0,0,0,0.9)',
            }}
          >
            <SwordIcon size={16} color="#fef08a" />
            {activeChar ? 'ENTER ASHGATE TEMPLE' : 'CREATE CHARACTER'}
          </button>

          {depot.characters.length > 0 && (
          <button
            type="button"
            onClick={onOpenCharacters}
            className="rpg-frame rpg-cta"
            style={{
              padding: '15px 22px',
              background: 'linear-gradient(180deg, #2d253a 0%, #17121f 100%)',
              color: '#f3d078',
              fontFamily: 'var(--font-title)',
              fontSize: '12px',
              fontWeight: 700,
              letterSpacing: '1.2px',
              cursor: 'pointer',
            }}
          >
            HEROES ({depot.characters.length})
          </button>
          )}

          <button
            type="button"
            onClick={onQuickDescend}
            className="rpg-frame rpg-cta"
            style={{
              padding: '15px 22px',
              background: 'linear-gradient(180deg, #2c2636 0%, #17131e 100%)',
              color: '#e2dce9',
              fontFamily: 'var(--font-title)',
              fontSize: '12px',
              fontWeight: 700,
              letterSpacing: '1px',
              cursor: 'pointer',
            }}
          >
            {activeChar
              ? `QUICK DESCEND (${activeChar.name.toUpperCase()}) →`
              : 'BEGIN LV.1 TRIAL →'}
          </button>
        </div>

        {/* Daily Seeded Sunken Gauntlet Direct Banner CTA */}
        <button
          type="button"
          onClick={onOpenDailyGauntlet}
          className="rpg-gold-frame rpg-cta"
          style={{
            marginTop: '12px',
            padding: '10px 20px',
            background: 'linear-gradient(90deg, rgba(120,53,15,0.78) 0%, rgba(30,20,38,0.94) 50%, rgba(120,53,15,0.78) 100%)',
            color: '#fef08a',
            cursor: 'pointer',
            display: 'inline-flex',
            alignItems: 'center',
            gap: '10px',
            flexWrap: 'wrap',
            justifyContent: 'center',
            boxShadow: '0 6px 20px rgba(0,0,0,0.78)',
          }}
        >
          <span style={{ fontFamily: 'var(--font-title)', fontSize: '12.5px', fontWeight: 700, letterSpacing: '1.2px', color: '#facc15', display: 'inline-flex', alignItems: 'center', gap: '6px' }}>
            {hasCrown ? <CrownIcon size={14} color="#facc15" /> : <StarIcon size={12} color="#facc15" />} DAILY SUNKEN GAUNTLET
          </span>
          <span style={{ fontSize: '11.5px', color: '#e2dce9' }}>
            {dailySpec.title} • <strong style={{ color: dailyVoc.accentColor }}>Lv.{dailySpec.startingLevel} {dailyVoc.name}</strong>
          </span>
          <span
            style={{
              fontSize: '9.5px',
              fontWeight: 700,
              padding: '2px 7px',
              borderRadius: '99px',
              background: officialAvailable ? 'rgba(74,222,128,0.2)' : 'rgba(96,165,250,0.2)',
              border: `1px solid ${officialAvailable ? '#4ade80' : '#60a5fa'}`,
              color: officialAvailable ? '#86efac' : '#93c5fd',
            }}
          >
            {officialAvailable ? 'OFFICIAL ATTEMPT READY' : `PRACTICE • ${depot.dailyGauntlet.officialScore.toLocaleString()} PTS`}
          </span>
        </button>
      </div>

      {/* BOTTOM: 3 Hardcore Pillars Strip */}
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
            title: '2-TARGET SHIELD BREAK',
            body: 'Get boxed in by 3+ monsters and your shield shatters. Carve escape lanes with Arcane Walls.',
            accent: '#ef4444',
            icon: <ShieldIcon size={12} color="#ef4444" />,
          },
          {
            title: 'FOUR DISTINCT VOCATIONS',
            body: 'Master Knight cleaves, Paladin spears, Sorcerer storms, or Druid Frost & Briar Walls.',
            accent: '#60a5fa',
            icon: <SwordIcon size={12} color="#60a5fa" />,
          },
          {
            title: 'HARDCORE EXTRACTION STAKES',
            body: 'Slay Raid Bosses across 4 Floors and extract relics to your Depot—or die without an Amulet of Loss.',
            accent: '#f0c75e',
            icon: <StarIcon size={12} color="#f0c75e" />,
          },
        ].map((card) => (
          <div
            key={card.title}
            className="rpg-iron-panel"
            style={{
              position: 'relative',
              padding: '10px 14px',
              backgroundColor: 'rgba(16, 13, 22, 0.9)',
            }}
          >
            <BaroqueCorners size={7} color={card.accent} />
            <div style={{ fontSize: '10px', color: card.accent, marginBottom: '4px', display: 'flex', alignItems: 'center', gap: '6px' }}>
              {card.icon}
              <span>{card.title}</span>
            </div>
            <div style={{ fontFamily: 'var(--font-log)', fontSize: '15px', color: '#c4bcd0', lineHeight: 1.15 }}>
              {card.body}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
