// Builds the sky's layers for a given view: the background gradient (opaque) and the star layer
// (Milky Way, stars, faint figures, standing names). The per-frame work lives in SkyCanvas.
import { DEG, extinction, project, unproject, type View } from './astro';
import { milkyWay, lastWarmth } from './milkyway';

export type SkyTheme = 'midnight' | 'daylight' | 'dusk';
type RGB = readonly [number, number, number];

export interface ThemeStyle {
  /** Altitude (degrees) -> colour stops, low to high. */
  sky: readonly (readonly [number, RGB])[];
  /** 'light' = photographic starlight; 'ink' = printed atlas dots. */
  mode: 'light' | 'ink';
  ink: RGB;
  /** Faintest magnitude drawn. */
  limit: number;
  /** Milky Way: 'glow' (photographic), 'stipple' (atlas), or none. */
  mw: 'glow' | 'stipple' | 'none';
  synth: boolean;
  twinkle: boolean;
  line: RGB;
  lineA: number;
  lineHiA: number;
  lineW: number;
  label: RGB;
  labelA: number;
  labelHiA: number;
  grain: number;
  grainInk: RGB;
}

const hex = (h: string): RGB => [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)];

export const STYLES: Record<SkyTheme, ThemeStyle> = {
  // Navy night, sand starlight, a tangerine ember low on the horizon.
  midnight: {
    sky: [
      [0, hex('#4a3328')],
      [6, hex('#2e2a3c')],
      [17, hex('#1c2a48')],
      [40, hex('#111d36')],
      [78, hex('#0a1222')],
    ],
    mode: 'light',
    ink: hex('#f5ead6'),
    limit: 5.6,
    mw: 'glow',
    synth: true,
    twinkle: true,
    line: hex('#e2d2b4'),
    lineA: 0.12,
    lineHiA: 0.46,
    lineW: 0.7,
    label: hex('#e6d8bc'),
    labelA: 0.34,
    labelHiA: 0.82,
    grain: 0.045,
    grainInk: [255, 255, 255],
  },
  // The same palette by day: sand paper printed with navy ink.
  daylight: {
    sky: [
      [0, hex('#f5d6b4')],
      [15, hex('#f2e9d8')],
      [40, hex('#ebe2d1')],
      [76, hex('#e2d8c6')],
    ],
    mode: 'ink',
    ink: hex('#1f2c4a'),
    limit: 5.0,
    mw: 'stipple',
    synth: false,
    twinkle: false,
    line: hex('#1f2c4a'),
    lineA: 0.2,
    lineHiA: 0.62,
    lineW: 0.6,
    label: hex('#1f2c4a'),
    labelA: 0.46,
    labelHiA: 0.9,
    grain: 0.05,
    grainInk: hex('#1f2c4a'),
  },
  // Charcoal overhead, dusty purple where the sun went down, gold-white stars.
  dusk: {
    sky: [
      [0, hex('#6a5779')],
      [8, hex('#4c405a')],
      [20, hex('#3b3245')],
      [44, hex('#24202a')],
      [80, hex('#18161b')],
    ],
    mode: 'light',
    ink: hex('#f3e6cf'),
    limit: 4.8,
    mw: 'glow',
    synth: false,
    twinkle: true,
    line: hex('#d6c4de'),
    lineA: 0.11,
    lineHiA: 0.44,
    lineW: 0.7,
    label: hex('#ddcfe2'),
    labelA: 0.32,
    labelHiA: 0.8,
    grain: 0.045,
    grainInk: [255, 255, 255],
  },
};

