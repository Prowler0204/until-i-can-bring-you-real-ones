export type ArrangementShape = 'dome' | 'round' | 'fan' | 'cascade' | 'wild' | 'asym' | 'minimal' | 'tall' | 'garden' | 'korean';

export interface ArrangementStyle {
  id: string;
  name: string;
  note: string;
  shape: ArrangementShape;
  height: number; // head height above the binding point (m)
  width: number; // multiplier for bouquet radius
  dome: number; // crown height (m)
  frontTilt: number; // rad, tips the bouquet toward the viewer
  heightVar: number; // random height variation (m)
  loose: number; // 0 = tight, 1 = airy
  wrap: 'cone' | 'korean' | 'flat' | 'ruffle';
}

export const ARRANGEMENTS: ArrangementStyle[] = [
  { id: 'hand-tied', name: 'Hand-tied', note: 'A gently domed spiral bouquet, tipped toward you.', shape: 'dome', height: 0.2, width: 1, dome: 0.06, frontTilt: 0.22, heightVar: 0.012, loose: 0.15, wrap: 'cone' },
  { id: 'round', name: 'Round', note: 'A tight, perfectly round posy.', shape: 'round', height: 0.18, width: 0.85, dome: 0.1, frontTilt: 0.12, heightVar: 0, loose: 0, wrap: 'ruffle' },
  { id: 'dome', name: 'Dome', note: 'A high, even crown — every flower faces outward.', shape: 'round', height: 0.16, width: 0.95, dome: 0.14, frontTilt: 0.05, heightVar: 0, loose: 0.05, wrap: 'ruffle' },
  { id: 'korean', name: 'Korean-style', note: 'Front-facing and airy, framed by layered paper.', shape: 'korean', height: 0.22, width: 0.95, dome: 0.05, frontTilt: 0.35, heightVar: 0.02, loose: 0.25, wrap: 'korean' },
  { id: 'fan', name: 'Fan', note: 'Opens like a fan, flat at the back — made for a wall or a photo.', shape: 'fan', height: 0.2, width: 1.1, dome: 0.03, frontTilt: 0.15, heightVar: 0.01, loose: 0.2, wrap: 'flat' },
  { id: 'cascade', name: 'Cascading', note: 'A teardrop that spills downward in front.', shape: 'cascade', height: 0.2, width: 1, dome: 0.06, frontTilt: 0.3, heightVar: 0.01, loose: 0.25, wrap: 'cone' },
  { id: 'wildflower', name: 'Wildflower', note: 'Loose, uneven, just-picked from a meadow.', shape: 'wild', height: 0.22, width: 1.15, dome: 0.04, frontTilt: 0.15, heightVar: 0.06, loose: 0.6, wrap: 'flat' },
  { id: 'asymmetrical', name: 'Asymmetrical', note: 'Weighted to one side with a long, sweeping line.', shape: 'asym', height: 0.21, width: 1.05, dome: 0.05, frontTilt: 0.2, heightVar: 0.03, loose: 0.35, wrap: 'korean' },
  { id: 'minimal', name: 'Minimalist', note: 'A few stems, lots of air, each one considered.', shape: 'minimal', height: 0.24, width: 1.3, dome: 0.02, frontTilt: 0.12, heightVar: 0.08, loose: 0.7, wrap: 'flat' },
  { id: 'tall-vase', name: 'Tall elegant vase', note: 'Narrow and tall, for a slender vase.', shape: 'tall', height: 0.28, width: 0.75, dome: 0.08, frontTilt: 0.05, heightVar: 0.05, loose: 0.3, wrap: 'cone' },
  { id: 'garden', name: 'Loose garden', note: 'Generous and relaxed, flowers at different heights.', shape: 'garden', height: 0.2, width: 1.2, dome: 0.05, frontTilt: 0.15, heightVar: 0.04, loose: 0.45, wrap: 'ruffle' },
  { id: 'sunflower-romance', name: 'Romantic sunflower', note: 'Sunflowers at the heart, softened all around.', shape: 'dome', height: 0.21, width: 1.05, dome: 0.07, frontTilt: 0.26, heightVar: 0.015, loose: 0.2, wrap: 'korean' },
];

export const ARRANGEMENT_BY_ID = new Map(ARRANGEMENTS.map((a) => [a.id, a]));
