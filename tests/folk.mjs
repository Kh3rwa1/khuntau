// The village people (26 Dec): each has a face of their own, the men may wear the panchi dhoti, the cloth is woven in the
// shader. All of it inside the one mesh a person already is; without faces.json everybody keeps the plain face.
import puppeteer from 'puppeteer';
import { check, finish } from './check.mjs';
const SW = ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--no-sandbox', '--mute-audio'];
const browser = await puppeteer.launch({ protocolTimeout: 180000, args: SW });
async function open(meta, noFaces) {
  const ctx = await browser.createBrowserContext(), page = await ctx.newPage(), logs = [];
  page.on('pageerror', e => logs.push(e.message)); page.on('console', m => { if (/shader error|VALIDATE_STATUS/i.test(m.text())) logs.push(m.text().slice(0, 300)); });
  await page.setViewport({ width: 780, height: 390 });
  if (noFaces) { await page.setRequestInterception(true); page.on('request', r => /faces\.json/.test(r.url()) ? r.abort() : r.continue()); }
  if (meta) await page.evaluateOnNewDocument(m => localStorage.setItem('khuntau-meta', JSON.stringify(m)), meta);
  await page.goto('http://127.0.0.1:8791/?debug&q=low&test', { waitUntil: 'domcontentloaded' });
  await page.waitForFunction(no => window.__k && document.getElementById('startBtn').dataset.village === 'ready' && __k.loaded.worker && __k.drawn && (no || __k.faceKit.data), { timeout: 120000 }, !!noFaces);
  return { ctx, page, logs };
}
const A = await open(), ev = (f, ...a) => A.page.evaluate(f, ...a);
const folk = await ev(() => { const k = __k, head = a => { const g = a.body.geometry, p = g.userData.parts.find(p => p.name === 'Skin'), P = g.attributes.position; let s = 0; for (let i = p.start; i < p.start + p.count; i++) s += P.getZ(i) * (i % 97) + P.getY(i) * (i % 31); return s.toFixed(4); };
  const base = a => { const g = a.src, p = g.userData.parts.find(p => p.name === 'Skin'), P = g.attributes.position; let s = 0; for (let i = p.start; i < p.start + p.count; i++) s += P.getZ(i) * (i % 97) + P.getY(i) * (i % 31); return s.toFixed(4); };
  const c = k.crowd.map(c => c.wrap ? c : c.a); return { heads: c.map(head), n: c.length, plain: head(k.player) === base(k.player), own: c.every(a => head(a) !== base(a)),
    one: c.every(a => { let n = 0; a.wrap.traverse(o => { if (o.isSkinnedMesh) n++; }); return n === 1; }) }; });
check(new Set(folk.heads).size >= folk.n - 1, `the crowd's faces differ (${new Set(folk.heads).size} of ${folk.n})`);
check(folk.own && folk.plain, 'every villager has a made face; the player keeps the plain one');
check(folk.one, 'each person is still one mesh');
const cloth = await ev(() => { const k = __k, kinds = {}, out = { woven: {}, short: 0 };
  for (const kind of ['man', 'woman', 'worker']) { const a = k.mkActor(k.loaded[kind], 1.7, true); k.tintActor(a, kind === 'man' ? { Gamchha: 0xf1ead9 } : { Sari: 0xf1ead9, SariBorder: 0xb8231f, Pallu: 0xf1ead9 });
    if (kind === 'man') { const n0 = a.body.geometry.index.count; out.wore = k.wearDhoti(a, ...k.DHOTI[0]); const g = a.body.geometry, ps = g.userData.parts, at = n => ps.find(p => p.name === n), used = n => { const p = at(n), x = g.index.array; let c = 0; for (let i = 0; i < x.length; i++) if (x[i] >= p.start && x[i] < p.start + p.count) c++; return c; };
      out.dhoti = used('Dhoti'); out.pants = used('Pants'); out.shared = a.src.index.count === n0; const b = k.mkActor(k.loaded.man, 1.7, true); out.other = b.body.geometry.index.count === n0; }
    const g = a.body.geometry; for (const p of g.userData.parts) { const w = g.attributes.bk.getY(p.start); if (w > 1) out.woven[kind + '.' + p.name] = [w, g.attributes.acc.getX(p.start)]; } }
  return out; });
