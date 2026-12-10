import * as THREE from 'three';
import type { Accessory, BouquetDoc, Ribbon, Wrapping } from '../bouquet/schema';
import { WRAP_BY_ID, RIBBON_BY_ID, CONTAINER_BY_ID, ACCESSORY_BY_ID, type ContainerDef } from '../catalog/materials';
import { wrapTexture, textTexture, surfaceKind, surfaceNormal } from './textures';
import { mulberry32, smoothstep, lerp, clamp } from '../botany/rng';
import { getHeadGeometry, addTissueLighting, type FloraMaterials } from '../botany/build';
import { FLOWER_BY_ID } from '../catalog/flowers';
import type { Laid } from '../bouquet/arrange';

export interface Bounds {
  radius: number;
  top: number;
}

export const WRAP_BOTTOM = -0.2;
const R_BOTTOM = 0.026;
const R_BIND = 0.04;

/** Radius of the wrap silhouette at height y (shared by wrap, ribbon and accessories). */
export function wrapRadiusAt(y: number, b: Bounds, layer = 0) {
  const rTop = Math.max(0.09, b.radius * 0.95 + 0.02) * (1 + layer * 0.05);
  if (y <= 0) return lerp(R_BOTTOM, R_BIND, clamp((y - WRAP_BOTTOM) / -WRAP_BOTTOM, 0, 1)) * (1 + layer * 0.08);
  const yTop = Math.max(0.1, b.top * 0.62);
  const t = clamp(y / yTop, 0, 1.3);
  return (R_BIND + (rTop - R_BIND) * Math.pow(t, 0.72)) * (1 + layer * 0.04);
}

function gridGeometry(cols: number, rows: number, fn: (s: number, t: number) => { p: THREE.Vector3; uv: [number, number] }) {
  const pos: number[] = [],
    uv: number[] = [],
    idx: number[] = [];
  for (let j = 0; j <= rows; j++)
    for (let i = 0; i <= cols; i++) {
      const { p, uv: q } = fn(i / cols, j / rows);
      pos.push(p.x, p.y, p.z);
      uv.push(q[0], q[1]);
    }
  for (let j = 0; j < rows; j++)
    for (let i = 0; i < cols; i++) {
      const a = j * (cols + 1) + i,
        b = a + 1,
        c = a + cols + 1,
        d = c + 1;
      idx.push(a, b, d, a, d, c);
    }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}

function paperMaterial(materialId: string, color: string, patternColor: string) {
  const w = WRAP_BY_ID.get(materialId) ?? WRAP_BY_ID.get('kraft')!;
  const map = wrapTexture(w.pattern, color, patternColor);
  const lace = w.pattern === 'lace';
  const kind = surfaceKind(w.pattern);
  const film = kind === 'film';
  const fabric = kind === 'fabric';
  // paper is matte and fibrous: little specular, a soft sheen tinted by its own colour
  const tint = new THREE.Color(color);
  const ns = film ? 0.5 : kind === 'crinkle' ? 0.75 : kind === 'kraft' ? 0.6 : fabric ? 0.35 : 0.55;
  const m = new THREE.MeshPhysicalMaterial({
    map,
    normalMap: surfaceNormal(kind),
    normalScale: new THREE.Vector2(ns, ns),
    roughness: film ? w.roughness : Math.max(w.roughness, 0.78),
    metalness: w.metalness ?? 0,
    specularIntensity: film ? 1 : w.pattern === 'pearl' ? 0.8 : fabric ? 0.35 : 0.3,
    sheen: film ? 0 : Math.max(w.sheen * 0.6, 0.12),
    sheenColor: tint.clone().lerp(new THREE.Color('#fff6e8'), 0.6),
    sheenRoughness: 0.7,
    side: THREE.DoubleSide,
    transparent: w.opacity < 1 || lace,
    // vellum and tissue diffuse light rather than show through like film: mostly opaque, glowing
    opacity: w.opacity < 1 && !film && !lace ? Math.min(0.92, w.opacity + 0.2) : w.opacity,
    alphaTest: lace ? 0.35 : 0,
    depthWrite: w.opacity > 0.55,
  });
  // light glows through paper from behind (thin sheets more so); film stays clear
  if (!film) addTissueLighting(m, { trans: w.opacity < 1 ? 0.6 : kind === 'kraft' ? 0.25 : 0.4, wrap: 0.35 });
  return m;
}

/**
 * Layered paper wrap. Each layer is several overlapping sheets with pleats, a shaped top edge
 * (pointed corners for Korean wraps, ruffles, straight cone) and an outward-curled rim, gathered at the binding.
 */
