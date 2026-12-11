import { Canvas, useFrame, useThree, type ThreeEvent } from '@react-three/fiber';
import { forwardRef, memo, useEffect, useMemo, useRef, useState } from 'react';
import * as THREE from 'three';
import { useCovered } from '../app/cover';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import type { BouquetDoc, Vec3 } from '../bouquet/schema';
import { layoutBouquet, arrangementBounds, type Laid } from '../bouquet/arrange';
import { buildFlowerObject, floraMaterials, groundYFor } from './bouquetObject';
import { buildWrap, buildRibbon, buildContainer, buildAccessories, disposeGroup, type Bounds } from './packaging';
import { CONTAINER_BY_ID, BACKDROP_BY_ID } from '../catalog/materials';
import { LIGHTING_BY_ID, studioEnvironment, fillPosOf, rimPosOf, type LightingPreset } from './lighting';
import { paintBackdrop } from './backdrop';

export type CameraPreset = 'front' | 'three-quarter' | 'side' | 'top' | 'low';
export const CAMERA_PRESETS: Record<CameraPreset, { label: string; dir: [number, number, number] }> = {
  front: { label: 'Front', dir: [0, 0.12, 1] },
  'three-quarter': { label: '¾ view', dir: [0.55, 0.32, 0.8] },
  side: { label: 'Side', dir: [1, 0.15, 0.05] },
  top: { label: 'From above', dir: [0, 1, 0.35] },
  low: { label: 'Low angle', dir: [0.2, -0.05, 1] },
};

export interface StageApi {
  gl: THREE.WebGLRenderer;
  scene: THREE.Scene;
  camera: THREE.PerspectiveCamera;
  root: THREE.Group;
  target: THREE.Vector3;
  bounds: Bounds;
  groundY: number;
  invalidate: () => void;
}

export interface StageProps {
  doc: BouquetDoc;
  detail: number;
  shadows: boolean;
  shadowMap: number;
  dpr: [number, number];
  sway: boolean;
  glass: 'low' | 'high';
  interactive?: boolean;
  selected?: string | null;
  onSelect?: (uid: string | null) => void;
  manual?: boolean;
  onDragStart?: (uid: string) => void;
  onDrag?: (uid: string, pos: Vec3) => void;
  onDragEnd?: (uid: string) => void;
  onFlowerTap?: (uid: string) => void;
  camera?: CameraPreset;
  cameraKey?: number;
  autoRotate?: boolean;
  backdrop?: string; // overrides doc.scene.backdrop
  lighting?: string;
  arrival?: Record<string, number>;
  photos?: Map<string, THREE.Texture>;
  reducedMotion?: boolean;
  onContextLost?: () => void;
  className?: string;
  /** cinematic reveal: flowers settle in, wrap & ribbon fade in */
  reveal?: number; // timestamp, 0 = off
  ariaLabel?: string;
}

// ───────────────────────────── Backdrop layer ─────────────────────────────

function BackdropCanvas({ id, animate }: { id: string; animate: boolean }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const c = ref.current!;
    const bd = BACKDROP_BY_ID.get(id) ?? BACKDROP_BY_ID.get('atelier')!;
    let raf = 0,
      last = 0;
    const draw = (now: number) => {
      const r = c.getBoundingClientRect();
      const dpr = Math.min(1.5, window.devicePixelRatio || 1);
      const w = Math.max(2, Math.round(r.width * dpr)),
        h = Math.max(2, Math.round(r.height * dpr));
      if (c.width !== w || c.height !== h) {
        c.width = w;
        c.height = h;
      }
      paintBackdrop(c.getContext('2d')!, w, h, bd, now / 1000, dpr);
    };
    const loop = (now: number) => {
      if (now - last > 66) {
        draw(now);
        last = now;
      }
      raf = requestAnimationFrame(loop);
    };
    draw(0);
    const animated = animate && !!bd.particles;
    if (animated) raf = requestAnimationFrame(loop);
    const ro = new ResizeObserver(() => draw(performance.now()));
    ro.observe(c);
    return () => {
      cancelAnimationFrame(raf);
      ro.disconnect();
    };
  }, [id, animate]);
  return <canvas ref={ref} className="stage-backdrop" aria-hidden="true" />;
}

