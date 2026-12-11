import { create } from 'zustand';
import { newBouquet, stemFor, uid, type BouquetDoc, type StemItem } from './schema';
import { saveDraft, saveBouquet } from '../persistence/db';
import { clampToWrap } from './arrange';

const HISTORY = 80;

interface StudioState {
  doc: BouquetDoc;
  past: BouquetDoc[];
  future: BouquetDoc[];
  selected: string | null;
  mode: 'assisted' | 'manual';
  /** id of the saved bouquet this draft is linked to (autosaves update it) */
  linked: boolean;
  lastSaved: number;
  saveError: string | null;
  /** monotonic counter bumped when flowers are added, so the scene can animate arrivals */
  arrival: Record<string, number>;
  edit: (fn: (d: BouquetDoc) => void, opts?: { history?: boolean }) => void;
  checkpoint: () => void;
  undo: () => void;
  redo: () => void;
  load: (doc: BouquetDoc, linked?: boolean) => void;
  reset: () => void;
  select: (id: string | null) => void;
  setMode: (m: 'assisted' | 'manual') => void;
  addStem: (typeId: string, color?: string) => StemItem;
  removeStem: (id: string) => void;
  duplicateStem: (id: string) => void;
  updateStem: (id: string, p: Partial<StemItem>, history?: boolean) => void;
  reorder: (id: string, dir: 'forward' | 'backward') => void;
  saveNow: () => Promise<BouquetDoc>;
}

let saveTimer: ReturnType<typeof setTimeout> | undefined;

export const useStudio = create<StudioState>((set, get) => {
  const autosave = () => {
    clearTimeout(saveTimer);
    saveTimer = setTimeout(async () => {
      const { doc, linked } = get();
      try {
        await saveDraft(doc);
        if (linked) await saveBouquet(doc);
        set({ lastSaved: Date.now(), saveError: null });
      } catch (e) {
        set({ saveError: (e as Error).message });
      }
    }, 600);
  };
  return {
    doc: newBouquet({ name: 'A new bouquet' }),
    past: [],
    future: [],
    selected: null,
    mode: 'assisted',
    linked: false,
    lastSaved: 0,
    saveError: null,
    arrival: {},
    edit: (fn, opts = {}) => {
      const cur = get().doc;
      const next = structuredClone(cur);
      fn(next);
      next.updatedAt = Date.now();
      const history = opts.history !== false;
      set({ doc: next, past: history ? [...get().past.slice(-HISTORY + 1), cur] : get().past, future: history ? [] : get().future });
      autosave();
    },
    checkpoint: () => set({ past: [...get().past.slice(-HISTORY + 1), get().doc], future: [] }),
    undo: () => {
      const { past, doc, future } = get();
      if (!past.length) return;
      set({ doc: past[past.length - 1], past: past.slice(0, -1), future: [doc, ...future].slice(0, HISTORY) });
      autosave();
    },
    redo: () => {
      const { past, doc, future } = get();
      if (!future.length) return;
      set({ doc: future[0], future: future.slice(1), past: [...past, doc].slice(-HISTORY) });
      autosave();
    },
    load: (doc, linked = false) => set({ doc, past: [], future: [], selected: null, linked, arrival: {} }),
    reset: () => {
      get().checkpoint();
      set({ doc: newBouquet({ name: 'A new bouquet' }), selected: null, linked: false });
      autosave();
    },
    select: (id) => set({ selected: id }),
    setMode: (m) => set({ mode: m }),
    addStem: (typeId, color) => {
      const s = stemFor(typeId, color);
      get().edit((d) => {
        d.stems.push(s);
      });
      set({ arrival: { ...get().arrival, [s.uid]: performance.now() } });
      return s;
    },
    removeStem: (id) => {
      get().edit((d) => {
        d.stems = d.stems.filter((s) => s.uid !== id);
      });
      if (get().selected === id) set({ selected: null });
    },
    duplicateStem: (id) => {
      const src = get().doc.stems.find((s) => s.uid === id);
      if (!src) return;
      const copy: StemItem = { ...structuredClone(src), uid: uid(), variant: (src.variant + 1) % 3, pos: src.pos ? [src.pos[0] + 0.03, src.pos[1], src.pos[2] + 0.02] : null };
      get().edit((d) => {
        d.stems.splice(d.stems.findIndex((s) => s.uid === id) + 1, 0, copy);
      });
      set({ selected: copy.uid, arrival: { ...get().arrival, [copy.uid]: performance.now() } });
    },
    updateStem: (id, p, history = true) =>
      get().edit(
        (d) => {
          const s = d.stems.find((x) => x.uid === id);
          if (s) Object.assign(s, p.pos ? { ...p, pos: clampToWrap(d, id, p.pos) } : p);
        },
        { history },
      ),
    reorder: (id, dir) =>
      get().edit((d) => {
        const s = d.stems.find((x) => x.uid === id);
        if (!s) return;
        // depth: forward brings the head toward the viewer, backward pushes it back
        const p = s.pos ?? [0, 0.2, 0];
        s.pos = [p[0], p[1], p[2] + (dir === 'forward' ? 0.03 : -0.03)];
      }),
    saveNow: async () => {
      const saved = await saveBouquet(get().doc);
      set({ linked: true, lastSaved: Date.now(), saveError: null });
      return saved;
    },
  };
});
