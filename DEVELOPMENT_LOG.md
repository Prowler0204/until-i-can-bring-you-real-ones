# Development log: single source of truth for status

## Current status (2026-12-10)
**Deployed** (with approval) to https://prowler0204.github.io/until-i-can-bring-you-real-ones/ through GitHub Actions: typecheck, tests, build, private-file guard, then Pages. On the live site I checked the entrance, home, studio (3D) and the mobile library: no console errors and no CSP violations. Phases 1–4 are implemented and Phase 5 is partly done.

### Redesign (2026-12-10, deployed with approval in commit 483f597)
On the live site (headed Chrome, 1440×900) I checked the opening (idle, seal click, burn, title) and Open your flowers taking you to the home page: no console errors.
- **Palette:** Night uses navy, sand and tangerine (default); Morning is the same palette on sand paper; Dusk uses charcoal, dusty purple and gold. The tokens are in `global.css`, the sky colours in `src/sky/render.ts` STYLES, swatches in Preferences, and theme-color in App, index.html and the manifest. Verified by screenshot on the home page in all three themes, the studio (Night), the library (Dusk) and keepsakes on mobile (Morning).
- **Opening rebuilt** as a three.js scene (see DESIGN_SYSTEM.md, "The opening"). Verified in headed Chrome at 1440×900 (Night and Dusk) and on mobile at 390×844 (idle, burning, revealed), plus reduced motion (still scene, then Enter shows the title). Bugs fixed on the way:
  - The old entrance painted white in dev: React StrictMode's cleanup forced the context lost, and the remount reused the dead canvas. The fix is a fresh canvas per mount.
  - The seal's tap target was projected before the camera matrices had been updated, which put it off-screen. Fixed.
- **Not yet verified:** the opening without WebGL, a real phone, and frame rate during the burn on a weak GPU. The flowers agent's partial work (paper shading and wrinkles in `packaging.ts`/`textures.ts`, the `lamplight` preset, now used for Night) renders without errors but hasn't been reviewed in detail.
- tsc clean, 31 tests passing, build OK.

### Studio: Surprise me, saving, manual drags (2026-12-11)
- **Surprise me overwrote saved bouquets.** It loaded the new bouquet with the current id and link, so after "Keep this bouquet" the next surprise replaced the kept one (autosave). It now loads as a new, unsaved bouquet. Verified: keep, surprise, keep, surprise, keep leaves three bouquets in the Collection.
- **More surprises.** 25 more curated bouquets (wrapped, in vessels, in boxes; 35 in all), and Surprise me now picks a curated set 60% of the time (mood mixes the rest). It won't repeat the same one twice in a row. `src/bouquet/recipes.test.ts` checks every template names real flowers, materials, styles and vessels, and that 300 surprises give over 150 different bouquets.
- **Manual drags stay inside the wrap.** `clampToWrap` (arrange.ts) sizes the wrap from the rest of the bouquet and pulls a dragged or nudged head back inside the paper. It's applied in the store, so the Position buttons are covered too. Tested in the browser and in the unit test.
- **The view held still badly while dragging a flower (dev only).** In StrictMode React builds the memo twice; the discarded OrbitControls had attached itself to the canvas and kept turning the camera. The controls are now built detached and attached in the effect, and a capture-phase listener disables them before the first move of a flower drag.

### Opening frame rate and rotation after edits (2026-12-11)
- **Opening was GPU-bound.** Measured with `tools/qa/fps.mjs` (production build, laptop GPU): on a 2x screen the seal and burn ran at about 20 fps (48 ms frames). Causes: the candle's point-light shadow (a 6-face cube map) was redrawn every frame, and the scene rendered at up to 2x with MSAA. Now the shadow is drawn once (and refreshed only while the wax melts), and the opening caps at 1.25x. On a 2x screen it runs at 60+ fps; 1x is unchanged. Screenshots at 2x still look sharp (soft candlelit scene).
- **Nothing draws behind the cover.** `src/app/cover.ts` marks when the opening covers the site; a stage stays at `frameloop='never'` until the opening starts to leave. The title phase went from ~20 to 140+ fps on a 2x screen.
- Still there: one ~280 ms task while the title is up (the home stage builds its PMREM environment). It happens behind a still title card.
- **Rotation broke after any edit.** In `Controls`, the effect that disposed OrbitControls depended on `target`, so a changed arrangement disconnected the pointer listeners for good. Dispose now only runs on unmount, a separate effect moves the pivot, and `connect()` re-attaches on each run (also covers the StrictMode remount). Verified: after adding a stem in the Studio, dragging still rotates.

