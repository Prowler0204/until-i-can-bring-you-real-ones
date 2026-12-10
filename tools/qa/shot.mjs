// Screenshot helper. Usage:
//   node tools/qa/shot.mjs <hashPath> <out.png> [width] [height] [waitMs] [extra flags: dark|reduced|mobile|headed|full]
// Example: node tools/qa/shot.mjs /contact qa-output/contact.png 1700 1000 15000 full
import { chromium } from 'playwright';
import { mkdirSync } from 'node:fs';
import { dirname } from 'node:path';

const [, , path = '/', out = 'qa-output/shot.png', w = '1440', h = '900', wait = '4000', ...flags] = process.argv;
const base = process.env.QA_URL || 'http://127.0.0.1:5317/';
mkdirSync(dirname(out), { recursive: true });
const headed = flags.includes('headed');
const browser = await chromium.launch({
  channel: 'chrome',
  headless: !headed,
  args: headed ? [] : ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'],
});
const mobile = flags.includes('mobile');
const ctx = await browser.newContext({
  viewport: { width: mobile ? 390 : Number(w), height: mobile ? 844 : Number(h) },
  deviceScaleFactor: mobile ? 2 : 1,
  isMobile: mobile,
  hasTouch: mobile,
  colorScheme: flags.includes('dark') ? 'dark' : 'light',
  reducedMotion: flags.includes('reduced') ? 'reduce' : 'no-preference',
});
const page = await ctx.newPage();
const logs = [];
page.on('console', (m) => {
  if (['error', 'warning'].includes(m.type())) logs.push(`[${m.type()}] ${m.text()}`);
});
page.on('pageerror', (e) => logs.push(`[pageerror] ${e.message}\n${(e.stack || '').split('\n').slice(0, 8).join('\n')}`));
const pre = process.env.QA_STORAGE; // JSON of localStorage entries to seed
if (pre) await ctx.addInitScript((s) => { for (const [k, v] of Object.entries(JSON.parse(s))) localStorage.setItem(k, v); }, pre);
const t0 = Date.now();
await page.goto(base + '#' + path, { waitUntil: 'load' });
if (process.env.QA_CLICK) {
  for (const sel of process.env.QA_CLICK.split('||')) {
    await page.waitForTimeout(600);
    await page.click(sel, { timeout: 15000 }).catch((e) => logs.push('[click-fail] ' + sel + ' ' + e.message.split('\n')[0]));
  }
}
await page.waitForTimeout(Number(wait));
await page.screenshot({ path: out, fullPage: flags.includes('full') });
console.log(`saved ${out} in ${Date.now() - t0} ms`);
if (logs.length) console.log(logs.slice(0, 30).join('\n'));
await browser.close();
