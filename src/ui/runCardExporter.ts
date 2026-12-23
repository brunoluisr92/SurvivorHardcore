import { getKarmaTier } from '../data/graves';
import { getItemDef } from '../data/items';
import { ABYSSAL_SEALS } from '../data/seals';
import { UPGRADES } from '../data/upgrades';
import { getVocationDef } from '../data/vocations';
import type { HudSnapshot } from './hudSnapshot';
import { getItemIconUrl } from './spellIcons';

/** Strip control & Unicode bidi override characters before drawing user-supplied names onto Canvas2D */
export function sanitizeCardText(raw: string, maxLen = 40): string {
  return raw
    .replace(/[\u0000-\u001F\u007F-\u009F\u202A-\u202E\u2066-\u2069]/g, '')
    .trim()
    .slice(0, maxLen);
}

/** Format run duration cleanly as M:SS */
export function formatRunDuration(seconds: number): string {
  const safe = Math.max(0, Math.floor(Number.isFinite(seconds) ? seconds : 0));
  const m = Math.floor(safe / 60);
  const s = safe % 60;
  return `${m}:${s < 10 ? '0' : ''}${s}`;
}

function loadImageSafe(src: string, timeoutMs = 3000): Promise<HTMLImageElement | null> {
  return new Promise((resolve) => {
    let settled = false;
    const done = (img: HTMLImageElement | null) => {
      if (settled) return;
      settled = true;
      window.clearTimeout(timer);
      resolve(img);
    };
    const timer = window.setTimeout(() => done(null), timeoutMs);
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => done(img);
    img.onerror = () => done(null);
    img.src = src;
  });
}

function drawRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
): void {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.lineTo(x + w - r, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + r);
  ctx.lineTo(x + w, y + h - r);
  ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  ctx.lineTo(x + r, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - r);
  ctx.lineTo(x, y + r);
  ctx.quadraticCurveTo(x, y, x + r, y);
  ctx.closePath();
}

export interface RunChronicleCardInput {
  hud: HudSnapshot;
  heroName: string;
  killerSpriteId: string | null;
  consecrationKarma: number;
  graveId?: string;
}

export function buildRunChallengeUrl(input: RunChronicleCardInput): string {
  const origin =
    typeof window !== 'undefined' && window.location?.origin && window.location.origin !== 'null'
      ? window.location.origin
      : 'https://survivorhardcore.app';
  if (input.hud.gauntlet) {
    return `${origin}/?gauntlet=${encodeURIComponent(input.hud.gauntlet.dateKey)}`;
  }
  if (input.graveId) {
    return `${origin}/?avenge=${encodeURIComponent(input.graveId)}`;
  }
  return `${origin}/?floor=${Math.max(1, Math.min(4, input.hud.floorNumber))}`;
}

/**
 * Renders a 960x540 dark-parchment Gothic Death Certificate or Extraction Chronicle PNG
 * completely client-side via HTML5 Canvas2D (works offline & under strict CSP).
 */
