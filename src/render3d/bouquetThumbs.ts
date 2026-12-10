import * as THREE from 'three';
import type { BouquetDoc } from '../bouquet/schema';
import { buildBouquetObject } from './bouquetObject';
import { disposeGroup } from './packaging';
import { LIGHTING_BY_ID } from './lighting';
import { paintBackdrop } from './backdrop';
import { BACKDROP_BY_ID } from '../catalog/materials';
import { whenIdle } from './idle';

/** Small bouquet portraits for the collection, rendered one at a time offscreen and cached. */
const cache = new Map<string, Promise<string>>();
let renderer: THREE.WebGLRenderer | null = null;
let chain: Promise<unknown> = Promise.resolve();
const W = 320,
  H = 400;

function ensure() {
  if (renderer) return renderer;
  try {
    renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true });
    renderer.debug.checkShaderErrors = import.meta.env.DEV;
    renderer.setPixelRatio(1);
    renderer.setSize(W, H, false);
    renderer.toneMapping = THREE.NeutralToneMapping;
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.setClearColor(0, 0);
    renderer.domElement.addEventListener('webglcontextlost', () => (renderer = null));
  } catch {
    renderer = null;
  }
  return renderer;
}

export function bouquetThumb(doc: BouquetDoc): Promise<string> {
  const key = doc.id + ':' + doc.updatedAt;
  const hit = cache.get(key);
  if (hit) return hit;
  const p = (chain = chain.then(
    () =>
      // one portrait per quiet moment, shaders compiled in parallel first: no frame is ever blocked
      new Promise<string>((resolve) => void whenIdle(400).then(async () => {
        const r = ensure();
        if (!r) return resolve('');
        const scene = new THREE.Scene();
        // no environment map: building one compiles heavy blur shaders (a ~300 ms freeze); a soft fill stands in
        scene.add(new THREE.HemisphereLight('#ffffff', '#b8b0a4', 0.8));
        const L = LIGHTING_BY_ID.get(doc.scene.lighting) ?? LIGHTING_BY_ID.get('atelier')!;
        r.toneMappingExposure = L.exposure;
        scene.add(new THREE.HemisphereLight(L.ambientSky, L.ambientGround, L.ambient));
        const key = new THREE.DirectionalLight(L.key, L.keyIntensity);
        key.position.set(...L.keyPos);
        const rim = new THREE.DirectionalLight(L.rim, L.rimIntensity);
        rim.position.set(-0.6, 1.2, -2);
        scene.add(key, rim);
        const built = buildBouquetObject(doc, { detail: 0.6, glass: 'low' });
        scene.add(built.group);
        const cam = new THREE.PerspectiveCamera(30, W / H, 0.02, 20);
        const top = built.bounds.top,
          bottom = built.groundY;
        const cy = (top + bottom) / 2;
        const span = Math.max((top - bottom) / 2 + 0.04, (built.bounds.radius + 0.06) / (W / H));
        const dist = span / Math.tan(THREE.MathUtils.degToRad(15)) * 1.05;
        cam.position.set(0, cy + dist * 0.12, dist);
        cam.lookAt(0, cy, 0);
        await r.compileAsync(scene, cam).catch(() => undefined);
        r.render(scene, cam);
        const c = document.createElement('canvas');
        c.width = W;
        c.height = H;
        const ctx = c.getContext('2d')!;
        const bd = BACKDROP_BY_ID.get(doc.scene.backdrop === 'transparent' ? 'cream' : doc.scene.backdrop) ?? BACKDROP_BY_ID.get('cream')!;
        paintBackdrop(ctx, W, H, bd, 0, 0.4);
        ctx.drawImage(r.domElement, 0, 0);
        scene.remove(built.group);
        disposeGroup(built.group);
        c.toBlob((b) => resolve(b ? URL.createObjectURL(b) : ''), 'image/jpeg', 0.86);
      })),
  ) as Promise<string>);
  cache.set(key, p);
  return p;
}