export const rgba = (c: RGB, a: number) => `rgba(${c[0] | 0},${c[1] | 0},${c[2] | 0},${Math.max(0, Math.min(1, a)).toFixed(3)})`;
const smooth = (a: number, b: number, x: number) => {
  const t = Math.max(0, Math.min(1, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

// ---------- star data ----------

export interface Figure {
  id: string;
  name: string;
  rank: number;
  /** Polylines as unit vectors, xyz per vertex. */
  lines: Float32Array[];
  label: [number, number, number];
}

export interface SkyData {
  n: number;
  vec: Float32Array;
  mag: Float32Array;
  rgb: Uint8Array;
  figs: Figure[];
  /** Synthetic faint stars, galactic unit vectors. */
  sn: number;
  svec: Float32Array;
  smag: Float32Array;
  srgb: Uint8Array;
}

// B-V -> colour after Mitchell Charity's blackbody table, then softened toward white.
const BV: readonly (readonly [number, RGB])[] = [
  [-0.4, [155, 178, 255]],
  [-0.2, [172, 192, 255]],
  [0.0, [202, 215, 255]],
  [0.2, [228, 232, 255]],
  [0.4, [252, 248, 252]],
  [0.6, [255, 243, 232]],
  [0.8, [255, 232, 210]],
  [1.0, [255, 220, 186]],
  [1.2, [255, 209, 165]],
  [1.5, [255, 195, 140]],
  [2.0, [255, 178, 110]],
];
export function bvColor(bv: number, soften = 0.42): [number, number, number] {
  let i = 0;
  while (i < BV.length - 2 && bv > BV[i + 1][0]) i++;
  const [b0, c0] = BV[i],
    [b1, c1] = BV[i + 1];
  const t = Math.max(0, Math.min(1, (bv - b0) / (b1 - b0)));
  const o: [number, number, number] = [0, 0, 0];
  for (let j = 0; j < 3; j++) {
    const c = c0[j] + (c1[j] - c0[j]) * t;
    o[j] = Math.round(c + (248 - c) * soften);
  }
  return o;
}

function vec(raT: number, decT: number): [number, number, number] {
  const a = (raT / 10) * DEG,
    d = (decT / 10) * DEG,
    c = Math.cos(d);
  return [c * Math.cos(a), c * Math.sin(a), Math.sin(d)];
}

export interface RawData {
  STARS: readonly number[];
  FIGURES: Readonly<Record<string, readonly (readonly number[])[]>>;
  NAMES: readonly { id: string; name: string; en: string; rank: number; p: readonly [number, number] }[];
}

export function prepareData(raw: RawData): SkyData {
  const S = raw.STARS;
  const n = S.length / 4;
  const v = new Float32Array(n * 3),
    mag = new Float32Array(n),
    rgb = new Uint8Array(n * 3);
  for (let i = 0; i < n; i++) {
    const [x, y, z] = vec(S[i * 4], S[i * 4 + 1]);
    v[i * 3] = x;
    v[i * 3 + 1] = y;
    v[i * 3 + 2] = z;
    mag[i] = S[i * 4 + 2] / 10;
    const c = bvColor(S[i * 4 + 3] / 100);
    rgb.set(c, i * 3);
  }
  const names = new Map(raw.NAMES.map((d) => [d.id, d]));
  const figs: Figure[] = [];
  for (const id of Object.keys(raw.FIGURES)) {
    const nm = names.get(id);
    const lines = raw.FIGURES[id].map((pl) => {
      const a = new Float32Array((pl.length / 2) * 3);
      for (let j = 0; j < pl.length / 2; j++) a.set(vec(pl[j * 2], pl[j * 2 + 1]), j * 3);
      return a;
    });
    let label: [number, number, number];
    if (nm) label = vec(nm.p[0], nm.p[1]);
    else {
      // centroid of the vertices
      let x = 0,
        y = 0,
        z = 0;
      for (const a of lines) for (let j = 0; j < a.length; j += 3) (x += a[j]), (y += a[j + 1]), (z += a[j + 2]);
      const l = Math.hypot(x, y, z) || 1;
      label = [x / l, y / l, z / l];
    }
    figs.push({ id, name: nm?.name ?? id, rank: nm?.rank ?? 3, lines, label });
  }
  return { n, vec: v, mag, rgb, figs, ...synthStars() };
}

/** Faint stars below the catalogue limit, crowding toward the galactic plane. Deterministic. */
function synthStars() {
  let s = 0x9e3779b9;
  const rnd = () => {
    s |= 0;
    s = (s + 0x6d2b79f5) | 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  const max = 14000;
  const svec = new Float32Array(max * 3),
    smag = new Float32Array(max),
    srgb = new Uint8Array(max * 3);
  let n = 0;
  const lo = Math.pow(10, 0.4 * 5.6),
    hi = Math.pow(10, 0.4 * 7.4);
  let guard = 0;
  while (n < max && guard++ < max * 8) {
    const z = rnd() * 2 - 1,
      ph = rnd() * Math.PI * 2,
      r = Math.sqrt(1 - z * z);
    const x = r * Math.cos(ph),
      y = r * Math.sin(ph);
    const b = Math.asin(z) / DEG,
      l = Math.atan2(y, x) / DEG;
    const dens = 0.22 + 0.78 * Math.exp(-0.5 * (b / (6 + 6 * Math.exp(-0.5 * (l / 60) ** 2))) ** 2) * (0.45 + 0.55 * Math.exp(-0.5 * (l / 90) ** 2));
    if (rnd() > dens) continue;
    svec[n * 3] = x;
    svec[n * 3 + 1] = y;
    svec[n * 3 + 2] = z;
    smag[n] = Math.log10(lo + rnd() * (hi - lo)) / 0.4;
    srgb.set(bvColor(0.1 + rnd() * 1.1, 0.5), n * 3);
    n++;
  }
  return { sn: n, svec, smag, srgb };
}

// ---------- layers ----------

export interface FigScreen {
  name: string;
  rank: number;
  /** x1, y1, x2, y2, alpha per segment. */
  seg: Float32Array;
  x0: number;
  y0: number;
  x1: number;
  y1: number;
  cx: number;
  cy: number;
  lx: number;
  ly: number;
  lvis: boolean;
  always: boolean;
}

export interface Twinkler {
  x: number;
  y: number;
  r: number;
  a: number;
  c: RGB;
  halo: number;
  p1: number;
  p2: number;
  p3: number;
  amp: number;
}

export interface Built {
  figs: FigScreen[];
  twinklers: Twinkler[];
  font: string;
}

export function labelFont(w: number, h: number): string {
  const px = Math.min(w, h) < 560 ? 12 : 13;
  return `italic ${px}px 'IM Fell English', 'Iowan Old Style', Georgia, serif`;
}

/** Opaque sky gradient by altitude, at low resolution (the caller scales it up). */
export function buildBackground(view: View, style: ThemeStyle, cell: number): HTMLCanvasElement {
  const cw = Math.ceil(view.w / cell) + 1,
    ch = Math.ceil(view.h / cell) + 1;
  const c = document.createElement('canvas');
  c.width = cw;
  c.height = ch;
  const g = c.getContext('2d')!;
  const img = g.createImageData(cw, ch);
  const d = img.data;
  const o = [0, 0, 0];
  const stops = style.sky;
  for (let j = 0; j < ch; j++) {
    for (let i = 0; i < cw; i++) {
      unproject(view, i * cell, j * cell, o);
      const s = view.zy * o[1] + view.zz * o[2];
      const alt = Math.asin(Math.max(-1, Math.min(1, s))) / DEG;
      let k = 0;
      while (k < stops.length - 2 && alt > stops[k + 1][0]) k++;
      const [a0, c0] = stops[k],
        [a1, c1] = stops[k + 1];
      let t = Math.max(0, Math.min(1, (alt - a0) / (a1 - a0)));
      t = t * t * (3 - 2 * t);
      const p = (j * cw + i) * 4;
      for (let q = 0; q < 3; q++) d[p + q] = c0[q] + (c1[q] - c0[q]) * t + (Math.random() - 0.5);
      d[p + 3] = 255;
    }
  }
  g.putImageData(img, 0, 0);
  return c;
}

const mwCache = new Map<string, { img: HTMLCanvasElement; grid: Float32Array; cw: number; ch: number }>();

/** Milky Way at low resolution: a translucent glow image plus the raw intensity grid. */
export function buildMilkyWay(view: View, cell: number) {
  const key = `${view.w}x${view.h}|${cell}|${view.minute}|${view.obs.lat}|${view.obs.lon}`;
  const hit = mwCache.get(key);
  if (hit) return hit;
  const cw = Math.ceil(view.w / cell) + 1,
    ch = Math.ceil(view.h / cell) + 1;
  const c = document.createElement('canvas');
  c.width = cw;
  c.height = ch;
  const g = c.getContext('2d')!;
  const img = g.createImageData(cw, ch);
  const d = img.data;
  const grid = new Float32Array(cw * ch);
  const o = [0, 0, 0];
  const m = view.gi;
  const detail = view.k < 500 ? 3 : 4;
  for (let j = 0; j < ch; j++) {
    for (let i = 0; i < cw; i++) {
      unproject(view, i * cell, j * cell, o);
      const s = view.zy * o[1] + view.zz * o[2];
      if (s < -0.05) continue;
      const gx = m[0] * o[0] + m[1] * o[1] + m[2] * o[2];
      const gy = m[3] * o[0] + m[4] * o[1] + m[5] * o[2];
      const gz = m[6] * o[0] + m[7] * o[1] + m[8] * o[2];
      if (gz > 0.67 || gz < -0.67) continue;
      let I = milkyWay(gx, gy, gz, detail);
      if (I <= 0) continue;
      // atmospheric extinction low down
      I *= Math.pow(10, -0.4 * extinction(s, 0.32)) * smooth(-0.02, 0.06, s);
      grid[j * cw + i] = I;
      const w = lastWarmth;
      const p = (j * cw + i) * 4;
      d[p] = 206 + 49 * w;
      d[p + 1] = 214 + 20 * w;
      d[p + 2] = 255 - 40 * w;
      d[p + 3] = Math.min(255, 255 * I * 0.12);
    }
  }
  g.putImageData(img, 0, 0);
  const out = { img: c, grid, cw, ch };
  mwCache.clear();
  mwCache.set(key, out);
  return out;
}

const grainCache = new Map<string, HTMLCanvasElement>();
export function grainTile(style: ThemeStyle): HTMLCanvasElement {
  const key = style.grainInk.join(',') + style.grain;
  const hit = grainCache.get(key);
  if (hit) return hit;
  const N = 160;
  const c = document.createElement('canvas');
  c.width = c.height = N;
  const g = c.getContext('2d')!;
  const img = g.createImageData(N, N);
  const d = img.data;
  let s = 12345;
  const rnd = () => ((s = (Math.imul(s, 1103515245) + 12345) >>> 0) / 4294967296);
  // symmetric grain: light specks and dark specks, so the mean tone is unchanged
  const dark: RGB = style.mode === 'ink' ? style.grainInk : [0, 0, 0];
  for (let i = 0; i < N * N; i++) {
    const v = rnd() - 0.5;
    const p = i * 4;
    const c = v > 0 ? [255, 255, 255] : dark;
    d[p] = c[0];
    d[p + 1] = c[1];
    d[p + 2] = c[2];
    d[p + 3] = Math.abs(v) * 2 * style.grain * 255;
  }
  g.putImageData(img, 0, 0);
  grainCache.set(key, c);
  return c;
}

/** Paints the background layer (gradient scaled up, plus grain). */
export function paintBackground(ctx: CanvasRenderingContext2D, low: HTMLCanvasElement, cell: number, view: View, style: ThemeStyle, dpr: number) {
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  ctx.globalAlpha = 1;
  ctx.globalCompositeOperation = 'source-over';
  ctx.drawImage(low, 0, 0, low.width * cell * dpr, low.height * cell * dpr);
  const pat = ctx.createPattern(grainTile(style), 'repeat');
  if (pat) {
    ctx.fillStyle = pat;
    ctx.fillRect(0, 0, view.w * dpr, view.h * dpr);
  }
}

function starLight(m: number): { r: number; a: number; halo: number } {
  const f = Math.pow(10, -0.4 * (m - 6));
  const r = Math.min(2.8, Math.max(0.6, 0.62 * Math.pow(f, 0.2)));
  const a = Math.min(1, 0.34 * Math.pow(f, 0.3));
  const halo = m < 2.4 ? Math.min(1, (2.4 - m) / 3.2) : 0;
  return { r, a, halo };
}

export function drawLightStar(ctx: CanvasRenderingContext2D, x: number, y: number, r: number, a: number, c: RGB, halo: number) {
  if (halo > 0) {
    const R = r * (4 + halo * 5);
    const gr = ctx.createRadialGradient(x, y, 0, x, y, R);
    gr.addColorStop(0, rgba(c, 0.32 * halo * a));
    gr.addColorStop(0.25, rgba(c, 0.1 * halo * a));
    gr.addColorStop(1, rgba(c, 0));
    ctx.fillStyle = gr;
    ctx.fillRect(x - R, y - R, R * 2, R * 2);
  }
  ctx.fillStyle = rgba(c, a);
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.fill();
  if (r > 1.3) {
    // a whiter core for the bright ones
    ctx.fillStyle = rgba([255, 255, 255], a * 0.7);
    ctx.beginPath();
    ctx.arc(x, y, r * 0.5, 0, Math.PI * 2);
    ctx.fill();
  }
}

function inkRadius(m: number, limit: number) {
  return Math.max(0.5, Math.min(3.2, 0.55 + (limit - m) * 0.42));
}

/**
 * Paints the star layer: Milky Way, faint stars, catalogue stars, figures and standing names.
 * Returns the screen-space figures and the twinkling stars for the per-frame pass.
 */
export function paintStars(
  ctx: CanvasRenderingContext2D,
  view: View,
  style: ThemeStyle,
  data: SkyData | null,
  mw: { img: HTMLCanvasElement; grid: Float32Array; cw: number; ch: number } | null,
  mwCell: number,
  dpr: number,
  twinkle: boolean,
): Built {
  const { w, h } = view;
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.globalCompositeOperation = 'source-over';
  ctx.globalAlpha = 1;
  ctx.clearRect(0, 0, w * dpr, h * dpr);
  const font = labelFont(w, h);
  const built: Built = { figs: [], twinklers: [], font };
  if (mw && style.mw === 'glow') {
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(mw.img, 0, 0, mw.img.width * mwCell * dpr, mw.img.height * mwCell * dpr);
  }
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  if (mw && style.mw === 'stipple') stipple(ctx, mw, mwCell, style);
  if (!data) return built;
  const o = [0, 0, 0];
  const pad = 12;
  const on = (x: number, y: number) => x > -pad && x < w + pad && y > -pad && y < h + pad;

  // synthetic faint stars (photographic only)
  if (style.synth) {
    // keep density per pixel similar across screen sizes: small screens show fewer
    const lim = 7.4 - Math.max(0, Math.min(1.2, (700 - view.k) / 300));
    for (let i = 0; i < data.sn; i++) {
      const m0 = data.smag[i];
      if (m0 > lim) continue;
      if (!project(view, view.g, data.svec[i * 3], data.svec[i * 3 + 1], data.svec[i * 3 + 2], o)) continue;
      if (o[2] < 0.02 || !on(o[0], o[1])) continue;
      const m = m0 + extinction(o[2]);
      if (m > lim) continue;
      const a = Math.min(0.34, 0.24 * Math.pow(10, -0.4 * (m - 6.4)));
      ctx.fillStyle = rgba([data.srgb[i * 3], data.srgb[i * 3 + 1], data.srgb[i * 3 + 2]], a);
      ctx.beginPath();
      ctx.arc(o[0], o[1], 0.55, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  // figures (under the stars)
  const gap = style.mode === 'ink' ? 4 : 5;
  const minAlt = Math.sin(-1 * DEG);
  for (const f of data.figs) {
    const segs: number[] = [];
    let x0 = Infinity,
      y0 = Infinity,
      x1 = -Infinity,
      y1 = -Infinity,
      sx = 0,
      sy = 0,
      sn = 0;
    for (const pl of f.lines) {
      let px = 0,
        py = 0,
        pa = -1,
        pok = false;
      for (let j = 0; j < pl.length; j += 3) {
        const ok = project(view, view.m, pl[j], pl[j + 1], pl[j + 2], o);
        const x = o[0],
          y = o[1],
          al = o[2];
        if (ok && pok && (al > minAlt || pa > minAlt)) {
          const dx = x - px,
            dy = y - py,
            L = Math.hypot(dx, dy);
          if (L > gap * 2 + 3 && (on(px, py) || on(x, y) || L < w + h)) {
            const ux = dx / L,
              uy = dy / L;
            const ax = px + ux * gap,
              ay = py + uy * gap,
              bx = x - ux * gap,
              by = y - uy * gap;
            const fade = smooth(0, 0.17, Math.min(al, pa));
            if (fade > 0.01) {
              segs.push(ax, ay, bx, by, fade);
              x0 = Math.min(x0, ax, bx);
              y0 = Math.min(y0, ay, by);
              x1 = Math.max(x1, ax, bx);
              y1 = Math.max(y1, ay, by);
              sx += ax + bx;
              sy += ay + by;
              sn += 2;
            }
          }
        }
        px = x;
        py = y;
        pa = al;
        pok = ok;
      }
    }
    if (!segs.length || x1 < -40 || x0 > w + 40 || y1 < -40 || y0 > h + 40) continue;
    const lok = project(view, view.m, f.label[0], f.label[1], f.label[2], o);
    const lvis = lok && o[2] > Math.sin(5 * DEG) && o[0] > 40 && o[0] < w - 40 && o[1] > 20 && o[1] < h - 16;
    built.figs.push({
      name: f.name,
      rank: f.rank,
      seg: Float32Array.from(segs),
      x0,
      y0,
      x1,
      y1,
      cx: sx / sn,
      cy: sy / sn,
      lx: o[0],
      ly: o[1],
      lvis,
      always: false,
    });
  }
  for (const f of built.figs) strokeFigure(ctx, f, style, style.lineA);

  // stars, faint first
  const ink = style.mode === 'ink';
  const smallScreen = view.k < 520;
  for (let i = data.n - 1; i >= 0; i--) {
    const m0 = data.mag[i];
    if (m0 > style.limit) continue;
    if (!project(view, view.m, data.vec[i * 3], data.vec[i * 3 + 1], data.vec[i * 3 + 2], o)) continue;
    if (o[2] < 0 || !on(o[0], o[1])) continue;
    const m = m0 + extinction(o[2], ink ? 0.12 : 0.28);
    if (m > style.limit + 0.15) continue;
    if (ink) {
      ctx.fillStyle = rgba(style.ink, 0.5 + 0.3 * smooth(style.limit, 0, m));
      ctx.beginPath();
      ctx.arc(o[0], o[1], inkRadius(m, style.limit) * (smallScreen ? 0.9 : 1), 0, Math.PI * 2);
      ctx.fill();
      continue;
    }
    const s = starLight(m);
    const c: RGB = [data.rgb[i * 3], data.rgb[i * 3 + 1], data.rgb[i * 3 + 2]];
    const r = s.r * (smallScreen ? 0.92 : 1);
    if (twinkle && m0 < 1.7 && o[2] > 0.03) {
      built.twinklers.push({
        x: o[0],
        y: o[1],
        r,
        a: s.a,
        c,
        halo: s.halo,
        p1: i * 1.37,
        p2: i * 2.11 + 1,
        p3: i * 0.73 + 2,
        amp: 0.1 + 0.22 * (1 - smooth(0.05, 0.5, o[2])),
      });
      continue;
    }
    drawLightStar(ctx, o[0], o[1], r, s.a, c, s.halo);
  }

  // standing names for the prominent constellations
  const cap = Math.max(2, Math.min(9, Math.round((w * h) / 130000)));
  const top = Math.min(84, h * 0.1);
  const cands = built.figs
    .filter((f) => f.rank === 1 && f.lvis && f.ly > top && f.ly < h - 28)
    .sort((a, b) => a.ly - b.ly)
    .slice(0, cap);
  ctx.font = font;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  for (const f of cands) {
    f.always = true;
    drawLabel(ctx, f, style, style.labelA);
  }
  return built;
}

function stipple(ctx: CanvasRenderingContext2D, mw: { grid: Float32Array; cw: number; ch: number }, cell: number, style: ThemeStyle) {
  let s = 777;
  const rnd = () => ((s = (Math.imul(s, 1103515245) + 12345) >>> 0) / 4294967296);
  ctx.fillStyle = rgba(style.ink, 0.16);
  for (let j = 0; j < mw.ch; j++)
    for (let i = 0; i < mw.cw; i++) {
      const I = mw.grid[j * mw.cw + i];
      const r = rnd();
      if (I <= 0.05 || r > (I - 0.05) * 0.16) continue;
      ctx.fillRect(i * cell + rnd() * cell, j * cell + rnd() * cell, 0.9, 0.9);
    }
}

export function strokeFigure(ctx: CanvasRenderingContext2D, f: FigScreen, style: ThemeStyle, alpha: number) {
  ctx.lineWidth = style.lineW;
  ctx.lineCap = 'round';
  const s = f.seg;
  // group by fade bucket to keep stroke calls few
  let last = -1;
  for (let i = 0; i < s.length; i += 5) {
    const fa = Math.round(s[i + 4] * 8) / 8;
    if (fa !== last) {
      if (last >= 0) ctx.stroke();
      ctx.strokeStyle = rgba(style.line, alpha * fa);
      ctx.beginPath();
      last = fa;
    }
    ctx.moveTo(s[i], s[i + 1]);
    ctx.lineTo(s[i + 2], s[i + 3]);
  }
  if (last >= 0) ctx.stroke();
}

export function drawLabel(ctx: CanvasRenderingContext2D, f: FigScreen, style: ThemeStyle, alpha: number) {
  if (!f.lvis) return;
  ctx.fillStyle = rgba(style.label, alpha);
  ctx.fillText(f.name, f.lx, f.ly);
}
