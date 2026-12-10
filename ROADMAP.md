# Roadmap

Legend: ✅ done and verified in the browser · 🟡 done, needs more polish or testing · ⬜ not started

## Phase 1: vertical slice ✅
Celestial identity, entrance, three themes, 3D sunflower bouquet, navigation, 3D editor, wrap and ribbon, camera, local saving, PNG export.

## Phase 2: botanical engine and studio
- ✅ 127 distinct procedural flowers and 16 greenery entries, all rendered on the contact sheet (`#/contact`)
- 🟡 Per-species fidelity varies. Strongest: sunflower, rose, peony, ranunculus, lilies, tulip, calla, daffodil, hydrangea, iris, spikes, alliums. Weaker and worth refining: orchid sprays (petal layout), freesia, some tropicals, the fritillary's checker pattern (not modelled)
- ✅ Assisted and manual modes, 12 styles, smart arrange, randomize, surprise, templates, moods, companions, undo/redo, autosave
- ✅ Wrap: 19 papers, 4 folds, up to 3 layers, text. Ribbons: 8 materials, 5 bows, width and height
- ✅ 11 vessels (glass, ceramic, urn, basket, jar, teapot, hat box, heart box, crown)
- ✅ 18 keepsakes, including local Polaroid photos and an original cat
- ✅ 2.5D illustrated mode in 3 styles (shared document, vector SVG export)
- 🟡 Manual drag is implemented; touch-drag on real phones is untested

## Phase 3: personal ✅ (structure); 🟡 content pending
Gift bouquet with hidden messages, letter, private pack workshop and install, daily flower, special dates, letters, memories, collections, constellation gallery, moods, "Just because". The real words and photos come from the private pack.

## Phase 4: sharing and exports
- ✅ Share links (deflate, fragment, privacy-stripped), gift files (optionally sealed), received/sent, backup and restore
- ✅ Photography: aspects, resolutions, backdrops, card overlay, PNG, transparent PNG, JPEG, GIF, WebM
- 🟡 GIF and video tested only for build/typecheck, not yet run end to end in a browser
- ⬜ GLB export (optional)
- ⬜ Supabase sync (optional; needs an account and approval)

## Phase 5: refinement
- ✅ PWA manifest, icons, service worker; unit tests (18)
- 🟡 Mobile layout written with bottom sheets; real-device QA pending
- ⬜ Playwright end-to-end suite (only screenshot and perf harnesses exist)
- ⬜ Accessibility audit with a screen reader

## Phase 6: deployment ✅
Live on GitHub Pages since 2026-12-10 (see DEPLOYMENT.md).
