import { useMemo, useState } from 'react';
import {
  computeDuplicateSalvagePlan,
  getImbuementsForSlot,
  getSalvageDustValue,
  IMBUEMENT_TIER_COSTS,
  IMBUEMENTS,
  isSalvageableEquipment,
  type ImbuementId,
  type ImbuementSlot,
  type ImbuementTier,
} from '../data/forge';
import { getItemDef } from '../data/items';
import { SOUL_ANCHOR_DUST_COST, SOUL_ANCHOR_EMBER_COST } from '../data/smuggler';
import type { ItemDef } from '../data/types';
import type { InventoryStack } from '../sim/types';
import {
  craftForgeImbuement,
  forgeSoulAnchor,
  getActiveCharacter,
  salvageDuplicateEquipment,
  salvageEquipmentFromVault,
  type DepotState,
} from '../storage/persistence';
import { AnvilIcon, FlameIcon } from './PixelIcons';
import { getItemIconUrl } from './spellIcons';

const RARITY_BORDER: Record<string, string> = {
  common: '#52473d',
  uncommon: '#5b9a72',
  rare: '#5885b3',
  epic: '#8d63a8',
  legendary: '#c89b3c',
};

const SLOT_LABELS: Array<{ id: ImbuementSlot; label: string; hint: string }> = [
  { id: 'weapon', label: 'WEAPON', hint: 'Leech • Siphon • Precision' },
  { id: 'armor', label: 'ARMOR', hint: 'Elemental Ward • Swift Stride' },
  { id: 'offhand', label: 'OFFHAND', hint: 'Iron Bulwark • Focus' },
];

