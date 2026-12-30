// Friends: the invitation link, joining late, a dropped connection (same player back, no ghost, no double), the host
// leaving in the ring and in the village, who is where across the villages, a ride and a look seen after each of those,
// and the things done together paid once a day per phone. First the Worker spoken to directly, then two and three phones.
// Needs: npx wrangler dev --local --port 8787 --ip 127.0.0.1    then: node tests/social.mjs
import puppeteer from 'puppeteer';
import fs from 'fs'; fs.mkdirSync('tests/out', { recursive: true });
import { check, finish, realErrors, SW, phoneViewport } from './check.mjs';
const BASE = process.argv[2] || 'http://127.0.0.1:8787', WS = BASE.replace(/^http/, 'ws');
const sleep = ms => new Promise(r => setTimeout(r, ms));
const rid = () => Math.random().toString(36).slice(2, 14).padEnd(12, 'x');
const newCode = (c) => c + Math.random().toString(36).slice(2, 5).toUpperCase().replace(/[^A-Z0-9]/g, 'Q').padEnd(3, 'Z');
const OLD = process.env.OLD === '1'; // OLD=1: run against the game as it was, to write down what happened before (expect failures)

// ---------- the Worker, spoken to directly ----------
function player(code, name, key, re) {
  const ws = new WebSocket(`${WS}/ws/${code}` + (key ? '?k=' + key + (re ? '&re=' + re : '') : '')), P = { ws, id: 0, roster: null, n: 0, snap: null, evs: [], welcome: null, closed: false };
  ws.onmessage = e => { const m = JSON.parse(e.data); if (m.t === 'welcome') { P.id = m.id; P.welcome = m; } if (m.t === 'roster') { P.roster = m; P.n++; } if (m.t === 's') P.snap = m; if (m.t === 'ev' || m.t === 'knock') P.evs.push(m); };
  ws.onclose = () => { P.closed = true; };
  P.send = o => ws.send(JSON.stringify(o)); P.open = new Promise((res, rej) => { ws.onopen = res; ws.onerror = rej; });
  P.until = async (f, ms = 4000) => { const t = Date.now(); for (;;) { if (f(P)) return true; if (Date.now() - t > ms) return false; await sleep(30); } };
  P.hello = async () => { await P.open; P.send({ t: 'hello', name }); P.send({ t: 'me', pid: P.pid = P.pid || rid(), lvl: 1 }); await P.until(q => q.welcome && q.roster); return P; };
  P.walk = (x, z, v, extra = {}) => { clearInterval(P.wt); const go = () => { if (ws.readyState === 1) P.send({ t: 'p', x, z, yaw: 0, a: 'Idle', st: 'free', v, ...extra }); }; go(); P.wt = setInterval(go, 200); };
  P.stop = () => clearInterval(P.wt);
  P.kill = () => { P.stop(); ws.close(); }; // the connection is cut: no 'bye' is said
  return P;
}
const of = (P, id) => P.roster && P.roster.players.find(p => p.id === id);
const inSnap = (P, id) => !!(P.snap && P.snap.ps.find(p => p[0] === id));
const key = () => (rid() + rid()).slice(0, 16);
{ // a dropped connection: the same player comes back
  const code = newCode('S'), kb = key();
  const A = await player(code, 'Asha', key()).hello(), B = await player(code, 'Biru', kb).hello();
  await A.until(q => q.roster.players.length === 2);
  A.walk(1, 5, 1); B.walk(3, 6, 1, { ride: 2, speed: 40, lean: 3 }); B.send({ t: 'me', look: '1131100110001110' });
  check(await A.until(q => inSnap(q, B.id) && of(q, B.id).look), 'two players in a room see each other');
  const bid = B.id; B.kill();
  check(await A.until(q => of(q, bid) && of(q, bid).away === 1, 3000) && A.roster.players.length === 2, 'a connection that drops without a goodbye: the player keeps the seat and is marked away');
  check(await A.until(q => q.snap && !inSnap(q, bid), 2000), 'and is not drawn for the others meanwhile (no ghost standing in the village)');
  const B2 = player(code, 'Biru', kb, bid); B2.pid = B.pid; await B2.open; await B2.until(q => q.welcome && q.roster);
  check(B2.welcome && B2.welcome.re === 1 && B2.id === bid, `coming back with the same key and seat: the same player again (was ${bid}, is ${B2.id})`);
  B2.walk(3, 6, 1, { ride: 2, speed: 40, lean: 3 });
  check(await A.until(q => of(q, bid) && !of(q, bid).away && q.roster.players.length === 2 && inSnap(q, bid), 3000), 'the others see one player, never two');
  check(of(A, bid).look === '1131100110001110' && await A.until(q => (q.snap.ps.find(p => p[0] === bid) || [])[10] === 2), 'with the look and the ride they had');
  // a second connection while the first still looks open to the room (a dead line the room has not noticed)
  const B3 = player(code, 'Biru', kb, bid); await B3.open; await B3.until(q => q.welcome);
  check(B3.id === bid && await B2.until(q => q.closed, 3000) && A.roster.players.length === 2, 'coming back while the old connection is still open: the old one is closed, still one player');
  // a wrong key is a stranger
  const X = player(code, 'Biru', key(), bid); await X.open; await X.until(q => q.welcome);
  check(X.id !== bid && !X.welcome.re, 'the seat cannot be taken with another key: that is a new player');
  X.send({ t: 'bye' }); X.kill();
  check(await A.until(q => q.roster.players.length === 2 && !of(q, X.id), 2000), 'a player who says goodbye leaves at once');
  // an older game: no key, leaves at once as it always did
  const O = player(code, 'Old'); await O.open; await O.until(q => q.welcome && q.roster); const oid = O.id; O.kill();
  check(await A.until(q => !of(q, oid), 2000), 'an older game (no key) leaves at once when its connection closes, as before');
  // the room's host hands over when away for long, at once when leaving
  const aid = A.id; A.kill();
  check(await B3.until(q => of(q, aid) && of(q, aid).away && q.roster.host === aid, 2000), 'the host drops: for a few seconds the room is still theirs');
  check(await B3.until(q => q.roster.host === bid, 9000), 'after six seconds away the next player is the host');
  const A2 = player(code, 'Asha', A.ws.url.match(/k=([a-z0-9]+)/)[1], aid); await A2.open; await A2.until(q => q.welcome && q.roster);
  check(A2.id === aid && A2.roster.host === bid, 'the old host comes back as a player; the room stays with the new host');
  B3.send({ t: 'bye' }); B3.kill();
  check(await A2.until(q => q.roster.host === aid && q.roster.players.length === 1, 2000), 'the host leaves on purpose: the room is handed over at once');
  A2.send({ t: 'bye' }); A2.kill();
}
{ // the ring: lamps and score survive a dropped connection
  const code = newCode('R'), kb = key();
  const A = await player(code, 'Asha', key()).hello(), B = await player(code, 'Biru', kb).hello();
  A.send({ t: 'start' }); await B.until(q => q.evs.some(e => e.e === 'start'));
  A.walk(0, 8, 0); B.walk(0, 1.2, 0);
  await sleep(300); B.send({ t: 'grab' });
  check(await B.until(q => q.evs.some(e => e.e === 'grab' && e.id === q.id)), 'in a round, a player snatches a pitha');
  const bid = B.id; B.kill(); await A.until(q => of(q, bid) && of(q, bid).away);
  const B2 = player(code, 'Biru', kb, bid); await B2.open; await B2.until(q => q.welcome && q.snap); B2.walk(0, 6, 0);
  const row = (await B2.until(q => inSnap(q, bid)), B2.snap.ps.find(p => p[0] === bid));
  check(B2.welcome.re === 1 && B2.welcome.round === 1 && B2.welcome.phase === 'play' && row && row[6] === 1 && row[5] === 3 && row[8] === 1, `back in the same round with the pitha and the lamps (${JSON.stringify(row)})`);
  // the host leaves in the middle of the round: the round goes on and the other player can start the next one
  A.send({ t: 'bye' }); A.kill();
  check(await B2.until(q => q.roster.host === bid && q.roster.phase === 'play', 2000), 'the host leaves in the round: the round goes on, the room is handed to the player left');
  B2.send({ t: 'hit' }); B2.send({ t: 'hit' }); B2.send({ t: 'hit' });
  check(await B2.until(q => q.evs.some(e => e.e === 'over'), 4000), 'the round ends as usual');
  B2.evs.length = 0; B2.send({ t: 'start' });
  check(await B2.until(q => q.evs.some(e => e.e === 'start'), 2000), 'and the new host starts the next round');
  B2.send({ t: 'bye' }); B2.kill();
}
{ // things done together: told once a day to each, also after coming back
  const code = newCode('C'), ka = key(), kb = key();
  const A = await player(code, 'Asha', ka).hello(), B = await player(code, 'Biru', kb).hello(), C = await player(code, 'Chitra', key()).hello();
  const co = (P, k) => P.evs.filter(e => e.e === 'co' && e.k === k).length;
  A.walk(0, 0, 3); B.walk(2, 1, 3); C.walk(0, 0, 1);
  check(await A.until(q => co(q, 'river') === 1) && await B.until(q => co(q, 'river') === 1), 'two friends in the River village: both are told they came together');
  await sleep(1500);
  check(co(A, 'river') === 1 && co(B, 'river') === 1 && co(C, 'river') === 0 && A.evs.find(e => e.e === 'co').with.join() === String(B.id), 'once each, and not the friend who stayed at home');
  A.send({ t: 'co', k: 'deliver' });
  check(await A.until(q => co(q, 'deliver') === 1) && await B.until(q => co(q, 'deliver') === 1) && co(C, 'deliver') === 0, 'a delivery with a friend beside you: told to both, not to the friend elsewhere');
  await sleep(2200); A.send({ t: 'co', k: 'deliver' }); B.send({ t: 'co', k: 'deliver' }); await sleep(600);
  check(co(A, 'deliver') === 1 && co(B, 'deliver') === 1, 'a second delivery the same day is not told again');
  const bid = B.id; B.kill(); await A.until(q => of(q, bid) && of(q, bid).away);
  const B2 = player(code, 'Biru', kb, bid); B2.pid = B.pid; await B2.open; await B2.until(q => q.welcome); B2.walk(2, 1, 3);
  await sleep(2300); B2.send({ t: 'co', k: 'deliver' }); A.send({ t: 'co', k: 'deliver' }); await sleep(1500);
  check(co(B2, 'deliver') === 0 && co(B2, 'river') === 0 && co(A, 'deliver') === 1 && co(A, 'river') === 1, 'after a dropped connection the room does not tell it a second time');
  // not beside you, or not a thing the room knows: nothing
  B2.walk(20, 1, 3); C.walk(0, 0, 4); await sleep(600); const D = await player(code, 'Dulu', key()).hello(); D.walk(0, 0, 4);
  check(await D.until(q => co(q, 'hill') === 1), 'the Hill village counts on its own');
  D.walk(23, 0, 4); await sleep(2300); D.send({ t: 'co', k: 'deliver' }); D.send({ t: 'co', k: 'coins' }); D.send({ t: 'co', k: ['deliver'] }); await sleep(600);
  check(co(D, 'deliver') === 0 && co(C, 'deliver') === 0 && D.evs.filter(e => e.e === 'co').length === 1, 'a delivery with nobody near (23 m away), or a made-up kind: nothing is told');
  for (const P of [A, B2, C, D]) { P.send({ t: 'bye' }); P.kill(); }
}
{ // rooms this phone was in before
  const code = newCode('M').slice(0, 4), A = await player(code, 'Asha', key()).hello();
  A.send({ t: 'open', on: false }); await sleep(400);
  const lookup = async presence => (await fetch(BASE + '/api/rooms', {
    method: 'POST', body: JSON.stringify({ mine: [{ code, presence }] })
  })).json();
  const j = await lookup(A.welcome.presence), k = await (await fetch(BASE + '/api/rooms')).json();
  check(j.mine?.length === 1 && j.mine[0].code === code && j.mine[0].n === 1 && !('mine' in k) && !JSON.stringify(k).includes(code), 'a past player gets a live count and the public list never gives out the room code');
  check(Object.keys(j.mine?.[0] || {}).sort().join() === 'code,n' && !JSON.stringify(j).includes(A.welcome.presence), 'even a saved receipt gives neither the host name nor the room phase');
  const legacy = await (await fetch(BASE + '/api/rooms?mine=' + code)).json();
  check(!legacy.mine && !(await lookup(key())).mine && !JSON.stringify(legacy).includes(code), 'a guessed code or an unrelated receipt discloses no private room activity');
  A.send({ t: 'bye' }); A.kill(); await A.until(p => p.closed);
  const again = await player(code, 'Asha', key()).hello(); await sleep(400);
  check(again.welcome.presence !== A.welcome.presence && !(await lookup(A.welcome.presence)).mine && (await lookup(again.welcome.presence)).mine?.[0]?.n === 1, 'the last player leaving invalidates prior receipts even if the same code is used again');
  again.send({ t: 'bye' }); again.kill();
}
{ // a room whose people all lost the connection is not offered to strangers, and comes back when they do
  const code = newCode('L').slice(0, 4), ka = key(), A = await player(code, 'Lali', ka).hello();
  const listed = async () => { const j = await (await fetch(`${BASE}/api/rooms`)).json(); return j.rooms.some(r => r.host === 'Lali'); };
  const poll = async (want, ms = 8000) => { const t = Date.now(); for (;;) { if (await listed() === want) return true; if (Date.now() - t > ms) return false; await sleep(150); } };
  check(await poll(true), 'a room with its host in it is in the "Playing now" list');
  const aid = A.id; A.kill();
  check(await poll(false), 'its only player loses the connection: the room leaves the list at once (nobody can answer a knock)');
  const A2 = await player(code, 'Lali', ka, aid).hello();
  check(A2.id === aid && await poll(true), 'the player comes back: the room is offered again');
  A2.send({ t: 'bye' }); A2.kill();
}
if (process.env.ONLY === 'api') await finish();

