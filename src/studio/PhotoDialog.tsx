import { useRef, useState } from 'react';
import { Modal, toast } from '../app/ui';
import type { StageApi } from '../render3d/Stage';
import { renderStill, downloadBlob, safeFileName, StillRenderer } from '../render3d/exporter';
import { useStudio } from '../bouquet/studioStore';
import { BACKDROPS } from '../catalog/materials';
import { drawCard } from '../render2d/card';
import { putRender } from '../persistence/db';
import { uid } from '../bouquet/schema';
import { sfx } from '../audio/sfx';

/** The live view may still be mounting (or recovering) — wait briefly instead of silently doing nothing. */
async function waitForStage(ref: React.RefObject<StageApi | null>, ms = 4000) {
  const t0 = performance.now();
  while (!ref.current && performance.now() - t0 < ms) await new Promise((r) => setTimeout(r, 100));
  return ref.current;
}

const ASPECTS = [
  { id: 'square', label: 'Square', w: 1, h: 1 },
  { id: 'portrait', label: 'Portrait 4:5', w: 4, h: 5 },
  { id: 'wallpaper', label: 'Phone wallpaper', w: 9, h: 19.5 },
  { id: 'landscape', label: 'Landscape 16:9', w: 16, h: 9 },
  { id: 'card', label: 'Printable card (5×7 in)', w: 5, h: 7 },
] as const;
const SIZES = [
  { id: 1080, label: 'Standard (1080 px)' },
  { id: 2160, label: 'High (2160 px)' },
  { id: 3240, label: 'Print (3240 px)' },
];

type Kind = 'png' | 'jpeg' | 'gif' | 'webm';

