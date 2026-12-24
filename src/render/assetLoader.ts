import { Assets, Texture } from 'pixi.js';

export interface AssetManifest {
  version: number;
  tileSize: number;
  sprites: Record<string, string>;
  tiles: Record<string, string>;
}

export interface SpriteBundle {
  adventurer: Texture;
  adventurer_attack: Texture;
  knight: Texture;
  knight_attack: Texture;
  sorcerer: Texture;
  sorcerer_attack: Texture;
  paladin: Texture;
  paladin_attack: Texture;
  druid: Texture;
  druid_attack: Texture;
  rat: Texture;
  rat_attack: Texture;
  carrion_wyrm: Texture;
  carrion_wyrm_attack: Texture;
  skeleton: Texture;
  skeleton_attack: Texture;
  minotaur_archer: Texture;
  minotaur_archer_attack: Texture;
  dread_eye: Texture;
  dread_eye_attack: Texture;
  poison_spider: Texture;
  poison_spider_attack: Texture;
  cyclops: Texture;
  cyclops_attack: Texture;
  giant_spider: Texture;
  giant_spider_attack: Texture;
  dragon: Texture;
  dragon_attack: Texture;
  cinderlord: Texture;
  cinderlord_attack: Texture;
  vampire: Texture;
  vampire_attack: Texture;
  necromancer: Texture;
  necromancer_attack: Texture;
  banshee: Texture;
  banshee_attack: Texture;
  arch_lich: Texture;
  arch_lich_attack: Texture;
  magma_elemental: Texture;
  magma_elemental_attack: Texture;
  venom_wyvern: Texture;
  venom_wyvern_attack: Texture;
  pyre_wyrm: Texture;
  pyre_wyrm_attack: Texture;
  hellhound: Texture;
  hellhound_attack: Texture;
  shadow_warlock: Texture;
  shadow_warlock_attack: Texture;
  abyssal_overlord: Texture;
  abyssal_overlord_attack: Texture;
  treasure_goblin: Texture;
  propBarrel: Texture | null;
  propOilCask: Texture | null;
  propBossBell: Texture | null;
  propWaygate: Texture | null;
  propCryptBrazierUnlit: Texture | null;
  propCryptBrazierLit: Texture | null;
  propAbyssalSigil: Texture | null;
  propCrateCluster: Texture | null;
  propRubbleUrns: Texture | null;
  propCursedChest: Texture | null;
  propTombstone: Texture | null;
  propTombstoneConsecrated: Texture | null;
  propShrineHeal: Texture | null;
  propShrineMana: Texture | null;
  propShrineFury: Texture | null;
  priestess_lyssa: Texture;
  merchant_aldric: Texture;
  blacksmith_vorak: Texture;
  gauntlet_chronicler: Texture;
  templeForgeAnvil: Texture | null;
  gauntletObelisk: Texture | null;
  cathedralBg: Texture | null;
  tileFloor: Texture;
  tileMoss: Texture;
  tileDirt: Texture;
  tileGrate: Texture;
  tileWall: Texture;
  tileFloorNecropolis: Texture;
  tileMossNecropolis: Texture;
  tileWallNecropolis: Texture;
  tileFloorCaldera: Texture;
  tileWallCaldera: Texture;
  tileFloorSanctum: Texture;
  tileGrateSanctum: Texture;
  tileWallSanctum: Texture;
  tileFloorHd: Texture | null;
  tileFloorCatacombsVarBHd: Texture | null;
  tileWallHd: Texture | null;
  tileWallCapCatacombsHd: Texture | null;
  tileFloorNecropolisHd: Texture | null;
  tileFloorNecropolisVarBHd: Texture | null;
  tileWallNecropolisHd: Texture | null;
  tileWallCapNecropolisHd: Texture | null;
  tileFloorCalderaHd: Texture | null;
  tileFloorCalderaVarBHd: Texture | null;
  tileWallCalderaHd: Texture | null;
  tileWallCapCalderaHd: Texture | null;
  tileFloorSanctumHd: Texture | null;
  tileFloorSanctumVarBHd: Texture | null;
  tileWallSanctumHd: Texture | null;
  tileWallCapSanctumHd: Texture | null;
  tileBrazierHd: Texture | null;
  tileStairsDownHd: Texture | null;
  tileGrateHd: Texture | null;
  tileMossHd: Texture | null;
  decalCracksRubbleHd: Texture | null;
  decalBloodGrimeHd: Texture | null;
  decalBonesOssuaryHd: Texture | null;
  decalBiomeAccentHd: Texture | null;
  tileBlessingShrine: Texture | null;
  vfxFirePlume: Texture | null;
  vfxLightningBolt: Texture | null;
  vfxSteelSlash: Texture | null;
  vfxDeathSkull: Texture | null;
  vfxArcaneWall: Texture | null;
  vfxCastSigil: Texture | null;
  vfxBriarWall: Texture | null;
  vfxFrostShard: Texture | null;
  vfxHolySpear: Texture | null;
  vfxPoisonCloud: Texture | null;
  vfxBloodCleave: Texture | null;
  vfxShieldSpark: Texture | null;
  lootGold: Texture | null;
  lootBag: Texture | null;
  lootMeat: Texture | null;
  corpseBones: Texture | null;
  corpseBeastCarcass: Texture | null;
  corpseAshEmbers: Texture | null;
  corpseEctoplasmShroud: Texture | null;
  dropHpPotion: Texture | null;
  dropMpPotion: Texture | null;
  dropStrongHpPotion: Texture | null;
  dropStrongMpPotion: Texture | null;
  dropRuneFire: Texture | null;
  dropRuneDeath: Texture | null;
  dropRuneBarrier: Texture | null;
  dropRuneFrostNova: Texture | null;
  dropRuneVitality: Texture | null;
  dropCheese: Texture | null;
  dropHam: Texture | null;
  dropDragonHam: Texture | null;
}

/**
 * Helper that paints crisp 1px pixel-art onto an offscreen canvas and wraps it
 * in a PixiJS nearest-neighbor Texture. Guarantees zero blurry vector circles!
 */
function bakePixelTexture(
  width: number,
  height: number,
  draw: (ctx: CanvasRenderingContext2D) => void,
): Texture {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d')!;
  ctx.imageSmoothingEnabled = false;
  draw(ctx);
  const tex = Texture.from(canvas);
  tex.source.scaleMode = 'nearest';
  return tex;
}

