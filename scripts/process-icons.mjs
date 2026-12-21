#!/usr/bin/env node
/**
 * Slices 2x2 AI-generated pixel-art RPG icon sheets into crisp 48x48 PNGs
 * under `public/assets/icons/<id>.png`, and processes magenta-keyed AI VFX
 * sprites into `public/assets/vfx/<id>.png` with clean transparency.
 *
 * Usage: node scripts/process-icons.mjs
 */
import fs from 'node:fs/promises';
import path from 'node:path';
import sharp from 'sharp';

const ROOT = process.cwd();
const RAW_ICONS_DIR = path.join(ROOT, 'raw-assets', 'icon-sheets');
const RAW_VFX_DIR = path.join(ROOT, 'raw-assets', 'vfx');
const RAW_LOOT_DIR = path.join(ROOT, 'raw-assets', 'loot-sheets');
const OUT_ICONS_DIR = path.join(ROOT, 'public', 'assets', 'icons');
const OUT_VFX_DIR = path.join(ROOT, 'public', 'assets', 'vfx');
const OUT_LOOT_DIR = path.join(ROOT, 'public', 'assets', 'loot');

/** Maps each 2x2 icon sheet filename to its [TL, TR, BL, BR] icon IDs */
const SHEET_MAP = {
  'sheet_a.jpg': ['whirlwind_cleave', 'front_sweep', 'axe_throw', 'fierce_cleave'],
  'sheet_b.jpg': ['blood_rage', 'iron_guard', 'execution_strike', 'wound_mend'],
  'sheet_c.jpg': ['flame_strike', 'shock_strike', 'fire_wave', 'lightning_beam'],
  'sheet_d.jpg': ['storm_wave', 'inferno_nova', 'sky_tempest', 'arcane_shield'],
  'sheet_e.jpg': ['heal_light', 'heal_full', 'cure_poison', 'haste'],
  'sheet_f.jpg': ['use_hp_potion', 'use_mp_potion', 'rune_death', 'rune_fireball'],
  'sheet_g.jpg': ['rune_barrier', 'lantern_light', 'quick_swap_ring', 'heal_greater'],
  'sheet_equip_a.jpg': ['sword_steel', 'sword_fire', 'wand_arcane', 'shield_iron'],
  'sheet_equip_b.jpg': ['armor_plate', 'cloak_mage', 'boots_haste', 'amulet_loss'],
  'sheet_paladin_1.jpg': ['spirit_lance', 'holy_bolt', 'sanctuary_nova', 'piercing_volley'],
  'sheet_paladin_2.jpg': ['eagle_eye', 'radiant_ward', 'judgment_rain', 'divine_mend'],
  'sheet_druid_1.jpg': ['frost_shard', 'briar_spike', 'frost_wave', 'briar_wall'],
  'sheet_druid_2.jpg': ['terra_wave', 'eternal_winter', 'wrath_of_roots', 'natures_mend'],
  'sheet_pd_equip.jpg': ['hunting_bow', 'hailstorm_rod', 'ranger_jerkin', 'mossbound_robe'],
};

const LOOT_SHEET_MAP = {
  'sheet_loot.jpg': [
    { id: 'loot_gold', size: 48 },
    { id: 'loot_bag', size: 48 },
    { id: 'loot_meat', size: 48 },
    { id: 'corpse_bones', size: 64 },
  ],
};

/** Also extract pure-transparent floor drops from our AI potion/rune sheet_f.jpg! */
const DARK_FLOOR_DROP_SHEETS = {
  'sheet_f.jpg': [
    { id: 'drop_hp_potion', size: 44 },
    { id: 'drop_mp_potion', size: 44 },
    { id: 'drop_rune_death', size: 44 },
    { id: 'drop_rune_fire', size: 44 },
  ],
};

const VFX_SIZES = {
  fire_plume: 96,
  lightning_bolt: 128,
  steel_slash: 112,
  death_skull: 64,
  arcane_wall: 64,
  cast_sigil: 128,
};

function isDarkBg(r, g, b) {
  return r < 28 && g < 26 && b < 34;
}

function isBorderMagenta(r, g, b) {
  const minRB = Math.min(r, b);
  return minRB - g > 48 && Math.abs(r - b) < 88 && r > 110 && b > 110;
}

