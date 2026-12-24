import { useEffect, useState } from 'react';
import { BLESSINGS } from '../data/blessings';
import { PINNACLE_PORTALS } from '../data/endgame';
import { getFloorDef } from '../data/floors';
import { getKarmaTier, type FallenHeroGrave } from '../data/graves';
import { getItemDef } from '../data/items';
import { ABYSSAL_SEAL_LIST, MAX_ACTIVE_SEALS } from '../data/seals';
import { getSpellDef } from '../data/spells';
import type { AbyssalSealId, ChosenVocationId, EquipmentSlot, SpellDef, UpgradeDef } from '../data/types';
import { UPGRADES } from '../data/upgrades';
import { VOCATIONS } from '../data/vocations';
import { getSpellHotkeyLabel } from '../input/inputManager';
import type { UserSettings } from '../storage/persistence';
import { BaroqueCorners } from './BaroqueFrame';
import type { HudSnapshot } from './hudSnapshot';
import { CrownIcon, ShieldIcon, SkullIcon, StarIcon, SwordIcon } from './PixelIcons';
import { copyRunChroniclePng, downloadRunChroniclePng, buildRunChallengeUrl } from './runCardExporter';
import { getActionIconUrl, getItemIconUrl } from './spellIcons';

const SHRINE_ITEMS = [
  'health_potion',
  'strong_health_potion',
  'mana_potion',
  'strong_mana_potion',
  'dragon_ham',
  'rune_death',
  'rune_fireball',
  'rune_frost_nova',
  'rune_vitality',
  'rune_barrier',
  'amulet_of_loss',
];

const TAG_COLOR: Record<string, string> = {
  offense: '#c84b3e',
  defense: '#7ba7cf',
  utility: '#6ca8ba',
  mastery: '#d4a857',
};

function renderTagIcon(tag: string, color: string) {
  if (tag === 'offense') return <SwordIcon size={11} color={color} />;
  if (tag === 'defense') return <ShieldIcon size={11} color={color} />;
  return <StarIcon size={11} color={color} />;
}