// ---------- two and three phones ----------
const LOOK = '1131100110001110'; // a woman: skin 4, brown hair, a bun with white flowers (all free from the start)
const browser = await puppeteer.launch({ protocolTimeout: 240000, args: [...SW, '--no-sandbox', '--mute-audio', '--autoplay-policy=no-user-gesture-required'] });
async function phone(tag, name, meta, url, fresh) {
  const ctx = await browser.createBrowserContext(), page = await ctx.newPage(), logs = [];
  page.on('pageerror', e => { console.error(tag, e.stack); logs.push(e.message); });
  await page.emulate({ viewport: phoneViewport, userAgent: 'Mozilla/5.0 (Linux; Android 13; SM-A346E) Mobile' });
  if (process.env.SLOW) await page.evaluateOnNewDocument((ms) => { const raf = window.requestAnimationFrame.bind(window); window.requestAnimationFrame = cb => raf(t => { const e = performance.now() + ms; while (performance.now() < e); cb(t); }); }, +process.env.SLOW);
  if (fresh) await page.evaluateOnNewDocument(() => { window.__shared = []; navigator.share = d => { window.__shared.push(d); return Promise.resolve(); }; }); // a phone that has never opened the game
  else await page.evaluateOnNewDocument((n, meta) => { if (!localStorage.getItem('khuntau-name')) localStorage.setItem('khuntau-name', n); localStorage.setItem('khuntau-tutorial', '1'); localStorage.setItem('khuntau-seen-tips', '1'); if (meta && !localStorage.getItem('khuntau-meta')) localStorage.setItem('khuntau-meta', JSON.stringify(meta));
    if (!localStorage.getItem('khuntau-story')) localStorage.setItem('khuntau-story', JSON.stringify({ ch: 5, done: 1, w: 1, kh: 1, painted: [1, 1, 1], chosen: 1, oiled: 1, garland: 1 }));
    window.__shared = []; navigator.share = d => { window.__shared.push(d); return Promise.resolve(); }; }, name, meta);
  const P = { page, logs, tag, name };
  P.ev = (f, ...a) => page.evaluate(f, ...a);
  P.until = (f, ms = 30000, ...a) => page.waitForFunction(f, { timeout: ms, polling: 100 }, ...a).then(() => true, () => false);
  P.shot = n => page.screenshot({ path: `tests/out/social-${tag}-${n}.jpg`, type: 'jpeg', quality: 70 });
  P.tap = async sel => { await page.waitForSelector(sel, { visible: true, timeout: 20000 }); await page.tap(sel); };
  P.open = async (u) => { await page.goto(u, { waitUntil: 'domcontentloaded' }); await page.waitForFunction(() => !document.getElementById('createBtn').disabled && document.getElementById('startBtn').dataset.village === 'ready' && (!window.__k || __k.drawn), { timeout: 120000 }); };
  P.free = () => P.ev(() => { const d = __k.story.debug; d.S.dlg = null; document.getElementById('dlg').hidden = true; if (d.S.inside) { d.S.inside = false; d.W.room.visible = false; __k.game.p.pos.set(2, 0, 16); } d.S.mode = 'walk'; }); // out of the house, nobody talking
  P.inVillage = () => P.until(() => __k.game.mode === 'story' && __k.story.debug.S.lock <= 0, 40000);
  P.remote = (name, f = 'vis') => P.ev((name, f) => { const id = (__k.net.roster.find(p => p.name === name) || {}).id, r = __k.net.remotes.get(id); if (!r) return null;
    return { id, vis: r.a.wrap.visible, look: r.look, bike: r.bike ? (r.bike.motor ? 'moto' : 'cycle') : '', kind: r.kind, x: r.a.wrap.position.x, z: r.a.wrap.position.z, dressed: !!(r.a.body && r.a.body.geometry.userData.dressed) }; }, name, f);
  P.sees = (name, ms = 20000) => P.until((name) => { const id = (__k.net.roster.find(p => p.name === name) || {}).id, r = __k.net.remotes.get(id); return !!(r && r.a.wrap.visible); }, ms, name);
  P.trip = async (id) => { await P.until(() => __k.story.canTravel ? __k.story.canTravel() : __k.story.debug.S.lock <= 0, 20000); await P.ev(id => __k.story.debug.W.routes.travel(id), id); return P.until(id => __k.story.area() === id && __k.story.debug.S.lock <= 0 && __k.story.debug.W.routes.built, 40000, id); };
  P.act = () => P.ev(() => document.getElementById('actBtn').dispatchEvent(new PointerEvent('pointerdown', { bubbles: true })));
  P.mount = async (i) => { await P.ev(i => { const d = __k.story.debug; __k.game.p.pos.copy(d.W.rides.fleet[i].mesh.position); }, i); await P.until(i => __k.story.debug.S.label === (i ? 'MOTO' : 'CYCLE'), 20000, i); await P.act(); return P.until(() => __k.story.debug.S.label === 'PARK'); };
  P.park = async () => { await P.act(); return P.until(() => !__k.story.debug.W.rides.current); };
  P.coins = () => P.ev(() => __k.story.debug.W.farm.balance());
  P.me = () => P.ev(() => __k.net.id);
  // every roster this phone is sent, to prove a friend was never there twice
  P.watch = () => P.ev(() => { window.__most = 0; window.__names = new Set(); clearInterval(window.__wt); window.__wt = setInterval(() => { const r = __k.net.roster; window.__most = Math.max(window.__most, r.length); r.forEach(p => window.__names.add(p.id + ':' + p.name)); }, 30); });
  if (url !== null) await P.open(url || BASE + '/?debug&q=low&test');
  return P;
}
const A = await phone('host', 'Asha', { pid: 'social0host00001', xp: 0, cnt: {}, done: {}, shirt: 0, look: LOOK }), B = await phone('guest', 'Biru', null, null);

