# Implementation Plan — SurvivorHardcore (Phase 1 Vertical Slice & Architecture)

> **Repository**: https://github.com/brunoluisr92/SurvivorHardcore

This blueprint translates [REQUIREMENTS.md](file:///Users/brunoluisr/Documents/Gemini/tibiainspired/REQUIREMENTS.md) into a concrete TypeScript + Vite + PixiJS v8 + React codebase structure, simulation architecture, and AI pixel-art asset pipeline.

---

## 1. Repository & Module Structure

```text
SurvivorHardcore/
├── public/
│   └── assets/
│       ├── manifest.json          # Asset Atlas registry (sprites, tiles, icons, audio)
│       ├── sprites/               # AI-generated cleaned PNG spritesheets
│       ├── tiles/                 # 2.5D oblique dungeon tilesets
│       └── icons/                 # 32x32 spell, rune, and item icons
├── scripts/
│   └── process-sprites.ts         # Chroma-key cleanup, pixel quantization, frame slicer & manifest updater
├── src/
│   ├── main.tsx                   # Entry point
│   ├── App.tsx                    # Top-level screen router (Title / Depot / Active Run / Shrine / Game Over)
│   ├── data/                      # 100% data-driven Tibia registries (cleanly swappable naming)
│   │   ├── vocations.ts           # Knight, Paladin, Sorcerer, Druid + Promotion scaling
│   │   ├── spells.ts              # Incantations, mana costs, cooldown groups, shapes, elements
│   │   ├── runes.ts               # SD, GFB, Avalanche, Magic Wall, Wild Growth, UH
│   │   ├── monsters.ts            # Stats, AI behaviors, elemental resistances, loot tables
│   │   ├── items.ts               # Weapons, armor, shields, emergency rings/amulets, potions, food
│   │   ├── upgrades.ts            # Survivor 3-choice level-up draft pool
│   │   └── floors.ts              # Floor layouts, wave schedules, raid triggers, boss spawns
│   ├── sim/                       # Pure TypeScript 60 Hz headless simulation (zero Pixi/React imports)
│   │   ├── engine.ts              # Fixed-timestep tick loop & simulation state container
│   │   ├── spatialHash.ts         # Uniform spatial hash grid for O(1) collision & AoE queries
│   │   ├── movement.ts            # WASD movement, hard body-blocking separation, tile wall collisions
│   │   ├── combat.ts              # Damage formula, 2-target shield-break, elemental multipliers, crits
│   │   ├── casting.ts             # Cooldown groups (exhaustion), input buffering, spell/rune execution
│   │   ├── statusEffects.ts       # Paralyze, Burn, Poison, Drunk, Utamo Vita, Haste, Invisibility
│   │   ├── enemyAI.ts             # Chase, kite, telegraphed Dragon waves, Demon beams, summons
│   │   ├── loot.ts                # Corpse spawning, decay stages, tight-proximity pickup, Server Log events
│   │   └── director.ts            # Wave spawner, floor timer, raid announcements, Shrine/Extract trigger
│   ├── render/                    # PixiJS v8 WebGL2 renderer (pure consumer of sim state + events)
│   │   ├── gameRenderer.ts        # Pixi Application, nearest-neighbor scaling, camera follow/shake
│   │   ├── assetLoader.ts         # Manifest loader + procedural crisp pixel-art fallback generator
│   │   ├── tilemapLayer.ts        # 2.5D oblique floor/wall rendering + Magic Wall/Wild Growth overlays
│   │   ├── entityLayer.ts         # Y-sorted sprites, 4-dir animation state, telegraphs, corpses/blood
│   │   ├── vfxLayer.ts            # RO-style glowing cast circles, waves, beams, poff/spark, damage numbers
│   │   └── lightingLayer.ts       # Ambient dungeon darkness + torch & `utevo lux` dynamic light shader
│   ├── ui/                        # React classic Tibia RPG HUD & screens
│   │   ├── HudOverlay.tsx         # HP/Mana/XP bars, status icons, Shield-Break indicator
│   │   ├── ActionBar.tsx          # Remappable hotkeys, incantation labels, radial/sweep cooldowns
│   │   ├── SidePanel.tsx          # Minimap, Paper-Doll slots, live Ring/Amulet quick-swap
│   │   ├── ServerLog.tsx          # Scrolling green loot messages & red boss raid alerts
│   │   ├── LevelUpModal.tsx       # 3-choice Survivor Draft modal
│   │   ├── ShrineModal.tsx        # Between-floor NPC Shop + Extract to Depot vs. Descend Deeper
│   │   └── DepotScreen.tsx        # Persistent Stash, Vocation select, Loadout & Blessings/AoL prep
│   ├── input/
│   │   └── inputManager.ts        # Keyboard/mouse capture, remappable bindings, 100ms spell buffer
│   └── storage/
│       └── persistence.ts         # IndexedDB/localStorage store for Depot, Gold, Bestiary, Keybinds
└── tests/                         # Vitest deterministic simulation unit tests
    ├── combat.test.ts             # 2-target shield break, elemental immunities, Utamo Vita drain
    ├── casting.test.ts            # Cooldown groups, exhaustion overlap, input buffering
    └── spatialHash.test.ts        # Body-blocking & AoE query accuracy
```

---

## 2. Core Architectural Contracts

### 2.1 Simulation ↔ Renderer Decoupling
- `src/sim/` runs at a strict **60 Hz fixed timestep** (`FIXED_DT = 1 / 60`) driven by an accumulator in the browser's `requestAnimationFrame` loop.
- Every simulation tick emits lightweight **SimEvents** (`SpellCast`, `DamageDealt`, `ShieldBlocked`, `ShieldBroken`, `ArmorSpark`, `MonsterTelegraph`, `LootDropped`, `ServerLog`, `LevelUp`, `BossRaid`, `PlayerDied`) consumed by:
  1. `src/render/` (to spawn RO cast circles, floating incantations, blood pools, screen shake, damage popups).
  2. `src/audio/` (throttled SFX triggers).
  3. `src/ui/` (throttled at ~15–20 Hz for React HUD bars/cooldowns; instant dispatch for modals & Server Log).

### 2.2 Hardcore Mechanics Implementation Details
- **2-Target Shield Break**: Each entity tracks `shieldedHitsThisCycle` (reset every `1.0s` combat cycle). Hits 1–2 apply full Shielding mitigation (emitting grey *poff* smoke if blocked); hit 3+ bypasses shielding entirely and emits a distinct **Shield Break** spark/audio warning.
- **Hard Body-Blocking + Tile-Aligned Walls**:
  - Logical tile size: `32px`.
  - Static dungeon walls + dynamic *Magic Walls* (`adevo grav tera`) and *Wild Growth* (`exevo grav vita`) write directly into a fast `Uint8Array` tile occupancy grid.
  - Circle-vs-circle pairwise separation via `SpatialHash` ensures monsters pack tightly around the player without overlapping into a single stack, naturally creating the classic Tibia 8-monster "full box" trap.
- **Cooldown Groups & Input Buffering**:
  - `groupTimers: Record<'attack' | 'healing' | 'support', number>` plus per-spell `spellTimers`.
  - Pressing a spell/potion hotkey writes `{ actionId, timestamp }` to an `80–100ms` buffer so casting right as exhaustion ends always executes cleanly on the first valid tick.
- **Extraction & Death Stakes**:
  - Entering a run snapshots carried Depot items into `runInventory` and removes them from the Depot.
  - **Extract**: Transfers `runInventory` + looted Gold/gear back into the persistent Depot and saves immediately.
  - **Death**: If wearing an *Amulet of Loss*, consumes the AoL and returns equipped gear/backpack to Depot; otherwise permanently clears `runInventory` and records the death in Run History.

---

## 3. AI Pixel-Art Asset Pipeline Spec

Designed specifically for generating crisp Tibia × Ragnarok pixel art with **Google AI Studio (Nano)** or available MCP image generation tools:

1. **Prompting Standard**:
   - Request strict 2D orthographic pixel art spritesheets on a flat solid chroma-key background (e.g., `#FF00FF` magenta) with zero drop shadows, crisp dark-tinted 1px outlines, Ragnarok Online vibrant fantasy proportions, and gritty Tibia dark-medieval armor/palette.
2. **Standardized Frame Grids**:
   - `player_<vocation>.png`: `48×48` per frame (4 rows: Down, Left, Right, Up × 4 columns: Idle, Walk1, Walk2, Cast/Attack).
   - `monster_<id>.png`: `48×48` (standard) or `64×64`/`96×96` (Dragon, Giant Spider, Demon, Bosses), 4 frames + corpse stages (`fresh`, `rotting`, `bones`).
   - `tiles_<floor>.png`: `32×32` ground tiles + `32×48` oblique vertical wall tiles.
   - `icons.png`: `32×32` grid for spells, runes, potions, rings, amulets, and classic Tibia gear.
3. **Automated Cleanup Script (`scripts/process-sprites.ts`)**:
   - Strips solid chroma-key background (with edge fringe decontamination) to crisp 1-bit alpha transparency.
   - Downscales/snaps with nearest-neighbor quantization (`sharp` / PNG processor) to exact pixel dimensions so AI-generated images render razor-sharp in PixiJS.
   - Updates `public/assets/manifest.json` automatically; `assetLoader.ts` hot-loads any registered PNG and seamlessly falls back to procedural pixel-art sprites for ungenerated entries.

---

## 4. Gold-Standard Vertical Slice Build Milestones (Step-by-Step)

We build the clean, scalable architecture (ready for all 4 vocations and 4 dungeon floors) while polishing **1 unforgettable, shipped-indie-quality vertical slice** first—following [STYLE_BIBLE.md](file:///Users/brunoluisr/Documents/Gemini/tibiainspired/STYLE_BIBLE.md):

- **Vocations in Slice**: **Knight** (frontline melee cleave, 2-target shield-break mastery, `exori`/`exori gran`/`exura ico`/`utito tempo`) & **Sorcerer** (glass-cannon Fire/Energy waves, `utamo vita` Magic Shield, `exevo flam hur`/`exevo vis lux`/`exevo gran mas vis`/`exura vita`). *(Data registries remain ready for Paladin & Druid in Phase 2.)*
- **Floor in Slice**: **Sewers & Catacombs → Dragon Chamber Climax** (3–5 min escalating descent with pillars, choke points, flickering torches, ambient darkness/`utevo lux`).
- **Monsters in Slice**: *Rat*, *Rotworm*, *Cyclops*, *Giant Spider*, *Dragon*, plus **Demodras** Raid Boss.

### Milestones
1. **Milestone 1.1 — Project Scaffold, Data Registries & Headless 60 Hz Simulation**:
   - Initialize Vite + React + TypeScript + PixiJS v8 + Vitest.
   - Implement `SpatialHash`, fixed-timestep `Engine`, WASD movement + hard body-blocking + tile-aligned wall collisions.
   - Implement combat math (2-target shield break, armor sparks, elemental immunities, `utamo vita`), Cooldown Groups + 100ms input buffering, enemy AI (including Dragon diagonal Fire Wave telegraphs & Giant Spider haste/poison), tight-proximity corpse looting, and deterministic Vitest unit tests.
2. **Milestone 1.2 — PixiJS 2.5D Oblique Renderer, Combat Juice & Day-1 Audio**:
   - Build Y-sorted 2.5D oblique tilemap + entity renderer with `manifest.json` Atlas loader and crisp fallback sprites.
   - Implement RO-style rotating magic cast circles, Fire Waves/Energy Beams, enemy ground telegraphs, overhead Tibia spell incantations, grey *poff*/yellow spark/red shield-shatter cues, white hit-flash, persistent blood & decaying corpses, toggleable hit-stop/kick, dynamic `utevo lux` darkness shader, and throttled Web Audio SFX.
3. **Milestone 1.3 — Classic Pixel-Bevel RPG HUD, Shrine & Depot Extraction Loop**:
   - Build handcrafted pixel-bevel React HUD (HP/Mana/XP, Action Bar with cooldown sweeps, toggleable Paper-Doll & Minimap, live Ring/Amulet quick-swap, green/red Server Log).
   - Wire Level-Up 3-choice Survivor Draft, Between-Floor NPC Shrine (buy potions/runes/AoL), and **Extract to Depot vs. Descend Deeper** persisted locally (`localStorage`/`IndexedDB`) with harsh death stakes.
4. **Milestone 1.4 — AI Pixel-Art Pipeline & Visual Browser Verification**:
   - Add `scripts/process-sprites.ts` (chroma-key transparency cleanup + pixel-grid snap + manifest registration).
   - Generate cohesive Tibia × Ragnarok pixel-art spritesheets & tiles following `STYLE_BIBLE.md` and visually inspect the live game in Chrome DevTools until frames, HUD, and 60 FPS combat feel genuinely polished.
5. **Phase 2 (Post-Slice — preceded by quick `/grill-me`)**:
   - Scale out **Paladin** & **Druid**, Level 20 Promotions, Floors 2–4 (*Mines*, *Dragon Lair*, *Demon Forge*), full Rune suite (*Magic Wall*, *Wild Growth*, *SD*, *GFB*, *Avalanche*), and *Orshabaal* / *Ferumbras* raids.