export function buildWrap(wrap: Wrapping, b: Bounds, seed: number): THREE.Group {
  const g = new THREE.Group();
  g.name = 'wrap';
  const r = mulberry32(seed ^ 0x51ed);
  const backTop = Math.max(0.1, b.top * 0.72);
  const frontTop = Math.min(0.05, backTop * 0.32);
  const layers = wrap.layers.slice(0, 4);
  layers.forEach((layer, li) => {
    const mat = paperMaterial(layer.materialId, layer.color, layer.patternColor);
    // outer layer (li = 0) is the largest; inner layers sit inside and rise a little higher
    const L = layers.length - 1 - li; // radial order: 0 = innermost
    const radialK = 1 + L * 0.06;
    const heightK = 1 + (layers.length - 1 - L) * 0.0 + (li > 0 ? 0.12 * li : 0);
    let panels: { c: number; span: number }[] = [];
    if (wrap.shape === 'flat') {
      panels = [
        { c: -Math.PI / 2, span: 2.4 },
        { c: -Math.PI / 2 - 1.1, span: 1.6 },
        { c: -Math.PI / 2 + 1.1, span: 1.6 },
      ];
    } else {
      const K = wrap.shape === 'korean' ? 5 : 6;
      const off = r() * 0.6 + li * 0.5;
      for (let k = 0; k < K; k++) panels.push({ c: off + (k / K) * Math.PI * 2, span: ((Math.PI * 2) / K) * 1.45 });
    }
    const film = surfaceKind((WRAP_BY_ID.get(layer.materialId) ?? WRAP_BY_ID.get('kraft')!).pattern) === 'film';
    panels.forEach((P, pi) => {
      const ph = r() * 10;
      const ph2 = r() * 10;
      const ph3 = r() * 10;
      const pleats = 2 + Math.floor(r() * 3);
      // soft, irregular wrinkles: paper never sits as a perfect cone (film crinkles finer)
      const wk = film ? 0.022 : 0.016;
      const geo = gridGeometry(28, 22, (s, t) => {
        const phi = P.c + (s - 0.5) * P.span;
        const back = (1 - Math.sin(phi)) / 2; // 1 at the back (−z), 0 at the front
        let top = lerp(frontTop, backTop, Math.pow(back, 0.8)) * heightK;
        const edge = 1 - Math.abs(2 * s - 1);
        if (wrap.shape === 'korean') top += 0.075 * Math.pow(edge, 1.3) * Math.pow(back, 1.6);
        else if (wrap.shape === 'ruffle') top += 0.008 * Math.sin(s * Math.PI * 7 + ph);
        else top += 0.018 * Math.sin(s * Math.PI);
        // a hand-torn, slightly uneven top edge
        top += 0.004 * Math.sin(s * 17 + ph2) + 0.0025 * Math.sin(s * 41 + ph3);
        const tb = 0.34;
        const y = t < tb ? lerp(WRAP_BOTTOM - L * 0.004, 0, t / tb) : lerp(0, top, (t - tb) / (1 - tb));
        let rad = wrapRadiusAt(y, b) * radialK;
        const up = smoothstep(0.35, 1, t);
        rad *= 1 + (0.05 + (wrap.shape === 'ruffle' ? 0.06 : 0)) * Math.sin(s * Math.PI * pleats * 2 + ph) * up;
        rad *= 1 + wk * (Math.sin(s * 11 + t * 3 + ph2) * Math.sin(t * 9 - s * 4 + ph3) + 0.5 * Math.sin(s * 23 + t * 13 + ph)) * (0.3 + up);
        rad += (wrap.shape === 'korean' ? 0.012 : 0.025) * Math.pow(smoothstep(0.8, 1, t), 2); // curled rim
        // sheets taper toward their side edges so overlaps look tucked
        rad *= 1 - 0.035 * (1 - edge) * up;
        const p = new THREE.Vector3(Math.cos(phi) * rad, y, Math.sin(phi) * rad);
        return { p, uv: [(phi * rad) / 0.28 + pi * 0.37, (y + 0.2) / 0.28] };
      });
      const m = new THREE.Mesh(geo, mat);
      m.castShadow = true;
      m.receiveShadow = true;
      m.renderOrder = 1;
      g.add(m);
    });
    if (wrap.shape === 'flat') {
      // front pocket that hides the stems
      const geo = gridGeometry(14, 6, (s, t) => {
        const phi = Math.PI / 2 + (s - 0.5) * 3.1;
        const y = lerp(WRAP_BOTTOM, 0.03 + 0.02 * Math.sin(s * Math.PI), t);
        const rad = wrapRadiusAt(y, b) * (1.05 + L * 0.05) + 0.004;
        return { p: new THREE.Vector3(Math.cos(phi) * rad, y, Math.sin(phi) * rad), uv: [(phi * rad) / 0.28, (y + 0.2) / 0.28] };
      });
      g.add(new THREE.Mesh(geo, mat));
    }
  });
  if (wrap.text) {
    const tex = textTexture(wrap.text, { color: '#2a2a2a', size: 60 });
    const yT = -0.07;
    const rad = wrapRadiusAt(yT, b, 1) + 0.006;
    const geo = new THREE.CylinderGeometry(rad, wrapRadiusAt(yT - 0.035, b, 1) + 0.006, 0.035, 24, 1, true, Math.PI * 0.22, Math.PI * 0.56);
    const m = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ map: tex, transparent: true, side: THREE.DoubleSide, depthWrite: false }));
    m.position.y = yT;
    m.rotation.y = Math.PI;
    g.add(m);
  }
  return g;
}

// ───────────────────────────── Ribbons ─────────────────────────────

function ribbonStrip(pts: THREE.Vector3[], widths: THREE.Vector3[], w: number, vcut = false): THREE.BufferGeometry {
  const n = pts.length - 1;
  return gridGeometry(2, n, (s, t) => {
    const j = Math.round(t * n);
    let off = (s - 0.5) * w;
    let p = pts[j].clone().addScaledVector(widths[j], off);
    if (vcut && j === n) p = p.addScaledVector(pts[n].clone().sub(pts[n - 1]).normalize(), -Math.abs(off) * 0.9 + w * 0.3);
    return { p, uv: [s, t * 4] };
  });
}

