import * as THREE from 'three';
import { clamp, lerp, smoothstep, type Rng } from './rng';

export type RGB = [number, number, number];
export type V3 = [number, number, number];

const tmpColor = new THREE.Color();
/** sRGB hex → linear RGB triplet (vertex colours live in linear space). */
export function rgb(hex: string): RGB {
  tmpColor.set(hex);
  return [tmpColor.r, tmpColor.g, tmpColor.b];
}
export const mixRGB = (a: RGB, b: RGB, t: number): RGB => [lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t)];
export const scaleRGB = (a: RGB, k: number): RGB => [a[0] * k, a[1] * k, a[2] * k];

/** Hex helpers in sRGB space for UI-side colour derivation. */
export function shadeHex(hex: string, l: number, s = 0): string {
  const c = new THREE.Color(hex);
  const hsl = { h: 0, s: 0, l: 0 };
  c.getHSL(hsl, THREE.SRGBColorSpace);
  c.setHSL(hsl.h, clamp(hsl.s + s, 0, 1), clamp(hsl.l + l, 0, 1), THREE.SRGBColorSpace);
  return '#' + c.getHexString();
}

/**
 * Accumulates indexed triangle grids with vertex colours. One accumulator per material
 * keeps a whole flower head to a handful of draw calls.
 */
export class Acc {
  pos: number[] = [];
  col: number[] = [];
  idx: number[] = [];
  /** vertex ranges of each grid — the 2.5D illustrator traces their outlines */
  grids: { start: number; cols: number; rows: number; closed: boolean }[] = [];
  private v = new THREE.Vector3();

  /** Adds a (cols+1)×(rows+1) vertex grid. fn returns local position + colour. */
  grid(cols: number, rows: number, fn: (u: number, v: number) => { p: V3; c: RGB }, m?: THREE.Matrix4, closeU = false) {
    const base = this.pos.length / 3;
    const ucount = closeU ? cols : cols + 1;
    this.grids.push({ start: base, cols, rows, closed: closeU });
    for (let j = 0; j <= rows; j++) {
      for (let i = 0; i < ucount; i++) {
        const { p, c } = fn(i / cols, j / rows);
        this.v.set(p[0], p[1], p[2]);
        if (m) this.v.applyMatrix4(m);
        this.pos.push(this.v.x, this.v.y, this.v.z);
        this.col.push(c[0], c[1], c[2]);
      }
    }
    for (let j = 0; j < rows; j++) {
      for (let i = 0; i < cols; i++) {
        const i1 = closeU ? (i + 1) % ucount : i + 1;
        const a = base + j * ucount + i;
        const b = base + j * ucount + i1;
        const c = base + (j + 1) * ucount + i;
        const d = base + (j + 1) * ucount + i1;
        this.idx.push(a, b, d, a, d, c);
      }
    }
  }

  merge(o: Acc) {
    const base = this.pos.length / 3;
    for (const p of o.pos) this.pos.push(p);
    for (const c of o.col) this.col.push(c);
    for (const i of o.idx) this.idx.push(i + base);
    for (const g of o.grids) this.grids.push({ ...g, start: g.start + base });
  }

  get empty() {
    return this.idx.length === 0;
  }

  toGeometry(): THREE.BufferGeometry {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.pos, 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(this.col, 3));
    const n = this.pos.length / 3;
    g.setIndex(n > 65535 ? new THREE.Uint32BufferAttribute(this.idx, 1) : new THREE.Uint16BufferAttribute(this.idx, 1));
    g.computeVertexNormals();
    g.computeBoundingSphere();
    return g;
  }
}

// ───────────────────────────── Petal ─────────────────────────────

export interface PetalShape {
  length: number;
  width: number;
  /** position (0..1) of the widest point along the petal */
  widthAt?: number;
  /** 0 = rounded tip, 1 = pointed */
  tip?: number;
  /** claw width (0..1) at the base */
  base?: number;
  /** cross-curvature: edges lift toward the petal face */
  cup?: number;
  /** total bend along length (radians, + bends toward the face) */
  curl?: number;
  /** extra bend in the last third (negative = reflexed tip) */
  tipCurl?: number;
  twist?: number;
  ruffle?: number;
  ruffleFreq?: number;
  /** tip notch depth relative to length (cosmos, cherry blossom) */
  notch?: number;
  /** serrated / fringed tip amplitude (carnation, cornflower) */
  fringe?: number;
  fringeFreq?: number;
  /** longitudinal grooves (sunflower rays, lily tepals) */
  groove?: number;
  /** colours base → mid → tip */
  colors: [RGB, RGB, RGB];
  /** lighten/darken toward edges */
  edge?: number;
  /** vein darkening strength */
  veins?: number;
  /** roll angle relaxes toward the tip (0..1): flaring mouths of callas and trumpets */
  flare?: number;
  /** heart-shaped basal lobes (anthurium spathe, heart leaves) */
  lobe?: number;
  /** a darker blotch at the base (poppies, some tulips) */
  blotch?: RGB;
  blotchSize?: number;
  /** speckles (lilies, foxglove throats, orchids) */
  speckle?: RGB;
  speckleAmt?: number;
}

