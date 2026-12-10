import * as THREE from 'three';
import type { PatternKind } from '../catalog/materials';
import { mulberry32 } from '../botany/rng';

// Procedural, locally generated textures — no downloaded image assets.

const cache = new Map<string, THREE.CanvasTexture>();

function canvas(size = 512) {
  const c = document.createElement('canvas');
  c.width = c.height = size;
  return [c, c.getContext('2d')!] as const;
}

/** Soft value-noise blotches by upscaling a tiny random canvas. */
function blotches(ctx: CanvasRenderingContext2D, size: number, cells: number, color: string, alpha: number, seed: number) {
  const r = mulberry32(seed);
  const [sc, sctx] = canvas(cells);
  const img = sctx.createImageData(cells, cells);
  for (let i = 0; i < cells * cells; i++) {
    img.data[i * 4 + 3] = Math.floor(r() * 255 * alpha);
  }
  sctx.putImageData(img, 0, 0);
  sctx.globalCompositeOperation = 'source-in';
  sctx.fillStyle = color;
  sctx.fillRect(0, 0, cells, cells);
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(sc, 0, 0, size, size);
}

function speckle(ctx: CanvasRenderingContext2D, size: number, n: number, color: string, maxR: number, seed: number, alpha = 0.5) {
  const r = mulberry32(seed);
  ctx.fillStyle = color;
  for (let i = 0; i < n; i++) {
    ctx.globalAlpha = r() * alpha;
    ctx.beginPath();
    ctx.arc(r() * size, r() * size, r() * maxR + 0.3, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;
}

function fibres(ctx: CanvasRenderingContext2D, size: number, n: number, color: string, len: number, seed: number, alpha = 0.35, width = 0.8) {
  const r = mulberry32(seed);
  ctx.strokeStyle = color;
  ctx.lineWidth = width;
  for (let i = 0; i < n; i++) {
    ctx.globalAlpha = r() * alpha;
    const x = r() * size,
      y = r() * size,
      a = r() * Math.PI * 2,
      l = len * (0.3 + r());
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.quadraticCurveTo(x + Math.cos(a + 0.4) * l * 0.5, y + Math.sin(a + 0.4) * l * 0.5, x + Math.cos(a) * l, y + Math.sin(a) * l);
    ctx.stroke();
  }
  ctx.globalAlpha = 1;
}

function flower5(ctx: CanvasRenderingContext2D, x: number, y: number, R: number, petal: string, eye: string, rot: number) {
  ctx.fillStyle = petal;
  for (let k = 0; k < 5; k++) {
    const a = rot + (k / 5) * Math.PI * 2;
    ctx.beginPath();
    ctx.ellipse(x + Math.cos(a) * R * 0.55, y + Math.sin(a) * R * 0.55, R * 0.5, R * 0.32, a, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.fillStyle = eye;
  ctx.beginPath();
  ctx.arc(x, y, R * 0.25, 0, Math.PI * 2);
  ctx.fill();
}

function sunflowerMotif(ctx: CanvasRenderingContext2D, x: number, y: number, R: number, gold: string, rot: number) {
  ctx.fillStyle = gold;
  for (let k = 0; k < 14; k++) {
    const a = rot + (k / 14) * Math.PI * 2;
    ctx.beginPath();
    ctx.ellipse(x + Math.cos(a) * R * 0.62, y + Math.sin(a) * R * 0.62, R * 0.4, R * 0.13, a, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.fillStyle = '#5a3a1a';
  ctx.beginPath();
  ctx.arc(x, y, R * 0.36, 0, Math.PI * 2);
  ctx.fill();
}

/** Paper "formation": the faint cloudy unevenness of real paper, at two scales, warm and cool. */
function formation(ctx: CanvasRenderingContext2D, size: number, seed: number, strength = 1) {
  blotches(ctx, size, 10, '#5a4630', 0.07 * strength, seed);
  blotches(ctx, size, 28, '#ffffff', 0.12 * strength, seed + 1);
  blotches(ctx, size, 64, '#3a3020', 0.05 * strength, seed + 2);
}

export type SurfaceKind = 'paper' | 'kraft' | 'crinkle' | 'fabric' | 'film';

/** Which relief a wrap pattern gets: fibrous paper, creased tissue, woven cloth or clear film. */
export function surfaceKind(pattern: PatternKind): SurfaceKind {
  switch (pattern) {
    case 'kraft':
    case 'newspaper':
    case 'parchment':
      return 'kraft';
    case 'tissue':
    case 'mulberry':
      return 'crinkle';
    case 'linen':
    case 'velvet':
    case 'lace':
    case 'gingham':
      return 'fabric';
    case 'clear':
      return 'film';
    default:
      return 'paper';
  }
}

const normalCache = new Map<SurfaceKind, THREE.CanvasTexture>();
/**
 * Tangent-space normal map for wrapping materials, built from a procedural height field
 * (long soft creases, pressed fibres, fine grain) with a wrap-around Sobel filter so it tiles.
 */
export function surfaceNormal(kind: SurfaceKind): THREE.CanvasTexture {
  const hit = normalCache.get(kind);
  if (hit) return hit;
  const S = 512;
  const [c, ctx] = canvas(S);
  const r = mulberry32(kind.length * 7919 + 3);
  ctx.fillStyle = 'rgb(128,128,128)';
  ctx.fillRect(0, 0, S, S);
  // creases: soft ridges and valleys across the sheet, drawn 3×3 so the tile wraps seamlessly
  const crease = (x: number, y: number, a: number, len: number, w: number, up: boolean, alpha: number) => {
    const dx = Math.cos(a),
      dy = Math.sin(a),
      nx = -dy,
      ny = dx;
    for (let ox = -S; ox <= S; ox += S)
      for (let oy = -S; oy <= S; oy += S) {
        const cx = x + ox,
          cy = y + oy;
        const g = ctx.createLinearGradient(cx - nx * w, cy - ny * w, cx + nx * w, cy + ny * w);
        const v = up ? 255 : 0;
        g.addColorStop(0, `rgba(${v},${v},${v},0)`);
        g.addColorStop(0.5, `rgba(${v},${v},${v},${alpha})`);
        g.addColorStop(1, `rgba(${v},${v},${v},0)`);
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.moveTo(cx - dx * len - nx * w, cy - dy * len - ny * w);
        ctx.lineTo(cx + dx * len - nx * w, cy + dy * len - ny * w);
        ctx.lineTo(cx + dx * len + nx * w, cy + dy * len + ny * w);
        ctx.lineTo(cx - dx * len + nx * w, cy - dy * len + ny * w);
        ctx.fill();
      }
  };
  const nCrease = kind === 'crinkle' ? 70 : kind === 'film' ? 40 : kind === 'kraft' ? 22 : kind === 'paper' ? 18 : 0;
  for (let i = 0; i < nCrease; i++) {
    const sharp = kind === 'crinkle' || kind === 'film';
    crease(r() * S, r() * S, r() * Math.PI, S * (0.15 + r() * (sharp ? 0.3 : 0.6)), sharp ? 3 + r() * 6 : 14 + r() * 40, r() > 0.5, sharp ? 0.35 + r() * 0.3 : 0.18 + r() * 0.2);
  }
  if (kind === 'fabric') {
    // plain weave: alternating warp and weft bumps
    const st = 6;
    for (let y = 0; y < S; y += st)
      for (let x = 0; x < S; x += st) {
        const odd = ((x + y) / st) % 2 === 0;
        ctx.fillStyle = odd ? 'rgba(255,255,255,0.35)' : 'rgba(0,0,0,0.3)';
        ctx.fillRect(x + (odd ? 1 : 0), y + (odd ? 0 : 1), odd ? st - 2 : st, odd ? st : st - 2);
      }
  } else if (kind !== 'film') {
    // pressed fibres and grain
    fibres(ctx, S, kind === 'kraft' ? 2600 : 1500, '#ffffff', kind === 'crinkle' ? 26 : 12, 61, 0.22, 0.9);
    fibres(ctx, S, 900, '#000000', 9, 67, 0.14, 0.8);
    blotches(ctx, S, 128, '#000', kind === 'kraft' ? 0.22 : 0.12, 71);
  }
  const src = ctx.getImageData(0, 0, S, S).data;
  const h = new Float32Array(S * S);
  for (let i = 0; i < S * S; i++) h[i] = src[i * 4] / 255;
  const out = ctx.createImageData(S, S);
  const k = kind === 'film' ? 2.2 : kind === 'fabric' ? 3 : 4.5;
  const at = (x: number, y: number) => h[((y + S) % S) * S + ((x + S) % S)];
  for (let y = 0; y < S; y++)
    for (let x = 0; x < S; x++) {
      const dx = (at(x + 1, y - 1) + 2 * at(x + 1, y) + at(x + 1, y + 1) - at(x - 1, y - 1) - 2 * at(x - 1, y) - at(x - 1, y + 1)) * k;
      const dy = (at(x - 1, y + 1) + 2 * at(x, y + 1) + at(x + 1, y + 1) - at(x - 1, y - 1) - 2 * at(x, y - 1) - at(x + 1, y - 1)) * k;
      const inv = 1 / Math.sqrt(dx * dx + dy * dy + 1);
      const o = (y * S + x) * 4;
      out.data[o] = (-dx * inv * 0.5 + 0.5) * 255;
      out.data[o + 1] = (dy * inv * 0.5 + 0.5) * 255;
      out.data[o + 2] = (inv * 0.5 + 0.5) * 255;
      out.data[o + 3] = 255;
    }
  ctx.putImageData(out, 0, 0);
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.anisotropy = 4;
  normalCache.set(kind, t);
  return t;
}

/** Paper/fabric texture. Colour texture is in sRGB. `alpha` true → texture carries cut-outs (lace). */
export function wrapTexture(pattern: PatternKind, base: string, accent: string): THREE.CanvasTexture {
  const key = `${pattern}|${base}|${accent}`;
  const hit = cache.get(key);
  if (hit) return hit;
  const S = 512;
  const [c, ctx] = canvas(S);
  const r = mulberry32(pattern.length * 977 + base.charCodeAt(2));
  const transparentBase = pattern === 'lace' || pattern === 'clear';
  if (!transparentBase) {
    ctx.fillStyle = base;
    ctx.fillRect(0, 0, S, S);
  }
  switch (pattern) {
    case 'kraft':
      blotches(ctx, S, 24, '#000', 0.12, 3);
      fibres(ctx, S, 900, accent, 18, 5, 0.25, 0.7);
      speckle(ctx, S, 500, '#3a2a1a', 1.2, 7, 0.4);
      break;
    case 'plain':
      // matte florist paper: cloudy formation, fine pale fibres and the odd inclusion
      formation(ctx, S, 11);
      fibres(ctx, S, 1400, '#ffffff', 10, 12, 0.3, 0.7);
      fibres(ctx, S, 500, '#6a5638', 8, 14, 0.08, 0.6);
      speckle(ctx, S, 160, '#5a4a36', 0.6, 2, 0.12);
      break;
    case 'velvet':
      blotches(ctx, S, 16, '#000', 0.1, 11);
      speckle(ctx, S, 300, '#000', 0.7, 2, 0.06);
      break;
    case 'frosted':
    case 'pearl':
      formation(ctx, S, 13, 0.6);
      blotches(ctx, S, 12, '#fff', 0.35, 13);
      fibres(ctx, S, 700, '#ffffff', 14, 15, 0.25, 0.8);
      if (pattern === 'pearl') {
        const g = ctx.createLinearGradient(0, 0, S, S);
        g.addColorStop(0, 'rgba(255,220,240,0.25)');
        g.addColorStop(0.5, 'rgba(220,240,255,0.25)');
        g.addColorStop(1, 'rgba(255,245,220,0.25)');
        ctx.fillStyle = g;
        ctx.fillRect(0, 0, S, S);
      }
      break;
    case 'tissue':
      blotches(ctx, S, 20, '#fff', 0.25, 17);
      ctx.lineWidth = 1;
      for (let i = 0; i < 140; i++) {
        ctx.strokeStyle = r() > 0.5 ? 'rgba(255,255,255,0.35)' : 'rgba(0,0,0,0.06)';
        ctx.beginPath();
        let x = r() * S,
          y = r() * S;
        ctx.moveTo(x, y);
        for (let k = 0; k < 5; k++) {
          x += (r() - 0.5) * 80;
          y += (r() - 0.5) * 80;
          ctx.lineTo(x, y);
        }
        ctx.stroke();
      }
      break;
    case 'lace': {
      // opaque threads, transparent holes
      ctx.strokeStyle = base;
      ctx.fillStyle = base;
      ctx.lineWidth = 3;
      const step = 64;
      for (let y = 0; y <= S; y += step)
        for (let x = 0; x <= S; x += step) {
          const ox = (y / step) % 2 ? step / 2 : 0;
          ctx.beginPath();
          ctx.arc(x + ox, y, 18, 0, Math.PI * 2);
          ctx.stroke();
          for (let k = 0; k < 6; k++) {
            const a = (k / 6) * Math.PI * 2;
            ctx.beginPath();
            ctx.ellipse(x + ox + Math.cos(a) * 11, y + Math.sin(a) * 11, 6, 3.5, a, 0, Math.PI * 2);
            ctx.fill();
          }
          ctx.beginPath();
          ctx.moveTo(x + ox + 18, y);
          ctx.lineTo(x + ox + step / 2 - 6, y + step / 2);
          ctx.stroke();
        }
      ctx.lineWidth = 1;
      for (let i = 0; i < S; i += 8) {
        ctx.globalAlpha = 0.5;
        ctx.beginPath();
        ctx.moveTo(i, 0);
        ctx.lineTo(i + S / 2, S);
        ctx.moveTo(i, 0);
        ctx.lineTo(i - S / 2, S);
        ctx.stroke();
      }
      ctx.globalAlpha = 1;
      break;
    }
    case 'newspaper': {
      blotches(ctx, S, 16, '#8a7a5a', 0.12, 19);
      ctx.fillStyle = accent;
      const cols = 4,
        gw = S / cols;
      for (let col = 0; col < cols; col++) {
        let y = 16 + (col % 2) * 30;
        while (y < S - 10) {
          if (r() < 0.08) {
            ctx.globalAlpha = 0.85;
            ctx.fillRect(col * gw + 10, y, gw - 20, 10);
            y += 22;
            continue;
          }
          ctx.globalAlpha = 0.45 + r() * 0.2;
          let x = col * gw + 10;
          while (x < col * gw + gw - 12) {
            const w = 4 + r() * 18;
            ctx.fillRect(x, y, Math.min(w, col * gw + gw - 12 - x), 2.6);
            x += w + 3;
          }
          y += 7;
        }
      }
      ctx.globalAlpha = 1;
      break;
    }
    case 'parchment':
      blotches(ctx, S, 10, accent, 0.35, 23);
      blotches(ctx, S, 40, '#000', 0.06, 29);
      fibres(ctx, S, 200, accent, 30, 31, 0.15);
      break;
    case 'linen':
      for (let i = 0; i < S; i += 3) {
        ctx.fillStyle = `rgba(0,0,0,${0.03 + r() * 0.05})`;
        ctx.fillRect(0, i, S, 1);
        ctx.fillStyle = `rgba(255,255,255,${0.03 + r() * 0.05})`;
        ctx.fillRect(i, 0, 1, S);
      }
      fibres(ctx, S, 120, accent, 20, 37, 0.25);
      break;
    case 'floral':
      for (let i = 0; i < 46; i++) {
        const x = r() * S,
          y = r() * S;
        flower5(ctx, x, y, 9 + r() * 7, accent, '#e8c46a', r() * 6);
        ctx.strokeStyle = '#7a9a6a';
        ctx.lineWidth = 1.4;
        ctx.beginPath();
        ctx.moveTo(x, y + 8);
        ctx.quadraticCurveTo(x + 8, y + 20, x + 4, y + 30);
        ctx.stroke();
      }
      break;
    case 'sunflowers':
      for (let i = 0; i < 26; i++) sunflowerMotif(ctx, r() * S, r() * S, 14 + r() * 10, accent, r() * 6);
      break;
    case 'polka': {
      ctx.fillStyle = accent;
      const st = 42;
      for (let y = 0; y < S + st; y += st)
        for (let x = 0; x < S + st; x += st) {
          ctx.beginPath();
          ctx.arc(x + ((y / st) % 2 ? st / 2 : 0), y, 7, 0, Math.PI * 2);
          ctx.fill();
        }
      break;
    }
    case 'gingham': {
      ctx.fillStyle = accent;
      const st = 32;
      ctx.globalAlpha = 0.45;
      for (let i = 0; i < S; i += st * 2) {
        ctx.fillRect(i, 0, st, S);
        ctx.fillRect(0, i, S, st);
      }
      ctx.globalAlpha = 1;
      break;
    }
    case 'stripe':
      ctx.fillStyle = accent;
      for (let i = 0; i < S; i += 14) ctx.fillRect(i, 0, 1.4, S);
      break;
    case 'starmap': {
      blotches(ctx, S, 8, '#2a3a6a', 0.4, 41);
      ctx.strokeStyle = accent;
      ctx.globalAlpha = 0.25;
      ctx.lineWidth = 0.8;
      for (let k = 1; k < 6; k++) {
        ctx.beginPath();
        ctx.arc(S / 2, S / 2, k * 52, 0, Math.PI * 2);
        ctx.stroke();
      }
      for (let k = 0; k < 12; k++) {
        const a = (k / 12) * Math.PI * 2;
        ctx.beginPath();
        ctx.moveTo(S / 2, S / 2);
        ctx.lineTo(S / 2 + Math.cos(a) * S, S / 2 + Math.sin(a) * S);
        ctx.stroke();
      }
      ctx.globalAlpha = 1;
      speckle(ctx, S, 380, accent, 1.6, 43, 0.9);
      ctx.globalAlpha = 0.6;
      ctx.lineWidth = 1;
      for (let g = 0; g < 7; g++) {
        let x = r() * S,
          y = r() * S;
        ctx.beginPath();
        ctx.moveTo(x, y);
        for (let k = 0; k < 4; k++) {
          x += (r() - 0.5) * 90;
          y += (r() - 0.5) * 90;
          ctx.lineTo(x, y);
          ctx.fillRect(x - 1.5, y - 1.5, 3, 3);
        }
        ctx.stroke();
      }
      ctx.globalAlpha = 1;
      break;
    }
    case 'watercolour':
      for (let i = 0; i < 14; i++) {
        const x = r() * S,
          y = r() * S,
          R = 30 + r() * 70;
        const g = ctx.createRadialGradient(x, y, R * 0.2, x, y, R);
        g.addColorStop(0, accent + '55');
        g.addColorStop(0.8, accent + '22');
        g.addColorStop(1, accent + '00');
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.arc(x, y, R, 0, Math.PI * 2);
        ctx.fill();
      }
      break;
    case 'mulberry':
      blotches(ctx, S, 14, '#fff', 0.2, 47);
      fibres(ctx, S, 400, accent, 60, 53, 0.4, 1.1);
      break;
    case 'clear':
      ctx.fillStyle = 'rgba(255,255,255,0.08)';
      ctx.fillRect(0, 0, S, S);
      for (let i = 0; i < 18; i++) {
        ctx.fillStyle = `rgba(255,255,255,${0.15 + r() * 0.3})`;
        ctx.fillRect(r() * S, 0, 2 + r() * 6, S);
      }
      break;
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.anisotropy = 4;
  cache.set(key, t);
  return t;
}

/** Text texture (wrap message, tags, cards). */
export function textTexture(text: string, opts: { w?: number; h?: number; font?: string; color?: string; bg?: string; size?: number } = {}): THREE.CanvasTexture {
  const W = opts.w ?? 512,
    H = opts.h ?? 128;
  const c = document.createElement('canvas');
  c.width = W;
  c.height = H;
  const ctx = c.getContext('2d')!;
  if (opts.bg) {
    ctx.fillStyle = opts.bg;
    ctx.fillRect(0, 0, W, H);
  }
  ctx.fillStyle = opts.color ?? '#2a2a3a';
  ctx.font = `${opts.size ?? 54}px ${opts.font ?? "'Mrs Saint Delafield', cursive"}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(text, W / 2, H / 2, W - 20);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}
