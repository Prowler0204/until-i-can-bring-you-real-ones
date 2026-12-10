import { FLOWERS, FLOWER_BY_ID } from '../catalog/flowers';
import { GREENERY } from '../catalog/greenery';
import { mulberry32, pick } from '../botany/rng';
import { newBouquet, stemFor, type BouquetDoc, type Wrapping, type Ribbon } from './schema';
import * as THREE from 'three';

type Part = [typeId: string, count: number, colorIndex?: number];

export interface Template {
  id: string;
  name: string;
  note: string;
  style: string;
  parts: Part[];
  wrap?: Wrapping | null;
  ribbon?: Partial<Ribbon>;
  container?: { typeId: string; color: string } | null;
}

const kraft = (inner = '#f4ece0'): Wrapping => ({ shape: 'cone', layers: [{ materialId: 'kraft', color: '#c8a27a', patternColor: '#8a6a4a' }, { materialId: 'tissue', color: inner, patternColor: '#ffffff' }], text: '' });
const korean = (a: string, b: string): Wrapping => ({ shape: 'korean', layers: [{ materialId: 'korean', color: a, patternColor: '#ffffff' }, { materialId: 'frosted', color: b, patternColor: '#ffffff' }], text: '' });

export const TEMPLATES: Template[] = [
  {
    id: 'first-sunflowers',
    name: 'The first sunflowers',
    note: 'The bouquet waiting at the door — sunflowers, softened with eucalyptus and little daisies.',
    style: 'sunflower-romance',
    parts: [['sunflower', 5], ['sunflower-teddy', 2], ['chamomile-daisy', 4], ['billy-buttons', 3], ['eucalyptus', 4], ['babys-breath', 2], ['blue-cornflower', 3]],
    wrap: korean('#efe4d2', '#f6f2ea'),
    ribbon: { materialId: 'silk', color: '#e3c27a', bow: 'classic', width: 1.1 },
  },
  { id: 'starlight', name: 'Starlight', note: 'Pale, luminous blooms wrapped in a star chart.', style: 'hand-tied', parts: [['garden-rose', 3, 2], ['lisianthus', 3], ['star-of-bethlehem', 3], ['scabiosa', 3], ['babys-breath', 3], ['eucalyptus', 3]], wrap: { shape: 'cone', layers: [{ materialId: 'starmap', color: '#141b30', patternColor: '#e8d5a0' }, { materialId: 'frosted', color: '#f4f2ee', patternColor: '#ffffff' }], text: '' }, ribbon: { materialId: 'velvet', color: '#1e2a44', bow: 'double' } },
  { id: 'meadow', name: 'Just-picked meadow', note: 'Loose and sunny, as if gathered on a walk.', style: 'wildflower', parts: [['chamomile-daisy', 5], ['blue-cornflower', 4], ['cosmos', 3, 0], ['queen-annes-lace', 3], ['sunflower-lemon-queen', 3], ['grass', 3], ['wheat', 2]], wrap: { shape: 'flat', layers: [{ materialId: 'newspaper', color: '#e8e2d4', patternColor: '#3a3833' }], text: '' }, ribbon: { materialId: 'twine', color: '#c8b08a', bow: 'knot' } },
  { id: 'blush', name: 'Blush garden', note: 'Romantic garden roses, peonies and sweet peas.', style: 'garden', parts: [['peony', 3, 0], ['garden-rose', 4, 1], ['ranunculus', 3, 2], ['sweet-pea', 3, 0], ['spray-rose', 3, 0], ['olive', 3]], wrap: korean('#f2e2dc', '#faf4f0'), ribbon: { materialId: 'silk', color: '#e8c8c0' } },
  { id: 'lavender-dusk', name: 'Lavender dusk', note: 'Lilac, lavender and silver — the colour of the sky after sunset.', style: 'korean', parts: [['lisianthus', 3, 1], ['lavender', 6], ['scabiosa', 3], ['sweet-pea', 3, 1], ['delphinium', 2, 3], ['eucalyptus', 3]], wrap: korean('#e4dcef', '#f2eef8'), ribbon: { materialId: 'organza', color: '#c8b8e0' } },
  { id: 'temple-garland', name: 'Marigold & jasmine', note: 'Saffron marigolds, mogra and lotus — festive and fragrant.', style: 'round', parts: [['marigold', 6], ['jasmine', 5], ['lotus', 1], ['tuberose', 3], ['champaca', 3], ['palm', 2]], wrap: { shape: 'ruffle', layers: [{ materialId: 'linen', color: '#d8cfbf', patternColor: '#b8ad98' }, { materialId: 'tissue', color: '#f4e4c0', patternColor: '#ffffff' }], text: '' }, ribbon: { materialId: 'satin', color: '#c8302a' } },
  { id: 'tropic', name: 'Somewhere warm', note: 'Birds of paradise, anthurium and palm.', style: 'asymmetrical', parts: [['bird-of-paradise', 2], ['anthurium', 2], ['heliconia', 1], ['frangipani', 3], ['dendrobium', 2], ['monstera', 1], ['palm', 2]], wrap: null, container: { typeId: 'ceramic-amphora', color: '#2f4a35' } },
  { id: 'tulips-in-jug', name: 'Tulips in a jug', note: 'A simple bunch on the kitchen table.', style: 'tall-vase', parts: [['tulip', 9, 1], ['tulip', 5, 3], ['muscari', 4]], wrap: null, container: { typeId: 'ceramic-jug', color: '#f0ece2' } },
  { id: 'hat-box', name: 'Box of roses', note: 'Rose heads packed into a midnight hat box.', style: 'round', parts: [['rose', 14, 1], ['spray-rose', 6, 0], ['hydrangea', 1, 1]], wrap: null, container: { typeId: 'gift-box', color: '#1e2a44' } },
  { id: 'crown', name: 'A crown of small flowers', note: 'Something to wear.', style: 'round', parts: [['spray-rose', 4, 0], ['forget-me-not', 3], ['chamomile-daisy', 4], ['babys-breath', 3], ['waxflower', 3]], wrap: null, container: { typeId: 'flower-crown', color: '#8a7a5a' } },
];