// ───────────────────────────── Scene parts ─────────────────────────────

function Rig({ preset, shadows, shadowMap, bounds }: { preset: LightingPreset; shadows: boolean; shadowMap: number; bounds: Bounds }) {
  const { gl, scene } = useThree();
  useEffect(() => {
    scene.environment = studioEnvironment(gl);
    scene.environmentIntensity = preset.env;
    gl.toneMapping = THREE.NeutralToneMapping;
    gl.toneMappingExposure = preset.exposure;
  }, [gl, scene, preset]);
  const key = useRef<THREE.DirectionalLight>(null);
  useEffect(() => {
    const l = key.current;
    if (!l) return;
    const s = Math.max(0.35, bounds.radius * 2.2);
    const cam = l.shadow.camera as THREE.OrthographicCamera;
    cam.left = -s;
    cam.right = s;
    cam.top = s;
    cam.bottom = -s;
    cam.near = 0.1;
    cam.far = 8;
    cam.updateProjectionMatrix();
    l.shadow.bias = -0.0004;
    l.shadow.normalBias = 0.02;
    l.shadow.radius = 6;
    l.target.position.set(0, 0.05, 0);
    l.target.updateMatrixWorld();
  }, [bounds.radius, shadowMap]);
  return (
    <>
      <hemisphereLight args={[preset.ambientSky, preset.ambientGround, preset.ambient]} />
      <directionalLight ref={key} color={preset.key} intensity={preset.keyIntensity} position={preset.keyPos} castShadow={shadows} shadow-mapSize={[shadowMap, shadowMap]} />
      <directionalLight color={preset.fill} intensity={preset.fillIntensity} position={fillPosOf(preset)} />
      <directionalLight color={preset.rim} intensity={preset.rimIntensity} position={rimPosOf(preset)} />
      {preset.rim2 && preset.rim2Intensity ? <directionalLight color={preset.rim2} intensity={preset.rim2Intensity} position={preset.rim2Pos ?? [1.4, 1.0, -1.6]} /> : null}
    </>
  );
}

/** Shadow catcher whose shadows fade out radially, so long shadows never cut off at a hard edge. */
function fadingShadowMaterial(opacity: number, fade: number) {
  const m = new THREE.ShadowMaterial({ transparent: true, opacity });
  m.onBeforeCompile = (sh) => {
    sh.uniforms.uFade = { value: fade };
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec2 vGP;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvGP = position.xy;');
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying vec2 vGP;\nuniform float uFade;')
      .replace('gl_FragColor = vec4( color, opacity * ( 1.0 - getShadowMask() ) );', 'gl_FragColor = vec4( color, opacity * ( 1.0 - getShadowMask() ) * (1.0 - smoothstep(uFade * 0.35, uFade, length(vGP))) );');
  };
  m.customProgramCacheKey = () => 'fadeShadow';
  return m;
}

/** Soft radial falloff (grey levels, read as an alphaMap) shared by the contact shadow and the light pool. */
let falloffTex: THREE.CanvasTexture | null = null;
function falloff() {
  if (falloffTex) return falloffTex;
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const x = c.getContext('2d')!;
  x.fillStyle = '#000';
  x.fillRect(0, 0, 128, 128);
  const g = x.createRadialGradient(64, 64, 0, 64, 64, 64);
  // gaussian-like: no visible rim where the disc ends
  for (let i = 0; i <= 8; i++) {
    const t = i / 8;
    const v = Math.round(255 * Math.exp(-t * t * 4.2) * (1 - t));
    g.addColorStop(t, `rgb(${v},${v},${v})`);
  }
  x.fillStyle = g;
  x.fillRect(0, 0, 128, 128);
  falloffTex = new THREE.CanvasTexture(c);
  return falloffTex;
}

/**
 * Warm light pool: a soft, low-alpha glow on the invisible ground. On a transparent stage it is
 * composited over the page's own night sky, like lamplight spilling around the bouquet's foot.
 * (Plain alpha blending, so the canvas stays valid premultiplied output in every browser.)
 */
