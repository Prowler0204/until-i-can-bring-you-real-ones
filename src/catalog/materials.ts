// Wrapping, ribbons, containers, accessories, scenes and stationery. All textures are generated
// procedurally at runtime (see render3d/textures.ts) — no third-party image assets.

export type PatternKind =
  | 'kraft'
  | 'plain'
  | 'frosted'
  | 'tissue'
  | 'lace'
  | 'newspaper'
  | 'parchment'
  | 'velvet'
  | 'linen'
  | 'floral'
  | 'polka'
  | 'gingham'
  | 'clear'
  | 'stripe'
  | 'starmap'
  | 'watercolour'
  | 'mulberry'
  | 'pearl'
  | 'sunflowers';

export interface WrapMaterial {
  id: string;
  name: string;
  pattern: PatternKind;
  color: string;
  patternColor: string;
  roughness: number;
  opacity: number;
  sheen: number;
  metalness?: number;
  note: string;
}

export const WRAPS: WrapMaterial[] = [
  { id: 'kraft', name: 'Kraft paper', pattern: 'kraft', color: '#c8a27a', patternColor: '#8a6a4a', roughness: 0.92, opacity: 1, sheen: 0, note: 'Fibrous brown paper — honest and warm.' },
  { id: 'korean', name: 'Korean matte paper', pattern: 'plain', color: '#f2e6dc', patternColor: '#ffffff', roughness: 0.75, opacity: 1, sheen: 0.2, note: 'Smooth, water-resistant florist paper used in layered Korean wraps.' },
  { id: 'frosted', name: 'Frosted vellum', pattern: 'frosted', color: '#f4f2ee', patternColor: '#ffffff', roughness: 0.5, opacity: 0.62, sheen: 0.3, note: 'Translucent, softly diffusing.' },
  { id: 'tissue', name: 'Tissue paper', pattern: 'tissue', color: '#f4ece0', patternColor: '#ffffff', roughness: 0.85, opacity: 0.82, sheen: 0.1, note: 'Thin, crinkled, light-catching.' },
  { id: 'lace', name: 'Lace', pattern: 'lace', color: '#f6f2ea', patternColor: '#ffffff', roughness: 0.8, opacity: 0.9, sheen: 0.3, note: 'Openwork floral lace.' },
  { id: 'newspaper', name: 'Newsprint', pattern: 'newspaper', color: '#e8e2d4', patternColor: '#3a3833', roughness: 0.95, opacity: 1, sheen: 0, note: 'Columns of illegible newsprint — a market-stall bouquet.' },
  { id: 'parchment', name: 'Parchment', pattern: 'parchment', color: '#ead9b8', patternColor: '#b8955a', roughness: 0.85, opacity: 1, sheen: 0.1, note: 'Mottled, aged, faintly translucent.' },
  { id: 'velvet', name: 'Velvet', pattern: 'velvet', color: '#4a1f2e', patternColor: '#2a0f18', roughness: 0.95, opacity: 1, sheen: 1, note: 'Deep pile with a soft sheen.' },
  { id: 'linen', name: 'Linen fabric', pattern: 'linen', color: '#d8cfbf', patternColor: '#b8ad98', roughness: 0.9, opacity: 1, sheen: 0.4, note: 'Woven natural linen.' },
  { id: 'floral', name: 'Floral print', pattern: 'floral', color: '#f2ebe0', patternColor: '#c88a8a', roughness: 0.8, opacity: 1, sheen: 0.1, note: 'Small scattered flowers.' },
  { id: 'polka', name: 'Polka dots', pattern: 'polka', color: '#f4e8e4', patternColor: '#c86a6a', roughness: 0.8, opacity: 1, sheen: 0.1, note: 'Playful dots.' },
  { id: 'gingham', name: 'Gingham', pattern: 'gingham', color: '#f4f0ea', patternColor: '#7a9ac8', roughness: 0.85, opacity: 1, sheen: 0.2, note: 'Picnic check.' },
  { id: 'clear', name: 'Clear cellophane', pattern: 'clear', color: '#ffffff', patternColor: '#ffffff', roughness: 0.08, opacity: 0.18, sheen: 0, note: 'Transparent and glossy.' },
  { id: 'stripe', name: 'Pinstripe', pattern: 'stripe', color: '#f2ece2', patternColor: '#9a8a6a', roughness: 0.8, opacity: 1, sheen: 0.1, note: 'Fine editorial stripes.' },
  { id: 'starmap', name: 'Star chart', pattern: 'starmap', color: '#141b30', patternColor: '#e8d5a0', roughness: 0.8, opacity: 1, sheen: 0.2, note: 'Midnight paper printed with stars and constellation lines.' },
  { id: 'watercolour', name: 'Watercolour wash', pattern: 'watercolour', color: '#e8eef4', patternColor: '#9ab0d0', roughness: 0.9, opacity: 1, sheen: 0, note: 'Soft hand-painted blooms of colour.' },
  { id: 'mulberry', name: 'Mulberry paper', pattern: 'mulberry', color: '#efe6d6', patternColor: '#d8c8a8', roughness: 0.9, opacity: 0.88, sheen: 0.05, note: 'Long visible fibres, deckled.' },
  { id: 'pearl', name: 'Pearlescent paper', pattern: 'pearl', color: '#f0ebf2', patternColor: '#ffffff', roughness: 0.35, opacity: 1, sheen: 0.8, metalness: 0.15, note: 'A soft iridescent shimmer.' },
  { id: 'sunflower-print', name: 'Sunflower print', pattern: 'sunflowers', color: '#f4eedf', patternColor: '#e2a72a', roughness: 0.8, opacity: 1, sheen: 0.1, note: 'Tiny hand-drawn sunflowers.' },
];

