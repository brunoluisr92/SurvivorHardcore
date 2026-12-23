import { useEffect, useState } from 'react';
import { getKarmaTier } from '../data/graves';
import { getVocationDef } from '../data/vocations';
import {
  type CharacterProfile,
  type CloakAccentId,
  createNewCharacterProfile,
  type DepotState,
  saveDepot,
} from '../storage/persistence';
import { BaroqueCorners } from './BaroqueFrame';
import { ShieldIcon, StarIcon, SwordIcon } from './PixelIcons';

interface CharacterCreateScreenProps {
  depot: DepotState;
  onUpdateDepot: (next: DepotState) => void;
  onEnterSanctuary: () => void;
  onBackToTitle: () => void;
}

const CLOAK_ACCENTS: Array<{ id: CloakAccentId; label: string; hex: string; desc: string }> = [
  { id: 'crimson', label: 'Ashgate Crimson', hex: '#dc2626', desc: 'Blood-forged vanguard mantle' },
  { id: 'sapphire', label: 'Arcane Sapphire', hex: '#2563eb', desc: 'Starlight scholar weave' },
  { id: 'emerald', label: 'Verdant Moss', hex: '#16a34a', desc: 'Deepwood ranger cloak' },
  { id: 'amber', label: 'Gilded Amber', hex: '#d97706', desc: 'Sunlit temple crest' },
  { id: 'obsidian', label: 'Shadow Obsidian', hex: '#7c3aed', desc: 'Catacombs midnight trim' },
];

const SERVER_HTTP_URL =
  (import.meta as unknown as { env?: Record<string, string> }).env?.VITE_SANCTUARY_HTTP_URL ||
  'http://127.0.0.1:8787';

type NameCheckState = 'idle' | 'checking' | 'available' | 'taken' | 'invalid';

