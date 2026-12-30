// Optional home-village jobs. Supplies are free, separate
// from the player's basket and hen shelter, and can always be picked up again.
import { afterRain } from './after-rain.js';
import { villageEvents } from './events.js';
import { villageFriends } from './friendships.js';
import { daily, ghostGuard } from './farm.js';
import { wantedCrop } from './economy.js';
import { WATER, GRAIN, SCALE, pastJobs, villageGrowth } from './growth.js';

const pay = { [WATER]: 3, [GRAIN]: 3, [SCALE]: 6 };
function ledger(meta, now) {
  const day = daily(meta.errands, now);
  day.n &= WATER | GRAIN | SCALE;
  return day;
}

// The farm writes the ledger and coins together. A failed write leaves the job payable.
export function reward(meta, farm, job, now = Date.now()) {
  if (!Object.hasOwn(pay, job) || !Number.isInteger(job)) return -1;
  const before = meta.errands, day = ledger(meta, now);
  if (day.n & job) return 0;
  day.n |= job;
  day.ever = pastJobs(before) | day.n;
  meta.errands = day;
  if (farm.credit(pay[job])) return pay[job];
  meta.errands = before;
  return -1;
}

export function villageErrands(C, S, farm, { tr, say, hint, pop, dancers, world, yard, pond }) {
  const { game, market, meta, THREE } = C;
  const carrier = market.carrier.a;
  const stall = market.scale.position.clone().setY(0);
  const dogPoint = new THREE.Vector3();
  let water = false, grain = false, bird = null;
  const paid = job => !!(ledger(meta).n & job);
  const note = (job, line) => paid(job) ? 'Done today · play again' : line;
  const distance = q => Math.hypot(q.x - game.p.pos.x, q.z - game.p.pos.z);
  const dog = () => C.life().dogPos.reduce((a, b) => distance(a) < distance(b) ? a : b);
  const nearestBird = () => C.life().flock.reduce((a, b) => distance(a.p) < distance(b.p) ? a : b);
  const waterRoute = farm.addPlace({
    get title() { return water ? 'Village dogs' : 'Water carrier'; },
    get note() { return note(WATER, 'Water a dog · +3'); },
    pos() { if (!water) return carrier.wrap.position; const d = dog(); return dogPoint.set(d.x, 0, d.z); },
    near: 1.35, ok: () => !!C.life()
  });
  const stallRoute = farm.addPlace({
    title: 'Pork stall', get note() { return note(SCALE, 'Weigh orders · +6'); },
    pos: () => stall, near: 2
  });
  const feedRoute = farm.addPlace({
    get title() { return grain ? 'Yard chickens' : 'Grain at the market'; },
    get note() { return note(GRAIN, 'Feed chickens · +3'); },
    pos: () => grain ? bird.p : farm.sites[1], near: 2.1, ok: () => !!C.life()
  });

  const growth = villageGrowth(C, S, farm, tr);
  const events = villageEvents(C, S, farm, { tr, say, hint, pop, guide, walker: i => friends.people.name({i}) });
  const rain=world && yard && afterRain(C,S,world,{tr,say,hint,yard,pond});
  const friends = villageFriends(C, S, { tr, say, hint, pop, guide, growth, dancers, events, rain, room: world?.room });
  // Reuse the directory beam, including after a reload when supplies have
  // to be picked up again. Only search the fields when asked for directions.
  let personalRoute, destination;
  function guide(action, b) {
    if (action === 'rain') return rain.toggle();
    if (action === 'gogo') return S.inside ? hint('Talk to Gogo', 2500) : farm.way(2);
    if (action === 'farm') return farm.way(0);
    if (action === 'dogs' && !C.life()) return hint('Opening the village…', 2000);
    if (action === 'bini') return farm.way(1);
    if (action === 'grain') return feedRoute.show();
    if (action === 'water') {
      // A new family promise is made with the carrier in person. A route
      // chosen from the book after a reload still leads back for the bowl.
      if (b?.promised) water = true;
      return waterRoute.show();
    }
    if (action === 'scale' || action === 'rupi') return stallRoute.show();
    if (action === 'kitchen') return world?.visits?.guideKitchen();
    if (action==='walk') {
      if (friends.people.accompany(b)) hint('I’m right here.',2200);
      return;
    }
    if (action === 'walker' || action === 'meet') {
      if (action === 'meet') friends.people.invite(b);
      destination = { title:friends.people.name(b), pos:b.c.wrap.position, meeting:b.meet, walker:b };
    } else if (action === 'dogs') {
      const d = dog();
      destination = { title: 'Village dogs', pos: new THREE.Vector3(d.x, 0, d.z) };
    } else if (action === 'mala') destination = { title: 'Dumni', pos: carrier.wrap.position };
    else if (action === 'pet') {
      const d = C.life()?.dogPos[1 - b.dog];
      if (!d) { hint('Opening the village…', 2000); return; }
      destination = { title: 'Pet the other dog', pos: new THREE.Vector3(d.x, 0, d.z) };
    } else if (action === 'dance') destination = { title: 'Join the dancers', pos: dancers()[0].wrap.position };
    else if (action === 'paddy') {
      let plant;
      for (const p of C.cut.plants) {
        if (p.kind && !p.cut && Math.hypot(p.x, p.z) < 46 && (!plant || distance(p) < distance(plant))) plant = p;
      }
      if (!plant) { hint('No ripe paddy left here today', 3000); return; }
      destination = { title: 'Cut the paddy', pos: new THREE.Vector3(plant.x, 0, plant.z) };
    } else return;
    personalRoute ??= farm.addPlace({
      directory: false, get title() { return destination.title; },
      pos: () => destination.pos,
      get near() {
        if (!destination.meeting) return 1.25;
        return destination.walker.meet === destination.meeting ? 0 : Infinity;
      }
    });
    personalRoute.show();
  }
  function takeGrain() {
    grain = true;
    bird = nearestBird();
    feedRoute.show();
  }
  farm.extend({ market({ section, button }) {
    if (!C.life()) return;
    const row = section(tr('Yard chickens'));
    button(row, tr('Talk to Maino'), () => {
      farm.close();
      friends.visit('bini', null, task => { if (task === 'grain') takeGrain(); });
    }, 'talkBini');
    button(row, tr(grain ? 'Find the chickens' : 'Take free grain'), () => {
      farm.close();
      takeGrain();
    }, 'yardGrain');
  } });

  function finish(job, message) {
    const amount = reward(meta, farm, job);
    if (amount < 0) { hint('Could not save. Try again.', 3000); return false; }
    if (amount) {
      growth.refresh();
      C.sfx.clink(.8);
      pop('+' + amount + ' ' + tr('coins'), message);
    } else hint(message, 2400);
    if (job === GRAIN) friends.event('grain');
    if (job === SCALE) friends.event('scale');
    return true;
  }

  function talk(person, who, line, then, greeting) {
    const q = person.wrap.position, p = game.p.pos;
    game.p.yaw = Math.atan2(q.x - p.x, q.z - p.z);
    const lines = greeting ? [greeting, line] : [line];
    say(lines.map(text => [tr(who), tr(text)]), then);
    S.dlg.speaker = person;
  }
  function askCarrier() {
    const q = carrier.wrap.position, p = game.p.pos;
    game.p.yaw = Math.atan2(q.x - p.x, q.z - p.z);
    friends.visit('mala', carrier, task => {
      if (task === 'pet' && !friends.needsWater()) { guide(task, meta.bonds.mala); return; }
      water = true;
      waterRoute.show();
    });
  }
  // A villager's first line follows the errand they are actually on. On a return
  // visit they skip it until they have moved on to something else.
  const greetings = {
    visit: 'We take turns visiting. We always have plenty to talk about.',
    rice: 'I’m taking this basket to Maino before the market gets busy.',
    water: 'A full pot for the house. Walk with me if you like!',
    door: 'I’m waiting for a neighbour. Stay for a cup of tea!',
    talk: 'We were just talking about the drums. Can you hear them from here?',
    field: 'Can you see those ripe stalks? Cut a few sheaves and check your basket.',
    watch: 'I watch the bull’s feet. When they stop, I run for the pitha!',
    pump: 'I came for water and got a soaking. Who splashed that bucket?',
    sit: 'This is the best seat in the village. I can see the whole ring.',
    stall: 'I came for pumpkin seeds. Now I just need another plot.',
    eave: 'There’s room under the eaves. Let’s wait for the rain to pass.'
  };
  const lastChat = new WeakMap();
  const tips = [
    'Maino’s paying extra for paddy. Bring yours before the next rice delivery.',
    'The hen yard is paying extra for maize. Got any in your basket?',
    'The kitchen needs pumpkin. They’re paying extra while supplies last.'
  ];
  function chat(person) {
    const r = person.rtRec;
    const activity = r?.visit ? 'visit' : r?.load || r?.spot?.kind;
    const encounter = friends.people.conversation(r);
    if (encounter.offer) {
      const q=person.wrap.position, p=game.p.pos;
      game.p.yaw=Math.atan2(q.x-p.x,q.z-p.z);
      const reply=(label,answer)=>({label:tr(label),choose(){
        if (!friends.people.respond(r,encounter.offer,answer)) return;
        if (answer==='join') guide('walker',r);
        else hint(answer==='walk'?'I’m right here.':'Another day, then.',2200);
      }});
      const options=[reply('Let’s go','join'),reply('Another day','later')];
      if (encounter.canWalk) options.unshift(reply('Walk with me','walk'));
      say([[tr(encounter.who),tr(encounter.line)]],encounter.finish,null,{options});
      S.dlg.speaker=person;
      return;
    }
    const market = farm.state().market;
    const tip = activity === 'stall' && market && tips[wantedCrop(market, C.weather)];
    const greeting = encounter.personal ? encounter.line : lastChat.get(person) !== activity && (events.line() || tip || encounter.line || greetings[activity]);
    const done = () => { encounter.finish(); lastChat.set(person, activity); };
    if (encounter.meeting) {
      talk(person, encounter.who, encounter.line, done);
      return;
    }
    if (!grain && !paid(GRAIN)) {
      talk(person, encounter.who, 'I saved some grain from the market. Scatter it near the chickens and watch them come running!', () => { done(); takeGrain(); }, greeting);
      return;
    }
    const line = grain ? 'Hold out that grain. You can get quite close before they scatter.'
      : water ? 'Look for a sleepy dog in the square. You can put the bowl right by its nose.'
      : !paid(WATER) ? 'The dogs are thirsty. Look for the woman with the water pot near the pump.'
      : !paid(SCALE) ? 'Hear that chopping? The seller behind the house needs a hand with the scales.'
      : 'Even the dogs have had their fill. Come sit with us for a while!';
    talk(person, encounter.who, line, done, greeting);
  }
  function bend(q) {
    S.lock = .8;
    game.p.yaw = Math.atan2(q.x - game.p.pos.x, q.z - game.p.pos.z);
    C.player().play('PickUp', { once: true, fade: .1, ts: 1.5 });
  }
  let scale;
  const close = () => events.close() || friends.close() || (scale?.close() ?? false);
  // At an agreed meeting, talk before opening the shop.
  function meeting(p) {
    for(const c of dancers()) {
      if((c.rtRec?.meet?.waiting || c.rtRec?.offer) && c.rt && c.wrap.visible && c.root.visible &&
         p.distanceToSquared(c.wrap.position)<1.85**2)
        return {label:'TALK',text:friends.people.name(c.rtRec),go:()=>chat(c)};
    }
  }
  function weigh() {
    return { label: 'WEIGH', text: 'Help at the pork stall', go() {
      stallRoute.clear();
      scale ??= weighingGame(S, tr, C, () => paid(SCALE), () => finish(SCALE, 'Three orders packed!'), friends.rupi);
      scale.open();
    } };
  }
  // With the bowl in your hands the thirsty dog comes before a goat or a villager standing beside it.
  const giveFirst = p => { if (water && C.life() && distance(dog()) < 1.85) return action(p); };
  function action(p) {
    if (distance(stall) < 2.4) return weigh();
    const life = C.life();
    if (!life) return;
    if (distance(carrier.wrap.position) < 1.95) return { label: 'TALK', text: 'Talk to the water carrier', go: askCarrier };
    const d = dog();
    if (distance(d) < 1.85) return {
      label: water ? 'GIVE' : 'PET', text: water ? 'Give the dog water' : 'Pet the dog', go() {
        bend(d);
        life.greetDog(d, water);
        if (!water) { hint('The dog leans in for another scratch', 2100); friends.event('pet', life.dogPos.indexOf(d)); return; }
        if (finish(WATER, 'A drink for the dog')) { water = false; waterRoute.clear(); friends.event('water', life.dogPos.indexOf(d)); }
      }
    };
    if (grain) {
      const c = nearestBird();
      if (distance(c.p) < 3.6) return { label: 'FEED', text: 'Scatter grain for the chickens', go() {
        bend(c.p); life.scatter(c);
        if (finish(GRAIN, 'The chickens are pecking')) { grain = false; bird = null; feedRoute.clear(); }
      } };
    }
    let neighbour, best = Infinity;
    for (const c of dancers()) {
      if (!c.rt || !c.rtRec || c.rtRec.st === 'toLine' || !c.wrap.visible || !c.root.visible) continue;
      const d = p.distanceToSquared(c.wrap.position);
      if (d < 1.85 ** 2 && d < best) { neighbour = c; best = d; }
    }
    if (neighbour) return { label: 'TALK', text: friends.people.name(neighbour.rtRec), go: () => chat(neighbour) };
  }
  return { action, giveFirst, weigh, meeting, close, friends, growth, events, rain,
    get carrying() { return water?'water':grain?'grain':null; },
    stop() {
    rain?.stop();events.stop();
    friends.people.stop();
    growth.stop();
    close(); water = grain = false; bird = null;
    C.life()?.clearCare();
  } };
}

