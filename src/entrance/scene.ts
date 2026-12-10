import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { buildSeal, SEAL_R, type RGB3 } from './seal';
import { GLSL_NOISE, clamp01, lerp, easeInOut, easeOut } from './noise';

/**
 * The entrance as a small real-time scene: a letter lying on a dark wooden table out under the night
 * sky, sealed with poured wax and lit by one candle. The canvas is transparent wherever the table
 * fades out, so the live star field (a separate 2D canvas behind it) shows above the far edge.
 *
 * Breaking the seal: the wax glows from its rim, softens and sinks; the paper catches at the seal and
 * burns outward along a noisy front; embers lift off the front, and some of them keep rising and
 * cool into stars while the camera tilts up from the table to the sky, where the title waits.
 */

export interface EntranceLook {
  wax: RGB3;
  waxEdge: RGB3;
  ink: string;
  name: string;
}

export interface EntranceScene {
  /** screen position of the seal in CSS px, and its apparent radius */
  sealScreen(): { x: number; y: number; r: number };
  start(): void;
  resize(): void;
  dispose(): void;
}

const ENV_W = 0.2;
const ENV_D = 0.13;
const SEAL_Z = -ENV_D / 2 + 0.56 * ENV_D;
const CANDLE = new THREE.Vector3(0.168, 0, 0.004);
const CANDLE_H = 0.062;

const WARM_MS = 950;
const BURN_MS = 3600;
const TILT_AT = 2900;
const TILT_MS = 2700;

/** Height of the paper: a soft bulge from the letter inside, the top flap lying a hair proud. */
function paperHeight(u: number, v: number) {
  const su = Math.pow(Math.sin(Math.PI * clamp01(u)), 0.55);
  const sv = Math.pow(Math.sin(Math.PI * clamp01(v)), 0.55);
  let h = 0.0026 * su * sv;
  const flapEdge = 0.56 * (1 - Math.abs(2 * u - 1));
  if (v < flapEdge) h += 0.00045 * Math.min(1, (flapEdge - v) / 0.02);
  return h + 0.0004;
}

