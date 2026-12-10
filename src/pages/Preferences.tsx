import { useEffect, useState } from 'react';
import { useSettings, type ThemeId } from '../app/settings';
import { storageEstimate, requestPersistence } from '../persistence/db';
import { exportBackup, readBackup, restoreBackup } from '../persistence/backup';
import { downloadBlob } from '../render3d/exporter';
import { usePrivate, sanitizePack } from '../private/content';
import { openSealed } from '../sharing/gift';
import { unseal, inflate, fromUtf8, type Sealed } from '../sharing/codec';
import { toast, Modal } from '../app/ui';
import { sfx } from '../audio/sfx';
import { href } from '../app/router';

const THEMES: { id: ThemeId; name: string; sw: string[] }[] = [
  { id: 'system', name: 'Follow my device', sw: ['#f3eee5', '#0c1120'] },
  { id: 'daylight', name: 'Daylight Atelier', sw: ['#f3eee5', '#8a9a7b', '#2f4a35', '#e2a72a'] },
  { id: 'midnight', name: 'Midnight Observatory', sw: ['#0c1120', '#19213a', '#ece5d3', '#e3b85c'] },
  { id: 'dusk', name: 'Lavender Dusk', sw: ['#ebe5ef', '#c9bcdc', '#2b2437', '#c99a45'] },
];

// Official, user-initiated links only — no audio is downloaded or embedded automatically.
const DEFAULT_SONGS = [
  { title: 'Sanctuary', artist: 'Joji', links: [['Spotify', 'https://open.spotify.com/search/Sanctuary%20Joji'], ['YouTube Music', 'https://music.youtube.com/search?q=Sanctuary%20Joji']] },
  { title: 'Teenage Dirtbag', artist: 'version to be chosen', links: [['Spotify', 'https://open.spotify.com/search/Teenage%20Dirtbag'], ['YouTube Music', 'https://music.youtube.com/search?q=Teenage%20Dirtbag']] },
];

function fmtBytes(n: number) {
  if (n < 1024 * 1024) return (n / 1024).toFixed(0) + ' KB';
  if (n < 1024 ** 3) return (n / 1024 / 1024).toFixed(1) + ' MB';
  return (n / 1024 ** 3).toFixed(2) + ' GB';
}

interface BIPEvent extends Event {
  prompt: () => Promise<void>;
}
let deferredInstall: BIPEvent | null = null;
window.addEventListener('beforeinstallprompt', (e) => {
  e.preventDefault();
  deferredInstall = e as BIPEvent;
});

