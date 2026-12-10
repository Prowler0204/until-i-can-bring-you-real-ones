import { useEffect, useMemo, useState } from 'react';
import { Stage, webglAvailable } from '../render3d/Stage';
import { usePrivate, giftBouquet, PUBLIC_DEFAULTS, dayIndex, todaysSpecial } from '../private/content';
import { useSettings, qualityProfile, prefersReducedMotion, resolvedTheme } from '../app/settings';
import { FLOWERS } from '../catalog/flowers';
import { Thumb } from '../studio/CatalogPanel';
import { href, navigate } from '../app/router';
import { useStudio } from '../bouquet/studioStore';
import { MOODS, moodBouquet, surpriseBouquet, TEMPLATES, buildFromTemplate } from '../bouquet/recipes';
import { listBouquets, saveBouquet } from '../persistence/db';
import { newBouquet, uid, type BouquetDoc } from '../bouquet/schema';
import { Modal, toast, Icon } from '../app/ui';
import IllustratedBouquet from '../render2d/IllustratedBouquet';
import { sfx } from '../audio/sfx';
import Letter from './Letter';

/** Generic, sender-neutral lines; the private pack replaces these with personal ones. */
// flowers whose traditional meanings are mournful or unkind are left out of the daily rotation
const NOT_DAILY = new Set(['fritillaria', 'foxglove', 'columbine', 'oriental-poppy', 'morning-glory', 'hellebore']);
const DAILY_POOL = FLOWERS.filter((f) => !NOT_DAILY.has(f.id));
function dailyFlower(date = new Date()) {
  const { hash } = dayIndex(date);
  return DAILY_POOL[hash % DAILY_POOL.length];
}

function BouquetView({ doc, reveal, onTapFlower, autoRotate, themed }: { doc: BouquetDoc; reveal?: number; onTapFlower?: (uid: string) => void; autoRotate?: boolean; themed?: boolean }) {
  const settings = useSettings();
  const theme = resolvedTheme(settings.theme);
  const themedBd = themed ? { daylight: ['atelier', 'atelier'], midnight: ['observatory', 'observatory'], dusk: ['lavender', 'dusk'] }[theme] : undefined;
  const q = qualityProfile(settings.quality);
  const reduced = prefersReducedMotion(settings.motion);
  if (!webglAvailable() || settings.renderMode === 'illustrated') return <IllustratedBouquet doc={doc} style={settings.illustration} onSelect={(id) => id && onTapFlower?.(id)} exportable={false} />;
  return (
    <Stage
      doc={doc}
      detail={q.detail}
      shadows={q.shadows}
      shadowMap={q.shadowMap}
      dpr={q.dpr}
      sway={q.sway}
      glass={q.glass}
      interactive={!!onTapFlower}
      onFlowerTap={onTapFlower}
      camera="front"
      backdrop={themedBd?.[0]}
      lighting={themedBd?.[1]}
      reveal={settings.cinematic && !reduced ? reveal : 0}
      reducedMotion={reduced}
      autoRotate={autoRotate}
      ariaLabel={`${doc.name}: a bouquet of ${doc.stems.length} stems`}
    />
  );
}
export { BouquetView };

