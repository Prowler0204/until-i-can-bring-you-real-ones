import { lazy, Suspense, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Stage, CAMERA_PRESETS, webglAvailable, type CameraPreset, type StageApi } from '../render3d/Stage';
import { useStudio } from '../bouquet/studioStore';
import { useSettings, qualityProfile, prefersReducedMotion, resolvedTheme } from '../app/settings';
import { SKY_LIGHTING } from '../app/constants';
import CatalogPanel, { type AnyDef } from '../studio/CatalogPanel';
import Inspector, { SelectedPanel, type InspectorTab } from '../studio/Inspector';
import { Icon, toast } from '../app/ui';
import { loadDraft, getBouquet } from '../persistence/db';
import { usePhotoTextures } from '../persistence/photos';
import { surpriseBouquet, TEMPLATES, buildFromTemplate } from '../bouquet/recipes';
import { sfx } from '../audio/sfx';
import { useRoute, navigate } from '../app/router';
import { cloneBouquet, stemFor } from '../bouquet/schema';
import IllustratedBouquet from '../render2d/IllustratedBouquet';

const PhotoDialog = lazy(() => import('../studio/PhotoDialog'));
const ShareDialog = lazy(() => import('../studio/ShareDialog'));

let draftChecked = false;

// Dev-only QA hook (stripped from production builds): lets the perf harness load test bouquets.
if (import.meta.env.DEV) {
  (window as unknown as { __qa: unknown }).__qa = {
    studio: useStudio,
    makeBouquet(n: number) {
      const mix = ['sunflower', 'rose', 'peony', 'oriental-lily', 'hydrangea', 'delphinium', 'ranunculus', 'tulip', 'lisianthus', 'eucalyptus', 'babys-breath', 'chamomile-daisy'];
      const d = buildFromTemplate(TEMPLATES[0], 1234);
      d.stems = [];
      for (let i = 0; i < n; i++) d.stems.push({ ...d.stems[0], ...stemFor(mix[i % mix.length]) });
      d.accessories = [
        { uid: 'qa1', typeId: 'cat', color: '#f6f2ec', slot: 'base' },
        { uid: 'qa2', typeId: 'pearls', color: '#f4efe6', slot: 'front' },
      ];
      d.name = `Perf ${n}`;
      return d;
    },
  };
}