export function buildFromTemplate(t: Template, seed = 1): BouquetDoc {
  const r = mulberry32(seed);
  const doc = newBouquet({ name: t.name, style: t.style, seed });
  for (const [id, n, ci] of t.parts) {
    const def = FLOWER_BY_ID.get(id) ?? GREENERY.find((g) => g.id === id);
    if (!def) continue;
    for (let i = 0; i < n; i++) {
      const s = stemFor(id, def.colors[Math.min(def.colors.length - 1, ci ?? 0)].hex, Math.floor(r() * 3));
      s.rot = r() * Math.PI * 2;
      doc.stems.push(s);
    }
  }
  if (t.wrap !== undefined) doc.wrap = t.wrap;
  if (t.container !== undefined) doc.container = t.container;
  if (t.container) doc.wrap = null;
  doc.ribbon = { ...doc.ribbon, ...(t.ribbon ?? {}) };
  return doc;
}

// ───────────────────────────── Moods ─────────────────────────────

export interface Mood {
  id: string;
  name: string;
  line: string;
  hues: [number, number][]; // allowed hue ranges (degrees)
  sat: [number, number];
  light: [number, number];
  favour: string[];
  styles: string[];
  wraps: Wrapping[];
  ribbon: string;
}

export const MOODS: Mood[] = [
  { id: 'sunny', name: 'Sunny', line: 'Warm, bright, a little bit of summer.', hues: [[35, 60], [0, 0]], sat: [0.4, 1], light: [0.35, 0.95], favour: ['sunflower', 'sunflower-teddy', 'gerbera', 'billy-buttons', 'chamomile-daisy', 'calendula', 'sunflower-lemon-queen'], styles: ['sunflower-romance', 'hand-tied', 'wildflower'], wraps: [kraft('#f4e4c0'), korean('#f4e8d0', '#fbf6ea')], ribbon: '#e3c27a' },
  { id: 'tender', name: 'Tender', line: 'Soft pinks and creams for a gentle day.', hues: [[330, 360], [0, 30]], sat: [0.1, 0.7], light: [0.7, 0.98], favour: ['peony', 'garden-rose', 'ranunculus', 'sweet-pea', 'lisianthus', 'spray-rose'], styles: ['garden', 'korean', 'round'], wraps: [korean('#f2e2dc', '#faf4f0')], ribbon: '#e8c8c0' },
  { id: 'calm', name: 'Calm', line: 'Lavender, blue and silver — quiet and cool.', hues: [[200, 290]], sat: [0.15, 0.8], light: [0.45, 0.92], favour: ['lavender', 'delphinium', 'hydrangea', 'scabiosa', 'blue-cornflower', 'forget-me-not', 'lisianthus'], styles: ['korean', 'minimal', 'hand-tied'], wraps: [korean('#e4dcef', '#f2eef8'), { shape: 'cone', layers: [{ materialId: 'frosted', color: '#eef0f4', patternColor: '#ffffff' }], text: '' }], ribbon: '#c8b8e0' },
  { id: 'starry', name: 'Starry', line: 'Midnight blues, pale blooms, a sky to hold.', hues: [[200, 260], [40, 55]], sat: [0, 0.8], light: [0.3, 0.98], favour: ['star-of-bethlehem', 'scabiosa', 'nigella', 'blue-cornflower', 'lisianthus', 'sea-holly', 'allium'], styles: ['hand-tied', 'cascade'], wraps: [{ shape: 'cone', layers: [{ materialId: 'starmap', color: '#141b30', patternColor: '#e8d5a0' }, { materialId: 'frosted', color: '#f4f2ee', patternColor: '#ffffff' }], text: '' }], ribbon: '#1e2a44' },
  { id: 'missing-you', name: 'Missing you', line: 'Zinnias meant "thoughts of absent friends"; forget-me-nots need no translation.', hues: [[0, 360]], sat: [0, 1], light: [0, 1], favour: ['zinnia', 'forget-me-not', 'pansy', 'sunflower', 'sweet-pea', 'cosmos'], styles: ['garden', 'hand-tied'], wraps: [kraft()], ribbon: '#7aa6e0' },
  { id: 'festive', name: 'Festive', line: 'Saffron, crimson and gold.', hues: [[0, 50], [340, 360]], sat: [0.5, 1], light: [0.3, 0.8], favour: ['marigold', 'hibiscus', 'rose', 'dahlia-decorative', 'celosia', 'jasmine', 'tuberose'], styles: ['round', 'garden'], wraps: [{ shape: 'ruffle', layers: [{ materialId: 'velvet', color: '#4a1f2e', patternColor: '#2a0f18' }, { materialId: 'tissue', color: '#f4e4c0', patternColor: '#ffffff' }], text: '' }], ribbon: '#e3b85c' },
  { id: 'cosy', name: 'Cosy', line: 'Autumn tones for a blanket-and-tea evening.', hues: [[10, 45]], sat: [0.2, 0.9], light: [0.25, 0.85], favour: ['chrysanthemum', 'dahlia-decorative', 'sunflower', 'black-eyed-susan', 'chocolate-cosmos', 'strawflower'], styles: ['garden', 'asymmetrical'], wraps: [kraft('#e8d8c0')], ribbon: '#8a5a3a' },
  { id: 'fresh', name: 'Fresh', line: 'Whites and greens like a cool morning.', hues: [[60, 160], [0, 0]], sat: [0, 0.6], light: [0.6, 1], favour: ['tulip', 'lisianthus', 'hydrangea', 'viburnum', 'chamomile-daisy', 'lily-of-the-valley', 'stephanotis'], styles: ['tall-vase', 'minimal', 'korean'], wraps: [korean('#eef2e8', '#fbfcf8')], ribbon: '#8a9a7b' },
];

