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
import type { ItemDef } from '../data/types';
import type { InventoryStack } from '../sim/types';
import {
  craftForgeImbuement,
  salvageDuplicateEquipment,
  salvageEquipmentFromVault,
  type DepotState,
} from '../storage/persistence';
import { AnvilIcon, FlameIcon } from './PixelIcons';
import { getItemIconUrl } from './spellIcons';

const RARITY_BORDER: Record<string, string> = {
  common: '#5c5566',
  uncommon: '#4ade80',
  rare: '#60a5fa',
  epic: '#c084fc',
  legendary: '#f0c75e',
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

  const forge = depot.forge;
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
    const res = salvageDuplicateEquipment(depot, unstagedStash);
    setArmedItemId(null);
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
    <div style={{ display: 'flex', flexDirection: 'column', gap: '11px' }}>
      {/* Forge Resource Bar & Hardcore Stakes Summary */}
      <div
        className="rpg-well"
        style={{
          padding: '10px 14px',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          flexWrap: 'wrap',
          gap: '10px',
          borderColor: 'rgba(249, 115, 22, 0.5)',
          background:
            'linear-gradient(90deg, rgba(124,45,18,0.28) 0%, rgba(16,12,24,0.94) 55%, rgba(67,20,7,0.34) 100%)',
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: '12px', flexWrap: 'wrap' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
            <img
              src="/assets/loot/loot_gold.png"
              alt="Gold"
              style={{ width: '18px', height: '18px', objectFit: 'contain' }}
            />
            <span style={{ fontSize: '12px', fontWeight: 700, color: '#facc15' }}>
              {depot.gold.toLocaleString()} gp
            </span>
          </div>
          <div
            style={{
              fontSize: '12px',
              fontWeight: 700,
              color: '#c084fc',
              padding: '2px 9px',
              borderRadius: '4px',
              background: 'rgba(88, 28, 135, 0.35)',
              border: '1px solid rgba(192, 132, 252, 0.45)',
            }}
            title="Salvage spare Vault equipment into Abyssal Dust"
          >
            ✦ {forge.abyssalDust.toLocaleString()} ABYSSAL DUST
          </div>
          <div
            style={{
              fontSize: '12px',
              fontWeight: 700,
              color: '#fb923c',
              padding: '2px 9px',
              borderRadius: '4px',
              background: 'rgba(154, 52, 18, 0.38)',
              border: '1px solid rgba(251, 146, 60, 0.55)',
              display: 'inline-flex',
              alignItems: 'center',
              gap: '5px',
            }}
            title="Guaranteed drop from Floor Raid Bosses (+1 on Floor -1/-2, +2 on Floor -3/-4)"
          >
            <FlameIcon size={12} color="#fb923c" /> {forge.bossEmbers} BOSS EMBER{forge.bossEmbers === 1 ? '' : 'S'}
          </div>
        </div>
        <div style={{ fontSize: '11px', color: '#dcd5e6' }}>
          Active Imbuements:{' '}
          <strong style={{ color: '#fef08a' }}>{activeCount} / 3</strong>{' '}
          <span style={{ color: '#fca5a5' }}>
            • Shatters on death unless protected by an Amulet of Loss
          </span>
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
                  className={active ? 'rpg-gold-frame' : 'rpg-well'}
                  style={{
                    padding: '7px 8px',
                    cursor: 'pointer',
                    textAlign: 'center',
                    background: active ? 'rgba(200, 155, 60, 0.2)' : 'rgba(14, 11, 20, 0.85)',
                  }}
                >
                  <div
                    style={{
                      fontFamily: 'var(--font-title)',
                      fontSize: '12px',
                      fontWeight: 700,
                      color: active ? '#fef08a' : '#d4cedb',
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
                      color: imbDef ? imbDef.colorHex : '#7e748f',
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
                    borderColor: isEquipped ? im.colorHex : 'rgba(120, 106, 142, 0.35)',
                    background: isEquipped
                      ? 'linear-gradient(180deg, rgba(44, 30, 52, 0.85) 0%, rgba(16, 12, 24, 0.94) 100%)'
                      : 'rgba(14, 11, 20, 0.88)',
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
            className="rpg-gold-frame rpg-cta"
            style={{
              padding: '9px 12px',
              background:
                dupPlan.totalItems > 0
                  ? 'linear-gradient(180deg, #9a3412 0%, #6c2008 100%)'
                  : 'rgba(26, 20, 34, 0.7)',
              color: dupPlan.totalItems > 0 ? '#fef08a' : '#857b96',
              fontSize: '11px',
              fontWeight: 700,
              cursor: dupPlan.totalItems > 0 ? 'pointer' : 'not-allowed',
              letterSpacing: '0.6px',
            }}
          >
            {dupPlan.totalItems > 0 ? (
              <span style={{ display: 'inline-flex', alignItems: 'center', justifyContent: 'center', gap: '6px' }}>
                <AnvilIcon size={12} color="#fef08a" />
                SALVAGE {dupPlan.totalItems} DUPLICATE RELICS (+{dupPlan.totalDust} DUST)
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
                        fontSize: '8px',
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
