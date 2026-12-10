import { useMemo, useState } from 'react';
import { useStudio } from '../bouquet/studioStore';
import { ARRANGEMENTS } from '../bouquet/styles';
import { WRAPS, RIBBONS, CONTAINERS, ACCESSORIES, BACKDROPS, STATIONERY, SEALS, INKS, CONTAINER_BY_ID } from '../catalog/materials';
import { LIGHTING } from '../render3d/lighting';
import { FLOWER_BY_ID } from '../catalog/flowers';
import { GREENERY_BY_ID } from '../catalog/greenery';
import { MOODS, TEMPLATES, buildFromTemplate, moodBouquet, suggestCompanions } from '../bouquet/recipes';
import { newBouquet, uid, type Accessory, type BouquetDoc, type WrapLayer, type Vec3 } from '../bouquet/schema';
import { layoutBouquet } from '../bouquet/arrange';
import { importPhoto } from '../persistence/photos';
import { toast, Icon } from '../app/ui';
import { sfx } from '../audio/sfx';

export type InspectorTab = 'arrange' | 'wrap' | 'ribbon' | 'vessel' | 'extras' | 'card' | 'scene';
const TABS: { id: InspectorTab; label: string }[] = [
  { id: 'arrange', label: 'Arrange' },
  { id: 'wrap', label: 'Wrap' },
  { id: 'ribbon', label: 'Ribbon' },
  { id: 'vessel', label: 'Vessel' },
  { id: 'extras', label: 'Keepsakes' },
  { id: 'card', label: 'Card' },
  { id: 'scene', label: 'Scene' },
];

const defOf = (id: string) => FLOWER_BY_ID.get(id) ?? GREENERY_BY_ID.get(id);

function Section({ title, children, aside }: { title: string; children: React.ReactNode; aside?: React.ReactNode }) {
  return (
    <section className="insp-section">
      <header>
        <h3 className="eyebrow">{title}</h3>
        {aside}
      </header>
      {children}
    </section>
  );
}

function ColourRow({ value, options, onChange, label }: { value: string; options: string[]; onChange: (c: string) => void; label: string }) {
  return (
    <div className="colour-row" role="group" aria-label={label}>
      {options.map((c) => (
        <button key={c} className="swatch" style={{ background: c }} aria-label={c} aria-pressed={value.toLowerCase() === c.toLowerCase()} onClick={() => onChange(c)} />
      ))}
      <label className="custom-colour" title="Custom colour">
        <input type="color" value={value} onChange={(e) => onChange(e.target.value)} aria-label={`Custom ${label.toLowerCase()}`} />
      </label>
    </div>
  );
}

