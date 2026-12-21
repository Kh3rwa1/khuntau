// Each household has two promises. The second voice belongs to someone
// affected by that choice. No story replaces the ordinary favours.
import { dayOf } from './farm.js';

export const stories = {
  gogo: {
    title: "Grandmother’s song",
    other: "mala",
    kin: "Dumni is Gogo’s niece and your cousin.",
    ask: "Your grandmother sang while she threshed rice. Dumni wants a faster ending. What shall we practise today?",
    paths: [
      {
        event: "paddy",
        reply: "I’ll cut paddy to her old beat.",
        task: "Cut ripe paddy in the fields",
        challenge: "I heard your sickle keeping time. Auntie says that beat is enough. Where does my verse go?",
        together: "Sing your verse over the old beat.",
        insist: "Leave her song as she sang it.",
        gift: "Golden sheaf",
        ending: "One swish of the sickle and Dumni came in singing. Your grandmother would have sung along.",
        thanks: "Listen for the swish between strokes. That’s where we used to breathe."
      },
      {
        event: "dance",
        reply: "I’ll try Dumni’s step with the dancers.",
        task: "Join the dancers by the drums",
        challenge: "You picked up my step! But Auntie went quiet. Did we rush past the part she loved?",
        together: "Let her sing first. Then we dance.",
        insist: "We only need the new step.",
        gift: "Dancing drum",
        ending: "I sang the first line alone. Then you and Dumni shook the whole floor! Even the rice jars danced.",
        thanks: "Take the place beside the last dancer. I’ll listen from here."
      }
    ],
    missed: "I waited by the door humming the first line. I had to stop when my voice gave out.",
    hurt: "That song belongs to both of us. I won’t sing it alone.",
    repair: "I cut you off. Will you teach us both parts?",
    plan: "I’ll bring the little drum to Gogo’s tomorrow. You start us off.",
    party: "The first verse",
    invite: "Dumni is here with the little drum. Shall we sing for your grandmother?",
    toast: "Start the song",
    cheer: "One more round, Auntie! This time I know where to come in.",
    memory: "Now when I sing the first line, Dumni always sings the next.",
    remember: "Auntie taught me the verses even my mother forgot. Now we sing them on the way to the pump.",
    distance: "Dumni left her little drum here and went home without a word."
  },
  mala: {
    title: "A shady corner",
    other: "bini",
    kin: "Your cousin Dumni shares a yard with Maino’s family.",
    ask: "Maino and I have only one patch of shade. My dogs nap there and her hens want to scratch. Who goes first today?",
    paths: [
      {
        event: "water",
        reply: "I’ll take water to the dogs.",
        task: "Give a dog water",
        challenge: "The dogs drank well. My hens won’t go near those bowls. Where can they eat without a chase?",
        together: "Give the hens the shade at dawn.",
        insist: "Keep the hens out of the yard.",
        gift: "Paw print",
        ending: "The dogs waited until the last hen left. Then both tried to fit in the same bowl!",
        thanks: "Take the bowl with you. Even the shy one will come out for a drink."
      },
      {
        event: "grain",
        reply: "I’ll scatter grain for the hens.",
        task: "Scatter grain for the chickens",
        challenge: "I counted every hen at your feet. Dumni’s dogs sat in the sun. She won’t tell me, but I saw her face.",
        together: "Save the shade for dogs at noon.",
        insist: "The hens should have it all day.",
        gift: "Little hen",
        ending: "After the hens ate, the dogs rolled in the cool earth. Maino laughed so hard she dropped the grain scoop.",
        thanks: "Pick up a handful of grain at the market. The hens know the sound of that basket."
      }
    ],
    missed: "I carried the pot and the grain myself. My shoulders still ache.",
    hurt: "We share that yard. I can’t agree to shut anyone out.",
    repair: "I was unfair. Can we take turns?",
    plan: "Tomorrow I’ll bring a basket of flowers to Dumni. Come tie the first one to the water pot.",
    party: "Flowers by the pump",
    invite: "Maino brought marigolds. Will you tie the first flower while I hold the pot?",
    toast: "Tie the first flower",
    cheer: "Look! A chick has fallen asleep between those two muddy paws.",
    memory: "We still take turns in the yard. The dogs know the time better than I do.",
    remember: "Dumni keeps fresh water in the shade for the hens now, too.",
    distance: "Maino took the hens back to her side of the yard. She needs some time."
  },
  bini: {
    title: "A third plate",
    other: "rupi",
    kin: "Rupi is Maino’s younger sister. She works at the scales.",
    ask: "My sister Rupi and I eat on opposite sides of the market. I’d like one supper together. Can you help today?",
    paths: [
      {
        event: "scale",
        reply: "I’ll pack three orders for Rupi.",
        task: "Pack three orders at the pork stall",
        challenge: "You freed my evening. But Maino promised I’d cook for everyone without asking me!",
        together: "Let Maino cook. You get the first plate.",
        insist: "Maino promised. You should cook.",
        gift: "Brass scales",
        ending: "I cooked. Rupi sat down first for once, and we finished our rice while it was still hot.",
        thanks: "Rupi’s at the pork stall. Look for the hanging scales behind the house."
      },
      {
        event: "kitchen",
        reply: "I’ll plate pitha in the village kitchen.",
        task: "Serve pitha in the Pitha kitchen",
        challenge: "The pitha looks lovely. Maino wants a feast, but after a day at the scales I’d like one quiet meal.",
        together: "Just the three of us, then.",
        insist: "Everyone should come anyway.",
        gift: "Pitha plate",
        ending: "Three plates, three stools. Rupi told us a joke with her mouth full and nobody understood a word!",
        thanks: "Look for the woven mat at the Pitha kitchen. The plates are on the left."
      }
    ],
    missed: "I saved a place for you. By the time we closed the stalls the rice was cold.",
    hurt: "I’m her sister, but I get a say in my own evening. Let’s talk another day.",
    repair: "I should have asked. What would you like?",
    plan: "I’ll put out a third plate tomorrow at Maino’s stall. Come hungry!",
    party: "Supper for three",
    invite: "Rupi’s here and the food is ready. Shall we sit down together?",
    toast: "Share the meal",
    cheer: "Keep that third plate, Didi. I want another evening like this.",
    memory: "We close together now. There’s a third stool waiting for you.",
    remember: "Didi waits for me before she lifts the lid. I can smell the rice from the scales.",
    distance: "Rupi wants to eat by herself tonight. We can try again tomorrow."
  }
};

