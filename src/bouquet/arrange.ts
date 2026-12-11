import { FLOWER_BY_ID } from '../catalog/flowers';
import { GREENERY_BY_ID } from '../catalog/greenery';
import type { FlowerDef, GreeneryDef, Role } from '../catalog/types';
import { CONTAINER_BY_ID } from '../catalog/materials';
import { mulberry32, GOLDEN_ANGLE, jitter, clamp } from '../botany/rng';
import type { BouquetDoc, Vec3 } from './schema';
import { ARRANGEMENT_BY_ID, type ArrangementStyle } from './styles';
import { piercesWrap, wrapRimAt, wrapRadiusAt } from './wrapShape';

export interface Laid {
  uid: string;
  def: FlowerDef | GreeneryDef;
  head: Vec3; // position of the head base (where the stem meets the flower)
  dir: Vec3; // head axis (unit)
  rot: number;
  scale: number;
  color: string;
  variant: number;
  auto: boolean;
  radius: number; // visual head radius used for spacing (m)
  /** leaves grow only above this height: below it the stem is inside the paper wrap (florists strip it) */
  leafFloor?: number;
}

const ROLE_RANK: Record<Role, number> = { focal: 0, secondary: 1, filler: 2, line: 3 };
const ELONGATED = new Set(['spike', 'branch', 'orchid', 'foliage']);

export function defOf(typeId: string) {
  return FLOWER_BY_ID.get(typeId) ?? GREENERY_BY_ID.get(typeId);
}

/** Visual footprint of a head for spacing. Elongated forms are thin, so they count small. */
function footprint(def: FlowerDef | GreeneryDef, scale: number) {
  const fam = def.recipe.family;
  if (ELONGATED.has(fam)) return 0.03 * scale;
  if (fam === 'cluster' && def.recipe.family === 'cluster') return Math.max(def.recipe.radius, 0.02) * 1.1 * scale;
  return (def.size / 2) * scale;
}

const rotX = (v: Vec3, a: number): Vec3 => [v[0], v[1] * Math.cos(a) - v[2] * Math.sin(a), v[1] * Math.sin(a) + v[2] * Math.cos(a)];
const norm = (v: Vec3): Vec3 => {
  const l = Math.hypot(v[0], v[1], v[2]) || 1;
  return [v[0] / l, v[1] / l, v[2] / l];
};

/**
 * Deterministic layout. Same document → same arrangement (seeded).
 * Manually positioned stems keep their positions; the rest flow around them.
 */
