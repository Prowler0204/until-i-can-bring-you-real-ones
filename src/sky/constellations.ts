// Real asterisms from approximate J2000 coordinates (RA in hours, Dec in degrees).
// Used decoratively; names are accurate, positions are rounded.

export interface Constellation {
  id: string;
  name: string;
  note: string;
  stars: { name: string; ra: number; dec: number; mag: number }[];
  lines: [number, number][];
}

export const CONSTELLATIONS: Constellation[] = [
  {
    id: 'big-dipper',
    name: 'The Big Dipper',
    note: 'An asterism within Ursa Major. Two of its stars point toward Polaris.',
    stars: [
      { name: 'Dubhe', ra: 11.062, dec: 61.75, mag: 1.8 },
      { name: 'Merak', ra: 11.031, dec: 56.38, mag: 2.4 },
      { name: 'Phecda', ra: 11.897, dec: 53.69, mag: 2.4 },
      { name: 'Megrez', ra: 12.257, dec: 57.03, mag: 3.3 },
      { name: 'Alioth', ra: 12.9, dec: 55.96, mag: 1.8 },
      { name: 'Mizar', ra: 13.399, dec: 54.93, mag: 2.2 },
      { name: 'Alkaid', ra: 13.792, dec: 49.31, mag: 1.9 },
    ],
    lines: [[0, 1], [1, 2], [2, 3], [3, 0], [3, 4], [4, 5], [5, 6]],
  },
  {
    id: 'cassiopeia',
    name: 'Cassiopeia',
    note: 'The seated queen — a bright W across the northern Milky Way.',
    stars: [
      { name: 'Caph', ra: 0.153, dec: 59.15, mag: 2.3 },
      { name: 'Schedar', ra: 0.675, dec: 56.54, mag: 2.2 },
      { name: 'Navi', ra: 0.945, dec: 60.72, mag: 2.4 },
      { name: 'Ruchbah', ra: 1.43, dec: 60.24, mag: 2.7 },
      { name: 'Segin', ra: 1.907, dec: 63.67, mag: 3.4 },
    ],
    lines: [[0, 1], [1, 2], [2, 3], [3, 4]],
  },
  {
    id: 'orion',
    name: 'Orion',
    note: 'The hunter, with his three-star belt.',
    stars: [
      { name: 'Betelgeuse', ra: 5.919, dec: 7.41, mag: 0.5 },
      { name: 'Bellatrix', ra: 5.419, dec: 6.35, mag: 1.6 },
      { name: 'Alnitak', ra: 5.679, dec: -1.94, mag: 1.8 },
      { name: 'Alnilam', ra: 5.604, dec: -1.2, mag: 1.7 },
      { name: 'Mintaka', ra: 5.533, dec: -0.3, mag: 2.2 },
      { name: 'Saiph', ra: 5.796, dec: -9.67, mag: 2.1 },
      { name: 'Rigel', ra: 5.242, dec: -8.2, mag: 0.1 },
    ],
    lines: [[0, 1], [0, 2], [1, 4], [2, 3], [3, 4], [2, 5], [4, 6]],
  },
  {
    id: 'lyra',
    name: 'Lyra',
    note: 'The lyre, home of Vega — one of the brightest stars in the sky.',
    stars: [
      { name: 'Vega', ra: 18.616, dec: 38.78, mag: 0.0 },
      { name: 'ε Lyrae', ra: 18.739, dec: 39.67, mag: 4.7 },
      { name: 'ζ Lyrae', ra: 18.746, dec: 37.6, mag: 4.3 },
      { name: 'Sheliak', ra: 18.835, dec: 33.36, mag: 3.5 },
      { name: 'Sulafat', ra: 18.982, dec: 32.69, mag: 3.3 },
      { name: 'δ² Lyrae', ra: 18.908, dec: 36.9, mag: 4.3 },
    ],
    lines: [[0, 1], [0, 2], [2, 3], [3, 4], [4, 5], [5, 2]],
  },
  {
    id: 'cygnus',
    name: 'Cygnus',
    note: 'The swan flying down the Milky Way; its brightest star is Deneb.',
    stars: [
      { name: 'Deneb', ra: 20.69, dec: 45.28, mag: 1.3 },
      { name: 'Sadr', ra: 20.37, dec: 40.26, mag: 2.2 },
      { name: 'Albireo', ra: 19.512, dec: 27.96, mag: 3.1 },
      { name: 'Gienah', ra: 20.77, dec: 33.97, mag: 2.5 },
      { name: 'δ Cygni', ra: 19.75, dec: 45.13, mag: 2.9 },
    ],
    lines: [[0, 1], [1, 2], [1, 3], [1, 4]],
  },
];

/** Projects a constellation into a unit box (x right, y down), preserving its shape. */
export function projectConstellation(c: Constellation) {
  const ra0 = c.stars.reduce((a, s) => a + s.ra, 0) / c.stars.length;
  const dec0 = c.stars.reduce((a, s) => a + s.dec, 0) / c.stars.length;
  const pts = c.stars.map((s) => {
    let dra = s.ra - ra0;
    if (dra > 12) dra -= 24;
    if (dra < -12) dra += 24;
    // east is left on a sky chart seen from below
    return { x: -dra * 15 * Math.cos((dec0 * Math.PI) / 180), y: -(s.dec - dec0), mag: s.mag, name: s.name };
  });
  const xs = pts.map((p) => p.x),
    ys = pts.map((p) => p.y);
  const minX = Math.min(...xs),
    maxX = Math.max(...xs),
    minY = Math.min(...ys),
    maxY = Math.max(...ys);
  const span = Math.max(maxX - minX, maxY - minY) || 1;
  return pts.map((p) => ({ ...p, x: (p.x - minX) / span, y: (p.y - minY) / span }));
}