export interface Seg {
  cols: number;
  rows: number;
}

export function petalWidthProfile(s: PetalShape, v: number): number {
  const wa = s.widthAt ?? 0.55;
  const base = s.base ?? 0.18;
  const tip = s.tip ?? 0.3;
  if (v <= wa) {
    const t = v / wa;
    return base + (1 - base) * Math.pow(Math.sin((t * Math.PI) / 2), 0.85);
  }
  const t = clamp((v - wa) / (1 - wa), 0, 1);
  const round = Math.sqrt(Math.max(0, 1 - t * t));
  const point = 1 - t;
  return lerp(round, point, tip);
}

function hash2(x: number, y: number) {
  const s = Math.sin(x * 127.1 + y * 311.7) * 43758.5453;
  return s - Math.floor(s);
}

/**
 * Writes one petal into `acc`. Local frame: length along +Y, width along X, petal face toward +Z.
 * `m` places it in the flower frame. Bending uses an integrated spine so curls stay length-preserving.
 */
export function petal(acc: Acc, s: PetalShape, m: THREE.Matrix4, seg: Seg, seedish = 0) {
  const rows = seg.rows;
  const curl = s.curl ?? 0;
  const tipCurl = s.tipCurl ?? 0;
  // integrate spine in (y,z)
  const spineY: number[] = [0];
  const spineZ: number[] = [0];
  const ang: number[] = [0];
  let y = 0,
    z = 0;
  for (let j = 1; j <= rows; j++) {
    const v = j / rows;
    const a = curl * v + tipCurl * smoothstep(0.55, 1, v) * v;
    const ds = s.length / rows;
    y += Math.cos(a) * ds;
    z += Math.sin(a) * ds;
    spineY.push(y);
    spineZ.push(z);
    ang.push(a);
  }
  const [c0, c1, c2] = s.colors;
  const cup = s.cup ?? 0;
  const ruffle = s.ruffle ?? 0;
  const rf = s.ruffleFreq ?? 5;
  const twist = s.twist ?? 0;
  const notch = s.notch ?? 0;
  const fringe = s.fringe ?? 0;
  const ff = s.fringeFreq ?? 9;
  const groove = s.groove ?? 0;
  const lobe = s.lobe ?? 0;
  const flare = s.flare ?? 0;
  const edge = s.edge ?? 0;
  const veins = s.veins ?? 0.25;
  const blotchSize = s.blotchSize ?? 0.22;
  const spAmt = s.speckleAmt ?? 0;
  const phase = seedish * 3.7;

  acc.grid(
    seg.cols,
    rows,
    (uu, v) => {
      const u = uu * 2 - 1;
      const j = Math.round(v * rows);
      const halfW = (s.width / 2) * petalWidthProfile(s, v);
      // notch / fringe shorten the tip line
      let lenAdj = 0;
      if (notch > 0) lenAdj -= notch * s.length * Math.pow(1 - Math.abs(u), 3) * smoothstep(0.75, 1, v);
      if (lobe > 0) lenAdj -= lobe * s.length * Math.pow(Math.abs(u), 1.4) * Math.pow(1 - v, 3);
      if (fringe > 0) {
        const saw = Math.abs(((u * ff + phase) % 2) + 2) % 2;
        lenAdj -= fringe * s.length * (Math.abs(saw - 1)) * smoothstep(0.7, 1, v);
      }
      const a = ang[j];
      const ny = -Math.sin(a);
      const nz = Math.cos(a);
      // cross-section rolled on a circle: `cup` is the roll angle (rad) reached at the petal edge,
      // so large values genuinely wrap into funnels (calla, tulip) instead of flaring parabolas.
      let x: number, h: number;
      const cv = flare ? cup * (1 - flare * smoothstep(0.35, 1, v)) : cup;
      if (Math.abs(cv) < 1e-3) {
        x = u * halfW;
        h = 0;
      } else {
        const rho = halfW / cv;
        x = rho * Math.sin(u * cv);
        h = rho * (1 - Math.cos(u * cv));
      }
      h += ruffle * Math.sin(u * rf * Math.PI + v * 4 + phase) * halfW * smoothstep(0.25, 1, v);
      if (groove > 0) h -= groove * halfW * Math.cos(u * Math.PI * 2.5) * 0.25 * (1 - v * 0.5);
      // twist rotates cross-section about the spine tangent
      const tw = twist * v;
      const xr = x * Math.cos(tw) - h * Math.sin(tw);
      const hr = x * Math.sin(tw) + h * Math.cos(tw);
      x = xr;
      const ty = spineY[j] + ny * hr + Math.cos(a) * lenAdj;
      const tz = spineZ[j] + nz * hr + Math.sin(a) * lenAdj;
      // colour: base→mid→tip gradient, veins, edge tint, blotch, speckles
      let c = v < 0.5 ? mixRGB(c0, c1, v * 2) : mixRGB(c1, c2, (v - 0.5) * 2);
      const vein = Math.pow(Math.abs(Math.cos(u * 6.5 * Math.PI * 0.5)), 10) * veins * (1 - v * 0.6);
      c = scaleRGB(c, 1 - vein * 0.35);
      if (edge !== 0) c = scaleRGB(c, 1 + edge * Math.pow(Math.abs(u), 3));
      if (s.blotch) {
        const b = smoothstep(blotchSize, blotchSize * 0.4, v) * smoothstep(1, 0.35, Math.abs(u));
        c = mixRGB(c, s.blotch, b);
      }
      if (s.speckle && spAmt > 0 && v > 0.08 && v < 0.6) {
        const n = hash2(Math.floor(u * 9 + seedish), Math.floor(v * 22));
        if (n > 1 - spAmt) c = mixRGB(c, s.speckle, 0.85);
      }
      return { p: [x, ty, tz], c };
    },
    m,
  );
}

