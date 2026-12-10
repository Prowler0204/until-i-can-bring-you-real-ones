import * as THREE from 'three';
import { blob, lathe, mixRGB, petal, placeMatrix, rgb, scaleRGB, strip, tube, bezier, cubic, type RGB } from './geo';
import { GOLDEN_ANGLE, jitter, lerp } from './rng';
import type { BranchRecipe, ClusterRecipe, FoliageRecipe, IrisRecipe, OrchidRecipe, SpikeRecipe, TropicalRecipe } from './types';
import { floret, bud, tones, GREEN, DARKGREEN } from './florets';
import { seg, center, type BuildCtx } from './families-a';

const UP = new THREE.Vector3(0, 1, 0);
const _q = new THREE.Quaternion();
const _q2 = new THREE.Quaternion();
/** Matrix that moves the local +Y axis to `dir` at `pos`, with a spin around dir. */
export function orient(pos: THREE.Vector3, dir: THREE.Vector3, spin = 0, scale = 1): THREE.Matrix4 {
  _q.setFromUnitVectors(UP, dir.clone().normalize());
  _q2.setFromAxisAngle(UP, spin);
  _q.multiply(_q2);
  return new THREE.Matrix4().compose(pos, _q, new THREE.Vector3(scale, scale, scale));
}

function pointAt(pts: THREE.Vector3[], t: number) {
  const f = t * (pts.length - 1);
  const i = Math.min(pts.length - 2, Math.floor(f));
  return pts[i].clone().lerp(pts[i + 1], f - i);
}

// ───────────────────────────── Spike / raceme ─────────────────────────────

export function buildSpike(ctx: BuildCtx, s: SpikeRecipe) {
  const { G, r, detail } = ctx;
  const L = s.length;
  const arch = s.arch ?? 0;
  const axis = bezier(new THREE.Vector3(0, 0, 0), new THREE.Vector3(0, L * 0.6, arch * L * 0.15), new THREE.Vector3(0, L * (1 - Math.abs(arch) * 0.3), arch * L * 0.6), 16);
  tube(G, axis, (t) => s.floretSize * 0.06 * (1 - t * 0.6) + 0.0015, () => GREEN, 5);
  const n = Math.max(3, Math.round(s.count * Math.min(1, 0.5 + detail * 0.5)));
  const buds = s.buds ?? 3;
  const w = s.whorled ?? 1;
  const spread = (s.spread ?? 0.35) * s.floretSize;
  for (let i = 0; i < n + buds; i++) {
    const t = 0.04 + (i / (n + buds)) * 0.94;
    const node = Math.floor(i / w);
    const p = pointAt(axis, t);
    const tangent = pointAt(axis, Math.min(1, t + 0.02)).sub(pointAt(axis, Math.max(0, t - 0.02))).normalize();
    const size = s.floretSize * (1 - (s.taper ?? 0.35) * t);
    const az = s.oneSided ? (i % 2 ? 0.35 : -0.35) + jitter(r, 0.25) : w > 1 ? (i % w) / w * Math.PI * 2 + node * 0.6 : i * GOLDEN_ANGLE;
    const radial = new THREE.Vector3(Math.sin(az), 0, Math.cos(az));
    const out = radial.clone().multiplyScalar(spread * (i < n ? 1 : 0.3));
    const pos = p.clone().add(out);
    if (i >= n) {
      bud(G, size * 0.7, mixRGB(GREEN, tones(ctx.color)[1], 0.45), orient(pos, tangent.clone().lerp(radial, 0.2)));
      continue;
    }
    let dir: THREE.Vector3;
    if (s.oneSided && (s.arch ?? 0) > 0.5 && !s.nodding) dir = new THREE.Vector3(0, 1, 0).addScaledVector(radial, 0.45).normalize();
    else if (s.nodding) dir = radial.clone().multiplyScalar(0.55).add(new THREE.Vector3(0, -1, 0)).normalize();
    else dir = radial.clone().multiplyScalar(0.9).add(tangent.clone().multiplyScalar(0.55)).normalize();
    // pedicel for nodding florets
    if (s.nodding) {
      const tip = p.clone().add(radial.clone().multiplyScalar(spread * 1.6)).add(new THREE.Vector3(0, size * 0.1, 0));
      tube(G, bezier(p, p.clone().add(radial.clone().multiplyScalar(spread)).add(new THREE.Vector3(0, size * 0.3, 0)), tip, 4), () => 0.0008 + size * 0.02, () => GREEN, 3);
      pos.copy(tip);
    }
    floret(ctx, s.floret, size, ctx.color, s.accent, orient(pos, dir, r() * 6));
  }
}

