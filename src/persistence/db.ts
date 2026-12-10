import { openDB, type DBSchema, type IDBPDatabase } from 'idb';
import { sanitizeBouquet, type BouquetDoc } from '../bouquet/schema';

/**
 * Structured local storage (IndexedDB). Data stays on this browser profile only; it is not
 * synchronised and can be removed if the user clears site data — hence backups.
 */

export interface MediaRecord {
  id: string;
  blob: Blob;
  type: string;
  createdAt: number;
  width?: number;
  height?: number;
  caption?: string;
}
export interface LetterRecord {
  id: string;
  title: string;
  body: string;
  from?: string;
  createdAt: number;
  stationery?: string;
  /** letters that came from the private content pack are marked so they can be updated */
  source?: 'pack' | 'local';
}
export interface MemoryRecord {
  id: string;
  title: string;
  caption: string;
  date?: string; // user-entered, never inferred
  photoId?: string;
  createdAt: number;
}
export interface RenderRecord {
  id: string;
  bouquetId: string;
  blob: Blob;
  createdAt: number;
  label: string;
}
interface KV {
  key: string;
  value: unknown;
}

interface Schema extends DBSchema {
  bouquets: { key: string; value: BouquetDoc; indexes: { updatedAt: number } };
  drafts: { key: string; value: { id: string; doc: BouquetDoc; savedAt: number } };
  media: { key: string; value: MediaRecord };
  letters: { key: string; value: LetterRecord };
  memories: { key: string; value: MemoryRecord };
  renders: { key: string; value: RenderRecord; indexes: { bouquetId: string } };
  kv: { key: string; value: KV };
}

const DB_NAME = 'until-real-ones';
const DB_VERSION = 1;
let dbp: Promise<IDBPDatabase<Schema>> | null = null;

export function db() {
  if (!dbp)
    dbp = openDB<Schema>(DB_NAME, DB_VERSION, {
      upgrade(d, oldVersion) {
        // Never drop stores in upgrades — only add. Old data must survive app updates.
        if (oldVersion < 1) {
          d.createObjectStore('bouquets', { keyPath: 'id' }).createIndex('updatedAt', 'updatedAt');
          d.createObjectStore('drafts', { keyPath: 'id' });
          d.createObjectStore('media', { keyPath: 'id' });
          d.createObjectStore('letters', { keyPath: 'id' });
          d.createObjectStore('memories', { keyPath: 'id' });
          d.createObjectStore('renders', { keyPath: 'id' }).createIndex('bouquetId', 'bouquetId');
          d.createObjectStore('kv', { keyPath: 'key' });
        }
      },
      blocked() {
        console.warn('Another tab is holding an older version of the database open.');
      },
    });
  return dbp;
}

export class StorageError extends Error {}

function friendly(e: unknown): never {
  const name = (e as { name?: string })?.name;
  if (name === 'QuotaExceededError') throw new StorageError('This browser has run out of space for the atelier. Nothing was deleted — export a backup, then remove large photos or old renders to make room.');
  throw new StorageError('Saving failed: ' + ((e as Error)?.message ?? 'unknown error'));
}

async function guard<T>(p: Promise<T>): Promise<T> {
  try {
    return await p;
  } catch (e) {
    friendly(e);
  }
}

// ── bouquets ──
export async function saveBouquet(doc: BouquetDoc) {
  const clean = sanitizeBouquet(doc);
  clean.updatedAt = Date.now();
  await guard((await db()).put('bouquets', clean));
  return clean;
}
export async function listBouquets(includeArchived = false): Promise<BouquetDoc[]> {
  const all = await (await db()).getAllFromIndex('bouquets', 'updatedAt');
  return all.reverse().filter((b) => includeArchived || !b.meta.archived);
}
export const getBouquet = async (id: string) => (await db()).get('bouquets', id);
/** Soft delete — moves to the trash. */
export async function archiveBouquet(id: string, archived: boolean) {
  const d = await getBouquet(id);
  if (!d) return;
  d.meta.archived = archived ? Date.now() : undefined;
  await guard((await db()).put('bouquets', d));
}
/** Permanent removal — only ever called from an explicit, confirmed "delete forever" in the trash. */
export async function deleteBouquetForever(id: string) {
  await (await db()).delete('bouquets', id);
}

// ── drafts (autosave of the studio) ──
export async function saveDraft(doc: BouquetDoc) {
  await guard((await db()).put('drafts', { id: 'current', doc, savedAt: Date.now() }));
}
export async function loadDraft(): Promise<BouquetDoc | null> {
  const r = await (await db()).get('drafts', 'current');
  if (!r) return null;
  try {
    return sanitizeBouquet(r.doc);
  } catch {
    return null;
  }
}

// ── media ──
export const MAX_PHOTO_BYTES = 12 * 1024 * 1024;
export async function putMedia(rec: MediaRecord) {
  await guard((await db()).put('media', rec));
}
export const getMedia = async (id: string) => (await db()).get('media', id);
export const listMedia = async () => (await db()).getAll('media');
export async function deleteMedia(id: string) {
  await (await db()).delete('media', id);
}

// ── letters & memories ──
export const listLetters = async () => (await (await db()).getAll('letters')).sort((a, b) => b.createdAt - a.createdAt);
export const putLetter = async (l: LetterRecord) => guard((await db()).put('letters', l));
export const deleteLetter = async (id: string) => (await db()).delete('letters', id);
export const listMemories = async () => (await (await db()).getAll('memories')).sort((a, b) => b.createdAt - a.createdAt);
export const putMemory = async (m: MemoryRecord) => guard((await db()).put('memories', m));
export const deleteMemory = async (id: string) => (await db()).delete('memories', id);

// ── renders (saved bouquet photographs) ──
export const putRender = async (r: RenderRecord) => guard((await db()).put('renders', r));
export const listRenders = async () => (await (await db()).getAll('renders')).sort((a, b) => b.createdAt - a.createdAt);
export const deleteRender = async (id: string) => (await db()).delete('renders', id);

// ── key/value ──
export async function kvGet<T>(key: string): Promise<T | undefined> {
  return (await (await db()).get('kv', key))?.value as T | undefined;
}
export async function kvSet(key: string, value: unknown) {
  await guard((await db()).put('kv', { key, value }));
}

// ── storage health ──
export async function storageEstimate() {
  try {
    const e = await navigator.storage?.estimate?.();
    const persisted = await navigator.storage?.persisted?.();
    return { usage: e?.usage ?? 0, quota: e?.quota ?? 0, persisted: !!persisted };
  } catch {
    return { usage: 0, quota: 0, persisted: false };
  }
}
export async function requestPersistence() {
  try {
    return (await navigator.storage?.persist?.()) ?? false;
  } catch {
    return false;
  }
}
