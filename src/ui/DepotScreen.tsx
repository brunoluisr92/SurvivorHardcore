import { useMemo, useState } from 'react';
import { getItemDef } from '../data/items';
import { getSpellDef } from '../data/spells';
import type { EquipmentSlot, ItemDef, SpellDef, VocationId } from '../data/types';
import { VOCATIONS } from '../data/vocations';
import type { InventoryStack } from '../sim/types';
import {
  addItemToStash,
  removeItemFromStash,
  saveDepot,
  type DepotState,
} from '../storage/persistence';
import { ShieldIcon, SkullIcon, SwordIcon } from './PixelIcons';
import { getActionIconUrl, getItemIconUrl } from './spellIcons';

interface DepotScreenProps {
  depot: DepotState;
  onBackToTitle: () => void;
  onUpdateDepot: (next: DepotState) => void;
  onStartRun: (
    vocationId: VocationId,
    carriedEquipment: Partial<Record<EquipmentSlot, string>>,
    carriedBackpack: InventoryStack[],
  ) => void;
}

const TEMPLE_SHOP_IDS = [
  'health_potion',
  'mana_potion',
  'rune_fireball',
  'rune_death',
  'rune_barrier',
  'time_ring',
  'amulet_of_loss',
];

const RARITY_BORDER: Record<string, string> = {
  common: '#5c5566',
  uncommon: '#4ade80',
  rare: '#60a5fa',
  epic: '#c084fc',
  legendary: '#f0c75e',
};

const PREVIEW_SLOTS: EquipmentSlot[] = ['amulet', 'weapon', 'armor', 'shield', 'ring', 'boots'];

function formatItemStats(def: ItemDef): string {
  const parts: string[] = [];
  const s = def.stats;
  if (s) {
    if (s.attackBonus) parts.push(`+${s.attackBonus} ATK`);
    if (s.armor) parts.push(`+${s.armor} ARM`);
    if (s.shieldDef) parts.push(`+${s.shieldDef} DEF`);
    if (s.magicLevelBonus) parts.push(`+${s.magicLevelBonus} ML`);
    if (s.maxHpBonus) parts.push(`+${s.maxHpBonus} HP`);
    if (s.maxManaBonus) parts.push(`+${s.maxManaBonus} MP`);
    if (s.speedBonus) parts.push(`+${s.speedBonus} SPD`);
    if (s.fireResist) parts.push(`+${Math.round(s.fireResist * 100)}% Fire Res`);
    if (s.earthResist) parts.push(`+${Math.round(s.earthResist * 100)}% Earth Res`);
    if (s.physicalResist) parts.push(`+${Math.round(s.physicalResist * 100)}% Phys Res`);
    if (s.hybridElement) parts.push(`50% ${s.hybridElement.toUpperCase()}`);
    if (s.wandManaCost) parts.push(`${s.wandManaCost} MP/shot`);
  }
  return parts.join(' • ');
}

