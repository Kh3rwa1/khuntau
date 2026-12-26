// The wardrobe online: a player's look travels as a short code through the room (the 'me' message and the roster).
// The Worker trusts nothing in it; a client that sends none (an older page) is shown as before; two phones in a room
// see each other as each is dressed, and a change made in the shared village reaches the friend.
// Needs: npx wrangler dev --local --port 8787 --ip 127.0.0.1    then: node tests/wardrobe-online.mjs
import puppeteer from 'puppeteer';
import fs from 'fs'; fs.mkdirSync('tests/out', { recursive: true });
import { check, finish, realErrors, SW, phoneViewport } from './check.mjs';
const BASE = process.argv[2] || 'http://127.0.0.1:8787', WS = BASE.replace(/^http/, 'ws');
const sleep = ms => new Promise(r => setTimeout(r, ms));

// ---------- the Worker, spoken to directly ----------
{ const code = 'W' + Math.random().toString(36).slice(2, 6).toUpperCase().replace(/[^A-Z0-9]/g, 'Q');
  const player = (name) => { const ws = new WebSocket(`${WS}/ws/${code}`), P = { ws, id: 0, roster: null, n: 0 };
    ws.onmessage = e => { const m = JSON.parse(e.data); if (m.t === 'welcome') P.id = m.id; if (m.t === 'roster') { P.roster = m; P.n++; } };
    P.send = o => ws.send(JSON.stringify(o)); P.open = new Promise((res, rej) => { ws.onopen = res; ws.onerror = rej; });
    P.until = async (f, ms = 4000) => { const t = Date.now(); for (;;) { if (P.roster && f(P.roster)) return true; if (Date.now() - t > ms) return false; await sleep(30); } };
    return P; };
  const A = player('Asha'), B = player('Biru'); await Promise.all([A.open, B.open]);
  A.send({ t: 'hello', name: 'Asha' }); B.send({ t: 'hello', name: 'Biru' });
  const rid = () => Math.random().toString(36).slice(2, 14).padEnd(12, 'x');
  A.send({ t: 'me', pid: rid(), lvl: 3 }); B.send({ t: 'me', pid: rid(), lvl: 1 }); // two pages from before the wardrobe: no look
  await B.until(r => r.players.length === 2);
  const of = (P, id) => (P.roster || P).players.find(p => p.id === id);
  check(B.roster.players.length === 2 && B.roster.players.every(p => !('look' in p)) && Object.keys(of(B, A.id)).sort().join() === 'col,id,inRound,name,voice', 'pages that send no look: the roster is what it always was, no look field at all');
  const GOOD = '1131100110001110';
  A.send({ t: 'me', look: GOOD }); check(await B.until(r => of(r, A.id).look === GOOD) && !('look' in of(B, B.id)), 'a look sent with "me" reaches the others in the roster; the friend without one is untouched');
  const lookOf = async (v) => { const n = B.n; A.send({ t: 'me', look: v }); const t = Date.now(); while (Date.now() - t < 700 && B.n === n) await sleep(25); await sleep(60); return of(B, A.id).look; };
  const bad = { 'markup': '<script>alert(1)</script>', 'a number': 12, 'an object': { a: 1 }, 'the wrong version': '2131100110001110', 'a digit over its limit (body 5)': '1531100110001110', 'unknown hair': '1131300110001110', 'a capital letter': '1A31100110001110', 'a sign': '1-31100110001110', 'two hundred characters': '1' + '0'.repeat(200), 'only the version': '1', 'a space inside': '11 1100110001110' };
  const kept = []; for (const k in bad) { const got = await lookOf(bad[k]); if (got !== undefined) kept.push(k + ' -> ' + JSON.stringify(got)); A.send({ t: 'me', look: GOOD }); await B.until(r => of(r, A.id).look === GOOD); }
  check(kept.length === 0, `not a look: dropped, and the player is shown plain (${Object.keys(bad).join('; ')}) ${kept.join(' | ')}`);
  check(await lookOf(GOOD + 'zz9<') === GOOD, 'extra characters after the last choice are cut off');
  check(await lookOf('11') === '11' && await lookOf('1') === undefined, 'a shorter code is kept as it is (later choices are the plain ones); taking the look off works');
  check(await lookOf('11432b5341115435') === '11432b5341115435', 'every choice at its top value is allowed');
  check(JSON.stringify(B.roster).length < 400, `the roster stays small (${JSON.stringify(B.roster).length} characters for two players)`);
  // a page that keeps changing its look cannot make the room chatter for ever
  let last; for (let i = 0; i < 50; i++) { A.send({ t: 'me', look: '1' + (i % 2) + (i % 4) }); } await sleep(500); last = of(B, A.id).look; const n0 = B.n;
  for (let i = 0; i < 10; i++) A.send({ t: 'me', look: '10' + (i % 3) }); await sleep(400);
  check(B.n === n0 && of(B, A.id).look === last, 'after forty changes from one player the room hears no more of them');
  B.send({ t: 'me', look: GOOD }); check(await A.until(r => of(r, B.id).look === GOOD), 'the other player may still dress');
  A.ws.close(); B.ws.close(); }