// 1. The invitation, from inside the village
await A.tap('#startBtn'); await A.inVillage(); await A.free();
check(await A.mount(1), 'the host is alone in her village, on the motorcycle');
await A.tap('#pauseBtn');
check(await A.until(() => { const b = document.getElementById('pcInviteBtn'); return b && !b.hidden && b.offsetParent; }, 5000), 'the pause menu in the village offers "Invite a friend"');
if (!OLD) await A.tap('#pcInviteBtn'); else { await A.tap('#quitBtn'); await A.tap('#friendsBtn'); await A.tap('#createBtn'); await A.until(() => !document.getElementById('lobbyScreen').hidden); await A.tap('#shareBtn'); }
check(await A.until(() => window.__shared.length === 1 && __k.net.ws && __k.net.ws.readyState === 1 && __k.net.roster.length === 1, 15000), 'a tap opens a room and the share sheet');
const inv = await A.ev(() => ({ text: window.__shared[0].text, code: __k.net.code, mode: __k.game.mode, village: __k.net.village, lobby: !document.getElementById('lobbyScreen').hidden, riding: !!__k.story.debug.W.rides.current }));
const link = (inv.text.match(/https?:\/\/\S+/) || [''])[0];
check(inv.mode === 'story' && inv.village && !inv.lobby && inv.riding, `without leaving the village or getting off the ride (${inv.mode}, lobby ${inv.lobby})`);
check(new RegExp('[?&]room=' + inv.code + '(&|$)').test(link) && /[?&]from=Asha(&|$)/.test(link) && /[?&]go=v(&|$)/.test(link) && inv.text.trim().endsWith(link) && /Asha invites you/.test(inv.text), `the message says who invites and ends with the link, so WhatsApp shows it as one (${JSON.stringify(inv.text)})`);
if (OLD) { await A.tap('#walkBtn'); await A.inVillage(); await A.free(); await A.mount(1); }
// the friend opens the link (a phone that has never played with this room)
await B.open((link || BASE + '/?room=' + inv.code) + '&debug&q=low&test');
const home = await B.ev(() => ({  join: document.getElementById('joinBtn').textContent, note: document.getElementById('netNote').textContent, code: document.getElementById('codeIn').value }));
check(home.code === inv.code && /Asha invites you/.test(home.note), `the link opens the home screen with the room filled in and says who invites (${JSON.stringify(home)})`);
check(await B.until(() => { const bar = document.getElementById('inviteBar'), b = bar && bar.querySelector('button'); if (!b || b.disabled) return false; const r = b.getBoundingClientRect(); return /Asha invites you/.test(bar.textContent) && r.top >= 0 && r.bottom <= innerHeight && r.right <= innerWidth && bar.scrollWidth <= innerWidth; }, 10000), 'on the first screen of a phone, without scrolling: who invites, and a Join button');
check(await B.ev(() => { const b = document.querySelector('#inviteBar button'), r = b.getBoundingClientRect(), s = document.getElementById('startScreen'); return b.contains(document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2)) && document.getElementById('onlineBox').hidden && s.scrollHeight <= s.clientHeight + 1; }), 'nothing lies over the Join button, and the screen does not scroll');
await B.shot('1-link'); await A.watch();
await B.tap(OLD ? '#joinBtn' : '#inviteBar button');
check(await B.until(() => __k.game.mode === 'story' && __k.net.village && !!__k.net.ws && document.getElementById('lobbyScreen').hidden, 30000), 'one tap on Join and the friend is in the village, not in a lobby');
if (OLD && !(await B.ev(() => __k.game.mode === 'story'))) { await B.tap('#walkBtn'); }
await B.inVillage(); await B.free();
// 2. joining late: the host's look and ride are there
check(await B.sees('Asha'), 'the friend sees the host in the village');
{ const r = await B.until((look) => { const r = [...__k.net.remotes.values()][0]; return r && r.look === look && r.bike && r.bike.motor && r.a.body.geometry.userData.dressed; }, 30000, LOOK);
  check(r, `joining late, the friend sees the host as she is dressed and on her motorcycle (${JSON.stringify(await B.remote('Asha'))})`); }
