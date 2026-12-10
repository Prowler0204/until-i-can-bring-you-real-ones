// Entrance sequence: waits for the seal, clicks it with a raw mouse click (page.click would scroll the overlay),
// and captures frames. Usage: node tools/qa/entrance-seq.mjs <outDir> [w h mobile]; env SEQ=[[ms,"name"],...], THEME=dusk.
// Expects a dev server on 127.0.0.1:5330.
import { chromium } from 'playwright';
const [, , O, W = '1440', H = '900', mobile] = process.argv;
const b = await chromium.launch({ channel: 'chrome', headless: false });
const p = await b.newPage({ viewport: { width: +W, height: +H }, deviceScaleFactor: mobile ? 2 : 1, isMobile: !!mobile, hasTouch: !!mobile });
p.on('pageerror', e => console.log('[err]', e.message));
if (process.env.THEME) await p.addInitScript((t) => localStorage.setItem('urw.settings.v1', JSON.stringify({ theme: t, themeChosen: true })), process.env.THEME);
await p.goto('http://127.0.0.1:5330/#/', { waitUntil: 'load' });
await p.waitForSelector('.seal-hit', { timeout: 60000 });
await p.waitForTimeout(1500);
const t0 = Date.now();
{ const bb = await p.locator('.seal-hit').boundingBox(); await p.mouse.click(bb.x + bb.width / 2, bb.y + bb.height / 2); }
for (const [ms, name] of (process.env.SEQ ? JSON.parse(process.env.SEQ) : [[700, 'warm'], [2200, 'burn1'], [3800, 'burn2'], [5600, 'tilt'], [9000, 'rev']])) {
  await p.waitForTimeout(Math.max(0, ms - (Date.now() - t0)));
  await p.screenshot({ path: `${O}/s-${name}${mobile ? '-m' : ''}.png` });
  console.log(name, Date.now() - t0, await p.evaluate(() => document.querySelector('.entrance')?.className));
}
await b.close();