function paintPaper(look: EntranceLook) {
  const TW = 2048,
    TH = Math.round((TW * ENV_D) / ENV_W);
  const c = document.createElement('canvas');
  c.width = TW;
  c.height = TH;
  const x = c.getContext('2d')!;
  x.fillStyle = '#e9dbc0';
  x.fillRect(0, 0, TW, TH);
  // mottling, laid like the cloud of a handmade sheet
  for (let i = 0; i < 520; i++) {
    const px = Math.random() * TW,
      py = Math.random() * TH,
      r = 20 + Math.random() * 120;
    const g = x.createRadialGradient(px, py, 0, px, py, r);
    const dark = Math.random() < 0.5;
    g.addColorStop(0, dark ? 'rgba(150,118,74,0.03)' : 'rgba(255,248,232,0.06)');
    g.addColorStop(1, 'rgba(0,0,0,0)');
    x.fillStyle = g;
    x.fillRect(px - r, py - r, r * 2, r * 2);
  }
  // fibres
  x.lineCap = 'round';
  for (let i = 0; i < 2600; i++) {
    const px = Math.random() * TW,
      py = Math.random() * TH,
      a = Math.random() * Math.PI,
      l = 6 + Math.random() * 22;
    x.strokeStyle = Math.random() < 0.6 ? 'rgba(120,92,56,0.09)' : 'rgba(255,250,236,0.16)';
    x.lineWidth = 0.6 + Math.random() * 0.8;
    x.beginPath();
    x.moveTo(px, py);
    x.quadraticCurveTo(px + Math.cos(a + 0.4) * l * 0.5, py + Math.sin(a + 0.4) * l * 0.5, px + Math.cos(a) * l, py + Math.sin(a) * l);
    x.stroke();
  }
  // the seams of the back: side flaps meeting the bottom flap
  x.strokeStyle = 'rgba(96,72,44,0.32)';
  x.lineWidth = 2;
  x.beginPath();
  x.moveTo(4, TH - 4);
  x.lineTo(TW * 0.41, TH * 0.47);
  x.moveTo(TW - 4, TH - 4);
  x.lineTo(TW * 0.59, TH * 0.47);
  x.stroke();
  x.strokeStyle = 'rgba(255,250,236,0.35)';
  x.lineWidth = 1.5;
  x.beginPath();
  x.moveTo(6, TH - 2);
  x.lineTo(TW * 0.41 + 2, TH * 0.47 + 3);
  x.stroke();
  // the top flap, a touch lighter, throwing a soft shadow on the sheet below
  const flap = () => {
    x.beginPath();
    x.moveTo(0, 0);
    x.lineTo(TW / 2, TH * 0.56);
    x.lineTo(TW, 0);
    x.closePath();
  };
  x.save();
  x.shadowColor = 'rgba(70,48,24,0.42)';
  x.shadowBlur = 22;
  x.shadowOffsetY = 7;
  x.fillStyle = '#ecdfc6';
  flap();
  x.fill();
  x.restore();
  x.save();
  flap();
  x.clip();
  const fg = x.createLinearGradient(0, 0, 0, TH * 0.56);
  fg.addColorStop(0, 'rgba(255,250,238,0.18)');
  fg.addColorStop(1, 'rgba(170,136,92,0.1)');
  x.fillStyle = fg;
  x.fillRect(0, 0, TW, TH);
  x.restore();
  // edges handled a little: darker, a touch soiled
  const edge = 26;
  const eg = (x0: number, y0: number, x1: number, y1: number) => {
    const g = x.createLinearGradient(x0, y0, x1, y1);
    g.addColorStop(0, 'rgba(110,82,48,0.22)');
    g.addColorStop(1, 'rgba(110,82,48,0)');
    return g;
  };
  x.fillStyle = eg(0, 0, edge, 0);
  x.fillRect(0, 0, edge, TH);
  x.fillStyle = eg(TW, 0, TW - edge, 0);
  x.fillRect(TW - edge, 0, edge, TH);
  x.fillStyle = eg(0, TH, 0, TH - edge);
  x.fillRect(0, TH - edge, TW, edge);
  x.fillStyle = eg(0, 0, 0, edge);
  x.fillRect(0, 0, TW, edge);
  // the address, in ink
  x.fillStyle = look.ink;
  x.globalAlpha = 0.86;
  x.textAlign = 'center';
  x.textBaseline = 'middle';
  let size = TW * 0.085;
  x.font = `${size}px 'Mrs Saint Delafield', cursive`;
  while (x.measureText(look.name).width > TW * 0.62 && size > 40) {
    size *= 0.92;
    x.font = `${size}px 'Mrs Saint Delafield', cursive`;
  }
  x.fillText(look.name, TW / 2, TH * 0.8);
  x.globalAlpha = 1;
  return c;
}

function paintWood() {
  const S = 1024;
  const c = document.createElement('canvas');
  c.width = c.height = S;
  const x = c.getContext('2d')!;
  x.fillStyle = '#2b1e17';
  x.fillRect(0, 0, S, S);
  for (let i = 0; i < 420; i++) {
    const y0 = Math.random() * S,
      amp = 2 + Math.random() * 9,
      f = 0.004 + Math.random() * 0.01,
      ph = Math.random() * 6.3;
    x.strokeStyle = Math.random() < 0.55 ? `rgba(12,7,4,${0.12 + Math.random() * 0.2})` : `rgba(140,96,64,${0.04 + Math.random() * 0.07})`;
    x.lineWidth = 0.6 + Math.random() * 2.4;
    x.beginPath();
    for (let px = 0; px <= S; px += 16) {
      const py = y0 + Math.sin(px * f + ph) * amp + Math.sin(px * f * 3.1 + ph * 2) * amp * 0.25;
      if (px === 0) x.moveTo(px, py);
      else x.lineTo(px, py);
    }
    x.stroke();
  }
  return c;
}

function radialCanvas(stops: [number, string][], size = 256) {
  const c = document.createElement('canvas');
  c.width = c.height = size;
  const x = c.getContext('2d')!;
  const g = x.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
  for (const [o, col] of stops) g.addColorStop(o, col);
  x.fillStyle = g;
  x.fillRect(0, 0, size, size);
  return c;
}