export function LevelUpModal({
  hud,
  choices,
  keybindPreset = 'classic',
  onSelect,
  onReroll,
}: {
  hud: HudSnapshot;
  choices: UpgradeDef[];
  keybindPreset?: 'classic' | 'compact';
  onSelect: (id: string) => void;
  onReroll?: () => void;
}) {
  // 550ms input grace lockout matching App.tsx so combat spell spam can't click/select accidentally
  const [ready, setReady] = useState(false);

  useEffect(() => {
    setReady(false);
    const t = window.setTimeout(() => setReady(true), 550);
    return () => window.clearTimeout(t);
  }, [hud.level, hud.expeditionRank]);

  const vocDef = VOCATIONS[hud.vocationId];
  const isNovice = hud.vocationId === 'adventurer';
  const charLeveled = hud.lastLevelHpGain > 0 || hud.lastLevelManaGain > 0 || hud.lastLevelUnlockedSpells.length > 0;

  return (
    <div style={tarotBackdropStyle}>
      <div
        className="rpg-baroque-console"
        style={{
          position: 'relative',
          width: '820px',
          maxWidth: '95vw',
          maxHeight: '93vh',
          overflow: 'hidden',
          display: 'flex',
          flexDirection: 'column',
          boxShadow: '0 0 60px rgba(212, 168, 87, 0.2), 0 24px 60px rgba(0,0,0,0.94)',
        }}
      >
        <BaroqueCorners size={16} />
        <div style={{ overflowY: 'auto', padding: '26px 28px 24px', flex: 1 }}>

        {/* Header Crest with Smooth HD-2D Hero Medallion */}
        <div
          style={{
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center',
            textAlign: 'center',
            marginBottom: '18px',
          }}
        >
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: '14px',
              marginBottom: '8px',
            }}
          >
            <div
              className="rpg-medallion"
              style={{
                width: '62px',
                height: '62px',
                display: 'grid',
                placeItems: 'center',
                boxShadow: '0 0 24px rgba(240, 199, 94, 0.45)',
              }}
            >
              <img
                src={`assets/sprites/${hud.vocationId}.png`}
                alt={vocDef.name}
                style={{ width: '52px', height: '52px', objectFit: 'contain' }}
              />
            </div>
            <div style={{ textAlign: 'left' }}>
              <div
                style={{
                  fontSize: '11px',
                  fontWeight: 700,
                  letterSpacing: '2.8px',
                  color: '#4ade80',
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '6px',
                }}
              >
                <StarIcon size={11} color="#4ade80" />
                {charLeveled ? 'LEVEL & EXPEDITION ADVANCEMENT' : 'EXPEDITION RANK ADVANCEMENT'}
                <StarIcon size={11} color="#4ade80" />
              </div>
              <h2
                style={{
                  fontFamily: 'var(--font-title)',
                  color: 'var(--ui-gold-bright)',
                  margin: '2px 0 0',
                  fontSize: '30px',
                  letterSpacing: '2px',
                  textShadow: '0 3px 10px rgba(0,0,0,0.9)',
                }}
              >
                {charLeveled ? `LEVEL ${hud.level} • RANK ${hud.expeditionRank}` : `EXPEDITION RANK ${hud.expeditionRank}`}
              </h2>
            </div>
          </div>

          <div
            style={{
              display: 'flex',
              justifyContent: 'center',
              gap: '10px',
              fontSize: '11px',
              fontWeight: 600,
              flexWrap: 'wrap',
              marginTop: '4px',
            }}
          >
            {hud.lastLevelHpGain > 0 && (
              <span className="rpg-well" style={{ padding: '4px 12px', color: '#f87171', borderColor: 'rgba(248,113,113,0.4)' }}>
                +{hud.lastLevelHpGain} MAX HP
              </span>
            )}
            {hud.lastLevelManaGain > 0 && (
              <span className="rpg-well" style={{ padding: '4px 12px', color: '#60a5fa', borderColor: 'rgba(96,165,250,0.4)' }}>
                +{hud.lastLevelManaGain} MAX MP
              </span>
            )}
            <span className="rpg-well" style={{ padding: '4px 12px', color: '#72b586', borderColor: 'rgba(114,181,134,0.45)' }}>
              {charLeveled ? '+25% VITALS RESTORED' : '+12% HP / +15% MP RESTORED'}
            </span>
            {isNovice && hud.level < 8 && (
              <span className="rpg-well" style={{ padding: '4px 12px', color: '#fef08a', borderColor: 'rgba(240,199,94,0.5)' }}>
                ORACLE AWAKENING: LV.{hud.level} / 8
              </span>
            )}
          </div>
        </div>

        {/* Newly Unlocked Milestone Spell Showcase with exact Hotkey badge */}
        {hud.lastLevelUnlockedSpells.length > 0 && (
          <div
            className="rpg-well"
            style={{
              padding: '12px 16px',
              marginBottom: '16px',
              borderColor: 'rgba(240, 199, 94, 0.7)',
              background: 'linear-gradient(90deg, rgba(212,164,66,0.12) 0%, rgba(16,12,22,0.9) 100%)',
              display: 'flex',
              flexDirection: 'column',
              gap: '8px',
            }}
          >
            <div style={{ fontSize: '10px', fontWeight: 700, color: '#fef08a', letterSpacing: '1.6px', display: 'flex', alignItems: 'center', gap: '6px' }}>
              <StarIcon size={11} color="#fef08a" />
              NEW SPELL INSCRIBED TO YOUR ACTION BAR
            </div>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: '12px' }}>
              {hud.lastLevelUnlockedSpells.map((sid) => {
                const spell = getSpellDef(sid);
                if (!spell) return null;
                const keyLabel = getSpellHotkeyLabel(hud.vocationId, sid, keybindPreset);
                return (
                  <div key={sid} style={{ display: 'flex', alignItems: 'center', gap: '12px', flex: '1 1 280px' }}>
                    <div
                      className="rpg-slot"
                      style={{ width: '46px', height: '46px', flexShrink: 0, display: 'grid', placeItems: 'center', borderColor: spell.colorHex }}
                    >
                      <img
                        src={getActionIconUrl(sid)}
                        alt={spell.name}
                        style={{ width: '38px', height: '38px', objectFit: 'contain' }}
                      />
                    </div>
                    <div>
                      <div style={{ fontFamily: 'var(--font-title)', fontSize: '13px', fontWeight: 700, color: spell.glowHex, display: 'flex', alignItems: 'center', gap: '7px', flexWrap: 'wrap' }}>
                        <span>{spell.name}</span>
                        {keyLabel && <span className="rpg-keycap">{keyLabel}</span>}
                        <span style={{ fontFamily: 'var(--font-ui)', color: '#93c5fd', fontSize: '11px' }}>{spell.manaCost} MP</span>
                      </div>
                      <div style={{ fontFamily: 'var(--font-log)', fontSize: '15px', color: '#dcd5e6', lineHeight: 1.25, marginTop: '2px' }}>
                        {spell.description}
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        <div
          style={{
            display: 'flex',
            justifyContent: 'center',
            alignItems: 'center',
            gap: '12px',
            flexWrap: 'wrap',
            marginBottom: '14px',
          }}
        >
          <span
            style={{
              fontFamily: 'var(--font-log)',
              fontSize: '16px',
              fontStyle: 'italic',
              color: ready ? '#c9c1d6' : '#f0c75e',
              textAlign: 'center',
            }}
          >
            {ready
              ? 'Choose one Gothic Mastery Arcana to forge your build (Click a Card or Press 1–3 / F1–F3)'
              : 'Inscribing Arcana...'}
          </span>
          {onReroll && (
            <button
              type="button"
              disabled={!ready || hud.rerollTokens <= 0}
              onClick={() => ready && hud.rerollTokens > 0 && onReroll()}
              className={hud.rerollTokens > 0 ? 'rpg-btn-brass' : 'rpg-btn-iron'}
              style={{
                padding: '5px 11px',
                fontSize: '10px',
                fontWeight: 700,
                letterSpacing: '0.6px',
                color: hud.rerollTokens > 0 ? '#fef08a' : '#8f85a0',
                opacity: ready && hud.rerollTokens > 0 ? 1 : 0.5,
                cursor: ready && hud.rerollTokens > 0 ? 'pointer' : 'not-allowed',
              }}
              title="Spend 1 Sanctified Reroll Token (bought with Consecration Karma at Priestess Lyssa) to roll 3 fresh Arcana!"
            >
              REROLL ARCANA ({hud.rerollTokens} TOKEN{hud.rerollTokens === 1 ? '' : 'S'})
            </button>
          )}
        </div>

        {/* 3 Sculpted Gothic Tarot Mastery Cards */}
        <div
          className="rpg-grid-3"
          style={{
            gap: '14px',
            opacity: ready ? 1 : 0.72,
            transition: 'opacity 160ms ease',
          }}
        >
          {choices.map((u, idx) => {
            const isKeystone = Boolean(u.isKeystone);
            const color = isKeystone ? '#d4a857' : (TAG_COLOR[u.tag] ?? '#d4a857');
            const currentStacks = hud.upgradeStacks[u.id] ?? 0;
            const roman = ['I', 'II', 'III'][idx] ?? `${idx + 1}`;
            const pips = isKeystone
              ? 'KEYSTONE'
              : `RANK ${currentStacks + 1}/${u.maxStacks}`;
            return (
              <button
                key={u.id}
                type="button"
                onClick={() => ready && onSelect(u.id)}
                className="rpg-tarot-card"
                style={{
                  padding: '18px 16px 16px',
                  textAlign: 'left',
                  cursor: ready ? 'pointer' : 'wait',
                  display: 'flex',
                  flexDirection: 'column',
                  gap: '10px',
                  color: '#ebe1cd',
                  minHeight: '220px',
                  borderColor: isKeystone ? '#d4a857' : `${color}88`,
                  background: isKeystone
                    ? 'radial-gradient(ellipse at 50% 0%, rgba(212, 168, 87, 0.22) 0%, rgba(28, 21, 13, 0.97) 58%, rgba(14, 11, 9, 0.99) 100%)'
                    : undefined,
                  boxShadow: isKeystone
                    ? '0 0 26px rgba(212, 168, 87, 0.3), inset 0 0 18px rgba(212, 168, 87, 0.14)'
                    : undefined,
                }}
              >
                {/* Tarot Top Crest */}
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', width: '100%' }}>
                  <span
                    style={{
                      fontFamily: 'var(--font-title)',
                      fontSize: '11px',
                      fontWeight: 700,
                      color: isKeystone ? '#fef08a' : '#f3d078',
                      letterSpacing: '1.5px',
                    }}
                  >
                    {isKeystone ? 'GOLDEN KEYSTONE' : `ARCANA ${roman}`}
                  </span>
                  <span
                    className="rpg-tag-iron"
                    style={{
                      fontSize: '9.5px',
                      fontWeight: 700,
                      padding: '2px 8px',
                      borderColor: color,
                      background: isKeystone ? 'rgba(138, 98, 28, 0.28)' : 'rgba(14, 11, 9, 0.9)',
                      color,
                      letterSpacing: '0.8px',
                    }}
                  >
                    {renderTagIcon(isKeystone ? 'mastery' : u.tag, color)}
                    {isKeystone ? 'KEYSTONE' : u.tag.toUpperCase()}
                  </span>
                </div>

                {/* Decorative Hairline */}
                <div
                  style={{
                    height: '1px',
                    width: '100%',
                    background: `linear-gradient(90deg, transparent, ${color}aa, transparent)`,
                  }}
                />

                {/* Mastery Name */}
                <div
                  style={{
                    fontFamily: 'var(--font-title)',
                    fontSize: '16px',
                    fontWeight: 700,
                    color: '#fef08a',
                    lineHeight: 1.2,
                  }}
                >
                  {u.name}
                </div>

                {/* Readable Serif Description */}
                <div
                  style={{
                    fontFamily: 'var(--font-log)',
                    fontSize: '16px',
                    color: '#dcd5e6',
                    lineHeight: 1.35,
                    flex: 1,
                  }}
                >
                  {u.description}
                </div>

                {/* Rank Pips & Hotkey Footer */}
                <div
                  style={{
                    display: 'flex',
                    justifyContent: 'space-between',
                    alignItems: 'center',
                    borderTop: '1px solid rgba(200, 155, 60, 0.25)',
                    paddingTop: '10px',
                    marginTop: '4px',
                  }}
                >
                  <span style={{ fontSize: '12px', color: '#f0c75e', letterSpacing: '3px' }}>
                    {pips}
                  </span>
                  <span className="rpg-keycap" style={{ fontSize: '10px', padding: '2px 7px' }}>
                    CLICK • {idx + 1} / F{idx + 1}
                  </span>
                </div>
              </button>
            );
          })}
        </div>
        </div>
      </div>
    </div>
  );
}

const VOCATION_ROLES: Record<ChosenVocationId, { badge: string; roleNote: string }> = {
  knight: {
    badge: 'MELEE VANGUARD',
    roleNote: 'Frontline Armor & Cleave',
  },
  sorcerer: {
    badge: 'PYRO & STORM MAGE',
    roleNote: 'High Burst & Arcane Shield',
  },
  paladin: {
    badge: 'HOLY SHARPSHOOTER',
    roleNote: 'Ranged Crit & Kiting',
  },
  druid: {
    badge: 'FROST & BRIAR WARDEN',
    roleNote: 'Frost Control & Walls',
  },
};

export function VocationAwakeningModal({
  heroName,
  level,
  onChoose,
  onCancel,
}: {
  heroName: string;
  level: number;
  onChoose: (vocationId: ChosenVocationId) => void;
  onCancel?: () => void;
}) {
  const [selected, setSelected] = useState<ChosenVocationId | null>(null);
  const vocList: ChosenVocationId[] = ['knight', 'sorcerer', 'paladin', 'druid'];

  return (
    <div style={tarotBackdropStyle}>
      <div
        className="rpg-baroque-console"
        style={{
          position: 'relative',
          width: '980px',
          maxWidth: '96vw',
          maxHeight: '94dvh',
          overflow: 'hidden',
          display: 'flex',
          flexDirection: 'column',
          boxShadow: '0 0 80px rgba(212, 168, 87, 0.24), 0 26px 64px rgba(0,0,0,0.96)',
        }}
      >
        <BaroqueCorners size={16} />
        <div style={{ overflowY: 'auto', padding: '26px 26px 22px', flex: 1 }}>

        <div style={{ textAlign: 'center', marginBottom: '18px' }}>
          <div
            style={{
              fontSize: '11px',
              fontWeight: 700,
              letterSpacing: '3.2px',
              color: '#f3d078',
              marginBottom: '4px',
            }}
          >
            LEVEL {level} MILESTONE • THE ORACLE OF ASHGATE
          </div>
          <h2
            style={{
              fontFamily: 'var(--font-title)',
              fontSize: '30px',
              color: 'var(--ui-gold-bright)',
              margin: '0 0 6px',
              letterSpacing: '2px',
              textShadow: '0 3px 12px rgba(0,0,0,0.9)',
            }}
          >
            AWAKEN YOUR PERMANENT VOCATION
          </h2>
          <p
            style={{
              fontFamily: 'var(--font-log)',
              fontSize: '17px',
              color: '#d8d0e4',
              margin: 0,
            }}
          >
            “<strong style={{ color: '#fef08a' }}>{heroName}</strong>, your Ashgate Novice Trial is complete.
            Swear your oath to one of the Four Orders — your starter gear will be reforged and your order’s spells unlocked.”
          </p>
        </div>

        <div
          className="rpg-grid-4 rpg-grid-4-xs1"
          style={{
            gap: '12px',
            marginBottom: '18px',
          }}
        >
          {vocList.map((vid) => {
            const v = VOCATIONS[vid];
            const role = VOCATION_ROLES[vid];
            const isSelected = selected === vid;
            const spells = v.startingSpells
              .filter((id) => id !== 'cure_poison' && id !== 'lantern_light' && id !== 'haste')
              .map((id) => getSpellDef(id))
              .filter((s): s is SpellDef => Boolean(s))
              .slice(0, 3);

            return (
              <button
                key={vid}
                type="button"
                onClick={() => setSelected(vid)}
                className="rpg-tarot-card"
                style={{
                  padding: '16px 12px 14px',
                  cursor: 'pointer',
                  display: 'flex',
                  flexDirection: 'column',
                  alignItems: 'center',
                  gap: '8px',
                  textAlign: 'center',
                  borderColor: isSelected ? '#fef08a' : `${v.accentColor}77`,
                  boxShadow: isSelected
                    ? `0 0 28px ${v.accentColor}66, inset 0 0 24px rgba(240, 199, 94, 0.18)`
                    : undefined,
                  transform: isSelected ? 'translateY(-4px)' : undefined,
                }}
              >
                <span
                  className="rpg-tag-iron"
                  style={{
                    fontSize: '9px',
                    fontWeight: 700,
                    letterSpacing: '1.1px',
                    color: v.accentColor,
                    padding: '2px 8px',
                    borderColor: `${v.accentColor}99`,
                  }}
                >
                  {role.badge}
                </span>

                <div
                  style={{
                    fontFamily: 'var(--font-title)',
                    fontSize: '18px',
                    fontWeight: 700,
                    color: isSelected ? '#fef08a' : '#f3edf8',
                  }}
                >
                  {v.name.toUpperCase()}
                </div>

                <div
                  style={{
                    height: '112px',
                    display: 'grid',
                    placeItems: 'center',
                    position: 'relative',
                  }}
                >
                  <img
                    src={`assets/sprites/${vid}.png`}
                    alt={v.name}
                    style={{
                      height: '104px',
                      objectFit: 'contain',
                      filter: `drop-shadow(0 8px 14px rgba(0,0,0,0.85))`,
                    }}
                  />
                </div>

                <div
                  style={{
                    fontFamily: 'var(--font-log)',
                    fontSize: '14.5px',
                    color: '#d4cedb',
                    lineHeight: 1.28,
                    minHeight: '54px',
                  }}
                >
                  {v.tagline}
                </div>

                <div
                  style={{
                    display: 'grid',
                    gridTemplateColumns: '1fr 1fr',
                    gap: '5px',
                    width: '100%',
                    fontSize: '10px',
                    fontWeight: 600,
                  }}
                >
                  <div className="rpg-slot" style={{ padding: '4px', color: '#f87171' }}>
                    HP {v.baseHp + Math.max(0, level - 1) * v.hpPerLevel}
                  </div>
                  <div className="rpg-slot" style={{ padding: '4px', color: '#60a5fa' }}>
                    MP {v.baseMana + Math.max(0, level - 1) * v.manaPerLevel}
                  </div>
                </div>

                <div style={{ display: 'flex', gap: '5px', marginTop: '2px' }}>
                  {spells.map((sp) => (
                    <div
                      key={sp.id}
                      title={`${sp.name}: ${sp.description}`}
                      className="rpg-slot"
                      style={{
                        width: '30px',
                        height: '30px',
                        display: 'grid',
                        placeItems: 'center',
                        borderColor: sp.colorHex,
                      }}
                    >
                      <img
                        src={getActionIconUrl(sp.id)}
                        alt={sp.name}
                        style={{ width: '24px', height: '24px', objectFit: 'contain' }}
                      />
                    </div>
                  ))}
                </div>

                <div style={{ fontSize: '10px', color: '#b5acc2', marginTop: '2px' }}>
                  {[
                    getItemDef(v.startingWeaponId)?.name,
                    getItemDef(v.startingArmorId)?.name,
                    v.startingShieldId ? getItemDef(v.startingShieldId)?.name : null,
                  ]
                    .filter(Boolean)
                    .join(' • ')}{' '}
                  ({role.roleNote})
                </div>
              </button>
            );
          })}
        </div>

        <div style={{ display: 'flex', justifyContent: 'center', gap: '12px', alignItems: 'center' }}>
          {onCancel && (
            <button
              type="button"
              onClick={onCancel}
              className="rpg-well"
              style={{
                padding: '12px 18px',
                fontSize: '11px',
                fontWeight: 600,
                color: '#c4bcd0',
                cursor: 'pointer',
              }}
            >
              DECIDE LATER
            </button>
          )}
          <button
            type="button"
            disabled={!selected}
            onClick={() => selected && onChoose(selected)}
            className={selected ? 'rpg-btn-crimson rpg-cta' : 'rpg-btn-iron'}
            style={{
              padding: '13px 34px',
              fontFamily: 'var(--font-title)',
              fontSize: '13.5px',
              fontWeight: 700,
              letterSpacing: '1.6px',
              cursor: selected ? 'pointer' : 'not-allowed',
              opacity: selected ? 1 : 0.55,
            }}
          >
            {selected
              ? `SWEAR OATH AS ${VOCATIONS[selected].name.toUpperCase()} →`
              : 'SELECT A VOCATION ABOVE'}
          </button>
        </div>
        </div>
      </div>
    </div>
  );
}

export function ShrineModal({
  hud,
  onClose,
  onBuy,
  onExtract,
  onDescend,
  onIgniteGreed,
}: {
  hud: HudSnapshot;
  onClose: () => void;
  onBuy: (itemId: string) => void;
  onExtract: () => void;
  onDescend: (extraSeals?: AbyssalSealId[]) => void;
  onIgniteGreed?: () => void;
}) {
  const [extraSeals, setExtraSeals] = useState<AbyssalSealId[]>([]);
  const totalSelectedSeals = hud.activeSeals.length + extraSeals.length;

  const toggleExtraSeal = (sealId: AbyssalSealId) => {
    if (hud.activeSeals.includes(sealId)) return;
    setExtraSeals((prev) => {
      if (prev.includes(sealId)) return prev.filter((id) => id !== sealId);
      if (hud.activeSeals.length + prev.length >= MAX_ACTIVE_SEALS) return prev;
      return [...prev, sealId];
    });
  };

  const getOwnedCount = (itemId: string) => {
    const inBag = hud.backpack.filter((s) => s.itemId === itemId).reduce((a, s) => a + s.count, 0);
    const equipped = Object.values(hud.equipment).includes(itemId);
    return { inBag, equipped };
  };

  return (
    <div style={backdropStyle}>
      <div
        className="rpg-baroque-console"
        style={{
          position: 'relative',
          width: '780px',
          maxWidth: '95vw',
          maxHeight: '92dvh',
          overflow: 'hidden',
          display: 'flex',
          flexDirection: 'column',
        }}
      >
        <BaroqueCorners size={14} />
        <div style={{ overflowY: 'auto', padding: '20px', flex: 1 }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '12px', gap: '12px', flexWrap: 'wrap' }}>
          <div>
            <div style={{ fontSize: '10px', color: '#4ade80' }}>SANCTUARY SHRINE — FLOOR -{hud.floorNumber} CLEARED</div>
            <h2 style={{ fontFamily: 'var(--font-title)', color: 'var(--ui-gold-bright)', margin: '4px 0 0', fontSize: '22px' }}>
              RESUPPLY &amp; CHOOSE YOUR FATE
            </h2>
          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
            <div className="rpg-well" style={{ padding: '5px 12px', fontSize: '14px', color: 'var(--ui-gold-bright)', borderColor: '#c89b3c' }}>
              {hud.gold} gp
            </div>
            <button
              type="button"
              onClick={onClose}
              className="rpg-icon-btn"
              style={{ width: 'auto', padding: '0 10px', fontSize: '9px' }}
              title="Return to Arena to finish collecting floor loot (ESC)"
            >
              ← BACK TO FLOOR (ESC)
            </button>
          </div>
        </div>

        <div className="rpg-well rpg-grid-2" style={{ padding: '10px', gap: '6px', maxHeight: '290px', overflowY: 'auto' }}>
          {SHRINE_ITEMS.filter((id) => !(hud.gauntlet && id === 'amulet_of_loss')).map((id) => {
            const def = getItemDef(id);
            if (!def) return null;
            const canAfford = hud.gold >= def.shopPrice;
            const { inBag, equipped } = getOwnedCount(id);
            return (
              <button
                key={id}
                type="button"
                aria-disabled={!canAfford}
                onClick={() => canAfford && onBuy(id)}
                className="rpg-frame"
                style={{
                  padding: '8px 10px',
                  textAlign: 'left',
                  cursor: canAfford ? 'pointer' : 'not-allowed',
                  opacity: canAfford ? 1 : 0.48,
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  gap: '8px',
                }}
              >
                <img
                  src={getItemIconUrl(id)}
                  alt={def.name}
                  style={{ width: '32px', height: '32px', objectFit: 'contain', flexShrink: 0 }}
                />
                <div style={{ flex: 1 }}>
                  <div style={{ fontSize: '10px', color: def.colorHex, display: 'flex', alignItems: 'center', gap: '6px', flexWrap: 'wrap' }}>
                    <span>{def.name}</span>
                    {equipped && (
                      <span style={{ fontSize: '8px', color: '#4ade80', border: '1px solid #4ade80', padding: '0 4px' }}>
                        EQUIPPED
                      </span>
                    )}
                    {inBag > 0 && (
                      <span style={{ fontSize: '8px', color: '#fef08a', background: '#262030', padding: '0 4px' }}>
                        OWNED x{inBag}
                      </span>
                    )}
                  </div>
                  <div style={{ fontFamily: 'var(--font-log)', fontSize: '14px', color: '#c4bcd0', lineHeight: 1.15 }}>
                    {def.description}
                  </div>
                </div>
                <span style={{ fontSize: '10px', color: 'var(--ui-gold-bright)', whiteSpace: 'nowrap' }}>
                  {def.shopPrice} gp
                </span>
              </button>
            );
          })}
        </div>

        <div style={{ fontSize: '11px', color: '#b5acc2', marginTop: '6px' }}>
          Sanctuary Shrines stock potions, runes, food &amp; Amulet of Loss only — chase Relics drop from Raid Bosses, Elites &amp; Cursed Strongboxes.
        </div>

        {/* Optional Mid-Run Seal Cracking before Descending Deeper (disabled in Daily Gauntlet & Pinnacle encounters!) */}
        {!hud.gauntlet && !hud.pinnacleMode && (
        <div className="rpg-well" style={{ padding: '8px 10px', marginTop: '10px', borderColor: 'rgba(239, 68, 68, 0.45)' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '6px', flexWrap: 'wrap', gap: '6px' }}>
            <span style={{ fontSize: '10px', fontWeight: 700, color: '#fca5a5', letterSpacing: '0.8px' }}>
              CRACK LETHAL CURSED SEALS FOR FLOOR -{hud.floorNumber + 1} ({totalSelectedSeals}/{MAX_ACTIVE_SEALS})
            </span>
            <span style={{ fontSize: '10px', color: '#f0c75e' }}>Zero Hidden Buffs • Pure Risk for +GP / +XP / +Uniques</span>
          </div>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(134px, 1fr))', gap: '6px' }}>
            {ABYSSAL_SEAL_LIST.map((seal) => {
              const alreadyActive = hud.activeSeals.includes(seal.id);
              const pending = extraSeals.includes(seal.id);
              const maxed = !alreadyActive && !pending && totalSelectedSeals >= MAX_ACTIVE_SEALS;
              return (
                <button
                  key={seal.id}
                  type="button"
                  disabled={alreadyActive || maxed}
                  onClick={() => toggleExtraSeal(seal.id)}
                  title={`${seal.name}: ${seal.penalty} | ${seal.twist}`}
                  className={alreadyActive || pending ? 'rpg-gold-frame' : 'rpg-frame'}
                  style={{
                    padding: '6px 7px',
                    textAlign: 'left',
                    cursor: alreadyActive || maxed ? 'default' : 'pointer',
                    opacity: maxed ? 0.42 : 1,
                    borderColor: alreadyActive || pending ? seal.accentColor : undefined,
                    background:
                      alreadyActive || pending
                        ? 'rgba(127, 29, 29, 0.35)'
                        : 'rgba(15, 13, 11, 0.92)',
                  }}
                >
                  <div style={{ fontSize: '10px', fontWeight: 700, color: alreadyActive || pending ? '#e6c16c' : seal.accentColor }}>
                    {alreadyActive ? '✓ ' : pending ? '+ ' : ''}{seal.shortLabel}
                  </div>
                  <div style={{ fontSize: '9.5px', color: '#d4c6ae', marginTop: '2px', lineHeight: 1.2 }}>
                    {seal.penalty}
                  </div>
                  <div style={{ fontSize: '9.5px', color: '#d4a857', marginTop: '2px' }}>
                    +{Math.round(seal.goldBonus * 100)}% GP • +{Math.round(seal.rareLootBonus * 100)}% Relics
                  </div>
                </button>
              );
            })}
          </div>
        </div>
        )}

        {/* Double-or-Nothing Extraction Greed Altar (35s Shrinking Crimson Ring!) */}
        {!hud.gauntlet && !hud.pinnacleMode && !hud.greedAltar.completed && onIgniteGreed && (
          <div
            className="rpg-well"
            style={{
              padding: '10px 12px',
              marginTop: '10px',
              borderColor: 'rgba(220, 38, 38, 0.72)',
              background:
                'linear-gradient(90deg, rgba(127, 29, 29, 0.36) 0%, rgba(18, 12, 12, 0.96) 55%, rgba(120, 53, 15, 0.32) 100%)',
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
              gap: '12px',
              flexWrap: 'wrap',
            }}
          >
            <div style={{ flex: '1 1 320px' }}>
              <div style={{ fontFamily: 'var(--font-title)', fontSize: '12.5px', fontWeight: 700, color: '#fca5a5', letterSpacing: '0.8px' }}>
                DOUBLE-OR-NOTHING GREED ALTAR (35s BLOOD RING)
              </div>
              <div style={{ fontFamily: 'var(--font-log)', fontSize: '14px', color: '#e6dcc8', marginTop: '2px', lineHeight: 1.22 }}>
                Ignite a shrinking crimson arena for 35s against nonstop Elites. Survive for{' '}
                <strong style={{ color: '#fef08a' }}>2× Run Gold + Guaranteed Class Unique + 1 Abyssal Seal Key</strong> — or fall and lose everything!
              </div>
            </div>
            <button
              type="button"
              onClick={onIgniteGreed}
              className="rpg-btn-crimson rpg-cta"
              style={{
                padding: '9px 14px',
                fontFamily: 'var(--font-title)',
                fontSize: '11px',
                fontWeight: 700,
                letterSpacing: '0.8px',
                whiteSpace: 'nowrap',
              }}
            >
              IGNITE GREED ALTAR →
            </button>
          </div>
        )}

        <div className={hud.pinnacleMode ? '' : 'rpg-grid-2'} style={{ gap: '12px', marginTop: '12px' }}>
          <button
            type="button"
            onClick={onExtract}
            className="rpg-btn-brass rpg-cta"
            style={{
              width: hud.pinnacleMode ? '100%' : undefined,
              padding: '14px',
              background: 'linear-gradient(180deg, #24573a 0%, #163b26 100%)',
              borderColor: '#5b9a72',
              color: '#e6f5ea',
              fontSize: '12px',
            }}
          >
            <span style={{ display: 'inline-flex', alignItems: 'center', gap: '7px' }}>
              <StarIcon size={13} color="#72b586" />
              {hud.pinnacleMode ? 'CLAIM PINNACLE VICTORY & EXTRACT TO TEMPLE' : 'EXTRACT TO TEMPLE DEPOT'}
            </span>
            <div style={{ fontFamily: 'var(--font-log)', fontSize: '14px', marginTop: '4px', color: '#c4e6cd' }}>
              Bank all Gold, Class Uniques, Boss Embers &amp; Abyssal Keys safely.
            </div>
          </button>

          {!hud.pinnacleMode && (
            <button
              type="button"
              onClick={() => onDescend(extraSeals.length > 0 ? extraSeals : undefined)}
              className="rpg-btn-crimson rpg-cta"
              style={{
                padding: '14px',
                fontSize: '12px',
              }}
            >
              <span style={{ display: 'inline-flex', alignItems: 'center', gap: '7px' }}>
                <SkullIcon size={13} color="#f0d794" />
                DESCEND TO FLOOR -{hud.floorNumber + 1}:{' '}
                {hud.floorNumber < 4
                  ? getFloorDef(hud.floorNumber + 1).name.toUpperCase()
                  : `ABYSSAL DEPTHS`}
              </span>
              <div style={{ fontFamily: 'var(--font-log)', fontSize: '14px', marginTop: '4px', color: '#f2ccc4' }}>
                Ironman Delve Streak ×{hud.delveStreak + 1}: +{(hud.delveStreak + 1) * 25}% Gold, +{(hud.delveStreak + 1) * 20}% Rare Relics
                {hud.floorNumber + 1 >= 3 ? ' & +1 Bonus Boss Ember' : ''}
              </div>
            </button>
          )}
        </div>
        </div>
      </div>
    </div>
  );
}