### Smoothness, loading and wraps (2026-12-10, after the redesign)
Measured on the production build (`vite preview`), headless Chrome on the laptop GPU (D3D11), with `tools/qa/profile.mjs` (long tasks and frame gaps per phase), `cpuprof.mjs` and `stackprof.mjs` (where the time goes).

| | Before | After |
|---|---|---|
| Load until the seal can be touched | 5.9 s, 5.3 s of main-thread blocking (one 2.6 s freeze) | 1.6 s, 0.69 s of blocking (all while the dark room is still) |
| Burn and title | fine | no long tasks; site builds behind the title with frame gaps of 70 ms at most |
| Entering home | 0.96 s of blocking | 146 ms worst task |
| Library and scroll | 346 ms worst task | none |
| Studio | 560 ms of blocking | 76–143 ms |

What changed:
- **Shader compiles no longer block.** `checkShaderErrors` is development-only, and the stage and opening use `compileAsync` (parallel compile) before the first frame. The stage canvas stays blank and fades in when ready.
- **Thumbnail renderers** have no environment map (a PMREM build cost about 300 ms of blocking; with a hemisphere fill the result is visually identical). Jobs run in idle time and compile asynchronously.
- **Opening first, site later.** The site isn't mounted while the opening plays, so the home page never flashes first. Both opening chunks are fetched in parallel. A static candlelit "room" (`.entrance-shell`, `--entrance-room`) is the first paint, and `index.html` has a dark background before any CSS loads. The 3D table fades into that room, and the star sky appears only as the view lifts off the table. The site mounts behind the title 2.6 s after it appears, so home is ready when "Open your flowers" is pressed.
- **Wraps:** `src/bouquet/wrapShape.ts` is the one shared wrap silhouette. The layout keeps every head inside the paper: flowers are drawn in (or lifted if crowded), and greenery is drawn in so its sprigs rise over the rim. Leaves grow only above the rim (stripped inside the paper).
- **Stems:** a gentle bow and a lean under the head, gathered into a bundle below the tie, cut to slightly different lengths, and a little thinner (2.8 mm).
- Verified by screenshots: the studio with four wrapped templates, the opening flow on desktop and mobile, and home on mobile. 31 tests pass and tsc is clean.
- Not yet verified: a real phone, and the stage's environment map (about 250 ms once per page with a 3D bouquet; it happens behind the fade).

### Verified in a real browser (screenshots in `qa-output/`, git-ignored)
- Entrance (previous 2D version, now replaced; see above).
- Home: the gift bouquet (theme-aware backdrop), letter, daily flower, Just because, moods and templates. Checked in daylight and midnight.
- Studio (desktop 1440 and 1200, mobile 390): catalog thumbnails, the 3D bouquet, inspector, toolbar, and bottom sheets on mobile.
- Illustrated mode: watercolour, ink and vintage styles all render distinctly.
- Library page. The production build under `/until-i-can-bring-you-real-ones/` with CSP: no console errors.
- Contact sheet of all 143 entries (`#/contact`): every recipe builds and renders.

### Verified by tests (`npm test`, 18 passing)
- The catalog has ≥ 100 flowers, unique IDs, unique recipes, and non-empty, finite geometry for every flower.
- The sanitiser survives hostile input (bad IDs, `javascript:` colours, huge numbers, oversized text); future versions are refused.
- Layout is deterministic, with every style × container combination free of NaNs, and manual positions are respected.
- Share links round-trip and strip the card, hidden messages and photos by default; tampered links are rejected.
- Seal and unseal work with PBKDF2/AES-GCM and reject a wrong passphrase.
- Pack sanitising drops `javascript:` song links and invalid dates.
- Illustrated SVG escapes user text and contains no `<image>` or `<script>`.

