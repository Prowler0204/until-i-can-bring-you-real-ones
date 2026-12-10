import * as THREE from 'three';
import { Acc, petal, rgb, mixRGB, scaleRGB, tube, cubic, type RGB } from './geo';
import { mulberry32, hashString, jitter } from './rng';
import type { Recipe, StemSpec, LeafShape } from './types';
import { buildRay, buildRose, buildWhorl, seg, type BuildCtx } from './families-a';
import { buildSpike, buildCluster, buildOrchid, buildTropical, buildIris, buildBranch, buildFoliage, orient } from './families-b';

export interface HeadGeometry {
  petals: THREE.BufferGeometry | null;
  center: THREE.BufferGeometry | null;
  green: THREE.BufferGeometry | null;
  radius: number;
  triangles: number;
}

export interface Buildable {
  id: string;
  size: number; // head diameter (m)
  recipe: Recipe;
}

export function buildHeadAcc(def: Buildable, color: string, variant: number, detail: number) {
  const r = mulberry32(hashString(def.id) ^ (variant * 7919));
  const ctx: BuildCtx = { P: new Acc(), C: new Acc(), G: new Acc(), r, detail, color, R: def.size / 2 };
  const rc = def.recipe;
  switch (rc.family) {
    case 'ray':
      buildRay(ctx, rc);
      break;
    case 'rose':
      buildRose(ctx, rc);
      break;
    case 'whorl':
      buildWhorl(ctx, rc);
      break;
    case 'spike':
      buildSpike(ctx, rc);
      break;
    case 'cluster':
      buildCluster(ctx, rc);
      break;
    case 'orchid':
      buildOrchid(ctx, rc);
      break;
    case 'tropical':
      buildTropical(ctx, rc);
      break;
    case 'iris':
      buildIris(ctx, rc);
      break;
    case 'branch':
      buildBranch(ctx, rc);
      break;
    case 'foliage':
      buildFoliage(ctx, rc);
      break;
  }
  if (rc.family === 'whorl' && rc.nod) {
    const m = new THREE.Matrix4().makeRotationX(rc.nod);
    for (const acc of [ctx.P, ctx.C, ctx.G]) transformAcc(acc, m);
  }
  return ctx;
}

function transformAcc(acc: Acc, m: THREE.Matrix4) {
  const v = new THREE.Vector3();
  for (let i = 0; i < acc.pos.length; i += 3) {
    v.set(acc.pos[i], acc.pos[i + 1], acc.pos[i + 2]).applyMatrix4(m);
    acc.pos[i] = v.x;
    acc.pos[i + 1] = v.y;
    acc.pos[i + 2] = v.z;
  }
}

const cache = new Map<string, HeadGeometry>();
const MAX_CACHE = 220;

export function getHeadGeometry(def: Buildable, color: string, variant: number, detail: number): HeadGeometry {
  const key = `${def.id}|${color}|${variant}|${detail}`;
  const hit = cache.get(key);
  if (hit) {
    cache.delete(key);
    cache.set(key, hit); // LRU touch
    return hit;
  }
  const ctx = buildHeadAcc(def, color, variant, detail);
  const toG = (a: Acc) => (a.empty ? null : a.toGeometry());
  const petals = toG(ctx.P),
    center = toG(ctx.C),
    green = toG(ctx.G);
  let radius = 0,
    tris = 0;
  for (const g of [petals, center, green]) {
    if (!g) continue;
    radius = Math.max(radius, g.boundingSphere!.center.length() + g.boundingSphere!.radius);
    tris += (g.index?.count ?? 0) / 3;
  }
  const out: HeadGeometry = { petals, center, green, radius, triangles: tris };
  cache.set(key, out);
  if (cache.size > MAX_CACHE) {
    const oldest = cache.keys().next().value as string;
    const g = cache.get(oldest)!;
    // geometries may still be in use by mounted meshes; only dispose if not shared (React remounts rebuild on demand)
    cache.delete(oldest);
    setTimeout(() => {
      if (![...cache.values()].includes(g)) [g.petals, g.center, g.green].forEach((x) => x?.dispose());
    }, 4000);
  }
  return out;
}

// ───────────────────────────── Stems & leaves ─────────────────────────────

const STEM_GREEN = rgb('#4f6b32');