function px(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, color: string) {
  ctx.fillStyle = color;
  ctx.fillRect(Math.floor(x), Math.floor(y), Math.floor(w), Math.floor(h));
}

function createFloorTile(variant: 'stone' | 'moss' | 'dirt' | 'grate'): Texture {
  return bakePixelTexture(32, 32, (ctx) => {
    // Muted gritty Tibia dungeon floor (~30% saturation per Style Bible)
    px(ctx, 0, 0, 32, 32, '#25212C');
    // Flagstone grid seams
    px(ctx, 0, 0, 32, 1, '#1A1720');
    px(ctx, 0, 16, 32, 1, '#1A1720');
    px(ctx, 0, 0, 1, 16, '#1A1720');
    px(ctx, 16, 0, 1, 16, '#1A1720');
    px(ctx, 8, 16, 1, 16, '#1A1720');
    px(ctx, 24, 16, 1, 16, '#1A1720');

    // Subtle top-left bevel highlight on stones
    px(ctx, 1, 1, 14, 1, '#363140');
    px(ctx, 17, 1, 14, 1, '#322D3B');
    px(ctx, 9, 17, 14, 1, '#363140');
    px(ctx, 1, 17, 6, 1, '#312C3A');
    px(ctx, 25, 17, 6, 1, '#312C3A');

    // Stone grain speckles
    px(ctx, 5, 6, 2, 1, '#1E1B24');
    px(ctx, 22, 10, 2, 2, '#1E1B24');
    px(ctx, 14, 24, 3, 1, '#1E1B24');
    px(ctx, 27, 21, 2, 1, '#3B3646');

    if (variant === 'moss') {
      px(ctx, 2, 13, 6, 4, '#293B2A');
      px(ctx, 4, 12, 4, 2, '#354F36');
      px(ctx, 20, 25, 7, 4, '#293B2A');
      px(ctx, 22, 26, 3, 2, '#3D5C3E');
    } else if (variant === 'dirt') {
      px(ctx, 4, 4, 20, 18, '#2A201B');
      px(ctx, 8, 8, 12, 10, '#332720');
      px(ctx, 11, 12, 3, 2, '#1E1612');
      px(ctx, 19, 16, 2, 2, '#42332A');
    } else if (variant === 'grate') {
      px(ctx, 4, 4, 24, 24, '#110E14');
      for (let gx = 6; gx <= 24; gx += 4) {
        px(ctx, gx, 4, 2, 24, '#3D3A47');
        px(ctx, gx, 4, 1, 24, '#565263');
      }
      px(ctx, 4, 15, 24, 2, '#3D3A47');
    }
  });
}

function createObliqueWallTile(): Texture {
  // 32x48 2.5D Oblique wall (top cap + front masonry face!)
  return bakePixelTexture(32, 48, (ctx) => {
    // Top cap (0..18)
    px(ctx, 0, 0, 32, 18, '#3B3544');
    px(ctx, 0, 0, 32, 2, '#564E63');
    px(ctx, 0, 0, 2, 18, '#4E4759');
    px(ctx, 30, 0, 2, 18, '#231F29');
    px(ctx, 0, 16, 32, 2, '#1B1821');
    // Cracks on cap
    px(ctx, 8, 6, 6, 1, '#2B2633');
    px(ctx, 14, 7, 1, 5, '#2B2633');

    // Front 2.5D vertical masonry face (18..48)
    px(ctx, 0, 18, 32, 30, '#26212E');
    // Brick rows
    const rows = [18, 25, 32, 39];
    rows.forEach((ry, ri) => {
      px(ctx, 0, ry, 32, 1, '#15121A');
      const offset = ri % 2 === 0 ? 0 : 8;
      for (let bx = offset; bx < 32; bx += 16) {
        px(ctx, bx, ry + 1, 1, 6, '#15121A');
        px(ctx, bx + 1, ry + 1, 14, 1, '#383242');
      }
    });
    // Bottom ambient occlusion
    px(ctx, 0, 44, 32, 4, '#141118');
  });
}

function createKnightSprite(): Texture {
  return bakePixelTexture(48, 48, (ctx) => {
    // Crisp dark outline #151118, Ragnarok vibrant red cape + gleaming steel plate
    // Ground contact shadow
    px(ctx, 14, 41, 20, 4, 'rgba(0,0,0,0.45)');
    // Flowing crimson cape
    px(ctx, 13, 18, 22, 18, '#151118');
    px(ctx, 14, 19, 20, 16, '#8F1D24');
    px(ctx, 15, 20, 18, 12, '#C92A2A');
    // Boots
    px(ctx, 16, 36, 6, 6, '#151118');
    px(ctx, 26, 36, 6, 6, '#151118');
    px(ctx, 17, 37, 4, 4, '#5C4332');
    px(ctx, 27, 37, 4, 4, '#5C4332');
    // Armored torso
    px(ctx, 15, 18, 18, 18, '#151118');
    px(ctx, 16, 19, 16, 16, '#8D99AE');
    px(ctx, 17, 20, 12, 6, '#CBD5E1');
    px(ctx, 18, 28, 12, 3, '#C89B3C'); // Gold belt
    // Knight helmet + plume (Ragnarok expressive proportions)
    px(ctx, 21, 4, 6, 5, '#E03A3E');
    px(ctx, 22, 3, 4, 3, '#FF6B6B');
    px(ctx, 16, 8, 16, 12, '#151118');
    px(ctx, 17, 9, 14, 10, '#A5B4C8');
    px(ctx, 18, 10, 10, 4, '#E2E8F0');
    px(ctx, 19, 14, 10, 2, '#151118'); // Visor slit
    px(ctx, 21, 14, 2, 2, '#FACC15'); // Eyes glow
    px(ctx, 25, 14, 2, 2, '#FACC15');
    // Dwarven / Knight Shield (left side)
    px(ctx, 9, 20, 9, 13, '#151118');
    px(ctx, 10, 21, 7, 11, '#475569');
    px(ctx, 11, 22, 5, 9, '#94A3B8');
    px(ctx, 12, 24, 3, 5, '#C89B3C');
    // Broadsword (right side)
    px(ctx, 34, 10, 4, 20, '#151118');
    px(ctx, 35, 11, 2, 17, '#E2E8F0');
    px(ctx, 32, 26, 8, 3, '#C89B3C');
    px(ctx, 35, 29, 2, 4, '#6B4423');
  });
}