function flameCanvas() {
  const W = 128,
    H = 256;
  const c = document.createElement('canvas');
  c.width = W;
  c.height = H;
  const x = c.getContext('2d')!;
  const outer = x.createRadialGradient(W / 2, H * 0.7, 2, W / 2, H * 0.62, H * 0.42);
  outer.addColorStop(0, 'rgba(255,250,228,1)');
  outer.addColorStop(0.25, 'rgba(255,214,140,0.95)');
  outer.addColorStop(0.55, 'rgba(255,140,50,0.55)');
  outer.addColorStop(1, 'rgba(255,90,20,0)');
  x.fillStyle = outer;
  x.beginPath();
  x.moveTo(W / 2, H * 0.04);
  x.bezierCurveTo(W * 0.9, H * 0.42, W * 0.84, H * 0.86, W / 2, H * 0.9);
  x.bezierCurveTo(W * 0.16, H * 0.86, W * 0.1, H * 0.42, W / 2, H * 0.04);
  x.fill();
  const core = x.createRadialGradient(W / 2, H * 0.8, 1, W / 2, H * 0.8, W * 0.18);
  core.addColorStop(0, 'rgba(120,150,255,0.5)');
  core.addColorStop(1, 'rgba(120,150,255,0)');
  x.fillStyle = core;
  x.fillRect(0, 0, W, H);
  return c;
}

const EMBER_N = 700;