export function ribbonMaterial(rb: Ribbon) {
  const def = RIBBON_BY_ID.get(rb.materialId) ?? RIBBON_BY_ID.get('satin')!;
  const map = def.texture === 'jute' || def.texture === 'twine' ? wrapTexture('kraft', rb.color, '#6a5030') : def.texture === 'lace' ? wrapTexture('lace', rb.color, '#ffffff') : def.texture === 'grosgrain' ? wrapTexture('stripe', rb.color, '#00000033') : null;
  return new THREE.MeshPhysicalMaterial({
    color: map ? '#ffffff' : rb.color,
    ...(map ? { map } : {}),
    roughness: def.roughness,
    sheen: def.sheen,
    sheenColor: new THREE.Color(rb.color).lerp(new THREE.Color('#ffffff'), 0.6),
    sheenRoughness: 0.35,
    clearcoat: def.id === 'satin' || def.id === 'silk' ? 0.25 : 0,
    side: THREE.DoubleSide,
    transparent: def.opacity < 1 || def.texture === 'lace',
    opacity: def.opacity,
    alphaTest: def.texture === 'lace' ? 0.35 : 0,
  });
}

/** Band around the binding plus a bow of looped ribbon strips with V-cut tails. */
export function buildRibbon(rb: Ribbon, b: Bounds, hasWrap: boolean, container: ContainerDef | null): THREE.Group {
  const g = new THREE.Group();
  g.name = 'ribbon';
  const def = RIBBON_BY_ID.get(rb.materialId) ?? RIBBON_BY_ID.get('satin')!;
  const mat = ribbonMaterial(rb);
  const y0 = container ? container.profile[0][1] * 0.0 - 0.06 : 0.0 + rb.height * 0.04 - 0.01;
  const radAt = (y: number) => (container ? containerRadiusAt(container, y) + 0.003 : hasWrap ? wrapRadiusAt(y, b, 1) * 1.02 + 0.003 : 0.022);
  const bw = 0.02 * rb.width * def.thickness;
  if (container && container.kind !== 'jar' && container.kind !== 'box') return g; // vases: no band
  if (!container && !hasWrap && rb.bow === 'none') return g; // a bare single stem needs no band
  // band
  const R = radAt(y0);
  const band = new THREE.Mesh(new THREE.CylinderGeometry(radAt(y0 + bw / 2), radAt(y0 - bw / 2), bw, 48, 1, true), mat);
  band.position.y = y0;
  g.add(band);
  if (rb.bow === 'none') return g;
  const front = new THREE.Vector3(0, y0, R + 0.002);
  const Z = new THREE.Vector3(0, 0, 1);
  const loop = (side: number, L: number, H: number, tilt: number) => {
    const pts: THREE.Vector3[] = [],
      wd: THREE.Vector3[] = [];
    for (let i = 0; i <= 24; i++) {
      const a = (i / 24) * Math.PI * 2;
      const x = side * (L / 2) * (1 - Math.cos(a));
      const y = (H / 2) * Math.sin(a) + x * Math.tan(tilt) * side;
      pts.push(front.clone().add(new THREE.Vector3(x, y, 0.012 * Math.sin(a / 2) + Math.abs(x) * 0.15)));
      const t = new THREE.Vector3(Math.sin(a) * side, Math.cos(a), 0).normalize();
      wd.push(Z.clone().cross(t).cross(t).normalize().multiplyScalar(-1).lerp(Z, 0.85).normalize());
    }
    const m = new THREE.Mesh(ribbonStrip(pts, wd, bw), mat);
    m.castShadow = true;
    g.add(m);
  };
  const tail = (side: number, len: number) => {
    const pts: THREE.Vector3[] = [],
      wd: THREE.Vector3[] = [];
    for (let i = 0; i <= 14; i++) {
      const t = i / 14;
      pts.push(front.clone().add(new THREE.Vector3(side * (0.01 + t * len * 0.28 + Math.sin(t * 4) * 0.006), -t * len, 0.006 + Math.sin(t * Math.PI * 1.5) * 0.012)));
      wd.push(new THREE.Vector3(side * 0.35, 0, 1).normalize().applyAxisAngle(new THREE.Vector3(0, 1, 0), Math.sin(t * 5) * 0.5 * side));
    }
    const m = new THREE.Mesh(ribbonStrip(pts, wd, bw * 0.95, true), mat);
    m.castShadow = true;
    g.add(m);
  };
  const S = 0.055 * Math.sqrt(rb.width);
  if (rb.bow === 'classic' || rb.bow === 'trailing') {
    loop(-1, S * (rb.bow === 'trailing' ? 0.7 : 1), S * 0.55, 0.25);
    loop(1, S * (rb.bow === 'trailing' ? 0.7 : 1), S * 0.55, 0.25);
    tail(-1, rb.bow === 'trailing' ? 0.24 : 0.11);
    tail(1, rb.bow === 'trailing' ? 0.2 : 0.095);
  } else if (rb.bow === 'double') {
    loop(-1, S * 1.15, S * 0.6, 0.45);
    loop(1, S * 1.15, S * 0.6, 0.45);
    loop(-1, S * 0.8, S * 0.45, -0.1);
    loop(1, S * 0.8, S * 0.45, -0.1);
    tail(-1, 0.12);
    tail(1, 0.1);
  } else if (rb.bow === 'knot') {
    tail(-1, 0.16);
    tail(1, 0.14);
  }
  const knot = new THREE.Mesh(new THREE.SphereGeometry(bw * 0.55, 12, 8), mat);
  knot.scale.set(1.1, 1, 0.6);
  knot.position.copy(front).add(new THREE.Vector3(0, 0, 0.006));
  g.add(knot);
  return g;
}