const w = cloth.woven; check(['man.Gamchha', 'man.Dhoti', 'woman.Sari', 'woman.Pallu', 'worker.Sari', 'worker.Pallu'].every(n => w[n] && w[n][1] > 0), 'saree, its shoulder end, gamchha and dhoti are woven with a second colour ' + JSON.stringify(w));
check(cloth.wore && cloth.dhoti > 1000 && cloth.pants === 0 && cloth.shared && cloth.other, 'a dhoti replaces the shorts on that man only ' + JSON.stringify({ d: cloth.dhoti, p: cloth.pants }));
// the women's skin: warm brown and fairer than the men's (Dulor, 26 Dec), never washed out; their black hair stays black
const tone = await ev(() => { const k = __k, lum = (a, n) => { const g = a.body.geometry, p = g.userData.parts.find(p => p.name === n), c = g.attributes.color, m = [0, 1, 2].map(j => c.getComponent(p.start + (p.count >> 1), j)); return { l: .2126 * m[0] + .7152 * m[1] + .0722 * m[2], warm: m[0] / m[2] }; };
  const all = [...k.crowd, ...k.market.people, k.market.carrier.a, k.market.couple.girl, k.market.couple.boy], isW = a => a.body.geometry.userData.parts.some(p => p.name === 'Sari'); return { w: all.filter(isW).map(a => lum(a, 'Skin')), m: all.filter(a => !isW(a)).map(a => lum(a, 'Skin')) }; });
{ const lo = Math.min(...tone.w.map(t => t.l)), hi = Math.max(...tone.w.map(t => t.l)), men = Math.max(...tone.m.map(t => t.l)); check(tone.w.length >= 4 && lo > men * 1.5 && hi < .3 && tone.w.every(t => t.warm > 1.8), `the women's skin is a warm brown, fairer than the men's (women ${lo.toFixed(3)} to ${hi.toFixed(3)}, men up to ${men.toFixed(3)})`); }
check(A.logs.length === 0, 'no errors ' + A.logs.join(' | ')); await A.ctx.close();
// the player's own dhoti: kept in the save, tucked up on a cycle
const B = await open({ pid: 'folk0folk0folk', xp: 9999, cnt: {}, done: {}, shirt: 0, look: '1000070000001100' });
const legs = () => B.page.evaluate(() => { const g = __k.player.body.geometry, p = n => g.userData.parts.find(p => p.name === n), x = g.index.array, c = n => { const q = p(n); let s = 0; for (let i = 0; i < x.length; i++) if (x[i] >= q.start && x[i] < q.start + q.count) s++; return s; }; return { d: c('Dhoti'), p: c('Pants'), acc: g.attributes.acc?.getX(p('Dhoti').start) }; });
const till = f => B.page.waitForFunction(f, { timeout: 60000 }).then(() => true, () => false);
check(await till(() => __k.player.body.geometry.userData.dressed), 'a saved dhoti is put on');
const on = await legs(); await B.page.evaluate(() => __k.player.fitSari(true)); const ride = await legs(); await B.page.evaluate(() => __k.player.fitSari(false)); const off = await legs();
check(on.d > 0 && on.p === 0 && on.acc > 0 && ride.d === 0 && ride.p > 0 && off.d === on.d, 'on foot the dhoti, on a cycle tucked up, back again when he gets off ' + JSON.stringify([on, ride, off]));
check(B.logs.length === 0, 'no errors ' + B.logs.join(' | ')); await B.ctx.close();
const C = await open(null, true); check(await C.page.evaluate(() => __k.crowd.length > 0) && C.logs.length === 0, 'without faces.json the village is there, with plain faces ' + C.logs.join(' | '));
// a slow network: everyone is dressed before their faces come. The face used to put the first colours back on (CI, 26 Dec: Gogo lost her border)
{ const ctx = await browser.createBrowserContext(), page = await ctx.newPage(); await page.setViewport({ width: 780, height: 390 }); let let_go; const gate = new Promise(r => let_go = r);
  await page.setRequestInterception(true); page.on('request', async r => { if (/faces\.json/.test(r.url())) await gate; r.continue().catch(() => {}); });
  await page.goto('http://127.0.0.1:8791/?debug&q=low&test', { waitUntil: 'domcontentloaded' });
  await page.waitForFunction(() => window.__k && document.getElementById('startBtn').dataset.village === 'ready' && __k.crowd.length > 5 && __k.drawn, { timeout: 120000 });
  const clothes = () => page.evaluate(() => __k.crowd.map(c => { const g = c.body.geometry, col = g.attributes.color, acc = g.attributes.acc; return g.userData.parts.filter(p => p.name !== 'Skin').map(p => p.name + [0, 1, 2].map(j => col.getComponent(p.start, j).toFixed(3)) + '/' + acc.getX(p.start)).join(' '); }));
  const before = await clothes(), early = await page.evaluate(() => !!__k.faceKit.data); let_go(); await page.waitForFunction(() => __k.faceKit.data && !__k.faceKit.waiting.length, { timeout: 60000 }); const after = await clothes();
  check(!early && before.length > 5 && before.every((b, i) => b === after[i]), `faces that come late change nobody's clothes (${before.filter((b, i) => b !== after[i]).length} of ${before.length} changed)`); await ctx.close(); }
{ const src = await (await fetch('http://127.0.0.1:8791/')).text(), w = src.slice(src.indexOf('const WEAVE'), src.indexOf('return c; }`;')); check(w.length > 1000 && !/(fwidth|dFdx|dFdy)\(/.test(w), 'the weave asks for no pixel derivatives inside its branches (undefined there: the picture changed from draw to draw)'); }
await finish(browser);