function createSorcererSprite(): Texture {
  return bakePixelTexture(48, 48, (ctx) => {
    px(ctx, 14, 41, 20, 4, 'rgba(0,0,0,0.45)');
    // Flowing violet/royal-blue RO mage robe
    px(ctx, 14, 19, 20, 22, '#151118');
    px(ctx, 15, 20, 18, 20, '#3B1E6E');
    px(ctx, 16, 21, 15, 18, '#5B21B6');
    px(ctx, 22, 20, 4, 20, '#C89B3C'); // Gold stole trim
    px(ctx, 23, 21, 2, 18, '#F0C75E');
    // Face & glowing eyes
    px(ctx, 17, 12, 14, 9, '#151118');
    px(ctx, 18, 13, 12, 7, '#F1C6A7');
    px(ctx, 20, 15, 2, 2, '#9B5DE5');
    px(ctx, 26, 15, 2, 2, '#9B5DE5');
    // Classic Ragnarok pointed wizard hat
    px(ctx, 11, 11, 26, 4, '#151118');
    px(ctx, 12, 12, 24, 2, '#4C1D95');
    px(ctx, 16, 6, 16, 6, '#151118');
    px(ctx, 17, 7, 14, 5, '#6D28D9');
    px(ctx, 20, 2, 9, 5, '#151118');
    px(ctx, 21, 3, 7, 4, '#7C3AED');
    px(ctx, 17, 10, 14, 2, '#F0C75E'); // Hat band
    // Wand of Vortex with glowing orb
    px(ctx, 35, 14, 3, 22, '#151118');
    px(ctx, 36, 15, 1, 20, '#8B5A3C');
    px(ctx, 33, 8, 7, 7, '#151118');
    px(ctx, 34, 9, 5, 5, '#9B5DE5');
    px(ctx, 35, 10, 3, 3, '#E9D5FF');
  });
}

function createRatSprite(): Texture {
  return bakePixelTexture(48, 48, (ctx) => {
    px(ctx, 15, 34, 18, 4, 'rgba(0,0,0,0.4)');
    // Tail
    px(ctx, 8, 29, 8, 3, '#151118');
    px(ctx, 9, 30, 6, 1, '#C49A8A');
    // Body
    px(ctx, 15, 23, 18, 12, '#151118');
    px(ctx, 16, 24, 16, 10, '#7A6855');
    px(ctx, 18, 25, 11, 5, '#9C8670');
    // Ears & snout
    px(ctx, 26, 19, 5, 5, '#151118');
    px(ctx, 27, 20, 3, 3, '#C49A8A');
    px(ctx, 32, 26, 6, 6, '#151118');
    px(ctx, 33, 27, 4, 4, '#9C8670');
    px(ctx, 33, 26, 2, 2, '#EF4444'); // Red eye
  });
}

function createRotwormSprite(): Texture {
  return bakePixelTexture(48, 48, (ctx) => {
    px(ctx, 12, 36, 24, 5, 'rgba(0,0,0,0.45)');
    // Segmented coiled worm body
    px(ctx, 12, 22, 24, 15, '#151118');
    px(ctx, 13, 23, 22, 13, '#7C4D34');
    px(ctx, 15, 24, 18, 5, '#A96F4E');
    // Segment rings
    px(ctx, 18, 23, 2, 13, '#4E2E1E');
    px(ctx, 24, 23, 2, 13, '#4E2E1E');
    // Iconic circular toothed maw
    px(ctx, 26, 15, 13, 13, '#151118');
    px(ctx, 27, 16, 11, 11, '#A96F4E');
    px(ctx, 29, 18, 7, 7, '#4A1217');
    px(ctx, 30, 18, 2, 2, '#F1F5F9'); // Fangs
    px(ctx, 34, 20, 2, 2, '#F1F5F9');
    px(ctx, 30, 23, 2, 2, '#F1F5F9');
  });
}

function createPoisonSpiderSprite(): Texture {
  return bakePixelTexture(48, 48, (ctx) => {
    px(ctx, 14, 34, 20, 4, 'rgba(0,0,0,0.4)');
    // 8 legs
    for (let i = 0; i < 4; i++) {
      const ly = 21 + i * 4;
      px(ctx, 10, ly, 8, 2, '#151118');
      px(ctx, 30, ly, 8, 2, '#151118');
    }
    px(ctx, 17, 20, 14, 15, '#151118');
    px(ctx, 18, 21, 12, 13, '#365314');
    px(ctx, 21, 24, 6, 6, '#84CC16');
    px(ctx, 20, 31, 2, 2, '#EF4444');
    px(ctx, 26, 31, 2, 2, '#EF4444');
  });
}

function createSkeletonSprite(): Texture {
  return bakePixelTexture(48, 48, (ctx) => {
    px(ctx, 15, 40, 18, 4, 'rgba(0,0,0,0.42)');
    // Legs & ribs
    px(ctx, 18, 30, 4, 10, '#151118');
    px(ctx, 26, 30, 4, 10, '#151118');
    px(ctx, 19, 31, 2, 8, '#E2E8F0');
    px(ctx, 27, 31, 2, 8, '#E2E8F0');
    px(ctx, 17, 19, 14, 12, '#151118');
    px(ctx, 18, 20, 12, 2, '#E2E8F0');
    px(ctx, 18, 24, 12, 2, '#CBD5E1');
    px(ctx, 23, 20, 2, 10, '#E2E8F0');
    // Skull
    px(ctx, 17, 8, 14, 12, '#151118');
    px(ctx, 18, 9, 12, 10, '#F1F5F9');
    px(ctx, 20, 13, 3, 3, '#151118');
    px(ctx, 25, 13, 3, 3, '#151118');
    px(ctx, 21, 14, 1, 1, '#EF4444');
    px(ctx, 26, 14, 1, 1, '#EF4444');
    // Rusty sword
    px(ctx, 33, 14, 3, 18, '#151118');
    px(ctx, 34, 15, 1, 16, '#94A3B8');
  });
}

