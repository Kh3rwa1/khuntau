// Performance and loading numbers for a new phone, repeatable (18 Dec, docs/perf-baseline.md).
//   node tools/measure.mjs                    all of it, 3 load runs per quality, prints a markdown table
//   node tools/measure.mjs --root DIR         measure another copy of public/ (e.g. `git archive <sha> public | tar -x -C /tmp/base`, then --root /tmp/base/public)
//   node tools/measure.mjs --q low --only load --enter    also tap PLAY and time the first new-player ring frame
//   node tools/measure.mjs --runs 5 --sruns 3 --only load|scene --q low|mid --cpu 4 --json out.json --shots tests/out   (runs: loads; sruns: scene passes)
// It starts its own server on a free port (so it never collides with tests/serve.mjs) and serves text files gzipped (level 6),
// as a stand-in for what the real host sends (Cloudflare sends brotli, a little smaller): bytes are what crossed the wire.
// What it cannot tell: a real phone's GPU and thermal behaviour. Headless Chrome here draws WebGL in software, so 'frames a second
// here' only compares one view with another on the same machine in the same hour; it says nothing about a phone.
//   load:  390x780 phone, nothing saved, cache off, DevTools 'Fast 4G' (9 Mbit/s down, 1.5 up, 165 ms), CPU 4x slower.
//          Requests asked for and bytes arrived before PLAY is enabled / before the village is ready, the time to both,
//          and the long tasks (over 50 ms) on the main thread until the village is ready.
//   scene: no throttling, ?debug, story at chapter 3: draw calls and triangles standing in the village, at the farm, indoors and in the
//          River and Hill villages; script time per frame in each; JS heap after a forced GC; and ten round trips home-River-home-Hill
//          to see whether anything is left behind (heap, geometries, textures on the GPU).
import puppeteer from 'puppeteer'; import http from 'http'; import fs from 'fs'; import path from 'path'; import zlib from 'zlib';
const arg = (n, d) => { const i = process.argv.indexOf('--' + n); return i < 0 ? d : process.argv[i + 1]; };
const ROOT = path.resolve(arg('root', 'public')), RUNS = +arg('runs', 3), SRUNS = +arg('sruns', arg('runs', 3)), ONLY = arg('only', ''), QS = arg('q', '') ? [arg('q')] : ['low', 'mid'], SHOTS = arg('shots', '');
const ENTER = process.argv.includes('--enter'); // tap Play on a fresh phone and time the first ring frame
const CPU = +arg('cpu', 4); // --cpu 1: no CPU throttle, to see what the machine itself costs
const sleep = ms => new Promise(r => setTimeout(r, ms));
const types = { '.html': 'text/html', '.js': 'text/javascript', '.json': 'application/json', '.css': 'text/css', '.mp3': 'audio/mpeg', '.png': 'image/png', '.woff2': 'font/woff2', '.webmanifest': 'application/json', '.jpg': 'image/jpeg', '.webp': 'image/webp' };
const zipped = new Map();
const server = http.createServer((q, r) => { let u = decodeURIComponent(q.url.split('?')[0]); if (u === '/') u = '/index.html'; const f = path.join(ROOT, u);
  if (u.startsWith('/api') || !f.startsWith(ROOT) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { r.writeHead(404); return r.end('no'); }
  const ext = path.extname(f), h = { 'content-type': types[ext] || 'application/octet-stream', 'cache-control': 'no-store' };
  if (/\.(html|js|json|css|webmanifest)$/.test(ext)) { if (!zipped.has(f)) zipped.set(f, zlib.gzipSync(fs.readFileSync(f), { level: 6 })); h['content-encoding'] = 'gzip'; r.writeHead(200, h); return r.end(zipped.get(f)); }
  r.writeHead(200, h); fs.createReadStream(f).pipe(r); });
await new Promise(r => server.listen(0, '127.0.0.1', r)); const BASE = 'http://127.0.0.1:' + server.address().port;
const browser = await puppeteer.launch({ protocolTimeout: 300000, args: [...(process.env.SWGL ? ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] : []), '--no-sandbox', '--mute-audio', '--enable-precise-memory-info'] });
const PHONE = { viewport: { width: 390, height: 780, deviceScaleFactor: 1, isMobile: true, hasTouch: true }, userAgent: 'Mozilla/5.0 (Linux; Android 13; SM-A346E) Mobile' };
const playReady = () => !document.getElementById('startBtn').disabled, villageReady = () => document.getElementById('startBtn').dataset.village === 'ready';

