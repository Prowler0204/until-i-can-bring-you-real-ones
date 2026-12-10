import type { Card } from '../bouquet/schema';
import { STATIONERY_BY_ID, SEAL_BY_ID } from '../catalog/materials';

export const CARD_FONTS: Record<Card['font'], string> = {
  script: "'Mrs Saint Delafield', cursive",
  serif: "'IM Fell English', Georgia, serif",
  hand: "'IM Fell English', Georgia, serif",
  sans: "'Source Sans 3 Variable', system-ui, sans-serif",
};

function wrapLines(ctx: CanvasRenderingContext2D, text: string, maxW: number) {
  const out: string[] = [];
  for (const para of text.split('\n')) {
    let line = '';
    for (const w of para.split(/\s+/)) {
      const t = line ? line + ' ' + w : w;
      if (ctx.measureText(t).width > maxW && line) {
        out.push(line);
        line = w;
      } else line = t;
    }
    out.push(line);
  }
  return out;
}

export function drawSeal(ctx: CanvasRenderingContext2D, x: number, y: number, r: number, sealId: string) {
  const seal = SEAL_BY_ID.get(sealId);
  if (!seal || seal.id === 'none') return;
  ctx.save();
  const g = ctx.createRadialGradient(x - r * 0.3, y - r * 0.3, r * 0.1, x, y, r);
  g.addColorStop(0, seal.color + 'ff');
  g.addColorStop(1, seal.color);
  ctx.fillStyle = g;
  ctx.beginPath();
  for (let i = 0; i <= 24; i++) {
    const a = (i / 24) * Math.PI * 2;
    const rr = r * (1 + Math.sin(i * 2.7) * 0.06);
    ctx.lineTo(x + Math.cos(a) * rr, y + Math.sin(a) * rr);
  }
  ctx.fill();
  ctx.strokeStyle = 'rgba(255,255,255,0.28)';
  ctx.fillStyle = 'rgba(255,255,255,0.22)';
  ctx.lineWidth = r * 0.06;
  ctx.beginPath();
  ctx.arc(x, y, r * 0.72, 0, Math.PI * 2);
  ctx.stroke();
  if (seal.id === 'sunflower')
    for (let k = 0; k < 12; k++) {
      const a = (k / 12) * Math.PI * 2;
      ctx.beginPath();
      ctx.ellipse(x + Math.cos(a) * r * 0.38, y + Math.sin(a) * r * 0.38, r * 0.2, r * 0.07, a, 0, Math.PI * 2);
      ctx.fill();
    }
  if (seal.id === 'star' || seal.id === 'sunflower') {
    ctx.beginPath();
    for (let i = 0; i < 10; i++) {
      const a = (i / 10) * Math.PI * 2 - Math.PI / 2;
      const rr = seal.id === 'star' ? (i % 2 ? r * 0.2 : r * 0.48) : r * 0.16;
      ctx.lineTo(x + Math.cos(a) * rr, y + Math.sin(a) * rr);
    }
    ctx.fill();
  }
  if (seal.id === 'moon') {
    ctx.beginPath();
    ctx.arc(x, y, r * 0.42, Math.PI * 0.3, Math.PI * 1.7);
    ctx.arc(x + r * 0.18, y, r * 0.34, Math.PI * 1.6, Math.PI * 0.4, true);
    ctx.fill();
  }
  if (seal.id === 'heart') {
    const s = r * 0.42;
    ctx.beginPath();
    ctx.moveTo(x, y + s * 0.8);
    ctx.bezierCurveTo(x + s * 1.2, y, x + s * 0.6, y - s, x, y - s * 0.35);
    ctx.bezierCurveTo(x - s * 0.6, y - s, x - s * 1.2, y, x, y + s * 0.8);
    ctx.fill();
  }
  ctx.restore();
}

