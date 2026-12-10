import * as THREE from 'three';
import { blob, lathe, mixRGB, petal, placeMatrix, rgb, scaleRGB, stamens, strip, tube, bezier, type RGB, type Seg, type PetalShape } from './geo';
import { GOLDEN_ANGLE, jitter, lerp, smoothstep } from './rng';
import type { CenterSpec, RayRecipe, RoseRecipe, Whorl, WhorlRecipe, PetalSpec } from './types';
import { tones, GREEN, DARKGREEN, type FloretCtx } from './florets';

export interface BuildCtx extends FloretCtx {
  color: string;
  R: number; // head radius (m)
}

export const seg = (detail: number, cols: number, rows: number): Seg => ({ cols: Math.max(2, Math.round(cols * detail)), rows: Math.max(3, Math.round(rows * detail)) });

export function shapeFrom(p: PetalSpec, R: number, colors: [RGB, RGB, RGB], extra: Partial<PetalShape> = {}): PetalShape {
  return {
    length: p.len * R,
    width: p.width * R,
    widthAt: p.widthAt,
    tip: p.tip,
    base: p.base,
    cup: p.cup,
    curl: p.curl,
    tipCurl: p.tipCurl,
    twist: p.twist,
    ruffle: p.ruffle,
    ruffleFreq: p.ruffleFreq,
    notch: p.notch,
    fringe: p.fringe,
    fringeFreq: p.fringeFreq,
    groove: p.groove,
    veins: p.veins,
    edge: p.edge,
    colors,
    ...extra,
  };
}

/** Writes one whorl of petals. */
export function whorl(ctx: BuildCtx, w: Whorl, idx: number, extra: Partial<PetalShape> = {}, colorsOverride?: [RGB, RGB, RGB], domeAt?: (r: number) => number) {
  const { r, R, P, detail } = ctx;
  const colors = colorsOverride ?? tones(w.color ?? ctx.color);
  const sg = seg(detail, w.width > 0.5 ? 8 : w.width > 0.2 ? 6 : 3, w.len > 0.9 ? 12 : 9);
  const jit = w.jitter ?? 0.04;
  for (let k = 0; k < w.count; k++) {
    const az = ((k + (w.offset ?? idx * 0.5)) / w.count) * Math.PI * 2 + jitter(r, jit * Math.PI * 2 / Math.max(3, w.count));
    const lj = 1 + jitter(r, 0.07);
    const shape = shapeFrom(w, R, colors, extra);
    shape.length *= lj;
    shape.curl = (shape.curl ?? 0) + jitter(r, 0.1);
    shape.twist = (shape.twist ?? 0) + jitter(r, 0.12);
    const attachR = (w.attach ?? 0.12) * R;
    const h = (w.height ?? 0) * R + (domeAt ? domeAt(attachR) : 0);
    const m = placeMatrix(az, w.open + jitter(r, 0.06), attachR, h, (w.roll ?? 0) + jitter(r, 0.05));
    petal(P, shape, m, sg, k + idx * 17);
  }
}

/** Green bracts/sepals under a head (phyllaries, rose sepals). */
export function calyx(ctx: BuildCtx, n: number, len: number, width: number, open: number, height = 0, color: RGB = GREEN) {
  const { G, R, r, detail } = ctx;
  for (let i = 0; i < n; i++) {
    const az = (i / n) * Math.PI * 2 + r() * 0.4;
    petal(G, { length: len * R, width: width * R, tip: 0.85, widthAt: 0.35, cup: 0.4, curl: -0.3, colors: [scaleRGB(color, 0.8), color, mixRGB(color, rgb('#9aa86a'), 0.3)], veins: 0.1 }, placeMatrix(az, open + jitter(r, 0.15), R * 0.1, height * R), seg(detail, 2, 3), i);
  }
}

// ───────────────────────────── Centres ─────────────────────────────