// ───────────────────────────── Cluster ─────────────────────────────

export function buildCluster(ctx: BuildCtx, c: ClusterRecipe) {
  const { G, r, detail } = ctx;
  const n = Math.max(6, Math.round(c.count * Math.min(1, 0.45 + detail * 0.55)));
  const R = c.radius;
  for (let i = 0; i < n; i++) {
    const t = (i + 0.5) / n;
    const th = i * GOLDEN_ANGLE + jitter(r, 0.1);
    let pos: THREE.Vector3, dir: THREE.Vector3;
    switch (c.shape) {
      case 'sphere': {
        const y = 1 - 2 * t;
        const rr = Math.sqrt(1 - y * y);
        dir = new THREE.Vector3(Math.cos(th) * rr, y, Math.sin(th) * rr);
        pos = dir.clone().multiplyScalar(R).add(new THREE.Vector3(0, R * 1.05, 0));
        break;
      }
      case 'flat': {
        const rr = Math.sqrt(t) * R;
        pos = new THREE.Vector3(Math.cos(th) * rr, R * 0.25 * (1 - t * t) + R * 0.5, Math.sin(th) * rr);
        dir = new THREE.Vector3(Math.cos(th) * t * 0.35, 1, Math.sin(th) * t * 0.35).normalize();
        break;
      }
      case 'panicle': {
        const h = t;
        const rr = R * 0.5 * (1 - h * 0.85) * (0.5 + r() * 0.5);
        pos = new THREE.Vector3(Math.cos(th) * rr, h * R * 2.2, Math.sin(th) * rr);
        dir = new THREE.Vector3(Math.cos(th), 0.4, Math.sin(th)).normalize();
        break;
      }
      case 'airy': {
        const cap = 0.9 * Math.acos(1 - t);
        dir = new THREE.Vector3(Math.sin(cap) * Math.cos(th), Math.cos(cap), Math.sin(cap) * Math.sin(th));
        pos = dir.clone().multiplyScalar(R * (0.7 + r() * 0.45));
        break;
      }
      default: {
        // dome — spherical cap (hydrangea, verbena)
        const cap = Math.acos(1 - t * 1.25);
        dir = new THREE.Vector3(Math.sin(cap) * Math.cos(th), Math.cos(cap), Math.sin(cap) * Math.sin(th));
        pos = dir.clone().multiplyScalar(R).add(new THREE.Vector3(0, R * 0.15, 0));
      }
    }
    if (c.stalks || c.shape === 'airy') {
      const base = c.shape === 'airy' ? new THREE.Vector3(0, 0, 0) : new THREE.Vector3(0, c.shape === 'sphere' ? R * 1.05 : R * 0.1, 0);
      const mid = base.clone().lerp(pos, 0.5).add(new THREE.Vector3(0, R * 0.05, 0));
      tube(G, bezier(base, mid, pos, 3), () => 0.0006 + c.floretSize * 0.03, () => mixRGB(GREEN, rgb('#8a9a5a'), c.shape === 'airy' ? 0.3 : 0), 3);
    }
    floret(ctx, c.floret, c.floretSize * (0.85 + r() * 0.3), ctx.color, c.accent, orient(pos, dir, r() * 6));
  }
  if (c.shape === 'dome') blob(G, R * 0.7, R * 0.45, R * 0.7, () => DARKGREEN, new THREE.Matrix4().makeTranslation(0, R * 0.2, 0), 8, 4);
}

// ───────────────────────────── Orchids ─────────────────────────────

