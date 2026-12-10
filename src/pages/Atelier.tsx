import { useEffect, useMemo, useRef, useState } from 'react';
import { Stage, webglAvailable } from '../render3d/Stage';
import { usePrivate, giftBouquet, PUBLIC_DEFAULTS, dayIndex, todaysSpecial } from '../private/content';
import { useSettings, qualityProfile, prefersReducedMotion, resolvedTheme } from '../app/settings';
import { FLOWERS } from '../catalog/flowers';
import { Thumb } from '../studio/CatalogPanel';
import { href, navigate } from '../app/router';
import { useStudio } from '../bouquet/studioStore';
import { MOODS, moodBouquet, surpriseBouquet, TEMPLATES, buildFromTemplate } from '../bouquet/recipes';
import { listBouquets, saveBouquet } from '../persistence/db';
import { bouquetThumb } from '../render3d/bouquetThumbs';
import { FLOWER_BY_ID } from '../catalog/flowers';
import { newBouquet, uid, type BouquetDoc } from '../bouquet/schema';
import { Modal, toast, Icon } from '../app/ui';
import IllustratedBouquet from '../render2d/IllustratedBouquet';
import { sfx } from '../audio/sfx';
import Letter from './Letter';
import { SKY_LIGHTING } from '../app/constants';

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
  // "themed" bouquets have no backdrop of their own: they stand in the sky behind the page
  const themedBd = themed || doc.scene.backdrop === 'transparent' ? ['transparent', SKY_LIGHTING[theme]] : undefined;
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
      <section className="hero" aria-labelledby="hero-title">
        <div className="hero-stage">
          <BouquetView themed doc={gift} reveal={reveal} onTapFlower={(id) => {
            const m = gift.stems.find((s) => s.uid === id)?.message;
            if (m) {
              setNote(m);
              sfx('chime');
            }
          }} />
        </div>
        <div className="hero-copy">
          {special && <p className="eyebrow">{special.label}</p>}
          <h1 className="display hero-title" id="hero-title">
            {gift.name}
          </h1>
          <p className="hero-sub">{special?.message ?? 'Sunflowers, your favourite. Young ones follow the sun across the sky; grown ones settle facing the sunrise.'}</p>
          {name && <p className="hero-for">For {name}</p>}
          <div className="hero-actions">
            <button className="btn gold" onClick={() => (setLetterOpen(true), sfx('envelope'))}>
              Read the letter
            </button>
            <a className="text-link" href={href(`/studio?open=${encodeURIComponent(gift.id)}`)} onClick={async (e) => {
              e.preventDefault();
              await saveBouquet(gift).catch(() => {});
              navigate(`/studio?copy=${encodeURIComponent(gift.id)}`);
            }}>
              Make one of your own
            </a>
          </div>
          {gift.stems.some((s) => s.message) && <p className="hero-hint">Some of these flowers are holding a note. Touch them to read it.</p>}
        </div>
      </section>

      <section className="today" aria-labelledby="today-title">
        <div className="today-flower">
          <Thumb def={today} size={300} />
        </div>
        <div className="today-copy">
          <p className="eyebrow">Today's flower</p>
          <h2 className="display today-name" id="today-title">{today.name}</h2>
          <p className="latin">{today.latin}</p>
          <p className="today-desc">{today.description} Said to mean {joinWords(today.meanings.slice(0, 2))}.</p>
          <p className="today-msg">{dailyMsg}</p>
          <div className="row">
            <button className="btn" onClick={() => addToStudio(today.id, today.colors[0].hex)}>
              <Icon.plus /> Add to a bouquet
            </button>
            <button className="btn ghost" aria-pressed={fav.includes(today.id)} onClick={() => toggleFav(today.id)}>
              <Icon.heart filled={fav.includes(today.id)} /> {fav.includes(today.id) ? 'In your favourites' : 'Add to favourites'}
            </button>
          </div>
        </div>
      </section>

      <section className="just-because" aria-labelledby="jb-title">
        <h2 className="display" id="jb-title">Flowers for no reason at all</h2>
        <p>Whenever you want some, here is a bouquet, made fresh each time.</p>
        <button className="btn gold" onClick={justBecause}>
          Flowers, please
        </button>
      </section>

      <section className="moods" aria-labelledby="moods-title">
        <h2 className="section-title" id="moods-title">Flowers for how you feel</h2>
        <ul className="mood-list">
          {MOODS.map((m) => (
            <li key={m.id}>
              <button
                className="mood"
                onClick={() => {
                  const d = moodBouquet(m, Math.floor(Math.random() * 1e9));
                  useStudio.getState().load(d);
                  navigate('/studio');
                }}
              >
                <span className="mood-flowers" aria-hidden="true">
                  {m.favour.slice(0, 3).map((id) => {
                    const def = FLOWER_BY_ID.get(id);
                    return def ? <Thumb key={id} def={def} size={64} /> : null;
                  })}
                </span>
                <span className="mood-name">{m.name}</span>
                <span className="mood-line">{m.line}</span>
              </button>
            </li>
          ))}
        </ul>
      </section>

      <section className="starts" aria-labelledby="starts-title">
        <h2 className="section-title" id="starts-title">Or begin from one of these</h2>
        <ul className="start-list">
          {TEMPLATES.slice(1, 6).map((t) => (
            <li key={t.id}>
              <button
                className="start"
                onClick={() => {
                  useStudio.getState().load(buildFromTemplate(t, Math.floor(Math.random() * 1e9)));
                  navigate('/studio');
                }}
              >
                <TemplatePortrait id={t.id} />
                <span className="start-name">{t.name}</span>
                <span className="start-note">{t.note}</span>
              </button>
            </li>
          ))}
        </ul>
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

function joinWords(w: string[]) {
  return w.length < 2 ? (w[0] ?? '') : w.slice(0, -1).join(', ') + ' and ' + w[w.length - 1];
}

/** A small portrait of a starter bouquet, rendered once when it scrolls into view. */
function TemplatePortrait({ id }: { id: string }) {
  const theme = resolvedTheme(useSettings((s) => s.theme));
  const [src, setSrc] = useState('');
  const ref = useRef<HTMLSpanElement>(null);
  useEffect(() => {
    const el = ref.current;
    const t = TEMPLATES.find((x) => x.id === id);
    if (!el || !t) return;
    let alive = true;
    const io = new IntersectionObserver((ents) => {
      if (!ents.some((e) => e.isIntersecting)) return;
      io.disconnect();
      const doc = buildFromTemplate(t, 7);
      doc.id = 'tpl-' + t.id + '-' + theme;
      doc.scene = { backdrop: 'transparent', lighting: SKY_LIGHTING[theme] };
      bouquetThumb(doc).then((u) => alive && setSrc(u));
    }, { rootMargin: '300px' });
    io.observe(el);
    return () => {
      alive = false;
      io.disconnect();
    };
  }, [id, theme]);
  return <span ref={ref} className="start-portrait">{src && <img src={src} alt="" draggable={false} />}</span>;
}
