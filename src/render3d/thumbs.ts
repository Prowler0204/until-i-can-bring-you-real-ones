import * as THREE from 'three';
import { FLOWER_BY_ID } from '../catalog/flowers';
import { GREENERY_BY_ID } from '../catalog/greenery';
import { floraMaterials } from './bouquetObject';
import { headGroup, frameGroup } from './headMesh';
import { addLightRig, LIGHTING_BY_ID } from './lighting';
import { whenIdle } from './idle';

/**
 * Catalog thumbnails rendered on demand by one small offscreen renderer, queued so the UI stays
 * responsive. Results are cached as object URLs for the session.
 */
const cache = new Map<string, Promise<string>>();
let renderer: THREE.WebGLRenderer | null = null;
let scene: THREE.Scene | null = null;
let cam: THREE.PerspectiveCamera | null = null;
const queue: { key: string; run: () => void }[] = [];
let busy = false;
let failed = false;
const SIZE = 192;

function ensure() {
  if (renderer || failed) return !failed;
  try {
    renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true });
    // the per-shader error check forces each compile to finish on the spot; keep it to development
    renderer.debug.checkShaderErrors = import.meta.env.DEV;
    renderer.setPixelRatio(1);
    renderer.setSize(SIZE, SIZE, false);
    renderer.toneMapping = THREE.NeutralToneMapping;
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.setClearColor(0, 0);
    scene = new THREE.Scene();
    // no environment map: building one (PMREM) compiles heavy blur shaders and froze the page for
    // ~300 ms. A soft hemisphere fill stands in for the reflections at this size.
    addLightRig(scene, LIGHTING_BY_ID.get('studio')!);
    scene.add(new THREE.HemisphereLight('#ffffff', '#b8b0a4', 0.9));
    cam = new THREE.PerspectiveCamera(30, 1, 0.01, 10);
    renderer.domElement.addEventListener('webglcontextlost', () => {
      renderer = null;
      failed = true;
    });
    return true;
  } catch {
    failed = true;
    return false;
  }
}

let scheduled = false;
/** Runs the next job in a quiet moment, so thumbnails never stall a page build or an animation. */
function pump() {
  if (busy || scheduled || !queue.length) return;
  scheduled = true;
  void whenIdle(150).then(() => {
    scheduled = false;
    if (busy) return;
    const job = queue.shift();
    if (!job) return;
    busy = true;
    job.run();
  });
}

export function flowerThumb(id: string, color: string): Promise<string> {
  const key = id + '|' + color;
  const hit = cache.get(key);
  if (hit) return hit;
  const p = new Promise<string>((resolve) => {
    queue.push({
      key,
      run: () => {
        const done = (url: string) => {
          busy = false;
          resolve(url);
          pump();
        };
        const def = FLOWER_BY_ID.get(id) ?? GREENERY_BY_ID.get(id);
        if (!def || !ensure()) return done('');
        const g = headGroup(def, color, floraMaterials(), 0.7);
        scene!.add(g);
        frameGroup(cam!, g, 0.55, 0.3, 1.02);
        const r = renderer!;
        void r
          .compileAsync(scene!, cam!)
          .catch(() => undefined)
          .then(() => {
            if (!renderer) return done('');
            r.render(scene!, cam!);
            scene!.remove(g);
            r.domElement.toBlob((b) => done(b ? URL.createObjectURL(b) : ''), 'image/png');
          });
      },
    });
    pump();
  });
  cache.set(key, p);
  return p;
}