const PAUSE_SLOTS: EquipmentSlot[] = ['amulet', 'ring', 'boots', 'weapon', 'armor', 'shield'];

export function PauseModal({
  hud,
  heroName,
  settings,
  onUpdateSettings,
  onResume,
  onAbandon,
}: {
  hud: HudSnapshot;
  heroName?: string;
  settings: UserSettings;
  onUpdateSettings: (patch: Partial<UserSettings>) => void;
  onResume: () => void;
  onAbandon: () => void;
}) {
  const [tab, setTab] = useState<'hero' | 'controls' | 'expedition'>('hero');
  const [confirmAbandon, setConfirmAbandon] = useState(false);
  const hasAoL = hud.stats.protectsLootOnDeath;
  const vocDef = VOCATIONS[hud.vocationId];
  const displayTitle = hud.isPromoted ? vocDef.promotedName : vocDef.name;
  const activeMasteries = Object.entries(hud.upgradeStacks).filter(([, c]) => c > 0);
  const hpPct = Math.max(0, Math.min(100, (hud.hp / Math.max(1, hud.maxHp)) * 100));
  const mpPct = Math.max(0, Math.min(100, (hud.mana / Math.max(1, hud.maxMana)) * 100));

  return (
    <div style={tarotBackdropStyle}>
      <div
        className="rpg-baroque-console"
        style={{
          position: 'relative',
          width: '760px',
          maxWidth: '95vw',
          maxHeight: '92dvh',
          overflow: 'hidden',
          display: 'flex',
          flexDirection: 'column',
        }}
      >
        <BaroqueCorners size={16} />
        <div
          style={{
            overflowY: 'auto',
            padding: '18px 20px 18px',
            display: 'flex',
            flexDirection: 'column',
            gap: '14px',
            flex: 1,
          }}
        >

        {/* Illustrated Cathedral Header Banner */}
        <div
          className="rpg-window-banner"
          style={{
            backgroundImage: 'url(assets/sanctuary/character_hall_bg.jpg)',
            padding: '14px 16px',
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            gap: '14px',
            flexWrap: 'wrap',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: '14px' }}>
            <div
              className="rpg-medallion"
              style={{
                width: '62px',
                height: '62px',
                display: 'grid',
                placeItems: 'center',
                flexShrink: 0,
              }}
            >
              <img
                src={`assets/sprites/${hud.vocationId}.png`}
                alt={vocDef.name}
                style={{ width: '54px', height: '54px', objectFit: 'contain' }}
              />
            </div>
            <div>
              <div style={{ fontSize: '10px', fontWeight: 700, letterSpacing: '2px', color: '#f3d078' }}>
                EXPEDITION PAUSED • FLOOR -{hud.floorNumber} ({hud.floorName.toUpperCase()})
              </div>
              <h2
                style={{
                  fontFamily: 'var(--font-title)',
                  color: '#fff6d6',
                  margin: '2px 0 6px',
                  fontSize: '26px',
                  letterSpacing: '1.2px',
                  lineHeight: 1.05,
                }}
              >
                {heroName ? `${heroName} — ` : ''}Lv.{hud.level} {displayTitle}
              </h2>
              <div style={{ display: 'flex', gap: '10px', alignItems: 'center', flexWrap: 'wrap' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '6px', fontSize: '11px', color: '#fca5a5' }}>
                  <span>HP</span>
                  <div className="rpg-bar-track" style={{ width: '92px', height: '7px' }}>
                    <div style={{ width: `${hpPct}%`, height: '100%', background: 'linear-gradient(90deg, #991b1b, #ef4444)' }} />
                  </div>
                  <strong style={{ color: '#fff' }}>{hud.hp}/{hud.maxHp}</strong>
                </div>
                <div style={{ display: 'flex', alignItems: 'center', gap: '6px', fontSize: '11px', color: '#93c5fd' }}>
                  <span>MP</span>
                  <div className="rpg-bar-track" style={{ width: '92px', height: '7px' }}>
                    <div style={{ width: `${mpPct}%`, height: '100%', background: 'linear-gradient(90deg, #1d4ed8, #3b82f6)' }} />
                  </div>
                  <strong style={{ color: '#fff' }}>{hud.mana}/{hud.maxMana}</strong>
                </div>
              </div>
            </div>
          </div>

          <button
            type="button"
            onClick={onResume}
            className="rpg-gold-frame rpg-cta"
            style={{
              padding: '10px 18px',
              background: 'linear-gradient(180deg, #3c3024 0%, #1d1614 100%)',
              color: '#fef08a',
              fontFamily: 'var(--font-title)',
              fontSize: '14px',
              fontWeight: 700,
              letterSpacing: '1px',
              cursor: 'pointer',
            }}
          >
            RESUME (ESC)
          </button>
        </div>

        {/* 3-Tab Gothic Tome Selector */}
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: '8px' }}>
          {(
            [
              { id: 'hero' as const, label: 'HERO & GEAR SHEET' },
              { id: 'controls' as const, label: 'AUDIO & CONTROLS' },
              { id: 'expedition' as const, label: 'EXPEDITION & FORFEIT' },
            ]
          ).map((t) => {
            const active = tab === t.id;
            return (
              <button
                key={t.id}
                type="button"
                onClick={() => setTab(t.id)}
                className={active ? 'rpg-btn-brass' : 'rpg-btn-iron'}
                style={{
                  padding: '9px 10px',
                  fontFamily: 'var(--font-title)',
                  fontSize: '12px',
                  fontWeight: 700,
                  letterSpacing: '0.8px',
                }}
              >
                {t.label}
              </button>
            );
          })}
        </div>

        {/* TAB 1: HERO & GEAR SHEET */}
        {tab === 'hero' && (
          <div className="rpg-grid-2" style={{ gap: '12px' }}>
            <div className="rpg-iron-panel" style={{ padding: '14px', display: 'flex', flexDirection: 'column', gap: '10px' }}>
              <div style={{ fontFamily: 'var(--font-title)', fontSize: '14px', color: '#f3d078', letterSpacing: '1px' }}>
                COMBAT ATTRIBUTES &amp; RESISTANCES
              </div>
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '6px', fontSize: '12px' }}>
                <div className="rpg-well" style={{ padding: '6px 9px', display: 'flex', justifyContent: 'space-between' }}>
                  <span style={{ color: '#c4bcd0' }}>Melee</span>
                  <strong style={{ color: '#f87171' }}>{hud.stats.meleeSkill}</strong>
                </div>
                <div className="rpg-well" style={{ padding: '6px 9px', display: 'flex', justifyContent: 'space-between' }}>
                  <span style={{ color: '#c4bcd0' }}>Distance</span>
                  <strong style={{ color: '#facc15' }}>{hud.stats.distanceSkill}</strong>
                </div>
                <div className="rpg-well" style={{ padding: '6px 9px', display: 'flex', justifyContent: 'space-between' }}>
                  <span style={{ color: '#c4bcd0' }}>Shielding</span>
                  <strong style={{ color: '#cbd5e1' }}>{hud.stats.shieldingSkill}</strong>
                </div>
                <div className="rpg-well" style={{ padding: '6px 9px', display: 'flex', justifyContent: 'space-between' }}>
                  <span style={{ color: '#c4bcd0' }}>Magic Level</span>
                  <strong style={{ color: '#c084fc' }}>{hud.stats.magicLevel}</strong>
                </div>
                <div className="rpg-well" style={{ padding: '6px 9px', display: 'flex', justifyContent: 'space-between' }}>
                  <span style={{ color: '#c4bcd0' }}>Armor / Def</span>
                  <strong style={{ color: '#fff' }}>{hud.stats.armor} / {hud.stats.shieldDef}</strong>
                </div>
                <div className="rpg-well" style={{ padding: '6px 9px', display: 'flex', justifyContent: 'space-between' }}>
                  <span style={{ color: '#c4bcd0' }}>Crit / Speed</span>
                  <strong style={{ color: '#38bdf8' }}>{Math.round(hud.stats.critChance * 100)}% • {Math.round(hud.stats.speed)}</strong>
                </div>
              </div>

              <div className="rpg-well" style={{ padding: '8px 10px', display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: '6px', fontSize: '11px' }}>
                <span style={{ color: '#fb923c' }}>Fire: <strong>{Math.round(hud.stats.fireResist * 100)}%</strong></span>
                <span style={{ color: '#4ade80' }}>Earth: <strong>{Math.round(hud.stats.earthResist * 100)}%</strong></span>
                <span style={{ color: '#e2e8f0' }}>Phys: <strong>{Math.round(hud.stats.physicalResist * 100)}%</strong></span>
                <span style={{ color: '#c084fc' }}>Death: <strong>{Math.round(hud.stats.deathResist * 100)}%</strong></span>
                <span style={{ color: '#38bdf8' }}>Energy: <strong>{Math.round(hud.stats.energyResist * 100)}%</strong></span>
              </div>

              {hud.activeBlessings.length > 0 && (
                <div className="rpg-well" style={{ padding: '8px 10px', display: 'flex', flexWrap: 'wrap', gap: '6px' }}>
                  {hud.activeBlessings.map((bid) => (
                    <span key={bid} style={{ fontSize: '10px', fontWeight: 700, color: BLESSINGS[bid].accentColor, border: `1px solid ${BLESSINGS[bid].accentColor}`, padding: '2px 7px', borderRadius: '4px' }}>
                      {BLESSINGS[bid].name}
                    </span>
                  ))}
                </div>
              )}
            </div>

            <div className="rpg-iron-panel" style={{ padding: '14px', display: 'flex', flexDirection: 'column', gap: '10px' }}>
              <div style={{ fontFamily: 'var(--font-title)', fontSize: '14px', color: '#f3d078', letterSpacing: '1px' }}>
                EQUIPPED RELICS &amp; MASTERIES
              </div>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: '6px' }}>
                {PAUSE_SLOTS.map((slot) => {
                  const itemId = hud.equipment[slot];
                  const def = itemId ? getItemDef(itemId) : undefined;
                  return (
                    <div
                      key={slot}
                      className="rpg-slot"
                      title={def ? `${def.name}: ${def.description}` : `Empty ${slot}`}
                      style={{
                        height: '52px',
                        display: 'flex',
                        flexDirection: 'column',
                        alignItems: 'center',
                        justifyContent: 'center',
                        gap: '2px',
                        padding: '4px',
                      }}
                    >
                      {def ? (
                        <>
                          <img src={getItemIconUrl(def.id)} alt={def.name} style={{ width: '28px', height: '28px', objectFit: 'contain' }} />
                          <span style={{ fontSize: '8.5px', color: def.colorHex, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis', maxWidth: '100%' }}>
                            {def.name}
                          </span>
                        </>
                      ) : (
                        <span style={{ fontSize: '9px', color: '#7c728d' }}>{slot.toUpperCase()}</span>
                      )}
                    </div>
                  );
                })}
              </div>

              <div className="rpg-well" style={{ padding: '8px 10px', flex: 1, maxHeight: '118px', overflowY: 'auto' }}>
                <div style={{ fontSize: '10px', fontWeight: 700, color: '#f3d078', marginBottom: '4px' }}>
                  ARCANA MASTERIES ({activeMasteries.length})
                </div>
                {activeMasteries.length === 0 ? (
                  <div style={{ fontSize: '12px', color: '#9c92aa' }}>Advance levels to inscribe Gothic Masteries.</div>
                ) : (
                  activeMasteries.map(([uid, count]) => {
                    const def = UPGRADES.find((u) => u.id === uid);
                    return (
                      <div key={uid} style={{ display: 'flex', justifyContent: 'space-between', fontSize: '12px', color: '#e2dce9', marginBottom: '2px' }}>
                        <span>{def?.name ?? uid}</span>
                        <span style={{ color: '#f0c75e' }}>{'★'.repeat(count)}</span>
                      </div>
                    );
                  })
                )}
              </div>
            </div>
          </div>
        )}

        {/* TAB 2: AUDIO & CONTROLS */}
        {tab === 'controls' && (
          <div className="rpg-grid-2" style={{ gap: '12px' }}>
            <div className="rpg-iron-panel" style={{ padding: '14px', display: 'flex', flexDirection: 'column', gap: '9px', fontSize: '11px' }}>
              <div style={{ fontFamily: 'var(--font-title)', fontSize: '14px', color: '#f3d078', letterSpacing: '1px' }}>
                AUDIO &amp; COMBAT FEEL
              </div>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <span>SFX AUDIO</span>
                <TogglePill active={!settings.muted} onClick={() => onUpdateSettings({ muted: !settings.muted })} />
              </div>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '10px' }}>
                <span>SFX ({Math.round(settings.sfxVolume * 100)}%)</span>
                <input
                  type="range"
                  min={0}
                  max={1}
                  step={0.05}
                  value={settings.sfxVolume}
                  onChange={(e) => onUpdateSettings({ sfxVolume: Number(e.target.value) })}
                  style={{ width: '130px', accentColor: '#c89b3c', cursor: 'pointer' }}
                />
              </div>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <span>DUNGEON MUSIC</span>
                <TogglePill active={!settings.musicMuted} onClick={() => onUpdateSettings({ musicMuted: !settings.musicMuted })} />
              </div>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '10px' }}>
                <span>MUSIC ({Math.round(settings.musicVolume * 100)}%)</span>
                <input
                  type="range"
                  min={0}
                  max={1}
                  step={0.05}
                  value={settings.musicVolume}
                  onChange={(e) => onUpdateSettings({ musicVolume: Number(e.target.value) })}
                  style={{ width: '130px', accentColor: '#c89b3c', cursor: 'pointer' }}
                />
              </div>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <span>CAMERA SHAKE</span>
                <TogglePill active={settings.screenShake} onClick={() => onUpdateSettings({ screenShake: !settings.screenShake })} />
              </div>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <span>HEAVY SPELL HIT-STOP</span>
                <TogglePill active={settings.hitStop} onClick={() => onUpdateSettings({ hitStop: !settings.hitStop })} />
              </div>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <span>REDUCED MOTION</span>
                <TogglePill
                  active={settings.reducedMotion}
                  onClick={() => onUpdateSettings({ reducedMotion: !settings.reducedMotion })}
                />
              </div>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <span>AUTO-LOCK NEAREST</span>
                <TogglePill active={settings.autoLockTarget} onClick={() => onUpdateSettings({ autoLockTarget: !settings.autoLockTarget })} />
              </div>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <span>SHOW HAUNTED GHOSTS</span>
                <TogglePill
                  active={settings.showHauntedGhosts}
                  onClick={() => onUpdateSettings({ showHauntedGhosts: !settings.showHauntedGhosts })}
                />
              </div>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <span>KEYBIND PRESET</span>
                <div style={{ display: 'flex', gap: '4px' }}>
                  {([
                    ['classic', 'CLASSIC (1-8)'],
                    ['compact', 'COMPACT (QERF)'],
                  ] as const).map(([presetId, label]) => (
                    <button
                      key={presetId}
                      type="button"
                      onClick={() => onUpdateSettings({ keybindPreset: presetId })}
                      className="rpg-frame"
                      style={{
                        padding: '3px 7px',
                        fontSize: '9px',
                        cursor: 'pointer',
                        color: (settings.keybindPreset ?? 'classic') === presetId ? '#fef08a' : '#9c92aa',
                        borderColor: (settings.keybindPreset ?? 'classic') === presetId ? '#f0c75e' : '#4a4357',
                        background:
                          (settings.keybindPreset ?? 'classic') === presetId
                            ? 'rgba(200, 155, 60, 0.25)'
                            : '#120f17',
                      }}
                    >
                      {label}
                    </button>
                  ))}
                </div>
              </div>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <span>LOOT FILTER</span>
                <div style={{ display: 'flex', gap: '4px' }}>
                  {([
                    ['all', 'ALL'],
                    ['hide_common', 'NO COMMON'],
                    ['rare_plus', 'RARE+'],
                  ] as const).map(([mode, label]) => (
                    <button
                      key={mode}
                      type="button"
                      onClick={() => onUpdateSettings({ lootFilter: mode })}
                      className="rpg-frame"
                      style={{
                        padding: '3px 7px',
                        fontSize: '9px',
                        cursor: 'pointer',
                        color: (settings.lootFilter ?? 'all') === mode ? '#fef08a' : '#9c92aa',
                        borderColor: (settings.lootFilter ?? 'all') === mode ? '#f0c75e' : '#4a4357',
                        background: (settings.lootFilter ?? 'all') === mode ? 'rgba(200, 155, 60, 0.25)' : '#120f17',
                      }}
                    >
                      {label}
                    </button>
                  ))}
                </div>
              </div>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <span>TOUCH CONTROLS</span>
                <div style={{ display: 'flex', gap: '4px' }}>
                  {(['auto', 'on', 'off'] as const).map((m) => (
                    <button
                      key={m}
                      type="button"
                      onClick={() => onUpdateSettings({ touchControlsMode: m })}
                      className="rpg-frame"
                      style={{
                        padding: '3px 7px',
                        fontSize: '9px',
                        cursor: 'pointer',
                        color: settings.touchControlsMode === m ? '#fef08a' : '#9c92aa',
                        borderColor: settings.touchControlsMode === m ? '#f0c75e' : '#4a4357',
                        background: settings.touchControlsMode === m ? 'rgba(200, 155, 60, 0.25)' : '#120f17',
                      }}
                    >
                      {m.toUpperCase()}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            <div className="rpg-iron-panel" style={{ padding: '14px', display: 'flex', flexDirection: 'column', gap: '7px' }}>
              <div style={{ fontFamily: 'var(--font-title)', fontSize: '14px', color: '#f3d078', letterSpacing: '1px' }}>
                KEYBINDINGS &amp; TACTICS ({settings.keybindPreset === 'compact' ? 'COMPACT ARPG' : 'CLASSIC 1–8'})
              </div>
              {(settings.keybindPreset === 'compact'
                ? [
                    ['WASD / Arrows', 'Move hero smoothly'],
                    ['LMB / TAB', 'Lock & cycle enemy'],
                    ['1–4 • Q E R F', 'Core & Heavy Vocation spells around WASD'],
                    ['SPACE / RMB', 'Primary Healing spell'],
                    ['V • G • SHIFT', 'Purify • Radiant Lantern (+8% Crit) • Haste'],
                    ['Z / X', 'Health & Mana Potions'],
                    ['C • 5–8 • B', 'Fireball, Wall & Bonus Runes • Ring Swap'],
                    ['Walk / T / Click', 'Walk onto Shrines; stand 0.6s or [T] on Chests & Graves'],
                    ['ENTER', 'Toggle Catacombs Chat on / off'],
                  ]
                : [
                    ['WASD / Arrows', 'Move hero smoothly'],
                    ['LMB / TAB', 'Lock & cycle enemy'],
                    ['1 – 8', 'Vocation spells (fires at locked enemy)'],
                    ['SPACE / RMB', 'Primary Healing spell'],
                    ['V • F • SHIFT', 'Purify • Radiant Lantern (+8% Crit) • Haste'],
                    ['Q / E', 'Health & Mana Potions'],
                    ['Z X C G B • R', 'Runes (smart auto-aim on keyboard-only) • Ring Swap'],
                    ['Walk / T / Click', 'Walk onto Shrines; stand 0.6s or [T] on Chests & Graves'],
                    ['ENTER', 'Toggle Catacombs Chat on / off'],
                  ]
              ).map(([k, desc]) => (
                <div key={k} className="rpg-well" style={{ padding: '5px 8px', display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '8px', fontSize: '11px' }}>
                  <span className="rpg-keycap" style={{ fontSize: '9.5px', whiteSpace: 'nowrap' }}>{k}</span>
                  <span style={{ color: '#dcd5e6', textAlign: 'right' }}>{desc}</span>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* TAB 3: EXPEDITION & FORFEIT */}
        {tab === 'expedition' && (
          <div className="rpg-iron-panel" style={{ padding: '16px', display: 'flex', flexDirection: 'column', gap: '12px' }}>
            <div className="rpg-grid-4" style={{ gap: '8px', textAlign: 'center' }}>
              <div className="rpg-well" style={{ padding: '10px' }}>
                <div style={{ fontSize: '10px', color: '#b5acc2' }}>FLOOR</div>
                <div style={{ fontFamily: 'var(--font-title)', fontSize: '20px', color: '#fef08a' }}>-{hud.floorNumber}</div>
              </div>
              <div className="rpg-well" style={{ padding: '10px' }}>
                <div style={{ fontSize: '10px', color: '#b5acc2' }}>MONSTERS SLAIN</div>
                <div style={{ fontFamily: 'var(--font-title)', fontSize: '20px', color: '#fff' }}>{hud.kills}</div>
              </div>
              <div className="rpg-well" style={{ padding: '10px' }}>
                <div style={{ fontSize: '10px', color: '#b5acc2' }}>UNBANKED GOLD</div>
                <div style={{ fontFamily: 'var(--font-title)', fontSize: '20px', color: '#f0c75e' }}>{hud.gold} gp</div>
              </div>
              <div className="rpg-well" style={{ padding: '10px' }}>
                <div style={{ fontSize: '10px', color: '#b5acc2' }}>PROTECTION</div>
                <div style={{ fontFamily: 'var(--font-title)', fontSize: '16px', color: hasAoL ? '#4ade80' : '#f87171', marginTop: '3px' }}>
                  {hasAoL ? 'AMULET OF LOSS' : 'UNPROTECTED'}
                </div>
              </div>
            </div>

            <div className="rpg-well" style={{ padding: '10px 14px', borderColor: hud.gauntlet ? '#facc15' : hasAoL ? '#4ade80' : '#ef4444', fontSize: '12.5px', color: hud.gauntlet ? '#fef08a' : hasAoL ? '#dcfce7' : '#fecaca', lineHeight: 1.4 }}>
              {hud.gauntlet
                ? 'DAILY GAUNTLET — ZERO VAULT RISK: Abandoning ends this Gauntlet attempt and scores your progress so far without risking your Vault gear, Temple Blessings, or Forge Imbuements.'
                : hasAoL
                  ? 'Your Amulet of Loss will shatter if you abandon or fall, saving equipped gear, backpack, and active Forge Imbuements back to Ashgate Depot (10% current-level XP penalty; Level preserved).'
                  : 'HARDCORE WARNING: Abandoning counts as death — all carried gear, backpack loot, unbanked Gold, and active Forge Imbuements will be permanently destroyed (10% current-level XP penalty; Level preserved).'}
            </div>

            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '10px' }}>
              <button
                type="button"
                onClick={onResume}
                className="rpg-gold-frame rpg-cta"
                style={{ flex: 1, padding: '11px', color: '#fef08a', fontFamily: 'var(--font-title)', fontSize: '14px', fontWeight: 700, cursor: 'pointer' }}
              >
                RETURN TO BATTLE (ESC)
              </button>
              {!confirmAbandon ? (
                <button
                  type="button"
                  onClick={() => setConfirmAbandon(true)}
                  className="rpg-frame rpg-cta"
                  style={{ padding: '11px 18px', color: '#f87171', fontSize: '12px', fontWeight: 700, cursor: 'pointer' }}
                >
                  ABANDON EXPEDITION
                </button>
              ) : (
                <button
                  type="button"
                  onClick={onAbandon}
                  className="rpg-gold-frame rpg-cta"
                  style={{
                    padding: '11px 18px',
                    background: 'linear-gradient(180deg, #991b1b 0%, #5c1111 100%)',
                    color: '#fef08a',
                    fontSize: '12px',
                    fontWeight: 700,
                    cursor: 'pointer',
                  }}
                >
                  CONFIRM FORFEIT
                </button>
              )}
            </div>
          </div>
        )}
        </div>
      </div>
    </div>
  );
}

function TogglePill({ active, onClick }: { active: boolean; onClick: () => void }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="rpg-frame"
      style={{
        padding: '3px 10px',
        fontSize: '9px',
        cursor: 'pointer',
        color: active ? '#4ade80' : '#9c92aa',
        borderColor: active ? '#4ade80' : '#4a4357',
        background: active ? 'rgba(20, 83, 45, 0.45)' : '#120f17',
      }}
    >
      {active ? 'ON' : 'OFF'}
    </button>
  );
}

