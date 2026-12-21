# SurvivorHardcore — Visual Style Bible & Combat Tuning Sheet

> **Purpose**: Single source of truth for visual cohesion, UI craft, game feel ("juice"), AI sprite prompting, and Tibia combat math. Every tile, sprite, VFX, and UI frame must follow these rules so the game feels handcrafted by one cohesive team.

---

## 1. Visual Identity: Tibia 2.5D Oblique × Ragnarok Online

### 1.1 Core Contrast Rule (Figure-Ground Separation)
- **World / Environment (~25–35% saturation, dark value range)**: Weathered cold dungeon stone, damp mortar, mossy cracks, dried dirt, iron grates, darkened wood. Backgrounds never compete visually with combat.
- **Characters & Monsters (~60–80% saturation, crisp silhouette)**: Expressive Ragnarok Online pixel-art proportions, distinct dark-tinted 1px outlines (`#151118` or dark hue-shifted outline—never pure flat `#000000` washout), readable silhouettes even at 1× zoom, subtle rim highlight from **top-left warm torchlight**.
- **Spells, Telegraphs & Pickups (~85–100% saturation + additive glow)**: Unmistakable elemental colors so players read danger in `<150ms`.

### 1.2 Locked Color Palette

#### Dungeon Floor & Architecture (Tibia Sewers / Catacombs)
| Token | Hex | Usage |
| :--- | :--- | :--- |
| `bg-void` | `#0C0A0E` | Outer abyss / unlit fog-of-war |
| `stone-dark` | `#1C1921` | Wall shadows, deep mortar, crevices |
| `stone-mid` | `#2E2A35` | Primary cobblestone / flagstone floor |
| `stone-light` | `#433E4B` | Worn flagstone highlights, bevel tops |
| `moss-muted` | `#2B3B2C` | Damp sewer moss & cracks |
| `dirt-dark` | `#2A201B` | Earth patches, cave soil |
| `torch-warm` | `#F59E3D` | Flickering wall torch radial warmth |
| `blood-fresh` | `#8F1D24` | Fresh blood splatters & hit droplets |
| `blood-dried` | `#4A1217` | Persistent battlefield stains |
| `slime-pool` | `#4B7F32` | Giant Spider / Rotworm poison puddles |

#### Elemental & Combat Feedback Colors (High Clarity)
| Element / Signal | Primary Hex | Glow / Core Hex | Visual Signature |
| :--- | :--- | :--- | :--- |
| **Physical / Blood** | `#E03A3E` | `#FF8C8E` | Crisp slash arc + red droplets |
| **Fire** | `#F26419` | `#FFE066` | Layered flame wave + embers + scorched tiles |
| **Ice** | `#38BDF8` | `#E0F2FE` | Crystalline shards + frost ring |
| **Energy** | `#9B5DE5` | `#E9D5FF` | Crackling jagged arcs + violet cast circle |
| **Earth / Poison** | `#52B788` | `#B7E4C7` | Thorny vines / bubbling toxic mist |
| **Death (SD)** | `#6B21A8` | `#D8B4FE` | Dark skull projectile + black-violet smoke |
| **Holy** | `#FACC15` | `#FEF9C3` | Golden starburst + radiant sigil |
| **Heal (`exura`)** | `#4ADE80` | `#DCFCE7` | Rising emerald sparkles |
| **Mana / `utamo vita`** | `#3B82F6` | `#BAE6FD` | Shimmering sapphire arcane barrier |
| **Shield Block (`poff`)** | `#9CA3AF` | `#E5E7EB` | Iconic Tibia grey smoke puff |
| **Armor Absorb** | `#FBBF24` | `#FEF08A` | Metallic yellow hit sparks |
| **Shield Break (3rd+ hit)** | `#EF4444` | `#FCA5A5` | Cracked red shield flash + shatter SFX |
| **Enemy Wave Telegraph** | `#DC2626` | `#F97316` | Pulsing red/orange tile warning outline |

