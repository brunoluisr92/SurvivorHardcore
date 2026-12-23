import { useState } from 'react';
import { getItemDef } from '../data/items';
import { getSpellDef } from '../data/spells';
import { getHotkeyLabelsForPreset, getVocationActionSlots, getVocationHealSpell } from '../input/inputManager';
import type { KeybindPreset } from '../storage/persistence';
import { BaroqueCorners, VitalOrb } from './BaroqueFrame';
import type { HudSnapshot } from './hudSnapshot';
import { LockIcon } from './PixelIcons';
import { getActionIconUrl } from './spellIcons';

interface ActionBarProps {
  hud: HudSnapshot;
  keybindPreset?: KeybindPreset;
  onTriggerAction: (actionId: string) => void;
}

interface TooltipData {
  title: string;
  hotkey: string;
  tag: string;
  tagColor: string;
  manaCost?: number;
  cooldown?: number;
  count?: number;
  lockedLevel?: number;
  meta?: string;
  description: string;
}

function getBackpackCount(hud: HudSnapshot, itemId: string): number {
  return hud.backpack.filter((s) => s.itemId === itemId).reduce((a, b) => a + b.count, 0);
}

/**
 * Centered 2-Row Ornate Medieval RPG Action Bar Dock.
 * Top Row: 1-8 Vocation Combat Spells (50x50 crisp AI pixel icons).
 * Bottom Row: Survival & Utility (Heal, Cure, Light, Haste) | Potions (Q/E) | Runes (Z/X/C) | Ring (R).
 * Zero text boxes obstructing icon art — crisp corner keycaps, mana gems,
 * vertical sweeping cooldown curtains, and a gold-trimmed RPG hover tooltip.
 */
