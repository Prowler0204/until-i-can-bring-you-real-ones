import { useEffect, useState } from 'react';
import { kvGet, kvSet, listBouquets, getMedia } from '../persistence/db';
import { usePrivate, sanitizePack, type PrivatePack, type SpecialDate } from '../private/content';
import type { BouquetDoc } from '../bouquet/schema';
import { useStudio } from '../bouquet/studioStore';
import { TEMPLATES } from '../bouquet/recipes';
import { importPhoto } from '../persistence/photos';
import { seal, deflate, utf8, toB64 } from '../sharing/codec';
import { downloadBlob } from '../render3d/exporter';
import { toast, Icon } from '../app/ui';
import { summary } from './Collection';

interface Draft {
  recipientName: string;
  senderName: string;
  welcome: string;
  letterTitle: string;
  letterBody: string;
  signoff: string;
  giftId: string; // '' = default sunflowers
  daily: string;
  dates: SpecialDate[];
  letters: { title: string; body: string; date?: string }[];
  memories: { title: string; caption: string; date?: string; photoId?: string }[];
  giftIds: string[];
  songs: { title: string; artist: string; url: string }[];
}
const EMPTY: Draft = { recipientName: '', senderName: '', welcome: '', letterTitle: '', letterBody: '', signoff: '', giftId: '', daily: '', dates: [], letters: [], memories: [], giftIds: [], songs: [] };
const lines = (s: string) => s.split('\n').map((x) => x.trim()).filter(Boolean);

/**
 * The pack workshop (for the person preparing the gift). Everything typed here is saved only in
 * this browser and exported as a file — it never becomes part of the website's source code.
 */