async function processIconSheet(filePath, ids) {
  const meta = await sharp(filePath).metadata();
  const w = meta.width;
  const h = meta.height;
  const halfW = Math.floor(w / 2);
  const halfH = Math.floor(h / 2);

  const quads = [
    { left: 0, top: 0, width: halfW, height: halfH },
    { left: halfW, top: 0, width: w - halfW, height: halfH },
    { left: 0, top: halfH, width: halfW, height: h - halfH },
    { left: halfW, top: halfH, width: w - halfW, height: h - halfH },
  ];

  for (let i = 0; i < 4; i++) {
    const id = ids[i];
    const q = quads[i];
    const { data, info } = await sharp(filePath)
      .extract(q)
      .ensureAlpha()
      .raw()
      .toBuffer({ resolveWithObject: true });

    // Inset 4% from quadrant seam to prevent neighbor bleed, then find tight content bbox
    const qw = info.width;
    const qh = info.height;
    const margin = Math.floor(Math.min(qw, qh) * 0.04);
    let minX = qw - margin;
    let minY = qh - margin;
    let maxX = margin;
    let maxY = margin;

    for (let y = margin; y < qh - margin; y++) {
      for (let x = margin; x < qw - margin; x++) {
        const idx = (y * qw + x) * 4;
        if (!isDarkBg(data[idx], data[idx + 1], data[idx + 2])) {
          if (x < minX) minX = x;
          if (y < minY) minY = y;
          if (x > maxX) maxX = x;
          if (y > maxY) maxY = y;
        }
      }
    }

    const cropW = Math.max(16, maxX - minX + 1);
    const cropH = Math.max(16, maxY - minY + 1);
    const cropped = await sharp(data, { raw: { width: qw, height: qh, channels: 4 } })
      .extract({ left: minX, top: minY, width: cropW, height: cropH })
      .png()
      .toBuffer();

    const outPath = path.join(OUT_ICONS_DIR, `${id}.png`);
    await sharp(cropped)
      .resize(44, 44, {
        fit: 'contain',
        background: { r: 16, g: 13, b: 21, alpha: 255 },
        kernel: sharp.kernel.nearest,
      })
      .extend({
        top: 2,
        bottom: 2,
        left: 2,
        right: 2,
        background: { r: 16, g: 13, b: 21, alpha: 255 },
      })
      .png({ compressionLevel: 9 })
      .toFile(outPath);

    console.log(`✓ Icon ${id} (${cropW}x${cropH} -> 48x48)`);
  }
}

async function processChromaQuadrantSheet(filePath, items, outDir) {
  const meta = await sharp(filePath).metadata();
  const w = meta.width;
  const h = meta.height;
  const halfW = Math.floor(w / 2);
  const halfH = Math.floor(h / 2);

  const quads = [
    { left: 0, top: 0, width: halfW, height: halfH },
    { left: halfW, top: 0, width: w - halfW, height: halfH },
    { left: 0, top: halfH, width: halfW, height: h - halfH },
    { left: halfW, top: halfH, width: w - halfW, height: h - halfH },
  ];

  for (let i = 0; i < 4; i++) {
    const { id, size } = items[i];
    const tmpBuf = await sharp(filePath).extract(quads[i]).png().toBuffer();
    await processVfxBuffer(tmpBuf, id, size, outDir);
  }
}

async function processVfxSprite(filePath, vfxId) {
  const targetSize = VFX_SIZES[vfxId] ?? 96;
  const buf = await fs.readFile(filePath);
  await processVfxBuffer(buf, vfxId, targetSize, OUT_VFX_DIR);
}

