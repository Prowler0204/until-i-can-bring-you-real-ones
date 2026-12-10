import * as THREE from 'three';
import { GOLDEN_ANGLE } from '../botany/rng';
import { fbm, vnoise, smoothstep } from './noise';

/**
 * The wax seal: an irregular poured blob of midnight-blue wax with a stamped well. The die's relief is a
 * sunflower (89 disc florets on the golden angle inside 21 ray petals in two layers) ringed by twelve
 * small stars, gilded only where it stands proud of the well floor.
 *
 * The geometry carries the macro shape (blob, rim, well). The relief is fine detail, so it lives in
 * per-texel maps generated from the same height function: a tangent-space normal map, a colour map
 * (wax, gilt, crevice shading) and a packed map (R clearcoat, G roughness, B metalness).
 */

export const SEAL_R = 0.0175; // nominal radius of the poured blob (m)
const RW = 0.62 * SEAL_R; // radius of the stamped well
const H_FLOOR = 0.0012;
const H_CREST = 0.0026;
const H_EDGE = 0.00028;
const RELIEF = 0.00042; // height of the die's relief above the well floor
const EXTENT = SEAL_R * 1.2; // half-size of the square the maps cover
const TAU = Math.PI * 2;

const angDiff = (a: number, b: number) => {
  let d = (a - b) % TAU;
  if (d > Math.PI) d -= TAU;
  if (d < -Math.PI) d += TAU;
  return d;
};
const lobe = (t: number, c: number, w: number) => Math.exp(-((angDiff(t, c) / w) ** 2));

/** Irregular outline of the poured wax (radius at angle t). Never closer than 0.92 R. */
export function sealOutline(t: number): number {
  return (
    SEAL_R *
    (1 +
      0.028 * Math.cos(2 * t + 0.7) +
      0.022 * Math.cos(3 * t + 2.1) +
      0.016 * Math.cos(5 * t + 4.0) +
      0.009 * Math.cos(7 * t + 1.3) +
      0.005 * Math.cos(11 * t + 0.2) +
      0.08 * lobe(t, 0.9, 0.38) +
      0.05 * lobe(t, 3.7, 0.28) +
      0.03 * lobe(t, 5.3, 0.22))
  );
}

/** Macro height of the blob at polar (r, t): flat well floor, rounded rim, meniscus edge. */
function macroHeight(r: number, t: number): number {
  const rb = sealOutline(t);
  const wallIn = RW - 0.012 * SEAL_R,
    wallOut = RW + 0.075 * SEAL_R;
  const spread = (rb - wallOut) / (0.4 * SEAL_R);
  const crest = H_CREST * (0.92 + 0.08 * vnoise(t * 2.5, 3)) * (1.12 - 0.25 * Math.min(1.2, spread));
  if (r <= wallIn) return H_FLOOR;
  if (r < wallOut) {
    const k = (r - wallIn) / (wallOut - wallIn);
    return H_FLOOR + (crest - H_FLOOR) * k * k * (3 - 2 * k);
  }
  const u = Math.min(1, (r - wallOut) / (rb - wallOut));
  return H_EDGE + (crest - H_EDGE) * Math.pow(Math.max(0, 1 - Math.pow(u, 2.4)), 0.55);
}

// ── the die ──────────────────────────────────────────────────────────────────────────────────────
const FLORETS: [number, number][] = Array.from({ length: 89 }, (_, n) => {
  const r = 0.25 * Math.sqrt((n + 0.5) / 89);
  const a = n * GOLDEN_ANGLE;
  return [r * Math.cos(a), r * Math.sin(a)];
});
const PET_OFF = 0.11;
const STAR_OFF = Math.PI / 12;

function sdStar5(px: number, py: number, r: number, rf: number): number {
  // Inigo Quilez's five-pointed star distance, pointing along +y
  const k1x = 0.809016994375,
    k1y = -0.587785252292;
  const k2x = -k1x,
    k2y = k1y;
  px = Math.abs(px);
  let d = Math.max(k1x * px + k1y * py, 0);
  px -= 2 * d * k1x;
  py -= 2 * d * k1y;
  d = Math.max(k2x * px + k2y * py, 0);
  px -= 2 * d * k2x;
  py -= 2 * d * k2y;
  px = Math.abs(px);
  py -= r;
  const bax = rf * -k1y,
    bay = rf * k1x - 1;
  const h = Math.min(r, Math.max(0, (px * bax + py * bay) / (bax * bax + bay * bay)));
  const dx = px - bax * h,
    dy = py - bay * h;
  return Math.hypot(dx, dy) * Math.sign(py * bax - px * bay);
}