export function ActionBar({ hud, keybindPreset = 'classic', onTriggerAction }: ActionBarProps) {
  const [tooltip, setTooltip] = useState<TooltipData | null>(null);
  const keyLabels = getHotkeyLabelsForPreset(keybindPreset);

  const healSpellId = getVocationHealSpell(hud.vocationId, hud.unlockedSpells);
  const actionSlots = getVocationActionSlots(hud.vocationId);

  const hpPotCount =
    getBackpackCount(hud, 'health_potion') + getBackpackCount(hud, 'strong_health_potion');
  const mpPotCount =
    getBackpackCount(hud, 'mana_potion') + getBackpackCount(hud, 'strong_mana_potion');
  const deathRuneCount = getBackpackCount(hud, 'rune_death');
  const fireballRuneCount = getBackpackCount(hud, 'rune_fireball');
  const wallRuneCount = getBackpackCount(hud, 'rune_barrier');
  const frostNovaRuneCount = getBackpackCount(hud, 'rune_frost_nova');
  const vitalityRuneCount = getBackpackCount(hud, 'rune_vitality');
  const extraRingCount = hud.backpack.filter((s) => getItemDef(s.itemId)?.slot === 'ring').length;

  const hpPct = (hud.hp / Math.max(1, hud.maxHp)) * 100;
  const shieldBroken = hud.shieldedHitsThisCycle > hud.stats.maxShieldTargets;
  const xpPct = Math.max(0, Math.min(100, (hud.xp / Math.max(1, hud.xpToNext)) * 100));
  const arcaneShieldActive = hud.statuses.some((s) => s.type === 'magic_shield');
  const hasAilment = hud.statuses.some(
    (s) => s.type === 'poison' || s.type === 'burn' || s.type === 'drunk' || s.type === 'paralyze',
  );
  const lanternLit = hud.statuses.some((s) => s.type === 'light');

  return (
    <div
      className="rpg-desktop-actionbar"
      style={{
        position: 'fixed',
        left: '50%',
        bottom: '10px',
        transform: 'translateX(-50%)',
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        pointerEvents: 'none',
        zIndex: 20,
      }}
    >
      {/* Handcrafted Wrought-Iron & Weathered Parchment Hover Tooltip */}
      {tooltip && (
        <div
          className="rpg-gold-frame"
          style={{
            marginBottom: '10px',
            padding: '9px 13px',
            width: '324px',
            backgroundColor: 'rgba(14, 11, 9, 0.98)',
            pointerEvents: 'none',
            position: 'relative',
          }}
        >
          <BaroqueCorners size={12} />
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '8px' }}>
            <span style={{ fontFamily: 'var(--font-title)', fontSize: '14px', fontWeight: 700, color: '#f0d794' }}>
              {tooltip.title}
            </span>
            <span
              className="rpg-tag-iron"
              style={{
                fontSize: '8.5px',
                padding: '1px 6px',
                borderColor: tooltip.tagColor,
                color: tooltip.tagColor,
              }}
            >
              {tooltip.tag}
            </span>
          </div>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: '10px', fontSize: '9.5px', color: '#a89982', marginTop: '4px' }}>
            <span>KEY: {tooltip.hotkey}</span>
            {tooltip.manaCost !== undefined && tooltip.manaCost > 0 && (
              <span style={{ color: '#7ba7cf' }}>MANA: {tooltip.manaCost}</span>
            )}
            {tooltip.cooldown !== undefined && tooltip.cooldown > 0 && (
              <span style={{ color: '#c2b49a' }}>CD: {tooltip.cooldown.toFixed(1)}s</span>
            )}
            {tooltip.count !== undefined && (
              <span style={{ color: '#d4a857' }}>STOCK: x{tooltip.count}</span>
            )}
          </div>
          {tooltip.meta && (
            <div style={{ fontSize: '9.5px', color: '#c4a1db', marginTop: '4px', letterSpacing: '0.3px' }}>
              {tooltip.meta}
            </div>
          )}
          {tooltip.lockedLevel !== undefined && (
            <div style={{ fontSize: '9.5px', color: '#d46b60', marginTop: '4px' }}>
              LOCKED — Unlocks automatically at Level {tooltip.lockedLevel}
            </div>
          )}
          <div
            style={{
              fontFamily: 'var(--font-lore)',
              fontSize: '14.5px',
              color: '#ddd0ba',
              marginTop: '5px',
              lineHeight: 1.3,
            }}
          >
            {tooltip.description}
          </div>
        </div>
      )}

      {/* Iconic Diablo II x Tibia Sculpted Baroque Bottom Console: [HP ORB] === [GILDED ACTION DOCK + XP] === [MP ORB] */}
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          pointerEvents: 'auto',
        }}
      >
        {/* Left Liquid Crimson HP Orb */}
        <div style={{ marginRight: '-12px', zIndex: 4 }}>
          <VitalOrb
            kind="hp"
            current={hud.hp}
            max={hud.maxHp}
            size={88}
            lowAlert={hpPct > 0 && (hpPct <= 30 || shieldBroken)}
          />
        </div>

        {/* Center Ornate Baroque 2-Row RPG Dock with Corner Clasps & Inlaid XP Track */}
        <div
          className="rpg-baroque-console"
          style={{
            padding: '7px 18px 6px',
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center',
            gap: '5px',
            zIndex: 2,
          }}
        >
          <BaroqueCorners size={14} />
        {/* TOP ROW: 8 Vocation Combat Spells (50x50 showcase icons) */}
        <div style={{ display: 'flex', alignItems: 'center', gap: '5px' }}>
          {actionSlots.map((spellId, idx) => (
            <SpellIconSlot
              key={spellId}
              hotkey={keyLabels.slots[idx] ?? `${idx + 1}`}
              spellId={spellId}
              hud={hud}
              size={50}
              onTrigger={() => onTriggerAction(spellId)}
              onHover={setTooltip}
            />
          ))}
        </div>

        {/* Decorative wrought-iron divider with central brass stud */}
        <div
          style={{
            width: '100%',
            height: '2px',
            background: 'linear-gradient(90deg, transparent, #4a3f34 15%, #b88b3d 50%, #4a3f34 85%, transparent)',
          }}
        />

        {/* BOTTOM ROW: Survival/Utility • Potions • Runes • Ring Swap */}
        <div style={{ display: 'flex', alignItems: 'center', gap: '5px' }}>
          {/* Cluster 1: Survival & Utility */}
          <SpellIconSlot
            hotkey={keyLabels.heal}
            spellId={healSpellId}
            hud={hud}
            size={42}
            onTrigger={() => onTriggerAction(healSpellId)}
            onHover={setTooltip}
          />
          <SpellIconSlot
            hotkey={keyLabels.curePoison}
            spellId="cure_poison"
            hud={hud}
            size={42}
            highlightPulse={hasAilment ? '#4ade80' : undefined}
            onTrigger={() => onTriggerAction('cure_poison')}
            onHover={setTooltip}
          />
          <SpellIconSlot
            hotkey={keyLabels.light}
            spellId="lantern_light"
            hud={hud}
            size={42}
            highlightPulse={lanternLit ? '#facc15' : undefined}
            onTrigger={() => onTriggerAction('lantern_light')}
            onHover={setTooltip}
          />
          <SpellIconSlot
            hotkey={keyLabels.haste}
            spellId="haste"
            hud={hud}
            size={42}
            onTrigger={() => onTriggerAction('haste')}
            onHover={setTooltip}
          />

          <DockDivider />

          {/* Cluster 2: Potions */}
          <SupplyIconSlot
            actionId="use_hp_potion"
            hotkey={keyLabels.hpPotion}
            title="Health Potion"
            tag="POTION"
            tagColor="#ef4444"
            description="Instantly restores HP (uses Strong Health Potion first if carried)."
            count={hpPotCount}
            cd={hud.groupCooldowns.potion}
            maxCd={1.0}
            accent="#ef4444"
            onTrigger={() => onTriggerAction('use_hp_potion')}
            onHover={setTooltip}
          />
          <SupplyIconSlot
            actionId="use_mp_potion"
            hotkey={keyLabels.mpPotion}
            title="Mana Potion"
            tag="POTION"
            tagColor="#3b82f6"
            description="Instantly restores Mana (uses Strong Mana Potion first if carried)."
            count={mpPotCount}
            cd={hud.groupCooldowns.potion}
            maxCd={1.0}
            accent="#3b82f6"
            onTrigger={() => onTriggerAction('use_mp_potion')}
            onHover={setTooltip}
          />

          <DockDivider />

          {/* Cluster 3: Tactical Runes & Ring Quick-Swap (hide 0-stock optional slots until carried!) */}
          {deathRuneCount > 0 && (
            <SupplyIconSlot
              actionId="rune_death"
              hotkey={keyLabels.rune1}
              title="Death Rune"
              tag="DEATH RUNE"
              tagColor="#c084fc"
              description="Fires a high-burst Death skull straight at your locked enemy (or cursor). Consumes 1 charge."
              count={deathRuneCount}
              cd={Math.max(hud.groupCooldowns.attack, hud.spellCooldowns['rune_death'] ?? 0)}
              maxCd={2.0}
              accent="#a855f7"
              onTrigger={() => onTriggerAction('rune_death')}
              onHover={setTooltip}
            />
          )}
          <SupplyIconSlot
            actionId="rune_fireball"
            hotkey={keyLabels.rune2}
            title="Fireball Rune"
            tag="FIRE RUNE"
            tagColor="#fb923c"
            description="Unleashes a wide Fire AoE blast on your locked enemy (or nearest threat). Consumes 1 charge."
            count={fireballRuneCount}
            cd={Math.max(hud.groupCooldowns.attack, hud.spellCooldowns['rune_fireball'] ?? 0)}
            maxCd={2.0}
            accent="#f26419"
            onTrigger={() => onTriggerAction('rune_fireball')}
            onHover={setTooltip}
          />
          <SupplyIconSlot
            actionId="rune_barrier"
            hotkey={keyLabels.rune3}
            title="Arcane Wall Rune"
            tag="BARRIER RUNE"
            tagColor="#38bdf8"
            description="Raises a 3-tile impassable crystalline barricade between you and threats (or at cursor) for 8s."
            count={wallRuneCount}
            cd={Math.max(hud.groupCooldowns.support, hud.spellCooldowns['rune_barrier'] ?? 0)}
            maxCd={2.5}
            accent="#38bdf8"
            onTrigger={() => onTriggerAction('rune_barrier')}
            onHover={setTooltip}
          />
          {frostNovaRuneCount > 0 && (
            <SupplyIconSlot
              actionId="rune_frost_nova"
              hotkey={keyLabels.rune4}
              title="Frost Nova Rune"
              tag="ICE RUNE"
              tagColor="#38bdf8"
              description="Wide Ice AoE blast + Chill (-35% speed) at locked target. Shreds Fire-resistant foes."
              count={frostNovaRuneCount}
              cd={Math.max(hud.groupCooldowns.attack, hud.spellCooldowns['rune_frost_nova'] ?? 0)}
              maxCd={2.2}
              accent="#38bdf8"
              onTrigger={() => onTriggerAction('rune_frost_nova')}
              onHover={setTooltip}
            />
          )}
          {vitalityRuneCount > 0 && (
            <SupplyIconSlot
              actionId="rune_vitality"
              hotkey={keyLabels.rune5}
              title="Vitality Rune"
              tag="HEAL RUNE"
              tagColor="#4ade80"
              description="Instant burst heal scaling with Magic Level or weapon skill + cleanses Paralyze."
              count={vitalityRuneCount}
              cd={Math.max(hud.groupCooldowns.healing, hud.spellCooldowns['rune_vitality'] ?? 0)}
              maxCd={2.0}
              accent="#4ade80"
              onTrigger={() => onTriggerAction('rune_vitality')}
              onHover={setTooltip}
            />
          )}
          {extraRingCount > 0 && (
            <SupplyIconSlot
              actionId="quick_swap_ring"
              hotkey={keyLabels.quickSwapRing}
              title="Quick-Swap Ring"
              tag="RING SWAP"
              tagColor="#f0c75e"
              description="Hot-swaps an emergency Ring from your backpack mid-combat (Time, Might, Energy, Dwarven, Stealth)."
              count={extraRingCount}
              cd={0}
              maxCd={1}
              accent="#f0c75e"
              onTrigger={() => onTriggerAction('quick_swap_ring')}
              onHover={setTooltip}
            />
          )}
        </div>

          {/* Inlaid Molten-Gold Experience Bar along the Console Base */}
          <div
            className="rpg-bar-track"
            style={{ width: '100%', height: '6px', marginTop: '2px', borderColor: '#6d5424' }}
            title={`Experience: ${hud.xp} / ${hud.xpToNext} (Level ${hud.level})`}
          >
            <div
              style={{
                width: `${xpPct}%`,
                height: '100%',
                background: 'linear-gradient(90deg, #92400e, #f0c75e, #fef08a)',
                transition: 'width 120ms ease',
              }}
            />
          </div>
        </div>

        {/* Right Liquid Sapphire Mana Orb */}
        <div style={{ marginLeft: '-12px', zIndex: 4 }}>
          <VitalOrb
            kind="mp"
            current={hud.mana}
            max={hud.maxMana}
            size={88}
            arcaneShieldActive={arcaneShieldActive}
          />
        </div>
      </div>
    </div>
  );
}

