// A visit starts a favour. Doing it and coming back are separate, permanent
// steps, independent of the festival calendar and the daily coin payments.
import { villagePeople } from './people.js';
import { daily, ghostGuard } from './farm.js';
import { familyStories } from './family.js';

const neighbours = {
  gogo: {
    name: 'Gogo', place: 'At home',
    hello: 'Come sit by me. Can you smell the rice toasting?',
    welcome: 'There you are! I kept your place by the fire.',
    quests: [
      { event: 'paddy', remind: 'The golden stalks past the houses are ready for your sickle.',
        task: 'Cut ripe paddy in the fields',
        ask: 'Your grandmother used to smell the first rice before she ground it. Will you cut some golden paddy and come tell me how it smells?',
        thanks: 'Sweet as the first rain, isn’t it? Your grandmother said just the same.',
        memory: 'We remembered the smell of the first rice.' },
      { event: 'dance', remind: 'Listen for the drums. Step into the line and dance with them!',
        task: 'Join the dancers by the drums',
        ask: 'She taught me a step before I was tall enough to see over the drum. Join the dancers for me, then come home.',
        thanks: 'I knew that step was yours. I could hear you keeping time all the way from here!',
        memory: 'You danced your grandmother’s step.' }
    ],
    visits: ['You still tap that step with your heel when you sit down. Just like her.',
      'Listen to the pestle. Two quick beats, one slow. That’s how we learnt the dance.']
  },
  mala: {
    name: 'Dumni', place: 'Water carrier',
    hello: 'Johar! I’m Dumni. Two little noses follow my water pot around the square.',
    welcome: 'I know those footsteps. So do the dogs!',
    quests: [
      { event: 'water', remind: 'Still got the water? Either dog will be glad of it.',
        task: 'Give a dog water',
        ask: 'Will you take a bowl to one of the dogs? Come back and tell me which one drank.',
        thanks: 'Every drop gone? That one always gets to the bowl first.',
        memory: 'You shared Dumni’s water with a thirsty dog.' },
      { event: 'pet', remind: 'Try a scratch behind the ears. The shy one is by the other side of the square.',
        task: 'Pet the other dog',
        ask: 'The other one hangs back. Could you give that one a scratch and tell me if the tail wags?',
        thanks: 'A wag! It took me a whole season to earn one. You’ve made a friend.',
        memory: 'The shy dog wagged its tail for you.' }
    ],
    visits: ['Both dogs waited for you at the pump this morning. Even the shy one!',
      'Remember that first little wag? Now I have to hold my pot with both hands when they see you.']
  },
  bini: {
    name: 'Maino', place: 'Produce market',
    hello: 'I’m Maino. See the holes in my grain sack? Little beaks!',
    welcome: 'I was hoping you’d stop by my stall again.',
    quests: [
      { event: 'grain', remind: 'Here’s a handful of grain. Scatter it where the chickens can see you.',
        task: 'Scatter grain for the chickens',
        ask: 'Can you lead the chickens away from my sacks? Scatter some grain in the yard, then come back to my stall.',
        thanks: 'A whole morning without a single beak in the rice. Now I can finish my work!',
        memory: 'You drew the chickens away from Maino’s sacks.' },
      { event: 'scale', remind: 'Look for the hanging scales behind the house. My sister needs three orders packed.',
        task: 'Pack three orders at the pork stall',
        ask: 'My sister is alone at the pork stall. Will you weigh three orders for her and let me know when you’re done?',
        thanks: 'She made it home in time to eat with me. We haven’t sat down together in days.',
        memory: 'You gave the sisters time to share a meal.' }
    ],
    visits: ['We set out a third plate today. There’s always room for you at our table.',
      'My sister says nobody balances those scales as quickly as you. I think she misses you.']
  }
};

function bond(raw) {
  const hearts = Number.isInteger(raw?.hearts) && raw.hearts > 0 ? Math.min(5, raw.hearts) : 0;
  const done = hearts && [1, 2].includes(raw?.done) ? raw.done : 0;
  return { hearts, done, ready: !!hearts && done < 2 && raw?.ready === true,
    dog: raw?.dog === 1 ? 1 : 0, day: raw?.day };
}
const rank = n => n >= 5 ? 'Close friend' : n >= 3 ? 'Friend' : n ? 'Familiar' : 'Say hello';
const meter = n => '♥'.repeat(n) + '♡'.repeat(5 - n);

