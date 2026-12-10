import { useEffect, useRef } from 'react';
import { CONSTELLATIONS, projectConstellation } from './constellations';
import { mulberry32 } from '../botany/rng';

/**
 * Quiet celestial layer behind the interface: a sparse star field and three real asterisms whose
 * lines warm up as the cursor passes. Static when reduced motion is preferred; paused when hidden.
 */
export default function SkyCanvas({ intensity, reduced }: { intensity: number; reduced: boolean }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const c = ref.current!;
    const ctx = c.getContext('2d')!;
    const r = mulberry32(7);
    const stars = Array.from({ length: 160 }, () => ({ x: r(), y: r(), m: r(), tw: r() * 6 }));
    const chosen = [CONSTELLATIONS[0], CONSTELLATIONS[1], CONSTELLATIONS[3]].map((k, i) => ({
      k,
      pts: projectConstellation(k),
      ox: [0.74, 0.07, 0.83][i],
      oy: [0.12, 0.58, 0.62][i],
      s: [0.17, 0.12, 0.08][i],
    }));
    let mx = -1,
      my = -1,
      raf = 0,
      w = 0,
      h = 0,
      dpr = 1;
    const resize = () => {
      dpr = Math.min(2, window.devicePixelRatio || 1);
      w = window.innerWidth;
      h = window.innerHeight;
      c.width = w * dpr;
      c.height = h * dpr;
    };
    const style = getComputedStyle(document.documentElement);
    const draw = (t: number) => {
      const star = style.getPropertyValue('--star').trim() || '#f4ead0';
      const line = style.getPropertyValue('--constellation').trim() || 'rgba(227,200,140,.3)';
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, w, h);
      ctx.globalAlpha = intensity;
      for (const s of stars) {
        const a = reduced ? 0.6 : 0.45 + 0.4 * Math.sin(t * 0.0006 + s.tw);
        ctx.globalAlpha = intensity * a * (0.25 + s.m * 0.6);
        ctx.fillStyle = star;
        ctx.beginPath();
        ctx.arc(s.x * w, s.y * h, s.m > 0.93 ? 1.3 : 0.7, 0, Math.PI * 2);
        ctx.fill();
      }
      const S = Math.min(w, h);
      for (const ch of chosen) {
        const P = ch.pts.map((p) => ({ x: ch.ox * w + p.x * ch.s * S * 1.6, y: ch.oy * h + p.y * ch.s * S * 1.6, mag: p.mag }));
        const cx = P.reduce((a, p) => a + p.x, 0) / P.length,
          cy = P.reduce((a, p) => a + p.y, 0) / P.length;
        const near = mx < 0 ? 0 : Math.max(0, 1 - Math.hypot(mx - cx, my - cy) / (S * 0.35));
        ctx.strokeStyle = line;
        ctx.lineWidth = 0.8;
        ctx.globalAlpha = intensity * (0.35 + near * 0.65);
        ctx.beginPath();
        for (const [a, b] of ch.k.lines) {
          ctx.moveTo(P[a].x, P[a].y);
          ctx.lineTo(P[b].x, P[b].y);
        }
        ctx.stroke();
        for (const p of P) {
          ctx.globalAlpha = intensity * (0.6 + near * 0.4);
          ctx.fillStyle = star;
          ctx.beginPath();
          ctx.arc(p.x, p.y, Math.max(0.9, 2.6 - p.mag * 0.45), 0, Math.PI * 2);
          ctx.fill();
        }
      }
      ctx.globalAlpha = 1;
    };
    const loop = (t: number) => {
      draw(t);
      raf = requestAnimationFrame(loop);
    };
    const onMove = (e: PointerEvent) => {
      mx = e.clientX;
      my = e.clientY;
      if (reduced) draw(0);
    };
    resize();
    window.addEventListener('resize', resize);
    window.addEventListener('pointermove', onMove, { passive: true });
    const vis = () => {
      cancelAnimationFrame(raf);
      if (!document.hidden && !reduced) raf = requestAnimationFrame(loop);
      else draw(0);
    };
    document.addEventListener('visibilitychange', vis);
    vis();
    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener('resize', resize);
      window.removeEventListener('pointermove', onMove);
      document.removeEventListener('visibilitychange', vis);
    };
  }, [intensity, reduced]);
  return <canvas ref={ref} className="sky-canvas" aria-hidden="true" />;
}
