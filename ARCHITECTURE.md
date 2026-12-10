# Architecture

React 19 + TypeScript + Vite. three.js through React Three Fiber (no drei). zustand for state, `idb` for IndexedDB, `gifenc` for GIFs. The stack was chosen to keep dependencies few and well known.

```
src/
  app/          shell, hash router, settings store (localStorage), UI primitives, icons
  design/       global.css: tokens for the 3 themes, base components
  botany/       procedural geometry engine (pure functions, no React)
    geo.ts        Acc accumulator, parametric petal (integrated spine, circular cup roll, flare,
                  lobes, notch, fringe, ruffle, veins, blotch, speckle), lathe, blob, tube, strip
    florets.ts    19 small-flower kinds (bell, pea, lip, spur, cup4, blossom, …)
    families-a.ts ray (composites), rose (spiral/whorled), whorl + 15 centre types
    families-b.ts spike, cluster, orchid, tropical, iris, branch, foliage
    build.ts      dispatcher, LRU geometry cache, stems + leaves, shared materials (sheen + fake translucency)
  catalog/      flowers.ts (127 entries), greenery.ts, materials.ts (wraps, ribbons, vessels, keepsakes,
                backdrops, stationery), colour families
  bouquet/      schema.ts (versioned document + sanitiser + migrations), styles.ts, arrange.ts
                (deterministic seeded layout + relaxation; packed layouts for boxes and crowns),
                recipes.ts (templates, moods, surprise, companions), studioStore.ts (undo/redo, autosave)
  render3d/     Stage.tsx (R3F scene, orbit, camera presets, selection, drag, context-loss handling),
                packaging.ts (wrap sheets, ribbons and bows, vessels, keepsakes), bouquetObject.ts,
                textures.ts (procedural canvas textures), backdrop.ts (2D-painted scenes),
                exporter.ts (offscreen renderer for stills, GIF and video), thumbs and bouquetThumbs
  render2d/     illustrate.ts (projects the same petal grids to SVG), card drawing
  persistence/  db.ts (IndexedDB stores), photos.ts (EXIF-stripping import), backup.ts
  sharing/      codec.ts (deflate, base64url, PBKDF2 + AES-GCM), gift.ts (links and gift files)
  private/      content.ts (private pack: validation, install, daily/special-date logic)
  entrance/     cinematic envelope (WebGL dissolve shader + 2D embers + CSS candle)
  sky/          real-asterism constellations + background sky canvas
  pages/        Atelier, Studio, Library, Collection, Keepsakes, Preferences, Setup, Receive, ContactSheet
  audio/        WebAudio-synthesised effects
```

## Data model

`BouquetDoc` (schema.ts, `format: until-real-ones/bouquet`, `version: 1`) holds stems as `{typeId, color, pos|null, rot, tilt, scale, variant, message?}`, wrapping layers, ribbon, container, accessories, card, scene and meta. It contains no three.js objects. Both renderers and all exports read the same document. **Every** import path (files, links, backups, packs) goes through `sanitizeBouquet`, which whitelists IDs, clamps numbers, caps strings and drops unknown fields. Migrations live in `migrate()`; newer versions are refused with a clear message.

## Rendering pipeline

1. `layoutBouquet(doc)` returns each head's position and direction (seeded, so it is reproducible).
2. Head geometry comes from a cache keyed by `id|colour|variant|detail`. There are up to three draw calls per head (petals, centre, green), and the geometry is merged in the accumulator.
3. Stems are built per instance as curves through the binding point, with leaves.
4. Wrapping is several sheet panels per layer, with pleats, peaks and a curled rim. The ribbon is a band plus strip loops and V-cut tails.
5. Lighting comes from preset rigs plus a locally generated `RoomEnvironment` PMREM (no HDR downloads). Tone mapping is Neutral.
6. Exports use a separate `WebGLRenderer` at the requested size, with the backdrop painted in 2D underneath.

Performance controls: a quality profile (detail, DPR, shadows, sway), on-demand rendering when idle, sway disabled above 45 stems, an LRU geometry cache, and lazy route chunks. Measured numbers are in DEVELOPMENT_LOG.md.

## Storage

IndexedDB database `until-real-ones` v1 has the stores `bouquets`, `drafts`, `media`, `letters`, `memories`, `renders` and `kv`. Upgrades only ever add stores. Settings live in a single localStorage key, `urw.settings.v1`.

## Optional sync boundary (not implemented)

Everything is local-first. A future Supabase sync would sit behind `persistence/db.ts`: real auth, RLS on every table, private storage buckets, and no service-role keys in the frontend. It was not built because no account or credentials were provided.
