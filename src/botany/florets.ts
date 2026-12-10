import * as THREE from 'three';
import { Acc, blob, lathe, mixRGB, petal, placeMatrix, rgb, scaleRGB, tube, bezier, type RGB, type Seg } from './geo';
import type { FloretKind } from './types';
import type { Rng } from './rng';

export interface FloretCtx {
  P: Acc; // petals
  C: Acc; // centres / reproductive parts
  G: Acc; // green parts
  r: Rng;
  detail: number;
}

const segFor = (detail: number, cols = 3, rows = 3): Seg => ({ cols: Math.max(2, Math.round(cols * detail)), rows: Math.max(2, Math.round(rows * detail)) });

export function tones(hex: string, baseShift = -0.18, tipShift = 0.06): [RGB, RGB, RGB] {
  const c = rgb(hex);
  return [scaleRGB(c, 1 + baseShift), c, scaleRGB(c, 1 + tipShift)];
}

const GREEN = rgb('#5d7a3a');
const DARKGREEN = rgb('#3f5a2a');

/**
 * A small flower in local space: axis +Y, base at origin, overall size ≈ `s` metres.
 * `m` places the floret in head space.
 */
export function floret(ctx: FloretCtx, kind: FloretKind, s: number, color: string, accent: string | undefined, m: THREE.Matrix4) {
  const { P, C, G, r, detail } = ctx;
  const col = tones(color);
  const acc = accent ? rgb(accent) : rgb('#f3e3a0');
  const seg = segFor(detail);
  const R = s / 2;
  const at = (mm: THREE.Matrix4) => m.clone().multiply(mm);
  switch (kind) {
    case 'star':
    case 'tiny': {
      const n = kind === 'tiny' ? 5 : 5;
      for (let i = 0; i < n; i++) petal(P, { length: R, width: R * 0.75, widthAt: 0.6, tip: 0.1, cup: 0.3, curl: -0.1, colors: [mixRGB(col[0], acc, 0.35), col[1], col[2]], veins: 0.1 }, at(placeMatrix((i / n) * Math.PI * 2, 1.3, R * 0.05)), seg, i);
      blob(C, R * 0.18, R * 0.12, R * 0.18, () => acc, at(new THREE.Matrix4().makeTranslation(0, R * 0.05, 0)), 6, 3);
      break;
    }
    case 'blossom': {
      for (let i = 0; i < 5; i++) petal(P, { length: R, width: R * 0.95, widthAt: 0.65, tip: 0, notch: 0.12, cup: 0.5, curl: 0.15, colors: [mixRGB(col[0], rgb('#ffffff'), 0.2), col[1], mixRGB(col[2], rgb('#ffffff'), 0.4)], veins: 0.15 }, at(placeMatrix((i / 5) * Math.PI * 2 + r() * 0.2, 1.15, R * 0.05, 0, 0.1)), seg, i);
      stampRing(C, 14, R * 0.45, rgb('#f0e6d0'), acc, r, m);
      break;
    }
    case 'bell':
    case 'urn':
    case 'snowdrop': {
      // pendant bell: tepals open slightly, flared tips
      const n = kind === 'snowdrop' ? 3 : 6;
      const flare = kind === 'urn' ? 0.6 : -0.9;
      const open = kind === 'urn' ? 0.12 : 0.32;
      for (let i = 0; i < n; i++) petal(P, { length: s * (kind === 'snowdrop' ? 0.75 : 0.65), width: s * (kind === 'snowdrop' ? 0.45 : 0.42), widthAt: 0.6, tip: 0.4, cup: 1.1, curl: kind === 'urn' ? 0.3 : 0.1, tipCurl: flare, colors: col, veins: 0.18 }, at(placeMatrix((i / n) * Math.PI * 2, open, s * 0.06)), seg, i);
      if (kind === 'urn') blob(P, s * 0.3, s * 0.4, s * 0.3, (t) => mixRGB(col[0], col[1], t), at(new THREE.Matrix4().makeTranslation(0, s * 0.3, 0)), 8, 5);
      if (kind === 'snowdrop') {
        for (let i = 0; i < 3; i++) petal(P, { length: s * 0.35, width: s * 0.3, cup: 1.4, tip: 0, notch: 0.15, colors: [rgb('#f4f6ee'), rgb('#f4f6ee'), rgb('#7fa860')] }, at(placeMatrix((i / 3) * Math.PI * 2 + Math.PI / 3, 0.15, s * 0.03)), seg, i);
      }
      blob(G, s * 0.12, s * 0.1, s * 0.12, () => GREEN, m, 6, 3);
      break;
    }
    case 'lip': {
      // snapdragon: puffy closed two-lipped tube
      blob(P, s * 0.28, s * 0.45, s * 0.3, (t) => mixRGB(col[0], col[1], t), at(new THREE.Matrix4().makeTranslation(0, s * 0.4, 0)), 8, 5);
      blob(P, s * 0.3, s * 0.18, s * 0.26, () => col[2], at(new THREE.Matrix4().makeTranslation(0, s * 0.82, s * 0.08)), 8, 4);
      blob(C, s * 0.14, s * 0.08, s * 0.1, () => acc, at(new THREE.Matrix4().makeTranslation(0, s * 0.74, s * 0.22)), 5, 3);
      break;
    }
    case 'pea': {
      // sweet pea / lupine: standard + wings + keel
      petal(P, { length: s * 0.55, width: s * 0.75, widthAt: 0.7, tip: 0, cup: 0.4, ruffle: 0.12, ruffleFreq: 4, curl: -0.5, colors: col, veins: 0.3 }, at(placeMatrix(0, 0.3, 0, s * 0.1, 0)), seg, 1);
      petal(P, { length: s * 0.4, width: s * 0.3, cup: 0.9, colors: col }, at(placeMatrix(Math.PI * 0.75, 0.9, 0, s * 0.1)), seg, 2);
      petal(P, { length: s * 0.4, width: s * 0.3, cup: 0.9, colors: col }, at(placeMatrix(-Math.PI * 0.75, 0.9, 0, s * 0.1)), seg, 3);
      blob(P, s * 0.1, s * 0.22, s * 0.12, () => col[0], at(new THREE.Matrix4().makeRotationZ(-0.9).premultiply(new THREE.Matrix4().makeTranslation(s * 0.05, s * 0.14, s * 0.08))), 5, 3);
      break;
    }
    case 'tube': {
      // foxglove: flared tube with speckled throat
      const sp = rgb(accent ?? '#5a2340');
      lathe(
        P,
        [
          [s * 0.12, 0],
          [s * 0.22, s * 0.3],
          [s * 0.3, s * 0.65],
          [s * 0.38, s * 0.9],
          [s * 0.46, s * 1.0],
        ],
        Math.max(7, Math.round(10 * detail)),
        (t, a) => {
          const spot = t > 0.4 && Math.sin(a * 9) * Math.sin(t * 30) > 0.7 && Math.cos(a) > 0.2;
          return spot ? sp : mixRGB(col[0], col[2], t);
        },
        m,
        (a, t) => (t > 0.8 ? Math.cos(a * 5) * 0.08 : 0),
      );
      break;
    }
    case 'funnel':
    case 'trumpet6': {
      const open = kind === 'funnel' ? 0.75 : 0.5;
      for (let i = 0; i < 6; i++)
        petal(P, { length: s * 0.6, width: s * 0.4, widthAt: 0.6, tip: 0.35, cup: 0.6, curl: 0.15, tipCurl: kind === 'trumpet6' ? -0.6 : -0.2, ruffle: 0.05, colors: [mixRGB(col[0], acc, 0.5), col[1], col[2]], veins: 0.2 }, at(placeMatrix((i / 6) * Math.PI * 2 + (i % 2) * 0.1, open + (i % 2) * 0.08, s * 0.05, (i % 2) * s * 0.02)), seg, i);
      stampRing(C, 3, s * 0.35, rgb('#f2ecd8'), rgb('#c9a24a'), r, m, 0.4);
      break;
    }
    case 'lavender': {
      blob(G, s * 0.22, s * 0.38, s * 0.22, () => mixRGB(col[0], rgb('#6b6a8a'), 0.4), at(new THREE.Matrix4().makeTranslation(0, s * 0.35, 0)), 5, 3);
      petal(P, { length: s * 0.45, width: s * 0.4, tip: 0, cup: 0.5, colors: col }, at(placeMatrix(r() * 6, 0.7, 0, s * 0.6)), segFor(detail, 2, 2), 0);
      break;
    }
    case 'cup4': {
      // hydrangea sterile floret: 4 broad sepals
      for (let i = 0; i < 4; i++) petal(P, { length: R, width: R * 0.95, widthAt: 0.55, tip: 0.05, cup: 0.25, curl: -0.1, ruffle: 0.05, colors: [mixRGB(col[0], rgb('#e8f0d8'), 0.3), col[1], col[2]], veins: 0.25, edge: 0.06 }, at(placeMatrix((i / 4) * Math.PI * 2 + r() * 0.3, 1.25 + r() * 0.15, R * 0.03)), seg, i);
      blob(C, R * 0.08, R * 0.06, R * 0.08, () => acc, m, 5, 3);
      break;
    }
    case 'spur': {
      for (let i = 0; i < 5; i++) petal(P, { length: R, width: R * 0.7, widthAt: 0.55, tip: 0.2, cup: 0.3, colors: col, veins: 0.2 }, at(placeMatrix((i / 5) * Math.PI * 2, 1.35, R * 0.05)), seg, i);
      blob(C, R * 0.22, R * 0.15, R * 0.22, () => acc, at(new THREE.Matrix4().makeTranslation(0, R * 0.08, 0)), 6, 3);
      // spur pointing back
      tube(P, bezier(new THREE.Vector3(0, 0, 0), new THREE.Vector3(0, -R * 0.5, 0), new THREE.Vector3(0, -R * 0.9, -R * 0.4), 4), (t) => R * 0.16 * (1 - t * 0.8), () => col[0], 4, m);
      break;
    }
    case 'heart': {
      // bleeding heart locket
      const pink = col[1];
      blob(P, s * 0.32, s * 0.36, s * 0.16, (t) => mixRGB(pink, col[2], t), at(new THREE.Matrix4().makeTranslation(-s * 0.16, s * 0.35, 0).multiply(new THREE.Matrix4().makeRotationZ(0.35))), 8, 5);
      blob(P, s * 0.32, s * 0.36, s * 0.16, (t) => mixRGB(pink, col[2], t), at(new THREE.Matrix4().makeTranslation(s * 0.16, s * 0.35, 0).multiply(new THREE.Matrix4().makeRotationZ(-0.35))), 8, 5);
      blob(C, s * 0.1, s * 0.3, s * 0.1, () => rgb(accent ?? '#f6f0ee'), at(new THREE.Matrix4().makeTranslation(0, s * 0.05, 0)), 6, 4);
      break;
    }
    case 'fuchsia': {
      for (let i = 0; i < 4; i++) petal(P, { length: s * 0.6, width: s * 0.2, tip: 0.8, curl: -0.6, colors: [col[0], col[1], col[2]] }, at(placeMatrix((i / 4) * Math.PI * 2, 0.9, s * 0.05)), seg, i);
      const a = rgb(accent ?? '#6b2d8a');
      blob(P, s * 0.2, s * 0.3, s * 0.2, () => a, at(new THREE.Matrix4().makeTranslation(0, s * 0.18, 0)), 7, 4);
      stampRing(C, 6, s * 0.7, col[1], rgb('#f5e4ec'), r, m, 0.12);
      break;
    }
    case 'bract3': {
      // bougainvillea: three papery bracts around tiny white flowers
      for (let i = 0; i < 3; i++) petal(P, { length: s * 0.6, width: s * 0.55, widthAt: 0.45, tip: 0.5, cup: 0.6, ruffle: 0.06, colors: col, veins: 0.4 }, at(placeMatrix((i / 3) * Math.PI * 2, 0.75, 0)), seg, i);
      blob(C, s * 0.06, s * 0.14, s * 0.06, () => rgb('#f7f2e8'), at(new THREE.Matrix4().makeTranslation(0, s * 0.18, 0)), 5, 3);
      break;
    }
    case 'puff': {
      // ageratum / allium-ish bristly ball floret
      blob(P, R * 0.5, R * 0.5, R * 0.5, (t) => mixRGB(col[0], col[2], t), m, 6, 4, (a, t) => Math.sin(a * 7) * Math.sin(t * 9) * 0.15);
      break;
    }
    case 'papery': {
      // statice / strawflower papery calyx
      for (let i = 0; i < 5; i++) petal(P, { length: R * 0.8, width: R * 0.8, tip: 0, cup: 0.6, ruffle: 0.12, colors: col, veins: 0.3 }, at(placeMatrix((i / 5) * Math.PI * 2, 0.9, 0)), seg, i);
      blob(C, R * 0.12, R * 0.1, R * 0.12, () => acc, at(new THREE.Matrix4().makeTranslation(0, R * 0.2, 0)), 5, 3);
      break;
    }
    default: {
      blob(P, R * 0.5, R * 0.5, R * 0.5, () => col[1], m, 6, 4);
    }
  }
}

