import { useEffect, useLayoutEffect, useRef } from 'react';
import { makeView, observerFromClock, type Observer, type View } from './astro';
import {
  STYLES,
  buildBackground,
  buildMilkyWay,
  drawLabel,
  drawLightStar,
  paintBackground,
  paintStars,
  prepareData,
  strokeFigure,
  type Built,
  type FigScreen,
  type SkyData,
  type SkyTheme,
} from './render';

/**
 * The sky behind every page: the real night sky for the visitor's clock, seen looking up toward
 * the south (north in the southern hemisphere) with the horizon along the bottom of the screen.
 * Stars from the XHIP catalogue, the 88 IAU figures, a procedural Milky Way. Figures near the
 * pointer brighten and name themselves. Static when reduced motion is preferred; paused when hidden.
 */
export type { SkyTheme };
export interface SkyProps {
  intensity: number;
  reduced: boolean;
  /** Which sky to paint; passed explicitly so the entrance can force the night sky. */
  theme?: SkyTheme;
  className?: string;
}

interface EngineProps {
  intensity: number;
  reduced: boolean;
  theme: SkyTheme;
}

let dataPromise: Promise<SkyData> | null = null;
function loadData(): Promise<SkyData> {
  return (dataPromise ??= import('./stardata').then((m) => prepareData(m)));
}

/** Dev-only overrides for QA: ?skyt=<ISO time>&skylat=<deg>&skylon=<deg>. */
function devOverrides(): { t?: number; lat?: number; lon?: number } {
  if (!import.meta.env.DEV) return {};
  const q = new URLSearchParams(window.location.search);
  const out: { t?: number; lat?: number; lon?: number } = {};
  const t = q.get('skyt');
  if (t) {
    const ms = Date.parse(t.replace(' ', '+'));
    if (!Number.isNaN(ms)) out.t = ms;
  }
  if (q.get('skylat')) out.lat = Number(q.get('skylat'));
  if (q.get('skylon')) out.lon = Number(q.get('skylon'));
  return out;
}

