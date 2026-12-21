import { useState } from 'react';
import { getItemDef } from '../data/items';
import type { EquipmentSlot, VocationId } from '../data/types';
import { VOCATIONS } from '../data/vocations';
import type { InventoryStack } from '../sim/types';
import {
  addItemToStash,
  removeItemFromStash,
  saveDepot,
  type DepotState,
} from '../storage/persistence';

interface DepotScreenProps {
  depot: DepotState;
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

export function DepotScreen({ depot, onUpdateDepot, onStartRun }: DepotScreenProps) {
  const [vocationId, setVocationId] = useState<VocationId>(depot.lastVocation);
  const [carriedEquipment, setCarriedEquipment] = useState<Partial<Record<EquipmentSlot, string>>>({});
  const [carriedBackpack, setCarriedBackpack] = useState<InventoryStack[]>([]);

  const hasAoL = carriedEquipment.amulet === 'amulet_of_loss';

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

  const carriedItemCount =
    Object.keys(carriedEquipment).length +
    carriedBackpack.reduce((sum, s) => sum + s.count, 0);

  return (
    <div
      style={{
        width: '100%',
        height: '100%',
        background:
          'radial-gradient(circle at 50% 25%, #241d2d 0%, #120f17 60%, #09070c 100%)',
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        justifyContent: 'center',
        padding: '18px',
        overflowY: 'auto',
      }}
    >
      <div style={{ maxWidth: '1080px', width: '100%', display: 'flex', flexDirection: 'column', gap: '14px' }}>
        {/* Title Banner */}
        <header
          className="rpg-gold-frame"
          style={{
            padding: '16px 24px',
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            flexWrap: 'wrap',
            gap: '12px',
          }}
        >
          <div>
            <h1
              style={{
                fontFamily: 'var(--font-title)',
                fontSize: '30px',
                letterSpacing: '2px',
                color: 'var(--ui-gold-bright)',
                margin: 0,
                textShadow: '2px 2px 0 #09070c',
              }}
            >
              SURVIVOR HARDCORE
            </h1>
            <div style={{ fontSize: '10px', color: '#b5acc2', marginTop: '4px' }}>
              HARDCORE DUNGEON DESCENT • EXTRACTION &amp; DEPOT STASH
            </div>
          </div>
          <div style={{ textAlign: 'right' }}>
            <div style={{ fontSize: '11px', color: '#9c92aa' }}>BANKED GOLD</div>
            <div style={{ fontSize: '18px', color: 'var(--ui-gold-bright)' }}>
              {depot.gold} gp
            </div>
          </div>
        </header>

        {/* Main 3-Column Prep Grid */}
        <div
          style={{
            display: 'grid',
            gridTemplateColumns: '1.15fr 1fr 1fr',
            gap: '14px',
          }}
        >
          {/* Column 1: Vocation Select */}
          <section className="rpg-frame" style={{ padding: '14px', display: 'flex', flexDirection: 'column', gap: '10px' }}>
            <div style={{ fontSize: '12px', color: 'var(--ui-gold-bright)', borderBottom: '1px solid #352f3f', paddingBottom: '6px' }}>
              1. CHOOSE VOCATION
            </div>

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
                    padding: '10px 12px',
                    textAlign: 'left',
                    cursor: v.playableInSlice ? 'pointer' : 'not-allowed',
                    opacity: v.playableInSlice ? 1 : 0.45,
                    color: '#ede7f3',
                  }}
                >
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                    <span style={{ fontSize: '13px', color: selected ? 'var(--ui-gold-bright)' : v.accentColor }}>
                      {v.name.toUpperCase()}
                    </span>
                    <span style={{ fontSize: '9px', color: '#9c92aa' }}>
                      {v.playableInSlice ? `HP ${v.baseHp} | MP ${v.baseMana}` : 'PHASE 2'}
                    </span>
                  </div>
                  <div style={{ fontFamily: 'var(--font-log)', fontSize: '15px', color: '#c4bcd0', marginTop: '4px', lineHeight: 1.15 }}>
                    {v.tagline}
                  </div>
                </button>
              );
            })}

            {/* Hardcore Death Warning */}
            <div
              className="rpg-well"
              style={{
                padding: '10px',
                borderColor: hasAoL ? '#4ade80' : '#ef4444',
                marginTop: 'auto',
              }}
            >
              <div style={{ fontSize: '10px', color: hasAoL ? '#4ade80' : '#ff4d4d' }}>
                {hasAoL ? '✓ AMULET OF LOSS EQUIPPED' : '⚠ HARDCORE DEATH PENALTY'}
              </div>
              <div style={{ fontFamily: 'var(--font-log)', fontSize: '15px', color: '#d4cedb', marginTop: '4px', lineHeight: 1.15 }}>
                {hasAoL
                  ? 'Your Amulet of Loss will shatter on death to return carried gear safely to your Depot.'
                  : 'Dying without an Amulet of Loss permanently destroys all carried gear, backpack items, and unbanked Gold.'}
              </div>
            </div>
          </section>

          {/* Column 2: Depot Stash + Run Loadout */}
          <section className="rpg-frame" style={{ padding: '14px', display: 'flex', flexDirection: 'column', gap: '10px' }}>
            <div style={{ fontSize: '12px', color: 'var(--ui-gold-bright)', borderBottom: '1px solid #352f3f', paddingBottom: '6px' }}>
              2. DEPOT STASH (CLICK TO BRING)
            </div>
            <div className="rpg-well" style={{ padding: '8px', minHeight: '140px', maxHeight: '190px', overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: '5px' }}>
              {depot.stash.length === 0 ? (
                <div style={{ fontFamily: 'var(--font-log)', fontSize: '16px', color: '#7e768a', padding: '12px', textAlign: 'center' }}>
                  Depot empty. Extract from a dungeon run to bank loot!
                </div>
              ) : (
                depot.stash.map((stack) => {
                  const def = getItemDef(stack.itemId);
                  if (!def) return null;
                  return (
                    <button
                      key={stack.itemId}
                      type="button"
                      onClick={() => bringFromDepot(stack.itemId)}
                      className="rpg-frame"
                      style={{
                        padding: '6px 8px',
                        display: 'flex',
                        justifyContent: 'space-between',
                        alignItems: 'center',
                        cursor: 'pointer',
                        color: def.colorHex,
                        fontSize: '10px',
                      }}
                    >
                      <span>{def.name}</span>
                      <span style={{ color: '#ede7f3' }}>x{stack.count} →</span>
                    </button>
                  );
                })
              )}
            </div>

            <div style={{ fontSize: '11px', color: '#c4bcd0', marginTop: '4px' }}>
              RISKED RUN LOADOUT ({carriedItemCount} items — click to return)
            </div>
            <div className="rpg-well" style={{ padding: '8px', minHeight: '110px', maxHeight: '140px', overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: '4px' }}>
              {Object.entries(carriedEquipment).map(([slot, itemId]) => {
                if (!itemId) return null;
                const def = getItemDef(itemId);
                return (
                  <button
                    key={slot}
                    type="button"
                    onClick={() => returnEquipmentToDepot(slot as EquipmentSlot)}
                    className="rpg-frame"
                    style={{
                      padding: '5px 8px',
                      display: 'flex',
                      justifyContent: 'space-between',
                      cursor: 'pointer',
                      color: def?.colorHex ?? '#fff',
                      fontSize: '10px',
                    }}
                  >
                    <span>[{slot.toUpperCase()}] {def?.name}</span>
                    <span style={{ color: '#9c92aa' }}>←</span>
                  </button>
                );
              })}
              {carriedBackpack.map((stack) => {
                const def = getItemDef(stack.itemId);
                return (
                  <button
                    key={stack.itemId}
                    type="button"
                    onClick={() => returnBackpackToDepot(stack.itemId)}
                    className="rpg-frame"
                    style={{
                      padding: '5px 8px',
                      display: 'flex',
                      justifyContent: 'space-between',
                      cursor: 'pointer',
                      color: def?.colorHex ?? '#fff',
                      fontSize: '10px',
                    }}
                  >
                    <span>{def?.name} x{stack.count}</span>
                    <span style={{ color: '#9c92aa' }}>←</span>
                  </button>
                );
              })}
              {carriedItemCount === 0 && (
                <div style={{ fontFamily: 'var(--font-log)', fontSize: '15px', color: '#7e768a', padding: '8px' }}>
                  Standard starter gear + 4 HP pots + 3-5 MP pots + 2 Fireball Runes + 2 Arcane Walls included free.
                </div>
              )}
            </div>
          </section>

          {/* Column 3: Temple Supply Merchant + History */}
          <section className="rpg-frame" style={{ padding: '14px', display: 'flex', flexDirection: 'column', gap: '10px' }}>
            <div style={{ fontSize: '12px', color: 'var(--ui-gold-bright)', borderBottom: '1px solid #352f3f', paddingBottom: '6px' }}>
              3. TEMPLE SUPPLIER
            </div>
            <div className="rpg-well" style={{ padding: '8px', display: 'flex', flexDirection: 'column', gap: '5px' }}>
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
                    className="rpg-frame"
                    title={def.description}
                    style={{
                      padding: '6px 8px',
                      display: 'flex',
                      justifyContent: 'space-between',
                      alignItems: 'center',
                      cursor: canAfford ? 'pointer' : 'not-allowed',
                      opacity: canAfford ? 1 : 0.45,
                      fontSize: '10px',
                    }}
                  >
                    <span style={{ color: def.colorHex }}>{def.name}</span>
                    <span style={{ color: 'var(--ui-gold-bright)' }}>{def.shopPrice} gp</span>
                  </button>
                );
              })}
            </div>

            {depot.runHistory.length > 0 && (
              <>
                <div style={{ fontSize: '10px', color: '#9c92aa' }}>RECENT EXPEDITIONS</div>
                <div className="rpg-well" style={{ padding: '6px', maxHeight: '90px', overflowY: 'auto', fontFamily: 'var(--font-log)', fontSize: '14px' }}>
                  {depot.runHistory.slice(0, 5).map((r, i) => (
                    <div key={i} style={{ color: r.killerName ? '#f87171' : '#4ade80' }}>
                      {r.vocationId.toUpperCase()} Lv.{r.level} — {r.kills} kills —{' '}
                      {r.killerName ? `Slain by ${r.killerName}` : `Extracted (+${r.gold} gp)`}
                    </div>
                  ))}
                </div>
              </>
            )}
          </section>
        </div>

        {/* Footer Controls Legend + Descend CTA */}
        <footer
          className="rpg-frame"
          style={{
            padding: '12px 18px',
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            flexWrap: 'wrap',
            gap: '12px',
          }}
        >
          <div style={{ fontFamily: 'var(--font-log)', fontSize: '16px', color: '#c4bcd0' }}>
            <strong style={{ color: 'var(--ui-gold-bright)' }}>CONTROLS:</strong> WASD Move • Mouse Aim • LMB Lock • SPACE/RMB Heal • 1–8 Spells • V Cure • F Light • SHIFT Haste • Q/E Potions • Z/X/C Runes • R Ring
          </div>
          <button
            type="button"
            onClick={handleLaunch}
            className="rpg-gold-frame"
            style={{
              padding: '12px 28px',
              background: 'linear-gradient(180deg, #9f2020 0%, #641111 100%)',
              color: '#fef08a',
              fontSize: '14px',
              cursor: 'pointer',
              letterSpacing: '1px',
            }}
          >
            DESCEND INTO CATACOMBS →
          </button>
        </footer>
      </div>
    </div>
  );
}
