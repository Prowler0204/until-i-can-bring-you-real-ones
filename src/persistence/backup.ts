import { db, kvGet, kvSet, type LetterRecord, type MemoryRecord } from './db';
import { sanitizeBouquet, type BouquetDoc } from '../bouquet/schema';
import { toB64, fromB64, seal, unseal, deflate, inflate, utf8, fromUtf8, type Sealed } from '../sharing/codec';
import { sanitizePack, type PrivatePack } from '../private/content';

/**
 * Full backups. Restoring is non-destructive: items are added, and an existing item is only
 * replaced when the backup's copy is newer. Nothing on the device is ever deleted by a restore.
 */
interface BackupFile {
  format: 'until-real-ones/backup';
  version: 1;
  createdAt: number;
  bouquets: BouquetDoc[];
  letters: LetterRecord[];
  memories: MemoryRecord[];
  media: { id: string; type: string; data: string; createdAt: number; width?: number; height?: number }[];
  renders?: { id: string; bouquetId: string; type: string; data: string; createdAt: number; label: string }[];
  privatePack?: PrivatePack;
  settings?: string;
}

export async function exportBackup(o: { includeRenders: boolean; passphrase?: string }): Promise<Blob> {
  const d = await db();
  const media = await d.getAll('media');
  const b: BackupFile = {
    format: 'until-real-ones/backup',
    version: 1,
    createdAt: Date.now(),
    bouquets: await d.getAll('bouquets'),
    letters: await d.getAll('letters'),
    memories: await d.getAll('memories'),
    media: await Promise.all(media.map(async (m) => ({ id: m.id, type: m.type, createdAt: m.createdAt, width: m.width, height: m.height, data: toB64(new Uint8Array(await m.blob.arrayBuffer())) }))),
    privatePack: await kvGet<PrivatePack>('private-pack'),
    settings: (() => {
      try {
        return localStorage.getItem('urw.settings.v1') ?? undefined;
      } catch {
        return undefined;
      }
    })(),
  };
  if (o.includeRenders) {
    const r = await d.getAll('renders');
    b.renders = await Promise.all(r.map(async (x) => ({ id: x.id, bouquetId: x.bouquetId, type: x.blob.type, createdAt: x.createdAt, label: x.label, data: toB64(new Uint8Array(await x.blob.arrayBuffer())) })));
  }
  const bytes = utf8(JSON.stringify(b));
  if (o.passphrase) return new Blob([JSON.stringify(await seal(await deflate(bytes), o.passphrase))], { type: 'application/json' });
  return new Blob([bytes as BlobPart], { type: 'application/json' });
}

export async function readBackup(file: File, passphrase?: string): Promise<BackupFile> {
  if (file.size > 500 * 1024 * 1024) throw new Error('This backup is larger than this browser can safely open.');
  let raw = JSON.parse(await file.text());
  if (raw?.format === 'until-real-ones/sealed') {
    if (!passphrase) throw Object.assign(new Error('This backup is sealed.'), { sealed: true });
    raw = JSON.parse(fromUtf8(await inflate(await unseal(raw as Sealed, passphrase), 1024 * 1024 * 1024)));
  }
  if (raw?.format !== 'until-real-ones/backup') throw new Error('This file is not a backup from this atelier.');
  return raw as BackupFile;
}

export async function restoreBackup(b: BackupFile) {
  const d = await db();
  const res = { bouquets: 0, letters: 0, memories: 0, photos: 0, skipped: 0 };
  for (const raw of (b.bouquets ?? []).slice(0, 5000)) {
    try {
      const doc = sanitizeBouquet(raw);
      const cur = await d.get('bouquets', doc.id);
      if (!cur || cur.updatedAt < doc.updatedAt) {
        await d.put('bouquets', doc);
        res.bouquets++;
      }
    } catch {
      res.skipped++;
    }
  }
  const str = (v: unknown, n: number) => (typeof v === 'string' ? v.slice(0, n) : '');
  for (const l of (b.letters ?? []).slice(0, 2000)) {
    if (!l || typeof l.id !== 'string') continue;
    if (await d.get('letters', l.id)) continue;
    await d.put('letters', { id: str(l.id, 40), title: str(l.title, 120), body: str(l.body, 20000), from: l.from ? str(l.from, 60) : undefined, createdAt: Number(l.createdAt) || Date.now(), source: l.source === 'pack' ? 'pack' : 'local' });
    res.letters++;
  }
  for (const m of (b.media ?? []).slice(0, 3000)) {
    if (!m || typeof m.id !== 'string' || !/^image\/(jpeg|png|webp)$/.test(m.type) || (await d.get('media', m.id))) continue;
    const blob = new Blob([fromB64(m.data) as BlobPart], { type: m.type });
    try {
      const bmp = await createImageBitmap(blob);
      bmp.close();
      await d.put('media', { id: str(m.id, 40), blob, type: m.type, createdAt: Number(m.createdAt) || Date.now(), width: m.width, height: m.height });
      res.photos++;
    } catch {
      res.skipped++;
    }
  }
  for (const m of (b.memories ?? []).slice(0, 3000)) {
    if (!m || typeof m.id !== 'string' || (await d.get('memories', m.id))) continue;
    await d.put('memories', { id: str(m.id, 40), title: str(m.title, 120), caption: str(m.caption, 4000), date: m.date ? str(m.date, 40) : undefined, photoId: m.photoId ? str(m.photoId, 40) : undefined, createdAt: Number(m.createdAt) || Date.now() });
    res.memories++;
  }
  for (const r of (b.renders ?? []).slice(0, 2000)) {
    if (!r || typeof r.id !== 'string' || (await d.get('renders', r.id))) continue;
    await d.put('renders', { id: str(r.id, 40), bouquetId: str(r.bouquetId, 40), blob: new Blob([fromB64(r.data) as BlobPart], { type: /^image\//.test(r.type) ? r.type : 'image/png' }), createdAt: Number(r.createdAt) || Date.now(), label: str(r.label, 60) });
  }
  if (b.privatePack && !(await kvGet('private-pack'))) {
    try {
      await kvSet('private-pack', sanitizePack(b.privatePack));
    } catch {
      /* ignore an invalid pack */
    }
  }
  return res;
}
