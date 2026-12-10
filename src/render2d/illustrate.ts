import * as THREE from 'three';
import { buildHeadAcc } from '../botany/build';
import type { Acc } from '../botany/geo';
import { layoutBouquet, arrangementBounds, isPacked, type Laid } from '../bouquet/arrange';
import type { BouquetDoc } from '../bouquet/schema';
import { CONTAINER_BY_ID, WRAP_BY_ID } from '../catalog/materials';
import { wrapRadiusAt, WRAP_BOTTOM } from '../render3d/packaging';
import type { IllustrationStyle } from '../app/settings';
import { FLOWER_BY_ID } from '../catalog/flowers';

/**
 * 2.5D illustrated renderer. Instead of generic clip-art, it projects the *same* procedural petal
 * grids used by the 3D engine into 2D outlines, then paints them in one of three distinct styles.
 * Output is a real vector SVG (paths + SVG filters), not an embedded raster.
 */

interface Poly {
  d: string;
  z: number;
  fill: string;
  shade: number;
  kind: 'petal' | 'center' | 'green';
  uid?: string;
  tiny?: boolean;
}

const esc = (s: string) => s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!);
const L = new THREE.Vector3(0.35, 0.8, 0.55).normalize();
const headCache = new Map<string, ReturnType<typeof buildHeadAcc>>();

function headFor(Ld: Laid) {
  const key = `${Ld.def.id}|${Ld.color}|${Ld.variant}`;
  let h = headCache.get(key);
  if (!h) {
    h = buildHeadAcc(Ld.def, Ld.color, Ld.variant, 0.5);
    headCache.set(key, h);
    if (headCache.size > 160) headCache.delete(headCache.keys().next().value as string);
  }
  return h;
}

const toS = (c: number) => Math.round(255 * (c <= 0.0031308 ? 12.92 * c : 1.055 * Math.pow(c, 1 / 2.4) - 0.055));
function hexOf(r: number, g: number, b: number) {
  const f = (x: number) => Math.max(0, Math.min(255, toS(Math.max(0, x)))).toString(16).padStart(2, '0');
  return '#' + f(r) + f(g) + f(b);
}

function convexHull(pts: [number, number][]) {
  const p = [...pts].sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  if (p.length < 3) return p;
  const cross = (o: number[], a: number[], b: number[]) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]);
  const lo: [number, number][] = [],
    up: [number, number][] = [];
  for (const q of p) {
    while (lo.length >= 2 && cross(lo[lo.length - 2], lo[lo.length - 1], q) <= 0) lo.pop();
    lo.push(q);
  }
  for (let i = p.length - 1; i >= 0; i--) {
    const q = p[i];
    while (up.length >= 2 && cross(up[up.length - 2], up[up.length - 1], q) <= 0) up.pop();
    up.push(q);
  }
  return lo.slice(0, -1).concat(up.slice(0, -1));
}

const S = 1000; // world metres → svg units
const proj = (v: THREE.Vector3): [number, number] => [v.x * S, -v.y * S];
const fmt = (n: number) => (Math.round(n * 10) / 10).toString();
function pathOf(pts: [number, number][], close = true) {
  return 'M' + pts.map((p) => fmt(p[0]) + ' ' + fmt(p[1])).join('L') + (close ? 'Z' : '');
}