check(await A.sees('Biru'), 'the host sees the friend arrive');
await A.ev(() => { const r = [...__k.net.remotes.values()][0], p = r.a.wrap.position, d = __k.story.debug; d.S.camYaw = Math.atan2(__k.game.p.pos.x - p.x, __k.game.p.pos.z - p.z); d.snapCam(); }); await A.shot('2-arrived');
check(await A.park(), 'the host parks');

async function goals(P) {
  await P.tap('#pauseBtn'); await P.tap('#dirBtn'); await P.tap('#dirToday');
  return P.ev(() => ({
    label: document.querySelector('#dirToday').textContent,
    rows: [...document.querySelectorAll('#tdSheet .td-row')].slice(0, 3).map(e => [e.dataset.k, e.lastElementChild.textContent])
  }));
}
const tasks = await goals(B);
check(/Together · 0\/3/.test(tasks.label) && JSON.stringify(tasks.rows) === JSON.stringify([['river','+5 XP'],['hill','+5 XP'],['deliver','+4 coins']]), 'the shared list offers both meetings and a joint delivery at the existing rewards');
await B.shot('together-list');
// 3. who is where: the friend goes to the River village, the host follows with a tap
await B.tap('#tdSheet button[data-k="river"]');
check(await B.until(() => !__k.game.menuOpen && document.querySelector('#tdSheet').hidden && __k.story.area() === 3 && __k.story.debug.W.routes.built), 'the shared objective takes the friend to the River village');
check(await A.until(() => { const b = document.querySelector('#socWho button'); return b && !document.getElementById('socWho').hidden && /Biru · River village/.test(b.textContent); }, 15000), `the host is told where the friend is ("${await A.ev(() => (document.querySelector('#socWho') || {}).textContent)}")`);
check(!(await A.remote('Biru')).vis, 'and does not see them standing in the home village');
await A.shot('3-where');
await A.until(() => __k.story.canTravel && __k.story.canTravel(), 15000);
if (!OLD) await A.tap('#socWho button');
check(await A.until(() => __k.story.area() === 3 && __k.story.debug.S.lock <= 0, 30000), 'a tap on the line takes the host there too');
await B.ev(() => { const g = __k.story.debug.W.routes.gate; __k.game.p.pos.set(g.x + 1.5, 0, g.z - 4); }); await A.ev(() => { const g = __k.story.debug.W.routes.gate; __k.game.p.pos.set(g.x - 1.5, 0, g.z - 4); });
check(await A.sees('Biru') && await B.sees('Asha'), 'in the River village the two see each other again');
check((await A.remote('Biru')).look === '' && (await B.remote('Asha')).look === LOOK && (await B.remote('Asha')).dressed, 'each as they are dressed, after the change of village');
check(await A.until(() => document.getElementById('socWho').hidden, 8000), 'the line goes when you stand together');
// things done together: reaching the village
const paid = P => P.ev(() => JSON.stringify((__k.meta.co || {}).k || {}));
check(await A.until(() => __k.meta.co && __k.meta.co.k.river === 1, 15000) && await B.until(() => __k.meta.co && __k.meta.co.k.river === 1, 15000), `reaching the River village together is counted for both (${await paid(A)} ${await paid(B)})`);
// 4. a delivery carried together
const at = async (P, label) => { await P.ev(() => { const r = __k.story.debug.W.routes; __k.game.p.pos.copy(r.target().pos); __k.story.debug.snapCam(); }); return P.until(label => __k.story.debug.S.label === label, 20000, label); };
check(await at(B, 'COLLECT'), 'the friend takes the River village\'s goods'); await B.act(); await B.until(() => __k.story.debug.W.routes.target().pos === __k.story.debug.W.routes.gate, 10000);
check(await B.trip(4) && await A.trip(4), 'both go on to the Hill village');
check(await A.until(() => __k.meta.co && __k.meta.co.k.hill === 1, 15000), 'reaching the Hill village together is counted too');
const c0 = [await A.coins(), await B.coins()];
check(await at(B, 'DELIVER'), 'the friend stands at the stall with the goods');
await A.ev(() => { const r = __k.story.debug.W.routes; __k.game.p.pos.copy(r.counter); __k.game.p.pos.x += 3; });
await B.until(() => { const r = [...__k.net.remotes.values()][0]; return r && r.a.wrap.visible; }); await sleep(600);
await B.act();
check(await A.until(() => __k.meta.co && __k.meta.co.k.deliver === 1, 15000) && await B.until(() => __k.meta.co && __k.meta.co.k.deliver === 1, 15000), 'a delivery with the friend beside you is a delivery carried together');
const c1 = [await A.coins(), await B.coins()];
check(c1[0] - c0[0] === 4 && c1[1] - c0[1] === 10, `it pays each of them 4 coins once (host ${c0[0]} -> ${c1[0]}; friend ${c0[1]} -> ${c1[1]}, with the 6 of the delivery itself)`);
await B.shot('4-together');
for (const P of [A, B]) {
  const done = await goals(P);
  check(/Together · 3\/3/.test(done.label) && done.rows.every(r => r[1] === '✓'), P.name + ' sees all three shared objectives completed');
  await P.page.keyboard.press('Escape'); await P.tap('#dirBack'); await P.tap('#resumeBtn');
}
check(await A.ev(() => { const s = JSON.parse(localStorage.getItem('khuntau-story')), m = JSON.parse(localStorage.getItem('khuntau-meta')); return !(m.routes && Object.keys(m.routes).some(k => m.routes[k] === 2)) && !!s; }), 'the host\'s own deliveries and story are untouched: only the friend delivered');

