// Encoding helpers: deflate (CompressionStream), base64url, and WebCrypto sealing.

export async function deflate(bytes: Uint8Array): Promise<Uint8Array> {
  const cs = new CompressionStream('deflate-raw');
  const out = new Blob([bytes as BlobPart]).stream().pipeThrough(cs);
  return new Uint8Array(await new Response(out).arrayBuffer());
}

export async function inflate(bytes: Uint8Array, maxBytes = 2_000_000): Promise<Uint8Array> {
  const ds = new DecompressionStream('deflate-raw');
  const reader = new Blob([bytes as BlobPart]).stream().pipeThrough(ds).getReader();
  const chunks: Uint8Array[] = [];
  let total = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    total += value.length;
    if (total > maxBytes) {
      await reader.cancel();
      throw new Error('This link is unusually large and was not opened.');
    }
    chunks.push(value);
  }
  const out = new Uint8Array(total);
  let o = 0;
  for (const c of chunks) {
    out.set(c, o);
    o += c.length;
  }
  return out;
}

export function toB64(bytes: Uint8Array, url = false): string {
  let s = '';
  for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  const b = btoa(s);
  return url ? b.replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '') : b;
}

export function fromB64(s: string): Uint8Array {
  const norm = s.replace(/-/g, '+').replace(/_/g, '/');
  if (!/^[A-Za-z0-9+/]*={0,2}$/.test(norm)) throw new Error('This gift is not valid.');
  const pad = norm + '==='.slice((norm.length + 3) % 4);
  const bin = atob(pad);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}

const enc = new TextEncoder();
const dec = new TextDecoder();
export const utf8 = (s: string) => enc.encode(s);
export const fromUtf8 = (b: Uint8Array) => dec.decode(b);

// ── sealing with a passphrase (PBKDF2-SHA-256 → AES-256-GCM), standard WebCrypto only ──
export const KDF_ITERATIONS = 600_000;

async function keyFrom(pass: string, salt: Uint8Array, iterations: number) {
  const base = await crypto.subtle.importKey('raw', utf8(pass.normalize('NFC')) as BufferSource, 'PBKDF2', false, ['deriveKey']);
  return crypto.subtle.deriveKey({ name: 'PBKDF2', hash: 'SHA-256', salt: salt as BufferSource, iterations }, base, { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']);
}

export interface Sealed {
  format: 'until-real-ones/sealed';
  version: 1;
  kdf: { name: 'PBKDF2'; hash: 'SHA-256'; iterations: number; salt: string };
  cipher: { name: 'AES-GCM'; iv: string };
  data: string;
}

export async function seal(plain: Uint8Array, pass: string): Promise<Sealed> {
  if (!crypto?.subtle) throw new Error('Sealing needs a secure (https) page.');
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const key = await keyFrom(pass, salt, KDF_ITERATIONS);
  const ct = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv: iv as BufferSource }, key, plain as BufferSource));
  return { format: 'until-real-ones/sealed', version: 1, kdf: { name: 'PBKDF2', hash: 'SHA-256', iterations: KDF_ITERATIONS, salt: toB64(salt) }, cipher: { name: 'AES-GCM', iv: toB64(iv) }, data: toB64(ct) };
}

export async function unseal(s: Sealed, pass: string): Promise<Uint8Array> {
  const it = s.kdf?.iterations;
  if (s.format !== 'until-real-ones/sealed' || typeof it !== 'number' || it < 100_000 || it > 5_000_000) throw new Error('This sealed gift is not valid.');
  const key = await keyFrom(pass, fromB64(s.kdf.salt), it);
  try {
    return new Uint8Array(await crypto.subtle.decrypt({ name: 'AES-GCM', iv: fromB64(s.cipher.iv) as BufferSource }, key, fromB64(s.data) as BufferSource));
  } catch {
    throw new Error('That passphrase does not open this gift.');
  }
}