function hsl(hex: string) {
  const c = new THREE.Color(hex);
  const o = { h: 0, s: 0, l: 0 };
  c.getHSL(o, THREE.SRGBColorSpace);
  return { h: o.h * 360, s: o.s, l: o.l };
}
function fits(m: Mood, hex: string) {
  const { h, s, l } = hsl(hex);
  if (l > 0.9 && s < 0.25) return true; // whites go with everything
  const hueOk = m.hues.some(([a, b]) => (a === 0 && b === 0 ? false : h >= a && h <= b)) || (m.hues.length === 1 && m.hues[0][0] === 0 && m.hues[0][1] === 360);
  return hueOk && s >= m.sat[0] && s <= m.sat[1] && l >= m.light[0] && l <= m.light[1];
}

/** Deterministic mood bouquet: favoured flowers first, palette-filtered companions, greenery. */
export function moodBouquet(m: Mood, seed: number): BouquetDoc {
  const r = mulberry32(seed);
  const doc = newBouquet({ name: `${m.name} bouquet`, seed, style: pick(r, m.styles) });
  const chosen: { id: string; hex: string }[] = [];
  const fav = m.favour.map((id) => FLOWER_BY_ID.get(id)!).filter(Boolean);
  // focal
  const focal = fav.filter((f) => f.role === 'focal');
  const focalPick = focal.length ? pick(r, focal) : pick(r, fav);
  const fcol = focalPick.colors.find((c) => fits(m, c.hex)) ?? focalPick.colors[0];
  for (let i = 0; i < 3 + Math.floor(r() * 3); i++) chosen.push({ id: focalPick.id, hex: fcol.hex });
  // supporting from favours
  const others = fav.filter((f) => f !== focalPick);
  for (let k = 0; k < 3; k++) {
    const f = pick(r, others);
    const c = f.colors.find((cc) => fits(m, cc.hex)) ?? f.colors[0];
    for (let i = 0; i < 2 + Math.floor(r() * 3); i++) chosen.push({ id: f.id, hex: c.hex });
  }
  // one palette-matching surprise from the wider catalog
  const pool = FLOWERS.filter((f) => f.role !== 'focal' && !m.favour.includes(f.id) && f.colors.some((c) => fits(m, c.hex)));
  if (pool.length) {
    const f = pick(r, pool);
    const c = f.colors.find((cc) => fits(m, cc.hex))!;
    for (let i = 0; i < 3; i++) chosen.push({ id: f.id, hex: c.hex });
  }
  for (const c of chosen) doc.stems.push(stemFor(c.id, c.hex, Math.floor(r() * 3)));
  const greens = ['eucalyptus', 'olive', 'ruscus', 'babys-breath', 'fern', 'waxflower'];
  for (let i = 0; i < 3 + Math.floor(r() * 3); i++) doc.stems.push(stemFor(pick(r, greens)));
  doc.wrap = structuredClone(pick(r, m.wraps));
  doc.ribbon = { ...doc.ribbon, color: m.ribbon, bow: pick(r, ['classic', 'double', 'classic', 'trailing'] as const) };
  return doc;
}