// 5. the connection drops and comes back: the same player, never two, never a ghost
await A.watch(); const bid = await B.me();
await B.ev(() => __k.net.ws.close());
check(await B.until((id) => __k.net.ws && __k.net.ws.readyState === 1 && __k.net.id === id && __k.net.roster.length === 2, 20000, bid), `the friend's connection closes: back in the same room as the same player (was ${bid}, is ${await B.me()})`);
check(await B.ev(() => __k.game.mode === 'story' && __k.net.village && __k.story.area() === 4), 'still standing where they stood, in the Hill village');
check(await A.sees('Biru') && await B.sees('Asha'), 'both see each other again');
check(await A.ev(() => window.__most === 2 && window.__names.size === 2), `the host never saw two of the friend (${await A.ev(() => window.__most + ' ' + [...window.__names].join(','))})`);
check((await B.remote('Asha')).look === LOOK && (await B.remote('Asha')).dressed, 'the host is still dressed as she is');
// the room cannot pay twice: asked again after the reconnect, and told again by hand
await sleep(2300); await B.ev(() => { __k.netSend({ t: 'co', k: 'deliver' }); __k.social.together({ k: 'deliver', with: [] }); __k.social.together({ k: 'river', with: [] }); }); await A.ev(() => __k.netSend({ t: 'co', k: 'deliver' })); await sleep(1200);
{ const c2 = [await A.coins(), await B.coins()]; check(c2[0] === c1[0] && c2[1] === c1[1], `nothing is paid a second time after the reconnect (${c1} -> ${c2})`); }
// Lose the uplink first. The room marks a quiet player away after 12 s. If both
// directions stop together, the client's 6 s watchdog can reconnect between host frames.
await B.ev(() => { window.__dead = __k.net.ws; window.__dead.send = () => {}; });
check(await A.until(id => {
  const b = document.querySelector('#socWho button[data-id="' + id + '"]');
  const r = __k.net.remotes.get(id);
  return r?.away && !r.a.wrap.visible && !r.bike && b && !b.closest('[hidden]') && /Biru · reconnecting/.test(b.textContent);
}, 25000, bid), 'a line that goes silent: after a few seconds the friend is not drawn for the host, and the host is told why');
// Now lose the downlink too. Only the game can drop and replace this socket.
check(await B.ev(() => {
  const ws = window.__dead;
  if (__k.net.ws !== ws || ws.readyState !== WebSocket.OPEN) return false;
  ws.onmessage = () => {};
  return true;
}), 'the silent player still has the original open connection before incoming messages stop');
check(await B.until((id) => __k.net.ws && __k.net.ws !== window.__dead && __k.net.ws.readyState === 1 && __k.net.id === id, 30000, bid), 'the silent game drops the dead line by itself and comes back as the same player');
check(await A.sees('Biru') && await A.ev(() => window.__most === 2 && window.__names.size === 2), 'the host sees one friend again, never two');