async function processVfxBuffer(inputBuf, vfxId, targetSize, outDir) {
  const { data, info } = await sharp(inputBuf)
    .ensureAlpha()
    .raw()
    .toBuffer({ resolveWithObject: true });

  const w = info.width;
  const h = info.height;
  const buf = new Uint8Array(data);
  const visited = new Uint8Array(w * h);
  const queue = new Int32Array(w * h);
  let qHead = 0;
  let qTail = 0;

  // Detect whether VFX uses pure magenta OR pure black background from corner pixel
  const cornerIsMagenta = isBorderMagenta(buf[0], buf[1], buf[2]);
  const isBg = cornerIsMagenta
    ? isBorderMagenta
    : (r, g, b) => r < 24 && g < 22 && b < 28;

  const tryEnq = (x, y) => {
    if (x < 0 || y < 0 || x >= w || y >= h) return;
    const p = y * w + x;
    if (visited[p]) return;
    const idx = p * 4;
    if (isBg(buf[idx], buf[idx + 1], buf[idx + 2])) {
      visited[p] = 1;
      queue[qTail++] = p;
    }
  };

  for (let x = 0; x < w; x++) {
    tryEnq(x, 0);
    tryEnq(x, h - 1);
  }
  for (let y = 0; y < h; y++) {
    tryEnq(0, y);
    tryEnq(w - 1, y);
  }

  while (qHead < qTail) {
    const p = queue[qHead++];
    buf[p * 4 + 3] = 0;
    const x = p % w;
    const y = (p - x) / w;
    tryEnq(x + 1, y);
    tryEnq(x - 1, y);
    tryEnq(x, y + 1);
    tryEnq(x, y - 1);
  }

  // Interior pure-magenta or pure-black pockets for rings/arcs
  for (let p = 0; p < w * h; p++) {
    const idx = p * 4;
    if (buf[idx + 3] === 0) continue;
    const r = buf[idx];
    const g = buf[idx + 1];
    const b = buf[idx + 2];
    if (cornerIsMagenta && Math.min(r, b) - g > 95 && Math.abs(r - b) < 60 && r > 165 && b > 165) {
      buf[idx + 3] = 0;
    } else if (!cornerIsMagenta && r < 18 && g < 16 && b < 22) {
      buf[idx + 3] = 0;
    }
  }

  // Fringe despill pass
  if (cornerIsMagenta) {
    for (let y = 1; y < h - 1; y++) {
      for (let x = 1; x < w - 1; x++) {
        const p = y * w + x;
        const idx = p * 4;
        if (buf[idx + 3] === 0) continue;
        const adj =
          buf[(p - 1) * 4 + 3] === 0 ||
          buf[(p + 1) * 4 + 3] === 0 ||
          buf[(p - w) * 4 + 3] === 0 ||
          buf[(p + w) * 4 + 3] === 0;
        if (!adj) continue;
        const r = buf[idx];
        const g = buf[idx + 1];
        const b = buf[idx + 2];
        const mag = Math.min(r, b) - g;
        if (mag > 42 && Math.abs(r - b) < 95) {
          buf[idx + 3] = 0;
        } else if (mag > 18 && Math.abs(r - b) < 85) {
          const cap = Math.min(255, g + 14);
          buf[idx] = Math.min(r, cap);
          buf[idx + 2] = Math.min(b, cap);
        }
      }
    }
  }

  // Tight bbox crop
  let minX = w;
  let minY = h;
  let maxX = 0;
  let maxY = 0;
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      if (buf[(y * w + x) * 4 + 3] > 0) {
        if (x < minX) minX = x;
        if (y < minY) minY = y;
        if (x > maxX) maxX = x;
        if (y > maxY) maxY = y;
      }
    }
  }

  const cropW = Math.max(8, maxX - minX + 1);
  const cropH = Math.max(8, maxY - minY + 1);
  const cropped = await sharp(buf, { raw: { width: w, height: h, channels: 4 } })
    .extract({ left: minX, top: minY, width: cropW, height: cropH })
    .png()
    .toBuffer();

  const inner = targetSize - 4;
  const resized = await sharp(cropped)
    .resize(inner, inner, {
      fit: 'contain',
      background: { r: 0, g: 0, b: 0, alpha: 0 },
      kernel: sharp.kernel.nearest,
    })
    .extend({
      top: 2,
      bottom: 2,
      left: 2,
      right: 2,
      background: { r: 0, g: 0, b: 0, alpha: 0 },
    })
    .raw()
    .toBuffer({ resolveWithObject: true });

  const outBuf = new Uint8Array(resized.data);
  for (let i = 0; i < outBuf.length; i += 4) {
    outBuf[i + 3] = outBuf[i + 3] >= 120 ? 255 : 0;
  }

  const outPath = path.join(outDir, `${vfxId}.png`);
  await sharp(outBuf, {
    raw: { width: resized.info.width, height: resized.info.height, channels: 4 },
  })
    .png({ compressionLevel: 9 })
    .toFile(outPath);

  console.log(`✓ Sprite ${vfxId} (${cropW}x${cropH} -> ${targetSize}x${targetSize}) -> ${path.relative(ROOT, outPath)}`);
}

async function main() {
  await fs.mkdir(OUT_ICONS_DIR, { recursive: true });
  await fs.mkdir(OUT_VFX_DIR, { recursive: true });
  await fs.mkdir(OUT_LOOT_DIR, { recursive: true });

  try {
    const sheets = await fs.readdir(RAW_ICONS_DIR);
    for (const file of sheets.sort()) {
      const ids = SHEET_MAP[file];
      if (!ids) continue;
      await processIconSheet(path.join(RAW_ICONS_DIR, file), ids);
    }
  } catch {
    // No icon sheets directory yet
  }

  try {
    const lootSheets = await fs.readdir(RAW_LOOT_DIR);
    for (const file of lootSheets.sort()) {
      const items = LOOT_SHEET_MAP[file];
      if (!items) continue;
      await processChromaQuadrantSheet(path.join(RAW_LOOT_DIR, file), items, OUT_LOOT_DIR);
    }
  } catch {
    // No loot sheets directory yet
  }

  for (const [sheetFile, items] of Object.entries(DARK_FLOOR_DROP_SHEETS)) {
    try {
      await processChromaQuadrantSheet(path.join(RAW_ICONS_DIR, sheetFile), items, OUT_LOOT_DIR);
    } catch {
      // Optional source sheet
    }
  }

  try {
    const vfxFiles = await fs.readdir(RAW_VFX_DIR);
    for (const file of vfxFiles.sort()) {
      if (!/\.(png|jpe?g|webp)$/i.test(file)) continue;
      const vfxId = path.basename(file, path.extname(file)).toLowerCase();
      await processVfxSprite(path.join(RAW_VFX_DIR, file), vfxId);
    }
  } catch {
    // No VFX directory yet
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
