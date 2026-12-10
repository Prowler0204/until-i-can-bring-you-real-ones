import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { listBouquets, saveBouquet, archiveBouquet, deleteBouquetForever, listRenders, deleteRender, type RenderRecord } from '../persistence/db';
import type { BouquetDoc } from '../bouquet/schema';
import { cloneBouquet } from '../bouquet/schema';
import { bouquetThumb } from '../render3d/bouquetThumbs';
import { navigate, useRoute } from '../app/router';
import { Modal, toast, Icon } from '../app/ui';
import { downloadBlob, safeFileName } from '../render3d/exporter';
import { readGiftFile, acceptGift, openSealed, type GiftRead } from '../sharing/gift';
import { FLOWER_BY_ID } from '../catalog/flowers';
import { GREENERY_BY_ID } from '../catalog/greenery';
import { hashString, mulberry32 } from '../botany/rng';

type Tab = 'mine' | 'received' | 'sent' | 'sky' | 'photos' | 'trash';
const TABS: { id: Tab; label: string }[] = [
  { id: 'mine', label: 'My bouquets' },
  { id: 'received', label: 'Flowers for you' },
  { id: 'sent', label: 'Sent' },
  { id: 'sky', label: 'Constellation' },
  { id: 'photos', label: 'Photographs' },
  { id: 'trash', label: 'Trash' },
];

const fmtDate = (t: number) => new Date(t).toLocaleDateString(undefined, { day: 'numeric', month: 'long', year: 'numeric' });

function BqImage({ doc }: { doc: BouquetDoc }) {
  const [src, setSrc] = useState('');
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    let alive = true;
    const io = new IntersectionObserver((e) => {
      if (e.some((x) => x.isIntersecting)) {
        io.disconnect();
        bouquetThumb(doc).then((u) => alive && setSrc(u));
      }
    });
    if (ref.current) io.observe(ref.current);
    return () => {
      alive = false;
      io.disconnect();
    };
  }, [doc]);
  return <div className="bq-img" ref={ref}>{src ? <img src={src} alt={`Bouquet: ${doc.name}`} /> : <span className="script" style={{ fontSize: 28, color: 'var(--muted)' }}>blooming…</span>}</div>;
}

export function summary(doc: BouquetDoc, n = 4) {
  const m = new Map<string, number>();
  doc.stems.forEach((s) => m.set(s.typeId, (m.get(s.typeId) ?? 0) + 1));
  return [...m.entries()]
    .sort((a, b) => b[1] - a[1])
    .slice(0, n)
    .map(([id, c]) => `${(FLOWER_BY_ID.get(id) ?? GREENERY_BY_ID.get(id))?.name ?? id}${c > 1 ? ' × ' + c : ''}`)
    .join(', ');
}

