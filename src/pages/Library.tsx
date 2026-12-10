import { useMemo, useState } from 'react';
import CatalogPanel, { isFlower, type AnyDef } from '../studio/CatalogPanel';
import { FLOWERS, FLOWER_BY_ID } from '../catalog/flowers';
import { GREENERY } from '../catalog/greenery';
import { CATEGORY_LABELS } from '../catalog/colour';
import { Modal, Icon } from '../app/ui';
import { newBouquet, stemFor } from '../bouquet/schema';
import { useStudio } from '../bouquet/studioStore';
import { navigate, href } from '../app/router';
import { useSettings } from '../app/settings';
import { BouquetView } from './Atelier';
import { GREENERY_BY_ID } from '../catalog/greenery';

const ROLE: Record<string, string> = { focal: 'Focal flower', secondary: 'Supporting bloom', line: 'Line / height', filler: 'Filler & texture' };

function Detail({ def, onClose, onOpen }: { def: AnyDef; onClose: () => void; onOpen: (d: AnyDef) => void }) {
  const [color, setColor] = useState(def.colors[0].hex);
  const fav = useSettings((s) => s.favourites.includes(def.id));
  const toggle = useSettings((s) => s.toggleFavourite);
  const doc = useMemo(() => {
    const d = newBouquet({ name: def.name, style: 'minimal', seed: 3 });
    d.stems = [{ ...stemFor(def.id, color, 0), rot: 0.4 }];
    d.wrap = null;
    d.ribbon = { ...d.ribbon, bow: 'none' };
    d.scene = { backdrop: 'cream', lighting: 'studio' };
    return d;
  }, [def, color]);
  const add = () => {
    const st = useStudio.getState();
    if (!st.doc.stems.length) st.load(newBouquet({ name: 'A new bouquet' }));
    st.addStem(def.id, color);
    useSettings.getState().pushRecent(def.id);
    navigate('/studio');
  };
  return (
    <Modal title={def.name} wide onClose={onClose}>
      <div className="flower-detail">
        <div className="big-thumb" style={{ position: 'relative' }}>
          <BouquetView doc={doc} autoRotate />
        </div>
        <div>
          {def.latin && <p className="latin" style={{ fontSize: 20 }}>{def.latin}</p>}
          <p className="serif" style={{ fontSize: 19, marginTop: 8 }}>
            {def.description}
          </p>
          <dl className="facts">
            {isFlower(def) && (
              <>
                <dt>Family</dt>
                <dd>{def.family}</dd>
                <dt>Collection</dt>
                <dd>{CATEGORY_LABELS[def.category]}</dd>
              </>
            )}
            <dt>Role</dt>
            <dd>{ROLE[def.role]}</dd>
            {isFlower(def) && (
              <>
                <dt>Season</dt>
                <dd>{def.seasons.length === 4 ? 'All year (as a cut flower)' : def.seasons.map((s) => s[0].toUpperCase() + s.slice(1)).join(', ')}</dd>
                <dt>Said to mean</dt>
                <dd>
                  {def.meanings.join(' · ')}
                  <div className="tradition">{def.tradition}</div>
                </dd>
              </>
            )}
          </dl>
          <h3 className="eyebrow">Natural colours</h3>
          <div className="colour-variants">
            {def.colors.map((c) => (
              <button key={c.hex} aria-pressed={color === c.hex} onClick={() => setColor(c.hex)}>
                <span className="swatch" style={{ background: c.hex }} />
                {c.name}
              </button>
            ))}
            <label className="colour-variants-custom" title="Any colour">
              <input type="color" value={color} onChange={(e) => setColor(e.target.value)} aria-label="Custom colour" />
            </label>
          </div>
          {isFlower(def) && def.companions.length > 0 && (
            <>
              <h3 className="eyebrow" style={{ marginTop: 16 }}>
                Lovely with
              </h3>
              <div className="chip-row wrap">
                {def.companions.map((c) => {
                  const d = FLOWER_BY_ID.get(c) ?? GREENERY_BY_ID.get(c);
                  return d ? (
                    <button key={c} className="chip" onClick={() => onOpen(d)}>
                      {d.name}
                    </button>
                  ) : null;
                })}
              </div>
            </>
          )}
          <div className="row" style={{ marginTop: 20 }}>
            <button className="btn primary" onClick={add}>
              <Icon.plus /> Add to my bouquet
            </button>
            <button className="btn" aria-pressed={fav} onClick={() => toggle(def.id)}>
              <Icon.heart filled={fav} /> {fav ? 'Favourite' : 'Add to favourites'}
            </button>
          </div>
        </div>
      </div>
    </Modal>
  );
}

export default function Library() {
  const [open, setOpen] = useState<AnyDef | null>(null);
  return (
    <div className="page">
      <header className="page-head">
        <div>
          <p className="eyebrow">The flower library</p>
          <h1 className="display">{FLOWERS.length} flowers, and some green</h1>
          <p>Every flower here is grown by code from its botanical structure — ray florets, spiralled petals, racemes and umbels — not drawn from a stock image. Tap any to see it up close.</p>
        </div>
        <a className="btn small ghost" href={href('/contact')}>
          View the botanical contact sheet
        </a>
      </header>
      <CatalogPanel onPick={(d) => setOpen(d)} onInfo={(d) => setOpen(d)} />
      <p className="hint" style={{ marginTop: 24 }}>
        {GREENERY.length} greenery, filler and dried stems are listed separately and are not counted as flowers. Meanings come from cultural traditions (often Victorian floriography) and differ between sources; they are folklore, not botany.
      </p>
      {open && <Detail key={open.id} def={open} onClose={() => setOpen(null)} onOpen={setOpen} />}
    </div>
  );
}