function createMinotaurArcherSprite(): Texture {
  return bakePixelTexture(48, 48, (ctx) => {
    px(ctx, 13, 41, 22, 4, 'rgba(0,0,0,0.45)');
    // Hooves & legs
    px(ctx, 16, 33, 6, 8, '#151118');
    px(ctx, 26, 33, 6, 8, '#151118');
    px(ctx, 17, 34, 4, 6, '#5C3A21');
    px(ctx, 27, 34, 4, 6, '#5C3A21');
    // Leather tunic & muscular bull torso
    px(ctx, 13, 18, 22, 16, '#151118');
    px(ctx, 14, 19, 20, 14, '#7C4D34');
    px(ctx, 16, 21, 16, 10, '#4A3728');
    px(ctx, 17, 22, 14, 3, '#D97706'); // Cross-belt
    // Bull head + curved horns
    px(ctx, 11, 7, 5, 7, '#F1F5F9');
    px(ctx, 32, 7, 5, 7, '#F1F5F9');
    px(ctx, 16, 9, 16, 11, '#151118');
    px(ctx, 17, 10, 14, 9, '#8B5A3C');
    px(ctx, 20, 13, 2, 2, '#FACC15');
    px(ctx, 26, 13, 2, 2, '#FACC15');
    // Crossbow
    px(ctx, 33, 18, 10, 3, '#151118');
    px(ctx, 34, 19, 8, 1, '#F59E0B');
    px(ctx, 37, 13, 3, 13, '#6B4423');
  });
}

function createBeholderSprite(): Texture {
  return bakePixelTexture(48, 48, (ctx) => {
    // Floating shadow
    px(ctx, 15, 42, 18, 3, 'rgba(0,0,0,0.35)');
    // Eye stalks
    px(ctx, 9, 8, 4, 11, '#1E522B');
    px(ctx, 35, 8, 4, 11, '#1E522B');
    px(ctx, 17, 4, 3, 10, '#1E522B');
    px(ctx, 28, 4, 3, 10, '#1E522B');
    px(ctx, 8, 6, 5, 4, '#FACC15');
    px(ctx, 35, 6, 5, 4, '#FACC15');
    px(ctx, 16, 3, 5, 4, '#A855F7');
    px(ctx, 27, 3, 5, 4, '#A855F7');
    // Floating green orb body
    px(ctx, 12, 12, 24, 24, '#151118');
    px(ctx, 13, 13, 22, 22, '#2E6B3E');
    px(ctx, 15, 14, 18, 10, '#3D8C52');
    // Giant central staring eye
    px(ctx, 17, 17, 14, 10, '#151118');
    px(ctx, 18, 18, 12, 8, '#FEF9C3');
    px(ctx, 21, 19, 6, 6, '#9333EA');
    px(ctx, 23, 21, 2, 2, '#151118');
    // Toothed grin
    px(ctx, 17, 29, 14, 4, '#151118');
    px(ctx, 19, 29, 2, 2, '#F8FAFC');
    px(ctx, 23, 29, 2, 2, '#F8FAFC');
    px(ctx, 27, 29, 2, 2, '#F8FAFC');
  });
}

function createCyclopsSprite(): Texture {
  return bakePixelTexture(48, 48, (ctx) => {
    px(ctx, 11, 41, 26, 5, 'rgba(0,0,0,0.48)');
    // Heavy legs & loincloth
    px(ctx, 14, 32, 8, 10, '#151118');
    px(ctx, 26, 32, 8, 10, '#151118');
    px(ctx, 15, 33, 6, 8, '#8D5E3F');
    px(ctx, 27, 33, 6, 8, '#8D5E3F');
    px(ctx, 14, 28, 20, 7, '#151118');
    px(ctx, 15, 29, 18, 5, '#4A3728');
    // Broad muscular torso
    px(ctx, 10, 13, 28, 17, '#151118');
    px(ctx, 11, 14, 26, 15, '#A97856');
    px(ctx, 13, 15, 20, 8, '#C99672');
    // Head + single giant glowing eye
    px(ctx, 16, 4, 16, 12, '#151118');
    px(ctx, 17, 5, 14, 10, '#B58360');
    px(ctx, 21, 7, 6, 5, '#151118');
    px(ctx, 22, 8, 4, 3, '#F8FAFC');
    px(ctx, 23, 8, 2, 3, '#DC2626');
    // Giant wooden club
    px(ctx, 36, 8, 8, 24, '#151118');
    px(ctx, 37, 9, 6, 22, '#6B4423');
    px(ctx, 38, 11, 4, 6, '#94A3B8'); // Iron studs
  });
}

function createGiantSpiderSprite(): Texture {
  return bakePixelTexture(64, 64, (ctx) => {
    px(ctx, 12, 48, 40, 8, 'rgba(0,0,0,0.48)');
    // Spindly terrifying Tibia GS legs
    const legOffsets = [
      [4, 14, 16, 26],
      [2, 28, 16, 32],
      [4, 42, 16, 38],
      [10, 52, 20, 44],
      [44, 14, 58, 26],
      [46, 28, 60, 32],
      [44, 42, 58, 38],
      [42, 52, 52, 44],
    ];
    for (const [x1, y1, x2, y2] of legOffsets) {
      px(ctx, Math.min(x1!, x2!), Math.min(y1!, y2!), Math.abs(x2! - x1!) + 4, 4, '#151118');
      px(ctx, Math.min(x1!, x2!) + 1, Math.min(y1!, y2!) + 1, Math.abs(x2! - x1!) + 2, 2, '#4C3D5E');
    }
    // Bulbous abdomen with toxic green markings
    px(ctx, 16, 12, 32, 28, '#151118');
    px(ctx, 18, 14, 28, 24, '#2A2136');
    px(ctx, 21, 16, 20, 14, '#3F3152');
    px(ctx, 25, 19, 14, 12, '#65A30D');
    px(ctx, 28, 21, 8, 6, '#A3E635');
    // Head + 6 red eyes + venom fangs
    px(ctx, 21, 36, 22, 14, '#151118');
    px(ctx, 23, 38, 18, 10, '#382B47');
    px(ctx, 25, 42, 3, 3, '#EF4444');
    px(ctx, 30, 41, 4, 4, '#EF4444');
    px(ctx, 36, 42, 3, 3, '#EF4444');
    px(ctx, 26, 48, 3, 5, '#A3E635');
    px(ctx, 35, 48, 3, 5, '#A3E635');
  });
}

