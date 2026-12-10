import { FLOWER_BY_ID } from '../catalog/flowers';
import { GREENERY_BY_ID } from '../catalog/greenery';
import { WRAP_BY_ID, RIBBON_BY_ID, CONTAINER_BY_ID, ACCESSORY_BY_ID, BACKDROP_BY_ID, STATIONERY_BY_ID, SEAL_BY_ID } from '../catalog/materials';
import { LIGHTING_BY_ID } from '../render3d/lighting';
import { ARRANGEMENT_BY_ID } from './styles';

/**
 * Versioned, renderer-independent bouquet document. Everything needed to rebuild a bouquet
 * (3D or illustrated) lives here; no three.js objects, no derived geometry.
 */
export const BOUQUET_FORMAT = 'until-real-ones/bouquet';
export const BOUQUET_VERSION = 1;

export type Vec3 = [number, number, number];

export interface StemItem {
  uid: string;
  kind: 'flower' | 'green';
  typeId: string;
  color: string; // #rrggbb
  /** manual head position; null = placed by the arrangement algorithm */
  pos: Vec3 | null;
  rot: number; // spin around the head axis (rad)
  tilt: [number, number]; // extra tilt offsets (rad)
  scale: number;
  variant: number; // natural-variation seed
  /** optional hidden message revealed when the flower is touched (special bouquets) */
  message?: string;
}

export interface WrapLayer {
  materialId: string;
  color: string;
  patternColor: string;
}

export interface Wrapping {
  shape: 'cone' | 'korean' | 'flat' | 'ruffle';
  layers: WrapLayer[];
  text: string;
}

export interface Ribbon {
  materialId: string;
  color: string;
  width: number; // 0.5–2 multiplier
  bow: 'classic' | 'double' | 'knot' | 'trailing' | 'none';
  height: number; // −1..1 along the binding area
}

export interface ContainerChoice {
  typeId: string;
  color: string;
}

export interface Accessory {
  uid: string;
  typeId: string;
  color: string;
  slot: 'front' | 'left' | 'right' | 'nestled' | 'base';
  /** id of a locally stored photo (Polaroid accessory) */
  photoId?: string;
  label?: string;
}

export interface Card {
  show: boolean;
  text: string;
  stationery: string;
  font: 'script' | 'serif' | 'hand' | 'sans';
  ink: string;
  seal: string;
}

export interface BouquetMeta {
  origin: 'made' | 'received' | 'gift' | 'sent';
  from?: string;
  to?: string;
  favourite?: boolean;
  collections?: string[];
  note?: string;
  /** soft-delete: archived bouquets live in the trash until restored */
  archived?: number;
}

export interface BouquetDoc {
  format: typeof BOUQUET_FORMAT;
  version: number;
  id: string;
  name: string;
  createdAt: number;
  updatedAt: number;
  seed: number;
  style: string;
  stems: StemItem[];
  wrap: Wrapping | null; // null when a container is used
  ribbon: Ribbon;
  container: ContainerChoice | null;
  accessories: Accessory[];
  card: Card;
  scene: { backdrop: string; lighting: string };
  meta: BouquetMeta;
}

export const uid = () => (crypto.randomUUID ? crypto.randomUUID() : Math.random().toString(36).slice(2) + Date.now().toString(36)).replace(/-/g, '').slice(0, 16);

export function defaultCard(): Card {
  return { show: false, text: '', stationery: 'cotton', font: 'script', ink: '#2a2a3a', seal: 'sunflower' };
}

export function newBouquet(partial: Partial<BouquetDoc> = {}): BouquetDoc {
  const now = Date.now();
  return {
    format: BOUQUET_FORMAT,
    version: BOUQUET_VERSION,
    id: uid(),
    name: 'Untitled bouquet',
    createdAt: now,
    updatedAt: now,
    seed: Math.floor(Math.random() * 1e9),
    style: 'hand-tied',
    stems: [],
    wrap: { shape: 'cone', layers: [{ materialId: 'kraft', color: '#c8a27a', patternColor: '#8a6a4a' }, { materialId: 'tissue', color: '#f4ece0', patternColor: '#ffffff' }], text: '' },
    ribbon: { materialId: 'satin', color: '#f2e8d8', width: 1, bow: 'classic', height: 0 },
    container: null,
    accessories: [],
    card: defaultCard(),
    // no painted backdrop: a new bouquet stands in the page's sky until a setting is chosen
    scene: { backdrop: 'transparent', lighting: 'observatory' },
    meta: { origin: 'made' },
    ...partial,
  };
}

