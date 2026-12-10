import { useCallback, useEffect, useState } from 'react';
import { listLetters, putLetter, deleteLetter, listMemories, putMemory, deleteMemory, type LetterRecord, type MemoryRecord } from '../persistence/db';
import { usePrivate, PUBLIC_DEFAULTS } from '../private/content';
import { importPhoto, useMediaUrl } from '../persistence/photos';
import { uid } from '../bouquet/schema';
import { Modal, toast, Icon } from '../app/ui';
import { useRoute } from '../app/router';
import Letter from './Letter';
import { sfx } from '../audio/sfx';

const fmt = (t: number) => new Date(t).toLocaleDateString(undefined, { day: 'numeric', month: 'long', year: 'numeric' });

function MemoryCard({ m, i, onEdit }: { m: MemoryRecord; i: number; onEdit: () => void }) {
  const url = useMediaUrl(m.photoId);
  return (
    <button className="memory" style={{ ['--tilt' as string]: `${((i * 37) % 5) - 2}deg`, border: 'none', textAlign: 'left', cursor: 'pointer' }} onClick={onEdit}>
      {m.photoId && (url ? <img src={url} alt={m.title || 'A memory'} /> : <div style={{ aspectRatio: '1', background: '#eee6d8' }} />)}
      {m.title && <h3 className="serif">{m.title}</h3>}
      {m.caption && <p>{m.caption}</p>}
      {m.date && <span className="when">{m.date}</span>}
    </button>
  );
}

export default function Keepsakes() {
  const route = useRoute();
  const [tab, setTab] = useState<'letters' | 'memories'>(route.params.get('tab') === 'memories' ? 'memories' : 'letters');
  const pack = usePrivate((s) => s.pack);
  const [letters, setLetters] = useState<LetterRecord[]>([]);
  const [memories, setMemories] = useState<MemoryRecord[]>([]);
  const [reading, setReading] = useState<LetterRecord | null>(null);
  const [writing, setWriting] = useState<LetterRecord | null>(null);
  const [editing, setEditing] = useState<MemoryRecord | null>(null);
  const [confirm, setConfirm] = useState<{ kind: 'letter' | 'memory'; id: string; title: string } | null>(null);

  const refresh = useCallback(async () => {
    setLetters(await listLetters());
    setMemories(await listMemories());
  }, []);
  useEffect(() => {
    refresh();
  }, [refresh]);

  const opening = pack?.openingLetter ?? PUBLIC_DEFAULTS.openingLetter;

  return (
    <div className="page">
      <header className="page-head">
        <div>
          <p className="eyebrow">Keepsakes</p>
          <h1 className="display">{tab === 'letters' ? 'Letters' : 'Memories'}</h1>
          <p>{tab === 'letters' ? 'Words that are meant to be kept. Letters stay on this device.' : 'A scrapbook of photographs and the stories behind them. Only what you add is here — nothing is filled in for you.'}</p>
        </div>
        <div className="row">
          {tab === 'letters' ? (
            <button className="btn small primary" onClick={() => setWriting({ id: 'lt' + uid(), title: '', body: '', createdAt: Date.now(), source: 'local' })}>
              <Icon.plus /> Write a letter
            </button>
          ) : (
            <button className="btn small primary" onClick={() => setEditing({ id: 'mm' + uid(), title: '', caption: '', createdAt: Date.now() })}>
              <Icon.plus /> Add a memory
            </button>
          )}
        </div>
      </header>
      <div className="coll-tabs" role="tablist">
        <button role="tab" className="tab" aria-selected={tab === 'letters'} onClick={() => setTab('letters')}>
          Letters
        </button>
        <button role="tab" className="tab" aria-selected={tab === 'memories'} onClick={() => setTab('memories')}>
          Memories
        </button>
      </div>

      {tab === 'letters' ? (
        <div className="letters-grid">
          <button className="envelope-card" onClick={() => (setReading({ id: 'opening', title: opening.title, body: opening.body, createdAt: pack?.createdAt ?? 0, from: pack?.senderName }), sfx('envelope'))}>
            <span className="when">The first letter</span>
            <h3 className="serif">{opening.title}</h3>
          </button>
          {letters.map((l) => (
            <button key={l.id} className="envelope-card" onClick={() => (setReading(l), sfx('envelope'))}>
              <span className="when">
                {l.from ? `From ${l.from} · ` : ''}
                {fmt(l.createdAt)}
              </span>
              <h3 className="serif">{l.title || 'Untitled'}</h3>
            </button>
          ))}
        </div>
      ) : memories.length ? (
        <div className="memories">
          {memories.map((m, i) => (
            <MemoryCard key={m.id} m={m} i={i} onEdit={() => setEditing(m)} />
          ))}
        </div>
      ) : (
        <div className="empty-state">
          <p className="script">Empty pages, waiting.</p>
          <p>Add a photograph and a few words, and they'll be kept here.</p>
        </div>
      )}

      {reading && (
        <Letter
          title={reading.title}
          body={reading.body}
          from={reading.from}
          date={reading.createdAt ? fmt(reading.createdAt) : undefined}
          placeholder={reading.id === 'opening' && !pack?.openingLetter}
          onClose={() => setReading(null)}
        />
      )}
      {reading && reading.source === 'local' && (
        <div style={{ position: 'fixed', bottom: 24, right: 24, zIndex: 95 }} className="row">
          <button className="btn small" onClick={() => (setWriting(reading), setReading(null))}>
            Edit
          </button>
          <button className="btn small" onClick={() => setConfirm({ kind: 'letter', id: reading.id, title: reading.title })}>
            Delete
          </button>
        </div>
      )}

      {writing && (
        <Modal
          title="A letter"
          wide
          onClose={() => setWriting(null)}
          actions={
            <>
              <button className="btn ghost" onClick={() => setWriting(null)}>
                Cancel
              </button>
              <button
                className="btn primary"
                disabled={!writing.body.trim()}
                onClick={async () => {
                  try {
                    await putLetter(writing);
                    setWriting(null);
                    refresh();
                    toast('Letter kept.');
                  } catch (e) {
                    toast((e as Error).message, 'error');
                  }
                }}
              >
                Keep this letter
              </button>
            </>
          }
        >
          <div className="editor-form">
            <input className="input serif" style={{ fontSize: 20 }} placeholder="Title" maxLength={120} value={writing.title} onChange={(e) => setWriting({ ...writing, title: e.target.value })} />
            <textarea className="textarea serif" style={{ minHeight: 260, fontSize: 18 }} placeholder="Dear…" maxLength={20000} value={writing.body} onChange={(e) => setWriting({ ...writing, body: e.target.value })} />
            <input className="input" placeholder="Signed (optional)" maxLength={60} value={writing.from ?? ''} onChange={(e) => setWriting({ ...writing, from: e.target.value || undefined })} />
          </div>
        </Modal>
      )}

      {editing && (
        <MemoryEditor
          m={editing}
          onClose={() => setEditing(null)}
          onSaved={() => (setEditing(null), refresh())}
          onDelete={memories.some((x) => x.id === editing.id) ? () => setConfirm({ kind: 'memory', id: editing.id, title: editing.title }) : undefined}
        />
      )}

      {confirm && (
        <Modal
          title={`Delete this ${confirm.kind}?`}
          onClose={() => setConfirm(null)}
          actions={
            <>
              <button className="btn ghost" onClick={() => setConfirm(null)}>
                Keep it
              </button>
              <button
                className="btn primary"
                onClick={async () => {
                  if (confirm.kind === 'letter') await deleteLetter(confirm.id);
                  else await deleteMemory(confirm.id);
                  setConfirm(null);
                  setReading(null);
                  setEditing(null);
                  refresh();
                }}
              >
                Delete
              </button>
            </>
          }
        >
          <p>“{confirm.title || 'Untitled'}” will be removed from this device. This can't be undone — a backup from Preferences would still contain it.</p>
        </Modal>
      )}
    </div>
  );
}