function poolMaterial(color: string, strength: number) {
  return new THREE.MeshBasicMaterial({ color, alphaMap: falloff(), opacity: strength, transparent: true, depthWrite: false, toneMapped: false });
}

function Ground({ y, radius, shadows, preset }: { y: number; radius: number; shadows: boolean; preset: LightingPreset }) {
  const shadowMat = useMemo(() => fadingShadowMaterial(0.2 * (preset.contact ?? 1), Math.max(0.35, radius * 2.2)), [radius, preset.contact]);
  const contactMat = useMemo(() => new THREE.MeshBasicMaterial({ color: '#000000', alphaMap: falloff(), transparent: true, depthWrite: false, opacity: 0.5 * (preset.contact ?? 1) }), [preset.contact]);
  const pool = preset.pool;
  const poolMat = useMemo(() => (pool ? poolMaterial(pool.color, pool.strength) : null), [pool]);
  useEffect(() => () => void (contactMat.dispose(), poolMat?.dispose(), shadowMat.dispose()), [contactMat, poolMat, shadowMat]);
  return (
    <group position={[0, y, 0]}>
      {poolMat && (
        <mesh rotation-x={-Math.PI / 2} position={[0.04, 0.0002, 0.05]} renderOrder={-2} material={poolMat}>
          <planeGeometry args={[radius * 3.8, radius * 2.7]} />
        </mesh>
      )}
      <mesh rotation-x={-Math.PI / 2} position={[0, 0.0005, 0.02]} renderOrder={-1} material={contactMat}>
        <planeGeometry args={[radius * 2.6, radius * 2.0]} />
      </mesh>
      {shadows && (
        <mesh rotation-x={-Math.PI / 2} receiveShadow material={shadowMat}>
          <planeGeometry args={[3, 3]} />
        </mesh>
      )}
    </group>
  );
}

const Prim = memo(function Prim({ build, deps }: { build: () => THREE.Object3D; deps: string }) {
  const obj = useMemo(build, [deps]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => () => disposeGroup(obj), [obj]);
  return <primitive object={obj} />;
});

interface FlowerProps {
  L: Laid;
  doc: BouquetDoc;
  detail: number;
  sway: boolean;
  arrivedAt?: number;
  reveal?: number;
  index: number;
  interactive: boolean;
  onDown?: (e: ThreeEvent<PointerEvent>, uid: string) => void;
}

const Flower = memo(
  function Flower({ L, doc, detail, sway, arrivedAt, reveal, index, interactive, onDown }: FlowerProps) {
    const obj = useMemo(() => buildFlowerObject(L, doc, detail), [L.uid, L.head.join(','), L.dir.join(','), L.color, L.variant, L.rot, L.scale, detail, doc.container?.typeId, Math.round((L.leafFloor ?? -1) * 200)]); // eslint-disable-line react-hooks/exhaustive-deps
    useEffect(
      () => () => {
        const stem = obj.getObjectByName('stem') as THREE.Mesh | undefined;
        stem?.geometry.dispose();
      },
      [obj],
    );
    const invalidate = useThree((s) => s.invalidate);
    const head = obj.getObjectByName('head')!;
    const baseQ = useMemo(() => head.quaternion.clone(), [head]);
    const phase = useMemo(() => index * 1.37 + L.head[0] * 9, [index, L.head]);
    const tmp = useMemo(() => new THREE.Quaternion(), []);
    const ax = useMemo(() => new THREE.Vector3(), []);
    useFrame(({ clock }) => {
      const now = performance.now();
      let s = L.scale;
      let animating = false;
      const start = reveal ? reveal + index * 90 : arrivedAt;
      if (start) {
        const t = (now - start) / 750;
        if (t < 1) {
          animating = true;
          const k = Math.max(0, t);
          // damped spring overshoot
          s = L.scale * (1 - Math.exp(-6 * k) * Math.cos(9 * k));
        }
      }
      head.scale.setScalar(Math.max(0.0001, s));
      if (sway) {
        const tt = clock.elapsedTime;
        ax.set(Math.sin(phase), 0, Math.cos(phase));
        tmp.setFromAxisAngle(ax, Math.sin(tt * 0.9 + phase) * 0.018 + Math.sin(tt * 2.3 + phase * 2) * 0.006);
        head.quaternion.copy(tmp).multiply(baseQ);
      }
      if (animating) invalidate();
    });
    return <primitive object={obj} onPointerDown={interactive ? (e: ThreeEvent<PointerEvent>) => onDown?.(e, L.uid) : undefined} />;
  },
  (a, b) => a.L === b.L && a.detail === b.detail && a.sway === b.sway && a.arrivedAt === b.arrivedAt && a.reveal === b.reveal && a.interactive === b.interactive && a.onDown === b.onDown,
);

