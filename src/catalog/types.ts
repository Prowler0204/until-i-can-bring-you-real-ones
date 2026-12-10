import type { Recipe, StemSpec } from '../botany/types';

export type FlowerCategory = 'signature' | 'romantic' | 'elegant' | 'playful' | 'wild' | 'seasonal' | 'indian' | 'tropical';
export type Role = 'focal' | 'secondary' | 'line' | 'filler';
export type Season = 'spring' | 'summer' | 'autumn' | 'winter';

export interface ColourVariant {
  name: string;
  hex: string;
}

export interface FlowerDef {
  id: string;
  name: string;
  latin: string;
  family: string; // botanical family
  category: FlowerCategory;
  role: Role;
  size: number; // head diameter in metres
  colors: ColourVariant[];
  recipe: Recipe;
  stem: StemSpec;
  meanings: string[];
  /** where the meanings come from — floriography is cultural, not botanical fact */
  tradition: string;
  description: string;
  companions: string[];
  seasons: Season[];
  /** how the 3D form is produced; all current entries are procedural and original */
  asset: 'procedural';
}

export interface GreeneryDef extends Omit<FlowerDef, 'category' | 'meanings' | 'tradition' | 'companions' | 'seasons' | 'family' | 'latin'> {
  latin?: string;
  kind: 'foliage' | 'filler' | 'dried' | 'grass';
}
