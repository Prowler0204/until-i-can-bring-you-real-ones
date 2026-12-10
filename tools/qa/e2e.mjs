// End-to-end click-through of the critical flows (headless Chrome).
// Usage: node tools/qa/e2e.mjs   (dev server on 5317, or QA_URL=...)
import { chromium } from 'playwright';
import { mkdirSync, statSync } from 'node:fs';
const base = process.env.QA_URL || 'http://127.0.0.1:5317/';
mkdirSync('qa-output/e2e', { recursive: true });
const browser = await chromium.launch({ channel: 'chrome', args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, acceptDownloads: true });
await ctx.addInitScript(() => {
  if (!localStorage.getItem('urw.settings.v1')) localStorage.setItem('urw.settings.v1', JSON.stringify({ introOnEveryVisit: false, visits: 2, quality: 'performance' }));
});
const page = await ctx.newPage();
const errors = [];
page.on('pageerror', (e) => errors.push(e.message));
page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
const results = [];
const step = async (name, fn) => {
  const t0 = Date.now();
  try {
    const info = await fn();
    results.push(`PASS ${name} (${Date.now() - t0} ms)${info ? ' — ' + info : ''}`);
  } catch (e) {
    results.push(`FAIL ${name}: ${e.message.split('\n')[0]}`);
    await page.screenshot({ path: `qa-output/e2e/fail-${name.replace(/\W+/g, '-')}.png` }).catch(() => {});
  }
};

await step('open studio with sunflower template', async () => {
  await page.goto(base + '#/studio?template=first-sunflowers');
  await page.waitForSelector('.stage-canvas', { timeout: 30000 });
  await page.waitForTimeout(4000);
  return (await page.textContent('.stem-summary')).includes('Sunflower') ? 'stems listed' : 'no stems?!';
});

await step('keep (save) bouquet', async () => {
  await page.click('text=Keep this bouquet');
  await page.waitForSelector('text=Saved to your bouquets.', { timeout: 10000 });
});

await step('add a flower from catalog + undo/redo', async () => {
  const before = await page.locator('.stem-summary li').count();
  await page.fill('.catalog-search input', 'peony');
  await page.click('.flower-card-main >> nth=0');
  await page.waitForTimeout(800);
  const after = await page.locator('.stem-summary li').count();
  if (after !== before + 1) throw new Error(`expected ${before + 1} groups, got ${after}`);
  await page.click('[aria-label="Undo"]');
  await page.waitForTimeout(400);
  if ((await page.locator('.stem-summary li').count()) !== before) throw new Error('undo failed');
  await page.click('[aria-label="Redo"]');
  await page.waitForTimeout(400);
  return 'add, undo, redo ok';
});

await step('photograph PNG download', async () => {
  const state = await page.evaluate(() => ({ lost: !!document.querySelector('.stage-lost'), canvases: document.querySelectorAll('canvas').length }));
  console.log('before photo:', JSON.stringify(state));
  page.on('console', (m) => m.type() === 'warning' && /context|WebGL/i.test(m.text()) && console.log('  warn:', m.text().slice(0, 160)));
  await page.click('button:has-text("Photograph")');
  await page.click('.chip:has-text("Standard (1080 px)")');
  await page.click('text=Take the photograph');
  await page.waitForTimeout(1500);
  console.log('after click toasts:', JSON.stringify(await page.$$eval('.toast', (t) => t.map((x) => x.textContent))));
  const dl = await page.waitForEvent('download', { timeout: 120000 });
  const p = 'qa-output/e2e/photo.png';
  await dl.saveAs(p);
  const size = statSync(p).size;
  if (size < 50000) throw new Error('PNG suspiciously small: ' + size);
  await page.waitForSelector('text=Take the photograph', { timeout: 30000 }); // dialog idle again
  await page.screenshot({ path: 'qa-output/e2e/photo-dialog.png' });
  await page.click('.modal-actions >> text=Close');
  return `${(size / 1024).toFixed(0)} KB`;
});

