// A procedural Milky Way, evaluated on the sphere in galactic coordinates so it turns with the sky.
// It is a model, not data: a thin disk that thickens toward the bulge in Sagittarius, a few known
// star clouds, and dust (the Great Rift from Cygnus to Sagittarius, the Coalsack, Ophiuchus' clouds).

const PERM = (() => {
  // deterministic shuffle (mulberry32)
  let s = 0x5eed1e5;
  const rnd = () => {
    s |= 0;
    s = (s + 0x6d2b79f5) | 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  const p = new Uint8Array(256);
  for (let i = 0; i < 256; i++) p[i] = i;
  for (let i = 255; i > 0; i--) {
    const j = Math.floor(rnd() * (i + 1));
    const t = p[i];
    p[i] = p[j];
    p[j] = t;
  }
  const out = new Uint8Array(512);
  for (let i = 0; i < 512; i++) out[i] = p[i & 255];
  return out;
})();

const fade = (t: number) => t * t * t * (t * (t * 6 - 15) + 10);
const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
function grad(h: number, x: number, y: number, z: number): number {
  const u = h < 8 ? x : y;
  const v = h < 4 ? y : h === 12 || h === 14 ? x : z;
  return ((h & 1) === 0 ? u : -u) + ((h & 2) === 0 ? v : -v);
}

/** Improved Perlin noise, roughly -1..1. */
export function noise3(x: number, y: number, z: number): number {
  const fx = Math.floor(x),
    fy = Math.floor(y),
    fz = Math.floor(z);
  const X = fx & 255,
    Y = fy & 255,
    Z = fz & 255;
  x -= fx;
  y -= fy;
  z -= fz;
  const u = fade(x),
    v = fade(y),
    w = fade(z);
  const P = PERM;
  const A = P[X] + Y,
    AA = P[A] + Z,
    AB = P[A + 1] + Z,
    B = P[X + 1] + Y,
    BA = P[B] + Z,
    BB = P[B + 1] + Z;
  return lerp(
    lerp(lerp(grad(P[AA] & 15, x, y, z), grad(P[BA] & 15, x - 1, y, z), u), lerp(grad(P[AB] & 15, x, y - 1, z), grad(P[BB] & 15, x - 1, y - 1, z), u), v),
    lerp(
      lerp(grad(P[AA + 1] & 15, x, y, z - 1), grad(P[BA + 1] & 15, x - 1, y, z - 1), u),
      lerp(grad(P[AB + 1] & 15, x, y - 1, z - 1), grad(P[BB + 1] & 15, x - 1, y - 1, z - 1), u),
      v,
    ),
    w,
  );
}

function fbm(x: number, y: number, z: number, oct: number): number {
  let a = 0.5,
    s = 0,
    f = 1;
  for (let i = 0; i < oct; i++) {
    s += a * noise3(x * f + i * 17.3, y * f - i * 9.1, z * f + i * 4.7);
    f *= 2.07;
    a *= 0.5;
  }
  return s;
}

const D = 180 / Math.PI;
const g2 = (d: number, s: number) => Math.exp((-0.5 * d * d) / (s * s));
/** Galactic longitude difference folded into -180..180. */
const dl = (l: number, l0: number) => {
  let d = l - l0;
  if (d > 180) d -= 360;
  else if (d < -180) d += 360;
  return d;
};
const smooth = (a: number, b: number, x: number) => {
  const t = Math.max(0, Math.min(1, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

/** Fraction of the glow that is warm bulge light, from the last call to milkyWay(). */
export let lastWarmth = 0;

/**
 * Surface brightness of the Milky Way for a galactic unit vector, roughly 0..1.3.
 * `detail` lowers the octave count for small screens.
 */
export function milkyWay(gx: number, gy: number, gz: number, detail = 4): number {
  const b = Math.asin(gz) * D;
  const ab = Math.abs(b);
  lastWarmth = 0;
  if (ab > 42) return 0;
  const l = Math.atan2(gy, gx) * D; // -180..180, 0 = galactic centre

  // disk: thicker and brighter toward the centre
  const sig = 3.6 + 5.2 * g2(l, 55);
  let I = (0.22 + 0.5 * g2(l, 70) + 0.12 * g2(l, 140)) * g2(b, sig);
  // a faint wide halo of unresolved light so the band has soft shoulders
  I += 0.08 * (0.4 + 0.6 * g2(l, 80)) * g2(b, sig * 2.8);
  // bulge, fattest in Sagittarius / Scorpius, sitting slightly south of the plane
  const bulge = 0.95 * Math.exp(-0.5 * ((l / 11) ** 2 + ((b + 2.5) / 8) ** 2));
  I += bulge;
  // star clouds
  I += 0.38 * Math.exp(-0.5 * ((dl(l, 3) / 4.5) ** 2 + ((b + 6) / 3.2) ** 2)); // large Sagittarius cloud
  I += 0.32 * Math.exp(-0.5 * ((dl(l, 27) / 4) ** 2 + ((b + 2.6) / 2.6) ** 2)); // Scutum cloud
  I += 0.3 * Math.exp(-0.5 * ((dl(l, 76) / 9) ** 2 + ((b - 0.5) / 4.5) ** 2)); // Cygnus cloud
  I += 0.22 * Math.exp(-0.5 * ((dl(l, 287) / 10) ** 2 + ((b + 1) / 4) ** 2)); // Carina
  I += 0.16 * Math.exp(-0.5 * ((dl(l, 312) / 9) ** 2 + ((b + 1) / 3.5) ** 2)); // Centaurus / Crux
  I += 0.12 * Math.exp(-0.5 * ((dl(l, 130) / 14) ** 2 + ((b - 1) / 4) ** 2)); // Cassiopeia / Perseus

  // mottled texture of star clouds
  const n1 = fbm(gx * 5, gy * 5, gz * 5, detail);
  const n2 = fbm(gx * 15 + 3.1, gy * 15 - 1.7, gz * 15 + 7.7, Math.max(2, detail - 1));
  I *= Math.max(0.2, 0.85 + 0.42 * n1 + 0.55 * n2);

  // dust: filaments from ridged noise
  const r = 1 - Math.abs(noise3(gx * 11 + 5.3, gy * 11 + 1.1, gz * 11 - 2.9));
  const fil = r * r * r * r;
  const inner = g2(l, 70);
  let dust = 0;
  // Great Rift: Cygnus (l ~ 80) through Aquila to Sagittarius / Ophiuchus (l ~ 0), just north of the plane
  if (l > -12 && l < 92) {
    const w = smooth(-12, 4, l) * (1 - smooth(80, 92, l));
    const b0 = 1.2 + 1.4 * Math.sin((l / 90) * Math.PI) + 2.2 * noise3(l * 0.08, 3.3, 1.7);
    const width = 1.6 + 1.8 * smooth(10, 60, l) + 0.8 * Math.abs(noise3(l * 0.12, 7.1, 0.4));
    dust += 0.88 * w * g2(b - b0, width) * (0.55 + 0.45 * r);
  }
  // Northern Coalsack near Deneb, and the Coalsack beside Crux
  dust += 0.55 * Math.exp(-0.5 * ((dl(l, 86) / 3.5) ** 2 + ((b - 0.5) / 2.5) ** 2));
  dust += 0.7 * Math.exp(-0.5 * ((dl(l, 301) / 2.4) ** 2 + ((b + 0.8) / 2.2) ** 2));
  // Ophiuchus dark clouds and the Pipe, north of the bulge
  dust += 0.65 * Math.exp(-0.5 * ((dl(l, 356) / 6) ** 2 + ((b - 6) / 5) ** 2)) * (0.35 + 0.65 * fil);
  dust += 0.5 * Math.exp(-0.5 * ((dl(l, 353) / 3) ** 2 + ((b - 16) / 3.5) ** 2)) * (0.4 + 0.6 * fil);
  // thin midplane lane through the inner galaxy
  dust += 0.5 * inner * g2(b + 0.3, 1.1) * (0.4 + 0.6 * fil);
  // scattered filaments everywhere near the plane
  dust += 0.35 * fil * g2(b, 7) * (0.3 + 0.7 * inner);
  I *= Math.max(0, 1 - Math.min(0.95, dust));

  lastWarmth = Math.min(1, (bulge * 1.4 + 0.15 * inner) / Math.max(0.05, I + 0.2));
  // fade the far shoulders to zero smoothly
  if (ab > 30) I *= 1 - smooth(30, 42, ab);
  return I;
}