export function ForgeDrawer({
  depot,
  availableStash,
  onUpdateDepot,
  onInspectItem,
}: {
  depot: DepotState;
  availableStash?: InventoryStack[];
  onUpdateDepot: (next: DepotState) => void;
  onInspectItem?: (def: ItemDef, hint: string) => void;
}) {
  const [slot, setSlot] = useState<ImbuementSlot>('weapon');
  const [notice, setNotice] = useState<string>('');
  const [armedItemId, setArmedItemId] = useState<string | null>(null);
  const [armedBulk, setArmedBulk] = useState<boolean>(false);

  const forge = depot.forge;
  const activeChar = getActiveCharacter(depot);
  const soulAnchored = Boolean(activeChar?.soulAnchorActive);
  const canForgeAnchor =
    !soulAnchored &&
    forge.bossEmbers >= SOUL_ANCHOR_EMBER_COST &&
    forge.abyssalDust >= SOUL_ANCHOR_DUST_COST;

  const handleForgeSoulAnchor = () => {
    const res = forgeSoulAnchor(depot);
    if (!res.ok) {
      setNotice(res.reason ?? 'Cannot forge Soul-Anchor right now.');
      return;
    }
    onUpdateDepot(res.nextDepot);
    setNotice('Soul-Anchor bound! Your Tier II–III Runic Imbuements will survive your next death.');
  };
  const unstagedStash = availableStash ?? depot.stash;
  const dupPlan = useMemo(() => computeDuplicateSalvagePlan(unstagedStash), [unstagedStash]);
  const salvageableStacks = useMemo(
    () => unstagedStash.filter((s) => s.count > 0 && isSalvageableEquipment(s.itemId)),
    [unstagedStash],
  );
  const slotImbuements = getImbuementsForSlot(slot);
  const currentSlotImb = forge.activeImbuements[slot];
  const activeCount = Object.keys(forge.activeImbuements).length;

  const handleCraft = (id: ImbuementId, tier: ImbuementTier) => {
    const res = craftForgeImbuement(depot, id, tier);
    if (!res.ok) {
      setNotice(res.reason ?? 'Cannot forge right now.');
      return;
    }
    onUpdateDepot(res.nextDepot);
    const def = IMBUEMENTS[id];
    const roman = IMBUEMENT_TIER_COSTS[tier].roman;
    setNotice(`Forged ${def.name} ${roman} onto your ${def.slot.toUpperCase()} slot!`);
  };

  const handleSalvageClick = (itemId: string) => {
    setArmedBulk(false);
    const def = getItemDef(itemId);
    const dust = getSalvageDustValue(itemId);
    if (def && onInspectItem) {
      onInspectItem(def, `Salvage 1× for +${dust} Abyssal Dust`);
    }
    if (armedItemId !== itemId) {
      setArmedItemId(itemId);
      setNotice(`Selected ${def?.name ?? itemId} — click again to confirm salvaging 1× (+${dust} Dust).`);
      return;
    }
    const avail = unstagedStash.find((s) => s.itemId === itemId)?.count ?? 0;
    if (avail <= 0) {
      setArmedItemId(null);
      return;
    }
    const res = salvageEquipmentFromVault(depot, itemId, 1);
    setArmedItemId(null);
    if (res.salvaged <= 0) return;
    onUpdateDepot(res.nextDepot);
    setNotice(`Salvaged ${def?.name ?? itemId} → +${res.dustGained} Abyssal Dust.`);
  };

  const handleSalvageDuplicates = () => {
    setArmedItemId(null);
    if (dupPlan.totalItems <= 0) {
      setArmedBulk(false);
      setNotice('No duplicate unstaged Vault equipment to salvage.');
      return;
    }
    if (!armedBulk) {
      setArmedBulk(true);
      setNotice(
        `ARMED: Click again to permanently salvage ${dupPlan.totalItems} duplicate relic${dupPlan.totalItems === 1 ? '' : 's'} for +${dupPlan.totalDust} Abyssal Dust (1 copy of each is kept).`,
      );
      return;
    }
    const res = salvageDuplicateEquipment(depot, unstagedStash);
    setArmedBulk(false);
    if (res.salvaged <= 0) {
      setNotice('No duplicate unstaged Vault equipment to salvage.');
      return;
    }
    onUpdateDepot(res.nextDepot);
    setNotice(
      `Salvaged ${res.salvaged} duplicate relic${res.salvaged === 1 ? '' : 's'} → +${res.dustGained} Abyssal Dust!`,
    );
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '9px' }}>
      {/* Compact Vorak Resource & Active-Slots Bar (fits above the fold at 1440x900 & 1280x720) */}
      <div
        className="rpg-well"
        style={{
          padding: '7px 12px',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          flexWrap: 'wrap',
          gap: '8px',
          borderColor: 'rgba(184, 114, 52, 0.55)',
          background:
            'linear-gradient(90deg, rgba(84,36,14,0.3) 0%, rgba(16,13,11,0.96) 55%, rgba(48,22,10,0.32) 100%)',
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
          <div
            className="rpg-slot"
            style={{
              width: '38px',
              height: '38px',
              display: 'grid',
              placeItems: 'center',
              borderColor: '#b87234',
              flexShrink: 0,
            }}
          >
            <img
              src="/assets/sprites/blacksmith_vorak.png"
              alt="Blacksmith Vorak"
              style={{ width: '32px', height: '32px', objectFit: 'contain' }}
            />
          </div>
          <div style={{ fontSize: '11px', color: '#d4c6ae' }}>
            <strong style={{ color: '#e6c16c' }}>{activeCount}/3</strong> Active on Hero
            <span style={{ color: '#c87266', marginLeft: '6px' }}>• AoL saves Tier I; Soul-Anchor saves Tier II–III</span>
          </div>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: '6px', flexWrap: 'wrap' }}>
          <div className="rpg-tag-iron" style={{ borderColor: '#9e7840', color: '#e6c16c', padding: '3px 8px', fontSize: '11px' }}>
            <img
              src="/assets/loot/loot_gold.png"
              alt="Gold"
              style={{ width: '14px', height: '14px', objectFit: 'contain' }}
            />
            <span>{depot.gold.toLocaleString()} gp</span>
          </div>
          <div
            className="rpg-tag-iron"
            style={{
              borderColor: '#7b5594',
              color: '#c4a1db',
              padding: '3px 8px',
              fontSize: '11px',
            }}
          >
            ✦ {forge.abyssalDust.toLocaleString()} DUST
          </div>
          <div
            className="rpg-tag-iron"
            style={{
              borderColor: '#b8632a',
              color: '#e69b5c',
              padding: '3px 8px',
              fontSize: '11px',
            }}
          >
            <FlameIcon size={11} color="#de8747" /> {forge.bossEmbers} EMBER{forge.bossEmbers === 1 ? '' : 'S'}
          </div>
        </div>
      </div>

      {notice && (
        <div
          className="rpg-well"
          style={{
            padding: '7px 12px',
            borderColor: '#f59e0b',
            background: 'rgba(120, 53, 15, 0.3)',
            color: '#fef08a',
            fontSize: '12px',
            fontWeight: 600,
          }}
        >
          <AnvilIcon size={13} color="#f59e0b" /> {notice}
        </div>
      )}

      {/* 2-Column Main Console: Imbuement Crafting (Left) + Vault Salvage Anvil (Right) */}
      <div className="rpg-grid-2col-split">
        {/* LEFT: SLOT IMBUEMENTS */}
        <div className="rpg-iron-panel" style={{ padding: '12px', display: 'flex', flexDirection: 'column', gap: '10px' }}>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: '6px' }}>
            {SLOT_LABELS.map((s) => {
              const active = slot === s.id;
              const imbued = forge.activeImbuements[s.id];
              const imbDef = imbued ? IMBUEMENTS[imbued.id] : null;
              return (
                <button
                  key={s.id}
                  type="button"
                  onClick={() => setSlot(s.id)}
                  className={active ? 'rpg-btn-brass' : 'rpg-btn-iron'}
                  style={{
                    padding: '7px 8px',
                    textAlign: 'center',
                  }}
                >
                  <div
                    style={{
                      fontFamily: 'var(--font-title)',
                      fontSize: '11.5px',
                      fontWeight: 700,
                      color: active ? '#f6e6be' : '#d4c6ae',
                      letterSpacing: '0.8px',
                    }}
                  >
                    {s.label}
                  </div>
                  <div
                    style={{
                      fontSize: '9.5px',
                      fontWeight: 700,
                      marginTop: '2px',
                      color: imbDef ? imbDef.colorHex : '#857867',
                    }}
                  >
                    {imbDef && imbued
                      ? `✦ ${imbDef.shortTag} ${IMBUEMENT_TIER_COSTS[imbued.tier].roman}`
                      : 'EMPTY SLOT'}
                  </div>
                </button>
              );
            })}
          </div>

          <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
            {slotImbuements.map((im) => {
              const isEquipped = currentSlotImb?.id === im.id;
              return (
                <div
                  key={im.id}
                  className="rpg-well"
                  style={{
                    padding: '10px 11px',
                    borderColor: isEquipped ? im.colorHex : 'rgba(92, 79, 65, 0.48)',
                    background: isEquipped
                      ? 'linear-gradient(180deg, rgba(52, 39, 24, 0.55) 0%, rgba(16, 13, 11, 0.96) 100%)'
                      : 'rgba(14, 12, 10, 0.92)',
                  }}
                >
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '8px' }}>
                    <div
                      style={{
                        fontFamily: 'var(--font-title)',
                        fontSize: '14px',
                        fontWeight: 700,
                        color: im.colorHex,
                      }}
                    >
                      ✦ {im.name}
                    </div>
                    {isEquipped && currentSlotImb && (
                      <span
                        style={{
                          fontSize: '9.5px',
                          fontWeight: 700,
                          padding: '1px 6px',
                          borderRadius: '3px',
                          background: 'rgba(22, 101, 52, 0.55)',
                          border: '1px solid #4ade80',
                          color: '#bbf7d0',
                        }}
                      >
                        ACTIVE TIER {IMBUEMENT_TIER_COSTS[currentSlotImb.tier].roman}
                      </span>
                    )}
                  </div>
                  <div style={{ fontSize: '11.5px', color: '#c4bcd0', margin: '3px 0 8px' }}>
                    {im.description}
                  </div>

                  <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: '6px' }}>
                    {([1, 2, 3] as const).map((tier) => {
                      const cost = IMBUEMENT_TIER_COSTS[tier];
                      const alreadyThis = isEquipped && currentSlotImb?.tier === tier;
                      const lowerTier = isEquipped && (currentSlotImb?.tier ?? 0) > tier;
                      const floorLocked = depot.unlockedMaxFloor < cost.minUnlockedFloor;
                      const affordable =
                        !floorLocked &&
                        depot.gold >= cost.gold &&
                        forge.abyssalDust >= cost.dust &&
                        forge.bossEmbers >= cost.embers;
                      const disabled = alreadyThis || lowerTier || !affordable;
                      const lockHint = lowerTier
                        ? `Already active at higher Tier ${IMBUEMENT_TIER_COSTS[currentSlotImb!.tier].roman}`
                        : floorLocked
                        ? `Unlock Floor -${cost.minUnlockedFloor}`
                        : depot.gold < cost.gold
                          ? `Needs ${cost.gold} gp`
                          : forge.abyssalDust < cost.dust
                            ? `Needs ${cost.dust} Dust`
                            : forge.bossEmbers < cost.embers
                              ? `Needs ${cost.embers} Ember${cost.embers > 1 ? 's' : ''}`
                              : `Forge ${im.name} ${cost.roman}`;
                      return (
                        <button
                          key={tier}
                          type="button"
                          disabled={disabled}
                          title={lockHint}
                          onClick={() => handleCraft(im.id, tier)}
                          className={alreadyThis ? 'rpg-gold-frame' : 'rpg-well'}
                          style={{
                            padding: '6px 5px',
                            cursor: disabled ? 'not-allowed' : 'pointer',
                            opacity: alreadyThis ? 1 : affordable ? 1 : 0.52,
                            borderColor: alreadyThis
                              ? '#4ade80'
                              : affordable
                                ? 'rgba(240, 199, 94, 0.55)'
                                : 'rgba(100, 90, 118, 0.35)',
                            textAlign: 'center',
                            display: 'flex',
                            flexDirection: 'column',
                            gap: '2px',
                          }}
                        >
                          <div style={{ fontSize: '10.5px', fontWeight: 700, color: alreadyThis ? '#4ade80' : '#fef08a' }}>
                            {alreadyThis ? `✓ TIER ${cost.roman}` : `TIER ${cost.roman}`}
                          </div>
                          <div style={{ fontSize: '9.5px', color: '#e2dce9', lineHeight: 1.2 }}>
                            {im.tierSummaries[tier - 1]}
                          </div>
                          <div style={{ fontSize: '9px', color: '#facc15', marginTop: '2px', display: 'inline-flex', alignItems: 'center', justifyContent: 'center', gap: '3px', flexWrap: 'wrap' }}>
                            <span>{cost.gold}g • {cost.dust}D</span>
                            {cost.embers > 0 && (
                              <span style={{ display: 'inline-flex', alignItems: 'center', gap: '2px', color: '#fb923c' }}>
                                • {cost.embers}
                                <FlameIcon size={10} color="#fb923c" />
                              </span>
                            )}
                          </div>
                          {floorLocked && (
                            <div style={{ fontSize: '8.5px', color: '#f87171', fontWeight: 700 }}>
                              Floor -{cost.minUnlockedFloor}+
                            </div>
                          )}
                        </button>
                      );
                    })}
                  </div>
                </div>
              );
            })}
          </div>
          {/* Vorak's Soul-Anchor Insurance (protects Tier II-III Imbuements on death!) */}
          <div
            className="rpg-well"
            style={{
              padding: '9px 11px',
              borderColor: soulAnchored ? '#4ade80' : '#c89b3c',
              background: soulAnchored
                ? 'linear-gradient(90deg, rgba(22,101,52,0.34), rgba(14,12,10,0.94))'
                : 'linear-gradient(90deg, rgba(96,52,18,0.28), rgba(14,12,10,0.94))',
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
              gap: '10px',
              flexWrap: 'wrap',
            }}
          >
            <div style={{ flex: '1 1 200px' }}>
              <div style={{ fontFamily: 'var(--font-title)', fontSize: '12px', fontWeight: 700, color: soulAnchored ? '#86efac' : '#fef08a' }}>
                ✦ VORAK’S SOUL-ANCHOR {soulAnchored ? '(BOUND)' : ''}
              </div>
              <div style={{ fontSize: '10.5px', color: '#d4cedb', marginTop: '2px', lineHeight: 1.3 }}>
                Protects all Tier II–III Runic Imbuements from shattering on death (consumed on fatal blow).
              </div>
            </div>
            <button
              type="button"
              disabled={!canForgeAnchor}
              onClick={handleForgeSoulAnchor}
              className={soulAnchored ? 'rpg-well' : canForgeAnchor ? 'rpg-btn-brass' : 'rpg-btn-iron'}
              style={{
                padding: '6px 10px',
                fontSize: '10px',
                fontWeight: 700,
                color: soulAnchored ? '#4ade80' : canForgeAnchor ? '#fef08a' : '#9c92aa',
                cursor: canForgeAnchor ? 'pointer' : 'not-allowed',
                opacity: soulAnchored || canForgeAnchor ? 1 : 0.55,
                whiteSpace: 'nowrap',
              }}
            >
              {soulAnchored
                ? '✓ ANCHORED'
                : `FORGE (${SOUL_ANCHOR_EMBER_COST} EMBER • ${SOUL_ANCHOR_DUST_COST} DUST)`}
            </button>
          </div>

          <div style={{ fontSize: '10.5px', color: '#9c92aa', lineHeight: 1.35 }}>
            Note: Forge Imbuements empower normal Catacombs/Abyss expeditions only — Daily Sunken Gauntlet remains a pure-skill mirror match.
          </div>
        </div>

        {/* RIGHT: VAULT SALVAGE ANVIL */}
        <div className="rpg-iron-panel" style={{ padding: '12px', display: 'flex', flexDirection: 'column', gap: '9px' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <div style={{ fontFamily: 'var(--font-title)', fontSize: '14px', fontWeight: 700, color: '#f3d078' }}>
              SALVAGE ANVIL
            </div>
            <span style={{ fontSize: '10px', color: '#b5acc2' }}>
              Total Salvaged: {forge.totalSalvaged}
            </span>
          </div>

          <button
            type="button"
            disabled={dupPlan.totalItems <= 0}
            onClick={handleSalvageDuplicates}
            className={dupPlan.totalItems > 0 ? 'rpg-btn-crimson rpg-cta' : 'rpg-btn-iron'}
            style={{
              padding: '9px 12px',
              fontFamily: 'var(--font-title)',
              fontSize: '11px',
              fontWeight: 700,
              borderColor: armedBulk ? '#facc15' : undefined,
              boxShadow: armedBulk ? '0 0 14px rgba(239, 68, 68, 0.55)' : undefined,
              opacity: dupPlan.totalItems > 0 ? 1 : 0.55,
              cursor: dupPlan.totalItems > 0 ? 'pointer' : 'not-allowed',
              letterSpacing: '0.7px',
            }}
          >
            {dupPlan.totalItems > 0 ? (
              <span style={{ display: 'inline-flex', alignItems: 'center', justifyContent: 'center', gap: '6px' }}>
                <AnvilIcon size={12} color="#fef08a" />
                {armedBulk
                  ? `CONFIRM SALVAGE ${dupPlan.totalItems} DUPLICATES (+${dupPlan.totalDust} DUST)?`
                  : `SALVAGE ${dupPlan.totalItems} DUPLICATE RELICS (+${dupPlan.totalDust} DUST)`}
              </span>
            ) : (
              'NO DUPLICATE GEAR IN VAULT (KEEPS 1 OF EACH)'
            )}
          </button>

          <div style={{ fontSize: '10.5px', color: '#b5acc2' }}>
            Click once to inspect/arm, click again to salvage 1 unstaged copy into Abyssal Dust (Staged gear, Potions, Runes &amp; Amulet of Loss are always protected):
          </div>

          {salvageableStacks.length === 0 ? (
            <div className="rpg-well" style={{ padding: '18px 12px', textAlign: 'center', fontSize: '11.5px', color: '#8f85a0' }}>
              No salvageable equipment in your Iron Depot Vault. Extract weapons, armor, shields, or rings from the Catacombs to fuel the Forge!
            </div>
          ) : (
            <div
              className="rpg-well rpg-grid-4"
              style={{
                padding: '8px',
                maxHeight: '295px',
                overflowY: 'auto',
                gap: '6px',
              }}
            >
              {salvageableStacks.map((stack) => {
                const def = getItemDef(stack.itemId);
                if (!def) return null;
                const dust = getSalvageDustValue(stack.itemId);
                const armed = armedItemId === stack.itemId;
                return (
                  <button
                    key={stack.itemId}
                    type="button"
                    onMouseEnter={() => onInspectItem?.(def, `Salvage 1× for +${dust} Abyssal Dust`)}
                    onClick={() => handleSalvageClick(stack.itemId)}
                    title={
                      armed
                        ? `CONFIRM: Salvage 1× ${def.name} → +${dust} Abyssal Dust`
                        : `Click to arm 1× ${def.name} (${def.rarity.toUpperCase()}) → +${dust} Dust`
                    }
                    className="rpg-slot"
                    style={{
                      padding: '6px 4px',
                      borderColor: armed ? '#ef4444' : (RARITY_BORDER[def.rarity] ?? '#5c5566'),
                      background: armed ? 'rgba(127, 29, 29, 0.55)' : undefined,
                      display: 'flex',
                      flexDirection: 'column',
                      alignItems: 'center',
                      gap: '2px',
                      cursor: 'pointer',
                      position: 'relative',
                    }}
                  >
                    <img
                      src={getItemIconUrl(stack.itemId)}
                      alt={def.name}
                      style={{ width: '30px', height: '30px', objectFit: 'contain' }}
                    />
                    <span
                      style={{
                        position: 'absolute',
                        top: '2px',
                        right: '4px',
                        fontSize: '9.5px',
                        fontWeight: 700,
                        color: '#fef08a',
                        textShadow: '1px 1px 0 #000',
                      }}
                    >
                      ×{stack.count}
                    </span>
                    <span
                      style={{
                        fontSize: '10.5px',
                        color: armed ? '#fef08a' : '#d4cedb',
                        maxWidth: '100%',
                        overflow: 'hidden',
                        textOverflow: 'ellipsis',
                        whiteSpace: 'nowrap',
                      }}
                    >
                      {armed ? 'CONFIRM?' : def.name}
                    </span>
                    <span style={{ fontSize: '9px', fontWeight: 700, color: armed ? '#fca5a5' : '#c084fc' }}>
                      +{dust}D
                    </span>
                  </button>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
