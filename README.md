# Until I Can Bring You Real Ones Everyday

A private floral atelier between Earth and the stars: a gift website where flowers can be received, arranged, kept and sent, even when real ones can't be.

- **Real 3D flowers.** 127 procedurally grown species (plus 16 greenery and fillers), built from their botanical structure: phyllotaxis discs, spiral roses, whorls, racemes, umbels, orchids and tropicals.
- **Bouquet studio.** Assisted and manual arranging, 12 arrangement styles, wrapping papers, ribbons, vessels, keepsakes, cards, and undo/redo.
- **Illustrated 2.5D mode.** Watercolour, botanical ink and vintage-plate styles, exported as real vector SVG.
- **Photographs.** PNG, transparent PNG, JPEG, phone wallpaper, printable card, turntable GIF and WebM video.
- **Local-first and private.** Saved in IndexedDB, with backups, share links, sealed gift files and a private content pack.
- **Cinematic entrance.** An envelope dissolving beside a candle, then the sunflower bouquet and a letter.

## Run it

```bash
npm install --ignore-scripts
npm run dev          # http://localhost:5173
npm test             # unit tests
npm run build        # production build in dist/
```

Requires Node 20+. Useful routes: `#/` home, `#/studio`, `#/library`, `#/collection`, `#/keepsakes`, `#/preferences`, `#/setup` (pack workshop), and `#/contact` (contact sheet of every 3D flower).

## Documents

| | |
|---|---|
| [DEVELOPMENT_LOG.md](DEVELOPMENT_LOG.md) | **Current status: start here** |
| [ARCHITECTURE.md](ARCHITECTURE.md) | Modules, data model, rendering pipeline |
| [DESIGN_SYSTEM.md](DESIGN_SYSTEM.md) | Palette, type, materials, motion rules |
| [PERSONALIZATION.md](PERSONALIZATION.md) | How to add her name, the letter and photos privately |
| [PRIVACY.md](PRIVACY.md) | What is stored where, and what sharing reveals |
| [DEPLOYMENT.md](DEPLOYMENT.md) | GitHub Pages steps (approval required before first push) |
| [ROADMAP.md](ROADMAP.md) | What's done and what's next |
| [RESEARCH.md](RESEARCH.md) · [ASSET_LICENSES.md](ASSET_LICENSES.md) | References and licences |