export function stemFor(typeId: string, color?: string, variant?: number): StemItem {
  const fl = FLOWER_BY_ID.get(typeId);
  const gr = GREENERY_BY_ID.get(typeId);
  const def = fl ?? gr;
  if (!def) throw new Error('Unknown flower ' + typeId);
  return { uid: uid(), kind: fl ? 'flower' : 'green', typeId, color: color ?? def.colors[0].hex, pos: null, rot: Math.random() * Math.PI * 2, tilt: [0, 0], scale: 1, variant: variant ?? Math.floor(Math.random() * 3), message: undefined };
}

// ───────────────────────────── Validation ─────────────────────────────

export class BouquetValidationError extends Error {}

const HEX = /^#[0-9a-fA-F]{6}$/;
const num = (v: unknown, lo: number, hi: number, d: number) => (typeof v === 'number' && Number.isFinite(v) ? Math.min(hi, Math.max(lo, v)) : d);
const str = (v: unknown, max: number, d = '') => (typeof v === 'string' ? v.slice(0, max) : d);
const hex = (v: unknown, d: string) => (typeof v === 'string' && HEX.test(v) ? v.toLowerCase() : d);
const oneOf = <T extends string>(v: unknown, allowed: readonly T[], d: T): T => (allowed.includes(v as T) ? (v as T) : d);
const idOk = (v: unknown, map: Map<string, unknown>, d: string) => (typeof v === 'string' && map.has(v) ? v : d);
const safeId = (v: unknown) => (typeof v === 'string' && /^[a-zA-Z0-9_-]{1,40}$/.test(v) ? v : uid());

export const MAX_STEMS = 400;
export const MAX_TEXT = 2000;

/**
 * Rebuilds a bouquet from untrusted input, keeping only known fields, whitelisted ids,
 * clamped numbers and length-limited strings. Never trusts structure from files or links.
 */