const names = { gogo: 'Gogo', mala: 'Dumni', bini: 'Maino', rupi: 'Rupi' };
const stages = ['pledge', 'kept', 'rift', 'invite', 'done'];

// Store only the branch, most recent transition and local date. No timers,
// translated text or pending UI callbacks go in a save.
export function chapter(id, raw, now = Date.now()) {
  const story = stories[id];
  const valid = (raw?.path === 0 || raw?.path === 1) && stages.includes(raw.stage) &&
    Number.isSafeInteger(raw.day) && raw.day > 0;
  const state = valid ? raw : null;
  const path = state && story.paths[state.path];
  // Match the daily ledger's tolerance for small clock rollbacks. A
  // corrupt far-future date must not strand an invitation for years.
  const today = dayOf(state?.day, now);
  const tomorrow = state && (today > state.day || state.day - today > 7);
  let phase = 'start', who = id, action = id, note = 'Ask about this story';
  if (state) {
    switch (state.stage) {
      case 'pledge':
        phase = tomorrow ? 'overdue' : 'task';
        action = path.event;
        note = tomorrow ? 'Still waiting for you' : 'Your promise for today';
        break;
      case 'kept':
        phase = tomorrow ? 'listen' : 'wait';
        who = action = story.other;
        note = tomorrow ? 'Hear the other side' : 'Promise kept · talk tomorrow';
        break;
      case 'rift':
        phase = tomorrow ? 'repair' : 'hurt';
        who = action = story.other;
        note = tomorrow ? 'Make amends' : 'Give it a day';
        break;
      case 'invite':
        phase = tomorrow ? 'party' : 'eve';
        note = tomorrow ? story.party : 'Celebration tomorrow';
        break;
      case 'done':
        phase = 'done';
        note = state.repaired ? 'Made peace' : 'Celebrated together';
    }
  }
  return { story, state, path, phase, who, action, note };
}