function createDragonSprite(isBoss: boolean): Texture {
  const size = isBoss ? 96 : 64;
  const s = isBoss ? 1.5 : 1;
  const main = isBoss ? '#991B1B' : '#1E6B30';
  const hi = isBoss ? '#DC2626' : '#2FA84C';
  const belly = isBoss ? '#F59E0B' : '#D9B96A';
  const wing = isBoss ? '#5C1111' : '#144921';

  return bakePixelTexture(size, size, (ctx) => {
    px(ctx, 12 * s, 50 * s, 40 * s, 8 * s, 'rgba(0,0,0,0.5)');
    // Bat wings
    px(ctx, 2 * s, 12 * s, 20 * s, 26 * s, '#151118');
    px(ctx, 4 * s, 14 * s, 16 * s, 22 * s, wing);
    px(ctx, 42 * s, 12 * s, 20 * s, 26 * s, '#151118');
    px(ctx, 44 * s, 14 * s, 16 * s, 22 * s, wing);
    // Tail
    px(ctx, 26 * s, 46 * s, 12 * s, 14 * s, '#151118');
    px(ctx, 28 * s, 47 * s, 8 * s, 11 * s, main);
    // Scaled body & golden belly plates
    px(ctx, 18 * s, 20 * s, 28 * s, 30 * s, '#151118');
    px(ctx, 20 * s, 22 * s, 24 * s, 26 * s, main);
    px(ctx, 23 * s, 24 * s, 18 * s, 12 * s, hi);
    px(ctx, 25 * s, 32 * s, 14 * s, 14 * s, belly);
    // Horned dragon head
    px(ctx, 20 * s, 6 * s, 24 * s, 18 * s, '#151118');
    px(ctx, 22 * s, 8 * s, 20 * s, 14 * s, hi);
    // Horns
    px(ctx, 19 * s, 2 * s, 5 * s, 8 * s, '#F5F0DC');
    px(ctx, 40 * s, 2 * s, 5 * s, 8 * s, '#F5F0DC');
    // Fiery eyes & nostrils
    px(ctx, 25 * s, 13 * s, 4 * s, 3 * s, '#FACC15');
    px(ctx, 35 * s, 13 * s, 4 * s, 3 * s, '#FACC15');
    px(ctx, 29 * s, 18 * s, 6 * s, 3 * s, '#F26419');
  });
}

async function tryLoadManifestTexture(
  path: string | undefined,
  scaleMode: 'nearest' | 'linear' = 'nearest',
): Promise<Texture | null> {
  if (!path) return null;
  try {
    const resolved = path.replace(/^\/+/, '');
    const tex = await Assets.load<Texture>(resolved);
    tex.source.scaleMode = scaleMode;
    return tex;
  } catch {
    return null;
  }
}

let cachedBundlePromise: Promise<SpriteBundle> | null = null;

export function loadSpriteBundle(): Promise<SpriteBundle> {
  if (cachedBundlePromise) return cachedBundlePromise;
  cachedBundlePromise = loadSpriteBundleInternal();
  return cachedBundlePromise;
}