export async function renderRunChronicleCanvas(
  input: RunChronicleCardInput,
): Promise<HTMLCanvasElement> {
  const { hud, heroName, killerSpriteId, consecrationKarma } = input;
  const safeHeroName = sanitizeCardText(heroName, 24) || 'Adventurer';
  const safeKillerName = sanitizeCardText(hud.killerName || 'the Catacombs', 36);
  const extracted = hud.phase === 'extracted';
  const W = 960;
  const H = 540;

  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('Canvas 2D context unavailable for Run Chronicle export');
  }

  // 1. Dark Gothic Parchment Background
  const bg = ctx.createRadialGradient(W * 0.5, H * 0.25, 40, W * 0.5, H * 0.5, W * 0.72);
  if (extracted) {
    bg.addColorStop(0, '#22211d');
    bg.addColorStop(0.55, '#14111a');
    bg.addColorStop(1, '#09070d');
  } else {
    bg.addColorStop(0, '#291216');
    bg.addColorStop(0.52, '#150d15');
    bg.addColorStop(1, '#08060a');
  }
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, W, H);

  // Subtle parchment grain lines
  ctx.strokeStyle = 'rgba(240, 199, 94, 0.04)';
  ctx.lineWidth = 1;
  for (let y = 24; y < H; y += 18) {
    ctx.beginPath();
    ctx.moveTo(22, y);
    ctx.lineTo(W - 22, y);
    ctx.stroke();
  }

  // 2. Double Baroque Gold & Crimson Frame
  const primaryAccent = extracted ? '#4ade80' : '#ef4444';
  const goldAccent = '#f0c75e';
  ctx.strokeStyle = goldAccent;
  ctx.lineWidth = 3;
  ctx.strokeRect(14, 14, W - 28, H - 28);
  ctx.strokeStyle = extracted ? 'rgba(74, 222, 128, 0.5)' : 'rgba(239, 68, 68, 0.55)';
  ctx.lineWidth = 1.5;
  ctx.strokeRect(22, 22, W - 44, H - 44);

  // Corner diamonds
  const corners = [
    [22, 22],
    [W - 22, 22],
    [22, H - 22],
    [W - 22, H - 22],
  ];
  ctx.fillStyle = goldAccent;
  for (const [cx, cy] of corners) {
    ctx.beginPath();
    ctx.moveTo(cx!, cy! - 7);
    ctx.lineTo(cx! + 7, cy!);
    ctx.lineTo(cx!, cy! + 7);
    ctx.lineTo(cx! - 7, cy!);
    ctx.closePath();
    ctx.fill();
  }

  // 3. Top Header Crest
  ctx.textAlign = 'center';
  ctx.fillStyle = extracted ? '#86efac' : '#fca5a5';
  ctx.font = '700 13px "Plus Jakarta Sans", system-ui, sans-serif';
  ctx.fillText(
    hud.gauntlet
      ? `✦ DAILY SUNKEN GAUNTLET (${hud.gauntlet.dateKey} • ${hud.gauntlet.seedCode}) • ${hud.gauntlet.score.toLocaleString()} PTS ✦`
      : extracted
        ? `✦ SURVIVOR HARDCORE • EXTRACTION CHRONICLE • FLOOR -${hud.floorNumber} ✦`
        : `✦ SURVIVOR HARDCORE • HARDCORE DEATH CERTIFICATE • FLOOR -${hud.floorNumber} ✦`,
    W * 0.5,
    54,
  );

  ctx.fillStyle = extracted ? '#fef08a' : '#ef4444';
  ctx.font = '700 36px "Cinzel", Georgia, serif';
  ctx.fillText(
    extracted ? `${safeHeroName.toUpperCase()} SURVIVED THE DEPTHS` : `HERE FELL ${safeHeroName.toUpperCase()}`,
    W * 0.5,
    98,
    W - 96,
  );

  const vocDef = getVocationDef(hud.vocationId);
  const vocTitle = hud.isPromoted ? `★ ${vocDef.promotedName}` : vocDef.name;
  const karmaTier = getKarmaTier(consecrationKarma);
  ctx.fillStyle = '#dcd5e6';
  ctx.font = '600 16px "Plus Jakarta Sans", system-ui, sans-serif';
  ctx.fillText(
    `Level ${hud.level} ${vocTitle} • Rank ${hud.expeditionRank}${hud.delveStreak > 0 ? ` • Delve ×${hud.delveStreak}` : ''}${karmaTier ? ` • ${karmaTier.title}` : ''}  |  ${hud.floorName}`,
    W * 0.5,
    126,
    W - 96,
  );

  // Decorative hairline
  const lineGrad = ctx.createLinearGradient(120, 0, W - 120, 0);
  lineGrad.addColorStop(0, 'rgba(240, 199, 94, 0)');
  lineGrad.addColorStop(0.5, 'rgba(240, 199, 94, 0.75)');
  lineGrad.addColorStop(1, 'rgba(240, 199, 94, 0)');
  ctx.strokeStyle = lineGrad;
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(120, 144);
  ctx.lineTo(W - 120, 144);
  ctx.stroke();

  // 4. Load Portraits + Equipped Relic Icons in Parallel
  const equipIds = Object.values(hud.equipment).filter((id): id is string => Boolean(id)).slice(0, 6);
  const heroPortraitSrc = `/assets/sprites/${hud.vocationId}.png`;
  const rightPortraitSrc = extracted
    ? '/assets/loot/loot_gold.png'
    : killerSpriteId
      ? `/assets/sprites/${killerSpriteId}.png`
      : '/assets/loot/corpse_bones.png';

  const [heroImg, rightImg, ...equipImgs] = await Promise.all([
    loadImageSafe(heroPortraitSrc),
    loadImageSafe(rightPortraitSrc),
    ...equipIds.map((id) => loadImageSafe(getItemIconUrl(id))),
  ]);

  // Left Portrait Medallion (Hero)
  drawRoundedRect(ctx, 48, 166, 132, 132, 8);
  ctx.fillStyle = 'rgba(16, 12, 22, 0.92)';
  ctx.fill();
  ctx.strokeStyle = goldAccent;
  ctx.lineWidth = 2;
  ctx.stroke();
  if (heroImg) {
    ctx.drawImage(heroImg, 60, 174, 108, 108);
  }
  ctx.fillStyle = '#fef08a';
  ctx.font = '700 11px "Plus Jakarta Sans", system-ui, sans-serif';
  ctx.fillText(`LV.${hud.level} ${hud.vocationId.toUpperCase()}`, 114, 290);

  // Right Portrait Medallion (Killer or Extracted Treasure)
  drawRoundedRect(ctx, W - 180, 166, 132, 132, 8);
  ctx.fillStyle = extracted ? 'rgba(20, 56, 36, 0.7)' : 'rgba(68, 14, 18, 0.8)';
  ctx.fill();
  ctx.strokeStyle = primaryAccent;
  ctx.lineWidth = 2;
  ctx.stroke();
  if (rightImg) {
    ctx.drawImage(rightImg, W - 168, 174, 108, 108);
  }
  ctx.fillStyle = extracted ? '#86efac' : '#fca5a5';
  ctx.font = '700 11px "Plus Jakarta Sans", system-ui, sans-serif';
  ctx.fillText(extracted ? 'VAULT BANKED' : 'FATAL BLOW', W - 114, 290);

  // Center Epitaph & 4-Stat Strip
  ctx.textAlign = 'center';
  if (!extracted) {
    ctx.fillStyle = '#fca5a5';
    ctx.font = '600 18px "Cinzel", Georgia, serif';
    ctx.fillText(`Slain by ${safeKillerName}`, W * 0.5, 194, 540);
    ctx.fillStyle = hud.gauntlet ? '#fef08a' : hud.protectedByAoL ? '#86efac' : '#cbd5e1';
    ctx.font = '500 13px "Plus Jakarta Sans", system-ui, sans-serif';
    const deathNote = hud.gauntlet
      ? 'Daily Sunken Gauntlet — Zero Vault Gear Risked • Ghost Trail Recorded'
      : hud.protectedByAoL
        ? `Amulet of Loss shattered — relics, pack & imbuements saved!${hud.preservationActive ? ' (Preservation: 3% XP)' : ''}`
        : `Unprotected Hardcore Death — relics & gold claimed by the depths.${hud.preservationActive ? ' (Preservation: 3% XP)' : ''}`;
    ctx.fillText(deathNote, W * 0.5, 218, 560);
  } else {
    ctx.fillStyle = '#86efac';
    ctx.font = '600 18px "Cinzel", Georgia, serif';
    ctx.fillText(
      hud.gauntlet
        ? 'Daily Sunken Gauntlet Cleared — Score & Haunted Ghost Recorded!'
        : 'All Relics, Supplies & Gold Banked Safely in Ashgate Depot',
      W * 0.5,
      194,
      560,
    );
    ctx.fillStyle = '#dcd5e6';
    ctx.font = '500 13px "Plus Jakarta Sans", system-ui, sans-serif';
    ctx.fillText(
      hud.bossDefeated
        ? `Floor -${hud.floorNumber} Raid Boss vanquished${hud.bossEmbersEarned > 0 ? ` • +${hud.bossEmbersEarned} Boss Ember${hud.bossEmbersEarned > 1 ? 's' : ''} forged` : ''}!`
        : `Extracted alive from Floor -${hud.floorNumber}.`,
      W * 0.5,
      218,
      560,
    );
  }

  // 4-Stat Boxes
  const goldProtected = Boolean(hud.gauntlet || extracted || hud.protectedByAoL);
  const stats = [
    { label: 'FLOOR REACHED', val: `-${hud.floorNumber}`, color: '#fef08a' },
    { label: 'MONSTERS SLAIN', val: `${hud.kills}`, color: '#ffffff' },
    {
      label: hud.gauntlet ? 'GAUNTLET GOLD' : goldProtected ? 'GOLD BANKED' : 'GOLD LOST',
      val: `${hud.gold} gp`,
      color: goldProtected ? '#4ade80' : '#f87171',
    },
    { label: 'TOTAL TIME', val: formatRunDuration(hud.elapsedSeconds || hud.floorTime), color: '#93c5fd' },
  ];
  const statW = 128;
  const statGap = 12;
  const startX = (W - (statW * 4 + statGap * 3)) * 0.5;
  stats.forEach((st, i) => {
    const sx = startX + i * (statW + statGap);
    drawRoundedRect(ctx, sx, 236, statW, 62, 6);
    ctx.fillStyle = 'rgba(14, 11, 20, 0.9)';
    ctx.fill();
    ctx.strokeStyle = 'rgba(200, 155, 60, 0.4)';
    ctx.lineWidth = 1;
    ctx.stroke();

    ctx.fillStyle = '#9c92aa';
    ctx.font = '700 10px "Plus Jakarta Sans", system-ui, sans-serif';
    ctx.fillText(st.label, sx + statW * 0.5, 256);

    ctx.fillStyle = st.color;
    ctx.font = '700 20px "Cinzel", Georgia, serif';
    ctx.fillText(st.val, sx + statW * 0.5, 284);
  });

  // 5. Bottom Left: Equipped Relics Row
  ctx.textAlign = 'left';
  ctx.fillStyle = '#f3d078';
  ctx.font = '700 11px "Plus Jakarta Sans", system-ui, sans-serif';
  ctx.fillText('EQUIPPED RELICS', 48, 332);

  equipIds.forEach((itemId, i) => {
    const ex = 48 + i * 56;
    const ey = 342;
    drawRoundedRect(ctx, ex, ey, 48, 48, 6);
    ctx.fillStyle = 'rgba(18, 14, 24, 0.94)';
    ctx.fill();
    const def = getItemDef(itemId);
    ctx.strokeStyle = def?.colorHex ?? '#655b75';
    ctx.lineWidth = 1.5;
    ctx.stroke();
    const img = equipImgs[i];
    if (img) {
      ctx.drawImage(img, ex + 6, ey + 6, 36, 36);
    }
  });

  // 5b. Active Temple Forge Imbuements (Right of Equipped Relics!)
  if (hud.activeImbuements.length > 0 && !hud.gauntlet) {
    ctx.fillStyle = '#fb923c';
    ctx.font = '700 11px "Plus Jakarta Sans", system-ui, sans-serif';
    ctx.fillText('FORGE IMBUEMENTS', 420, 332);
    let ix = 420;
    for (const im of hud.activeImbuements.slice(0, 3)) {
      const label = `${im.shortTag} ${im.roman}`;
      ctx.font = '700 11px "Plus Jakarta Sans", system-ui, sans-serif';
      const tw = ctx.measureText(label).width + 18;
      drawRoundedRect(ctx, ix, 348, tw, 28, 6);
      ctx.fillStyle = 'rgba(24, 14, 28, 0.92)';
      ctx.fill();
      ctx.strokeStyle = im.colorHex;
      ctx.lineWidth = 1.2;
      ctx.stroke();
      ctx.fillStyle = im.colorHex;
      ctx.fillText(label, ix + 9, 366);
      ix += tw + 8;
    }
  }

  // 6. Active Golden Keystones & Cracked Abyssal Seals
  const activeKeystones = Object.keys(hud.upgradeStacks)
    .filter((id) => (hud.upgradeStacks[id] ?? 0) > 0)
    .map((id) => UPGRADES.find((u) => u.id === id))
    .filter((u): u is NonNullable<typeof u> => Boolean(u?.isKeystone));

  ctx.fillStyle = '#facc15';
  ctx.font = '700 11px "Plus Jakarta Sans", system-ui, sans-serif';
  ctx.fillText('GOLDEN KEYSTONES', 48, 420);
  if (activeKeystones.length > 0) {
    let kx = 48;
    for (const ks of activeKeystones.slice(0, 3)) {
      const label = `✦ ${ks.name}`;
      ctx.font = '700 12px "Plus Jakarta Sans", system-ui, sans-serif';
      const tw = ctx.measureText(label).width + 20;
      drawRoundedRect(ctx, kx, 430, tw, 26, 13);
      ctx.fillStyle = 'rgba(250, 204, 21, 0.16)';
      ctx.fill();
      ctx.strokeStyle = '#facc15';
      ctx.lineWidth = 1.2;
      ctx.stroke();
      ctx.fillStyle = '#fef08a';
      ctx.fillText(label, kx + 10, 447);
      kx += tw + 8;
    }
  } else {
    ctx.fillStyle = '#8a809c';
    ctx.font = '500 12px "Plus Jakarta Sans", system-ui, sans-serif';
    ctx.fillText('None inscribed this expedition', 48, 446);
  }

  // Active Abyssal Seals
  ctx.fillStyle = '#fca5a5';
  ctx.font = '700 11px "Plus Jakarta Sans", system-ui, sans-serif';
  ctx.fillText('ABYSSAL SEALS', 48, 482);
  if (hud.activeSeals.length > 0) {
    let sx = 48;
    for (const sid of hud.activeSeals) {
      const seal = ABYSSAL_SEALS[sid];
      const label = `✦ ${seal.shortLabel}`;
      ctx.font = '700 11px "Plus Jakarta Sans", system-ui, sans-serif';
      const tw = ctx.measureText(label).width + 18;
      drawRoundedRect(ctx, sx, 490, tw, 24, 12);
      ctx.fillStyle = 'rgba(127, 29, 29, 0.85)';
      ctx.fill();
      ctx.strokeStyle = seal.accentColor;
      ctx.lineWidth = 1.2;
      ctx.stroke();
      ctx.fillStyle = '#fef08a';
      ctx.fillText(label, sx + 9, 506);
      sx += tw + 8;
    }
  } else {
    ctx.fillStyle = '#8a809c';
    ctx.font = '500 12px "Plus Jakarta Sans", system-ui, sans-serif';
    ctx.fillText('Standard Descent (0 Seals)', 48, 504);
  }

  // 7. Stamped Ashgate Wax Seal (Bottom-Right)
  const wx = W - 118;
  const wy = H - 106;
  ctx.save();
  ctx.beginPath();
  ctx.arc(wx, wy, 52, 0, Math.PI * 2);
  const sealGrad = ctx.createRadialGradient(wx - 12, wy - 12, 6, wx, wy, 52);
  if (extracted) {
    sealGrad.addColorStop(0, '#facc15');
    sealGrad.addColorStop(0.7, '#b45309');
    sealGrad.addColorStop(1, '#78350f');
  } else {
    sealGrad.addColorStop(0, '#ef4444');
    sealGrad.addColorStop(0.7, '#991b1b');
    sealGrad.addColorStop(1, '#450a0a');
  }
  ctx.fillStyle = sealGrad;
  ctx.fill();
  ctx.strokeStyle = '#fef08a';
  ctx.lineWidth = 2;
  ctx.stroke();

  ctx.beginPath();
  ctx.arc(wx, wy, 42, 0, Math.PI * 2);
  ctx.strokeStyle = 'rgba(254, 240, 138, 0.55)';
  ctx.lineWidth = 1;
  ctx.stroke();

  ctx.textAlign = 'center';
  ctx.fillStyle = '#fef08a';
  ctx.font = '700 10px "Cinzel", Georgia, serif';
  ctx.fillText('ASHGATE', wx, wy - 10);
  ctx.font = '700 13px "Cinzel", Georgia, serif';
  ctx.fillText(
    hud.gauntlet ? (hud.gauntlet.tier === 'none' ? 'GAUNTLET' : hud.gauntlet.tier.toUpperCase()) : extracted ? 'SURVIVED' : 'FALLEN',
    wx,
    wy + 8,
  );
  ctx.font = '700 9px "Plus Jakarta Sans", system-ui, sans-serif';
  ctx.fillText(hud.gauntlet ? `${hud.gauntlet.score} PTS` : `FLOOR -${hud.floorNumber}`, wx, wy + 24);
  ctx.restore();

  // Bottom Deep-Link Challenge & Viral Attribution Strip
  const challengeUrl = buildRunChallengeUrl(input);
  const displayUrl = challengeUrl.replace(/^https?:\/\//i, '');
  ctx.save();
  ctx.textAlign = 'left';
  ctx.fillStyle = '#a89982';
  ctx.font = '600 11px "Plus Jakarta Sans", system-ui, sans-serif';
  ctx.fillText(
    hud.gauntlet
      ? `RACE THIS SEED: ${displayUrl}`
      : extracted
        ? `PLAY FREE IN BROWSER: ${displayUrl}`
        : `AVENGE THIS GRAVE: ${displayUrl}`,
    44,
    H - 30,
    W - 220,
  );
  ctx.restore();

  return canvas;
}

