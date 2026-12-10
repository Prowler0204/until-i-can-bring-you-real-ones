// Pure sky geometry: sidereal time, an observer guessed from the clock, and a stereographic view
// looking up toward the celestial equator with the horizon along the bottom of the screen.
// Everything here is side-effect free so it can be unit-tested in node.

export const DEG = Math.PI / 180;
export type Vec3 = [number, number, number];
/** Row-major 3x3 matrix. */
export type Mat3 = Float64Array;

export interface Observer {
  /** Degrees, north positive. */
  lat: number;
  /** Degrees, east positive. */
  lon: number;
  /** True when we look north (southern hemisphere). */
  south: boolean;
}

const SOUTH_PREFIXES = ['Australia/', 'America/Argentina/', 'Antarctica/'];
const SOUTH_ZONES = new Set([
  'NZ',
  'Pacific/Auckland',
  'Pacific/Chatham',
  'Pacific/Fiji',
  'Pacific/Tongatapu',
  'Pacific/Apia',
  'Pacific/Noumea',
  'Pacific/Efate',
  'Pacific/Norfolk',
  'Pacific/Rarotonga',
  'Pacific/Tahiti',
  'Pacific/Port_Moresby',
  'America/Sao_Paulo',
  'America/Buenos_Aires',
  'America/Santiago',
  'America/Punta_Arenas',
  'America/Montevideo',
  'America/Asuncion',
  'America/La_Paz',
  'America/Lima',
  'America/Bahia',
  'America/Recife',
  'America/Maceio',
  'America/Cuiaba',
  'America/Campo_Grande',
  'Brazil/East',
  'Chile/Continental',
  'Africa/Johannesburg',
  'Africa/Maputo',
  'Africa/Harare',
  'Africa/Windhoek',
  'Africa/Lusaka',
  'Africa/Gaborone',
  'Africa/Maseru',
  'Africa/Mbabane',
  'Africa/Blantyre',
  'Africa/Lubumbashi',
  'Indian/Mauritius',
  'Indian/Reunion',
  'Indian/Antananarivo',
  'Atlantic/Stanley',
]);

export function isSouthernZone(tz: string | undefined): boolean {
  if (!tz) return false;
  return SOUTH_ZONES.has(tz) || SOUTH_PREFIXES.some((p) => tz.startsWith(p));
}

/** A rough observer from the clock alone: longitude from the UTC offset, latitude from the hemisphere. */
export function observerFromClock(date: Date, tz?: string): Observer {
  let lon = -date.getTimezoneOffset() / 4;
  lon = ((((lon + 180) % 360) + 360) % 360) - 180;
  const south = isSouthernZone(tz);
  return { lat: south ? -30 : 25, lon, south };
}

export function julianDate(ms: number): number {
  return ms / 86400000 + 2440587.5;
}

/** Greenwich mean sidereal time in degrees (0..360). */
export function gmstDeg(ms: number): number {
  const d = julianDate(ms) - 2451545.0;
  const g = 280.46061837 + 360.98564736629 * d;
  return ((g % 360) + 360) % 360;
}

export function lstDeg(ms: number, lonDeg: number): number {
  return (((gmstDeg(ms) + lonDeg) % 360) + 360) % 360;
}

export function eqVec(raDeg: number, decDeg: number): Vec3 {
  const a = raDeg * DEG,
    d = decDeg * DEG,
    c = Math.cos(d);
  return [c * Math.cos(a), c * Math.sin(a), Math.sin(d)];
}

export function mul3(a: Mat3, b: Mat3): Mat3 {
  const o = new Float64Array(9);
  for (let i = 0; i < 3; i++)
    for (let j = 0; j < 3; j++) o[i * 3 + j] = a[i * 3] * b[j] + a[i * 3 + 1] * b[3 + j] + a[i * 3 + 2] * b[6 + j];
  return o;
}

export function transpose3(a: Mat3): Mat3 {
  return Float64Array.of(a[0], a[3], a[6], a[1], a[4], a[7], a[2], a[5], a[8]);
}

export function apply3(m: Mat3, v: Vec3): Vec3 {
  return [m[0] * v[0] + m[1] * v[1] + m[2] * v[2], m[3] * v[0] + m[4] * v[1] + m[5] * v[2], m[6] * v[0] + m[7] * v[1] + m[8] * v[2]];
}

/** Equatorial (J2000) unit vector -> local horizon frame (east, north, up). */
export function eqToHorizon(lst: number, lat: number): Mat3 {
  const t = lst * DEG,
    p = lat * DEG;
  const ct = Math.cos(t),
    st = Math.sin(t),
    cp = Math.cos(p),
    sp = Math.sin(p);
  return Float64Array.of(-st, ct, 0, -sp * ct, -sp * st, cp, cp * ct, cp * st, sp);
}