function leaf(acc: Acc, shape: LeafShape, size: number, m: THREE.Matrix4, detail: number, k: number, col: RGB) {
  const c: [RGB, RGB, RGB] = [scaleRGB(col, 0.8), col, mixRGB(col, rgb('#a9b77a'), 0.15)];
  const sg = seg(detail, 5, 8);
  switch (shape) {
    case 'heart':
      petal(acc, { length: size, width: size * 0.85, widthAt: 0.3, base: 0.9, lobe: 0.18, tip: 0.8, cup: 0.4, curl: -0.35, ruffle: 0.06, colors: c, veins: 0.5 }, m, sg, k);
      break;
    case 'strap':
      petal(acc, { length: size, width: size * 0.16, widthAt: 0.3, base: 0.8, tip: 0.9, cup: 0.5, curl: -0.25, tipCurl: -0.4, twist: 0.4, colors: c, veins: 0.05 }, m, seg(detail, 3, 8), k);
      break;
    case 'grassy':
    case 'needle':
      petal(acc, { length: size, width: size * (shape === 'needle' ? 0.05 : 0.08), widthAt: 0.3, tip: 1, curl: -0.4, colors: c, veins: 0 }, m, seg(detail, 1, 5), k);
      break;
    case 'compound': {
      // rose-like: petiole with 5 serrated leaflets
      const leafs = [
        [0, 1, 0],
        [0.6, 0.62, 0.55],
        [-0.6, 0.62, 0.55],
        [0.7, 0.3, 0.45],
        [-0.7, 0.3, 0.45],
      ];
      for (const [a, t, s] of leafs) {
        const lm = m.clone().multiply(new THREE.Matrix4().makeTranslation(0, size * t * 0.55, 0)).multiply(new THREE.Matrix4().makeRotationZ(a));
        petal(acc, { length: size * 0.45 * (s || 1), width: size * 0.3 * (s || 1), widthAt: 0.45, tip: 0.6, cup: 0.3, curl: -0.15, fringe: 0.02, fringeFreq: 8, colors: c, veins: 0.3 }, lm, seg(detail, 3, 4), k);
      }
      tube(acc, [new THREE.Vector3(0, 0, 0), new THREE.Vector3(0, size * 0.55, 0)].map((p) => p.applyMatrix4(m)), () => 0.0012, () => col, 3);
      break;
    }
    case 'lobed':
      petal(acc, { length: size, width: size, widthAt: 0.45, base: 0.5, tip: 0.3, cup: 0.15, curl: -0.2, ruffle: 0.3, ruffleFreq: 3, colors: c, veins: 0.4 }, m, sg, k);
      break;
    case 'oval':
      petal(acc, { length: size, width: size * 0.55, widthAt: 0.5, tip: 0.5, cup: 0.3, curl: -0.25, colors: c, veins: 0.3 }, m, sg, k);
      break;
    case 'lance':
    default:
      petal(acc, { length: size, width: size * 0.3, widthAt: 0.4, tip: 0.85, cup: 0.35, curl: -0.3, twist: 0.2, colors: c, veins: 0.2 }, m, sg, k);
  }
}

/**
 * Builds a stem from below the binding point up to the flower head.
 * Points: stem end → binding point (where the ribbon ties) → head base.
 */
export function buildStemGeometry(
  head: THREE.Vector3,
  headDir: THREE.Vector3,
  bind: THREE.Vector3,
  spec: StemSpec,
  seed: number,
  detail: number,
  withLeaves: boolean,
  stemLength = 0.26,
  leafFloor = -Infinity,
): THREE.BufferGeometry {
  const r = mulberry32(seed);
  const acc = new Acc();
  const col = spec.color ? rgb(spec.color) : STEM_GREEN;
  const bindJ = bind.clone().add(new THREE.Vector3(jitter(r, 0.005), 0, jitter(r, 0.005)));
  const toHead = head.clone().sub(bindJ);
  const len = toHead.length();
  // a living stem is never a ruler: a gentle bow to one side, and a slight lean under the head's weight
  const across = new THREE.Vector3(jitter(r, 1), 0, jitter(r, 1)).cross(toHead).normalize();
  if (!Number.isFinite(across.x)) across.set(1, 0, 0);
  const bow = across.multiplyScalar(len * (0.025 + r() * 0.045) * (r() < 0.5 ? -1 : 1));
  const c1 = bindJ.clone().lerp(head, 0.36).add(new THREE.Vector3(0, 0.015, 0)).add(bow);
  const c2 = head.clone().addScaledVector(headDir, -Math.min(0.07, len * 0.3)).addScaledVector(bow, 0.55);
  const upper = cubic(bindJ, c1, c2, head, Math.max(8, Math.round(16 * detail)));
  // below the binding the stems are gathered into a bundle (spiral technique: each continues on the
  // far side of the tie), cut to slightly different lengths, with a faint twist
  const twist = jitter(r, 0.004);
  const cut = stemLength * (0.9 + r() * 0.12);
  const below = bind.clone().add(new THREE.Vector3(-(head.x - bind.x) * 0.07 + twist, -cut, -(head.z - bind.z) * 0.07 - twist));
  const mid = bindJ.clone().lerp(below, 0.5).add(new THREE.Vector3(-twist * 0.6, 0, twist * 0.6));
  const pts = [below, mid, ...upper];
  const thick = spec.thickness ?? 0.0028;
  // thickness tapers along the stem; slightly fuller below the tie where it was cut
  tube(acc, pts, (t) => thick * (1.08 - t * 0.38), (t) => mixRGB(scaleRGB(col, 0.78), col, Math.min(1, t * 1.4)), Math.max(5, Math.round(7 * detail)));
  if (withLeaves && spec.leaf !== 'none') {
    const count = spec.leaves;
    for (let i = 0; i < count; i++) {
      const t = 0.25 + (i / Math.max(1, count)) * 0.55 + jitter(r, 0.05);
      const idx = Math.min(upper.length - 2, Math.floor(t * (upper.length - 1)));
      const p = upper[idx];
      // inside the paper the florist has stripped the leaves
      if (p.y < leafFloor) continue;
      const tangent = upper[idx + 1].clone().sub(p).normalize();
      const az = i * 2.4 + r() * 0.6;
      const side = new THREE.Vector3(Math.cos(az), 0, Math.sin(az));
      const dir = tangent.clone().multiplyScalar(0.6).add(side).normalize();
      leaf(acc, spec.leaf, spec.leafSize * (0.8 + r() * 0.35), orient(p, dir, r() * 1.2), detail, i, col);
    }
  }
  return acc.toGeometry();
}

