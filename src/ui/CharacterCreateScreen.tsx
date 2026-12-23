import { useEffect, useState } from 'react';
import { getKarmaTier } from '../data/graves';
import { getVocationDef } from '../data/vocations';
import { getSanctuaryApiBase } from '../sanctuary/apiBase';
import {
  type CharacterProfile,
  type CloakAccentId,
  createNewCharacterProfile,
  type DepotState,
  saveDepot,
  selectActiveCharacter,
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

type NameCheckState = 'idle' | 'checking' | 'available' | 'taken' | 'invalid';

export function CharacterCreateScreen({
  depot,
  onUpdateDepot,
  onEnterSanctuary,
  onBackToTitle,
}: CharacterCreateScreenProps) {
  const provisionalHero = depot.characters.find((c) => c.id === depot.activeCharacterId && c.isProvisional) ?? null;
  const [mode, setMode] = useState<'roster' | 'create'>(
    depot.characters.length === 0 || provisionalHero ? 'create' : 'roster',
  );
  const [nameInput, setNameInput] = useState('');
  const [cloakAccent, setCloakAccent] = useState<CloakAccentId>('crimson');
  const [armedDeleteId, setArmedDeleteId] = useState<string | null>(null);
  const [nameStatus, setNameStatus] = useState<NameCheckState>('idle');
  const [statusMessage, setStatusMessage] = useState(
    provisionalHero
      ? `Claim a permanent unique name for your Lv.${provisionalHero.level} trial hero (keeps all XP & Vault loot!).`
      : '3–18 letters/numbers. Claims your unique Hero Name in Ashgate Temple & Daily Gauntlet.',
  );
  const [submitting, setSubmitting] = useState(false);

  // Live uniqueness check (local roster + Sanctuary WebSocket server when online!)
  useEffect(() => {
    const clean = nameInput.trim();
    if (!clean) {
      setNameStatus('idle');
      setStatusMessage(
        provisionalHero
          ? `Claim a permanent unique name for your Lv.${provisionalHero.level} trial hero (keeps all XP & Vault loot!).`
          : '3–18 letters/numbers. Claims your unique Hero Name in Ashgate Temple & Daily Gauntlet.',
      );
      return;
    }
    if (!/^[a-zA-Z][a-zA-Z0-9 _-]{2,17}$/.test(clean)) {
      setNameStatus('invalid');
      setStatusMessage('Start with a letter (3–18 characters, letters/numbers/spaces only).');
      return;
    }
    const takenLocally = depot.characters.some(
      (c) => !c.isProvisional && c.name.toLowerCase() === clean.toLowerCase(),
    );
    if (takenLocally) {
      setNameStatus('taken');
      setStatusMessage('You already have a hero with that name in your roster.');
      return;
    }

    const apiBase = getSanctuaryApiBase();
    if (!apiBase) {
      setNameStatus('available');
      setStatusMessage('✓ Valid hero name (ready for local Sanctuary).');
      return;
    }

    let cancelled = false;
    setNameStatus('checking');
    const timer = window.setTimeout(async () => {
      try {
        const res = await fetch(
          `${apiBase}/api/names/check?name=${encodeURIComponent(clean)}`,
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
    const apiBase = getSanctuaryApiBase();
    if (apiBase) {
      try {
        const res = await fetch(`${apiBase}/api/names/claim`, {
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
    }

    let next: DepotState;
    if (provisionalHero) {
      // Upgrade provisional Nameless Delver in-place — keeping all earned Level, XP, Skills & Vault!
      const updatedChars = depot.characters.map((c) =>
        c.id === provisionalHero.id
          ? {
              ...c,
              name: clean,
              cloakAccent,
              isProvisional: false,
              ...(claimedToken ? { nameToken: claimedToken } : {}),
            }
          : c,
      );
      next = {
        ...depot,
        characters: updatedChars,
        heroName: clean,
      };
      saveDepot(next);
    } else {
      const hero = createNewCharacterProfile(clean, cloakAccent, claimedToken);
      const added: DepotState = {
        ...depot,
        characters: [...depot.characters, hero],
      };
      next = selectActiveCharacter(added, hero.id);
    }
    onUpdateDepot(next);
    setSubmitting(false);
    onEnterSanctuary();
  };

  const handleSelectCharacter = (hero: CharacterProfile) => {
    const next = selectActiveCharacter(depot, hero.id);
    onUpdateDepot(next);
    onEnterSanctuary();
  };

  const handleDeleteCharacter = (heroId: string) => {
    const remaining = depot.characters.filter((c) => c.id !== heroId);
    const nextActive = remaining[0] ?? null;
    const baseNext: DepotState = {
      ...depot,
      characters: remaining,
    };
    const next = nextActive
      ? selectActiveCharacter(baseNext, nextActive.id)
      : {
          ...baseNext,
          activeCharacterId: '',
          heroName: 'Adventurer',
          activeTitle: '',
          lastVocation: 'adventurer' as const,
          activeBlessings: [],
          forge: { ...depot.forge, activeImbuements: {} },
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
        height: '100dvh',
        overflowX: 'hidden',
        overflowY: 'auto',
        backgroundColor: '#070606',
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        justifyContent: 'center',
        padding: '24px 20px',
      }}
    >
      {/* Bespoke Dark-Medieval Crypt Hall of Heroes Backdrop */}
      <div
        style={{
          position: 'fixed',
          inset: 0,
          backgroundImage: 'url(/assets/sanctuary/character_hall_bg.jpg)',
          backgroundSize: 'cover',
          backgroundPosition: 'center',
          filter: 'brightness(0.62) contrast(1.06)',
          zIndex: 0,
        }}
      />
      <div
        style={{
          position: 'fixed',
          inset: 0,
          background:
            'radial-gradient(ellipse at 36% 44%, rgba(196, 136, 52, 0.12) 0%, rgba(8, 6, 5, 0.86) 78%)',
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
        <BaroqueCorners size={16} />

        {/* Header Bar */}
        <div
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            gap: '12px',
            flexWrap: 'wrap',
            borderBottom: '1px solid rgba(158, 120, 64, 0.35)',
            paddingBottom: '14px',
          }}
        >
          <div>
            <div style={{ fontFamily: 'var(--font-title)', fontSize: '11px', letterSpacing: '3.2px', color: '#d4a857', fontWeight: 700 }}>
              ASHGATE HALL OF HEROES
            </div>
            <h1
              style={{
                fontFamily: 'var(--font-title)',
                fontSize: 'clamp(22px, 3vw, 30px)',
                margin: '4px 0 0',
                color: '#f5ebd6',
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
                className="rpg-btn-brass"
                style={{
                  padding: '8px 14px',
                  fontFamily: 'var(--font-title)',
                  fontSize: '11px',
                  fontWeight: 700,
                  letterSpacing: '0.8px',
                }}
              >
                {mode === 'create' ? `← HERO ROSTER (${depot.characters.length})` : '+ NEW HERO'}
              </button>
            )}
            <button
              type="button"
              onClick={onBackToTitle}
              className="rpg-btn-iron"
              style={{
                padding: '8px 14px',
                fontFamily: 'var(--font-title)',
                fontSize: '11px',
                fontWeight: 700,
                letterSpacing: '0.8px',
              }}
            >
              ← TITLE
            </button>
          </div>
        </div>

        {mode === 'create' ? (
          <form
            onSubmit={handleCreateHero}
            className="rpg-char-grid"
            style={{
              gap: '22px',
              alignItems: 'stretch',
            }}
          >
            {/* Left: Torchlit Iron Pedestal for Novice Adventurer */}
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
                background:
                  'radial-gradient(ellipse at 50% 42%, rgba(212,148,62,0.16) 0%, rgba(19,15,12,0.94) 58%, rgba(10,8,7,0.99) 100%)',
                overflow: 'hidden',
              }}
            >
              <div style={{ fontFamily: 'var(--font-title)', fontSize: '10.5px', letterSpacing: '2px', color: '#9c8d77', fontWeight: 700 }}>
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
                    fontFamily: 'var(--font-lore)',
                    fontSize: '15.5px',
                    color: '#c2b49a',
                    marginTop: '4px',
                    lineHeight: 1.3,
                  }}
                >
                  Begins with Short Sword, Wooden Buckler &amp; Leather Tunic. Reach{' '}
                  <strong style={{ color: '#e6c16c' }}>Level 8</strong> to awaken as Knight,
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
                      background: '#0d0b0a',
                      border: `1.5px solid ${
                        nameStatus === 'available'
                          ? '#5b9a72'
                          : nameStatus === 'taken' || nameStatus === 'invalid'
                            ? '#b83c32'
                            : 'rgba(158, 120, 64, 0.55)'
                      }`,
                      borderRadius: '2px',
                      color: '#f5ebd6',
                      fontSize: '16px',
                      fontWeight: 600,
                      fontFamily: 'var(--font-ui)',
                      outline: 'none',
                    }}
                  />
                  <div
                    style={{
                      fontFamily: 'var(--font-lore)',
                      fontSize: '15px',
                      marginTop: '6px',
                      color:
                        nameStatus === 'available'
                          ? '#72b586'
                          : nameStatus === 'taken' || nameStatus === 'invalid'
                            ? '#d4665b'
                            : '#9c8d77',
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
                  className="rpg-well rpg-grid-2"
                  style={{
                    padding: '12px 14px',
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
                className={nameStatus === 'available' ? 'rpg-btn-crimson rpg-cta' : 'rpg-btn-iron'}
                style={{
                  padding: '14px 24px',
                  fontFamily: 'var(--font-title)',
                  fontSize: '13.5px',
                  fontWeight: 700,
                  letterSpacing: '1.6px',
                  opacity: nameStatus === 'available' ? 1 : 0.52,
                  cursor: nameStatus === 'available' ? 'pointer' : 'not-allowed',
                  display: 'inline-flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  gap: '10px',
                }}
              >
                <StarIcon size={15} color={nameStatus === 'available' ? '#f0d794' : '#857867'} />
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
                className="rpg-char-grid"
                style={{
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
                          background: isSelected
                            ? 'linear-gradient(90deg, rgba(64,46,24,0.42) 0%, rgba(21,17,14,0.96) 100%)'
                            : 'rgba(14, 12, 10, 0.9)',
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
                    className="rpg-btn-iron"
                    style={{
                      padding: '12px',
                      borderColor: 'rgba(158, 120, 64, 0.55)',
                      color: '#e6c16c',
                      fontFamily: 'var(--font-title)',
                      fontSize: '11.5px',
                      fontWeight: 700,
                      letterSpacing: '1px',
                      textAlign: 'center',
                    }}
                  >
                    + FORGE NEW LEVEL 1 HERO
                  </button>
                </div>

                {/* Right Column: Torchlit Crypt Reliquary Showcase for Active Hero */}
                <div
                  className="rpg-gold-frame"
                  style={{
                    padding: '22px',
                    display: 'flex',
                    flexDirection: 'column',
                    justifyContent: 'space-between',
                    gap: '16px',
                    background:
                      'radial-gradient(ellipse at 24% 34%, rgba(212,148,62,0.16) 0%, rgba(19,15,12,0.95) 58%, rgba(11,9,8,0.99) 100%)',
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
                          ? 'radial-gradient(circle, rgba(230,193,108,0.28) 0%, transparent 72%)'
                          : 'radial-gradient(circle, rgba(196,136,52,0.18) 0%, transparent 72%)',
                      }}
                    >
                      {/* Grounded stone-dais contact shadow */}
                      <div
                        style={{
                          position: 'absolute',
                          bottom: '8px',
                          width: '92px',
                          height: '20px',
                          borderRadius: '50%',
                          background: 'radial-gradient(ellipse, rgba(0,0,0,0.85) 0%, transparent 72%)',
                          pointerEvents: 'none',
                        }}
                      />
                      {karmaTier?.hasSanctuaryHalo && (
                        <div
                          style={{
                            position: 'absolute',
                            top: '4px',
                            width: '54px',
                            height: '12px',
                            borderRadius: '50%',
                            border: '2px solid #f0d794',
                            boxShadow: '0 0 12px rgba(230,193,108,0.75)',
                          }}
                        />
                      )}
                      <img
                        src={`/assets/sprites/${focusedHero.vocationId}.png`}
                        alt={focusedHero.name}
                        style={{ height: '120px', width: 'auto', objectFit: 'contain', filter: 'drop-shadow(0 8px 14px rgba(0,0,0,0.9))', position: 'relative', zIndex: 1 }}
                      />
                    </div>
                    <div style={{ flex: 1, minWidth: '180px' }}>
                      <div style={{ fontFamily: 'var(--font-title)', fontSize: '11px', fontWeight: 700, letterSpacing: '1.8px', color: focusedVoc.accentColor, display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
                        <span>{focusedPromoted ? `★ ${focusedVoc.promotedName.toUpperCase()}` : focusedVoc.name.toUpperCase()}</span>
                        {karmaTier && (
                          <span className="rpg-tag-iron" style={{ fontSize: '9.5px', color: karmaTier.color, borderColor: karmaTier.color }}>
                            ✦ {karmaTier.title.toUpperCase()} ({depot.consecrationKarma} KARMA)
                          </span>
                        )}
                      </div>
                      <h2 style={{ fontFamily: 'var(--font-title)', fontSize: '28px', margin: '2px 0 6px', color: '#f5ebd6' }}>
                        {focusedHero.name}
                      </h2>
                      <div style={{ fontFamily: 'var(--font-lore)', fontSize: '16px', color: '#c2b49a', lineHeight: 1.35 }}>
                        {focusedVoc.tagline}
                      </div>
                    </div>
                  </div>
                    );
                  })()}

                  <div
                    className="rpg-well rpg-grid-4"
                    style={{
                      padding: '12px 14px',
                      gap: '10px',
                      textAlign: 'center',
                      fontSize: '12px',
                    }}
                  >
                    <div>
                      <div style={{ fontSize: '9.5px', letterSpacing: '0.8px', color: '#8f806c' }}>LEVEL</div>
                      <strong style={{ color: '#e6c16c', fontSize: '16px' }}>{focusedHero.level}</strong>
                    </div>
                    <div>
                      <div style={{ fontSize: '9.5px', letterSpacing: '0.8px', color: '#8f806c' }}>MELEE / DIST</div>
                      <strong style={{ color: '#ebe1cd', fontSize: '16px' }}>
                        {Math.floor(focusedHero.meleeSkill)} / {Math.floor(focusedHero.distanceSkill)}
                      </strong>
                    </div>
                    <div>
                      <div style={{ fontSize: '9.5px', letterSpacing: '0.8px', color: '#8f806c' }}>SHIELDING</div>
                      <strong style={{ color: '#7ba7cf', fontSize: '16px' }}>{Math.floor(focusedHero.shieldingSkill)}</strong>
                    </div>
                    <div>
                      <div style={{ fontSize: '9.5px', letterSpacing: '0.8px', color: '#8f806c' }}>MAGIC LVL</div>
                      <strong style={{ color: '#ad84c7', fontSize: '16px' }}>{Math.floor(focusedHero.magicLevel)}</strong>
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={() => handleSelectCharacter(focusedHero)}
                    className="rpg-btn-crimson rpg-cta"
                    style={{
                      padding: '14px 24px',
                      fontFamily: 'var(--font-title)',
                      fontSize: '13.5px',
                      fontWeight: 700,
                      letterSpacing: '1.6px',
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
