import assert from 'node:assert/strict';
import { finish } from './check.mjs';
const WS=(process.argv[2]||'http://127.0.0.1:8787').replace(/^http/,'ws'), code='CUP5';
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
function player(name, url = `${WS}/ws/${code}`) {
  const ws = new WebSocket(url), P = { ws, msgs: [], snap: null, id: 0, roster: null, name };
  ws.onmessage = e => { const m = JSON.parse(e.data); if (m.t === 's') P.snap = m; else { P.msgs.push(m); if (m.t === 'welcome') P.id = m.id; if (m.t === 'roster') P.roster = m; } };
  P.send = o => ws.send(JSON.stringify(o));
  P.wait = async (f, ms = 5000) => { const t = Date.now(); for (;;) { const m = P.msgs.find(f); if (m) return m; if (Date.now() - t > ms) return null; await sleep(40); } };
  P.open = new Promise((res, rej) => { ws.onopen = res; ws.onerror = rej; });
  return P;
}
const A=player('Asha');
await A.open;
const B=player('Biru');
await B.open;
for(const p of [A,B])p.send({t:'hello',name:p.name});
B.send({t:'games',mode:'cup'});
await sleep(350);
assert(!A.msgs.some(m=>m.t==='games'));
A.send({t:'games',mode:'cup'});
const game=m=>m.t==='games';
const first=await A.wait(game);
assert.deepEqual(first.state,(await B.wait(game)).state);
assert.equal(first.state.players.length,2);
B.send({t:'endGames'});
await A.wait(m=>game(m)&&m.state.phase==='live');
B.send({t:'controls',y:1,points:300});
const moved=m=>game(m)&&m.state.players[1].y>-4;
const update=await A.wait(moved);
assert.equal(update.state.players[1].points,0);
assert.deepEqual(update.state,(await B.wait(moved)).state);
A.send({t:'endGames'});
assert(await B.wait(m=>m.t==='gamesEnd'));
A.send({t:'start'});
await sleep(500);
assert.equal(B.snap.ph,'play');
A.ws.close();B.ws.close();
console.log('ok   host permissions, shared state, movement, authoritative scoring and return to ring');
// Let both close frames flush, then finish like tests/online.mjs. Node 22 can
// otherwise keep the test process alive after the last WebSocket assertion.
await sleep(300);
await finish();