export function GiftImport({ onDone }: { onDone: (d: BouquetDoc) => void }) {
  const [sealed, setSealed] = useState<Extract<GiftRead, { kind: 'sealed' }> | null>(null);
  const [pass, setPass] = useState('');
  const [busy, setBusy] = useState(false);
  const accept = async (g: GiftRead) => {
    if (g.kind === 'sealed') return setSealed(g);
    const saved = await acceptGift(g);
    toast('The bouquet is in your collection.');
    onDone(saved);
  };
  return (
    <>
      <label className="btn small">
        <Icon.gift /> Open a gift file
        <input
          type="file"
          accept=".bouquet,application/json,.json"
          hidden
          onChange={async (e) => {
            const f = e.target.files?.[0];
            e.target.value = '';
            if (!f) return;
            try {
              await accept(await readGiftFile(f));
            } catch (err) {
              toast((err as Error).message, 'error');
            }
          }}
        />
      </label>
      {sealed && (
        <Modal
          title="A sealed gift"
          onClose={() => setSealed(null)}
          actions={
            <>
              <button className="btn ghost" onClick={() => setSealed(null)}>
                Not now
              </button>
              <button
                className="btn primary"
                disabled={busy || !pass}
                onClick={async () => {
                  setBusy(true);
                  try {
                    const g = await openSealed(sealed.sealed, pass);
                    setSealed(null);
                    await accept(g);
                  } catch (err) {
                    toast((err as Error).message, 'error');
                  } finally {
                    setBusy(false);
                  }
                }}
              >
                {busy ? 'Opening…' : 'Open'}
              </button>
            </>
          }
        >
          <p className="hint">This gift was sealed with a passphrase. It was sent to you separately.</p>
          <input className="input" type="password" autoFocus value={pass} onChange={(e) => setPass(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && (e.currentTarget.closest('.modal')?.querySelector('.btn.primary') as HTMLButtonElement)?.click()} placeholder="Passphrase" />
        </Modal>
      )}
    </>
  );
}

function Constellation({ items }: { items: BouquetDoc[] }) {
  const [sel, setSel] = useState<BouquetDoc | null>(null);
  const sorted = useMemo(() => [...items].sort((a, b) => a.createdAt - b.createdAt), [items]);
  const stars = useMemo(
    () =>
      sorted.map((b, i) => {
        const r = mulberry32(hashString(b.id));
        // drift along a gentle arc in time order, scattered by each bouquet's own hash
        const t = sorted.length > 1 ? i / (sorted.length - 1) : 0.5;
        const x = 8 + t * 84 + (r() - 0.5) * 10;
        const y = 50 + Math.sin(t * Math.PI * 1.6 + 0.4) * 22 + (r() - 0.5) * 18;
        const main = b.stems.find((s) => s.kind === 'flower')?.color ?? '#f4ead0';
        return { b, x, y, size: 1.6 + Math.min(4, Math.sqrt(b.stems.length) * 0.55), color: main };
      }),
    [sorted],
  );
  const bg = useMemo(() => {
    const r = mulberry32(11);
    return Array.from({ length: 220 }, () => ({ x: r() * 100, y: r() * 100, s: r() * 0.9 + 0.2, o: r() * 0.6 + 0.15 }));
  }, []);
  return (
    <div className="constellation">
      <p className="constellation-note">Each bouquet you keep becomes a star, joined to the one before it — a constellation that is entirely yours. It is decorative, not a real one.</p>
      <svg viewBox="0 0 100 100" preserveAspectRatio="xMidYMid slice" role="list" aria-label="Your bouquets as stars">
        {bg.map((s, i) => (
          <circle key={i} cx={s.x} cy={s.y} r={s.s * 0.12} fill="#f4f2ff" opacity={s.o} />
        ))}
        <polyline points={stars.map((s) => `${s.x},${s.y}`).join(' ')} fill="none" stroke="rgba(227,200,140,0.32)" strokeWidth="0.12" />
        {stars.map((s) => (
          <g
            key={s.b.id}
            className="star-btn"
            role="listitem"
            tabIndex={0}
            aria-label={`${s.b.name}, ${fmtDate(s.b.createdAt)}`}
            onClick={() => setSel(s.b)}
            onKeyDown={(e) => (e.key === 'Enter' || e.key === ' ') && setSel(s.b)}
          >
            <circle cx={s.x} cy={s.y} r={s.size * 0.9} fill={s.color} opacity="0.12" />
            <circle className="halo" cx={s.x} cy={s.y} r={s.size * 0.45} fill="none" stroke="transparent" />
            <circle cx={s.x} cy={s.y} r={s.size * 0.22} fill="#fff8e6" />
            <circle cx={s.x} cy={s.y} r={s.size * 0.32} fill={s.color} opacity="0.55" />
          </g>
        ))}
      </svg>
      {sel && (
        <div className="constellation-card">
          <p className="eyebrow" style={{ color: 'rgba(236,229,211,.6)' }}>
            {fmtDate(sel.createdAt)}
          </p>
          <h3 className="serif">{sel.name}</h3>
          <p style={{ fontSize: 13, opacity: 0.8 }}>{summary(sel)}</p>
          {sel.meta.note && <p className="serif" style={{ fontStyle: 'italic' }}>{sel.meta.note}</p>}
          <div className="row">
            <button className="btn small" onClick={() => navigate(`/studio?open=${sel.id}`)}>
              Open
            </button>
            <button className="btn small ghost" onClick={() => setSel(null)}>
              Close
            </button>
          </div>
        </div>
      )}
      {!items.length && (
        <div className="empty-state" style={{ position: 'absolute', inset: 0, placeContent: 'center', color: 'rgba(236,229,211,.7)' }}>
          <p className="script">An empty sky, for now.</p>
          <p>Keep a bouquet and its star will appear here.</p>
        </div>
      )}
    </div>
  );
}

export default function Collection() {
  const route = useRoute();
  const [tab, setTab] = useState<Tab>((route.params.get('tab') as Tab) || 'mine');
  const [all, setAll] = useState<BouquetDoc[] | null>(null);
  const [renders, setRenders] = useState<RenderRecord[]>([]);
  const [q, setQ] = useState('');
  const [sort, setSort] = useState<'new' | 'old' | 'name' | 'edited'>('new');
  const [onlyFav, setOnlyFav] = useState(false);
  const [coll, setColl] = useState('');
  const [confirm, setConfirm] = useState<BouquetDoc | null>(null);
  const [tagging, setTagging] = useState<BouquetDoc | null>(null);
  const [newTag, setNewTag] = useState('');

  const refresh = useCallback(async () => {
    try {
      setAll(await listBouquets(true));
      setRenders(await listRenders());
    } catch (e) {
      toast('Could not read your saved bouquets: ' + (e as Error).message, 'error');
      setAll([]);
    }
  }, []);
  useEffect(() => {
    refresh();
  }, [refresh]);

  const collections = useMemo(() => [...new Set((all ?? []).flatMap((b) => b.meta.collections ?? []))].sort(), [all]);
  const list = useMemo(() => {
    let L = (all ?? []).filter((b) => (tab === 'trash' ? !!b.meta.archived : !b.meta.archived));
    if (tab === 'mine') L = L.filter((b) => b.meta.origin === 'made');
    if (tab === 'received') L = L.filter((b) => b.meta.origin === 'received' || b.meta.origin === 'gift');
    if (tab === 'sent') L = L.filter((b) => b.meta.origin === 'sent');
    if (onlyFav) L = L.filter((b) => b.meta.favourite);
    if (coll) L = L.filter((b) => b.meta.collections?.includes(coll));
    const n = q.trim().toLowerCase();
    if (n) L = L.filter((b) => (b.name + ' ' + summary(b, 20) + ' ' + (b.meta.from ?? '')).toLowerCase().includes(n));
    const by = { new: (a: BouquetDoc, b: BouquetDoc) => b.createdAt - a.createdAt, old: (a: BouquetDoc, b: BouquetDoc) => a.createdAt - b.createdAt, name: (a: BouquetDoc, b: BouquetDoc) => a.name.localeCompare(b.name), edited: (a: BouquetDoc, b: BouquetDoc) => b.updatedAt - a.updatedAt }[sort];
    return [...L].sort(by);
  }, [all, tab, q, sort, onlyFav, coll]);

  const update = async (b: BouquetDoc, patch: Partial<BouquetDoc['meta']>) => {
    await saveBouquet({ ...b, meta: { ...b.meta, ...patch } });
    refresh();
  };

  return (
    <div className="page">
      <header className="page-head">
        <div>
          <p className="eyebrow">Your collection</p>
          <h1 className="display">Flowers that keep</h1>
          <p>Everything here is saved on this device. Export a backup from Preferences now and then — browser storage can be cleared.</p>
        </div>
        <div className="row">
          <GiftImport
            onDone={() => {
              setTab('received');
              refresh();
            }}
          />
          <button className="btn small primary" onClick={() => navigate('/studio')}>
            <Icon.plus /> New bouquet
          </button>
        </div>
      </header>
      <div className="coll-tabs" role="tablist">
        {TABS.map((t) => (
          <button key={t.id} role="tab" className="tab" aria-selected={tab === t.id} onClick={() => setTab(t.id)}>
            {t.label}
          </button>
        ))}
      </div>

      {tab === 'sky' ? (
        <Constellation items={(all ?? []).filter((b) => !b.meta.archived)} />
      ) : tab === 'photos' ? (
        renders.length ? (
          <ul className="bouquet-grid">
            {renders.map((r) => (
              <RenderCard key={r.id} r={r} onDelete={async () => (await deleteRender(r.id), refresh())} />
            ))}
          </ul>
        ) : (
          <div className="empty-state">
            <p className="script">No photographs yet.</p>
            <p>Use “Photograph” in the studio — each picture you take is kept here too.</p>
          </div>
        )
      ) : (
        <>
          {tab !== 'trash' && (
            <div className="coll-toolbar">
              <input className="input" placeholder="Search by name or flower" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Search bouquets" />
              <select className="select" value={sort} onChange={(e) => setSort(e.target.value as never)} aria-label="Sort">
                <option value="new">Newest first</option>
                <option value="old">Oldest first</option>
                <option value="edited">Recently changed</option>
                <option value="name">By name</option>
              </select>
              {collections.length > 0 && (
                <select className="select" value={coll} onChange={(e) => setColl(e.target.value)} aria-label="Collection">
                  <option value="">All collections</option>
                  {collections.map((c) => (
                    <option key={c}>{c}</option>
                  ))}
                </select>
              )}
              <label className="toggle">
                <input type="checkbox" checked={onlyFav} onChange={(e) => setOnlyFav(e.target.checked)} /> Favourites only
              </label>
            </div>
          )}
          {tab === 'trash' && list.length > 0 && <p className="hint" style={{ marginBottom: 14 }}>Bouquets in the trash stay here until you restore them or delete them yourself. Nothing is removed automatically.</p>}
          {all === null ? null : list.length ? (
            <ul className="bouquet-grid">
              {list.map((b) => (
                <li key={b.id} className="bq-card">
                  <button className="bare" onClick={() => tab !== 'trash' && navigate(`/studio?open=${b.id}`)} aria-label={`Open ${b.name}`} style={{ all: 'unset', cursor: 'pointer' }}>
                    <BqImage doc={b} />
                  </button>
                  <div className="bq-meta">
                    {b.meta.origin !== 'made' && <span className="origin-badge">{b.meta.origin === 'sent' ? 'Sent' : b.meta.from ? `From ${b.meta.from}` : 'A gift'}</span>}
                    <h3 className="serif">{b.name}</h3>
                    <span className="when">
                      {fmtDate(b.createdAt)}
                      {b.updatedAt - b.createdAt > 60000 ? ` · changed ${fmtDate(b.updatedAt)}` : ''}
                    </span>
                    <span className="hint">{summary(b)}</span>
                    {!!b.meta.collections?.length && <span className="hint">In: {b.meta.collections.join(', ')}</span>}
                    <div className="bq-actions">
                      {tab === 'trash' ? (
                        <>
                          <button className="btn small" onClick={async () => (await archiveBouquet(b.id, false), refresh(), toast('Restored.'))}>
                            Restore
                          </button>
                          <button className="btn small ghost" onClick={() => setConfirm(b)}>
                            Delete forever
                          </button>
                        </>
                      ) : (
                        <>
                          <button className="icon-btn" aria-pressed={!!b.meta.favourite} aria-label={b.meta.favourite ? 'Unfavourite' : 'Favourite'} onClick={() => update(b, { favourite: !b.meta.favourite })}>
                            <Icon.heart filled={b.meta.favourite} />
                          </button>
                          <button className="icon-btn" aria-label="Duplicate" title="Duplicate" onClick={async () => (await saveBouquet(cloneBouquet(b, { name: b.name + ' (copy)', meta: { ...b.meta, origin: 'made' } })), refresh(), toast('Duplicated.'))}>
                            <Icon.copy />
                          </button>
                          <button className="btn small ghost" onClick={() => (setTagging(b), setNewTag(''))}>
                            Collections
                          </button>
                          <button className="btn small ghost" onClick={() => downloadBlob(new Blob([JSON.stringify(b, null, 1)], { type: 'application/json' }), `${safeFileName(b.name)}.bouquet`)}>
                            Export
                          </button>
                          <button className="icon-btn" aria-label="Move to trash" title="Move to trash" onClick={async () => (await archiveBouquet(b.id, true), refresh(), toast('Moved to the trash. You can restore it there.'))}>
                            <Icon.trash />
                          </button>
                        </>
                      )}
                    </div>
                  </div>
                </li>
              ))}
            </ul>
          ) : (
            <div className="empty-state">
              <p className="script">{tab === 'trash' ? 'Nothing here.' : tab === 'received' ? 'No flowers yet.' : tab === 'sent' ? 'Nothing sent yet.' : 'A blank page.'}</p>
              <p>{tab === 'received' ? 'When someone sends you a bouquet link or gift file, it lands here.' : tab === 'sent' ? 'Bouquets you send are remembered here.' : tab === 'trash' ? 'Deleted bouquets would wait here.' : 'Bouquets you keep from the studio appear here.'}</p>
              {tab === 'mine' && (
                <button className="btn" onClick={() => navigate('/studio')}>
                  Make a bouquet
                </button>
              )}
            </div>
          )}
        </>
      )}

      {confirm && (
        <Modal
          title="Delete forever?"
          onClose={() => setConfirm(null)}
          actions={
            <>
              <button className="btn ghost" onClick={() => setConfirm(null)}>
                Keep it
              </button>
              <button
                className="btn primary"
                onClick={async () => {
                  await deleteBouquetForever(confirm.id);
                  setConfirm(null);
                  refresh();
                }}
              >
                Delete “{confirm.name}”
              </button>
            </>
          }
        >
          <p>This cannot be undone. If you might want it again, export it first.</p>
        </Modal>
      )}
      {tagging && (
        <Modal title="Collections" onClose={() => setTagging(null)} actions={<button className="btn primary" onClick={() => setTagging(null)}>Done</button>}>
          <div className="chip-row wrap">
            {[...new Set([...collections, ...(tagging.meta.collections ?? [])])].map((c) => {
              const on = tagging.meta.collections?.includes(c);
              return (
                <button
                  key={c}
                  className="chip"
                  aria-pressed={!!on}
                  onClick={async () => {
                    const next = on ? (tagging.meta.collections ?? []).filter((x) => x !== c) : [...(tagging.meta.collections ?? []), c];
                    const nb = { ...tagging, meta: { ...tagging.meta, collections: next } };
                    setTagging(nb);
                    await saveBouquet(nb);
                    refresh();
                  }}
                >
                  {c}
                </button>
              );
            })}
          </div>
          <form
            className="row"
            style={{ marginTop: 12 }}
            onSubmit={async (e) => {
              e.preventDefault();
              const t = newTag.trim().slice(0, 40);
              if (!t) return;
              const nb = { ...tagging, meta: { ...tagging.meta, collections: [...new Set([...(tagging.meta.collections ?? []), t])] } };
              setTagging(nb);
              setNewTag('');
              await saveBouquet(nb);
              refresh();
            }}
          >
            <input className="input" style={{ flex: 1 }} value={newTag} onChange={(e) => setNewTag(e.target.value)} placeholder="New collection, e.g. “Rainy days”" />
            <button className="btn">Add</button>
          </form>
        </Modal>
      )}
    </div>
  );
}

function RenderCard({ r, onDelete }: { r: RenderRecord; onDelete: () => void }) {
  const url = useMemo(() => URL.createObjectURL(r.blob), [r.blob]);
  useEffect(() => () => URL.revokeObjectURL(url), [url]);
  return (
    <li className="bq-card">
      <div className="bq-img">
        <img src={url} alt={r.label} />
      </div>
      <div className="bq-meta">
        <span className="when">
          {fmtDate(r.createdAt)} · {r.label}
        </span>
        <div className="bq-actions">
          <button className="btn small" onClick={() => downloadBlob(r.blob, `photograph-${r.id}.${r.blob.type.includes('jpeg') ? 'jpg' : 'png'}`)}>
            Download
          </button>
          <button className="btn small ghost" onClick={onDelete}>
            Remove
          </button>
        </div>
      </div>
    </li>
  );
}
