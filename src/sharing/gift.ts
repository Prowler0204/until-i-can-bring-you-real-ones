import { sanitizeBouquet, uid, type BouquetDoc } from '../bouquet/schema';
import { getMedia, putMedia, saveBouquet } from '../persistence/db';
import { deflate, inflate, toB64, fromB64, utf8, fromUtf8, seal, unseal, type Sealed } from './codec';

/**
 * Two ways to send a bouquet:
 *  1. Share link — the bouquet is compressed into the URL fragment (#…). Fragments are not sent
 *     to the web server, but anyone who has the link can decode it. Private parts are stripped
 *     unless the sender explicitly includes them.
 *  2. Gift file — a .bouquet file that can carry photographs, optionally sealed with a passphrase.
 */

export const LINK_PREFIX = 'b1.';
export const MAX_LINK_CHARS = 12000;
export const MAX_GIFT_FILE = 60 * 1024 * 1024;

export interface ShareOptions {
  includeCard: boolean;
  includeMessages: boolean;
  from?: string;
}

/** Removes anything private unless explicitly included. Photos never travel in links. */
export function publicCopy(doc: BouquetDoc, o: ShareOptions): BouquetDoc {
  const c = structuredClone(doc);
  if (!o.includeCard) c.card = { ...c.card, text: '', show: false };
  if (!o.includeMessages) c.stems.forEach((s) => delete s.message);
  c.accessories = c.accessories.filter((a) => !a.photoId);
  c.meta = { origin: 'gift', from: o.from?.slice(0, 60) || undefined };
  return c;
}

export async function makeShareLink(doc: BouquetDoc, o: ShareOptions): Promise<{ url: string; chars: number; tooLong: boolean }> {
  const clean = publicCopy(doc, o);
  // drop ids & timestamps (recreated on import) to keep links short
  const slim = { ...clean, id: undefined, createdAt: undefined, updatedAt: undefined, stems: clean.stems.map((s) => ({ ...s, uid: undefined, rot: Math.round(s.rot * 100) / 100, pos: s.pos?.map((v) => Math.round(v * 1000) / 1000) })) };
  const payload = LINK_PREFIX + toB64(await deflate(utf8(JSON.stringify(slim))), true);
  const base = window.location.origin + window.location.pathname;
  const url = `${base}#/gift/${payload}`;
  return { url, chars: url.length, tooLong: url.length > MAX_LINK_CHARS };
}

export async function readShareLink(payload: string): Promise<BouquetDoc> {
  if (!payload.startsWith(LINK_PREFIX) || payload.length > MAX_LINK_CHARS) throw new Error('This gift link is not valid.');
  const json = fromUtf8(await inflate(fromB64(payload.slice(LINK_PREFIX.length)), 400_000));
  let raw: unknown;
  try {
    raw = JSON.parse(json);
  } catch {
    throw new Error('This gift link is damaged.');
  }
  const doc = sanitizeBouquet(raw);
  doc.id = uid();
  doc.meta.origin = 'received';
  return doc;
}

// ── gift files ──

interface GiftFile {
  format: 'until-real-ones/gift';
  version: 1;
  createdAt: number;
  bouquet: BouquetDoc;
  photos: { id: string; type: string; data: string }[];
}

export async function makeGiftFile(doc: BouquetDoc, o: ShareOptions & { includePhotos: boolean; passphrase?: string }): Promise<Blob> {
  const clean = publicCopy(doc, o);
  const photos: GiftFile['photos'] = [];
  if (o.includePhotos) {
    clean.accessories = structuredClone(doc.accessories);
    for (const a of clean.accessories) {
      if (!a.photoId) continue;
      const m = await getMedia(a.photoId);
      if (m) photos.push({ id: a.photoId, type: m.type, data: toB64(new Uint8Array(await m.blob.arrayBuffer())) });
    }
  }
  const gift: GiftFile = { format: 'until-real-ones/gift', version: 1, createdAt: Date.now(), bouquet: clean, photos };
  const bytes = utf8(JSON.stringify(gift));
  if (o.passphrase) {
    const sealed = await seal(await deflate(bytes), o.passphrase);
    return new Blob([JSON.stringify(sealed)], { type: 'application/json' });
  }
  return new Blob([bytes as BlobPart], { type: 'application/json' });
}

export type GiftRead = { kind: 'sealed'; sealed: Sealed } | { kind: 'gift'; doc: BouquetDoc; photos: GiftFile['photos'] };

/** Parses a gift (or a plain exported bouquet). Sealed gifts need `openSealed` with a passphrase. */
export async function readGiftFile(file: File | Blob): Promise<GiftRead> {
  if (file.size > MAX_GIFT_FILE) throw new Error('This file is too large to be a bouquet.');
  let raw: Record<string, unknown>;
  try {
    raw = JSON.parse(await file.text());
  } catch {
    throw new Error('This file is not a bouquet gift.');
  }
  if (raw?.format === 'until-real-ones/sealed') return { kind: 'sealed', sealed: raw as unknown as Sealed };
  return parseGift(raw);
}

export async function openSealed(s: Sealed, pass: string): Promise<GiftRead> {
  const bytes = await inflate(await unseal(s, pass), MAX_GIFT_FILE * 2);
  return parseGift(JSON.parse(fromUtf8(bytes)));
}

function parseGift(raw: Record<string, unknown>): GiftRead {
  if (raw?.format === 'until-real-ones/gift') {
    const doc = sanitizeBouquet(raw.bouquet);
    const photos = (Array.isArray(raw.photos) ? raw.photos : []).slice(0, 24).filter((p): p is GiftFile['photos'][number] => !!p && typeof p.id === 'string' && typeof p.data === 'string' && typeof p.type === 'string' && /^image\/(jpeg|png|webp)$/.test(p.type));
    return { kind: 'gift', doc, photos };
  }
  // a single exported bouquet document is accepted too
  return { kind: 'gift', doc: sanitizeBouquet(raw), photos: [] };
}

/** Saves a received gift into the collection, importing its photos safely (re-decoded as images). */
export async function acceptGift(g: Extract<GiftRead, { kind: 'gift' }>): Promise<BouquetDoc> {
  const doc = g.doc;
  const remap = new Map<string, string>();
  for (const p of g.photos) {
    const bytes = fromB64(p.data);
    if (bytes.length > 15 * 1024 * 1024) continue;
    const blob = new Blob([bytes as BlobPart], { type: p.type });
    try {
      const bmp = await createImageBitmap(blob); // proves it is a real image
      const id = 'ph' + uid();
      await putMedia({ id, blob, type: p.type, createdAt: Date.now(), width: bmp.width, height: bmp.height });
      bmp.close();
      remap.set(p.id, id);
    } catch {
      /* skip anything that is not a decodable image */
    }
  }
  doc.accessories = doc.accessories.filter((a) => !a.photoId || remap.has(a.photoId)).map((a) => (a.photoId ? { ...a, photoId: remap.get(a.photoId) } : a));
  doc.id = uid();
  doc.meta = { ...doc.meta, origin: 'received', archived: undefined };
  return saveBouquet(doc);
}