export interface RibbonMaterial {
  id: string;
  name: string;
  color: string;
  roughness: number;
  sheen: number;
  opacity: number;
  texture: 'none' | 'jute' | 'twine' | 'lace' | 'velvet' | 'grosgrain';
  thickness: number; // relative band width
}

export const RIBBONS: RibbonMaterial[] = [
  { id: 'satin', name: 'Satin', color: '#f2e8d8', roughness: 0.3, sheen: 0.8, opacity: 1, texture: 'none', thickness: 1 },
  { id: 'silk', name: 'Silk', color: '#e8d4c8', roughness: 0.4, sheen: 1, opacity: 1, texture: 'none', thickness: 1.2 },
  { id: 'organza', name: 'Organza', color: '#f4f0ec', roughness: 0.25, sheen: 0.6, opacity: 0.45, texture: 'none', thickness: 1.4 },
  { id: 'lace', name: 'Lace', color: '#f6f2ea', roughness: 0.8, sheen: 0.2, opacity: 0.95, texture: 'lace', thickness: 1.2 },
  { id: 'velvet', name: 'Velvet', color: '#5a1a2a', roughness: 0.95, sheen: 1, opacity: 1, texture: 'velvet', thickness: 0.9 },
  { id: 'grosgrain', name: 'Grosgrain', color: '#2f4a35', roughness: 0.75, sheen: 0.2, opacity: 1, texture: 'grosgrain', thickness: 0.9 },
  { id: 'jute', name: 'Jute', color: '#b8955a', roughness: 1, sheen: 0, opacity: 1, texture: 'jute', thickness: 0.8 },
  { id: 'twine', name: 'Twine', color: '#c8b08a', roughness: 1, sheen: 0, opacity: 1, texture: 'twine', thickness: 0.25 },
];

export interface ContainerDef {
  id: string;
  name: string;
  kind: 'glass' | 'ceramic' | 'basket' | 'jar' | 'teapot' | 'box' | 'heartbox' | 'crown';
  color: string;
  colors: string[];
  /** lathe profile: [radius, y] from bottom to rim, metres; rim at y=0 is where stems gather */
  profile: [number, number][];
  roughness: number;
  /** how wide flowers may spread at the rim */
  spread: number;
  note: string;
}