/** Draws a stationery card with message, used in photographs and printable greeting cards. */
export function drawCard(ctx: CanvasRenderingContext2D, card: Card, x: number, y: number, w: number, h: number, rot = -0.04) {
  const st = STATIONERY_BY_ID.get(card.stationery) ?? STATIONERY_BY_ID.get('cotton')!;
  ctx.save();
  ctx.translate(x + w / 2, y + h / 2);
  ctx.rotate(rot);
  ctx.translate(-w / 2, -h / 2);
  ctx.shadowColor = 'rgba(30,24,10,0.22)';
  ctx.shadowBlur = w * 0.06;
  ctx.shadowOffsetY = w * 0.02;
  ctx.fillStyle = st.paper;
  if (st.border === 'deckle') {
    ctx.beginPath();
    for (let i = 0; i <= 60; i++) ctx.lineTo((i / 60) * w, Math.sin(i * 3.1) * w * 0.004);
    for (let i = 0; i <= 60; i++) ctx.lineTo(w + Math.sin(i * 2.3) * w * 0.004, (i / 60) * h);
    for (let i = 60; i >= 0; i--) ctx.lineTo((i / 60) * w, h + Math.sin(i * 1.7) * w * 0.004);
    for (let i = 60; i >= 0; i--) ctx.lineTo(Math.sin(i * 2.9) * w * 0.004, (i / 60) * h);
    ctx.fill();
  } else ctx.fillRect(0, 0, w, h);
  ctx.shadowColor = 'transparent';
  const pad = w * 0.09;
  if (st.border === 'gold' || st.border === 'stars') {
    ctx.strokeStyle = st.border === 'gold' ? '#c8a050' : 'rgba(232,213,160,0.6)';
    ctx.lineWidth = w * 0.006;
    ctx.strokeRect(pad * 0.45, pad * 0.45, w - pad * 0.9, h - pad * 0.9);
  }
  if (st.border === 'stars') {
    ctx.fillStyle = 'rgba(232,213,160,0.7)';
    for (let i = 0; i < 40; i++) {
      const sx = ((i * 97) % 100) / 100,
        sy = ((i * 61) % 100) / 100;
      ctx.beginPath();
      ctx.arc(sx * w, sy * h, w * 0.003 * (1 + (i % 3)), 0, Math.PI * 2);
      ctx.fill();
    }
  }
  if (st.border === 'botanical') {
    ctx.strokeStyle = 'rgba(47,74,53,0.45)';
    ctx.lineWidth = w * 0.004;
    for (const [cx, cy, a] of [
      [pad, pad, 0],
      [w - pad, h - pad, Math.PI],
    ] as const) {
      ctx.save();
      ctx.translate(cx, cy);
      ctx.rotate(a);
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.quadraticCurveTo(w * 0.15, w * 0.02, w * 0.28, w * 0.1);
      ctx.stroke();
      for (let k = 1; k < 6; k++) {
        const px = (k / 6) * w * 0.26;
        ctx.beginPath();
        ctx.ellipse(px, px * 0.25 - w * 0.02, w * 0.025, w * 0.01, -0.5, 0, Math.PI * 2);
        ctx.stroke();
      }
      ctx.restore();
    }
  }
  const fs = card.font === 'script' ? w * 0.085 : w * 0.06;
  ctx.font = `${card.font === 'hand' ? 'italic ' : ''}${fs}px ${CARD_FONTS[card.font]}`;
  ctx.fillStyle = card.ink;
  ctx.textBaseline = 'top';
  const lines = wrapLines(ctx, card.text || ' ', w - pad * 2);
  const lh = fs * (card.font === 'script' ? 1.05 : 1.35);
  const maxLines = Math.floor((h - pad * 2.4) / lh);
  lines.slice(0, maxLines).forEach((l, i) => ctx.fillText(l, pad, pad * 1.1 + i * lh));
  drawSeal(ctx, w - pad * 1.1, h - pad * 1.1, w * 0.07, card.seal);
  ctx.restore();
}