export default function Setup() {
  const [d, setD] = useState<Draft>(EMPTY);
  const [bouquets, setBouquets] = useState<BouquetDoc[]>([]);
  const [pass, setPass] = useState('');
  const [loaded, setLoaded] = useState(false);
  const install = usePrivate((s) => s.install);

  useEffect(() => {
    kvGet<Draft>('pack-draft').then((x) => {
      if (x) setD({ ...EMPTY, ...x });
      setLoaded(true);
    });
    listBouquets().then(setBouquets);
  }, []);
  useEffect(() => {
    if (!loaded) return;
    const t = setTimeout(() => kvSet('pack-draft', d).catch(() => {}), 500);
    return () => clearTimeout(t);
  }, [d, loaded]);

  const set = (p: Partial<Draft>) => setD((x) => ({ ...x, ...p }));

  async function build(): Promise<PrivatePack> {
    const memories = await Promise.all(
      d.memories.map(async (m) => {
        const media = m.photoId ? await getMedia(m.photoId) : undefined;
        return { title: m.title, caption: m.caption, date: m.date, photo: media ? { type: media.type, data: toB64(new Uint8Array(await media.blob.arrayBuffer())) } : undefined };
      }),
    );
    const byId = new Map(bouquets.map((b) => [b.id, b]));
    const pack: PrivatePack = {
      format: 'until-real-ones/private-pack',
      version: 1,
      recipientName: d.recipientName.trim() || undefined,
      senderName: d.senderName.trim() || undefined,
      welcomeLines: lines(d.welcome).length ? lines(d.welcome) : undefined,
      openingLetter: d.letterBody.trim() ? { title: d.letterTitle.trim() || 'A letter', body: d.letterBody, signoff: d.signoff.trim() || undefined } : undefined,
      giftBouquet: d.giftId ? byId.get(d.giftId) : undefined,
      dailyMessages: lines(d.daily).length ? lines(d.daily) : undefined,
      specialDates: d.dates.length ? d.dates : undefined,
      letters: d.letters.filter((l) => l.body.trim()),
      memories,
      gifts: d.giftIds.map((id) => byId.get(id)).filter((b): b is BouquetDoc => !!b),
      songs: d.songs.filter((s) => s.url.trim()),
      createdAt: Date.now(),
    };
    return sanitizePack(pack); // same validation the recipient's device will apply
  }

  return (
    <div className="page">
      <header className="page-head">
        <div>
          <p className="eyebrow">Pack workshop · for the sender</p>
          <h1 className="display">Prepare a private gift</h1>
          <p>Write the personal parts here: her name, the first letter, daily notes, special dates, photographs. They're saved in this browser while you work and exported as one file that you send her privately. None of it is part of the public website.</p>
        </div>
      </header>
      <div className="prefs">
        <section className="panel">
          <h2 className="serif">Names</h2>
          <div className="two-col">
            <label className="field">
              Her name (shown on the envelope and greeting)
              <input className="input" maxLength={40} value={d.recipientName} onChange={(e) => set({ recipientName: e.target.value })} />
            </label>
            <label className="field">
              How you sign
              <input className="input" maxLength={40} value={d.senderName} onChange={(e) => set({ senderName: e.target.value })} />
            </label>
          </div>
          <label className="field">
            Welcome lines (one per line; a different one appears each visit)
            <textarea className="textarea short" value={d.welcome} onChange={(e) => set({ welcome: e.target.value })} />
          </label>
        </section>

        <section className="panel">
          <h2 className="serif">The first letter</h2>
          <input className="input serif" style={{ fontSize: 19 }} placeholder="Title" maxLength={120} value={d.letterTitle} onChange={(e) => set({ letterTitle: e.target.value })} />
          <textarea className="textarea serif" style={{ minHeight: 280, fontSize: 18 }} placeholder="Why you made this…" maxLength={20000} value={d.letterBody} onChange={(e) => set({ letterBody: e.target.value })} />
          <input className="input" placeholder="Sign-off (e.g. “Always,”)" maxLength={120} value={d.signoff} onChange={(e) => set({ signoff: e.target.value })} />
        </section>

        <section className="panel">
          <h2 className="serif">The bouquet at the door</h2>
          <p className="hint">Make it in the studio and keep it, then choose it here. Hidden flower messages you add in the studio travel with it.</p>
          <select className="select" value={d.giftId} onChange={(e) => set({ giftId: e.target.value })}>
            <option value="">The default sunflower bouquet</option>
            {bouquets.map((b) => (
              <option key={b.id} value={b.id}>
                {b.name} — {summary(b, 3)}
              </option>
            ))}
          </select>
          <button
            className="btn small"
            style={{ justifySelf: 'start' }}
            onClick={async () => {
              const saved = await useStudio.getState().saveNow();
              setBouquets(await listBouquets());
              set({ giftId: saved.id });
              toast(`Using “${saved.name}” from the studio.`);
            }}
          >
            Use the bouquet currently in the studio
          </button>
        </section>

        <section className="panel">
          <h2 className="serif">Daily notes</h2>
          <p className="hint">One per line. Each day shows one, chosen by the date — the same all day.</p>
          <textarea className="textarea" value={d.daily} onChange={(e) => set({ daily: e.target.value })} />
        </section>

        <section className="panel">
          <h2 className="serif">Special dates</h2>
          <p className="hint">Only dates you enter. On these days, the atelier greets her differently.</p>
          {d.dates.map((sd, i) => (
            <div key={i} className="two-col" style={{ gridTemplateColumns: '1.4fr .5fr .5fr 1fr auto', alignItems: 'end' }}>
              <label className="field">
                Occasion
                <input className="input" value={sd.label} maxLength={60} onChange={(e) => set({ dates: d.dates.map((x, j) => (j === i ? { ...x, label: e.target.value } : x)) })} />
              </label>
              <label className="field">
                Month
                <input className="input" type="number" min={1} max={12} value={sd.month} onChange={(e) => set({ dates: d.dates.map((x, j) => (j === i ? { ...x, month: +e.target.value } : x)) })} />
              </label>
              <label className="field">
                Day
                <input className="input" type="number" min={1} max={31} value={sd.day} onChange={(e) => set({ dates: d.dates.map((x, j) => (j === i ? { ...x, day: +e.target.value } : x)) })} />
              </label>
              <label className="field">
                Message
                <input className="input" value={sd.message ?? ''} maxLength={1000} onChange={(e) => set({ dates: d.dates.map((x, j) => (j === i ? { ...x, message: e.target.value } : x)) })} />
              </label>
              <button className="icon-btn" aria-label="Remove date" onClick={() => set({ dates: d.dates.filter((_, j) => j !== i) })}>
                <Icon.close />
              </button>
            </div>
          ))}
          <button className="btn small" style={{ justifySelf: 'start' }} onClick={() => set({ dates: [...d.dates, { label: '', month: 1, day: 1, template: TEMPLATES[0].id }] })}>
            <Icon.plus /> Add a date
          </button>
        </section>

        <section className="panel">
          <h2 className="serif">More letters</h2>
          {d.letters.map((l, i) => (
            <div key={i} className="editor-form" style={{ borderBottom: '1px solid var(--line)', paddingBottom: 12 }}>
              <input className="input serif" placeholder="Title" value={l.title} onChange={(e) => set({ letters: d.letters.map((x, j) => (j === i ? { ...x, title: e.target.value } : x)) })} />
              <textarea className="textarea serif" value={l.body} onChange={(e) => set({ letters: d.letters.map((x, j) => (j === i ? { ...x, body: e.target.value } : x)) })} />
              <button className="linkish" style={{ justifySelf: 'start' }} onClick={() => set({ letters: d.letters.filter((_, j) => j !== i) })}>
                remove this letter
              </button>
            </div>
          ))}
          <button className="btn small" style={{ justifySelf: 'start' }} onClick={() => set({ letters: [...d.letters, { title: '', body: '' }] })}>
            <Icon.plus /> Add a letter
          </button>
        </section>

        <section className="panel">
          <h2 className="serif">Memories</h2>
          {d.memories.map((m, i) => (
            <div key={i} className="editor-form" style={{ borderBottom: '1px solid var(--line)', paddingBottom: 12 }}>
              <label className="btn small" style={{ justifySelf: 'start' }}>
                {m.photoId ? 'Photo added ✓ — change' : 'Add a photo'}
                <input
                  type="file"
                  accept="image/*"
                  hidden
                  onChange={async (e) => {
                    const f = e.target.files?.[0];
                    e.target.value = '';
                    if (!f) return;
                    try {
                      const id = await importPhoto(f, 1400);
                      set({ memories: d.memories.map((x, j) => (j === i ? { ...x, photoId: id } : x)) });
                    } catch (err) {
                      toast((err as Error).message, 'error');
                    }
                  }}
                />
              </label>
              <input className="input serif" placeholder="Title" value={m.title} onChange={(e) => set({ memories: d.memories.map((x, j) => (j === i ? { ...x, title: e.target.value } : x)) })} />
              <textarea className="textarea short serif" placeholder="Caption" value={m.caption} onChange={(e) => set({ memories: d.memories.map((x, j) => (j === i ? { ...x, caption: e.target.value } : x)) })} />
              <input className="input" placeholder="When (optional)" value={m.date ?? ''} onChange={(e) => set({ memories: d.memories.map((x, j) => (j === i ? { ...x, date: e.target.value } : x)) })} />
              <button className="linkish" style={{ justifySelf: 'start' }} onClick={() => set({ memories: d.memories.filter((_, j) => j !== i) })}>
                remove this memory
              </button>
            </div>
          ))}
          <button className="btn small" style={{ justifySelf: 'start' }} onClick={() => set({ memories: [...d.memories, { title: '', caption: '' }] })}>
            <Icon.plus /> Add a memory
          </button>
        </section>

        <section className="panel">
          <h2 className="serif">Bouquets for later</h2>
          <p className="hint">These arrive in her collection under “Flowers for you”, and the “Just because” button can choose from them.</p>
          <div className="chip-row wrap">
            {bouquets.map((b) => (
              <button key={b.id} className="chip" aria-pressed={d.giftIds.includes(b.id)} onClick={() => set({ giftIds: d.giftIds.includes(b.id) ? d.giftIds.filter((x) => x !== b.id) : [...d.giftIds, b.id] })}>
                {b.name}
              </button>
            ))}
          </div>
        </section>

        <section className="panel">
          <h2 className="serif">Songs</h2>
          <p className="hint">Paste official links (Spotify, Apple Music or YouTube). Teenage Dirtbag has several well-known versions — link the one you mean.</p>
          {d.songs.map((s, i) => (
            <div key={i} className="two-col" style={{ gridTemplateColumns: '1fr 1fr 2fr auto', alignItems: 'end' }}>
              <input className="input" placeholder="Title" value={s.title} onChange={(e) => set({ songs: d.songs.map((x, j) => (j === i ? { ...x, title: e.target.value } : x)) })} />
              <input className="input" placeholder="Artist" value={s.artist} onChange={(e) => set({ songs: d.songs.map((x, j) => (j === i ? { ...x, artist: e.target.value } : x)) })} />
              <input className="input" placeholder="https://open.spotify.com/track/…" value={s.url} onChange={(e) => set({ songs: d.songs.map((x, j) => (j === i ? { ...x, url: e.target.value } : x)) })} />
              <button className="icon-btn" aria-label="Remove song" onClick={() => set({ songs: d.songs.filter((_, j) => j !== i) })}>
                <Icon.close />
              </button>
            </div>
          ))}
          <button className="btn small" style={{ justifySelf: 'start' }} onClick={() => set({ songs: [...d.songs, { title: '', artist: '', url: '' }] })}>
            <Icon.plus /> Add a song
          </button>
        </section>

        <section className="panel">
          <h2 className="serif">Wrap it up</h2>
          <p>Seal the pack with a passphrase, send her the file through a private channel, and tell her the passphrase separately (in person, or in a different app).</p>
          <input className="input" type="password" autoComplete="new-password" value={pass} onChange={(e) => setPass(e.target.value)} placeholder="Passphrase (recommended)" />
          <div className="row">
            <button
              className="btn primary small"
              onClick={async () => {
                try {
                  const pack = await build();
                  const json = utf8(JSON.stringify(pack));
                  const blob = pass ? new Blob([JSON.stringify(await seal(await deflate(json), pass))], { type: 'application/json' }) : new Blob([json as BlobPart], { type: 'application/json' });
                  downloadBlob(blob, `for-you${pass ? '.sealed' : ''}.giftpack.json`);
                  if (!pass) toast('Unsealed pack downloaded — anyone with the file can read it.');
                } catch (e) {
                  toast((e as Error).message, 'error');
                }
              }}
            >
              Download the gift pack
            </button>
            <button
              className="btn small"
              onClick={async () => {
                try {
                  const r = await install(await build());
                  toast(`Installed on this device for a preview: ${r.letters} letters, ${r.memories} memories.`);
                } catch (e) {
                  toast((e as Error).message, 'error');
                }
              }}
            >
              Preview on this device
            </button>
          </div>
          <p className="warn">Never add the pack file to the project folder or a Git repository. The project's .gitignore blocks *.giftpack files as a safety net.</p>
        </section>
      </div>
    </div>
  );
}