function orchidFlower(ctx: BuildCtx, o: OrchidRecipe, m: THREE.Matrix4) {
  const { P, C, detail } = ctx;
  const S = o.size * 0.55;
  const col = tones(ctx.color, -0.08, 0.04);
  const lip = rgb(o.lip);
  const pat = o.pattern ? rgb(o.pattern) : undefined;
  const sg = seg(detail, 6, 7);
  const at = (mm: THREE.Matrix4) => m.clone().multiply(mm);
  const v = o.variant;
  const broad = v === 'phalaenopsis' ? 1.15 : v === 'vanda' ? 0.95 : v === 'cymbidium' ? 0.55 : v === 'oncidium' ? 0.45 : 0.6;
  const UPAZ = Math.PI / 2; // the flower's "up" within its face plane
  const speck = v === 'vanda' ? scaleRGB(col[1], 0.6) : pat;
  const sepal = { length: S * 0.95, width: S * (v === 'phalaenopsis' ? 0.55 : 0.4), widthAt: 0.5, tip: v === 'phalaenopsis' ? 0.2 : 0.6, cup: 0.35, curl: -0.12, colors: col, veins: 0.15, speckle: speck, speckleAmt: speck ? (v === 'vanda' ? 0.35 : 0.12) : 0 };
  // dorsal sepal (up) and two lateral sepals (down and out), all radiating in the face plane
  petal(P, sepal, at(placeMatrix(UPAZ, 1.42, S * 0.04)), sg, 1);
  for (const d of [-2.25, 2.25]) petal(P, sepal, at(placeMatrix(UPAZ + d, 1.48, S * 0.04, -S * 0.01)), sg, 2);
  // two broad petals to the sides, slightly in front of the sepals
  const pet = { length: S * 0.9, width: S * broad, widthAt: 0.62, tip: v === 'phalaenopsis' ? 0 : 0.35, base: 0.25, cup: 0.25, curl: -0.08, ruffle: v === 'oncidium' ? 0.14 : 0.03, colors: col, veins: 0.22, speckle: speck, speckleAmt: speck ? 0.15 : 0 };
  for (const d of [-1.15, 1.15]) petal(P, pet, at(placeMatrix(UPAZ + d, 1.36, S * 0.03, S * 0.02)), sg, 3);
  // labellum (lip): cupped, curled forward, pointing down, with throat colour and spots
  const lipColors: [RGB, RGB, RGB] = [mixRGB(lip, rgb('#f6d24a'), v === 'phalaenopsis' ? 0.55 : 0.2), lip, scaleRGB(lip, 1.05)];
  petal(P, { length: S * (v === 'oncidium' ? 1.05 : 0.62), width: S * (v === 'oncidium' ? 1.15 : 0.5), widthAt: v === 'oncidium' ? 0.72 : 0.6, tip: 0.1, cup: v === 'cymbidium' ? 1.8 : 1.3, curl: 0.55, tipCurl: -0.5, ruffle: 0.1, colors: lipColors, veins: 0.4, speckle: pat ?? scaleRGB(lip, 0.55), speckleAmt: 0.22 }, at(placeMatrix(-UPAZ, 1.05, S * 0.05, S * 0.06)), sg, 4);
  // column
  blob(C, S * 0.07, S * 0.16, S * 0.08, () => mixRGB(col[1], rgb('#ffffff'), 0.3), at(new THREE.Matrix4().makeTranslation(0, S * 0.12, S * 0.05).multiply(new THREE.Matrix4().makeRotationX(0.9))), 6, 4);
}