// ───────────────────────────── Containers ─────────────────────────────

export function containerRadiusAt(c: ContainerDef, y: number) {
  const p = c.profile;
  for (let i = 0; i < p.length - 1; i++) {
    if (y >= p[i][1] && y <= p[i + 1][1]) return lerp(p[i][0], p[i + 1][0], (y - p[i][1]) / (p[i + 1][1] - p[i][1] || 1));
  }
  return y < p[0][1] ? p[0][0] : p[p.length - 1][0];
}
export const containerBottom = (c: ContainerDef) => c.profile[0][1];

function heartShape(s: number) {
  const sh = new THREE.Shape();
  sh.moveTo(0, -s * 0.9);
  sh.bezierCurveTo(s * 0.9, -s * 0.2, s * 1.1, s * 0.6, s * 0.5, s * 0.75);
  sh.bezierCurveTo(s * 0.2, s * 0.85, 0, s * 0.6, 0, s * 0.45);
  sh.bezierCurveTo(0, s * 0.6, -s * 0.2, s * 0.85, -s * 0.5, s * 0.75);
  sh.bezierCurveTo(-s * 1.1, s * 0.6, -s * 0.9, -s * 0.2, 0, -s * 0.9);
  return sh;
}

export function buildContainer(typeId: string, color: string, quality: 'low' | 'high'): THREE.Group {
  const g = new THREE.Group();
  g.name = 'container';
  const c = CONTAINER_BY_ID.get(typeId);
  if (!c) return g;
  const prof = c.profile.map(([r, y]) => new THREE.Vector2(r, y));
  const outer = [new THREE.Vector2(0.0001, prof[0].y), ...prof];
  switch (c.kind) {
    case 'glass':
    case 'jar': {
      const glass = new THREE.MeshPhysicalMaterial({ color, roughness: 0.04, metalness: 0, transmission: quality === 'high' ? 1 : 0, thickness: 0.01, ior: 1.45, transparent: quality !== 'high', opacity: quality === 'high' ? 1 : 0.22, side: THREE.DoubleSide, depthWrite: false, clearcoat: 1, clearcoatRoughness: 0.05, envMapIntensity: 1.2 });
      const body = new THREE.Mesh(new THREE.LatheGeometry(outer, 48), glass);
      body.renderOrder = 3;
      g.add(body);
      const waterTop = lerp(prof[0].y, 0, 0.55);
      const wprof = outer.filter((v) => v.y <= waterTop).map((v) => new THREE.Vector2(v.x * 0.96, v.y + 0.002));
      wprof.push(new THREE.Vector2(containerRadiusAt(c, waterTop) * 0.96, waterTop), new THREE.Vector2(0.0001, waterTop));
      const water = new THREE.Mesh(new THREE.LatheGeometry(wprof, 48), new THREE.MeshPhysicalMaterial({ color: '#d4eaee', roughness: 0.1, transparent: true, opacity: 0.25, depthWrite: false }));
      water.renderOrder = 2;
      g.add(water);
      const rim = new THREE.Mesh(new THREE.TorusGeometry(prof[prof.length - 1].x, 0.0025, 8, 48), glass);
      rim.rotation.x = Math.PI / 2;
      g.add(rim);
      if (c.kind === 'jar') {
        for (let k = 0; k < 3; k++) {
          const th = new THREE.Mesh(new THREE.TorusGeometry(0.041, 0.0018, 6, 40), glass);
          th.rotation.x = Math.PI / 2;
          th.position.y = -0.006 - k * 0.006;
          g.add(th);
        }
        const twine = new THREE.Mesh(new THREE.TorusGeometry(0.0425, 0.0022, 6, 40), new THREE.MeshStandardMaterial({ color: '#b8955a', roughness: 1 }));
        twine.rotation.x = Math.PI / 2;
        twine.position.y = -0.03;
        g.add(twine);
      }
      break;
    }
    case 'ceramic':
    case 'teapot': {
      const glaze = new THREE.MeshPhysicalMaterial({ color, roughness: c.roughness, clearcoat: c.roughness < 0.5 ? 0.6 : 0.1, clearcoatRoughness: 0.2 });
      const inner = [...prof].reverse().map((v) => new THREE.Vector2(Math.max(0.0001, v.x - 0.004), v.y));
      inner.push(new THREE.Vector2(0.0001, prof[0].y + 0.01));
      const pts = [...outer, ...inner];
      const body = new THREE.Mesh(new THREE.LatheGeometry(pts, 64), glaze);
      body.castShadow = body.receiveShadow = true;
      g.add(body);
      if (c.kind === 'teapot') {
        const sp = new THREE.CatmullRomCurve3([new THREE.Vector3(0.075, -0.1, 0), new THREE.Vector3(0.11, -0.07, 0), new THREE.Vector3(0.13, -0.02, 0), new THREE.Vector3(0.145, 0.0, 0)]);
        g.add(new THREE.Mesh(new THREE.TubeGeometry(sp, 16, 0.011, 10), glaze));
        const handle = new THREE.Mesh(new THREE.TorusGeometry(0.035, 0.006, 8, 24, Math.PI * 1.2), glaze);
        handle.position.set(-0.085, -0.07, 0);
        handle.rotation.z = Math.PI * 0.4;
        g.add(handle);
        const band = new THREE.Mesh(new THREE.TorusGeometry(0.087, 0.0015, 6, 64), new THREE.MeshStandardMaterial({ color: '#c8a050', metalness: 0.8, roughness: 0.3 }));
        band.rotation.x = Math.PI / 2;
        band.position.y = -0.07;
        g.add(band);
      }
      break;
    }
    case 'basket': {
      const weave = wrapTexture('linen', color, '#5a3a20');
      weave.repeat.set(6, 3);
      const m = new THREE.MeshStandardMaterial({ map: weave, roughness: 1, side: THREE.DoubleSide });
      const body = new THREE.Mesh(new THREE.LatheGeometry(outer, 48), m);
      body.castShadow = true;
      g.add(body);
      const rim = new THREE.Mesh(new THREE.TorusGeometry(prof[prof.length - 1].x, 0.007, 8, 48), m);
      rim.rotation.x = Math.PI / 2;
      g.add(rim);
      const handle = new THREE.Mesh(new THREE.TorusGeometry(prof[prof.length - 1].x * 0.98, 0.006, 8, 48, Math.PI), m);
      handle.rotation.y = Math.PI / 2;
      handle.scale.y = 2.4;
      g.add(handle);
      break;
    }
    case 'box':
    case 'heartbox': {
      const m = new THREE.MeshPhysicalMaterial({ color, roughness: 0.55, sheen: 0.4 });
      if (c.kind === 'box') {
        const wall = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.12, 0.12, 64, 1, false), m);
        wall.position.y = -0.06;
        wall.castShadow = true;
        g.add(wall);
        const lip = new THREE.Mesh(new THREE.TorusGeometry(0.121, 0.003, 6, 64), new THREE.MeshStandardMaterial({ color: '#c8a050', metalness: 0.7, roughness: 0.35 }));
        lip.rotation.x = Math.PI / 2;
        lip.position.y = -0.012;
        g.add(lip);
      } else {
        const geo = new THREE.ExtrudeGeometry(heartShape(0.13), { depth: 0.09, bevelEnabled: true, bevelSize: 0.004, bevelThickness: 0.004, bevelSegments: 3, curveSegments: 32 });
        const body = new THREE.Mesh(geo, m);
        body.rotation.x = Math.PI / 2;
        body.position.y = 0;
        body.castShadow = true;
        g.add(body);
      }
      break;
    }
    case 'crown': {
      const vine = new THREE.MeshStandardMaterial({ color: '#6a5a3a', roughness: 1 });
      for (let k = 0; k < 3; k++) {
        const pts: THREE.Vector3[] = [];
        for (let i = 0; i <= 64; i++) {
          const a = (i / 64) * Math.PI * 2;
          pts.push(new THREE.Vector3(Math.cos(a) * (0.1 + Math.sin(a * 7 + k * 2) * 0.004), Math.sin(a * 9 + k) * 0.005, Math.sin(a) * (0.1 + Math.cos(a * 5 + k) * 0.004)));
        }
        g.add(new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts, true), 128, 0.0025, 5, true), vine));
      }
      break;
    }
  }
  return g;
}

