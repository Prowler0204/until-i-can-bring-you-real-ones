import { create } from 'zustand';
import { kvGet, kvSet, putLetter, putMemory, putMedia, saveBouquet } from '../persistence/db';
import { sanitizeBouquet, uid, type BouquetDoc } from '../bouquet/schema';
import { buildFromTemplate, TEMPLATES } from '../bouquet/recipes';
import { fromB64 } from '../sharing/codec';

/**
 * Private content lives on the recipient's device only (IndexedDB), delivered as a "private pack"
 * file prepared on the Setup page — optionally sealed with a passphrase. Nothing here is ever
 * part of the public source code or build. The public site shows a generic greeting.
 */

export interface SpecialDate {
  label: string;
  month: number; // 1–12
  day: number; // 1–31
  template?: string; // template id or 'gift:<index>' for a bouquet in the pack
  message?: string;
}

export interface PrivatePack {
  format: 'until-real-ones/private-pack';
  version: 1;
  recipientName?: string;
  senderName?: string;
  welcomeLines?: string[];
  openingLetter?: { title: string; body: string; signoff?: string };
  giftBouquet?: BouquetDoc;
  dailyMessages?: string[];
  specialDates?: SpecialDate[];
  letters?: { title: string; body: string; date?: string }[];
  memories?: { title: string; caption: string; date?: string; photo?: { type: string; data: string } }[];
  gifts?: BouquetDoc[];
  songs?: { title: string; artist: string; url: string }[];
  createdAt: number;
}

export const PUBLIC_DEFAULTS = {
  welcomeLines: ['Welcome back to your atelier.', 'Fresh flowers, whenever you want them.', 'The stars came out for you again.', 'Some sunflowers have been waiting.', 'Nothing here wilts.'],
  openingLetter: {
    title: 'A letter is waiting for its words',
    body:
      'This is a placeholder for the opening letter.\n\nThe real letter is not part of this public website. It is written privately, sealed into a gift pack, and opened only on your device — so it never appears in the code or on the internet.\n\nUntil then: these flowers are yours. Make as many bouquets as you like. They will keep.',
    signoff: '',
  },
  dailyMessages: ['A flower for today.', 'Today’s bloom, picked for you.', 'One more for the collection.', 'Something small and bright for your day.'],
};

const KEY = 'private-pack';

