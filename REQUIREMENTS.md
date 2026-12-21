# Project Requirements: SurvivorHardcore (Hardcore Tibia-Inspired Survivor Browser Game)

> **Status**: Finalized Design Specification (Locked via design review)
> **Repository**: https://github.com/brunoluisr92/SurvivorHardcore

## 1. Executive Summary & Vision

Build a **hardcore, browser-based action-survivor game** inspired by classic **Tibia** mechanics, progression, vocations, spells, and monsters, presented in a **Tibia × Ragnarok Online** pixel-art aesthetic.

Unlike casual "Vampire Survivors" clones where players scale into passive screen-clearing gods, this game captures **Tibia's unforgiving tension**: scarce supplies (mana, potions, runes), positional survival (body-blocking, 2-target shield break, diagonal dragon-wave dodging), elemental immunities, active hotkey mastery, and **hardcore extraction stakes** where dying without Blessings or an Amulet of Loss permanently destroys your carried gear.

### Core Design Pillars
1. **Hardcore Tactical Survival**: Positioning, cooldown groups, mana/potion economy, and active spellcasting determine survival—not passive AFK stat stacking.
2. **Authentic Tibia DNA**: Classic vocations, iconic spell incantations (`exura`, `exori`, `exevo flam hur`, `utamo vita`, etc.), exhaustion groups, rune tactics, 2-target shielding cap, Depot stash, Blessings/Amulet of Loss, and legendary monsters.
3. **Tibia × Ragnarok Visual Identity**: 2.5D oblique top-down medieval dungeon tilemaps with persistent decaying corpses, blood pools, torches, and beveled RPG HUD framing (Tibia), paired with expressive animated pixel-art sprites, glowing magic cast circles, and punchy elemental VFX (Ragnarok Online).
4. **High-Stakes Extraction Loop**: Multi-floor dungeon descent where every floor ends with a choice—**Extract to Depot** with your rare loot, or **Descend Deeper** for greater rewards and deadlier bosses.
5. **Instant Browser Playability**: Zero-install web client running at a locked 60 FPS with 400–500 active entities.

---

## 2. Gameplay Loop & Hardcore Mechanics

### 2.1 Multi-Floor Dungeon Descent & Extraction
- **Run Pacing**: **3–5 minutes per floor**, **~15–20 minutes** for a full 4-floor clear (plus optional Endless Descent).
- **Difficulty Curve**: Brutal early learning curve—new players should expect to die on Floors 1–2 until they master kiting, shield-break avoidance, diagonal wave dodging, and potion conservation. Extracting early with loot is a meaningful victory.
- **Dungeon Floors**:
  1. **Floor 1 — Sewers & Catacombs** (*Rat*, *Cave Rat*, *Spider*, *Wasp*, *Skeleton*, *Rotworm* → Mini-Boss: *Carrion Matriarch* / *The Horned Fox* or *Orc Warlord* raid).
  2. **Floor 2 — Dwarven Mines & Orc Stronghold** (*Cyclops*, *Dwarf Guard*, *Minotaur Archer*, *Minotaur Mage*, *Ghoul*, *Beholder*, *Orc Berserker* → Boss: *The Old Widow* / *Necropharus*).
  3. **Floor 3 — Dragon Lair & Plains of Havoc** (*Dragon*, *Giant Spider*, *Vampire*, *Necromancer*, *Banshee*, *Stalker*, *Hero*, *Lich* → Boss: *Demodras*).
  4. **Floor 4 — Demon Forge / Goroma Depths** (*Dragon Lord*, *Warlock*, *Behemoth*, *Demon*, *Grim Reaper*, *Juggernaut* → Final Raid Boss: *Orshabaal*; Secret/Endless Boss: *Ferumbras*).
- **Between-Floor NPC Shrine & Choice**:
  - Clearing a floor's climax/boss opens a brief **Safe Sanctuary / NPC Shrine** where players spend looted Gold on Potions, Runes, Food, Vocation Spells, Promotion (Level 20), or an **Amulet of Loss / Blessings**.
  - Players must choose one of two exits:
    - **Temple Teleport (Extract)**: Safely bank all carried Gold, Supplies, and Rare Tibia Gear into your persistent **Depot Stash**.
    - **Stairs Down (Descend Deeper)**: Push into the next floor for higher-tier monsters, rarer gear drops, and raid bosses—risking everything you carry.

