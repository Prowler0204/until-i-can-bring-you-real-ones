import { useEffect, useState } from 'react';
import * as THREE from 'three';
import { getMedia, putMedia, MAX_PHOTO_BYTES } from './db';
import { uid } from '../bouquet/schema';

const ALLOWED = ['image/jpeg', 'image/png', 'image/webp', 'image/gif', 'image/avif', 'image/heic'];

/**
 * Imports a photograph locally: validates type and size, then re-encodes it (which also drops
 * EXIF metadata such as GPS location) at a sensible maximum size. Nothing leaves the device.
 */
export async function importPhoto(file: File, maxSide = 1600): Promise<string> {
  if (!ALLOWED.includes(file.type)) throw new Error('Please choose a JPEG, PNG, WebP or GIF image.');
  if (file.size > MAX_PHOTO_BYTES * 3) throw new Error('That image is very large — please choose one under 36 MB.');
  let bmp: ImageBitmap;
  try {
    bmp = await createImageBitmap(file);
  } catch {
    throw new Error('This image could not be read by the browser.');
  }
  const k = Math.min(1, maxSide / Math.max(bmp.width, bmp.height));
  const w = Math.round(bmp.width * k),
    h = Math.round(bmp.height * k);
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  c.getContext('2d')!.drawImage(bmp, 0, 0, w, h);
  bmp.close();
  const blob = await new Promise<Blob | null>((r) => c.toBlob(r, 'image/jpeg', 0.88));
  if (!blob) throw new Error('Could not prepare the photo.');
  const id = 'ph' + uid();
  await putMedia({ id, blob, type: 'image/jpeg', createdAt: Date.now(), width: w, height: h });
  return id;
}

const texCache = new Map<string, Promise<THREE.Texture | null>>();
export function photoTexture(id: string) {
  let p = texCache.get(id);
  if (!p) {
    p = getMedia(id).then(async (m) => {
      if (!m) return null;
      const bmp = await createImageBitmap(m.blob);
      // centre-crop square for Polaroids
      const s = Math.min(bmp.width, bmp.height);
      const c = document.createElement('canvas');
      c.width = c.height = Math.min(512, s);
      c.getContext('2d')!.drawImage(bmp, (bmp.width - s) / 2, (bmp.height - s) / 2, s, s, 0, 0, c.width, c.height);
      const t = new THREE.CanvasTexture(c);
      t.colorSpace = THREE.SRGBColorSpace;
      return t;
    });
    texCache.set(id, p);
  }
  return p;
}

/** Loads textures for every photo referenced by the given ids. */
export function usePhotoTextures(ids: string[]) {
  const [map, setMap] = useState<Map<string, THREE.Texture>>(new Map());
  const key = ids.join(',');
  useEffect(() => {
    let alive = true;
    Promise.all(ids.map(async (id) => [id, await photoTexture(id)] as const)).then((pairs) => {
      if (!alive) return;
      const m = new Map<string, THREE.Texture>();
      for (const [id, t] of pairs) if (t) m.set(id, t);
      setMap(m);
    });
    return () => {
      alive = false;
    };
  }, [key]); // eslint-disable-line react-hooks/exhaustive-deps
  return map;
}

export function useMediaUrl(id?: string) {
  const [url, setUrl] = useState('');
  useEffect(() => {
    if (!id) return;
    let u = '';
    getMedia(id).then((m) => {
      if (m) setUrl((u = URL.createObjectURL(m.blob)));
    });
    return () => {
      if (u) URL.revokeObjectURL(u);
    };
  }, [id]);
  return url;
}