// 6. back home on a ride: seen after the travel
check(await A.trip(1) && await B.trip(1), 'both travel home');
await B.free(); check(await B.mount(0), 'the friend takes the bicycle');
check(await A.until(() => { const r = [...__k.net.remotes.values()][0]; return r && r.a.wrap.visible && r.bike && !r.bike.motor; }, 20000), 'the host sees the friend on the bicycle after the journey');
await B.ev(() => __k.net.ws.close());
check(await B.until((id) => __k.net.ws && __k.net.ws.readyState === 1 && __k.net.id === id, 20000, bid) && await A.until(() => { const r = [...__k.net.remotes.values()][0]; return r && r.a.wrap.visible && r.bike && !r.bike.motor; }, 20000), 'and still on it after the friend\'s connection dropped and came back');
check(await B.park(), 'the friend parks');
// a thing found is pointed out to the friend who has not seen it
await B.ev(() => { window.__hints = []; new MutationObserver(() => window.__hints.push(document.getElementById('hint').textContent)).observe(document.getElementById('hint'), { childList: true, characterData: true, subtree: true }); });
await A.ev(() => { const d = __k.story.debug, q = d.sightAt('toy')[0]; __k.game.p.pos.set(q.x, 0, q.z); });
check(await A.until(() => (__k.story.debug.save.seen || {}).toy === 1, 15000), 'the host finds one of the ten things');
check(await B.until(() => window.__hints.some(h => /Asha found something new/.test(h)), 10000) && await B.ev(() => !(__k.story.debug.save.seen || {}).toy), 'the friend is told, and it is still theirs to find');