### 2.2 Meta-Progression & Hardcore Death Penalty (Extraction + Depot)
- **Fresh Level 1 Runs**: Every run begins at **Level 1**—there is zero permanent passive stat bloat that trivializes early floors.
- **Persistent Depot Stash**: Rare Tibia gear (*Boots of Haste*, *Fire Sword*, *Mastermind Shield*, *Demon Helmet*, *Soft Boots*, emergency Rings/Amulets) and Gold banked via Extraction are stored in your local Depot.
- **Risk-What-You-Bring**: Before descending, players may optionally equip gear or pack extra runes/potions from their Depot to tackle deeper floors faster.
- **Unforgiving Death Penalty**:
  - Dying without protection **permanently destroys all equipped gear, backpack loot, and unbanked Gold** carried on that run (classic Tibia heart-pounding stakes).
  - **Amulet of Loss (AoL)**: Expensive high-tier amulet (consumed on death) that protects your equipped gear & backpack from being lost on death.
  - **Blessings**: Gold-purchased run blessings that offer tiered loss protection (e.g., preserve equipped items or partial backpack) at significant Gold cost.

### 2.3 Hardcore Combat Rules
1. **Smooth WASD Movement + Hard Body-Blocking**: Responsive 8-directional free movement, while monsters enforce solid physical collision. Getting cornered or surrounded ("boxed in") is lethal without a cleave, push, haste, or escape tool.
2. **Tile-Aligned Tactical Obstacles & Runes**: Arena walls, pillars, corridors, and player-placed *Magic Walls* (`adevo grav tera`) and *Wild Growth* (`exevo grav vita`) snap cleanly to the logical tile grid for crisp choke-point control.
3. **Classic 2-Target Shielding Cap**: Shielding mitigates melee hits from at most **2 simultaneous attackers**. Any 3rd+ attacker in the same cycle bypasses shielding defense ("shield break" shatter audio/visual cue).
4. **Hybrid Survivor-Tibia Combat**:
   - **Auto-Attack**: Your primary weapon / wand / rod / bow automatically attacks your locked target (or nearest enemy in range) on its attack interval.
   - **Manual Active Mastery**: All **Spells** (waves, beams, radial AoEs, heals, haste, magic shield), **Potions**, and **Runes** are actively cast by the player via hotkeys and mouse aim.
5. **Tibia Hunt Supply Economy**:
   - Potions and Runes have finite charges (looted from enemies/elites or bought with Gold at NPC Shrines).
   - Mana & HP passive regeneration is slow and requires eating dropped **Food** (*Meat*, *Ham*, *Dragon Ham*) to stay active ("Hungry" vs. "Fed").
6. **Cooldown Groups (Exhaustion)**:
   - **Attack Group** (~2.0s global cooldown)
   - **Healing Group** (~1.0s global cooldown)
   - **Support Group** (~2.0s global cooldown)
   - **Ultimate / Special** (independent 8–40s cooldowns)
   - Includes 80–100ms input buffering so tight heal/spell weaving feels crisp and responsive.
7. **Telegraphed Enemy Attacks & Diagonal Positioning**:
   - *Dragons*, *Dragon Lords*, and *Demons* project brief (0.45–0.7s) ground telegraphs before unleashing lethal frontal waves/beams—rewarding the classic Tibia habit of standing diagonally.
8. **Elemental Weaknesses & Immunities**:
   - 7 damage types: **Physical, Fire, Ice, Energy, Earth, Death, Holy**.
   - Strict immunities/resistances (e.g., *Dragons* immune to Fire, weak to Ice; *Ghosts* immune to Physical; *Demons* resist Fire, weak to Ice/Holy).
9. **Status Ailments & Ambient Darkness**:
   - **Paralyze** (heavy slow; cleansed immediately by `exura` or `utani hur`), **Poison**, **Burn**, **Electrify**, **Curse**, **Drunk** (directional jitter unless wearing a *Dwarven Ring*), **Mana Drain**, **Life Drain**, and **Invisibility** (*Stalker*, *Warlock*—revealed by AoE/field damage).
   - Deep floors feature dynamic ambient darkness where torches and `utevo lux` / `utevo gran lux` directly expand visibility.