export default function Atelier() {
  const pack = usePrivate((s) => s.pack);
  const loaded = usePrivate((s) => s.loaded);
  const fav = useSettings((s) => s.favourites);
  const toggleFav = useSettings((s) => s.toggleFavourite);
  const gift = useMemo(() => giftBouquet(pack), [pack]);
  const [reveal] = useState(() => performance.now() + 300);
  const [letterOpen, setLetterOpen] = useState(false);
  const [note, setNote] = useState<string | null>(null);
  const [surprise, setSurprise] = useState<BouquetDoc | null>(null);
  const today = dailyFlower();
  const { hash } = dayIndex();
  const msgs = pack?.dailyMessages?.length ? pack.dailyMessages : PUBLIC_DEFAULTS.dailyMessages;
  const dailyMsg = msgs[hash % msgs.length];
  const special = todaysSpecial(pack);
  const name = pack?.recipientName;
  const letter = pack?.openingLetter ?? PUBLIC_DEFAULTS.openingLetter;

  useEffect(() => {
    if (!loaded) return;
    // the gift always lives in her collection, too
    listBouquets(true).then((all) => {
      if (!all.some((b) => b.meta.origin === 'gift' && b.name === gift.name)) saveBouquet({ ...gift, id: gift.id || uid() }).catch(() => {});
    });
  }, [loaded, gift]);

  const justBecause = async () => {
    const saved = (await listBouquets()).filter((b) => b.meta.origin === 'gift' || b.meta.origin === 'received');
    const seed = Math.floor(Math.random() * 1e9);
    const pick = saved.length && Math.random() < 0.5 ? { ...saved[seed % saved.length] } : surpriseBouquet(seed);
    setSurprise({ ...pick, name: pick.name || 'Just because' });
    sfx('paper');
  };

  const addToStudio = (id: string, color: string) => {
    const st = useStudio.getState();
    if (!st.doc.stems.length) st.load(newBouquet({ name: 'A new bouquet' }));
    st.addStem(id, color);
    navigate('/studio');
  };

  return (
    <div className="atelier">
      <section className="hero">
        <div className="hero-stage">
          <BouquetView themed doc={gift} reveal={reveal} onTapFlower={(id) => {
            const m = gift.stems.find((s) => s.uid === id)?.message;
            if (m) {
              setNote(m);
              sfx('chime');
            }
          }} />
          {gift.stems.some((s) => s.message) && <p className="hero-hint">Some of these flowers are holding something. Touch them.</p>}
        </div>
        <div className="hero-copy">
          <p className="eyebrow">{special ? special.label : 'Waiting at the door'}</p>
          <h1 className="display hero-title">
            {gift.name}
            <span className="script hero-for">{name ? `for ${name}` : 'for you'}</span>
          </h1>
          <p className="hero-sub serif">{special?.message ?? 'Sunflowers, your favourite. Young ones follow the sun across the sky; grown ones settle facing the sunrise.'}</p>
          <div className="hero-actions">
            <button className="btn primary" onClick={() => (setLetterOpen(true), sfx('envelope'))}>
              <Icon.letter /> Read the letter
            </button>
            <a className="btn" href={href(`/studio?open=${encodeURIComponent(gift.id)}`)} onClick={async (e) => {
              e.preventDefault();
              await saveBouquet(gift).catch(() => {});
              navigate(`/studio?copy=${encodeURIComponent(gift.id)}`);
            }}>
              Make one of your own
            </a>
          </div>
        </div>
      </section>

      <section className="home-grid">
        <article className="panel daily">
          <p className="eyebrow">Today's flower</p>
          <div className="daily-body">
            <Thumb def={today} size={168} />
            <div>
              <h2 className="display daily-name">{today.name}</h2>
              <p className="latin">{today.latin}</p>
              <p className="daily-meaning">
                <span className="eyebrow">Said to mean</span> {today.meanings.slice(0, 2).join(', ')}
              </p>
              <p className="daily-msg serif">{dailyMsg}</p>
              <div className="row">
                <button className="btn small" onClick={() => addToStudio(today.id, today.colors[0].hex)}>
                  <Icon.plus /> Add to a bouquet
                </button>
                <button className="btn small ghost" aria-pressed={fav.includes(today.id)} onClick={() => toggleFav(today.id)}>
                  <Icon.heart filled={fav.includes(today.id)} /> {fav.includes(today.id) ? 'A favourite' : 'Favourite'}
                </button>
              </div>
            </div>
          </div>
          <p className="hint">{today.description}</p>
        </article>

        <article className="panel just-because">
          <p className="eyebrow">Whenever you want flowers</p>
          <h2 className="display">Just because</h2>
          <p className="serif">No occasion needed. A bouquet, right now.</p>
          <button className="btn gold" onClick={justBecause}>
            <Icon.sparkle /> Flowers, please
          </button>
        </article>

        <article className="panel moods">
          <p className="eyebrow">How are you feeling?</p>
          <div className="mood-list">
            {MOODS.map((m) => (
              <button
                key={m.id}
                className="mood"
                onClick={() => {
                  const d = moodBouquet(m, Math.floor(Math.random() * 1e9));
                  useStudio.getState().load(d);
                  navigate('/studio');
                }}
              >
                <span className="serif">{m.name}</span>
                <em>{m.line}</em>
              </button>
            ))}
          </div>
        </article>

        <article className="panel starts">
          <p className="eyebrow">Begin from</p>
          <div className="mood-list">
            {TEMPLATES.slice(1, 6).map((t) => (
              <button
                key={t.id}
                className="mood"
                onClick={() => {
                  useStudio.getState().load(buildFromTemplate(t, Math.floor(Math.random() * 1e9)));
                  navigate('/studio');
                }}
              >
                <span className="serif">{t.name}</span>
                <em>{t.note}</em>
              </button>
            ))}
          </div>
        </article>
      </section>

      {letterOpen && <Letter title={letter.title} body={letter.body} signoff={letter.signoff} from={pack?.senderName} onClose={() => setLetterOpen(false)} placeholder={!pack?.openingLetter} />}
      {note && (
        <Modal title="A note tucked in the stems" onClose={() => setNote(null)} actions={<button className="btn primary" onClick={() => setNote(null)}>Keep it close</button>}>
          <p className="serif note-text">{note}</p>
        </Modal>
      )}
      {surprise && (
        <Modal
          title={surprise.name}
          wide
          onClose={() => setSurprise(null)}
          actions={
            <>
              <button className="btn ghost" onClick={justBecause}>
                Another
              </button>
              <button
                className="btn primary"
                onClick={async () => {
                  await saveBouquet({ ...surprise, id: uid(), meta: { ...surprise.meta, origin: surprise.meta.origin === 'made' ? 'made' : surprise.meta.origin } });
                  toast('Kept in your collection.');
                  setSurprise(null);
                }}
              >
                Keep it
              </button>
            </>
          }
        >
          <div className="surprise-stage">
            <BouquetView doc={surprise} reveal={performance.now()} autoRotate />
          </div>
        </Modal>
      )}
    </div>
  );
}
