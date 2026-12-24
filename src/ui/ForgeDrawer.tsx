import { useMemo, useState } from 'react';
import {
  formatAffixRoll,
  formatCorruptedImplicit,
  getGearInstanceScore,
  type CraftingOrbId,
  type GearInstance,
} from '../data/affixes';
import {
  CHAOS_CRAFT_DUST,
  CHAOS_CRAFT_GOLD,
  CRAFTING_ORBS,
  EXALT_CRAFT_DUST,
  EXALT_CRAFT_EMBERS,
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
  bulkSalvageDuplicateGear,
  craftForgeImbuement,
  forgeCraftingOrb,
  forgeSoulAnchor,
  getActiveCharacter,
  salvageGearInstance,
  useCraftingOrbOnGear,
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
  stagedGearUids,
  onUpdateDepot,
  onInspectItem,
}: {
  depot: DepotState;
  availableStash?: InventoryStack[];
  stagedGearUids?: ReadonlySet<string>;
  onUpdateDepot: (next: DepotState) => void;
  onInspectItem?: (def: ItemDef, hint: string, instance?: GearInstance) => void;
}) {
  const [forgeTab, setForgeTab] = useState<'bench' | 'imbuements'>('bench');
  const [slot, setSlot] = useState<ImbuementSlot>('weapon');
  const [notice, setNotice] = useState<string>('');
  const [noticeTone, setNoticeTone] = useState<'amber' | 'green' | 'crimson'>('amber');
  const [selectedUid, setSelectedUid] = useState<string | null>(null);
  const [armedCorrupt, setArmedCorrupt] = useState<boolean>(false);
  const [armedGearUid, setArmedGearUid] = useState<string | null>(null);
  const [armedBulk, setArmedBulk] = useState<boolean>(false);

  void availableStash;
  const forge = depot.forge;
  const activeChar = getActiveCharacter(depot);
  const soulAnchored = Boolean(activeChar?.soulAnchorActive);
  const canForgeAnchor =
    !soulAnchored &&
    forge.bossEmbers >= SOUL_ANCHOR_EMBER_COST &&
    forge.abyssalDust >= SOUL_ANCHOR_DUST_COST;

  const sortedGear = useMemo(() => {
    return [...(depot.gearStash ?? [])]
      .filter((g) => !stagedGearUids?.has(g.uid))
      .sort((a, b) => {
        if (Boolean(a.favorite) !== Boolean(b.favorite)) return a.favorite ? -1 : 1;
        return getGearInstanceScore(b) - getGearInstanceScore(a);
      });
  }, [depot.gearStash, stagedGearUids]);

  const selectedGear = useMemo(
    () => sortedGear.find((g) => g.uid === selectedUid) ?? sortedGear[0] ?? null,
    [sortedGear, selectedUid],
  );

  const salvageableGear = useMemo(
    () => sortedGear.filter((g) => !g.favorite && isSalvageableEquipment(g.itemId)),
    [sortedGear],
  );

  const dupGearCount = useMemo(() => {
    const seen = new Set<string>();
    let dups = 0;
    for (const g of sortedGear) {
      if (!isSalvageableEquipment(g.itemId)) continue;
      if (seen.has(g.itemId)) {
        if (!g.favorite && !g.corruptedImplicit) dups += 1;
      } else {
        seen.add(g.itemId);
      }
    }
    return dups;
  }, [sortedGear]);

  const handleForgeSoulAnchor = () => {
    const res = forgeSoulAnchor(depot);
    if (!res.ok) {
      setNoticeTone('crimson');
      setNotice(res.reason ?? 'Cannot forge Soul-Anchor right now.');
      return;
    }
    onUpdateDepot(res.nextDepot);
    setNoticeTone('green');
    setNotice('Soul-Anchor bound! Your Tier II–III Runic Imbuements will survive your next death.');
  };

  const slotImbuements = getImbuementsForSlot(slot);
  const currentSlotImb = forge.activeImbuements[slot];
  const activeCount = Object.keys(forge.activeImbuements).length;

  const handleCraft = (id: ImbuementId, tier: ImbuementTier) => {
    const res = craftForgeImbuement(depot, id, tier);
    if (!res.ok) {
      setNoticeTone('crimson');
      setNotice(res.reason ?? 'Cannot forge right now.');
      return;
    }
    onUpdateDepot(res.nextDepot);
    const def = IMBUEMENTS[id];
    const roman = IMBUEMENT_TIER_COSTS[tier].roman;
    setNoticeTone('green');
    setNotice(`Forged ${def.name} ${roman} onto your ${def.slot.toUpperCase()} slot!`);
  };

  const handleForgeOrb = (orbId: 'chaos_orb' | 'exalt_orb') => {
    const res = forgeCraftingOrb(depot, orbId);
    if (!res.ok) {
      setNoticeTone('crimson');
      setNotice(res.reason ?? 'Cannot craft orb right now.');
      return;
    }
    onUpdateDepot(res.nextDepot);
    setNoticeTone('green');
    setNotice(`Forged +1 ${CRAFTING_ORBS[orbId].name}!`);
  };

  const handleUseOrb = (orbId: CraftingOrbId) => {
    if (!selectedGear) return;
    if (orbId === 'corruption_orb' && !armedCorrupt) {
      setArmedCorrupt(true);
      setNoticeTone('crimson');
      setNotice(
        `ARMED CORRUPTION: Click ABYSSAL CORRUPTION again to permanently gamble ${getItemDef(selectedGear.itemId)?.name ?? selectedGear.itemId}!`,
      );
      return;
    }
    setArmedCorrupt(false);
    const res = useCraftingOrbOnGear(depot, selectedGear.uid, orbId);
    if (!res.ok) {
      setNoticeTone('crimson');
      setNotice(res.summary);
      return;
    }
    onUpdateDepot(res.nextDepot);
    setNoticeTone(res.outcome === 'brick_warp' ? 'crimson' : res.outcome === 'implicit' || res.outcome === 'overcharge' ? 'green' : 'amber');
    setNotice(res.summary);
  };

  const handleSalvageClick = (g: GearInstance) => {
    setArmedBulk(false);
    const def = getItemDef(g.itemId);
    const dust = getSalvageDustValue(g.itemId) + g.affixes.reduce((s, a) => s + a.tier * 2, 0);
    if (def && onInspectItem) {
      onInspectItem(def, `Salvage for +${dust} Abyssal Dust`, g);
    }
    if (armedGearUid !== g.uid) {
      setArmedGearUid(g.uid);
      setNoticeTone('amber');
      setNotice(`Selected ${def?.name ?? g.itemId} (iLvl ${g.itemLevel}) — click again to salvage (+${dust} Dust).`);
      return;
    }
    const res = salvageGearInstance(depot, g.uid);
    setArmedGearUid(null);
    if (!res.ok) {
      setNoticeTone('crimson');
      setNotice(res.reason ?? 'Could not salvage item.');
      return;
    }
    onUpdateDepot(res.nextDepot);
    setNoticeTone('green');
    setNotice(`Salvaged ${def?.name ?? g.itemId} → +${res.dustGained} Abyssal Dust.`);
  };

  const handleSalvageDuplicates = () => {
    setArmedGearUid(null);
    if (dupGearCount <= 0) {
      setArmedBulk(false);
      setNoticeTone('amber');
      setNotice('No unfavorited duplicate Vault gear to salvage.');
      return;
    }
    if (!armedBulk) {
      setArmedBulk(true);
      setNoticeTone('crimson');
      setNotice(
        `ARMED: Click again to salvage ${dupGearCount} duplicate relic${dupGearCount === 1 ? '' : 's'} into Abyssal Dust (keeps highest-score roll, all ★ Favorites & Corrupted Implicits!).`,
      );
      return;
    }
    const res = bulkSalvageDuplicateGear(depot, stagedGearUids);
    setArmedBulk(false);
    if (res.salvaged <= 0) return;
    onUpdateDepot(res.nextDepot);
    setNoticeTone('green');
    setNotice(`Salvaged ${res.salvaged} duplicate relic${res.salvaged === 1 ? '' : 's'} → +${res.dustGained} Abyssal Dust!`);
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
              src="assets/sprites/blacksmith_vorak.png"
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
              src="assets/loot/loot_gold.png"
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
            {forge.abyssalDust.toLocaleString()} DUST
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
          <div className="rpg-tag-iron" style={{ borderColor: '#f59e0b', color: '#fde68a', padding: '2px 7px', fontSize: '10.5px' }} title="Chaos Reforge Orbs">
            <img src="assets/items/orb_chaos.png" alt="Chaos" style={{ width: '14px', height: '14px', objectFit: 'contain' }} />
            <span>{forge.chaosOrbs ?? 0}</span>
          </div>
          <div className="rpg-tag-iron" style={{ borderColor: '#fef08a', color: '#fef9c3', padding: '2px 7px', fontSize: '10.5px' }} title="Exalted Ember Slams">
            <img src="assets/items/orb_exalt.png" alt="Exalt" style={{ width: '14px', height: '14px', objectFit: 'contain' }} />
            <span>{forge.exaltOrbs ?? 0}</span>
          </div>
          <div className="rpg-tag-iron" style={{ borderColor: '#ef4444', color: '#fca5a5', padding: '2px 7px', fontSize: '10.5px' }} title="Abyssal Corruption Orbs">
            <img src="assets/items/orb_corruption.png" alt="Corruption" style={{ width: '14px', height: '14px', objectFit: 'contain' }} />
            <span>{forge.corruptionOrbs ?? 0}</span>
          </div>
        </div>
      </div>

      {/* 2-Tab Forge Switcher: 3-Orb Crafting Bench vs Runic Imbuements */}
      <div style={{ display: 'flex', gap: '6px' }}>
        <button
          type="button"
          onClick={() => {
            setForgeTab('bench');
            setArmedCorrupt(false);
          }}
          className={forgeTab === 'bench' ? 'rpg-btn-brass' : 'rpg-btn-iron'}
          style={{ padding: '7px 14px', fontFamily: 'var(--font-title)', fontSize: '11.5px', fontWeight: 700 }}
        >
          3-ORB CRAFTING BENCH (REFORGE • EXALT • CORRUPT)
        </button>
        <button
          type="button"
          onClick={() => setForgeTab('imbuements')}
          className={forgeTab === 'imbuements' ? 'rpg-btn-brass' : 'rpg-btn-iron'}
          style={{ padding: '7px 14px', fontFamily: 'var(--font-title)', fontSize: '11.5px', fontWeight: 700 }}
        >
          RUNIC IMBUEMENTS ({activeCount}/3) &amp; SALVAGE
        </button>
      </div>

      {notice && (
        <div
          className="rpg-well"
          style={{
            padding: '7px 12px',
            borderColor: noticeTone === 'green' ? '#4ade80' : noticeTone === 'crimson' ? '#ef4444' : '#f59e0b',
            background:
              noticeTone === 'green'
                ? 'rgba(20, 83, 45, 0.35)'
                : noticeTone === 'crimson'
                  ? 'rgba(127, 29, 29, 0.38)'
                  : 'rgba(120, 53, 15, 0.3)',
            color: noticeTone === 'green' ? '#bbf7d0' : noticeTone === 'crimson' ? '#fecaca' : '#fef08a',
            fontSize: '12px',
            fontWeight: 600,
          }}
        >
          <AnvilIcon size={13} color={noticeTone === 'green' ? '#4ade80' : noticeTone === 'crimson' ? '#ef4444' : '#f59e0b'} /> {notice}
        </div>
      )}

      {/* TAB 1: 3-ORB HARDCORE CRAFTING BENCH */}
      {forgeTab === 'bench' && (
        <div className="rpg-grid-2col-split">
          {/* LEFT: ROLLED VAULT GEAR PICKER */}
          <div className="rpg-iron-panel" style={{ padding: '12px', display: 'flex', flexDirection: 'column', gap: '8px' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <span style={{ fontFamily: 'var(--font-title)', fontSize: '13px', fontWeight: 700, color: '#f3d078' }}>
                SELECT VAULT GEAR ({sortedGear.length})
              </span>
              <span style={{ fontSize: '10px', color: '#b5acc2' }}>Click item to place on Anvil</span>
            </div>
            {sortedGear.length === 0 ? (
              <div className="rpg-well" style={{ padding: '20px 12px', textAlign: 'center', fontSize: '12px', color: '#9c92aa' }}>
                Extract rolled weapons, armors, shields, rings, or Class Uniques to craft them on Vorak’s Anvil!
              </div>
            ) : (
              <div
                className="rpg-well"
                style={{
                  display: 'grid',
                  gridTemplateColumns: 'repeat(5, 1fr)',
                  padding: '8px',
                  maxHeight: '320px',
                  overflowY: 'auto',
                  gap: '6px',
                  alignContent: 'start',
                }}
              >
                {sortedGear.map((g) => {
                  const def = getItemDef(g.itemId);
                  if (!def) return null;
                  const active = selectedGear?.uid === g.uid;
                  return (
                    <button
                      key={g.uid}
                      type="button"
                      onClick={() => {
                        setSelectedUid(g.uid);
                        setArmedCorrupt(false);
                        onInspectItem?.(def, `iLvl ${g.itemLevel} • ${g.affixes.length} Affix(es)`, g);
                      }}
                      className="rpg-slot"
                      style={{
                        height: '52px',
                        position: 'relative',
                        display: 'grid',
                        placeItems: 'center',
                        cursor: 'pointer',
                        borderColor: active
                          ? '#fef08a'
                          : g.corrupted
                            ? '#ef4444'
                            : def.isClassUnique
                              ? '#fbbf24'
                              : RARITY_BORDER[def.rarity],
                        boxShadow: active ? '0 0 12px rgba(254, 240, 138, 0.45)' : undefined,
                      }}
                    >
                      <img src={getItemIconUrl(g.itemId)} alt={def.name} style={{ width: '36px', height: '36px', objectFit: 'contain' }} />
                      {g.favorite && (
                        <span style={{ position: 'absolute', top: '1px', left: '2px', fontSize: '9px', color: '#facc15' }}>★</span>
                      )}
                      {g.corrupted && (
                        <span style={{ position: 'absolute', top: '1px', right: '2px', fontSize: '7.5px', fontWeight: 700, color: '#fca5a5', background: 'rgba(127,29,29,0.9)', padding: '0 2px' }}>
                          COR
                        </span>
                      )}
                      <span style={{ position: 'absolute', bottom: '1px', right: '2px', fontSize: '8.5px', color: '#fef08a', background: 'rgba(10,8,14,0.8)', padding: '0 2px' }}>
                        {g.affixes.length}A
                      </span>
                    </button>
                  );
                })}
              </div>
            )}
          </div>

          {/* RIGHT: VORAK'S ANVIL PEDESTAL & 3 ORB ACTIONS */}
          <div className="rpg-iron-panel" style={{ padding: '12px', display: 'flex', flexDirection: 'column', gap: '10px' }}>
            {selectedGear && getItemDef(selectedGear.itemId) ? (() => {
              const def = getItemDef(selectedGear.itemId)!;
              const isLocked = Boolean(selectedGear.corrupted);
              const canChaos = !isLocked && (forge.chaosOrbs ?? 0) > 0;
              const canExalt = !isLocked && selectedGear.affixes.length < 4 && (forge.exaltOrbs ?? 0) > 0;
              const canCorrupt = !isLocked && (forge.corruptionOrbs ?? 0) > 0;
              return (
                <>
                  <div className="rpg-well" style={{ padding: '10px 12px', borderColor: isLocked ? '#ef4444' : '#c89b3c' }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                      <div className="rpg-slot" style={{ width: '48px', height: '48px', display: 'grid', placeItems: 'center', flexShrink: 0, borderColor: isLocked ? '#ef4444' : def.colorHex }}>
                        <img src={getItemIconUrl(def.id)} alt={def.name} style={{ width: '40px', height: '40px', objectFit: 'contain' }} />
                      </div>
                      <div style={{ flex: 1, minWidth: 0 }}>
                        <div style={{ fontFamily: 'var(--font-title)', fontSize: '14.5px', fontWeight: 700, color: def.colorHex, display: 'flex', alignItems: 'center', gap: '6px', flexWrap: 'wrap' }}>
                          <span>{def.name}</span>
                          <span style={{ fontSize: '9px', color: '#b5acc2', border: '1px solid #52473d', padding: '0 4px' }}>
                            iLvl {selectedGear.itemLevel}
                          </span>
                          {selectedGear.corrupted && (
                            <span style={{ fontSize: '9px', color: '#fca5a5', background: 'rgba(127,29,29,0.75)', border: '1px solid #ef4444', padding: '0 5px' }}>
                              {selectedGear.bricked ? 'CORRUPTED • WARPED' : 'CORRUPTED'}
                            </span>
                          )}
                        </div>
                        <div style={{ fontSize: '10.5px', color: '#c4bcd0', marginTop: '2px' }}>
                          {def.rarity.toUpperCase()} {def.slot?.toUpperCase()} • {selectedGear.affixes.length}/4 Affixes
                        </div>
                      </div>
                    </div>

                    {selectedGear.corruptedImplicit && (
                      <div style={{ marginTop: '8px', padding: '5px 8px', background: 'rgba(127,29,29,0.34)', border: '1px solid #ef4444', color: '#fef08a', fontSize: '11.5px', fontWeight: 700 }}>
                        ☠ IMPLICIT: {formatCorruptedImplicit(selectedGear.corruptedImplicit)}
                      </div>
                    )}

                    <div style={{ marginTop: '8px', display: 'flex', flexDirection: 'column', gap: '3px' }}>
                      {selectedGear.affixes.length === 0 ? (
                        <div style={{ fontSize: '11px', color: '#9c92aa' }}>No rolled affixes yet — slam an Exalted Ember!</div>
                      ) : (
                        selectedGear.affixes.map((roll) => (
                          <div
                            key={roll.affixId}
                            style={{
                              fontSize: '11.5px',
                              fontWeight: roll.isSuperTier ? 700 : 600,
                              color: roll.isSuperTier ? '#fef08a' : roll.tier >= 4 ? '#93c5fd' : '#86efac',
                            }}
                          >
                            ✦ {formatAffixRoll(roll)}
                          </div>
                        ))
                      )}
                    </div>
                  </div>

                  {/* 3 HARDCORE CRAFTING ORBS */}
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '7px' }}>
                    {/* 1. Chaos Reforge Orb */}
                    <div className="rpg-well" style={{ padding: '8px 10px', display: 'flex', alignItems: 'center', gap: '9px' }}>
                      <img src="assets/items/orb_chaos.png" alt="Chaos Orb" style={{ width: '34px', height: '34px', objectFit: 'contain', flexShrink: 0 }} />
                      <div style={{ flex: 1, minWidth: 0 }}>
                        <div style={{ fontSize: '11px', fontWeight: 700, color: '#f59e0b' }}>
                          CHAOS REFORGE ORB (HELD: {forge.chaosOrbs ?? 0})
                        </div>
                        <div style={{ fontSize: '10px', color: '#d4c6ae' }}>Re-rolls all Prefixes &amp; Suffixes cleanly.</div>
                      </div>
                      <button
                        type="button"
                        onClick={() => handleForgeOrb('chaos_orb')}
                        className="rpg-btn-iron"
                        style={{ padding: '5px 7px', fontSize: '9px', color: '#fde68a', whiteSpace: 'nowrap' }}
                        title={`Craft +1 Chaos Orb (${CHAOS_CRAFT_GOLD} gp + ${CHAOS_CRAFT_DUST} Dust)`}
                      >
                        +1 ({CHAOS_CRAFT_GOLD}g•{CHAOS_CRAFT_DUST}D)
                      </button>
                      <button
                        type="button"
                        disabled={!canChaos}
                        onClick={() => handleUseOrb('chaos_orb')}
                        className={canChaos ? 'rpg-btn-brass' : 'rpg-btn-iron'}
                        style={{ padding: '6px 10px', fontSize: '10px', fontWeight: 700, opacity: canChaos ? 1 : 0.45, cursor: canChaos ? 'pointer' : 'not-allowed' }}
                      >
                        REFORGE
                      </button>
                    </div>

                    {/* 2. Exalted Ember Slam */}
                    <div className="rpg-well" style={{ padding: '8px 10px', display: 'flex', alignItems: 'center', gap: '9px' }}>
                      <img src="assets/items/orb_exalt.png" alt="Exalt Slam" style={{ width: '34px', height: '34px', objectFit: 'contain', flexShrink: 0 }} />
                      <div style={{ flex: 1, minWidth: 0 }}>
                        <div style={{ fontSize: '11px', fontWeight: 700, color: '#fef08a' }}>
                          EXALTED EMBER SLAM (HELD: {forge.exaltOrbs ?? 0})
                        </div>
                        <div style={{ fontSize: '10px', color: '#d4c6ae' }}>Adds +1 new affix (up to 4 affixes max).</div>
                      </div>
                      <button
                        type="button"
                        onClick={() => handleForgeOrb('exalt_orb')}
                        className="rpg-btn-iron"
                        style={{ padding: '5px 7px', fontSize: '9px', color: '#fb923c', whiteSpace: 'nowrap' }}
                        title={`Craft +1 Exalt Slam (${EXALT_CRAFT_EMBERS} Ember + ${EXALT_CRAFT_DUST} Dust)`}
                      >
                        +1 ({EXALT_CRAFT_EMBERS}E•{EXALT_CRAFT_DUST}D)
                      </button>
                      <button
                        type="button"
                        disabled={!canExalt}
                        onClick={() => handleUseOrb('exalt_orb')}
                        className={canExalt ? 'rpg-btn-brass' : 'rpg-btn-iron'}
                        style={{ padding: '6px 10px', fontSize: '10px', fontWeight: 700, opacity: canExalt ? 1 : 0.45, cursor: canExalt ? 'pointer' : 'not-allowed' }}
                      >
                        SLAM +1
                      </button>
                    </div>

                    {/* 3. Abyssal Corruption Orb */}
                    <div className="rpg-well" style={{ padding: '8px 10px', borderColor: armedCorrupt ? '#ef4444' : 'rgba(239,68,68,0.5)', background: 'rgba(69,10,10,0.34)', display: 'flex', alignItems: 'center', gap: '9px' }}>
                      <img src="assets/items/orb_corruption.png" alt="Corruption Orb" style={{ width: '34px', height: '34px', objectFit: 'contain', flexShrink: 0 }} />
                      <div style={{ flex: 1, minWidth: 0 }}>
                        <div style={{ fontSize: '11px', fontWeight: 700, color: '#fca5a5' }}>
                          ABYSSAL CORRUPTION (HELD: {forge.corruptionOrbs ?? 0})
                        </div>
                        <div style={{ fontSize: '9.5px', color: '#e2dce9' }}>
                          40% Massive Implicit • 25% S+ (+35%) • 20% Lock • 15% Brick-Warp
                        </div>
                      </div>
                      <button
                        type="button"
                        disabled={!canCorrupt}
                        onClick={() => handleUseOrb('corruption_orb')}
                        className={canCorrupt ? 'rpg-btn-crimson rpg-cta' : 'rpg-btn-iron'}
                        style={{ padding: '6px 10px', fontSize: '10px', fontWeight: 700, opacity: canCorrupt ? 1 : 0.45, cursor: canCorrupt ? 'pointer' : 'not-allowed', whiteSpace: 'nowrap' }}
                      >
                        {armedCorrupt ? 'CONFIRM CORRUPT!' : 'CORRUPT'}
                      </button>
                    </div>
                  </div>
                </>
              );
            })() : (
              <div style={{ padding: '24px 12px', textAlign: 'center', color: '#9c92aa', fontSize: '12px' }}>
                Select an item from your Vault on the left to begin crafting.
              </div>
            )}
          </div>
        </div>
      )}

      {/* TAB 2: RUNIC IMBUEMENTS & SALVAGE ANVIL */}
      {forgeTab === 'imbuements' && (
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
                      ? `${imbDef.shortTag} ${IMBUEMENT_TIER_COSTS[imbued.tier].roman}`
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
                      {im.name}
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
              <div style={{ fontFamily: 'var(--font-title)', fontSize: '12px', fontWeight: 700, color: soulAnchored ? '#72b586' : '#e6c16c' }}>
                VORAK’S SOUL-ANCHOR {soulAnchored ? '(BOUND)' : ''}
              </div>
              <div style={{ fontSize: '10.5px', color: '#d4c6ae', marginTop: '2px', lineHeight: 1.3 }}>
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
            disabled={dupGearCount <= 0}
            onClick={handleSalvageDuplicates}
            className={dupGearCount > 0 ? 'rpg-btn-crimson rpg-cta' : 'rpg-btn-iron'}
            style={{
              padding: '9px 12px',
              fontFamily: 'var(--font-title)',
              fontSize: '11px',
              fontWeight: 700,
              borderColor: armedBulk ? '#facc15' : undefined,
              boxShadow: armedBulk ? '0 0 14px rgba(239, 68, 68, 0.55)' : undefined,
              opacity: dupGearCount > 0 ? 1 : 0.55,
              cursor: dupGearCount > 0 ? 'pointer' : 'not-allowed',
              letterSpacing: '0.7px',
            }}
          >
            {dupGearCount > 0 ? (
              <span style={{ display: 'inline-flex', alignItems: 'center', justifyContent: 'center', gap: '6px' }}>
                <AnvilIcon size={12} color="#fef08a" />
                {armedBulk
                  ? `CONFIRM SALVAGE ${dupGearCount} DUPLICATES?`
                  : `SALVAGE ${dupGearCount} DUPLICATE RELICS (+DUST)`}
              </span>
            ) : (
              'NO DUPLICATE GEAR IN VAULT (KEEPS BEST ROLL + ★ FAVORITES)'
            )}
          </button>

          <div style={{ fontSize: '10.5px', color: '#b5acc2' }}>
            Click once to inspect/arm, click again to salvage rolled Vault gear into Abyssal Dust (★ Favorites, Staged gear &amp; Amulet of Loss are always protected):
          </div>

          {salvageableGear.length === 0 ? (
            <div className="rpg-well" style={{ padding: '18px 12px', textAlign: 'center', fontSize: '11.5px', color: '#8f85a0' }}>
              No unfavorited salvageable gear in your Iron Depot Vault. Extract weapons, armor, shields, or rings to fuel the Forge!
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
              {salvageableGear.map((g) => {
                const def = getItemDef(g.itemId);
                if (!def) return null;
                const dust = getSalvageDustValue(g.itemId) + g.affixes.reduce((s, a) => s + a.tier * 2, 0);
                const armed = armedGearUid === g.uid;
                return (
                  <button
                    key={g.uid}
                    type="button"
                    onMouseEnter={() => onInspectItem?.(def, `Salvage iLvl ${g.itemLevel} for +${dust} Abyssal Dust`, g)}
                    onClick={() => handleSalvageClick(g)}
                    title={
                      armed
                        ? `CONFIRM: Salvage ${def.name} → +${dust} Abyssal Dust`
                        : `Click to arm ${def.name} (iLvl ${g.itemLevel}) → +${dust} Dust`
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
                      src={getItemIconUrl(g.itemId)}
                      alt={def.name}
                      style={{ width: '30px', height: '30px', objectFit: 'contain' }}
                    />
                    <span
                      style={{
                        position: 'absolute',
                        top: '2px',
                        right: '4px',
                        fontSize: '8.5px',
                        fontWeight: 700,
                        color: '#fef08a',
                        textShadow: '1px 1px 0 #000',
                      }}
                    >
                      {g.affixes.length}A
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
      )}
    </div>
  );
}
