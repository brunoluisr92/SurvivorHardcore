import { useState } from 'react';
import { getItemDef } from '../data/items';
import type { EquipmentSlot, ItemDef, VocationId } from '../data/types';
import { VOCATIONS } from '../data/vocations';
import type { InventoryStack } from '../sim/types';
import {
  addItemToStash,
  removeItemFromStash,
  saveDepot,
  type DepotState,
} from '../storage/persistence';
import { getItemIconUrl } from './spellIcons';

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

export function DepotScreen({ depot, onBackToTitle, onUpdateDepot, onStartRun }: DepotScreenProps) {
  const [vocationId, setVocationId] = useState<VocationId>(depot.lastVocation);
  const [carriedEquipment, setCarriedEquipment] = useState<Partial<Record<EquipmentSlot, string>>>({});
  const [carriedBackpack, setCarriedBackpack] = useState<InventoryStack[]>([]);
  const [inspected, setInspected] = useState<{ def: ItemDef; hint: string } | null>(null);

  const voc = VOCATIONS[vocationId];
  const hasAoL = carriedEquipment.amulet === 'amulet_of_loss';

  // Effective preview gear (starter gear overridden by any carried Depot gear)
  const previewGear: Partial<Record<EquipmentSlot, string>> = {
    weapon: voc.startingWeaponId,
    armor: voc.startingArmorId,
    ...(voc.startingShieldId ? { shield: voc.startingShieldId } : {}),
    ...carriedEquipment,
  };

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

  const bringFromDepot = (itemId: string) => {
    const def = getItemDef(itemId);
    if (!def) return;
    const nextDepot: DepotState = {
      ...depot,
      stash: removeItemFromStash(depot.stash, itemId, 1),
    };

    if (def.category === 'equipment' && def.slot) {
      const prev = carriedEquipment[def.slot];
      if (prev) {
        nextDepot.stash = addItemToStash(nextDepot.stash, prev, 1);
      }
      setCarriedEquipment({ ...carriedEquipment, [def.slot]: itemId });
    } else {
      const copy = carriedBackpack.map((s) => ({ ...s }));
      const found = copy.find((s) => s.itemId === itemId);
      if (found) found.count += 1;
      else copy.push({ itemId, count: 1 });
      setCarriedBackpack(copy);
    }

    saveDepot(nextDepot);
    onUpdateDepot(nextDepot);
  };

  const returnEquipmentToDepot = (slot: EquipmentSlot) => {
    const itemId = carriedEquipment[slot];
    if (!itemId) return;
    const nextEquip = { ...carriedEquipment };
    delete nextEquip[slot];
    setCarriedEquipment(nextEquip);

    const nextDepot: DepotState = {
      ...depot,
      stash: addItemToStash(depot.stash, itemId, 1),
    };
    saveDepot(nextDepot);
    onUpdateDepot(nextDepot);
  };

  const returnBackpackToDepot = (itemId: string) => {
    const copy = carriedBackpack.map((s) => ({ ...s }));
    const idx = copy.findIndex((s) => s.itemId === itemId);
    if (idx === -1) return;
    copy[idx]!.count -= 1;
    if (copy[idx]!.count <= 0) copy.splice(idx, 1);
    setCarriedBackpack(copy);

    const nextDepot: DepotState = {
      ...depot,
      stash: addItemToStash(depot.stash, itemId, 1),
    };
    saveDepot(nextDepot);
    onUpdateDepot(nextDepot);
  };

  const handleLaunch = () => {
    const nextDepot: DepotState = { ...depot, lastVocation: vocationId };
    saveDepot(nextDepot);
    onUpdateDepot(nextDepot);
    onStartRun(vocationId, carriedEquipment, carriedBackpack);
  };

  // Pad grids cleanly so Depot & Loadout look like true RPG chests
  const depotCells: Array<InventoryStack | null> = [...depot.stash];
  while (depotCells.length < 18) depotCells.push(null);

  const packCells: Array<InventoryStack | null> = [...carriedBackpack];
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
        justifyContent: 'center',
        padding: '18px',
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

      <div
        style={{
          position: 'relative',
          zIndex: 2,
          maxWidth: '1120px',
          width: '100%',
          display: 'flex',
          flexDirection: 'column',
          gap: '12px',
        }}
      >
        {/* Ornate Top Sanctuary Crest */}
        <header
          className="rpg-gold-frame"
          style={{
            padding: '12px 18px',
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
                  fontSize: '25px',
                  letterSpacing: '2px',
                  color: 'var(--ui-gold-bright)',
                  margin: 0,
                  textShadow: '2px 2px 0 #09070c',
                }}
              >
                ASHGATE TEMPLE SANCTUARY
              </h1>
              <div style={{ fontSize: '9px', color: '#b5acc2', marginTop: '2px' }}>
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
              <div style={{ fontSize: '8px', color: '#9c92aa' }}>VAULT GOLD</div>
              <div style={{ fontSize: '16px', color: 'var(--ui-gold-bright)' }}>{depot.gold} gp</div>
            </div>
          </div>
        </header>

        {/* Main 2-Wing Layout: Left Hero Pedestal | Right Visual RPG Grids */}
        <div style={{ display: 'grid', gridTemplateColumns: '380px 1fr', gap: '14px', alignItems: 'stretch' }}>
          {/* LEFT WING: Hero Pedestal & Live Paper-Doll Preview */}
          <section
            className="rpg-iron-panel"
            style={{
              padding: '14px',
              display: 'flex',
              flexDirection: 'column',
              gap: '12px',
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
                    disabled={!v.playableInSlice}
                    onClick={() => setVocationId(vid)}
                    className={selected ? 'rpg-gold-frame' : 'rpg-well'}
                    style={{
                      padding: '6px 2px',
                      fontSize: '7.5px',
                      color: selected ? '#fef08a' : v.playableInSlice ? v.accentColor : '#6b627a',
                      cursor: v.playableInSlice ? 'pointer' : 'not-allowed',
                      opacity: v.playableInSlice ? 1 : 0.45,
                      whiteSpace: 'nowrap',
                    }}
                  >
                    {v.name.toUpperCase()}
                    {!v.playableInSlice && <div style={{ fontSize: '6px', marginTop: '2px' }}>PH.2</div>}
                  </button>
                );
              })}
            </div>

            {/* Glowing Stone Altar Pedestal Showcase */}
            <div
              className="rpg-well"
              style={{
                padding: '14px 12px',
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
                  width: '120px',
                  height: '120px',
                  display: 'grid',
                  placeItems: 'center',
                  margin: '6px 0',
                }}
              >
                <div
                  style={{
                    position: 'absolute',
                    bottom: '6px',
                    width: '86px',
                    height: '20px',
                    borderRadius: '50%',
                    background: 'radial-gradient(ellipse, rgba(240,199,94,0.35), rgba(0,0,0,0.85) 75%)',
                    border: '1px solid rgba(200,155,60,0.45)',
                  }}
                />
                <img
                  src={`/assets/sprites/${vocationId}.png`}
                  alt={voc.name}
                  style={{
                    width: '104px',
                    height: '104px',
                    imageRendering: 'pixelated',
                    objectFit: 'contain',
                    position: 'relative',
                    zIndex: 1,
                    filter: 'drop-shadow(0 6px 8px rgba(0,0,0,0.85))',
                  }}
                />
              </div>
              <div
                style={{
                  fontFamily: 'var(--font-log)',
                  fontSize: '16px',
                  color: '#d4cedb',
                  textAlign: 'center',
                  lineHeight: 1.15,
                }}
              >
                {voc.tagline}
              </div>

              {/* Base Vocation Stat Strip */}
              <div
                style={{
                  display: 'grid',
                  gridTemplateColumns: 'repeat(4, 1fr)',
                  gap: '6px',
                  width: '100%',
                  marginTop: '10px',
                  fontSize: '9px',
                  textAlign: 'center',
                }}
              >
                <div className="rpg-frame" style={{ padding: '4px', color: '#f87171' }}>
                  HP {voc.baseHp}
                </div>
                <div className="rpg-frame" style={{ padding: '4px', color: '#60a5fa' }}>
                  MP {voc.baseMana}
                </div>
                <div className="rpg-frame" style={{ padding: '4px', color: '#cbd5e1' }}>
                  ARM {voc.baseArmor}
                </div>
                <div className="rpg-frame" style={{ padding: '4px', color: '#f0c75e' }}>
                  DEF {voc.baseShieldDef}
                </div>
              </div>
            </div>

            {/* Live Equipment Paper-Doll Row (click risked Depot gear to return!) */}
            <div>
              <div style={{ fontSize: '9px', color: '#b5acc2', marginBottom: '5px' }}>
                EQUIPPED LOADOUT (GOLD = RISKED DEPOT GEAR)
              </div>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(6, 1fr)', gap: '5px' }}>
                {PREVIEW_SLOTS.map((slot) => {
                  const carriedId = carriedEquipment[slot];
                  const itemId = previewGear[slot];
                  const def = itemId ? getItemDef(itemId) : undefined;
                  return (
                    <button
                      key={slot}
                      type="button"
                      onClick={() => carriedId && returnEquipmentToDepot(slot)}
                      onMouseEnter={() =>
                        def &&
                        setInspected({
                          def,
                          hint: carriedId
                            ? 'Click to return safely to Depot Vault.'
                            : 'Starter vocation equipment (free).',
                        })
                      }
                      onMouseLeave={() => setInspected(null)}
                      className="rpg-slot"
                      style={{
                        height: '48px',
                        display: 'grid',
                        placeItems: 'center',
                        cursor: carriedId ? 'pointer' : 'default',
                        borderColor: carriedId ? '#f0c75e' : def ? RARITY_BORDER[def.rarity] : undefined,
                      }}
                    >
                      {def ? (
                        <img
                          src={getItemIconUrl(def.id)}
                          alt={def.name}
                          style={{ width: '36px', height: '36px', imageRendering: 'pixelated' }}
                        />
                      ) : (
                        <span style={{ fontSize: '7px', color: '#534a61' }}>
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
                padding: '9px 10px',
                borderColor: hasAoL ? '#4ade80' : '#ef4444',
                marginTop: 'auto',
              }}
            >
              <div style={{ fontSize: '9px', color: hasAoL ? '#4ade80' : '#ff4d4d' }}>
                {hasAoL ? '✓ PROTECTED BY AMULET OF LOSS' : '☠ UNPROTECTED HARDCORE DESCENT'}
              </div>
              <div style={{ fontFamily: 'var(--font-log)', fontSize: '15px', color: '#d4cedb', marginTop: '2px', lineHeight: 1.12 }}>
                {hasAoL
                  ? 'Shatters on death to save all equipped gear & backpack items back to Vault.'
                  : 'Dying permanently destroys all risked gear, backpack loot, and unbanked Gold.'}
              </div>
            </div>
          </section>

          {/* RIGHT WING: Classic RPG Visual Inventory Grids + Shared Hover Inspector */}
          <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '12px', flex: 1 }}>
              {/* Depot Vault 6x3 Square Grid */}
              <section className="rpg-iron-panel" style={{ padding: '12px', display: 'flex', flexDirection: 'column', gap: '8px' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                  <span style={{ fontSize: '10px', color: 'var(--ui-gold-bright)' }}>IRON DEPOT VAULT</span>
                  <span style={{ fontSize: '8px', color: '#9c92aa' }}>CLICK TO PACK</span>
                </div>
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(6, 1fr)', gap: '5px' }}>
                  {depotCells.map((stack, i) => {
                    const def = stack ? getItemDef(stack.itemId) : undefined;
                    return (
                      <button
                        key={stack ? stack.itemId : `empty_vault_${i}`}
                        type="button"
                        disabled={!stack}
                        onClick={() => stack && bringFromDepot(stack.itemId)}
                        onMouseEnter={() =>
                          def &&
                          setInspected({
                            def,
                            hint:
                              def.category === 'equipment'
                                ? 'Click to equip into your Risked Loadout.'
                                : 'Click to pack 1 into your Risked Run Pack.',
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
                                right: '3px',
                                fontSize: '8px',
                                color: '#fef08a',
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

                {/* Risked Run Backpack Grid (6x2) */}
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginTop: '6px' }}>
                  <span style={{ fontSize: '10px', color: '#fca5a5' }}>EXTRA RUN PACK</span>
                  <span style={{ fontSize: '8px', color: '#9c92aa' }}>CLICK TO RETURN</span>
                </div>
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(6, 1fr)', gap: '5px' }}>
                  {packCells.map((stack, i) => {
                    const def = stack ? getItemDef(stack.itemId) : undefined;
                    return (
                      <button
                        key={stack ? stack.itemId : `empty_pack_${i}`}
                        type="button"
                        disabled={!stack}
                        onClick={() => stack && returnBackpackToDepot(stack.itemId)}
                        onMouseEnter={() =>
                          def &&
                          setInspected({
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
                          opacity: stack ? 1 : 0.4,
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
                                right: '3px',
                                fontSize: '8px',
                                color: '#fef08a',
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
                <div style={{ fontFamily: 'var(--font-log)', fontSize: '14px', color: '#9c92aa' }}>
                  + Free starter kit: 4 HP pots, {vocationId === 'sorcerer' || vocationId === 'druid' ? '5' : vocationId === 'paladin' ? '4' : '3'} MP pots, 2 Fireball Runes, 2 Arcane Walls.
                </div>
              </section>

              {/* Temple Supplier Grid + Recent Expeditions */}
              <section className="rpg-iron-panel" style={{ padding: '12px', display: 'flex', flexDirection: 'column', gap: '8px' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                  <span style={{ fontSize: '10px', color: 'var(--ui-gold-bright)' }}>TEMPLE MERCHANT</span>
                  <span style={{ fontSize: '8px', color: '#9c92aa' }}>CLICK TO BUY → VAULT</span>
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
                        disabled={!canAfford}
                        onClick={() => buyTempleItem(id)}
                        onMouseEnter={() =>
                          setInspected({
                            def,
                            hint: canAfford
                              ? `Click to purchase for ${def.shopPrice} gp (added to Vault).`
                              : `Requires ${def.shopPrice} gp in Vault.`,
                          })
                        }
                        onMouseLeave={() => setInspected(null)}
                        className="rpg-slot"
                        style={{
                          height: '62px',
                          display: 'flex',
                          flexDirection: 'column',
                          alignItems: 'center',
                          justifyContent: 'space-between',
                          padding: '4px 2px',
                          cursor: canAfford ? 'pointer' : 'not-allowed',
                          opacity: canAfford ? 1 : 0.4,
                          borderColor: canAfford ? RARITY_BORDER[def.rarity] : undefined,
                        }}
                      >
                        <img
                          src={getItemIconUrl(id)}
                          alt={def.name}
                          style={{ width: '34px', height: '34px', imageRendering: 'pixelated' }}
                        />
                        <span style={{ fontSize: '8px', color: 'var(--ui-gold-bright)' }}>
                          {def.shopPrice}g
                        </span>
                      </button>
                    );
                  })}
                </div>

                {/* Expedition Chronicle */}
                <div style={{ fontSize: '9px', color: '#9c92aa', marginTop: 'auto', paddingTop: '6px' }}>
                  RECENT EXPEDITIONS
                </div>
                <div className="rpg-well" style={{ padding: '7px', maxHeight: '112px', overflowY: 'auto', fontFamily: 'var(--font-log)', fontSize: '15px', lineHeight: 1.2 }}>
                  {depot.runHistory.length === 0 ? (
                    <div style={{ color: '#7e768a' }}>No expeditions recorded yet.</div>
                  ) : (
                    depot.runHistory.slice(0, 6).map((r, i) => (
                      <div key={i} style={{ color: r.killerName ? '#f87171' : '#4ade80' }}>
                        {r.vocationId.toUpperCase()} Lv.{r.level} • {r.kills} kills —{' '}
                        {r.killerName ? `Slain by ${r.killerName}` : `Extracted (+${r.gold} gp)`}
                      </div>
                    ))
                  )}
                </div>
              </section>
            </div>

            {/* Shared Gilded Item Inspector Bar */}
            <div
              className="rpg-iron-panel"
              style={{
                padding: '10px 14px',
                minHeight: '66px',
                display: 'flex',
                alignItems: 'center',
                gap: '12px',
              }}
            >
              {inspected ? (
                <>
                  <div
                    className="rpg-slot"
                    style={{
                      width: '44px',
                      height: '44px',
                      flexShrink: 0,
                      display: 'grid',
                      placeItems: 'center',
                      borderColor: RARITY_BORDER[inspected.def.rarity],
                    }}
                  >
                    <img
                      src={getItemIconUrl(inspected.def.id)}
                      alt={inspected.def.name}
                      style={{ width: '36px', height: '36px', imageRendering: 'pixelated' }}
                    />
                  </div>
                  <div style={{ flex: 1 }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                      <span style={{ fontSize: '11px', color: inspected.def.colorHex }}>
                        {inspected.def.name}
                      </span>
                      <span style={{ fontSize: '8px', color: '#9c92aa' }}>
                        [{inspected.def.rarity.toUpperCase()}]
                      </span>
                    </div>
                    <div style={{ fontFamily: 'var(--font-log)', fontSize: '16px', color: '#e2dce9' }}>
                      {inspected.def.description}{' '}
                      <span style={{ color: '#f0c75e' }}>— {inspected.hint}</span>
                    </div>
                  </div>
                </>
              ) : (
                <div style={{ fontFamily: 'var(--font-log)', fontSize: '16px', color: '#9c92aa' }}>
                  Hover over any item in your Vault, Loadout, or Temple Merchant to inspect stats &amp; actions.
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
          <div style={{ fontFamily: 'var(--font-log)', fontSize: '14px', color: '#c4bcd0', flex: 1, lineHeight: 1.25 }}>
            <strong style={{ color: 'var(--ui-gold-bright)' }}>CONTROLS:</strong> WASD Move • Mouse Aim • LMB Lock • SPACE/RMB Heal • 1–8 Spells • V Cure • F Light • SHIFT Haste • Q/E Potions • Z/X/C Runes • R Ring
          </div>
          <button
            type="button"
            onClick={handleLaunch}
            className="rpg-gold-frame"
            style={{
              padding: '11px 24px',
              background: 'linear-gradient(180deg, #a82020 0%, #641111 100%)',
              color: '#fef08a',
              fontSize: '12px',
              cursor: 'pointer',
              letterSpacing: '1.2px',
              whiteSpace: 'nowrap',
              flexShrink: 0,
              boxShadow: '0 0 18px rgba(201, 42, 42, 0.45)',
            }}
          >
            ⚔ DESCEND INTO CATACOMBS →
          </button>
        </footer>
      </div>
    </div>
  );
}
