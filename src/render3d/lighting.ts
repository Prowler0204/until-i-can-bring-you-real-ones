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
}

export const LIGHTING: LightingPreset[] = [
  { id: 'atelier', name: 'Atelier daylight', key: '#fff3e2', keyIntensity: 2.1, fill: '#dfe8ff', fillIntensity: 0.6, rim: '#ffe9c8', rimIntensity: 1.4, ambientSky: '#f4f1ea', ambientGround: '#4a4436', ambient: 0.55, env: 0.55, exposure: 1.0, keyPos: [1.2, 2.0, 1.6] },
  { id: 'window', name: 'Sunlit window', key: '#ffe2b0', keyIntensity: 3.4, fill: '#cfe0ff', fillIntensity: 0.5, rim: '#fff0d0', rimIntensity: 2.0, ambientSky: '#fff4e0', ambientGround: '#5a4a36', ambient: 0.45, env: 0.5, exposure: 1.02, keyPos: [-2.0, 1.6, 0.8] },
  { id: 'observatory', name: 'Observatory night', key: '#cdd8ff', keyIntensity: 1.6, fill: '#6a7ab8', fillIntensity: 0.5, rim: '#ffd9a0', rimIntensity: 2.4, ambientSky: '#2a3458', ambientGround: '#0c0f1a', ambient: 0.5, env: 0.32, exposure: 1.08, keyPos: [1.0, 2.2, 1.2] },
  { id: 'candle', name: 'Candlelight', key: '#ffc27a', keyIntensity: 2.4, fill: '#5a4a7a', fillIntensity: 0.35, rim: '#ffb060', rimIntensity: 1.8, ambientSky: '#3a2a22', ambientGround: '#140e0a', ambient: 0.45, env: 0.3, exposure: 1.05, keyPos: [1.4, 0.9, 1.2] },
  { id: 'dusk', name: 'Lavender dusk', key: '#ffd2c0', keyIntensity: 2.0, fill: '#b8a8f0', fillIntensity: 0.8, rim: '#f0c0ff', rimIntensity: 1.4, ambientSky: '#d8cdf0', ambientGround: '#3a2f48', ambient: 0.55, env: 0.45, exposure: 1.0, keyPos: [-1.2, 1.6, 1.4] },
  { id: 'studio', name: 'Soft studio', key: '#ffffff', keyIntensity: 2.2, fill: '#ffffff', fillIntensity: 0.9, rim: '#ffffff', rimIntensity: 1.0, ambientSky: '#ffffff', ambientGround: '#8a8478', ambient: 0.65, env: 0.6, exposure: 1.0, keyPos: [0.8, 2.0, 2.0] },
];

export const LIGHTING_BY_ID = new Map(LIGHTING.map((l) => [l.id, l]));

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

/** Imperative light rig for non-R3F renderers (contact sheet, thumbnails). */
export function addLightRig(scene: THREE.Scene, p: LightingPreset) {
  const hemi = new THREE.HemisphereLight(p.ambientSky, p.ambientGround, p.ambient);
  const key = new THREE.DirectionalLight(p.key, p.keyIntensity);
  key.position.set(...p.keyPos);
  const fill = new THREE.DirectionalLight(p.fill, p.fillIntensity);
  fill.position.set(-1.5, 0.6, 1.2);
  const rim = new THREE.DirectionalLight(p.rim, p.rimIntensity);
  rim.position.set(-0.6, 1.2, -2.0);
  scene.add(hemi, key, fill, rim);
  return { hemi, key, fill, rim };
}
