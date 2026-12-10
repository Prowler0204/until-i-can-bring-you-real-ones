# Deployment: GitHub Pages

> **Nothing has been pushed or published.** The first public push needs your explicit approval of what becomes public.

## What would become public
The built site (`dist/`): code, the procedural flower engine, generic copy, and the placeholder letter. There is no personal content. You can check the source with `git ls-files` before pushing.

## Steps (after approval)
1. Confirm the repository name (suggested: `until-i-can-bring-you-real-ones`) and its visibility. Pages on a private repository needs a paid GitHub plan; the site itself is public either way.
2. Create the repository and push `main`:
   ```bash
   gh repo create until-i-can-bring-you-real-ones --public --source . --remote origin
   git push -u origin main
   ```
3. On GitHub: **Settings → Pages → Build and deployment → Source: GitHub Actions**.
4. The workflow (`.github/workflows/deploy.yml`) typechecks, runs the tests, builds with `BASE_PATH=/<repo>/`, refuses to publish if pack or backup files appear in `dist/`, and deploys.
5. Verify the published URL: home, entrance, studio (WebGL), saving and reloading, a share link round trip, mobile, and PWA install.

The router uses hash routes (`#/studio`), so GitHub Pages needs no 404 tricks. If the repository name changes, the base path follows it automatically in CI. For a local production check, run `npm run build && npx vite preview`.