async function load(q) {
  const ctx = await browser.createBrowserContext(), page = await ctx.newPage(), cdp = await page.createCDPSession(); await page.emulate(PHONE);
  await cdp.send('Network.enable'); await cdp.send('Network.setCacheDisabled', { cacheDisabled: true }); await cdp.send('Network.setBypassServiceWorker', { bypass: true });
  await cdp.send('Network.emulateNetworkConditions', { offline: false, latency: 165, downloadThroughput: 9e6 / 8 * 0.9, uploadThroughput: 1.5e6 / 8 * 0.9 });
  await cdp.send('Emulation.setCPUThrottlingRate', { rate: CPU });
  // the two moments are noted inside the page as they happen (a poll from outside waits behind every long task and comes late)
  await page.evaluateOnNewDocument(() => { window.__long = []; window.__at = {}; const wall = () => performance.timeOrigin + performance.now();
    new PerformanceObserver(l => { for (const e of l.getEntries()) window.__long.push([e.startTime, e.duration]); }).observe({ type: 'longtask', buffered: true });
    new MutationObserver(() => { const b = document.getElementById('startBtn'); if (!b) return; if (!b.disabled && !window.__at.play) window.__at.play = [wall(), performance.now()]; if (b.dataset.village === 'ready' && !window.__at.vil) window.__at.vil = [wall(), performance.now()]; })
      .observe(document, { subtree: true, childList: true, attributes: true, attributeFilter: ['disabled', 'data-village'] }); });
  const req = new Map(); let t0 = 0;
  cdp.on('Network.requestWillBeSent', e => { if (!/^http/.test(e.request.url)) return; if (!t0) t0 = e.wallTime * 1000; req.set(e.requestId, { p: new URL(e.request.url).pathname, t: e.wallTime * 1000 - t0, off: e.wallTime - e.timestamp, done: -1, bytes: 0 }); });
  cdp.on('Network.loadingFinished', e => { const r = req.get(e.requestId); if (r) { r.done = (e.timestamp + r.off) * 1000 - t0; r.bytes = e.encodedDataLength; } });
  await page.goto(BASE + '/?test&q=' + q, { waitUntil: 'domcontentloaded', timeout: 180000 });
  // Timestamp inside the page, so waiting for the driver over CDP is not
  // included after the frame. This measures a paint opportunity, not a panel.
  let tFrame;
  if (ENTER) {
    await page.waitForFunction(() => window.__at.play, {timeout:180000,polling:50});
    await page.evaluate(() => {
      // The HUD becomes unhidden while the loading art can still cover it.
      // Wait until draw() has submitted the scene and the HUD is visible.
      const hud=document.getElementById('hudScore'), stage=document.getElementById('stage');
      document.getElementById('startBtn').addEventListener('click',()=>{
        window.__at.tap=performance.timeOrigin+performance.now();
        requestAnimationFrame(function rendered(){
          if(hud.hidden || stage.classList.contains('starting') ||
              getComputedStyle(hud).visibility!=='visible')return requestAnimationFrame(rendered);
          requestAnimationFrame(()=>{window.__at.ring=performance.timeOrigin+performance.now();});
        });
      },{once:true});
    });
    await page.tap('#startBtn');
    await page.waitForFunction(() => window.__at.ring, {timeout:180000,polling:100});
    tFrame = Math.round(await page.evaluate(()=>window.__at.ring) - t0);
  }
  await page.waitForFunction(() => window.__at.vil, { timeout: 180000, polling: 100 }); await sleep(300);
  const at = await page.evaluate(() => window.__at), tPlay = Math.round(at.play[0] - t0), tVil = Math.round(at.vil[0] - t0);
  const long = await page.evaluate(end => window.__long.filter(l => l[0] < end).reduce((s, l) => s + Math.min(l[1], end - l[0]), 0), at.vil[1]);
  const tasks = await page.evaluate(() => window.__long.map(l => [Math.round(l[0]), Math.round(l[1])])); // every long task: start, length (ms on the page's clock)
  const all = [...req.values()].filter(r => !/^\/api\//.test(r.p)), upTo = t => ({ n: all.filter(r => r.t <= t).length, kb: all.filter(r => r.done >= 0 && r.done <= t).reduce((s, r) => s + r.bytes, 0) / 1024 });
  const js = t => all.filter(r => r.t <= t && /\.(js|html)$|^\/$/.test(r.p)).map(r => r.p);
  await ctx.close(); return { tPlay, tVil, tFrame, tapToFrame:ENTER ? Math.round(at.ring-at.tap) : undefined, play: upTo(tPlay), vil: upTo(tVil), long, tasks, code: js(tVil), files: all.filter(r => r.t <= tVil).map(r => [r.p, Math.round(r.t), Math.round(r.done), +(r.bytes / 1024).toFixed(1)]) }; // files: path, asked at (ms), arrived at (ms), KB
}

async function scene(q) {
  const ctx = await browser.createBrowserContext(), page = await ctx.newPage(), cdp = await page.createCDPSession(); await page.emulate(PHONE); const errs = []; page.on('pageerror', e => errs.push(e.message));
  await page.evaluateOnNewDocument(() => { localStorage.setItem('khuntau-story', JSON.stringify({ ch: 3, painted: [1, 1, 1], chosen: 1, oiled: 1, garland: 1 })); window.__frames = 0; (function f() { window.__frames++; requestAnimationFrame(f); })(); });
  await page.goto(BASE + '/?debug&test&q=' + q, { waitUntil: 'domcontentloaded', timeout: 180000 });
  await page.waitForFunction(villageReady, { timeout: 180000 }); await page.waitForFunction(() => __k.murals, { timeout: 60000 }).catch(() => {});
  await sleep(6000); // the late paintings and sounds
  const ev = (f, ...a) => page.evaluate(f, ...a), frames = n => ev(n => new Promise(r => { const t = window.__frames + n; (function f() { window.__frames >= t ? r() : requestAnimationFrame(f); })(); }), n);
  const heap = async () => { await cdp.send('HeapProfiler.collectGarbage'); await cdp.send('HeapProfiler.collectGarbage'); return (await cdp.send('Runtime.getHeapUsage')).usedSize / 1048576; };
  const info = () => ev(() => { const i = __k.renderer.info; return { calls: i.render.calls, tris: i.render.triangles, geo: i.memory.geometries, tex: i.memory.textures, prog: i.programs ? i.programs.length : 0 }; });
  // script time per frame: main-thread script seconds from Chrome's own counter over 120 frames, three times
  await cdp.send('Performance.enable');
  const metric = async n => (await cdp.send('Performance.getMetrics')).metrics.find(m => m.name === n).value;
  const cost = async () => { const ms = [], fps = []; for (let i = 0; i < 3; i++) { const s0 = await metric('ScriptDuration'), t = Date.now(); await frames(90); ms.push((await metric('ScriptDuration') - s0) / 90 * 1000); fps.push(90000 / (Date.now() - t)); } return { ms, fps }; };
  const shot = async n => { if (SHOTS) { fs.mkdirSync(SHOTS, { recursive: true }); await page.screenshot({ path: `${SHOTS}/measure-${q}-${n}.jpg`, type: 'jpeg', quality: 70 }); } };
  const R = { heapHome: await heap() };
  await ev(() => document.getElementById('startBtn').click());
  await page.waitForFunction(() => __k.game.mode === 'story' && __k.story.debug.S.lock <= 0, { timeout: 60000 }); await ev(() => { const d = __k.story.debug; d.S.dlg = null; document.getElementById('dlg').hidden = true; });
  const stand = (x, z, yaw) => ev((x, z, yaw) => { const d = __k.story.debug; __k.game.p.pos.set(x, 0, z); __k.game.p.vel.set(0, 0, 0); d.S.camYaw = yaw; d.snapCam(); }, x, z, yaw);
  const view = async name => { await frames(40); const i = await info(); R[name] = { calls: i.calls, tris: i.tris, ...await cost() }; await shot(name); };
  await stand(0, 13, 0); await view('village');
  { const [x, z] = await ev(() => { const s = __k.story.debug.W.farm.sites[0]; return [s.x, s.z]; }), k = 1 + 4 / Math.hypot(x, z); await stand(x * k, z * k, Math.atan2(x, z)); await view('farm'); } // beyond the beds, looking back over them at the village
  await ev(() => __k.story.debug.enterHouse()); await page.waitForFunction(() => __k.story.debugInside() && __k.game.p.pos.y < -10, { timeout: 30000 }); await sleep(1500); await view('indoors');
  await ev(() => __k.story.debug.leaveHouse()); await page.waitForFunction(() => !__k.story.debugInside() && __k.game.p.pos.y > -10, { timeout: 30000 }); await sleep(1500);
  const go = async id => { await page.waitForFunction(() => __k.story.debug.S.lock <= 0 && __k.story.debug.W.routes.canTravel(), { timeout: 30000 }); await ev(id => __k.story.debug.W.routes.travel(id), id); await page.waitForFunction(id => __k.story.area() === id, { timeout: 30000 }, id); await frames(3); };
  await go(3); await view('river'); await go(1); await go(4); await view('hill'); await go(1); await frames(20);
  R.heapVillage = await heap(); const a = await info();
  for (let i = 0; i < 10; i++) { await go(3); await go(1); await go(4); await go(1); }
  await frames(20); const b = await info(); R.trips = { heap0: R.heapVillage, heap1: await heap(), geo0: a.geo, geo1: b.geo, tex0: a.tex, tex1: b.tex, prog0: a.prog, prog1: b.prog };
  R.errors = errs.filter(l => !/404|GPU|WebGL|ERR_FAILED|Failed to load resource/i.test(l)); await ctx.close(); return R;
}

const spread = a => { const s = a.slice().sort((x, y) => x - y); return { med: s[s.length >> 1], min: s[0], max: s[s.length - 1] }; };
const f = (a, d = 0, k = 1) => { const s = spread(a.map(x => x * k)); return s.min === s.max ? s.med.toFixed(d) : `${s.med.toFixed(d)} (${s.min.toFixed(d)}-${s.max.toFixed(d)})`; };
const out = { root: ROOT, when: new Date().toISOString(), runs: RUNS, q: {} };
for (const q of QS) { const o = out.q[q] = {};
  if (ONLY !== 'scene') { o.load = []; for (let i = 0; i < RUNS; i++) { o.load.push(await load(q)); process.stderr.write(`load ${q} ${i + 1}/${RUNS}: PLAY ${o.load[i].tPlay} ms, village ${o.load[i].tVil} ms\n`); } }
  if (ONLY !== 'load') { o.scene = []; for (let i = 0; i < SRUNS; i++) { o.scene.push(await scene(q)); process.stderr.write(`scene ${q} ${i + 1}/${SRUNS} done\n`); } } }
await browser.close(); server.close();
if (arg('json', '')) fs.writeFileSync(arg('json'), JSON.stringify(out, null, 1));
const L = [];
for (const q of QS) { const o = out.q[q]; L.push(`### q=${q}`, '', '| What | Value |', '|---|---|');
  if (o.load) { const l = o.load; L.push(
    `| Requests asked for before PLAY is enabled | ${f(l.map(r => r.play.n))} |`, `| KB arrived before PLAY is enabled (gzip) | ${f(l.map(r => r.play.kb))} |`, `| Time to PLAY enabled, Fast 4G + CPU 4x (s) | ${f(l.map(r => r.tPlay), 2, 0.001)} |`,
    `| Requests asked for before the village is ready | ${f(l.map(r => r.vil.n))} |`, `| KB arrived before the village is ready (gzip) | ${f(l.map(r => r.vil.kb))} |`, `| Time to village ready, Fast 4G + CPU 4x (s) | ${f(l.map(r => r.tVil), 2, 0.001)} |`,
    ...(ENTER ? [`| First ring frame after tapping Play, from navigation (s) | ${f(l.map(r => r.tFrame), 2, 0.001)} |`, `| Tap to first visible ring frame (s) | ${f(l.map(r=>r.tapToFrame),2,.001)} |`] : []),
    `| Long tasks until the village is ready, CPU 4x (s) | ${f(l.map(r => r.long), 2, 0.001)} |`, `| Code files asked for before the village is ready | ${l[0].code.length}: ${l[0].code.map(p => p.replace(/^\/(vendor\/three\/)?/, '')).join(' ')} |`); }
  if (o.scene) { const S = o.scene, all = k => S.map(s => s[k]).filter(Boolean), v = n => { const a = all(n); return a.length ? `${f(a.map(x => x.calls))} calls, ${f(a.map(x => x.tris))} triangles, script ${f(a.flatMap(x => x.ms), 2)} ms a frame` : 'n/a'; }, T = S.map(s => s.trips), e = S.flatMap(s => s.errors); L.push(
    `| JS heap on the home screen, after GC (MB) | ${f(S.map(s => s.heapHome), 1)} |`, `| JS heap in the village after a visit to each place, after GC (MB) | ${f(S.map(s => s.heapVillage), 1)} |`, `| Standing in the village | ${v('village')} |`, `| At the farm | ${v('farm')} |`, `| Indoors (where a new player wakes) | ${v('indoors')} |`, `| River village | ${v('river')} |`, `| Hill village | ${v('hill')} |`,
    `| Ten more round trips to both villages: JS heap growth (MB) | ${f(T.map(t => t.heap1 - t.heap0), 2)} |`, `| ... geometries / textures / shader programs on the GPU, before -> after | ${[...new Set(T.map(t => `${t.geo0}/${t.tex0}/${t.prog0} -> ${t.geo1}/${t.tex1}/${t.prog1}`))].join('; ')} |`, `| Page errors | ${e.length ? e.slice(0, 3).join(' / ') : 'none'} |`); }
  L.push(''); }
console.log(L.join('\n'));