### Performance (measured on this laptop, Intel UHD Graphics 0x46A3, D3D11, headless Chrome on hardware ANGLE)
| Stems (with wrap, ribbon, cat and pearls) | High quality | Performance quality |
|---|---|---|
| 10 | 72 fps median, p95 20.9 ms | Renders on demand; idle frames are free |
| 30 | 73 fps median, p95 20.8 ms | Renders on demand; idle frames are free |
| 60 | 37 fps median, p95 29.5 ms | Renders on demand; idle frames are free |

- Bouquet rebuild after a change takes 0.2–0.4 s. The first load takes about 1.9 s, which includes shader compilation.
- The JS heap is about 40–58 MB.
- The display runs at 144 Hz.
- Sway now stops above 45 stems, so large bouquets render on demand.
- Headed runs were throttled to 1 fps when the display slept or the window was occluded. That is an environment artefact; use `QA_HEADLESS=1 node tools/qa/perf.mjs`.

### End-to-end click-through (`node tools/qa/e2e.mjs`, headless SwiftShader): 12 steps
Covers: open the studio template, keep, add from the catalog plus undo/redo, the **PNG photograph** (about 1.1 MB, bouquet verified visually in the preview), creating a **share link**, a **sealed gift file**, the recipient opening the link and keeping it, **importing the sealed file with its passphrase**, collection thumbnails, trash and restore, the constellation gallery, **backup export**, and draft recovery after reload. 5 of the last 6 runs passed every step. The one failure was a photo timeout under software rendering that did not reproduce.

Bugs found and fixed by it:
1. `webglAvailable()` created a new WebGL context on every Studio render. Chrome caps live contexts and killed the oldest, which was the live stage. It's now probed once, released and cached.
2. The Stage's forwarded ref was captured before the canvas existed, so Photograph silently did nothing. The bridge now writes the ref directly, and the dialog waits for it or shows an error.
3. The exporter now reuses the stage's own context (resize, render, composite, restore within one task) instead of creating new contexts. It also checks pixel coverage, so an empty render is an error rather than a backdrop-only image.
4. The entrance now releases its GL context on exit.

### Not yet verified / known gaps (honest list)
- GIF and WebM export, backup **restore**, the private-pack install flow and manual drag are written and typechecked but **not yet clicked through** in a browser.
- Weaker flowers: freesia (florets still stack) and some tropicals. The fritillary has no checker pattern. Orchids were rebuilt this session and now read correctly.
- Real-phone touch testing, the offline/PWA install flow, and a screen-reader pass are still to do.
- There's no Playwright end-to-end suite yet; only `tools/qa/shot.mjs` and `perf.mjs` exist.
- The reference websites were not browsed (see RESEARCH.md).

## Next tasks (in order)
1. Extend `tools/qa/e2e.mjs` to cover GIF and WebM export, backup **restore**, pack install through the workshop, and a manual drag. Fix what breaks.
2. Refine freesia (an arching one-sided spray with upward funnels), then re-check the full contact sheet.
3. Test on a real phone: touch orbit versus drag, the bottom sheets, and PWA install.
4. Accessibility pass: focus order in the studio, labels on the stage, a keyboard path for manual moves (the nudge buttons exist).
5. Personalisation: the owner prepares the private pack at `#/setup` on the live site and sends it to her.

## Decisions
- No drei and no HDR downloads. The env map is RoomEnvironment PMREM; tone mapping is Neutral (ACES desaturated yellows).
- Petal cup is a circular roll (wraps properly), with `flare` for trumpets and `lobe` for heart shapes.
- Backdrops are painted in 2D and shared by the screen and exports. Shadows fade radially on a custom ShadowMaterial.
- Hash routing for GitHub Pages. The CSP is injected only at build time, because Vite dev needs inline scripts.
- Fonts are self-hosted through @fontsource.
- Gotcha: newer Chrome returns a Promise from `window.scrollTo`, so effects must use braces.
- Gotcha: in Python patch scripts, escape `\n` carefully inside TS strings. This broke the shadow shader once.