export function TombstoneChoiceModal({
  grave,
  currentKarma,
  onChoose,
}: {
  grave: FallenHeroGrave;
  currentKarma: number;
  onChoose: (choice: 'plunder' | 'consecrate') => void;
}) {
  const relicDef = getItemDef(grave.droppedItemId);
  const nextKarma = currentKarma + 1;
  const nextTier = getKarmaTier(nextKarma);

  return (
    <div style={tarotBackdropStyle}>
      <div
        className="rpg-baroque-console"
        style={{
          position: 'relative',
          width: '680px',
          maxWidth: '94vw',
          maxHeight: '92dvh',
          overflow: 'hidden',
          display: 'flex',
          flexDirection: 'column',
          boxShadow: '0 0 56px rgba(123, 167, 207, 0.16), 0 24px 60px rgba(0,0,0,0.94)',
        }}
      >
        <BaroqueCorners size={14} />
        <div style={{ overflowY: 'auto', padding: '22px 24px', flex: 1 }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '16px', marginBottom: '16px' }}>
          <div
            className="rpg-slot"
            style={{
              width: '74px',
              height: '74px',
              flexShrink: 0,
              display: 'grid',
              placeItems: 'center',
              borderColor: '#7ba7cf',
              background: 'radial-gradient(circle, rgba(62, 103, 140, 0.25) 0%, #0d0b0a 85%)',
            }}
          >
            <img
              src="assets/props/prop_tombstone.png"
              alt="Fallen Hero Tombstone"
              style={{ width: '62px', height: '62px', objectFit: 'contain' }}
            />
          </div>
          <div>
            <div style={{ fontSize: '10.5px', fontWeight: 700, letterSpacing: '2px', color: '#7ba7cf' }}>
              FALLEN HERO TOMBSTONE AVENGED
            </div>
            <h2 style={{ fontFamily: 'var(--font-title)', fontSize: '25px', color: '#e6c16c', margin: '3px 0 2px' }}>
              HERE FELL {grave.heroName.toUpperCase()}
            </h2>
            <div style={{ fontFamily: 'var(--font-log)', fontSize: '15px', color: '#d4c6ae' }}>
              Lv.{grave.level} {VOCATIONS[grave.vocationId].name} • Slain by{' '}
              <strong style={{ color: '#de786d' }}>{grave.killerName}</strong>
              {grave.isRemotePlayer && (
                <span style={{ color: '#72b586', marginLeft: '6px' }}>(Live Hall Hero)</span>
              )}
            </div>
          </div>
        </div>

        <div className="rpg-grid-2" style={{ gap: '12px' }}>
          <button
            type="button"
            onClick={() => onChoose('plunder')}
            className="rpg-tarot-card"
            style={{
              padding: '16px',
              textAlign: 'left',
              cursor: 'pointer',
              borderColor: '#de8747',
              display: 'flex',
              flexDirection: 'column',
              gap: '8px',
            }}
          >
            <div style={{ fontFamily: 'var(--font-title)', fontSize: '15px', fontWeight: 700, color: '#de8747' }}>
              PLUNDER THE GRAVE
            </div>
            {relicDef && (
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                <img
                  src={getItemIconUrl(relicDef.id)}
                  alt={relicDef.name}
                  style={{ width: '32px', height: '32px', objectFit: 'contain' }}
                />
                <div>
                  <div style={{ fontSize: '12px', fontWeight: 700, color: relicDef.colorHex }}>
                    {relicDef.name}
                  </div>
                  <div style={{ fontSize: '11px', color: '#d4a857' }}>+ {grave.goldValue} gp</div>
                </div>
              </div>
            )}
            <div style={{ fontFamily: 'var(--font-log)', fontSize: '14px', color: '#d4c6ae', lineHeight: 1.3 }}>
              Claim their dropped chase Relic and Gold coins immediately onto the dungeon floor.
            </div>
          </button>

          <button
            type="button"
            onClick={() => onChoose('consecrate')}
            className="rpg-tarot-card"
            style={{
              padding: '16px',
              textAlign: 'left',
              cursor: 'pointer',
              borderColor: '#d4a857',
              background:
                'radial-gradient(ellipse at 50% 0%, rgba(212, 168, 87, 0.16) 0%, rgba(18, 15, 12, 0.97) 65%)',
              display: 'flex',
              flexDirection: 'column',
              gap: '8px',
            }}
          >
            <div style={{ fontFamily: 'var(--font-title)', fontSize: '15px', fontWeight: 700, color: '#e6c16c' }}>
              CONSECRATE THE GRAVE
            </div>
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
              <img
                src="assets/props/prop_tombstone_consecrated.png"
                alt="Consecrated"
                style={{ width: '32px', height: '32px', objectFit: 'contain' }}
              />
              <div style={{ fontSize: '11.5px', color: '#72b586', fontWeight: 700 }}>
                +50% HP &amp; MP • Bonus XP • +1 Karma
              </div>
            </div>
            <div style={{ fontFamily: 'var(--font-log)', fontSize: '14px', color: '#d4c6ae', lineHeight: 1.3 }}>
              Honor the fallen for a Sanctuary blessing ({nextKarma} Karma
              {nextTier ? ` • ${nextTier.title}` : ''})
              {grave.isRemotePlayer
                ? ` and send ${Math.round(grave.goldValue * 0.5)} gp tribute back to ${grave.heroName}'s Depot.`
                : nextKarma < 5
                  ? ' and unlock the golden Soul Warden Sanctuary Halo at 5 Karma.'
                  : nextKarma < 15
                    ? ` (${15 - nextKarma} more Karma to unlock Saint of Ashgate +5% Fountain Heal).`
                    : ' — Saint of Ashgate blessing active (+5% Healing Fountain efficacy).'}
            </div>
          </button>
        </div>
        </div>
      </div>
    </div>
  );
}