// Some phone fonts have no heart glyphs.
function showHearts(heading,n) {
  const svg=document.createElementNS('http://www.w3.org/2000/svg','svg');
  svg.setAttribute('viewBox','0 0 110 21');
  svg.setAttribute('width','100');
  svg.setAttribute('height','21');
  svg.setAttribute('role','img');
  svg.setAttribute('aria-label',n+'/5');
  for(let i=0;i<5;i++) {
    const heart=document.createElementNS(svg.namespaceURI,'path');
    heart.setAttribute('transform','translate('+(i*22)+' 0)');
    heart.setAttribute('d','M10 18 C8 16 1 11 1 6.8 A4.9 4.9 0 0 1 10 4 A4.9 4.9 0 0 1 19 6.8 C19 11 12 16 10 18Z');
    heart.setAttribute('fill',i<n?'#bc3c24':'none');
    heart.setAttribute('stroke','#a43925');
    heart.setAttribute('stroke-width','1.6');
    svg.append(heart);
  }
  heading.append(svg);
}

export function villageFriends(C, S, { suppers, tr, say, hint, pop, guide, growth, events, rain, room, dancers = () => [] }) {
  const family = familyStories(C, S, { tr, say, hint, pop, guide, room });
  const read = id => bond(C.meta.bonds?.[id]);
  function write(id, next) {
    const before = C.meta.bonds;
    C.meta.bonds = { ...before, [id]: next };
    if (!C.saveMeta()) {
      C.meta.bonds = before;
      hint('Could not save. Try again.', 3000);
      return false;
    }
    C.backupProgress();
    return true;
  }

  function visit(id, speaker, after, now = Date.now()) {
    const npc = neighbours[id], b = read(id);
    const today = daily({ d: b.day, n: b.hearts ? 1 : 0 }, now);
    const lines = [];
    if (!b.hearts) lines.push(npc.hello);
    else if (!today.n && b.done < 2) lines.push(npc.welcome);
    if (b.ready) lines.push(npc.quests[b.done].thanks);
    const done = b.done + Number(b.ready);
    const quest = npc.quests[done];
    if (quest) lines.push(!b.hearts || b.ready ? quest.ask : quest.remind);
    else if (!b.ready) lines.push(npc.visits[today.n]);
    if (id === 'mala' && !quest) lines.push('I saw that wet nose! Here, take a little more water.');
    if (!today.n && b.done === 2 && growth?.places().find(p => p.id === id).level === 3) {
      lines.push({
        gogo: 'Did you see the flowers over our door? I saved seed from the brightest ones.',
        mala: 'They used to hide from the sun. Now they lie under their roofs and wag when you pass!',
        bini: 'Your harvest helped us put up that canopy. Take a maize seed from my basket each day.'
      }[id]);
    }
    const topics = family.topics(id, speaker, now);
    const news = events?.line(id);
    if (news) lines.push(news);
    lines.push(...topics.lines);
    const hearts = Math.min(5, b.hearts + (today.n ? 0 : 1) + (b.ready ? 2 : 0));
    say(lines.map(line => [tr(npc.name), tr(line)]), () => {
      if (!today.n || b.ready || today.d !== b.day) {
        if (!write(id, { ...b, hearts, day: today.d, done, ready: false })) return false;
        if (b.ready) growth?.refresh();
        if (hearts > b.hearts || b.ready) pop(meter(hearts), tr(npc.name) + ' · ' + tr(rank(hearts)));
        if (!b.hearts) hint(tr('Things to do') + ' → ' + tr('Neighbours'), 3200);
      }
      after?.(quest?.event);
    }, null, { options: topics.options });
    if (speaker) S.dlg.speaker = speaker;
  }

  function event(action, dog = 0) {
    family.deed(action);
    events?.deed(action);
    if (!S.inside) people.witness(action);
    for (const [id, npc] of Object.entries(neighbours)) {
      const b = read(id);
      if (!b.hearts || b.ready || npc.quests[b.done]?.event !== action) continue;
      if (action === 'pet' && dog === b.dog) {
        hint('Try the other dog', 2200);
        return;
      }
      if (action === 'water') b.dog = dog;
      b.ready = true;
      if (write(id, b)) hint(tr('Go back and talk') + ' · ' + tr(npc.name), 3500);
    }
  }

  // The same villagers step out of the dance line on each visit. Remember
  // their last conversation by the line slot, even when their route changes.
  const recollections = {
    visit: 'Remember when you came by while we were having tea?',
    rice: 'Maino sold the last of that rice before I even got home.',
    water: 'I made it home without spilling a drop!',
    door: 'The neighbour I was waiting for came by at last.',
    talk: 'We never did settle who plays the drums best!',
    field: 'Did you cut any of that paddy we saw?',
    pump: 'Back for another soaking at the pump?',
    stall: 'Remember those pumpkin seeds? Still looking for a plot!',
    eave: 'Remember when we sheltered under the eaves together?',
    sit: 'I saved you a seat by the ring.',
    watch: 'Have you tried that trick with the bull’s feet yet?'
  };
  const people = villagePeople(C, { suppers, dancers, write, tr, hint, pop, rank, meter, recollections });

  let ui;
  function close() {
    if (!ui?.open) return false;
    ui.close();
    return true;
  }
  function open(tab = 'friends') {
    const village = tab === 'village', stories = tab === 'family';
    if (!ui) {
      ui = document.createElement('dialog');
      ui.id = 'friendBook';
      ui.setAttribute('aria-labelledby', 'friendTitle');
      ui.innerHTML = `<style>
        #friendBook{margin:auto;width:min(405px,94vw);max-height:92dvh;box-sizing:border-box;overflow:auto;overscroll-behavior:contain;touch-action:pan-y;pointer-events:auto;
          border:2px solid #eab663;border-radius:21px;background:#fff1d0;color:#4a1f0c;padding:0 14px 14px;font:600 15px/1.35 var(--font-ui)}
        #friendBook::backdrop{background:rgba(255, 205, 96, .55)}
        #friendBook header,#friendBook h3,#friendBook footer{display:flex;gap:8px;align-items:center;justify-content:space-between}
        #friendBook header{position:sticky;top:0;background:#fff1d0;padding:10px 0}
        #friendBook h2,#friendBook h3{margin:0;text-shadow:none;font:400 23px var(--font-display)}
        #friendBook section{margin-top:10px;background:#fff1d0;color:#4a1f0c;padding:11px 13px;border-radius:15px}
        #friendBook h3 span{color:#a63608;font:700 20px sans-serif;letter-spacing:2px}
        #friendBook small{font-size:14px;color:#4a1f0c}
        #friendBook p{margin:5px 0}
        #friendBook button{min-height:42px;padding:7px 14px;border:0;border-radius:12px;cursor:pointer;font:700 15px var(--font-ui);color:#2a160e;background:#ffd179}
        #friendBook footer{margin-top:8px;flex-wrap:wrap}
        #friendBook footer button{flex:auto}
        #friendBook footer button:last-child{background:#ffe7b8;color:#4a1f0c}
        #friendBook nav{display:grid;grid-template-columns:1fr 1fr;background:#fff8e4;border-radius:13px;padding:3px;gap:3px}
        #friendBook nav button{font-size:14px;min-width:0;min-height:46px;overflow-wrap:anywhere;line-height:1.15;flex:1;background:transparent;color:#4a1f0c;padding:6px 4px}
        #friendBook nav button[aria-pressed=true]{background:#ffd179;color:#2a160e}
        #friendBook section[data-family] h3{font:800 19px/1.2 var(--font-ui);margin-bottom:5px}
        #friendBook section[data-family] canvas{width:54px;height:54px;float:right;border-radius:10px;margin:0 0 6px 9px;transform:rotate(3deg)}
        #friendBook section[data-family] strong{color:#a63608;display:block;margin-top:6px;clear:both}
        #friendBook section[data-family] small{display:block}
        #friendBook section[data-site] h3{font:800 18px var(--font-ui)}
        #friendBook section[data-site] h3 span{font:800 15px var(--font-ui);letter-spacing:0;white-space:nowrap}
        #friendBook section[data-site] p{color:#156052;font-weight:800}
        #friendBook section[data-site] small{display:block;margin:5px 0}
        #friendBook .task{display:flex;align-items:center;gap:6px;border-top:1px solid #6e533426;min-height:42px}
        #friendBook .task button{display:flex;width:100%;justify-content:space-between;align-items:center;text-align:left;background:none;color:#8c361f;padding:6px 0}
        #friendBook .task button::after{content:'→';font-size:19px;margin-left:6px}
      </style><header><h2 id="friendTitle"></h2><button></button></header><nav><button id="showFriends"></button><button id="showVillage"></button><button id="showPeople"></button><button id="showFamily"></button></nav><p></p><main></main>`;
      document.body.append(ui);
      ghostGuard(ui);
      ui.querySelector('button').onclick = close;
      ui.querySelector('#showFriends').onclick = () => open();
      ui.querySelector('#showVillage').onclick = () => open('village');
      ui.querySelector('#showFamily').onclick = () => open('family');
      ui.querySelector('#showPeople').onclick = () => open('people');
      addEventListener('keydown', e => {
        if (!ui.open) return;
        e.stopImmediatePropagation();
        if (e.code === 'Escape') { e.preventDefault(); close(); }
      }, true);
    }
    const total = growth.total();
    const around = tab === 'people';
    ui.querySelector('h2').textContent = tr(stories ? 'Family stories' : around ? 'Around the village' : village ? 'Our village' : 'Neighbours');
    const tabs = ui.querySelectorAll('nav button');
    tabs[0].textContent = tr('Neighbours');
    tabs[1].textContent = tr('Our village') + ' · ' + total + '/9';
    tabs[0].setAttribute('aria-pressed', tab === 'friends');
    tabs[1].setAttribute('aria-pressed', village === true);
    tabs[2].textContent = tr('Around the village');
    tabs[2].setAttribute('aria-pressed', around);
    tabs[3].textContent = tr('Family stories');
    tabs[3].setAttribute('aria-pressed', stories);
    ui.querySelector('button').textContent = tr('Back');
    ui.querySelector('p').textContent = tr('Visit each day for a heart. Help someone and return for two more.');
    const main = ui.querySelector('main');
    main.replaceChildren();
    function add(parent, tag, text) {
      const el = document.createElement(tag);
      el.textContent = text;
      parent.append(el);
      return el;
    }
    function way(button, action, b) {
      button.onclick = () => { close(); guide(action, b); C.closePause(); };
    }
    if (around) {
      ui.querySelector('p').textContent = tr('Talk for a heart each day. Arrange a meeting and talk there for one more.');
      people.cards(main,add,way,showHearts,()=>open('people'));
    } else if (stories) {
      ui.querySelector('p').textContent = tr('Choose the story title while talking. Keep your promise today and visit the next person tomorrow.');
      if (!C.shared?.()) rain?.journal(main,add,way);
      family.journal(main, add, way);
    } else if (village) {
      ui.querySelector('p').textContent = tr(total === 9 ? 'Every house now has a garland' :
        'Tap a task for directions. Finish all nine to hang flowers at every door.');
      for (const p of growth.places()) {
        const b = read(p.id);
        const favour = b.hearts && !b.ready ? neighbours[p.id].quests[b.done]?.event : null;
        const row = add(main, 'section', '');
        row.dataset.site = p.id;
        add(add(row, 'h3', tr(p.title)), 'span', p.level + ' / 3');
        if (p.level) add(row, 'p', tr(p.stages[p.level - 1]));
        if (p.level < 3) add(row, 'small', tr('Next change') + ' · ' + tr(p.stages[p.level]));
        for (const [done, title, action] of p.tasks) {
          const line = add(row, 'div', done ? '✓  ' + tr(title) : '');
          line.className = 'task';
          if (!done) way(add(line, 'button', tr(title)), action === 'favour' ? favour || p.id : action, b);
        }
        if (p.level) way(add(add(row, 'footer', ''), 'button', tr('Visit')), p.visit, b);
      }
    } else for (const [id, npc] of Object.entries(neighbours)) {
      const b = read(id), quest = b.hearts && npc.quests[b.done];
      const row = add(main, 'section', '');
      row.dataset.person = id;
      showHearts(add(row,'h3',tr(npc.name)),b.hearts);
      add(row, 'small', tr(npc.place) + ' · ' + tr(rank(b.hearts)));
      for (const q of npc.quests.slice(0, b.done)) add(row, 'p', '✓ ' + tr(q.memory));
      if (quest) add(row, 'p', b.ready ? '✓ ' + tr(quest.memory) : tr(quest.task));
      const foot = add(row, 'footer', '');
      function link(label, action) {
        way(add(foot, 'button', tr(label)), action, b);
      }
      link(b.ready ? 'Go back and talk' : 'Visit', id);
      if (quest && !b.ready) link('Show task', quest.event);
    }
    if (!ui.open) ui.showModal();
    ui.scrollTop = 0;
  }
  function labels() {
    events?.labels();
    const button = C.$('neighbourBook');
    button.hidden = false;
    button.textContent = tr('Neighbours');
    button.title = tr('Our village') + ' · ' + growth.total() + '/9';
    button.onclick = () => open();
  }
  return { visit, event, remember:people.remember, people, labels, close, needsWater: family.needsWater, rupi: family.rupi };
}
