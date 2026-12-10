# Design system

**Idea:** the page is the real night sky, and the flowers stand in it. The sky is the one bold element. Everything else stays quiet: type, space and the flowers themselves, with no boxes around content unless the content is a real object (an envelope, a letter, a photograph).

The redesign followed Anthropic's `frontend-design` skill. It is installed locally in `.claude/skills/` and kept out of git.

## Themes (tokens in `src/design/global.css`)
Two palettes, chosen by the owner: **navy, sand, tangerine** and **dusty purple, charcoal, gold**.

| Theme (id) | Sky | Ink | Accent | Stars |
|---|---|---|---|---|
| Night (`midnight`, the default) | navy `#0a1222` → `#111d36` → `#1c2a48`, tangerine ember at the horizon `#4a3328` | sand `#ecdfc6`, muted `#a39b8a` | tangerine `#f2853a` | real star field, coloured by temperature, faint Milky Way |
| Morning (`daylight`) | sand `#e2d8c6` → `#ebe2d1` → `#f2e9d8`, horizon blush `#f5d6b4` | navy ink `#16223c` | `#a84a0c` for text, `#f2853a` for fills | printed like a star atlas, navy ink dots |
| Dusk (`dusk`) | charcoal `#18161b` → `#24202a` → dusty purple `#3b3245`, horizon `#6a5779` | warm pale `#ece4e6`, muted `#a99db0` | old gold `#d8ae55` | gold-white stars to magnitude 4.8, faint Milky Way |

- **The first visit is Night.** A stored theme is honoured only if the visitor picked it themselves (the `themeChosen` setting).
- **The accent** (tangerine, or gold at Dusk) is a flat colour. It marks the one main action on a screen and is never a gradient or a metallic effect. `--sunflower` holds the accent for `.btn.gold`, so the class name is historical.
- **Themes never tint the flowers.**
- **Avoided on purpose:**
  - warm cream backgrounds
  - rounded card grids
  - uppercase tracked labels
  - sparkle icons
  - gold line-art constellations (the astrology-app look)

## Type
- **Display:** IM Fell English (roman and italic), a 17th-century letterpress face from the era of the first star atlases and herbals. It is used for titles, flower names, Latin names (italic), section captions (italic, sentence case) and the letter body.
- **Interface:** Source Sans 3 (variable), for controls, descriptions and small text, at a minimum of 13 px.
- **Handwriting:** Mrs Saint Delafield, only where something is handwritten: the address on the envelope and signatures.
- **No all-caps labels.** `.eyebrow` is now an italic caption in sentence case; use it only when it adds information (for example, a special day's label).

## Components
- **Buttons:** 3 px radius, never pills. There is one `.btn.gold` (sunflower) per screen for the main action. Secondary actions are `.text-link` (underlined) or outlined `.btn`.
- **Panels:** no box; `.panel` is a top rule with space.
- **Modals:** a quiet 4 px radius.
- **Thumbnails:** flowers stand on the sky with no halo or circle behind them.
- **Letters and envelopes:** paper objects with real shadows. The keepsake envelope has a closed flap and a small midnight-blue wax seal.

## Bouquets in the sky
- New bouquets have no painted backdrop (`scene.backdrop = 'transparent'`), so the studio, the home page and gift links show them in the page's own sky.
- They are lit with the lighting preset for the current theme (`SKY_LIGHTING` in `src/app/constants.ts`).
- Photographs of such a bouquet default to the star-filled sky backdrop, so a shared picture is never blank.

## The opening
A real-time three.js scene (`src/entrance/scene.ts`): a letter lying on a dark wooden table out under the night sky, lit by one candle. The table fades out at its edges, and the live star field (its own `SkyCanvas`) shows through above it.

- **The seal** (`src/entrance/seal.ts`) is poured wax with a stamped well. The die is a sunflower (89 florets on the golden angle, 21 ray petals) ringed by twelve stars, gilded only where it stands proud. The wax is navy at Night and dusty purple at Dusk.
- **Touching the seal:** the wax glows from its rim, then softens and sinks. The paper burns outward from it along a noisy, glowing front. Embers lift off the front, and some keep rising and cool into stars while the camera tilts up from the table to the sky and the title.
- **Fallbacks:** reduced motion gets a still scene and a cross-fade to the title. Without WebGL the title simply waits under the stars. Skip and Escape work at any moment. The GL context is released on exit, and each mount gets a fresh canvas.

## Materials and light
- **Petals:** a physical material with sheen and a vertex-colour gradient, plus an emissive term that fakes translucency.
- **Paper wraps:** procedural canvas textures.
- **Ribbons:** satin or silk sheen with clearcoat.
- **Lighting:** the presets share one rig: key, fill, rim, hemisphere and a local environment map.

## Motion rules
- Motion is slow and purposeful, with one orchestrated moment: the opening.
- Ease is `cubic-bezier(.22,.8,.24,1)`.
- Flowers spring in when added, and sway only at High quality.
- Stars twinkle only for the brightest few, and the sky turns with the real hours.
- Every effect honours reduced motion.
- There is no background music, and sound effects are off by default.

## Sunflower motif
It appears in:
- the brand mark (a sunflower drawn as a star chart)
- the wax seal
- the gift bouquet
- the default template
- the cat's little flower

It is not used everywhere else.
