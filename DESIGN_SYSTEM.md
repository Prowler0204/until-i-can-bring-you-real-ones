# Design system

**Direction:** silent luxury × botanical atelier × celestial observatory. The flowers are the centrepiece and the sky is the atmosphere.

## Themes (tokens in `src/design/global.css`)
| Theme | Ground | Ink | Accent | Notes |
|---|---|---|---|---|
| Daylight Atelier | linen `#f3eee5` | forest-black `#23261f` | sunflower gold `#a8700c` (text) / `#e2a72a` (fill) | sage `#8a9a7b`, faint warm stars |
| Midnight Observatory | navy `#0c1120` | moonlight `#ece5d3` | starlight gold `#e3b85c` | full constellation layer |
| Lavender Dusk | pearl lavender `#ebe5ef` | dusky violet `#2b2437` | antique gold `#8e6420` | no rose gold anywhere |

Dark mode is a separate palette, not an inversion. Themes never tint the flowers: bouquet colour is independent of the UI.

## Type
- Display: **Cormorant Garamond** (400/500/italic) for titles, flower names and letters.
- UI: **Inter Variable** for controls and small text.
- Calligraphy: **Mrs Saint Delafield**, used sparingly: addressee, "for you", signatures.
- Eyebrows are 11 px uppercase with 0.22em tracking, in muted ink.

## Components
Pill buttons (`.btn`, `.primary`, `.gold`, `.ghost`), chips, swatches, hairline panels at a 22 px radius, and modals. Avoid card overload: lists stay editorial (hairlines, negative space).

## Materials and light
Petals use a physical material with sheen and a vertex-colour gradient, plus an emissive term that fakes translucency. Paper wraps use procedural canvas textures. Ribbons use satin or silk sheen with clearcoat. Six lighting presets share one rig: key, fill, rim, hemisphere and a local environment map.

## Motion rules
Motion should feel slow and purposeful. Ease is `cubic-bezier(.22,.8,.24,1)`. Flowers spring in when added (a damped cosine), sway only at High quality, and stop swaying for very large bouquets. Every effect honours reduced motion: the entrance becomes a fade, sway is off, and transitions are instant. There is never background music, and sound effects are off by default.

## Sunflower motif
It appears in the brand mark and favicon (a sunflower drawn as a star chart), the wax seal, the gift bouquet, the default template, a wrap print, and the cat's little flower. It is not used everywhere else.
