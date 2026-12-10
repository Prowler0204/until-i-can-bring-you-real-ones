// Frame rate of the opening (seal → burn → title → enter) on the production build.
// Usage: node tools/qa/fps.mjs [baseUrl] [scale]   scale = deviceScaleFactor (default 1.5, a typical laptop)
import { chromium } from 'playwright';
const base = process.argv[2] || 'http://127.0.0.1:5340/until-i-can-bring-you-real-ones/';
const scale = Number(process.argv[3] || 1.5);
const b = await chromium.launch({ channel: 'chrome', headless: true, args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist', '--disable-renderer-backgrounding', '--disable-background-timer-throttling'] });
const ctx = await b.newContext({ viewport: { width: 1280, height: 800 }, deviceScaleFactor: scale });
await ctx.addInitScript(() => {
  window.__f = [];
  window.__lt = [];
  new PerformanceObserver((l) => l.getEntries().forEach((e) => window.__lt.push([e.startTime, e.duration]))).observe({ type: 'longtask', buffered: true });
  let last = 0;
  const f = (t) => { if (last) window.__f.push([t, t - last]); last = t; requestAnimationFrame(f); };
  requestAnimationFrame(f);
});
const p = await ctx.newPage();
p.on('pageerror', (e) => console.log('[err]', e.message));
await p.goto(base);
await p.waitForSelector('.seal-hit', { timeout: 60000 });
await p.waitForTimeout(2500);
const win = async (label, ms) => {
  const t0 = await p.evaluate(() => performance.now());
  await p.waitForTimeout(ms);
  const r = await p.evaluate((t0) => window.__f.filter((x) => x[0] >= t0).map((x) => x[1]), t0);
  const lt = await p.evaluate((t0) => window.__lt.filter((x) => x[0] >= t0).map((x) => Math.round(x[1])), t0);
  r.sort((a, b) => a - b);
  const avg = r.reduce((a, x) => a + x, 0) / r.length;
  console.log(`${label.padEnd(14)} fps ${(1000 / avg).toFixed(0).padStart(3)} | median ${r[r.length >> 1].toFixed(1)}ms p95 ${r[Math.floor(r.length * 0.95)].toFixed(1)}ms max ${r[r.length - 1].toFixed(0)}ms | long tasks ${JSON.stringify(lt)}`);
};
await win('idle seal', 2000);
const bb = await p.locator('.seal-hit').boundingBox();
await p.mouse.click(bb.x + bb.width / 2, bb.y + bb.height / 2);
await win('warm+burn', 3000);
await win('burn+tilt', 3000);
await win('title', 3000);
await win('title+site', 3000);
await b.close();
