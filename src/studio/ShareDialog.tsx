import { useState } from 'react';
import { Modal, toast } from '../app/ui';
import type { BouquetDoc } from '../bouquet/schema';
import { makeShareLink, makeGiftFile } from '../sharing/gift';
import { downloadBlob, safeFileName } from '../render3d/exporter';
import { saveBouquet } from '../persistence/db';
import { cloneBouquet } from '../bouquet/schema';
import { sfx } from '../audio/sfx';

export default function ShareDialog({ doc, onClose }: { doc: BouquetDoc; onClose: () => void }) {
  const [from, setFrom] = useState('');
  const [includeCard, setIncludeCard] = useState(false);
  const [includeMessages, setIncludeMessages] = useState(false);
  const [includePhotos, setIncludePhotos] = useState(false);
  const [sealIt, setSealIt] = useState(false);
  const [pass, setPass] = useState('');
  const [link, setLink] = useState<{ url: string; tooLong: boolean } | null>(null);
  const [busy, setBusy] = useState(false);
  const hasPhotos = doc.accessories.some((a) => a.photoId);
  const hasMessages = doc.stems.some((s) => s.message);
  const hasCard = !!doc.card.text;
  const privateInLink = includeCard || includeMessages;

  const record = async () => {
    try {
      await saveBouquet(cloneBouquet(doc, { meta: { ...doc.meta, origin: 'sent', to: undefined } }));
    } catch {
      /* the gift itself still works */
    }
  };

  return (
    <Modal title="Send this bouquet" wide onClose={onClose} actions={<button className="btn ghost" onClick={onClose}>Done</button>}>
      <p className="hint">Two ways to send flowers. Neither goes through any server: you pass the link or file on yourself, in whatever app you already use.</p>
      <label className="field">
        Signed (optional)
        <input className="input" maxLength={60} value={from} onChange={(e) => setFrom(e.target.value)} placeholder="How the gift should say it's from" />
      </label>
      <div className="share-grid">
        <section className="share-card">
          <h3 className="serif">A link</h3>
          <p>Best for a quick bouquet. The arrangement is folded into the link itself.</p>
          {hasCard && (
            <label className="toggle">
              <input type="checkbox" checked={includeCard} onChange={(e) => setIncludeCard(e.target.checked)} /> Include the card message
            </label>
          )}
          {hasMessages && (
            <label className="toggle">
              <input type="checkbox" checked={includeMessages} onChange={(e) => setIncludeMessages(e.target.checked)} /> Include hidden flower messages
            </label>
          )}
          {privateInLink && <p className="warn">Anyone who gets hold of this link can read what's in it. For private words, a sealed gift file is safer.</p>}
          {hasPhotos && <p className="hint">Photographs are never put in links.</p>}
          <button
            className="btn primary"
            disabled={busy}
            onClick={async () => {
              setBusy(true);
              try {
                const l = await makeShareLink(doc, { includeCard, includeMessages, from });
                setLink(l);
                if (!l.tooLong) {
                  try {
                    await navigator.clipboard.writeText(l.url);
                    toast('Link copied.');
                  } catch {
                    /* show it for manual copy */
                  }
                  record();
                  sfx('chime');
                }
              } catch (e) {
                toast((e as Error).message, 'error');
              } finally {
                setBusy(false);
              }
            }}
          >
            Create link
          </button>
          {link &&
            (link.tooLong ? (
              <p className="warn">This bouquet is too large for a comfortable link. Please send it as a gift file instead.</p>
            ) : (
              <div className="link-box">
                <input className="input" readOnly value={link.url} onFocus={(e) => e.target.select()} aria-label="Gift link" />
                {'share' in navigator && (
                  <button className="btn small" onClick={() => navigator.share({ title: 'Flowers for you', url: link.url }).catch(() => {})}>
                    Share…
                  </button>
                )}
              </div>
            ))}
        </section>
        <section className="share-card">
          <h3 className="serif">A gift file</h3>
          <p>A small <code>.bouquet</code> file. It can carry the card, hidden messages and photographs, and can be sealed with a passphrase.</p>
          {hasCard && (
            <label className="toggle">
              <input type="checkbox" checked={includeCard} onChange={(e) => setIncludeCard(e.target.checked)} /> Include the card message
            </label>
          )}
          {hasMessages && (
            <label className="toggle">
              <input type="checkbox" checked={includeMessages} onChange={(e) => setIncludeMessages(e.target.checked)} /> Include hidden flower messages
            </label>
          )}
          {hasPhotos && (
            <label className="toggle">
              <input type="checkbox" checked={includePhotos} onChange={(e) => setIncludePhotos(e.target.checked)} /> Include photographs
            </label>
          )}
          <label className="toggle">
            <input type="checkbox" checked={sealIt} onChange={(e) => setSealIt(e.target.checked)} /> Seal with a passphrase
          </label>
          {sealIt && (
            <>
              <input className="input" type="password" autoComplete="new-password" value={pass} onChange={(e) => setPass(e.target.value)} placeholder="A passphrase only the two of you know" />
              <p className="hint">Encrypted in this browser (AES-GCM, key derived with PBKDF2). Send the passphrase separately, never in the same message as the file. If it's forgotten, the gift cannot be opened.</p>
            </>
          )}
          <button
            className="btn primary"
            disabled={busy || (sealIt && pass.length < 6)}
            onClick={async () => {
              setBusy(true);
              try {
                const blob = await makeGiftFile(doc, { includeCard, includeMessages, includePhotos, from, passphrase: sealIt ? pass : undefined });
                downloadBlob(blob, `${safeFileName(doc.name)}${sealIt ? '.sealed' : ''}.bouquet`);
                record();
                sfx('chime');
              } catch (e) {
                toast((e as Error).message, 'error');
              } finally {
                setBusy(false);
              }
            }}
          >
            {sealIt && pass.length < 6 ? 'Passphrase: at least 6 characters' : 'Download gift file'}
          </button>
        </section>
      </div>
    </Modal>
  );
}
