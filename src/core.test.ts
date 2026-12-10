import { describe, it, expect, beforeAll } from 'vitest';
import { FLOWERS } from './catalog/flowers';
import { GREENERY } from './catalog/greenery';
import { WRAPS, RIBBONS, CONTAINERS, ACCESSORIES } from './catalog/materials';
import { sanitizeBouquet, newBouquet, stemFor, BouquetValidationError, BOUQUET_FORMAT } from './bouquet/schema';
import { layoutBouquet } from './bouquet/arrange';
import { ARRANGEMENTS } from './bouquet/styles';
import { buildFromTemplate, TEMPLATES, MOODS, moodBouquet, suggestCompanions } from './bouquet/recipes';
import { buildHeadAcc } from './botany/build';
import { illustrate } from './render2d/illustrate';
import { seal, unseal, utf8, fromUtf8 } from './sharing/codec';
import { sanitizePack } from './private/content';
import { colourFamily } from './catalog/colour';

beforeAll(() => {
  // minimal window for share-link URL building in node
  (globalThis as unknown as { window: unknown }).window = { location: { origin: 'https://example.test', pathname: '/until/' } };
});

describe('catalog', () => {
  it('has at least 100 distinct flowers with unique ids (greenery counted separately)', () => {
    expect(FLOWERS.length).toBeGreaterThanOrEqual(100);
    const ids = new Set([...FLOWERS, ...GREENERY].map((f) => f.id));
    expect(ids.size).toBe(FLOWERS.length + GREENERY.length);
  });
  it('every flower is fully described', () => {
    for (const f of FLOWERS) {
      expect(f.name.length, f.id).toBeGreaterThan(1);
      expect(f.latin.length, f.id).toBeGreaterThan(1);
      expect(f.colors.length, f.id).toBeGreaterThan(0);
      f.colors.forEach((c) => expect(c.hex, f.id).toMatch(/^#[0-9a-f]{6}$/i));
      expect(f.meanings.length, f.id).toBeGreaterThan(0);
      expect(f.tradition.length, f.id).toBeGreaterThan(5);
      expect(f.description.length, f.id).toBeGreaterThan(10);
      expect(f.size, f.id).toBeGreaterThan(0.005);
    }
  });
  it('flowers are not just colour swaps: recipes differ', () => {
    const sigs = new Set(FLOWERS.map((f) => JSON.stringify(f.recipe)));
    expect(sigs.size).toBe(FLOWERS.length);
  });
  it('every flower builds non-empty geometry', () => {
    for (const f of FLOWERS) {
      const h = buildHeadAcc(f, f.colors[0].hex, 0, 0.5);
      expect(h.P.idx.length + h.C.idx.length + h.G.idx.length, f.id).toBeGreaterThan(30);
      for (const v of h.P.pos) expect(Number.isFinite(v), f.id).toBe(true);
    }
  });
  it('has the requested material ranges', () => {
    expect(WRAPS.length).toBeGreaterThanOrEqual(13);
    expect(RIBBONS.map((r) => r.id)).toEqual(expect.arrayContaining(['satin', 'silk', 'organza', 'lace', 'velvet', 'jute', 'twine']));
    expect(CONTAINERS.length).toBeGreaterThanOrEqual(9);
    expect(ACCESSORIES.length).toBeGreaterThanOrEqual(15);
    expect(ARRANGEMENTS.length).toBeGreaterThanOrEqual(12);
  });
});

describe('bouquet document', () => {
  it('round-trips a valid document', () => {
    const d = newBouquet({ name: 'Test' });
    d.stems.push(stemFor('sunflower'), stemFor('eucalyptus'));
    const s = sanitizeBouquet(JSON.parse(JSON.stringify(d)));
    expect(s.stems).toHaveLength(2);
    expect(s.name).toBe('Test');
    expect(s.format).toBe(BOUQUET_FORMAT);
  });
  it('rejects junk and future versions', () => {
    expect(() => sanitizeBouquet('hello')).toThrow(BouquetValidationError);
    expect(() => sanitizeBouquet({ format: 'other' })).toThrow();
    expect(() => sanitizeBouquet({ ...newBouquet(), version: 999 })).toThrow(/newer/);
  });
  it('drops unknown flowers, clamps numbers and strips unexpected fields', () => {
    const d = newBouquet() as unknown as Record<string, unknown>;
    d.stems = [
      { typeId: 'not-a-flower' },
      { typeId: 'rose', color: 'javascript:alert(1)', scale: 1e9, pos: [1e9, -1e9, 'x'], message: 7, evil: '<script>' },
    ];
    d.name = '<img src=x onerror=alert(1)>'.repeat(20);
    (d as Record<string, unknown>).__proto__polluted = true;
    const s = sanitizeBouquet(d);
    expect(s.stems).toHaveLength(1);
    expect(s.stems[0].color).toMatch(/^#[0-9a-f]{6}$/);
    expect(s.stems[0].scale).toBeLessThanOrEqual(3);
    expect(s.stems[0].pos![0]).toBeLessThanOrEqual(2);
    expect(s.stems[0].message).toBeUndefined();
    expect((s.stems[0] as unknown as Record<string, unknown>).evil).toBeUndefined();
    expect(s.name.length).toBeLessThanOrEqual(80);
  });
});

describe('arrangement', () => {
  it('is deterministic for the same seed', () => {
    const a = buildFromTemplate(TEMPLATES[0], 42);
    const L1 = layoutBouquet(a).map((l) => l.head);
    const L2 = layoutBouquet(structuredClone(a)).map((l) => l.head);
    expect(L1).toEqual(L2);
  });
  it('places every stem for every style and container without NaNs', () => {
    const base = buildFromTemplate(TEMPLATES[0], 7);
    for (const st of ARRANGEMENTS)
      for (const c of [null, ...CONTAINERS.map((x) => x.id)]) {
        const d = { ...structuredClone(base), style: st.id, container: c ? { typeId: c, color: '#ffffff' } : null };
        const L = layoutBouquet(d);
        expect(L).toHaveLength(d.stems.length);
        L.forEach((l) => [...l.head, ...l.dir].forEach((v) => expect(Number.isFinite(v)).toBe(true)));
      }
  });
  it('keeps manual positions', () => {
    const d = buildFromTemplate(TEMPLATES[0], 3);
    d.stems[0].pos = [0.1, 0.3, 0.05];
    expect(layoutBouquet(d).find((l) => l.uid === d.stems[0].uid)!.head).toEqual([0.1, 0.3, 0.05]);
  });
  it('mood bouquets and suggestions are well-formed', () => {
    for (const m of MOODS) {
      const d = moodBouquet(m, 5);
      expect(d.stems.length).toBeGreaterThan(5);
      expect(() => sanitizeBouquet(d)).not.toThrow();
    }
    expect(suggestCompanions(buildFromTemplate(TEMPLATES[0], 1)).length).toBeGreaterThan(0);
  });
});

describe('sharing & privacy', () => {
  it('share links round-trip and strip private parts by default', async () => {
    const { makeShareLink, readShareLink } = await import('./sharing/gift');
    const d = buildFromTemplate(TEMPLATES[0], 9);
    d.card = { ...d.card, text: 'private words', show: true };
    d.stems[0].message = 'hidden';
    d.accessories.push({ uid: 'a1', typeId: 'polaroid', color: '#ffffff', slot: 'front', photoId: 'ph1' });
    const { url } = await makeShareLink(d, { includeCard: false, includeMessages: false, from: 'A friend' });
    const payload = url.split('#/gift/')[1];
    const back = await readShareLink(payload);
    expect(back.stems).toHaveLength(d.stems.length);
    expect(back.card.text).toBe('');
    expect(back.stems.some((s) => s.message)).toBe(false);
    expect(back.accessories.some((a) => a.photoId)).toBe(false);
    expect(back.meta.origin).toBe('received');
    expect(back.meta.from).toBe('A friend');
  });
  it('rejects tampered links', async () => {
    const { readShareLink } = await import('./sharing/gift');
    await expect(readShareLink('b1.%%%')).rejects.toThrow();
    await expect(readShareLink('zz.abc')).rejects.toThrow();
  });
  it('seals and unseals with the right passphrase only', async () => {
    const s = await seal(utf8('secret'), 'correct horse');
    expect(fromUtf8(await unseal(s, 'correct horse'))).toBe('secret');
    await expect(unseal(s, 'wrong')).rejects.toThrow(/passphrase/);
  }, 30000);
  it('private packs drop unsafe links and invalid dates', () => {
    const p = sanitizePack({ format: 'until-real-ones/private-pack', songs: [{ title: 'x', artist: 'y', url: 'javascript:alert(1)' }, { title: 'ok', artist: 'z', url: 'https://open.spotify.com/track/abc' }], specialDates: [{ label: 'a', month: 13, day: 1 }, { label: 'b', month: 2, day: 14 }] });
    expect(p.songs).toHaveLength(1);
    expect(p.specialDates).toHaveLength(1);
  });
});

describe('illustration', () => {
  it('produces vector SVG and escapes user text', () => {
    const d = buildFromTemplate(TEMPLATES[0], 11);
    d.name = '</title><script>alert(1)</script>';
    for (const style of ['watercolour', 'ink', 'vintage'] as const) {
      const { svg } = illustrate(d, style);
      expect(svg.startsWith('<svg')).toBe(true);
      expect(svg).not.toContain('<script>');
      expect(svg).not.toContain('<image');
      expect(svg.match(/<path/g)!.length).toBeGreaterThan(100);
    }
  });
  it('colour families', () => {
    expect(colourFamily('#f2b705')).toBe('yellow');
    expect(colourFamily('#3d5fc4')).toBe('blue');
    expect(colourFamily('#f8f6f0')).toBe('white');
  });
});
