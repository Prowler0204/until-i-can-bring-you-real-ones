// Jank profile of the production build: long tasks and dropped frames per phase.
// Usage: node tools/qa/profile.mjs [baseUrl]   (default http://127.0.0.1:5340/until-i-can-bring-you-real-ones/)
import { chromium } from 'playwright';
const base = process.argv[2] || 'http://127.0.0.1:5340/until-i-can-bring-you-real-ones/';
const b = await chromium.launch({ channel: 'chrome', headless: true, args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist', '--disable-renderer-backgrounding', '--disable-background-timer-throttling'] });
const ctx = await b.newContext({ viewport: { width: 1440, height: 900 } });
await ctx.addInitScript(() => {
  window.__lt = [];
  window.__fr = [];
  new PerformanceObserver((l) => l.getEntries().forEach((e) => window.__lt.push([Math.round(e.startTime), Math.round(e.duration)]))).observe({ type: 'longtask', buffered: true });
  let last = performance.now();
  const f = (t) => { if (t - last > 50) window.__fr.push([Math.round(last), Math.round(t - last)]); last = t; requestAnimationFrame(f); };
  requestAnimationFrame(f);
});
const p = await ctx.newPage();
p.on('pageerror', (e) => console.log('[err]', e.message));
const mark = async (name) => { const t = await p.evaluate(() => performance.now()); console.log(`-- ${name} @ ${Math.round(t)}ms`); return t; };
const drain = async (label, from) => {
  const r = await p.evaluate((from) => ({ lt: window.__lt.filter((x) => x[0] >= from), fr: window.__fr.filter((x) => x[0] >= from) }), from);
  const tot = r.lt.reduce((a, x) => a + x[1], 0);
  console.log(`${label}: longtasks ${r.lt.length} (total ${tot}ms, max ${Math.max(0, ...r.lt.map((x) => x[1]))}ms) | frame gaps >50ms ${r.fr.length} (max ${Math.max(0, ...r.fr.map((x) => x[1]))}ms)`);
  console.log('   top tasks:', JSON.stringify(r.lt.sort((a, b) => b[1] - a[1]).slice(0, 6)));
};
await p.goto(base, { waitUntil: 'commit' });
let t = 0;
await p.waitForSelector('.entrance', { timeout: 60000 }); await mark('entrance element');
await p.waitForSelector('.seal-hit', { timeout: 60000 }); const tSeal = await mark('seal ready');
await drain('LOAD → seal ready', 0);
await p.waitForTimeout(2000);
const bb = await p.locator('.seal-hit').boundingBox();
t = await mark('click seal');
await p.mouse.click(bb.x + bb.width / 2, bb.y + bb.height / 2);
await p.waitForSelector('.phase-revealed', { timeout: 30000 }); await mark('revealed');
await p.waitForTimeout(3000);
await drain('BURN + reveal', t);
t = await mark('enter home');
await p.click('.entrance-enter');
await p.waitForTimeout(6000);
await drain('HOME', t);
t = await mark('library');
await p.evaluate(() => (location.hash = '#/library'));
await p.waitForTimeout(3000);
for (let i = 0; i < 8; i++) { await p.mouse.wheel(0, 700); await p.waitForTimeout(400); }
await p.waitForTimeout(2000);
await drain('LIBRARY + scroll', t);
t = await mark('studio');
await p.evaluate(() => (location.hash = '#/studio?template=first-sunflowers'));
await p.waitForTimeout(8000);
await drain('STUDIO', t);
await b.close();