// 7. the friend goes home, and finds the way back from the home screen
await B.tap('#pauseBtn'); await B.tap('#quitBtn');
check(await B.until(() => !document.getElementById('lobbyScreen').hidden, 10000), 'quitting the shared village leads to the room');
await B.tap('#leaveRoomBtn');
check(await A.until(() => __k.net.roster.length === 1, 5000), 'leaving the room: the host sees the friend go at once');
await B.open(BASE + '/?debug&q=low&test');
await B.tap('#friendsBtn');
check(await B.until(() => { const b = document.querySelector('#socRecent button'); return b && /Asha/.test(b.textContent) && b.dataset.live === '1'; }, 15000), `the home screen remembers who you played with and says they are there now ("${await B.ev(() => (document.querySelector('#socRecent') || {}).textContent)}")`);
await B.shot('5-again');
await B.tap('#socRecent button');
check(await B.until(() => !document.getElementById('lobbyScreen').hidden && __k.net.roster.length === 2, 20000), 'a tap and the friend is back in the room');
// a third friend joins with the code
const C = await phone('third', 'Chitra', null);
await C.tap('#friendsBtn'); await C.ev((c) => { document.getElementById('codeIn').value = c; }, inv.code); await C.tap('#joinBtn');
check(await C.until(() => !document.getElementById('lobbyScreen').hidden && __k.net.roster.length === 3, 20000), 'a third friend joins with the code');
await B.tap('#walkBtn'); await C.tap('#walkBtn'); await B.inVillage(); await C.inVillage(); await B.free(); await C.free();
check(await A.until(() => [...__k.net.remotes.values()].filter(r => r.a.wrap.visible).length === 2, 30000), 'three friends are in the village');

// 8. the ring: a dropped connection keeps the pitha and the lamps; the host leaves and the round goes on
await goals(B);
await A.free(); await A.ev(() => { __k.game.p.pos.set(0, 0, 6); }); await A.until(() => { const n = __k.story.debug.S.near; return n && n.label === 'RING'; }, 15000); await A.act();
check((await Promise.all([A, B, C].map(P => P.until(() => __k.game.mode === 'play' && __k.game.online, 30000)))).every(Boolean), 'the host starts the khunt round from the village: all three are in the ring');
check(await B.ev(() => !__k.game.menuOpen && document.getElementById('tdSheet').hidden), 'the host starting the round closes a guest’s open objective sheet');
for (const P of [A, B, C]) await P.ev(() => { window.__safe = setInterval(() => { const g = __k.game; if (g.mode === 'play') g.p.invuln = 999; }, 100); });
const cid = await C.me();
// Position and grab are ordered on one socket. Repeating the grab while the
// browser waits for its score can collect a second pitha after the 1.1 s refill.
await C.ev(() => {
  const p = __k.game.p;
  p.state = 'free';
  p.pos.set(0, 0, 1.2);
  __k.netSend({ t: 'p', x: 0, z: 1.2, yaw: 0, a: 'Idle', st: 'free' });
  __k.netSend({ t: 'grab' });
});
check(await C.until(() => __k.game.score === 1, 30000), 'the third friend snatches a pitha');
const before = await C.ev(() => {
  const { score, lives } = __k.game;
  __k.net.ws.close();
  return { score, lives };
});
// connect() clears snaps. Wait for the room to send this player's in-round
// row on the new connection before comparing, even on a slow renderer.
check(await C.until(id => {
  const { ws, snaps, phase, id: me } = __k.net;
  return ws?.readyState === 1 && me === id && phase === 'play' &&
    snaps.at(-1)?.ps.some(row => row[0] === id && row[8] === 1);
}, 20000, cid), 'their connection drops in the round and comes back as the same player');
{ const now = await C.ev(() => ({ score: __k.game.score, lives: __k.game.lives, mode: __k.game.mode, spect: __k.game.spectator, state: __k.game.p.state }));
  check(now.mode === 'play' && !now.spect && now.state !== 'dead' && before.score === 1 && now.score === before.score && now.lives === before.lives, `still playing the same round with the pitha and the lamps (${JSON.stringify(before)} -> ${JSON.stringify(now)})`); }