export const CONTAINERS: ContainerDef[] = [
  { id: 'glass-cylinder', name: 'Glass cylinder', kind: 'glass', color: '#e8f0f0', colors: ['#e8f0f0', '#d8e8e0', '#f0e8e8'], profile: [[0.055, -0.26], [0.055, 0]], roughness: 0.05, spread: 0.9, note: 'Clear, with visible stems and water.' },
  { id: 'glass-bud', name: 'Bubble vase', kind: 'glass', color: '#eaf2f2', colors: ['#eaf2f2', '#f4e8d8', '#e0e8f4'], profile: [[0.03, -0.2], [0.08, -0.15], [0.09, -0.09], [0.06, -0.03], [0.04, 0]], roughness: 0.05, spread: 0.85, note: 'A round fishbowl vase with a narrow mouth.' },
  { id: 'ceramic-amphora', name: 'Ceramic amphora', kind: 'ceramic', color: '#e8e0d0', colors: ['#e8e0d0', '#2f4a35', '#1e2a44', '#c8a27a', '#f2f0ea'], profile: [[0.045, -0.28], [0.08, -0.22], [0.095, -0.15], [0.08, -0.07], [0.05, -0.02], [0.055, 0]], roughness: 0.55, spread: 1.1, note: 'Glazed stoneware with a soft shoulder.' },
  { id: 'ceramic-jug', name: 'Farmhouse jug', kind: 'ceramic', color: '#f0ece2', colors: ['#f0ece2', '#8aa0b8', '#c86a4a'], profile: [[0.06, -0.22], [0.075, -0.16], [0.072, -0.08], [0.06, -0.02], [0.066, 0]], roughness: 0.4, spread: 1.15, note: 'A creamy enamel pitcher.' },
  { id: 'urn', name: 'Footed urn', kind: 'ceramic', color: '#d8d0c0', colors: ['#d8d0c0', '#e8e4dc', '#3a3a3a'], profile: [[0.05, -0.24], [0.05, -0.21], [0.025, -0.19], [0.03, -0.15], [0.075, -0.08], [0.095, 0]], roughness: 0.8, spread: 1.35, note: 'A classical compote for lavish garden arrangements.' },
  { id: 'wicker-basket', name: 'Wicker basket', kind: 'basket', color: '#b8905a', colors: ['#b8905a', '#d8c8a0', '#6a4a30'], profile: [[0.09, -0.12], [0.11, -0.06], [0.12, 0]], roughness: 1, spread: 1.4, note: 'Woven willow with a handle.' },
  { id: 'mason-jar', name: 'Mason jar', kind: 'jar', color: '#e4f0ec', colors: ['#e4f0ec', '#d0e4f0'], profile: [[0.045, -0.16], [0.048, -0.04], [0.04, -0.02], [0.042, 0]], roughness: 0.06, spread: 0.95, note: 'A thread-necked glass jar with twine.' },
  { id: 'teapot', name: 'Vintage teapot', kind: 'teapot', color: '#f2ece0', colors: ['#f2ece0', '#c8d8e8', '#e8c8c8'], profile: [[0.05, -0.15], [0.08, -0.12], [0.088, -0.07], [0.07, -0.02], [0.05, 0]], roughness: 0.25, spread: 1.1, note: 'Porcelain teapot with spout and handle.' },
  { id: 'gift-box', name: 'Hat box', kind: 'box', color: '#1e2a44', colors: ['#1e2a44', '#f2ece2', '#2f4a35', '#e8c8c8'], profile: [[0.12, -0.12], [0.12, 0]], roughness: 0.6, spread: 1.6, note: 'A round luxury box filled to the brim with blooms.' },
  { id: 'heart-box', name: 'Heart box', kind: 'heartbox', color: '#f2e6e0', colors: ['#f2e6e0', '#7a1a2e', '#1e2a44'], profile: [[0.12, -0.09], [0.12, 0]], roughness: 0.6, spread: 1.6, note: 'A heart-shaped box packed with flower heads.' },
  { id: 'flower-crown', name: 'Flower crown', kind: 'crown', color: '#8a7a5a', colors: ['#8a7a5a'], profile: [[0.1, 0], [0.1, 0]], roughness: 0.9, spread: 1.7, note: 'A woven circlet of flowers to wear.' },
];

export interface AccessoryDef {
  id: string;
  name: string;
  kind: 'bear' | 'cat' | 'bunny' | 'butterfly' | 'heart' | 'chocolate' | 'envelope' | 'pearls' | 'star' | 'moon' | 'lights' | 'feather' | 'crane' | 'bow' | 'polaroid' | 'tag' | 'beads' | 'duck';
  color: string;
  colors: string[];
  slots: ('front' | 'left' | 'right' | 'nestled' | 'base')[];
  note: string;
}