// ───────────────────────────── Materials ─────────────────────────────

export interface FloraMaterials {
  petal: THREE.MeshPhysicalMaterial;
  center: THREE.MeshStandardMaterial;
  green: THREE.MeshStandardMaterial;
  stem: THREE.MeshStandardMaterial;
}

export interface TissueLight {
  /** light passing through the sheet from behind (petals glow when back-lit) */
  trans: number;
  /** wrap diffuse: how far light bleeds past the terminator (soft, scattering tissue) */
  wrap: number;
  /** a whisper of self-illumination so the darkest folds never go dead black */
  glow?: number;
}

const f = (x: number) => x.toFixed(4);

/**
 * Thin-tissue shading for petals, leaves and paper: wrapped diffuse plus back-light transmission,
 * computed per light so it follows the light rig (unlike a constant emissive). The transmitted
 * colour is deepened (c·(0.35+0.65c)) because light filtered through a petal comes out saturated.
 */
export function addTissueLighting(mat: THREE.Material, t: TissueLight) {
  const glsl = `
void RE_Direct_Tissue( const in IncidentLight directLight, const in vec3 geometryPosition, const in vec3 geometryNormal, const in vec3 geometryViewDir, const in vec3 geometryClearcoatNormal, const in PhysicalMaterial material, inout ReflectedLight reflectedLight ) {
  RE_Direct_Physical( directLight, geometryPosition, geometryNormal, geometryViewDir, geometryClearcoatNormal, material, reflectedLight );
  float nl = dot( geometryNormal, directLight.direction );
  float wrapped = saturate( ( nl + ${f(t.wrap)} ) / ( 1.0 + ${f(t.wrap)} ) ) - saturate( nl );
  float back = saturate( - nl );
  float into = pow( saturate( - dot( geometryViewDir, directLight.direction ) ), 3.0 );
  vec3 deep = material.diffuseContribution * ( 0.35 + 0.65 * material.diffuseContribution );
  vec3 trans = deep * ${f(t.trans)} * ( 0.6 * back + 0.8 * into * back + 0.25 * into );
  reflectedLight.directDiffuse += directLight.color * ( material.diffuseContribution * wrapped * 0.7 + trans ) * RECIPROCAL_PI;
}
#undef RE_Direct
#define RE_Direct RE_Direct_Tissue
`;
  mat.onBeforeCompile = (shader) => {
    shader.fragmentShader = shader.fragmentShader.replace('#include <lights_physical_pars_fragment>', '#include <lights_physical_pars_fragment>\n' + glsl);
    if (t.glow) shader.fragmentShader = shader.fragmentShader.replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>\n totalEmissiveRadiance += diffuseColor.rgb * ${f(t.glow)};`);
  };
  mat.customProgramCacheKey = () => `tissue|${t.trans}|${t.wrap}|${t.glow ?? 0}`;
}

export function createFloraMaterials(): FloraMaterials {
  // petals: matte, faintly velvety, low specular so colour stays saturated under warm light
  const petal = new THREE.MeshPhysicalMaterial({ vertexColors: true, side: THREE.DoubleSide, roughness: 0.62, metalness: 0, specularIntensity: 0.55, sheen: 0.28, sheenRoughness: 0.45, sheenColor: new THREE.Color('#fff2e0') });
  addTissueLighting(petal, { trans: 0.55, wrap: 0.45, glow: 0.012 });
  const center = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.86, side: THREE.DoubleSide });
  addTissueLighting(center, { trans: 0.08, wrap: 0.3 });
  const green = new THREE.MeshPhysicalMaterial({ vertexColors: true, side: THREE.DoubleSide, roughness: 0.55, specularIntensity: 0.7 });
  addTissueLighting(green, { trans: 0.4, wrap: 0.3, glow: 0.006 });
  const stem = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.58, side: THREE.DoubleSide });
  addTissueLighting(stem, { trans: 0.15, wrap: 0.3 });
  return { petal, center, green, stem };
}