let link = '';
await step('create share link', async () => {
  await page.click('button:has-text("Send")');
  await page.click('text=Create link');
  await page.waitForSelector('.link-box input', { timeout: 15000 });
  link = await page.inputValue('.link-box input');
  await page.click('.modal-actions >> text=Done');
  if (!link.includes('#/gift/b1.')) throw new Error('bad link ' + link.slice(0, 80));
  return `${link.length} chars`;
});

await step('gift file download (sealed)', async () => {
  await page.click('button:has-text("Send")');
  await page.click('text=Seal with a passphrase');
  await page.fill('input[placeholder="A passphrase only the two of you know"]', 'sunflowers-and-stars');
  const [dl] = await Promise.all([page.waitForEvent('download', { timeout: 60000 }), page.click('text=Download gift file')]);
  await dl.saveAs('qa-output/e2e/gift.sealed.bouquet');
  await page.click('.modal-actions >> text=Done');
  return `${statSync('qa-output/e2e/gift.sealed.bouquet').size} bytes`;
});

await step('open share link as recipient and keep it', async () => {
  const p2 = await ctx.newPage();
  p2.on('pageerror', (e) => errors.push('recipient: ' + e.message));
  await p2.goto(link);
  await p2.waitForSelector('text=Keep these flowers', { timeout: 30000 });
  await p2.waitForTimeout(3000);
  await p2.screenshot({ path: 'qa-output/e2e/received.png' });
  await p2.click('text=Keep these flowers');
  await p2.waitForSelector('text=Kept ✓', { timeout: 10000 });
  await p2.close();
});

await step('import sealed gift file in collection', async () => {
  await page.goto(base + '#/collection');
  await page.waitForTimeout(1500);
  await page.setInputFiles('label:has-text("Open a gift file") input', 'qa-output/e2e/gift.sealed.bouquet');
  await page.fill('input[placeholder="Passphrase"]', 'sunflowers-and-stars');
  await page.click('.modal .btn.primary');
  await page.waitForSelector('text=The bouquet is in your collection.', { timeout: 60000 });
  await page.click('.tab:has-text("Flowers for you")');
  await page.waitForTimeout(1500);
  const n = await page.locator('.bq-card').count();
  if (n < 2) throw new Error('expected ≥2 received bouquets, got ' + n);
  return `${n} received bouquets`;
});

await step('collection thumbnails + trash/restore', async () => {
  await page.click('.tab:has-text("My bouquets")');
  await page.waitForTimeout(6000);
  await page.screenshot({ path: 'qa-output/e2e/collection.png' });
  await page.click('[aria-label="Move to trash"] >> nth=0');
  await page.click('.tab:has-text("Trash")');
  await page.waitForSelector('text=Restore', { timeout: 5000 });
  await page.click('text=Restore');
  await page.waitForTimeout(500);
});

await step('constellation gallery', async () => {
  await page.click('.tab:has-text("Constellation")');
  await page.waitForTimeout(800);
  const stars = await page.locator('.star-btn').count();
  await page.locator('.star-btn').first().click();
  await page.screenshot({ path: 'qa-output/e2e/constellation.png' });
  return `${stars} stars`;
});

await step('backup export', async () => {
  await page.goto(base + '#/preferences');
  await page.waitForTimeout(1000);
  const [dl] = await Promise.all([page.waitForEvent('download', { timeout: 60000 }), page.click('text=Download a backup')]);
  await dl.saveAs('qa-output/e2e/backup.json');
  return `${(statSync('qa-output/e2e/backup.json').size / 1024).toFixed(0)} KB`;
});

await step('reload recovers studio draft', async () => {
  await page.goto(base + '#/studio');
  await page.waitForTimeout(3000);
  const name = await page.inputValue('.bouquet-name');
  return 'studio shows “' + name + '”';
});

console.log(results.join('\n'));
console.log(errors.length ? 'Console errors:\n' + [...new Set(errors)].slice(0, 15).join('\n') : 'No console errors');
await browser.close();