export function buildOrchid(ctx: BuildCtx, o: OrchidRecipe) {
  const { G, r } = ctx;
  const n = o.flowers;
  const upright = o.variant === 'cymbidium' || o.variant === 'oncidium' || o.variant === 'vanda';
  const len = o.size * (upright ? 0.75 : 0.85) * n;
  const pts = upright
    ? bezier(new THREE.Vector3(0, 0, 0), new THREE.Vector3(0, len * 0.5, o.size * 0.3), new THREE.Vector3(0, len, o.size * 0.5), 14)
    : cubic(new THREE.Vector3(0, 0, 0), new THREE.Vector3(0, len * 0.55, 0), new THREE.Vector3(0, len * 0.75, len * 0.35), new THREE.Vector3(0, len * 0.55, len * 0.8), 18);
  tube(G, pts, () => 0.0028, () => mixRGB(GREEN, rgb('#5a4a3a'), 0.3), 5);
  for (let i = 0; i < n; i++) {
    const t = 0.25 + (i / Math.max(1, n - 1 + 1)) * 0.75;
    const p = pointAt(pts, t);
    const side = i % 2 ? 1 : -1;
    const face = new THREE.Vector3(side * 0.35, 0.15, 1).normalize();
    const pos = p.clone().add(new THREE.Vector3(side * o.size * 0.25, -o.size * 0.15, o.size * 0.1));
    tube(G, [p, pos], () => 0.0015, () => GREEN, 3);
    // flower axis faces outward (+Z-ish); build in a frame where +Y = face
    const scale = 1 - (i / n) * (upright ? 0.15 : 0.25);
    orchidFlower(ctx, o, orient(pos, face, Math.PI, scale));
  }
  // buds at the tip
  for (let b = 0; b < 2; b++) bud(G, o.size * (0.35 - b * 0.1), mixRGB(GREEN, tones(ctx.color)[1], 0.5), orient(pointAt(pts, 0.96 + b * 0.02), new THREE.Vector3(0, 0.3, 1)));
  void r;
}

// ───────────────────────────── Tropicals ─────────────────────────────

