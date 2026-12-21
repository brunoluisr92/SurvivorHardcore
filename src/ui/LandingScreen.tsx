import type { DepotState } from '../storage/persistence';
import { SwordIcon } from './PixelIcons';

interface LandingScreenProps {
  depot: DepotState;
  onEnterTemple: () => void;
  onQuickDescend: () => void;
}

export function LandingScreen({ depot, onEnterTemple, onQuickDescend }: LandingScreenProps) {
  const bestRun = depot.runHistory.reduce<{ level: number; kills: number } | null>((best, r) => {
    if (!best || r.level > best.level || (r.level === best.level && r.kills > best.kills)) {
      return { level: r.level, kills: r.kills };
    }
    return best;
  }, null);

  return (
    <div
      style={{
        position: 'relative',
        width: '100vw',
        height: '100vh',
        overflow: 'hidden',
        backgroundColor: '#09070c',
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        justifyContent: 'space-between',
        padding: '34px 24px 28px',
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
          padding: '7px 16px',
          display: 'flex',
          alignItems: 'center',
          gap: '22px',
          fontSize: '10px',
          backgroundColor: 'rgba(18, 15, 23, 0.88)',
        }}
      >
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
          style={{
            fontFamily: 'var(--font-title)',
            fontSize: 'clamp(42px, 6vw, 68px)',
            fontWeight: 900,
            letterSpacing: '4px',
            margin: 0,
            lineHeight: 1.05,
            background: 'linear-gradient(180deg, #fff3c4 0%, #f0c75e 48%, #a6731f 100%)',
            WebkitBackgroundClip: 'text',
            WebkitTextFillColor: 'transparent',
            filter: 'drop-shadow(0 5px 0 #09070c) drop-shadow(0 12px 24px rgba(0,0,0,0.9))',
          }}
        >
          SURVIVOR HARDCORE
        </h1>

        <div
          style={{
            width: '320px',
            height: '3px',
            margin: '14px 0 16px',
            background: 'linear-gradient(90deg, transparent, #c89b3c 25%, #fef08a 50%, #c89b3c 75%, transparent)',
          }}
        />

        <p
          style={{
            fontFamily: 'var(--font-log)',
            fontSize: '21px',
            color: '#ebe4f2',
            textShadow: '1px 2px 4px #000',
            margin: '0 0 26px',
            maxWidth: '640px',
            lineHeight: 1.25,
          }}
        >
          Body-blocking swarms, 2-target shield breaks, and Dragon fire waves. Manage your Mana,
          extract rare relics to your Depot, or lose everything.
        </p>

        {/* Primary Action Buttons */}
        <div style={{ display: 'flex', gap: '14px', flexWrap: 'wrap', justifyContent: 'center' }}>
          <button
            type="button"
            onClick={onEnterTemple}
            className="rpg-gold-frame rpg-cta"
            style={{
              padding: '15px 34px',
              background: 'linear-gradient(180deg, #a82020 0%, #661010 100%)',
              color: '#fef08a',
              fontSize: '14px',
              letterSpacing: '1.5px',
              cursor: 'pointer',
              display: 'inline-flex',
              alignItems: 'center',
              gap: '9px',
              boxShadow: '0 0 24px rgba(201, 42, 42, 0.45), 0 6px 20px rgba(0,0,0,0.9)',
            }}
          >
            <SwordIcon size={16} color="#fef08a" />
            ENTER TEMPLE &amp; DEPOT
          </button>

          <button
            type="button"
            onClick={onQuickDescend}
            className="rpg-frame rpg-cta"
            style={{
              padding: '15px 24px',
              background: 'linear-gradient(180deg, #2c2636 0%, #17131e 100%)',
              color: '#e2dce9',
              fontSize: '12px',
              letterSpacing: '1px',
              cursor: 'pointer',
            }}
          >
            QUICK DESCEND ({depot.lastVocation.toUpperCase()}) →
          </button>
        </div>
      </div>

      {/* BOTTOM: 3 Hardcore Pillars Strip */}
      <div
        style={{
          position: 'relative',
          zIndex: 2,
          display: 'grid',
          gridTemplateColumns: 'repeat(3, 1fr)',
          gap: '12px',
          maxWidth: '940px',
          width: '100%',
        }}
      >
        {[
          {
            title: '2-TARGET SHIELD BREAK',
            body: 'Get boxed in by 3+ monsters and your shield shatters. Carve escape lanes with Arcane Walls.',
            accent: '#ef4444',
          },
          {
            title: 'FOUR DISTINCT VOCATIONS',
            body: 'Master Knight cleaves, Paladin spears, Sorcerer storms, or Druid Frost & Briar Walls.',
            accent: '#60a5fa',
          },
          {
            title: 'HARDCORE EXTRACTION STAKES',
            body: 'Slay Cinderlord and extract relics to your Depot—or die without an Amulet of Loss and lose it all.',
            accent: '#f0c75e',
          },
        ].map((card) => (
          <div
            key={card.title}
            className="rpg-frame"
            style={{
              padding: '10px 14px',
              backgroundColor: 'rgba(18, 15, 23, 0.88)',
            }}
          >
            <div style={{ fontSize: '10px', color: card.accent, marginBottom: '4px' }}>
              {card.title}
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