export function sanitizeBouquet(input: unknown): BouquetDoc {
  if (!input || typeof input !== 'object') throw new BouquetValidationError('This is not a bouquet file.');
  const o = migrate(input as Record<string, unknown>);
  if (o.format !== BOUQUET_FORMAT) throw new BouquetValidationError('This file is not a bouquet from this atelier.');
  const base = newBouquet();
  const stemsIn = Array.isArray(o.stems) ? o.stems.slice(0, MAX_STEMS) : [];
  const stems: StemItem[] = [];
  for (const s of stemsIn) {
    if (!s || typeof s !== 'object') continue;
    const r = s as Record<string, unknown>;
    const typeId = typeof r.typeId === 'string' ? r.typeId : '';
    const def = FLOWER_BY_ID.get(typeId) ?? GREENERY_BY_ID.get(typeId);
    if (!def) continue; // unknown flowers are skipped, not fatal
    const p = Array.isArray(r.pos) && r.pos.length === 3 ? (r.pos.map((x) => num(x, -2, 2, 0)) as Vec3) : null;
    const t = Array.isArray(r.tilt) ? ([num(r.tilt[0], -1.5, 1.5, 0), num(r.tilt[1], -1.5, 1.5, 0)] as [number, number]) : ([0, 0] as [number, number]);
    stems.push({
      uid: safeId(r.uid),
      kind: FLOWER_BY_ID.has(typeId) ? 'flower' : 'green',
      typeId,
      color: hex(r.color, def.colors[0].hex),
      pos: p,
      rot: num(r.rot, -100, 100, 0),
      tilt: t,
      scale: num(r.scale, 0.3, 3, 1),
      variant: Math.round(num(r.variant, 0, 7, 0)),
      message: typeof r.message === 'string' && r.message.trim() ? str(r.message, 600) : undefined,
    });
  }
  const w = o.wrap as Record<string, unknown> | null | undefined;
  let wrap: Wrapping | null = null;
  if (w && typeof w === 'object') {
    const layers = (Array.isArray(w.layers) ? w.layers : []).slice(0, 4).map((l) => {
      const r = (l ?? {}) as Record<string, unknown>;
      return { materialId: idOk(r.materialId, WRAP_BY_ID, 'kraft'), color: hex(r.color, '#c8a27a'), patternColor: hex(r.patternColor, '#ffffff') };
    });
    wrap = { shape: oneOf(w.shape, ['cone', 'korean', 'flat', 'ruffle'] as const, 'cone'), layers: layers.length ? layers : base.wrap!.layers, text: str(w.text, 80) };
  }
  const rb = (o.ribbon ?? {}) as Record<string, unknown>;
  const ribbon: Ribbon = { materialId: idOk(rb.materialId, RIBBON_BY_ID, 'satin'), color: hex(rb.color, '#f2e8d8'), width: num(rb.width, 0.4, 2.5, 1), bow: oneOf(rb.bow, ['classic', 'double', 'knot', 'trailing', 'none'] as const, 'classic'), height: num(rb.height, -1, 1, 0) };
  const ct = o.container as Record<string, unknown> | null | undefined;
  const container = ct && typeof ct === 'object' && typeof ct.typeId === 'string' && CONTAINER_BY_ID.has(ct.typeId) ? { typeId: ct.typeId, color: hex(ct.color, '#ffffff') } : null;
  const accessories: Accessory[] = (Array.isArray(o.accessories) ? o.accessories : []).slice(0, 24).flatMap((a) => {
    const r = (a ?? {}) as Record<string, unknown>;
    if (typeof r.typeId !== 'string' || !ACCESSORY_BY_ID.has(r.typeId)) return [];
    return [{ uid: safeId(r.uid), typeId: r.typeId, color: hex(r.color, '#ffffff'), slot: oneOf(r.slot, ['front', 'left', 'right', 'nestled', 'base'] as const, 'front'), photoId: typeof r.photoId === 'string' ? safeId(r.photoId) : undefined, label: r.label ? str(r.label, 40) : undefined }];
  });
  const cd = (o.card ?? {}) as Record<string, unknown>;
  const card: Card = { show: cd.show === true, text: str(cd.text, MAX_TEXT), stationery: idOk(cd.stationery, STATIONERY_BY_ID, 'cotton'), font: oneOf(cd.font, ['script', 'serif', 'hand', 'sans'] as const, 'script'), ink: hex(cd.ink, '#2a2a3a'), seal: idOk(cd.seal, SEAL_BY_ID, 'sunflower') };
  const sc = (o.scene ?? {}) as Record<string, unknown>;
  const m = (o.meta ?? {}) as Record<string, unknown>;
  const now = Date.now();
  return {
    format: BOUQUET_FORMAT,
    version: BOUQUET_VERSION,
    id: safeId(o.id),
    name: str(o.name, 80, 'Untitled bouquet').trim() || 'Untitled bouquet',
    createdAt: num(o.createdAt, 0, now + 864e5, now),
    updatedAt: num(o.updatedAt, 0, now + 864e5, now),
    seed: Math.round(num(o.seed, 0, 2 ** 31, 1)),
    style: idOk(o.style, ARRANGEMENT_BY_ID, 'hand-tied'),
    stems,
    wrap: container ? null : wrap,
    ribbon,
    container,
    accessories,
    card,
    scene: { backdrop: idOk(sc.backdrop, BACKDROP_BY_ID, 'atelier'), lighting: idOk(sc.lighting, LIGHTING_BY_ID, 'atelier') },
    meta: {
      origin: oneOf(m.origin, ['made', 'received', 'gift', 'sent'] as const, 'made'),
      from: m.from ? str(m.from, 60) : undefined,
      to: m.to ? str(m.to, 60) : undefined,
      favourite: m.favourite === true,
      collections: Array.isArray(m.collections) ? m.collections.filter((c): c is string => typeof c === 'string').slice(0, 20).map((c) => c.slice(0, 40)) : [],
      note: m.note ? str(m.note, MAX_TEXT) : undefined,
      archived: typeof m.archived === 'number' ? m.archived : undefined,
    },
  };
}

/** Schema migrations. Each step upgrades one version; unknown future versions are rejected. */
export function migrate(o: Record<string, unknown>): Record<string, unknown> {
  const v = typeof o.version === 'number' ? o.version : 0;
  if (v > BOUQUET_VERSION) throw new BouquetValidationError('This bouquet was made with a newer version of the atelier. Please refresh to update.');
  // v0 → v1 would go here when the format changes. Keep old steps forever.
  return o;
}

export function cloneBouquet(doc: BouquetDoc, patch: Partial<BouquetDoc> = {}): BouquetDoc {
  const c = structuredClone(doc);
  const now = Date.now();
  return { ...c, id: uid(), createdAt: now, updatedAt: now, ...patch };
}
