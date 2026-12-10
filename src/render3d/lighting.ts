import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';

export interface LightingPreset {
  id: string;
  name: string;
  key: string; // colour
  keyIntensity: number;
  fill: string;
  fillIntensity: number;
  rim: string;
  rimIntensity: number;
  ambientSky: string;
  ambientGround: string;
  ambient: number;
  env: number;
  exposure: number;
  keyPos: [number, number, number];
  /** defaults: fill low on the left front, rim high behind on the left */
  fillPos?: [number, number, number];
  rimPos?: [number, number, number];
  /** a second, opposite rim so both edges of the silhouette catch light */
  rim2?: string;
  rim2Intensity?: number;
  rim2Pos?: [number, number, number];
  /** warm pool of light on the invisible ground (night stages over a transparent backdrop) */
  pool?: { color: string; strength: number };
  /** strength of the soft contact shadow under the bouquet (default 1) */
  contact?: number;
}

const FILL_POS: [number, number, number] = [-1.5, 0.6, 1.2];
const RIM_POS: [number, number, number] = [-0.6, 1.2, -2.0];

export const LIGHTING: LightingPreset[] = [
  { id: 'atelier', name: 'Atelier daylight', key: '#fff1dc', keyIntensity: 2.6, fill: '#dfe8ff', fillIntensity: 0.55, rim: '#ffe9c8', rimIntensity: 1.6, ambientSky: '#f4f1ea', ambientGround: '#4a4436', ambient: 0.5, env: 0.42, exposure: 1.0, keyPos: [1.2, 2.0, 1.6] },
  { id: 'window', name: 'Sunlit window', key: '#ffe2b0', keyIntensity: 3.6, fill: '#cfe0ff', fillIntensity: 0.45, rim: '#fff0d0', rimIntensity: 2.2, ambientSky: '#fff4e0', ambientGround: '#5a4a36', ambient: 0.42, env: 0.4, exposure: 1.0, keyPos: [-2.0, 1.6, 0.8] },
  { id: 'observatory', name: 'Observatory night', key: '#ffe0b8', keyIntensity: 2.6, fill: '#6a7ab8', fillIntensity: 0.5, rim: '#b8c8ff', rimIntensity: 2.8, ambientSky: '#2a3458', ambientGround: '#141826', ambient: 0.55, env: 0.24, exposure: 1.06, keyPos: [1.0, 2.0, 1.4] },
  { id: 'candle', name: 'Candlelight', key: '#ffc27a', keyIntensity: 2.8, fill: '#5a4a7a', fillIntensity: 0.35, rim: '#ffb060', rimIntensity: 1.9, ambientSky: '#3a2a22', ambientGround: '#140e0a', ambient: 0.45, env: 0.22, exposure: 1.05, keyPos: [1.4, 0.9, 1.2] },
  { id: 'dusk', name: 'Lavender dusk', key: '#ffd8c4', keyIntensity: 2.5, fill: '#b8a8f0', fillIntensity: 0.7, rim: '#f0c8ff', rimIntensity: 1.7, ambientSky: '#d8cdf0', ambientGround: '#3a2f48', ambient: 0.5, env: 0.36, exposure: 1.0, keyPos: [-1.2, 1.6, 1.4] },
  { id: 'studio', name: 'Soft studio', key: '#fffaf2', keyIntensity: 2.6, fill: '#f2f4ff', fillIntensity: 0.75, rim: '#ffffff', rimIntensity: 1.3, ambientSky: '#ffffff', ambientGround: '#8a8478', ambient: 0.55, env: 0.45, exposure: 1.0, keyPos: [0.8, 2.0, 2.0] },
  /**
   * Hero light for a bouquet standing straight in the night sky (transparent backdrop):
   * a warm lamp close by on the right, cool moonlight rimming both edges from behind so the
   * silhouette separates from the dark, a low blue fill, and a warm pool of lamplight underfoot.
   */
  {
    id: 'lamplight',
    name: 'Lamplight under the stars',
    key: '#ffcf96',
    keyIntensity: 3.6,
    keyPos: [1.5, 1.25, 1.9],
    fill: '#7180bd',
    fillIntensity: 0.45,
    fillPos: [-1.8, 0.35, 1.1],
    rim: '#bccaff',
    rimIntensity: 3.0,
    rimPos: [-0.8, 1.5, -2.0],
    rim2: '#a8b6ff',
    rim2Intensity: 1.3,
    rim2Pos: [1.1, 1.0, -2.0],
    ambientSky: '#3a4470',
    ambientGround: '#3a2c45',
    ambient: 0.45,
    env: 0.16,
    exposure: 1.04,
    pool: { color: '#ffb866', strength: 0.3 },
    contact: 0.8,
  },
];

export const LIGHTING_BY_ID = new Map(LIGHTING.map((l) => [l.id, l]));

/**
 * Catalog thumbnails sit straight on the page sky (deep blue at night, pale blue-grey by day), so
 * they get their own light: a warm key, a gentle fill and a cool rim that keeps pale petals from
 * dissolving into a light sky and dark ones from sinking into the night.
 */
export const PORTRAIT_LIGHT: LightingPreset = {
  id: 'portrait',
  name: 'Portrait',
  key: '#fff0dc',
  keyIntensity: 3.0,
  keyPos: [1.1, 1.9, 1.7],
  fill: '#cdd6ff',
  fillIntensity: 0.7,
  fillPos: [-1.7, 0.5, 1.2],
  rim: '#d6e0ff',
  rimIntensity: 2.4,
  rimPos: [-1.0, 1.3, -1.9],
  rim2: '#ffe6c8',
  rim2Intensity: 1.0,
  rim2Pos: [1.5, 0.8, -1.4],
  ambientSky: '#e8ecff',
  ambientGround: '#5a5048',
  ambient: 0.5,
  env: 0.3,
  exposure: 1.0,
};

const envCache = new WeakMap<THREE.WebGLRenderer, THREE.Texture>();
/** Procedural studio environment for reflections — generated locally, no network. */
export function studioEnvironment(renderer: THREE.WebGLRenderer): THREE.Texture {
  let t = envCache.get(renderer);
  if (!t) {
    const pmrem = new THREE.PMREMGenerator(renderer);
    t = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    pmrem.dispose();
    envCache.set(renderer, t);
  }
  return t;
}

export const fillPosOf = (p: LightingPreset) => p.fillPos ?? FILL_POS;
export const rimPosOf = (p: LightingPreset) => p.rimPos ?? RIM_POS;

/** Imperative light rig for non-R3F renderers (contact sheet, thumbnails, bouquet portraits). */
export function addLightRig(scene: THREE.Scene, p: LightingPreset) {
  const hemi = new THREE.HemisphereLight(p.ambientSky, p.ambientGround, p.ambient);
  const key = new THREE.DirectionalLight(p.key, p.keyIntensity);
  key.position.set(...p.keyPos);
  const fill = new THREE.DirectionalLight(p.fill, p.fillIntensity);
  fill.position.set(...fillPosOf(p));
  const rim = new THREE.DirectionalLight(p.rim, p.rimIntensity);
  rim.position.set(...rimPosOf(p));
  scene.add(hemi, key, fill, rim);
  let rim2: THREE.DirectionalLight | null = null;
  if (p.rim2 && p.rim2Intensity) {
    rim2 = new THREE.DirectionalLight(p.rim2, p.rim2Intensity);
    rim2.position.set(...(p.rim2Pos ?? [1.4, 1.0, -1.6]));
    scene.add(rim2);
  }
  return { hemi, key, fill, rim, rim2 };
}