#### Classic Medieval Pixel-Bevel UI Tokens (Zero Generic SaaS Styling)
| Token | Hex | Usage |
| :--- | :--- | :--- |
| `ui-frame-bg` | `#1A171D` | Deep slate panel interior |
| `ui-panel-bg` | `#242029` | Recessed inventory / slot well |
| `ui-bevel-light` | `#5C5566` | Top & left 2px stone/iron highlight |
| `ui-bevel-dark` | `#0F0D12` | Bottom & right 2px stone/iron shadow |
| `ui-gold-trim` | `#C89B3C` | Active selection, Promotion crest, Boss alert border |
| `ui-gold-bright` | `#F0C75E` | Gold coin text, Level-Up banner |
| `ui-hp-fill` | `#C92A2A` | Beveled Health bar gradient (`#E03131` → `#8C1818`) |
| `ui-mp-fill` | `#1C5ED6` | Beveled Mana bar gradient (`#337BFF` → `#123A8C`) |
| `ui-xp-fill` | `#B07D2B` | Slim experience bar (`#E6B84C`) |
| `log-loot` | `#4ADE80` | Classic green Tibia `"Loot of a..."` message |
| `log-raid` | `#FF4D4D` | Classic red Tibia boss raid server announcement |
| `log-spell` | `#FFA94D` | Classic orange overhead spell incantation |

### 1.3 Typography
- **Combat / HUD / Damage / Incantations**: Crisp pixel font (`Silkscreen` / `Press Start 2P` with crisp integer pixel sizes & 1px `#0C0A0E` drop-outline—never blurry subpixel anti-aliasing).
- **Titles / Boss Banners / Lore**: Medieval display serif (`Cinzel` / `MedievalSharp`) paired with gold-trimmed iron dividers.
- **Server Log / Tooltips**: Clean high-legibility pixel/monospace font (`VT323` or `JetBrains Mono` at crisp small size).

---

## 2. AI Pixel-Art Prompting Standard (Google AI Studio / Nano / MCPs)

Every AI-generated sprite sheet MUST follow this exact template so every asset looks drawn by the same artist:

> **Master Prompt Suffix (Append to all sprite prompts)**:
> *"Authentic 2D top-down 45-degree oblique medieval fantasy pixel art sprite sheet inspired by classic Ragnarok Online character proportions and Tibia dark fantasy atmosphere. Crisp 1-pixel dark tinted outlines, rich hand-pixelled shading, consistent warm top-left lighting, zero anti-aliasing, zero blur, zero ground cast shadow, centered cleanly inside uniform square cells on a flat solid `#FF00FF` magenta background."*

### Frame Dimensions & Sheet Layouts
- **Tile Grid**: Logical `32×32` px (`wall` sprites `32×48` px for 2.5D oblique vertical height).
- **Vocations & Standard Monsters** (*Rat*, *Rotworm*, *Cyclops*): `48×48` px per frame — 4 rows (`Down, Left, Right, Up`) × 4 cols (`Idle, Walk1, Walk2, Attack/Cast`).
- **Large Monsters & Bosses** (*Giant Spider*, *Dragon*, *Demodras*, *Demon*): `64×64` px (large) or `96×96` px (bosses).
- **Corpses**: 3 stages per monster (`fresh`, `rotting`, `bones`) baked at matching footprint.
- **UI & Equipment Icons**: `32×32` px crisp icons on transparent background.

---

## 3. Game Feel ("Juice") & Audio Rules

- **Micro Hit-Stop** (toggleable): `25ms` freeze on `exori gran`, `SD`, or Boss heavy strikes; `0ms` on auto-attacks (never stalls movement rhythm).
- **Directional Camera Kick** (toggleable): `2–4px` damped impulse away from heavy spell/hit impact.
- **Hit Feedback**: `80ms` crisp white tint flash on damaged enemy + `12–20px` subtle knockback impulse (bosses resistant).
- **RO-Style Cast Circles**: Spells spawn a crisp rotating geometric arcane rune ring beneath the player/target for `250–450ms` in the spell's elemental color.
- **Tibia Combat Cues**:
  - Overhead orange pixel incantation text (`"exura"`, `"exori"`, `"exevo flam hur"`, `"utamo vita"`).
  - Grey smoke puff (`poff`) on shield block, yellow sparks on armor absorb, red shield-crack icon + shatter audio on 3rd+ attacker shield break.
  - Persistent blood droplets, poison slime pools, scorched fire marks, and decaying corpses.
- **Audio Engine**: Throttled Web Audio procedural retro-RPG SFX (max 4 overlapping instances per SFX type, 40ms minimum retrigger window) for *clank*, *shield-shatter*, *armor-spark*, *flesh-hit*, *fire-wave*, *energy-beam*, *heal-chime*, *potion-gulp*, *paralyze-sting*, *gold-clink*, *level-up*, and *boss-horn*.

---

## 4. Tibia Hardcore Combat Math & Tuning Sheet (Vertical Slice)

### 4.1 Vocation Base Stats & Per-Level Scaling
*(Every run begins at Level 1. Speed scales subtly with Level + Boots + Haste.)*