export function altAz(raDeg: number, decDeg: number, lst: number, lat: number): { alt: number; az: number } {
  const [e, n, u] = apply3(eqToHorizon(lst, lat), eqVec(raDeg, decDeg));
  return { alt: Math.asin(Math.max(-1, Math.min(1, u))) / DEG, az: ((Math.atan2(e, n) / DEG) % 360 + 360) % 360 };
}

/** Equatorial -> galactic rotation, built from the north galactic pole and the galactic centre. */
export const EQ_TO_GAL: Mat3 = (() => {
  const x = eqVec(266.405, -28.936); // galactic centre
  const z = eqVec(192.859, 27.128); // north galactic pole
  const y: Vec3 = [z[1] * x[2] - z[2] * x[1], z[2] * x[0] - z[0] * x[2], z[0] * x[1] - z[1] * x[0]];
  return Float64Array.of(...x, ...y, ...z);
})();
export const GAL_TO_EQ: Mat3 = transpose3(EQ_TO_GAL);

export interface View {
  w: number;
  h: number;
  /** Pixels per unit of stereographic radius (2 tan(theta/2)). */
  k: number;
  /** Screen position of the tangent point. */
  ox: number;
  oy: number;
  /** Equatorial -> camera (right, up, forward). */
  m: Mat3;
  /** Galactic -> camera. */
  g: Mat3;
  /** Camera -> galactic. */
  gi: Mat3;
  /** Zenith in camera coordinates (x is always 0). */
  zy: number;
  zz: number;
  /** Horizon circle on screen. */
  hx: number;
  hy: number;
  hr: number;
  lst: number;
  obs: Observer;
  /** Minutes since the epoch this view was made for; used as a cache key. */
  minute: number;
}

/** Altitude of the tangent point; the horizon passes through the bottom corners. */
export const VIEW_TANGENT_ALT = 45;
/** Field of view across the long side of the screen, in degrees. */
export const VIEW_FOV = 100;

export function makeView(w: number, h: number, obs: Observer, ms: number): View {
  const lst = lstDeg(ms, obs.lon);
  const A = (obs.south ? 0 : 180) * DEG,
    h0 = VIEW_TANGENT_ALT * DEG;
  const sA = Math.sin(A),
    cA = Math.cos(A),
    sh = Math.sin(h0),
    ch = Math.cos(h0);
  // rows: right, up, forward (in east/north/up)
  const cam = Float64Array.of(cA, -sA, 0, -sA * sh, -cA * sh, ch, sA * ch, cA * ch, sh);
  const m = mul3(cam, eqToHorizon(lst, obs.lat));
  const g = mul3(m, GAL_TO_EQ);
  const L = Math.max(w, h);
  const k = L / 2 / (2 * Math.tan((VIEW_FOV / 2) * DEG * 0.5));
  const ox = w / 2;
  // Horizon is a circle centred (0, 2 cot h0) with radius 2 / sin h0 in projected units (y up).
  const yc = (2 * ch) / sh,
    R = 2 / sh;
  const xc = w / 2 / k;
  const yh = yc - Math.sqrt(Math.max(0, R * R - xc * xc));
  const oy = h + k * yh;
  return {
    w,
    h,
    k,
    ox,
    oy,
    m,
    g,
    gi: transpose3(g),
    zy: ch,
    zz: sh,
    hx: ox,
    hy: oy - k * yc,
    hr: k * R,
    lst,
    obs,
    minute: Math.floor(ms / 60000),
  };
}

/**
 * Project a unit vector through matrix `mat` (view.m for equatorial, view.g for galactic).
 * Writes [screenX, screenY, sin(altitude)] into out; returns false when the point is far behind the viewer.
 */
export function project(v: View, mat: Mat3, x: number, y: number, z: number, out: Float64Array | number[]): boolean {
  const cx = mat[0] * x + mat[1] * y + mat[2] * z;
  const cy = mat[3] * x + mat[4] * y + mat[5] * z;
  const cz = mat[6] * x + mat[7] * y + mat[8] * z;
  out[2] = v.zy * cy + v.zz * cz;
  if (cz < -0.6) return false;
  const d = 2 / (1 + cz);
  out[0] = v.ox + v.k * cx * d;
  out[1] = v.oy - v.k * cy * d;
  return true;
}

/** Inverse of project for a screen point: writes the camera-frame unit vector into out. */
export function unproject(v: View, sx: number, sy: number, out: Float64Array | number[]): void {
  const X = (sx - v.ox) / v.k,
    Y = (v.oy - sy) / v.k;
  const r2 = X * X + Y * Y,
    q = 1 / (4 + r2);
  out[0] = 4 * X * q;
  out[1] = 4 * Y * q;
  out[2] = (4 - r2) * q;
}

/** Simple atmospheric extinction in magnitudes for a given sin(altitude). */
export function extinction(sinAlt: number, perAirmass = 0.28): number {
  const s = Math.max(0.02, sinAlt);
  const airmass = 1 / (s + 0.025 * Math.exp(-11 * s));
  return perAirmass * (airmass - 1);
}