// A late promise can always be honoured. The listener needs an extra day
// before making peace, as they do when the player dismisses their concerns.
export function advance(id, raw, event, now = Date.now()) {
  const { state, path, phase } = chapter(id, raw, now);
  const day = dayOf(state?.day, now);
  if (phase === 'start' && (event === 0 || event === 1)) return { stage: 'pledge', path: event, day };
  if (phase === 'task' && event === path.event) return { ...state, stage: 'kept', day };
  if (phase === 'overdue' && event === path.event) return { ...state, stage: 'rift', late: true, day };
  if (phase === 'listen' && event === 'insist') return { ...state, stage: 'rift', day };
  if (phase === 'listen' && event === 'together') return { ...state, stage: 'invite', day };
  if (phase === 'repair' && event === 'apology') return { ...state, stage: 'invite', repaired: true, day };
  if (phase === 'party' && event === 'celebrate') return { ...state, stage: 'done', day };
}

export function familyStories(C, S, { tr, say, hint, pop, guide, room }) {
  const ids = Object.keys(stories);
  const read = (id, now) => chapter(id, C.meta.family?.[id], now);
  const person = id => tr(names[id]);
  const wall = new Map();
  function hang(id) {
    const { path, phase } = read(id);
    if (!room || phase !== 'done' || wall.has(id)) return;
    const T = C.THREE;
    const map = C.canvasTex(128, 128, ctx => stitch(ctx, path.event));
    const tile = new T.Mesh(new T.PlaneGeometry(.46, .46), C.Mat({ map, roughness: 1 }));
    tile.name = 'family-' + id;
    tile.position.set(-2.12 + (ids.indexOf(id) - 1) * .5, .84, -2.72);
    C.kit.shade(tile.material, { room: true });
    room.add(tile);
    wall.set(id, tile);
  }
  ids.forEach(hang);

  function save(id, event, now) {
    const before = C.meta.family;
    const next = advance(id, before?.[id], event, now);
    if (!next) return false;
    C.meta.family = { ...before, [id]: next };
    if (!C.saveMeta()) {
      C.meta.family = before;
      hint('Could not save. Try again.', 3000);
      return false;
    }
    C.backupProgress();
    return true;
  }

  function deed(event, now = Date.now()) {
    for (const id of ids) {
      const { phase, path, story } = read(id, now);
      if (!['task', 'overdue'].includes(phase) || path.event !== event) continue;
      if (save(id, event, now)) hint(tr(story.title) + ' · ' + tr(read(id, now).note), 4300);
    }
  }

  function celebrate(id, path, story) {
    hang(id);
    C.play('bells', { vol: .55 });
    C.crowdCheer(.45);
    if (!C.reduceMotion) {
      const p = C.game.p.pos.clone();
      p.y += 1.25;
      for (let i = 0; i < 22; i++) C.emit(C.sparkPool, p, {
        life: 1.45, grav: 4, size: .13, grow: -.05,
        color: [0xffb532, 0xf65e40, 0xffefaa][i % 3],
        vel: new C.THREE.Vector3(C.rand(-1.6, 1.6), C.rand(1, 3), C.rand(-1.6, 1.6))
      });
    }
    say([[person(id), tr(path.ending)], [person(story.other), tr(story.cheer)]],
      () => pop(tr(path.gift), tr('Hung by your bed')), null, { keepsake: {
        title: tr(story.party), name: tr(path.gift), draw: ctx => stitch(ctx, path.event)
      } });
  }

  const late = 'I waited for you. I’m glad you came through, but I need a little time.';
  const apology = 'I kept you waiting. I’m sorry.';
  function scene(id, speaker) {
    const { phase, story, state, path, who } = read(id);
    const options = [];
    let question;
    function option(label, event) {
      options.push({ label: tr(label), choose() {
        if (!save(id, event, Date.now())) return;
        if (event === 'celebrate') return celebrate(id, path, story);
        if (phase === 'start') {
          const picked = story.paths[event];
          guide(picked.event, { promised: true });
          say([[person(id), tr(picked.thanks)]], () => hint(tr(picked.task), 4200));
          if (speaker) S.dlg.speaker = speaker;
          return;
        }
        say([[person(who), tr(event === 'insist' ? story.hurt : story.plan)]]);
        if (speaker) S.dlg.speaker = speaker;
      } });
    }
    if (phase === 'start') {
      question = story.ask;
      story.paths.forEach((p, i) => option(p.reply, i));
    } else if (phase === 'listen') {
      question = path.challenge;
      option(path.together, 'together');
      option(path.insist, 'insist');
    } else if (phase === 'repair') {
      question = state.late ? 'I know you finished the work. Can I count on you next time?' : story.hurt;
      option(state.late ? apology : story.repair, 'apology');
    } else if (phase === 'party') {
      question = story.invite;
      option(story.toast, 'celebrate');
    } else return;
    say([[person(who), tr(question)]], null, null, { options });
    if (speaker) S.dlg.speaker = speaker;
  }

  // A normal tap still finishes an everyday visit and collects its favour.
  // A named button on the last line opens a separate, optional conversation.
  function topics(who, speaker, now = Date.now()) {
    const options = [], lines = [];
    for (const id of ids) {
      const { story, phase, state, who: next } = read(id, now);
      if (who !== id && who !== story.other) continue;
      if (who === next && ['start', 'listen', 'repair', 'party'].includes(phase)) {
        options.push({ label: tr(phase === 'party' ? story.party : story.title), choose: () => scene(id, speaker) });
      }
      if (who === id && phase === 'overdue') lines.push(story.missed);
      if (who === story.other && phase === 'hurt') lines.push(state.late ? late : story.hurt);
      if (who === id && phase === 'done') lines.push(story.memory);
      if (who === story.other && phase === 'done') lines.push(story.remember);
      if (who === id && phase === 'hurt') lines.push(story.distance);
    }
    return { options, lines };
  }

  function rupi() {
    const { options, lines } = topics('rupi');
    if (!lines.length) lines.push('I’m Rupi. My sister Maino sells the rice. I weigh the orders here.');
    say(lines.map(text => [person('rupi'), tr(text)]), null, null, { options });
  }

  function journal(main, add, way) {
    for (const id of ids) {
      const { story, path, phase, note, who, action, state } = read(id);
      const row = add(main, 'section', '');
      row.dataset.family = id;
      const badge = add(row, 'canvas', '');
      badge.width = badge.height = 128;
      badge.setAttribute('aria-hidden', 'true');
      stitch(badge.getContext('2d'), path?.event || story.paths[0].event);
      add(row, 'h3', tr(story.title));
      add(row, 'small', tr(story.kin));
      if (path) add(row, 'p', '“' + tr(path.reply) + '”');
      if (phase === 'done') {
        add(row, 'p', tr(path.ending));
        add(row, 'strong', '✓ ' + tr(note) + ' · ' + tr(path.gift));
        add(row, 'small', tr('Hung by your bed'));
        continue;
      }
      if (phase === 'hurt') add(row, 'p', tr(state.late ? late : story.hurt));
      if (phase === 'overdue') add(row, 'p', tr(story.missed));
      const task = phase === 'task' || phase === 'overdue';
      add(row, 'strong', tr(note) + ' · ' + person(who));
      if (task) add(row, 'p', tr(path.task));
      if (['wait', 'hurt', 'eve'].includes(phase)) continue;
      const label = task ? tr('Show task') : tr('Visit') + ' · ' + person(who);
      way(add(add(row, 'footer', ''), 'button', label), action, {});
    }
  }
  function needsWater() {
    const { state, path } = read('mala');
    return state?.stage === 'pledge' && path.event === 'water';
  }
  return { topics, deed, rupi, journal, needsWater };
}