export function surpriseBouquet(seed: number): BouquetDoc {
  const r = mulberry32(seed);
  if (r() < 0.6) return moodBouquet(pick(r, MOODS), seed);
  const t = pick(r, TEMPLATES.filter((x) => x.id !== 'first-sunflowers'));
  return buildFromTemplate(t, seed);
}

/** Companion suggestions for the current bouquet: catalog companions + colour harmony. */
export function suggestCompanions(doc: BouquetDoc, limit = 6): { id: string; why: string }[] {
  const have = new Set(doc.stems.map((s) => s.typeId));
  const score = new Map<string, { n: number; why: string }>();
  for (const s of doc.stems) {
    const f = FLOWER_BY_ID.get(s.typeId);
    f?.companions.forEach((c) => {
      if (have.has(c)) return;
      const cur = score.get(c) ?? { n: 0, why: `pairs with ${f.name.toLowerCase()}` };
      cur.n += 1;
      score.set(c, cur);
    });
  }
  // colour harmony: analogous partner for the dominant hue
  const hues = doc.stems.filter((s) => s.kind === 'flower').map((s) => hsl(s.color));
  if (hues.length) {
    const avg = hues.reduce((a, b) => a + b.h, 0) / hues.length;
    const comp = (avg + 180) % 360;
    const cand = FLOWERS.filter((f) => !have.has(f.id) && f.role !== 'focal' && f.colors.some((c) => Math.abs(hsl(c.hex).h - comp) < 25 && hsl(c.hex).s > 0.25));
    cand.slice(0, 2).forEach((f) => score.set(f.id, { n: (score.get(f.id)?.n ?? 0) + 0.8, why: 'a complementary accent' }));
  }
  if (!doc.stems.some((s) => s.kind === 'green')) score.set('eucalyptus', { n: 2, why: 'greenery gives the blooms room to breathe' });
  return [...score.entries()]
    .sort((a, b) => b[1].n - a[1].n)
    .slice(0, limit)
    .map(([id, v]) => ({ id, why: v.why }));
}