export function DepotScreen({ depot, onBackToTitle, onUpdateDepot, onStartRun }: DepotScreenProps) {
  const [vocationId, setVocationId] = useState<VocationId>(depot.lastVocation);
  // Transactional staging: NEVER mutates depot.stash until handleLaunch()!
  // Clicking ← TITLE or refreshing before descending safely preserves every Vault item.
  const [stagedEquipment, setStagedEquipment] = useState<Partial<Record<EquipmentSlot, string>>>({});
  const [stagedBackpack, setStagedBackpack] = useState<InventoryStack[]>([]);
  const [inspected, setInspected] = useState<
    | { kind: 'item'; def: ItemDef; hint: string }
    | { kind: 'spell'; spell: SpellDef }
    | null
  >(null);

  const voc = VOCATIONS[vocationId];
  const hasAoL = stagedEquipment.amulet === 'amulet_of_loss';

  // Compute remaining Vault view dynamically by subtracting staged equipment & backpack from depot.stash
  const displayedStash = useMemo(() => {
    let view = depot.stash.map((s) => ({ ...s }));
    for (const itemId of Object.values(stagedEquipment)) {
      if (itemId) view = removeItemFromStash(view, itemId, 1);
    }
    for (const stack of stagedBackpack) {
      view = removeItemFromStash(view, stack.itemId, stack.count);
    }
    return view;
  }, [depot.stash, stagedEquipment, stagedBackpack]);

  // Effective preview gear (starter gear overridden by any staged Depot gear)
  const previewGear: Partial<Record<EquipmentSlot, string>> = useMemo(
    () => ({
      weapon: voc.startingWeaponId,
      armor: voc.startingArmorId,
      ...(voc.startingShieldId ? { shield: voc.startingShieldId } : {}),
      ...stagedEquipment,
    }),
    [voc, stagedEquipment],
  );

  // Live effective stats matching in-run computePlayerStats() 1:1!
  const effectiveStats = useMemo(() => {
    let hp = voc.baseHp;
    let mp = voc.baseMana;
    let arm = voc.baseArmor;
    let def = voc.baseShieldDef;
    let spd = voc.baseSpeed;
    for (const itemId of Object.values(previewGear)) {
      if (!itemId) continue;
      const item = getItemDef(itemId);
      if (!item?.stats) continue;
      if (item.stats.maxHpBonus) hp += item.stats.maxHpBonus;
      if (item.stats.maxManaBonus) mp += item.stats.maxManaBonus;
      if (item.stats.armor) arm += item.stats.armor;
      if (item.stats.shieldDef) def += item.stats.shieldDef;
      if (item.stats.speedBonus) spd += item.stats.speedBonus;
    }
    return { hp, mp, arm, def, spd };
  }, [voc, previewGear]);

  // Starting combat/heal spells to preview on the Hero Pedestal
  const starterSpellPreview = useMemo(() => {
    return voc.startingSpells
      .filter((id) => id !== 'cure_poison' && id !== 'lantern_light' && id !== 'haste')
      .map((id) => getSpellDef(id))
      .filter((s): s is SpellDef => Boolean(s))
      .slice(0, 5);
  }, [voc]);

  const buyTempleItem = (itemId: string) => {
    const def = getItemDef(itemId);
    if (!def || depot.gold < def.shopPrice) return;
    const next: DepotState = {
      ...depot,
      gold: depot.gold - def.shopPrice,
      stash: addItemToStash(depot.stash, itemId, 1),
    };
    saveDepot(next);
    onUpdateDepot(next);
  };

  const sellFromVault = (itemId: string) => {
    const def = getItemDef(itemId);
    if (!def || def.sellValue <= 0) return;
    const avail = displayedStash.find((s) => s.itemId === itemId)?.count ?? 0;
    if (avail <= 0) return;
    const next: DepotState = {
      ...depot,
      gold: depot.gold + def.sellValue,
      stash: removeItemFromStash(depot.stash, itemId, 1),
    };
    saveDepot(next);
    onUpdateDepot(next);
  };

  const stageFromVault = (itemId: string) => {
    const def = getItemDef(itemId);
    if (!def) return;
    const avail = displayedStash.find((s) => s.itemId === itemId)?.count ?? 0;
    if (avail <= 0) return;

    if (def.category === 'equipment' && def.slot) {
      setStagedEquipment((prev) => ({ ...prev, [def.slot!]: itemId }));
    } else {
      setStagedBackpack((prev) => {
        const copy = prev.map((s) => ({ ...s }));
        const found = copy.find((s) => s.itemId === itemId);
        if (found) found.count += 1;
        else copy.push({ itemId, count: 1 });
        return copy;
      });
    }
  };

  const unstageEquipment = (slot: EquipmentSlot) => {
    if (!stagedEquipment[slot]) return;
    setStagedEquipment((prev) => {
      const next = { ...prev };
      delete next[slot];
      return next;
    });
  };

  const unstageBackpack = (itemId: string) => {
    setStagedBackpack((prev) => {
      const copy = prev.map((s) => ({ ...s }));
      const idx = copy.findIndex((s) => s.itemId === itemId);
      if (idx === -1) return prev;
      copy[idx]!.count -= 1;
      if (copy[idx]!.count <= 0) copy.splice(idx, 1);
      return copy;
    });
  };

  // Commit transactional deductions ONLY when descending into the Catacombs!
  const handleLaunch = () => {
    const nextDepot: DepotState = {
      ...depot,
      stash: displayedStash,
      lastVocation: vocationId,
    };
    saveDepot(nextDepot);
    onUpdateDepot(nextDepot);
    onStartRun(vocationId, stagedEquipment, stagedBackpack);
  };

  const depotCells: Array<InventoryStack | null> = [...displayedStash];
  while (depotCells.length < 18) depotCells.push(null);

  const packCells: Array<InventoryStack | null> = [...stagedBackpack];
  while (packCells.length < 12) packCells.push(null);

  return (
    <div
      style={{
        position: 'relative',
        width: '100%',
        height: '100%',
        overflow: 'auto',
        backgroundColor: '#09070c',
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        padding: '16px',
      }}
    >
      {/* Atmospheric AI Torchlit Temple Sanctuary Backdrop */}
      <div
        style={{
          position: 'fixed',
          inset: 0,
          backgroundImage: 'url(/assets/temple_bg.jpg)',
          backgroundSize: 'cover',
          backgroundPosition: 'center',
          filter: 'brightness(0.68) contrast(1.08)',
          zIndex: 0,
        }}
      />
      <div
        style={{
          position: 'fixed',
          inset: 0,
          background:
            'radial-gradient(ellipse at 50% 45%, rgba(16,12,22,0.22) 0%, rgba(9,7,13,0.74) 100%)',
          zIndex: 1,
        }}
      />

      {/* margin: auto 0 centers cleanly on 1440x900 AND never clips top on 1280x720! */}
      <div
        style={{
          position: 'relative',
          zIndex: 2,
          margin: 'auto 0',
          maxWidth: '1120px',
          width: '100%',
          display: 'flex',
          flexDirection: 'column',
          gap: '10px',
        }}
      >
        {/* Ornate Top Sanctuary Crest */}
        <header
          className="rpg-gold-frame"
          style={{
            padding: '10px 16px',
            backgroundColor: 'rgba(20, 16, 26, 0.92)',
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            flexWrap: 'wrap',
            gap: '12px',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: '14px' }}>
            <button
              type="button"
              onClick={onBackToTitle}
              className="rpg-icon-btn"
              style={{ width: 'auto', padding: '0 10px', fontSize: '9px' }}
            >
              ← TITLE
            </button>
            <div>
              <h1
                style={{
                  fontFamily: 'var(--font-title)',
                  fontSize: '24px',
                  letterSpacing: '2px',
                  color: 'var(--ui-gold-bright)',
                  margin: 0,
                  textShadow: '2px 2px 0 #09070c',
                }}
              >
                ASHGATE TEMPLE SANCTUARY
              </h1>
              <div style={{ fontSize: '9px', color: '#c4bcd0', marginTop: '2px' }}>
                EQUIP STASHED RELICS FROM YOUR IRON VAULT OR RESUPPLY BEFORE DESCENDING
              </div>
            </div>
          </div>

          <div
            className="rpg-well"
            style={{
              padding: '6px 14px',
              display: 'flex',
              alignItems: 'center',
              gap: '10px',
              borderColor: '#c89b3c',
            }}
          >
            <img
              src="/assets/loot/loot_gold.png"
              alt="Gold"
              style={{ width: '24px', height: '24px', imageRendering: 'pixelated' }}
            />
            <div>
              <div style={{ fontSize: '9px', color: '#b5acc2' }}>VAULT GOLD</div>
              <div style={{ fontSize: '16px', color: 'var(--ui-gold-bright)' }}>{depot.gold} gp</div>
            </div>
          </div>
        </header>

        {/* Main 2-Wing Layout: Left Hero Pedestal | Right Visual RPG Grids */}
        <div style={{ display: 'grid', gridTemplateColumns: '386px 1fr', gap: '12px', alignItems: 'stretch' }}>
          {/* LEFT WING: Hero Pedestal & Live Paper-Doll Preview */}
          <section
            className="rpg-iron-panel"
            style={{
              padding: '12px',
              display: 'flex',
              flexDirection: 'column',
              gap: '10px',
            }}
          >
            {/* Vocation Selector Strip */}
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: '5px' }}>
              {(['knight', 'sorcerer', 'paladin', 'druid'] as VocationId[]).map((vid) => {
                const v = VOCATIONS[vid];
                const selected = vocationId === vid;
                return (
                  <button
                    key={vid}
                    type="button"
                    onClick={() => setVocationId(vid)}
                    className={selected ? 'rpg-gold-frame' : 'rpg-well'}
                    style={{
                      padding: '6px 2px',
                      fontSize: '9px',
                      color: selected ? '#fef08a' : v.accentColor,
                      cursor: 'pointer',
                      whiteSpace: 'nowrap',
                    }}
                  >
                    {v.name.toUpperCase()}
                  </button>
                );
              })}
            </div>

            {/* Glowing Stone Altar Pedestal Showcase */}
            <div
              className="rpg-well"
              style={{
                padding: '12px',
                display: 'flex',
                flexDirection: 'column',
                alignItems: 'center',
                background:
                  'radial-gradient(circle at 50% 42%, rgba(200,155,60,0.18) 0%, rgba(28,22,38,0.88) 52%, rgba(12,10,16,0.96) 100%)',
                borderColor: '#655b75',
              }}
            >
              <div style={{ fontSize: '13px', fontFamily: 'var(--font-title)', color: 'var(--ui-gold-bright)', letterSpacing: '2px' }}>
                {voc.name.toUpperCase()}
              </div>
              <div
                style={{
                  position: 'relative',
                  width: '106px',
                  height: '106px',
                  display: 'grid',
                  placeItems: 'center',
                  margin: '4px 0',
                }}
              >
                <div
                  style={{
                    position: 'absolute',
                    bottom: '6px',
                    width: '72px',
                    height: '18px',
                    borderRadius: '50%',
                    background: 'radial-gradient(ellipse, rgba(240,199,94,0.34) 0%, transparent 72%)',
                    border: '1px solid rgba(200,155,60,0.45)',
                  }}
                />
                <img
                  src={`/assets/sprites/${vocationId}.png`}
                  alt={voc.name}
                  style={{ width: '94px', height: '94px', imageRendering: 'pixelated', objectFit: 'contain', position: 'relative', zIndex: 1 }}
                />
              </div>
              <div
                style={{
                  fontFamily: 'var(--font-log)',
                  fontSize: '16px',
                  color: '#d4cedb',
                  textAlign: 'center',
                  lineHeight: 1.15,
                  minHeight: '36px',
                }}
              >
                {voc.tagline}
              </div>

              {/* Live Calculated Stat Pills (includes starter + risked Depot gear!) */}
              <div
                style={{
                  display: 'grid',
                  gridTemplateColumns: 'repeat(4, 1fr)',
                  gap: '5px',
                  width: '100%',
                  marginTop: '8px',
                  fontSize: '9px',
                  textAlign: 'center',
                }}
              >
                <div className="rpg-slot" style={{ padding: '4px 2px', color: '#f87171' }}>
                  HP {effectiveStats.hp}
                </div>
                <div className="rpg-slot" style={{ padding: '4px 2px', color: '#60a5fa' }}>
                  MP {effectiveStats.mp}
                </div>
                <div className="rpg-slot" style={{ padding: '4px 2px', color: '#e2e8f0' }}>
                  ARM {effectiveStats.arm}
                </div>
                <div className="rpg-slot" style={{ padding: '4px 2px', color: '#f0c75e' }}>
                  DEF {effectiveStats.def}
                </div>
              </div>

              {/* Starting Spells Preview Strip */}
              <div style={{ width: '100%', marginTop: '8px', display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '6px' }}>
                <span style={{ fontSize: '9px', color: '#b5acc2' }}>STARTER SPELLS:</span>
                <div style={{ display: 'flex', gap: '4px' }}>
                  {starterSpellPreview.map((sp) => (
                    <div
                      key={sp.id}
                      onMouseEnter={() => setInspected({ kind: 'spell', spell: sp })}
                      onMouseLeave={() => setInspected(null)}
                      className="rpg-slot"
                      style={{
                        width: '32px',
                        height: '32px',
                        display: 'grid',
                        placeItems: 'center',
                        borderColor: sp.colorHex,
                        cursor: 'help',
                      }}
                    >
                      <img
                        src={getActionIconUrl(sp.id)}
                        alt={sp.name}
                        style={{ width: '26px', height: '26px', imageRendering: 'pixelated' }}
                      />
                    </div>
                  ))}
                </div>
              </div>
            </div>

            {/* Live 6-Slot Equipped Loadout Row */}
            <div>
              <div style={{ fontSize: '9px', color: '#c4bcd0', marginBottom: '5px' }}>
                EQUIPPED LOADOUT (GOLD = RISKED DEPOT GEAR)
              </div>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(6, 1fr)', gap: '5px' }}>
                {PREVIEW_SLOTS.map((slot) => {
                  const itemId = previewGear[slot];
                  const def = itemId ? getItemDef(itemId) : undefined;
                  const isRisked = Boolean(stagedEquipment[slot]);
                  return (
                    <button
                      key={slot}
                      type="button"
                      onClick={() => isRisked && unstageEquipment(slot)}
                      onMouseEnter={() =>
                        def &&
                        setInspected({
                          kind: 'item',
                          def,
                          hint: isRisked
                            ? 'Risked Depot Relic — click to return safely to Vault.'
                            : 'Starter vocation equipment (free).',
                        })
                      }
                      onMouseLeave={() => setInspected(null)}
                      className="rpg-slot"
                      style={{
                        height: '48px',
                        display: 'grid',
                        placeItems: 'center',
                        cursor: isRisked ? 'pointer' : 'help',
                        borderColor: isRisked ? '#f0c75e' : def ? RARITY_BORDER[def.rarity] : undefined,
                        boxShadow: isRisked ? 'inset 0 0 8px rgba(240,199,94,0.3)' : undefined,
                      }}
                    >
                      {def ? (
                        <img
                          src={getItemIconUrl(def.id)}
                          alt={def.name}
                          style={{ width: '34px', height: '34px', imageRendering: 'pixelated' }}
                        />
                      ) : (
                        <span style={{ fontSize: '9px', color: '#7c728d' }}>
                          {slot.slice(0, 4).toUpperCase()}
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Hardcore Death Seal */}
            <div
              className="rpg-well"
              style={{
                padding: '8px 10px',
                borderColor: hasAoL ? '#4ade80' : '#ef4444',
                marginTop: 'auto',
              }}
            >
              <div style={{ fontSize: '9px', color: hasAoL ? '#4ade80' : '#ff4d4d', display: 'flex', alignItems: 'center', gap: '6px' }}>
                {hasAoL ? <ShieldIcon size={12} color="#4ade80" /> : <SkullIcon size={12} color="#ff4d4d" />}
                {hasAoL ? 'PROTECTED BY AMULET OF LOSS' : 'UNPROTECTED HARDCORE DESCENT'}
              </div>
              <div style={{ fontFamily: 'var(--font-log)', fontSize: '15px', color: '#d4cedb', marginTop: '2px', lineHeight: 1.12 }}>
                {hasAoL
                  ? 'Shatters on death to save all equipped gear & backpack items back to Vault.'
                  : 'Dying permanently destroys all risked gear, backpack loot, and unbanked Gold.'}
              </div>
            </div>
          </section>

          {/* RIGHT WING: Classic RPG Visual Inventory Grids + Shared Hover Inspector */}
          <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '10px', flex: 1 }}>
              {/* Depot Vault 6x3 Scrollable Square Grid */}
              <section className="rpg-iron-panel" style={{ padding: '12px', display: 'flex', flexDirection: 'column', gap: '8px' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                  <span style={{ fontSize: '10px', color: 'var(--ui-gold-bright)' }}>IRON DEPOT VAULT</span>
                  <span style={{ fontSize: '9px', color: '#b5acc2' }}>LMB PACK • RMB SELL</span>
                </div>
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(6, 1fr)', gap: '5px', maxHeight: '160px', overflowY: 'auto' }}>
                  {depotCells.map((stack, i) => {
                    const def = stack ? getItemDef(stack.itemId) : undefined;
                    return (
                      <button
                        key={stack ? stack.itemId : `empty_vault_${i}`}
                        type="button"
                        aria-disabled={!stack}
                        onClick={() => stack && stageFromVault(stack.itemId)}
                        onContextMenu={(e) => {
                          e.preventDefault();
                          if (stack) sellFromVault(stack.itemId);
                        }}
                        onMouseEnter={() =>
                          def &&
                          setInspected({
                            kind: 'item',
                            def,
                            hint:
                              def.category === 'equipment'
                                ? `LMB to equip & risk • RMB to sell (+${def.sellValue} gp).`
                                : `LMB to pack 1 • RMB to sell (+${def.sellValue} gp).`,
                          })
                        }
                        onMouseLeave={() => setInspected(null)}
                        className="rpg-slot"
                        style={{
                          height: '46px',
                          position: 'relative',
                          display: 'grid',
                          placeItems: 'center',
                          cursor: stack ? 'pointer' : 'default',
                          borderColor: def ? RARITY_BORDER[def.rarity] : undefined,
                          opacity: stack ? 1 : 0.45,
                        }}
                      >
                        {stack && def && (
                          <>
                            <img
                              src={getItemIconUrl(stack.itemId)}
                              alt={def.name}
                              style={{ width: '34px', height: '34px', imageRendering: 'pixelated' }}
                            />
                            <span
                              style={{
                                position: 'absolute',
                                bottom: '1px',
                                right: '2px',
                                fontSize: '9px',
                                color: '#fef08a',
                                background: 'rgba(10,8,14,0.72)',
                                padding: '0 2px',
                                textShadow: '1px 1px 0 #000',
                              }}
                            >
                              {stack.count}
                            </span>
                          </>
                        )}
                      </button>
                    );
                  })}
                </div>

                {/* Risked Extra Pack 6x2 Square Grid */}
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginTop: '4px' }}>
                  <span style={{ fontSize: '10px', color: '#f87171' }}>EXTRA RUN PACK</span>
                  <span style={{ fontSize: '9px', color: '#b5acc2' }}>CLICK TO RETURN</span>
                </div>
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(6, 1fr)', gap: '5px' }}>
                  {packCells.map((stack, i) => {
                    const def = stack ? getItemDef(stack.itemId) : undefined;
                    return (
                      <button
                        key={stack ? stack.itemId : `empty_pack_${i}`}
                        type="button"
                        aria-disabled={!stack}
                        onClick={() => stack && unstageBackpack(stack.itemId)}
                        onMouseEnter={() =>
                          def &&
                          setInspected({
                            kind: 'item',
                            def,
                            hint: 'Risked on this run! Click to return safely to Depot Vault.',
                          })
                        }
                        onMouseLeave={() => setInspected(null)}
                        className="rpg-slot"
                        style={{
                          height: '46px',
                          position: 'relative',
                          display: 'grid',
                          placeItems: 'center',
                          cursor: stack ? 'pointer' : 'default',
                          borderColor: stack ? '#c89b3c' : undefined,
                          opacity: stack ? 1 : 0.45,
                        }}
                      >
                        {stack && def && (
                          <>
                            <img
                              src={getItemIconUrl(stack.itemId)}
                              alt={def.name}
                              style={{ width: '34px', height: '34px', imageRendering: 'pixelated' }}
                            />
                            <span
                              style={{
                                position: 'absolute',
                                bottom: '1px',
                                right: '2px',
                                fontSize: '9px',
                                color: '#fef08a',
                                background: 'rgba(10,8,14,0.72)',
                                padding: '0 2px',
                                textShadow: '1px 1px 0 #000',
                              }}
                            >
                              {stack.count}
                            </span>
                          </>
                        )}
                      </button>
                    );
                  })}
                </div>
                <div style={{ fontFamily: 'var(--font-log)', fontSize: '15px', color: '#b5acc2' }}>
                  + Free starter kit: 4 HP pots, {vocationId === 'sorcerer' || vocationId === 'druid' ? '5' : vocationId === 'paladin' ? '4' : '3'} MP pots, 2 Fireball Runes, 2 Arcane Walls.
                </div>
              </section>

              {/* Temple Supplier Grid + Recent Expeditions */}
              <section className="rpg-iron-panel" style={{ padding: '12px', display: 'flex', flexDirection: 'column', gap: '8px' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                  <span style={{ fontSize: '10px', color: 'var(--ui-gold-bright)' }}>TEMPLE MERCHANT</span>
                  <span style={{ fontSize: '9px', color: '#b5acc2' }}>CLICK TO BUY → VAULT</span>
                </div>
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: '6px' }}>
                  {TEMPLE_SHOP_IDS.map((id) => {
                    const def = getItemDef(id);
                    if (!def) return null;
                    const canAfford = depot.gold >= def.shopPrice;
                    return (
                      <button
                        key={id}
                        type="button"
                        aria-disabled={!canAfford}
                        onClick={() => canAfford && buyTempleItem(id)}
                        onMouseEnter={() =>
                          setInspected({
                            kind: 'item',
                            def,
                            hint: canAfford
                              ? `Click to buy for ${def.shopPrice} gp into your Iron Vault.`
                              : `Need ${def.shopPrice} gp (you have ${depot.gold} gp).`,
                          })
                        }
                        onMouseLeave={() => setInspected(null)}
                        className="rpg-slot"
                        style={{
                          height: '64px',
                          display: 'flex',
                          flexDirection: 'column',
                          alignItems: 'center',
                          justifyContent: 'center',
                          gap: '3px',
                          cursor: canAfford ? 'pointer' : 'help',
                          opacity: canAfford ? 1 : 0.48,
                          borderColor: canAfford ? RARITY_BORDER[def.rarity] : undefined,
                        }}
                      >
                        <img
                          src={getItemIconUrl(id)}
                          alt={def.name}
                          style={{ width: '32px', height: '32px', imageRendering: 'pixelated' }}
                        />
                        <span style={{ fontSize: '9px', color: canAfford ? '#f0c75e' : '#9c92aa' }}>
                          {def.shopPrice}g
                        </span>
                      </button>
                    );
                  })}
                </div>

                {/* Expedition Chronicle */}
                <div style={{ fontSize: '9px', color: '#b5acc2', marginTop: 'auto' }}>
                  RECENT EXPEDITIONS
                </div>
                <div className="rpg-well" style={{ padding: '6px 8px', height: '108px', overflowY: 'auto', fontFamily: 'var(--font-log)', fontSize: '15px' }}>
                  {depot.runHistory.length === 0 ? (
                    <div style={{ color: '#8d859c' }}>No expeditions yet. Descend and survive!</div>
                  ) : (
                    depot.runHistory.slice(0, 6).map((r, idx) => (
                      <div key={idx} style={{ color: r.killerName ? '#f87171' : '#4ade80', marginBottom: '2px' }}>
                        {r.vocationId.toUpperCase()} Lv.{r.level} • {r.kills} kills —{' '}
                        {r.killerName ? `Slain by ${r.killerName}` : 'Extracted!'}
                      </div>
                    ))
                  )}
                </div>
              </section>
            </div>

            {/* Shared Gilded Item / Spell Inspector Bar */}
            <div
              className="rpg-iron-panel"
              style={{
                padding: '9px 14px',
                minHeight: '60px',
                display: 'flex',
                alignItems: 'center',
                gap: '12px',
              }}
            >
              {inspected?.kind === 'item' ? (
                <>
                  <div
                    className="rpg-slot"
                    style={{
                      width: '40px',
                      height: '40px',
                      display: 'grid',
                      placeItems: 'center',
                      borderColor: RARITY_BORDER[inspected.def.rarity],
                      flexShrink: 0,
                    }}
                  >
                    <img
                      src={getItemIconUrl(inspected.def.id)}
                      alt={inspected.def.name}
                      style={{ width: '32px', height: '32px', imageRendering: 'pixelated' }}
                    />
                  </div>
                  <div>
                    <div style={{ fontSize: '11px', color: inspected.def.colorHex, display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
                      <span>{inspected.def.name}</span>
                      <span style={{ fontSize: '9px', color: '#b5acc2' }}>[{inspected.def.rarity.toUpperCase()}]</span>
                      {formatItemStats(inspected.def) && (
                        <span style={{ fontSize: '9px', color: '#4ade80' }}>{formatItemStats(inspected.def)}</span>
                      )}
                    </div>
                    <div style={{ fontFamily: 'var(--font-log)', fontSize: '16px', color: '#e2dce9' }}>
                      {inspected.def.description}{' '}
                      <span style={{ color: '#f0c75e' }}>— {inspected.hint}</span>
                    </div>
                  </div>
                </>
              ) : inspected?.kind === 'spell' ? (
                <>
                  <div
                    className="rpg-slot"
                    style={{
                      width: '40px',
                      height: '40px',
                      display: 'grid',
                      placeItems: 'center',
                      borderColor: inspected.spell.colorHex,
                      flexShrink: 0,
                    }}
                  >
                    <img
                      src={getActionIconUrl(inspected.spell.id)}
                      alt={inspected.spell.name}
                      style={{ width: '34px', height: '34px', imageRendering: 'pixelated' }}
                    />
                  </div>
                  <div>
                    <div style={{ fontSize: '11px', color: inspected.spell.glowHex, display: 'flex', alignItems: 'center', gap: '8px' }}>
                      <span>{inspected.spell.name}</span>
                      <span style={{ fontSize: '9px', color: '#93c5fd' }}>{inspected.spell.manaCost} MP</span>
                      <span style={{ fontSize: '9px', color: '#b5acc2' }}>CD {inspected.spell.cooldown.toFixed(1)}s</span>
                    </div>
                    <div style={{ fontFamily: 'var(--font-log)', fontSize: '16px', color: '#e2dce9' }}>
                      {inspected.spell.description}
                    </div>
                  </div>
                </>
              ) : (
                <div style={{ fontFamily: 'var(--font-log)', fontSize: '16px', color: '#b5acc2' }}>
                  Hover any item, starter spell, or Temple Merchant ware to inspect stats &amp; actions. (Right-click Vault items to sell for gold.)
                </div>
              )}
            </div>
          </div>
        </div>

        {/* Footer Controls + Descend CTA */}
        <footer
          className="rpg-iron-panel"
          style={{
            padding: '10px 16px',
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            gap: '14px',
          }}
        >
          <div style={{ fontFamily: 'var(--font-log)', fontSize: '15px', color: '#c4bcd0', flex: 1, lineHeight: 1.2 }}>
            <strong style={{ color: 'var(--ui-gold-bright)' }}>CONTROLS:</strong> WASD Move • Mouse Aim • LMB Lock • SPACE/RMB Heal • 1–8 Spells • SHIFT Haste • V Cure • F Light • Q/E Pots • Z/X/C Runes • R Ring
          </div>
          <button
            type="button"
            onClick={handleLaunch}
            className="rpg-gold-frame rpg-cta"
            style={{
              padding: '11px 22px',
              background: 'linear-gradient(180deg, #a82020 0%, #641111 100%)',
              color: '#fef08a',
              fontSize: '12px',
              cursor: 'pointer',
              letterSpacing: '1.2px',
              whiteSpace: 'nowrap',
              flexShrink: 0,
              display: 'inline-flex',
              alignItems: 'center',
              gap: '8px',
              boxShadow: '0 0 18px rgba(201, 42, 42, 0.45)',
            }}
          >
            <SwordIcon size={14} color="#fef08a" />
            DESCEND INTO CATACOMBS →
          </button>
        </footer>
      </div>
    </div>
  );
}