export function buildTropical(ctx: BuildCtx, t: TropicalRecipe) {
  const { P, C, G, R, r, detail } = ctx;
  const col = tones(ctx.color);
  const a1 = rgb(t.accent ?? '#2a4fa0');
  const sg = seg(detail, 5, 8);
  const T = (x: number, y: number, z: number) => new THREE.Matrix4().makeTranslation(x, y, z);
  switch (t.variant) {
    case 'bird': {
      // horizontal beak-like spathe
      const beak = bezier(new THREE.Vector3(0, 0, 0), new THREE.Vector3(R * 0.6, R * 0.12, 0), new THREE.Vector3(R * 1.5, R * 0.02, 0), 10);
      tube(G, beak, (v) => R * 0.12 * Math.sin(Math.PI * Math.min(1, v * 1.1 + 0.08)) + 0.001, (v) => mixRGB(rgb('#3d5a2a'), rgb('#7a3a4a'), v), 8);
      for (let i = 0; i < 4; i++) {
        const x = R * (0.3 + i * 0.12);
        const m = T(x, R * 0.15, 0).multiply(new THREE.Matrix4().makeRotationZ(0.55 - i * 0.18)).multiply(new THREE.Matrix4().makeRotationX(jitter(r, 0.25)));
        petal(P, { length: R * (1.25 - i * 0.08), width: R * 0.22, widthAt: 0.4, tip: 0.9, cup: 0.8, curl: -0.1, colors: col, veins: 0.1 }, m, sg, i);
        if (i < 3) petal(P, { length: R * 0.9, width: R * 0.12, widthAt: 0.3, tip: 1, cup: 1.2, colors: [scaleRGB(a1, 0.8), a1, scaleRGB(a1, 1.2)] }, T(x + R * 0.05, R * 0.15, 0).multiply(new THREE.Matrix4().makeRotationZ(0.75 - i * 0.18)), sg, i + 5);
      }
      break;
    }
    case 'anthurium':
    case 'calla': {
      const calla = t.variant === 'calla';
      const m = calla ? placeMatrix(0, 0.12, R * 0.05, 0, 0) : placeMatrix(0, 1.38, -R * 0.55, 0, 0);
      petal(P, { length: R * (calla ? 2.0 : 1.8), width: R * (calla ? 1.7 : 1.5), widthAt: calla ? 0.62 : 0.3, base: calla ? 0.25 : 0.95, tip: 0.85, lobe: calla ? 0 : 0.3, flare: calla ? 0.75 : 0, cup: calla ? 3.0 : 0.45, curl: calla ? 0.15 : -0.1, tipCurl: calla ? -0.5 : 0, veins: calla ? 0.1 : 0.45, colors: calla ? [mixRGB(rgb('#8aa86a'), col[1], 0.4), col[1], col[2]] : col, edge: 0.05 }, m, seg(detail, 9, 10), 1);
      const sp = rgb(t.accent ?? (calla ? '#e6c040' : '#f2e8c8'));
      const spPts = calla ? [new THREE.Vector3(0, 0, 0), new THREE.Vector3(0, R * 0.6, R * 0.05), new THREE.Vector3(0, R * 1.0, R * 0.08)] : bezier(new THREE.Vector3(0, 0, 0), new THREE.Vector3(R * 0.1, R * 0.35, R * 0.15), new THREE.Vector3(R * 0.05, R * 0.75, R * 0.4), 6);
      tube(C, spPts, (v) => R * 0.07 * (1 - v * 0.5), (v) => mixRGB(sp, rgb(t.accent2 ?? '#f4e2a0'), v), 6);
      break;
    }
    case 'heliconia': {
      const axis = bezier(new THREE.Vector3(0, 0, 0), new THREE.Vector3(R * 0.1, R * 1.2, 0), new THREE.Vector3(0, R * 2.4, 0), 10);
      tube(G, axis, () => R * 0.04, () => rgb('#8a3a2a'), 5);
      for (let i = 0; i < 7; i++) {
        const tt = 0.08 + i * 0.13;
        const p = pointAt(axis, tt);
        const side = i % 2 ? 1 : -1;
        const sc = 1 - i * 0.09;
        const m = T(p.x, p.y, p.z).multiply(new THREE.Matrix4().makeRotationZ(-side * 1.1)).multiply(new THREE.Matrix4().makeScale(sc, sc, sc));
        petal(P, { length: R * 0.95, width: R * 0.38, widthAt: 0.3, tip: 0.95, cup: 2.2, curl: 0.45, colors: [col[0], col[1], mixRGB(col[2], rgb(t.accent ?? '#e8c43a'), 0.8)], veins: 0.1, edge: 0.15 }, m, sg, i);
      }
      break;
    }
    case 'protea':
    case 'banksia': {
      if (t.variant === 'banksia') {
        blob(C, R * 0.45, R * 1.0, R * 0.45, (v) => mixRGB(col[0], col[2], v), T(0, R * 0.9, 0), 14, 12, (a, v) => Math.sin(a * 18) * Math.sin(v * 40) * 0.08);
        break;
      }
      const n = Math.round(34 * Math.min(1, detail + 0.2));
      for (let i = 0; i < n; i++) {
        const tt = i / (n - 1);
        petal(P, { length: R * lerp(0.5, 1.1, tt), width: R * lerp(0.28, 0.42, tt), widthAt: 0.45, tip: 0.9, cup: 0.9, curl: 0.2, colors: [mixRGB(col[0], rgb('#e8dccc'), 0.3), col[1], mixRGB(col[2], rgb('#f0e8e0'), 0.35)], veins: 0.15, edge: 0.1 }, placeMatrix(i * GOLDEN_ANGLE, lerp(0.35, 0.95, tt), R * 0.25, R * 0.05 * (1 - tt)), sg, i);
      }
      center(ctx, { kind: 'pincushion', r: 0.4, dome: 0.45, colors: [t.accent ?? '#efe2d6', t.accent2 ?? '#2a1a22'], count: 50 });
      break;
    }
    case 'ginger': {
      const n = 22;
      for (let i = 0; i < n; i++) {
        const tt = i / (n - 1);
        petal(P, { length: R * lerp(0.7, 0.35, tt), width: R * lerp(0.6, 0.3, tt), tip: 0.2, cup: 1.4, curl: 0.4, colors: col, veins: 0.1, edge: 0.1 }, placeMatrix(i * GOLDEN_ANGLE, lerp(0.75, 0.25, tt), R * 0.3 * (1 - tt), R * 2.0 * tt), sg, i);
      }
      break;
    }
  }
}

// ───────────────────────────── Iris ─────────────────────────────