export function SelectedPanel({ id }: { id: string }) {
  const doc = useStudio((s) => s.doc);
  const update = useStudio((s) => s.updateStem);
  const remove = useStudio((s) => s.removeStem);
  const dup = useStudio((s) => s.duplicateStem);
  const select = useStudio((s) => s.select);
  const stem = doc.stems.find((s) => s.uid === id);
  const laid = useMemo(() => layoutBouquet(doc).find((l) => l.uid === id), [doc, id]);
  if (!stem) return null;
  const def = defOf(stem.typeId)!;
  const currentPos = (): Vec3 => stem.pos ?? (laid ? ([...laid.head] as Vec3) : [0, 0.2, 0]);
  const nudge = (dx: number, dy: number, dz: number) => {
    const p = currentPos();
    update(id, { pos: [p[0] + dx, p[1] + dy, p[2] + dz] });
  };
  return (
    <div className="selected-panel">
      <div className="selected-head">
        <div>
          <p className="eyebrow">Selected</p>
          <h3 className="serif selected-name">{def.name}</h3>
        </div>
        <button className="btn icon small ghost" aria-label="Deselect" onClick={() => select(null)}>
          <Icon.close />
        </button>
      </div>
      <Section title="Colour">
        <ColourRow label="Flower colour" value={stem.color} options={def.colors.map((c) => c.hex)} onChange={(c) => update(id, { color: c })} />
        <p className="hint">{def.colors.find((c) => c.hex === stem.color)?.name ?? 'Custom colour'}</p>
      </Section>
      <Section title="Shape">
        <label className="field">
          Size <input type="range" min={0.5} max={1.8} step={0.01} value={stem.scale} onChange={(e) => update(id, { scale: +e.target.value }, false)} onPointerUp={() => useStudio.getState().checkpoint()} />
        </label>
        <label className="field">
          Turn <input type="range" min={0} max={6.283} step={0.01} value={((stem.rot % 6.283) + 6.283) % 6.283} onChange={(e) => update(id, { rot: +e.target.value }, false)} onPointerUp={() => useStudio.getState().checkpoint()} />
        </label>
        <label className="field">
          Lean <input type="range" min={-0.8} max={0.8} step={0.01} value={stem.tilt[0]} onChange={(e) => update(id, { tilt: [+e.target.value, stem.tilt[1]] }, false)} onPointerUp={() => useStudio.getState().checkpoint()} />
        </label>
      </Section>
      <Section title="Position">
        <div className="nudge-grid">
          <button className="btn small" onClick={() => nudge(0, 0.02, 0)} aria-label="Move up">↑ Up</button>
          <button className="btn small" onClick={() => nudge(-0.02, 0, 0)} aria-label="Move left">← Left</button>
          <button className="btn small" onClick={() => nudge(0.02, 0, 0)} aria-label="Move right">Right →</button>
          <button className="btn small" onClick={() => nudge(0, -0.02, 0)} aria-label="Move down">↓ Down</button>
          <button className="btn small" onClick={() => nudge(0, 0, 0.025)}>Bring forward</button>
          <button className="btn small" onClick={() => nudge(0, 0, -0.025)}>Send back</button>
        </div>
        {stem.pos && (
          <button className="btn small ghost" onClick={() => update(id, { pos: null, tilt: [0, 0] })}>
            Let the atelier place it again
          </button>
        )}
      </Section>
      <Section title="Hidden message">
        <textarea className="textarea short" maxLength={600} placeholder="Optional. It appears when this flower is touched." value={stem.message ?? ''} onChange={(e) => update(id, { message: e.target.value || undefined }, false)} onBlur={() => useStudio.getState().checkpoint()} />
      </Section>
      <div className="selected-actions">
        <button className="btn small" onClick={() => dup(id)}>
          <Icon.copy /> Duplicate
        </button>
        <button
          className="btn small"
          onClick={() => {
            remove(id);
            sfx('tick');
          }}
        >
          <Icon.trash /> Remove
        </button>
      </div>
    </div>
  );
}

function StemSummary({ doc }: { doc: BouquetDoc }) {
  const add = useStudio((s) => s.addStem);
  const edit = useStudio((s) => s.edit);
  const groups = useMemo(() => {
    const m = new Map<string, { id: string; color: string; n: number }>();
    for (const s of doc.stems) {
      const k = s.typeId + s.color;
      const g = m.get(k) ?? { id: s.typeId, color: s.color, n: 0 };
      g.n++;
      m.set(k, g);
    }
    return [...m.values()];
  }, [doc.stems]);
  if (!groups.length) return <p className="hint">No flowers yet. Choose some from the list on the left.</p>;
  return (
    <ul className="stem-summary">
      {groups.map((g) => (
        <li key={g.id + g.color}>
          <span className="dot" style={{ background: g.color }} />
          <span className="nm">{defOf(g.id)?.name}</span>
          <span className="ct">× {g.n}</span>
          <button
            className="icon-btn"
            aria-label={`One fewer ${defOf(g.id)?.name}`}
            onClick={() =>
              edit((d) => {
                const i = d.stems.map((s) => s.typeId + s.color).lastIndexOf(g.id + g.color);
                if (i >= 0) d.stems.splice(i, 1);
              })
            }
          >
            −
          </button>
          <button className="icon-btn" aria-label={`One more ${defOf(g.id)?.name}`} onClick={() => add(g.id, g.color)}>
            +
          </button>
        </li>
      ))}
    </ul>
  );
}

