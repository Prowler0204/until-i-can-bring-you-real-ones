import * as THREE from 'three';
import { getHeadGeometry, buildStemGeometry, createFloraMaterials, type FloraMaterials } from '../botany/build';
import { layoutBouquet, arrangementBounds, isPacked, type Laid } from '../bouquet/arrange';
import type { BouquetDoc } from '../bouquet/schema';
import { CONTAINER_BY_ID } from '../catalog/materials';
import { buildWrap, buildRibbon, buildContainer, buildAccessories, containerBottom, type Bounds } from './packaging';
import { hashString } from '../botany/rng';

const UP = new THREE.Vector3(0, 1, 0);

let sharedMats: FloraMaterials | null = null;
export const floraMaterials = () => (sharedMats ??= createFloraMaterials());

export function groundYFor(doc: BouquetDoc) {
  const c = doc.container ? CONTAINER_BY_ID.get(doc.container.typeId) : undefined;
  if (c) return c.kind === 'crown' ? -0.01 : containerBottom(c);
  return -0.265;
}

/**
 * One flower: oriented head (shared cached geometry) + its own stem with leaves.
 * The head group is a child so animations can sway/spring it independently of the stem.
 */
export function buildFlowerObject(L: Laid, doc: BouquetDoc, detail: number, mats = floraMaterials()): THREE.Group {
  const g = new THREE.Group();
  g.name = 'flower';
  g.userData.uid = L.uid;
  const head = new THREE.Group();
  head.name = 'head';
  const geo = getHeadGeometry(L.def, L.color, L.variant, detail);
  const add = (gg: THREE.BufferGeometry | null, m: THREE.Material) => {
    if (!gg) return;
    const mesh = new THREE.Mesh(gg, m);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    mesh.userData.shared = true; // cached geometry — never dispose per instance
    head.add(mesh);
  };
  add(geo.petals, mats.petal);
  add(geo.center, mats.center);
  add(geo.green, mats.green);
  const dir = new THREE.Vector3(...L.dir).normalize();
  head.position.set(...L.head);
  head.quaternion.setFromUnitVectors(UP, dir).multiply(new THREE.Quaternion().setFromAxisAngle(UP, L.rot));
  head.scale.setScalar(L.scale);
  g.add(head);
  const packed = isPacked(doc);
  if (!packed) {
    const c = doc.container ? CONTAINER_BY_ID.get(doc.container.typeId) : undefined;
    const bind = new THREE.Vector3(0, c ? -0.02 : 0, 0);
    const depth = c ? Math.max(0.12, -containerBottom(c) - 0.02) : 0.26;
    const sg = buildStemGeometry(head.position, dir, bind, L.def.stem, hashString(L.uid), detail, true, depth, c ? -Infinity : (L.leafFloor ?? -Infinity));
    const stem = new THREE.Mesh(sg, mats.stem);
    stem.castShadow = true;
    stem.name = 'stem';
    g.add(stem);
  }
  g.userData.headRadius = geo.radius * L.scale;
  return g;
}

export interface BuiltBouquet {
  group: THREE.Group;
  laid: Laid[];
  bounds: Bounds;
  groundY: number;
}

/** Whole bouquet as a plain three.js group — used for thumbnails, exports and the gift reveal. */
export function buildBouquetObject(doc: BouquetDoc, opts: { detail?: number; glass?: 'low' | 'high'; photos?: Map<string, THREE.Texture> } = {}): BuiltBouquet {
  const detail = opts.detail ?? 1;
  const mats = floraMaterials();
  const laid = layoutBouquet(doc);
  const bounds = arrangementBounds(laid);
  const group = new THREE.Group();
  for (const L of laid) group.add(buildFlowerObject(L, doc, detail, mats));
  const c = doc.container ? CONTAINER_BY_ID.get(doc.container.typeId) ?? null : null;
  if (c) group.add(buildContainer(c.id, doc.container!.color, opts.glass ?? 'high'));
  else if (doc.wrap) group.add(buildWrap(doc.wrap, bounds, doc.seed));
  group.add(buildRibbon(doc.ribbon, bounds, !!doc.wrap && !c, c));
  const groundY = groundYFor(doc);
  group.add(buildAccessories(doc, { laid, bounds, hasWrap: !!doc.wrap && !c, container: c, photos: opts.photos ?? new Map(), mats, groundY }));
  return { group, laid, bounds, groundY };
}
