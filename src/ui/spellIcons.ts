/**
 * Hand-crafted crisp 24x24 pixel-art RPG icon baker for every Spell, Rune,
 * Potion, and Ring slot on the Action Bar. Rendered once and cached as PNG data URLs.
 */

const iconCache = new Map<string, string>();

function bakeIcon(draw: (ctx: CanvasRenderingContext2D) => void): string {
  if (typeof document === 'undefined') return '';
  const canvas = document.createElement('canvas');
  canvas.width = 24;
  canvas.height = 24;
  const ctx = canvas.getContext('2d')!;
  ctx.imageSmoothingEnabled = false;
  draw(ctx);
  return canvas.toDataURL('image/png');
}

function r(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, c: string) {
  ctx.fillStyle = c;
  ctx.fillRect(x, y, w, h);
}

function drawIconById(id: string, ctx: CanvasRenderingContext2D): void {
  // Subtle dark vignette backdrop
  r(ctx, 0, 0, 24, 24, '#14111a');

  switch (id) {
    // --- HEALS ---
    case 'heal_light':
    case 'heal_greater':
    case 'heal_full':
    case 'wound_mend': {
      const hi = id === 'heal_full' ? '#fef08a' : '#dcfce7';
      const mid = id === 'wound_mend' ? '#22c55e' : '#4ade80';
      const lo = '#15803d';
      r(ctx, 8, 3, 8, 18, '#0c0a0e');
      r(ctx, 3, 8, 18, 8, '#0c0a0e');
      r(ctx, 9, 4, 6, 16, mid);
      r(ctx, 4, 9, 16, 6, mid);
      r(ctx, 10, 5, 3, 13, hi);
      r(ctx, 5, 10, 13, 3, hi);
      r(ctx, 13, 14, 2, 5, lo);
      if (id === 'heal_full' || id === 'heal_greater') {
        r(ctx, 4, 4, 2, 2, '#fef08a');
        r(ctx, 18, 4, 2, 2, '#fef08a');
        r(ctx, 4, 18, 2, 2, '#fef08a');
        r(ctx, 18, 18, 2, 2, '#fef08a');
      }
      break;
    }

    case 'cure_poison':
      // Emerald antidote leaf + purifying drop
      r(ctx, 6, 5, 12, 14, '#0c0a0e');
      r(ctx, 8, 4, 8, 16, '#15803d');
      r(ctx, 7, 7, 10, 10, '#22c55e');
      r(ctx, 9, 7, 6, 6, '#86efac');
      r(ctx, 11, 5, 2, 14, '#dcfce7');
      r(ctx, 5, 11, 14, 2, '#dcfce7');
      break;

    case 'haste':
      // Winged cyan boot
      r(ctx, 4, 12, 15, 8, '#0c0a0e');
      r(ctx, 5, 13, 13, 6, '#38bdf8');
      r(ctx, 6, 14, 10, 2, '#e0f2fe');
      r(ctx, 5, 6, 6, 8, '#0284c7');
      // Wings
      r(ctx, 11, 4, 9, 3, '#e0f2fe');
      r(ctx, 13, 7, 7, 2, '#bae6fd');
      r(ctx, 15, 9, 4, 2, '#7dd3fc');
      break;

    case 'lantern_light':
      // Glowing golden lantern sun
      r(ctx, 7, 7, 10, 10, '#f59e0b');
      r(ctx, 9, 9, 6, 6, '#fef08a');
      r(ctx, 11, 2, 2, 4, '#facc15');
      r(ctx, 11, 18, 2, 4, '#facc15');
      r(ctx, 2, 11, 4, 2, '#facc15');
      r(ctx, 18, 11, 4, 2, '#facc15');
      r(ctx, 4, 4, 3, 3, '#fde047');
      r(ctx, 17, 4, 3, 3, '#fde047');
      r(ctx, 4, 17, 3, 3, '#fde047');
      r(ctx, 17, 17, 3, 3, '#fde047');
      break;

    // --- KNIGHT ---
    case 'whirlwind_cleave':
    case 'fierce_cleave': {
      const arc = id === 'fierce_cleave' ? '#f97316' : '#ef4444';
      const core = id === 'fierce_cleave' ? '#fef08a' : '#e2e8f0';
      // Circular steel whirl arc
      r(ctx, 4, 4, 16, 3, arc);
      r(ctx, 17, 6, 3, 12, arc);
      r(ctx, 4, 17, 16, 3, arc);
      r(ctx, 4, 6, 3, 11, arc);
      r(ctx, 6, 5, 12, 2, core);
      r(ctx, 17, 7, 2, 10, core);
      // Crossed sword hilt in center
      r(ctx, 9, 9, 6, 6, '#94a3b8');
      r(ctx, 11, 10, 2, 4, '#facc15');
      break;
    }

    case 'front_sweep':
      // Wide directional crescent blade arc
      r(ctx, 11, 3, 8, 3, '#f97316');
      r(ctx, 15, 5, 5, 14, '#f97316');
      r(ctx, 11, 18, 8, 3, '#f97316');
      r(ctx, 13, 4, 4, 16, '#fef08a');
      r(ctx, 4, 11, 9, 2, '#cbd5e1');
      r(ctx, 3, 9, 3, 6, '#c89b3c');
      break;

    case 'axe_throw':
      // Spinning golden-steel blade projectile
      r(ctx, 5, 5, 14, 14, '#0c0a0e');
      r(ctx, 11, 4, 3, 16, '#8b5a3c');
      r(ctx, 6, 5, 12, 6, '#cbd5e1');
      r(ctx, 7, 6, 10, 3, '#f8fafc');
      r(ctx, 15, 12, 5, 6, '#fbbf24');
      break;

    case 'blood_rage':
      // Glowing crimson berserker skull/axe rage
      r(ctx, 4, 4, 16, 16, '#450a0a');
      r(ctx, 6, 5, 12, 12, '#dc2626');
      r(ctx, 8, 7, 8, 8, '#f87171');
      r(ctx, 8, 10, 3, 3, '#fef08a');
      r(ctx, 13, 10, 3, 3, '#fef08a');
      r(ctx, 9, 15, 6, 3, '#0c0a0e');
      break;

    case 'iron_guard':
      // Heavy forged tower shield
      r(ctx, 5, 3, 14, 15, '#0c0a0e');
      r(ctx, 6, 4, 12, 13, '#64748b');
      r(ctx, 7, 5, 10, 10, '#cbd5e1');
      r(ctx, 8, 16, 8, 4, '#64748b');
      r(ctx, 10, 19, 4, 2, '#94a3b8');
      r(ctx, 11, 6, 2, 11, '#c89b3c');
      r(ctx, 8, 9, 8, 2, '#c89b3c');
      break;

    case 'execution_strike':
      // Massive downward crimson greatsword slam
      r(ctx, 10, 2, 4, 15, '#e2e8f0');
      r(ctx, 11, 2, 2, 14, '#ffffff');
      r(ctx, 6, 15, 12, 3, '#facc15');
      r(ctx, 10, 18, 4, 4, '#7c2d12');
      r(ctx, 4, 4, 4, 10, '#dc2626');
      r(ctx, 16, 4, 4, 10, '#dc2626');
      break;

    // --- SORCERER ---
    case 'flame_strike':
    case 'fire_wave':
    case 'inferno_nova': {
      // Crisp layered pixel flame
      r(ctx, 6, 12, 12, 9, '#9a3412');
      r(ctx, 5, 10, 14, 9, '#ea580c');
      r(ctx, 8, 5, 8, 12, '#f97316');
      r(ctx, 10, 2, 4, 6, '#f97316');
      r(ctx, 9, 9, 6, 9, '#facc15');
      r(ctx, 11, 12, 3, 5, '#fef9c3');
      if (id === 'inferno_nova') {
        r(ctx, 2, 4, 3, 3, '#fde047');
        r(ctx, 19, 5, 3, 3, '#fde047');
        r(ctx, 3, 18, 3, 3, '#fb923c');
      }
      break;
    }

    case 'shock_strike':
    case 'lightning_beam':
    case 'storm_wave':
    case 'sky_tempest': {
      // Jagged high-voltage lightning bolt
      r(ctx, 11, 2, 7, 4, '#9b5de5');
      r(ctx, 8, 6, 8, 4, '#a855f7');
      r(ctx, 5, 10, 12, 4, '#c084fc');
      r(ctx, 10, 14, 7, 4, '#a855f7');
      r(ctx, 7, 18, 6, 4, '#9b5de5');
      // Bright inner core
      r(ctx, 12, 3, 3, 4, '#f3e8ff');
      r(ctx, 9, 7, 4, 4, '#ffffff');
      r(ctx, 10, 11, 4, 4, '#ffffff');
      r(ctx, 9, 15, 3, 5, '#f3e8ff');
      if (id === 'sky_tempest' || id === 'storm_wave') {
        r(ctx, 2, 4, 3, 3, '#e9d5ff');
        r(ctx, 19, 16, 3, 3, '#e9d5ff');
      }
      break;
    }

    case 'arcane_shield':
      // Shimmering sapphire arcane barrier orb
      r(ctx, 4, 4, 16, 16, '#1e3a8a');
      r(ctx, 6, 5, 12, 14, '#2563eb');
      r(ctx, 7, 6, 10, 12, '#3b82f6');
      r(ctx, 8, 7, 5, 5, '#bae6fd');
      r(ctx, 9, 8, 2, 2, '#ffffff');
      break;

    // --- POTIONS, RUNES & RING ---
    case 'use_hp_potion':
      r(ctx, 9, 3, 6, 4, '#cbd5e1');
      r(ctx, 10, 2, 4, 2, '#92400e');
      r(ctx, 6, 7, 12, 14, '#0c0a0e');
      r(ctx, 7, 8, 10, 12, '#b91c1c');
      r(ctx, 8, 9, 8, 9, '#ef4444');
      r(ctx, 9, 10, 2, 5, '#fecaca');
      break;

    case 'use_mp_potion':
      r(ctx, 9, 3, 6, 4, '#cbd5e1');
      r(ctx, 10, 2, 4, 2, '#92400e');
      r(ctx, 6, 7, 12, 14, '#0c0a0e');
      r(ctx, 7, 8, 10, 12, '#1d4ed8');
      r(ctx, 8, 9, 8, 9, '#3b82f6');
      r(ctx, 9, 10, 2, 5, '#bfdbfe');
      break;

    case 'rune_death':
      // Dark stone rune tablet with glowing violet skull
      r(ctx, 4, 3, 16, 18, '#334155');
      r(ctx, 5, 4, 14, 16, '#1e1b2e');
      r(ctx, 8, 6, 8, 8, '#d8b4fe');
      r(ctx, 9, 9, 2, 2, '#3b0764');
      r(ctx, 13, 9, 2, 2, '#3b0764');
      r(ctx, 9, 14, 6, 3, '#a855f7');
      break;

    case 'rune_fireball':
      // Carved stone rune tablet with orange flame sigil
      r(ctx, 4, 3, 16, 18, '#475569');
      r(ctx, 5, 4, 14, 16, '#2b1b14');
      r(ctx, 7, 7, 10, 10, '#f97316');
      r(ctx, 9, 9, 6, 6, '#fef08a');
      break;

    case 'rune_barrier':
      // Carved stone rune tablet with icy blue arcane wall bars
      r(ctx, 4, 3, 16, 18, '#475569');
      r(ctx, 5, 4, 14, 16, '#0f2537');
      r(ctx, 7, 6, 3, 12, '#38bdf8');
      r(ctx, 11, 6, 3, 12, '#7dd3fc');
      r(ctx, 15, 6, 2, 12, '#38bdf8');
      break;

    case 'quick_swap_ring':
      // Golden jeweled ring
      r(ctx, 6, 7, 12, 12, '#c89b3c');
      r(ctx, 8, 9, 8, 8, '#14111a');
      r(ctx, 9, 4, 6, 5, '#38bdf8');
      r(ctx, 10, 5, 3, 2, '#e0f2fe');
      break;

    default:
      r(ctx, 6, 6, 12, 12, '#c89b3c');
      break;
  }
}

export function getActionIconUrl(actionId: string): string {
  const cached = iconCache.get(actionId);
  if (cached !== undefined) return cached;
  const url = bakeIcon((ctx) => drawIconById(actionId, ctx));
  iconCache.set(actionId, url);
  return url;
}