/** Ring of short stamens (blossoms, funnels). */
export function stampRing(acc: Acc, n: number, len: number, filament: RGB, anther: RGB, r: Rng, m: THREE.Matrix4, spread = 0.5) {
  for (let i = 0; i < n; i++) {
    const az = (i / n) * Math.PI * 2 + r() * 0.3;
    const op = spread * (0.5 + r() * 0.6);
    const L = len * (0.7 + r() * 0.4);
    const tip = new THREE.Vector3(Math.sin(op) * Math.cos(az) * L, Math.cos(op) * L, Math.sin(op) * Math.sin(az) * L);
    tube(acc, [new THREE.Vector3(0, 0, 0), tip.clone().multiplyScalar(0.5), tip], () => len * 0.025, () => filament, 3, m);
    blob(acc, len * 0.06, len * 0.06, len * 0.06, () => anther, m.clone().multiply(new THREE.Matrix4().makeTranslation(tip.x, tip.y, tip.z)), 4, 2);
  }
}

/** Green bud — used at spike tips and in branches. */
export function bud(acc: Acc, s: number, color: RGB, m: THREE.Matrix4, tint?: RGB) {
  blob(acc, s * 0.22, s * 0.4, s * 0.22, (t) => (tint ? mixRGB(color, tint, t) : color), m.clone().multiply(new THREE.Matrix4().makeTranslation(0, s * 0.35, 0)), 6, 4);
}

export { GREEN, DARKGREEN };
