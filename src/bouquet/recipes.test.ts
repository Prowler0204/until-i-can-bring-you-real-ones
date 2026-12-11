import { describe, it, expect } from 'vitest';
import { TEMPLATES, buildFromTemplate, surpriseBouquet } from './recipes';
import { defOf, layoutBouquet, arrangementBounds, clampToWrap } from './arrange';
import { WRAP_BY_ID, RIBBON_BY_ID, CONTAINER_BY_ID } from '../catalog/materials';
import { ARRANGEMENT_BY_ID } from './styles';
import { wrapRadiusAt } from './wrapShape';

describe('templates', () => {
  it('only name things that exist', () => {
    const ids = new Set<string>();
    for (const t of TEMPLATES) {
      expect(ids.has(t.id), t.id).toBe(false);
      ids.add(t.id);
      expect(ARRANGEMENT_BY_ID.has(t.style), `${t.id} style ${t.style}`).toBe(true);
      for (const [id, n] of t.parts) {
        expect(defOf(id), `${t.id}: ${id}`).toBeTruthy();
        expect(n).toBeGreaterThan(0);
      }
      for (const l of t.wrap?.layers ?? []) expect(WRAP_BY_ID.has(l.materialId), `${t.id} wrap ${l.materialId}`).toBe(true);
      if (t.ribbon?.materialId) expect(RIBBON_BY_ID.has(t.ribbon.materialId), `${t.id} ribbon ${t.ribbon.materialId}`).toBe(true);
      if (t.container) expect(CONTAINER_BY_ID.has(t.container.typeId), `${t.id} container`).toBe(true);
      expect(buildFromTemplate(t, 7).stems.length).toBe(t.parts.reduce((a, p) => a + p[1], 0));
    }
  });
  it('surprise gives plenty of different bouquets', () => {
    const seen = new Set<string>();
    for (let i = 1; i <= 300; i++) {
      const d = surpriseBouquet(i * 7919);
      seen.add(d.name + '|' + d.stems.map((s) => s.typeId).sort().join(','));
    }
    expect(seen.size).toBeGreaterThan(150);
  });
});

describe('manual placement', () => {
  it('cannot drag a head out of the wrap', () => {
    const doc = buildFromTemplate(TEMPLATES.find((t) => t.id === 'starlight')!, 3);
    const s = doc.stems[0];
    for (const p of [[0.6, 0.05, 0], [-0.5, 0.2, 0.4], [0, 0.9, -0.6], [0.3, -0.3, 0.3]] as [number, number, number][]) {
      const q = clampToWrap(doc, s.uid, p);
      s.pos = q;
      const b = arrangementBounds(layoutBouquet({ ...doc, stems: doc.stems.filter((x) => x !== s) }));
      expect(Math.hypot(q[0], q[2])).toBeLessThanOrEqual(wrapRadiusAt(q[1], b) * 0.92 + 1e-9);
      expect(q[1]).toBeGreaterThan(0);
    }
  });
});