function Halo({ laid }: { laid?: Laid }) {
  const ref = useRef<THREE.Mesh>(null);
  useFrame(({ clock }) => {
    if (ref.current) (ref.current.material as THREE.MeshBasicMaterial).opacity = 0.55 + Math.sin(clock.elapsedTime * 3) * 0.2;
  });
  if (!laid) return null;
  const dir = new THREE.Vector3(...laid.dir);
  const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 0, 1), dir);
  const r = Math.max(0.025, laid.radius * 1.05);
  return (
    <mesh ref={ref} name="ui-only" position={laid.head} quaternion={q} renderOrder={10}>
      <torusGeometry args={[r, 0.0012, 6, 64]} />
      <meshBasicMaterial color="#f2cd7a" transparent opacity={0.7} depthTest={false} />
    </mesh>
  );
}

function Controls({ target, preset, cameraKey, autoRotate, bounds, enabledRef, reducedMotion, groundY }: { target: THREE.Vector3; preset: CameraPreset; cameraKey: number; autoRotate: boolean; bounds: Bounds; enabledRef: React.MutableRefObject<boolean>; reducedMotion: boolean; groundY: number }) {
  const groundYRef = useRef(groundY);
  groundYRef.current = groundY;
  const { camera, gl, invalidate } = useThree();
  // built detached: React may build and discard a memo (StrictMode), and a discarded instance that had
  // attached itself would keep turning the camera. The effect below attaches the one that's kept.
  const ctrl = useMemo(() => new OrbitControls(camera), [camera]);
  const tween = useRef<{ from: THREE.Vector3; to: THREE.Vector3; t0: number } | null>(null);
  useEffect(() => {
    // (re)attach: listeners are idempotent, and a StrictMode remount has just disposed them
    ctrl.connect(gl.domElement);
    ctrl.enableDamping = true;
    ctrl.dampingFactor = 0.08;
    ctrl.minDistance = 0.35;
    ctrl.maxDistance = 3.2;
    ctrl.maxPolarAngle = Math.PI * 0.62;
    ctrl.enablePan = true;
    ctrl.screenSpacePanning = true;
    ctrl.target.copy(target);
    ctrl.touches = { ONE: THREE.TOUCH.ROTATE, TWO: THREE.TOUCH.DOLLY_PAN };
    const onChange = () => invalidate();
    ctrl.addEventListener('change', onChange);
    // a flower drag starts in R3F's handler, after OrbitControls has already begun a rotate; check
    // before every move it sees (capture runs first) so the view holds still while a flower moves
    const doc = gl.domElement.ownerDocument;
    const sync = () => void (ctrl.enabled = enabledRef.current);
    doc.addEventListener('pointermove', sync, true);
    return () => {
      ctrl.removeEventListener('change', onChange);
      doc.removeEventListener('pointermove', sync, true);
      ctrl.dispose();
    };
  }, [ctrl, gl, invalidate]);
  // a new arrangement only moves the pivot; disposing here would unhook the pointer listeners for good
  useEffect(() => {
    ctrl.target.copy(target);
    ctrl.update();
    invalidate();
  }, [ctrl, target, invalidate]);
  useEffect(() => {
    const d = CAMERA_PRESETS[preset].dir;
    // fit the whole arrangement (ground to tallest stem) with a little air around it
    const cam = camera as THREE.PerspectiveCamera;
    const halfV = THREE.MathUtils.degToRad(cam.fov / 2);
    const halfH = Math.atan(Math.tan(halfV) * cam.aspect);
    const spanY = (bounds.top - groundYRef.current) / 2 + 0.04;
    const spanX = bounds.radius + 0.08;
    const dist = Math.max(0.6, Math.max(spanY / Math.tan(halfV), spanX / Math.tan(halfH)) * 1.08 + spanX * 0.5);
    const to = new THREE.Vector3(...d).normalize().multiplyScalar(dist).add(target);
    ctrl.target.copy(target);
    if (reducedMotion) {
      camera.position.copy(to);
      ctrl.update();
      invalidate();
    } else tween.current = { from: camera.position.clone(), to, t0: performance.now() };
    invalidate();
  }, [preset, cameraKey]); // eslint-disable-line react-hooks/exhaustive-deps
  useFrame(() => {
    ctrl.enabled = enabledRef.current;
    ctrl.autoRotate = autoRotate && !reducedMotion;
    ctrl.autoRotateSpeed = 0.8;
    if (tween.current) {
      const t = Math.min(1, (performance.now() - tween.current.t0) / 900);
      const e = 1 - Math.pow(1 - t, 3);
      camera.position.lerpVectors(tween.current.from, tween.current.to, e);
      if (t >= 1) tween.current = null;
      invalidate();
    }
    if (ctrl.update() || autoRotate) invalidate();
  });
  return null;
}

