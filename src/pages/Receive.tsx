import { useEffect, useState } from 'react';
import { readShareLink } from '../sharing/gift';
import type { BouquetDoc } from '../bouquet/schema';
import { saveBouquet } from '../persistence/db';
import { BouquetView } from './Atelier';
import { navigate } from '../app/router';
import { toast } from '../app/ui';
import { GiftImport, summary } from './Collection';
import { drawCard } from '../render2d/card';
import { sfx } from '../audio/sfx';

function CardImage({ doc }: { doc: BouquetDoc }) {
  const [src, setSrc] = useState('');
  useEffect(() => {
    const c = document.createElement('canvas');
    c.width = 520;
    c.height = 640;
    const ctx = c.getContext('2d')!;
    document.fonts?.ready.then(() => {
      drawCard(ctx, doc.card, 30, 30, 460, 560, -0.02);
      setSrc(c.toDataURL('image/png'));
    });
  }, [doc]);
  return src ? <img src={src} alt={`Card: ${doc.card.text}`} style={{ width: 'min(300px, 100%)' }} /> : null;
}

export default function Receive({ payload }: { payload: string }) {
  const [doc, setDoc] = useState<BouquetDoc | null>(null);
  const [err, setErr] = useState('');
  const [kept, setKept] = useState(false);
  const [reveal, setReveal] = useState(0);

  useEffect(() => {
    if (!payload) return;
    readShareLink(payload)
      .then((d) => {
        setDoc(d);
        setReveal(performance.now() + 400);
        sfx('paper');
      })
      .catch((e) => setErr((e as Error).message));
  }, [payload]);

  if (!payload || err)
    return (
      <div className="page">
        <header className="page-head">
          <div>
            <p className="eyebrow">A gift</p>
            <h1 className="display">{err ? 'This gift could not be opened' : 'Open a gift'}</h1>
            <p>{err || 'If someone sent you a .bouquet file, open it here.'}</p>
          </div>
        </header>
        <GiftImport onDone={() => navigate('/collection?tab=received')} />
      </div>
    );
  if (!doc) return <div className="page-loading" />;
  return (
    <div className="receive">
      <div className="hero-stage">
        <BouquetView doc={doc} reveal={reveal} />
      </div>
      <div className="hero-copy">
        <p className="eyebrow">{doc.meta.from ? `From ${doc.meta.from}` : 'Someone sent you flowers'}</p>
        <h1 className="display hero-title">{doc.name}</h1>
        <p className="hint">{summary(doc, 6)}</p>
        {doc.card.text && <CardImage doc={doc} />}
        <div className="hero-actions">
          <button
            className="btn primary"
            disabled={kept}
            onClick={async () => {
              try {
                await saveBouquet({ ...doc, meta: { ...doc.meta, origin: 'received' } });
                setKept(true);
                toast('Kept in your collection, under “Flowers for you”.');
                sfx('chime');
              } catch (e) {
                toast((e as Error).message, 'error');
              }
            }}
          >
            {kept ? 'Kept ✓' : 'Keep these flowers'}
          </button>
          <button className="btn" onClick={() => navigate('/collection?tab=received')}>
            My collection
          </button>
        </div>
        <p className="hint">This bouquet was carried inside the link itself. Keeping it saves a copy on this device.</p>
      </div>
    </div>
  );
}
