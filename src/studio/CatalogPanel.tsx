import { useEffect, useMemo, useRef, useState } from 'react';
import { FLOWERS } from '../catalog/flowers';
import { GREENERY } from '../catalog/greenery';
import type { FlowerDef, GreeneryDef } from '../catalog/types';
import { COLOUR_FAMILIES, CATEGORY_LABELS, SEASONS, familiesOf, type ColourFamily } from '../catalog/colour';
import { flowerThumb } from '../render3d/thumbs';
import { useSettings } from '../app/settings';
import { Icon } from '../app/ui';

export type AnyDef = FlowerDef | GreeneryDef;
export const isFlower = (d: AnyDef): d is FlowerDef => 'meanings' in d;

export function Thumb({ def, color, size = 96 }: { def: AnyDef; color?: string; size?: number }) {
  const [src, setSrc] = useState('');
  const ref = useRef<HTMLDivElement>(null);
  const col = color ?? def.colors[0].hex;
  useEffect(() => {
    let alive = true;
    const el = ref.current;
    if (!el) return;
    const io = new IntersectionObserver(
      (ents) => {
        if (ents.some((e) => e.isIntersecting)) {
          io.disconnect();
          flowerThumb(def.id, col).then((u) => alive && setSrc(u));
        }
      },
      { rootMargin: '200px' },
    );
    io.observe(el);
    return () => {
      alive = false;
      io.disconnect();
    };
  }, [def.id, col]);
  return (
    <div ref={ref} className="thumb" style={{ width: size, height: size }}>
      {src ? <img src={src} alt="" width={size} height={size} draggable={false} /> : <span className="thumb-dot" style={{ background: col }} />}
    </div>
  );
}

type Cat = 'all' | 'favourites' | 'recent' | keyof typeof CATEGORY_LABELS;

export default function CatalogPanel({ onPick, onInfo, compact, selectedId }: { onPick: (d: AnyDef, color: string) => void; onInfo?: (d: AnyDef) => void; compact?: boolean; selectedId?: string }) {
  const [q, setQ] = useState('');
  const [cat, setCat] = useState<Cat>('all');
  const [fam, setFam] = useState<ColourFamily | null>(null);
  const [season, setSeason] = useState<string | null>(null);
  const favourites = useSettings((s) => s.favourites);
  const recent = useSettings((s) => s.recent);
  const toggleFav = useSettings((s) => s.toggleFavourite);
  const all: AnyDef[] = useMemo(() => [...FLOWERS, ...GREENERY], []);
  const list = useMemo(() => {
    const needle = q.trim().toLowerCase();
    let L = all;
    if (cat === 'favourites') L = favourites.map((id) => all.find((d) => d.id === id)!).filter(Boolean);
    else if (cat === 'recent') L = recent.map((id) => all.find((d) => d.id === id)!).filter(Boolean);
    else if (cat === 'greenery') L = GREENERY;
    else if (cat !== 'all') L = FLOWERS.filter((f) => f.category === cat);
    if (needle)
      L = L.filter((d) => {
        const hay = [d.name, d.latin ?? '', d.description, isFlower(d) ? d.meanings.join(' ') + ' ' + d.family : 'greenery foliage filler'].join(' ').toLowerCase();
        return needle.split(/\s+/).every((w) => hay.includes(w));
      });
    if (fam) L = L.filter((d) => familiesOf(d).has(fam));
    if (season) L = L.filter((d) => isFlower(d) && d.seasons.includes(season as never));
    return L;
  }, [all, q, cat, fam, season, favourites, recent]);

  const colorFor = (d: AnyDef) => (fam ? d.colors.find((c) => familiesOf({ ...d, colors: [c] } as AnyDef).has(fam))?.hex : undefined) ?? d.colors[0].hex;

  return (
    <div className={'catalog' + (compact ? ' compact' : '')}>
      <div className="catalog-search">
        <Icon.search />
        <input className="input" placeholder={`Search ${FLOWERS.length} flowers, meanings…`} value={q} onChange={(e) => setQ(e.target.value)} aria-label="Search flowers" />
      </div>
      <div className="chip-row" role="toolbar" aria-label="Categories">
        {(['all', 'favourites', 'recent', 'signature', 'romantic', 'elegant', 'playful', 'wild', 'seasonal', 'indian', 'tropical', 'greenery'] as Cat[]).map((c) => (
          <button key={c} className="chip" aria-pressed={cat === c} onClick={() => setCat(c)}>
            {c === 'all' ? 'All' : c === 'favourites' ? 'Favourites' : c === 'recent' ? 'Recent' : CATEGORY_LABELS[c]}
          </button>
        ))}
      </div>
      <div className="filter-row">
        <div className="swatches" role="group" aria-label="Colour">
          {COLOUR_FAMILIES.map((c) => (
            <button key={c.id} className="swatch" title={c.label} aria-label={c.label} aria-pressed={fam === c.id} style={{ background: c.swatch }} onClick={() => setFam(fam === c.id ? null : c.id)} />
          ))}
        </div>
        <select className="select small-select" value={season ?? ''} onChange={(e) => setSeason(e.target.value || null)} aria-label="Season">
          <option value="">Any season</option>
          {SEASONS.map((s) => (
            <option key={s.id} value={s.id}>
              {s.label}
            </option>
          ))}
        </select>
      </div>
      <p className="catalog-count">
        {list.length} {list.length === 1 ? 'entry' : 'entries'}
        {(fam || season || q || cat !== 'all') && (
          <button
            className="linkish"
            onClick={() => {
              setQ('');
              setFam(null);
              setSeason(null);
              setCat('all');
            }}
          >
            clear filters
          </button>
        )}
      </p>
      <ul className="catalog-grid">
        {list.map((d) => {
          const col = colorFor(d);
          const fav = favourites.includes(d.id);
          return (
            <li key={d.id} className={'flower-card' + (selectedId === d.id ? ' is-selected' : '')}>
              <button className="flower-card-main" onClick={() => onPick(d, col)} title={compact ? `Add ${d.name}` : `Open ${d.name}`}>
                <Thumb def={d} color={col} size={compact ? 84 : 120} />
                <span className="flower-name">{d.name}</span>
                {!compact && d.latin && <span className="latin small">{d.latin}</span>}
              </button>
              <div className="flower-card-actions">
                <button className="icon-btn" aria-label={fav ? `Remove ${d.name} from favourites` : `Add ${d.name} to favourites`} aria-pressed={fav} onClick={() => toggleFav(d.id)}>
                  <Icon.heart filled={fav} />
                </button>
                {onInfo && (
                  <button className="icon-btn" aria-label={`About ${d.name}`} onClick={() => onInfo(d)}>
                    <span aria-hidden="true" className="i-glyph">i</span>
                  </button>
                )}
              </div>
            </li>
          );
        })}
      </ul>
      {list.length === 0 && <p className="empty-note serif">Nothing blooms under these filters. Try another colour or season.</p>}
    </div>
  );
}