export function CharacterCreateScreen({
  depot,
  onUpdateDepot,
  onEnterSanctuary,
  onBackToTitle,
}: CharacterCreateScreenProps) {
  const [mode, setMode] = useState<'roster' | 'create'>(
    depot.characters.length === 0 ? 'create' : 'roster',
  );
  const [nameInput, setNameInput] = useState('');
  const [cloakAccent, setCloakAccent] = useState<CloakAccentId>('crimson');
  const [armedDeleteId, setArmedDeleteId] = useState<string | null>(null);
  const [nameStatus, setNameStatus] = useState<NameCheckState>('idle');
  const [statusMessage, setStatusMessage] = useState(
    '3–18 letters/numbers. Your unique name lets friends find & add you online.',
  );
  const [submitting, setSubmitting] = useState(false);

  // Live uniqueness check (local roster + Sanctuary WebSocket server when online!)
  useEffect(() => {
    const clean = nameInput.trim();
    if (!clean) {
      setNameStatus('idle');
      setStatusMessage('3–18 letters/numbers. Your unique name lets friends find & add you online.');
      return;
    }
    if (!/^[a-zA-Z][a-zA-Z0-9 _-]{2,17}$/.test(clean)) {
      setNameStatus('invalid');
      setStatusMessage('Start with a letter (3–18 characters, letters/numbers/spaces only).');
      return;
    }
    const takenLocally = depot.characters.some(
      (c) => c.name.toLowerCase() === clean.toLowerCase(),
    );
    if (takenLocally) {
      setNameStatus('taken');
      setStatusMessage('You already have a hero with that name in your roster.');
      return;
    }

    let cancelled = false;
    setNameStatus('checking');
    const timer = window.setTimeout(async () => {
      try {
        const res = await fetch(
          `${SERVER_HTTP_URL}/api/names/check?name=${encodeURIComponent(clean)}`,
        );
        if (cancelled) return;
        if (res.ok) {
          const data = (await res.json()) as { available?: boolean };
          if (data.available) {
            setNameStatus('available');
            setStatusMessage('✓ Unique name available across Ashgate Sanctuary!');
          } else {
            setNameStatus('taken');
            setStatusMessage('✕ That hero name is already claimed online. Choose another.');
          }
        } else {
          setNameStatus('available');
          setStatusMessage('✓ Valid hero name (offline Sanctuary mode).');
        }
      } catch {
        if (!cancelled) {
          setNameStatus('available');
          setStatusMessage('✓ Valid hero name (ready to register when online).');
        }
      }
    }, 240);

    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [nameInput, depot.characters]);

  const handleCreateHero = async (e: React.FormEvent) => {
    e.preventDefault();
    const clean = nameInput.trim();
    if (submitting || nameStatus !== 'available' || !clean) return;
    setSubmitting(true);

    let claimedToken: string | undefined;
    try {
      const res = await fetch(`${SERVER_HTTP_URL}/api/names/claim`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name: clean }),
      });
      if (res.status === 409) {
        setNameStatus('taken');
        setStatusMessage('✕ That hero name was just claimed online. Try another.');
        setSubmitting(false);
        return;
      }
      if (res.ok) {
        const data = (await res.json()) as { token?: string };
        if (typeof data.token === 'string') claimedToken = data.token;
      }
    } catch {
      // Offline mode — proceed cleanly with local creation
    }

    const hero = createNewCharacterProfile(clean, cloakAccent, claimedToken);
    const next: DepotState = {
      ...depot,
      characters: [...depot.characters, hero],
      activeCharacterId: hero.id,
      heroName: hero.name,
      activeTitle: hero.activeTitle,
      lastVocation: hero.vocationId,
    };
    saveDepot(next);
    onUpdateDepot(next);
    setSubmitting(false);
    onEnterSanctuary();
  };

  const handleSelectCharacter = (hero: CharacterProfile) => {
    const next: DepotState = {
      ...depot,
      activeCharacterId: hero.id,
      heroName: hero.name,
      activeTitle: hero.activeTitle,
      lastVocation: hero.vocationId,
    };
    saveDepot(next);
    onUpdateDepot(next);
    onEnterSanctuary();
  };

  const handleDeleteCharacter = (heroId: string) => {
    const remaining = depot.characters.filter((c) => c.id !== heroId);
    const nextActive = remaining[0] ?? null;
    const next: DepotState = {
      ...depot,
      characters: remaining,
      activeCharacterId: nextActive?.id ?? '',
      heroName: nextActive?.name ?? 'Adventurer',
      activeTitle: nextActive?.activeTitle ?? '',
      lastVocation: nextActive?.vocationId ?? 'adventurer',
    };
    saveDepot(next);
    onUpdateDepot(next);
    if (remaining.length === 0) setMode('create');
  };

  const selectedCloak = CLOAK_ACCENTS.find((c) => c.id === cloakAccent) ?? CLOAK_ACCENTS[0]!;

  return (
    <div
      style={{
        position: 'relative',
        width: '100vw',
        minHeight: '100vh',
        overflowY: 'auto',
        backgroundColor: '#09070c',
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        justifyContent: 'center',
        padding: '24px 20px',
      }}
    >
      {/* Bespoke HD-2D Hall of Heroes Backdrop */}
      <div
        style={{
          position: 'fixed',
          inset: 0,
          backgroundImage: 'url(/assets/sanctuary/character_hall_bg.jpg)',
          backgroundSize: 'cover',
          backgroundPosition: 'center',
          filter: 'brightness(0.58) contrast(1.06)',
          zIndex: 0,
        }}
      />
      <div
        style={{
          position: 'fixed',
          inset: 0,
          background:
            'radial-gradient(ellipse at 32% 45%, rgba(212, 164, 66, 0.1) 0%, rgba(10, 7, 13, 0.82) 78%)',
          zIndex: 1,
        }}
      />

      <div
        className="rpg-baroque-console"
        style={{
          position: 'relative',
          zIndex: 2,
          width: '100%',
          maxWidth: '920px',
          padding: '24px 26px',
          display: 'flex',
          flexDirection: 'column',
          gap: '18px',
        }}
      >
        <BaroqueCorners size={12} />

        {/* Header Bar */}
        <div
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            gap: '12px',
            flexWrap: 'wrap',
            borderBottom: '1px solid rgba(200, 155, 60, 0.3)',
            paddingBottom: '14px',
          }}
        >
          <div>
            <div style={{ fontSize: '11px', letterSpacing: '3px', color: '#f0c75e', fontWeight: 700 }}>
              ASHGATE HALL OF HEROES
            </div>
            <h1
              style={{
                fontFamily: 'var(--font-title)',
                fontSize: 'clamp(22px, 3vw, 30px)',
                margin: '4px 0 0',
                color: '#fff6d6',
                letterSpacing: '1.5px',
              }}
            >
              {mode === 'create' ? 'FORGE YOUR NOVICE ADVENTURER' : 'SELECT YOUR HERO'}
            </h1>
          </div>

          <div style={{ display: 'flex', gap: '8px', alignItems: 'center' }}>
            {depot.characters.length > 0 && (
              <button
                type="button"
                onClick={() => setMode(mode === 'create' ? 'roster' : 'create')}
                className="rpg-well"
                style={{
                  padding: '8px 14px',
                  fontSize: '12px',
                  fontWeight: 600,
                  color: '#fef08a',
                  borderColor: '#c89b3c',
                  cursor: 'pointer',
                }}
              >
                {mode === 'create' ? `← HERO ROSTER (${depot.characters.length})` : '+ NEW HERO'}
              </button>
            )}
            <button
              type="button"
              onClick={onBackToTitle}
              className="rpg-well"
              style={{
                padding: '8px 14px',
                fontSize: '12px',
                fontWeight: 600,
                color: '#d4cedb',
                cursor: 'pointer',
              }}
            >
              ← TITLE
            </button>
          </div>
        </div>

        {mode === 'create' ? (
          <form
            onSubmit={handleCreateHero}
            style={{
              display: 'grid',
              gridTemplateColumns: 'minmax(240px, 310px) 1fr',
              gap: '22px',
              alignItems: 'stretch',
            }}
          >
            {/* Left: Animated HD-2D Novice Adventurer Preview Pedestal over Sunlit Hall Dais */}
            <div
              className="rpg-gold-frame"
              style={{
                padding: '18px 16px',
                display: 'flex',
                flexDirection: 'column',
                alignItems: 'center',
                justifyContent: 'space-between',
                textAlign: 'center',
                gap: '12px',
                backgroundImage:
                  'linear-gradient(180deg, rgba(16,12,18,0.52) 0%, rgba(16,12,18,0.34) 48%, rgba(14,10,16,0.92) 100%), url(/assets/sanctuary/character_hall_bg.jpg)',
                backgroundSize: 'cover',
                backgroundPosition: '28% 58%',
                overflow: 'hidden',
              }}
            >
              <div style={{ fontSize: '11px', letterSpacing: '2px', color: '#94a3b8', fontWeight: 700 }}>
                LEVEL 1 • NO VOCATION
              </div>

              <div
                style={{
                  position: 'relative',
                  width: '180px',
                  height: '190px',
                  display: 'grid',
                  placeItems: 'center',
                }}
              >
                {/* Glowing floor rune pedestal tinted by chosen cloak accent */}
                <div
                  style={{
                    position: 'absolute',
                    bottom: '10px',
                    width: '132px',
                    height: '34px',
                    borderRadius: '50%',
                    background: `radial-gradient(ellipse, ${selectedCloak.hex}55 0%, transparent 72%)`,
                    border: `1.5px solid ${selectedCloak.hex}aa`,
                    boxShadow: `0 0 24px ${selectedCloak.hex}44`,
                  }}
                />
                <img
                  src="/assets/sprites/adventurer.png"
                  onError={(e) => {
                    (e.currentTarget as HTMLImageElement).src = '/assets/sprites/knight.png';
                  }}
                  alt="Novice Adventurer"
                  style={{
                    height: '162px',
                    width: 'auto',
                    objectFit: 'contain',
                    filter: `drop-shadow(0 8px 14px rgba(0,0,0,0.85)) drop-shadow(0 0 12px ${selectedCloak.hex}44)`,
                    position: 'relative',
                    zIndex: 2,
                  }}
                />
              </div>

              <div>
                <div
                  style={{
                    fontFamily: 'var(--font-title)',
                    fontSize: '18px',
                    color: '#fef08a',
                    letterSpacing: '1px',
                  }}
                >
                  {nameInput.trim() || 'Unnamed Delver'}
                </div>
                <div
                  style={{
                    fontFamily: 'var(--font-log)',
                    fontSize: '16px',
                    color: '#c4bcd0',
                    marginTop: '4px',
                    lineHeight: 1.3,
                  }}
                >
                  Begins with Short Sword, Wooden Buckler &amp; Leather Tunic. Reach{' '}
                  <strong style={{ color: '#f0c75e' }}>Level 8</strong> to awaken as Knight,
                  Sorcerer, Paladin, or Druid!
                </div>
              </div>
            </div>

            {/* Right: Unique Hero Name + Cloak Crest + Rookgaard Rules */}
            <div style={{ display: 'flex', flexDirection: 'column', gap: '16px', justifyContent: 'space-between' }}>
              <div style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
                <div>
                  <label
                    htmlFor="create-hero-name"
                    style={{
                      display: 'block',
                      fontSize: '12px',
                      fontWeight: 700,
                      letterSpacing: '1.2px',
                      color: '#f0c75e',
                      marginBottom: '6px',
                    }}
                  >
                    UNIQUE HERO NAME (ONLINE IDENTITY)
                  </label>
                  <input
                    id="create-hero-name"
                    type="text"
                    maxLength={18}
                    autoFocus
                    placeholder="e.g. Sir Alaric, Lyra, Valen..."
                    value={nameInput}
                    onChange={(e) => setNameInput(e.target.value)}
                    style={{
                      width: '100%',
                      padding: '12px 14px',
                      background: 'rgba(11, 8, 16, 0.94)',
                      border: `1.5px solid ${
                        nameStatus === 'available'
                          ? '#4ade80'
                          : nameStatus === 'taken' || nameStatus === 'invalid'
                            ? '#ef4444'
                            : 'rgba(200, 155, 60, 0.55)'
                      }`,
                      borderRadius: '6px',
                      color: '#fff6d6',
                      fontSize: '16px',
                      fontWeight: 600,
                      fontFamily: 'var(--font-ui)',
                      outline: 'none',
                    }}
                  />
                  <div
                    style={{
                      fontFamily: 'var(--font-log)',
                      fontSize: '15px',
                      marginTop: '6px',
                      color:
                        nameStatus === 'available'
                          ? '#4ade80'
                          : nameStatus === 'taken' || nameStatus === 'invalid'
                            ? '#f87171'
                            : '#b5acc2',
                    }}
                  >
                    {nameStatus === 'checking' ? 'Checking Ashgate Registry...' : statusMessage}
                  </div>
                </div>

                {/* Cloak Accent Selector */}
                <div>
                  <div
                    style={{
                      fontSize: '12px',
                      fontWeight: 700,
                      letterSpacing: '1.2px',
                      color: '#f0c75e',
                      marginBottom: '8px',
                    }}
                  >
                    TRAVELLER CLOAK CREST
                  </div>
                  <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
                    {CLOAK_ACCENTS.map((c) => {
                      const active = cloakAccent === c.id;
                      return (
                        <button
                          key={c.id}
                          type="button"
                          onClick={() => setCloakAccent(c.id)}
                          className={active ? 'rpg-gold-frame' : 'rpg-well'}
                          style={{
                            padding: '8px 12px',
                            display: 'inline-flex',
                            alignItems: 'center',
                            gap: '8px',
                            cursor: 'pointer',
                            color: active ? '#fff6d6' : '#c4bcd0',
                            fontSize: '12px',
                            fontWeight: 600,
                          }}
                        >
                          <span
                            style={{
                              width: '12px',
                              height: '12px',
                              borderRadius: '50%',
                              background: c.hex,
                              border: '1.5px solid #fff',
                            }}
                          />
                          {c.label}
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Classic Rookgaard Road to Level 8 Callout */}
                <div
                  className="rpg-well"
                  style={{
                    padding: '12px 14px',
                    display: 'grid',
                    gridTemplateColumns: '1fr 1fr',
                    gap: '10px',
                    borderColor: 'rgba(200, 155, 60, 0.35)',
                  }}
                >
                  <div style={{ display: 'flex', gap: '8px', alignItems: 'flex-start' }}>
                    <SwordIcon size={15} color="#f0c75e" />
                    <div style={{ fontFamily: 'var(--font-log)', fontSize: '15px', color: '#e2dce9', lineHeight: 1.25 }}>
                      <strong style={{ color: '#fef08a' }}>Classic Level 8 Awakening</strong>
                      <br />
                      Every hero starts unclassed. Survive the Catacombs to Lv.8 and answer the Oracle.
                    </div>
                  </div>
                  <div style={{ display: 'flex', gap: '8px', alignItems: 'flex-start' }}>
                    <ShieldIcon size={15} color="#60a5fa" />
                    <div style={{ fontFamily: 'var(--font-log)', fontSize: '15px', color: '#e2dce9', lineHeight: 1.25 }}>
                      <strong style={{ color: '#93c5fd' }}>Persistent Hero &amp; Vault</strong>
                      <br />
                      Keep your Level &amp; shared Iron Vault across runs; Hardcore death costs unbanked gear &amp; 10% XP.
                    </div>
                  </div>
                </div>
              </div>

              <button
                type="submit"
                disabled={submitting || nameStatus !== 'available'}
                className="rpg-gold-frame rpg-cta"
                style={{
                  padding: '14px 24px',
                  background:
                    nameStatus === 'available'
                      ? 'linear-gradient(180deg, #9e1f26 0%, #5c0e14 100%)'
                      : 'rgba(34, 28, 44, 0.7)',
                  color: nameStatus === 'available' ? '#fef08a' : '#7c728d',
                  fontSize: '14px',
                  fontWeight: 700,
                  letterSpacing: '1.5px',
                  cursor: nameStatus === 'available' ? 'pointer' : 'not-allowed',
                  display: 'inline-flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  gap: '10px',
                }}
              >
                <StarIcon size={15} color={nameStatus === 'available' ? '#fef08a' : '#7c728d'} />
                {submitting ? 'REGISTERING HERO...' : 'ENTER ASHGATE TEMPLE →'}
              </button>
            </div>
          </form>
        ) : (
          /* BALANCED 2-COLUMN MASTER-DETAIL HERO ROSTER (Zero Empty Void for 1-Hero Accounts!) */
          (() => {
            const focusedHero =
              depot.characters.find((c) => c.id === depot.activeCharacterId) ?? depot.characters[0]!;
            const focusedVoc = getVocationDef(focusedHero.vocationId);
            const focusedPromoted = depot.promotedVocations.includes(focusedHero.vocationId);
            return (
              <div
                style={{
                  display: 'grid',
                  gridTemplateColumns: 'minmax(250px, 320px) 1fr',
                  gap: '20px',
                  alignItems: 'stretch',
                }}
              >
                {/* Left Column: Roster List + Forge New Hero */}
                <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
                  <div style={{ fontSize: '11px', fontWeight: 700, letterSpacing: '1.5px', color: '#f0c75e' }}>
                    YOUR HEROES ({depot.characters.length})
                  </div>
                  {depot.characters.map((hero) => {
                    const voc = getVocationDef(hero.vocationId);
                    const isSelected = hero.id === focusedHero.id;
                    const promoted = depot.promotedVocations.includes(hero.vocationId);
                    return (
                      <div
                        key={hero.id}
                        onClick={() => {
                          const next: DepotState = {
                            ...depot,
                            activeCharacterId: hero.id,
                            heroName: hero.name,
                            activeTitle: hero.activeTitle,
                            lastVocation: hero.vocationId,
                          };
                          saveDepot(next);
                          onUpdateDepot(next);
                        }}
                        className={isSelected ? 'rpg-gold-frame' : 'rpg-well'}
                        style={{
                          padding: '10px 12px',
                          display: 'flex',
                          alignItems: 'center',
                          gap: '12px',
                          cursor: 'pointer',
                          background: isSelected ? 'rgba(34, 24, 48, 0.92)' : 'rgba(16, 12, 22, 0.85)',
                        }}
                      >
                        <div
                          className="rpg-slot"
                          style={{
                            width: '50px',
                            height: '50px',
                            display: 'grid',
                            placeItems: 'center',
                            borderColor: voc.accentColor,
                            flexShrink: 0,
                          }}
                        >
                          <img
                            src={`/assets/sprites/${hero.vocationId}.png`}
                            onError={(e) => {
                              (e.currentTarget as HTMLImageElement).src = '/assets/sprites/knight.png';
                            }}
                            alt={hero.name}
                            style={{ width: '42px', height: '42px', objectFit: 'contain' }}
                          />
                        </div>
                        <div style={{ flex: 1, minWidth: 0 }}>
                          <div style={{ fontFamily: 'var(--font-title)', fontSize: '16px', color: '#fff6d6' }}>
                            {hero.name}
                          </div>
                          <div style={{ fontSize: '11.5px', color: voc.accentColor, fontWeight: 600 }}>
                            LV.{hero.level} • {promoted ? `★ ${voc.promotedName}` : voc.name}
                          </div>
                        </div>
                        {depot.characters.length > 1 && (
                          <button
                            type="button"
                            onClick={(ev) => {
                              ev.stopPropagation();
                              if (armedDeleteId !== hero.id) {
                                setArmedDeleteId(hero.id);
                                return;
                              }
                              setArmedDeleteId(null);
                              handleDeleteCharacter(hero.id);
                            }}
                            onMouseLeave={() => {
                              if (armedDeleteId === hero.id) setArmedDeleteId(null);
                            }}
                            className="rpg-well"
                            title={armedDeleteId === hero.id ? 'Click again to permanently delete hero' : 'Delete character'}
                            style={{
                              padding: '6px 8px',
                              color: armedDeleteId === hero.id ? '#fef08a' : '#f87171',
                              borderColor: armedDeleteId === hero.id ? '#ef4444' : undefined,
                              background: armedDeleteId === hero.id ? 'rgba(153, 27, 27, 0.7)' : undefined,
                              fontSize: '10.5px',
                              fontWeight: 700,
                              cursor: 'pointer',
                              whiteSpace: 'nowrap',
                            }}
                          >
                            {armedDeleteId === hero.id ? 'DELETE?' : '✕'}
                          </button>
                        )}
                      </div>
                    );
                  })}

                  <button
                    type="button"
                    onClick={() => setMode('create')}
                    className="rpg-well"
                    style={{
                      padding: '12px',
                      borderStyle: 'dashed',
                      borderColor: 'rgba(200, 155, 60, 0.5)',
                      color: '#f0c75e',
                      fontSize: '12px',
                      fontWeight: 700,
                      cursor: 'pointer',
                      textAlign: 'center',
                    }}
                  >
                    + FORGE NEW LEVEL 1 HERO
                  </button>
                </div>

                {/* Right Column: Sunlit Hall Showcase for Active Hero */}
                <div
                  className="rpg-gold-frame"
                  style={{
                    padding: '22px',
                    display: 'flex',
                    flexDirection: 'column',
                    justifyContent: 'space-between',
                    gap: '16px',
                    backgroundImage:
                      'linear-gradient(180deg, rgba(16,12,20,0.48) 0%, rgba(14,10,18,0.88) 72%, rgba(12,9,16,0.96) 100%), url(/assets/sanctuary/character_hall_bg.jpg)',
                    backgroundSize: 'cover',
                    backgroundPosition: 'center',
                  }}
                >
                  {(() => {
                    const karmaTier = getKarmaTier(depot.consecrationKarma);
                    return (
                  <div style={{ display: 'flex', alignItems: 'center', gap: '20px', flexWrap: 'wrap' }}>
                    <div
                      style={{
                        position: 'relative',
                        width: '132px',
                        height: '132px',
                        display: 'grid',
                        placeItems: 'center',
                        background: karmaTier?.hasSanctuaryHalo
                          ? 'radial-gradient(circle, rgba(250,204,21,0.34) 0%, transparent 72%)'
                          : 'radial-gradient(circle, rgba(212,164,66,0.22) 0%, transparent 72%)',
                      }}
                    >
                      {karmaTier?.hasSanctuaryHalo && (
                        <div
                          style={{
                            position: 'absolute',
                            top: '4px',
                            width: '54px',
                            height: '12px',
                            borderRadius: '50%',
                            border: '2px solid #fef08a',
                            boxShadow: '0 0 12px rgba(250,204,21,0.85)',
                          }}
                        />
                      )}
                      <img
                        src={`/assets/sprites/${focusedHero.vocationId}.png`}
                        alt={focusedHero.name}
                        style={{ height: '120px', width: 'auto', objectFit: 'contain', filter: 'drop-shadow(0 8px 14px rgba(0,0,0,0.85))' }}
                      />
                    </div>
                    <div style={{ flex: 1, minWidth: '180px' }}>
                      <div style={{ fontSize: '11px', fontWeight: 700, letterSpacing: '1.8px', color: focusedVoc.accentColor, display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
                        <span>{focusedPromoted ? `★ ${focusedVoc.promotedName.toUpperCase()}` : focusedVoc.name.toUpperCase()}</span>
                        {karmaTier && (
                          <span style={{ fontSize: '10px', color: karmaTier.color, border: `1px solid ${karmaTier.color}`, padding: '1px 6px' }}>
                            ✦ {karmaTier.title.toUpperCase()} ({depot.consecrationKarma} KARMA)
                          </span>
                        )}
                      </div>
                      <h2 style={{ fontFamily: 'var(--font-title)', fontSize: '28px', margin: '2px 0 6px', color: '#fff6d6' }}>
                        {focusedHero.name}
                      </h2>
                      <div style={{ fontSize: '13px', color: '#dcd5e6', lineHeight: 1.4 }}>
                        {focusedVoc.tagline}
                      </div>
                    </div>
                  </div>
                    );
                  })()}

                  <div
                    className="rpg-well"
                    style={{
                      padding: '12px 14px',
                      display: 'grid',
                      gridTemplateColumns: 'repeat(4, 1fr)',
                      gap: '10px',
                      textAlign: 'center',
                      fontSize: '12px',
                    }}
                  >
                    <div>
                      <div style={{ fontSize: '10px', color: '#9c92aa' }}>LEVEL</div>
                      <strong style={{ color: '#fef08a', fontSize: '15px' }}>{focusedHero.level}</strong>
                    </div>
                    <div>
                      <div style={{ fontSize: '10px', color: '#9c92aa' }}>MELEE / DIST</div>
                      <strong style={{ color: '#fff', fontSize: '15px' }}>
                        {Math.floor(focusedHero.meleeSkill)} / {Math.floor(focusedHero.distanceSkill)}
                      </strong>
                    </div>
                    <div>
                      <div style={{ fontSize: '10px', color: '#9c92aa' }}>SHIELDING</div>
                      <strong style={{ color: '#93c5fd', fontSize: '15px' }}>{Math.floor(focusedHero.shieldingSkill)}</strong>
                    </div>
                    <div>
                      <div style={{ fontSize: '10px', color: '#9c92aa' }}>MAGIC LVL</div>
                      <strong style={{ color: '#c084fc', fontSize: '15px' }}>{Math.floor(focusedHero.magicLevel)}</strong>
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={() => handleSelectCharacter(focusedHero)}
                    className="rpg-gold-frame rpg-cta"
                    style={{
                      padding: '14px 24px',
                      background: 'linear-gradient(180deg, #9e1f26 0%, #5c0e14 100%)',
                      color: '#fef08a',
                      fontSize: '14px',
                      fontWeight: 700,
                      letterSpacing: '1.5px',
                      cursor: 'pointer',
                    }}
                  >
                    ENTER ASHGATE TEMPLE AS {focusedHero.name.toUpperCase()} →
                  </button>
                </div>
              </div>
            );
          })()
        )}
      </div>
    </div>
  );
}