function accPolys(acc: Acc, m: THREE.Matrix4, kind: Poly['kind'], uid: string, out: Poly[]) {
  const v = new THREE.Vector3();
  const nm = new THREE.Matrix3().getNormalMatrix(m);
  for (const g of acc.grids) {
    const uc = g.closed ? g.cols : g.cols + 1;
    const idx = (i: number, j: number) => g.start + j * uc + i;
    const P = (k: number) => v.set(acc.pos[k * 3], acc.pos[k * 3 + 1], acc.pos[k * 3 + 2]).applyMatrix4(m).clone();
    let pts: [number, number][];
    let zsum = 0,
      n = 0;
    const count = uc * (g.rows + 1);
    const all: THREE.Vector3[] = [];
    for (let k = 0; k < count; k++) {
      const p = P(g.start + k);
      all.push(p);
      zsum += p.z;
      n++;
    }
    if (g.closed) pts = convexHull(all.map(proj));
    else {
      const ring: number[] = [];
      for (let i = 0; i <= g.cols; i++) ring.push(idx(i, 0));
      for (let j = 1; j <= g.rows; j++) ring.push(idx(g.cols, j));
      for (let i = g.cols - 1; i >= 0; i--) ring.push(idx(i, g.rows));
      for (let j = g.rows - 1; j > 0; j--) ring.push(idx(0, j));
      pts = ring.map((k) => proj(all[k - g.start]));
    }
    // average colour & a representative normal for shading
    let r = 0,
      gg = 0,
      b = 0;
    for (let k = 0; k < count; k++) {
      r += acc.col[(g.start + k) * 3];
      gg += acc.col[(g.start + k) * 3 + 1];
      b += acc.col[(g.start + k) * 3 + 2];
    }
    const a0 = all[0],
      a1 = all[Math.min(all.length - 1, g.cols)],
      a2 = all[all.length - 1];
    const nrm = new THREE.Vector3().subVectors(a1, a0).cross(new THREE.Vector3().subVectors(a2, a0)).applyMatrix3(nm).normalize();
    const shade = 0.6 + 0.4 * Math.abs(nrm.dot(L));
    const xs = pts.map((p) => p[0]),
      ys = pts.map((p) => p[1]);
    const size = Math.max(...xs) - Math.min(...xs) + Math.max(...ys) - Math.min(...ys);
    out.push({ d: pathOf(pts), z: zsum / n, fill: hexOf(r / count, gg / count, b / count), shade, kind, uid, tiny: size < 6 });
  }
}

export interface IllustrationResult {
  svg: string;
  width: number;
  height: number;
}