export function center(ctx: BuildCtx, c: CenterSpec) {
  const { R, P, C, G, r, detail } = ctx;
  const cr = (c.r ?? 0.3) * R;
  const dome = (c.dome ?? 0.1) * R;
  const cols = (c.colors ?? []).map(rgb);
  const ident = new THREE.Matrix4();
  const T = (x: number, y: number, z: number) => new THREE.Matrix4().makeTranslation(x, y, z);
  switch (c.kind) {
    case 'florets':
    case 'button': {
      const n = Math.round((c.count ?? (c.kind === 'button' ? 160 : 420)) * Math.min(1.2, detail));
      const inner = cols[0] ?? rgb('#3b2414');
      const mid = cols[1] ?? rgb('#4a2c16');
      const outer = cols[2] ?? rgb('#a9802e');
      // dark receptacle
      lathe(C, [[0, dome + cr * 0.02], [cr * 0.5, dome * 0.8], [cr * 0.9, dome * 0.25], [cr, 0]], 16, () => scaleRGB(mid, 0.7));
      const fr = (cr * 1.05) / Math.sqrt(n);
      for (let i = 0; i < n; i++) {
        const t = Math.sqrt((i + 0.5) / n);
        const rr = cr * t;
        const th = i * GOLDEN_ANGLE;
        const y = dome * (1 - t * t) + cr * 0.01;
        let col: RGB;
        if (c.kind === 'button') col = t < 0.4 ? mixRGB(inner, mid, t / 0.4) : mixRGB(mid, outer, (t - 0.4) / 0.6);
        else if (t < 0.28) col = mixRGB(rgb('#4c4a1c'), inner, t / 0.28);
        else if (t < 0.78) col = mixRGB(inner, mid, (t - 0.28) / 0.5);
        else col = mixRGB(mid, outer, smoothstep(0.78, 0.98, t));
        col = scaleRGB(col, 0.85 + r() * 0.3);
        const h = c.kind === 'button' ? 0.9 : t < 0.78 ? 1.1 : 1.6;
        blob(C, fr * 0.62, fr * h * 0.8, fr * 0.62, () => col, T(Math.cos(th) * rr, y, Math.sin(th) * rr), 5, 2);
      }
      break;
    }
    case 'cone': {
      const base = cols[0] ?? rgb('#6a3a1a');
      const tipc = cols[1] ?? rgb('#c46a1e');
      const h = (c.dome ?? 0.45) * R;
      const n = Math.round((c.count ?? 160) * detail);
      lathe(C, [[0, h], [cr * 0.45, h * 0.85], [cr * 0.85, h * 0.4], [cr, 0]], 14, () => scaleRGB(base, 0.6));
      for (let i = 0; i < n; i++) {
        const t = Math.sqrt((i + 0.5) / n);
        const th = i * GOLDEN_ANGLE;
        const rr = cr * t;
        const y = h * (1 - t * t * 0.95);
        const nrm = new THREE.Vector3(Math.cos(th) * t, 0.6, Math.sin(th) * t).normalize();
        const p0 = new THREE.Vector3(Math.cos(th) * rr, y, Math.sin(th) * rr);
        const p1 = p0.clone().addScaledVector(nrm, cr * 0.18);
        tube(C, [p0, p1], (v) => cr * 0.05 * (1 - v * 0.9), (v) => mixRGB(base, tipc, v), 3);
      }
      break;
    }
    case 'tuft':
    case 'dome': {
      const c0 = cols[0] ?? rgb('#e3b23c');
      const c1 = cols[1] ?? scaleRGB(c0, 0.7);
      blob(C, cr, dome, cr, (t) => mixRGB(c1, c0, t), ident, 10, 5, (a, t) => (t > 0.5 ? Math.sin(a * 13) * Math.sin(t * 20) * 0.04 : 0));
      if (c.kind === 'tuft') stamens(C, c.count ?? 18, (c.len ?? 0.35) * R, 0.7, cols[2] ?? c0, cols[3] ?? rgb('#7a4a14'), r, T(0, dome * 0.5, 0), 0.1);
      break;
    }
    case 'stamens': {
      stamens(C, Math.round((c.count ?? 30) * Math.min(1, detail + 0.2)), (c.len ?? 0.4) * R, c.dome ?? 0.6, cols[0] ?? rgb('#f1e3a8'), cols[1] ?? rgb('#d9a43a'), r, ident, 0.1);
      if (cols[2]) blob(C, cr * 0.5, cr * 0.3, cr * 0.5, () => cols[2], ident, 7, 4);
      break;
    }
    case 'lily': {
      const fil = cols[0] ?? rgb('#d9dcb0');
      const anth = cols[1] ?? rgb('#7a3a18');
      const L = (c.len ?? 0.9) * R;
      for (let i = 0; i < 6; i++) {
        const az = (i / 6) * Math.PI * 2 + r() * 0.3;
        const tip = new THREE.Vector3(Math.cos(az) * L * 0.42, L, Math.sin(az) * L * 0.42);
        tube(C, bezier(new THREE.Vector3(0, 0, 0), new THREE.Vector3(tip.x * 0.2, L * 0.6, tip.z * 0.2), tip, 6), () => L * 0.012, () => fil, 3);
        const am = T(tip.x, tip.y, tip.z).multiply(new THREE.Matrix4().makeRotationY(-az)).multiply(new THREE.Matrix4().makeRotationX(Math.PI / 2));
        blob(C, L * 0.03, L * 0.09, L * 0.02, () => anth, am, 5, 3);
      }
      const style = bezier(new THREE.Vector3(0, 0, 0), new THREE.Vector3(0, L * 0.6, L * 0.05), new THREE.Vector3(0, L * 1.08, L * 0.12), 6);
      tube(C, style, () => L * 0.016, () => mixRGB(fil, rgb('#a7b07a'), 0.4), 4);
      blob(C, L * 0.045, L * 0.035, L * 0.045, () => rgb('#b9c48a'), T(0, L * 1.1, L * 0.12), 6, 3, (a) => Math.cos(a * 3) * 0.2);
      break;
    }
    case 'poppy': {
      const cap = cols[0] ?? rgb('#9fae8a');
      const ring = cols[1] ?? rgb('#1d1a20');
      blob(C, cr * 0.55, cr * 0.6, cr * 0.55, (t) => mixRGB(scaleRGB(cap, 0.8), cap, t), T(0, cr * 0.45, 0), 10, 6);
      // stigmatic disc with rays
      lathe(C, [[0, cr * 1.08], [cr * 0.55, cr * 1.02], [cr * 0.62, cr * 0.98]], 12, (_t, a) => (Math.cos(a * 8) > 0.6 ? scaleRGB(ring, 1.2) : mixRGB(cap, rgb('#6b5a7a'), 0.4)));
      stamens(C, Math.round(70 * Math.min(1, detail)), cr * 0.9, 0.95, ring, scaleRGB(ring, 1.3), r, ident, 0.12);
      break;
    }
    case 'anemone': {
      const dark = cols[0] ?? rgb('#15121c');
      blob(C, cr * 0.55, cr * 0.42, cr * 0.55, () => dark, T(0, cr * 0.25, 0), 10, 6, (a, t) => (t > 0.5 ? Math.sin(a * 17) * Math.sin(t * 25) * 0.08 : 0));
      stamens(C, Math.round(48 * Math.min(1, detail + 0.2)), cr * 1.05, 1.05, scaleRGB(dark, 1.4), cols[1] ?? scaleRGB(dark, 2), r, ident, 0.1);
      break;
    }
    case 'pod': {
      const pod = cols[0] ?? rgb('#d9cf6a');
      const st = cols[1] ?? rgb('#f0c94a');
      lathe(C, [[cr * 0.25, 0], [cr * 0.55, dome * 0.5], [cr * 0.75, dome], [cr * 0.6, dome * 1.05], [0, dome * 1.05]], 16, (t, a) => {
        if (t > 0.75) {
          const holes = Math.cos(a * 7) * Math.cos(t * 26) > 0.75;
          return holes ? scaleRGB(pod, 0.55) : pod;
        }
        return mixRGB(rgb('#a3b25a'), pod, t);
      });
      stamens(C, Math.round(60 * Math.min(1, detail)), cr * 0.75, 1.1, st, rgb('#e6b43a'), r, T(0, dome * 0.2, 0), 0.08);
      break;
    }
    case 'column': {
      const colc = cols[0] ?? tones(ctx.color)[0];
      const L = (c.len ?? 1.1) * R;
      const pts = bezier(new THREE.Vector3(0, 0, 0), new THREE.Vector3(0, L * 0.5, L * 0.08), new THREE.Vector3(0, L, L * 0.22), 8);
      tube(C, pts, (t) => L * 0.03 * (1 - t * 0.3), () => colc, 5);
      for (let i = 0; i < 26; i++) {
        const t = 0.55 + (i / 26) * 0.38;
        const p = pts[Math.round(t * 8)];
        const az = i * GOLDEN_ANGLE;
        blob(C, L * 0.018, L * 0.018, L * 0.018, () => cols[1] ?? rgb('#f2c23a'), T(p.x + Math.cos(az) * L * 0.05, p.y, p.z + Math.sin(az) * L * 0.05), 4, 2);
      }
      for (let i = 0; i < 5; i++) {
        const az = (i / 5) * Math.PI * 2;
        blob(C, L * 0.025, L * 0.025, L * 0.025, () => cols[2] ?? rgb('#a0152a'), T(Math.cos(az) * L * 0.05, L * 1.02, L * 0.22 + Math.sin(az) * L * 0.05), 5, 3);
      }
      break;
    }
    case 'corona': {
      const cc = cols[0] ? cols[0] : tones(ctx.color)[1];
      const L = (c.len ?? 0.55) * R;
      const rr = cr;
      const ruf = c.ruffle ?? 0.12;
      lathe(
        P,
        [[rr * 0.35, 0], [rr * 0.55, L * 0.3], [rr * 0.7, L * 0.7], [rr * 0.95, L * 0.95], [rr * 1.15, L]],
        Math.max(14, Math.round(22 * detail)),
        (t) => mixRGB(scaleRGB(cc, 0.75), t > 0.9 && cols[1] ? cols[1] : cc, t),
        ident,
        (a, t) => (t > 0.7 ? Math.sin(a * 12) * ruf * (t - 0.7) * 3 : 0),
      );
      // inner wall (render both sides via DoubleSide; add stamens deep inside)
      stamens(C, 6, L * 0.6, 0.15, rgb('#efe4a0'), rgb('#e0b030'), r, ident, 0.15);
      break;
    }
    case 'filaments': {
      const bands = cols.length ? cols : [rgb('#4b2a6a'), rgb('#f4f0f6'), rgb('#6a3a9a')];
      const n = Math.round((c.count ?? 70) * Math.min(1, detail + 0.2));
      const L = (c.len ?? 0.85) * R;
      for (let i = 0; i < n; i++) {
        const az = (i / n) * Math.PI * 2 + r() * 0.05;
        const dir = new THREE.Vector3(Math.cos(az), 0.08, Math.sin(az));
        const pts = bezier(new THREE.Vector3(0, R * 0.04, 0), dir.clone().multiplyScalar(L * 0.5).add(new THREE.Vector3(0, R * 0.08, 0)), dir.clone().multiplyScalar(L).add(new THREE.Vector3(0, (r() - 0.3) * R * 0.08, 0)), 6);
        const wd = pts.map(() => new THREE.Vector3(-Math.sin(az), 0, Math.cos(az)));
        strip(C, pts, wd, () => R * 0.012, (t) => (t < 0.3 ? bands[0] : t < 0.6 ? bands[1] : bands[2]), 1);
      }
      // androgynophore with 5 anthers & 3 stigmas
      tube(C, [new THREE.Vector3(0, 0, 0), new THREE.Vector3(0, R * 0.35, 0)], () => R * 0.04, () => rgb('#b5c47a'), 5);
      for (let i = 0; i < 5; i++) {
        const az = (i / 5) * Math.PI * 2;
        blob(C, R * 0.08, R * 0.03, R * 0.04, () => rgb('#d8c25a'), T(Math.cos(az) * R * 0.12, R * 0.32, Math.sin(az) * R * 0.12).multiply(new THREE.Matrix4().makeRotationY(-az)), 5, 3);
      }
      for (let i = 0; i < 3; i++) {
        const az = (i / 3) * Math.PI * 2 + 0.5;
        tube(C, bezier(new THREE.Vector3(0, R * 0.35, 0), new THREE.Vector3(Math.cos(az) * R * 0.05, R * 0.48, Math.sin(az) * R * 0.05), new THREE.Vector3(Math.cos(az) * R * 0.14, R * 0.5, Math.sin(az) * R * 0.14), 4), () => R * 0.012, () => rgb('#5a3a2a'), 3);
        blob(C, R * 0.03, R * 0.02, R * 0.03, () => rgb('#4a2a1a'), T(Math.cos(az) * R * 0.14, R * 0.5, Math.sin(az) * R * 0.14), 4, 2);
      }
      break;
    }
    case 'eye': {
      const e = cols[0] ?? rgb('#f2d24a');
      lathe(C, [[0, cr * 0.15], [cr * 0.6, cr * 0.1], [cr, 0.0]], 10, () => e);
      break;
    }
    case 'pincushion': {
      const base = cols[0] ?? tones(ctx.color)[1];
      const pin = cols[1] ?? rgb('#f4f0e8');
      blob(C, cr, dome, cr, (t) => mixRGB(scaleRGB(base, 0.7), base, t), ident, 10, 5, (a, t) => (t > 0.5 ? Math.sin(a * 15) * Math.sin(t * 22) * 0.06 : 0));
      const n = Math.round((c.count ?? 40) * detail);
      for (let i = 0; i < n; i++) {
        const t = Math.sqrt((i + 0.5) / n);
        const th = i * GOLDEN_ANGLE;
        const p0 = new THREE.Vector3(Math.cos(th) * cr * t * 0.9, dome * (1 - t * t) * 0.9, Math.sin(th) * cr * t * 0.9);
        const p1 = p0.clone().add(new THREE.Vector3(p0.x * 0.4, cr * 0.35, p0.z * 0.4));
        tube(C, [p0, p1], () => cr * 0.02, () => pin, 3);
        blob(C, cr * 0.04, cr * 0.04, cr * 0.04, () => pin, T(p1.x, p1.y, p1.z), 4, 2);
      }
      break;
    }
    case 'none':
    default:
      void G;
      void DARKGREEN;
  }
}