function petal(px: number, pz: number, axis: number, r0: number, len: number, halfW: number, bend: number): number {
  const c = Math.cos(axis),
    s = Math.sin(axis);
  const a = px * c + pz * s;
  const u = (a - r0) / len;
  if (u <= 0 || u >= 1) return 0;
  const b = -px * s + pz * c - bend * u * u;
  const w = halfW * Math.pow(Math.sin(Math.PI * (0.12 + 0.88 * u)), 0.7);
  const q = Math.abs(b) / w;
  if (q >= 1) return 0;
  const body = smoothstep(1.0, 0.5, q);
  const groove = 0.3 * Math.exp(-((q / 0.2) ** 2)) * smoothstep(0.08, 0.35, u) * (1 - u);
  return body * (1 - 0.22 * u - groove);
}

/** Relief of the die in design units (p = position / well radius), 0 = well floor, 1 = full height. */
function relief(px: number, pz: number): number {
  const rr = Math.hypot(px, pz);
  if (rr > 0.95) return 0;
  let h = 0;
  const db = (rr - 0.915) / 0.018;
  if (Math.abs(db) < 1) h = 0.6 * Math.sqrt(1 - db * db);
  const th = Math.atan2(pz, px);
  if (rr > 0.71 && rr < 0.88) {
    const step = TAU / 12;
    const k0 = Math.round((th - STAR_OFF) / step);
    for (let k = k0 - 1; k <= k0 + 1; k++) {
      const a = STAR_OFF + k * step;
      const size = ((k % 2) + 2) % 2 === 0 ? 0.064 : 0.045;
      const ca = Math.cos(a),
        sa = Math.sin(a);
      const lx = px - 0.795 * ca,
        lz = pz - 0.795 * sa;
      const sd = sdStar5(lx * sa - lz * ca, lx * ca + lz * sa, size, 0.46);
      if (sd < 0) h = Math.max(h, 0.9 * Math.min(1, -sd / (size * 0.3)));
    }
  }
  if (rr > 0.24 && rr < 0.71) {
    const step = TAU / 21;
    let k0 = Math.round((th - PET_OFF - step / 2) / step);
    for (let k = k0 - 1; k <= k0 + 1; k++) h = Math.max(h, 0.68 * petal(px, pz, PET_OFF + step / 2 + k * step, 0.26, 0.44, 0.05, 0.012));
    k0 = Math.round((th - PET_OFF) / step);
    for (let k = k0 - 1; k <= k0 + 1; k++) h = Math.max(h, petal(px, pz, PET_OFF + k * step, 0.25, 0.41, 0.054, 0.016));
  }
  if (rr < 0.3) {
    const edge = smoothstep(0.295, 0.27, rr);
    const dome = 0.52 + 0.16 * (1 - (rr / 0.27) ** 2);
    let fl = 0;
    const R2 = 0.0245 * 0.0245;
    for (const [fx, fz] of FLORETS) {
      const d2 = (px - fx) ** 2 + (pz - fz) ** 2;
      if (d2 < R2) {
        const k = 1 - d2 / R2;
        fl = Math.max(fl, k * Math.sqrt(k));
      }
    }
    h = Math.max(h, edge * (dome + 0.34 * fl));
  }
  return h;
}

/** Separable box blur (radius r) of a T×T field, used for crevice shading. */
function boxBlur(src: Float32Array, T: number, r: number): Float32Array {
  const tmp = new Float32Array(T * T),
    out = new Float32Array(T * T);
  const n = 2 * r + 1;
  for (let y = 0; y < T; y++) {
    let acc = 0;
    for (let x = -r; x <= r; x++) acc += src[y * T + Math.min(T - 1, Math.max(0, x))];
    for (let x = 0; x < T; x++) {
      tmp[y * T + x] = acc / n;
      acc += src[y * T + Math.min(T - 1, x + r + 1)] - src[y * T + Math.max(0, x - r)];
    }
  }
  for (let x = 0; x < T; x++) {
    let acc = 0;
    for (let y = -r; y <= r; y++) acc += tmp[Math.min(T - 1, Math.max(0, y)) * T + x];
    for (let y = 0; y < T; y++) {
      out[y * T + x] = acc / n;
      acc += tmp[Math.min(T - 1, y + r + 1) * T + x] - tmp[Math.max(0, y - r) * T + x];
    }
  }
  return out;
}

function dataTex(data: Uint8Array, T: number, srgb: boolean, maxAniso: number) {
  const t = new THREE.DataTexture(data, T, T, THREE.RGBAFormat);
  t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  t.minFilter = THREE.LinearMipmapLinearFilter;
  t.magFilter = THREE.LinearFilter;
  t.generateMipmaps = true;
  t.anisotropy = Math.min(8, maxAniso);
  t.needsUpdate = true;
  return t;
}