export function buildIris(ctx: BuildCtx, ir: IrisRecipe) {
  const { P, C, R, r, detail } = ctx;
  const falls = tones(ctx.color, -0.25, 0.05);
  const stds = tones(ir.standards, -0.15, 0.05);
  const beard = rgb(ir.beard);
  const sg = seg(detail, 7, 9);
  for (let i = 0; i < 3; i++) {
    const az = (i / 3) * Math.PI * 2;
    petal(P, { length: R * 1.25, width: R * 0.8, widthAt: 0.65, tip: 0.05, base: 0.25, cup: 0.3, curl: 0.4, tipCurl: -1.4, ruffle: ir.ruffle ?? 0.08, ruffleFreq: 4, colors: [mixRGB(falls[0], rgb('#f4e8d8'), 0.4), falls[1], falls[2]], veins: 0.55 }, placeMatrix(az, 0.9, R * 0.08, R * 0.1), sg, i);
    // beard
    const bm = placeMatrix(az, 1.05, R * 0.14, R * 0.18);
    blob(C, R * 0.05, R * 0.2, R * 0.04, () => beard, bm.multiply(new THREE.Matrix4().makeTranslation(0, R * 0.18, R * 0.04)), 5, 4, (a, t) => Math.sin(a * 9 + t * 20) * 0.2);
    // standards
    petal(P, { length: R * 1.15, width: R * 0.72, widthAt: 0.6, tip: 0.05, base: 0.2, cup: 1.1, curl: 0.5, ruffle: (ir.ruffle ?? 0.08) * 1.3, ruffleFreq: 4, colors: stds, veins: 0.35 }, placeMatrix(az + Math.PI / 3, 0.3, R * 0.06, R * 0.2), sg, i + 3);
    // style arms
    petal(P, { length: R * 0.6, width: R * 0.28, tip: 0.3, cup: 1.2, curl: -0.2, colors: stds }, placeMatrix(az, 0.75, R * 0.05, R * 0.25), seg(detail, 3, 4), i + 6);
  }
  void r;
}

// ───────────────────────────── Branch ─────────────────────────────

export function buildBranch(ctx: BuildCtx, b: BranchRecipe) {
  const { G, r, detail } = ctx;
  const bark = rgb(b.bark ?? '#4a3428');
  const L = b.length;
  const main = cubic(new THREE.Vector3(0, 0, 0), new THREE.Vector3(L * 0.1, L * 0.35, 0), new THREE.Vector3(-L * 0.1, L * 0.7, L * 0.05), new THREE.Vector3(L * 0.05, L, L * 0.08), 14);
  tube(G, main, (t) => 0.004 * (1 - t * 0.7), () => bark, 5);
  const twigs: THREE.Vector3[][] = [main];
  for (let k = 0; k < 3; k++) {
    const t0 = 0.3 + k * 0.2;
    const p0 = pointAt(main, t0);
    const side = k % 2 ? 1 : -1;
    const tw = bezier(p0, p0.clone().add(new THREE.Vector3(side * L * 0.12, L * 0.12, jitter(r, L * 0.05))), p0.clone().add(new THREE.Vector3(side * L * 0.22, L * 0.28, jitter(r, L * 0.1))), 6);
    tube(G, tw, (t) => 0.0025 * (1 - t * 0.7), () => bark, 4);
    twigs.push(tw);
  }
  const n = Math.max(4, Math.round(b.count * Math.min(1, 0.5 + detail * 0.5)));
  for (let i = 0; i < n; i++) {
    const tw = twigs[i % twigs.length];
    const t = 0.25 + r() * 0.75;
    const p = pointAt(tw, t);
    const dir = new THREE.Vector3(jitter(r, 1), 0.5 + r() * 0.5, 0.4 + r() * 0.8).normalize();
    const pos = p.clone().addScaledVector(dir, b.floretSize * 0.15);
    if (r() < 0.15) bud(G, b.floretSize * 0.5, mixRGB(GREEN, tones(ctx.color)[1], 0.6), orient(pos, dir));
    else floret(ctx, b.floret, b.floretSize * (0.85 + r() * 0.3), ctx.color, b.accent, orient(pos, dir, r() * 6));
    if (b.leaves && r() < 0.35) petal(G, { length: b.floretSize * 0.9, width: b.floretSize * 0.4, tip: 0.8, cup: 0.3, curl: -0.2, colors: [DARKGREEN, GREEN, GREEN] }, orient(p, new THREE.Vector3(jitter(r, 1), 0.4, jitter(r, 1)).normalize()), seg(detail, 2, 3), i);
  }
}

