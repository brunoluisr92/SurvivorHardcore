#!/usr/bin/env node
/**
 * SurvivorHardcore AI Pixel-Art Sprite Processor
 *
 * Reads raw AI-generated sprites (JPG/PNG on solid #FF00FF magenta chroma-key)
 * from `raw-assets/`, performs:
 *   1. Border BFS flood-fill + interior pure-magenta hole cutout
 *   2. 1px edge fringe decontamination (kills JPEG pink halo cleanly)
 *   3. Tight alpha bounding-box crop + centered square pad
 *   4. Crisp nearest-neighbor downsample to target pixel grid
 *   5. Automatic registration in `public/assets/manifest.json`
 *
 * Usage: npm run process-sprites
 */
import fs from 'node:fs/promises';
import path from 'node:path';
import sharp from 'sharp';

const ROOT = process.cwd();
const RAW_DIR = path.join(ROOT, 'raw-assets');
const OUT_DIR = path.join(ROOT, 'public', 'assets', 'sprites');
const MANIFEST_PATH = path.join(ROOT, 'public', 'assets', 'manifest.json');

/** Target crisp pixel dimensions per sprite ID */
const TARGET_SIZES = {
  knight: 96,
  sorcerer: 96,
  paladin: 96,
  druid: 96,
  rat: 64,
  carrion_wyrm: 72,
  skeleton: 84,
  poison_spider: 64,
  minotaur_archer: 92,
  cyclops: 100,
  dread_eye: 96,
  giant_spider: 112,
  dragon: 128,
  cinderlord: 160,
};

function isBorderMagenta(r, g, b) {
  const minRB = Math.min(r, b);
  return minRB - g > 48 && Math.abs(r - b) < 88 && r > 110 && b > 110;
}

function isPureInteriorMagenta(r, g, b) {
  const minRB = Math.min(r, b);
  return minRB - g > 105 && Math.abs(r - b) < 55 && r > 175 && b > 175;
}

async function processSpriteFile(filePath, spriteId) {
  const targetSize = TARGET_SIZES[spriteId] ?? 96;

  const { data, info } = await sharp(filePath)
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

  const tryEnqueue = (x, y) => {
    if (x < 0 || y < 0 || x >= w || y >= h) return;
    const p = y * w + x;
    if (visited[p]) return;
    const idx = p * 4;
    if (isBorderMagenta(buf[idx], buf[idx + 1], buf[idx + 2])) {
      visited[p] = 1;
      queue[qTail++] = p;
    }
  };

  // 1. Seed BFS from all 4 edges
  for (let x = 0; x < w; x++) {
    tryEnqueue(x, 0);
    tryEnqueue(x, h - 1);
  }
  for (let y = 0; y < h; y++) {
    tryEnqueue(0, y);
    tryEnqueue(w - 1, y);
  }

  while (qHead < qTail) {
    const p = queue[qHead++];
    const idx = p * 4;
    buf[idx + 3] = 0; // Transparent
    const x = p % w;
    const y = (p - x) / w;
    tryEnqueue(x + 1, y);
    tryEnqueue(x - 1, y);
    tryEnqueue(x, y + 1);
    tryEnqueue(x, y - 1);
  }

  // 2. Interior enclosed magenta pockets (e.g., between legs / under wings / inside cape)
  for (let p = 0; p < w * h; p++) {
    const idx = p * 4;
    if (buf[idx + 3] === 0) continue;
    if (isPureInteriorMagenta(buf[idx], buf[idx + 1], buf[idx + 2])) {
      buf[idx + 3] = 0;
    }
  }

  // 3. 2-pass edge fringe decontamination (removes JPEG pink bleeding next to alpha=0)
  for (let pass = 0; pass < 2; pass++) {
    const toClear = [];
    for (let y = 1; y < h - 1; y++) {
      for (let x = 1; x < w - 1; x++) {
        const p = y * w + x;
        const idx = p * 4;
        if (buf[idx + 3] === 0) continue;

        const adjTransparent =
          buf[(p - 1) * 4 + 3] === 0 ||
          buf[(p + 1) * 4 + 3] === 0 ||
          buf[(p - w) * 4 + 3] === 0 ||
          buf[(p + w) * 4 + 3] === 0;

        if (!adjTransparent) continue;

        const r = buf[idx];
        const g = buf[idx + 1];
        const b = buf[idx + 2];
        const mag = Math.min(r, b) - g;

        if (mag > 42 && Math.abs(r - b) < 95) {
          toClear.push(idx);
        } else if (mag > 18 && Math.abs(r - b) < 85) {
          // Despill residual magenta tint toward clean dark pixel outline
          const cap = Math.min(255, g + 14);
          buf[idx] = Math.min(r, cap);
          buf[idx + 2] = Math.min(b, cap);
        }
      }
    }
    for (const idx of toClear) {
      buf[idx + 3] = 0;
    }
  }

  // 4. Tight alpha bounding-box crop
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

  if (maxX <= minX || maxY <= minY) {
    throw new Error(`Sprite ${spriteId} became completely transparent — check background color!`);
  }

  const cropW = maxX - minX + 1;
  const cropH = maxY - minY + 1;
  const outPath = path.join(OUT_DIR, `${spriteId}.png`);

  // Step A: Extract tightly cropped transparent sprite to an intermediate buffer
  const croppedBuf = await sharp(buf, { raw: { width: w, height: h, channels: 4 } })
    .extract({ left: minX, top: minY, width: cropW, height: cropH })
    .png()
    .toBuffer();

  // Step B: Fit entire uncropped sprite cleanly inside targetSize x targetSize (nearest-neighbor)
  const innerSize = targetSize - 4;
  const resized = await sharp(croppedBuf)
    .resize(innerSize, innerSize, {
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
    outBuf[i + 3] = outBuf[i + 3] >= 128 ? 255 : 0;
  }

  await sharp(outBuf, {
    raw: { width: resized.info.width, height: resized.info.height, channels: 4 },
  })
    .png({ compressionLevel: 9 })
    .toFile(outPath);

  console.log(`✓ Processed ${spriteId} (${cropW}x${cropH} -> ${targetSize}x${targetSize}) -> ${path.relative(ROOT, outPath)}`);
  return `/assets/sprites/${spriteId}.png`;
}

async function main() {
  await fs.mkdir(OUT_DIR, { recursive: true });
  let files;
  try {
    files = await fs.readdir(RAW_DIR);
  } catch {
    console.error(`No raw-assets/ directory found at ${RAW_DIR}`);
    process.exit(1);
  }

  const imageFiles = files.filter((f) => /\.(png|jpe?g|webp)$/i.test(f)).sort();
  if (imageFiles.length === 0) {
    console.log('No images found in raw-assets/.');
    return;
  }

  let manifest = { version: 1, tileSize: 32, sprites: {}, tiles: {} };
  try {
    manifest = JSON.parse(await fs.readFile(MANIFEST_PATH, 'utf8'));
  } catch {
    // Initialize fresh manifest
  }

  for (const file of imageFiles) {
    const spriteId = path.basename(file, path.extname(file)).toLowerCase();
    const webPath = await processSpriteFile(path.join(RAW_DIR, file), spriteId);
    manifest.sprites[spriteId] = webPath;
  }

  await fs.writeFile(MANIFEST_PATH, `${JSON.stringify(manifest, null, 2)}\n`, 'utf8');
  console.log(`✓ Updated ${path.relative(ROOT, MANIFEST_PATH)} with ${Object.keys(manifest.sprites).length} sprites.`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
