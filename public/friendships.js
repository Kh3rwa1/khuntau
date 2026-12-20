// A visit starts a favour. Doing it and coming back are separate, permanent
// steps, independent of the festival calendar and the daily coin payments.
import { daily, ghostGuard } from './farm.js';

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
    name: 'Mala', place: 'Water carrier',
    hello: 'Johar! I’m Mala. Two little noses follow my water pot around the square.',
    welcome: 'I know those footsteps. So do the dogs!',
    quests: [
      { event: 'water', remind: 'Still got the water? Either dog will be glad of it.',
        task: 'Give a dog water',
        ask: 'Will you take a bowl to one of the dogs? Come back and tell me which one drank.',
        thanks: 'Every drop gone? That one always gets to the bowl first.',
        memory: 'You shared Mala’s water with a thirsty dog.' },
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
    name: 'Bini', place: 'Produce market',
    hello: 'I’m Bini. See the holes in my grain sack? Little beaks!',
    welcome: 'I was hoping you’d stop by my stall again.',
    quests: [
      { event: 'grain', remind: 'Here’s a handful of grain. Scatter it where the chickens can see you.',
        task: 'Scatter grain for the chickens',
        ask: 'Can you lead the chickens away from my sacks? Scatter some grain in the yard, then come back to my stall.',
        thanks: 'A whole morning without a single beak in the rice. Now I can finish my work!',
        memory: 'You drew the chickens away from Bini’s sacks.' },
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

export function villageFriends(C, S, { tr, say, hint, pop, guide }) {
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
    const hearts = Math.min(5, b.hearts + (today.n ? 0 : 1) + (b.ready ? 2 : 0));
    say(lines.map(line => [tr(npc.name), tr(line)]), () => {
      if (!today.n || b.ready || today.d !== b.day) {
        if (!write(id, { ...b, hearts, day: today.d, done, ready: false })) return;
        if (hearts > b.hearts || b.ready) pop(meter(hearts), tr(npc.name) + ' · ' + tr(rank(hearts)));
        if (!b.hearts) hint(tr('Things to do') + ' → ' + tr('Neighbours'), 3200);
      }
      after?.(quest?.event);
    });
    if (speaker) S.dlg.speaker = speaker;
  }

  function event(action, dog = 0) {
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
    field: 'Did you cut any of that paddy we saw?',
    pump: 'Back for another soaking at the pump?',
    stall: 'Remember those pumpkin seeds? Still looking for a plot!',
    eave: 'Remember when we sheltered under the eaves together?',
    sit: 'I saved you a seat by the ring.',
    watch: 'Have you tried that trick with the bull’s feet yet?'
  };
  function remember(i, activity) {
    if (!Number.isInteger(i) || i < 0) return;
    const key = 'walker' + i;
    const last = C.meta.bonds?.[key];
    if (activity && last !== activity && Object.hasOwn(recollections, activity)) write(key, activity);
    return Object.hasOwn(recollections, last) ? recollections[last] : null;
  }

  let ui;
  function close() {
    if (!ui?.open) return false;
    ui.close();
    return true;
  }
  function open() {
    if (!ui) {
      ui = document.createElement('dialog');
      ui.id = 'friendBook';
      ui.setAttribute('aria-labelledby', 'friendTitle');
      ui.innerHTML = `<style>
        #friendBook{margin:auto;width:min(405px,94vw);max-height:92dvh;box-sizing:border-box;overflow:auto;overscroll-behavior:contain;touch-action:pan-y;pointer-events:auto;
          border:2px solid #eab663;border-radius:21px;background:#173c33;color:#fff2d5;padding:0 14px 14px;font:600 15px/1.35 var(--font-ui)}
        #friendBook::backdrop{background:#0b1815ba}
        #friendBook header,#friendBook h3,#friendBook footer{display:flex;gap:8px;align-items:center;justify-content:space-between}
        #friendBook header{position:sticky;top:0;background:#173c33;padding:10px 0}
        #friendBook h2,#friendBook h3{margin:0;text-shadow:none;font:400 23px var(--font-display)}
        #friendBook section{margin-top:10px;background:#fff2d5;color:#263d30;padding:11px 13px;border-radius:15px}
        #friendBook h3 span{color:#a43925;font:700 20px sans-serif;letter-spacing:2px}
        #friendBook small{font-size:14px;color:#715132}
        #friendBook p{margin:5px 0}
        #friendBook button{min-height:42px;padding:7px 14px;border:0;border-radius:12px;cursor:pointer;font:700 15px var(--font-ui);color:#173c33;background:#ffd179}
        #friendBook footer{margin-top:8px;flex-wrap:wrap}
        #friendBook footer button{flex:auto}
        #friendBook footer button:last-child{background:#24614e;color:white}
      </style><header><h2 id="friendTitle"></h2><button></button></header><p></p><main></main>`;
      document.body.append(ui);
      ghostGuard(ui);
      ui.querySelector('button').onclick = close;
      addEventListener('keydown', e => {
        if (!ui.open) return;
        e.stopImmediatePropagation();
        if (e.code === 'Escape') { e.preventDefault(); close(); }
      }, true);
    }
    ui.querySelector('h2').textContent = tr('Neighbours');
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
    for (const [id, npc] of Object.entries(neighbours)) {
      const b = read(id), quest = b.hearts && npc.quests[b.done];
      const row = add(main, 'section', '');
      row.dataset.person = id;
      const hearts = add(add(row, 'h3', tr(npc.name)), 'span', meter(b.hearts));
      hearts.setAttribute('aria-label', b.hearts + '/5');
      add(row, 'small', tr(npc.place) + ' · ' + tr(rank(b.hearts)));
      for (const q of npc.quests.slice(0, b.done)) add(row, 'p', '✓ ' + tr(q.memory));
      if (quest) add(row, 'p', b.ready ? '✓ ' + tr(quest.memory) : tr(quest.task));
      const foot = add(row, 'footer', '');
      function link(label, action) {
        const button = add(foot, 'button', tr(label));
        button.onclick = () => { close(); guide(action, b); C.closePause(); };
      }
      link(b.ready ? 'Go back and talk' : 'Visit', id);
      if (quest && !b.ready) link('Show task', quest.event);
    }
    ui.showModal();
    ui.scrollTop = 0;
  }
  function labels() {
    const button = C.$('neighbourBook');
    button.hidden = false;
    button.textContent = tr('Neighbours');
    button.title = tr('Friendships and favours');
    button.onclick = open;
  }
  return { visit, event, remember, labels, close };
}