// ───────────────────────────── Foliage ─────────────────────────────

export function buildFoliage(ctx: BuildCtx, f: FoliageRecipe) {
  const { G, P, r, detail } = ctx;
  const col = tones(ctx.color, -0.2, 0.08);
  const L = f.length;
  const n = Math.max(3, Math.round(f.count * Math.min(1, 0.5 + detail * 0.5)));
  const sg = seg(detail, 3, 4);
  const rachis = (bend: number) => bezier(new THREE.Vector3(0, 0, 0), new THREE.Vector3(0, L * 0.55, bend * L * 0.2), new THREE.Vector3(0, L * (1 - bend * 0.25), bend * L * 0.55), 14);
  switch (f.variant) {
    case 'coins':
    case 'seeded': {
      const ax = rachis(0.25);
      tube(G, ax, (t) => 0.002 * (1 - t * 0.6), () => mixRGB(col[0], rgb('#7a5a4a'), 0.3), 4);
      for (let i = 0; i < n; i++) {
        const t = 0.1 + (i / n) * 0.88;
        const p = pointAt(ax, t);
        const s = f.leafSize * (1 - t * 0.45);
        for (const side of [-1, 1]) {
          const dir = new THREE.Vector3(side, 0.25, jitter(r, 0.6)).normalize();
          if (f.variant === 'seeded' && i % 3 === 0) {
            for (let k = 0; k < 6; k++) blob(P, s * 0.08, s * 0.08, s * 0.08, () => rgb('#3a4a3a'), new THREE.Matrix4().makeTranslation(p.x + side * s * 0.2 + jitter(r, s * 0.15), p.y + jitter(r, s * 0.15), p.z + jitter(r, s * 0.15)), 5, 3);
          } else petal(G, { length: s, width: s * 0.95, widthAt: 0.5, tip: 0, base: 0.1, cup: 0.25, curl: -0.1, colors: col, veins: 0.08, edge: 0.06 }, orient(p, dir, i + side), sg, i);
        }
      }
      break;
    }
    case 'pinnate':
    case 'palm': {
      const ax = rachis(0.45);
      tube(G, ax, (t) => 0.0018 * (1 - t * 0.7), () => col[0], 3);
      for (let i = 0; i < n; i++) {
        const t = 0.12 + (i / n) * 0.86;
        const p = pointAt(ax, t);
        const s = f.leafSize * Math.sin(Math.PI * (0.15 + t * 0.85)) * (f.variant === 'palm' ? 1.4 : 1);
        for (const side of [-1, 1]) {
          const dir = new THREE.Vector3(side, f.variant === 'palm' ? 0.5 : 0.35, 0.15).normalize();
          petal(G, { length: s, width: s * (f.variant === 'palm' ? 0.12 : 0.32), widthAt: 0.35, tip: 0.8, cup: 0.3, curl: 0.2, ruffle: f.variant === 'pinnate' ? 0.25 : 0, ruffleFreq: 6, colors: col, veins: 0.05 }, orient(p, dir, side * 0.4), sg, i);
        }
      }
      break;
    }
    case 'ivy':
    case 'lanceAlt': {
      const ax = rachis(f.variant === 'ivy' ? 0.8 : 0.2);
      tube(G, ax, () => 0.0016, () => (f.variant === 'ivy' ? rgb('#5a4a2a') : col[0]), 3);
      for (let i = 0; i < n; i++) {
        const t = 0.08 + (i / n) * 0.9;
        const p = pointAt(ax, t);
        const side = i % 2 ? 1 : -1;
        const s = f.leafSize * (1 - t * 0.3);
        const dir = new THREE.Vector3(side, 0.6, 0.25 + jitter(r, 0.3)).normalize();
        if (f.variant === 'ivy') petal(G, { length: s, width: s * 1.05, widthAt: 0.3, base: 0.8, tip: 0.9, cup: 0.15, ruffle: 0.35, ruffleFreq: 2.5, colors: [col[0], col[1], mixRGB(col[2], rgb('#c8d8a0'), 0.15)], veins: 0.5 }, orient(p, dir, side), sg, i);
        else petal(G, { length: s, width: s * 0.22, widthAt: 0.45, tip: 0.85, cup: 0.35, curl: -0.1, colors: col, veins: 0.05, edge: 0.1 }, orient(p, dir, side * 0.6), sg, i);
      }
      break;
    }
    case 'plume': {
      const ax = rachis(0.3);
      tube(G, ax, () => 0.002, () => rgb('#c8b88a'), 3);
      for (let i = 0; i < n * 3; i++) {
        const t = 0.4 + (i / (n * 3)) * 0.6;
        const p = pointAt(ax, t);
        const az = i * GOLDEN_ANGLE;
        const len = f.leafSize * Math.sin(Math.PI * (t - 0.35) / 0.68);
        const tip = p.clone().add(new THREE.Vector3(Math.cos(az) * len * 0.6, len * 0.8, Math.sin(az) * len * 0.6));
        const pts = bezier(p, p.clone().lerp(tip, 0.5).add(new THREE.Vector3(0, len * 0.1, 0)), tip, 4);
        const wd = pts.map(() => new THREE.Vector3(-Math.sin(az), 0, Math.cos(az)));
        strip(P, pts, wd, (v) => len * 0.12 * (1 - v * 0.6), (v) => mixRGB(col[0], col[2], v), 1);
      }
      break;
    }
    case 'grass':
    case 'wheat':
    case 'bunny': {
      for (let i = 0; i < n; i++) {
        const az = i * GOLDEN_ANGLE;
        const lean = 0.15 + r() * 0.35;
        const len = L * (0.75 + r() * 0.35);
        const tip = new THREE.Vector3(Math.cos(az) * len * lean, len, Math.sin(az) * len * lean);
        const pts = bezier(new THREE.Vector3(0, 0, 0), new THREE.Vector3(tip.x * 0.2, len * 0.6, tip.z * 0.2), tip, 8);
        if (f.variant === 'grass') {
          const wd = pts.map(() => new THREE.Vector3(-Math.sin(az), 0, Math.cos(az)));
          strip(G, pts, wd, (v) => f.leafSize * (1 - v * 0.9), (v) => mixRGB(col[0], col[2], v), 1);
        } else {
          tube(G, pts, () => 0.0012, () => mixRGB(col[0], rgb('#c8b07a'), 0.6), 3);
          const dir = tip.clone().sub(pts[6]).normalize();
          if (f.variant === 'bunny') blob(P, f.leafSize * 0.3, f.leafSize * 0.55, f.leafSize * 0.3, (v) => mixRGB(col[1], col[2], v), orient(tip, dir), 8, 6, (a, v) => Math.sin(a * 11) * Math.sin(v * 13) * 0.05);
          else {
            for (let k = 0; k < 12; k++) {
              const pp = tip.clone().addScaledVector(dir, (k / 12) * f.leafSize * 1.2);
              blob(P, f.leafSize * 0.08, f.leafSize * 0.14, f.leafSize * 0.06, () => col[1], orient(pp, dir.clone().add(new THREE.Vector3(k % 2 ? 0.4 : -0.4, 0, 0)).normalize()), 5, 3);
            }
          }
        }
      }
      break;
    }
    case 'monstera': {
      tube(G, rachis(0.3), () => 0.003, () => col[0], 4);
      petal(G, { length: f.leafSize, width: f.leafSize * 0.9, widthAt: 0.4, base: 0.7, tip: 0.6, cup: -0.2, ruffle: 0.3, ruffleFreq: 7, colors: col, veins: 0.4 }, orient(pointAt(rachis(0.3), 1), new THREE.Vector3(0, 0.6, 1).normalize()), seg(detail, 8, 8), 1);
      break;
    }
  }
  void lathe;
}