const safeStr = (v: unknown, max: number) => (typeof v === 'string' ? v.slice(0, max) : undefined);
const strArr = (v: unknown, n: number, max: number) => (Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string').slice(0, n).map((s) => s.slice(0, max)) : undefined);
const SAFE_URL = /^https:\/\/(open\.spotify\.com|music\.apple\.com|music\.youtube\.com|www\.youtube\.com|youtu\.be)\//;

/** Validates an untrusted pack: known fields only, bounded lengths, safe links. */
export function sanitizePack(raw: unknown): PrivatePack {
  if (!raw || typeof raw !== 'object' || (raw as { format?: string }).format !== 'until-real-ones/private-pack') throw new Error('This is not a private gift pack.');
  const o = raw as Record<string, unknown>;
  const letter = o.openingLetter as Record<string, unknown> | undefined;
  const bouquet = (x: unknown) => {
    try {
      return sanitizeBouquet(x);
    } catch {
      return undefined;
    }
  };
  return {
    format: 'until-real-ones/private-pack',
    version: 1,
    recipientName: safeStr(o.recipientName, 40),
    senderName: safeStr(o.senderName, 40),
    welcomeLines: strArr(o.welcomeLines, 60, 200),
    openingLetter: letter ? { title: safeStr(letter.title, 120) ?? '', body: safeStr(letter.body, 20000) ?? '', signoff: safeStr(letter.signoff, 120) } : undefined,
    giftBouquet: o.giftBouquet ? bouquet(o.giftBouquet) : undefined,
    dailyMessages: strArr(o.dailyMessages, 400, 400),
    specialDates: Array.isArray(o.specialDates)
      ? o.specialDates.slice(0, 40).flatMap((d) => {
          const r = d as Record<string, unknown>;
          const m = Number(r.month),
            day = Number(r.day);
          if (!(m >= 1 && m <= 12 && day >= 1 && day <= 31)) return [];
          return [{ label: safeStr(r.label, 60) ?? 'A special day', month: m, day, template: safeStr(r.template, 40), message: safeStr(r.message, 1000) }];
        })
      : undefined,
    letters: Array.isArray(o.letters) ? o.letters.slice(0, 200).map((l) => ({ title: safeStr((l as Record<string, unknown>).title, 120) ?? '', body: safeStr((l as Record<string, unknown>).body, 20000) ?? '', date: safeStr((l as Record<string, unknown>).date, 40) })) : undefined,
    memories: Array.isArray(o.memories)
      ? o.memories.slice(0, 300).map((m) => {
          const r = m as Record<string, unknown>;
          const ph = r.photo as Record<string, unknown> | undefined;
          return { title: safeStr(r.title, 120) ?? '', caption: safeStr(r.caption, 4000) ?? '', date: safeStr(r.date, 40), photo: ph && typeof ph.data === 'string' && /^image\/(jpeg|png|webp)$/.test(String(ph.type)) ? { type: String(ph.type), data: ph.data } : undefined };
        })
      : undefined,
    gifts: Array.isArray(o.gifts) ? o.gifts.slice(0, 100).map(bouquet).filter((b): b is BouquetDoc => !!b) : undefined,
    songs: Array.isArray(o.songs) ? o.songs.slice(0, 10).flatMap((s) => { const r = s as Record<string, unknown>; const url = safeStr(r.url, 300) ?? ''; return SAFE_URL.test(url) ? [{ title: safeStr(r.title, 80) ?? '', artist: safeStr(r.artist, 80) ?? '', url }] : []; }) : undefined,
    createdAt: Number(o.createdAt) || Date.now(),
  };
}

interface PrivateState {
  pack: PrivatePack | null;
  loaded: boolean;
  load: () => Promise<void>;
  install: (p: PrivatePack) => Promise<{ letters: number; memories: number; gifts: number }>;
}

export const usePrivate = create<PrivateState>((set) => ({
  pack: null,
  loaded: false,
  load: async () => {
    try {
      const p = await kvGet<PrivatePack>(KEY);
      set({ pack: p ? sanitizePack(p) : null, loaded: true });
    } catch {
      set({ loaded: true });
    }
  },
  install: async (p) => {
    await kvSet(KEY, p);
    let letters = 0,
      memories = 0,
      gifts = 0;
    for (const l of p.letters ?? []) {
      await putLetter({ id: 'pk' + uid(), title: l.title, body: l.body, from: p.senderName, createdAt: Date.now() + letters, source: 'pack' });
      letters++;
    }
    for (const m of p.memories ?? []) {
      let photoId: string | undefined;
      if (m.photo) {
        const bytes = fromB64(m.photo.data);
        const blob = new Blob([bytes as BlobPart], { type: m.photo.type });
        try {
          const bmp = await createImageBitmap(blob);
          photoId = 'ph' + uid();
          await putMedia({ id: photoId, blob, type: m.photo.type, createdAt: Date.now(), width: bmp.width, height: bmp.height });
          bmp.close();
        } catch {
          photoId = undefined;
        }
      }
      await putMemory({ id: 'pk' + uid(), title: m.title, caption: m.caption, date: m.date, photoId, createdAt: Date.now() + memories });
      memories++;
    }
    for (const g of p.gifts ?? []) {
      await saveBouquet({ ...g, id: uid(), meta: { ...g.meta, origin: 'gift', from: p.senderName } });
      gifts++;
    }
    // keep the pack itself small: letters/memories now live in their own stores
    const slim: PrivatePack = { ...p, memories: undefined, letters: undefined, gifts: undefined };
    await kvSet(KEY, slim);
    set({ pack: slim });
    return { letters, memories, gifts };
  },
}));

/** The opening gift bouquet: from the private pack if present, else the public sunflower template. */
export function giftBouquet(pack: PrivatePack | null): BouquetDoc {
  if (pack?.giftBouquet) return pack.giftBouquet;
  const d = buildFromTemplate(TEMPLATES[0], 20241);
  d.id = 'first-sunflowers';
  d.meta.origin = 'gift';
  return d;
}

/** Stable per-day index (local date) so the daily flower doesn't change during the day. */
export function dayIndex(date = new Date()) {
  const y = date.getFullYear(),
    m = date.getMonth(),
    d = date.getDate();
  const days = Math.floor(Date.UTC(y, m, d) / 864e5);
  let h = days * 2654435761;
  h ^= h >>> 15;
  return { days, hash: h >>> 0 };
}

export function todaysSpecial(pack: PrivatePack | null, date = new Date()): SpecialDate | undefined {
  return pack?.specialDates?.find((s) => s.month === date.getMonth() + 1 && s.day === date.getDate());
}