function DockDivider() {
  return (
    <div
      style={{
        width: '2px',
        height: '34px',
        margin: '0 3px',
        background: 'linear-gradient(180deg, transparent, #5c4e40 30%, #5c4e40 70%, transparent)',
      }}
    />
  );
}

function SpellIconSlot({
  hotkey,
  spellId,
  hud,
  size,
  highlightPulse,
  onTrigger,
  onHover,
}: {
  hotkey: string;
  spellId: string;
  hud: HudSnapshot;
  size: number;
  highlightPulse?: string;
  onTrigger: () => void;
  onHover: (t: TooltipData | null) => void;
}) {
  const spell = getSpellDef(spellId);
  if (!spell) return null;

  const unlocked = hud.unlockedSpells.includes(spellId);
  const spellCd = hud.spellCooldowns[spellId] ?? 0;
  const groupCd = hud.groupCooldowns[spell.group];
  const activeCd = Math.max(spellCd, groupCd);
  const maxCd = Math.max(spell.cooldown, spell.groupCooldown, 0.1);
  const cdRatio = Math.max(0, Math.min(1, activeCd / maxCd));
  const manaCost = Math.round(spell.manaCost * hud.stats.manaCostMult);
  const enoughMana = hud.mana >= manaCost;
  const ready = unlocked && activeCd <= 0 && enoughMana;

  const iconUrl = getActionIconUrl(spellId);

  return (
    <button
      type="button"
      aria-disabled={!unlocked}
      onClick={() => {
        if (unlocked) onTrigger();
      }}
      onMouseEnter={() => {
        const scaleStat =
          spell.skillScaling > 0 && spell.mlScaling > 0
            ? 'Weapon Skill + Magic Level'
            : spell.skillScaling > 0
              ? 'Weapon Skill'
              : 'Magic Level';
        const basePow = Math.round((spell.minPower + spell.maxPower) * 0.5);
        const rangeTxt = spell.range > 0 ? ` • Range ${spell.range}px` : '';
        const powTxt =
          basePow > 0
            ? `${spell.group === 'healing' ? 'Base Heal' : 'Base Power'} ~${basePow} • Scales: ${scaleStat}`
            : `Group: ${spell.group.toUpperCase()}`;
        onHover({
          title: spell.name,
          hotkey,
          tag: spell.element.toUpperCase(),
          tagColor: spell.colorHex,
          manaCost,
          cooldown: spell.cooldown,
          lockedLevel: unlocked ? undefined : spell.unlockLevel,
          meta: `${powTxt}${rangeTxt}`,
          description: spell.description,
        });
      }}
      onMouseLeave={() => onHover(null)}
      className="rpg-slot"
      style={{
        width: `${size}px`,
        height: `${size}px`,
        position: 'relative',
        padding: 0,
        cursor: unlocked ? 'pointer' : 'help',
        borderColor: highlightPulse ?? (ready ? spell.colorHex : undefined),
        boxShadow: highlightPulse
          ? `0 0 14px ${highlightPulse}, inset 0 0 8px ${highlightPulse}66`
          : ready
            ? `inset 0 0 0 1px rgba(255,255,255,0.12), 0 0 8px ${spell.colorHex}44`
            : undefined,
        overflow: 'hidden',
      }}
    >
      {/* Recessed dark-gold inset bezel harmonizing combat spell icons with HD-2D supply row */}
      <img
        src={iconUrl}
        alt={spell.name}
        style={{
          position: 'absolute',
          inset: '3px',
          width: 'calc(100% - 6px)',
          height: 'calc(100% - 6px)',
          objectFit: 'contain',
          borderRadius: '2px',
          boxShadow: 'inset 0 0 0 1px rgba(200,155,60,0.28)',
          filter: !unlocked
            ? 'grayscale(1) brightness(0.28)'
            : !enoughMana
              ? 'saturate(0.35) brightness(0.6)'
              : 'none',
          pointerEvents: 'none',
        }}
      />

      {/* Embossed Hotkey Keycap (top-left — dimmed while locked) */}
      <span
        className="rpg-keycap"
        style={{
          position: 'absolute',
          top: '2px',
          left: '2px',
          zIndex: 3,
          opacity: unlocked ? 1 : 0.42,
        }}
      >
        {hotkey}
      </span>

      {/* Mana Gem Badge (bottom-right — hidden while cooldown sweep is active to prevent text collision!) */}
      {unlocked && manaCost > 0 && activeCd <= 0 && (
        <span
          style={{
            position: 'absolute',
            bottom: '1px',
            right: '2px',
            zIndex: 3,
            fontSize: '9px',
            color: enoughMana ? '#93c5fd' : '#f87171',
            background: 'rgba(10,8,14,0.72)',
            padding: '0 2px',
            textShadow: '1px 1px 0 #000',
          }}
        >
          {manaCost}
        </span>
      )}

      {/* Sealed Rune Lock Badge for higher-level spells */}
      {!unlocked && (
        <div
          style={{
            position: 'absolute',
            inset: 0,
            zIndex: 2,
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center',
            justifyContent: 'center',
            background: 'rgba(10, 8, 14, 0.58)',
            gap: '2px',
          }}
        >
          <LockIcon size={12} color="#c89b3c" />
          <span style={{ fontSize: '9px', color: '#e2dce9' }}>
            LV.{spell.unlockLevel}
          </span>
        </div>
      )}

      {/* Smooth Vertical Sweep Cooldown Curtain */}
      {unlocked && activeCd > 0 && (
        <>
          <div
            style={{
              position: 'absolute',
              left: 0,
              right: 0,
              bottom: 0,
              height: `${Math.max(12, cdRatio * 100)}%`,
              background: 'rgba(9, 7, 13, 0.8)',
              borderTop: '1px solid rgba(240, 199, 94, 0.6)',
              zIndex: 2,
              pointerEvents: 'none',
            }}
          />
          <div
            style={{
              position: 'absolute',
              inset: 0,
              zIndex: 3,
              display: 'grid',
              placeItems: 'center',
              pointerEvents: 'none',
            }}
          >
            <span
              style={{
                fontSize: '11px',
                color: '#ffffff',
                background: 'rgba(9, 7, 13, 0.72)',
                padding: '1px 3px',
                textShadow: '1px 1px 0 #000',
              }}
            >
              {activeCd >= 10 ? Math.ceil(activeCd) : activeCd.toFixed(1)}
            </span>
          </div>
        </>
      )}
    </button>
  );
}