function MemoryEditor({ m, onClose, onSaved, onDelete }: { m: MemoryRecord; onClose: () => void; onSaved: () => void; onDelete?: () => void }) {
  const [v, setV] = useState(m);
  const url = useMediaUrl(v.photoId);
  return (
    <Modal
      title={onDelete ? 'Edit memory' : 'A new memory'}
      onClose={onClose}
      actions={
        <>
          {onDelete && (
            <button className="btn ghost" onClick={onDelete} style={{ marginRight: 'auto' }}>
              Delete
            </button>
          )}
          <button className="btn ghost" onClick={onClose}>
            Cancel
          </button>
          <button
            className="btn primary"
            disabled={!v.title.trim() && !v.caption.trim() && !v.photoId}
            onClick={async () => {
              try {
                await putMemory(v);
                onSaved();
              } catch (e) {
                toast((e as Error).message, 'error');
              }
            }}
          >
            Keep it
          </button>
        </>
      }
    >
      <div className="editor-form">
        {url && <img src={url} alt="" style={{ borderRadius: 8, maxHeight: 240, objectFit: 'cover' }} />}
        <label className="btn small" style={{ justifySelf: 'start' }}>
          {v.photoId ? 'Change photograph' : 'Add a photograph'}
          <input
            type="file"
            accept="image/*"
            hidden
            onChange={async (e) => {
              const f = e.target.files?.[0];
              e.target.value = '';
              if (!f) return;
              try {
                setV({ ...v, photoId: await importPhoto(f) });
              } catch (err) {
                toast((err as Error).message, 'error');
              }
            }}
          />
        </label>
        <input className="input serif" style={{ fontSize: 19 }} placeholder="Title" maxLength={120} value={v.title} onChange={(e) => setV({ ...v, title: e.target.value })} />
        <textarea className="textarea serif" placeholder="What happened, what you remember" maxLength={4000} value={v.caption} onChange={(e) => setV({ ...v, caption: e.target.value })} />
        <input className="input" placeholder="When (optional, in your own words)" maxLength={40} value={v.date ?? ''} onChange={(e) => setV({ ...v, date: e.target.value || undefined })} />
        <p className="hint">Photos are re-saved without their hidden location data, and stay on this device.</p>
      </div>
    </Modal>
  );
}