function ApiBridge({ apiRef, outer, root, target, bounds, groundY }: { apiRef: React.MutableRefObject<StageApi | null>; outer: React.ForwardedRef<StageApi | null>; root: React.RefObject<THREE.Group | null>; target: THREE.Vector3; bounds: Bounds; groundY: number }) {
  const { gl, scene, camera, invalidate } = useThree();
  useEffect(() => {
    const api = { gl, scene, camera: camera as THREE.PerspectiveCamera, root: root.current!, target, bounds, groundY, invalidate };
    apiRef.current = api;
    // write straight into the parent's ref: the API only exists once the canvas is live
    if (typeof outer === 'function') outer(api);
    else if (outer) outer.current = api;
  });
  return null;
}

function DragHandler({ manual, dragRef, onDrag, onDragEnd, enabledRef }: { manual: boolean; dragRef: React.MutableRefObject<{ uid: string; plane: THREE.Plane; offset: THREE.Vector3 } | null>; onDrag?: (uid: string, p: Vec3) => void; onDragEnd?: (uid: string) => void; enabledRef: React.MutableRefObject<boolean> }) {
  const { camera, gl } = useThree();
  useEffect(() => {
    if (!manual) return;
    const ray = new THREE.Raycaster();
    const ndc = new THREE.Vector2();
    const hit = new THREE.Vector3();
    let pending: Vec3 | null = null;
    let raf = 0;
    const move = (e: PointerEvent) => {
      const d = dragRef.current;
      if (!d) return;
      const r = gl.domElement.getBoundingClientRect();
      ndc.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
      ray.setFromCamera(ndc, camera);
      if (ray.ray.intersectPlane(d.plane, hit)) {
        const p = hit.add(d.offset);
        pending = [Math.max(-0.6, Math.min(0.6, p.x)), Math.max(0.02, Math.min(0.9, p.y)), Math.max(-0.6, Math.min(0.6, p.z))];
        if (!raf)
          raf = requestAnimationFrame(() => {
            raf = 0;
            if (pending && dragRef.current) onDrag?.(dragRef.current.uid, pending);
          });
      }
    };
    const up = () => {
      const d = dragRef.current;
      if (!d) return;
      dragRef.current = null;
      enabledRef.current = true;
      onDragEnd?.(d.uid);
    };
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', up);
    window.addEventListener('pointercancel', up);
    return () => {
      window.removeEventListener('pointermove', move);
      window.removeEventListener('pointerup', up);
      window.removeEventListener('pointercancel', up);
      cancelAnimationFrame(raf);
    };
  }, [manual, camera, gl, dragRef, onDrag, onDragEnd, enabledRef]);
  return null;
}

/**
 * Compiles every shader in parallel (KHR_parallel_shader_compile) before the first frame is drawn,
 * so a page with a bouquet never freezes while the GPU driver compiles. The canvas stays blank and
 * fades in once ready.
 */
