import { describe, expect, it } from 'vitest';
import {
  DEG,
  EQ_TO_GAL,
  altAz,
  apply3,
  eqVec,
  gmstDeg,
  isSouthernZone,
  lstDeg,
  makeView,
  observerFromClock,
  project,
  unproject,
  VIEW_TANGENT_ALT,
} from './astro';
import { milkyWay } from './milkyway';
import { FIGURES, NAMES, STARS, STAR_LIMIT_MAG } from './stardata';

describe('sidereal time', () => {
  it('matches the J2000 epoch value', () => {
    // 2000-01-01 12:00 UT: GMST = 280.46061837 deg
    expect(gmstDeg(Date.UTC(2000, 0, 1, 12))).toBeCloseTo(280.4606, 3);
  });
  it('advances about 361 degrees per solar day', () => {
    const t = Date.UTC(2026, 11, 10, 18);
    const d = (gmstDeg(t + 86400000) - gmstDeg(t) + 360) % 360;
    expect(d).toBeCloseTo(0.9856, 3);
  });
});

describe('observer from the clock', () => {
  it('reads the hemisphere from the time zone', () => {
    expect(isSouthernZone('Australia/Sydney')).toBe(true);
    expect(isSouthernZone('America/Argentina/Cordoba')).toBe(true);
    expect(isSouthernZone('Pacific/Auckland')).toBe(true);
    expect(isSouthernZone('Africa/Johannesburg')).toBe(true);
    expect(isSouthernZone('Asia/Kolkata')).toBe(false);
    expect(isSouthernZone('Europe/London')).toBe(false);
    expect(isSouthernZone(undefined)).toBe(false);
  });
  it('estimates longitude from the UTC offset', () => {
    const o = observerFromClock(new Date(), 'Asia/Kolkata');
    expect(o.lon).toBeCloseTo(-new Date().getTimezoneOffset() / 4, 6);
    expect(o.lat).toBeGreaterThan(0);
    const s = observerFromClock(new Date(), 'Australia/Perth');
    expect(s.lat).toBeLessThan(0);
    expect(s.south).toBe(true);
  });
});

describe('coordinates', () => {
  it("puts Polaris at the observer's latitude", () => {
    const t = Date.UTC(2026, 11, 10, 15, 30);
    for (const lat of [10, 25, 51.5]) {
      const lst = lstDeg(t, 77);
      // Polaris, J2000: RA 37.95, Dec +89.264
      const { alt } = altAz(37.95, 89.264, lst, lat);
      expect(Math.abs(alt - lat)).toBeLessThan(0.8);
    }
  });
  it('puts a star on the meridian at its declination-derived altitude', () => {
    const lst = 100;
    const { alt, az } = altAz(100, -20, lst, 25);
    expect(alt).toBeCloseTo(45, 6);
    expect(az).toBeCloseTo(180, 6);
  });
  it('maps the galactic centre and pole correctly', () => {
    const gc = apply3(EQ_TO_GAL, eqVec(266.405, -28.936));
    expect(gc[0]).toBeCloseTo(1, 6);
    const ngp = apply3(EQ_TO_GAL, eqVec(192.859, 27.128));
    expect(ngp[2]).toBeCloseTo(1, 6);
    // Deneb (RA 310.358, Dec 45.28) lies near the plane at l ~ 84 deg
    const d = apply3(EQ_TO_GAL, eqVec(310.358, 45.28));
    expect(Math.atan2(d[1], d[0]) / DEG).toBeCloseTo(84.3, 0);
    expect(Math.abs(Math.asin(d[2]) / DEG)).toBeLessThan(3);
  });
});