export function layoutBouquet(doc: BouquetDoc): Laid[] {
  const style: ArrangementStyle = ARRANGEMENT_BY_ID.get(doc.style) ?? ARRANGEMENT_BY_ID.get('hand-tied')!;
  const r = mulberry32(doc.seed);
  const container = doc.container ? CONTAINER_BY_ID.get(doc.container.typeId) : undefined;
  if (container && (container.kind === 'box' || container.kind === 'heartbox' || container.kind === 'crown')) return packedLayout(doc, container.kind);
  const spreadK = container ? container.spread : 1;
  const items = doc.stems.flatMap((s, i) => {
    const def = defOf(s.typeId);
    return def ? [{ s, def, i, key: r() }] : [];
  });
  // order: focal flowers to the heart, then supporting, fillers, lines and greenery outward
  const auto = items.filter((x) => !x.s.pos);
  auto.sort((a, b) => {
    const ga = a.s.kind === 'green' ? 4 : ROLE_RANK[a.def.role];
    const gb = b.s.kind === 'green' ? 4 : ROLE_RANK[b.def.role];
    return ga - gb || a.key - b.key;
  });
  const n = auto.length;
  const area = items.reduce((acc, x) => acc + Math.PI * footprint(x.def, x.s.scale) ** 2, 0);
  const Rb = clamp(Math.sqrt(area / Math.PI) * 1.05, 0.05, 0.42) * style.width * spreadK;
  const a0 = r() * Math.PI * 2;
  const out: Laid[] = [];

  auto.forEach((x, k) => {
    const isGreen = x.s.kind === 'green';
    const isLine = x.def.role === 'line' || isGreen;
    let t = (k + 0.5) / Math.max(1, n);
    if (isGreen) t = 0.72 + 0.28 * ((k * 0.618) % 1);
    let rr = Rb * Math.sqrt(t) * (1 + jitter(r, 0.12 * style.loose));
    let th = a0 + k * GOLDEN_ANGLE + jitter(r, 0.2 * style.loose);
    let x0 = Math.cos(th) * rr;
    let z0 = Math.sin(th) * rr;
    let y = style.height + style.dome * (1 - (rr / Rb) ** 2) + jitter(r, style.heightVar);
    switch (style.shape) {
      case 'round':
        y = style.height + style.dome * Math.sqrt(Math.max(0, 1 - (rr / (Rb * 1.08)) ** 2));
        break;
      case 'fan': {
        const phi = (t * 2 - 1) * 1.25 * (k % 2 ? 1 : -1);
        x0 = Math.sin(phi) * Rb * 1.25 * Math.sqrt(0.25 + t);
        y = style.height + Math.cos(phi) * Rb * 0.9 * Math.sqrt(0.25 + t) - Rb * 0.3;
        z0 = -0.02 + (1 - t) * 0.05 + jitter(r, 0.015);
        break;
      }
      case 'cascade':
        if (z0 > 0) y -= z0 * (isLine ? 2.6 : 1.3);
        break;
      case 'asym':
        x0 = x0 * 1.1 + Rb * 0.35;
        y += (Rb * 0.4 - x0) * 0.35;
        break;
      case 'korean':
        y += -z0 * 0.5;
        break;
      case 'tall':
        y += (1 - t) * 0.08;
        break;
      case 'minimal':
        y += jitter(r, 0.05);
        break;
    }
    if (isLine && style.shape !== 'fan' && style.shape !== 'cascade') {
      // lines rise at the back and edges
      if (z0 > 0) z0 = -z0 * 0.8;
      y += 0.03 + r() * 0.04;
    }
    if (isGreen) y = style.height * 0.35 + jitter(r, 0.02); // greenery frames from below the blooms
    out.push({ uid: x.s.uid, def: x.def, head: [x0, Math.max(0.06, y), z0], dir: [0, 1, 0], rot: x.s.rot, scale: x.s.scale, color: x.s.color, variant: x.s.variant, auto: true, radius: footprint(x.def, x.s.scale) });
  });

  // relax overlaps between auto-placed heads (manual ones are fixed obstacles)
  const manual: Laid[] = items
    .filter((x) => x.s.pos)
    .map((x) => ({ uid: x.s.uid, def: x.def, head: [...x.s.pos!] as Vec3, dir: [0, 1, 0] as Vec3, rot: x.s.rot, scale: x.s.scale, color: x.s.color, variant: x.s.variant, auto: false, radius: footprint(x.def, x.s.scale) }));
  const all = [...out, ...manual];
  for (let it = 0; it < 12; it++) {
    let moved = false;
    for (let i = 0; i < all.length; i++) {
      for (let j = i + 1; j < all.length; j++) {
        const A = all[i],
          B = all[j];
        if (!A.auto && !B.auto) continue;
        const dx = B.head[0] - A.head[0],
          dy = (B.head[1] - A.head[1]) * 0.6,
          dz = B.head[2] - A.head[2];
        const d = Math.hypot(dx, dy, dz) || 1e-4;
        const minD = (A.radius + B.radius) * (0.78 + style.loose * 0.2);
        if (d >= minD) continue;
        moved = true;
        const push = (minD - d) / 2;
        const ux = dx / d,
          uz = dz / d,
          uy = dy / d;
        const wa = A.auto ? (B.auto ? 1 : 2) : 0;
        const wb = B.auto ? (A.auto ? 1 : 2) : 0;
        A.head[0] -= ux * push * wa;
        A.head[2] -= uz * push * wa;
        A.head[1] -= uy * push * wa * 0.5;
        B.head[0] += ux * push * wb;
        B.head[2] += uz * push * wb;
        B.head[1] += uy * push * wb * 0.5;
      }
    }
    if (!moved) break;
  }

  // keep everything inside the paper: a head under the rim and outside the cone would push its
  // stem (and itself) through the wrap. Greenery is drawn in so its sprigs
  // rise over the rim; flowers are drawn in toward the heart, or lifted when that would crowd the middle.
  const wrapped = !!doc.wrap && !container;
  if (wrapped) {
    for (let pass = 0; pass < 3; pass++) {
      const b = arrangementBounds(all);
      let changed = false;
      for (const L of all) {
        if (!L.auto) continue;
        const [x, y, z] = L.head;
        const m = L.radius * 0.45;
        if (!piercesWrap(x, y, z, b, m)) continue;
        changed = true;
        const rad = Math.hypot(x, z) || 1e-4;
        const fit = wrapRadiusAt(y, b) * 0.9 - m;
        const lift = wrapRimAt(x, z, b) + 0.015 + L.radius * 0.3;
        const isGreen = ('kind' in L.def && L.def.kind !== undefined) || L.def.recipe.family === 'foliage';
        // greenery sprigs grow from inside the paper and rise over the rim by themselves, leaning
        // outward, so they sit well in from the wall; flowers are drawn in, or lifted if that crowds the heart
        const inward = isGreen ? fit * 0.78 : fit;
        if (isGreen || inward > rad * 0.65) {
          const k = Math.max(0.01, inward) / rad;
          L.head[0] = x * k;
          L.head[2] = z * k;
        } else L.head[1] = Math.max(y, lift);
      }
      if (!changed) break;
    }
    const b = arrangementBounds(all);
    for (const L of all) L.leafFloor = wrapRimAt(L.head[0], L.head[2], b) + 0.01;
  }

  // head directions: radiate from a focus point below the binding (stems converge there)
  const focus: Vec3 = [0, -0.14, 0];
  for (const L of all) {
    let h = L.head;
    if (L.auto && style.frontTilt) h = L.head = rotX(h, style.frontTilt);
    let d = norm([h[0] - focus[0], h[1] - focus[1], h[2] - focus[2]]);
    const fam = L.def.recipe.family;
    if (L.def.recipe.family === 'foliage' || ('kind' in L.def && L.def.kind !== undefined)) d = norm([d[0] * 1.2, d[1] + 0.15, d[2] * 1.2]);
    else if (ELONGATED.has(fam)) d = norm([d[0] * 0.55, d[1] + 0.5, d[2] * 0.55]);
    else d = norm([d[0], d[1] + 0.25, d[2] + 0.18]); // faces lean toward the viewer
    const stem = doc.stems.find((s) => s.uid === L.uid);
    if (stem && (stem.tilt[0] || stem.tilt[1])) d = norm([d[0] + stem.tilt[0], d[1], d[2] + stem.tilt[1]]);
    L.dir = d;
  }
  // keep original stem order for stable rendering keys
  const order = new Map(doc.stems.map((s, i) => [s.uid, i]));
  return all.sort((a, b) => order.get(a.uid)! - order.get(b.uid)!);
}

