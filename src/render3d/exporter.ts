import * as THREE from 'three';
import type { StageApi } from './Stage';
import { paintBackdrop } from './backdrop';
import { BACKDROP_BY_ID } from '../catalog/materials';

export interface StillOptions {
  width: number;
  height: number;
  backdrop: string; // id or 'transparent'
  format: 'image/png' | 'image/jpeg';
  quality?: number;
  /** orbit offset applied to the current camera around the target (radians) — used for turntables */
  orbit?: number;
  overlay?: (ctx: CanvasRenderingContext2D, w: number, h: number) => void;
}

/**
 * Offscreen still renderer that reuses the stage's own WebGL context (no extra contexts, which
 * browsers may reclaim by killing the live view). Each frame: resize the drawing buffer to the
 * output size, render with an export camera, copy into a 2D compositor in the same task, then
 * restore — the browser never paints the intermediate state. Output resolution is independent of
 * the viewport, and the backdrop is composited underneath.
 */
export class StillRenderer {
  private comp = document.createElement('canvas');
  private probe = document.createElement('canvas');
  private k = 1;
  constructor(private api: StageApi, w: number, h: number, _shadows = true) {
    const gl = api.gl;
    const ctx = gl.getContext();
    if (ctx.isContextLost()) throw new Error('The 3D view was interrupted. Wake it again, then take the photograph.');
    const maxVp = ctx.getParameter(ctx.MAX_VIEWPORT_DIMS) as Int32Array;
    const max = Math.min(gl.capabilities.maxTextureSize, maxVp[0], maxVp[1], 4096);
    this.k = Math.min(1, max / Math.max(w, h));
    this.comp.width = w;
    this.comp.height = h;
    this.probe.width = this.probe.height = 48;
  }

  /** Fraction of probe pixels the 3D layer actually covered (0 = an empty render). */
  private coverage(src: HTMLCanvasElement) {
    const p = this.probe.getContext('2d', { willReadFrequently: true })!;
    p.clearRect(0, 0, 48, 48);
    p.drawImage(src, 0, 0, 48, 48);
    const d = p.getImageData(0, 0, 48, 48).data;
    let n = 0;
    for (let i = 3; i < d.length; i += 4) if (d[i] > 8) n++;
    return n / (48 * 48);
  }

  /** Renders one frame and returns the composited 2D canvas. */
  frame(o: StillOptions): HTMLCanvasElement {
    const { gl, scene, camera, target } = this.api;
    const W = Math.round(o.width * this.k),
      H = Math.round(o.height * this.k);
    const prevSize = gl.getSize(new THREE.Vector2());
    const prevDpr = gl.getPixelRatio();
    const hidden: THREE.Object3D[] = [];
    scene.traverse((ob) => {
      if (ob.name === 'ui-only' && ob.visible) {
        ob.visible = false;
        hidden.push(ob);
      }
    });
    const cam = camera.clone();
    cam.aspect = o.width / o.height;
    if (o.orbit) {
      const off = cam.position.clone().sub(target).applyAxisAngle(new THREE.Vector3(0, 1, 0), o.orbit);
      cam.position.copy(target).add(off);
      cam.lookAt(target);
    }
    // widen slightly for portrait outputs so the bouquet is never clipped
    if (cam.aspect < 1) cam.fov = THREE.MathUtils.radToDeg(2 * Math.atan(Math.tan(THREE.MathUtils.degToRad(camera.fov / 2)) / Math.max(0.55, cam.aspect)));
    cam.updateProjectionMatrix();
    const ctx = this.comp.getContext('2d')!;
    const { width: w, height: h } = this.comp;
    try {
      gl.setPixelRatio(1);
      gl.setSize(W, H, false);
      gl.setClearColor(0, 0);
      gl.render(scene, cam);
      if (this.coverage(gl.domElement) < 0.002) gl.render(scene, cam); // one retry (e.g. first-use shader compile)
      if (this.coverage(gl.domElement) < 0.002) throw new Error('The render came out empty — please try again.');
      ctx.clearRect(0, 0, w, h);
      if (o.backdrop !== 'transparent') {
        const bd = BACKDROP_BY_ID.get(o.backdrop) ?? BACKDROP_BY_ID.get('cream')!;
        if (bd.kind === 'transparent' && o.format === 'image/jpeg') {
          ctx.fillStyle = '#f6f1e8';
          ctx.fillRect(0, 0, w, h);
        } else paintBackdrop(ctx, w, h, bd, 0, w / 1000);
      } else if (o.format === 'image/jpeg') {
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(0, 0, w, h);
      }
      ctx.drawImage(gl.domElement, 0, 0, w, h); // same task as render: drawing buffer still valid
    } finally {
      gl.setPixelRatio(prevDpr);
      gl.setSize(prevSize.x, prevSize.y, false);
      hidden.forEach((x) => (x.visible = true));
      gl.render(scene, camera); // restore the live view before the browser paints
    }
    o.overlay?.(ctx, w, h);
    return this.comp;
  }

  dispose() {
    this.api.invalidate();
  }
}

export async function renderStill(api: StageApi, o: StillOptions): Promise<Blob> {
  const sr = new StillRenderer(api, o.width, o.height);
  try {
    const c = sr.frame(o);
    const blob = await new Promise<Blob | null>((res) => c.toBlob(res, o.format, o.quality ?? 0.92));
    if (!blob) throw new Error('The browser could not encode the image.');
    return blob;
  } finally {
    sr.dispose();
  }
}

export function downloadBlob(blob: Blob, name: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 4000);
}

export const safeFileName = (s: string) => (s.replace(/[^\p{L}\p{N} _-]+/gu, '').trim().replace(/\s+/g, '-').slice(0, 60) || 'bouquet').toLowerCase();