export interface SealUniforms {
  uWarm: { value: number };
  uTime: { value: number };
}

export interface BuiltSeal {
  mesh: THREE.Mesh;
  material: THREE.MeshPhysicalMaterial;
  uniforms: SealUniforms;
  dispose(): void;
}

export type RGB3 = [number, number, number];

/** wax: body colour, waxEdge: the thinner, lighter meniscus (both 0-255 sRGB). */
export function buildSeal(texSize: number, maxAniso: number, wax: RGB3 = [26, 35, 82], waxEdge: RGB3 = [44, 60, 128]): BuiltSeal {
  // ── maps ──
  const T = texSize;
  const dx = (2 * EXTENT) / T;
  const rel = new Float32Array(T * T); // relief, design units
  const sAt = new Float32Array(T * T); // normalised radius r / outline
  for (let j = 0; j < T; j++) {
    const z = EXTENT - (j + 0.5) * dx; // row 0 = v≈0 = +z (DataTexture rows run bottom-up)
    for (let i = 0; i < T; i++) {
      const x = -EXTENT + (i + 0.5) * dx;
      const r = Math.hypot(x, z);
      const k = j * T + i;
      sAt[k] = r / sealOutline(Math.atan2(z, x));
      if (r < RW * 0.985) rel[k] = relief(x / RW, z / RW);
    }
  }
  const blur = boxBlur(rel, T, Math.max(2, Math.round(T / 170)));
  const col = new Uint8Array(T * T * 4),
    orm = new Uint8Array(T * T * 4),
    nrm = new Uint8Array(T * T * 4);
  const height = new Float32Array(T * T);
  for (let j = 0; j < T; j++) {
    const z = EXTENT - (j + 0.5) * dx;
    for (let i = 0; i < T; i++) {
      const x = -EXTENT + (i + 0.5) * dx;
      const k = j * T + i;
      const r = Math.hypot(x, z);
      const inWell = r < RW;
      // fine surface: wax ripples on the rim, a soft matte grain on the stamped field
      const micro = inWell ? 0.000006 * fbm(x * 4200, z * 4200, 2, 5) : 0.000018 * fbm(x * 1400, z * 1400, 3, 9);
      height[k] = rel[k] * RELIEF + micro;
    }
  }
  for (let j = 0; j < T; j++) {
    const z = EXTENT - (j + 0.5) * dx;
    for (let i = 0; i < T; i++) {
      const x = -EXTENT + (i + 0.5) * dx;
      const k = j * T + i,
        o = k * 4;
      const r = Math.hypot(x, z);
      const inWell = r < RW;
      // normal (tangent space: +x along u, +y along v which runs toward -z)
      const hl = height[j * T + Math.max(0, i - 1)],
        hr = height[j * T + Math.min(T - 1, i + 1)];
      const hd = height[Math.max(0, j - 1) * T + i],
        hu = height[Math.min(T - 1, j + 1) * T + i];
      const gx = (hr - hl) / (2 * dx),
        gv = (hu - hd) / (2 * dx);
      let nx = -gx,
        ny = -gv,
        nz = 1;
      const nl = Math.hypot(nx, ny, nz);
      nx /= nl;
      ny /= nl;
      nz /= nl;
      nrm[o] = Math.round((nx * 0.5 + 0.5) * 255);
      nrm[o + 1] = Math.round((ny * 0.5 + 0.5) * 255);
      nrm[o + 2] = Math.round((nz * 0.5 + 0.5) * 255);
      nrm[o + 3] = 255;
      // colour: midnight wax, mottled; darker in crevices; thin edge lets a little more light through
      const h = rel[k];
      const crevice = Math.min(1, Math.max(0, (blur[k] - h) / 0.22));
      const mott = 0.9 + 0.2 * fbm(x * 700 + 3, z * 700, 3, 2);
      const edge = smoothstep(0.86, 1.0, sAt[k]);
      let cr = wax[0] * mott,
        cg = wax[1] * mott,
        cb = wax[2] * mott;
      cr += (waxEdge[0] - cr) * edge * 0.6;
      cg += (waxEdge[1] - cg) * edge * 0.6;
      cb += (waxEdge[2] - cb) * edge * 0.6;
      const ao = 1 - 0.55 * crevice - (inWell ? 0.08 : 0);
      cr *= ao;
      cg *= ao;
      cb *= ao;
      // gilt only on the raised relief, a little worn at the shoulders
      const wear = 0.82 + 0.18 * fbm(x * 2600, z * 2600, 2, 11);
      const gold = inWell ? smoothstep(0.1, 0.24, h) * Math.min(1, wear + 0.1) : 0;
      const gs = 0.88 + 0.12 * fbm(x * 1800, z * 1800, 2, 4);
      cr += (222 * gs - cr) * gold;
      cg += (172 * gs - cg) * gold;
      cb += (88 * gs - cb) * gold;
      col[o] = cr;
      col[o + 1] = cg;
      col[o + 2] = cb;
      col[o + 3] = 255;
      // packed: R clearcoat, G roughness, B metalness
      const rough = inWell ? 0.5 - 0.22 * smoothstep(0.05, 0.3, h) : 0.3 + 0.06 * fbm(x * 900, z * 900, 2, 7);
      orm[o] = Math.round((1 - 0.75 * gold) * 255);
      orm[o + 1] = Math.round((rough + (0.3 - rough) * gold) * 255);
      orm[o + 2] = Math.round(gold * 255);
      orm[o + 3] = 255;
    }
  }
  const mapTex = dataTex(col, T, true, maxAniso);
  const ormTex = dataTex(orm, T, false, maxAniso);
  const nrmTex = dataTex(nrm, T, false, maxAniso);

  // ── geometry: polar grid clipped to the poured outline, with a short skirt into the paper ──
  const RINGS = 64,
    SEG = 168;
  const pos: number[] = [],
    uv: number[] = [],
    edge: number[] = [],
    idx: number[] = [];
  const push = (x: number, y: number, z: number, s: number) => {
    pos.push(x, y, z);
    uv.push(0.5 + x / (2 * EXTENT), 0.5 - z / (2 * EXTENT));
    edge.push(s);
  };
  push(0, macroHeight(0, 0), 0, 0);
  for (let i = 1; i <= RINGS + 1; i++) {
    const s = Math.min(1, i / RINGS);
    // rings bunch up toward the meniscus so the rounded edge stays smooth
    const sr = 1 - Math.pow(1 - s, 1.35);
    for (let j = 0; j < SEG; j++) {
      const t = (j / SEG) * TAU;
      const rb = sealOutline(t);
      const r = rb * sr;
      const y = i > RINGS ? -0.0005 : macroHeight(r, t);
      push(r * Math.cos(t), y, r * Math.sin(t), sr);
    }
  }
  for (let j = 0; j < SEG; j++) idx.push(0, 1 + ((j + 1) % SEG), 1 + j);
  for (let i = 1; i <= RINGS; i++) {
    const a0 = 1 + (i - 1) * SEG,
      b0 = 1 + i * SEG;
    for (let j = 0; j < SEG; j++) {
      const j1 = (j + 1) % SEG;
      idx.push(a0 + j, a0 + j1, b0 + j, a0 + j1, b0 + j1, b0 + j);
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  geo.setAttribute('aEdge', new THREE.Float32BufferAttribute(edge, 1));
  geo.setIndex(idx);
  geo.computeVertexNormals();

  const uniforms: SealUniforms = { uWarm: { value: 0 }, uTime: { value: 0 } };
  const material = new THREE.MeshPhysicalMaterial({
    map: mapTex,
    normalMap: nrmTex,
    roughnessMap: ormTex,
    metalnessMap: ormTex,
    clearcoatMap: ormTex,
    clearcoatNormalMap: nrmTex,
    roughness: 1,
    metalness: 1,
    clearcoat: 1,
    clearcoatRoughness: 0.16,
    envMapIntensity: 1.4,
    transparent: true,
  });
  material.onBeforeCompile = (sh) => {
    sh.uniforms.uWarm = uniforms.uWarm;
    sh.uniforms.uTime = uniforms.uTime;
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nattribute float aEdge;\nvarying float vEdge;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvEdge = aEdge;');
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', '#include <common>\nuniform float uWarm;\nuniform float uTime;\nvarying float vEdge;')
      .replace(
        '#include <emissivemap_fragment>',
        `#include <emissivemap_fragment>
        float wEdge = smoothstep(0.72, 1.0, vEdge);
        float wFl = 0.8 + 0.2 * sin(uTime * 11.0 + vEdge * 23.0);
        totalEmissiveRadiance += vec3(1.0, 0.36, 0.07) * uWarm * wEdge * wFl * 1.1;`,
      );
  };
  material.customProgramCacheKey = () => 'entrance-seal';
  const mesh = new THREE.Mesh(geo, material);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  mesh.name = 'seal';
  return {
    mesh,
    material,
    uniforms,
    dispose() {
      geo.dispose();
      material.dispose();
      mapTex.dispose();
      ormTex.dispose();
      nrmTex.dispose();
    },
  };
}