export function PinnacleRewardModal({
  hud,
  onClaim,
}: {
  hud: HudSnapshot;
  onClaim: (itemId: string) => void;
}) {
  return (
    <div style={tarotBackdropStyle}>
      <div
        className="rpg-baroque-console"
        style={{
          position: 'relative',
          width: '880px',
          maxWidth: '95vw',
          maxHeight: '93dvh',
          overflow: 'hidden',
          display: 'flex',
          flexDirection: 'column',
          boxShadow: '0 0 80px rgba(251, 191, 36, 0.28), 0 26px 64px rgba(0,0,0,0.96)',
        }}
      >
        <BaroqueCorners size={16} />
        <div style={{ overflowY: 'auto', padding: '24px 26px', flex: 1 }}>
          <div style={{ textAlign: 'center', marginBottom: '18px' }}>
            <div style={{ fontSize: '11px', fontWeight: 700, letterSpacing: '2.6px', color: '#fbbf24' }}>
              PINNACLE VICTORY • THE DEMON CRUCIBLE CONQUERED
            </div>
            <h2
              style={{
                fontFamily: 'var(--font-title)',
                fontSize: '28px',
                color: '#fef08a',
                margin: '4px 0 6px',
                letterSpacing: '1.8px',
                textShadow: '0 3px 12px rgba(0,0,0,0.92)',
              }}
            >
              CLAIM YOUR BUILD-DEFINING CLASS UNIQUE
            </h2>
            <p style={{ fontFamily: 'var(--font-log)', fontSize: '16px', color: '#d8d0e4', margin: 0 }}>
              Choose 1 of 3 mythic relics forged for the <strong style={{ color: '#fef08a' }}>{VOCATIONS[hud.vocationId].name}</strong> — plus{' '}
              <strong style={{ color: '#fb923c' }}>+2 Boss Embers</strong> and the{' '}
              <strong style={{ color: '#86efac' }}>&lt;Crucible Champion&gt;</strong> title!
            </p>
          </div>

          <div className="rpg-grid-3" style={{ gap: '14px' }}>
            {hud.pinnacleRewardChoices.map((itemId) => {
              const def = getItemDef(itemId);
              if (!def) return null;
              return (
                <button
                  key={itemId}
                  type="button"
                  onClick={() => onClaim(itemId)}
                  className="rpg-tarot-card"
                  style={{
                    padding: '18px 15px 16px',
                    textAlign: 'left',
                    cursor: 'pointer',
                    display: 'flex',
                    flexDirection: 'column',
                    gap: '10px',
                    borderColor: '#fbbf24',
                    background:
                      'radial-gradient(ellipse at 50% 0%, rgba(251, 191, 36, 0.2) 0%, rgba(24, 18, 12, 0.97) 58%, rgba(12, 10, 8, 0.99) 100%)',
                    boxShadow: '0 0 26px rgba(251, 191, 36, 0.22)',
                  }}
                >
                  <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                    <div
                      className="rpg-slot"
                      style={{
                        width: '54px',
                        height: '54px',
                        flexShrink: 0,
                        display: 'grid',
                        placeItems: 'center',
                        borderColor: '#fbbf24',
                        background: 'radial-gradient(circle, rgba(251,191,36,0.22) 0%, #0d0a08 82%)',
                      }}
                    >
                      <img
                        src={getItemIconUrl(def.id)}
                        alt={def.name}
                        style={{ width: '44px', height: '44px', objectFit: 'contain' }}
                      />
                    </div>
                    <div style={{ minWidth: 0 }}>
                      <div style={{ fontSize: '9px', fontWeight: 700, letterSpacing: '1.2px', color: '#fbbf24' }}>
                        CLASS UNIQUE • {def.slot?.toUpperCase()}
                      </div>
                      <div style={{ fontFamily: 'var(--font-title)', fontSize: '15px', fontWeight: 700, color: '#fef08a', lineHeight: 1.15 }}>
                        {def.name}
                      </div>
                    </div>
                  </div>

                  {def.uniqueSummary && (
                    <div style={{ fontFamily: 'var(--font-log)', fontSize: '15px', color: '#fde68a', lineHeight: 1.32 }}>
                      ✦ {def.uniqueSummary}
                    </div>
                  )}
                  {def.uniqueTradeoff && (
                    <div style={{ fontFamily: 'var(--font-log)', fontSize: '14px', color: '#fca5a5', lineHeight: 1.28 }}>
                      ☠ {def.uniqueTradeoff}
                    </div>
                  )}

                  <div
                    style={{
                      marginTop: 'auto',
                      paddingTop: '10px',
                      borderTop: '1px solid rgba(251, 191, 36, 0.28)',
                      textAlign: 'center',
                      fontFamily: 'var(--font-title)',
                      fontSize: '11.5px',
                      fontWeight: 700,
                      color: '#86efac',
                      letterSpacing: '1px',
                    }}
                  >
                    CLAIM &amp; EXTRACT TO VAULT →
                  </div>
                </button>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
}

export function RunEndModal({
  hud,
  heroName,
  consecrationKarma,
  gauntletReward,
  onQuickRedescend,
  onReturnToDepot,
}: {
  hud: HudSnapshot;
  heroName: string;
  consecrationKarma: number;
  gauntletReward?: { bountyAwarded: number; earnedCrown: boolean; rank?: number } | null;
  onQuickRedescend: () => void;
  onReturnToDepot: () => void;
}) {
  const [shareStatus, setShareStatus] = useState<'idle' | 'working' | 'copied' | 'downloaded' | 'link_copied' | 'error'>('idle');
  const extracted = hud.phase === 'extracted';
  const savedItems = extracted || hud.protectedByAoL;
  const carriedPreview = [
    ...Object.values(hud.equipment)
      .filter((id): id is string => Boolean(id))
      .map((itemId) => ({ itemId, count: 1 })),
    ...hud.backpack,
  ].slice(0, 10);

  // Resolve HD-2D monster portrait for killer attribution on Death!
  const killerLower = (hud.killerName || '').toLowerCase();
  const killerSpriteId =
    [
      ['cinderlord', 'cinderlord'],
      ['arch-lich', 'arch_lich'],
      ['pyre wyrm', 'pyre_wyrm'],
      ['abyssal overlord', 'abyssal_overlord'],
      ['minotaur', 'minotaur_archer'],
      ['giant spider', 'giant_spider'],
      ['poison spider', 'poison_spider'],
      ['carrion wyrm', 'carrion_wyrm'],
      ['dread eye', 'dread_eye'],
      ['magma', 'magma_elemental'],
      ['wyvern', 'venom_wyvern'],
      ['warlock', 'shadow_warlock'],
      ['hellhound', 'hellhound'],
      ['necromancer', 'necromancer'],
      ['vampire', 'vampire'],
      ['banshee', 'banshee'],
      ['cyclops', 'cyclops'],
      ['skeleton', 'skeleton'],
      ['dragon', 'dragon'],
      ['rat', 'rat'],
    ].find(([needle]) => killerLower.includes(needle!))?.[1] ?? null;

  return (
    <div style={backdropStyle}>
      <div
        className="rpg-baroque-console"
        style={{
          position: 'relative',
          padding: 0,
          width: '600px',
          maxWidth: '94vw',
          maxHeight: '92dvh',
          overflow: 'hidden',
          display: 'flex',
          flexDirection: 'column',
          textAlign: 'center',
        }}
      >
        <BaroqueCorners size={16} />

        {/* Illustrated Gothic Banner Header with Victorious Hero or Killer Portrait */}
        <div
          className="rpg-window-banner"
          style={{
            backgroundImage: `url(${extracted ? 'assets/sanctuary/vault_banner.jpg' : 'assets/sanctuary/oracle_banner.jpg'})`,
            padding: '22px 24px 18px',
            display: 'flex',
            alignItems: 'center',
            gap: '16px',
            textAlign: 'left',
          }}
        >
          <div
            className="rpg-slot"
            style={{
              width: '74px',
              height: '74px',
              flexShrink: 0,
              display: 'grid',
              placeItems: 'center',
              borderColor: extracted ? '#4ade80' : '#ef4444',
              background: extracted
                ? 'radial-gradient(circle, rgba(34,197,94,0.28) 0%, #0d0a12 85%)'
                : 'radial-gradient(circle, rgba(220,38,38,0.35) 0%, #0d0a12 85%)',
              boxShadow: extracted ? '0 0 18px rgba(74,222,128,0.35)' : '0 0 18px rgba(239,68,68,0.4)',
            }}
          >
            <img
              src={
                extracted
                  ? `assets/sprites/${hud.vocationId}.png`
                  : killerSpriteId
                    ? `assets/sprites/${killerSpriteId}.png`
                    : 'assets/loot/corpse_bones.png'
              }
              alt={extracted ? hud.vocationId : hud.killerName || 'Slain'}
              style={{ width: '62px', height: '62px', objectFit: 'contain' }}
            />
          </div>
          <div style={{ flex: 1, minWidth: 0 }}>
            <div
              style={{
                fontSize: '11px',
                fontWeight: 700,
                letterSpacing: '2px',
                color: extracted ? '#86efac' : '#fca5a5',
              }}
            >
              {extracted
                ? `EXPEDITION COMPLETE • FLOOR -${hud.floorNumber}${hud.delveStreak > 0 ? ` • STREAK ×${hud.delveStreak}` : ''}`
                : `FALLEN IN FLOOR -${hud.floorNumber}${hud.delveStreak > 0 ? ` • STREAK ×${hud.delveStreak}` : ''}`}
            </div>
            <h2
              style={{
                fontFamily: 'var(--font-title)',
                fontSize: '30px',
                margin: '2px 0 0',
                color: extracted ? '#4ade80' : '#ef4444',
                textShadow: '0 2px 10px rgba(0,0,0,0.9)',
              }}
            >
              {extracted ? 'EXTRACTED TO TEMPLE' : 'YOU ARE DEAD.'}
            </h2>
            {!extracted && hud.killerName && (
              <div style={{ fontSize: '12px', color: '#e2dce9', marginTop: '2px' }}>
                Slain by <strong style={{ color: '#fef08a' }}>{hud.killerName}</strong>
              </div>
            )}
          </div>
        </div>

        <div style={{ padding: '18px 24px 22px', overflowY: 'auto' }}>
          {hud.gauntlet && (
            <div
              className="rpg-gold-frame"
              style={{
                padding: '10px 14px',
                marginBottom: '12px',
                background: 'linear-gradient(90deg, rgba(120,53,15,0.45), rgba(20,14,28,0.95), rgba(120,53,15,0.45))',
                textAlign: 'center',
              }}
            >
              <div style={{ fontSize: '10px', fontWeight: 700, letterSpacing: '1.6px', color: '#d4a857' }}>
                {hud.gauntlet.isOfficial ? 'OFFICIAL DAILY SUNKEN GAUNTLET' : 'GAUNTLET PRACTICE RUN'} • {hud.gauntlet.dateKey}
              </div>
              <div style={{ fontFamily: 'var(--font-title)', fontSize: '22px', color: '#f0d794', marginTop: '2px' }}>
                {hud.gauntlet.score.toLocaleString()} PTS
                {hud.gauntlet.tier !== 'none' ? ` • ${hud.gauntlet.tier.toUpperCase()} TIER` : ''}
                {gauntletReward?.rank ? ` • RANK #${gauntletReward.rank}` : ''}
              </div>
              <div style={{ fontSize: '11.5px', color: '#72b586', marginTop: '2px', display: 'inline-flex', alignItems: 'center', justifyContent: 'center', gap: '5px', flexWrap: 'wrap' }}>
                <span>
                  Zero Vault gear risked.
                  {gauntletReward?.bountyAwarded ? ` +${gauntletReward.bountyAwarded} gp Daily Bounty deposited.` : ''}
                </span>
                {gauntletReward?.earnedCrown && (
                  <span style={{ display: 'inline-flex', alignItems: 'center', gap: '4px', color: '#e6c16c' }}>
                    <CrownIcon size={12} color="#d4a857" />
                    24h Golden Champion Crown Aura unlocked in Ashgate Temple.
                  </span>
                )}
              </div>
            </div>
          )}

          {(hud.pinnacleCleared || hud.abyssalKeysEarned > 0 || (extracted && hud.floorNumber >= 4 && !hud.gauntlet && !hud.pinnacleMode)) && (
            <div
              className="rpg-gold-frame"
              style={{
                padding: '9px 14px',
                marginBottom: '12px',
                background: 'linear-gradient(90deg, rgba(120,53,15,0.42), rgba(20,14,22,0.95), rgba(120,53,15,0.42))',
                display: 'flex',
                justifyContent: 'center',
                alignItems: 'center',
                gap: '10px',
                flexWrap: 'wrap',
                fontSize: '11px',
                fontWeight: 700,
              }}
            >
              {hud.pinnacleCleared && (
                <span style={{ color: '#fef08a' }}>
                  ★ PINNACLE CONQUERED: {PINNACLE_PORTALS[hud.pinnacleCleared].name.toUpperCase()} — &lt;{PINNACLE_PORTALS[hud.pinnacleCleared].rewardTitle}&gt; TITLE UNLOCKED!
                </span>
              )}
              {hud.abyssalKeysEarned > 0 && extracted && (
                <span style={{ color: '#fbbf24' }}>
                  +{hud.abyssalKeysEarned} ABYSSAL SEAL KEY{hud.abyssalKeysEarned > 1 ? 'S' : ''} BANKED
                </span>
              )}
              {extracted && hud.orbsEarned.chaos_orb > 0 && (
                <span style={{ color: '#f59e0b' }}>+{hud.orbsEarned.chaos_orb} CHAOS ORB</span>
              )}
              {extracted && hud.orbsEarned.exalt_orb > 0 && (
                <span style={{ color: '#fef08a' }}>+{hud.orbsEarned.exalt_orb} EXALT SLAM</span>
              )}
              {extracted && hud.orbsEarned.corruption_orb > 0 && (
                <span style={{ color: '#fca5a5' }}>+{hud.orbsEarned.corruption_orb} CORRUPTION ORB</span>
              )}
              {extracted && hud.floorNumber >= 4 && !hud.gauntlet && !hud.pinnacleMode && (
                <span style={{ color: '#86efac' }}>
                  ENDLESS ABYSSAL DEPTH -{hud.floorNumber + 1} UNLOCKED AT ASHGATE STAIRS!
                </span>
              )}
            </div>
          )}

          <div style={{ fontSize: '13.5px', color: '#d4c6ae', lineHeight: 1.45 }}>
            {hud.gauntlet
              ? 'Your Haunted Ghost trail has been recorded for today’s seed — replay in Practice mode anytime to beat your own Ghost.'
              : extracted
                ? `All Gold, extracted relics, supplies, and Hero progression have been safely banked into your Iron Vault.${hud.bossEmbersEarned > 0 ? ` (+${hud.bossEmbersEarned} Boss Ember${hud.bossEmbersEarned > 1 ? 's' : ''} delivered to the Temple Forge.)` : ''}`
                : hud.protectedByAoL
                  ? `Your Amulet of Loss shattered to protect your equipped gear, backpack, and Tier I Imbuements. (Tier II–III Imbuements require Vorak's Soul-Anchor; Level ${hud.level} preserved.)`
                  : hud.activeBlessings.includes('preservation')
                    ? `Blessing of Preservation rescued 50% of your unbanked Gold and your equipped Weapon back to the Iron Vault. Remaining backpack loot was lost. (Level ${hud.level} preserved.)`
                    : `Carried gear, backpack loot, unbanked Gold${hud.activeImbuements.length > 0 ? ', and unanchored Forge Imbuements' : ''} were lost to the Catacombs. (Level ${hud.level} preserved.)`}
          </div>

          <div
            className="rpg-well rpg-grid-4"
            style={{
              padding: '12px 14px',
              margin: '14px 0',
              gap: '8px',
              fontSize: '11.5px',
            }}
          >
            <div>
              <div style={{ fontSize: '10px', color: '#9c8d77' }}>VOCATION</div>
              <strong style={{ color: '#e6c16c' }}>{hud.vocationId.toUpperCase()}</strong>
            </div>
            <div>
              <div style={{ fontSize: '10px', color: '#9c8d77' }}>LEVEL</div>
              <strong style={{ color: '#ebe1cd' }}>{hud.level}</strong>
            </div>
            <div>
              <div style={{ fontSize: '10px', color: '#9c8d77' }}>SLAIN</div>
              <strong style={{ color: '#ebe1cd' }}>{hud.kills}</strong>
            </div>
            <div>
              <div style={{ fontSize: '10px', color: '#9c8d77' }}>
                {hud.gauntlet ? 'BOUNTY' : savedItems ? 'GOLD BANKED' : hud.activeBlessings.includes('preservation') ? 'GOLD RESCUED' : 'GOLD LOST'}
              </div>
              <strong style={{ color: hud.gauntlet ? '#e6c16c' : savedItems || hud.activeBlessings.includes('preservation') ? '#72b586' : '#de786d' }}>
                {hud.gauntlet
                  ? `${gauntletReward?.bountyAwarded ?? 0} gp`
                  : !savedItems && hud.activeBlessings.includes('preservation')
                    ? `${Math.floor(hud.gold * 0.5)} gp`
                    : `${hud.gold} gp`}
              </strong>
            </div>
          </div>

          {carriedPreview.length > 0 && (
            <div className="rpg-well" style={{ padding: '10px 12px', marginBottom: '18px' }}>
              <div style={{ fontSize: '11px', fontWeight: 700, color: savedItems ? '#4ade80' : '#f87171', marginBottom: '8px' }}>
                {savedItems ? 'RELICS & SUPPLIES BANKED TO VAULT' : 'ITEMS LOST IN THE CATACOMBS'}
              </div>
              <div style={{ display: 'flex', justifyContent: 'center', flexWrap: 'wrap', gap: '7px' }}>
                {carriedPreview.map((s, i) => {
                  const def = getItemDef(s.itemId);
                  if (!def) return null;
                  return (
                    <div
                      key={`${s.itemId}_${i}`}
                      className="rpg-slot"
                      title={def.name}
                      style={{
                        width: '40px',
                        height: '40px',
                        position: 'relative',
                        display: 'grid',
                        placeItems: 'center',
                        opacity: savedItems ? 1 : 0.65,
                        filter: savedItems ? 'none' : 'grayscale(0.65)',
                      }}
                    >
                      <img src={getItemIconUrl(s.itemId)} alt={def.name} style={{ width: '34px', height: '34px', objectFit: 'contain' }} />
                      {s.count > 1 && (
                        <span style={{ position: 'absolute', bottom: '1px', right: '3px', fontSize: '10px', fontWeight: 700, color: '#fef08a', textShadow: '1px 1px 0 #000' }}>
                          {s.count}
                        </span>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {/* 1-Click Shareable Gothic Death Certificate / Extraction Chronicle PNG */}
          <div
            className="rpg-well"
            style={{
              padding: '9px 12px',
              marginBottom: '14px',
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
              gap: '10px',
              flexWrap: 'wrap',
              borderColor: extracted ? 'rgba(74, 222, 128, 0.45)' : 'rgba(239, 68, 68, 0.45)',
            }}
          >
            <div style={{ textAlign: 'left' }}>
              <div style={{ fontSize: '11px', fontWeight: 700, color: '#e6c16c' }}>
                {extracted ? 'EXTRACTION CHRONICLE CARD (PNG)' : 'GOTHIC DEATH CERTIFICATE (PNG)'}
              </div>
              <div style={{ fontSize: '11px', color: shareStatus === 'error' ? '#de786d' : '#c2b49a' }}>
                {shareStatus === 'copied'
                  ? 'Copied 960×540 Gothic PNG card to clipboard!'
                  : shareStatus === 'downloaded'
                    ? 'Downloaded 960×540 Gothic PNG card!'
                    : shareStatus === 'link_copied'
                      ? 'Copied challenge deep-link URL to clipboard!'
                      : shareStatus === 'error'
                        ? 'Could not export PNG in this browser context — please try Download PNG.'
                        : 'Export your relics, Keystones, Seals & deep-link challenge URL.'}
              </div>
            </div>
            <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap' }}>
              <button
                type="button"
                disabled={shareStatus === 'working'}
                onClick={async () => {
                  const link = buildRunChallengeUrl({ hud, heroName, killerSpriteId, consecrationKarma });
                  try {
                    await navigator.clipboard.writeText(link);
                    setShareStatus('link_copied');
                  } catch {
                    setShareStatus('error');
                  }
                }}
                className="rpg-frame"
                style={{
                  padding: '6px 10px',
                  fontSize: '10.5px',
                  fontWeight: 700,
                  color: '#93c5fd',
                  borderColor: '#5885b3',
                  cursor: 'pointer',
                }}
              >
                COPY LINK
              </button>
              <button
                type="button"
                disabled={shareStatus === 'working'}
                onClick={async () => {
                  setShareStatus('working');
                  try {
                    await downloadRunChroniclePng({ hud, heroName, killerSpriteId, consecrationKarma });
                    setShareStatus('downloaded');
                  } catch {
                    setShareStatus('error');
                  }
                }}
                className="rpg-frame"
                style={{
                  padding: '6px 10px',
                  fontSize: '10.5px',
                  fontWeight: 700,
                  color: '#fef08a',
                  borderColor: '#c89b3c',
                  cursor: 'pointer',
                }}
              >
                DOWNLOAD PNG
              </button>
              <button
                type="button"
                disabled={shareStatus === 'working'}
                onClick={async () => {
                  setShareStatus('working');
                  try {
                    const res = await copyRunChroniclePng({ hud, heroName, killerSpriteId, consecrationKarma });
                    setShareStatus(res);
                  } catch {
                    setShareStatus('error');
                  }
                }}
                className="rpg-frame"
                style={{
                  padding: '6px 10px',
                  fontSize: '10.5px',
                  fontWeight: 700,
                  color: '#86efac',
                  borderColor: '#4ade80',
                  cursor: 'pointer',
                }}
              >
                COPY IMAGE
              </button>
            </div>
          </div>

          <div style={{ display: 'flex', gap: '12px', justifyContent: 'center', flexWrap: 'wrap' }}>
            <button
              type="button"
              onClick={onQuickRedescend}
              className="rpg-gold-frame rpg-cta"
              style={{
                padding: '12px 24px',
                background: extracted
                  ? 'linear-gradient(180deg, #166534 0%, #14532d 100%)'
                  : 'linear-gradient(180deg, #a82020 0%, #641111 100%)',
                color: '#fef08a',
                fontSize: '12.5px',
                fontWeight: 700,
                cursor: 'pointer',
              }}
            >
              {hud.gauntlet
                ? 'REPLAY GAUNTLET PRACTICE →'
                : `QUICK RE-DESCEND (FLOOR -1 • STARTER KIT) →`}
            </button>
            <button
              type="button"
              onClick={onReturnToDepot}
              className="rpg-well"
              style={{
                padding: '12px 20px',
                borderColor: 'rgba(200,155,60,0.45)',
                color: '#e2dce9',
                fontSize: '12px',
                fontWeight: 600,
                cursor: 'pointer',
              }}
            >
              RETURN TO ASHGATE TEMPLE
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

const backdropStyle: React.CSSProperties = {
  position: 'fixed',
  inset: 0,
  background: 'rgba(7, 6, 5, 0.82)',
  backdropFilter: 'blur(4px)',
  display: 'grid',
  placeItems: 'center',
  zIndex: 40,
};

const tarotBackdropStyle: React.CSSProperties = {
  position: 'fixed',
  inset: 0,
  background:
    'radial-gradient(circle at 50% 35%, rgba(196, 136, 52, 0.13) 0%, rgba(7, 6, 5, 0.9) 72%)',
  backdropFilter: 'blur(6px)',
  display: 'grid',
  placeItems: 'center',
  zIndex: 45,
};