describe('view', () => {
  const t = Date.UTC(2026, 11, 10, 16);
  const obs = { lat: 25, lon: 82.5, south: false };
  it('projects the zenith straight above the tangent point', () => {
    const v = makeView(1440, 900, obs, t);
    // a star at the zenith: dec = lat, ra = lst
    const z = eqVec(v.lst, obs.lat);
    const o = [0, 0, 0];
    expect(project(v, v.m, z[0], z[1], z[2], o)).toBe(true);
    const r = 2 * Math.tan(((90 - VIEW_TANGENT_ALT) / 2) * DEG);
    expect(o[0]).toBeCloseTo(v.ox, 6);
    expect(o[1]).toBeCloseTo(v.oy - v.k * r, 6);
    expect(o[2]).toBeCloseTo(1, 6);
  });
  it('looks south from the north and puts the horizon through the bottom corners', () => {
    const v = makeView(1440, 900, obs, t);
    const o = [0, 0, 0];
    // due south on the horizon: below the bottom edge at screen centre
    const ra = v.lst,
      dec = obs.lat - 90;
    const s = eqVec(ra, dec);
    project(v, v.m, s[0], s[1], s[2], o);
    expect(o[0]).toBeCloseTo(720, 4);
    expect(o[1]).toBeGreaterThan(900);
    expect(o[2]).toBeCloseTo(0, 6);
    // the bottom corners are at altitude ~0
    const c = [0, 0, 0];
    unproject(v, 0, 900, c);
    expect(v.zy * c[1] + v.zz * c[2]).toBeCloseTo(0, 3);
  });
  it('works for a portrait phone and the southern hemisphere', () => {
    const v = makeView(390, 844, { lat: -30, lon: 150, south: true }, t);
    const c = [0, 0, 0];
    unproject(v, 195, 0, c);
    // top of a portrait screen reaches the zenith
    expect(Math.asin(v.zy * c[1] + v.zz * c[2]) / DEG).toBeGreaterThan(75);
    // the south celestial pole stands at 30 degrees altitude for an observer at 30 S
    const scp = eqVec(0, -90);
    const o = [0, 0, 0];
    project(v, v.m, scp[0], scp[1], scp[2], o);
    expect(o[2]).toBeCloseTo(Math.sin(30 * DEG), 6);
  });
  it('round-trips project and unproject', () => {
    const v = makeView(800, 600, obs, t);
    const s = eqVec(83.8, -5.4);
    const o = [0, 0, 0],
      c = [0, 0, 0];
    expect(project(v, v.m, s[0], s[1], s[2], o)).toBe(true);
    unproject(v, o[0], o[1], c);
    const cam = apply3(v.m, [s[0], s[1], s[2]]);
    for (let i = 0; i < 3; i++) expect(c[i]).toBeCloseTo(cam[i], 6);
  });
});

describe('star data', () => {
  it('parses', () => {
    expect(STARS.length % 4).toBe(0);
    const n = STARS.length / 4;
    expect(n).toBeGreaterThan(3000);
    expect(STAR_LIMIT_MAG).toBe(5.6);
    // sorted brightest first; Sirius leads
    expect(STARS[2]).toBe(-14);
    for (let i = 1; i < n; i++) expect(STARS[i * 4 + 2]).toBeGreaterThanOrEqual(STARS[(i - 1) * 4 + 2]);
    expect(Object.keys(FIGURES)).toHaveLength(88);
    for (const id of Object.keys(FIGURES)) expect(NAMES.some((d) => d.id === id)).toBe(true);
    expect(NAMES.filter((d) => d.rank === 1).length).toBeGreaterThan(10);
  });
});

describe('milky way', () => {
  it('is brightest toward Sagittarius and absent at the galactic poles', () => {
    const centre = milkyWay(Math.cos(4 * DEG) * Math.cos(-5 * DEG), Math.sin(4 * DEG) * Math.cos(-5 * DEG), Math.sin(-5 * DEG));
    const anti = milkyWay(-1, 0, 0);
    expect(centre).toBeGreaterThan(anti);
    expect(milkyWay(0, 0, 1)).toBe(0);
  });
});
