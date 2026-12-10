# CLAUDE.md: working on this project

Read **DEVELOPMENT_LOG.md** first. It has the current status, what is verified, and the next tasks. Then read ARCHITECTURE.md as needed.

## Hard rules (from the owner)
- Never delete files, repos or user data. No destructive git, no force push, no resets.
- No personal content in source or commits. Her name, letters, photos and dates go only in the private pack (see PERSONALIZATION.md).
- Get explicit approval before the first public push or deploy. Don't create external accounts or paid services.
- Don't invent memories, dates or inside jokes, and don't write text that pretends to be in the owner's voice.
- No continuous music, no streaks or gamified growth, no "Open when…" letters, no voice messages.
- Don't mark anything complete without browser verification. Keep the DEVELOPMENT_LOG honest.

## Commands (Windows; Node lives outside Git Bash PATH)
- PowerShell: prefix with `$env:Path = [System.Environment]::GetEnvironmentVariable("Path","Machine") + ";" + [System.Environment]::GetEnvironmentVariable("Path","User")`
- Bash: `export PATH="/c/Program Files/nodejs:$PATH"`
- Dev server: `npx vite --port 5317 --strictPort --host 127.0.0.1`
- Tests: `npx vitest run`. Typecheck: `npx tsc -p tsconfig.json --noEmit`. Build: `npm run build`.
- Screenshot: `node tools/qa/shot.mjs "/studio?template=first-sunflowers" qa-output/x.png 1440 900 20000 [full|mobile|dark|reduced]`
  - `QA_STORAGE='{"urw.settings.v1":"{...}"}'` seeds settings. `QA_CLICK='.selector'` clicks before capture. Add `?noentrance` to a route to skip the entrance.
- Perf: `QA_HEADLESS=1 node tools/qa/perf.mjs high` (uses the dev-only `window.__qa` hook).
- Zoomed flower QA: `#/contact?ids=sunflower,rose&tile=380&cols=4&bg=3a4048`

## Conventions
- Recipes are pure data in `src/catalog/flowers.ts`; geometry builders live in `src/botany`. When adding a flower, give it its own recipe parameters (tests reject identical recipes).
- Every import path must go through `sanitizeBouquet` or `sanitizePack`.
- When adding to the IndexedDB schema, bump `DB_VERSION` and only add stores.