export default function Preferences() {
  const s = useSettings();
  const pack = usePrivate((x) => x.pack);
  const install = usePrivate((x) => x.install);
  const [est, setEst] = useState({ usage: 0, quota: 0, persisted: false });
  const [incRenders, setIncRenders] = useState(false);
  const [sealBackup, setSealBackup] = useState(false);
  const [pass, setPass] = useState('');
  const [pendingFile, setPendingFile] = useState<{ file: File; kind: 'backup' | 'pack' } | null>(null);
  const [filePass, setFilePass] = useState('');
  const [busy, setBusy] = useState(false);
  const standalone = window.matchMedia?.('(display-mode: standalone)').matches;

  useEffect(() => {
    storageEstimate().then(setEst);
  }, []);

  const openPack = async (file: File, passphrase?: string) => {
    let raw = JSON.parse(await file.text());
    if (raw?.format === 'until-real-ones/sealed') {
      if (!passphrase) return setPendingFile({ file, kind: 'pack' });
      raw = JSON.parse(fromUtf8(await inflate(await unseal(raw as Sealed, passphrase), 400 * 1024 * 1024)));
    }
    const p = sanitizePack(raw);
    const r = await install(p);
    toast(`Your gift pack is open${p.recipientName ? `, ${p.recipientName}` : ''}. ${r.letters} letters, ${r.memories} memories, ${r.gifts} bouquets.`);
    sfx('chime');
  };
  const openBackup = async (file: File, passphrase?: string) => {
    try {
      const b = await readBackup(file, passphrase);
      const r = await restoreBackup(b);
      if (b.settings && !localStorage.getItem('urw.settings.v1')) localStorage.setItem('urw.settings.v1', b.settings);
      toast(`Restored ${r.bouquets} bouquets, ${r.letters} letters, ${r.memories} memories, ${r.photos} photos.${r.skipped ? ` ${r.skipped} items were skipped.` : ''}`);
      storageEstimate().then(setEst);
    } catch (e) {
      if ((e as { sealed?: boolean }).sealed) setPendingFile({ file, kind: 'backup' });
      else throw e;
    }
  };
  void openSealed;

  return (
    <div className="page">
      <header className="page-head">
        <div>
          <p className="eyebrow">Preferences</p>
          <h1 className="display">Make it feel right</h1>
        </div>
      </header>
      <div className="prefs">
        <section className="panel">
          <h2 className="serif">Theme</h2>
          <div className="theme-cards">
            {THEMES.map((t) => (
              <button key={t.id} className="theme-card" aria-pressed={s.theme === t.id} onClick={() => s.set({ theme: t.id })}>
                <span className="sw">
                  {t.sw.map((c) => (
                    <span key={c} style={{ background: c }} />
                  ))}
                </span>
                <span className="nm">{t.name}</span>
              </button>
            ))}
          </div>
          <p className="hint">Themes change the room, not the flowers — a bouquet keeps its true colours in every theme.</p>
        </section>

        <section className="panel">
          <h2 className="serif">Flowers & rendering</h2>
          <label className="pref-row">
            <span>Quality</span>
            <select className="select" value={s.quality} onChange={(e) => s.set({ quality: e.target.value as never })}>
              <option value="auto">Automatic (decides for this device)</option>
              <option value="high">High — shadows, gentle sway, fine detail</option>
              <option value="performance">Performance — lighter, for phones and older laptops</option>
            </select>
          </label>
          <label className="pref-row">
            <span>Default view</span>
            <select className="select" value={s.renderMode} onChange={(e) => s.set({ renderMode: e.target.value as never })}>
              <option value="3d">3D</option>
              <option value="illustrated">Illustrated (2.5D)</option>
            </select>
          </label>
          <label className="pref-row">
            <span>Illustration style</span>
            <select className="select" value={s.illustration} onChange={(e) => s.set({ illustration: e.target.value as never })}>
              <option value="watercolour">Watercolour</option>
              <option value="ink">Botanical ink</option>
              <option value="vintage">Vintage botanical plate</option>
            </select>
          </label>
        </section>

        <section className="panel">
          <h2 className="serif">Motion & sound</h2>
          <label className="pref-row">
            <span>Animation</span>
            <select className="select" value={s.motion} onChange={(e) => s.set({ motion: e.target.value as never })}>
              <option value="system">Follow my device</option>
              <option value="full">Full</option>
              <option value="reduced">Reduced</option>
            </select>
          </label>
          <label className="toggle">
            <input type="checkbox" checked={s.cinematic} onChange={(e) => s.set({ cinematic: e.target.checked })} /> Let bouquets settle in with a little flourish
          </label>
          <label className="toggle">
            <input type="checkbox" checked={s.introOnEveryVisit} onChange={(e) => s.set({ introOnEveryVisit: e.target.checked })} /> Show the envelope each time I visit
          </label>
          <button className="btn small" style={{ justifySelf: 'start' }} onClick={() => window.dispatchEvent(new Event('replay-entrance'))}>
            Replay the envelope
          </button>
          <label className="toggle">
            <input type="checkbox" checked={s.sound} onChange={(e) => s.set({ sound: e.target.checked })} /> Soft sound effects (paper, ribbon, a small chime)
          </label>
          {s.sound && (
            <label className="pref-row">
              <span>Volume</span>
              <input type="range" min={0} max={1} step={0.05} value={s.volume} onChange={(e) => s.set({ volume: +e.target.value })} onPointerUp={() => sfx('chime')} />
            </label>
          )}
          <p className="hint">There is no background music. Songs open in a music app only when you choose them.</p>
        </section>

        <section className="panel">
          <h2 className="serif">Two songs</h2>
          {(pack?.songs?.length ? pack.songs.map((x) => ({ title: x.title, artist: x.artist, links: [['Listen', x.url]] })) : DEFAULT_SONGS).map((song) => (
            <div className="song" key={song.title}>
              <div>
                <div className="serif">{song.title}</div>
                <div className="hint">{song.artist}</div>
              </div>
              <div className="row">
                {song.links.map(([label, url]) => (
                  <a key={url} className="btn small" href={url} target="_blank" rel="noopener noreferrer">
                    {label} ↗
                  </a>
                ))}
              </div>
            </div>
          ))}
          <p className="hint">Opens the official music service in a new tab.</p>
        </section>

        <section className="panel">
          <h2 className="serif">A private gift pack</h2>
          {pack ? <p>Your personal pack is open on this device{pack.recipientName ? ` — for ${pack.recipientName}` : ''}. Opening a newer pack adds its letters, memories and bouquets.</p> : <p>If you were given a private gift pack file, open it here. Its letters, photographs and bouquets are stored only on this device.</p>}
          <label className="btn small" style={{ justifySelf: 'start' }}>
            Open a gift pack…
            <input
              type="file"
              accept=".json,.giftpack,application/json"
              hidden
              onChange={async (e) => {
                const f = e.target.files?.[0];
                e.target.value = '';
                if (!f) return;
                try {
                  await openPack(f);
                } catch (err) {
                  toast((err as Error).message, 'error');
                }
              }}
            />
          </label>
          <p className="hint">
            Preparing a pack for someone? <a href={href('/setup')}>Open the pack workshop</a>.
          </p>
        </section>

        <section className="panel">
          <h2 className="serif">Keeping things safe</h2>
          <div className="storage-bar" aria-hidden="true">
            <span style={{ width: est.quota ? `${Math.min(100, (est.usage / est.quota) * 100)}%` : '0%' }} />
          </div>
          <p className="hint">
            Using {fmtBytes(est.usage)}
            {est.quota ? ` of about ${fmtBytes(est.quota)} available to this site` : ''}. {est.persisted ? 'This browser has agreed to keep this data unless you remove it.' : 'The browser may clear this data under storage pressure.'}
          </p>
          {!est.persisted && (
            <button
              className="btn small"
              style={{ justifySelf: 'start' }}
              onClick={async () => {
                const ok = await requestPersistence();
                toast(ok ? 'The browser will keep your flowers.' : 'The browser declined for now — keep a backup to be safe.');
                storageEstimate().then(setEst);
              }}
            >
              Ask the browser to keep my data
            </button>
          )}
          <div className="prose">
            <ul>
              <li>Everything is stored in this browser, on this device only. Other browsers, devices and private windows won't see it.</li>
              <li>Clearing this site's data (or the browser's history and site data) removes it. A backup file is the only way to bring it back.</li>
              <li>Anyone using this browser profile can open what's here. This is a gift, not a vault.</li>
            </ul>
          </div>
          <label className="toggle">
            <input type="checkbox" checked={incRenders} onChange={(e) => setIncRenders(e.target.checked)} /> Include saved photographs of bouquets (larger file)
          </label>
          <label className="toggle">
            <input type="checkbox" checked={sealBackup} onChange={(e) => setSealBackup(e.target.checked)} /> Seal the backup with a passphrase
          </label>
          {sealBackup && <input className="input" type="password" autoComplete="new-password" value={pass} onChange={(e) => setPass(e.target.value)} placeholder="Passphrase (at least 6 characters)" />}
          <div className="row">
            <button
              className="btn primary small"
              disabled={busy || (sealBackup && pass.length < 6)}
              onClick={async () => {
                setBusy(true);
                try {
                  const blob = await exportBackup({ includeRenders: incRenders, passphrase: sealBackup ? pass : undefined });
                  downloadBlob(blob, `atelier-backup-${new Date().toISOString().slice(0, 10)}${sealBackup ? '.sealed' : ''}.json`);
                } catch (e) {
                  toast((e as Error).message, 'error');
                } finally {
                  setBusy(false);
                }
              }}
            >
              Download a backup
            </button>
            <label className="btn small">
              Restore from a backup…
              <input
                type="file"
                accept=".json,application/json"
                hidden
                onChange={async (e) => {
                  const f = e.target.files?.[0];
                  e.target.value = '';
                  if (!f) return;
                  try {
                    await openBackup(f);
                  } catch (err) {
                    toast((err as Error).message, 'error');
                  }
                }}
              />
            </label>
          </div>
          <p className="hint">Restoring adds what's missing and updates older copies. It never deletes anything already here.</p>
        </section>

        <section className="panel">
          <h2 className="serif">On your home screen</h2>
          {standalone ? (
            <p>You're using the installed version. It works offline for everything already saved here.</p>
          ) : (
            <>
              <p>Add the atelier to your home screen to open it like an app — and offline, too.</p>
              <button
                className="btn small"
                style={{ justifySelf: 'start' }}
                onClick={async () => {
                  if (deferredInstall) {
                    await deferredInstall.prompt();
                    deferredInstall = null;
                  } else toast('Your browser doesn’t offer one-tap install here. On iPhone or iPad: Share → “Add to Home Screen”. On Android Chrome: menu → “Install app”.');
                }}
              >
                Add to home screen
              </button>
            </>
          )}
        </section>
      </div>

      {pendingFile && (
        <Modal
          title="This file is sealed"
          onClose={() => setPendingFile(null)}
          actions={
            <>
              <button className="btn ghost" onClick={() => setPendingFile(null)}>
                Cancel
              </button>
              <button
                className="btn primary"
                disabled={!filePass || busy}
                onClick={async () => {
                  setBusy(true);
                  try {
                    if (pendingFile.kind === 'pack') await openPack(pendingFile.file, filePass);
                    else await openBackup(pendingFile.file, filePass);
                    setPendingFile(null);
                    setFilePass('');
                  } catch (e) {
                    toast((e as Error).message, 'error');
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
          <input className="input" type="password" autoFocus value={filePass} onChange={(e) => setFilePass(e.target.value)} placeholder="Passphrase" />
        </Modal>
      )}
    </div>
  );
}