// ---------- two phones in a room ----------
const browser = await puppeteer.launch({ protocolTimeout: 180000, args: [...SW, '--no-sandbox', '--mute-audio', '--autoplay-policy=no-user-gesture-required'] });
const LOOK = '1131200110001110'; // a woman: skin 4, brown hair, a braid with white flowers (all free from the start)
async function phone(tag, name, meta) {
  const ctx = await browser.createBrowserContext(), page = await ctx.newPage(), logs = [];
  page.on('pageerror', e => logs.push(e.message));
  await page.emulate({ viewport: phoneViewport, userAgent: 'Mozilla/5.0 (Linux; Android 13; SM-A346E) Mobile' });
  await page.evaluateOnNewDocument((n, meta) => { localStorage.setItem('khuntau-name', n); localStorage.setItem('khuntau-tutorial', '1'); localStorage.setItem('khuntau-seen-tips', '1'); if (meta && !localStorage.getItem('khuntau-meta')) localStorage.setItem('khuntau-meta', JSON.stringify(meta)); localStorage.setItem('khuntau-story', JSON.stringify({ ch: 5, done: 1, painted: [1, 1, 1], chosen: 1, oiled: 1, garland: 1 })); }, name, meta);
  await page.goto(BASE + '/?debug&q=low&test', { waitUntil: 'domcontentloaded' });
  await page.waitForFunction(() => window.__k && !document.getElementById('createBtn').disabled && document.getElementById('startBtn').dataset.village === 'ready' && (!window.__k || __k.drawn), { timeout: 120000 });
  const until = (f, ms = 20000, ...a) => page.waitForFunction(f, { timeout: ms, polling: 100 }, ...a).then(() => true, () => false);
  return { page, logs, until, shot: n => page.screenshot({ path: `tests/out/wardrobe-online-${tag}-${n}.jpg`, type: 'jpeg', quality: 75 }), ev: (f, ...a) => page.evaluate(f, ...a), click: id => page.evaluate(id => document.getElementById(id).click(), id) };
}
// what this phone shows of the other player
const other = P => P.ev(() => { const r = [...__k.net.remotes.values()][0]; if (!r) return null; const g = r.a.body.geometry, parts = g.userData.parts, c = g.attributes.color; let sk = 0; r.a.wrap.traverse(o => { if (o.isSkinnedMesh) sk++; });
  const col = n => { const q = parts.find(q => q.name === n); return q ? '#' + new __k.THREE.Color(c.getX(q.start), c.getY(q.start), c.getZ(q.start)).getHexString() : null; };
  return { kind: r.kind, look: r.look, skinned: sk, parts: parts.map(q => q.name), skin: col('Skin'), hair: col('Hair'), shirt: col('Shirt'), border: col('SariBorder'), tag: !!r.tag && r.tag.parent === r.a.wrap, inScene: r.a.wrap.parent === __k.scene, vis: r.a.wrap.visible, col: r.col }; });