// ───────────────────────────── Families ─────────────────────────────

export function buildRay(ctx: BuildCtx, rc: RayRecipe) {
  const { R, r } = ctx;
  const cr = (rc.center.r ?? 0.3) * R;
  const dome = (rc.center.dome ?? 0.1) * R;
  const domeAt = (rr: number) => Math.max(0, dome * (1 - (rr / cr) ** 2) * 0.6);
  calyx(ctx, Math.max(8, Math.round(rc.layers[0].count * 0.8)), 0.36, 0.14, 1.95, -0.02);
  rc.layers.forEach((L, i) => whorl(ctx, { attach: (cr / R) * 0.92, ...L }, i, {}, undefined, domeAt));
  if (rc.doubled) {
    const d = rc.doubled;
    const L0 = rc.layers[rc.layers.length - 1];
    for (let k = 1; k <= d.layers; k++) {
      const t = k / (d.layers + 1);
      const w: Whorl = {
        ...L0,
        count: Math.max(5, Math.round(d.count * (1 - t * 0.45))),
        len: L0.len * (1 - t * d.shrink),
        width: L0.width * (1 - t * d.shrink * 0.6),
        open: lerp(L0.open, d.close, t),
        cup: lerp(L0.cup ?? 0.3, d.cup ?? 1.2, t),
        curl: lerp(L0.curl ?? 0, 0.5, t),
        attach: (cr / R) * (1 - t) * 0.9,
        height: t * 0.25,
        offset: k * 0.37,
        jitter: 0.1,
      };
      whorl(ctx, w, k + 3, {}, tones(L0.color ?? ctx.color, -0.25 - t * 0.1, 0.02));
    }
  }
  center(ctx, rc.center);
  void r;
}

