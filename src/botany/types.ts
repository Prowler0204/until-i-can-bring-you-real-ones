// Procedural recipe types. Recipes are pure data: the catalog stays serialisable and
// renderer-independent, and the same recipe drives the 3D builder and the 2.5D illustrator.

export interface PetalSpec {
  len: number; // fraction of head radius
  width: number; // fraction of head radius
  open: number; // radians from the head axis
  widthAt?: number;
  tip?: number;
  base?: number;
  cup?: number;
  curl?: number;
  tipCurl?: number;
  twist?: number;
  ruffle?: number;
  ruffleFreq?: number;
  notch?: number;
  fringe?: number;
  fringeFreq?: number;
  groove?: number;
  veins?: number;
  edge?: number;
}

export interface Whorl extends PetalSpec {
  count: number;
  offset?: number; // azimuth offset in fractions of one petal step
  jitter?: number;
  roll?: number;
  /** colour override for this whorl, otherwise the flower colour */
  color?: string;
  /** relative attach radius (fraction of R) */
  attach?: number;
  height?: number;
}

export type CenterKind =
  | 'florets' // sunflower-like phyllotaxis disc
  | 'cone' // echinacea / rudbeckia raised cone
  | 'button' // daisy button
  | 'tuft' // small dome + stamens
  | 'stamens'
  | 'lily' // six stamens + style
  | 'poppy'
  | 'anemone'
  | 'pod' // lotus seed pod
  | 'column' // hibiscus staminal column
  | 'corona' // daffodil trumpet
  | 'filaments' // passionflower corona
  | 'dome'
  | 'eye'
  | 'pincushion' // scabiosa / protea-like
  | 'none';

export interface CenterSpec {
  kind: CenterKind;
  r?: number; // fraction of R
  dome?: number; // fraction of R
  colors?: string[]; // kind-specific
  count?: number;
  len?: number; // fraction of R
  ruffle?: number;
}

export interface RayRecipe {
  family: 'ray';
  layers: Whorl[]; // outer → inner
  center: CenterSpec;
  /** additional inner tubular layers that close toward the centre (dahlia, chrysanthemum) */
  doubled?: { layers: number; count: number; close: number; shrink: number; cup?: number };
}

export interface RoseRecipe {
  family: 'rose';
  count: number;
  innerOpen: number;
  outerOpen: number;
  openPow?: number;
  len: [number, number];
  width: [number, number];
  cup: [number, number];
  curl?: [number, number];
  reflex?: number;
  ruffle?: number;
  fringe?: number;
  tip?: number;
  /** golden-angle spiral (rose, gardenia) or concentric whorls of n (camellia, ranunculus) */
  whorlSize?: number;
  center?: CenterSpec;
  /** colour of the innermost petals, if different */
  innerColor?: string;
  sepals?: number;
  globular?: number; // pushes outer petals upward into a ball (peony, ranunculus)
}

export interface WhorlRecipe {
  family: 'whorl';
  whorls: Whorl[];
  centers: CenterSpec[];
  /** blotch at petal base (poppy, some tulips) */
  blotch?: string;
  blotchSize?: number;
  speckle?: string;
  speckleAmt?: number;
  /** base colour override (white throat, yellow eye) */
  throat?: string;
  nod?: number; // radians the head nods (hellebore, snowdrop)
}

export type FloretKind =
  | 'star'
  | 'bell'
  | 'lip'
  | 'pea'
  | 'tube'
  | 'funnel'
  | 'lavender'
  | 'cup4'
  | 'urn'
  | 'spur'
  | 'snowdrop'
  | 'heart'
  | 'fuchsia'
  | 'blossom'
  | 'bract3'
  | 'trumpet6'
  | 'tiny'
  | 'puff'
  | 'papery';

export interface SpikeRecipe {
  family: 'spike';
  floret: FloretKind;
  count: number;
  length: number; // m — floret-bearing part of the stem
  floretSize: number; // m
  oneSided?: boolean;
  nodding?: boolean; // florets hang down
  arch?: number; // spike curvature
  buds?: number;
  taper?: number; // floret size reduction toward tip (0..1)
  whorled?: number; // florets per node (lavender, salvia)
  /** secondary colour (lips, throats, rims) */
  accent?: string;
  spread?: number; // radial distance of florets from axis (× floretSize)
}

export interface ClusterRecipe {
  family: 'cluster';
  shape: 'dome' | 'sphere' | 'flat' | 'panicle' | 'airy';
  floret: FloretKind;
  count: number;
  radius: number; // m
  floretSize: number; // m
  stalks?: boolean;
  accent?: string;
}

export interface OrchidRecipe {
  family: 'orchid';
  variant: 'phalaenopsis' | 'dendrobium' | 'cymbidium' | 'oncidium' | 'vanda';
  flowers: number;
  size: number; // m per flower
  lip: string;
  pattern?: string;
}

export interface TropicalRecipe {
  family: 'tropical';
  variant: 'bird' | 'anthurium' | 'heliconia' | 'protea' | 'ginger' | 'calla' | 'banksia';
  accent?: string;
  accent2?: string;
}

export interface IrisRecipe {
  family: 'iris';
  standards: string; // colour
  beard: string;
  ruffle?: number;
}

export interface BranchRecipe {
  family: 'branch';
  floret: FloretKind;
  count: number;
  length: number;
  floretSize: number;
  accent?: string;
  bark?: string;
  leaves?: boolean;
}

export interface FoliageRecipe {
  family: 'foliage';
  variant: 'coins' | 'pinnate' | 'ivy' | 'lanceAlt' | 'plume' | 'grass' | 'wheat' | 'bunny' | 'monstera' | 'palm' | 'seeded';
  length: number;
  leafSize: number;
  count: number;
}

export type Recipe = RayRecipe | RoseRecipe | WhorlRecipe | SpikeRecipe | ClusterRecipe | OrchidRecipe | TropicalRecipe | IrisRecipe | BranchRecipe | FoliageRecipe;

export type LeafShape = 'lance' | 'heart' | 'strap' | 'compound' | 'oval' | 'lobed' | 'needle' | 'grassy' | 'none';

export interface StemSpec {
  leaf: LeafShape;
  leaves: number;
  leafSize: number; // m
  thickness?: number; // m radius
  color?: string;
}