// ───────────────────────────── Accessories ─────────────────────────────

const std = (color: string, rough = 0.85, extra: THREE.MeshPhysicalMaterialParameters = {}) => new THREE.MeshPhysicalMaterial({ color, roughness: rough, sheen: rough > 0.7 ? 0.7 : 0, sheenColor: new THREE.Color('#ffffff'), ...extra });
const sph = (r: number, mat: THREE.Material, x = 0, y = 0, z = 0, sx = 1, sy = 1, sz = 1) => {
  const m = new THREE.Mesh(new THREE.SphereGeometry(r, 24, 16), mat);
  m.position.set(x, y, z);
  m.scale.set(sx, sy, sz);
  m.castShadow = true;
  return m;
};

function plush(kind: 'bear' | 'cat' | 'bunny' | 'duck', color: string, mats: FloraMaterials): THREE.Group {
  const g = new THREE.Group();
  const fur = std(color, 0.95);
  const dark = std('#2a2220', 0.4);
  const inner = std(new THREE.Color(color).lerp(new THREE.Color('#f4d8d0'), 0.5).getStyle(), 0.9);
  if (kind === 'duck') {
    g.add(sph(0.03, fur, 0, 0.028, 0, 1.1, 0.9, 1.2), sph(0.02, fur, 0, 0.062, 0.012));
    g.add(sph(0.008, std('#f2a040', 0.5), 0, 0.06, 0.032, 1.4, 0.6, 1));
    g.add(sph(0.0035, dark, -0.009, 0.068, 0.028), sph(0.0035, dark, 0.009, 0.068, 0.028));
    return g;
  }
  g.add(sph(0.032, fur, 0, 0.03, 0, 1, 1, 0.9)); // body
  g.add(sph(0.026, fur, 0, 0.078, 0.004)); // head
  if (kind === 'bear') {
    g.add(sph(0.009, fur, -0.019, 0.098, 0), sph(0.009, fur, 0.019, 0.098, 0), sph(0.0045, inner, -0.019, 0.098, 0.005), sph(0.0045, inner, 0.019, 0.098, 0.005));
    g.add(sph(0.011, inner, 0, 0.071, 0.022, 1, 0.8, 0.8), sph(0.003, dark, 0, 0.075, 0.031));
  }
  if (kind === 'bunny') {
    g.add(sph(0.008, fur, -0.013, 0.112, 0, 1, 2.6, 0.7), sph(0.008, fur, 0.013, 0.112, 0, 1, 2.6, 0.7));
    g.add(sph(0.004, inner, -0.013, 0.112, 0.004, 0.8, 2.2, 0.4), sph(0.004, inner, 0.013, 0.112, 0.004, 0.8, 2.2, 0.4));
    g.add(sph(0.0025, std('#e8a0a8', 0.6), 0, 0.074, 0.029));
  }
  if (kind === 'cat') {
    // original round cat: pointed ears, whisker pads, tiny sunflower held at the chest
    for (const s of [-1, 1]) {
      const ear = new THREE.Mesh(new THREE.ConeGeometry(0.009, 0.016, 12), fur);
      ear.position.set(s * 0.016, 0.1, 0);
      ear.rotation.z = -s * 0.35;
      g.add(ear);
      const ein = new THREE.Mesh(new THREE.ConeGeometry(0.005, 0.01, 12), inner);
      ein.position.set(s * 0.016, 0.099, 0.004);
      ein.rotation.z = -s * 0.35;
      g.add(ein);
      g.add(sph(0.006, inner, s * 0.007, 0.07, 0.023, 1, 0.8, 0.7));
    }
    g.add(sph(0.0022, std('#e8a0a8', 0.6), 0, 0.074, 0.028));
    const sun = FLOWER_BY_ID.get('sunflower')!;
    const geo = getHeadGeometry({ ...sun, size: 0.03 }, sun.colors[0].hex, 0, 0.45);
    const sg = new THREE.Group();
    if (geo.petals) sg.add(new THREE.Mesh(geo.petals, mats.petal));
    if (geo.center) sg.add(new THREE.Mesh(geo.center, mats.center));
    sg.children.forEach((c) => (c.userData.shared = true));
    sg.position.set(0.012, 0.04, 0.03);
    sg.rotation.x = 1.3;
    g.add(sg);
  }
  g.add(sph(0.0035, dark, -0.009, 0.082, 0.024), sph(0.0035, dark, 0.009, 0.082, 0.024)); // eyes
  g.add(sph(0.01, fur, -0.028, 0.035, 0.008, 1, 1.4, 1), sph(0.01, fur, 0.028, 0.035, 0.008, 1, 1.4, 1)); // arms
  g.add(sph(0.011, fur, -0.016, 0.006, 0.018, 1, 0.8, 1.3), sph(0.011, fur, 0.016, 0.006, 0.018, 1, 0.8, 1.3)); // feet
  return g;
}

