import type { Backdrop } from '../catalog/materials';
import { mulberry32 } from '../botany/rng';

/**
 * Presentation backdrops are painted in 2D so the on-screen stage and exported images share
 * exactly the same code. `t` (seconds) animates particles; pass 0 for a still frame.
 */
export function paintBackdrop(ctx: CanvasRenderingContext2D, w: number, h: number, bd: Backdrop, t: number, scale = 1) {
  ctx.clearRect(0, 0, w, h);
  if (bd.kind === 'transparent') return;
  const g = ctx.createLinearGradient(0, 0, 0, h);
  g.addColorStop(0, bd.top);
  g.addColorStop(1, bd.bottom);
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, w, h);
  const r = mulberry32(bd.id.length * 1013);
  const floorY = h * 0.74;
  const S = Math.max(w, h);

  switch (bd.kind) {
    case 'workbench':
    case 'table': {
      // a table surface receding into soft focus
      const tg = ctx.createLinearGradient(0, floorY, 0, h);
      tg.addColorStop(0, bd.floor + 'cc');
      tg.addColorStop(1, bd.floor);
      ctx.fillStyle = tg;
      ctx.fillRect(0, floorY, w, h - floorY);
      ctx.globalAlpha = 0.08;
      ctx.strokeStyle = '#3a2a1a';
      for (let i = 0; i < 26; i++) {
        const y = floorY + Math.pow(i / 26, 1.6) * (h - floorY);
        ctx.lineWidth = 0.6 * scale + (i / 26) * 1.4 * scale;
        ctx.beginPath();
        ctx.moveTo(0, y);
        ctx.bezierCurveTo(w * 0.3, y + 3 * scale, w * 0.7, y - 3 * scale, w, y + 2 * scale);
        ctx.stroke();
      }
      ctx.globalAlpha = 1;
      const v = ctx.createRadialGradient(w * 0.62, h * 0.2, 0, w * 0.62, h * 0.2, S * 0.7);
      v.addColorStop(0, 'rgba(255,248,232,0.45)');
      v.addColorStop(1, 'rgba(255,248,232,0)');
      ctx.fillStyle = v;
      ctx.fillRect(0, 0, w, h);
      break;
    }
    case 'window': {
      // light falling through a mullioned window
      ctx.save();
      ctx.globalAlpha = 0.22;
      ctx.fillStyle = '#fffaf0';
      const wx = w * 0.12,
        wy = h * 0.05,
        ww = w * 0.42,
        wh = h * 0.52;
      ctx.fillRect(wx, wy, ww, wh);
      ctx.globalAlpha = 0.35;
      ctx.fillStyle = bd.bottom;
      ctx.fillRect(wx + ww / 2 - 3 * scale, wy, 6 * scale, wh);
      ctx.fillRect(wx, wy + wh / 2 - 3 * scale, ww, 6 * scale);
      ctx.restore();
      const beam = ctx.createLinearGradient(w * 0.1, 0, w * 0.8, h);
      beam.addColorStop(0, 'rgba(255,236,190,0.35)');
      beam.addColorStop(1, 'rgba(255,236,190,0)');
      ctx.fillStyle = beam;
      ctx.beginPath();
      ctx.moveTo(w * 0.12, h * 0.05);
      ctx.lineTo(w * 0.54, h * 0.05);
      ctx.lineTo(w, h);
      ctx.lineTo(w * 0.35, h);
      ctx.fill();
      ctx.fillStyle = bd.floor + '88';
      ctx.fillRect(0, floorY, w, h - floorY);
      break;
    }
    case 'studio':
    case 'lavender':
    case 'sunset':
    case 'garden': {
      const v = ctx.createRadialGradient(w / 2, h * 0.45, 0, w / 2, h * 0.45, S * 0.65);
      v.addColorStop(0, 'rgba(255,255,255,0.35)');
      v.addColorStop(1, 'rgba(255,255,255,0)');
      ctx.fillStyle = v;
      ctx.fillRect(0, 0, w, h);
      if (bd.kind === 'sunset') {
        const sun = ctx.createRadialGradient(w * 0.72, h * 0.58, 0, w * 0.72, h * 0.58, S * 0.3);
        sun.addColorStop(0, 'rgba(255,226,170,0.85)');
        sun.addColorStop(0.3, 'rgba(255,196,140,0.4)');
        sun.addColorStop(1, 'rgba(255,196,140,0)');
        ctx.fillStyle = sun;
        ctx.fillRect(0, 0, w, h);
      }
      if (bd.kind === 'garden') {
        // out-of-focus foliage bokeh
        for (let i = 0; i < 40; i++) {
          const x = r() * w,
            y = r() * h * 0.8,
            R = (20 + r() * 70) * scale;
          const b = ctx.createRadialGradient(x, y, 0, x, y, R);
          b.addColorStop(0, `rgba(${80 + r() * 60},${120 + r() * 60},${60 + r() * 40},0.22)`);
          b.addColorStop(1, 'rgba(80,120,60,0)');
          ctx.fillStyle = b;
          ctx.fillRect(x - R, y - R, R * 2, R * 2);
        }
      }
      const fl = ctx.createLinearGradient(0, floorY, 0, h);
      fl.addColorStop(0, bd.floor + '00');
      fl.addColorStop(1, bd.floor + '99');
      ctx.fillStyle = fl;
      ctx.fillRect(0, floorY - h * 0.1, w, h);
      break;
    }
    case 'observatory':
    case 'sky': {
      // star field + a faint dome arc
      for (let i = 0; i < 420; i++) {
        const x = r() * w,
          y = r() * h * (bd.kind === 'sky' ? 1 : 0.78);
        const tw = 0.55 + 0.45 * Math.sin(t * (0.6 + r() * 1.2) + i);
        const R = (r() < 0.06 ? 1.6 : 0.7) * scale;
        ctx.globalAlpha = (0.3 + r() * 0.6) * tw;
        ctx.fillStyle = r() < 0.15 ? '#ffe7c0' : '#f4f2ff';
        ctx.beginPath();
        ctx.arc(x, y, R, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.globalAlpha = 1;
      const mw = ctx.createLinearGradient(w * 0.1, h * 0.1, w * 0.9, h * 0.5);
      mw.addColorStop(0, 'rgba(160,170,220,0)');
      mw.addColorStop(0.5, 'rgba(170,175,230,0.10)');
      mw.addColorStop(1, 'rgba(160,170,220,0)');
      ctx.fillStyle = mw;
      ctx.fillRect(0, 0, w, h);
      if (bd.kind === 'observatory') {
        ctx.strokeStyle = 'rgba(227,200,140,0.18)';
        ctx.lineWidth = 1 * scale;
        ctx.beginPath();
        ctx.arc(w / 2, h * 1.25, h * 0.95, Math.PI * 1.08, Math.PI * 1.92);
        ctx.stroke();
        ctx.beginPath();
        ctx.arc(w / 2, h * 1.25, h * 0.88, Math.PI * 1.1, Math.PI * 1.9);
        ctx.stroke();
        const fl = ctx.createLinearGradient(0, floorY, 0, h);
        fl.addColorStop(0, 'rgba(20,26,48,0)');
        fl.addColorStop(1, bd.floor);
        ctx.fillStyle = fl;
        ctx.fillRect(0, floorY - h * 0.08, w, h);
      }
      break;
    }
    case 'rain': {
      const v = ctx.createRadialGradient(w / 2, h * 0.4, 0, w / 2, h * 0.4, S * 0.7);
      v.addColorStop(0, 'rgba(230,236,240,0.35)');
      v.addColorStop(1, 'rgba(230,236,240,0)');
      ctx.fillStyle = v;
      ctx.fillRect(0, 0, w, h);
      // droplets on glass
      for (let i = 0; i < 160; i++) {
        const x = r() * w,
          y0 = r() * h,
          R = (1 + r() * 3) * scale;
        const y = (y0 + t * (8 + R * 12) * scale) % h;
        ctx.globalAlpha = 0.25 + r() * 0.3;
        ctx.fillStyle = '#eef4f8';
        ctx.beginPath();
        ctx.ellipse(x, y, R * 0.8, R, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.globalAlpha = 0.12;
        ctx.fillRect(x - 0.4 * scale, y - R * 8, 0.8 * scale, R * 7);
      }
      ctx.globalAlpha = 1;
      break;
    }
  }

  // ambient particles
  if (bd.particles === 'dust' || bd.particles === 'fireflies' || bd.particles === 'petals') {
    for (let i = 0; i < 36; i++) {
      const x = (r() * w + Math.sin(t * 0.2 + i) * 20 * scale) % w;
      const y = (r() * h - t * 6 * scale * (bd.particles === 'petals' ? -1.5 : 1) + h) % h;
      ctx.globalAlpha = bd.particles === 'fireflies' ? 0.35 + 0.35 * Math.sin(t * 2 + i) : 0.18;
      ctx.fillStyle = bd.particles === 'fireflies' ? '#fff3a8' : bd.particles === 'petals' ? '#f4d8e8' : '#fff8e8';
      ctx.beginPath();
      if (bd.particles === 'petals') ctx.ellipse(x, y, 3 * scale, 1.6 * scale, t + i, 0, Math.PI * 2);
      else ctx.arc(x, y, (bd.particles === 'fireflies' ? 1.8 : 1.1) * scale, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
  }
  // soft vignette
  const vg = ctx.createRadialGradient(w / 2, h / 2, S * 0.35, w / 2, h / 2, S * 0.8);
  vg.addColorStop(0, 'rgba(0,0,0,0)');
  vg.addColorStop(1, 'rgba(0,0,0,0.18)');
  ctx.fillStyle = vg;
  ctx.fillRect(0, 0, w, h);
}