function triggerCanvasBlobDownload(canvas: HTMLCanvasElement, input: RunChronicleCardInput): Promise<void> {
  return new Promise((resolve, reject) => {
    const slug = sanitizeCardText(input.heroName, 24).toLowerCase().replace(/[^a-z0-9]+/g, '-').slice(0, 20) || 'hero';
    const kind = input.hud.phase === 'extracted' ? 'chronicle' : 'death-certificate';
    const filename = `survivor-hardcore-${slug}-${kind}-f${input.hud.floorNumber}.png`;

    const finishWithHref = (href: string, revokeAfter: boolean) => {
      const link = document.createElement('a');
      link.download = filename;
      link.href = href;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      if (revokeAfter) {
        window.setTimeout(() => URL.revokeObjectURL(href), 1500);
      }
      resolve();
    };

    if (typeof canvas.toBlob === 'function') {
      canvas.toBlob((blob) => {
        if (blob) {
          finishWithHref(URL.createObjectURL(blob), true);
        } else {
          try {
            finishWithHref(canvas.toDataURL('image/png'), false);
          } catch (err) {
            reject(err);
          }
        }
      }, 'image/png');
    } else {
      try {
        finishWithHref(canvas.toDataURL('image/png'), false);
      } catch (err) {
        reject(err);
      }
    }
  });
}

export async function downloadRunChroniclePng(input: RunChronicleCardInput): Promise<void> {
  const canvas = await renderRunChronicleCanvas(input);
  await triggerCanvasBlobDownload(canvas, input);
}

export async function copyRunChroniclePng(
  input: RunChronicleCardInput,
): Promise<'copied' | 'downloaded'> {
  const canvas = await renderRunChronicleCanvas(input);
  if (typeof ClipboardItem !== 'undefined' && navigator.clipboard?.write) {
    const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/png'));
    if (blob) {
      try {
        await navigator.clipboard.write([new ClipboardItem({ 'image/png': blob })]);
        return 'copied';
      } catch {
        // Fallback to downloading the already-rendered canvas cleanly
      }
    }
  }
  await triggerCanvasBlobDownload(canvas, input);
  return 'downloaded';
}