function extruded(shape: THREE.Shape, depth: number, mat: THREE.Material) {
  const m = new THREE.Mesh(new THREE.ExtrudeGeometry(shape, { depth, bevelEnabled: true, bevelSize: depth * 0.3, bevelThickness: depth * 0.3, bevelSegments: 2 }), mat);
  m.castShadow = true;
  return m;
}
function starShape(R: number, r: number) {
  const s = new THREE.Shape();
  for (let i = 0; i < 10; i++) {
    const a = (i / 10) * Math.PI * 2 + Math.PI / 2;
    const rr = i % 2 ? r : R;
    if (i === 0) s.moveTo(Math.cos(a) * rr, Math.sin(a) * rr);
    else s.lineTo(Math.cos(a) * rr, Math.sin(a) * rr);
  }
  return s;
}
function moonShape(R: number) {
  const s = new THREE.Shape();
  s.absarc(0, 0, R, Math.PI * 0.25, Math.PI * 1.75, false);
  s.absarc(R * 0.45, 0, R * 0.78, Math.PI * 1.6, Math.PI * 0.4, true);
  return s;
}

export interface AccessoryContext {
  laid: Laid[];
  bounds: Bounds;
  hasWrap: boolean;
  container: ContainerDef | null;
  photos: Map<string, THREE.Texture>;
  mats: FloraMaterials;
  groundY: number;
}