/**
 * Matrix placing a petal in a flower frame whose axis is +Y.
 * azimuth: around the axis. open: angle of petal from axis (0 = upright, π/2 = flat, >π/2 = reflexed).
 * radius: distance from axis where the petal attaches. height: along axis. roll: spin about petal length.
 */
const _w = new THREE.Vector3(),
  _d = new THREE.Vector3(),
  _n = new THREE.Vector3(),
  _rot = new THREE.Matrix4(),
  _roll = new THREE.Matrix4();
export function placeMatrix(azimuth: number, open: number, radius = 0, height = 0, roll = 0, scale = 1): THREE.Matrix4 {
  _d.set(Math.sin(open), Math.cos(open), 0);
  _n.set(-Math.cos(open), Math.sin(open), 0);
  _w.crossVectors(_d, _n);
  const m = new THREE.Matrix4().makeBasis(_w, _d, _n);
  if (roll) m.multiply(_roll.makeRotationY(roll));
  if (scale !== 1) m.multiply(new THREE.Matrix4().makeScale(scale, scale, scale));
  const t = new THREE.Matrix4().makeTranslation(radius, height, 0);
  _rot.makeRotationY(azimuth);
  return _rot.clone().multiply(t).multiply(m);
}

// ───────────────────────────── Primitives ─────────────────────────────

/** Surface of revolution around +Y. profile: [radius, y] pairs. */
export function lathe(acc: Acc, profile: [number, number][], segs: number, color: (t: number, a: number) => RGB, m?: THREE.Matrix4, wobble?: (a: number, t: number) => number) {
  const rows = profile.length - 1;
  acc.grid(
    segs,
    rows,
    (ua, v) => {
      const j = Math.round(v * rows);
      const a = ua * Math.PI * 2;
      const [r0, y0] = profile[j];
      const r = r0 * (1 + (wobble ? wobble(a, v) : 0));
      return { p: [Math.cos(a) * r, y0, Math.sin(a) * r], c: color(v, a) };
    },
    m,
    true,
  );
}

/** Ellipsoid blob — flower centres, buds, berries. */
export function blob(acc: Acc, rx: number, ry: number, rz: number, color: (t: number) => RGB, m?: THREE.Matrix4, segs = 10, rows = 7, bump?: (a: number, t: number) => number) {
  acc.grid(
    segs,
    rows,
    (ua, v) => {
      const a = ua * Math.PI * 2;
      const phi = v * Math.PI; // 0 bottom → π top
      const k = 1 + (bump ? bump(a, v) : 0);
      const sy = -Math.cos(phi);
      const sr = Math.sin(phi);
      return { p: [Math.cos(a) * sr * rx * k, sy * ry * k, Math.sin(a) * sr * rz * k], c: color(v) };
    },
    m,
    true,
  );
}

/** Tube along a polyline — stems, filaments, stamens. radius(t) varies along the path. */
const _t = new THREE.Vector3(),
  _a = new THREE.Vector3(),
  _b = new THREE.Vector3(),
  _up = new THREE.Vector3();