export async function createEntranceScene(
  canvas: HTMLCanvasElement,
  look: EntranceLook,
  opts: { reduced: boolean; mobile: boolean; onPhase: (p: 'burning' | 'revealed') => void; onEmber: () => void },
): Promise<EntranceScene> {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, powerPreference: 'high-performance' });
  // the scene is soft (candlelight, paper, smoke): above ~1.25x the extra pixels only cost frames
  const dprMax = Math.min(window.devicePixelRatio || 1, 1.25);
  renderer.setPixelRatio(dprMax);
  renderer.debug.checkShaderErrors = import.meta.env.DEV;
  renderer.setClearColor(0x000000, 0);
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.05;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap;
  // the candle never moves: its 6-face shadow cube is drawn once (and refreshed while the wax melts)
  renderer.shadowMap.autoUpdate = false;
  renderer.shadowMap.needsUpdate = true;

  const scene = new THREE.Scene();
  const pmrem = new THREE.PMREMGenerator(renderer);
  const envTex = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
  scene.environment = envTex;
  scene.environmentIntensity = 0.12;

  const camera = new THREE.PerspectiveCamera(34, 1, 0.01, 30);
  const look0 = new THREE.Vector3(0.006, 0, 0.004);
  const lookAt = look0.clone();
  const disposables: { dispose(): void }[] = [envTex, pmrem];
  const tex = (c: HTMLCanvasElement, srgb = true) => {
    const t = new THREE.CanvasTexture(c);
    if (srgb) t.colorSpace = THREE.SRGBColorSpace;
    t.anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy());
    disposables.push(t);
    return t;
  };
  const keep = <T extends { dispose(): void }>(o: T) => (disposables.push(o), o);

  // ── light: one candle, a little moonlight ──
  const hemi = new THREE.HemisphereLight(0x33416e, 0x140c08, 0.55);
  scene.add(hemi);
  const moon = new THREE.DirectionalLight(0xa9b8e6, 0.32);
  moon.position.set(-0.5, 1, -0.35);
  scene.add(moon);
  const flameAt = new THREE.Vector3(CANDLE.x, CANDLE_H + 0.014, CANDLE.z);
  const candleLight = new THREE.PointLight(0xffa458, 0.16, 0, 2);
  candleLight.position.copy(flameAt);
  candleLight.castShadow = true;
  candleLight.shadow.mapSize.set(opts.mobile ? 512 : 1024, opts.mobile ? 512 : 1024);
  candleLight.shadow.camera.near = 0.004;
  candleLight.shadow.camera.far = 2;
  candleLight.shadow.bias = -0.0004;
  candleLight.shadow.radius = 4;
  scene.add(candleLight);

  // ── table: dark wood that fades away into the night ──
  const woodTex = tex(paintWood());
  woodTex.wrapS = woodTex.wrapT = THREE.RepeatWrapping;
  woodTex.repeat.set(1.4, 1.4);
  const fadeTex = tex(radialCanvas([[0, '#fff'], [0.42, '#fff'], [0.98, '#000']], 512), false);
  const table = new THREE.Mesh(
    keep(new THREE.CircleGeometry(0.62, 96)),
    keep(new THREE.MeshStandardMaterial({ map: woodTex, alphaMap: fadeTex, transparent: true, roughness: 0.62, metalness: 0, color: 0xffffff, depthWrite: false })),
  );
  table.rotation.x = -Math.PI / 2;
  table.position.z = -0.02;
  table.receiveShadow = true;
  table.renderOrder = -2;
  scene.add(table);

  // contact shadow under the letter (once the paper has burnt, it stays as a scorch)
  const contactC = document.createElement('canvas');
  contactC.width = 512;
  contactC.height = 360;
  {
    const x = contactC.getContext('2d')!;
    x.filter = 'blur(18px)';
    x.fillStyle = 'rgba(0,0,0,0.85)';
    x.fillRect(70, 60, 372, 240);
  }
  const contact = new THREE.Mesh(keep(new THREE.PlaneGeometry(ENV_W * 1.3, ENV_D * 1.4)), keep(new THREE.MeshBasicMaterial({ map: tex(contactC, false), transparent: true, opacity: 0.75, depthWrite: false, color: 0x000000 })));
  contact.material.alphaMap = contact.material.map;
  contact.rotation.x = -Math.PI / 2;
  contact.position.set(0, 0.0002, 0.003);
  contact.renderOrder = -1;
  scene.add(contact);

  // ── the letter ──
  await (document.fonts?.load ? document.fonts.load("80px 'Mrs Saint Delafield'").catch(() => undefined) : Promise.resolve());
  const paperGeo = keep(new THREE.PlaneGeometry(ENV_W, ENV_D, 200, 130));
  paperGeo.rotateX(-Math.PI / 2);
  {
    const p = paperGeo.attributes.position as THREE.BufferAttribute;
    for (let i = 0; i < p.count; i++) {
      const u = p.getX(i) / ENV_W + 0.5,
        v = p.getZ(i) / ENV_D + 0.5;
      p.setY(i, paperHeight(u, v));
    }
    paperGeo.computeVertexNormals();
  }
  const burnU = { uBurn: { value: 0 }, uPre: { value: 0 }, uTime: { value: 0 }, uOrigin: { value: new THREE.Vector2(0, SEAL_Z) } };
  const paperMat = keep(
    new THREE.MeshPhysicalMaterial({ map: tex(paintPaper(look)), roughness: 0.86, sheen: 0.35, sheenColor: new THREE.Color(0xfff3dc), sheenRoughness: 0.8, side: THREE.DoubleSide }),
  );
  paperMat.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, burnU);
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec2 vP;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvP = position.xz;');
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', `#include <common>\nvarying vec2 vP;\nuniform float uBurn, uPre, uTime;\nuniform vec2 uOrigin;\n${GLSL_NOISE}`)
      .replace(
        '#include <map_fragment>',
        `#include <map_fragment>
        float bn = eFbm(vP * 42.0) + 0.35 * eNoise(vP * 160.0);
        float bd = length(vP - uOrigin) + (bn - 0.65) * 0.034;
        float bE = bd - uBurn;
        float lit = step(0.0001, uBurn);
        if (lit > 0.5 && bE < 0.0) discard;
        float bGlow = lit * (1.0 - smoothstep(0.0, 0.0035, bE));
        float bChar = lit * (1.0 - smoothstep(0.003, 0.02, bE));
        float bBrown = lit * (1.0 - smoothstep(0.012, 0.045, bE));
        diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * vec3(0.72, 0.52, 0.3), bBrown * 0.7);
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.05, 0.035, 0.025), bChar * 0.94);
        float bWarm = uPre * (1.0 - smoothstep(SEALR * 0.9, SEALR * 2.2, length(vP - uOrigin)));`.replace(/SEALR/g, SEAL_R.toFixed(4)),
      )
      .replace(
        '#include <emissivemap_fragment>',
        `#include <emissivemap_fragment>
        float bFl = 0.7 + 0.3 * eNoise(vP * 260.0 + vec2(uTime * 4.0, -uTime * 3.0));
        totalEmissiveRadiance += vec3(1.0, 0.42, 0.1) * bGlow * 3.2 * bFl + vec3(1.0, 0.5, 0.18) * bWarm * 0.35 * bFl;`,
      );
  };
  paperMat.customProgramCacheKey = () => 'entrance-paper';
  const paper = new THREE.Mesh(paperGeo, paperMat);
  paper.receiveShadow = true;
  scene.add(paper);

  // ── the seal ──
  const seal = buildSeal(opts.mobile ? 384 : 512, renderer.capabilities.getMaxAnisotropy(), look.wax, look.waxEdge);
  disposables.push(seal);
  seal.mesh.position.set(0, paperHeight(0.5, 0.56) - 0.0002, SEAL_Z);
  seal.mesh.rotation.y = 0.35;
  seal.mesh.scale.setScalar(1.22);
  seal.mesh.castShadow = true;
  scene.add(seal.mesh);

  // ── the candle ──
  const candle = new THREE.Group();
  candle.position.copy(CANDLE);
  const waxMat = keep(new THREE.MeshPhysicalMaterial({ color: 0xe6d3b0, roughness: 0.5, sheen: 0.5, sheenColor: new THREE.Color(0xffd9a8), emissive: 0xff8a3a, emissiveIntensity: 0 }));
  waxMat.onBeforeCompile = (sh) => {
    // light scattering up through the top of the wax, as a real candle glows near the flame
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying float vH;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvH = position.y;');
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying float vH;')
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>\ntotalEmissiveRadiance += vec3(1.0, 0.55, 0.22) * smoothstep(${(CANDLE_H * 0.55).toFixed(3)}, ${CANDLE_H.toFixed(3)}, vH) * 0.16;`);
  };
  const body = new THREE.Mesh(keep(new THREE.CylinderGeometry(0.0135, 0.014, CANDLE_H, 48, 1)), waxMat);
  body.position.y = CANDLE_H / 2 + 0.004;
  body.castShadow = false;
  candle.add(body);
  // the shader reads local y, so keep the geometry's origin at the base of the wax
  body.geometry.translate(0, CANDLE_H / 2, 0);
  body.position.y = 0.004;
  const dish = new THREE.Mesh(keep(new THREE.CylinderGeometry(0.025, 0.027, 0.004, 48)), keep(new THREE.MeshStandardMaterial({ color: 0x9c7a46, metalness: 0.9, roughness: 0.34 })));
  dish.position.y = 0.002;
  dish.receiveShadow = true;
  candle.add(dish);
  const wick = new THREE.Mesh(keep(new THREE.CylinderGeometry(0.0006, 0.0007, 0.008, 6)), keep(new THREE.MeshBasicMaterial({ color: 0x140c08 })));
  wick.position.y = CANDLE_H + 0.004 + 0.003;
  candle.add(wick);
  scene.add(candle);
  const flame = new THREE.Sprite(keep(new THREE.SpriteMaterial({ map: tex(flameCanvas()), blending: THREE.AdditiveBlending, depthWrite: false, transparent: true })));
  flame.center.set(0.5, 0.1);
  flame.position.set(CANDLE.x, CANDLE_H + 0.004 + 0.004, CANDLE.z);
  flame.scale.set(0.011, 0.026, 1);
  scene.add(flame);
  const halo = new THREE.Sprite(
    keep(new THREE.SpriteMaterial({ map: tex(radialCanvas([[0, 'rgba(255,170,90,0.42)'], [0.3, 'rgba(255,140,60,0.12)'], [1, 'rgba(255,120,40,0)']])), blending: THREE.AdditiveBlending, depthWrite: false, transparent: true })),
  );
  halo.position.copy(flameAt);
  halo.scale.set(0.22, 0.22, 1);
  scene.add(halo);

  // ── embers that cool into stars ──
  const ePos = new Float32Array(EMBER_N * 3),
    eCol = new Float32Array(EMBER_N * 3),
    eSize = new Float32Array(EMBER_N),
    eAlpha = new Float32Array(EMBER_N);
  const eVel = new Float32Array(EMBER_N * 3),
    eAge = new Float32Array(EMBER_N),
    eLife = new Float32Array(EMBER_N),
    eStar = new Uint8Array(EMBER_N),
    eSeed = new Float32Array(EMBER_N);
  let eNext = 0;
  const emberGeo = keep(new THREE.BufferGeometry());
  emberGeo.setAttribute('position', new THREE.BufferAttribute(ePos, 3).setUsage(THREE.DynamicDrawUsage));
  emberGeo.setAttribute('aCol', new THREE.BufferAttribute(eCol, 3).setUsage(THREE.DynamicDrawUsage));
  emberGeo.setAttribute('aSize', new THREE.BufferAttribute(eSize, 1).setUsage(THREE.DynamicDrawUsage));
  emberGeo.setAttribute('aAlpha', new THREE.BufferAttribute(eAlpha, 1).setUsage(THREE.DynamicDrawUsage));
  const emberMat = keep(
    new THREE.ShaderMaterial({
      uniforms: { uScale: { value: 1 } },
      vertexShader: /* glsl */ `
        attribute vec3 aCol; attribute float aSize; attribute float aAlpha;
        varying vec3 vCol; varying float vA;
        uniform float uScale;
        void main(){
          vCol = aCol; vA = aAlpha;
          vec4 mv = modelViewMatrix * vec4(position, 1.0);
          gl_PointSize = clamp(aSize * uScale / -mv.z, 1.5, 48.0);
          gl_Position = projectionMatrix * mv;
        }`,
      fragmentShader: /* glsl */ `
        varying vec3 vCol; varying float vA;
        void main(){
          vec2 d = gl_PointCoord - 0.5;
          float r = length(d) * 2.0;
          float core = exp(-r * r * 9.0);
          float glow = exp(-r * r * 2.6) * 0.45;
          float a = (core + glow) * vA;
          if (a < 0.003) discard;
          gl_FragColor = vec4(vCol * a, a);
        }`,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    }),
  );
  const embers = new THREE.Points(emberGeo, emberMat);
  embers.frustumCulled = false;
  scene.add(embers);

  const spawn = (x: number, y: number, z: number, star: boolean, burst = 1) => {
    const i = eNext;
    eNext = (eNext + 1) % EMBER_N;
    ePos[i * 3] = x;
    ePos[i * 3 + 1] = y;
    ePos[i * 3 + 2] = z;
    eVel[i * 3] = (Math.random() - 0.5) * 0.02 * burst;
    eVel[i * 3 + 1] = star ? 0.05 + Math.random() * 0.06 : 0.02 + Math.random() * 0.05 * burst;
    eVel[i * 3 + 2] = (Math.random() - 0.5) * 0.02 * burst - (star ? 0.02 : 0);
    eAge[i] = 0;
    eLife[i] = star ? 1e9 : 0.8 + Math.random() * 1.8;
    eStar[i] = star ? 1 : 0;
    eSeed[i] = Math.random() * 100;
    eSize[i] = star ? 0.004 : 0.0012 + Math.random() * 0.0022;
  };

  // ── camera & sizing ──
  let W = 1,
    H = 1;
  const camBase = new THREE.Vector3();
  const resize = () => {
    W = canvas.clientWidth || window.innerWidth;
    H = canvas.clientHeight || window.innerHeight;
    renderer.setSize(W, H, false);
    camera.aspect = W / H;
    // keep the letter (plus the candle on wide screens) in frame at any aspect
    const wide = camera.aspect >= 1;
    const span = wide ? 0.44 : 0.27;
    const vFov = THREE.MathUtils.degToRad(camera.fov);
    const hFov = 2 * Math.atan(Math.tan(vFov / 2) * camera.aspect);
    const dist = Math.max(span / 2 / Math.tan(hFov / 2), (wide ? 0.25 : 0.2) / 2 / Math.tan(vFov / 2)) * 1.02;
    const tilt = THREE.MathUtils.degToRad(wide ? 52 : 58);
    camBase.set(look0.x, Math.sin(tilt) * dist, look0.z + Math.cos(tilt) * dist);
    camera.updateProjectionMatrix();
    // world-space size (m) → pixels at unit distance
    emberMat.uniforms.uScale.value = (H * renderer.getPixelRatio()) / (2 * Math.tan(vFov / 2));
    place(tiltK);
  };
  let tiltK = 0;
  const skyTarget = new THREE.Vector3(0, 0.95, -0.9);
  const place = (k: number) => {
    const e = easeInOut(clamp01(k));
    camera.position.set(camBase.x, camBase.y + 0.05 * e, camBase.z + 0.02 * e);
    lookAt.lerpVectors(look0, skyTarget, e);
    camera.lookAt(lookAt);
  };

  // ── run ──
  let raf = 0,
    disposed = false,
    started = -1,
    lastEmberSfx = 0,
    revealed = false,
    burningSent = false,
    meltShadowDone = false;
  const clock = new THREE.Timer();
  const sealV = new THREE.Vector3();
  const maxBurn = Math.hypot(ENV_W / 2, ENV_D / 2 + Math.abs(SEAL_Z)) + 0.04;

  const step = (now: number) => {
    if (disposed) return;
    clock.update(now);
    const dt = Math.min(0.05, clock.getDelta());
    const t = clock.getElapsed();
    burnU.uTime.value = t;
    seal.uniforms.uTime.value = t;
    // candle flicker
    const fl = 0.86 + 0.08 * Math.sin(t * 7.3) + 0.05 * Math.sin(t * 13.1 + 1.3) + 0.03 * Math.sin(t * 23.7);
    candleLight.intensity = 0.16 * fl;
    flame.scale.set(0.011 * (2 - fl) ** 0.5, 0.026 * fl, 1);
    flame.material.rotation = 0.04 * Math.sin(t * 3.1);
    halo.material.opacity = 0.85 + 0.15 * fl;

    if (started >= 0) {
      const e = now - started;
      const warm = clamp01(e / WARM_MS);
      seal.uniforms.uWarm.value = easeOut(warm) * (1 - clamp01((e - WARM_MS - 300) / 700));
      burnU.uPre.value = warm * (1 - clamp01((e - WARM_MS) / 600));
      const be = e - WARM_MS;
      if (be > 0) {
        if (!burningSent) {
          burningSent = true;
          opts.onPhase('burning');
          for (let i = 0; i < 70; i++) {
            const a = Math.random() * Math.PI * 2,
              r = Math.random() * SEAL_R;
            spawn(Math.cos(a) * r, seal.mesh.position.y + 0.003, SEAL_Z + Math.sin(a) * r, i % 4 === 0, 2.2);
          }
        }
        // the wax softens and sinks into the burning paper
        const melt = clamp01(be / 700);
        seal.mesh.scale.set(1.22 * (1 + 0.08 * melt), 1.22 * Math.max(0.02, 1 - melt), 1.22 * (1 + 0.08 * melt));
        if (melt < 1 || !meltShadowDone) {
          renderer.shadowMap.needsUpdate = true;
          meltShadowDone = melt >= 1;
        }
        seal.material.opacity = 1 - clamp01((be - 300) / 500);
        seal.mesh.visible = seal.material.opacity > 0.01;
        const k = clamp01(be / BURN_MS);
        const radius = Math.pow(k, 1.35) * maxBurn;
        burnU.uBurn.value = Math.max(0.0002, radius);
        contact.material.opacity = 0.75 * (1 - 0.35 * k);
        if (k < 1) {
          const n = Math.round(4 + radius * 70);
          for (let i = 0; i < n; i++) {
            const a = Math.random() * Math.PI * 2;
            const r = radius * (0.92 + Math.random() * 0.1);
            const x = Math.cos(a) * r,
              z = SEAL_Z + Math.sin(a) * r;
            if (Math.abs(x) > ENV_W / 2 || Math.abs(z) > ENV_D / 2) continue;
            spawn(x, paperHeight(x / ENV_W + 0.5, z / ENV_D + 0.5) + 0.001, z, Math.random() < 0.06);
          }
          if (now - lastEmberSfx > 520) {
            opts.onEmber();
            lastEmberSfx = now;
          }
        }
      }
      tiltK = clamp01((e - TILT_AT) / TILT_MS);
      place(tiltK);
      if (!revealed && e > TILT_AT + TILT_MS * 0.55) {
        revealed = true;
        opts.onPhase('revealed');
      }
    }

    // embers
    for (let i = 0; i < EMBER_N; i++) {
      if (eLife[i] <= 0) {
        eAlpha[i] = 0;
        continue;
      }
      eAge[i] += dt;
      const a = eAge[i];
      const o = i * 3;
      const sway = Math.sin(a * 2.3 + eSeed[i]) * 0.006;
      if (eStar[i]) {
        // a star-to-be keeps climbing, slows, and settles high above the table
        const slow = Math.exp(-a * 0.32);
        ePos[o] += (eVel[o] * slow + sway * 0.4) * dt;
        ePos[o + 1] += eVel[o + 1] * (0.6 + 2.6 * slow) * dt;
        ePos[o + 2] += (eVel[o + 2] - 0.05 * (1 - slow)) * dt;
        const cool = clamp01(a / 2.6);
        eCol[o] = lerp(1.0, 0.98, cool);
        eCol[o + 1] = lerp(0.55, 0.93, cool);
        eCol[o + 2] = lerp(0.18, 0.84, cool);
        const tw = 0.75 + 0.25 * Math.sin(t * (2 + (eSeed[i] % 3)) + eSeed[i]);
        eAlpha[i] = clamp01(a * 3) * lerp(1, tw, cool);
        eSize[i] = lerp(0.0036, 0.0026 + 0.0012 * (eSeed[i] % 1), cool) * (0.6 + 0.6 * clamp01(ePos[o + 1] / 0.5));
      } else {
        ePos[o] += (eVel[o] + sway) * dt;
        ePos[o + 1] += eVel[o + 1] * dt;
        ePos[o + 2] += eVel[o + 2] * dt;
        eVel[o + 1] += 0.012 * dt;
        const k = a / eLife[i];
        if (k >= 1) {
          eLife[i] = 0;
          eAlpha[i] = 0;
          continue;
        }
        eCol[o] = 1;
        eCol[o + 1] = lerp(0.62, 0.3, k);
        eCol[o + 2] = lerp(0.22, 0.06, k);
        eAlpha[i] = (1 - k) * (0.7 + 0.3 * Math.sin(a * 30 + eSeed[i]));
      }
    }
    emberGeo.attributes.position.needsUpdate = true;
    emberGeo.attributes.aCol.needsUpdate = true;
    emberGeo.attributes.aSize.needsUpdate = true;
    emberGeo.attributes.aAlpha.needsUpdate = true;

    renderer.render(scene, camera);
    if (!opts.reduced) raf = requestAnimationFrame(step);
  };

  resize();
  // compile every shader in parallel before the first frame, so the page never freezes on it
  await renderer.compileAsync(scene, camera).catch(() => undefined);
  if (opts.reduced) step(performance.now());
  else raf = requestAnimationFrame(step);

  return {
    sealScreen() {
      // matrices are otherwise only refreshed inside render(), which may not have run yet
      camera.updateMatrixWorld();
      seal.mesh.updateMatrixWorld();
      seal.mesh.getWorldPosition(sealV);
      sealV.y += 0.002;
      const c = sealV.clone().project(camera);
      const edge = sealV.clone().add(new THREE.Vector3(SEAL_R * 1.22, 0, 0)).project(camera);
      return { x: (c.x * 0.5 + 0.5) * W, y: (-c.y * 0.5 + 0.5) * H, r: Math.abs(edge.x - c.x) * 0.5 * W };
    },
    start() {
      if (started >= 0 || disposed) return;
      started = performance.now();
    },
    resize() {
      resize();
      if (opts.reduced) renderer.render(scene, camera);
    },
    dispose() {
      disposed = true;
      cancelAnimationFrame(raf);
      scene.traverse((o) => {
        if (o instanceof THREE.Sprite) o.material.dispose();
      });
      for (const d of disposables) d.dispose();
      renderer.dispose();
      renderer.forceContextLoss();
    },
  };
}