export const ACCESSORIES: AccessoryDef[] = [
  { id: 'bear', name: 'Little bear', kind: 'bear', color: '#c89a6a', colors: ['#c89a6a', '#f2ece2', '#8a5a3a'], slots: ['base', 'left', 'right'], note: 'A small plush bear to keep the flowers company.' },
  { id: 'cat', name: 'Mochi the cat', kind: 'cat', color: '#f6f2ec', colors: ['#f6f2ec', '#e8c8a8', '#5a5a5a'], slots: ['base', 'left', 'right', 'front'], note: 'An original round little cat holding a tiny sunflower.' },
  { id: 'bunny', name: 'Plush bunny', kind: 'bunny', color: '#f2e8e0', colors: ['#f2e8e0', '#e8d0d0', '#d8d0c8'], slots: ['base', 'left', 'right'], note: 'A soft lop-eared bunny.' },
  { id: 'duck', name: 'Little duckling', kind: 'duck', color: '#f4d86a', colors: ['#f4d86a', '#f2ece2'], slots: ['base', 'front'], note: 'A round yellow duckling.' },
  { id: 'butterfly', name: 'Butterflies', kind: 'butterfly', color: '#7aa6e0', colors: ['#7aa6e0', '#f2b830', '#f4f0ea', '#c8a8e8'], slots: ['nestled'], note: 'Two butterflies resting on the blooms.' },
  { id: 'hearts', name: 'Small hearts', kind: 'heart', color: '#c8304a', colors: ['#c8304a', '#f2b8c0', '#e8c46a'], slots: ['nestled'], note: 'A few felt hearts tucked between stems.' },
  { id: 'chocolates', name: 'Chocolates', kind: 'chocolate', color: '#5a3a28', colors: ['#5a3a28', '#e8d8b8', '#3a2418'], slots: ['front', 'base'], note: 'Gold-wrapped truffles.' },
  { id: 'envelope', name: 'Tiny envelope', kind: 'envelope', color: '#f2ead8', colors: ['#f2ead8', '#1e2a44', '#e8d0c8'], slots: ['front', 'nestled'], note: 'A miniature sealed envelope tucked in.' },
  { id: 'pearls', name: 'Pearl strand', kind: 'pearls', color: '#f4efe6', colors: ['#f4efe6', '#f2dce0'], slots: ['front'], note: 'A strand of pearls draped over the wrap.' },
  { id: 'beads', name: 'Glass beads', kind: 'beads', color: '#c8a0d8', colors: ['#c8a0d8', '#a0c8e8', '#e8c46a'], slots: ['front'], note: 'A string of glass beads.' },
  { id: 'star-charm', name: 'Star charm', kind: 'star', color: '#e3b85c', colors: ['#e3b85c', '#d8d8e0'], slots: ['nestled', 'front'], note: 'A small gold star on a wire.' },
  { id: 'moon-charm', name: 'Moon charm', kind: 'moon', color: '#e8dcb8', colors: ['#e8dcb8', '#d8d8e0', '#e3b85c'], slots: ['nestled', 'front'], note: 'A crescent moon charm.' },
  { id: 'fairy-lights', name: 'Fairy lights', kind: 'lights', color: '#ffd890', colors: ['#ffd890', '#fff4e0'], slots: ['nestled'], note: 'Warm pinpoints of light woven through the bouquet.' },
  { id: 'feather', name: 'Feather', kind: 'feather', color: '#f2ece2', colors: ['#f2ece2', '#c8b8a0', '#8a9ab8'], slots: ['nestled'], note: 'A single soft feather.' },
  { id: 'crane', name: 'Paper crane', kind: 'crane', color: '#e8b0b8', colors: ['#e8b0b8', '#f2ece2', '#8aa6d8', '#e3b85c'], slots: ['nestled', 'front'], note: 'An origami crane — a wish folded by hand.' },
  { id: 'bow', name: 'Extra bow', kind: 'bow', color: '#c8304a', colors: ['#c8304a', '#f2ece2', '#2f4a35'], slots: ['front'], note: 'A second decorative bow.' },
  { id: 'polaroid', name: 'Polaroid photo', kind: 'polaroid', color: '#f8f6f2', colors: ['#f8f6f2'], slots: ['front', 'nestled'], note: 'A photograph from this device — it stays private unless you share it deliberately.' },
  { id: 'tag', name: 'Gift tag', kind: 'tag', color: '#f2ead8', colors: ['#f2ead8', '#c8a27a', '#1e2a44'], slots: ['front'], note: 'A little tag on a string, with a word of your choosing.' },
];

export interface Backdrop {
  id: string;
  name: string;
  kind: 'workbench' | 'window' | 'studio' | 'table' | 'observatory' | 'sky' | 'lavender' | 'rain' | 'sunset' | 'garden' | 'transparent';
  top: string;
  bottom: string;
  floor: string;
  lighting: string;
  particles?: 'stars' | 'rain' | 'petals' | 'dust' | 'fireflies';
}

