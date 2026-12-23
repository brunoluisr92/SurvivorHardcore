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
        backgroundColor: '#070606',
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        justifyContent: 'space-between',
        padding: 'max(18px, env(safe-area-inset-top)) max(16px, env(safe-area-inset-right)) max(18px, env(safe-area-inset-bottom)) max(16px, env(safe-area-inset-left))',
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
      {/* Cinematic Soot-Iron Vignette so Title & Buttons pop cleanly */}
      <div
        style={{
          position: 'absolute',
          inset: 0,
          background:
            'radial-gradient(ellipse at 50% 42%, rgba(12,9,7,0.18) 0%, rgba(9,7,6,0.74) 68%, rgba(6,5,5,0.96) 100%)',
          zIndex: 1,
        }}
      />

      {/* TOP: Subtle Expedition & Banked Gold Strip */}
      <div
        className="rpg-frame"
        style={{
          position: 'relative',
          zIndex: 2,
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
          STASHED ITEMS: <strong style={{ color: '#ebe1cd' }}>{depot.stash.reduce((a, s) => a + s.count, 0)}</strong>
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

      {/* CENTER: Iconic Burnished-Brass Crest Title + Primary CTAs */}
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
            margin: '0 0 22px',
            padding: '9px 22px',
            maxWidth: '660px',
            lineHeight: 1.28,
            background: 'linear-gradient(90deg, transparent 0%, rgba(12, 10, 8, 0.82) 18%, rgba(12, 10, 8, 0.82) 82%, transparent 100%)',
            borderTop: '1px solid rgba(158, 120, 64, 0.25)',
            borderBottom: '1px solid rgba(158, 120, 64, 0.25)',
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
            className="rpg-btn-crimson rpg-cta"
            style={{
              padding: '14px 32px',
              fontFamily: 'var(--font-title)',
              fontSize: '14px',
              fontWeight: 700,
              letterSpacing: '1.8px',
              display: 'inline-flex',
              alignItems: 'center',
              gap: '9px',
            }}
          >
            <SwordIcon size={16} color="#f0d794" />
            {activeChar ? 'ENTER ASHGATE TEMPLE' : 'CREATE CHARACTER'}
          </button>

          {depot.characters.length > 0 && (
          <button
            type="button"
            onClick={onOpenCharacters}
            className="rpg-btn-iron rpg-cta"
            style={{
              padding: '14px 22px',
              color: '#e6c16c',
              fontFamily: 'var(--font-title)',
              fontSize: '12px',
              fontWeight: 700,
              letterSpacing: '1.3px',
            }}
          >
            HEROES ({depot.characters.length})
          </button>
          )}

          <button
            type="button"
            onClick={onQuickDescend}
            className="rpg-btn-iron rpg-cta"
            style={{
              padding: '14px 22px',
              color: '#ebe1cd',
              fontFamily: 'var(--font-title)',
              fontSize: '12px',
              fontWeight: 700,
              letterSpacing: '1.1px',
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
            marginTop: '14px',
            padding: '10px 20px',
            background: 'linear-gradient(90deg, rgba(66,42,16,0.88) 0%, rgba(19,15,12,0.96) 50%, rgba(66,42,16,0.88) 100%)',
            color: '#f0d794',
            cursor: 'pointer',
            display: 'inline-flex',
            alignItems: 'center',
            gap: '10px',
            flexWrap: 'wrap',
            justifyContent: 'center',
          }}
        >
          <span style={{ fontFamily: 'var(--font-title)', fontSize: '12.5px', fontWeight: 700, letterSpacing: '1.3px', color: '#e6c16c', display: 'inline-flex', alignItems: 'center', gap: '6px' }}>
            {hasCrown ? <CrownIcon size={14} color="#e6c16c" /> : <StarIcon size={12} color="#e6c16c" />} DAILY SUNKEN GAUNTLET
          </span>
          <span style={{ fontSize: '12px', color: '#d4c6ae' }}>
            {dailySpec.title} • <strong style={{ color: '#ebe1cd' }}>Lv.{dailySpec.startingLevel} {dailyVoc.name}</strong>
          </span>
          <span
            className="rpg-tag-iron"
            style={{
              borderColor: officialAvailable ? '#5b9a72' : '#5885b3',
              color: officialAvailable ? '#9ed4ae' : '#9cc2e3',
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
            accent: '#c84b3e',
            variant: 'blood' as const,
            icon: <ShieldIcon size={12} color="#c84b3e" />,
          },
          {
            title: 'FOUR DISTINCT VOCATIONS',
            body: 'Master Knight cleaves, Paladin spears, Sorcerer storms, or Druid Frost & Briar Walls.',
            accent: '#7ba7cf',
            variant: 'iron' as const,
            icon: <SwordIcon size={12} color="#7ba7cf" />,
          },
          {
            title: 'HARDCORE EXTRACTION STAKES',
            body: 'Slay Raid Bosses across 4 Floors and extract relics to your Depot—or die without an Amulet of Loss.',
            accent: '#d4a857',
            variant: 'brass' as const,
            icon: <StarIcon size={12} color="#d4a857" />,
          },
        ].map((card) => (
          <div
            key={card.title}
            className="rpg-iron-panel"
            style={{
              position: 'relative',
              padding: '12px 15px',
              backgroundColor: 'rgba(13, 11, 9, 0.94)',
            }}
          >
            <BaroqueCorners size={12} variant={card.variant} color={card.accent} />
            <div style={{ fontFamily: 'var(--font-title)', fontSize: '11.5px', fontWeight: 700, letterSpacing: '0.9px', color: card.accent, marginBottom: '5px', display: 'flex', alignItems: 'center', gap: '6px' }}>
              {card.icon}
              <span>{card.title}</span>
            </div>
            <div style={{ fontFamily: 'var(--font-lore)', fontSize: '15.5px', color: '#c2b49a', lineHeight: 1.24 }}>
              {card.body}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