export function buildRose(ctx: BuildCtx, rc: RoseRecipe) {
  const { R, r, P, detail } = ctx;
  const N = Math.max(5, Math.round(rc.count * Math.min(1, 0.55 + detail * 0.45)));
  const outer = tones(ctx.color, -0.12, 0.08);
  const innerC = rgb(rc.innerColor ?? ctx.color);
  const sg = seg(detail, 8, 10);
  for (let i = 0; i < N; i++) {
    const t = N === 1 ? 1 : i / (N - 1);
    const ws = rc.whorlSize;
    const az = ws ? ((i % ws) + Math.floor(i / ws) * 0.5) / ws * Math.PI * 2 + jitter(r, 0.08) : i * GOLDEN_ANGLE + jitter(r, 0.06);
    const tp = Math.pow(t, rc.openPow ?? 1.4);
    const open = lerp(rc.innerOpen, rc.outerOpen, tp) + jitter(r, 0.05);
    const glob = (rc.globular ?? 0) * Math.sin(t * Math.PI) * R * 0.1;
    const shape: PetalShape = {
      length: lerp(rc.len[0], rc.len[1], t) * R * (1 + jitter(r, 0.06)),
      width: lerp(rc.width[0], rc.width[1], t) * R,
      widthAt: 0.66,
      tip: rc.tip ?? 0.0,
      base: 0.42,
      cup: lerp(rc.cup[0], rc.cup[1], t),
      curl: rc.curl ? lerp(rc.curl[0], rc.curl[1], t) : 0.1,
      tipCurl: -(rc.reflex ?? 0) * t * t,
      ruffle: (rc.ruffle ?? 0) * (0.4 + t * 0.6),
      ruffleFreq: 3.5,
      fringe: rc.fringe,
      fringeFreq: 11,
      colors: [mixRGB(scaleRGB(innerC, 0.78), outer[0], t), mixRGB(scaleRGB(innerC, 0.92), outer[1], t), mixRGB(innerC, outer[2], t)],
      veins: 0.12,
      edge: 0.05,
    };
    const m = placeMatrix(az, open, R * 0.03 + R * 0.08 * t, R * 0.12 * (1 - t) + glob - R * 0.04 * t, jitter(r, 0.1));
    petal(P, shape, m, sg, i);
  }
  if (rc.center) center(ctx, rc.center);
  if (rc.sepals) calyx(ctx, rc.sepals, 0.55, 0.16, 2.05, -0.03);
}

export function buildWhorl(ctx: BuildCtx, wr: WhorlRecipe) {
  const extra: Partial<PetalShape> = {};
  if (wr.blotch) {
    extra.blotch = rgb(wr.blotch);
    extra.blotchSize = wr.blotchSize ?? 0.25;
  }
  if (wr.speckle) {
    extra.speckle = rgb(wr.speckle);
    extra.speckleAmt = wr.speckleAmt ?? 0.18;
  }
  wr.whorls.forEach((w, i) => {
    let cols = tones(w.color ?? ctx.color);
    if (wr.throat) cols = [rgb(wr.throat), mixRGB(rgb(wr.throat), cols[1], 0.75), cols[2]];
    whorl(ctx, w, i, extra, cols);
  });
  wr.centers.forEach((c) => center(ctx, c));
}
