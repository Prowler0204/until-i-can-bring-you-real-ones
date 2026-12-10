// Heaviest call stacks on a page load (production build). Usage: node tools/qa/stackprof.mjs "#/?noentrance" [ms]
import { chromium } from 'playwright';
const route = process.argv[2] || '#/?noentrance';
const b = await chromium.launch({ channel: 'chrome', headless: true, args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist'] });
const p = await b.newPage({ viewport: { width: 1440, height: 900 } });
const cdp = await p.context().newCDPSession(p);
await cdp.send('Profiler.enable');
await cdp.send('Profiler.setSamplingInterval', { interval: 250 });
await cdp.send('Profiler.start');
await p.goto('http://127.0.0.1:5340/until-i-can-bring-you-real-ones/' + route);
await p.waitForTimeout(Number(process.argv[3] || 5000));
const { profile } = await cdp.send('Profiler.stop');
const byId = new Map(profile.nodes.map((n) => [n.id, n]));
const parent = new Map();
for (const n of profile.nodes) for (const c of n.children || []) parent.set(c, n.id);
const name = (n) => `${n.callFrame.functionName || '(anon)'}@${n.callFrame.url.split('/').pop().split('-')[0]}`;
const agg = new Map();
profile.samples.forEach((id, i) => {
  const n = byId.get(id);
  if (/^\((idle|program|garbage)/.test(n.callFrame.functionName)) return;
  const chain = [];
  let cur = id;
  while (cur && chain.length < 40) { const nn = byId.get(cur); if (nn.callFrame.functionName !== '(root)') chain.push(name(nn)); cur = parent.get(cur); }
  // key: leaf + the first app-level frames (skip three internals)
  const app = chain.filter((f) => !/@(r3f|three)$/.test(f)).slice(0, 4);
  const k = chain[0] + '  <=  ' + app.join(' < ');
  agg.set(k, (agg.get(k) || 0) + (profile.timeDeltas[i] || 0) / 1000);
});
[...agg].sort((a, b) => b[1] - a[1]).slice(0, 18).forEach(([k, v]) => console.log(v.toFixed(0).padStart(5), k));
await b.close();