---

## 3. Vocations & Hybrid Progression

All four iconic Tibia vocations are playable, each with a Level 20 **Promotion** unlocked at the NPC Shrine:

| Vocation | Promotion | Role & Identity | Growth Profile | Core Hardcore Challenge |
| :--- | :--- | :--- | :--- | :--- |
| **Knight** | **Elite Knight** | Frontline melee AoE cleaver & tank | Very High HP, Low Mana | Must respect 2-target shield break, kite tight circles, and carry elemental weapons/runes for physical-immune monsters. |
| **Paladin** | **Royal Paladin** | High-mobility ranged kiter & burst sniper | Balanced HP, Balanced Mana | Excels at dodging waves and deleting bosses, but fragile if boxed in; manages spacing and attack rhythm. |
| **Sorcerer** | **Master Sorcerer** | Glass-cannon Fire/Energy/Death nuker | Low HP, Very High Mana | Tiny HP pool—poor wave aim or an emptied `utamo vita` mana bar means instant death. |
| **Druid** | **Elder Druid** | Ice/Earth controller & sustain specialist | Low HP, Very High Mana | Shreds Dragons/Demons with Ice and reshapes corridors with *Wild Growth* walls and *Paralyze*. |

### 3.1 Hybrid In-Run Progression
1. **Reliable Milestone Vocation Spellbook**: Core Tibia spells unlock deterministically at milestone Levels or at the NPC Shrine (so a Sorcerer always gets `exevo flam hur` and `utamo vita` rather than losing to RNG).
2. **Survivor Level-Up Draft (3 Choices)**: Every Level-Up pauses combat briefly and offers **3 tactical upgrade cards** tailored to your vocation:
   - Spell modifiers (e.g., *+20% Wave Width*, *Burn DoT on Fire Wave*, *Reduced Exhaustion*, *Extra Bounce on Chain/Missile*).
   - Skill & stat masteries (*+3 Sword/Axe/Club*, *+3 Distance*, *+2 Shielding*, *+2 Magic Level*, *Mana Leech*).
   - Tactical perks (*Faster Food Regen*, *Extended Light Radius*, *Paralyze Resistance*).
3. **Active Skill Training**: Dealing melee/ranged damage, blocking hits, and spending mana naturally advances Melee, Distance, Shielding, and Magic Level throughout the run.

---

## 4. Spells & Runes System

Every cast prints the classic Tibia **incantation word above the character** in crisp pixel font (orange/yellow) alongside Ragnarok-style casting rings and VFX.

### 4.1 Core Vocation Spellbooks

