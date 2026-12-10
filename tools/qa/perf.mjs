// Performance harness: headed Chrome on the real GPU. Loads 10 / 30 / 60-stem bouquets
// (with wrapping, ribbon and accessories) in the studio at High quality and records:
//  - build+first-frame time after loading the bouquet
//  - frame-time distribution over 6 s of the idle sway animation
// Usage: node tools/qa/perf.mjs [quality=high|performance]
import { chromium } from 'playwright';
const quality = process.argv[2] || 'high';
const base = process.env.QA_URL || 'http://127.0.0.1:5317/';
const headless = process.env.QA_HEADLESS === '1';
const browser = await chromium.launch({ channel: 'chrome', headless, args: [...(headless ? ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist'] : []), '--disable-backgrounding-occluded-windows', '--disable-renderer-backgrounding', '--disable-background-timer-throttling'] });
const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
await ctx.addInitScript((q) => localStorage.setItem('urw.settings.v1', JSON.stringify({ quality: q, introOnEveryVisit: false, visits: 3, motion: 'full' })), quality);
const page = await ctx.newPage();
await page.bringToFront();
await page.goto(base + '#/studio');
await page.waitForFunction(() => window.__qa && document.querySelector('canvas.stage-canvas, .stage-canvas canvas'), null, { timeout: 30000 });
await page.waitForTimeout(3000);
const gpu = await page.evaluate(() => {
  const c = document.createElement('canvas').getContext('webgl2');
  const ext = c && c.getExtension('WEBGL_debug_renderer_info');
  return ext ? c.getParameter(ext.UNMASKED_RENDERER_WEBGL) : 'unknown';
});
console.log('GPU:', gpu, '| quality:', quality);
for (const n of [10, 30, 60]) {
  const r = await page.evaluate(async (n) => {
    const qa = window.__qa;
    const t0 = performance.now();
    qa.studio.getState().load(qa.makeBouquet(n));
    // wait two frames for React commit + first WebGL frame
    await new Promise((res) => requestAnimationFrame(() => requestAnimationFrame(res)));
    const firstFrame = performance.now() - t0;
    await new Promise((res) => setTimeout(res, 4000));
    const deltas = [];
    let last = performance.now();
    await new Promise((res) => {
      const end = last + 6000;
      const f = (t) => {
        deltas.push(t - last);
        last = t;
        if (t < end) requestAnimationFrame(f);
        else res();
      };
      requestAnimationFrame(f);
    });
    deltas.sort((a, b) => a - b);
    const p = (q) => deltas[Math.min(deltas.length - 1, Math.floor(q * deltas.length))];
    const mem = performance.memory ? Math.round(performance.memory.usedJSHeapSize / 1048576) : null;
    return { n, firstFrameMs: Math.round(firstFrame), fpsMedian: Math.round(1000 / p(0.5)), p95ms: +p(0.95).toFixed(1), worstMs: +deltas[deltas.length - 1].toFixed(1), frames: deltas.length, heapMB: mem };
  }, n);
  console.log(JSON.stringify(r));
}
await browser.close();