const smoothstep = (a: number, b: number, x: number) => {
  const t = Math.max(0, Math.min(1, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

function segDist(px: number, py: number, s: Float32Array): number {
  let best = Infinity;
  for (let i = 0; i < s.length; i += 5) {
    const ax = s[i],
      ay = s[i + 1],
      dx = s[i + 2] - ax,
      dy = s[i + 3] - ay;
    const L2 = dx * dx + dy * dy || 1;
    const t = Math.max(0, Math.min(1, ((px - ax) * dx + (py - ay) * dy) / L2));
    const d = Math.hypot(px - ax - t * dx, py - ay - t * dy);
    if (d < best) best = d;
  }
  return best;
}

function createSky(canvas: HTMLCanvasElement, initial: EngineProps) {
  const ctx = canvas.getContext('2d', { alpha: false });
  if (!ctx) return { update() {}, destroy() {} };
  let props = initial;
  const dev = devOverrides();
  const tz = (() => {
    try {
      return Intl.DateTimeFormat().resolvedOptions().timeZone;
    } catch {
      return undefined;
    }
  })();
  const now = () => dev.t ?? Date.now();
  const observer = (): Observer => {
    const o = observerFromClock(new Date(now()), tz);
    if (dev.lat !== undefined && Number.isFinite(dev.lat)) o.lat = dev.lat;
    if (dev.lon !== undefined && Number.isFinite(dev.lon)) o.lon = dev.lon;
    o.south = o.lat < 0;
    return o;
  };

  const bg = document.createElement('canvas');
  const st = document.createElement('canvas');
  const bgCtx = bg.getContext('2d')!;
  const stCtx = st.getContext('2d')!;
  let w = 0,
    h = 0,
    dpr = 1,
    left = 0,
    top = 0;
  let view: View | null = null;
  let data: SkyData | null = null;
  let built: Built | null = null;
  let hiVal = new Float32Array(0);
  let hiTarget = new Float32Array(0);
  const hiByName = new Map<string, number>();
  let px = -1e4,
    py = -1e4;
  let raf = 0,
    lastDraw = 0,
    needFull = true;
  let fadeIn = 0,
    fadeStart = 0;
  let xfade: { c: HTMLCanvasElement; t0: number } | null = null;
  let destroyed = false;
  let idle = 0,
    idleIsTimeout = false;
  let touchTimer = 0;

  const style = () => STYLES[props.theme];
  const twinkling = () => style().twinkle && !props.reduced && !!built && built.twinklers.length > 0 && props.intensity > 0;

  function measure(): boolean {
    const r = canvas.getBoundingClientRect();
    const nw = Math.max(1, Math.round(r.width || window.innerWidth));
    const nh = Math.max(1, Math.round(r.height || window.innerHeight));
    const nd = Math.min(2, window.devicePixelRatio || 1);
    left = r.left;
    top = r.top;
    if (nw === w && nh === h && nd === dpr) return false;
    w = nw;
    h = nh;
    dpr = nd;
    for (const c of [canvas, bg, st]) {
      c.width = Math.round(w * dpr);
      c.height = Math.round(h * dpr);
    }
    return true;
  }

  function rebuild() {
    if (destroyed) return;
    const t0 = performance.now();
    view = makeView(w, h, observer(), now());
    const s = style();
    const L = Math.max(w, h);
    const bgCell = Math.max(4, Math.round(L / 240));
    paintBackground(bgCtx, buildBackground(view, s, bgCell), bgCell, view, s, dpr);
    const mwCell = Math.max(3, Math.round(L / 380));
    const mw = data && s.mw !== 'none' ? buildMilkyWay(view, mwCell) : null;
    built = paintStars(stCtx, view, s, data, mw, mwCell, dpr, !props.reduced && s.twinkle);
    // carry highlight state across rebuilds by name
    hiVal = new Float32Array(built.figs.length);
    hiTarget = new Float32Array(built.figs.length);
    built.figs.forEach((f, i) => (hiVal[i] = hiByName.get(f.name) ?? 0));
    targets();
    if (props.reduced) hiVal.set(hiTarget);
    needFull = true;
    if (import.meta.env.DEV) (window as unknown as { __sky: unknown }).__sky = { buildMs: performance.now() - t0, view, figs: built.figs.length, twinklers: built.twinklers.length };
    kick();
  }

  function scheduleRebuild() {
    if (idle) return;
    const run = () => {
      idle = 0;
      rebuild();
    };
    idleIsTimeout = !('requestIdleCallback' in window);
    idle = idleIsTimeout ? window.setTimeout(run, 30) : window.requestIdleCallback(run, { timeout: 400 });
  }
  function cancelIdle() {
    if (!idle) return;
    if (idleIsTimeout) window.clearTimeout(idle);
    else window.cancelIdleCallback(idle);
    idle = 0;
  }

  function targets() {
    if (!built) return;
    const figs = built.figs;
    hiTarget.fill(0);
    if (px < -1e3) return;
    const near: [number, number][] = [];
    for (let i = 0; i < figs.length; i++) {
      const f = figs[i];
      if (px < f.x0 - 140 || px > f.x1 + 140 || py < f.y0 - 140 || py > f.y1 + 140) continue;
      const d = Math.min(segDist(px, py, f.seg), Math.hypot(px - f.cx, py - f.cy) * 0.9);
      if (d < 140) near.push([i, d]);
    }
    near.sort((a, b) => a[1] - b[1]);
    for (const [i, d] of near.slice(0, 2)) hiTarget[i] = 1 - smoothstep(22, 140, d);
  }

  function labelAt(f: FigScreen): [number, number] {
    if (f.lvis) return [f.lx, f.ly];
    return [Math.max(50, Math.min(w - 50, f.cx)), Math.max(24, Math.min(h - 18, f.cy))];
  }

  function drawTwinkler(c: CanvasRenderingContext2D, t: number, i: number) {
    const tw = built!.twinklers[i];
    const s = props.reduced ? 0 : 0.5 * Math.sin(t * 0.0019 + tw.p1) + 0.32 * Math.sin(t * 0.0043 + tw.p2) + 0.18 * Math.sin(t * 0.0107 + tw.p3);
    const f = 1 + tw.amp * s;
    drawLightStar(c, tw.x, tw.y, tw.r * (1 + 0.18 * (f - 1)), Math.min(1, tw.a * f), tw.c, tw.halo * (0.85 + 0.15 * f));
  }

  function compose(t: number) {
    const k = props.intensity * fadeIn;
    ctx!.setTransform(1, 0, 0, 1, 0, 0);
    ctx!.globalAlpha = 1;
    ctx!.globalCompositeOperation = 'source-over';
    ctx!.drawImage(bg, 0, 0);
    if (k > 0.001 && built) {
      ctx!.globalAlpha = k;
      ctx!.drawImage(st, 0, 0);
      ctx!.setTransform(dpr, 0, 0, dpr, 0, 0);
      for (let i = 0; i < built.twinklers.length; i++) drawTwinkler(ctx!, t, i);
      const s = style();
      ctx!.font = built.font;
      ctx!.textAlign = 'center';
      ctx!.textBaseline = 'middle';
      for (let i = 0; i < built.figs.length; i++) {
        const v = hiVal[i];
        if (v < 0.003) continue;
        const f = built.figs[i];
        strokeFigure(ctx!, f, s, (s.lineHiA - s.lineA) * v);
        const la = Math.pow(v, 1.4);
        const [lx, ly] = labelAt(f);
        drawLabel(ctx!, { ...f, lx, ly, lvis: true }, s, f.always ? (s.labelHiA - s.labelA) * la : s.labelHiA * la);
      }
      ctx!.globalAlpha = 1;
    }
    if (xfade) {
      const a = 1 - (t - xfade.t0) / 650;
      if (a <= 0) xfade = null;
      else {
        ctx!.setTransform(1, 0, 0, 1, 0, 0);
        ctx!.globalAlpha = a * a * (3 - 2 * a);
        ctx!.drawImage(xfade.c, 0, 0);
        ctx!.globalAlpha = 1;
      }
    }
  }

  /** Only the twinkling stars changed: restore their patches and redraw them. */
  function composeTwinkle(t: number) {
    const tws = built!.twinklers;
    const k = props.intensity * fadeIn;
    ctx!.setTransform(1, 0, 0, 1, 0, 0);
    for (const tw of tws) {
      const R = tw.r * (4 + tw.halo * 5) * 1.25 + 2;
      const x0 = Math.max(0, Math.floor((tw.x - R) * dpr)),
        y0 = Math.max(0, Math.floor((tw.y - R) * dpr));
      const x1 = Math.min(canvas.width, Math.ceil((tw.x + R) * dpr)),
        y1 = Math.min(canvas.height, Math.ceil((tw.y + R) * dpr));
      if (x1 <= x0 || y1 <= y0) continue;
      ctx!.globalAlpha = 1;
      ctx!.drawImage(bg, x0, y0, x1 - x0, y1 - y0, x0, y0, x1 - x0, y1 - y0);
      ctx!.globalAlpha = k;
      ctx!.drawImage(st, x0, y0, x1 - x0, y1 - y0, x0, y0, x1 - x0, y1 - y0);
    }
    ctx!.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx!.globalAlpha = k;
    for (let i = 0; i < tws.length; i++) drawTwinkler(ctx!, t, i);
    ctx!.globalAlpha = 1;
  }

  function frame(t: number) {
    raf = 0;
    if (destroyed || document.hidden) return;
    let animating = false;
    // highlights ease toward their targets (fast in, slow out)
    if (built) {
      const dt = Math.min(64, lastDraw ? t - lastDraw : 16);
      for (let i = 0; i < hiVal.length; i++) {
        const d = hiTarget[i] - hiVal[i];
        if (Math.abs(d) < 0.002) {
          if (hiVal[i] !== hiTarget[i]) needFull = true;
          hiVal[i] = hiTarget[i];
          continue;
        }
        hiVal[i] += d * (1 - Math.exp(-dt / (d > 0 ? 140 : 520)));
        animating = true;
      }
      built.figs.forEach((f, i) => hiByName.set(f.name, hiVal[i]));
    }
    if (fadeIn < 1 && built && data && built.figs.length) {
      if (!fadeStart) fadeStart = t;
      fadeIn = props.reduced ? 1 : Math.min(1, (t - fadeStart) / 1800);
      fadeIn = fadeIn * fadeIn * (3 - 2 * fadeIn);
      if (fadeIn < 1) animating = true;
      needFull = true;
    }
    if (xfade) animating = true;
    const anyHi = hiVal.some((v) => v > 0.003);
    const tw = twinkling();
    if (animating || needFull || anyHi) {
      if (animating || needFull || t - lastDraw > 33) {
        compose(t);
        lastDraw = t;
        needFull = false;
      }
    } else if (tw && t - lastDraw > 40) {
      composeTwinkle(t);
      lastDraw = t;
    }
    if (animating || tw) raf = requestAnimationFrame(frame);
    else lastDraw = 0;
  }

  function kick() {
    if (!raf && !destroyed && !document.hidden) raf = requestAnimationFrame(frame);
  }

  // ---- events ----
  const onMove = (e: PointerEvent) => {
    px = e.clientX - left;
    py = e.clientY - top;
    window.clearTimeout(touchTimer);
    targets();
    if (props.reduced) hiVal.set(hiTarget);
    needFull = true;
    kick();
  };
  const clearPointer = () => {
    px = py = -1e4;
    targets();
    if (props.reduced) hiVal.set(hiTarget);
    needFull = true;
    kick();
  };
  const onUp = (e: PointerEvent) => {
    if (e.pointerType === 'mouse') return;
    window.clearTimeout(touchTimer);
    touchTimer = window.setTimeout(clearPointer, 1400);
  };
  const onOut = (e: PointerEvent) => {
    if (!e.relatedTarget) clearPointer();
  };
  const onVis = () => {
    if (document.hidden) {
      cancelAnimationFrame(raf);
      raf = 0;
      return;
    }
    if (view && Math.floor(now() / 60000) !== view.minute) scheduleRebuild();
    needFull = true;
    kick();
  };
  let resizeTimer = 0;
  const ro = new ResizeObserver(() => {
    window.clearTimeout(resizeTimer);
    resizeTimer = window.setTimeout(() => {
      if (measure()) rebuild();
    }, 120);
  });
  const minuteTimer = window.setInterval(() => {
    if (!document.hidden) scheduleRebuild();
  }, 60000);

  // ---- start: gradient now, stars when the catalogue chunk arrives ----
  measure();
  rebuild();
  compose(performance.now());
  ro.observe(canvas);
  window.addEventListener('pointermove', onMove, { passive: true });
  window.addEventListener('pointerdown', onMove, { passive: true });
  window.addEventListener('pointerup', onUp, { passive: true });
  window.addEventListener('pointercancel', onUp, { passive: true });
  document.addEventListener('pointerout', onOut, { passive: true });
  document.addEventListener('visibilitychange', onVis);
  loadData().then((d) => {
    if (destroyed) return;
    data = d;
    fadeStart = 0;
    fadeIn = props.reduced ? 1 : 0;
    scheduleRebuild();
  });
  const font = built ? (built as Built).font : '';
  document.fonts?.load(font || "italic 13px 'IM Fell English'").then(() => {
    if (!destroyed && data) scheduleRebuild();
  });

  return {
    update(next: EngineProps) {
      const prev = props;
      props = next;
      if (next.theme !== prev.theme) {
        if (!next.reduced && fadeIn > 0) {
          const snap = document.createElement('canvas');
          snap.width = canvas.width;
          snap.height = canvas.height;
          snap.getContext('2d')!.drawImage(canvas, 0, 0);
          xfade = { c: snap, t0: performance.now() };
        }
        cancelIdle();
        rebuild();
      } else if (next.reduced !== prev.reduced) {
        if (next.reduced) fadeIn = data ? 1 : 0;
        rebuild();
      } else if (next.intensity !== prev.intensity) {
        needFull = true;
        kick();
      }
    },
    destroy() {
      destroyed = true;
      cancelAnimationFrame(raf);
      cancelIdle();
      ro.disconnect();
      window.clearInterval(minuteTimer);
      window.clearTimeout(resizeTimer);
      window.clearTimeout(touchTimer);
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerdown', onMove);
      window.removeEventListener('pointerup', onUp);
      window.removeEventListener('pointercancel', onUp);
      document.removeEventListener('pointerout', onOut);
      document.removeEventListener('visibilitychange', onVis);
      // release backing stores promptly
      bg.width = bg.height = st.width = st.height = 0;
    },
  };
}

export default function SkyCanvas({ intensity, reduced, theme = 'midnight', className }: SkyProps) {
  const ref = useRef<HTMLCanvasElement>(null);
  const engine = useRef<ReturnType<typeof createSky> | null>(null);
  const latest = useRef<EngineProps>({ intensity, reduced, theme });
  latest.current = { intensity, reduced, theme };

  // layout effect so the gradient is painted before the first frame shows
  useLayoutEffect(() => {
    const e = createSky(ref.current!, latest.current);
    engine.current = e;
    return () => {
      e.destroy();
      engine.current = null;
    };
  }, []);

  useEffect(() => {
    engine.current?.update({ intensity, reduced, theme });
  }, [intensity, reduced, theme]);

  return (
    <canvas
      ref={ref}
      className={'sky-canvas' + (className ? ' ' + className : '')}
      style={{ width: '100%', height: '100%' }}
      aria-hidden="true"
    />
  );
}