// Four reusable weights. Every order has exactly one solution, with no time limit.
function weighingGame(S, tr, C, paid, complete, rupi) {
  const ui = document.createElement('dialog');
  ui.id = 'scalePanel';
  ui.setAttribute('aria-labelledby', 'scaleTitle');
  ui.innerHTML = `<style>
    #scalePanel{width:min(384px,94vw);max-height:94dvh;box-sizing:border-box;overflow:auto;margin:auto;padding:16px;border-radius:20px;border:2px solid #eebb66;
      background:#fff1d0;color:#4a1f0c;font:600 16px/1.35 var(--font-ui);pointer-events:auto;touch-action:pan-y;text-align:center}
    #scalePanel::backdrop{background:rgba(255, 205, 96, .55)}
    #scalePanel header,#scalePanel footer,#scalePanel nav{display:flex;align-items:center;justify-content:space-between;gap:7px}
    #scalePanel h2{margin:0;font:400 23px var(--font-display);text-shadow:none}
    #scalePanel header b{white-space:nowrap}
    #scalePanel svg{display:block;width:100%;height:clamp(94px,27dvh,142px);margin:auto}
    #scalePanel button{flex:1;min-height:46px;padding:6px 2px;border-radius:12px;cursor:pointer;font:700 16px var(--font-ui);color:#2a160e;background:#fff4d9;border:2px solid transparent}
    #scalePanel button[aria-pressed=true]{background:#ffcc68;border-color:white;box-shadow:inset 0 -4px #b37128}
    #scalePanel footer{margin-top:12px}
    #scalePanel footer button:first-child{background:transparent;border:1px solid #f8ddb4;color:#4a1f0c}
    #scalePanel footer button:last-child{background:#ffcc68;flex:1.6}
    #scalePanel button:disabled{opacity:.5;cursor:default}
    #scalePanel #talkRupi{width:100%;margin-top:9px;background:#ffe7b8;color:#4a1f0c}
    #scalePanel output{display:block;color:#a63608;margin:4px 0 10px}
    @media(max-height:420px){#scalePanel{padding:10px 15px}#scalePanel footer{margin-top:8px}}
    @media(prefers-reduced-motion:no-preference){#scalePanel g,#scaleBeam{transition:transform .2s ease-out}}
  </style>
  <header><h2 id="scaleTitle"></h2><b></b></header>
  <svg viewBox="0 0 320 134" aria-hidden="true">
    <path fill="#df974b" d="M152 14h16l6 101h25l9 12h-96l9-12h25z"/>
    <path stroke="#ffda8a" stroke-width="6" stroke-linecap="round" d="M56 30H264" id="scaleBeam"/>
    <circle cx="160" cy="30" r="9" fill="#a65227" stroke="#ffda8a" stroke-width="3"/>
    ${[56,264].map(x => `<g>
      <path d="M${x-46} 88l46-58 46 58" fill="none" stroke="#f8ddb4" stroke-width="2"/>
      <path d="M${x-48} 85h96q-5 24-48 24t-48-24" fill="#edab52" stroke="#ffda8a" stroke-width="2"/>
      <rect x="${x-39}" y="54" width="78" height="31" rx="7" fill="${x===56?'#ae4230':'#314e49'}" stroke="#ffda8a"/>
      <text x="${x}" y="76" text-anchor="middle" font-size="18" fill="#fff4d9"></text>
    </g>`).join('')}
  </svg>
  <output aria-live="polite"></output><nav></nav>
  <footer><button id="scaleClose"></button><button id="scalePack"></button></footer><button id="talkRupi"></button>`;
  document.body.append(ui);
  ghostGuard(ui);
  const el = q => ui.querySelector(q), pack = el('#scalePack');
  const weights = [100, 200, 400, 800];
  let orders, round, total;
  const grams = n => tr(n + ' g');
  const buttons = weights.map(w => {
    const b = document.createElement('button');
    el('nav').append(b);
    b.onclick = () => {
      const add = b.getAttribute('aria-pressed') !== 'true';
      b.setAttribute('aria-pressed', String(add));
      total += add ? w : -w;
      C.sfx.thud(.45);
      draw();
    };
    return b;
  });
  function draw() {
    const target = orders[round], tilt = Math.max(-18, Math.min(18, (total - target) * .05));
    el('#scaleBeam').setAttribute('transform', 'rotate(' + Math.atan(tilt / 104) * 180 / Math.PI + ' 160 30)');
    ui.querySelectorAll('svg g').forEach((g, i) => {
      g.setAttribute('transform', 'translate(0 ' + (i ? tilt : -tilt) + ')');
      g.querySelector('text').textContent = grams(i ? total : target);
    });
    el('output').textContent = grams(target) + ' / ' + grams(total) + ' · ' + tr(total === target ? 'Balanced!' : total > target ? 'Remove weight' : 'Add weight');
    pack.disabled = total !== target;
  }
  function next() {
    total = 0;
    el('#talkRupi').hidden = round !== 0;
    el('header b').textContent = (round + 1) + ' / 3 · ' + (paid() ? tr('Replay') : '+6 ' + tr('coins'));
    buttons.forEach((b, i) => { b.textContent = grams(weights[i]); b.setAttribute('aria-pressed', 'false'); });
    draw();
    buttons[0].focus({ preventScroll: true });
  }
  function open() {
    if (ui.open) return;
    orders = [300, 500, 600, 700, 900, 1000, 1100, 1200, 1300, 1400, 1500];
    for (let i = 0; i < 3; i++) {
      const j = i + Math.floor(Math.random() * (orders.length - i));
      [orders[i], orders[j]] = [orders[j], orders[i]];
    }
    S.mode = 'weigh';
    round = 0;
    el('h2').textContent = tr('Pork stall');
    el('#scaleClose').textContent = tr('Close');
    el('#talkRupi').textContent = tr('Talk to Rupi');
    pack.textContent = tr('Pack order');
    ui.showModal();
    next();
  }
  function close() {
    if (!ui.open) return false;
    ui.close(); S.act = false; S.mode = 'walk'; S.lock = .25;
    return true;
  }
  pack.onclick = () => {
    if (!ui.open || total !== orders[round]) return;
    if (round < 2) { round++; C.sfx.clink(.65); next(); }
    else if (complete()) close();
    else el('output').textContent = tr('Could not save. Try again.');
  };
  el('#scaleClose').onclick = close;
  el('#talkRupi').onclick = () => { if (close()) rupi(); };
  ui.oncancel = e => { e.preventDefault(); close(); };
  addEventListener('keydown', e => {
    if (!ui.open) return;
    e.stopImmediatePropagation();
    if (e.code === 'Escape') { e.preventDefault(); close(); }
  }, true);
  return { open, close };
}
