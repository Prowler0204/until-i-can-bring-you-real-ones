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