export function buildAccessory(a: Accessory, ctx: AccessoryContext, index: number): THREE.Group {
  const def = ACCESSORY_BY_ID.get(a.typeId);
  const g = new THREE.Group();
  g.name = 'acc-' + a.uid;
  if (!def) return g;
  const r = mulberry32(index * 131 + 7);
  const frontR = (y: number) => (ctx.container ? containerRadiusAt(ctx.container, y) : ctx.hasWrap ? wrapRadiusAt(y, ctx.bounds, 1) : 0.03) + 0.008;
  // pick a nestling spot: between top heads, offset by index
  const tops = [...ctx.laid].sort((x, y) => y.head[1] - x.head[1]);
  const nestAt = () => {
    const L = tops[(index * 3 + 1) % Math.max(1, tops.length)];
    if (!L) return new THREE.Vector3(0, ctx.bounds.top * 0.8, 0.05);
    return new THREE.Vector3(L.head[0] + L.dir[0] * L.radius * 0.9, L.head[1] + L.radius * 0.6, L.head[2] + L.dir[2] * L.radius + 0.02);
  };
  const place = (obj: THREE.Object3D) => {
    switch (a.slot) {
      case 'base':
        obj.position.set((index % 2 ? 1 : -1) * 0.07, ctx.groundY, 0.12);
        obj.rotation.y = (index % 2 ? -1 : 1) * 0.35;
        break;
      case 'left':
      case 'right': {
        const s = a.slot === 'left' ? -1 : 1;
        obj.position.set(s * (frontR(-0.1) + 0.07), ctx.groundY, 0.05);
        obj.rotation.y = -s * 0.5;
        break;
      }
      case 'front': {
        const y = -0.06 - (index % 3) * 0.035;
        obj.position.set(((index % 3) - 1) * 0.025, y, frontR(y));
        break;
      }
      case 'nestled':
        obj.position.copy(nestAt());
        break;
    }
  };
  const col = a.color;
  switch (def.kind) {
    case 'bear':
    case 'cat':
    case 'bunny':
    case 'duck': {
      const p = plush(def.kind, col, ctx.mats);
      p.scale.setScalar(a.slot === 'front' ? 0.6 : 1);
      place(p);
      g.add(p);
      break;
    }
    case 'butterfly': {
      for (let k = 0; k < 2; k++) {
        const b = new THREE.Group();
        const wingMat = new THREE.MeshPhysicalMaterial({ color: col, side: THREE.DoubleSide, roughness: 0.5, sheen: 0.8, sheenColor: new THREE.Color('#ffffff') });
        for (const s of [-1, 1]) {
          const w1 = new THREE.Mesh(new THREE.CircleGeometry(0.014, 16), wingMat);
          w1.scale.set(1, 1.3, 1);
          w1.position.set(s * 0.012, 0.006, 0);
          w1.rotation.y = s * 0.5;
          const w2 = new THREE.Mesh(new THREE.CircleGeometry(0.009, 16), wingMat);
          w2.position.set(s * 0.009, -0.01, 0);
          w2.rotation.y = s * 0.5;
          b.add(w1, w2);
        }
        b.add(sph(0.0022, std('#2a2220', 0.5), 0, 0, 0, 1, 5, 1));
        const p = nestAt();
        b.position.copy(p).add(new THREE.Vector3(k * 0.06 - 0.03, k * 0.03, 0.01));
        b.rotation.set(-0.6 + r() * 0.3, r() * 1.2 - 0.6, r() * 0.6 - 0.3);
        g.add(b);
      }
      break;
    }
    case 'heart':
      for (let k = 0; k < 3; k++) {
        const m = extruded(heartShape(0.012), 0.004, std(col, 0.95));
        const L = tops[(index + k * 2) % Math.max(1, tops.length)];
        if (L) m.position.set(L.head[0] * 0.9, L.head[1] - 0.01, L.head[2] * 0.9 + 0.03);
        m.rotation.set(0, r() * 0.6 - 0.3, Math.PI + r() * 0.5);
        g.add(m);
      }
      break;
    case 'star':
    case 'moon': {
      const shape = def.kind === 'star' ? starShape(0.016, 0.007) : moonShape(0.016);
      const m = extruded(shape, 0.003, std(col, 0.3, { metalness: 0.85 }));
      const p = new THREE.Group();
      p.add(m);
      const wire = new THREE.Mesh(new THREE.CylinderGeometry(0.0006, 0.0006, 0.08), std('#c8b080', 0.4, { metalness: 0.8 }));
      wire.position.y = -0.05;
      p.add(wire);
      place(p);
      g.add(p);
      break;
    }
    case 'chocolate': {
      const p = new THREE.Group();
      const foil = std('#d4a84a', 0.3, { metalness: 0.9 });
      for (let k = 0; k < 3; k++) {
        p.add(sph(0.011, std(col, 0.6), (k - 1) * 0.024, 0.012, 0));
        const cup = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.009, 0.009, 16, 1, true), foil);
        cup.position.set((k - 1) * 0.024, 0.005, 0);
        p.add(cup);
      }
      place(p);
      g.add(p);
      break;
    }
    case 'envelope':
    case 'tag':
    case 'polaroid': {
      const p = new THREE.Group();
      if (def.kind === 'polaroid') {
        const frame = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.06, 0.0015), std('#f8f6f2', 0.8));
        p.add(frame);
        const tex = a.photoId ? ctx.photos.get(a.photoId) : undefined;
        const photo = new THREE.Mesh(new THREE.PlaneGeometry(0.042, 0.042), tex ? new THREE.MeshBasicMaterial({ map: tex }) : new THREE.MeshStandardMaterial({ color: '#d8d2c8', roughness: 0.4 }));
        photo.position.set(0, 0.005, 0.0009);
        p.add(photo);
      } else if (def.kind === 'envelope') {
        p.add(new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.034, 0.002), std(col, 0.9)));
        const flap = new THREE.Mesh(new THREE.CircleGeometry(0.026, 3), std(new THREE.Color(col).multiplyScalar(0.92).getStyle(), 0.9));
        flap.rotation.z = -Math.PI / 2;
        flap.scale.set(0.75, 1, 1);
        flap.position.set(0, 0.004, 0.0012);
        p.add(flap);
        p.add(sph(0.005, std('#8a1a2a', 0.4), 0, -0.002, 0.002, 1, 1, 0.4));
      } else {
        const tex = textTexture(a.label || 'for you', { w: 256, h: 128, bg: col, color: '#2a2a3a', size: 46 });
        const tag = new THREE.Mesh(new THREE.PlaneGeometry(0.05, 0.025), new THREE.MeshStandardMaterial({ map: tex, roughness: 0.9, side: THREE.DoubleSide }));
        p.add(tag);
      }
      place(p);
      p.rotation.z = (index % 2 ? -1 : 1) * 0.12;
      g.add(p);
      break;
    }
    case 'pearls':
    case 'beads': {
      const mat = def.kind === 'pearls' ? new THREE.MeshPhysicalMaterial({ color: col, roughness: 0.15, clearcoat: 1, sheen: 1, sheenColor: new THREE.Color('#ffeef4') }) : new THREE.MeshPhysicalMaterial({ color: col, roughness: 0.05, transmission: 0.5, thickness: 0.004 });
      const n = 26;
      for (let i = 0; i < n; i++) {
        const t = i / (n - 1);
        const a2 = Math.PI / 2 + (t - 0.5) * 2.0;
        const y = -0.02 - Math.sin(t * Math.PI) * 0.05;
        const rr = frontR(y) + 0.002;
        g.add(sph(def.kind === 'pearls' ? 0.0045 : 0.004, mat, Math.cos(a2) * rr, y, Math.sin(a2) * rr));
      }
      break;
    }
    case 'lights': {
      const bulb = new THREE.MeshStandardMaterial({ color: col, emissive: col, emissiveIntensity: 2.5 });
      const wire = std('#8a7a5a', 0.6);
      const pts: THREE.Vector3[] = [];
      for (let i = 0; i < 40; i++) {
        const t = i / 39;
        const a2 = t * Math.PI * 5;
        const rr = ctx.bounds.radius * (0.5 + 0.4 * Math.sin(t * 3));
        pts.push(new THREE.Vector3(Math.cos(a2) * rr, ctx.bounds.top * (0.45 + 0.4 * t), Math.sin(a2) * rr + 0.02));
      }
      g.add(new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 120, 0.0005, 3), wire));
      for (let i = 0; i < pts.length; i += 2) g.add(sph(0.0028, bulb, pts[i].x, pts[i].y, pts[i].z));
      break;
    }
    case 'feather': {
      const geo = new THREE.PlaneGeometry(0.02, 0.09, 4, 12);
      const pos = geo.attributes.position;
      for (let i = 0; i < pos.count; i++) {
        const y = pos.getY(i),
          x = pos.getX(i);
        pos.setX(i, x * Math.sin(((y + 0.045) / 0.09) * Math.PI) * (1 + Math.sin(y * 300) * 0.15));
        pos.setZ(i, (y * y) * 4 + x * x * 3);
      }
      geo.computeVertexNormals();
      const m = new THREE.Mesh(geo, std(col, 0.95, { side: THREE.DoubleSide, transparent: true, opacity: 0.95 }));
      m.position.copy(nestAt());
      m.rotation.set(-0.3, 0, -0.6);
      g.add(m);
      break;
    }
    case 'crane': {
      const paper = std(col, 0.8, { side: THREE.DoubleSide, flatShading: true });
      const tri = (pts: number[]) => {
        const geo = new THREE.BufferGeometry();
        geo.setAttribute('position', new THREE.Float32BufferAttribute(pts, 3));
        geo.computeVertexNormals();
        return new THREE.Mesh(geo, paper);
      };
      const p = new THREE.Group();
      p.add(tri([0, 0, 0, -0.035, 0.02, 0.005, 0, 0.004, 0.012]), tri([0, 0, 0, 0.035, 0.02, 0.005, 0, 0.004, 0.012])); // wings
      p.add(tri([0, 0, 0, 0, 0.004, 0.012, 0.0, 0.03, -0.012]), tri([0, 0, 0, 0, 0.004, 0.012, 0.0, -0.002, -0.03]));
      p.add(tri([0, 0.0, 0.005, 0.0, 0.035, 0.012, 0.004, 0.03, 0.02]));
      place(p);
      g.add(p);
      break;
    }
    case 'bow': {
      const rb = buildRibbon({ materialId: 'satin', color: col, width: 0.7, bow: 'classic', height: 0 }, ctx.bounds, ctx.hasWrap, null);
      rb.children.shift(); // drop the band
      rb.position.y = -0.07;
      g.add(rb);
      break;
    }
  }
  return g;
}

export function buildAccessories(doc: BouquetDoc, ctx: AccessoryContext) {
  const g = new THREE.Group();
  g.name = 'accessories';
  doc.accessories.forEach((a, i) => g.add(buildAccessory(a, ctx, i)));
  return g;
}

export function disposeGroup(o: THREE.Object3D) {
  o.traverse((c) => {
    const m = c as THREE.Mesh;
    if (m.isMesh && !m.userData.shared) {
      m.geometry?.dispose();
      const mats = Array.isArray(m.material) ? m.material : [m.material];
      // textures are cached globally; only dispose materials
      mats.forEach((x) => x?.dispose());
    }
  });
}