// The patch shown in the book is the very same pattern hung below the window.
function stitch(c, event) {
  const cream = '#fff1c2', gold = '#ffb933';
  const cloth = { paddy: '#8d3424', dance: '#6b3152', water: '#175968', grain: '#22523e', scale: '#293e6c', kitchen: '#963b31' };
  c.fillStyle = cloth[event]; c.fillRect(0, 0, 128, 128);
  c.lineCap = c.lineJoin = 'round';
  function line(col, w, ...p) {
    c.strokeStyle = col; c.lineWidth = w; c.beginPath();
    for (let i = 0; i < p.length; i += 2) c.lineTo(p[i], p[i+1]);
    c.stroke();
  }
  function oval(col, x, y, a, b = a, r = 0) {
    c.fillStyle = col; c.beginPath(); c.ellipse(x,y,a,b,r,0,2*Math.PI); c.fill();
  }
  for (let i = 0; i < 4; i++) {
    line(gold, 3, 6,6, 122,6);
    for (let x = 12; x < 120; x += 13) line(cream, 3, x,12, x+4,16, x+8,12);
    c.translate(128,0); c.rotate(Math.PI/2);
  }
  if (event === 'paddy') {
    for (const sign of [-1,0,1]) {
      c.save(); c.translate(64,92); c.rotate(sign*.44);
      line(cream, 3, 0,7, 0,-58);
      for (let i = 0; i < 3; i++) for (const side of [-1,1]) oval(gold,side*5,-33-10*i,3,7,-side*.7);
      c.restore();
    }
    line(gold,5,52,83,76,83);
  } else if (event === 'dance') {
    line(gold,7,35,45,39,86,89,86,93,45);
    for (let x=39; x<85; x+=16) line(cream,3,x,50,x+8,81,x+16,50);
    oval(gold,64,44,33,12); oval(cream,64,44,26,8); oval(cloth[event],64,44,10,4);
  } else if (event === 'water') {
    oval(gold,64,77,23,19);
    for (let i=0; i<4; i++) oval(cream,34+i*20,Math.abs(i-1.5)*15+33,7,11,(i-1.5)*.28);
    oval(cloth[event],57,83,8); oval(cloth[event],71,83,8);
  } else if (event === 'grain') {
    oval(gold,62,73,27,22); oval(cream,76,54,14,17);
    line('#f46d39',6,70,37,73,33,78,37,83,34,83,40);
    line(gold,5,89,53,95,55,89,57); oval(cloth[event],80,51,3);
    line(cream,7,45,69,29,56,37,77); oval(cloth[event],59,73,14,8,-.35);
  } else if (event === 'scale') {
    line(gold,5,51,96,77,96,64,92,64,34); oval(gold,64,32,6);
    line(cream,4,34,47,94,47);
    for (const x of [39,89]) {
      line(cream,3,x-14,75,x,47,x+14,75);
      oval(gold,x,76,16,7);
    }
  } else {
    oval(gold,64,71,39,23); oval(cloth[event],64,71,32,17);
    for (const x of [48,64,80]) {
      oval(cream,x,x===64?62:72,12,9);
      line(gold,3,x-2,47,x+1,41,x-1,35);
    }
  }
}