function Warmup({ warm, live: shown, onReady }: { warm: boolean; live: boolean; onReady: () => void }) {
  const { gl, scene, camera, invalidate } = useThree();
  useEffect(() => {
    let live = true;
    // one frame later, so every <primitive> has attached its object
    const id = requestAnimationFrame(() => {
      gl.compileAsync(scene, camera)
        .catch(() => undefined)
        .finally(() => live && onReady());
    });
    return () => {
      live = false;
      cancelAnimationFrame(id);
    };
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    if (warm && shown) invalidate();
  }, [warm, shown, invalidate]);
  return null;
}

// ───────────────────────────── Stage ─────────────────────────────

export const Stage = forwardRef<StageApi | null, StageProps>(function Stage(p, ref) {
  const apiRef = useRef<StageApi | null>(null);
  const root = useRef<THREE.Group>(null);
  const [lost, setLost] = useState(false);
  const [canvasKey, setCanvasKey] = useState(0);
  const [warm, setWarm] = useState(false);
  const covered = useCovered();
  const laid = useMemo(() => layoutBouquet(p.doc), [p.doc]);
  const bounds = useMemo(() => arrangementBounds(laid), [laid]);
  const container = p.doc.container ? CONTAINER_BY_ID.get(p.doc.container.typeId) ?? null : null;
  const groundY = groundYFor(p.doc);
  const preset = LIGHTING_BY_ID.get(p.lighting ?? p.doc.scene.lighting) ?? LIGHTING_BY_ID.get('atelier')!;
  const target = useMemo(() => new THREE.Vector3(0, (bounds.top + groundY) * 0.5, 0), [Math.round(bounds.top * 50), groundY]); // eslint-disable-line react-hooks/exhaustive-deps
  const enabledRef = useRef(true);
  const dragRef = useRef<{ uid: string; plane: THREE.Plane; offset: THREE.Vector3 } | null>(null);
  const downAt = useRef<{ x: number; y: number; uid: string } | null>(null);
  const mats = floraMaterials();

  const onDown = useMemo(
    () => (e: ThreeEvent<PointerEvent>, uid: string) => {
      e.stopPropagation();
      downAt.current = { x: e.nativeEvent.clientX, y: e.nativeEvent.clientY, uid };
      p.onSelect?.(uid);
      p.onFlowerTap?.(uid);
      if (p.manual && p.selected === uid) {
        const L = laid.find((x) => x.uid === uid);
        if (!L) return;
        const headPos = new THREE.Vector3(...L.head);
        const n = new THREE.Vector3();
        e.camera.getWorldDirection(n);
        const plane = new THREE.Plane().setFromNormalAndCoplanarPoint(n.negate(), headPos);
        const hitPt = new THREE.Vector3();
        e.ray.intersectPlane(plane, hitPt);
        dragRef.current = { uid, plane, offset: headPos.clone().sub(hitPt) };
        enabledRef.current = false;
        p.onDragStart?.(uid);
      }
    },
    [laid, p.manual, p.selected, p.onSelect, p.onDragStart, p.onFlowerTap], // eslint-disable-line react-hooks/exhaustive-deps
  );

  const wrapDeps = JSON.stringify([p.doc.wrap, Math.round(bounds.radius * 100), Math.round(bounds.top * 100), p.doc.seed, !!container]);
  const ribbonDeps = JSON.stringify([p.doc.ribbon, Math.round(bounds.radius * 100), Math.round(bounds.top * 100), !!p.doc.wrap, container?.id]);
  const contDeps = JSON.stringify([p.doc.container, p.glass]);
  const accDeps = JSON.stringify([p.doc.accessories, laid.map((l) => l.head.map((v) => Math.round(v * 200))), container?.id, !!p.doc.wrap, p.photos?.size]);
  const selectedLaid = p.selected ? laid.find((l) => l.uid === p.selected) : undefined;
  const frameloop = p.sway && !p.reducedMotion ? 'always' : 'demand';
  const bd = p.backdrop ?? p.doc.scene.backdrop;

  if (lost)
    return (
      <div className={'stage ' + (p.className ?? '')}>
        <div className="stage-lost">
          <p className="serif">The 3D view paused to protect your device.</p>
          <button
            className="btn small"
            onClick={() => {
              setLost(false);
              setWarm(false);
              setCanvasKey((k) => k + 1);
            }}
          >
            Wake it again
          </button>
        </div>
      </div>
    );

  return (
    <div className={'stage ' + (p.className ?? '')} role="img" aria-label={p.ariaLabel ?? `A 3D bouquet of ${laid.length} stems`}>
      <BackdropCanvas id={bd} animate={!p.reducedMotion} />
      <Canvas
        key={canvasKey}
        className="stage-canvas"
        frameloop={warm && !covered ? frameloop : 'never'}
        style={{ opacity: warm ? 1 : 0, transition: 'opacity 0.5s ease' }}
        dpr={p.dpr}
        shadows={p.shadows ? { type: THREE.PCFShadowMap } : false}
        gl={{ antialias: true, alpha: true, powerPreference: 'high-performance', preserveDrawingBuffer: false }}
        camera={{ fov: 30, near: 0.02, far: 20, position: [0.4, 0.35, 1.3] }}
        onCreated={({ gl }) => {
          gl.setClearColor(0x000000, 0);
          gl.debug.checkShaderErrors = import.meta.env.DEV;
          gl.outputColorSpace = THREE.SRGBColorSpace;
          gl.domElement.addEventListener('webglcontextlost', (e) => {
            e.preventDefault();
            setLost(true);
            p.onContextLost?.();
          });
        }}
        onPointerMissed={() => p.interactive && p.onSelect?.(null)}
      >
        <Warmup warm={warm} live={!covered} onReady={() => setWarm(true)} />
        <Rig preset={preset} shadows={p.shadows} shadowMap={p.shadowMap} bounds={bounds} />
        <group ref={root}>
          {laid.map((L, i) => (
            <Flower key={L.uid} L={L} doc={p.doc} detail={p.detail} sway={p.sway && !p.reducedMotion} arrivedAt={p.arrival?.[L.uid]} reveal={p.reveal} index={i} interactive={!!p.interactive} onDown={onDown} />
          ))}
          {container ? <Prim deps={contDeps} build={() => buildContainer(container.id, p.doc.container!.color, p.glass)} /> : p.doc.wrap ? <Prim deps={wrapDeps} build={() => buildWrap(p.doc.wrap!, bounds, p.doc.seed)} /> : null}
          <Prim deps={ribbonDeps} build={() => buildRibbon(p.doc.ribbon, bounds, !!p.doc.wrap && !container, container)} />
          <Prim deps={accDeps} build={() => buildAccessories(p.doc, { laid, bounds, hasWrap: !!p.doc.wrap && !container, container, photos: p.photos ?? new Map(), mats, groundY })} />
        </group>
        {p.interactive && <Halo laid={selectedLaid} />}
        <Ground y={groundY} radius={Math.max(0.15, bounds.radius)} shadows={p.shadows} preset={preset} />
        <Controls target={target} preset={p.camera ?? 'three-quarter'} cameraKey={p.cameraKey ?? 0} autoRotate={!!p.autoRotate} bounds={bounds} enabledRef={enabledRef} reducedMotion={!!p.reducedMotion} groundY={groundY} />
        <DragHandler manual={!!p.manual} dragRef={dragRef} onDrag={p.onDrag} onDragEnd={p.onDragEnd} enabledRef={enabledRef} />
        <ApiBridge apiRef={apiRef} outer={ref} root={root} target={target} bounds={bounds} groundY={groundY} />
      </Canvas>
    </div>
  );
});

let webglProbe: boolean | null = null;
/**
 * Probes WebGL support once and caches the answer. The probe context is released immediately:
 * browsers cap live contexts (~16) and silently kill the oldest — which would be the live stage.
 */
export function webglAvailable() {
  if (webglProbe !== null) return webglProbe;
  try {
    const c = document.createElement('canvas');
    const gl = (c.getContext('webgl2') || c.getContext('webgl')) as WebGLRenderingContext | null;
    webglProbe = !!gl;
    gl?.getExtension('WEBGL_lose_context')?.loseContext();
  } catch {
    webglProbe = false;
  }
  return webglProbe;
}