- **Shared**: `utevo lux` / `utevo gran lux` (Light), `exura` (Light Healing, cleanses Paralyze), `utani hur` / `utani gran hur` (Haste, cleanses Paralyze), `exana pox` (Cure Poison).
- **Knight**: `exori` (3×3 Berserk), `exori gran` (Fierce Berserk), `exori min` (Frontal Cleave), `exori hur` (Whirlwind Throw), `exura ico` (Wound Cleansing), `utito tempo` (Blood Rage: +35% damage, disables shielding), `utamo tempo` (Protector: massive DR, disarms briefly).
- **Paladin**: `exori con` (Ethereal Spear), `exori san` (Divine Missile), `exevo mas san` (Divine Caldera radial Holy AoE), `exura san` / `exura gran san` (Divine Healing), `utito tempo san` (Sharpshooter: huge Distance boost, heavy movement slow).
- **Sorcerer**: `exori flam` / `exori vis` (Elemental Strikes), `exevo flam hur` (Fire Wave), `exevo vis lux` (Energy Beam), `exevo vis hur` (Energy Wave), `exevo gran mas vis` (Rage of the Skies), `exevo gran mas flam` (Hell's Core), `utamo vita` (Magic Shield), `exura gran` / `exura vita`.
- **Druid**: `exori frigo` / `exori tera` (Ice/Terra Strikes), `exevo frigo hur` (Ice Wave), `exevo tera hur` (Terra Wave), `exevo gran mas frigo` (Eternal Winter), `exevo gran mas tera` (Wrath of Nature), `exevo grav vita` (Wild Growth tile wall), `exura vita` / `exura gran mas res`, `utamo vita`.

### 4.2 Tactical Runes (Charge-Based, Aimed at Cursor / Target)
- **SD (`adori gran mort`)**: High-burst single-target Death projectile.
- **GFB (`adori mas flam`)**: Wide Fire AoE blast at cursor.
- **Avalanche (`adori mas frigo`)**: Wide Ice AoE blast at cursor.
- **HMM (`adori vis`)**: Rapid Energy projectile.
- **Magic Wall (`adevo grav tera`)**: Temporary impassable tile barrier blocking monsters and line-of-sight projectiles.
- **Fire Bomb / Energy Bomb**: Ground hazard field (3×3 tiles) dealing elemental DoT and influencing enemy pathing.
- **UH (`adura vita`)**: Emergency heavy self-heal rune.

---

## 5. Bestiary, Monsters & Boss Raids

| Floor / Tier | Monsters | Signature Behaviors |
| :--- | :--- | :--- |
| **Floor 1 (Sewers)** | Rat, Cave Rat, Spider, Wasp, Troll, Orc, Skeleton, Rotworm | Swarm body-blocking, early poison DoT, Rotworm ambush spawns. |
| **Floor 2 (Mines)** | Cyclops, Dwarf Guard, Minotaur Archer, Minotaur Mage, Ghoul, Beholder (Bonelord), Orc Berserker | Heavy crits (*Dwarf Guard*, *Orc Berserker*), ranged kiting (*Minotaur Archer*), Life Drain (*Ghoul*), Paralyze + Mana Drain + Skeleton summons (*Beholder*). |
| **Floor 3 (Dragon Lair)** | Dragon, Giant Spider, Vampire, Necromancer, Banshee, Hero, Lich, Stalker | Frontal Fire Wave + self-heal (*Dragon*), Haste burst + Poison Fields + summons (*Giant Spider*), Invisibility (*Stalker*), Paralyze scream (*Banshee*), undead summons (*Necromancer/Lich*). |
| **Floor 4 (Demon Forge)** | Dragon Lord, Warlock, Behemoth, Demon, Grim Reaper, Juggernaut | Fire Waves + Fire Fields (*Dragon Lord*), Invisible Energy/Fire nukes (*Warlock*), High-speed boulder throws (*Behemoth*), Great Energy Beam + Fire Elementals + Mana Drain (*Demon*), Lethal scythe/death beam (*Grim Reaper*). |

### Raid Bosses (Red Server-Log Announcements)
- **The Old Widow** (Floor 2 Boss): Haste dash charges, poison webs, Poison Spider waves.
- **Necropharus** (Floor 2 Alt Boss): Blink teleports, Vampire/Ghost summons, heavy curse DoT.
- **Demodras** (Floor 3 Boss): Sweeping 180° Fire Waves, lava pools, Dragon escorts.
- **Orshabaal** (Floor 4 Final Boss): Telegraphed Great Energy Beam, Fireball barrages, Demon/Fire Elemental summons, heavy Mana Drain.
- **Ferumbras** (Endless / Secret Boss): Elemental arena storms, Demon summons, self-heal burst checks.

---

## 6. Corpse Looting, Equipment & HUD UX

### 6.1 Tight-Proximity Looting & Loot Log
- Slain monsters leave **persistent decaying corpses** (fresh → rotting → bones) plus blood/slime pools.
- **Tight Proximity Auto-Pickup**: Gold coins, Food, and common Potions auto-collect only when stepping close to corpses—preserving the risk/reward tension of moving toward danger to grab supplies.
- **Sparkling Rare Drops**: Rare Tibia gear & Runes drop as glowing loot bags/items on the corpse and print classic green Server Log announcements (`"Loot of a dragon: 42 gold coins, a dragon ham, a dragon shield."`).
- **Equipment Paper-Doll**: 8 classic slots (*Helmet, Armor, Legs, Boots, Weapon, Shield/Quiver, Amulet, Ring*) + Backpack grid.
- **Live Emergency Ring/Amulet Quick-Swap**: Dedicated hotkeys let you hot-swap tactical survival items mid-fight (*Dwarven Ring* for Drunk, *Time Ring* for speed burst, *Might Ring* / *Stone Skin Amulet* for boss waves, *Energy Ring* for emergency mana shield).

### 6.2 Controls
- **Movement**: `WASD` or Arrow Keys.
- **Aim & Target**: Mouse cursor aims directional spells/beams/runes; Left-Click or `Tab` locks/cycles primary auto-attack target (Battle List).
- **Hotkeys (Fully Remappable)**:
  - `Right-Click` / `Space`: Quick Heal (`exura` / `exura ico` / `exura san`).
  - `1–6` / `F1–F8`: Vocation Spells & Ultimates.
  - `Q` / `E`: Health Potion / Mana Potion.
  - `Z` / `X` / `C`: Quick-cast Runes (*SD*, *GFB/Avalanche*, *Magic Wall*).
  - `R` / `T`: Emergency Ring / Amulet quick-swap.
  - `Esc`: Pause / Full Paper-Doll & Backpack inspection.

---

## 7. Art Direction & AI Pixel-Art Asset Pipeline

### 7.1 Visual Synthesis (Tibia 2.5D Oblique × Ragnarok Online)
- **Perspective**: **Tibia 2.5D Oblique Top-Down** (square logical tile grid with vertical wall height & Y-sorted depth) for razor-sharp readability of corridors, dragon waves, and Magic Walls.
- **Characters & Monsters**: **Ragnarok Online-inspired expressive pixel art**—crisp silhouettes, dark-tinted outlines, animated cloaks/hair, vibrant shading, 4-direction multi-frame animations (Idle, Walk, Attack, Cast, Hit, Death).
- **VFX & Combat Feedback**:
  - Glowing geometric **RO-style magic cast circles** beneath casters/targets.
  - Layered pixel-art fire waves, ice shards, lightning arcs, and SD skulls.
  - Classic Tibia **grey "poff" smoke** (blocked by shield), **yellow sparks** (blocked by armor), **red shield-shatter** (3rd+ attacker shield break), and color-coded floating damage numbers.
- **Classic Beveled RPG HUD**: Clean modernized Tibia frame—HP/Mana/XP bars, active status icons, bottom hotkey action bar with cooldown sweeps, compact toggleable right panel (Minimap, Paper-Doll, Quick-Swap slots), and collapsible Server/Loot Log.

### 7.2 Pure AI-Generated Pixel-Art Pipeline
All sprites, tilesets, portraits, and item icons will be generated via **AI image generation** (Google AI Studio / Nano / available image-gen MCP tools) and integrated through a clean **Asset Atlas Pipeline**:
- **Dev Fallback Layer**: Lightweight procedural pixel-art fallback sprites allow immediate gameplay testing whenever a new monster/item is added before its AI sprite sheet is generated.
- **Standardized Sprite Specs** (nearest-neighbor crisp pixel rendering, zero anti-aliased blur):
  - **Tiles**: `32×32` logical grid (walls extend to `32×48` for 2.5D oblique height).
  - **Characters & Standard Monsters**: `48×48` frames (4 directions × 4 walk/attack/cast frames).
  - **Large Monsters / Bosses** (*Dragon*, *Giant Spider*, *Behemoth*, *Demon*, *Orshabaal*): `64×64` to `96×96` frames.
  - **Item & Spell Icons**: `32×32` crisp icons.
- **Post-Processing Tooling**: A dedicated local build/CLI script (`scripts/process-sprites.ts`) to strip solid chroma-key backgrounds cleanly to alpha transparency, snap/quantize to pixel grid, verify frame dimensions, and pack/register sheets in `public/assets/manifest.json` so dropping in new AI-generated art requires zero engine code changes.

---

## 8. Technical Architecture & Performance Requirements

### 8.1 Standardized Tech Stack
- **Language**: **TypeScript** (strict mode).
- **Build Tool**: **Vite**.
- **2D Rendering Engine**: **PixiJS v8** (WebGL2/WebGPU sprite batching, `SCALE_MODE.NEAREST`, Y-sorted layers, custom shaders for dynamic dungeon darkness/`utevo lux` lighting, hit flashes, and additive RO-style spell glow).
- **UI Layer**: **React** overlay for the classic RPG HUD, Paper-Doll, Backpack, Depot Stash, NPC Shrine shop, Level-Up Draft, Bestiary, and Keybind Settings—decoupled from the 60 FPS canvas loop via a lightweight throttled state bridge.
- **Audio**: **Howler.js** / Web Audio API with SFX voice-throttling (prevents clipping when AoE spells hit 30+ enemies).
- **Persistence**: **Local-First (`IndexedDB` / `localStorage`)** for Depot Stash, Bestiary, Run History, Unlocked Maps/Addons, and Custom Keybinds. (Optional online leaderboards/cloud saves deferred to Phase 3.)

### 8.2 Simulation & Performance Targets
- **Decoupled Headless Simulation**: Fixed-timestep `60 Hz` loop (`dt = 1/60s`) isolated in `src/sim/` with zero DOM/Pixi dependencies so combat formulas, shield-break rules, cooldown groups, and loot tables can be unit-tested deterministically.
- **Scale Target**: Locked **60 FPS** with **400–500 active monsters**, **200+ projectiles/fields**, and **500+ particles/damage popups**.
- **Spatial Hash Grid**: O(1)-average spatial queries for hard body-blocking separation, melee/wave/beam hit detection, proximity looting, and target acquisition.
- **Object Pooling**: Pooled enemies, projectiles, particles, damage popups, corpses, and loot pickups to avoid GC frame stutters.
- **Data-Driven Registries**: All Tibia names, spell incantations, monster stats, elemental tables, loot tables, and floor waves live in clean registries (`src/data/`)—giving 100% authentic Tibia names today while remaining cleanly localizable/swappable if ever distributed commercially.

---

## 9. Phased Delivery Roadmap

### Phase 1 — Playable Vertical Slice (Core Hardcore Loop)
- Project scaffold (Vite + TypeScript + PixiJS v8 + React + Vitest).
- Decoupled `60 Hz` simulation + Spatial Hash Grid + hard body-blocking + 2-target shield break.
- 2.5D Oblique tilemap renderer with Y-sorting, corpses, blood pools, RO-style cast circles, and dynamic `utevo lux` darkness shader.
- All 4 Base Vocations (*Knight*, *Paladin*, *Sorcerer*, *Druid*) with 4 core spells each + Cooldown Groups + Input Buffering.
- Floor 1 (Sewers) & Floor 2/3 sample descent with 8 iconic monsters (*Rat*, *Rotworm*, *Cyclops*, *Minotaur Archer*, *Beholder*, *Dragon*, *Giant Spider*, *Demon*) + 1 Boss (*Demodras*).
- Tight-proximity loot, Food/Potion/Mana economy, NPC Shrine between floors, and **Extract to Depot vs. Descend Deeper** flow persisted in `localStorage`/`IndexedDB`.
- Asset Atlas loader + programmatic dev fallback sprites + `scripts/process-sprites` tool ready for AI-generated sheets.

### Phase 2 — Full Tibia Depth & 4-Floor Campaign
- All 4 Floors (*Sewers*, *Mines*, *Dragon Lair*, *Demon Forge*) + Level 20 Promotions.
- Complete Spellbooks + all Tactical Runes (*SD*, *GFB*, *Avalanche*, *Magic Wall*, *Wild Growth*, *Fire/Energy Bomb*, *UH*).
- Full 8-slot Equipment Paper-Doll + Depot Stash UI + Live Emergency Ring/Amulet quick-swap + Amulet of Loss & Blessings.
- Complete Status Ailment suite (*Paralyze*, *Burn*, *Poison*, *Drunk*, *Invisibility*, *Mana/Life Drain*).
- Full AI-generated Tibia × Ragnarok pixel-art spritesheets & tilesets integrated via manifest.

### Phase 3 — Endgame Raids, Polish & Replayability
- Full 20+ Monster Bestiary & all Raid Bosses (*The Old Widow*, *Necropharus*, *Demodras*, *Orshabaal*, *Ferumbras*).
- Full audio suite (Ragnarok-inspired melodic dungeon/boss tracks + crisp Tibia combat SFX).
- Bestiary Codex, Skull Challenge Modifiers (White/Red Skull hardcore runs), Endless Descent, and optional online Daily Seeded Leaderboards.