async function loadSpriteBundleInternal(): Promise<SpriteBundle> {
  let manifest: AssetManifest = { version: 1, tileSize: 32, sprites: {}, tiles: {} };
  try {
    const res = await fetch('assets/manifest.json');
    if (res.ok) {
      manifest = (await res.json()) as AssetManifest;
    }
  } catch {
    // Use built-in pixel art fallbacks cleanly
  }

  const L = (p?: string) => tryLoadManifestTexture(p, 'linear');
  const N = (p?: string) => tryLoadManifestTexture(p, 'nearest');

  // Load all 80+ textures concurrently via Promise.all instead of an 81-await waterfall!
  const [
    adventurerRaw,
    adventurerAtkRaw,
    knightRaw,
    knightAtkRaw,
    sorcererRaw,
    sorcererAtkRaw,
    paladinRaw,
    paladinAtkRaw,
    druidRaw,
    druidAtkRaw,
    ratRaw,
    ratAtkRaw,
    carrionWyrmRaw,
    carrionWyrmAtkRaw,
    skeletonRaw,
    skeletonAtkRaw,
    minotaurArcherRaw,
    minotaurArcherAtkRaw,
    dreadEyeRaw,
    dreadEyeAtkRaw,
    poisonSpiderRaw,
    poisonSpiderAtkRaw,
    cyclopsRaw,
    cyclopsAtkRaw,
    giantSpiderRaw,
    giantSpiderAtkRaw,
    dragonRaw,
    dragonAtkRaw,
    cinderlordRaw,
    cinderlordAtkRaw,
    vampireRaw,
    vampireAtkRaw,
    necromancerRaw,
    necromancerAtkRaw,
    bansheeRaw,
    bansheeAtkRaw,
    archLichRaw,
    archLichAtkRaw,
    magmaElementalRaw,
    magmaElementalAtkRaw,
    venomWyvernRaw,
    venomWyvernAtkRaw,
    pyreWyrmRaw,
    pyreWyrmAtkRaw,
    hellhoundRaw,
    hellhoundAtkRaw,
    shadowWarlockRaw,
    shadowWarlockAtkRaw,
    abyssalOverlordRaw,
    abyssalOverlordAtkRaw,
    treasureGoblinRaw,
    propBarrel,
    propOilCask,
    propBossBell,
    propWaygate,
    propCryptBrazierUnlit,
    propCryptBrazierLit,
    propAbyssalSigil,
    propCrateCluster,
    propRubbleUrns,
    propCursedChest,
    propTombstone,
    propTombstoneConsecrated,
    propShrineHeal,
    propShrineMana,
    propShrineFury,
    priestessLyssaRaw,
    merchantAldricRaw,
    blacksmithVorakRaw,
    gauntletChroniclerRaw,
    templeForgeAnvil,
    gauntletObelisk,
    cathedralBg,
    tileFloorRaw,
    tileMossRaw,
    tileDirtRaw,
    tileGrateRaw,
    tileWallRaw,
    tileFloorNecropolisRaw,
    tileMossNecropolisRaw,
    tileWallNecropolisRaw,
    tileFloorCalderaRaw,
    tileWallCalderaRaw,
    tileFloorSanctumRaw,
    tileGrateSanctumRaw,
    tileWallSanctumRaw,
    tileFloorHd,
    tileFloorCatacombsVarBHd,
    tileWallHd,
    tileWallCapCatacombsHd,
    tileFloorNecropolisHd,
    tileFloorNecropolisVarBHd,
    tileWallNecropolisHd,
    tileWallCapNecropolisHd,
    tileFloorCalderaHd,
    tileFloorCalderaVarBHd,
    tileWallCalderaHd,
    tileWallCapCalderaHd,
    tileFloorSanctumHd,
    tileFloorSanctumVarBHd,
    tileWallSanctumHd,
    tileWallCapSanctumHd,
    tileBrazierHd,
    tileStairsDownHd,
    tileGrateHd,
    tileMossHd,
    decalCracksRubbleHd,
    decalBloodGrimeHd,
    decalBonesOssuaryHd,
    decalBiomeAccentHd,
    tileBlessingShrine,
    vfxFirePlume,
    vfxLightningBolt,
    vfxSteelSlash,
    vfxDeathSkull,
    vfxArcaneWall,
    vfxCastSigil,
    vfxBriarWall,
    vfxFrostShard,
    vfxHolySpear,
    vfxPoisonCloud,
    vfxBloodCleave,
    vfxShieldSpark,
    lootGold,
    lootBag,
    lootMeat,
    corpseBones,
    corpseBeastCarcass,
    corpseAshEmbers,
    corpseEctoplasmShroud,
    dropHpPotion,
    dropMpPotion,
    dropStrongHpPotion,
    dropStrongMpPotion,
    dropRuneFire,
    dropRuneDeath,
    dropRuneBarrier,
    dropRuneFrostNova,
    dropRuneVitality,
    dropCheese,
    dropHam,
    dropDragonHam,
  ] = await Promise.all([
    L(manifest.sprites['adventurer'] ?? 'assets/sprites/adventurer.png'),
    L(manifest.sprites['adventurer_attack'] ?? 'assets/sprites/adventurer_attack.png'),
    L(manifest.sprites['knight']),
    L(manifest.sprites['knight_attack'] ?? 'assets/sprites/knight_attack.png'),
    L(manifest.sprites['sorcerer']),
    L(manifest.sprites['sorcerer_attack'] ?? 'assets/sprites/sorcerer_attack.png'),
    L(manifest.sprites['paladin']),
    L(manifest.sprites['paladin_attack'] ?? 'assets/sprites/paladin_attack.png'),
    L(manifest.sprites['druid']),
    L(manifest.sprites['druid_attack'] ?? 'assets/sprites/druid_attack.png'),
    L(manifest.sprites['rat']),
    L(manifest.sprites['rat_attack'] ?? 'assets/sprites/rat_attack.png'),
    L(manifest.sprites['carrion_wyrm']),
    L(manifest.sprites['carrion_wyrm_attack'] ?? 'assets/sprites/carrion_wyrm_attack.png'),
    L(manifest.sprites['skeleton']),
    L(manifest.sprites['skeleton_attack'] ?? 'assets/sprites/skeleton_attack.png'),
    L(manifest.sprites['minotaur_archer']),
    L(manifest.sprites['minotaur_archer_attack'] ?? 'assets/sprites/minotaur_archer_attack.png'),
    L(manifest.sprites['dread_eye']),
    L(manifest.sprites['dread_eye_attack'] ?? 'assets/sprites/dread_eye_attack.png'),
    L(manifest.sprites['poison_spider']),
    L(manifest.sprites['poison_spider_attack'] ?? 'assets/sprites/poison_spider_attack.png'),
    L(manifest.sprites['cyclops']),
    L(manifest.sprites['cyclops_attack'] ?? 'assets/sprites/cyclops_attack.png'),
    L(manifest.sprites['giant_spider']),
    L(manifest.sprites['giant_spider_attack'] ?? 'assets/sprites/giant_spider_attack.png'),
    L(manifest.sprites['dragon']),
    L(manifest.sprites['dragon_attack'] ?? 'assets/sprites/dragon_attack.png'),
    L(manifest.sprites['cinderlord']),
    L('assets/sprites/cinderlord_attack.png'),
    L(manifest.sprites['vampire']),
    L(manifest.sprites['vampire_attack'] ?? 'assets/sprites/vampire_attack.png'),
    L(manifest.sprites['necromancer']),
    L(manifest.sprites['necromancer_attack'] ?? 'assets/sprites/necromancer_attack.png'),
    L(manifest.sprites['banshee']),
    L(manifest.sprites['banshee_attack'] ?? 'assets/sprites/banshee_attack.png'),
    L(manifest.sprites['arch_lich']),
    L('assets/sprites/arch_lich_attack.png'),
    L(manifest.sprites['magma_elemental']),
    L(manifest.sprites['magma_elemental_attack'] ?? 'assets/sprites/magma_elemental_attack.png'),
    L(manifest.sprites['venom_wyvern']),
    L(manifest.sprites['venom_wyvern_attack'] ?? 'assets/sprites/venom_wyvern_attack.png'),
    L(manifest.sprites['pyre_wyrm']),
    L('assets/sprites/pyre_wyrm_attack.png'),
    L(manifest.sprites['hellhound']),
    L(manifest.sprites['hellhound_attack'] ?? 'assets/sprites/hellhound_attack.png'),
    L(manifest.sprites['shadow_warlock']),
    L(manifest.sprites['shadow_warlock_attack'] ?? 'assets/sprites/shadow_warlock_attack.png'),
    L(manifest.sprites['abyssal_overlord']),
    L('assets/sprites/abyssal_overlord_attack.png'),
    L('assets/sprites/treasure_goblin.png'),
    L('assets/sprites/prop_barrel.png'),
    L('assets/props/prop_oil_cask.png'),
    L('assets/props/prop_boss_bell.png'),
    L('assets/props/prop_waygate.png'),
    L('assets/props/prop_crypt_brazier_unlit.png'),
    L('assets/props/prop_crypt_brazier_lit.png'),
    L('assets/props/prop_abyssal_sigil.png'),
    L('assets/sprites/prop_crate_cluster.png'),
    L('assets/sprites/prop_rubble_urns.png'),
    L('assets/sprites/prop_cursed_chest.png'),
    L('assets/props/prop_tombstone.png'),
    L('assets/props/prop_tombstone_consecrated.png'),
    L('assets/sprites/prop_shrine_heal.png'),
    L('assets/sprites/prop_shrine_mana.png'),
    L('assets/sprites/prop_shrine_fury.png'),
    L(manifest.sprites['priestess_lyssa']),
    L(manifest.sprites['merchant_aldric'] ?? 'assets/sprites/merchant_aldric.png'),
    L('assets/sprites/blacksmith_vorak.png'),
    L('assets/sprites/gauntlet_chronicler.png'),
    L('assets/sprites/temple_forge_anvil.png'),
    L('assets/sprites/gauntlet_obelisk.png'),
    L('assets/sanctuary/ashgate_cathedral_bg.jpg'),
    N(manifest.tiles['floor']),
    N(manifest.tiles['moss']),
    N(manifest.tiles['dirt']),
    N(manifest.tiles['grate']),
    N(manifest.tiles['wall']),
    N(manifest.tiles['floor_necropolis']),
    N(manifest.tiles['moss_necropolis']),
    N(manifest.tiles['wall_necropolis']),
    N(manifest.tiles['floor_caldera']),
    N(manifest.tiles['wall_caldera']),
    N(manifest.tiles['floor_sanctum']),
    N(manifest.tiles['grate_sanctum']),
    N(manifest.tiles['wall_sanctum']),
    L('assets/tiles/floor_hd.png'),
    L('assets/tiles/floor_catacombs_var_b_hd.png'),
    L('assets/tiles/wall_hd.png'),
    L('assets/tiles/wall_cap_catacombs_hd.png'),
    L('assets/tiles/floor_necropolis_hd.png'),
    L('assets/tiles/floor_necropolis_var_b_hd.png'),
    L('assets/tiles/wall_necropolis_hd.png'),
    L('assets/tiles/wall_cap_necropolis_hd.png'),
    L('assets/tiles/floor_caldera_hd.png'),
    L('assets/tiles/floor_caldera_var_b_hd.png'),
    L('assets/tiles/wall_caldera_hd.png'),
    L('assets/tiles/wall_cap_caldera_hd.png'),
    L('assets/tiles/floor_sanctum_hd.png'),
    L('assets/tiles/floor_sanctum_var_b_hd.png'),
    L('assets/tiles/wall_sanctum_hd.png'),
    L('assets/tiles/wall_cap_sanctum_hd.png'),
    L('assets/tiles/brazier_hd.png'),
    L('assets/tiles/stairs_down_hd.png'),
    L('assets/tiles/grate_hd.png'),
    L('assets/tiles/moss_hd.png'),
    L('assets/tiles/decal_cracks_rubble_hd.png'),
    L('assets/tiles/decal_blood_grime_hd.png'),
    L('assets/tiles/decal_bones_ossuary_hd.png'),
    L('assets/tiles/decal_biome_accent_hd.png'),
    N(manifest.tiles['blessing_shrine']),
    L('assets/vfx/fire_plume.png'),
    L('assets/vfx/lightning_bolt.png'),
    L('assets/vfx/steel_slash.png'),
    L('assets/vfx/death_skull.png'),
    L('assets/vfx/arcane_wall.png'),
    L('assets/vfx/cast_sigil.png'),
    L('assets/vfx/briar_wall.png'),
    L('assets/vfx/frost_shard.png'),
    L('assets/vfx/holy_spear.png'),
    L('assets/vfx/poison_cloud.png'),
    L('assets/vfx/blood_cleave.png'),
    L('assets/vfx/shield_spark.png'),
    L('assets/loot/loot_gold.png'),
    L('assets/loot/loot_bag.png'),
    L('assets/loot/loot_meat.png'),
    L('assets/loot/corpse_bones.png'),
    L('assets/loot/corpse_beast_carcass.png'),
    L('assets/loot/corpse_ash_embers.png'),
    L('assets/loot/corpse_ectoplasm_shroud.png'),
    L('assets/loot/drop_hp_potion.png'),
    L('assets/loot/drop_mp_potion.png'),
    L('assets/items/strong_hp_potion.png'),
    L('assets/items/strong_mp_potion.png'),
    L('assets/loot/drop_rune_fire.png'),
    L('assets/loot/drop_rune_death.png'),
    L('assets/items/rune_barrier.png'),
    L('assets/items/rune_frost_nova.png'),
    L('assets/items/rune_vitality.png'),
    L('assets/items/cheese.png'),
    L('assets/items/ham.png'),
    L('assets/items/dragon_ham.png'),
  ]);

  const adventurer = adventurerRaw ?? createKnightSprite();
  const knight = knightRaw ?? createKnightSprite();
  const sorcerer = sorcererRaw ?? createSorcererSprite();
  const paladin = paladinRaw ?? createKnightSprite();
  const druid = druidRaw ?? createSorcererSprite();
  const rat = ratRaw ?? createRatSprite();
  const carrionWyrm = carrionWyrmRaw ?? createRotwormSprite();
  const skeleton = skeletonRaw ?? createSkeletonSprite();
  const minotaurArcher = minotaurArcherRaw ?? createMinotaurArcherSprite();
  const dreadEye = dreadEyeRaw ?? createBeholderSprite();
  const poisonSpider = poisonSpiderRaw ?? createPoisonSpiderSprite();
  const cyclops = cyclopsRaw ?? createCyclopsSprite();
  const giantSpider = giantSpiderRaw ?? createGiantSpiderSprite();
  const dragon = dragonRaw ?? createDragonSprite(false);
  const cinderlord = cinderlordRaw ?? createDragonSprite(true);
  const vampire = vampireRaw ?? createSkeletonSprite();
  const necromancer = necromancerRaw ?? createSorcererSprite();
  const banshee = bansheeRaw ?? createSkeletonSprite();
  const archLich = archLichRaw ?? createDragonSprite(true);
  const magmaElemental = magmaElementalRaw ?? createCyclopsSprite();
  const venomWyvern = venomWyvernRaw ?? createDragonSprite(false);
  const pyreWyrm = pyreWyrmRaw ?? createDragonSprite(true);
  const hellhound = hellhoundRaw ?? createRatSprite();
  const shadowWarlock = shadowWarlockRaw ?? createSorcererSprite();
  const abyssalOverlord = abyssalOverlordRaw ?? createDragonSprite(true);

  return {
    adventurer,
    adventurer_attack: adventurerAtkRaw ?? adventurer,
    knight,
    knight_attack: knightAtkRaw ?? knight,
    sorcerer,
    sorcerer_attack: sorcererAtkRaw ?? sorcerer,
    paladin,
    paladin_attack: paladinAtkRaw ?? paladin,
    druid,
    druid_attack: druidAtkRaw ?? druid,
    rat,
    rat_attack: ratAtkRaw ?? rat,
    carrion_wyrm: carrionWyrm,
    carrion_wyrm_attack: carrionWyrmAtkRaw ?? carrionWyrm,
    skeleton,
    skeleton_attack: skeletonAtkRaw ?? skeleton,
    minotaur_archer: minotaurArcher,
    minotaur_archer_attack: minotaurArcherAtkRaw ?? minotaurArcher,
    dread_eye: dreadEye,
    dread_eye_attack: dreadEyeAtkRaw ?? dreadEye,
    poison_spider: poisonSpider,
    poison_spider_attack: poisonSpiderAtkRaw ?? poisonSpider,
    cyclops,
    cyclops_attack: cyclopsAtkRaw ?? cyclops,
    giant_spider: giantSpider,
    giant_spider_attack: giantSpiderAtkRaw ?? giantSpider,
    dragon,
    dragon_attack: dragonAtkRaw ?? dragon,
    cinderlord,
    cinderlord_attack: cinderlordAtkRaw ?? cinderlord,
    vampire,
    vampire_attack: vampireAtkRaw ?? vampire,
    necromancer,
    necromancer_attack: necromancerAtkRaw ?? necromancer,
    banshee,
    banshee_attack: bansheeAtkRaw ?? banshee,
    arch_lich: archLich,
    arch_lich_attack: archLichAtkRaw ?? archLich,
    magma_elemental: magmaElemental,
    magma_elemental_attack: magmaElementalAtkRaw ?? magmaElemental,
    venom_wyvern: venomWyvern,
    venom_wyvern_attack: venomWyvernAtkRaw ?? venomWyvern,
    pyre_wyrm: pyreWyrm,
    pyre_wyrm_attack: pyreWyrmAtkRaw ?? pyreWyrm,
    hellhound,
    hellhound_attack: hellhoundAtkRaw ?? hellhound,
    shadow_warlock: shadowWarlock,
    shadow_warlock_attack: shadowWarlockAtkRaw ?? shadowWarlock,
    abyssal_overlord: abyssalOverlord,
    abyssal_overlord_attack: abyssalOverlordAtkRaw ?? abyssalOverlord,
    treasure_goblin: treasureGoblinRaw ?? rat,
    propBarrel,
    propOilCask,
    propBossBell,
    propWaygate,
    propCryptBrazierUnlit,
    propCryptBrazierLit,
    propAbyssalSigil,
    propCrateCluster,
    propRubbleUrns,
    propCursedChest,
    propTombstone,
    propTombstoneConsecrated,
    propShrineHeal,
    propShrineMana,
    propShrineFury,
    priestess_lyssa: priestessLyssaRaw ?? createSorcererSprite(),
    merchant_aldric: merchantAldricRaw ?? sorcerer,
    blacksmith_vorak: blacksmithVorakRaw ?? knight,
    gauntlet_chronicler: gauntletChroniclerRaw ?? sorcerer,
    templeForgeAnvil,
    gauntletObelisk,
    cathedralBg,
    tileFloor: tileFloorRaw ?? createFloorTile('stone'),
    tileMoss: tileMossRaw ?? createFloorTile('moss'),
    tileDirt: tileDirtRaw ?? createFloorTile('dirt'),
    tileGrate: tileGrateRaw ?? createFloorTile('grate'),
    tileWall: tileWallRaw ?? createObliqueWallTile(),
    tileFloorNecropolis: tileFloorNecropolisRaw ?? createFloorTile('stone'),
    tileMossNecropolis: tileMossNecropolisRaw ?? createFloorTile('moss'),
    tileWallNecropolis: tileWallNecropolisRaw ?? createObliqueWallTile(),
    tileFloorCaldera: tileFloorCalderaRaw ?? createFloorTile('dirt'),
    tileWallCaldera: tileWallCalderaRaw ?? createObliqueWallTile(),
    tileFloorSanctum: tileFloorSanctumRaw ?? createFloorTile('stone'),
    tileGrateSanctum: tileGrateSanctumRaw ?? createFloorTile('grate'),
    tileWallSanctum: tileWallSanctumRaw ?? createObliqueWallTile(),
    tileFloorHd,
    tileFloorCatacombsVarBHd,
    tileWallHd,
    tileWallCapCatacombsHd,
    tileFloorNecropolisHd,
    tileFloorNecropolisVarBHd,
    tileWallNecropolisHd,
    tileWallCapNecropolisHd,
    tileFloorCalderaHd,
    tileFloorCalderaVarBHd,
    tileWallCalderaHd,
    tileWallCapCalderaHd,
    tileFloorSanctumHd,
    tileFloorSanctumVarBHd,
    tileWallSanctumHd,
    tileWallCapSanctumHd,
    tileBrazierHd,
    tileStairsDownHd,
    tileGrateHd,
    tileMossHd,
    decalCracksRubbleHd,
    decalBloodGrimeHd,
    decalBonesOssuaryHd,
    decalBiomeAccentHd,
    tileBlessingShrine,
    vfxFirePlume,
    vfxLightningBolt,
    vfxSteelSlash,
    vfxDeathSkull,
    vfxArcaneWall,
    vfxCastSigil,
    vfxBriarWall,
    vfxFrostShard,
    vfxHolySpear,
    vfxPoisonCloud,
    vfxBloodCleave,
    vfxShieldSpark,
    lootGold,
    lootBag,
    lootMeat,
    corpseBones,
    corpseBeastCarcass,
    corpseAshEmbers,
    corpseEctoplasmShroud,
    dropHpPotion,
    dropMpPotion,
    dropStrongHpPotion,
    dropStrongMpPotion,
    dropRuneFire,
    dropRuneDeath,
    dropRuneBarrier,
    dropRuneFrostNova,
    dropRuneVitality,
    dropCheese,
    dropHam,
    dropDragonHam,
  };
}