// the host leaves in the middle of the round
await A.tap('#pauseBtn'); await A.tap('#quitBtn');
check(await B.until(() => __k.net.host === __k.net.id && __k.net.roster.length === 2 && __k.game.mode === 'play' && __k.net.phase === 'play', 10000), 'the host leaves in the round: the round goes on and the next friend is the host');
await B.shot('6-newhost');
for (const P of [B, C]) await P.ev(() => { clearInterval(window.__safe); for (let i = 0; i < 3; i++) __k.netSend({ t: 'hit' }); });
check(await B.until(() => __k.game.mode === 'over' && !document.getElementById('overScreen').hidden && !document.getElementById('againBtn').disabled, 20000) && await C.until(() => __k.game.mode === 'over' && document.getElementById('againBtn').disabled, 20000), 'when the round is over the new host has "Play again", the other waits for them');
// 9. the host is lost in the village (no goodbye): the room is handed over
await B.tap('#copyBtn'); await C.tap('#copyBtn'); await B.tap('#walkBtn'); await C.tap('#walkBtn'); await B.inVillage(); await C.inVillage(); await B.free(); await C.free();
check(await C.sees('Biru'), 'the two walk the village again');
// the host's phone loses the network for good: no goodbye, and every try to come back fails
await B.ev(() => { window.__hints = []; new MutationObserver(() => window.__hints.push(document.getElementById('hint').textContent)).observe(document.getElementById('hint'), { childList: true, characterData: true, subtree: true });
  const ws = __k.net.ws; window.WebSocket = function () { const o = { readyState: 0, close() {}, send() {} }; setTimeout(() => { o.readyState = 3; o.onclose && o.onclose(); }, 60); return o; }; ws.close(); });
check(await B.until(() => !__k.net.ws && __k.net.retries >= 2 && __k.game.mode === 'story' && __k.net.village, 20000), 'a phone that cannot reach the room keeps trying, and its player goes on walking the village meanwhile');
await B.ev(() => { __k.net.downAt = performance.now() - 121000; }); // two minutes of trying, without the wait
check(await B.until(() => !__k.net.village && __k.net.remotes.size === 0 && __k.game.mode === 'story' && window.__hints.some(h => /on your own in the village/.test(h)), 20000), 'after two minutes it gives up: the player stays in the village, alone, and is told so (not thrown to the home screen)');
check(await C.until(() => { const b = document.querySelector('#socWho button'); return b && /Biru · reconnecting/.test(b.textContent); }, 10000) && !(await C.remote('Biru')).vis, 'the host\'s phone dies: the friend is told the host is reconnecting and no ghost is left standing');
check(await C.until(() => __k.net.host === __k.net.id, 15000), 'a few seconds later the friend is the host');
await C.ev(() => { __k.game.p.pos.set(0, 0, 6); }); await C.until(() => { const n = __k.story.debug.S.near; return n && n.label === 'RING'; }, 15000); await C.act();
check(await C.until(() => __k.game.mode === 'play' && __k.game.online, 30000), 'and can start the khunt round from the village');
await C.shot('7-handed');
// a phone that cannot come back at all goes on alone in the village (the host's page here: its room is unreachable for it)
check(await A.ev(() => __k.game.mode === 'menu' && !__k.net.ws), 'the first host is at home after leaving');
// 10. the invitation reaches somebody who has never played: one tap, and they start the festival in the village with the friend
await B.page.close(); await C.page.close(); // done with: two more villages drawn on the same machine made a newcomer's tap take 23 to 45 s in CI (28 to 30 Dec), against 40 allowed
await A.tap('#startBtn'); await A.inVillage(); await A.free(); await A.tap('#pauseBtn'); await A.tap('#pcInviteBtn');
check(await A.until(() => window.__shared.length === 2 && __k.net.ws && __k.net.ws.readyState === 1 && __k.net.host === __k.net.id, 15000), 'back home, the first host opens a new room from the village');
const link2 = ((await A.ev(() => window.__shared[1].text)).match(/https?:\/\/\S+/) || [''])[0];
const N = await phone('new', '', null, null, true);
await N.open(link2 + '&debug&q=low&test');
check(await N.until(() => { const b = document.querySelector('#inviteBar button'); return b && !b.disabled; }, 20000), 'a new phone sees the invitation on its first screen');
await N.tap('#inviteBar button');
check(await N.until(() => __k.game.mode === 'story' && __k.net.village && __k.net.ws && __k.net.ws.readyState === 1, 40000), 'one tap: the new player is in the village, connected to the room');
check(await N.ev(() => __k.story.debug.save.ch === 0 && __k.story.debug.S.inside), 'and starts the festival where every new player does: waking in the house (their own story)');
check(await A.until(() => { const b = document.querySelector('#socWho button'); return b && /in the house/.test(b.textContent); }, 20000), 'the friend is told the new player is in the house, not left guessing');
await N.free();
check(await A.until(() => [...__k.net.remotes.values()].some(r => r.a.wrap.visible), 20000), 'when the new player steps out, the friend sees them');
await N.shot('1-joined');
for (const P of [A, B, C, N]) { const e = realErrors(P.logs); check(!e.length, `no page errors (${P.name || 'new phone'}) ` + e.join(' | ')); }
await finish(browser);