export function tube(acc: Acc, pts: THREE.Vector3[], radius: (t: number) => number, color: (t: number) => RGB, radial = 5, m?: THREE.Matrix4) {
  const n = pts.length - 1;
  // parallel-transport frames
  const frames: { a: THREE.Vector3; b: THREE.Vector3 }[] = [];
  _up.set(0, 0, 1);
  let prevA: THREE.Vector3 | null = null;
  for (let j = 0; j <= n; j++) {
    const p0 = pts[Math.max(0, j - 1)],
      p1 = pts[Math.min(n, j + 1)];
    _t.subVectors(p1, p0).normalize();
    if (!prevA) {
      if (Math.abs(_t.dot(_up)) > 0.9) _up.set(1, 0, 0);
      _a.crossVectors(_t, _up).normalize();
    } else {
      _a.copy(prevA).sub(_t.clone().multiplyScalar(prevA.dot(_t))).normalize();
    }
    _b.crossVectors(_t, _a).normalize();
    frames.push({ a: _a.clone(), b: _b.clone() });
    prevA = _a.clone();
  }
  acc.grid(
    radial,
    n,
    (ua, v) => {
      const j = Math.round(v * n);
      const ang = ua * Math.PI * 2;
      const r = radius(v);
      const f = frames[j];
      const p = pts[j];
      const ca = Math.cos(ang) * r,
        sa = Math.sin(ang) * r;
      return { p: [p.x + f.a.x * ca + f.b.x * sa, p.y + f.a.y * ca + f.b.y * sa, p.z + f.a.z * ca + f.b.z * sa], c: color(v) };
    },
    m,
    true,
  );
}

/** Flat strip following a polyline — ribbons, grass blades, filaments seen edge-on. */
export function strip(acc: Acc, pts: THREE.Vector3[], widthDir: THREE.Vector3[], width: (t: number) => number, color: (t: number, u: number) => RGB, cols = 1, m?: THREE.Matrix4) {
  const n = pts.length - 1;
  acc.grid(
    cols,
    n,
    (uu, v) => {
      const j = Math.round(v * n);
      const w = width(v) * (uu - 0.5);
      const p = pts[j],
        d = widthDir[j];
      return { p: [p.x + d.x * w, p.y + d.y * w, p.z + d.z * w], c: color(v, uu) };
    },
    m,
  );
}

/** Quadratic Bézier sampled to points. */
export function bezier(p0: THREE.Vector3, p1: THREE.Vector3, p2: THREE.Vector3, n: number): THREE.Vector3[] {
  const out: THREE.Vector3[] = [];
  for (let i = 0; i <= n; i++) {
    const t = i / n,
      a = (1 - t) * (1 - t),
      b = 2 * (1 - t) * t,
      c = t * t;
    out.push(new THREE.Vector3(p0.x * a + p1.x * b + p2.x * c, p0.y * a + p1.y * b + p2.y * c, p0.z * a + p1.z * b + p2.z * c));
  }
  return out;
}

export function cubic(p0: THREE.Vector3, p1: THREE.Vector3, p2: THREE.Vector3, p3: THREE.Vector3, n: number): THREE.Vector3[] {
  const out: THREE.Vector3[] = [];
  for (let i = 0; i <= n; i++) {
    const t = i / n,
      it = 1 - t;
    const a = it * it * it,
      b = 3 * it * it * t,
      c = 3 * it * t * t,
      d = t * t * t;
    out.push(new THREE.Vector3(p0.x * a + p1.x * b + p2.x * c + p3.x * d, p0.y * a + p1.y * b + p2.y * c + p3.y * d, p0.z * a + p1.z * b + p2.z * c + p3.z * d));
  }
  return out;
}

/** Thin stamens radiating from a point: filament + anther blob. */
export function stamens(acc: Acc, count: number, len: number, spread: number, filament: RGB, anther: RGB, r: Rng, m: THREE.Matrix4, antherSize = 0.12, height = 0) {
  for (let i = 0; i < count; i++) {
    const az = (i / count) * Math.PI * 2 + r() * 0.4;
    const op = spread * (0.6 + r() * 0.5);
    const L = len * (0.8 + r() * 0.35);
    const tip = new THREE.Vector3(Math.sin(op) * Math.cos(az) * L, height + Math.cos(op) * L, Math.sin(op) * Math.sin(az) * L);
    const mid = new THREE.Vector3(tip.x * 0.45, height + tip.y * 0.6, tip.z * 0.45);
    const pts = bezier(new THREE.Vector3(0, height, 0), mid, tip, 4);
    tube(acc, pts, () => len * 0.018, () => filament, 3, m);
    const am = new THREE.Matrix4().makeTranslation(tip.x, tip.y, tip.z);
    blob(acc, len * antherSize * 0.5, len * antherSize, len * antherSize * 0.5, () => anther, m.clone().multiply(am), 5, 3);
  }
}

export { lerp, smoothstep, clamp };
