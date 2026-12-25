// The shared village: two friends in a room walk the village together. Each sees the other (position, name tag, indoors
// hidden), hears the other's drum, and the host starts the khunt round for both from the village.
// Needs: npx wrangler dev --local --port 8787 --ip 127.0.0.1    then: node tests/shared.mjs
import puppeteer from 'puppeteer';
import fs from 'fs'; fs.mkdirSync('tests/out', { recursive: true });
import { check, finish, realErrors, SW, phoneViewport } from './check.mjs';
const BASE = process.argv[2] || 'http://127.0.0.1:8787';
const sleep = ms => new Promise(r => setTimeout(r, ms));
const browser = await puppeteer.launch({ protocolTimeout: 180000, args: [...SW, '--no-sandbox', '--mute-audio', '--autoplay-policy=no-user-gesture-required'] });
async function phone(tag, name) {
  const ctx = await browser.createBrowserContext(), page = await ctx.newPage(), logs = [];
  page.on('pageerror', e => logs.push(e.message));
  await page.emulate({ viewport: phoneViewport, userAgent: 'Mozilla/5.0 (Linux; Android 13; SM-A346E) Mobile' });
  await page.evaluateOnNewDocument((n) => { localStorage.setItem('khuntau-name', n); localStorage.setItem('khuntau-tutorial', '1'); localStorage.setItem('khuntau-story', JSON.stringify({ ch: 5, done: 1, painted: [1, 1, 1], chosen: 1, oiled: 1, garland: 1 })); }, name);
  await page.goto(BASE + '/?debug&q=low', { waitUntil: 'domcontentloaded' });
  await page.waitForFunction(() => !document.getElementById('createBtn').disabled && document.getElementById('startBtn').dataset.village === 'ready' && (!window.__k || __k.drawn), { timeout: 120000 });
  const until = (f, ms = 20000, ...a) => page.waitForFunction(f, { timeout: ms, polling: 100 }, ...a).then(() => true, () => false);
  return { page, logs, until, shot: n => page.screenshot({ path: `tests/out/shared-${tag}-${n}.jpg`, type: 'jpeg', quality: 70 }), ev: (f, ...a) => page.evaluate(f, ...a), click: id => page.evaluate(id => document.getElementById(id).click(), id) };
}
const A = await phone('host', 'Asha'), B = await phone('guest', 'Biru');
await A.click('friendsBtn'); await sleep(300); await A.ev(() => { document.getElementById('nameIn').value = 'Asha'; }); await A.click('createBtn');
await A.until(() => !document.getElementById('lobbyScreen').hidden);
const code = await A.ev(() => document.getElementById('roomCode').textContent.trim());
await B.ev(() => { document.getElementById('nameIn').value = 'Biru'; });
await B.until(() => [...document.querySelectorAll('#roomList li')].some(li => /Asha's room/.test(li.textContent)), 30000);
await B.ev(() => [...document.querySelectorAll('#roomList li')].find(li => /Asha's room/.test(li.textContent)).querySelector('button').click());
await A.until(() => !document.getElementById('knockBar').hidden, 15000); await A.click('knockYes');
check(await B.until(() => !document.getElementById('lobbyScreen').hidden && __k.net.roster && __k.net.roster.length === 2, 30000), `two friends are in room ${code}`);
check(await A.ev(() => !document.getElementById('walkBtn').hidden), 'the lobby offers "Walk in the village together"');
// both walk into the village
await A.click('walkBtn'); await B.click('walkBtn');
{ const a = await A.until(() => __k.game.mode === 'story' && __k.net.village), b = await B.until(() => __k.game.mode === 'story' && __k.net.village); const st = P => P.ev(() => [__k.game.mode, __k.net.village, !!__k.story, !!__k.net.ws, __k.game.online].join('/'));
  check(a && b, `both are in the village, still connected to the room (${await st(A)} | ${await st(B)})`); }
for (const P of [A, B]) await P.ev(() => { const d = __k.story.debug; d.S.dlg = null; document.getElementById('dlg').hidden = true; d.S.inside = false; d.W.room.visible = false; });
// B walks to a spot; A sees B there
await A.ev(() => { __k.game.p.pos.set(2, 0, 16); __k.story.debug.snapCam(); }); await B.ev(() => { __k.game.p.pos.set(-3, 0, 20); });
const seenAt = await A.until(() => { const r = [...__k.net.remotes.values()][0]; return r && r.a.wrap.visible && Math.hypot(r.a.wrap.position.x + 3, r.a.wrap.position.z - 20) < 0.6; });
check(await A.ev(() => document.getElementById('villageScreen') ? document.getElementById('villageScreen').hidden : [...document.querySelectorAll('.overlay')].every(o => o.hidden)), 'no menu is left open over the village');
check(await A.ev(() => !__k.voice || !navigator.mediaDevices || !document.getElementById('micBtn').hidden), 'the microphone button is there in the shared village (voice chat with friends)');
check(seenAt, 'the host sees the friend standing where the friend is (beyond the ring, in the village)');
check(await A.ev(() => { const r = [...__k.net.remotes.values()][0]; return !!r.tag && r.tag.visible !== false && r.name === 'Biru'; }), 'with the name over their head');
await A.ev(() => { const r = [...__k.net.remotes.values()][0], p = r.a.wrap.position, d = __k.story.debug; __k.game.p.pos.set(p.x + 2.2, 0, p.z + 2.2); d.S.camYaw = Math.atan2(2.2, 2.2); d.snapCam(); }); await sleep(1200); await A.shot('1-friend');
// B moves: A sees them walk
await B.ev(() => { __k.game.p.pos.set(6, 0, 22); });
check(await A.until(() => { const r = [...__k.net.remotes.values()][0]; return Math.hypot(r.a.wrap.position.x - 6, r.a.wrap.position.z - 22) < 0.6; }), 'when the friend moves, you see it');
// B goes indoors: hidden for A
await B.ev(() => { __k.story.debug.S.inside = true; });
check(await A.until(() => { const r = [...__k.net.remotes.values()][0]; return !r.a.wrap.visible; }), 'a friend who goes into the house is not drawn outside');
await B.ev(() => { __k.story.debug.S.inside = false; }); await A.until(() => [...__k.net.remotes.values()][0].a.wrap.visible);
// Two remote maps use the same local coordinates but only friends in the same place are visible.
async function visit(P,id){
  await P.until(()=>__k.story.debug.S.lock<=0);
  await P.ev(id=>__k.story.debug.W.routes.travel(id),id);
  check(await P.until(id=>__k.story.area()===id,10000,id),'arrived in area '+id);
}
await visit(B,3);
check(await A.until(()=>![...__k.net.remotes.values()][0].a.wrap.visible),'home no longer sees a friend at the river');
await visit(A,3);
check(await A.until(()=>{ const r=[...__k.net.remotes.values()][0];
  return r.a.wrap.visible && Math.abs(r.a.wrap.position.z-__k.game.p.pos.z)<.2;
}),'friends meet at the river using local coordinates');
await visit(B,4);
check(await A.until(()=>![...__k.net.remotes.values()][0].a.wrap.visible),'the hill village is separate from the river');
await visit(A,1);await visit(B,1);
check(await A.until(()=>[...__k.net.remotes.values()][0].a.wrap.visible),'friends meet again at home');
// One friend rolls, the other stands the pot back up.
const interact = P => P.ev(() => document.getElementById('actBtn').dispatchEvent(new PointerEvent('pointerdown', { bubbles: true })));
// Each friend has their own ride. An arriving snapshot must also restore
// an already mounted friend without a separate mount event.
for (const [P,i] of [[A,0],[B,1]]) {
  await P.ev(i=>{const d=__k.story.debug;__k.game.p.pos.copy(d.W.rides.fleet[i].mesh.position);},i);
  check(await P.until(i=>__k.story.debug.S.label===(i?'MOTO':'CYCLE'),20000,i),'own ride is available');
  await interact(P);
  check(await P.until(()=>__k.story.debug.S.label==='PARK'),'mounted in shared village');
}
for(const [P,motor] of [[A,true],[B,false]]) {
  check(await P.until(m=>[...__k.net.remotes.values()][0]?.bike?.motor===m,20000,motor),'friend sees the correct vehicle');
  check(await P.ev(()=>!document.getElementById('friendGuide').hidden),'friend guide visible');
}
await A.ev(()=>{const r=[...__k.net.remotes.values()][0],p=r.bike.mesh.position,d=__k.story.debug;
  __k.game.p.pos.set(p.x+2,0,p.z+2);d.S.camYaw=Math.PI/4;d.snapCam();});
await A.shot('riding');
for(const P of [A,B]) await interact(P);
for(const P of [A,B]) check(await P.until(()=>![...__k.net.remotes.values()][0].bike && !__k.story.debug.W.rides.current),'parking clears both rides');
await A.ev(() => __k.game.p.pos.copy(__k.story.debug.W.court.state.marks[1]));
check(await A.until(() => __k.story.debug.S.near?.label === 'BOWL'), 'host can roll at the akhra');
await interact(A);
for (const P of [A,B]) check(await P.until(() => {
  const yard = __k.story.debug.W.court.state;
  return yard.down === 2 && !yard.ball;
}, 45000), 'the middle pot falls on ' + (P === A ? 'host' : 'guest'));
await B.ev(() => __k.game.p.pos.copy(__k.story.debug.W.court.state.pots[1]));
check(await B.until(() => __k.story.debug.S.near?.label === 'LIFT'), 'guest can stand the pot up');
await interact(B);
check(await A.until(() => !__k.story.debug.W.court.state.down), 'host sees the guest reset the pot');
// B drums: A hears it
await A.ev(() => { window.__sfxLog.length = 0; window.__e0 = __k.story.energy(); const d = __k.story.debug; __k.game.p.pos.copy(d.W.drumStand); });
await B.ev(() => { const d = __k.story.debug; __k.game.p.pos.copy(d.W.drumStand); });
// a player taps when the button says BEAT: a tap on an empty button does nothing (S.label), and the label is set on the next frame
await B.until(() => __k.story.debug.S.label === 'BEAT', 15000);
await B.ev(() => document.getElementById('actBtn').dispatchEvent(new PointerEvent('pointerdown', { bubbles: true })));
await B.until(() => __k.story.debug.S.mode === 'drum', 15000);
await B.ev(async () => { for (let i = 0; i < 6; i++) { __k.story.debug.strike(i % 2 ? 'T' : 'U'); await new Promise(r => setTimeout(r, 200)); } });
check(await A.until(() => (__k.story.debug.dance.peer || 0) >= 3, 10000), "the friend's drumming reaches you (the dancers pick it up)");
// drumming together: the host joins in while the friend keeps going
await A.until(() => __k.story.debug.S.label === 'BEAT', 15000);
await A.ev(() => document.getElementById('actBtn').dispatchEvent(new PointerEvent('pointerdown', { bubbles: true }))); await A.until(() => __k.story.debug.S.mode === 'drum', 15000);
await Promise.all([A, B].map(P => P.ev(async () => { for (let i = 0; i < 16; i++) { __k.story.debug.strike(i % 2 ? 'T' : 'U'); await new Promise(r => setTimeout(r, 180)); } })));
check(await A.ev(() => (__k.story.debug.dance.duet || 0) >= 12 && __k.story.debug.today().duet === 1), `two friends on the drums at once: counted as drumming together, with a bonus once a day (${await A.ev(() => __k.story.debug.dance.duet)})`);
await A.ev(() => { document.getElementById('padDone') && document.getElementById('padDone').click(); const d = __k.story.debug; if (d.S.mode === 'drum') d.S.mode = 'walk'; document.getElementById('pads').hidden = true; });
// the host starts the khunt round from the village: both land in the ring
await B.ev(() => { document.getElementById('padDone') && document.getElementById('padDone').click(); });
await A.ev(() => { __k.game.p.pos.set(0, 0, 6); }); await A.until(() => { const n = __k.story.debug.S.near; return n && n.label === 'RING'; }, 15000);
await A.ev(() => document.getElementById('actBtn').dispatchEvent(new PointerEvent('pointerdown', { bubbles: true })));
const both = await Promise.all([A, B].map(P => P.until(() => __k.game.mode === 'play' && __k.game.online, 20000)));
check(both[0] && both[1], 'the host starts the khunt round from the village and both friends are in the ring');
check(await B.ev(() => !document.documentElement.classList.contains('story-on') && !__k.net.village), 'the village screen is put away for the round');
await B.shot('2-ring');
// ring stages online: the room's fifth pitha brings Stage 2 for everyone (the server runs the bull's new moves)
await A.ev(() => { window.__grabber = setInterval(() => { const g = __k.game; if (g.mode !== 'play') return; g.p.invuln = 999; g.p.state = 'free'; g.p.pos.set(0, 0, 1.2); __k.netSend({ t: 'p', x: 0, z: 1.2, yaw: 0, a: 'Idle', st: 'free' }); __k.netSend({ t: 'grab' }); }, 250); });
check(await B.until(() => /Stage 2/.test(document.getElementById('stageBanner').textContent) && __k.game.stage === 2, 40000), 'online rounds have stages too: at the room\u2019s fifth pitha both friends see Stage 2');
await A.ev(() => clearInterval(window.__grabber)); await B.shot('3-stage');
for (const P of [A, B]) { const e = realErrors(P.logs); check(!e.length, 'no page errors ' + e.join(' | ')); }
await finish(browser);