export default function Studio() {
  const route = useRoute();
  const s = useStudio();
  const settings = useSettings();
  const q = qualityProfile(settings.quality);
  const reduced = prefersReducedMotion(settings.motion);
  const [tab, setTab] = useState<InspectorTab>('arrange');
  const [cam, setCam] = useState<CameraPreset>('three-quarter');
  const [camKey, setCamKey] = useState(0);
  const [sheet, setSheet] = useState<'flowers' | 'design' | null>(null);
  const [photo, setPhoto] = useState(false);
  const [share, setShare] = useState(false);
  const [renderMode, setRenderMode] = useState(settings.renderMode === '3d' && !webglAvailable() ? 'illustrated' : settings.renderMode);
  const stageRef = useRef<StageApi | null>(null);
  const photoIds = useMemo(() => s.doc.accessories.flatMap((a) => (a.photoId ? [a.photoId] : [])), [s.doc.accessories]);
  const photos = usePhotoTextures(photoIds);

  // open a bouquet / template / draft
  useEffect(() => {
    const open = route.params.get('open');
    const tpl = route.params.get('template');
    const copy = route.params.get('copy');
    if (open || copy) {
      getBouquet((open ?? copy)!).then((b) => {
        if (!b) return toast('That bouquet could not be found on this device.', 'error');
        s.load(copy ? cloneBouquet(b, { name: b.name + ' (copy)', meta: { ...b.meta, origin: 'made', archived: undefined } }) : b, !copy);
        if (copy) useStudio.getState().saveNow();
      });
      navigate('/studio', true);
    } else if (tpl) {
      const t = TEMPLATES.find((x) => x.id === tpl);
      if (t) s.load(buildFromTemplate(t, Math.floor(Math.random() * 1e9)));
      navigate('/studio', true);
    } else if (!draftChecked) {
      draftChecked = true;
      loadDraft().then((d) => {
        if (d && d.stems.length && !useStudio.getState().doc.stems.length) {
          s.load(d, false);
          toast('Your last bouquet was waiting for you.');
        }
      });
    }
  }, [route.params]); // eslint-disable-line react-hooks/exhaustive-deps

  // keyboard
  useEffect(() => {
    const k = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
      const mod = e.ctrlKey || e.metaKey;
      if (mod && e.key.toLowerCase() === 'z') {
        e.preventDefault();
        e.shiftKey ? useStudio.getState().redo() : useStudio.getState().undo();
      } else if (mod && e.key.toLowerCase() === 'y') {
        e.preventDefault();
        useStudio.getState().redo();
      } else if ((e.key === 'Delete' || e.key === 'Backspace') && useStudio.getState().selected) {
        useStudio.getState().removeStem(useStudio.getState().selected!);
      } else if (e.key === 'Escape') useStudio.getState().select(null);
      else if (mod && e.key.toLowerCase() === 'd' && useStudio.getState().selected) {
        e.preventDefault();
        useStudio.getState().duplicateStem(useStudio.getState().selected!);
      }
    };
    window.addEventListener('keydown', k);
    return () => window.removeEventListener('keydown', k);
  }, []);

  const pick = useCallback((d: AnyDef, color: string) => {
    useStudio.getState().addStem(d.id, color);
    useSettings.getState().pushRecent(d.id);
    sfx('place');
    const n = useStudio.getState().doc.stems.length;
    if (n === q.maxFlowersSoft) toast(`That's ${n} stems, a generous bouquet. It may start to feel slower on this device; the Light quality setting in Preferences can help.`);
  }, [q.maxFlowersSoft]);

  const onDrag = useCallback((id: string, pos: [number, number, number]) => useStudio.getState().updateStem(id, { pos }, false), []);
  const onDragStart = useCallback(() => useStudio.getState().checkpoint(), []);
  const onSelect = useCallback((id: string | null) => {
    useStudio.getState().select(id);
    if (id) setSheet((cur) => (cur ? 'design' : cur));
  }, []);

  const empty = s.doc.stems.length === 0;
  const saveLabel = s.saveError ? 'Not saved' : s.linked ? (s.lastSaved ? 'Saved' : 'Saving…') : 'Draft kept on this device';

  return (
    <div className={'studio' + (sheet ? ' sheet-open' : '')}>
      <aside className={'studio-catalog' + (sheet === 'flowers' ? ' is-open' : '')} aria-label="Flower library">
        <div className="panel-title">
          <h2 className="serif">Flowers</h2>
          <button className="btn icon small ghost sheet-close" aria-label="Close" onClick={() => setSheet(null)}>
            <Icon.close />
          </button>
        </div>
        <CatalogPanel compact onPick={pick} />
      </aside>

      <main className="studio-stage">
        <div className="stage-top">
          <input className="bouquet-name serif" value={s.doc.name} maxLength={80} aria-label="Bouquet name" onChange={(e) => s.edit((d) => void (d.name = e.target.value), { history: false })} onBlur={() => s.checkpoint()} />
          <span className={'save-state' + (s.saveError ? ' err' : '')} title={s.saveError ?? ''}>
            {saveLabel}
          </span>
          <div className="stage-top-actions">
            <button
              className="btn small"
              onClick={async () => {
                try {
                  await s.saveNow();
                  toast('Saved to your bouquets.');
                  sfx('chime');
                } catch (e) {
                  toast((e as Error).message, 'error');
                }
              }}
            >
              {s.linked ? 'Saved ✓' : 'Keep this bouquet'}
            </button>
            <button className="btn small" onClick={() => setPhoto(true)} disabled={empty || renderMode !== '3d'} title={renderMode !== '3d' ? 'Photographs use the 3D view' : ''}>
              <Icon.camera /> Photograph
            </button>
            <button className="btn small gold" onClick={() => setShare(true)} disabled={empty}>
              <Icon.gift /> Send
            </button>
          </div>
        </div>

        <div className="stage-wrap">
          {renderMode === '3d' ? (
            <Stage
              ref={stageRef}
              doc={s.doc}
              detail={q.detail}
              shadows={q.shadows}
              shadowMap={q.shadowMap}
              dpr={q.dpr}
              sway={q.sway && s.doc.stems.length <= 45 /* large bouquets render on demand to stay smooth */}
              glass={q.glass}
              interactive
              selected={s.selected}
              onSelect={onSelect}
              manual={s.mode === 'manual'}
              onDrag={onDrag}
              onDragStart={onDragStart}
              lighting={s.doc.scene.backdrop === 'transparent' ? SKY_LIGHTING[resolvedTheme(settings.theme)] : undefined}
              camera={cam}
              cameraKey={camKey}
              arrival={s.arrival}
              photos={photos}
              reducedMotion={reduced}
              onContextLost={() => toast('The 3D view was interrupted by the graphics driver. You can wake it again, or use the illustrated view.', 'error')}
              ariaLabel={`Bouquet "${s.doc.name}" with ${s.doc.stems.length} stems. Use the panels to change it.`}
            />
          ) : (
            <IllustratedBouquet doc={s.doc} style={settings.illustration} selected={s.selected} onSelect={onSelect} />
          )}
          {empty && (
            <div className="stage-empty">
              <h2 className="display">An empty wrap</h2>
              <p>Pick flowers from the list to fill it, or start from a finished bouquet and change what you like.</p>
              <div className="row">
                <button className="btn gold" onClick={() => s.load(buildFromTemplate(TEMPLATES[0], Date.now() % 1e9))}>
                  Start with sunflowers
                </button>
                <button
                  className="btn ghost"
                  onClick={() => {
                    s.load(surpriseBouquet(Date.now() % 1e9));
                    sfx('paper');
                  }}
                >
                  Surprise me
                </button>
              </div>
            </div>
          )}
          {s.mode === 'manual' && !empty && <p className="stage-hint">{s.selected ? 'Drag the highlighted flower to move it. Drag elsewhere to turn the view.' : 'Tap a flower to select it.'}</p>}
        </div>

        <div className="stage-toolbar" role="toolbar" aria-label="Studio tools">
          <div className="tb-group">
            <button className="btn icon small" aria-label="Undo" title="Undo (Ctrl+Z)" disabled={!s.past.length} onClick={s.undo}>
              <Icon.undo />
            </button>
            <button className="btn icon small" aria-label="Redo" title="Redo (Ctrl+Shift+Z)" disabled={!s.future.length} onClick={s.redo}>
              <Icon.redo />
            </button>
          </div>
          <div className="tb-group seg" role="radiogroup" aria-label="Editing mode">
            <button className={'btn small' + (s.mode === 'assisted' ? ' is-on' : '')} role="radio" aria-checked={s.mode === 'assisted'} onClick={() => s.setMode('assisted')} title="The atelier places each flower for you">
              Assisted
            </button>
            <button className={'btn small' + (s.mode === 'manual' ? ' is-on' : '')} role="radio" aria-checked={s.mode === 'manual'} onClick={() => s.setMode('manual')} title="Select and drag individual flowers">
              Manual
            </button>
          </div>
          <div className="tb-group">
            <button
              className="btn small"
              disabled={empty}
              title="Re-balance every flower (manual positions are released)"
              onClick={() => {
                s.edit((d) => d.stems.forEach((st) => ((st.pos = null), (st.tilt = [0, 0]))));
                sfx('paper');
              }}
            >
              Smart arrange
            </button>
            <button className="btn small" disabled={empty} title="Same flowers, a new arrangement" onClick={() => s.edit((d) => void (d.seed = Math.floor(Math.random() * 1e9)))}>
              Randomize
            </button>
            <button
              className="btn small"
              title="A whole new bouquet"
              onClick={() => {
                s.checkpoint();
                let next = surpriseBouquet(Math.floor(Math.random() * 1e9));
                // never the same one twice in a row
                for (let i = 0; i < 6 && next.name === s.doc.name; i++) next = surpriseBouquet(Math.floor(Math.random() * 1e9));
                // a fresh, unsaved bouquet: reusing the current id would overwrite the one just kept
                s.load(next, false);
                sfx('paper');
              }}
            >
              Surprise me
            </button>
          </div>
          {renderMode === '3d' && (
            <div className="tb-group">
              <select className="select small-select" value={cam} aria-label="Camera" onChange={(e) => (setCam(e.target.value as CameraPreset), setCamKey((k) => k + 1))}>
                {Object.entries(CAMERA_PRESETS).map(([k, v]) => (
                  <option key={k} value={k}>
                    {v.label}
                  </option>
                ))}
              </select>
              <button className="btn small" onClick={() => setCamKey((k) => k + 1)} title="Reset the view">
                Reset view
              </button>
            </div>
          )}
          <div className="tb-group seg" role="radiogroup" aria-label="Rendering">
            <button className={'btn small' + (renderMode === '3d' ? ' is-on' : '')} role="radio" aria-checked={renderMode === '3d'} disabled={!webglAvailable()} onClick={() => (setRenderMode('3d'), settings.set({ renderMode: '3d' }))}>
              3D
            </button>
            <button className={'btn small' + (renderMode === 'illustrated' ? ' is-on' : '')} role="radio" aria-checked={renderMode === 'illustrated'} onClick={() => (setRenderMode('illustrated'), settings.set({ renderMode: 'illustrated' }))}>
              Illustrated
            </button>
          </div>
          {renderMode === 'illustrated' && (
            <select className="select small-select" value={settings.illustration} aria-label="Illustration style" onChange={(e) => settings.set({ illustration: e.target.value as never })}>
              <option value="watercolour">Watercolour</option>
              <option value="ink">Botanical ink</option>
              <option value="vintage">Vintage plate</option>
            </select>
          )}
        </div>
      </main>

      <aside className={'studio-inspector' + (sheet === 'design' ? ' is-open' : '')} aria-label="Design">
        <div className="panel-title mobile-only">
          <h2 className="serif">Design</h2>
          <button className="btn icon small ghost sheet-close" aria-label="Close" onClick={() => setSheet(null)}>
            <Icon.close />
          </button>
        </div>
        {s.selected ? <SelectedPanel id={s.selected} /> : <Inspector tab={tab} setTab={setTab} />}
      </aside>

      <div className="sheet-switch mobile-only" role="toolbar" aria-label="Panels">
        <button className={'btn small' + (sheet === 'flowers' ? ' is-on' : '')} onClick={() => setSheet(sheet === 'flowers' ? null : 'flowers')}>
          <Icon.plus /> Flowers
        </button>
        <button className={'btn small' + (sheet === 'design' ? ' is-on' : '')} onClick={() => setSheet(sheet === 'design' ? null : 'design')}>
          Design
        </button>
      </div>

      <Suspense fallback={null}>
        {photo && <PhotoDialog stage={stageRef} onClose={() => setPhoto(false)} />}
        {share && <ShareDialog doc={s.doc} onClose={() => setShare(false)} />}
      </Suspense>
    </div>
  );
}