export const BACKDROPS: Backdrop[] = [
  { id: 'atelier', name: "Florist's workbench", kind: 'workbench', top: '#efe7d8', bottom: '#d8ccb6', floor: '#b89a74', lighting: 'atelier', particles: 'dust' },
  { id: 'window', name: 'Sunlit window', kind: 'window', top: '#fbf1dc', bottom: '#e8d6b4', floor: '#d8c4a0', lighting: 'window', particles: 'dust' },
  { id: 'cream', name: 'Cream studio', kind: 'studio', top: '#f6f1e8', bottom: '#e8e0d2', floor: '#eee6d8', lighting: 'studio' },
  { id: 'wood', name: 'Wooden table', kind: 'table', top: '#e8dccb', bottom: '#cbb89a', floor: '#7a5a3e', lighting: 'atelier' },
  { id: 'observatory', name: 'Observatory at night', kind: 'observatory', top: '#141c33', bottom: '#070a14', floor: '#1a2035', lighting: 'observatory', particles: 'stars' },
  { id: 'starry', name: 'Star-filled sky', kind: 'sky', top: '#0a1024', bottom: '#1a2348', floor: '#0e1428', lighting: 'observatory', particles: 'stars' },
  { id: 'lavender', name: 'Lavender hour', kind: 'lavender', top: '#e4dcef', bottom: '#c9bcdc', floor: '#bfb0d4', lighting: 'dusk', particles: 'petals' },
  { id: 'rain', name: 'Rainy window', kind: 'rain', top: '#b8c4cc', bottom: '#8a98a4', floor: '#6a7680', lighting: 'studio', particles: 'rain' },
  { id: 'sunset', name: 'Romantic sunset', kind: 'sunset', top: '#f4c8a0', bottom: '#d88a7a', floor: '#a86a5a', lighting: 'candle', particles: 'dust' },
  { id: 'garden', name: 'Quiet garden', kind: 'garden', top: '#dfe8d4', bottom: '#a8bc94', floor: '#6a8452', lighting: 'window', particles: 'fireflies' },
  { id: 'transparent', name: 'Transparent', kind: 'transparent', top: '#00000000', bottom: '#00000000', floor: '#000000', lighting: 'studio' },
];

export interface Stationery {
  id: string;
  name: string;
  paper: string;
  ink: string;
  border: 'none' | 'deckle' | 'gold' | 'botanical' | 'stars';
}

export const STATIONERY: Stationery[] = [
  { id: 'cotton', name: 'Cotton card', paper: '#fbf8f1', ink: '#2a2a3a', border: 'none' },
  { id: 'deckle', name: 'Deckle-edged', paper: '#f4ecdc', ink: '#3a2e22', border: 'deckle' },
  { id: 'gilded', name: 'Gilded edge', paper: '#fbf8f1', ink: '#2a2a3a', border: 'gold' },
  { id: 'botanical', name: 'Botanical border', paper: '#f6f3ea', ink: '#2f4a35', border: 'botanical' },
  { id: 'midnight', name: 'Midnight card', paper: '#141b30', ink: '#e8d5a0', border: 'stars' },
];

export const SEALS = [
  { id: 'sunflower', name: 'Sunflower', color: '#b8862a' },
  { id: 'star', name: 'Star', color: '#7a1a2e' },
  { id: 'moon', name: 'Crescent moon', color: '#1e2a44' },
  { id: 'heart', name: 'Heart', color: '#8a1a2a' },
  { id: 'none', name: 'No seal', color: '#000000' },
];

export const INKS = ['#2a2a3a', '#1e2a44', '#2f4a35', '#5a1a2a', '#8e6420', '#3a2e22'];

export const WRAP_BY_ID = new Map(WRAPS.map((w) => [w.id, w]));
export const RIBBON_BY_ID = new Map(RIBBONS.map((w) => [w.id, w]));
export const CONTAINER_BY_ID = new Map(CONTAINERS.map((w) => [w.id, w]));
export const ACCESSORY_BY_ID = new Map(ACCESSORIES.map((w) => [w.id, w]));
export const BACKDROP_BY_ID = new Map(BACKDROPS.map((w) => [w.id, w]));
export const STATIONERY_BY_ID = new Map(STATIONERY.map((w) => [w.id, w]));
export const SEAL_BY_ID = new Map(SEALS.map((w) => [w.id, w]));