const A = await phone('host', 'Asha', { pid: 'wardrobe0online1', xp: 0, cnt: {}, done: {}, shirt: 0, look: '1131265111101115' }), B = await phone('guest', 'Biru', null);
check(await A.until(() => __k.wardrobe && __k.player.kind === 'woman' && __k.player.body.geometry.userData.dressed, 30000), 'the host is dressed from her saved look');
{ const w = fs.readFileSync('src/worker.js', 'utf8').match(/const LOOK_MAX = \[([^\]]+)\]/)[1].replace(/\s/g, ''), c = await A.ev(() => __k.wardrobe.debug.FIELDS.map(f => __k.wardrobe.debug.MAX[f]).join());
  check(w === c, `the Worker's limits are the wardrobe's own (${w})`); }
check(await B.ev(() => !__k.wardrobe && !performance.getEntriesByType('resource').some(e => /wardrobe\.js/.test(e.name))), 'the guest has no look saved: nothing of the wardrobe is fetched yet');
await A.click('friendsBtn'); await sleep(300); await A.ev(() => { document.getElementById('nameIn').value = 'Asha'; }); await A.click('createBtn');
await A.until(() => !document.getElementById('lobbyScreen').hidden);
await B.ev(() => { document.getElementById('nameIn').value = 'Biru'; });
await B.until(() => [...document.querySelectorAll('#roomList li')].some(li => /Asha's room/.test(li.textContent)), 30000);
await B.ev(() => [...document.querySelectorAll('#roomList li')].find(li => /Asha's room/.test(li.textContent)).querySelector('button').click());
await A.until(() => !document.getElementById('knockBar').hidden, 15000); await A.click('knockYes');
check(await B.until(() => !document.getElementById('lobbyScreen').hidden && __k.net.roster && __k.net.roster.length === 2, 30000), 'two friends are in a room');
const ids = await A.ev(() => ({ me: __k.net.id, roster: __k.net.roster.map(p => ({ id: p.id, look: p.look })) }));
check(ids.roster.find(p => p.id === ids.me).look === LOOK && ids.roster.find(p => p.id !== ids.me).look === undefined, `the roster strips unearned items from the host's saved look, keeps her braid and has none for the guest (${JSON.stringify(ids.roster)})`);
await A.click('walkBtn'); await B.click('walkBtn');
check(await A.until(() => __k.game.mode === 'story' && __k.net.village) && await B.until(() => __k.game.mode === 'story' && __k.net.village), 'both walk into the village together');
for (const P of [A, B]) await P.ev(() => { const d = __k.story.debug; d.S.dlg = null; document.getElementById('dlg').hidden = true; d.S.inside = false; d.W.room.visible = false; const c = document.getElementById('dayCard'); if (c) c.hidden = true; });
await A.ev(() => { __k.game.p.pos.set(2, 0, 16); }); await B.ev(() => { __k.game.p.pos.set(0.5, 0, 18.5); __k.story.debug.snapCam(); });
// the guest sees the host as she dressed herself
check(await B.until(() => { const r = [...__k.net.remotes.values()][0]; return r && r.look && r.kind === 'woman' && r.a.body.geometry.userData.dressed && r.a.wrap.visible && Math.hypot(r.a.wrap.position.x - 2, r.a.wrap.position.z - 16) < 0.8; }, 30000), 'the guest sees the host where she stands, as a woman');
let o = await other(B);
check(o && o.skinned === 1 && o.parts.includes('XHair') && o.parts.includes('XFlower') && o.skin === '#5e3a22' && o.hair === '#2e1c10' && o.tag && o.inScene, `with her skin, hair, braid and flowers, in one skinned mesh, name tag on her (${o && [o.skin, o.hair, o.skinned].join(' ')})`);
check(o && o.border && o.col && o.border === o.col.toLowerCase(), `her sari border is her room colour (${o && o.border})`);
await B.ev(() => { __k.story.debug.snapCam(); }); await sleep(600); await B.shot('sees-host');
// the host sees the guest as players have always been shown
o = await other(A); const gid = ids.roster.find(p => p.id !== ids.me).id;
check(o && o.look === '' && o.kind === (gid % 2 ? 'man' : 'woman') && !o.parts.some(n => /^X/.test(n)) && o.skinned === 1 && o.vis, `the host sees the guest as before (${o && o.kind}, by the old rule for player ${gid}; nothing added)`);
const calls = P => P.ev(() => new Promise(r => requestAnimationFrame(() => requestAnimationFrame(() => r(__k.renderer.info.render.calls)))));
// the guest opens the wardrobe from the pause menu in the shared village and changes body
const before = await calls(A);
await B.click('pauseBtn'); await B.until(() => !document.getElementById('pauseScreen').hidden);
check(await B.ev(() => !document.getElementById('wardBtn').hidden), 'the pause menu in the shared village offers the wardrobe');
await B.page.tap('#wardBtn'); check(await B.until(() => __k.wardrobe && __k.wardrobe.isOpen() && (__k.wardrobe.debug.ui.frames || 0) > 2, 30000), 'it opens');
const want = (gid % 2) ? 1 : 0, wk = want ? 'woman' : 'man'; // the other body than the one the old rule gives this guest
await B.page.tap(`.wd-opts button[data-f="m"][data-v="${want}"]`); await B.until((k) => (__k.player.kind || 'man') === k, 20000, wk);
await B.page.tap('.wd-opts button[data-f="sk"][data-v="4"]'); await sleep(200); await B.shot('wardrobe');
await B.page.tap('.wd-done'); await B.until(() => !__k.wardrobe.isOpen());
check(await A.until((k) => { const r = [...__k.net.remotes.values()][0]; return r && r.look && r.kind === k; }, 20000, wk), `the host sees the change without anyone rejoining: the guest is a ${wk} now`);
const mySkin = await B.ev(() => { const g = __k.player.body.geometry, q = g.userData.parts.find(q => q.name === 'Skin'), c = g.attributes.color; return '#' + new __k.THREE.Color(c.getX(q.start), c.getY(q.start), c.getZ(q.start)).getHexString(); });
o = await other(A); check(o && o.skin === mySkin && mySkin !== '#5e3a22' && o.skinned === 1 && o.tag && o.inScene && o.vis, `skin as chosen, one skinned mesh, name tag moved to the new body (${o && o.skin})`);
await B.click('resumeBtn'); await B.until(() => __k.game.mode === 'story');
// she still moves and animates on the host's phone
await B.ev(() => { __k.game.p.pos.set(-1, 0, 19); });
check(await A.until(() => { const r = [...__k.net.remotes.values()][0]; return r && Math.hypot(r.a.wrap.position.x + 1, r.a.wrap.position.z - 19) < 0.8; }, 20000), 'the new body follows the friend\'s position');
const after = await calls(A);
check(Math.abs(after - before) <= 3, `draw calls on the host's phone before and after the friend changed body: ${before} / ${after}`);
await A.ev(() => { __k.game.p.pos.set(0.6, 0, 17.2); __k.story.debug.snapCam(); }); await sleep(600); await A.shot('sees-guest');
// leaving the look off again: back to the old rule
await B.ev(() => { __k.meta.look = undefined; __k.wardrobe.dressPlayer(); __k.net.ws.send(JSON.stringify({ t: 'me', look: '' })); });
check(await A.until((k) => { const r = [...__k.net.remotes.values()][0]; return r && r.look === '' && r.kind === k && !r.a.body.geometry.userData.parts.some(q => /^X/.test(q.name)); }, 20000, gid % 2 ? 'man' : 'woman'), 'a look taken off again: the friend is shown by the old rule');
check(realErrors(A.logs).length === 0 && realErrors(B.logs).length === 0, 'no page errors ' + realErrors([...A.logs, ...B.logs]).slice(0, 3).join(' | '));
await finish(browser);
