import * as THREE from 'three';
import type { FlowerDef, GreeneryDef, Season } from './types';

export type ColourFamily = 'white' | 'yellow' | 'orange' | 'red' | 'pink' | 'purple' | 'blue' | 'green' | 'dark';
export const COLOUR_FAMILIES: { id: ColourFamily; label: string; swatch: string }[] = [
  { id: 'white', label: 'White & cream', swatch: '#f4f0e6' },
  { id: 'yellow', label: 'Yellow', swatch: '#f2c230' },
  { id: 'orange', label: 'Orange & peach', swatch: '#f08a3a' },
  { id: 'red', label: 'Red', swatch: '#c41e3a' },
  { id: 'pink', label: 'Pink', swatch: '#f0a0bc' },
  { id: 'purple', label: 'Purple & lilac', swatch: '#8a6ac8' },
  { id: 'blue', label: 'Blue', swatch: '#4a6ad0' },
  { id: 'green', label: 'Green', swatch: '#a8c070' },
  { id: 'dark', label: 'Deep & dark', swatch: '#4a1a2e' },
];

export function colourFamily(hex: string): ColourFamily {
  const c = new THREE.Color(hex);
  const o = { h: 0, s: 0, l: 0 };
  c.getHSL(o, THREE.SRGBColorSpace);
  const h = o.h * 360;
  if (o.l > 0.86 && o.s < 0.5) return 'white';
  if (o.l < 0.22) return 'dark';
  if (o.s < 0.18) return o.l > 0.6 ? 'white' : 'dark';
  if (h < 12 || h >= 345) return o.l > 0.68 ? 'pink' : 'red';
  if (h < 40) return o.l > 0.8 ? 'white' : 'orange';
  if (h < 66) return 'yellow';
  if (h < 160) return 'green';
  if (h < 245) return 'blue';
  if (h < 300) return 'purple';
  return o.l > 0.55 ? 'pink' : 'red';
}

export function familiesOf(def: FlowerDef | GreeneryDef): Set<ColourFamily> {
  return new Set(def.colors.map((c) => colourFamily(c.hex)));
}

export const SEASONS: { id: Season; label: string }[] = [
  { id: 'spring', label: 'Spring' },
  { id: 'summer', label: 'Summer' },
  { id: 'autumn', label: 'Autumn' },
  { id: 'winter', label: 'Winter' },
];

export const CATEGORY_LABELS: Record<string, string> = {
  signature: 'Sunflowers',
  romantic: 'Romantic & classic',
  elegant: 'Elegant',
  playful: 'Colourful & playful',
  wild: 'Wild & garden',
  seasonal: 'Seasonal',
  indian: 'Indian',
  tropical: 'Tropical',
  greenery: 'Greenery & fillers',
};