export default function Inspector({ tab, setTab }: { tab: InspectorTab; setTab: (t: InspectorTab) => void }) {
  const doc = useStudio((s) => s.doc);
  const edit = useStudio((s) => s.edit);
  const load = useStudio((s) => s.load);
  const add = useStudio((s) => s.addStem);
  const [moodSeed, setMoodSeed] = useState(1);
  const suggestions = useMemo(() => suggestCompanions(doc), [doc]);
  const container = doc.container ? CONTAINER_BY_ID.get(doc.container.typeId) : null;

  const replaceWith = (next: BouquetDoc) => {
    useStudio.getState().checkpoint();
    load({ ...next, id: doc.id, name: next.name, createdAt: doc.createdAt }, useStudio.getState().linked);
    sfx('paper');
  };

  return (
    <div className="inspector">
      <div className="tabs" role="tablist" aria-label="Bouquet settings">
        {TABS.map((t) => (
          <button key={t.id} role="tab" aria-selected={tab === t.id} className="tab" onClick={() => setTab(t.id)}>
            {t.label}
          </button>
        ))}
      </div>
      <div className="tab-body" role="tabpanel">
        {tab === 'arrange' && (
          <>
            <Section title="Style">
              <div className="style-grid">
                {ARRANGEMENTS.map((a) => (
                  <button key={a.id} className="style-card" aria-pressed={doc.style === a.id} onClick={() => edit((d) => void (d.style = a.id))} title={a.note}>
                    <span className="serif">{a.name}</span>
                  </button>
                ))}
              </div>
              <p className="hint">{ARRANGEMENTS.find((a) => a.id === doc.style)?.note}</p>
            </Section>
            <Section title="In this bouquet" aside={<span className="hint">{doc.stems.length} stems</span>}>
              <StemSummary doc={doc} />
            </Section>
            {suggestions.length > 0 && (
              <Section title="Would look lovely with">
                <div className="suggest-list">
                  {suggestions.map((s) => {
                    const d = defOf(s.id);
                    if (!d) return null;
                    return (
                      <button key={s.id} className="suggest" onClick={() => add(s.id)}>
                        <span className="dot" style={{ background: d.colors[0].hex }} />
                        <span>
                          <strong>{d.name}</strong>
                          <em>{s.why}</em>
                        </span>
                        <Icon.plus />
                      </button>
                    );
                  })}
                </div>
              </Section>
            )}
            <Section title="By mood">
              <div className="chip-row wrap">
                {MOODS.map((m) => (
                  <button
                    key={m.id}
                    className="chip"
                    title={m.line}
                    onClick={() => {
                      setMoodSeed((x) => x + 1);
                      replaceWith(moodBouquet(m, Date.now() % 1e9 + moodSeed));
                      toast(m.line);
                    }}
                  >
                    {m.name}
                  </button>
                ))}
              </div>
              <p className="hint">Replaces the current stems (undo brings them back).</p>
            </Section>
            <Section title="Begin from a bouquet">
              <div className="template-list">
                {TEMPLATES.map((t) => (
                  <button key={t.id} className="template" onClick={() => replaceWith(buildFromTemplate(t, Math.floor(Math.random() * 1e9)))}>
                    <span className="serif">{t.name}</span>
                    <em>{t.note}</em>
                  </button>
                ))}
              </div>
            </Section>
          </>
        )}

        {tab === 'wrap' && (
          <>
            {container ? (
              <div className="notice">
                <p>
                  This bouquet is in a <strong>{container.name.toLowerCase()}</strong>, so it isn't wrapped.
                </p>
                <button className="btn small" onClick={() => edit((d) => void ((d.container = null), (d.wrap = newBouquet().wrap)))}>
                  Wrap it in paper instead
                </button>
              </div>
            ) : doc.wrap ? (
              <>
                <Section title="Fold">
                  <div className="chip-row wrap">
                    {(
                      [
                        ['cone', 'Classic cone'],
                        ['korean', 'Korean layered'],
                        ['ruffle', 'Ruffled'],
                        ['flat', 'Flat sheaf'],
                      ] as const
                    ).map(([id, name]) => (
                      <button key={id} className="chip" aria-pressed={doc.wrap!.shape === id} onClick={() => edit((d) => void (d.wrap!.shape = id))}>
                        {name}
                      </button>
                    ))}
                  </div>
                </Section>
                {doc.wrap.layers.map((L, i) => (
                  <WrapLayerEditor key={i} index={i} layer={L} count={doc.wrap!.layers.length} />
                ))}
                {doc.wrap.layers.length < 3 && (
                  <button className="btn small" onClick={() => edit((d) => void d.wrap!.layers.push({ materialId: 'tissue', color: '#f4ece0', patternColor: '#ffffff' }))}>
                    <Icon.plus /> Add a layer
                  </button>
                )}
                <Section title="Words on the wrap">
                  <input className="input" maxLength={40} placeholder="Optional, e.g. a name or a few words" value={doc.wrap.text} onChange={(e) => edit((d) => void (d.wrap!.text = e.target.value), { history: false })} onBlur={() => useStudio.getState().checkpoint()} />
                </Section>
              </>
            ) : (
              <div className="notice">
                <p>No wrapping: a bare, hand-tied bunch.</p>
                <button className="btn small" onClick={() => edit((d) => void (d.wrap = newBouquet().wrap))}>
                  Add wrapping
                </button>
              </div>
            )}
            {doc.wrap && !container && (
              <button className="btn small ghost" onClick={() => edit((d) => void (d.wrap = null))}>
                Remove wrapping
              </button>
            )}
          </>
        )}

        {tab === 'ribbon' && (
          <>
            {container && container.kind !== 'jar' && container.kind !== 'box' && <p className="hint">Vases don't take a ribbon. It comes back if you wrap the bouquet.</p>}
            <Section title="Material">
              <div className="chip-row wrap">
                {RIBBONS.map((r) => (
                  <button key={r.id} className="chip" aria-pressed={doc.ribbon.materialId === r.id} onClick={() => edit((d) => void ((d.ribbon.materialId = r.id), sfx('ribbon')))}>
                    {r.name}
                  </button>
                ))}
              </div>
            </Section>
            <Section title="Colour">
              <ColourRow label="Ribbon colour" value={doc.ribbon.color} options={['#f2e8d8', '#e3c27a', '#e8c8c0', '#c8b8e0', '#7aa6e0', '#2f4a35', '#1e2a44', '#7a1a2e', '#c8304a', '#f4f4f0']} onChange={(c) => edit((d) => void (d.ribbon.color = c))} />
            </Section>
            <Section title="Bow">
              <div className="chip-row wrap">
                {(
                  [
                    ['classic', 'Classic bow'],
                    ['double', 'Double bow'],
                    ['trailing', 'Long tails'],
                    ['knot', 'Simple knot'],
                    ['none', 'Band only'],
                  ] as const
                ).map(([id, n]) => (
                  <button key={id} className="chip" aria-pressed={doc.ribbon.bow === id} onClick={() => edit((d) => void ((d.ribbon.bow = id), sfx('ribbon')))}>
                    {n}
                  </button>
                ))}
              </div>
              <label className="field">
                Width <input type="range" min={0.5} max={2} step={0.05} value={doc.ribbon.width} onChange={(e) => edit((d) => void (d.ribbon.width = +e.target.value), { history: false })} onPointerUp={() => useStudio.getState().checkpoint()} />
              </label>
              <label className="field">
                Height <input type="range" min={-1} max={1} step={0.05} value={doc.ribbon.height} onChange={(e) => edit((d) => void (d.ribbon.height = +e.target.value), { history: false })} onPointerUp={() => useStudio.getState().checkpoint()} />
              </label>
            </Section>
          </>
        )}

        {tab === 'vessel' && (
          <>
            <Section title="Hold it in">
              <div className="vessel-list">
                <button className="vessel" aria-pressed={!doc.container} onClick={() => edit((d) => void ((d.container = null), (d.wrap = d.wrap ?? newBouquet().wrap)))}>
                  <span className="serif">Hand-wrapped</span>
                  <em>Paper, tissue and a ribbon.</em>
                </button>
                {CONTAINERS.map((c) => (
                  <button
                    key={c.id}
                    className="vessel"
                    aria-pressed={doc.container?.typeId === c.id}
                    onClick={() => {
                      edit((d) => {
                        d.container = { typeId: c.id, color: c.colors[0] };
                        d.wrap = null;
                        if (c.kind === 'crown' && d.stems.length > 30) toast('A crown holds about 20–30 small flowers best.');
                      });
                    }}
                  >
                    <span className="serif">{c.name}</span>
                    <em>{c.note}</em>
                  </button>
                ))}
              </div>
            </Section>
            {container && container.colors.length > 1 && (
              <Section title="Finish">
                <ColourRow label="Vessel colour" value={doc.container!.color} options={container.colors} onChange={(c) => edit((d) => void (d.container!.color = c))} />
              </Section>
            )}
            {container?.kind === 'crown' && <p className="hint">In a crown, flower heads are woven around the circlet; tall spikes are tucked in short.</p>}
          </>
        )}

        {tab === 'extras' && <ExtrasTab doc={doc} />}

        {tab === 'card' && (
          <>
            <label className="toggle">
              <input type="checkbox" checked={doc.card.show} onChange={(e) => edit((d) => void (d.card.show = e.target.checked))} /> Include a card with this bouquet
            </label>
            <Section title="Message">
              <textarea className="textarea" maxLength={2000} placeholder="Write something. It travels with the bouquet." value={doc.card.text} onChange={(e) => edit((d) => void ((d.card.text = e.target.value), (d.card.show = true)), { history: false })} onBlur={() => useStudio.getState().checkpoint()} />
            </Section>
            <Section title="Stationery">
              <div className="chip-row wrap">
                {STATIONERY.map((s) => (
                  <button key={s.id} className="chip" aria-pressed={doc.card.stationery === s.id} onClick={() => edit((d) => void ((d.card.stationery = s.id), (d.card.ink = s.ink)))}>
                    {s.name}
                  </button>
                ))}
              </div>
            </Section>
            <Section title="Hand">
              <div className="chip-row wrap">
                {(
                  [
                    ['script', 'Calligraphy'],
                    ['serif', 'Serif'],
                    ['hand', 'Handwritten'],
                    ['sans', 'Plain'],
                  ] as const
                ).map(([id, n]) => (
                  <button key={id} className="chip" aria-pressed={doc.card.font === id} onClick={() => edit((d) => void (d.card.font = id))}>
                    {n}
                  </button>
                ))}
              </div>
              <ColourRow label="Ink" value={doc.card.ink} options={INKS} onChange={(c) => edit((d) => void (d.card.ink = c))} />
            </Section>
            <Section title="Wax seal">
              <div className="chip-row wrap">
                {SEALS.map((s) => (
                  <button key={s.id} className="chip" aria-pressed={doc.card.seal === s.id} onClick={() => edit((d) => void (d.card.seal = s.id))}>
                    {s.name}
                  </button>
                ))}
              </div>
            </Section>
          </>
        )}

        {tab === 'scene' && (
          <>
            <Section title="Setting">
              <div className="chip-row wrap">
                {BACKDROPS.map((b) => (
                  <button key={b.id} className="chip" aria-pressed={doc.scene.backdrop === b.id} onClick={() => edit((d) => void ((d.scene.backdrop = b.id), (d.scene.lighting = b.lighting)))}>
                    <span className="dot" style={{ background: b.kind === 'transparent' ? 'linear-gradient(var(--sky-top), var(--horizon))' : `linear-gradient(${b.top}, ${b.bottom})` }} />
                    {b.kind === 'transparent' ? 'Open sky' : b.name}
                  </button>
                ))}
              </div>
            </Section>
            <Section title="Light">
              <div className="chip-row wrap">
                {LIGHTING.map((l) => (
                  <button key={l.id} className="chip" aria-pressed={doc.scene.lighting === l.id} onClick={() => edit((d) => void (d.scene.lighting = l.id))}>
                    {l.name}
                  </button>
                ))}
              </div>
            </Section>
          </>
        )}
      </div>
    </div>
  );
}

function WrapLayerEditor({ index, layer, count }: { index: number; layer: WrapLayer; count: number }) {
  const edit = useStudio((s) => s.edit);
  const w = WRAPS.find((x) => x.id === layer.materialId);
  return (
    <Section
      title={index === 0 ? 'Outer paper' : index === 1 ? 'Inner layer' : 'Third layer'}
      aside={
        count > 1 ? (
          <button className="linkish" onClick={() => edit((d) => void d.wrap!.layers.splice(index, 1))}>
            remove
          </button>
        ) : undefined
      }
    >
      <select
        className="select"
        value={layer.materialId}
        onChange={(e) => {
          const m = WRAPS.find((x) => x.id === e.target.value)!;
          edit((d) => void (d.wrap!.layers[index] = { materialId: m.id, color: m.color, patternColor: m.patternColor }));
          sfx('paper');
        }}
        aria-label="Paper"
      >
        {WRAPS.map((x) => (
          <option key={x.id} value={x.id}>
            {x.name}
          </option>
        ))}
      </select>
      {w && <p className="hint">{w.note}</p>}
      <div className="two-col">
        <label className="field">
          Paper colour
          <input type="color" value={layer.color} onChange={(e) => edit((d) => void (d.wrap!.layers[index].color = e.target.value), { history: false })} onBlur={() => useStudio.getState().checkpoint()} />
        </label>
        {w && !['plain', 'frosted', 'clear', 'velvet', 'tissue', 'pearl'].includes(w.pattern) && (
          <label className="field">
            Pattern colour
            <input type="color" value={layer.patternColor} onChange={(e) => edit((d) => void (d.wrap!.layers[index].patternColor = e.target.value), { history: false })} onBlur={() => useStudio.getState().checkpoint()} />
          </label>
        )}
      </div>
    </Section>
  );
}

function ExtrasTab({ doc }: { doc: BouquetDoc }) {
  const edit = useStudio((s) => s.edit);
  const addAcc = (id: string) => {
    const a = ACCESSORIES.find((x) => x.id === id)!;
    const acc: Accessory = { uid: uid(), typeId: id, color: a.colors[0], slot: a.slots[0] };
    edit((d) => void d.accessories.push(acc));
    sfx('tick');
    return acc;
  };
  return (
    <>
      <Section title="Add a keepsake">
        <div className="acc-grid">
          {ACCESSORIES.filter((a) => a.kind !== 'polaroid').map((a) => (
            <button key={a.id} className="acc" onClick={() => addAcc(a.id)} title={a.note}>
              <span className="dot" style={{ background: a.color }} />
              {a.name}
            </button>
          ))}
          <label className="acc file-acc">
            <span className="dot" style={{ background: '#f8f6f2' }} />A photograph…
            <input
              type="file"
              accept="image/*"
              hidden
              onChange={async (e) => {
                const f = e.target.files?.[0];
                e.target.value = '';
                if (!f) return;
                try {
                  const id = await importPhoto(f);
                  const acc: Accessory = { uid: uid(), typeId: 'polaroid', color: '#f8f6f2', slot: 'front', photoId: id };
                  edit((d) => void d.accessories.push(acc));
                  toast('Photo added. It stays on this device unless you deliberately include it in a gift file.');
                } catch (err) {
                  toast((err as Error).message, 'error');
                }
              }}
            />
          </label>
        </div>
      </Section>
      {doc.accessories.length > 0 && (
        <Section title="In this bouquet">
          <ul className="acc-list">
            {doc.accessories.map((a, i) => {
              const def = ACCESSORIES.find((x) => x.id === a.typeId)!;
              return (
                <li key={a.uid}>
                  <div className="acc-line">
                    <strong>{def.name}</strong>
                    <button className="icon-btn" aria-label={`Remove ${def.name}`} onClick={() => edit((d) => void d.accessories.splice(i, 1))}>
                      <Icon.close />
                    </button>
                  </div>
                  {def.slots.length > 1 && (
                    <div className="chip-row wrap">
                      {def.slots.map((s) => (
                        <button key={s} className="chip" aria-pressed={a.slot === s} onClick={() => edit((d) => void (d.accessories[i].slot = s))}>
                          {{ front: 'On the wrap', left: 'Left side', right: 'Right side', nestled: 'Among the flowers', base: 'At the foot' }[s]}
                        </button>
                      ))}
                    </div>
                  )}
                  {def.colors.length > 1 && <ColourRow label={`${def.name} colour`} value={a.color} options={def.colors} onChange={(c) => edit((d) => void (d.accessories[i].color = c))} />}
                  {def.kind === 'tag' && <input className="input" maxLength={24} placeholder="Words on the tag" value={a.label ?? ''} onChange={(e) => edit((d) => void (d.accessories[i].label = e.target.value), { history: false })} />}
                </li>
              );
            })}
          </ul>
        </Section>
      )}
    </>
  );
}