function SupplyIconSlot({
  actionId,
  hotkey,
  title,
  tag,
  tagColor,
  description,
  count,
  cd,
  maxCd,
  accent,
  onTrigger,
  onHover,
}: {
  actionId: string;
  hotkey: string;
  title: string;
  tag: string;
  tagColor: string;
  description: string;
  count: number;
  cd: number;
  maxCd: number;
  accent: string;
  onTrigger: () => void;
  onHover: (t: TooltipData | null) => void;
}) {
  const iconUrl = getActionIconUrl(actionId);
  const ready = count > 0 && cd <= 0;
  const cdRatio = Math.max(0, Math.min(1, cd / Math.max(0.1, maxCd)));

  return (
    <button
      type="button"
      aria-disabled={count <= 0}
      onClick={() => {
        if (count > 0) onTrigger();
      }}
      onMouseEnter={() =>
        onHover({
          title,
          hotkey,
          tag,
          tagColor,
          count,
          description,
        })
      }
      onMouseLeave={() => onHover(null)}
      className="rpg-slot"
      style={{
        width: '42px',
        height: '42px',
        position: 'relative',
        padding: 0,
        cursor: count > 0 ? 'pointer' : 'help',
        borderColor: ready ? accent : undefined,
        overflow: 'hidden',
      }}
    >
      <img
        src={iconUrl}
        alt={title}
        style={{
          position: 'absolute',
          inset: '3px',
          width: 'calc(100% - 6px)',
          height: 'calc(100% - 6px)',
          objectFit: 'contain',
          filter: count <= 0 ? 'grayscale(1) brightness(0.32)' : 'none',
          pointerEvents: 'none',
        }}
      />
      <span
        className="rpg-keycap"
        style={{ position: 'absolute', top: '2px', left: '2px', zIndex: 3 }}
      >
        {hotkey}
      </span>
      <span
        style={{
          position: 'absolute',
          bottom: '1px',
          right: '2px',
          zIndex: 3,
          fontSize: '9px',
          color: count > 0 ? '#fef08a' : '#8d859c',
          background: 'rgba(10,8,14,0.72)',
          padding: '0 2px',
          textShadow: '1px 1px 0 #000',
        }}
      >
        {count}
      </span>
      {count > 0 && cd > 0 && (
        <>
          <div
            style={{
              position: 'absolute',
              left: 0,
              right: 0,
              bottom: 0,
              height: `${Math.max(12, cdRatio * 100)}%`,
              background: 'rgba(9, 7, 13, 0.78)',
              borderTop: '1px solid rgba(240, 199, 94, 0.55)',
              zIndex: 2,
              pointerEvents: 'none',
            }}
          />
          <div
            style={{
              position: 'absolute',
              inset: 0,
              zIndex: 3,
              display: 'grid',
              placeItems: 'center',
              fontSize: '10px',
              color: '#fff',
              textShadow: '1px 1px 0 #000',
              pointerEvents: 'none',
            }}
          >
            {cd.toFixed(1)}
          </div>
        </>
      )}
    </button>
  );
}