export default function PhotoDialog({ stage, onClose }: { stage: React.RefObject<StageApi | null>; onClose: () => void }) {
  const doc = useStudio((s) => s.doc);
  const [aspect, setAspect] = useState<(typeof ASPECTS)[number]['id']>('portrait');
  const [size, setSize] = useState(2160);
  // a bouquet standing in the open sky is photographed against the star-filled sky by default
  const [backdrop, setBackdrop] = useState(doc.scene.backdrop === 'transparent' ? 'starry' : doc.scene.backdrop);
  const [kind, setKind] = useState<Kind>('png');
  const [withCard, setWithCard] = useState(doc.card.show && !!doc.card.text);
  const [withTitle, setWithTitle] = useState(false);
  const [busy, setBusy] = useState<string | null>(null);
  const [preview, setPreview] = useState<string | null>(null);
  const cancel = useRef(false);

  const dims = () => {
    const a = ASPECTS.find((x) => x.id === aspect)!;
    const long = kind === 'gif' ? 640 : kind === 'webm' ? 1080 : size;
    const k = long / Math.max(a.w, a.h);
    return { width: Math.round(a.w * k), height: Math.round(a.h * k) };
  };
  const overlay = (ctx: CanvasRenderingContext2D, w: number, h: number) => {
    if (withCard && doc.card.text) {
      const cw = Math.min(w, h) * 0.34;
      drawCard(ctx, doc.card, w - cw - w * 0.05, h - cw * 1.25 - h * 0.04, cw, cw * 1.2);
    }
    if (withTitle) {
      ctx.fillStyle = backdrop === 'observatory' || backdrop === 'starry' ? 'rgba(244,234,208,0.9)' : 'rgba(40,36,28,0.85)';
      ctx.font = `${Math.round(Math.min(w, h) * 0.05)}px 'IM Fell English', serif`;
      ctx.textAlign = 'center';
      ctx.fillText(doc.name, w / 2, h * 0.09);
      ctx.textAlign = 'left';
    }
  };

  async function still() {
    const api = await waitForStage(stage);
    if (!api) return toast('The 3D view is not ready. Close this and try again.', 'error');
    setBusy('Developing your photograph…');
    try {
      const { width, height } = dims();
      const blob = await renderStill(api, { width, height, backdrop: kind === 'png' ? backdrop : backdrop === 'transparent' ? 'cream' : backdrop, format: kind === 'jpeg' ? 'image/jpeg' : 'image/png', overlay });
      setPreview(URL.createObjectURL(blob));
      downloadBlob(blob, `${safeFileName(doc.name)}-${aspect}.${kind === 'jpeg' ? 'jpg' : 'png'}`);
      sfx('chime');
      try {
        await putRender({ id: uid(), bouquetId: doc.id, blob, createdAt: Date.now(), label: `${ASPECTS.find((a) => a.id === aspect)!.label}` });
      } catch {
        /* keep the download even if saving the copy fails */
      }
    } catch (e) {
      toast((e as Error).message, 'error');
    } finally {
      setBusy(null);
    }
  }

  async function animated() {
    const api = await waitForStage(stage);
    if (!api) return toast('The 3D view is not ready. Close this and try again.', 'error');
    cancel.current = false;
    const { width, height } = dims();
    const frames = kind === 'gif' ? 48 : 150;
    const sr = new StillRenderer(api, width, height, kind !== 'gif');
    const bd = backdrop === 'transparent' ? 'cream' : backdrop;
    try {
      if (kind === 'gif') {
        const { GIFEncoder, quantize, applyPalette } = await import('gifenc');
        const gif = GIFEncoder();
        for (let i = 0; i < frames; i++) {
          if (cancel.current) throw new Error('cancelled');
          setBusy(`Turning the bouquet… ${Math.round((i / frames) * 100)}%`);
          const c = sr.frame({ width, height, backdrop: bd, format: 'image/png', orbit: (i / frames) * Math.PI * 2, overlay });
          const data = c.getContext('2d')!.getImageData(0, 0, width, height).data;
          const palette = quantize(data, 256);
          gif.writeFrame(applyPalette(data, palette), width, height, { palette, delay: 70 });
          await new Promise((r) => setTimeout(r, 0)); // keep the page responsive
        }
        gif.finish();
        const blob = new Blob([gif.bytes() as BlobPart], { type: 'image/gif' });
        downloadBlob(blob, `${safeFileName(doc.name)}.gif`);
        setPreview(URL.createObjectURL(blob));
      } else {
        if (typeof MediaRecorder === 'undefined') throw new Error('This browser cannot record video. Try the GIF instead.');
        const canvas = sr.frame({ width, height, backdrop: bd, format: 'image/png', orbit: 0, overlay });
        const mime = ['video/webm;codecs=vp9', 'video/webm;codecs=vp8', 'video/webm', 'video/mp4'].find((m) => MediaRecorder.isTypeSupported(m));
        if (!mime) throw new Error('This browser cannot record video. Try the GIF instead.');
        const stream = canvas.captureStream(30);
        const rec = new MediaRecorder(stream, { mimeType: mime, videoBitsPerSecond: 8_000_000 });
        const chunks: Blob[] = [];
        rec.ondataavailable = (e) => e.data.size && chunks.push(e.data);
        const done = new Promise<void>((r) => (rec.onstop = () => r()));
        rec.start();
        for (let i = 0; i < frames; i++) {
          if (cancel.current) break;
          setBusy(`Filming… ${Math.round((i / frames) * 100)}%`);
          sr.frame({ width, height, backdrop: bd, format: 'image/png', orbit: (i / frames) * Math.PI * 2, overlay });
          await new Promise((r) => setTimeout(r, 33));
        }
        rec.stop();
        await done;
        if (cancel.current) throw new Error('cancelled');
        const blob = new Blob(chunks, { type: mime.split(';')[0] });
        downloadBlob(blob, `${safeFileName(doc.name)}.${mime.includes('mp4') ? 'mp4' : 'webm'}`);
      }
      sfx('chime');
    } catch (e) {
      if ((e as Error).message !== 'cancelled') toast((e as Error).message, 'error');
      else toast('Stopped.');
    } finally {
      sr.dispose();
      setBusy(null);
    }
  }

  const d = dims();
  return (
    <Modal
      title="Photograph"
      wide
      onClose={() => !busy && onClose()}
      actions={
        busy ? (
          <>
            <span className="progress-text">{busy}</span>
            {(kind === 'gif' || kind === 'webm') && (
              <button className="btn" onClick={() => (cancel.current = true)}>
                Cancel
              </button>
            )}
          </>
        ) : (
          <>
            <button className="btn ghost" onClick={onClose}>
              Close
            </button>
            <button className="btn primary" onClick={() => (kind === 'png' || kind === 'jpeg' ? still() : animated())}>
              {kind === 'gif' ? 'Make a turntable GIF' : kind === 'webm' ? 'Film a turntable' : 'Take the photograph'}
            </button>
          </>
        )
      }
    >
      <p className="hint">The photograph is rendered fresh at full resolution, without any of the editor around it. Frame the view in the studio first.</p>
      <div className="photo-grid">
        <div>
          <h3 className="eyebrow">Format</h3>
          <div className="chip-row wrap">
            {(
              [
                ['png', 'PNG'],
                ['jpeg', 'JPEG'],
                ['gif', 'Animated GIF'],
                ['webm', 'Short video'],
              ] as const
            ).map(([k, l]) => (
              <button key={k} className="chip" aria-pressed={kind === k} onClick={() => setKind(k)}>
                {l}
              </button>
            ))}
          </div>
          <h3 className="eyebrow">Shape</h3>
          <div className="chip-row wrap">
            {ASPECTS.map((a) => (
              <button key={a.id} className="chip" aria-pressed={aspect === a.id} onClick={() => setAspect(a.id)}>
                {a.label}
              </button>
            ))}
          </div>
          {(kind === 'png' || kind === 'jpeg') && (
            <>
              <h3 className="eyebrow">Resolution</h3>
              <div className="chip-row wrap">
                {SIZES.map((s) => (
                  <button key={s.id} className="chip" aria-pressed={size === s.id} onClick={() => setSize(s.id)}>
                    {s.label}
                  </button>
                ))}
              </div>
            </>
          )}
          <p className="hint">
            {d.width} × {d.height} px{kind === 'gif' ? ' · 48 frames' : kind === 'webm' ? ' · about 5 seconds' : ''}
          </p>
        </div>
        <div>
          <h3 className="eyebrow">Background</h3>
          <div className="chip-row wrap">
            {BACKDROPS.filter((b) => kind === 'png' || b.kind !== 'transparent').map((b) => (
              <button key={b.id} className="chip" aria-pressed={backdrop === b.id} onClick={() => setBackdrop(b.id)}>
                {b.name}
              </button>
            ))}
          </div>
          <label className="toggle">
            <input type="checkbox" checked={withCard} disabled={!doc.card.text} onChange={(e) => setWithCard(e.target.checked)} /> Include the card {doc.card.text ? '' : '(write one in the Card tab)'}
          </label>
          <label className="toggle">
            <input type="checkbox" checked={withTitle} onChange={(e) => setWithTitle(e.target.checked)} /> Add the bouquet's name
          </label>
          {preview && <img className="photo-preview" src={preview} alt="Your latest photograph" />}
        </div>
      </div>
    </Modal>
  );
}