/** Bounding radius & top of an arrangement — for wrap sizing and camera framing. */
/**
 * Keeps a hand-placed head inside the paper wrap (manual mode). The wrap is sized by the rest of the
 * bouquet, so dragging one flower outward can't balloon the paper or pull the flower through it.
 */
export function clampToWrap(doc: BouquetDoc, uid: string, p: Vec3): Vec3 {
  if (!doc.wrap || doc.container) return p;
  const s = doc.stems.find((x) => x.uid === uid);
  const def = s && defOf(s.typeId);
  if (!s || !def) return p;
  const b = arrangementBounds(layoutBouquet({ ...doc, stems: doc.stems.filter((x) => x !== s) }));
  const fp = footprint(def, s.scale);
  const y = clamp(p[1], 0.03, b.top + 0.05);
  // under the rim the head must clear the paper; above it the stem still passes through the opening
  const above = y > wrapRimAt(p[0], p[2], b);
  const lim = Math.max(0.005, wrapRadiusAt(y, b) * (above ? 0.92 : 0.84) - fp * 0.35);
  const r = Math.hypot(p[0], p[2]);
  const k = r > lim ? lim / r : 1;
  return [p[0] * k, y, p[2] * k];
}

export function arrangementBounds(laid: Laid[]) {
  let rad = 0.06,
    top = 0.15;
  for (const L of laid) {
    rad = Math.max(rad, Math.hypot(L.head[0], L.head[2]) + L.radius * 0.6);
    top = Math.max(top, L.head[1] + L.radius);
  }
  return { radius: rad, top };
}

/** Heads packed into a box top (hat box / heart box) or around a flower crown — no visible stems. */
function packedLayout(doc: BouquetDoc, kind: 'box' | 'heartbox' | 'crown'): Laid[] {
  const r = mulberry32(doc.seed);
  const items = doc.stems.flatMap((s) => {
    const def = defOf(s.typeId);
    return def ? [{ s, def }] : [];
  });
  const sorted = [...items].sort((a, b) => b.def.size - a.def.size);
  const out: Laid[] = [];
  const n = sorted.length;
  const inHeart = (x: number, z: number) => {
    const X = x / 0.12,
      Y = -z / 0.12 + 0.15;
    return (X * X + Y * Y - 1) ** 3 - X * X * Y * Y * Y < 0;
  };
  let k = 0;
  for (const { s, def } of sorted) {
    const rad = Math.min(def.size / 2, 0.05) * s.scale;
    let head: Vec3, dir: Vec3;
    if (kind === 'crown') {
      const a = (k / Math.max(1, n)) * Math.PI * 2;
      head = [Math.cos(a) * 0.1, 0.006, Math.sin(a) * 0.1];
      dir = norm([Math.cos(a) * 0.6, 1, Math.sin(a) * 0.6]);
    } else {
      let x = 0,
        z = 0;
      for (let tries = 0; tries < 40; tries++) {
        const t = Math.sqrt((k + 0.5 + tries * 0.37) / Math.max(1, n + 2));
        const th = (k + tries) * GOLDEN_ANGLE;
        x = Math.cos(th) * t * 0.1;
        z = Math.sin(th) * t * 0.1;
        if (kind === 'box' || inHeart(x, z)) break;
      }
      head = [x, 0.004 + rad * 0.25, z];
      dir = norm([x * 1.5 + jitter(r, 0.1), 1, z * 1.5 + 0.12]);
    }
    k++;
    const pos = s.pos ?? head;
    out.push({ uid: s.uid, def, head: pos, dir, rot: s.rot, scale: s.scale, color: s.color, variant: s.variant, auto: !s.pos, radius: rad });
  }
  const order = new Map(doc.stems.map((s, i) => [s.uid, i]));
  return out.sort((a, b) => order.get(a.uid)! - order.get(b.uid)!);
}

export function isPacked(doc: BouquetDoc) {
  const c = doc.container ? CONTAINER_BY_ID.get(doc.container.typeId) : undefined;
  return !!c && (c.kind === 'box' || c.kind === 'heartbox' || c.kind === 'crown');
}