export function illustrate(doc: BouquetDoc, style: IllustrationStyle, selected?: string | null): IllustrationResult {
  const laid = layoutBouquet(doc);
  const bounds = arrangementBounds(laid);
  const packed = isPacked(doc);
  const container = doc.container ? CONTAINER_BY_ID.get(doc.container.typeId) : undefined;
  // a gentle 3/4-from-above view: rotate world about X so depth reads
  const view = new THREE.Matrix4().makeRotationX(0.32);
  const heads: Poly[] = [];
  const stems: string[] = [];
  const up = new THREE.Vector3(0, 1, 0);
  for (const Ld of laid) {
    const h = headFor(Ld);
    const dir = new THREE.Vector3(...Ld.dir).normalize();
    const q = new THREE.Quaternion().setFromUnitVectors(up, dir).multiply(new THREE.Quaternion().setFromAxisAngle(up, Ld.rot));
    const m = new THREE.Matrix4().compose(new THREE.Vector3(...Ld.head), q, new THREE.Vector3(Ld.scale, Ld.scale, Ld.scale)).premultiply(view);
    accPolys(h.G, m, 'green', Ld.uid, heads);
    accPolys(h.P, m, 'petal', Ld.uid, heads);
    accPolys(h.C, m, 'center', Ld.uid, heads);
    if (!packed) {
      const bind = new THREE.Vector3(0, container ? -0.02 : 0, 0);
      const below = bind.clone().add(new THREE.Vector3(-(Ld.head[0]) * 0.22, container ? -0.15 : -0.26, -Ld.head[2] * 0.22));
      const head = new THREE.Vector3(...Ld.head);
      const c1 = bind.clone().lerp(head, 0.35).add(new THREE.Vector3(0, 0.02, 0));
      const c2 = head.clone().addScaledVector(dir, -0.06);
      const pts = [below, bind, c1, c2, head].map((p) => proj(p.clone().applyMatrix4(view)));
      stems.push(`M${fmt(pts[0][0])} ${fmt(pts[0][1])}L${fmt(pts[1][0])} ${fmt(pts[1][1])}C${fmt(pts[2][0])} ${fmt(pts[2][1])} ${fmt(pts[3][0])} ${fmt(pts[3][1])} ${fmt(pts[4][0])} ${fmt(pts[4][1])}`);
    }
  }
  heads.sort((a, b) => a.z - b.z);

  // wrap silhouettes
  const wrapBack: string[] = [],
    wrapFront: string[] = [];
  let wrapFill = '#c8a27a',
    wrapInner = '#f4ece0';
  if (doc.wrap && !container) {
    const backTop = Math.max(0.1, bounds.top * 0.72);
    wrapFill = doc.wrap.layers[0]?.color ?? wrapFill;
    wrapInner = doc.wrap.layers[1]?.color ?? wrapFill;
    const side = (sgn: number, top: number) => {
      const pts: [number, number][] = [];
      for (let i = 0; i <= 12; i++) {
        const y = WRAP_BOTTOM + (top - WRAP_BOTTOM) * (i / 12);
        pts.push(proj(new THREE.Vector3(sgn * wrapRadiusAt(y, bounds), y, 0).applyMatrix4(view)));
      }
      return pts;
    };
    const L1 = side(-1, backTop),
      R1 = side(1, backTop);
    const peak = doc.wrap.shape === 'korean' ? 0.06 : 0.02;
    const topMid = proj(new THREE.Vector3(0, backTop + peak, -bounds.radius * 0.6).applyMatrix4(view));
    wrapBack.push(pathOf([...L1, [L1[12][0] * 0.5 + topMid[0] * 0.5, topMid[1] - 10], topMid, [R1[12][0] * 0.5 + topMid[0] * 0.5, topMid[1] - 10], ...R1.reverse()]));
    const fTop = 0.05;
    const L2 = side(-1.05, fTop),
      R2 = side(1.05, fTop);
    const dip = proj(new THREE.Vector3(0, fTop - 0.03, wrapRadiusAt(fTop, bounds)).applyMatrix4(view));
    wrapFront.push(pathOf([...L2, dip, ...R2.reverse()]));
  }
  let vessel = '';
  if (container && !packed) {
    const pts: [number, number][] = [];
    for (const [r, y] of container.profile) pts.push(proj(new THREE.Vector3(-r, y, 0).applyMatrix4(view)));
    const right = container.profile.map(([r, y]) => proj(new THREE.Vector3(r, y, 0).applyMatrix4(view))).reverse();
    vessel = pathOf([...pts, ...right]);
  } else if (container && packed) {
    const r = container.kind === 'crown' ? 0.105 : 0.12;
    const c = proj(new THREE.Vector3(0, -0.04, 0).applyMatrix4(view));
    vessel = `M${fmt(c[0] - r * S)} ${fmt(c[1])}a${fmt(r * S)} ${fmt(r * S * 0.4)} 0 1 0 ${fmt(2 * r * S)} 0a${fmt(r * S)} ${fmt(r * S * 0.4)} 0 1 0 ${fmt(-2 * r * S)} 0Z`;
  }

  // viewBox
  const minX = -Math.max(0.2, bounds.radius + 0.08) * S,
    maxX = -minX;
  const minY = -(bounds.top + 0.1) * S;
  const maxY = (container ? -container.profile[0][1] + 0.05 : 0.33) * S;
  const W = maxX - minX,
    H = maxY - minY;

  // ── style ──
  const vintage = style === 'vintage';
  const ink = style === 'ink';
  const water = style === 'watercolour';
  const paper = vintage ? '#efe3c8' : ink ? '#fbf8f0' : '#fbf9f4';
  const line = vintage ? '#5a4630' : '#2f2a22';
  const tint = (hex: string, shade: number, kind: Poly['kind']) => {
    const c = new THREE.Color(hex);
    if (vintage) {
      const hsl = { h: 0, s: 0, l: 0 };
      c.getHSL(hsl, THREE.SRGBColorSpace);
      c.setHSL(hsl.h, hsl.s * 0.55, Math.min(0.85, hsl.l * 0.9 + 0.06), THREE.SRGBColorSpace);
      c.lerp(new THREE.Color('#b89a6a'), 0.18);
    }
    if (water) c.lerp(new THREE.Color('#ffffff'), kind === 'petal' ? 0.12 : 0.05);
    c.multiplyScalar(ink ? 1 : shade);
    return '#' + c.getHexString();
  };
  const polyEls: string[] = [];
  let curUid = '';
  let open = false;
  for (const p of heads) {
    if (p.uid !== curUid) {
      if (open) polyEls.push('</g>');
      curUid = p.uid!;
      polyEls.push(`<g data-uid="${esc(curUid)}" class="ill-flower${selected === curUid ? ' sel' : ''}">`);
      open = true;
    }
    const fill = tint(p.fill, p.shade, p.kind);
    if (water) polyEls.push(`<path d="${p.d}" fill="${fill}" fill-opacity="${p.kind === 'center' ? 0.9 : 0.72}"${p.tiny ? '' : ' stroke="' + fill + '" stroke-opacity=".5" stroke-width="1.2"'}/>`);
    else if (ink) {
      const washOp = p.kind === 'center' ? 0.75 : 0.32;
      polyEls.push(`<path d="${p.d}" fill="${fill}" fill-opacity="${washOp}" stroke="${line}" stroke-width="${p.tiny ? 0.35 : 0.7}" stroke-linejoin="round"/>`);
      if (p.shade < 0.78 && !p.tiny && p.kind !== 'center') polyEls.push(`<path d="${p.d}" fill="url(#hatch)" opacity=".45"/>`);
    } else polyEls.push(`<path d="${p.d}" fill="${fill}" stroke="${line}" stroke-opacity=".75" stroke-width="${p.tiny ? 0.3 : 0.55}"/>`);
  }
  if (open) polyEls.push('</g>');

  const stemCol = vintage ? '#6a7a4a' : ink ? '#3a4a2a' : '#6f8a4a';
  const stemEls = stems.map((d) => `<path d="${d}" fill="none" stroke="${stemCol}" stroke-width="${ink ? 1.2 : 2.6}" stroke-linecap="round"${water ? ' stroke-opacity=".75"' : ''}/>`).join('');
  const wrapPaint = (d: string, fill: string, front: boolean) =>
    water ? `<path d="${d}" fill="${fill}" fill-opacity="${front ? 0.85 : 0.7}" filter="url(#wc)"/>` : `<path d="${d}" fill="${tint(fill, front ? 1 : 0.9, 'green')}" fill-opacity="${ink ? 0.35 : 0.95}" stroke="${line}" stroke-width="${ink ? 0.9 : 0.7}"/>`;
  const wrapPattern = doc.wrap && WRAP_BY_ID.get(doc.wrap.layers[0]?.materialId ?? '')?.pattern;
  const ribbonY = proj(new THREE.Vector3(0, -0.01, wrapRadiusAt(-0.01, bounds)).applyMatrix4(view));
  const ribbon =
    doc.ribbon.bow !== 'none' && (doc.wrap || container?.kind === 'jar')
      ? `<g transform="translate(${fmt(ribbonY[0])} ${fmt(ribbonY[1])})" fill="${doc.ribbon.color}" stroke="${line}" stroke-width="${ink || vintage ? 0.7 : 0}" ${water ? 'fill-opacity=".85" filter="url(#wc)"' : ''}>
        <path d="M0 0C-30 -28 -62 -12 -52 6C-44 18 -18 10 0 0Z"/><path d="M0 0C30 -28 62 -12 52 6C44 18 18 10 0 0Z"/>
        <path d="M-3 2L-26 70L-16 64L-10 74L2 4Z"/><path d="M3 2L24 66L14 61L9 72L-2 4Z"/><ellipse rx="7" ry="6"/></g>`
      : '';

  const defs = `<defs>
    <filter id="wc" x="-10%" y="-10%" width="120%" height="120%"><feTurbulence type="fractalNoise" baseFrequency=".035" numOctaves="2" seed="4"/><feDisplacementMap in="SourceGraphic" scale="5"/><feGaussianBlur stdDeviation=".6"/></filter>
    <filter id="paper"><feTurbulence type="fractalNoise" baseFrequency=".9" numOctaves="3" seed="7"/><feColorMatrix values="0 0 0 0 .5  0 0 0 0 .45  0 0 0 0 .35  0 0 0 .09 0"/></filter>
    <pattern id="hatch" width="4" height="4" patternUnits="userSpaceOnUse" patternTransform="rotate(35)"><path d="M0 0V4" stroke="${line}" stroke-width=".6"/></pattern>
    <radialGradient id="vig"><stop offset=".6" stop-color="#000" stop-opacity="0"/><stop offset="1" stop-color="#5a3a1a" stop-opacity=".22"/></radialGradient>
  </defs>`;
  const title = vintage
    ? `<text x="${fmt(minX + W / 2)}" y="${fmt(minY + 46)}" text-anchor="middle" font-family="Cormorant Garamond, Georgia, serif" font-size="26" letter-spacing="4" fill="${line}">${esc(doc.name.toUpperCase())}</text>
       <text x="${fmt(minX + W / 2)}" y="${fmt(maxY - 26)}" text-anchor="middle" font-family="Cormorant Garamond, Georgia, serif" font-style="italic" font-size="15" fill="${line}">${esc(
         [...new Set(laid.map((l) => FLOWER_BY_ID.get(l.def.id)?.latin).filter(Boolean))].slice(0, 6).join(' · '),
       )}</text>
       <rect x="${fmt(minX + 14)}" y="${fmt(minY + 14)}" width="${fmt(W - 28)}" height="${fmt(H - 28)}" fill="none" stroke="${line}" stroke-width="1"/>
       <rect x="${fmt(minX + 20)}" y="${fmt(minY + 20)}" width="${fmt(W - 40)}" height="${fmt(H - 40)}" fill="none" stroke="${line}" stroke-width=".5"/>`
    : '';
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${fmt(minX)} ${fmt(minY)} ${fmt(W)} ${fmt(H)}" width="${fmt(W)}" height="${fmt(H)}">
  <title>${esc(doc.name)}</title>${defs}
  <rect x="${fmt(minX)}" y="${fmt(minY)}" width="${fmt(W)}" height="${fmt(H)}" fill="${paper}"/>
  <rect x="${fmt(minX)}" y="${fmt(minY)}" width="${fmt(W)}" height="${fmt(H)}" filter="url(#paper)"/>
  ${vintage ? `<rect x="${fmt(minX)}" y="${fmt(minY)}" width="${fmt(W)}" height="${fmt(H)}" fill="url(#vig)"/>` : ''}
  ${wrapBack.map((d) => wrapPaint(d, wrapInner, false)).join('')}
  ${vessel ? wrapPaint(vessel, doc.container!.color, true) : ''}
  <g ${water ? 'filter="url(#wc)"' : ''}>${stemEls}</g>
  ${wrapFront.map((d) => wrapPaint(d, wrapFill, true)).join('')}
  ${wrapPattern === 'starmap' && !ink ? '' : ''}
  ${ribbon}
  <g ${water ? 'style="mix-blend-mode:multiply"' : ''}>${polyEls.join('')}</g>
  ${title}
</svg>`;
  return { svg, width: W, height: H };
}