| Vocation | Base HP | HP / Lvl | Base Mana | Mana / Lvl | Base Speed (px/s) | Auto-Attack Style |
| :--- | :---: | :---: | :---: | :---: | :---: | :--- |
| **Knight** | `185` | `+15` | `55` | `+5` | `124` | Melee weapon (`48px` reach, `0.95s` interval, high Armor/Shielding) |
| **Sorcerer** | `115` | `+5` | `160` | `+30` | `128` | Wand of Inferno/Vortex (`220px` range, `1.0s` interval, 2–5 mana/shot optional or free basic bolt) |
| **Paladin** *(Phase 2)* | `145` | `+10` | `95` | `+15` | `132` | Bow/Spear (`250px` range, `0.9s` interval) |
| **Druid** *(Phase 2)* | `115` | `+5` | `160` | `+30` | `128` | Rod (`220px` range, `1.0s` interval) |

### 4.2 Mitigation & 2-Target Shield Break Formula
1. **Shield Check (Melee/Physical hits only)**:
   - Each `1.0s` defensive cycle, track `shieldedHitsThisCycle`.
   - If `shieldedHitsThisCycle < 2` and shielding is active (not disabled by `utito tempo`):
     - `shieldBlock = random(0.35, 1.0) * (shieldDef * (1 + shieldingSkill * 0.04))`
     - If `shieldBlock >= rawDamage`: **Blocked!** (`0` damage, emit `ShieldBlocked` → grey *poff* puff).
     - Otherwise `remaining = rawDamage - shieldBlock * 0.65`.
   - If `shieldedHitsThisCycle >= 2`: **Shield Break!** (`shieldBlock = 0`, emit `ShieldBroken` on hit #3!).
2. **Armor Check**:
   - `armorMitigation = random(0.45, 0.95) * totalArmor`
   - If `armorMitigation >= remaining`: **Armor Absorbed!** (`0` damage, emit `ArmorSpark` → yellow sparks).
   - Else `afterArmor = remaining - armorMitigation`.
3. **Elemental Multiplier**:
   - `finalDamage = Math.max(1, Math.round(afterArmor * (1 - elementalResist)))` (or `0` if `elementalResist >= 1.0`, emitting `"IMMUNE"`).
4. **Magic Shield (`utamo vita`)**:
   - While active, `finalDamage` drains `player.mana` first (blue damage popup). Any overflow spills directly into `player.hp`, and if `player.mana` hits `0`, `utamo vita` shatters immediately!

### 4.3 Cooldown Groups (Exhaustion)
- **Attack Group**: `1.8s–2.0s` shared GCD across offensive spells/runes.
- **Healing Group**: `1.0s` shared GCD across `exura`, `exura ico`, `exura gran`, `exura vita`.
- **Support Group**: `2.0s` shared GCD across `utani hur`, `utevo lux`, `utamo vita`, `utito tempo`.
- **Potion Cooldown**: `1.0s` independent potion timer (can weave Potion + Heal + Attack smoothly, just like real Tibia!).
- **Input Buffer**: `100ms` queue so spells pressed slightly before exhaustion expires trigger cleanly on the first valid tick.

### 4.4 Vertical Slice Monster Benchmarks (Floor 1 → Climax)

| Monster | HP | Speed (px/s) | Melee / Spell Dmg | XP | Element Profile | Signature Threat |
| :--- | :---: | :---: | :---: | :---: | :--- | :--- |
| **Rat** | `28` | `84` | `5–9` Phys | `12` | Neutral | Swarm body-blocking in narrow passages |
| **Rotworm** | `75` | `78` | `12–18` Phys | `38` | Weak: Fire (+20%) | Tankier early packs, drops Meat/Ham & Gold |
| **Cyclops** | `240` | `88` | `26–42` Phys | `135` | Strong: Energy (+20%), Weak: Earth/Death | Heavy melee hits; 3+ Cyclops will shred shield |
| **Giant Spider** | `480` | `102` (Haste `155`) | `38–60` Phys + Poison | `320` | Immune: Earth/Poison; Weak: Fire (+20%) | Sudden Haste bursts, Poison Fields, summons Poison Spiders |
| **Dragon** | `680` | `86` | `35–55` Melee + `75–115` Fire Wave | `480` | **Immune: Fire**; Weak: Ice (+25%) | **Telegraphed frontal Fire Wave** (stand diagonally!) + Fireball + self-heal |
| **Demodras** *(Boss)* | `2800` | `94` | `55–85` Melee + `110–160` Fire Wave | `1800` | **Immune: Fire**; Weak: Ice (+20%) | Sweeping Fire Waves, persistent Fire Fields, summons Dragons, guaranteed rare loot |
