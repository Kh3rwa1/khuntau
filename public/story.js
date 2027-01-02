// Fetch travel, festival games, decorating, errands and livestock after the village is ready.
// The home village remains playable while those features load.
const LATER = { p: null, m: null, on: [], tries: 0 };
function later() { // one request group; if it fails, once more under another address the next time somebody needs them (a failed import() is remembered)
  if (LATER.p || LATER.tries >= 2) return LATER.p;
  const q = LATER.tries++ ? '?again' : '', get = f => import('./' + f + q);
  const optional = file => get(file).catch(e => { console.error(e); return null; });
  return LATER.p = Promise.all([get('routes.js'), optional('gatherings.js'), get('house.js'),
    optional('errands.js'), optional('livestock.js'), optional('visits.js'), optional('seasons.js'), optional('wild.js')])
    .then(m => { LATER.m = m; for (const f of LATER.on.splice(0)) f(m); return m; }, e => { console.error(e); if (LATER.tries < 2) LATER.p = null; });
}
import { creatures } from './creatures.js';
import { WORDS, SPEECH } from './voices.js';
import { follow, ease, lens, conversationShot } from './director.js';
import { outdoors } from './outdoors.js';
import { villageMotion } from './motion.js';
import { villageFarm } from './farm.js';
import { rides } from './rides.js';
import { finishHome } from './interior.js';
import { courtyard, kickabout } from './courtyard.js';
// Khuntau · Sohrai Day: a small village story wrapped around the ring game.
// Walk the village, go into the mud house, drink handi, paint the wall, dress the animal,
// beat the tamak so the village dances, then face the animal at the khunt.
// Everything here is built in code on top of the main game's scene; the main file hands over what it needs as C.
// A canvas or a share sheet cannot use the page's DOM translator. The inventory
// and the game generate identical keys, with names and links kept out of the lookup.
export const cardFields = new Set(['kept', 'keptAll', 'sub', 'text', 'textAll', 'ringLine', 'ringBest',
  'ringText', 'albLine', 'albKhunt', 'albText', 'invText', 'invLine', 'festHome']);
export function cardPattern(fn, anonymous = false) {
  return fn(anonymous ? '' : '{a}', '{b}', '{c}');
}
export function cardWords(table, key, sat) {
  const value = table[key];
  if (typeof value === 'string') return sat[value] || value;
  if (!cardFields.has(key) || typeof value !== 'function') return value;
  return (...args) => {
    const template = sat[cardPattern(value, !args[0] && typeof args[0] !== 'number')];
    if (!template) return value(...args);
    return template.replace(/\{([abc])\}/g, (_, field) => args[field.charCodeAt(0) - 97] ?? '');
  };
}

export function initStory(C) {
  const { THREE, scene, camera, game, input, $, Mat, rand, lerp, clamp } = C;
  const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
  const UP = V(0, 1, 0), t1 = V(), t2 = V(), t3 = V(), t4 = V(), ZERO = V();
  const now = () => performance.now() / 1000;

  /* ---------- saved progress ---------- */
  const KEY = 'khuntau-story';
  const save = { ch: 0, painted: [0, 0, 0], chosen: 0, oiled: 0, garland: 0, done: 0, day: '', td: null };
  try { Object.assign(save, JSON.parse(localStorage.getItem(KEY) || '{}')); } catch (e) {}
  { // a damaged save (a half-written value, an edited one) must not stop the story from ever starting again: wrong shapes go back
    // to their defaults, everything else is kept (QA 19 Dec: `painted: null` or `fest: 3` left PLAY dead on that phone for good)
    const obj = v => !!v && typeof v === 'object' && !Array.isArray(v);
    if (!(save.ch >= 0 && save.ch <= 9)) save.ch = 0; else save.ch = Math.floor(save.ch);
    if (!Array.isArray(save.painted) || save.painted.length !== 3) save.painted = [0, 0, 0];
    if (!obj(save.td)) save.td = null; else if (!Array.isArray(save.td.jv)) save.td.jv = [0, 0, 0];
    if (save.seen != null && !obj(save.seen)) save.seen = {};
    if (save.fest != null && !obj(save.fest)) delete save.fest;
    if (save.fest) { const f = save.fest; f.day = f.day >= 1 && f.day <= 5 ? Math.floor(f.day) : 1; if (typeof f.on !== 'string') f.on = ''; if (f.sc != null && !obj(f.sc)) f.sc = {}; }
  }
  const persist = () => { try { localStorage.setItem(KEY, JSON.stringify(save)); } catch (e) {} };

  // the daily round: four village activities, each worth XP once a day, so there is a reason to walk in again tomorrow
  function today() { const d = new Date(), k = d.getFullYear() + '-' + (d.getMonth() + 1) + '-' + d.getDate(); if (save.day !== k || !save.td) { save.day = k; save.td = { drum: 0, arch: 0, fish: 0, jale: 0, jv: [0, 0, 0] }; persist(); } return save.td; }
  const doneToday = () => { const t = today(); return t.drum + t.arch + t.fish + t.jale; };
  function daily(k, note) { const t = today(); if (t[k]) return; t[k] = 1; persist(); if (C.track) C.track('daily.' + k); C.addXp(15, note); C.markPlayedToday(); S.objKey = ''; setTimeout(() => pop('+15 XP', note), 1700); festCheck(); }

  // ---------- the five days of Sohrai ----------
  // The festival is lived over five real days: each day has its own part of the story, and the next day opens on the next
  // calendar day (a reason to come back tomorrow). The khunt, the drums and the other activities stay open for free play
  // every day. The five days are Dulor's (22 Nov):
  //   1 Um Hilok: cleaning, ritual bathing, oiling the cattle  -> wake, handi, paint the wall, choose your animal, oil its horns
  //   2 Dakay Din: floor art (alpana), ancestors, offerings    -> draw the alpana before your door
  //   3 Khuntau: tying and honouring the decorated cattle      -> garland the animal, beat the tamak, face the bull
  //   4 Jale: door-to-door songs and dances                    -> the Sarpa enej at three houses
  //   5 Hako Katkom: communal fishing and a shared feast       -> catch fish at the pond
  // save.fest = { day, on, fin, seen }: `on` is the date key on which this day's part was finished (empty while it is open).
  // Off under ?debug (the older tests play the whole story in one sitting); ?debug&fest turns it on.
  const FEST = [['Um Hilok', 'Wake, paint the wall, choose your animal and oil its horns'], ['Dakay Din', 'Draw the alpana before your door'], ['Khuntau', 'Garland the animal, beat the tamak, face the bull'],
    ['Jale', 'Join the Sarpa enej at three houses'], ['Hako Katkom', 'Catch fish at the pond for the feast']];
  // Ol Chiki for the Santali names the game already uses (the five days, the people). Names only, never sentences:
  // Santali text waits for a Santali speaker. Dulor confirmed these spellings (24 Nov).
  const OLD = ['ᱩᱢ ᱦᱤᱞᱚᱜ', 'ᱫᱟᱠᱟᱭ ᱫᱤᱱ', 'ᱠᱷᱩᱱᱴᱟᱣ', 'ᱡᱟᱞᱮ', 'ᱦᱟᱠᱚ ᱠᱟᱴᱠᱚᱢ'];
  const OLWHO = { Gogo: 'ᱜᱚᱜᱚ', 'गोगो': 'ᱜᱚᱜᱚ', Majhi: 'ᱢᱟᱹᱡᱷᱤ', 'माझी': 'ᱢᱟᱹᱡᱷᱤ' };
  const GATED = !/[?&]debug\b/.test(location.search) || /[?&]fest\b/.test(location.search);
  const dateKey = () => { const d = new Date(); return d.getFullYear() + '-' + (d.getMonth() + 1) + '-' + d.getDate(); };
  // Capture the prior visit before the Today list reads and rolls the daily save.
  let welcomePending = save.ch > 0 && !!(save.day || C.meta.lastDay) && save.day !== dateKey();
  if (!save.fest) { save.fest = { day: save.ch >= 5 ? 4 : save.ch >= 3 || save.garland ? 3 : save.oiled ? 2 : 1, on: '', fin: 0, seen: 0 }; if (save.fest.day >= 3) save.alpana = 1; } /* players from before the festival keep what they did */
  const F = save.fest;
  function festDay() { if (GATED && !F.fin && F.on && F.on !== dateKey() && F.day < 5) { F.day++; F.on = ''; persist(); S.objKey = ''; } return F.day; }
  const festWaiting = () => GATED && !F.fin && !!F.on && F.on === dateKey();   /* today's part is done; the next day opens tomorrow */
  const allowed = (day) => !GATED || F.fin || festDay() > day || (festDay() === day && !festWaiting());
  function banner(a, b, ol = '') { const el = $('stageBanner'); if (!el) return; el.dataset.ol = ol; el.firstElementChild.textContent = a; el.lastElementChild.textContent = b; el.classList.remove('show'); void el.offsetWidth; el.classList.add('show'); }
  function festCheck() { if (!GATED || F.fin || F.on) return; const d = festDay(), td = today();
    const ok = d === 1 ? !!save.oiled : d === 2 ? !!save.alpana : d === 3 ? save.ch >= 5 : d === 4 ? !!td.jale : !!td.fish; if (!ok) return;
    F.on = dateKey(); if (d === 5) F.fin = 1; persist(); S.objKey = ''; if (C.track) C.track('fest.' + d); C.markPlayedToday(); if (C.festDone) C.festDone(d);
    S.keep = { d, at: now() + (d === 3 ? 6.5 : 2.6) + 4.4 }; /* after the banner: the day's painting, yours to keep and share (album.js) */
    setTimeout(() => { if (!S.on) return; C.crowdCheer(0.8); if (d === 5) { C.addXp(100, 'Sohrai complete'); banner(tr('Sohrai complete!'), tr('You lived all five days. Johar!'), 'ᱥᱚᱦᱨᱟᱭ'); setTimeout(() => pop('+100 XP', tr('Sohrai complete')), 2600);
        setTimeout(() => { if(S.on && W.year?.active() && !C.meta.after) toast('Open After Sohrai at your farm', 5500); }, 11000); }
      else { C.addXp(20, 'Sohrai day done'); banner(tr('Day ' + d + ' done: ' + FEST[d - 1][0]), tr('Day ' + (d + 1) + ' (' + FEST[d][0] + ') opens tomorrow'), OLD[d - 1]); } }, d === 3 ? 6500 : 2600); }
  // A free world: nothing is locked. But do a thing on the wrong day and the Majhi or a village elder tells you off first
  // (once a day per thing), then lets you get on with it. Only the right day's part moves the festival on.
  const scolded = F.sc || (F.sc = {}); /* kept with the save: a reload must not bring the same scolding again the same day */
  function rebuke(day, what, go) { const d = festDay(); if (!GATED || F.fin || d === day || scolded[what] === dateKey()) return go();
    scolded[what] = dateKey(); F.reb = (F.reb || 0) + 1; persist(); if (C.track) C.track('rebuke'); const hi = LANG === 'hi', elder = F.reb % 2 === 0;
    if (C.sfx.chatter && !C.audio.voices?.on) { C.sfx.chatter(1.4); setTimeout(() => C.sfx.chatter(1.2), 500); }
    const subject = hi || LANG === 'sat' ? tr(what) : what.charAt(0).toUpperCase() + what.slice(1);
    const parts = { a: FEST[d - 1][0], b: subject, c: FEST[day - 1][0], d: day };
    const line = tr('Today is {a}. {b} belongs to {c}, day {d}.').replace(/\{([abcd])\}/g, (_, key) => parts[key]);
    const speaker = hi ? (elder ? 'बुज़ुर्ग' : 'माझी') : tr(elder ? 'Elder' : 'Majhi');
    say([[speaker, line, SPEECH.rebuke], [speaker, '', SPEECH.rebukeGo]], go); }
  let pendingDay = null, dismissDay = null;
  function festHello() { if (!GATED || F.fin) return; const d = festDay(); if (F.seen === d || festWaiting()) return; F.seen = d; persist();
    const img = new Image(); img.src = 'art/day' + d + '.webp'; const ready = img.decode().then(() => true, () => false); /* fetched while the village settles */
    // the day's title comes first, like a chapter title: the card covers everything, so anyone who starts talking
    // (Gogo on the first morning) waits underneath until it is tapped away. The banner fallback keeps clear of talk.
    // Stop can run during the delay or the decode (e.g. when the host starts a round).
    pendingDay = img;
    setTimeout(async () => {
      const decoded = await ready;
      if (pendingDay !== img || !S.on) return;
      pendingDay = null;
      if (decoded) dayCard(d, img.src);
      else if (!S.dlg) banner(tr('Day ' + d + ' of Sohrai: ' + FEST[d - 1][0]), tr(FEST[d - 1][1]), OLD[d - 1]);
      else F.seen = 0;
    }, 1000);
  }
  // the day's painting, title and task; tap anywhere to begin (the old banner is the fallback when it cannot load)
  function dayCard(d, src) { dismissDay?.(true); const el = $('dayCard'); if (!el) return; el.querySelector('img').src = src; el.querySelector('i').textContent = OLD[d - 1] || '';
    const title = tr('Day ' + d + ' of Sohrai: ' + FEST[d - 1][0]), cut = title.lastIndexOf(': '); /* 'Day 3 of Sohrai' small, 'Khuntau' large (Hindi too) */
    el.querySelector('em').textContent = cut > 0 ? title.slice(0, cut) : ''; el.querySelector('b').textContent = cut > 0 ? title.slice(cut + 2) : title; el.querySelector('p').textContent = tr(FEST[d - 1][1]); el.querySelector('small').textContent = tr('Tap to begin');
    el.hidden = false; S.dayCard = true; C.audio.voices?.say('day' + d, { who: 'gogo', cut: true, vol: 1.1 });
    const close = (immediate = false) => {
      el.classList.remove('show'); S.dayCard = false; dismissDay = null; el.onclick = null; if (S.dlg && !immediate) speak();
      removeEventListener('keydown', key, true);
      if (immediate || C.reduceMotion) el.hidden = true;
      else setTimeout(() => { if (!dismissDay) el.hidden = true; }, 450);
    };
    const key = e => {
      if (!['Enter', ' ', 'Escape', 'e', 'E'].includes(e.key)) return;
      e.preventDefault(); e.stopImmediatePropagation(); close();
    };
    dismissDay = close;
    el.onclick = () => close();
    addEventListener('keydown', key, true);
    requestAnimationFrame(() => { if (dismissDay === close) el.classList.add('show'); });
  }

  /* ---------- words (one table, ready to translate) ---------- */
  const T_EN = { /* what they say is Santali, in voices.js (SPEECH), with its meaning. Here: what the game tells you beside it, '' = nothing */
    wake: [['Gogo', 'Today is Khuntau, the big day of Sohrai.'], ['Gogo', 'First, a sip of handi. The pot is by the back wall.']],
    wakeFest: [['Gogo', 'Today is Um Hilok, the first day of Sohrai.'], ['Gogo', 'First, a sip of handi. The pot is by the back wall.']],
    drank: [['Gogo', 'Paint the three empty spaces on our wall outside.']],
    gogoIdle: [['Gogo', 'Eat a pitha if you are hungry.']],
    painted: [['Gogo', 'The Majhi is waiting at the goda.']],
    majhi1: [['Majhi', 'The cattle ploughed all year. Today the village thanks them.'], ['Majhi', 'Choose which one we tie to the khunt.']],
    majhi2: [['Majhi', 'Oil the horns, then put on the garland and the paddy sheaves.']],
    majhi3: [['Majhi', 'The godet and the Majhi lead your animal to the khunt.'], ['Majhi', 'The tamak is waiting at the akhra.']],
    majhiIdle: [['Majhi', '']],
    drumHow: [['Majhi', 'Hit when the ball reaches the ring. Tamak on the left, tumdak on the right.']],
    drumWin: [['Majhi', ''], ['Majhi', 'Now the khunt. Snatch three pitha, and mind the horns.']],
    ringLose: [['Majhi', 'The khunt will be here when you’re ready.']],
    ringWin: [['Gogo', 'Take one pitha home to Gogo.'], ['Majhi', '']],
    homecoming: [['Gogo', 'You brought Gogo the little pitha.'], ['Gogo', 'Half for Gogo, half for you.']],
    obj: ['Drink the handi', 'Paint the house wall', 'Go to the goda (cattle shed)', 'Beat the tamak', 'Go to the khunt', 'Sohrai Day done. Roam freely'],
  };
  const T_HI = {
    wake: [['गोगो', 'आज खुंटाउ है, सोहराय का बड़ा दिन।'], ['गोगो', 'पहले एक घूँट हँड़िया पी लो। घड़ा पीछे की दीवार के पास है।']],
    wakeFest: [['गोगो', 'आज उम हिलोक है, सोहराय का पहला दिन।'], ['गोगो', 'पहले एक घूँट हँड़िया पी लो। घड़ा पीछे की दीवार के पास है।']],
    drank: [['गोगो', 'बाहर हमारी दीवार पर तीन जगह खाली हैं। वहाँ चित्र बनाओ।']],
    gogoIdle: [['गोगो', 'भूख लगे तो पीठा खा लो।']],
    painted: [['गोगो', 'गोड़ा में माझी राह देख रहे हैं।']],
    majhi1: [['माझी', 'मवेशियों ने साल भर हल जोता। आज गाँव उनका धन्यवाद करता है।'], ['माझी', 'चुनो, खूँटे से किसे बाँधें।']],
    majhi2: [['माझी', 'सींगों पर तेल लगाओ, फिर माला और धान की बालियाँ पहनाओ।']],
    majhi3: [['माझी', 'गोडेत और माझी तुम्हारे जानवर को खूँटे तक ले चलते हैं।'], ['माझी', 'अखड़ा में तामाक तुम्हारा इंतज़ार कर रहा है।']],
    majhiIdle: [['माझी', '']],
    drumHow: [['माझी', 'जब गोला घेरे में पहुँचे, तभी मारो। बाएँ तामाक, दाएँ तुमदाक।']],
    drumWin: [['माझी', ''], ['माझी', 'अब खूँटा। तीन पीठा छीनो, और सींगों से बचना।']],
    ringLose: [['माझी', 'जब मन हो, फिर खूँटे पर आना।']],
    ringWin: [['गोगो', 'एक पीठा गोगो के लिए घर ले जाओ।'], ['माझी', '']],
    homecoming: [['गोगो', 'तुम गोगो के लिए छोटा वाला पीठा लाए।'], ['गोगो', 'आधा गोगो का, आधा तुम्हारा।']],
    obj: ['हँड़िया पियो', 'घर की दीवार रंगो', 'गोड़ा जाओ', 'तामाक बजाओ', 'खूँटे पर जाओ', 'सोहराय का दिन पूरा। घूमो'],
  };
  // every other on-screen line, English → Hindi. # stands for a number.
  const HI = {
    // the hungry animals, the boats, the ox cart (1 Jan)
    'HIT': 'मारो', 'Hit with the staff': 'लाठी से मारो', 'Hit it with the paddle': 'चप्पू से मारो', 'Lives': 'जान',
    'The leopard got you!': 'तेंदुए ने पकड़ लिया!', 'The bear got you!': 'भालू ने पकड़ लिया!', 'The wolves got you!': 'भेड़ियों ने पकड़ लिया!', 'The crocodile got you!': 'मगरमच्छ ने पकड़ लिया!',
    'Villagers found you and carried you home': 'गाँव वालों ने तुम्हें पाया और घर ले आए', 'You drove off the leopard!': 'तेंदुए को भगा दिया!', 'You drove off the bear!': 'भालू को भगा दिया!', 'You drove off the wolves!': 'भेड़ियों को भगा दिया!',
    'You drove off the crocodile!': 'मगरमच्छ को भगा दिया!', 'Now! HIT it while it turns': 'अभी! मुड़ते ही मारो', 'A wild animal is hunting you! HIT it, or ROLL when it jumps': 'जंगली जानवर पीछे पड़ा है! मारो, या जब वह झपटे तो लुढ़को', 'A leopard is hunting you!': 'तेंदुआ पीछे पड़ा है!',
    'A hungry bear!': 'भूखा भालू!', 'Wolves!': 'भेड़िए!', 'You got away!': 'बच निकले!', 'HURRY': 'तेज़',
    'Catch your breath first': 'पहले साँस ले लो', 'The oxen need their breath back': 'बैलों को साँस लेने दो', 'Stick to drive · HURRY makes the oxen run': 'स्टिक से चलाओ · तेज़ दबाओ तो बैल दौड़ेंगे', 'WASD to drive · Space makes the oxen run · E to stop': 'WASD से चलाओ · Space से बैल दौड़ेंगे · E से उतरो',
    'Stick to row and steer · HURRY for hard strokes': 'स्टिक से नाव चलाओ · तेज़ दबाओ तो ज़ोर के चप्पू', 'WASD to row · Space for hard strokes · E to get out': 'WASD से नाव चलाओ · Space से ज़ोर के चप्पू · E से उतरो', 'Fish in the river': 'नदी में मछली पकड़ो', 'Row a boat, fish, carry goods': 'नाव चलाओ, मछली पकड़ो, सामान पहुँचाओ', 'Near the hills wild animals hunt: HIT them, ROLL when they jump': 'पहाड़ों के पास जंगली जानवर घूमते हैं: मारो, झपटें तो लुढ़को', 'Near the hills wild animals hunt: E hits, Space rolls away': 'पहाड़ों के पास जंगली जानवर घूमते हैं: E से मारो, Space से लुढ़को', 'NET': 'जाल', 'Throw the net': 'जाल फेंको',
    'A full net!': 'जाल भर गया!', 'A boat! Walk up to it and row': 'नाव! पास जाओ और चलाओ', 'The bridge is too low for the boat': 'पुल नीचा है, नाव नहीं निकलेगी', 'A crocodile! HIT it when it rises, or row away': 'मगरमच्छ! ऊपर उठे तो मारो, या नाव भगाओ',
    'A crocodile! Keep away from the water': 'मगरमच्छ! पानी से दूर रहो',
    'Winter':'सर्दी','Summer':'गर्मी','Monsoon':'बरसात','Harvest season':'कटाई का मौसम',
    'All crops':'सभी फ़सलें','20% less growing time':'उगने में 20% कम समय',
    'Calendar':'पंचांग','Village calendar':'गाँव का पंचांग','This week':'इस हफ़्ते',
    'Morning mist and a light breeze':'सुबह कोहरा और हल्की हवा',
    'Look for neighbours talking in the winter sun.':'पड़ोसी सर्दियों की धूप में गपशप करते मिलेंगे।',
    'Hot winds and a brief shower':'गर्म हवाएँ और थोड़ी देर बारिश',
    'Neighbours fetch water and rest in the shade.':'पड़ोसी पानी भरते हैं और छाँव में सुस्ताते हैं।',
    'Thunderstorms and evening rain':'गरज के साथ बौछारें और शाम को बारिश',
    'Watch for field work between showers and visits to nearby doorsteps.':'बारिश थमते ही लोग खेत में काम करने और पड़ोसियों से मिलने निकलते हैं।',
    'Light drizzle and clear evenings':'हल्की फुहार और शाम को साफ़ आसमान',
    'Follow the grain carriers from the fields to the market.':'अनाज ले जाने वालों के साथ खेत से बाज़ार तक चलें।',
    'Ribbon on your farm':'खेत में फीता लग गया','Earn a farm ribbon':'खेत के लिए फीता जीतें',
    'Finish all three games in one harvest week.':'कटाई के एक ही हफ़्ते में तीनों खेल पूरे करें।',
    'New ribbon at your farm!':'खेत में नया फीता लग गया!',
    'Seasons turn on Mondays at midnight, India time.':'हर सोमवार की शुरुआत में मौसम बदलता है (भारतीय समय)।',
    'Let’s talk in the winter sun.':'चलो, सर्दियों की धूप में बातें करें।',
    'Have you filled your water pot?':'पानी का घड़ा भर लिया?',
    'Time to plant the paddy!':'धान रोपने का समय आ गया!',
    'Come see the new grain at the stall!':'दुकान पर नया अनाज देखने आओ!',
    "Together": "साथ में",
    "Shared field": "साझा खेत",
    "Fish together": "साथ मछली पकड़ो",
    "Build a shelter": "छप्पर बनाओ",
    "Build a bench": "बेंच बनाओ",
    "Village celebration": "गाँव का जश्न",
    "Rice": "चावल",
    "Fish": "मछली",
    "The celebration has started!": "जश्न शुरू हो गया!",
    "Check your distance and whose turn it is.": "देखो कितनी दूरी है और किसकी बारी है।",
    "Sow rice": "धान बोओ",
    "A friend must water": "कोई दोस्त पानी दे",
    "Water the rice": "धान को पानी दो",
    "Growing · wait ten seconds": "बढ़ रहा है · दस सेकंड रुको",
    "Harvest together": "साथ फसल काटो",
    "Waiting for both growers": "दोनों किसानों का इंतज़ार है",
    "A friend takes the next turn": "अब किसी दोस्त की बारी है",
    "Lay the supports": "सहारे लगाओ",
    "Fit the boards": "पटरे लगाओ",
    "Finish building": "निर्माण पूरा करो",
    "Cast together": "साथ जाल डालो",
    "A friend must cast too": "दोस्त भी जाल डाले",
    "Wait for a bite": "मछली फँसने तक रुको",
    "Pull the net": "जाल खींचो",
    "Dancing together": "साथ नाच रहे हैं",
    "Waiting for a friend": "दोस्त का इंतज़ार है",
    "Join the dance": "नाच में शामिल हो",
    "EXIT": "उतरो",
    "BACK": "वापस",
    "HELP": "मदद करो",
    "Connecting to friends…": "दोस्तों से जुड़ रहे हैं…",
    "Room basket": "कमरे की टोकरी",
    "Shared projects, gifts and photos last for this room only.": "साझा काम, उपहार और फ़ोटो इसी कमरे तक रहेंगे।",
    "Invite a friend to walk in this room.": "कमरे में साथ घूमने के लिए दोस्त को बुलाओ।",
    "Home and motorcycle": "घर और मोटरसाइकिल",
    "Close my house": "मेरा घर बंद करो",
    "Open my house": "मेरा घर खोलो",
    "Close passenger seat": "पीछे की सीट बंद करो",
    "Offer passenger seat": "पीछे की सीट दो",
    "Park beside a friend while on the motorcycle to offer a seat.": "मोटरसाइकिल पर बैठे हुए दोस्त के पास रुककर सीट दो।",
    "Ride with": "साथ बैठो",
    "Work and play": "काम और खेल",
    "Meet outside on foot in the home village.": "अपने गाँव में बाहर पैदल मिलो।",
    "Show the way": "रास्ता दिखाओ",
    "Give a gift": "उपहार दो",
    "Stand together on foot. Both growers must be at the field to harvest.": "पास में पैदल खड़े हो। कटाई के लिए दोनों किसान खेत पर हों।",
    "Room album": "कमरे की ऐल्बम",
    "Share the game view with everyone in this room. The latest eight photos are kept.": "खेल का दृश्य कमरे के सभी लोगों को दिखाओ। आखिरी आठ फ़ोटो रहेंगी।",
    "Share game photo": "खेल की फ़ोटो साझा करो",
    "View photo": "फ़ोटो देखो",
    "Remove photo": "फ़ोटो हटाओ",
    "Your childhood friend Mina has come home.": "तुम्हारी बचपन की दोस्त मीना घर लौट आई है।",
    "Saved villages": "सहेजे गए गाँव",
    "Private village": "निजी गाँव",
    "People with the link can join. Keep the link private.": "लिंक से कोई भी जुड़ सकता है। इसे निजी रखो।",
    "The buildings and latest eight photos with player names stay for 30 days after the last change. Baskets reset.": "आखिरी बदलाव के बाद इमारतें और खिलाड़ियों के नाम वाली पिछली आठ तस्वीरें 30 दिन तक रहेंगी। टोकरियाँ फिर से खाली होंगी।",
    "Use the same browser to remove your photos.": "अपनी तस्वीरें हटाने के लिए इसी ब्राउज़र का इस्तेमाल करो।",
    "Accept private invitation": "निजी न्योता स्वीकार करो",
    "Return to village": "गाँव में लौटो",
    "Remove your photos first. Forgetting this village also loses your removal key.": "पहले अपनी तस्वीरें हटा लो। गाँव भुलाने पर उन्हें हटाने की कुंजी भी खो जाएगी।",
    "Forget on this device": "इस डिवाइस से हटाओ",
    "Forget": "भुलाओ",
    "Start a saved village": "नया गाँव बनाकर सहेजो",
    "Buildings and photos stay for 30 days after the last change. Gifts reset.": "आखिरी बदलाव के बाद इमारतें और तस्वीरें 30 दिन तक रहेंगी। तोहफ़े सहेजे नहीं जाएँगे।",
    "Share your name and game view with everyone who has the link. Only eight photos are kept.": "लिंक वाले सभी लोगों को अपना नाम और खेल की तस्वीर दिखाओ। सिर्फ़ आठ तस्वीरें रखी जाएँगी।",
    "Take a pencil to the field": "खेत में पेंसिल ले जाओ",
    "I brought the six letters. Let’s put a drawing in the seventh. Who should I draw?": "मैं छह चिट्ठियाँ लाई हूँ। सातवीं में एक चित्र रखें? किसका चित्र बनाऊँ?",
    "You kept my seat. I saved the first page for you. Who should we draw?": "तुमने मेरी जगह रखी थी। मैंने पहला पन्ना तुम्हारे लिए रखा है। किसका चित्र बनाएँ?",
    "Maino’s calf": "माइनो का बछड़ा",
    "The yard dog": "आँगन का कुत्ता",
    "Bring the drawing to the stall": "चित्र दुकान पर ले जाओ",
    "We stayed open that first evening because of you. There’s still room on the wall for this.": "तुम्हारी वजह से उस शाम दुकान खुली रही। दीवार पर इसके लिए भी जगह है।",
    "I was angry about losing a morning. Then Gogo came with a drawing of my stall. Can I hang yours beside it?": "एक सुबह बेकार गई तो मुझे गुस्सा आया था। फिर गोगो मेरी दुकान का चित्र लेकर आईं। तुम्हारा चित्र उसके पास टाँग दूँ?",
    "Hang the drawing": "चित्र टाँगो",
    "See the new page with Gogo": "गोगो के साथ नया पन्ना देखो",
    "I drew your dog under the bench. Mina added a second tail. She said one couldn’t wag fast enough.": "मैंने बेंच के नीचे तुम्हारा कुत्ता बनाया। मीना ने एक और पूँछ बना दी। बोली, एक पूँछ इतनी तेज़ नहीं हिल सकती।",
    "Maino says I drew the calf too small. She’s right. That calf has grown since the night you found her.": "माइनो कहती है मैंने बछड़ा बहुत छोटा बनाया है। सही कहती है। जिस रात तुम उसे ढूँढ़कर लाए थे, तब से वह बड़ा हो गया है।",
    "Keep the drawing": "चित्र रख लो",
    "Come back tomorrow for another page.": "अगला पन्ना देखने कल लौटना।",
    "Frame report": "फ़्रेम रिपोर्ट",
    "Where did you get stuck?": "आप कहाँ अटके?",
    "Skip this question": "यह सवाल छोड़ें",
    "Everything went smoothly": "सब आसानी से हो गया",
    "Finding my way": "रास्ता ढूँढने में",
    "Moving or riding": "चलने या सवारी करने में",
    "Seeing past obstacles": "रुकावटों के पार देखने में",
    "The game slowed down": "खेल धीमा हो गया",
    "Somewhere else": "कहीं और",
    "Copy report": "रिपोर्ट कॉपी करें",
    "Report copied": "रिपोर्ट कॉपी हो गई",
    "Select the text to copy it": "कॉपी करने के लिए टेक्स्ट चुनें",
    "Kept on this screen until you reload.": "पेज फिर से लोड करने तक सिर्फ़ इस स्क्रीन पर रहेगा।",
    "Mina": "मीना",
    "After the rain": "बारिश के बाद",
    "Stop guiding": "रास्ता दिखाना बंद करो",
    "Follow the story": "कहानी आगे बढ़ाओ",
    "Gogo’s sketchbook": "गोगो की चित्रों की कॉपी",
    "RESCUE": "बचाओ",
    "BUILD": "बनाओ",
    "Meet Mina by the field": "खेत के पास मीना से मिलो",
    "Still keeping my place on the bench? I came home last night. The storm got here first.": "बेंच पर मेरी जगह अब भी रखी है? कल रात घर लौटी। तूफ़ान मुझसे पहले पहुँच गया।",
    "I kept your seat for years.": "सालों तक तुम्हारी जगह बचाकर रखी।",
    "You stopped writing. Why?": "तुमने चिट्ठियाँ लिखना क्यों छोड़ दिया?",
    "Hear Gogo’s wish in the yard": "आँगन में गोगो की इच्छा सुनो",
    "I kept all your drawings. I want a dry seat by the window to try drawing the hills myself.": "तुम्हारे सारे चित्र सँभालकर रखे हैं। खिड़की के पास सूखी जगह मिले तो मैं भी पहाड़ बनाना चाहती हूँ।",
    "I’ll fix the bench.": "बेंच ठीक करना मेरा काम।",
    "Ask Maino about her calf": "माइनो से उसके बछड़े के बारे में पूछो",
    "The fence came down. My calf ran towards the pond. She knows the sound of this tin cup.": "बाड़ गिर गई। मेरी बछिया तालाब की ओर भाग गई। उसे इस टिन के कप की आवाज़ पहचान में आती है।",
    "Take the cup": "कप लो",
    "Find the calf by the pond": "तालाब के पास बछिया को ढूँढो",
    "There! Under those branches. Tap the cup gently. I’ll hold them up.": "वहाँ! उन डालियों के नीचे। कप हल्के से बजाओ। मैं डालियाँ उठाकर रखती हूँ।",
    "Free the calf": "बछिया को निकालो",
    "Lead the calf back to Maino": "बछिया को माइनो के पास ले जाओ",
    "Look at that wet nose! I’ve been walking the lanes all night. Here, take the boards from the old fence.": "देखो इसकी गीली नाक! सारी रात गलियों में घूमती रही। ये लो, पुरानी बाड़ के पटरे ले जाओ।",
    "Bring the boards to Dumni": "पटरे दुमनी को दो",
    "Meet Dumni at the damaged stall": "टूटी दुकान पर दुमनी से मिलो",
    "You promised Gogo a seat. I promised the stall holders a roof. Who gets the long boards?": "तुमने गोगो से बेंच का वादा किया। मैंने दुकानदारों से छत का। लंबे पटरे किसे दें?",
    "Give Gogo the bench first.": "पहले गोगो की बेंच बनाओ।",
    "Cover the stall first.": "पहले दुकान की छत बनाओ।",
    "Repair the market roof": "हाट की छत ठीक करो",
    "Hold this end. A little higher. There! Now we can open again.": "ये सिरा पकड़ो। थोड़ा और ऊपर। बस! अब दुकान फिर खोल सकते हैं।",
    "Tie down the roof": "छत बाँधो",
    "Build Gogo’s seat in the yard": "आँगन में गोगो की बेंच बनाओ",
    "Slide the plank a little to the left. There. I can see the last blue hill.": "पटरा थोड़ा बाईं तरफ़ खिसकाओ। बस। अब आखिरी नीली पहाड़ी दिख रही है।",
    "Set the seat in place": "बेंच लगाओ",
    "Return to Mina in the yard": "आँगन में मीना के पास लौटो",
    "I found two pencils in the old box. Shall we see what Gogo drew?": "पुराने डिब्बे में दो पेंसिलें मिलीं। देखें गोगो ने क्या बनाया?",
    "Open the sketchbook": "चित्रों की कॉपी खोलो",
    "Gogo drew three people squeezed onto one bench. Mina stayed to colour the hills. Dumni left her hammer by the gate and went home early.": "गोगो ने एक बेंच पर सटकर बैठे तीन लोग बनाए। मीना पहाड़ों में रंग भरने रुकी। दुमनी फाटक पर हथौड़ा छोड़कर जल्दी घर चली गई।",
    "The stall opened before sunset. Dumni brought tea to the new seat. Mina turned the page and drew the three of you together.": "सूरज डूबने से पहले दुकान खुल गई। दुमनी नई बेंच पर चाय लाई। मीना ने पन्ना पलटकर तुम तीनों का चित्र बनाया।",
    "Gogo handed you a drawing of two empty seats. Mina left a letter on hers. For once, you let her finish before you answered.": "गोगो ने तुम्हें दो खाली जगहों का चित्र दिया। मीना ने अपनी जगह पर चिट्ठी रखी। इस बार तुमने जवाब देने से पहले उसकी पूरी बात सुनी।",
    "Dumni signed the repaired roof in pencil. Under it Mina admitted she was afraid to come home. You saved her a seat for tomorrow.": "दुमनी ने ठीक हुई छत पर पेंसिल से नाम लिखा। उसके नीचे मीना ने माना कि उसे घर लौटने से डर लगता था। तुमने कल के लिए उसकी जगह रखी।",
    "We lost a morning of trade. I’m still cross with you. Pass the short planks. We’ll make them fit.": "सुबह का कारोबार गया। मैं अब भी तुमसे नाराज़ हूँ। छोटे पटरे दो। उन्हें जोड़ लेंगे।",
    "I waited all afternoon. Then Dumni came with the offcuts. Two short pieces will do just fine.": "दोपहर भर इंतज़ार किया। फिर दुमनी बचे हुए टुकड़े लाई। दो छोटे टुकड़ों से भी काम चल जाएगा।",
    "I wrote six letters. None felt good enough to send. Can I show you one now?": "मैंने छह चिट्ठियाँ लिखीं। एक भी भेजने लायक नहीं लगी। अब एक दिखाऊँ?",
    'Lakeside farm':'झील किनारे खेत', 'Swim, row and grow rice':'तैरो, नाव चलाओ और धान उगाओ',
    'Stone passage':'पत्थर की सुरंग', 'Hidden path · +2':'छिपा रास्ता · +2', 'Cave spring · +2':'गुफा का झरना · +2',
    'Fishing spot · +2':'मछली पकड़ने की जगह · +2', 'Fish from the bank':'किनारे से मछली पकड़ो',
    'ROW':'नाव', 'Take the boat':'नाव चलाओ', 'Step out of the boat':'नाव से उतरो',
    'CLIMB':'चढ़ो', 'DOWN':'उतरो', 'Climb down':'नीचे उतरो', 'Climb the sal tree':'साल पर चढ़ो',
    'Climb to the roof':'छत पर चढ़ो', 'Drive the bullock cart':'बैलगाड़ी चलाओ', 'Leave the bullock cart':'बैलगाड़ी से उतरो',
    'Move the cart to open ground':'बैलगाड़ी को खुली जगह ले जाओ',
    'Set it down':'नीचे रखो', 'Carry the pot':'घड़ा उठाओ', 'Carry the basket':'टोकरी उठाओ',
    'Carry the bundle':'गट्ठर उठाओ', 'Find clear ground at the farm':'खेत के पास खाली ज़मीन ढूँढो',
    'BUILD':'बनाओ', 'Build farm':'खेत बनाओ', 'Extend farm':'खेत बढ़ाओ', 'Rice bed ready':'क्यारी तैयार है',
    'SOW':'बोओ', 'Plant rice':'धान लगाओ', 'REAP':'काटो', 'Harvest rice · +3':'धान काटो · +3',
    'Rice growing':'धान बढ़ रहा है', 'Resting':'आराम कर रही है', 'CHECK':'देखो',
    'CATCH':'पकड़ो', 'Catch the chick':'चूज़ा पकड़ो', 'Chick moved to the pen':'चूज़ा बाड़े में है',
    'Feed the chick':'चूज़े को दाना दो', 'Your hen is grown':'मुर्गी बड़ी हो गई', 'The chick is growing':'चूज़ा बढ़ रहा है',
    'EGGS':'अंडे', 'Gather eggs · +2':'अंडे उठाओ · +2', 'Could not save':'सहेज नहीं पाए',
    'Not enough coins':'सिक्के कम हैं', 'PLACE':'रखो', 'STOP':'रुको', 'EXIT':'उतरो', 'RIDE':'चलाओ',
    "Watch the bull with me?":"मेरे साथ बैल को देखोगे?",
    "Make a tune at the pump?":"नल पर धुन बनाएँ?",
    "Pick seeds together?":"साथ में बीज चुनें?",
    "You said you’d come along. I kept a place for you.":"तुमने साथ आने को कहा था। मैंने जगह रखी थी।",
    "Busy last time? We can go another day.":"पिछली बार काम था? किसी और दिन चलेंगे।",
    "I liked walking with you. Shall we go again?":"साथ घूमकर अच्छा लगा। फिर चलें?",
    "I spotted your new colours across the square!":"चौक के उस पार से ही तुम्हारे कपड़ों के नए रंग दिख गए!",
    "Your house looks different. Come help me decorate mine sometime!":"तुम्हारा घर बदला सा लग रहा है। कभी मेरा भी सजाने आना!",
    "You kept coming back for the festival. We noticed!":"तुम त्योहार पर बार-बार आए। हमने देखा!",
    "You went back to make peace. That took courage.":"तुम सुलह करने वापस गए। बड़ी हिम्मत की।",
    "Your grandmother’s song still goes round my head.":"तुम्हारी नानी का गीत अभी तक मन में गूँजता है।",
    "Same place as always? I know the way by heart.":"वही पुरानी जगह? रास्ता तो मुझे याद हो गया।",
    "Meet me by the plate at home.": "घर में थाली के पास मिलना।",
    "Invite someone else tomorrow.": "कल किसी और को बुलाना।",
    "Supper guest": "खाने पर मेहमान",
    "Go home": "घर जाओ",
    "Cancel invitation": "न्योता रद्द करो",
    "Invite for supper": "खाने पर बुलाओ",
    "Share pitha": "पीठा बाँटो",
    "Cook": "पकाओ",
    "My favourite": "मेरी पसंद",
    "Sell": "बेचो",
    "We earned a break. Supper at yours?": "अब थोड़ा आराम करें। तुम्हारे घर खाना खाएँ?",
    "I heard about your cooking. Can I come tonight?": "तुम्हारे खाने की तारीफ़ सुनी है। आज शाम आऊँ?",
    "We played a one-two.": "हमने एक दूसरे को गेंद पास की थी।",
    "One-two! Invite me for supper.": "बढ़िया पास! मुझे खाने पर बुलाओ।",
    "You fed me. Can I show you a trick by the ring?": "तुमने मुझे खाना खिलाया। घेरे के पास एक तरकीब दिखाऊँ?",
    "Watch the dust by his feet. It rises just before he runs!": "उसके पैरों के पास धूल देखो। दौड़ने से ठीक पहले उड़ती है!",
    "We spotted the dust before he ran.": "उसके दौड़ने से पहले ही हमें धूल दिख गई थी।",
    "My turn to treat you. Come hear my tune at the pump?": "अब मेरी बारी है। हैंडपंप के पास मेरी धुन सुनोगे?",
    "Two quick taps and a long one. That’s the tune I made on my way home.": "दो छोटी थाप और एक लंबी। घर जाते हुए यही धुन बनाई थी।",
    "I still tap out our tune.": "हमारी धुन मुझे आज भी याद है।",
    "Thanks for supper! Can I show you something at the market?": "खाने के लिए शुक्रिया! बाज़ार में कुछ दिखाऊँ?",
    "See the tiny green shoots? I saved seeds from supper for my garden.": "नन्हे हरे अंकुर दिख रहे हैं? खाने के बाद मैंने बगीचे के लिए बीज बचाए थे।",
    "Those little shoots grew after our supper.": "साथ खाना खाने के बाद ये नन्हे अंकुर निकले।",
    "Mend the pot": "घड़े की मरम्मत करो",
    "FIX": "जोड़ो",
    "Did you need help to play?": "खेलने में मदद की ज़रूरत पड़ी?",
    "I played without help": "मैंने बिना मदद के खेला",
    "Someone helped me": "किसी ने मेरी मदद की",
    "I got stuck and stopped": "मैंने अटक कर खेलना छोड़ दिया",
    "Would you come back tomorrow?": "क्या तुम कल फिर खेलोगे?",
    "Yes": "हाँ",
    "Maybe": "शायद",
    "You remembered my favourite!": "तुम्हें मेरी पसंद याद रही!",
    "I still remember that pitha.": "मुझे वह पीठा अभी तक याद है।",
    "Thanks for sharing!": "साथ खिलाने के लिए शुक्रिया!",
    "Supper stall": "खाने की दुकान",
    "SUPPER": "भोजन",
    "Share supper": "साथ खाना खाओ",
    "Where did you play?": "किस पर खेला?",
    "Galaxy A34": "गैलेक्सी ए३४",
    "Other Android phone": "दूसरा एंड्रॉइड फ़ोन",
    "iPhone or iPad": "आईफ़ोन या आईपैड",
    "Computer": "कंप्यूटर",
    "Did someone remember you?": "क्या किसी को तुम्हारी याद थी?",
    "I noticed a memory": "हाँ, किसी को पिछली बात याद थी",
    "I could not tell": "पता नहीं चला",
    "I did not meet anyone": "किसी से मुलाक़ात नहीं हुई",
    "What needs a second look?": "किस चीज़ पर फिर से गौर करें?",
    "Village details": "गाँव की बारीकियाँ",
    "Both": "दोनों",
    "Nothing I noticed": "मुझे कुछ नहीं दिखा",
    "I’m right here.":"मैं यहीं हूँ।",
    "Walk with me":"मेरे साथ चलो",
    "End walk":"सैर खत्म करो",
    "Let’s go":"चलो चलें",
    "Another day":"किसी और दिन",
    "Another day, then.":"ठीक है, फिर किसी और दिन।",
    '{a} invites you to the village': '{a} ने तुम्हें गाँव बुलाया है।',
    'A friend': 'एक दोस्त',
    '25 m together ✓': 'साथ में 25 मीटर ✓', 'Both hop on a ride': 'दोस्त भी सवारी करे',
    'Ride together · within 8 m': 'साथ चलो · 8 मी के अंदर',
    'GOAL!': 'गोल!', 'SOHRAI': 'सोहराय',
    'A photo from my village. Sohrai, a free game about the Santal harvest festival: {a}': 'मेरे गाँव से एक फ़ोटो। सोहराय: संताल पर्व का मुफ़्त खेल। {a}',
    'A free game about the Santal harvest festival': 'संताल पर्व का मुफ़्त खेल',
    'Today is {a}. {b} belongs to {c}, day {d}.': 'आज {a} है। {b} का दिन {c} है, दिन {d}।',

    "Wedding feast": "शादी का भोज",
    "The wedding party is coming from across the river. Shall we welcome them with a dance or a pot of rice?": "नदी पार से बारात आ रही है। नाचकर स्वागत करें या हाँडी भर भात पकाएँ?",
    "Welcome the couple": "जोड़े का स्वागत करो",
    "I’m visiting the houses to call everyone to the wedding.": "घर-घर जाकर सबको शादी में बुला रही हूँ।",
    "The couple danced all the way to the last house. We had to carry their supper after them!": "दोनों नाचते हुए आखिरी घर तक पहुँच गए। उनका खाना लेकर हमें पीछे जाना पड़ा!",
    "I still hear the wedding drums when I put the rice on.": "भात चढ़ाते ही अब भी शादी के ढोल सुनाई देते हैं।",
    "Market fair": "हाट का मेला",
    "The stalls are three people deep. Rupi needs a hand at the scales and I need maize to roast.": "हाट में बहुत भीड़ है। रूपी को तौलने में मदद चाहिए और मुझे भूनने के लिए मक्का।",
    "Open the fair": "मेला शुरू करो",
    "I’m going to the fair before the roasted maize sells out.": "भुट्टे बिकने से पहले मुझे मेले पहुँचना है।",
    "Rupi sold the last cob before I could put down the scales. Here’s your share of the takings!": "मेरे तराज़ू रखने से पहले ही रूपी ने आखिरी भुट्टा बेच दिया। ये लो अपनी कमाई!",
    "The children still ask when you’ll help at the fair again.": "बच्चे आज भी पूछते हैं कि तुम फिर मेले में कब हाथ बँटाओगे।",
    "Rice crop failure": "धान की फसल ख़राब",
    "The lower fields have failed. Help us cut the standing paddy or bring rice to refill the village tray.": "नीचे वाले खेतों की फसल ख़राब हो गई। खड़ा धान काटने में मदद करो या हाट के लिए चावल लाओ।",
    "Share the rescue harvest": "बची हुई फसल बाँटो",
    "We’re saving what we can from the fields before dark.": "अँधेरा होने से पहले बची हुई फसल समेट रहे हैं।",
    "We divided the good sheaves between the houses and put the rest on the market tray.": "अच्छे गट्ठर घरों में बाँट दिए और बाकी हाट में रख दिए।",
    "When the lower fields failed, you made sure we all had rice.": "नीचे वाले खेतों की फसल ख़राब हुई तो तुमने सबके लिए चावल जुटाए।",
    "Community work day": "मिलकर काम करने का दिन",
    "The whole village is building at the market. Can you feed the crew?": "पूरा गाँव हाट बनाने में जुटा है। काम करने वालों को खाना खिला दोगे?",
    "Join the work crew": "काम में हाथ बँटाओ",
    "The builders need water. I’m going to fill a pot at the pump.": "कारीगरों को पानी चाहिए। पंप से घड़ा भर लाऊँ।",
    "Bamboo, mud and a lot of hands. Look at the new grain store behind my stall!": "बाँस, मिट्टी और इतने सारे हाथ। मेरी दुकान के पीछे नया अनाज घर देखो!",
    "Every time I open my stall, I see what we built together.": "रोज़ दुकान खोलते ही हमारी मेहनत का फल दिखता है।",
    "Village events": "गाँव की हलचल",
    "Return to the produce market": "उपज के हाट में लौटो",
    "Check your basket and coin balance.": "अपनी टोकरी और सिक्के देखो।",
    "The roof is tight and all three bins are dry. Even a failed harvest won’t empty them.": "छत मज़बूत है, तीनों कोठियाँ सूखी हैं। फसल बिगड़ने पर भी खाली नहीं होंगी।",
    "Today": "आज",
    "The lower fields flooded.": "नीचे वाले खेत डूब गए।",
    "The rice dried up in the heat.": "गर्मी से धान सूख गया।",
    "Pests took the first crop.": "कीड़ों ने पहली फसल खा ली।",
    "Under the market awning": "हाट के छप्पर के नीचे",
    "In the shade of the stalls": "दुकानों की छाँव में",
    "At the produce market": "उपज के हाट में",
    "Crop lost": "फसल का नुकसान",
    "Set aside at the market": "हाट में अलग रखा",
    "Granary protection": "अनाज की सुरक्षा",
    "Help maintain the roof and keep all three bins safe.": "छत की मरम्मत करके तीनों कोठियाँ सुरक्षित रखो।",
    "Choose what to build": "क्या बनाएँ?",
    "Grain bin": "अनाज की कोठी",
    "Water stand": "प्याऊ",
    "Grain bin · Protect one more rice supply.": "कोठी · एक और हिस्सा धान बचाओ।",
    "Water stand · Earn 2 more coins at weddings and fairs.": "प्याऊ · शादी और मेले में 2 सिक्के और कमाओ।",
    "The new water stand is open! With cool water for the guests, they’ll stay for a second round at the stalls.": "नई प्याऊ खुल गई! ठंडा पानी पीकर मेहमान अब हाट का एक चक्कर और लगाएँगे।",
    "Rice returned to the market": "हाट में लौटा धान",
    "Neighbour helped": "पड़ोसी ने मदद की",
    "Completed": "पूरा हुआ",
    "Come back tomorrow for another event.": "कल फिर आना, कुछ नया होगा।",
    "Help once before midnight.": "आधी रात से पहले एक बार मदद करो।",
    "Visit the produce market": "उपज के हाट में जाओ",
    "Bring one from your basket": "टोकरी से एक लाओ",
    "Give": "दे दो",
    "Work complete": "काम पूरा हुआ",
    "Work instead of giving a crop": "फसल की जगह हाथ बँटाओ",
    "Salge": "सालगे",
    "Supai": "सुपाई",
    "Salkhan": "सालखान",
    "Hisi": "हिसी",
    "Rimil": "रिमिल",
    "Surai": "सुराई",
    "Marsal": "मारसाल",
    "Salho": "सालहो",
    "Which seeds would you plant first?": "तुम पहले कौन से बीज लगाओगे?",
    "I can guess which way the bull will turn. Want to see how?": "मैं बता सकता हूँ कि बैल किस ओर मुड़ेगा। देखोगे कैसे?",
    "I race the sun to the pump. The sun usually wins.": "पंप तक मेरी और सूरज की दौड़ होती है। अक्सर सूरज जीतता है।",
    "I count the steps between the post and the edge of the ring.": "मैं खूँटे से घेरे के किनारे तक कदम गिनती हूँ।",
    "I like the sound the pot makes when it’s almost full.": "घड़ा भरने को होता है तो उसकी आवाज़ मुझे अच्छी लगती है।",
    "I can spot a ripe pumpkin from the far end of the market.": "मैं बाज़ार के दूसरे छोर से भी पका कद्दू पहचान लेता हूँ।",
    "I come for the drums. I stay to watch the footwork.": "ढोल सुनने आता हूँ। फिर लोगों के कदम देखने के लिए रुक जाता हूँ।",
    "I always stop to see what the farmers brought in.": "किसान क्या लाए हैं, ये देखने मैं हमेशा रुकती हूँ।",
    "Watching the ring": "घेरे के पास",
    "At the pump": "पंप पर",
    "In the paddy": "धान के खेत में",
    "Talking together": "गपशप",
    "Taking a rest": "आराम",
    "Sheltering from rain": "बारिश से बचने के लिए छत के नीचे",
    "Visiting a friend": "दोस्त के घर",
    "Carrying rice": "चावल ले जाते हुए",
    "Carrying water": "पानी ले जाते हुए",
    "I saw you give that dog water!": "मैंने तुम्हें कुत्ते को पानी पिलाते देखा!",
    "I heard about the thirsty dog you helped.": "सुना तुमने एक प्यासे कुत्ते की मदद की।",
    "I saw that dog lean into your hand!": "मैंने देखा वो कुत्ता तुम्हारे हाथ से कैसे सट गया था!",
    "I hear the dogs know you now.": "सुना है अब कुत्ते तुम्हें पहचानते हैं।",
    "I saw the chickens run to you for grain!": "मैंने मुर्गियों को दाने के लिए तुम्हारी तरफ़ भागते देखा!",
    "Someone told me you fed the chickens.": "किसी ने बताया तुमने मुर्गियों को दाना दिया।",
    "I saw you balance those scales three times!": "मैंने तुम्हें तीन बार तराज़ू बराबर करते देखा!",
    "Word is you have a steady hand at the scales.": "सुना है तुम बिल्कुल सही तौलते हो।",
    "I saw you cutting rice. Those stalks were heavy!": "मैंने तुम्हें धान काटते देखा। कितनी भारी बालियाँ थीं!",
    "I heard you helped with the rice harvest.": "सुना तुमने धान की कटाई में हाथ बँटाया।",
    "I saw you join the dancers. You kept up!": "मैंने तुम्हें सबके साथ नाचते देखा। खूब ताल मिलाई!",
    "I heard about your steps at the drums.": "ढोल पर तुम्हारे नाच की बात सुनी।",
    "Meet by the ring": "घेरे के पास मिलें",
    "See the bull’s ears turn? That’s the moment to watch.": "बैल के कान मुड़ते देखे? उसी पल पर नज़र रखना।",
    "We watched the bull turn.": "हमने साथ में बैल को मुड़ते देखा।",
    "Meet at the pump": "पंप पर मिलें",
    "Listen. Each pot makes a different note. Try tapping out a beat!": "सुनो। हर घड़े का अलग सुर है। ताल बजाकर देखो!",
    "We made a tune with the water pots.": "हमने पानी के घड़ों से धुन बनाई।",
    "Meet at the market": "बाज़ार में मिलें",
    "Look at this tiny seed. Imagine carrying the pumpkin home!": "ये नन्हा सा बीज देखो। सोचो, इतना बड़ा कद्दू घर कैसे ले जाओगे!",
    "We picked out pumpkin seeds together.": "हमने साथ में कद्दू के बीज चुने।",
    "Over here! I saved you a place.": "इधर! तुम्हारे लिए जगह रखी है।",
    "Johar! I was hoping you’d come by.": "जोहार! तुम्हारा ही इंतज़ार था।",
    "Johar, my friend!": "जोहार, मेरे दोस्त!",
    "At the drums": "ढोल के पास",
    "Waiting for you": "तुम्हारा इंतज़ार",
    "On the way": "रास्ते में",
    "Last visit": "पिछली मुलाक़ात",
    "Find": "ढूँढो",
    "Cancel meeting": "मुलाक़ात रद्द करो",
    "I’ll come after the rain.": "बारिश रुकते ही मिलते हैं।",
    "I’ll finish here and meet you.": "ये काम पूरा करके मिलते हैं।",
    "Around the village": "गाँव में",
    "Talk for a heart each day. Arrange a meeting and talk there for one more.": "हर दिन बात करके एक दिल पाओ। मिलने की जगह तय करो और वहाँ बात करके एक और दिल पाओ।",
    "Listen for the swish between strokes. That’s where we used to breathe.": "दो वारों के बीच सरसराहट सुनना। वहीं हम साँस लेते थे।",
    "Take the place beside the last dancer. I’ll listen from here.": "आख़िरी नर्तक के बगल में जगह लेना। मैं यहीं से सुनूँगी।",
    "Auntie taught me the verses even my mother forgot. Now we sing them on the way to the pump.": "मौसी ने मुझे वे अंतरे भी सिखाए जो माँ भूल गई थीं। अब नल तक जाते हुए हम उन्हें गाते हैं।",
    "Dumni left her little drum here and went home without a word.": "दुमनी छोटा ढोल यहीं छोड़कर बिना कुछ बोले घर चली गई।",
    "Take the bowl with you. Even the shy one will come out for a drink.": "कटोरा साथ ले जाओ। शर्मीला कुत्ता भी पानी पीने बाहर आएगा।",
    "Pick up a handful of grain at the market. The hens know the sound of that basket.": "बाज़ार से मुट्ठी भर दाना ले लो। मुर्गियाँ उस टोकरी की आवाज़ पहचानती हैं।",
    "Dumni keeps fresh water in the shade for the hens now, too.": "अब दुमनी मुर्गियों के लिए भी छाँव में ताज़ा पानी रखती है।",
    "Maino took the hens back to her side of the yard. She needs some time.": "मायनो मुर्गियाँ आँगन के अपने हिस्से में ले गई। उसे थोड़ा समय चाहिए।",
    "Rupi’s at the pork stall. Look for the hanging scales behind the house.": "रूपी मांस की दुकान पर है। घर के पीछे लटकता तराज़ू देखो।",
    "Look for the woven mat at the Pitha kitchen. The plates are on the left.": "पीठा रसोई के दरवाज़े पर बुनी चटाई देखना। थालियाँ बाईं ओर हैं।",
    "Didi waits for me before she lifts the lid. I can smell the rice from the scales.": "दीदी ढक्कन उठाने से पहले मेरा इंतज़ार करती है। तराज़ू तक चावल की ख़ुशबू आती है।",
    "Rupi wants to eat by herself tonight. We can try again tomorrow.": "रूपी आज अकेले खाना चाहती है। कल फिर कोशिश करेंगे।",
    "Grandmother’s song": "नानी का गीत",
    "Dumni is Gogo’s niece and your cousin.": "दुमनी गोगो की भांजी है और तुम्हारी मौसेरी बहन।",
    "Your grandmother sang while she threshed rice. Dumni wants a faster ending. What shall we practise today?": "धान झाड़ते वक्त तुम्हारी नानी गाती थीं। दुमनी गीत का अंत तेज़ करना चाहती है। आज क्या आज़माएँ?",
    "I’ll cut paddy to her old beat.": "मैं उनकी पुरानी ताल पर धान काटूँगा।",
    "I heard your sickle keeping time. Auntie says that beat is enough. Where does my verse go?": "तुम्हारी हँसिया की ताल सुनी। मौसी कहती हैं इतनी ताल काफ़ी है। फिर मेरा अंतरा कहाँ आएगा?",
    "Sing your verse over the old beat.": "पुरानी ताल पर अपना अंतरा गाओ।",
    "Leave her song as she sang it.": "उनका गीत वैसा ही रहने दो।",
    "Golden sheaf": "सुनहरी बाली",
    "One swish of the sickle and Dumni came in singing. Your grandmother would have sung along.": "हँसिया की एक सरसराहट पर दुमनी गाने लगी। नानी भी साथ गातीं।",
    "I’ll try Dumni’s step with the dancers.": "मैं दुमनी का क़दम नाच में आज़माऊँगा।",
    "You picked up my step! But Auntie went quiet. Did we rush past the part she loved?": "तुमने मेरा क़दम सीख लिया! पर मौसी चुप हो गईं। क्या हमने उनका पसंदीदा हिस्सा जल्दी में छोड़ दिया?",
    "Let her sing first. Then we dance.": "पहले उन्हें गाने दो। फिर हम नाचेंगे।",
    "We only need the new step.": "हमें बस नया क़दम चाहिए।",
    "Dancing drum": "नाचता ढोल",
    "I sang the first line alone. Then you and Dumni shook the whole floor! Even the rice jars danced.": "पहली पंक्ति मैंने अकेले गाई। फिर तुमने और दुमनी ने पूरा फ़र्श हिला दिया! चावल के मटके तक नाचने लगे।",
    "I waited by the door humming the first line. I had to stop when my voice gave out.": "दरवाज़े पर पहली पंक्ति गुनगुनाते हुए इंतज़ार किया। गला बैठा तो रुकना पड़ा।",
    "That song belongs to both of us. I won’t sing it alone.": "वह गीत हम दोनों का है। मैं उसे अकेले नहीं गाऊँगी।",
    "I cut you off. Will you teach us both parts?": "मैंने तुम्हारी बात काटी। दोनों हिस्से सिखाओगी?",
    "I’ll bring the little drum to Gogo’s tomorrow. You start us off.": "कल गोगो के घर छोटा ढोल लाऊँगी। शुरुआत तुम करना।",
    "The first verse": "पहला अंतरा",
    "Dumni is here with the little drum. Shall we sing for your grandmother?": "दुमनी छोटा ढोल लाई है। तुम्हारी नानी के लिए गाएँ?",
    "Start the song": "गीत शुरू करो",
    "One more round, Auntie! This time I know where to come in.": "एक बार और, मौसी! इस बार मुझे पता है कहाँ से गाना है।",
    "Now when I sing the first line, Dumni always sings the next.": "अब मैं पहली पंक्ति गाती हूँ तो दूसरी दुमनी गाती है।",
    "A shady corner": "छाँव का कोना",
    "Your cousin Dumni shares a yard with Maino’s family.": "तुम्हारी मौसेरी बहन दुमनी और मायनो के परिवार का आँगन एक है।",
    "Maino and I have only one patch of shade. My dogs nap there and her hens want to scratch. Who goes first today?": "आँगन में बस एक जगह छाँव है। मेरे कुत्ते वहाँ सोते हैं और मायनो की मुर्गियाँ मिट्टी कुरेदती हैं। आज पहले किसकी बारी है?",
    "I’ll take water to the dogs.": "मैं कुत्तों को पानी दूँगा।",
    "The dogs drank well. My hens won’t go near those bowls. Where can they eat without a chase?": "कुत्तों ने खूब पानी पिया। मेरी मुर्गियाँ कटोरों के पास नहीं जातीं। वे कहाँ चैन से खाएँगी?",
    "Give the hens the shade at dawn.": "सुबह की छाँव मुर्गियों को दो।",
    "Keep the hens out of the yard.": "मुर्गियों को आँगन से बाहर रखो।",
    "Paw print": "पंजे का निशान",
    "The dogs waited until the last hen left. Then both tried to fit in the same bowl!": "कुत्तों ने आख़िरी मुर्गी के जाने तक इंतज़ार किया। फिर दोनों एक ही कटोरे में बैठने लगे!",
    "I’ll scatter grain for the hens.": "मैं मुर्गियों के लिए दाना बिखेरूँगा।",
    "I counted every hen at your feet. Dumni’s dogs sat in the sun. She won’t tell me, but I saw her face.": "तुम्हारे पास सारी मुर्गियाँ गिन लीं। दुमनी के कुत्ते धूप में बैठे थे। उसने कुछ नहीं कहा, पर मैंने उसका चेहरा देखा।",
    "Save the shade for dogs at noon.": "दोपहर की छाँव कुत्तों के लिए रखो।",
    "The hens should have it all day.": "सारा दिन मुर्गियों को ही मिलना चाहिए।",
    "Little hen": "नन्ही मुर्गी",
    "After the hens ate, the dogs rolled in the cool earth. Maino laughed so hard she dropped the grain scoop.": "मुर्गियों के खाने के बाद कुत्ते ठंडी मिट्टी में लोटे। मायनो इतना हँसी कि दाने की कटोरी गिर गई।",
    "I carried the pot and the grain myself. My shoulders still ache.": "घड़ा और दाना दोनों मुझे ही ढोने पड़े। कंधे अब तक दुख रहे हैं।",
    "We share that yard. I can’t agree to shut anyone out.": "आँगन हमारा साझा है। किसी को बाहर रखना मुझे मंज़ूर नहीं।",
    "I was unfair. Can we take turns?": "मैंने ठीक नहीं किया। बारी बाँट लें?",
    "Tomorrow I’ll bring a basket of flowers to Dumni. Come tie the first one to the water pot.": "कल दुमनी के पास फूलों की टोकरी लाऊँगी। पहला फूल घड़े पर तुम बाँधना।",
    "Flowers by the pump": "नल पर फूल",
    "Maino brought marigolds. Will you tie the first flower while I hold the pot?": "मायनो गेंदे के फूल लाई है। मैं घड़ा पकड़ती हूँ, पहला फूल तुम बाँधोगे?",
    "Tie the first flower": "पहला फूल बाँधो",
    "Look! A chick has fallen asleep between those two muddy paws.": "देखो! उन दो कीचड़ भरे पंजों के बीच एक चूज़ा सो गया।",
    "We still take turns in the yard. The dogs know the time better than I do.": "आँगन में अब भी बारी बाँटते हैं। कुत्तों को मुझसे बेहतर समय पता है।",
    "A third plate": "तीसरी थाली",
    "Rupi is Maino’s younger sister. She works at the scales.": "रूपी मायनो की छोटी बहन है। वह तराज़ू संभालती है।",
    "My sister Rupi and I eat on opposite sides of the market. I’d like one supper together. Can you help today?": "मेरी बहन रूपी और मैं बाज़ार के दो अलग कोनों में खाती हैं। एक शाम साथ खाना चाहती हूँ। आज मदद करोगे?",
    "I’ll pack three orders for Rupi.": "मैं रूपी के तीन ऑर्डर बाँध दूँगा।",
    "You freed my evening. But Maino promised I’d cook for everyone without asking me!": "तुमने मेरी शाम ख़ाली कर दी। पर मायनो ने बिना पूछे सबको कह दिया कि मैं खाना बनाऊँगी!",
    "Let Maino cook. You get the first plate.": "मायनो को बनाने दो। पहली थाली तुम्हारी।",
    "Maino promised. You should cook.": "मायनो ने वादा किया है। तुम्हीं बनाओ।",
    "Brass scales": "पीतल का तराज़ू",
    "I cooked. Rupi sat down first for once, and we finished our rice while it was still hot.": "मैंने खाना बनाया। आज रूपी पहले बैठी और हमने गर्मागर्म चावल खाए।",
    "I’ll plate pitha in the village kitchen.": "मैं रसोई में पीठा सजाऊँगा।",
    "Serve pitha in the Pitha kitchen": "पीठा रसोई में पीठा परोसो",
    "The pitha looks lovely. Maino wants a feast, but after a day at the scales I’d like one quiet meal.": "पीठा सुंदर लग रहा है। मायनो दावत चाहती है, पर दिन भर तौलने के बाद मुझे बस सुकून से खाना है।",
    "Just the three of us, then.": "तो बस हम तीनों।",
    "Everyone should come anyway.": "फिर भी सबको आना चाहिए।",
    "Pitha plate": "पीठे की थाली",
    "Three plates, three stools. Rupi told us a joke with her mouth full and nobody understood a word!": "तीन थालियाँ, तीन पीढ़े। रूपी ने मुँह भरे हुए चुटकुला सुनाया और किसी को एक शब्द समझ नहीं आया!",
    "I saved a place for you. By the time we closed the stalls the rice was cold.": "तुम्हारे लिए जगह रखी थी। दुकानें बंद होते-होते चावल ठंडा हो गया।",
    "I’m her sister, but I get a say in my own evening. Let’s talk another day.": "मैं उसकी बहन हूँ, पर अपनी शाम का फ़ैसला मैं करूँगी। किसी और दिन बात करें।",
    "I should have asked. What would you like?": "मुझे पूछना चाहिए था। तुम्हें क्या पसंद है?",
    "I’ll put out a third plate tomorrow at Maino’s stall. Come hungry!": "कल मायनो की दुकान पर तीसरी थाली लगाऊँगी। भूखे आना!",
    "Supper for three": "तीन लोगों की दावत",
    "Rupi’s here and the food is ready. Shall we sit down together?": "रूपी आ गई है, खाना तैयार है। साथ बैठें?",
    "Share the meal": "साथ खाना खाओ",
    "Keep that third plate, Didi. I want another evening like this.": "दीदी, तीसरी थाली रहने देना। मुझे ऐसी और शामें चाहिए।",
    "We close together now. There’s a third stool waiting for you.": "अब हम साथ दुकान बंद करती हैं। तीसरा पीढ़ा तुम्हारा इंतज़ार कर रहा है।",
    "Rupi": "रूपी",
    "Talk to Rupi": "रूपी से बात करो",
    "Ask about this story": "इस बारे में पूछो",
    "Still waiting for you": "अब भी इंतज़ार है",
    "Your promise for today": "आज का वादा",
    "Hear the other side": "दूसरा पक्ष सुनो",
    "Promise kept · talk tomorrow": "वादा निभाया · कल बात करो",
    "Make amends": "मनाओ",
    "Give it a day": "एक दिन रुक जाओ",
    "Celebration tomorrow": "कल जश्न है",
    "Made peace": "सुलह हो गई",
    "Celebrated together": "साथ जश्न मनाया",
    "Hung by your bed": "तुम्हारी खाट के पास टाँगा है",
    "I waited for you. I’m glad you came through, but I need a little time.": "मैंने इंतज़ार किया। अच्छा लगा कि तुमने काम कर दिया, पर मुझे थोड़ा समय दो।",
    "I kept you waiting. I’m sorry.": "मैंने तुम्हें इंतज़ार कराया। माफ़ करना।",
    "I know you finished the work. Can I count on you next time?": "मुझे पता है तुमने काम पूरा किया। अगली बार तुम पर भरोसा कर सकती हूँ?",
    "I’m Rupi. My sister Maino sells the rice. I weigh the orders here.": "मैं रूपी हूँ। मेरी बहन मायनो चावल बेचती है। मैं यहाँ सामान तौलती हूँ।",
    "Family stories": "परिवार की कहानियाँ",
    "Choose the story title while talking. Keep your promise today and visit the next person tomorrow.": "बात करते समय कहानी का नाम चुनो। आज वादा निभाओ और कल अगले व्यक्ति से मिलो।",
    "Tap outside to leave": "जाने के लिए बाहर छुओ",
    "Choose a number or press E to leave": "नंबर चुनो या जाने के लिए ई दबाओ",
    'Stick to ride · Brake in a turn to drift':'स्टिक से चलाओ · मोड़ पर ब्रेक लगाकर ड्रिफ्ट करो',
    'WASD to ride · Space in a turn to drift · E to park':'WASD से चलाओ · मोड़ पर Space से ड्रिफ्ट करो · E से उतरो',
    'BALL': 'गेंद', 'KICK': 'किक', 'RESET': 'वापस', 'GOAL': 'गोल',
    'Tap to kick, hold to lob': 'किक के लिए दबाएँ, ऊँचा मारने के लिए दबाए रखें',
    'Set a goal, hold to pack up': 'गोल लगाएँ, खेल समेटने के लिए दबाए रखें',
    'Ball packed away': 'गेंद रख दी',
    'Walk to dribble. Tap to kick, hold to lob. Tap the flags to set a goal.': 'चलकर गेंद बढ़ाएँ। किक के लिए दबाएँ, ऊँचा मारने के लिए दबाए रखें। झंडों से गोल लगाएँ।',
    'Walk to dribble. B kicks, hold B to lob. G sets a goal.': 'चलकर गेंद बढ़ाएँ। B से किक मारें, ऊँचा मारने के लिए B दबाए रखें। G से गोल लगाएँ।',
    'Find a wider space for the goal': 'गोल के लिए खुली जगह ढूँढें',
    'Score from either side. Hold the flags to pack up.': 'दोनों ओर से गोल करें। खेल समेटने के लिए झंडे दबाए रखें।',
    'Score from either side. Hold G to pack up.': 'दोनों ओर से गोल करें। खेल समेटने के लिए G दबाए रखें।',
    'Return pass · #': 'वापसी पास · #', 'Bank shot · #': 'टकराकर गोल · #', 'Goal · #': 'गोल · #',
    "Explore interiors": "घरों और दुकानों में घूमें",
    "Choose a door and follow the arrow to its woven mat.": "एक दरवाज़ा चुनो। तीर के पीछे चलकर उसकी चटाई तक पहुँचो।",
    "Work on the left, talk to your host or leave by the door on the right.": "बाईं ओर काम करो, मेज़बान से बात करो या दाईं ओर के दरवाज़े से बाहर जाओ।",
    "Collect or deliver": "सामान लो या पहुँचाओ",
    "Marigold house": "गेंदे वाला घर",
    "Drum workshop": "ढोल की कार्यशाला",
    "Pitha kitchen": "पीठे की रसोई",
    "Red clay workshop": "लाल मिट्टी की कार्यशाला",
    "Paddy store": "धान का भंडार",
    "Indigo loom": "नीला करघा",
    "Market house": "बाज़ार वाला घर",
    "Sal tree house": "साल वाला घर",
    "River pottery": "नदी किनारे का कुम्हारघर",
    "Boatman’s house": "नाविक का घर",
    "Net workshop": "जाल की कार्यशाला",
    "Riverside kitchen": "नदी किनारे की रसोई",
    "Reed house": "सरकंडे का घर",
    "Hill loom": "पहाड़ी करघा",
    "Tamak workshop": "टमाक की कार्यशाला",
    "Weaver’s house": "बुनकर का घर",
    "Seed house": "बीज घर",
    "Terracotta workshop": "पकी मिट्टी की कार्यशाला",
    "Hill kitchen": "पहाड़ी रसोई",
    "Sunset house": "साँझ का घर",
    "Shawl workshop": "शाल की कार्यशाला",
    "Summit house": "चोटी का घर",
    "West granary": "पश्चिम की कोठी",
    "Hillside pottery": "पहाड़ी कुम्हारघर",
    "Produce shop": "उपज की दुकान",
    "Pork shop": "सूअर के मांस की दुकान",
    "Clay pot shop": "मिट्टी के बर्तनों की दुकान",
    "Cloth shop": "कपड़े की दुकान",
    "FOLD": "तह करो",
    "Change the quilt": "रज़ाई बदलो",
    "Try the drums": "ढोल बजाकर देखो",
    "Paint a clay pot": "मिट्टी का घड़ा रंगो",
    "WEAVE": "बुनो",
    "Weave a stripe": "एक पट्टी बुनो",
    "Your stripe is still there on the loom.": "करघे पर तुम्हारी बुनी पट्टी अब भी है।",
    "MEND": "जोड़ो",
    "Mend the net": "जाल की मरम्मत करो",
    "Your knots held through the morning catch!": "सुबह मछली पकड़ते समय तुम्हारी गाँठें खूब टिकीं!",
    "SORT": "छाँटो",
    "Sort the grain": "अनाज छाँटो",
    "SERVE": "परोसो",
    "Plate the pitha": "पीठा परोसो",
    "The plates you chose are still on the table.": "तुम्हारी चुनी थालियाँ अब भी मेज़ पर हैं।",
    "Our village": "हमारा गाँव",
    "Gogo’s garden": "गोगो की बगिया",
    "Clay pots by the door": "दरवाज़े पर मिट्टी के गमले",
    "Marigolds in bloom": "गेंदे के फूल खिल गए",
    "A flowering doorway": "फूलों से सजा दरवाज़ा",
    "Harvest a crop or gather a sheaf": "फ़सल काटो या धान का एक पूला बाँधो",
    "Unlock a second plot": "दूसरी क्यारी खोलो",
    "Finish both favours for Gogo": "गोगो के दोनों काम पूरे करो",
    "Rest stops for the dogs": "कुत्तों के आराम की जगह",
    "Water bowls for both dogs": "दोनों कुत्तों के लिए पानी के कटोरे",
    "Woven sleeping mats": "सोने के लिए बुनी चटाइयाँ",
    "Shady roofs and a wagging welcome": "छाँव वाली छतें और पूँछ हिलाकर स्वागत",
    "Finish both favours for Dumni": "दुमनी के दोनों काम पूरे करो",
    "Maino’s stall": "मायनो की दुकान",
    "A new woven counter cloth": "दुकान की मेज़ पर नया बुना कपड़ा",
    "Baskets of fresh produce": "ताज़ी उपज से भरी टोकरियाँ",
    "A new canopy and a daily maize seed": "नई छत और रोज़ मक्के का एक बीज",
    "Sell a crop at the market": "बाज़ार में फ़सल बेचो",
    "Finish both favours for Maino": "मायनो के दोनों काम पूरे करो",
    "Maino’s seed basket": "मायनो की बीजों की टोकरी",
    "Come back tomorrow": "कल फिर आना",
    "Take a free maize seed": "मक्के का एक बीज मुफ़्त लो",
    "Maize seed": "मक्के का बीज",
    "Next change": "अगला बदलाव",
    "Every house now has a garland": "अब हर घर में फूलों की माला है",
    "Tap a task for directions. Finish all nine to hang flowers at every door.": "रास्ता देखने के लिए किसी काम पर टैप करो। सभी नौ काम पूरे करने पर हर दरवाज़े पर फूल सजेंगे।",
    "Did you see the flowers over our door? I saved seed from the brightest ones.": "हमारे दरवाज़े पर फूल देखे? सबसे चटकीले फूलों के बीज मैंने रख लिए हैं।",
    "They used to hide from the sun. Now they lie under their roofs and wag when you pass!": "पहले वे धूप से छिपते थे। अब अपनी छत के नीचे लेटे रहते हैं और तुम्हें देखकर पूँछ हिलाते हैं!",
    "Your harvest helped us put up that canopy. Take a maize seed from my basket each day.": "तुम्हारी फ़सल की मदद से हमने यह छत लगाई। मेरी टोकरी से रोज़ मक्के का एक बीज ले जाना।",
    "Gogo": "गोगो",
    "At home": "घर में",
    "Come sit by me. Can you smell the rice toasting?": "मेरे पास आकर बैठो। भुनते चावल की खुशबू आ रही है?",
    "There you are! I kept your place by the fire.": "आ गए! चूल्हे के पास तुम्हारी जगह रखी है।",
    "The golden stalks past the houses are ready for your sickle.": "घरों के पार धान की सुनहरी बालियाँ कटने को तैयार हैं।",
    "Cut ripe paddy in the fields": "खेत में पका धान काटो",
    "Your grandmother used to smell the first rice before she ground it. Will you cut some golden paddy and come tell me how it smells?": "तुम्हारी नानी नए चावल को पीसने से पहले सूँघती थीं। थोड़ा सुनहरा धान काटकर आओगे? मुझे बताना कैसी खुशबू है।",
    "Sweet as the first rain, isn’t it? Your grandmother said just the same.": "पहली बारिश जैसी मीठी, है न? तुम्हारी नानी भी यही कहती थीं।",
    "We remembered the smell of the first rice.": "हमने नए चावल की खुशबू याद की।",
    "Listen for the drums. Step into the line and dance with them!": "ढोल सुनो। कतार में लगकर सबके साथ नाचो!",
    "Join the dancers by the drums": "ढोल के पास सबके साथ नाचो",
    "She taught me a step before I was tall enough to see over the drum. Join the dancers for me, then come home.": "जब मैं ढोल से भी छोटी थी, तभी उन्होंने मुझे एक चाल सिखाई थी। मेरी ख़ातिर थोड़ा नाचकर घर आओगे?",
    "I knew that step was yours. I could hear you keeping time all the way from here!": "मैंने तुम्हारी चाल पहचान ली। यहाँ तक तुम्हारे पैरों की ताल सुनाई दे रही थी!",
    "You danced your grandmother’s step.": "तुमने नानी की चाल पर नृत्य किया।",
    "You still tap that step with your heel when you sit down. Just like her.": "बैठे हुए भी तुम एड़ी से वही ताल देते हो। बिल्कुल उनकी तरह।",
    "Listen to the pestle. Two quick beats, one slow. That’s how we learnt the dance.": "मूसल की आवाज़ सुनो। दो तेज़ चोटें, एक धीमी। हमने ऐसे ही नाचना सीखा था।",
    "Dumni": "दुमनी",
    "Johar! I’m Dumni. Two little noses follow my water pot around the square.": "जोहार! मैं दुमनी हूँ। चौक में दो नन्ही नाकें मेरे घड़े के पीछे लगी रहती हैं।",
    "I know those footsteps. So do the dogs!": "मैंने तुम्हारी आहट पहचान ली। कुत्तों ने भी!",
    "Give a dog water": "किसी कुत्ते को पानी पिलाओ",
    "Will you take a bowl to one of the dogs? Come back and tell me which one drank.": "एक कटोरा पानी किसी कुत्ते को पिला आओगे? लौटकर बताना किसने पिया।",
    "Every drop gone? That one always gets to the bowl first.": "एक बूँद भी नहीं बची? वह हमेशा कटोरे तक पहले पहुँचता है।",
    "You shared Dumni’s water with a thirsty dog.": "तुमने दुमनी के घड़े से एक प्यासे कुत्ते को पानी पिलाया।",
    "Try a scratch behind the ears. The shy one is by the other side of the square.": "कान के पीछे सहलाकर देखो। शर्मीला वाला चौक के उस पार है।",
    "Pet the other dog": "दूसरे कुत्ते को दुलारो",
    "The other one hangs back. Could you give that one a scratch and tell me if the tail wags?": "दूसरा थोड़ा पीछे रहता है। उसे सहलाकर आओगे? बताना उसने पूँछ हिलाई या नहीं।",
    "A wag! It took me a whole season to earn one. You’ve made a friend.": "पूँछ हिलाई! मुझे तो एक पूरा मौसम लगा था। तुम्हारा एक दोस्त बन गया।",
    "The shy dog wagged its tail for you.": "शर्मीले कुत्ते ने तुम्हें देखकर पूँछ हिलाई।",
    "Both dogs waited for you at the pump this morning. Even the shy one!": "आज सुबह दोनों कुत्ते नल पर तुम्हारा इंतज़ार कर रहे थे। शर्मीला वाला भी!",
    "Remember that first little wag? Now I have to hold my pot with both hands when they see you.": "याद है पहली बार उसने ज़रा सी पूँछ हिलाई थी? अब तो तुम्हें देखते ही वे ऐसे उछलते हैं कि घड़ा दोनों हाथों से पकड़ना पड़ता है।",
    "Maino": "मायनो",
    "I’m Maino. See the holes in my grain sack? Little beaks!": "मैं मायनो हूँ। मेरी अनाज की बोरी में छेद देखे? नन्ही चोंचों का काम है!",
    "I was hoping you’d stop by my stall again.": "मुझे आस थी कि तुम फिर मेरी दुकान पर आओगे।",
    "Here’s a handful of grain. Scatter it where the chickens can see you.": "लो, मुट्ठी भर दाना। जहाँ मुर्गियों को दिखे वहाँ बिखेर दो।",
    "Can you lead the chickens away from my sacks? Scatter some grain in the yard, then come back to my stall.": "मुर्गियों को मेरी बोरियों से दूर ले जाओगे? आँगन में दाना बिखेरकर मेरी दुकान पर लौट आना।",
    "A whole morning without a single beak in the rice. Now I can finish my work!": "पूरी सुबह चावल में एक भी चोंच नहीं पड़ी। अब मैं अपना काम पूरा कर सकती हूँ!",
    "You drew the chickens away from Maino’s sacks.": "तुम मुर्गियों को मायनो की बोरियों से दूर ले गए।",
    "Look for the hanging scales behind the house. My sister needs three orders packed.": "घर के पीछे लटकता तराज़ू ढूँढो। मेरी बहन को तीन ऑर्डर बाँधने हैं।",
    "Pack three orders at the pork stall": "मांस की दुकान पर तीन ऑर्डर बाँधो",
    "My sister is alone at the pork stall. Will you weigh three orders for her and let me know when you’re done?": "सूअर के मांस की दुकान पर मेरी बहन अकेली है। उसके लिए तीन ऑर्डर तौलकर मुझे बताओगे?",
    "She made it home in time to eat with me. We haven’t sat down together in days.": "वह वक़्त पर घर आ गई। कितने दिनों बाद हमने साथ बैठकर खाना खाया!",
    "You gave the sisters time to share a meal.": "तुम्हारी मदद से बहनें साथ बैठकर खा सकीं।",
    "We set out a third plate today. There’s always room for you at our table.": "आज हमने तीसरी थाली भी रख दी। हमारे साथ खाने के लिए तुम्हारी जगह हमेशा है।",
    "My sister says nobody balances those scales as quickly as you. I think she misses you.": "मेरी बहन कहती है तुमसे तेज़ कोई नहीं तौलता। लगता है उसे तुम्हारी याद आती है।",
    "Close friend": "पक्का दोस्त",
    "Friend": "दोस्त",
    "Familiar": "जान-पहचान",
    "Say hello": "जोहार कहो",
    "Try the other dog": "दूसरे कुत्ते के पास जाओ",
    "Go back and talk": "लौटकर बात करो",
    "Neighbours": "पड़ोसी",
    "Friendships and favours": "दोस्ती और मदद",
    "Visit each day for a heart. Help someone and return for two more.": "रोज़ मिलने पर एक दिल। मदद करके लौटने पर दो और मिलेंगे।",
    "Visit": "मिलने जाओ",
    "Show task": "काम का रास्ता",
    "Talk to Maino": "मायनो से बात करो",
    "No ripe paddy left here today": "आज यहाँ पका धान नहीं बचा",
    "Did you cut any of that paddy we saw?": "वह धान काटा जो हमने देखा था?",
    "Back for another soaking at the pump?": "फिर नल पर भीगने आए हो?",
    "Remember those pumpkin seeds? Still looking for a plot!": "कद्दू के बीज याद हैं? अभी भी क्यारी की तलाश है!",
    "Remember when we sheltered under the eaves together?": "याद है हम साथ में छप्पर के नीचे बारिश से बचे थे?",
    "I saved you a seat by the ring.": "अखाड़े के पास तुम्हारे बैठने की जगह रखी है।",
    "Have you tried that trick with the bull’s feet yet?": "बैल के पैरों वाली तरकीब आज़माई क्या?",
    "Look for a sleepy dog in the square. You can put the bowl right by its nose.": "चौक में ऊँघते कुत्ते को ढूँढो। कटोरा उसकी नाक के पास रख देना।",
    "Water carrier": "पानी लाने वाली",
    "Village dogs": "गाँव के कुत्ते",
    "Water a dog · +3": "कुत्ते को पानी दो · +3",
    "Pork stall": "सूअर के मांस की दुकान",
    "Weigh orders · +6": "सामान तौलो · +6",
    "Yard chickens": "आँगन की मुर्गियाँ",
    "Grain at the market": "बाज़ार से दाना",
    "Feed chickens · +3": "मुर्गियों को दाना दो · +3",
    "Done today · play again": "आज पूरा हुआ · फिर खेलो",
    "Find the chickens": "मुर्गियाँ ढूँढो",
    "Take free grain": "मुफ़्त दाना लो",
    "Still got the water? Either dog will be glad of it.": "पानी अभी भी तुम्हारे पास है? किसी भी कुत्ते को पिला दो।",
    "I saw that wet nose! Here, take a little more water.": "मैंने उसकी गीली नाक देखी! लो, थोड़ा और पानी ले जाओ।",
    "My pot is full. Take a bowl of water to one of the dogs in the square.": "मेरा घड़ा भर गया है। चौक में किसी एक कुत्ते को कटोरा भर पानी दे आओ।",
    "Neighbour": "पड़ोसी",
    "Hold out that grain. You can get quite close before they scatter.": "दाना हाथ में रखो। मुर्गियाँ भागें उससे पहले तुम उनके काफ़ी पास पहुँच सकते हो।",
    "The dogs are thirsty. Look for the woman with the water pot near the pump.": "कुत्ते प्यासे हैं। नल के पास घड़ा लिए औरत को ढूँढो।",
    "Hear that chopping? The seller behind the house needs a hand with the scales.": "काटने की आवाज़ सुनी? घर के पीछे दुकान पर तौलने में मदद चाहिए।",
    "WEIGH": "तौलो",
    "Help at the pork stall": "मांस की दुकान पर मदद करो",
    "Talk to the water carrier": "घड़ा लिए औरत से बात करो",
    "GIVE": "दो",
    "Give the dog water": "कुत्ते को पानी दो",
    "Pet the dog": "कुत्ते को दुलारो",
    "The dog leans in for another scratch": "कुत्ता और दुलार पाने के लिए पास झुकता है",
    "A drink for the dog": "कुत्ते को पानी पिलाया",
    "Scatter grain for the chickens": "मुर्गियों के लिए दाना बिखेरो",
    "The chickens are pecking": "मुर्गियाँ दाना चुग रही हैं",
    "Talk to a neighbour": "पड़ोसी से बात करो",
    "Three orders packed!": "तीन ऑर्डर बाँध दिए!",
    "# g": "# ग्राम",
    "Balanced!": "बराबर!",
    "Remove weight": "बाट हटाओ",
    "Add weight": "बाट रखो",
    "Replay": "फिर खेलो",
    "Pack order": "ऑर्डर बाँधो",
    "Pitha": "पीठा",
    "Daring dodge": "जांबाज़ बचाव",
    "Combo": "लगातार",
    "Snatch a pitha at the post": "खूँटे से एक पीठा झपटो",
    "Wave the hide and dodge a close charge": "खाल लहराओ और पास आती टक्कर से बचो",
    "Snatch three pitha without getting hit": "बिना टक्कर खाए लगातार तीन पीठा झपटो",
    "Beat your best of # with this animal": "इस जानवर के साथ अपना # अंक का रिकॉर्ड तोड़ो",
    "# of # stamps": "# / # मुहरें",
    "Earned": "मिल गई",
    "Not yet earned": "अभी बाकी है",
    "Next": "अगला लक्ष्य",
    "Wait": "रुको",
    "To the post": "खूँटे की ओर",
    "Press E": "E दबाओ",
    "New best!": "नया रिकॉर्ड!",
    "points": "अंक",
    "best": "रिकॉर्ड",
    "pitha": "पीठा",
    "Play again": "फिर खेलो",
    "Share score": "अंक साझा करो",
    "Back to village": "गाँव लौटो", "Go to the village": "गाँव चलो", "First the bull, then the village": "पहले बैल, फिर गाँव",
    "More opens every day you play.": "हर दिन खेलने पर और खुलेगा।", "Show everything": "सब दिखाओ",
    "Menu": "मेन्यू",
    "Calf": "बछड़ा",
    "Herder": "चरवाहा",
    "Drum Beater": "ढोल वादक",
    "Bull Tamer": "बैल का उस्ताद",
    "Khuntau Hero": "खूँटाउ का नायक",
    "Sohrai Legend": "सोहराय का दिग्गज",
    "# more to": "अंक और पाएँ तो",
    "Top rank. Legend of the ring.": "सबसे ऊँचा दर्जा। मैदान के दिग्गज।",
    "Play for your village: choose it": "अपने गाँव के लिए खेलो। गाँव चुनो",
    "Remind me every evening": "हर शाम याद दिलाओ",
    "Your name": "तुम्हारा नाम",
    "Add your name to go on today's board": "आज की सूची में आने के लिए अपना नाम लिखो",
    "come back tomorrow for day #": "कल #वें दिन फिर आना",
    'MOTO':'बाइक', 'CYCLE':'साइकिल', 'PARK':'उतरो', 'BRAKE':'ब्रेक',
    'Ride the motorcycle':'बाइक चलाओ', 'Ride the bicycle':'साइकिल चलाओ', 'Get off here':'यहाँ उतरो',
    'Stick to ride · BRAKE to stop':'स्टिक से चलाओ · ब्रेक से रोको',
    'WASD to ride · Space to brake · E to park':'WASD से चलाओ · Space से रोको · E से उतरो',
    'DANCE': 'नाचो', 'Join the dancers': 'साथ में नाचो',
    "BOWL": "फेंको",
    "Festivals": "उत्सव",
    "Baha": "बाहा",
    "Karam": "करम",
    "Tusu": "टुसू",
    "Follow the flower trail": "फूलों की राह पर चलें",
    "Echo the drum rhythm": "ढोल की ताल दोहराएँ",
    "Decorate a paper tower": "कागज़ की मीनार सजाएँ",
    "Flowers": "फूल",
    "GATHER": "बटोरें",
    "Left": "बाएँ",
    "Right": "दाएँ",
    "Vermilion": "सिंदूरी",
    "Gold": "सुनहरा",
    "Teal": "फ़िरोज़ी",
    "Finish": "पूरा करें",
    "Undo": "वापस लें",
    "Choose a colour": "रंग चुनें",
    "Try again": "फिर कोशिश करें",
    "Festival complete": "उत्सव पूरा हुआ",
    "End trail": "राह छोड़ें",
    "Last design": "पिछली सजावट",
    "Listen": "सुनें",
    "Home village": "अपना गाँव",
    "River village": "नदी का गाँव",
    "Hill village": "पहाड़ी गाँव",
    "Clay pots": "मिट्टी के घड़े",
    "Woven cloth": "बुना कपड़ा",
    "COLLECT": "ले लो",
    "DELIVER": "पहुँचाओ",
    "TRAVEL": "यात्रा",
    "My house": "मेरा घर",
    "Decorate": "सजाएँ",
    "Bed": "खाट",
    "Rug": "दरी",
    "Wall": "दीवार",
    "Floor": "फ़र्श",
    "Rope bed": "रस्सी की खाट",
    "Sunrise quilt": "सुबह की रजाई",
    "Indigo quilt": "नीली रजाई",
    "Bare floor": "बिना दरी",
    "Leaf weave": "हरी दरी",
    "Harvest diamonds": "हीरे वाली दरी",
    "Plain wall": "सादी दीवार",
    "Marigolds": "गेंदे की माला",
    "Festival pennants": "रंगीन झंडियाँ",
    "Earth": "मिट्टी",
    "Clay tiles": "मिट्टी की टाइलें",
    "Painted tiles": "रंगीन टाइलें",
    "In use": "लगा है",
    "Buy and use": "खरीदकर लगाएँ",
    "Use": "लगाएँ",
    "Preview": "झलक",
    "Owned": "अपना",
    "Sell crops at the market for coins": "सिक्कों के लिए बाज़ार में फ़सल बेचें",
    "Saved": "सहेजा गया",
    "Could not save. Try again.": "सहेज नहीं पाए। फिर कोशिश करें।",
    "Turn your phone sideways to play in landscape": "खेलने के लिए फ़ोन को आड़ा करें",
    "Roll the ball · step sideways to aim": "गेंद लुढ़काओ · निशाने के लिए बगल में चलो",
    "LIFT": "उठाओ",
    "Stand the pot up": "घड़ा सीधा करो",
    "Ready for another roll": "फिर से खेलो",
    "Knock down three pots. Move sideways behind the ball to aim.": "तीन घड़े गिराओ। निशाना लगाने के लिए गेंद के पीछे दाएँ या बाएँ चलो।",
    "All three down!": "तीनों गिर गए!",
    "Try the other side": "दूसरी तरफ़ आज़माओ",
    "PUMP": "चलाओ",
    "Fill the bucket": "बाल्टी भरो",
    "SPLASH": "छींटे",
    "Splash the water": "पानी उछालो",
    "Bucket full": "बाल्टी भर गई",
    "FEED": "खिलाओ",
    "Give grass to the goat": "बकरी को घास खिलाओ",
    "Grass for a goat": "बकरी के लिए घास",
    "The goat is following you": "बकरी तुम्हारे पीछे चल रही है",
    "PET": "दुलारो",
    "Pet the goat": "बकरी को दुलारो",
    "Cut some grass to feed the goat": "बकरी को खिलाने के लिए घास काटो",

    'ENTER': 'अंदर', 'DRINK': 'पियो', 'EAT': 'खाओ', 'REST': 'आराम', 'TALK': 'बात', 'GO OUT': 'बाहर', 'RING': 'खेलो', 'Play a round at the khunt': 'खूँटे पर एक दौर खेलो', 'PAINT': 'रंगो', 'CHOOSE': 'चुनो', 'OIL': 'तेल', 'GARLAND': 'माला', 'BEAT': 'बजाओ', 'START': 'शुरू', 'SHOOT': 'तीर', 'FISH': 'मछली', 'SING': 'गाओ',
    'Go into the house': 'घर के अंदर जाओ', 'Drink the handi': 'हँड़िया पियो', 'Eat a pitha': 'पीठा खाओ', 'Rest on the khatia': 'खटिया पर आराम करो', 'Talk to Gogo': 'गोगो से बात करो', 'Go outside': 'बाहर जाओ', 'Paint the wall': 'दीवार रंगो', 'Talk to the Majhi': 'माझी से बात करो',
    'Choose the animal': 'जानवर चुनो', 'Oil the horns': 'सींगों पर तेल लगाओ', 'Garland and paddy sheaves': 'माला और धान की बालियाँ पहनाओ', 'Beat the tamak': 'तामाक बजाओ', 'Drum freely': 'मन से बजाओ', 'Start the Khuntau': 'खुंटाउ शुरू करो',
    'Shoot at the target': 'निशाने पर तीर चलाओ', 'Fish in the pond': 'तालाब में मछली पकड़ो', 'Join the Sarpa enej': 'सरपा एनेज में शामिल हो',
    'Handi!': 'हँड़िया!', 'You feel strong': 'ताक़त आ गई', 'The plate is empty. Gogo will make more tomorrow.': 'थाली खाली है। गोगो कल और बनाएगी।', 'Pitha!': 'पीठा!', 'Sweet rice cake': 'चावल की मीठी रोटी', 'You rest a while': 'थोड़ा आराम किया',
    'One more to paint': 'एक और रंगना है', '# more to paint': '# और रंगने हैं', 'Oiled': 'तेल लग गया', 'The horns shine': 'सींग चमक रहे हैं', 'Garlanded': 'माला पहना दी', 'Marigolds and paddy sheaves': 'गेंदे के फूल और धान की बालियाँ',
    'Play anything. The village follows your hands.': 'कुछ भी बजाओ। गाँव तुम्हारे हाथों के पीछे चलता है।', 'The village is dancing!': 'गाँव नाच रहा है!', 'The beat is yours': 'ताल तुम्हारी है', 'Need #. Try again': '# चाहिए। फिर कोशिश करो',
    /* speeches (voices.js: SPEECH) and the notes beside them */ 'Um Hilok.': 'उम हिलोक।', 'Dakay Din.': 'दाकाय दिन।', 'Khuntau.': 'खुंटाउ।', 'Good morning!': 'सुप्रभात!', 'The sun is rising.': 'सूरज निकल रहा है।', 'Come outside.': 'बाहर आओ।', 'The wall is white.': 'दीवार सफ़ेद है।', 'Look there, your friend is waiting for you.': 'वहाँ देखो, तुम्हारा दोस्त तुम्हारी राह देख रहा है।', 'Here, drink this.': 'लो, यह पियो।', 'Drink slowly.': 'धीरे-धीरे पियो।', 'Eat slowly.': 'धीरे-धीरे खाओ।', 'Thank you, dear.': 'शुक्रिया, मेरे दुलारे।', 'I love you.': 'मैं तुमसे प्यार करती हूँ।', 'Sit down!': 'बैठो!', 'My eyes watered.': 'मेरी आँखों में पानी आ गया।', 'Good job!': 'शाबाश!', 'Bring it home.': 'इसे घर ले आओ।', 'It smells good!': 'बढ़िया खुशबू आ रही है!', 'I’m a good cook.': 'मेरे हाथ का खाना बढ़िया होता है।', 'Welcome to our village.': 'हमारे गाँव में स्वागत है।', 'Animals are our friends.': 'जानवर हमारे दोस्त हैं।', 'Respect animals.': 'जानवरों की इज़्ज़त करो।', 'Cows have horns.': 'गायों के सींग होते हैं।', 'Choose carefully.': 'सोच-समझकर चुनो।', 'Bring oil and turmeric.': 'तेल और हल्दी लाओ।', 'Work slowly.': 'धीरे-धीरे काम करो।', 'The village needs your help.': 'गाँव को तुम्हारी मदद चाहिए।', 'We hear music.': 'हमें गाना सुनाई दे रहा है।', 'Everybody danced.': 'सब नाचे।', 'The monkey dances for money.': 'बंदर पैसे के लिए नाचता है।', 'The monkey cannot sit still.': 'बंदर चुपचाप नहीं बैठ सकता।', 'Listen carefully.': 'ध्यान से सुनो।', 'Start now.': 'अब शुरू करो।', 'Get ready.': 'तैयार हो जाओ।', 'I fell.': 'मैं गिर गया था।', 'Even monkeys fall from trees.': 'बंदर भी पेड़ से गिरते हैं।', 'The whole village was there.': 'पूरा गाँव वहाँ था।', 'Go and rest.': 'जाओ, आराम करो।', 'Remember my words!': 'मेरी बात याद रखना!', 'Shameful!': 'शर्म की बात है!', 'Wrong!': 'ग़लत!', 'Nobody listens.': 'कोई नहीं सुनता।', 'Go.': 'जाओ।', 'Come and see.': 'आकर देखो।', 'I went fishing.': 'हम मछली पकड़ने गए थे।', 'We planted rice.': 'हमने धान रोपा।', 'Birds love rice.': 'चिड़ियों को चावल पसंद है।', 'I made clothes.': 'मैंने कपड़े बनाए।', 'I love the colour scarlet!': 'मुझे लाल रंग बहुत पसंद है!', 'Prices are going up.': 'दाम बढ़ रहे हैं।', 'Money talks.': 'पैसा बोलता है।', 'The dog wants meat.': 'कुत्ते को मांस चाहिए।', 'I only drink water.': 'हम तो बस पानी पीते हैं।', 'Stop wasting water.': 'पानी बर्बाद मत करो।', 'It is raining.': 'बारिश हो रही है।', 'I can’t sit still for very long.': 'मुझसे ज़्यादा देर चुपचाप नहीं बैठा जाता।', 'Come again.': 'फिर आना।', 'The quilt you picked is still on the bed.': 'तुम्हारी चुनी रज़ाई अब भी बिस्तर पर है।', 'They heard your rhythm all the way to the square.': 'तुम्हारी थाप चौक तक सुनाई दी।', 'Your painted band is still on the pot.': 'घड़े पर तुम्हारी रंगी पट्टी अब भी है।', 'Your seed bowls are kept for planting.': 'तुम्हारे बीजों के कटोरे बुआई के लिए रखे हैं।', 'Take the grain and scatter it near the chickens.': 'दाने लो और मुर्गियों के पास बिखेरो।',
    /* what the villagers say in passing and the ring's crowd shouts (voices.js) */ 'Have you eaten?': 'खाना खाया?', 'Show him the dried hide!': 'उसे सूखी खाल दिखाओ!', 'First, keep the festival.': 'पहले त्योहार मनाओ।', 'Paint on the walls.': 'दीवारों पर रंग।', 'Alpana at the door.': 'दरवाज़े पर अल्पना।', 'Five days.': 'पाँच दिन।', 'Where are you going?': 'कहाँ जा रहे हो?', 'Where have you been?': 'कहाँ थे अब तक?', 'Most people think I’m crazy.': 'सब मुझे पागल समझते हैं।', 'I never drink alone!': 'मैं अकेले कभी नहीं पीता!', 'Come on, let’s drink!': 'चलो, पीते हैं!', 'I lost all my money!': 'मेरा सारा पैसा डूब गया!', 'My monkey ran away!': 'मेरा बंदर भाग गया!', 'The monkey stole all the food!': 'बंदर सारा खाना चुरा ले गया!', 'My head hurts.': 'सिर दुख रहा है।', 'Stop talking!': 'बकबक बंद करो!', 'Liar!': 'झूठा!', 'Whatever!': 'जो भी हो!', 'Really?': 'सच में?', 'Wow! You’re making me jealous.': 'वाह! मुझे तो जलन हो रही है।', 'Everyone knows you!': 'तुम्हें तो सब जानते हैं!', 'That dog stinks!': 'उस कुत्ते से बदबू आती है!', 'Your house is lovely.': 'तुम्हारा घर बहुत सुंदर है।', 'What the hell?': 'ये क्या बला है?', 'Stop pushing!': 'धक्का मत मारो!', 'Idiot!': 'बेवकूफ़!', 'Crazy!': 'पागल!', 'How nice!': 'कितना बढ़िया!', 'Come here, friend!': 'इधर आ, दोस्त!', 'What are you cooking today?': 'आज क्या पका रहे हो?', 'Come on, let’s walk!': 'चलो, टहलते हैं!', 'Stop dreaming!': 'सपने देखना बंद करो!', 'Stop running!': 'भागना बंद करो!', 'It’s cold today.': 'आज ठंड है।', 'Come inside!': 'अंदर आ जाओ!', 'Run!': 'भागो!', 'Careful!': 'सँभल के!', 'Look behind you!': 'पीछे देखो!', 'Who fell?': 'कौन गिरा?', 'Oh no!': 'अरे नहीं!', 'Get up!': 'उठो!', 'We laughed and laughed!': 'हम तो हँसते-हँसते लोटपोट हो गए!', 'Aren’t you scared?': 'डर नहीं लगता?', 'Try again!': 'फिर से कोशिश करो!', 'Wow, that’s amazing!': 'वाह, कमाल है!', 'What a boy!': 'क्या लड़का है!', 'I’m going mad to see this!': 'इसे देखने को तो जान जा रही है!', 'Who’s first?': 'पहले कौन?', 'Come quickly!': 'जल्दी आओ!', 'Keep dancing!': 'नाचते रहो!', 'You won!': 'तुम जीत गए!', 'Stop drinking!': 'पीना बंद करो!', 'Hungry?': 'भूख लगी है?', 'How delicious!': 'कितना स्वादिष्ट!', 'Sorry!': 'माफ़ करना!', 'I fell off the roof!': 'मैं छत से गिर गया!', 'A monkey bit me!': 'मुझे बंदर ने काट लिया!', 'The snake ate the crocodile!': 'साँप मगरमच्छ को खा गया!',
    'Sohrai Day complete': 'सोहराय का दिन पूरा', 'Johar!': 'जोहार!', 'Sohrai Johar!': 'सोहराय जोहार!', 'Beat the tamak!': 'तामाक बजाओ!', 'Draw the bow!': 'तीर चलाओ!', 'Catch the fish!': 'मछली पकड़ो!', 'Reap the paddy!': 'धान काटो!', 'The whole village, together.': 'पूरा गाँव, एक साथ।', 'Every Sohrai, one angry bull.': 'हर सोहराय, एक गुस्सैल बैल।', 'And on the post? Hot pitha!': 'और खूँटे पर? गरम-गरम पीठा!', 'Now! Grab the pitha!': 'अब! पीठा छीनो!', 'Three more pitha': 'तीन और पीठा', 'When the ball sits in the ring, tap TAMAK': 'गोला घेरे में बैठे तो तामाक मारो', 'When the ball sits in the ring, press F': 'गोला घेरे में बैठे तो F दबाओ', 'Now the other drum: tap TUMDAK': 'अब दूसरा ढोल: तुमदाक मारो', 'Now the other drum: press J': 'अब दूसरा ढोल: J दबाओ', 'Now with the beat. # hits and the beat is yours': 'अब ताल के साथ। # चोट लगीं तो ताल तुम्हारी', 'Again. # is enough now': 'फिर से। अब # काफ़ी हैं', 'At the drums: hit TAMAK or TUMDAK when a ball reaches the ring': 'ढोल पर: गोला घेरे में पहुँचे तो तामाक या तुमदाक मारो', 'At the drums: F and J, when a ball reaches the ring': 'ढोल पर: गोला घेरे में पहुँचे तो F और J', 'Perfect': 'वाह', 'Good': 'ठीक', 'Early': 'जल्दी', 'Miss': 'चूक', 'Again': 'फिर से',
    'Tap on the green': 'हरे पर दबाओ', 'Drag to aim, let go to shoot': 'खींचकर निशाना लगाओ, छोड़कर तीर चलाओ', 'Drag to aim, let go to shoot. Or arrow keys and Space': 'खींचकर निशाना लगाओ, छोड़कर तीर चलाओ। या तीर वाली कुंजियाँ और Space', 'Hit!': 'लगा!', 'Bullseye!': 'बीचोंबीच!', 'Missed': 'चूक गया', 'Sharp eye': 'पक्की नज़र', 'Archery contest': 'तीरंदाज़ी',
    'Tap to cast': 'काँटा डालने के लिए दबाओ', 'Wait for the bite…': 'मछली का इंतज़ार…', 'PULL!': 'खींचो!', 'Too early': 'बहुत जल्दी', 'It got away': 'निकल गई', 'Got one!': 'पकड़ ली!', '# fish': '# मछली', 'A good catch': 'अच्छा शिकार', 'Fishing': 'मछली पकड़ना',
    'Listen…': 'सुनो…', 'Your turn': 'अब तुम', 'The women sing it back': 'औरतें गीत दोहराती हैं', 'The road dances with you': 'पूरी सड़क तुम्हारे साथ नाचती है', 'The song goes down the road': 'गीत सड़क पर आगे बढ़ता है', 'Sarpa enej sung': 'सरपा एनेज गा लिया', 'Tamak played': 'तामाक बजा लिया',
    'Today: archery contest': 'आज: तीरंदाज़ी', 'Today: catch fish at the pond': 'आज: तालाब में मछली पकड़ो', 'Today: Sarpa enej on the village road (#/#)': 'आज: गाँव की सड़क पर सरपा एनेज (#/#)', 'Today: beat the tamak': 'आज: तामाक बजाओ', 'All done today. Come back tomorrow': 'आज का सब पूरा। कल फिर आना',
    'Tie this one to the khunt': 'इसे खूँटे से बाँधो', 'Paused': 'रुका हुआ', 'Santali voices': 'संताली आवाज़ें', 'Resume': 'खेल जारी रखो', 'Online rounds keep going while this menu is open.': 'यह मेन्यू खुला रहने पर भी ऑनलाइन खेल चलता रहता है।', 'Look speed': 'देखने की गति', 'Sound': 'आवाज़', 'Music': 'संगीत', 'Language': 'भाषा', 'Full screen': 'पूरी स्क्रीन', 'On': 'चालू', 'Off': 'बंद',
    
    
    
    
    
    
    
    
    
    
    
    
    "Remember when you came by while we were having tea?": "याद है जब तुम आए थे और हम चाय पी रहे थे?",
    "Maino sold the last of that rice before I even got home.": "मेरे घर पहुँचने से पहले मायनो ने सारा चावल बेच दिया।",
    "I made it home without spilling a drop!": "एक बूँद भी गिराए बिना घर पहुँच गए!",
    "The neighbour I was waiting for came by at last.": "जिन पड़ोसी का इंतज़ार था, वे आखिर आ गए।",
    "We never did settle who plays the drums best!": "तय ही नहीं हुआ कि सबसे अच्छा ढोल कौन बजाता है!",
    'Live · nearby': 'अभी · आसपास', 'Live · Dumka': 'अभी · दुमका', 'IP area': 'आईपी के अनुसार',
    'Checking weather…': 'मौसम देख रहे हैं…', 'Unavailable · Auto': 'जानकारी नहीं · अपने आप',
    'Live weather in village only': 'असली मौसम सिर्फ़ गाँव में', 'Last report': 'पिछली ख़बर',
    'Open-Meteo': 'ओपन-मेटियो', 'Cloudy': 'बादल', 'Drizzle': 'बूँदाबाँदी', 'Fog': 'कोहरा', 'Clear': 'साफ़', 'Snow': 'बर्फ़बारी',
    'Weather': 'मौसम', 'Auto': 'अपने आप', 'Daylight': 'दिन', 'Rain': 'बारिश', 'Thunderstorm': 'गरज और बारिश', 'Night': 'रात',
    "Maino’s rice stall": "मायनो की चावल की दुकान",
    "Hen yard": "मुर्गियों का बाड़ा",
    "Village kitchen": "गाँव की रसोई",
    "Families are buying rice for supper.": "रात के खाने के लिए लोग चावल खरीद रहे हैं।",
    "Hot days bring more buyers for maize.": "गर्मी में मुर्गियों के दाने के लिए मक्के की माँग बढ़ गई है।",
    "The kitchen needs pumpkin for soup.": "बारिश या बर्फ़ में रसोई को सूप के लिए कद्दू चाहिए।",
    "Rice delivery": "चावल आ गया",
    "A neighbour bought": "पड़ोसी ने खरीदा",
    "Prices fall as the trays fill. Sell one or see the total for the whole basket.": "माल बढ़ने पर भाव गिरता है। एक बेचो या पूरी टोकरी का दाम देखो।",
    "High demand": "ज़्यादा माँग",
    "Surplus": "ज़्यादा माल",
    "Normal price": "आम भाव",
    "Market stock": "बाज़ार में माल",
    "Next item": "अगला नग",
    "Maino’s paying extra for paddy. Bring yours before the next rice delivery.": "मायनो धान का ज़्यादा दाम दे रही है। अगली खेप आने से पहले अपना धान ले आओ।",
    "The hen yard is paying extra for maize. Got any in your basket?": "मुर्गियों के बाड़े में मक्के का ज़्यादा दाम मिल रहा है। तुम्हारी टोकरी में है क्या?",
    "The kitchen needs pumpkin. They’re paying extra while supplies last.": "रसोई में कद्दू चाहिए। अभी कमी है तो ज़्यादा दाम मिल रहा है।",
    "Partner": "साझेदार",
    "Regular buyer": "पक्का ग्राहक",
    "Supplied": "बेचे",
    "Sell one": "एक बेचो",
    "How prices and buyers change": "भाव और ग्राहक कैसे बदलते हैं",
    "The bars show market stock. Villagers shop here and bring in rice. Each sale fills a tray. Later units can earn less.": "पट्टियाँ बाज़ार में बचा माल दिखाती हैं। गाँव वाले यहाँ खरीदते हैं और चावल लाते हैं। तुम्हारे बेचने से माल बढ़ता है और भाव घट सकता है।",
    "Buyers take one item every two minutes. Supply 8 to double their demand. At 20 they pay at least the normal price, even in a surplus.": "खरीदार हर दो मिनट में एक लेते हैं। 8 बेचने पर माँग दोगुनी हो जाती है। 20 के बाद माल ज़्यादा होने पर भी कम से कम आम भाव मिलेगा।",
    "Normal prices": "आम भाव",
    "Wet weather favours pumpkin, heat favours maize and nights favour paddy. Orders keep their promised price.": "बारिश में कद्दू, गर्मी में मक्का और रात में धान की माँग बढ़ती है। ऑर्डर का दाम तय रहता है।",
    "Market now": "अभी का भाव",
    'My farm': 'मेरा खेत', 'Crops': 'फ़सलें', 'Produce market': 'फ़सल बाज़ार', 'FARM': 'खेती', 'TRADE': 'बाज़ार', 'Paddy': 'धान', 'Maize': 'मक्का', 'Pumpkin': 'कद्दू', 'Water': 'पानी दें', 'Watered': 'पानी दिया', 'Planted': 'बो दिया', 'Harvest': 'काटें', 'Basket': 'टोकरी', 'Seeds': 'बीज', 'Buy seed': 'बीज खरीदें', 'Sell all': 'सब बेचें', 'Unlock plot': 'नई क्यारी', 'Plot': 'क्यारी', 'Plant seed': 'बीज बोएँ', 'Stored in your basket': 'टोकरी में रखा', 'Free': 'मुफ़्त', 'coins': 'सिक्के', 'sec': 'सेकंड', 'Close': 'बंद करें', 'Water once to grow faster. Rain waters your plots too.': 'जल्दी उगाने के लिए एक बार पानी दें। बारिश से भी सिंचाई होती है।', 'Sell your harvest or buy seed for one plot.': 'फ़सल बेचें या एक क्यारी के लिए बीज खरीदें।',
    // the home screen's main button and the lines round it (index.html homeText/homeSub)
    'Loading…': 'खुल रहा है…', 'Play': 'खेलो', 'Continue': 'आगे खेलो', 'More': 'और देखो', 'Opening the village…': 'गाँव खुल रहा है…', 'Snatch the pitha. Dodge the bull.': 'पीठा झपटो। बैल से बचो।', 'Quick round at the khunt': 'खूँटे पर झटपट एक दौर', 'Play with friends': 'दोस्तों के साथ खेलो',
    'Things to do': 'क्या करें', 'Back': 'वापस', 'Show me the way': 'रास्ता दिखाओ', 'You are in': 'तुम यहाँ हो:', 'The khunt': 'खूँटा', 'The drums': 'तामाक और तुमदाक', 'Travel and the festival games open when you are outdoors and on foot.': 'यात्रा और पर्व के खेल तब खुलते हैं जब तुम बाहर और पैदल हो।',
    'Snatch pitha from the bull': 'बैल से पीठा झपटो', 'Beat tamak and tumdak': 'तामाक और तुमदाक बजाओ', 'Shoot at the banana trunk': 'केले के तने पर तीर चलाओ', 'Catch fish at the pond': 'तालाब में मछली पकड़ो', 'Plant, water and harvest': 'बोओ, पानी दो, काटो', 'Sell your harvest, buy seed': 'फ़सल बेचो, बीज खरीदो',
    'Decorate it your way': 'अपनी पसंद से सजाओ', 'Walk back home': 'घर लौट चलो', 'Carry goods there for coins': 'सामान पहुँचाओ, सिक्के पाओ', 'Stop following the flowers': 'फूलों की राह छोड़ो',
    'Into the village': 'गाँव में चलो', 'Day # opens tomorrow': 'दिन # कल खुलेगा', '#/# done today': 'आज #/# पूरा', 'Sohrai Day #/#': 'सोहराय का दिन #/#', 'Sohrai Day': 'सोहराय का दिन',
    'How to play': 'कैसे खेलें', 'Photo': 'फ़ोटो', 'Wardrobe': 'पहनावा', 'Could not open. Try again.': 'खुल नहीं पाया। फिर कोशिश करो।', 'Quit to menu': 'मेन्यू पर लौटो', 'Leave room': 'कमरा छोड़ो',
    'Drag the left side to walk, the right side to look around': 'चलने के लिए बायाँ हिस्सा खींचो, चारों ओर देखने के लिए दायाँ', 'Pinch with two fingers to zoom': 'पास या दूर देखने के लिए दो उँगलियों से चुटकी लो', 'JUMP hops over a garden fence': 'कूदो: बाड़ी की बाड़ फाँदो',
    'The big button does what is near: talk, drink, paint, cut grass and paddy': 'बड़ा बटन पास का काम करता है: बात करो, पियो, रँगो, घास और धान काटो',
    'WASD or arrow keys: walk. Drag the mouse: look. Wheel: zoom': 'WASD या तीर के बटन: चलो। माउस खींचो: देखो। पहिया: पास या दूर', 'Space: jump (over a garden fence)': 'Space: कूदो (बाड़ी की बाड़ फाँदो)', 'E: do what is near (talk, drink, paint, cut grass and paddy)': 'E: पास का काम (बात, पीना, रँगना, घास और धान काटना)', 'Esc: this menu': 'Esc: यह मेन्यू',
    'WAVE: shake the hide so he charges': 'खाल: खाल हिलाओ ताकि वह दौड़े', 'ROLL: jump aside when he runs at you': 'लुढ़को: जब वह तुम्हारी ओर दौड़े, बगल में कूदो', 'GRAB: snatch a pitha at the post while he is dizzy': 'झपटो: जब वह चकराया हो, खूँटे से पीठा झपटो', 'LEAVE: walk out with a bonus, from 3 points': 'निकलो: 3 अंक के बाद बोनस लेकर बाहर आओ', 'Drag the right side to turn the camera': 'कैमरा घुमाने के लिए दायाँ हिस्सा खींचो',
    'WASD or arrow keys: move': 'WASD या तीर के बटन: चलो', 'Q: wave the hide. Space: roll aside': 'Q: खाल हिलाओ। Space: बगल में लुढ़को', 'E: grab a pitha at the post while he is dizzy': 'E: जब वह चकराया हो, खूँटे से पीठा झपटो', 'L: leave with a bonus, from 3 points': 'L: 3 अंक के बाद बोनस लेकर निकलो',
    'Drag to turn the camera, pinch to zoom': 'कैमरा घुमाने के लिए खींचो, पास-दूर के लिए चुटकी लो', 'Drag to turn the camera, wheel to zoom': 'कैमरा घुमाने के लिए खींचो, पास-दूर के लिए पहिया घुमाओ', 'Back': 'वापस', 'Take the photo': 'फ़ोटो लो', 'Share': 'भेजो', 'Save': 'सहेजो', 'Another': 'एक और',
    'To keep the picture, take a screenshot of it': 'फ़ोटो रखने के लिए इसका स्क्रीनशॉट लो', 'Saved to your downloads': 'डाउनलोड में सहेज दी गई', 'Could not share it. Take a screenshot instead': 'भेज नहीं पाए। इसका स्क्रीनशॉट ले लो',
    'You leave it at the farm': 'यह खेत पर ही रहेगा', 'The hills are too steep to climb': 'पहाड़ बहुत खड़े हैं, चढ़ नहीं सकते', 'The river is deep. Cross it at the bridge': 'नदी गहरी है। पुल से पार करो',
    'A fence. Tap JUMP to get over it': 'बाड़ है। फाँदने के लिए कूदो दबाओ', 'A fence. Press Space to jump over it': 'बाड़ है। फाँदने के लिए Space दबाओ',
    'JUMP': 'कूदो', 'CUT': 'काटो', 'Cut the paddy': 'धान काटो', 'Cut the grass': 'घास काटो', 'Sheaves cut today: #': 'आज काटे पूले: #', 'Five sheaves: a good load': 'पाँच पूले: अच्छी ढुलाई', 'This plot is reaped': 'यह खेत कट गया', 'Paddy cut': 'धान कटा', 'A good load of paddy': 'धान की अच्छी ढुलाई', 'Bringing…': 'ला रहे हैं…', 'Done': 'हो गया', 'Tap to begin': 'शुरू करने के लिए टैप करें', 'TALK': 'बात करो', 'Village talk': 'गाँव की बातचीत', 'Leave': 'छोड़ो', 'TAMAK': 'तामाक', 'TUMDAK': 'तुमदाक', 'Tap to go on': 'आगे के लिए दबाओ', 'Tap to close': 'बंद करने के लिए दबाओ', 'Enter to go on': 'Enter: आगे', 'Enter to close': 'Enter: बंद',
    // the ring finale (lines that live in index.html, translated while the story's ring runs)
    'Stage 2: The Feint': 'चरण 2: झाँसा', 'He fakes now. Wait for the real charge!': 'अब वह झाँसा देता है। असली हमले का इंतज़ार करो!', 'Stage 3: Twice': 'चरण 3: दो बार', 'He can charge twice in a row!': 'वह लगातार दो बार दौड़ सकता है!',
    'Stage 4: The Hunter': 'चरण 4: शिकारी', 'His charge bends toward you. Roll late!': 'उसकी दौड़ तुम्हारी ओर मुड़ती है। देर से लुढ़को!', 'Stage 5: Sohrai Legend': 'चरण 5: सोहराय वीर', 'Everything he has. Hold on!': 'उसकी पूरी ताक़त। डटे रहो!',
    'A feint! Wait for the real one': 'झाँसा! असली का इंतज़ार करो', 'He is coming back!': 'वह लौट रहा है!', 'stage': 'चरण',
    'Day # of Sohrai: Um Hilok': 'सोहराय का दिन #: उम हिलोक', 'Day # of Sohrai: Dakay Din': 'सोहराय का दिन #: दाकाय दिन', 'Day # of Sohrai: Khuntau': 'सोहराय का दिन #: खुंटाउ', 'Day # of Sohrai: Jale': 'सोहराय का दिन #: जाले', 'Day # of Sohrai: Hako Katkom': 'सोहराय का दिन #: हाको काटकोम',
    'Wake, paint the wall, choose your animal and oil its horns': 'उठो, दीवार रँगो, अपना जानवर चुनो और उसके सींगों पर तेल लगाओ', 'Draw the alpana before your door': 'अपने दरवाज़े के आगे अल्पना बनाओ', 'Garland the animal, beat the tamak, face the bull': 'जानवर को माला पहनाओ, तामाक बजाओ, बैल का सामना करो',
    'Join the Sarpa enej at three houses': 'तीन घरों पर सरपा एनेज में शामिल हो', 'Catch fish at the pond for the feast': 'भोज के लिए तालाब में मछली पकड़ो',
    'Day # done: Um Hilok': 'दिन # पूरा: उम हिलोक', 'Day # done: Dakay Din': 'दिन # पूरा: दाकाय दिन', 'Day # done: Khuntau': 'दिन # पूरा: खुंटाउ', 'Day # done: Jale': 'दिन # पूरा: जाले',
    'Day # (Dakay Din) opens tomorrow': 'दिन # (दाकाय दिन) कल खुलेगा', 'Day # (Khuntau) opens tomorrow': 'दिन # (खुंटाउ) कल खुलेगा', 'Day # (Jale) opens tomorrow': 'दिन # (जाले) कल खुलेगा', 'Day # (Hako Katkom) opens tomorrow': 'दिन # (हाको काटकोम) कल खुलेगा',
    'Day # done. Day # (Dakay Din) opens tomorrow': 'दिन # पूरा। दिन # (दाकाय दिन) कल खुलेगा', 'Day # done. Day # (Khuntau) opens tomorrow': 'दिन # पूरा। दिन # (खुंटाउ) कल खुलेगा', 'Day # done. Day # (Jale) opens tomorrow': 'दिन # पूरा। दिन # (जाले) कल खुलेगा', 'Day # done. Day # (Hako Katkom) opens tomorrow': 'दिन # पूरा। दिन # (हाको काटकोम) कल खुलेगा',
    'Day #, Jale: Sarpa enej on the village road (#/#)': 'दिन #, जाले: गाँव की सड़क पर सरपा एनेज (#/#)', 'Day #, Hako Katkom: catch fish at the pond': 'दिन #, हाको काटकोम: तालाब में मछली पकड़ो', 'Day #, Dakay Din: draw the alpana before your door': 'दिन #, दाकाय दिन: अपने दरवाज़े के आगे अल्पना बनाओ',
    'the garland': 'माला', 'oiling the horns': 'सींगों पर तेल', 'the Khuntau drumming': 'खुंटाउ का तामाक', 'the Khuntau': 'खुंटाउ', 'the alpana': 'अल्पना', 'painting the wall': 'दीवार रँगने', 'the fishing': 'मछली पकड़ने', 'the Sarpa enej': 'सरपा एनेज',
    'They jump apart and study the paddy very hard.': 'दोनों झट से अलग हो गए और बड़े ध्यान से धान देखने लगे।',
    'Draw the alpana': 'अल्पना बनाओ', 'DRAW': 'बनाओ', 'Alpana drawn': 'अल्पना बन गई', 'White rice paste before the door': 'दरवाज़े के आगे सफ़ेद चावल का लेप',
    'Sohrai complete!': 'सोहराय पूरा!', 'You lived all five days. Johar!': 'तुमने पाँचों दिन जिए। जोहार!', 'Sohrai complete': 'सोहराय पूरा',
    'Your friends are in the village with you.': 'तुम्हारे दोस्त गाँव में तुम्हारे साथ हैं।', 'Friends who join the room appear here.': 'जो दोस्त कमरे में आएँगे, यहीं दिखेंगे।',
    'Together!': 'साथ-साथ!', 'You and a friend on the drums': 'तुम और तुम्हारा दोस्त ढोल पर', 'Drummed together': 'साथ में ढोल बजाया', '# from your village kept the festival today': 'तुम्हारे गाँव के # लोगों ने आज पर्व निभाया',
    'A warning!': 'चेतावनी!', 'He lets you off this once. No lamp lost': 'इस बार छोड़ दिया। कोई दीया नहीं गया', 'Next time, ROLL sideways when the arrow flashes': 'अगली बार तीर चमके तो बगल में लुढ़को', 'Next time, roll sideways (Space) when the arrow flashes': 'अगली बार तीर चमके तो बगल में लुढ़को (Space)',
    'LEAVE': 'निकलो', 'Not now!': 'अभी नहीं!', 'Walked out': 'बाहर निकले', 'You walked out!': 'तुम बाहर निकल आए!', '+# for walking out': 'बाहर निकलने के +#',
    'LEAVE walks you out: every lamp still lit pays. Or stay for more': 'निकलो दबाओ: हर जलता दीया अंक देगा। या और के लिए रुको', 'Press L to walk out: every lamp still lit pays. Or stay for more': 'L दबाकर निकलो: हर जलता दीया अंक देगा। या और के लिए रुको',
    'Today he tires sooner': 'आज वह जल्दी थकता है', 'Today the handi comes early and often': 'आज हँड़िया जल्दी और बार-बार आएगी', 'Today he is wild, and you carry one more lamp': 'आज वह बेकाबू है, और तुम्हारे पास एक दीया ज़्यादा है',
    'Today your feet are light: roll again sooner': 'आज पाँव हल्के हैं: जल्दी फिर लुढ़को', 'Today he starts slow': 'आज वह धीरे शुरू करता है',
    'Tomorrow he tires sooner': 'कल वह जल्दी थकेगा', 'Tomorrow the handi comes early and often': 'कल हँड़िया जल्दी और बार-बार आएगी', 'Tomorrow he is wild, but you carry one more lamp': 'कल वह बेकाबू होगा, पर तुम्हारे पास एक दीया ज़्यादा होगा',
    // the ring answers back (1 Jan): his rope, the side he knows, today's bull
    'His rope is wearing out! Make him hit the post and it is tied again': 'उसकी रस्सी घिस रही है! उसे खूँटे से टकराओ, रस्सी फिर कस जाएगी', 'One more pull and the rope breaks!': 'एक झटका और, रस्सी टूट जाएगी!', 'He hit the post: the rope is tied tighter': 'वह खूँटे से टकराया: रस्सी फिर कस दी',
    'The rope broke!': 'रस्सी टूट गई!', 'Keep rolling, or run him into the post': 'लुढ़कते रहो, या उसे खूँटे से टकराओ', 'Tied again!': 'फिर बाँध दिया!', 'They caught him!': 'पकड़ लिया उसे!', 'He is loose!': 'बैल खुला है!', 'With him loose! Brave!': 'खुले बैल के सामने! वाह!',
    'He knows your side!': 'उसे तुम्हारी दिशा पता है!', 'He knows your side now! Roll away from the red': 'अब वह तुम्हारी दिशा जानता है! लाल से दूसरी ओर लुढ़को', 'He knew! Here he comes again': 'उसे पता था! वह फिर आ रहा है', 'You fooled him!': 'बैल को चकमा दे दिया!',
    "Today's bull": 'आज का बैल', 'Red bull': 'लाल बैल', 'Grey bull': 'धूसर बैल', "Today's bull is waiting": 'आज का बैल इंतज़ार में है', "Today's bull waits at the khunt": 'आज का बैल खूँटे पर इंतज़ार में है',
    "Get ready for today's bull: shoot at the target": 'आज के बैल की तैयारी: निशाने पर तीर चलाओ', "Get ready for today's bull: catch a fish": 'आज के बैल की तैयारी: एक मछली पकड़ो', "Get ready for today's bull: beat the tamak": 'आज के बैल की तैयारी: तामाक बजाओ',
    'Tomorrow your feet are light: roll again sooner': 'कल पाँव हल्के होंगे: जल्दी फिर लुढ़को', 'Tomorrow he starts slow': 'कल वह धीरे शुरू करेगा',
    'You fished today: one more lamp': 'आज मछली पकड़ी: एक दीया ज़्यादा', 'You shot today: his first charges are slow': 'आज तीर चलाया: उसके पहले हमले धीमे', 'You drummed today: the handi comes early': 'आज ढोल बजाया: हँड़िया जल्दी आएगी', 'You sang today: roll again sooner': 'आज गाया: जल्दी फिर लुढ़को',
    'White bull. Quick: short warning, fast charge, but he tires': 'सफ़ेद बैल। तेज़: कम चेतावनी, तेज़ हमला, पर जल्दी थकता है', 'Black bull. Heavy: a long warning, then he comes hard and is up again fast': 'काला बैल। भारी: लंबी चेतावनी, फिर ज़ोर से आता है और जल्दी सँभल जाता है',
    'Red cow. Sly: she fakes from the very first charge': 'लाल गाय। चालाक: पहले हमले से ही झाँसा देती है', 'White cow. Restless: she gives you no rest between charges': 'सफ़ेद गाय। बेचैन: हमलों के बीच दम नहीं लेने देती',
    'Seen:': 'देखा:', 'Seen in the village:': 'गाँव में देखा:', 'Seen in the village': 'गाँव में देखा', 'You know this village': 'तुम यह गाँव जानते हो', 'You know every corner of this village': 'तुम इस गाँव का कोना-कोना जानते हो',
    'A nest with three eggs': 'तीन अंडों वाला घोंसला', 'Something is hidden in the shade tree': 'छायादार पेड़ में कुछ छिपा है', 'A kite caught on the thatch': 'छप्पर में फँसी पतंग', 'Something bright is caught on a roof': 'किसी छत पर कुछ चमकीला फँसा है',
    'A tortoise on the bank': 'किनारे पर कछुआ', 'Something is sunning itself by the pond': 'तालाब के पास कोई धूप सेंक रहा है', 'A cat asleep in the sun': 'धूप में सोई बिल्ली', 'Somebody is asleep by a wall': 'दीवार के पास कोई सो रहा है',
    'A clay bullock on wheels': 'पहियों वाला मिट्टी का बैल', 'A child left something in a yard': 'किसी आँगन में बच्चा कुछ छोड़ गया है', 'A wild honeycomb': 'जंगली मधुमक्खी का छत्ता', 'Something hangs under an eave': 'किसी छज्जे के नीचे कुछ लटका है',
    'Two who thought nobody was looking': 'दो लोग, जिन्हें लगा कोई नहीं देख रहा', 'Someone whispers behind a tree by the paddy': 'धान के पास पेड़ के पीछे कोई फुसफुसा रहा है', 'The dogs asleep in the square': 'चौक में सोए कुत्ते', 'Somebody is asleep in the square': 'चौक में कोई सो रहा है',
    'The woman with the water pot': 'पानी का घड़ा लिए औरत', 'Somebody walks to the pump and back all day': 'कोई दिन भर नल तक आता-जाता है', 'The pork stall behind the house': 'घर के पीछे मांस की दुकान', 'There is a crowd behind a house': 'किसी घर के पीछे भीड़ है',
    'Bonk!': 'धड़ाम!', 'Ouch!': 'आह!', 'Horned!': 'सींग लग गया!', 'Snatched!': 'झपट लिया!', 'Hoy!': 'होय!', 'Got it!': 'मिल गया!',
    '×# combo · Hoy!': '×# कॉम्बो · होय!', '×# combo · Johar!': '×# कॉम्बो · जोहार!', '×# combo · Got it!': '×# कॉम्बो · मिल गया!', '×# combo · Snatched!': '×# कॉम्बो · झपट लिया!',
    'Golden pitha! +#': 'सुनहरा पीठा! +#', 'Golden pitha!': 'सुनहरा पीठा!', 'Golden pitha! Worth # extra points.': 'सुनहरा पीठा! # अंक ज़्यादा।', 'Combo lost': 'कॉम्बो टूट गया',
    'Handi! +# life': 'हँड़िया! +# जान', 'Handi! Full of life +#': 'हँड़िया! जान पूरी, +#', 'Handi! Run over it for an extra life.': 'हँड़िया! एक और जान के लिए उस पर से दौड़ो।',
    'Get inside the dotted ring at the post first.': 'पहले खूँटे के पास बिंदुओं वाले घेरे में आओ।', 'Grab again without getting hit for a combo': 'बिना चोट खाए फिर झपटो, कॉम्बो बनेगा',
    'He saw the hide! Get ready to roll.': 'उसने खाल देख ली! लुढ़कने को तैयार रहो।', 'He is catching his breath. Grab now!': 'वह साँस ले रहा है। अभी झपटो!',
    'He is charging. Hit ROLL!': 'वह दौड़ा! लुढ़को दबाओ!', 'He is charging. Press Space to roll!': 'वह दौड़ा! Space दबाकर लुढ़को!',
    'WAVE to bait, ROLL to dodge, GRAB at the post': 'खाल से उकसाओ, लुढ़ककर बचो, खूँटे पर झपटो', 'Q bait · Space roll · E grab': 'Q उकसाओ · Space लुढ़को · E झपटो',
    'Wait for it… when he runs at you, tap ROLL': 'रुको… जब वह तुम्हारी ओर दौड़े, लुढ़को दबाओ', 'Wait for it… when he runs at you, press Space': 'रुको… जब वह तुम्हारी ओर दौड़े, Space दबाओ', 'ROLL now!': 'अभी लुढ़को!', 'Space now!': 'अभी Space दबाओ!', 'Next time, tap ROLL when he runs at you': 'अगली बार जब वह तुम्हारी ओर दौड़े, लुढ़को दबाओ', 'Next time, press Space when he runs at you': 'अगली बार जब वह तुम्हारी ओर दौड़े, Space दबाओ',
    'Tap WAVE to shake your dry hide. He will charge at it': 'सूखी खाल लहराने के लिए खाल दबाओ। वह उस पर दौड़ेगा', 'Press Q to wave your dry hide. He will charge at it': 'सूखी खाल लहराने के लिए Q दबाओ। वह उस पर दौड़ेगा', 'He is dizzy! Drag the left side to walk to the post': 'वह चकरा गया! बायाँ हिस्सा खींचकर खूँटे तक चलो', 'He is dizzy! Walk to the post with WASD or the arrow keys': 'वह चकरा गया! WASD या तीर के बटनों से खूँटे तक चलो', 'Too far to grab. Walk up to the post first': 'झपटने के लिए बहुत दूर हो। पहले खूँटे तक चलो', 'Tap GRAB to snatch the pitha!': 'पीठा झपटने के लिए झपटो दबाओ!', 'Press E to snatch the pitha!': 'पीठा झपटने के लिए E दबाओ!', 'He saw you! When he runs at you, tap ROLL': 'उसने तुम्हें देख लिया! जब वह तुम्हारी ओर दौड़े, लुढ़को दबाओ', 'He saw you! When he runs at you, press Space': 'उसने तुम्हें देख लिया! जब वह तुम्हारी ओर दौड़े, Space दबाओ', 'He got you, but it does not count yet. Try again: WAVE, then ROLL': 'उसने मार दिया, पर अभी यह नहीं गिना जाएगा। फिर से: खाल, फिर लुढ़को', 'He got you, but it does not count yet. Try again: Q, then Space': 'उसने मार दिया, पर अभी यह नहीं गिना जाएगा। फिर से: Q, फिर Space', 'That is the game!': 'यही खेल है!', 'Snatch as many pitha as you can. Each lamp is a life.': 'जितने पीठे झपट सको, झपटो। हर दीया एक जान है।', 'The bull waits at the khunt in the middle of the village. Go there any time to play a round.': 'बैल गाँव के बीच खूँटे पर है। जब चाहो वहाँ जाकर एक राउंड खेलो।',
    'Drag the left side of the screen to move': 'चलने के लिए स्क्रीन का बायाँ हिस्सा खींचो', 'Tap WAVE to make him charge, then ROLL aside': 'खाल दबाओ ताकि वह दौड़े, फिर लुढ़ककर हटो',
    'Stun him on the post, then GRAB the pitha': 'उसे खूँटे से टकराओ, फिर पीठा झपटो', 'Move with WASD or the arrow keys': 'WASD या तीर वाली कुंजियों से चलो',
    'Press Q to wave the hide, then Space to roll aside': 'खाल हिलाने को Q, लुढ़कने को Space', 'Stun him on the post, then press E to grab': 'उसे खूँटे से टकराओ, फिर झपटने को E',
    'The bull is angry!': 'बैल गुस्से में है!', 'The bull is furious!': 'बैल आग-बबूला है!', 'The bull is raging!': 'बैल बेकाबू है!', 'Daring dodge!': 'जांबाज़ बचाव!', 'Close call!': 'बाल-बाल बचे!',
    'Snatch # pitha!': '# पीठा झपटो!', '# pitha! The village roars': '# पीठा! गाँव झूम उठा', 'New personal best! Keep going': 'नया सबसे अच्छा! चलते रहो',
    'WAVE': 'खाल', 'ROLL': 'लुढ़को', 'GRAB': 'झपटो',
    'Brown bull': 'भूरा बैल', 'White bull': 'सफ़ेद बैल', 'Black bull': 'काला बैल', 'Red cow': 'लाल गाय', 'White cow': 'सफ़ेद गाय', '# of #': '# / #',
  };
  // Santali (Ol Chiki): empty until a Santali speaker fills design/santali-strings.csv; `node tools/santali-import.mjs`
  // writes it in here. The language button offers Santali only once there is text. Never machine-translate this.
  /* SANTALI:BEGIN */
  const T_SAT = {};
  const SAT = {};
  /* SANTALI:END */
  const LANGS = ['en', 'hi', ...(Object.keys(SAT).length ? ['sat'] : [])];
  let LANG = 'en'; try { const l = localStorage.getItem('khuntau-lang'); if (LANGS.includes(l)) LANG = l; } catch (e) {}
  const T = new Proxy({}, { get: (_, k) => (LANG === 'hi' && T_HI[k]) || (LANG === 'sat' && T_SAT[k]) || T_EN[k] });
  function tr(s) {
    const table = LANG === 'hi' ? HI : LANG === 'sat' ? SAT : null;
    if (!table || s == null) return s; s = String(s); if (table[s]) return table[s];
    const nums = []; const key = s.replace(/\d+/g, m => { nums.push(m); return '#'; }); let i = 0;
    return table[key] ? table[key].replace(/#/g, () => nums[i++]) : s;
  }
  const langName = (l) => ({ en: 'English', hi: 'हिन्दी', sat: SAT['Santali'] || 'Santali' })[l];
  const toast = (a, ms) => C.toast(tr(a), ms), pop = (a, b) => C.pop(tr(a), tr(b)), hint = (a, ms) => C.hint(tr(a), ms);
  const walkTip = () => tr(C.isTouch ? (LANG === 'hi' ? 'बाएँ खींचकर चलो, दाएँ खींचकर चारों ओर देखो। बटन नारंगी हो जाए तो उसे दबाओ।' : 'Drag the left side to walk, the right side to look around. Tap the button when it turns orange.') : (LANG === 'hi' ? 'WASD से चलो, माउस खींचकर चारों ओर देखो। बटन नारंगी हो जाए तो E दबाओ या उस पर क्लिक करो।' : 'Walk with WASD or the arrow keys, drag the mouse to look around. When the button turns orange, press E or click it.'));
  function applyLang() {
    W.kickabout?.labels();
    $('pickOk').textContent = tr('Tie this one to the khunt'); $('padDone').textContent = tr('Done'); $('tapQuit').textContent = tr('Leave');
    $('padT').firstElementChild.firstChild.nodeValue = tr('TAMAK'); $('padU').firstElementChild.firstChild.nodeValue = tr('TUMDAK');
    if (W.rides) W.rides.brakeLabel(!!W.rides.current);
    else if ($('jumpBtn')) $('jumpBtn').textContent = tr('JUMP');
    $('langBtn').textContent = langName(LANGS[(LANGS.indexOf(LANG) + 1) % LANGS.length]); document.documentElement.classList.toggle('lang-sat', LANG === 'sat'); S.objKey = ''; S.label = '\u0000';
    if (C.words) C.words(); // the page's own English lines follow the language too (words.js)
  }
  $('langBtn').addEventListener('click', () => { LANG = LANGS[(LANGS.indexOf(LANG) + 1) % LANGS.length]; try { localStorage.setItem('khuntau-lang', LANG); } catch (e) {} applyLang(); });

  /* ---------- places ---------- */
  const H = C.houses[0], hc = Math.cos(H.rot), hs = Math.sin(H.rot);
  const homeW = (lx, lz, out = V()) => out.set(H.x + lx * hc + lz * hs, 0, H.z - lx * hs + lz * hc);
  const polar = (a, r, out = V()) => out.set(Math.cos(a) * r, 0, Math.sin(a) * r);
  const faceCentre = (p) => Math.atan2(-p.x, -p.z);
  const IN = V(0, -40, 0), ROOM = { W: 7, D: 5.6, H: 2.7 };
  const inW = (x, z, out = V()) => out.set(IN.x + x, IN.y, IN.z + z);
  const DOOR_OUT = homeW(0, H.d / 2 + 1.0), STEP_OUT = homeW(0, H.d / 2 + 2.6), YARD = homeW(0, H.d / 2 + 4.4);
  // the shed and the drum ground sit in the gaps between houses, between the ring and the house row
  const GA = 0.35 + (2 * Math.PI / 9) * 3.5, AA = 0.35 + (2 * Math.PI / 9) * 6.5;
  const GOHAL = polar(GA, 19), AKHRA = polar(AA, 19.4); const KHUNT0 = polar(0, 0); // the post, for the directory's beam
  const FACE_Y = 1.45;
  const gap = (i) => 0.35 + (2 * Math.PI / 9) * i;
  const COOP = V(C.market.coop[0], 0, C.market.coop[1]); // the hen shelter (livestock.js), beside the farm
  const ARCH = polar(gap(1.5), 18.5), TARGET = polar(gap(1.5), 25.5), POND = polar(gap(4.5), 24.6), FSTAND = polar(gap(4.5), 20.7);
  const JALE = [2, 5, 8].map(i => { const h = C.houses[i], f = h.d / 2 + 1.1; return { stand: V(h.x + Math.sin(h.rot) * f, 0, h.z + Math.cos(h.rot) * f), yaw: h.rot + Math.PI }; });
  const RING_SPOT = V(0, 0, -3.5);
  const JUMP_V = 5.0, JUMP_G = 14; // up at 5 m/s, down at 14 m/s2: 0.89 m high, 0.71 s in the air

  /* ---------- state ---------- */
  const S = { on: false, built: false, tap: false, mode: 'walk', inside: false, camYaw: 0, lookT: -9, lock: 0, dlg: null, near: null, act: false, tipsy: 0, boost: 0, focus: null, label: '', objKey: '', bullReact: 0, sat: 0 };
  const dance = { energy: 0, phase: 0, target: 0, hop: 0 };
  const W = {}; // world objects built on first start
  const motion = villageMotion(C,S,W);
  let mother = null, majhi = null, dancers = [];

  /* ---------- small builders ---------- */
  const vcol = (g, hex) => { if (C.kit) g = C.kit.soft(g); const k = new THREE.Color(hex), n = g.attributes.position.count, a = new Float32Array(n * 3); for (let i = 0; i < n; i++) a.set([k.r, k.g, k.b], i * 3); g.setAttribute('color', new THREE.BufferAttribute(a, 3)); return g; }; // for one-draw vertex-coloured props
  const mesh = (geo, mat, x = 0, y = 0, z = 0, parent) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); if (parent) parent.add(m); return m; };
  function motifTex(kind) {
    return C.canvasTex(256, 256, (c, w) => {
      const paste = '#f6eedd', ochre = '#b5462a', black = '#2b2925';
      c.lineCap = c.lineJoin = 'round'; c.translate(w / 2, w / 2);
      const dots = (r, n, col, s) => { c.fillStyle = col; for (let i = 0; i < n; i++) { const a = i / n * 6.283; c.beginPath(); c.arc(Math.cos(a) * r, Math.sin(a) * r, s, 0, 7); c.fill(); } };
      if (kind === 0) { // sun flower
        for (let i = 0; i < 12; i++) { c.save(); c.rotate(i / 12 * 6.283); c.fillStyle = i % 2 ? ochre : paste; c.beginPath(); c.ellipse(62, 0, 34, 13, 0, 0, 7); c.fill(); c.restore(); }
        c.fillStyle = black; c.beginPath(); c.arc(0, 0, 30, 0, 7); c.fill(); c.fillStyle = paste; c.beginPath(); c.arc(0, 0, 18, 0, 7); c.fill();
        dots(108, 22, paste, 5);
      } else if (kind === 1) { // the bull
        c.fillStyle = ochre; c.strokeStyle = paste; c.lineWidth = 8;
        c.beginPath(); c.roundRect(-78, -34, 140, 70, 26); c.fill(); c.stroke();
        c.beginPath(); c.arc(-52, -40, 22, Math.PI, 0); c.fill(); c.stroke(); // hump
        c.beginPath(); c.roundRect(52, -52, 46, 44, 14); c.fill(); c.stroke(); // head
        c.lineWidth = 9; c.beginPath(); c.moveTo(62, -52); c.quadraticCurveTo(50, -92, 80, -100); c.moveTo(90, -52); c.quadraticCurveTo(110, -86, 86, -104); c.stroke(); // horns
        c.lineWidth = 11; for (const x of [-60, -30, 20, 46]) { c.beginPath(); c.moveTo(x, 36); c.lineTo(x, 84); c.stroke(); }
        c.lineWidth = 6; c.beginPath(); c.moveTo(-78, -20); c.quadraticCurveTo(-108, 0, -98, 40); c.stroke();
        c.fillStyle = paste; for (let i = 0; i < 5; i++) { c.beginPath(); c.arc(-50 + i * 24, 2 + (i % 2) * 10, 6, 0, 7); c.fill(); }
        c.fillStyle = black; c.beginPath(); c.arc(82, -34, 5, 0, 7); c.fill();
      } else { // plant with a bird
        c.strokeStyle = paste; c.lineWidth = 8; c.beginPath(); c.moveTo(0, 104); c.lineTo(0, -60); c.stroke();
        for (let i = 0; i < 5; i++) for (const s of [-1, 1]) { c.save(); c.translate(0, 84 - i * 32); c.rotate(s * -0.7); c.fillStyle = i % 2 ? ochre : paste; c.beginPath(); c.ellipse(s * 34, 0, 30, 11, 0, 0, 7); c.fill(); c.restore(); }
        c.fillStyle = ochre; c.strokeStyle = paste; c.lineWidth = 6; c.beginPath(); c.ellipse(4, -82, 30, 18, -0.3, 0, 7); c.fill(); c.stroke();
        c.beginPath(); c.moveTo(30, -90); c.lineTo(54, -96); c.lineTo(32, -80); c.fill(); c.stroke();
        c.fillStyle = black; c.beginPath(); c.arc(16, -88, 4, 0, 7); c.fill();
        c.beginPath(); c.moveTo(-22, -76); c.lineTo(-58, -66); c.lineTo(-52, -92); c.closePath(); c.fillStyle = paste; c.fill();
      }
    });
  }
  const outlineTex = C.canvasTex(128, 128, (c, w) => {
    c.strokeStyle = 'rgba(246,238,221,.9)'; c.lineWidth = 5; c.setLineDash([10, 9]); c.strokeRect(10, 10, w - 20, w - 20);
    c.setLineDash([]); c.lineWidth = 6; c.lineCap = 'round'; c.beginPath(); c.moveTo(44, 88); c.lineTo(80, 44); c.stroke(); c.beginPath(); c.arc(86, 38, 9, 0, 7); c.fillStyle = 'rgba(246,238,221,.9)'; c.fill();
  });

  function build() {
    if (S.built) return; S.built = true;
    W.rides = rides(C, S, {collide,homeW,hint,tr,road:p=>W.routes?.surface?.(p) || 'earth'});
    W.farm = villageFarm(C,S,tr,DOOR_OUT,[ // the directory in the pause menu shows the way to these too
      { title: 'The khunt', pos: () => KHUNT0, near: 10.4 }, { title: 'The drums', pos: () => W.drumStand, near: 1.9, ok: () => save.ch >= 3 },
      { title: 'Archery contest', pos: () => ARCH, near: 1.7, ok: () => save.ch >= 1 }, { title: 'Fishing', pos: () => FSTAND, near: 1.7, ok: () => save.ch >= 1 },
      { title: 'My hens', pos: () => COOP, near: 2.2, ok: () => !W.stock.stub }]);
    W.stock = { stub: 1, action: () => null, update() {}, close: () => false, stop() {}, cartX: () => 1 }; // livestock.js, once it is in
    W.routes = { stub: 1, away: false, area: 1, canTravel: () => false, labels() { later(); }, action: () => null, target: () => null, collide() {}, travel() {}, blocked: () => false, stop() {} };
    W.games = { stub: 1, active: '', labels() {}, stop: () => false, back: () => false, target: () => null, action: () => null, update() {} };
    W.court = courtyard(C, AA, { hint, toast, pop });
    W.kickabout = kickabout(C,S,W,{ tr, toast, hint, people: () => dancers, constrain: ballBounds });
    const clay = Mat({ color: 0xa4552c, roughness: 0.85 }), wood = Mat({ color: 0x6a5541, roughness: 0.9 }), straw = Mat({ color: 0xcaa858, roughness: 1 });
    const dark = Mat({ color: 0x2a1a12, roughness: 1 }), leaf = Mat({ color: 0x4f7d35, roughness: 0.8, side: THREE.DoubleSide });
    const potGeo = C.handi.children[0].geometry, cakeGeo = C.pitha.userData.disc.geometry, cakeMat = C.pitha.userData.disc.material;

    /* --- the wall to paint: two motifs by the door, one on the side wall --- */
    W.spots = [];
    const hg = new THREE.Group(); hg.position.set(H.x, 0, H.z); hg.rotation.y = H.rot; scene.add(hg);
    const defs = [[-(H.w / 2 - 1.05), H.d / 2 + 0.03, 0], [H.w / 2 - 1.05, H.d / 2 + 0.03, 0], [H.w / 2 + 0.03, 1.05, Math.PI / 2]]; /* the side one toward the yard: the side wall's window is at its middle */
    defs.forEach(([lx, lz, ry], i) => {
      const geo = new THREE.PlaneGeometry(1.25, 1.25);
      const mk = (map, op) => { const m = mesh(geo, new THREE.MeshBasicMaterial({ map, transparent: true, opacity: op, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -3 }), lx, 1.4, lz, hg); m.rotation.y = ry; return m; }; /* inside the black band of the house wall (0.74-2.06 m) */
      const outline = mk(outlineTex, 0.75), art = mk(motifTex(i), 0); art.visible = false; art.renderOrder = 1;
      const stand = ry ? homeW(lx + 0.95, lz) : homeW(lx, lz + 0.95), look = homeW(lx, lz);
      W.spots.push({ outline, art, stand, look, k: 0 });
    });
    // the motifs themselves: paintings made from Dulor's photos of a Santal wall (the "motif" cells of the murals
    // atlas), once it has loaded; the clip art above stays if it never does. Lit like the wall, so the painting's
    // charcoal background melts into the band. (The outline shares the old geometry: only the art gets a new one.)
    if (C.murals) Promise.resolve(C.murals()).then(m => { if (!m) return; const cells = m.all.filter(c => c.use === 'motif');
      W.spots.forEach((s, i) => { const c = cells[i]; if (!c) return;
        const w = Math.min(1.25, 1.1 * c.aspect), h = w / c.aspect, op = s.art.material.opacity;
        if (s.art.material.map) s.art.material.map.dispose(); s.art.material.dispose();
        s.art.geometry = m.plane(c, w, h, false); s.art.material = m.mat(-3); s.art.material.opacity = op; s.art.receiveShadow = true; s.art.userData.cell = c.name; });
    });

    /* --- inside the mud house (kept under the ground, shown only when you are in it) --- */
    const g = new THREE.Group(); g.position.copy(IN); g.visible = false; scene.add(g); W.room = g;
    const { W: RW, D: RD, H: RH } = ROOM;
    const floorTex = C.canvasTex(256, 256, (c, w) => { // cow-dung washed floor with the sweeping arcs left by the hand
      c.fillStyle = '#7d6247'; c.fillRect(0, 0, w, w); c.strokeStyle = 'rgba(60,44,30,.35)'; c.lineWidth = 3;
      for (let y = 0; y < w + 40; y += 26) for (let x = -20; x < w + 40; x += 52) { c.beginPath(); c.arc(x + (y / 26 % 2) * 26, y, 24, Math.PI, 0); c.stroke(); }
    }, 3);
    if (C.nbUse) C.nbUse('floor', img => { floorTex.dispose(); floorTex.image = img; floorTex.needsUpdate = true; }); // the painted floor (Nano Banana), once the village is up
    mesh(new THREE.PlaneGeometry(RW, RD).rotateX(-Math.PI / 2), Mat({ map: floorTex, roughness: 1 }), 0, 0, 0, g);
    const wt = C.wallTex.clone(); wt.needsUpdate = true; wt.wrapS = THREE.RepeatWrapping; wt.repeat.set(3, 1); if (C.wallTex.userData.kids) C.wallTex.userData.kids.push(wt); // gets the plaster when it comes
    const wallM = Mat({ map: wt, roughness: 0.95 });
    mesh(new THREE.PlaneGeometry(RW, RH), wallM, 0, RH / 2, -RD / 2, g);
    mesh(new THREE.PlaneGeometry(RD, RH).rotateY(Math.PI / 2), wallM, -RW / 2, RH / 2, 0, g);
    mesh(new THREE.PlaneGeometry(RD, RH).rotateY(-Math.PI / 2), wallM, RW / 2, RH / 2, 0, g);
    mesh(new THREE.BoxGeometry(60, 30, 60), new THREE.MeshBasicMaterial({ color: 0x6b3f2b, side: THREE.BackSide, fog: false }), 0, 8, 0, g);
    // doorway of light on the right wall
    const dz = 1.15;
    const dglow = new THREE.Sprite(new THREE.SpriteMaterial({ map: C.glowTex, color: 0xffe2a8, transparent: true, opacity: 0.55, depthWrite: false, blending: THREE.AdditiveBlending })); W.dglow = dglow; dglow.scale.set(2.45, 2.6, 1); dglow.position.set(RW / 2 - 0.3, 1.0, dz); g.add(dglow);
    for (const s of [-1, 1]) mesh(new THREE.BoxGeometry(0.1, 2.0, 0.12), wood, RW / 2 - 0.04, 1.0, dz + s * 0.56, g);
    mesh(new THREE.BoxGeometry(0.1, 0.12, 1.24), wood, RW / 2 - 0.04, 2.0, dz, g);
    // painting on the back wall and a lamp in its niche
    const art = mesh(new THREE.PlaneGeometry(1.5, 1.5), new THREE.MeshBasicMaterial({ map: motifTex(1), transparent: true, depthWrite: false }), -0.4, 1.55, -RD / 2 + 0.02, g); art.renderOrder = 1;
    mesh(new THREE.CylinderGeometry(0.1, 0.06, 0.06, 10), clay, 2.9, 1.42, -RD / 2 + 0.14, g);
    mesh(new THREE.BoxGeometry(0.5, 0.05, 0.2), wood, 2.9, 1.36, -RD / 2 + 0.12, g);
    W.lamp = new THREE.Sprite(new THREE.SpriteMaterial({ map: C.glowTex, color: 0xffb04a, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending })); W.lamp.position.set(2.9, 1.56, -RD / 2 + 0.16); g.add(W.lamp);
    // khatia (rope bed)
    const kx = -2.1, kz = -1.75;
    const weave = C.canvasTex(64, 64, (c, w) => { c.fillStyle = '#d9c79a'; c.fillRect(0, 0, w, w); c.strokeStyle = '#8f7a4c'; c.lineWidth = 3; for (let i = -64; i < 128; i += 10) { c.beginPath(); c.moveTo(i, 0); c.lineTo(i + 64, 64); c.moveTo(i + 64, 0); c.lineTo(i, 64); c.stroke(); } }, 3);
    mesh(new THREE.BoxGeometry(2.0, 0.07, 1.0), wood, kx, 0.46, kz, g);
    mesh(new THREE.PlaneGeometry(1.86, 0.86).rotateX(-Math.PI / 2), Mat({ map: weave, roughness: 1 }), kx, 0.5, kz, g);
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) mesh(new THREE.CylinderGeometry(0.045, 0.04, 0.5, 6), wood, kx + sx * 0.93, 0.25, kz + sz * 0.43, g);
    mesh(new THREE.BoxGeometry(0.5, 0.12, 0.7), Mat({ color: 0xb8302a, roughness: 0.9 }), kx - 0.66, 0.57, kz, g);
    // chulha (clay stove) with a pot on it
    const cx = 2.35, cz = -2.1;
    mesh(new THREE.CylinderGeometry(0.42, 0.48, 0.34, 14), Mat({ color: 0x7a4a2c, roughness: 1 }), cx, 0.17, cz, g);
    mesh(new THREE.CircleGeometry(0.3, 14).rotateX(-Math.PI / 2), dark, cx, 0.345, cz, g);
    const cook = mesh(potGeo, Mat({ color: 0x3a2a22, roughness: 0.9 }), cx, 0.33, cz, g); cook.scale.setScalar(1.25);
    W.ember = new THREE.Sprite(new THREE.SpriteMaterial({ map: C.glowTex, color: 0xff7a2a, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending })); W.ember.position.set(cx, 0.3, cz + 0.42); g.add(W.ember);
    // The stove flame, steam and embers share the village effects batch.
    // the handi, on its straw ring
    const hx = -0.25, hz = -2.2;
    W.hpot = mesh(potGeo, clay, hx, 0.06, hz, g); W.hpot.scale.setScalar(1.7);
    const ringS = mesh(new THREE.TorusGeometry(0.26, 0.06, 6, 16), straw, hx, 0.05, hz, g); ringS.rotation.x = Math.PI / 2;
    const band = mesh(new THREE.TorusGeometry(0.388, 0.022, 6, 20), Mat({ color: 0xf2e8d0, roughness: 0.6 }), hx, 0.385, hz, g); band.rotation.x = Math.PI / 2;
    const lf = mesh(new THREE.CircleGeometry(0.24, 8).rotateX(-Math.PI / 2), leaf, hx, 0.8, hz, g); // sal-leaf lid
    W.hlid = lf;
    const small = mesh(potGeo, clay, hx - 0.75, 0, hz + 0.1, g); small.scale.setScalar(1.05);
    // pitha on a leaf plate, on a low stool
    const px = 0.95, pz = -2.2;
    mesh(new THREE.BoxGeometry(0.62, 0.06, 0.46), wood, px, 0.22, pz, g);
    for (const sx of [-1, 1]) mesh(new THREE.BoxGeometry(0.06, 0.2, 0.42), wood, px + sx * 0.25, 0.1, pz, g);
    mesh(new THREE.CylinderGeometry(0.3, 0.3, 0.015, 12), leaf, px, 0.262, pz, g);
    W.cakes = [[-0.08, 0], [0.1, 0.05], [0, -0.1]].map(([ox, oz], i) => { const m = mesh(cakeGeo, cakeMat, px + ox, 0.3 + i * 0.012, pz + oz, g); m.scale.setScalar(0.62); return m; });
    W.cup=mesh(new THREE.CylinderGeometry(.113,.074,.14,12),clay,0,0,0,g);
    W.bite=mesh(cakeGeo,cakeMat,0,0,0,g);
    W.cup.visible=W.bite.visible=false;
    W.carried=mesh(new THREE.CylinderGeometry(.147,.084,.105,10),clay,0,0,0,scene);
    W.carried.userData.filling=mesh(new THREE.CircleGeometry(.14,10).rotateX(-Math.PI/2),
      Mat({color:0x72b6cc}),0,.054,0,W.carried);
    W.carried.visible=false;
    // bandi (grain store wound from straw rope)
    const bx = -2.85, bz = 0.75;
    const binding = Mat({ color: 0xa88a44, roughness: 1 });
    const bandi = mesh(new THREE.SphereGeometry(0.62, 12, 10), straw, bx, 0.7, bz, g); bandi.scale.set(1, 1.15, 1);
    for (let i = 0; i < 6; i++) { const r = mesh(new THREE.TorusGeometry(Math.sqrt(Math.max(0.02, 0.385 - Math.pow((i - 2.5) * 0.2, 2))) * 1.0, 0.03, 5, 16), binding, bx, 0.7 + (i - 2.5) * 0.23, bz, g); r.rotation.x = Math.PI / 2; }
    // Low wooden seats at the far edge of the rug, in the furniture batch.
    W.seats=[-1.35,.55];
    for (const x of W.seats) mesh(new THREE.CylinderGeometry(.205,.225,.21,10),wood,x,.11,1.76,g);
    finishHome(C,g,dz,RW,RD,RH,[wood,straw,binding]);
    g.traverse(o => {
      const fx = o.material?.userData.fx;
      if (fx && !fx.outside && !fx.room) C.kit.shade(o.material,{room:true});
    });
    W.house = { stub: 1, close: () => false, stop() {}, update() { later(); }, camera() {} };
    { const put = ([r, f, h, errands, l, visits, seasons, wild]) => {
        if (errands && !W.errands) W.errands = errands.villageErrands(C, S, W.farm, { tr, say, hint, pop, dancers: () => dancers, world: W, yard:YARD, pond:FSTAND,
          unlocked:()=>save.ch>=1, eat(){ S.lock=.9; motion.begin('eat',S.lock,W.inside.pitha); C.sfx.munch(); } });
        if (l && W.stock.stub) W.stock = l.villageStock(C, S, W, tr, { words: t => Object.assign(HI, t), toast });
        if(seasons && l && !W.year){
          Object.assign(HI,seasons.HI);
          W.year=seasons.homestead(C,W,tr,()=>F.fin);
        }
        W.routes = r.villages(C,S,W,save,tr,YARD,snapCam,pick);
        W.outdoors = outdoors(C,S,W,tr,fishStart,ripple,collide);
        if (wild) W.wild = wild.wildlife(C,S,W,tr,{ fade, snapCam, shot: cinema });
        // Use the module that loaded successfully, even after retrying routes.js under a new URL.
        if (f) W.games = f.festivalGames(C,S,W,tr,snapCam,drumSound,r,()=>LANG);
        W.house = h.decorate(C,S,g,kx,kz,W.farm,tr,snapCam);
        if (visits) W.visits = visits.initVisits(C, S, W, { tr, say, hint, toast, fade, snapCam, drumSound, villager: r.villager });
        if (game.menuOpen && S.on) C.refreshDirectory();
      };
      if (LATER.m) put(LATER.m); else { LATER.on.push(put); later(); } }
    W.inside = {
      box: { x: kx, z: kz, hx: 1.05, hz: 0.6 },
      circles: [...W.seats.map(x=>[x,1.76,.25]),[cx, cz, 0.62], [hx, hz, 0.5], [hx - 0.75, hz + 0.1, 0.36], [px, pz, 0.42], [bx, bz, 0.72]],
      restAt: inW(kx + 0.84, kz), // lying on the khatia: feet at this end, head on the red pillow
      handi: inW(hx, hz), pitha: inW(px, pz), bed: inW(kx, kz), door: inW(RW / 2 - 0.45, dz), spawn: inW(RW / 2 - 1.2, dz), mother: inW(1.75, -1.2), bedSide: inW(kx + 0.2, kz + 1.05),
    };

    /* --- gohal: the cattle shed --- */
    const sg = new THREE.Group(); sg.position.copy(GOHAL); sg.rotation.y = faceCentre(GOHAL); scene.add(sg);
    // floor: straw bedding, trampled to mud where the animal stands, hoof marks, loose straws
    const shedFloor = C.canvasTex(256, 256, (c, w) => { const m = w / 5.4;
      c.fillStyle = '#c3a55e'; c.fillRect(0, 0, w, w);
      const g = c.createRadialGradient(w / 2, w / 2, 0, w / 2, w / 2, 1.5 * m); g.addColorStop(0, 'rgba(110,84,52,.75)'); g.addColorStop(1, 'rgba(110,84,52,0)'); c.fillStyle = g; c.fillRect(0, 0, w, w);
      for (let i = 0; i < 40; i++) { const x = w / 2 + rand(-1, 1) * 0.5 * m, y = w / 2 + rand(-1.2, 1.2) * m; c.fillStyle = 'rgba(70,52,34,.28)'; c.beginPath(); c.ellipse(x, y, 2.5, 3.8, rand(0, 3), 0, 6.28); c.fill(); }
      c.lineWidth = 1.3; for (let i = 0; i < 700; i++) { const x = rand(0, w), y = rand(0, w), a = rand(0, 6.28), l = rand(5, 14), d = Math.hypot(x - w / 2, y - w / 2) / (w / 2);
        if (d < 0.45 && Math.random() < 0.7) continue; c.strokeStyle = ['#e2c779', '#a88a45', '#d6b765', '#8e7238'][i % 4]; c.beginPath(); c.moveTo(x, y); c.lineTo(x + Math.cos(a) * l, y + Math.sin(a) * l); c.stroke(); }
      const e = c.createRadialGradient(w / 2, w / 2, w * 0.4, w / 2, w / 2, w * 0.5); e.addColorStop(0, 'rgba(0,0,0,1)'); e.addColorStop(1, 'rgba(0,0,0,0)');
      c.globalCompositeOperation = 'destination-in'; c.fillStyle = e; c.fillRect(0, 0, w, w); c.globalCompositeOperation = 'source-over'; });
    mesh(new THREE.CircleGeometry(2.7, 24).rotateX(-Math.PI / 2), Mat({ map: shedFloor, roughness: 1, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 }), 0, 0.02, 0, sg);
    const roof = mesh(new THREE.ConeGeometry(1, 1.3, 4, 1, true), Mat({ map: C.thatchTex, roughness: 1, side: THREE.DoubleSide, transparent: true }), 0, 3.0, 0, sg); W.shedRoof = roof; roof.rotation.y = Math.PI / 4; roof.scale.set(4.1, 1, 3.5); roof.castShadow = true;
    { // everything else in the shed is one vertex-coloured draw (it was two): frame, wattle, trough, basin, hay, tools
      const parts = [], put = (g, hex, x, y, z, ry = 0) => { const o = new THREE.Mesh(vcol(g, hex)); o.position.set(x, y, z); o.rotation.y = ry; sg.add(o); parts.push(o); return o; };
      const WOOD = 0x6a5541, DARK = 0x4e3c2c, BAMBOO = 0xb89a5a, STRAW = 0xcaa858, ROPE = 0xc9b07a;
      for (const sx of [-1, 1]) for (const sz of [-1, 1]) put(new THREE.CylinderGeometry(0.09, 0.11, 2.4, 7), WOOD, sx * 2.1, 1.2, sz * 1.7);
      // no beams or rafters: the roof fades out whenever you are close, so anything under it only ever showed as bars
      // across the view at eye level
      // the old rails, and a woven bamboo wattle wall behind them at the back
      for (let i = 0; i < 2; i++) { put(new THREE.CylinderGeometry(0.035, 0.035, 4.2, 5).rotateZ(Math.PI / 2), STRAW, 0, 0.55 + i * 0.5, -1.7); put(new THREE.CylinderGeometry(0.035, 0.035, 3.4, 5).rotateX(Math.PI / 2), STRAW, -2.1, 0.55 + i * 0.5, 0); }
      for (let k = 0; k < 30; k++) put(new THREE.BoxGeometry(0.07, rand(1.15, 1.3), 0.025), k % 2 ? BAMBOO : 0xa48848, -1.95 + k * 0.135, 0.62, -1.78);
      for (let i = 0; i < 4; i++) put(new THREE.BoxGeometry(4.0, 0.045, 0.03), 0x9c7f45, 0, 0.2 + i * 0.3, -1.78 + (i % 2 ? 0.02 : -0.02));
      // feed trough: a hollowed log with fodder in it
      // (until 30 Dec it lay on its side and read as a barrel: now its hollow is up)
      put(new THREE.CylinderGeometry(0.27, 0.27, 1.5, 9, 1, false, 0, Math.PI).rotateZ(Math.PI / 2).rotateX(Math.PI), DARK, -1.0, 0.4, 1.2);
      for (const s of [-1, 1]) { put(new THREE.BoxGeometry(1.5, 0.05, 0.05), WOOD, -1.0, 0.41, 1.2 + s * 0.245); put(new THREE.BoxGeometry(0.06, 0.05, 0.5), WOOD, -1.0 + s * 0.72, 0.41, 1.2); }
      put(new THREE.BoxGeometry(1.4, 0.02, 0.45), 0x8a9a4a, -1.0, 0.402, 1.2); for (let k = 0; k < 26; k++) { const o = put(new THREE.BoxGeometry(rand(0.2, 0.4), 0.018, 0.022), [0x9caa52, STRAW, 0x7f9440][k % 3], -1.0 + rand(-0.5, 0.5), 0.425 + rand(0, 0.05), 1.2 + rand(-0.13, 0.13), rand(0, 3)); o.rotation.z = rand(-0.2, 0.2); }
      for (const s of [-0.6, 0.6]) put(new THREE.BoxGeometry(0.12, 0.2, 0.44), WOOD, -1.0 + s, 0.1, 1.2);
      // clay water basin
      put(new THREE.LatheGeometry([[0.01, 0], [0.24, 0], [0.33, 0.12], [0.37, 0.25], [0.35, 0.265], [0.33, 0.25], [0.3, 0.14]].map(p => new THREE.Vector2(...p)), 14), 0x9a4c2a, 1.05, 0, 1.25); put(new THREE.CylinderGeometry(0.325, 0.3, 0.02, 14), 0x5d7a86, 1.05, 0.2, 1.25);
      // hay heaped in the back corner: a mound of loose straws at every angle (spheres read as boulders)
      for (let k = 0; k < 90; k++) { const a = rand(0, 6.28), r = Math.sqrt(rand(0, 1)), h = (1 - r * r) * 0.75 * rand(0.6, 1), o = put(new THREE.BoxGeometry(rand(0.35, 0.6), 0.03, 0.035), [0xd2b264, 0xc4a356, 0xdcbd6e, 0xb89a4e][k % 4], 1.3 + Math.cos(a) * r * 0.75, 0.04 + h, -1.0 + Math.sin(a) * r * 0.6); o.rotation.set(rand(-0.5, 0.5), rand(0, 3.14), rand(-0.6, 0.6)); }
      put(new THREE.SphereGeometry(0.62, 7, 4, 0, Math.PI * 2, 0, Math.PI / 2).scale(1, 0.95, 0.78), 0xbe9f50, 1.3, 0.0, -1.0); // the heap's body under the loose straws
      // tether peg with the rope coiled at its foot; a rake leaning on the back post (a coil hung on a post sat right
      // behind the bull's rump from both camera angles and read as something stuck to him)
      put(new THREE.CylinderGeometry(0.05, 0.06, 0.4, 6), DARK, 0.25, 0.2, 1.55);
      for (let i = 0; i < 3; i++) put(new THREE.TorusGeometry(0.16 + i * 0.03, 0.025, 4, 12).rotateX(Math.PI / 2), ROPE, 0.25 + i * 0.02, 0.03 + i * 0.03, 1.55);
      { const r = put(new THREE.CylinderGeometry(0.025, 0.03, 1.7, 5), WOOD, 2.0, 0.82, -1.45); r.rotation.set(0.12, 0, -0.18);
        const h = put(new THREE.BoxGeometry(0.42, 0.05, 0.05), DARK, 2.15, 0.06, -1.55); for (let k = 0; k < 5; k++) put(new THREE.BoxGeometry(0.02, 0.12, 0.02), DARK, 1.97 + k * 0.09, 0.05, -1.52); }
      sg.updateMatrixWorld(true); const merged = C.bakeStatic(parts, Mat({ vertexColors: true, roughness: 0.95 })); if (merged) merged.castShadow = true;
    }
    const oil = mesh(potGeo, clay, 1.5, 0, 1.5, sg); oil.scale.setScalar(0.8); // the oil pot
    W.gohalYaw = sg.rotation.y;
    W.gF = V(Math.sin(W.gohalYaw), 0, Math.cos(W.gohalYaw)); W.gR = V(Math.cos(W.gohalYaw), 0, -Math.sin(W.gohalYaw));
    W.gStand = GOHAL.clone().addScaledVector(W.gF, 2.3);
    W.majhiPos = GOHAL.clone().addScaledVector(W.gF, 2.6).addScaledVector(W.gR, 2.4);

    /* --- akhra: the drum ground --- */
    W.aIn = V(-AKHRA.x, 0, -AKHRA.z).normalize(); W.aR = V(W.aIn.z, 0, -W.aIn.x);
    W.drumStand = AKHRA.clone().addScaledVector(W.aIn, -0.85).addScaledVector(W.aR, 0.35);
    { // the swept dance floor remembers its use: broom strokes, a worn band where the dancers' line shuffles, a trodden
      // patch where the drummer stands. Painted from the real positions (dancers stand on r = 15.4, see placeCrowd).
      const AC = AKHRA.clone().addScaledVector(W.aIn, 1.6), AR = 4.2;
      const drawA = (c, w, img) => { // img: the painted earth (Nano Banana) under the marks, once the village is up; a tile is 5 m
        const px = (x, z) => [(0.5 + (x - AC.x) / (2 * AR)) * w, (0.5 + (z - AC.z) / (2 * AR)) * w], m = w / (2 * AR);
        c.fillStyle = img ? C.nbPat(c, img, 0.6) : '#a58a66'; c.fillRect(0, 0, w, w);
        if (img) { c.fillStyle = 'rgba(196,170,130,.22)'; c.fillRect(0, 0, w, w); } // swept: paler than the ring
        for (let i = 0; i < 40; i++) { const x = rand(0, w), y = rand(0, w), r = rand(20, 70), g = c.createRadialGradient(x, y, 0, x, y, r); g.addColorStop(0, i % 2 ? 'rgba(130,104,74,.35)' : 'rgba(190,168,132,.35)'); g.addColorStop(1, 'rgba(0,0,0,0)'); c.fillStyle = g; c.fillRect(x - r, y - r, r * 2, r * 2); }
        // broom strokes: fans of short curved lines
        c.lineWidth = 1.2; for (let f = 0; f < 34; f++) { const x = rand(0, w), y = rand(0, w), a0 = rand(0, 6.28); for (let k = 0; k < 7; k++) { c.strokeStyle = k % 2 ? 'rgba(120,96,68,.35)' : 'rgba(200,180,146,.4)'; c.beginPath(); c.arc(x, y, 18 + k * 3, a0, a0 + rand(0.5, 0.9)); c.stroke(); } }
        // the dancers' line: a darker trodden band with footprints, along the arc they sway on
        const R0 = 15.4, half = 6.2 / R0; c.lineCap = 'round';
        for (const [lw, col] of [[1.5, 'rgba(98,76,52,.28)'], [0.8, 'rgba(84,64,44,.3)']]) { c.lineWidth = lw * m; c.strokeStyle = col; c.beginPath(); for (let k = 0; k <= 40; k++) { const a = AA - half + 2 * half * k / 40, [x, y] = px(Math.cos(a) * R0, Math.sin(a) * R0); k ? c.lineTo(x, y) : c.moveTo(x, y); } c.stroke(); }
        for (let i = 0; i < 260; i++) { const a = AA + rand(-half, half), r = R0 + rand(-0.45, 0.45), [x, y] = px(Math.cos(a) * r, Math.sin(a) * r); c.fillStyle = i % 3 ? 'rgba(70,52,36,.3)' : 'rgba(205,186,150,.3)'; c.beginPath(); c.ellipse(x, y, 0.05 * m, 0.11 * m, a + rand(-0.4, 0.4), 0, 6.28); c.fill(); }
        { const [x, y] = px(W.drumStand.x, W.drumStand.z), g = c.createRadialGradient(x, y, 0, x, y, 0.75 * m); g.addColorStop(0, 'rgba(92,72,50,.45)'); g.addColorStop(1, 'rgba(92,72,50,0)'); c.fillStyle = g; c.fillRect(x - m, y - m, 2 * m, 2 * m); }
        // soft edge into the grass
        const e = c.createRadialGradient(w / 2, w / 2, w * 0.38, w / 2, w / 2, w * 0.5); e.addColorStop(0, 'rgba(0,0,0,1)'); e.addColorStop(1, 'rgba(0,0,0,0)');
        c.globalCompositeOperation = 'destination-in'; c.fillStyle = e; c.fillRect(0, 0, w, w); c.globalCompositeOperation = 'source-over';
      };
      const floorTex = C.canvasTex(512, 512, (c, w) => drawA(c, w));
      if (C.nbUse) C.nbUse('earth', img => C.redraw(floorTex, (c, w) => drawA(c, w, img)));
      mesh(new THREE.CircleGeometry(AR, 32).rotateX(-Math.PI / 2), Mat({ map: floorTex, roughness: 1, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 }), AC.x, 0.015, AC.z, scene);
      // things at the edge of the akhra, in one vertex-coloured draw: the tumdak's cradle, the drummers' water pot and
      // brass lota, spare sticks, an elders' log bench and a rope cot at the sides, a big shade tree beside it
      const props = [], at = (s, i) => AKHRA.clone().addScaledVector(W.aR, s).addScaledVector(W.aIn, i), yawIn = Math.atan2(W.aIn.x, W.aIn.z);
      const put = (g, hex, p, y, yaw = 0) => { const o = new THREE.Mesh(vcol(g, hex)); o.position.set(p.x, y, p.z); o.rotation.y = yaw; props.push(o); return o; };
      put(new THREE.BoxGeometry(0.5, 0.2, 0.3), 0x6b5137, at(0.95, 0), 0.1, Math.atan2(W.aR.x, W.aR.z));
      put(new THREE.SphereGeometry(0.22, 10, 8).scale(1, 0.92, 1), 0x8e4426, at(-0.95, 0.15), 0.23); put(new THREE.CylinderGeometry(0.085, 0.12, 0.09, 10), 0x7c3a20, at(-0.95, 0.15), 0.46);
      put(new THREE.TorusGeometry(0.12, 0.035, 5, 10).rotateX(Math.PI / 2), 0xc9b07a, at(-0.95, 0.15), 0.035);
      put(new THREE.SphereGeometry(0.075, 8, 6), 0xc9a03a, at(-0.66, 0.38), 0.075); put(new THREE.CylinderGeometry(0.035, 0.045, 0.07, 8), 0xb88f2e, at(-0.66, 0.38), 0.16);
      for (const [s, i, y] of [[1.45, -0.25, 0.3], [1.5, -0.4, -0.25]]) put(new THREE.CylinderGeometry(0.016, 0.022, 0.55, 5).rotateZ(Math.PI / 2), 0x7a5a3a, at(s, i), 0.022, yawIn + y);
      const bench = AC.clone().addScaledVector(W.aR, 3.2).addScaledVector(W.aIn, -0.6);
      put(new THREE.CylinderGeometry(0.17, 0.19, 2.0, 8).rotateX(Math.PI / 2), 0x6e5238, bench, 0.38, yawIn);
      for (const s of [-0.7, 0.7]) put(new THREE.CylinderGeometry(0.1, 0.12, 0.3, 6), 0x55412c, bench.clone().addScaledVector(W.aIn, s), 0.15);
      const cot = AC.clone().addScaledVector(W.aR, -3.3).addScaledVector(W.aIn, -0.4);
      put(new THREE.BoxGeometry(0.82, 0.04, 1.75), 0xc9b07a, cot, 0.4, yawIn);
      for (const sx of [-1, 1]) { put(new THREE.BoxGeometry(0.06, 0.07, 1.85), 0x5e4630, cot.clone().addScaledVector(W.aR, sx * 0.44), 0.4, yawIn); put(new THREE.BoxGeometry(0.94, 0.07, 0.06), 0x5e4630, cot.clone().addScaledVector(W.aIn, sx * 0.9), 0.4, yawIn);
        for (const sz of [-1, 1]) put(new THREE.CylinderGeometry(0.04, 0.035, 0.4, 5), 0x5e4630, cot.clone().addScaledVector(W.aR, sx * 0.44).addScaledVector(W.aIn, sz * 0.9), 0.2); }
      // the shade tree takes the spot furthest from every path to a door (the houses are placed a little differently on
      // every load, so a fixed spot overhung a path on some layouts)
      const pathGap = (q) => Math.min(...C.houses.map(h => { const dx = h.x + Math.sin(h.rot) * (h.d / 2 + 0.8), dz = h.z + Math.cos(h.rot) * (h.d / 2 + 0.8), L = Math.hypot(dx, dz), ux = dx / L, uz = dz / L, al = q.x * ux + q.z * uz;
        return al < 12.5 ? Math.hypot(q.x - ux * 12.5, q.z - uz * 12.5) : al > L ? Math.hypot(q.x - dx, q.z - dz) : Math.abs(q.x * uz - q.z * ux); }));
      const tree = [[3.9, -1.2], [3.4, -1.7], [4.4, -0.8], [3.0, -2.2], [-4.4, -1.8], [-3.8, -2.4]].map(([a, b]) => AC.clone().addScaledVector(W.aR, a).addScaledVector(W.aIn, b)).reduce((best, q) => pathGap(q) > pathGap(best) + 0.01 ? q : best);
      W.akTree = tree.clone(); put(new THREE.CylinderGeometry(0.3, 0.5, 5.6, 8), 0x4a3f33, tree, 2.8);
      for (let k = 0; k < 7; k++) { const a = k / 7 * 6.28, o = tree.clone().add(V(Math.cos(a) * rand(0.6, 1.5), 0, Math.sin(a) * rand(0.6, 1.5))); const cg = new THREE.SphereGeometry(rand(1.4, 2.1), 16, 11).scale(1, 0.86, 1), cm = put(cg, [0x649436, 0x89ad41, 0x37794b][k % 3], o, 5.9 + rand(-0.3, 1.1)), cc = cg.attributes.color, cn = cg.attributes.normal;
        for (let i = 0; i < cc.count; i++) { const f = 0.5 + 0.5 * (cn.getY(i) * 0.5 + 0.5); cc.setXYZ(i, cc.getX(i) * f, cc.getY(i) * f, cc.getZ(i) * f); } (W.akhraBalls = W.akhraBalls || []).push({ x: o.x, y: cm.position.y, z: o.z, r: cg.parameters.radius }); } /* soft canopy, darker underneath */
      for (let k = 0; k < 5; k++) { const side = k % 2 ? 1 : -1, q = AC.clone().addScaledVector(W.aIn, 2.2 + rand(-0.4, 0.4)).addScaledVector(W.aR, side * (3.3 + k * 0.25)), yw = rand(0, 6.28), col = [0x2e241a, 0x5a3a22, 0x7a2a22][k % 3];
        for (const o of [-0.065, 0.065]) put(new THREE.BoxGeometry(0.1, 0.02, 0.26), col, q.clone().add(V(Math.cos(yw) * o, 0, -Math.sin(yw) * o)), 0.012, yw); } /* sandals left at the edge: people dance barefoot */
      for (const o of props) { if (o.geometry.index) o.geometry = o.geometry.toNonIndexed(); scene.add(o); }
      scene.updateMatrixWorld(true); C.bakeStatic(props, C.kit.shade(Mat({ vertexColors: true, roughness: 0.95 }), { crown:true }));
      if (C.leafCoat && W.akhraBalls) C.leafCoat(W.akhraBalls); /* the shade tree gets its leaves too */
      // what you can bump into
      if (C.props) C.props.push({ x: bench.x + W.aIn.x * 0.6, z: bench.z + W.aIn.z * 0.6, r: 0.4 }, { x: bench.x - W.aIn.x * 0.6, z: bench.z - W.aIn.z * 0.6, r: 0.4 }, { x: cot.x, z: cot.z, r: 0.9 }, { x: tree.x, z: tree.z, r: 0.55, top: 9, cr: 2.4, cy: 4.2 });
      W.akhraProps = { bench, cot, tree };
    }
    W.tamak = C.dhamsaMesh(); W.tamak.scale.setScalar(1.35); W.tamak.position.copy(AKHRA); scene.add(W.tamak);
    W.tumdak = C.madalMesh(); W.tumdak.children.filter(o => o.material && o.material.isMeshBasicMaterial).forEach(o => W.tumdak.remove(o)); W.tumdak.scale.setScalar(1.25); W.tumdak.position.copy(AKHRA).addScaledVector(W.aR, 0.95); W.tumdak.position.y = 0.42; W.tumdak.rotation.set(0, Math.atan2(W.aR.x, W.aR.z), Math.PI / 2); scene.add(W.tumdak);

    /* --- archery ground: a shooting line, and a banana-trunk target out past the houses --- */
    const paste = Mat({ color: 0xf6eedd, roughness: 0.9 }), red = Mat({ color: 0xc0281e, roughness: 0.6 });
    const aDir = t1.copy(TARGET).sub(ARCH).setY(0).normalize().clone(); W.aDir = aDir; W.aSide = V(aDir.z, 0, -aDir.x);
    const line = mesh(new THREE.BoxGeometry(2.6, 0.02, 0.1), paste, ARCH.x + aDir.x * 0.6, 0.02, ARCH.z + aDir.z * 0.6, scene); line.rotation.y = Math.atan2(aDir.x, aDir.z);
    const flag = (pos, col) => { const g2 = new THREE.Group(); g2.position.copy(pos); mesh(new THREE.CylinderGeometry(0.03, 0.04, 3.2, 6), wood, 0, 1.6, 0, g2); const f = mesh(new THREE.PlaneGeometry(0.9, 0.5, 9, 3).translate(.45,0,0), Mat({ color: col, roughness: 0.8, side: THREE.DoubleSide }), 0.03, 2.9, 0, g2); f.name = 'cloth'; scene.add(g2); return g2; };
    W.flags = [flag(ARCH.clone().addScaledVector(W.aSide, -2.4).addScaledVector(W.aDir, -0.6), 0xffb347), flag(FSTAND.clone().addScaledVector(V(-FSTAND.z, 0, FSTAND.x).normalize(), 1.6), 0x3f8fb8)];
    { // the lane is worn into the grass: a trodden patch at the line, a path to the target, scuffs where arrows were fetched
      const L = ARCH.distanceTo(TARGET) + 1.6, laneTex = C.canvasTex(128, 512, (c, w, h) => {
        const g = c.createLinearGradient(0, 0, w, 0); g.addColorStop(0, 'rgba(120,96,64,0)'); g.addColorStop(0.5, 'rgba(120,96,64,.42)'); g.addColorStop(1, 'rgba(120,96,64,0)'); c.fillStyle = g; c.fillRect(0, 0, w, h);
        for (const [y, r] of [[h * 0.93, 70], [h * 0.06, 50]]) { const rg = c.createRadialGradient(w / 2, y, 0, w / 2, y, r); rg.addColorStop(0, 'rgba(104,82,54,.6)'); rg.addColorStop(1, 'rgba(104,82,54,0)'); c.fillStyle = rg; c.fillRect(0, 0, w, h); }
        for (let i = 0; i < 160; i++) { const y = rand(0, h), x = w / 2 + rand(-1, 1) * w * 0.25; c.fillStyle = i % 2 ? 'rgba(80,62,40,.3)' : 'rgba(170,150,110,.3)'; c.beginPath(); c.ellipse(x, y, 2.5, 5, rand(-0.3, 0.3), 0, 6.28); c.fill(); }
        const e = c.createLinearGradient(0, 0, 0, h); e.addColorStop(0, 'rgba(0,0,0,0)'); e.addColorStop(0.06, 'rgba(0,0,0,1)'); e.addColorStop(0.94, 'rgba(0,0,0,1)'); e.addColorStop(1, 'rgba(0,0,0,0)');
        c.globalCompositeOperation = 'destination-in'; c.fillStyle = e; c.fillRect(0, 0, w, h); c.globalCompositeOperation = 'source-over'; });
      const lane = mesh(new THREE.PlaneGeometry(2.4, L).rotateX(-Math.PI / 2), Mat({ map: laneTex, roughness: 1, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -1 }), 0, 0.012, 0, scene);
      lane.position.copy(ARCH).lerp(TARGET, 0.5).setY(0.012); lane.rotation.y = Math.atan2(aDir.x, aDir.z);
      // at the line: spare arrows stuck in the ground, a marker peg at each end of the line
      const parts = [], put = (g, hex, p, rx = 0, ry = 0, rz = 0) => { const o = new THREE.Mesh(vcol(g, hex)); o.position.copy(p); o.rotation.set(rx, ry, rz); parts.push(o); scene.add(o); };
      const at = (side, fwd, y = 0) => ARCH.clone().addScaledVector(W.aSide, side).addScaledVector(aDir, fwd).setY(y);
      for (let k = 0; k < 6; k++) { const p = at(-1.05 + rand(-0.08, 0.08), -0.25 + rand(-0.08, 0.08), 0.36); put(new THREE.CylinderGeometry(0.014, 0.014, 0.8, 5), 0x6a5541, p, rand(-0.12, 0.12), 0, rand(-0.12, 0.12));
        put(new THREE.BoxGeometry(0.01, 0.13, 0.08), 0xffc23a, p.clone().setY(0.7), 0, rand(0, 3), 0); }
      for (const sd of [-1.35, 1.35]) put(new THREE.CylinderGeometry(0.03, 0.04, 0.32, 6), 0x5e4630, at(sd, 0.6, 0.16));
      scene.updateMatrixWorld(true); C.bakeStatic(parts, Mat({ vertexColors: true, roughness: 0.8 })); }
    const tg = new THREE.Group(); tg.position.copy(TARGET); scene.add(tg); W.target = tg;
    tg.rotation.y = Math.atan2(-aDir.x, -aDir.z); // local +z faces the shooter
    // the target: a banana trunk in a mound of earth with a coiled-straw face lashed to it, torn leaves arching out on top and
    // dry ones hanging down the sides. One picture (drawn here) and one mesh: one draw. The rings' radii match the hit zone.
    { const tex = C.canvasTex(1024, 512, (c, w, h) => {
        c.clearRect(0, 0, w, h); c.fillStyle = '#fff'; c.fillRect(0, 0, 512, 512); // white round the face: rope, earth and stubs take their own colour here
        const ringAt = (r) => r / 0.7 * 256, blot = (r, col, a) => { c.globalAlpha = a; c.fillStyle = col; c.beginPath(); for (let k = 0; k <= 90; k++) { const t = k / 90 * 6.2832, q = ringAt(r) + (k === 90 ? 0 : Math.sin(t * 9 + r * 40) * 1.2 + Math.sin(t * 23) * 0.9); c.lineTo(256 + Math.cos(t) * q, 256 + Math.sin(t) * q); } c.fill(); c.globalAlpha = 1; };
        blot(0.69, '#a8874e', 1); for (const [r, col] of [[0.62, '#f4ead6'], [0.47, '#bd2f22'], [0.3, '#f4ead6'], [0.13, '#bd2f22']]) blot(r, col, 1);
        for (let r = 0.03; r < 0.68; r += 0.034) { c.lineWidth = 2.6; c.strokeStyle = 'rgba(70,44,20,.34)'; c.beginPath(); c.arc(256, 256, ringAt(r), 0, 6.29); c.stroke(); // the coils of straw, stitched round and round
          for (let k = 0, n = Math.round(r * 150); k < n; k++) { const t = k / n * 6.2832 + r * 9, a = ringAt(r), b = ringAt(r + 0.026); c.lineWidth = 1.6; c.strokeStyle = k % 3 ? 'rgba(80,50,24,.2)' : 'rgba(255,246,220,.3)'; c.beginPath(); c.moveTo(256 + Math.cos(t) * a, 256 + Math.sin(t) * a); c.lineTo(256 + Math.cos(t + 0.02) * b, 256 + Math.sin(t + 0.02) * b); c.stroke(); } }
        // the trunk: sheaths wrapped over one another, cream and green, stained brown where they dried
        c.save(); c.beginPath(); c.rect(768, 0, 256, 512); c.clip(); c.fillStyle = '#a9b373'; c.fillRect(768, 0, 256, 512);
        for (let k = 0; k < 230; k++) { const x = 768 + rand(-6, 256), y = rand(-160, 512), l = rand(60, 280); c.globalAlpha = rand(0.12, 0.42); c.fillStyle = ['#7f9150', '#cdd09a', '#8f7a45', '#dfdcae', '#6d7f42'][k % 5]; c.fillRect(x, y, rand(1.5, 8), l); }
        for (let k = 0; k < 7; k++) { const x = 768 + 18 + k * 36.5, top = (k * 197) % 430, g = c.createLinearGradient(x, 0, x + 26, 0); g.addColorStop(0, 'rgba(58,44,22,.75)'); g.addColorStop(0.18, 'rgba(74,62,30,.35)'); g.addColorStop(1, 'rgba(74,62,30,0)'); c.globalAlpha = 1; c.fillStyle = g; c.beginPath(); c.moveTo(x, 512); c.quadraticCurveTo(x - 4, top + 90, x + 14, top); c.lineTo(x + 26, top + 40); c.lineTo(x + 26, 512); c.fill(); }
        for (let k = 0; k < 60; k++) { c.globalAlpha = rand(0.12, 0.4); c.fillStyle = k % 2 ? '#5e3f22' : '#7a5a34'; c.beginPath(); c.ellipse(768 + rand(0, 256), 512 * Math.pow(Math.random(), 0.7), rand(2, 7), rand(5, 26), 0, 0, 6.3); c.fill(); }
        c.restore(); c.globalAlpha = 1;
        // a leaf, stalk at the bottom: veins run out from the midrib, and the wind has torn it along them
        const wide = (t) => 116 * Math.pow(Math.sin(Math.PI * clamp(0.06 + t * 0.94, 0, 1)), 0.45) * (t > 0.9 ? 1 - (t - 0.9) * 4 : 1);
        for (const sd of [-1, 1]) { let y = 440; while (y > 14) { const torn = Math.random() < 0.3, step = torn ? rand(24, 60) : rand(20, 44), y1 = Math.max(12, y - step), slip = rand(-7, 7), t0 = (440 - y) / 428, t1b = (440 - y1) / 428, reach = rand(0.86, 1);
            const x0 = 640 + sd * wide(t0) * reach, x1 = 640 + sd * wide(t1b) * reach, up = 26; c.save(); c.beginPath(); c.moveTo(640, y + 1); c.lineTo(x0, y - up + slip + (torn ? -4 : 1)); c.quadraticCurveTo((x0 + x1) / 2 + sd * 4, (y + y1) / 2 - up + slip, x1, y1 - up + slip + (torn ? 5 : 0)); c.lineTo(640, y1); c.closePath(); c.clip();
            const g = c.createLinearGradient(640, 0, 640 + sd * 118, 0); g.addColorStop(0, '#a5c263'); g.addColorStop(0.2, '#7da548'); g.addColorStop(0.86, '#648f3b'); g.addColorStop(0.97, '#a99a4c'); g.addColorStop(1, '#86683a'); c.fillStyle = g; c.fillRect(512, 0, 256, 512);
            for (let v = y + 30; v > y1 - 40; v -= 3.4) { c.lineWidth = 1.3; c.strokeStyle = Math.round(v / 3.4) % 2 ? 'rgba(38,72,22,.3)' : 'rgba(200,222,130,.28)'; c.beginPath(); c.moveTo(640, v); c.lineTo(640 + sd * 124, v - 28); c.stroke(); } c.restore(); y = y1; } }
        const mid = c.createLinearGradient(632, 0, 648, 0); mid.addColorStop(0, '#8fa553'); mid.addColorStop(0.5, '#e6e8b0'); mid.addColorStop(1, '#8fa553'); c.fillStyle = mid; c.beginPath(); c.moveTo(630, 512); c.lineTo(650, 512); c.lineTo(642.5, 14); c.lineTo(637.5, 14); c.fill(); });
      const parts = [], PLAIN = [0.008, 0.008], low = C.QUALITY < 1;
      const cell = (g, f) => { const u = g.attributes.uv; for (let i = 0; i < u.count; i++) { const [a, b] = f(u.getX(i), u.getY(i)); u.setXY(i, a, b); } return g; };
      const put = (g, hex, f = () => PLAIN) => { parts.push(vcol(cell(g, f), hex)); return g; };
      const bark = (u, v) => [0.752 + u * 0.246, v * 0.99 + 0.005], face = (u, v) => [0.25 + (u - 0.5) * 0.66 / 0.7 * 0.5, 0.5 + (v - 0.5) * 0.66 / 0.7], blade = (u, v) => [0.505 + u * 0.24, v * 0.985 + 0.005];
      const trunk = put(new THREE.LatheGeometry([[0.43, 0.06], [0.385, 0.22], [0.35, 0.6], [0.335, 1.2], [0.325, 1.8], [0.305, 2.3], [0.27, 2.62], [0.16, 2.78]].map(p => new THREE.Vector2(p[0], p[1])), low ? 12 : 18), 0xf2f0dc, bark);
      { const q = trunk.attributes.position; for (let i = 0; i < q.count; i++) { const a = Math.atan2(q.getZ(i), q.getX(i)), k = 1 + 0.035 * Math.sin(a * 3 + 1) + 0.02 * Math.sin(a * 5); q.setX(i, q.getX(i) * k); q.setZ(i, q.getZ(i) * k); } }
      put(new THREE.CylinderGeometry(0.67, 0.67, 0.075, low ? 24 : 36, 1, true).rotateX(Math.PI / 2).translate(0, FACE_Y, 0.355), 0x9a7a44); put(new THREE.CircleGeometry(0.67, low ? 24 : 36).rotateY(Math.PI).translate(0, FACE_Y, 0.318), 0x8a6c3c);
      put(new THREE.CircleGeometry(0.66, low ? 24 : 40).translate(0, FACE_Y, 0.393), 0xffffff, face);
      for (const y of [0.52, 2.2]) for (let k = 0; k < 3; k++) put(new THREE.TorusGeometry(y > 1 ? 0.325 : 0.37, 0.022, low ? 3 : 4, low ? 10 : 16).rotateX(Math.PI / 2 + (k - 1) * 0.05).translate(0, y + k * 0.04, 0), k % 2 ? 0xb99c62 : 0xa58850); // rope
      { const g = put(new THREE.CylinderGeometry(0.4, 0.82, 0.2, 16, 1).translate(0, 0.1, 0), 0x6e5a40), q = g.attributes.position; for (let i = 0; i < q.count; i++) { const a = Math.atan2(q.getZ(i), q.getX(i)), k = 1 + 0.09 * Math.sin(a * 3) + 0.05 * Math.sin(a * 7 + 2); q.setX(i, q.getX(i) * k); q.setZ(i, q.getZ(i) * k); } }
      for (let k = 0; k < 12; k++) { const a = rand(0, Math.PI * 2), y = rand(0.6, 2.1); if (Math.abs(y - FACE_Y) < 0.75 && Math.sin(a) > 0.1) continue; put(new THREE.CircleGeometry(0.022, 6).rotateY(Math.PI / 2 - a).translate(Math.cos(a) * 0.365, y, Math.sin(a) * 0.365), 0x3a3324); } // old holes, off the painted face (it looks along +z)
      // a leaf bends along its length: it leaves the top at `rise` (0 = straight up), ends turned `bend` further, and is folded along its midrib
      const leaf = (yaw, rise, bend, L, W2, hex, y0 = 2.6, r0 = 0.1) => { const n = low ? 6 : 10, g = new THREE.PlaneGeometry(1, 1, 4, n), q = g.attributes.position; let x = r0, y = y0; const P2 = [];
        for (let k = 0; k <= n; k++) { const t = k / n, a = rise + bend * Math.pow(t, 1.3); P2.push([x, y, a]); x += Math.sin(a) * L / n; y += Math.cos(a) * L / n; }
        for (let i = 0; i < q.count; i++) { const k = Math.round((0.5 - q.getY(i)) * n), [px, py, a] = P2[n - k], s2 = q.getX(i), up = Math.abs(s2) * W2 * 0.5 + Math.sin(k * 2.1 + s2 * 5) * 0.012; q.setXYZ(i, s2 * W2, py + Math.sin(a) * up, px - Math.cos(a) * up); }
        return put(g.rotateY(yaw), hex, blade); };
      for (let i = 0; i < 6; i++) leaf(i * Math.PI / 3 + 0.5 + rand(-0.15, 0.15), 0.28 + (i % 3) * 0.17, 1.75 + (i % 2) * 0.35, 1.75 - (i % 3) * 0.12, 0.6, [0xffffff, 0xeaf5d2, 0xf6f2cf][i % 3]);
      for (const a of [1.75, 2.75, 3.6, 4.55]) leaf(a, 1.9, 1.15, 1.25 + rand(-0.15, 0.15), 0.4, 0xe8a98c, 2.52, 0.2); // last season's, dry against the trunk (never over the face)
      put(new THREE.ConeGeometry(0.055, 0.95, 7, 1, true).translate(0.02, 3.1, 0), 0xb9cf78); // the new leaf, still rolled up
      const bm = C.kit.shade(Mat({ map: tex, vertexColors: true, alphaTest: 0.4, side: THREE.DoubleSide, roughness: 0.85 }), { ao: 0.7 });
      const tm = new THREE.Mesh(C.mergeGeometries(parts), bm); tm.name = 'target'; tm.castShadow = tm.receiveShadow = true; tg.add(tm); }
    // arrows: five to shoot and one on the string, all drawn by one instanced mesh that follows these placeholders
    { const g = [vcol(new THREE.CylinderGeometry(0.028, 0.028, 0.85, 6).rotateX(Math.PI / 2), 0x6a5541), vcol(new THREE.ConeGeometry(0.055, 0.14, 6).rotateX(Math.PI / 2).translate(0, 0, 0.48), 0x2b2620)];
      for (const r of [0, Math.PI / 2]) g.push(vcol(new THREE.PlaneGeometry(0.2, 0.24).rotateY(Math.PI / 2).rotateZ(r).translate(0, 0, -0.34), 0xffc23a));
      W.arrowIM = new THREE.InstancedMesh(C.mergeGeometries(g), Mat({ vertexColors: true, roughness: 0.6, side: THREE.DoubleSide }), 6); W.arrowIM.frustumCulled = false; scene.add(W.arrowIM);
      W.arrows = []; for (let i = 0; i < 6; i++) { const a = new THREE.Object3D(); a.visible = false; scene.add(a); W.arrows.push(a); } W.nocked = W.arrows[5]; }
    // the bow: a bamboo stave bent toward the target with a cloth grip, and its string (shown only while shooting)
    { const L = 0.9, curve = new THREE.CatmullRomCurve3([V(0, -L, -0.1), V(0, -L / 2, 0.025), V(0, 0, 0.05), V(0, L / 2, 0.025), V(0, L, -0.1)]);
      const sg2 = C.mergeGeometries([vcol(new THREE.TubeGeometry(curve, 20, 0.03, 6), 0xd8b66a), vcol(new THREE.CylinderGeometry(0.042, 0.042, 0.18, 6).translate(0, 0, 0.05), 0x7a2a1e)]);
      W.bow = new THREE.Group(); W.bow.add(new THREE.Mesh(sg2, Mat({ vertexColors: true, roughness: 0.6 }))); W.bowL = L;
      W.bowString = new THREE.Line(new THREE.BufferGeometry().setFromPoints([V(0, L, -0.1), V(0, 0, -0.1), V(0, -L, -0.1)]), new THREE.LineBasicMaterial({ color: 0xf2efe6 })); W.bow.add(W.bowString);
      W.bow.visible = false; scene.add(W.bow); }

    /* --- the pond --- */
    W.fIn = t1.copy(FSTAND).sub(POND).setY(0).normalize().clone();
    { const PR = 3.2, BR = 3.9, fa = Math.atan2(W.fIn.z, W.fIn.x); // fa: the side you fish from (the camera is behind you there)
      const away = (a, w) => Math.abs(Math.atan2(Math.sin(a - fa), Math.cos(a - fa))) > w; // keep tall things off the camera side
      // Use the same outline for wet mud, water and the small surface ripples.
      // The fishing spot stays clear and the ducks keep their full swimming radius.
      function shoreline(radius) {
        const geo = new THREE.CircleGeometry(radius,64).rotateX(-Math.PI/2);
        const p = geo.attributes.position;
        for (let i=1;i<p.count;i++) {
          const a = Math.atan2(p.getZ(i),p.getX(i));
          const r = radius*(1+.033*Math.sin(5*a)+.022*Math.sin(9*a)+.012*Math.cos(16*a));
          p.setXYZ(i,r*Math.cos(a),0,r*Math.sin(a));
        }
        return geo;
      }
      // bank: dark wet mud at the waterline drying out to earth, flecked with grit
      const bankTex = C.canvasTex(256, 256, (c, w) => { const m = w / (2 * BR), cx = w / 2;
        const g = c.createRadialGradient(cx, cx, PR * m * 0.96, cx, cx, BR * m); g.addColorStop(0, '#34281c'); g.addColorStop(0.3, '#55422f'); g.addColorStop(0.75, 'rgba(112,94,66,.7)'); g.addColorStop(1, 'rgba(112,94,66,0)');
        c.fillStyle = g; c.fillRect(0, 0, w, w); for (let i = 0; i < 900; i++) { c.fillStyle = i % 2 ? 'rgba(40,30,20,.35)' : 'rgba(170,150,115,.3)'; c.fillRect(rand(0, w), rand(0, w), 1.5, 1.5); } });
      mesh(shoreline(BR), Mat({ map: bankTex, roughness: 1, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -1 }), POND.x, 0.015, POND.z, scene);
      // water: deep in the middle, shallow and green at the edge, with a sky sheen; a second layer of wavelets drifts over it
      const waterTex = C.canvasTex(256, 256, (c, w) => { const cx = w / 2, g = c.createRadialGradient(cx, cx, 0, cx, cx, cx);
        g.addColorStop(0, '#24607d'); g.addColorStop(0.6, '#2f7b92'); g.addColorStop(0.9, '#4f8f84'); g.addColorStop(1, '#5e8f6c'); c.fillStyle = g; c.fillRect(0, 0, w, w);
        const s = c.createLinearGradient(0, 0, w, w); s.addColorStop(0, 'rgba(255,255,255,0)'); s.addColorStop(0.45, 'rgba(220,240,255,.16)'); s.addColorStop(0.6, 'rgba(255,255,255,0)'); c.fillStyle = s; c.fillRect(0, 0, w, w); });
      // small depth offsets for bank < water < wavelets: a big one buried the lily pads at low camera angles
      W.water = mesh(shoreline(PR), Mat({ map: waterTex, roughness: 0.2, transparent: true, opacity: 0.94, polygonOffset: true, polygonOffsetFactor: -2 }), POND.x, 0.03, POND.z, scene);
      const waveTex = C.canvasTex(128, 128, (c, w) => { c.lineWidth = 1.4; for (let i = 0; i < 46; i++) { const x = rand(0, w), y = rand(0, w), l = rand(8, 22); c.strokeStyle = `rgba(235,248,255,${rand(0.15, 0.4).toFixed(2)})`; c.beginPath(); c.moveTo(x, y); c.quadraticCurveTo(x + l / 2, y - 2.5, x + l, y); c.stroke(); } });
      waveTex.wrapS = waveTex.wrapT = THREE.RepeatWrapping; waveTex.repeat.set(3, 3);
      scene.userData.waterMat = C.kit.shade(W.water.material, {water:true}); /* the weather dulls the water's glitter in rain (weather.js) */
      W.waves = mesh(shoreline(PR * 0.97), new THREE.MeshBasicMaterial({ map: waveTex, transparent: true, opacity: 0.085, depthWrite: false, blending: THREE.AdditiveBlending, polygonOffset: true, polygonOffsetFactor: -3 }), POND.x, 0.034, POND.z, scene);
      // ripple rings (one draw, hidden when still): faded by dimming their colour, as they add light
      const RN = 14; W.rip = new THREE.InstancedMesh(new THREE.RingGeometry(0.86, 1, 28).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }), RN);
      // Fixed world bounds include the furthest possible wake. Avoid drawing
      // all three instance pools behind the yard camera on every frame.
      W.rip.boundingSphere = new THREE.Sphere(POND.clone(),4); W.rip.visible = false; W.rip.renderOrder = 2; W.ripples = []; for (let i = 0; i < RN; i++) { W.ripples.push({ t: 9, x: 0, z: 0, s: 1 }); W.rip.setMatrixAt(i, new THREE.Matrix4().makeScale(0, 0, 0)); W.rip.setColorAt(i, new THREE.Color(0)); } scene.add(W.rip);
      // ducks paddling round the pond (one instanced draw; the second is a brown one)
      { const dg = C.mergeGeometries ? creatures(THREE, C.mergeGeometries).duck().translate(0, -0.1, 0) : null;
        if (dg) { W.ducks = new THREE.InstancedMesh(dg, Mat({ vertexColors: true, roughness: 0.7 }), 3); W.ducks.boundingSphere = new THREE.Sphere(POND.clone(),3.1); W.duckS = [[2.15, 0.16, 0], [1.75, -0.12, 2.1], [2.45, 0.1, 4.2]];
          [0xffffff, 0xa98a62, 0xffffff].forEach((c, i) => W.ducks.setColorAt(i, new THREE.Color(c))); scene.add(W.ducks); } }
      // the rest is one vertex-coloured draw: reeds and cattails, lily pads with lotus, stones, a washing stone and a pot
      const parts = [], put = (g, hex, x, y, z, rx = 0, ry = 0, rz = 0) => { const o = new THREE.Mesh(vcol(g, hex)); o.position.set(POND.x + x, y, POND.z + z); o.rotation.set(rx, ry, rz); parts.push(o); scene.add(o); return o; };
      // Low sedges and little stones between the cattails, in the same draw.
      for (let k=0;k<32;k++) {
        const a=fa+k*Math.PI/16;
        if (!away(a,.45) || k%6===0) continue;
        const r=3.38+.2*Math.sin(k*19.1), x=r*Math.cos(a), z=r*Math.sin(a);
        const size=.09+.055*Math.cos(k*5);
        put(new THREE.SphereGeometry(size,5,3).scale(1.58,.81,1), k%2 ? 0xb89f76 : 0x61523f, x,.045,z,0,k);
        for (let j=-2;j<=2;j++) {
          const h=.29+.13*Math.cos(k*8+j);
          put(new THREE.ConeGeometry(.052,h,3),[0x639740,0xa8b83e,0x518231][(k+j+3)%3],
            x+.1*j,h*.48,z+.09*Math.sin(j+k),j*.32,k,-j*.39);
        }
      }
      for (let k = 0; k < 13; k++) { const a = k / 13 * 6.28 + rand(-0.15, 0.15); if (!away(a, 0.95)) continue; const r = rand(3.05, 3.5), cx = Math.cos(a) * r, cz = Math.sin(a) * r;
        for (let b = 0; b < 8; b++) { const h = rand(0.6, 1.3); put(new THREE.ConeGeometry(0.022, h, 3), [0x4f7d35, 0x5f8a3a, 0x3e6b2c][b % 3], cx + rand(-0.2, 0.2), h / 2, cz + rand(-0.2, 0.2), rand(-0.22, 0.22), 0, rand(-0.22, 0.22)); }
        if (k % 2) { const x = cx + rand(-0.1, 0.1), z = cz + rand(-0.1, 0.1); put(new THREE.CylinderGeometry(0.008, 0.008, 1.1, 3), 0x6f7a3a, x, 0.55, z); put(new THREE.CylinderGeometry(0.03, 0.03, 0.16, 6), 0x5a3a22, x, 1.12, z); } }
      for (let k = 0; k < 16; k++) { const a = rand(0, 6.28); if (!away(a, 0.55)) continue; const r = rand(1.5, 2.8), x = Math.cos(a) * r, z = Math.sin(a) * r, s = rand(0.24, 0.4);
        put(new THREE.CylinderGeometry(s, s, 0.012, 12, 1, false, 0.35, 6.28 - 0.7), k % 3 ? 0x6aa84a : 0x58953c, x, 0.075, z, 0, rand(0, 6.28)); // clear of the water's depth offset
        if (k % 4 === 0) { for (let q = 0; q < 12; q++) { const inner = q >= 6, pa = q / 6 * Math.PI * 2 + (inner ? 0.5 : 0), pr = inner ? 0.05 : 0.09; put(new THREE.SphereGeometry(inner ? 0.05 : 0.07, 6, 4).scale(0.45, 0.3, 1).translate(0, 0, pr), inner ? 0xf6c2d4 : 0xe98fb0, x, 0.12 + (inner ? 0.04 : 0), z, inner ? -0.9 : -0.55, pa, 0); } // a lotus: two rings of petals
          put(new THREE.SphereGeometry(0.035, 6, 4), 0xe8c547, x, 0.15, z); } }
      for (let k = 0; k < 10; k++) { const a = rand(0, 6.28), r = rand(3.25, 3.75), s = rand(0.1, 0.22); put(C.kit.lumpy(new THREE.SphereGeometry(s, 9, 7), s, k * 1.7).scale(1.3, 0.55, 1), [0x8a8478, 0x6f6a60, 0x9a9488][k % 3], Math.cos(a) * r, s * 0.25, Math.sin(a) * r, 0, rand(0, 3)); }
      { const a = fa + 1.75, x = Math.cos(a) * 3.15, z = Math.sin(a) * 3.15; put(new THREE.BoxGeometry(0.95, 0.12, 0.55), 0x7d776c, x, 0.07, z, 0, -a, 0.16);
        put(new THREE.SphereGeometry(0.2, 9, 7).scale(1, 0.95, 1), 0x9a4c2a, x + Math.cos(a) * 0.75, 0.2, z + Math.sin(a) * 0.75); put(new THREE.CylinderGeometry(0.075, 0.1, 0.08, 9), 0x8a4222, x + Math.cos(a) * 0.75, 0.4, z + Math.sin(a) * 0.75); }
      // a woven bamboo basket on the bank beside where you stand: the fish you land go into it and stay for the day
      { const bx = W.fIn.x * 3.55 - W.fIn.z * 0.95, bz = W.fIn.z * 3.55 + W.fIn.x * 0.95; W.basket = V(POND.x + bx, 0, POND.z + bz);
        put(new THREE.CylinderGeometry(0.3, 0.22, 0.3, 12, 1, true), 0xb89454, bx, 0.15, bz); put(new THREE.CylinderGeometry(0.29, 0.21, 0.3, 12, 1, true).scale(-1, 1, 1), 0x7a5c30, bx, 0.15, bz);
        put(new THREE.CylinderGeometry(0.215, 0.215, 0.03, 12), 0x5a4426, bx, 0.03, bz); put(new THREE.TorusGeometry(0.3, 0.025, 5, 14).rotateX(Math.PI / 2), 0x8a6a3a, bx, 0.3, bz);
        for (let k = 0; k < 3; k++) put(new THREE.TorusGeometry(0.235 + k * 0.025, 0.008, 4, 14).rotateX(Math.PI / 2), 0x8a6a3a, bx, 0.07 + k * 0.08, bz); }
      scene.updateMatrixWorld(true); C.bakeStatic(parts, C.kit.shade(Mat({ vertexColors: true, roughness: 0.9 }),{plant:'bank'}));
      { const fg = new THREE.SphereGeometry(0.2, 10, 8).scale(0.42, 0.6, 1.3), pa = fg.attributes.position; // one fish shape, tail pinched flat and fanned
        for (let i = 0; i < pa.count; i++) { const k = Math.min(1, Math.max(0, (-pa.getZ(i) - 0.1) / 0.14)); pa.setX(i, pa.getX(i) * (1 - 0.85 * k)); pa.setY(i, pa.getY(i) * (1 + 1.2 * k * k)); } fg.computeVertexNormals();
        W.catchIM = new THREE.InstancedMesh(fg, Mat({ color: 0xc9d3d8, roughness: 0.35 }), 6); W.catchIM.count = 0; W.catchIM.visible = false; W.catchIM.boundingSphere = new THREE.Sphere(W.basket.clone(),.94); scene.add(W.catchIM); }
      // ---- small things to find around the village (the journal in the pause menu lists them). Everyday things only.
      // Six are new and static, baked into one mesh (one draw); the rest are scenes that already live here.
      { const fp = [], at = (g, hex, x, y, z, rx = 0, ry = 0, rz = 0) => { const o = new THREE.Mesh(vcol(g, hex)); o.position.set(x, y, z); o.rotation.set(rx, ry, rz); fp.push(o); scene.add(o); return o; };
        const H = C.houses, front = (h, out, side) => [h.x + Math.sin(h.rot) * out + Math.cos(h.rot) * side, h.z + Math.cos(h.rot) * out - Math.sin(h.rot) * side], F = W.finds = {};
        if (W.akTree) { const x = W.akTree.x + 0.55, z = W.akTree.z + 0.2; F.nest = V(W.akTree.x, 0, W.akTree.z); // a nest in the fork of the shade tree, three eggs
          at(new THREE.TorusGeometry(0.2, 0.08, 5, 10).rotateX(Math.PI / 2), 0x6a5236, x, 2.25, z); at(new THREE.CylinderGeometry(0.2, 0.14, 0.06, 8), 0x4f3d28, x, 2.2, z);
          for (let k = 0; k < 3; k++) at(new THREE.SphereGeometry(0.055, 6, 5).scale(1, 1.25, 1), 0xdfe8ea, x + Math.cos(k * 2.1) * 0.07, 2.27, z + Math.sin(k * 2.1) * 0.07); }
        { const h = H[4 % H.length], [x, z] = front(h, h.d / 2 - 0.2, 1.2); { const [gx, gz] = front(h, h.d / 2 + 1.6, 1.2); F.kite = V(gx, 0, gz); } // a paper kite caught on the thatch, its tail hanging
          at(new THREE.PlaneGeometry(0.5, 0.5).rotateZ(Math.PI / 4), 0xd8482e, x, 3.25, z, -0.7, h.rot, 0.2); at(new THREE.PlaneGeometry(0.5, 0.5).rotateZ(Math.PI / 4).rotateY(Math.PI), 0xd8482e, x, 3.25, z, 0.7, h.rot + Math.PI, 0.2);
          for (let k = 0; k < 4; k++) at(new THREE.BoxGeometry(0.05, 0.14, 0.01), k % 2 ? 0xf2d04a : 0xf6eedd, x + Math.sin(h.rot) * 0.22, 2.9 - k * 0.17, z + Math.cos(h.rot) * 0.22, 0, h.rot, 0.25 * (k % 2 ? 1 : -1)); }
        { const a = Math.atan2(W.fIn.z, W.fIn.x) + 2.7, x = POND.x + Math.cos(a) * 3.5, z = POND.z + Math.sin(a) * 3.5; F.tortoise = V(x, 0, z); // a tortoise sunning on the far bank
          at(new THREE.SphereGeometry(0.2, 9, 6).scale(1, 0.55, 1.2), 0x4a5a2c, x, 0.11, z, 0, a); at(new THREE.SphereGeometry(0.2, 9, 3, 0, 6.28, 0, 1.1).scale(0.85, 0.6, 1.02), 0x6b7a38, x, 0.13, z, 0, a);
          at(new THREE.SphereGeometry(0.06, 6, 5).scale(1, 0.9, 1.3), 0x7d8a4a, x + Math.sin(a) * 0.27, 0.1, z + Math.cos(a) * 0.27); for (const [sx, sz] of [[1, 1], [-1, 1], [1, -1], [-1, -1]]) at(new THREE.SphereGeometry(0.05, 5, 4), 0x5a6a34, x + Math.cos(a) * sx * 0.17 + Math.sin(a) * sz * 0.16, 0.04, z - Math.sin(a) * sx * 0.17 + Math.cos(a) * sz * 0.16); }
        { const h = H[6 % H.length], [x, z] = front(h, h.d / 2 + 0.55, -1.5); F.cat = V(x, 0, z); // a cat asleep in the sun by the wall, curled round
          at(new THREE.TorusGeometry(0.16, 0.085, 6, 12, Math.PI * 1.75).rotateX(Math.PI / 2), 0xc9853c, x, 0.09, z, 0, h.rot); at(new THREE.SphereGeometry(0.09, 7, 6), 0xc9853c, x + 0.15, 0.1, z + 0.05);
          at(new THREE.ConeGeometry(0.03, 0.06, 4), 0xa86a2c, x + 0.19, 0.19, z + 0.02); at(new THREE.ConeGeometry(0.03, 0.06, 4), 0xa86a2c, x + 0.12, 0.19, z + 0.09); }
        { const h = H[2 % H.length], [x, z] = front(h, h.d / 2 + 2.3, 1.7); F.toy = V(x, 0, z); // a child's clay bullock on wheels, left in the yard
          at(new THREE.BoxGeometry(0.34, 0.03, 0.16), 0x7a5a36, x, 0.07, z, 0, h.rot); for (const [sx, sz] of [[1, 1], [-1, 1], [1, -1], [-1, -1]]) at(new THREE.CylinderGeometry(0.05, 0.05, 0.03, 8).rotateX(Math.PI / 2), 0x4a3524, x + Math.cos(h.rot) * sx * 0.12 + Math.sin(h.rot) * sz * 0.09, 0.05, z - Math.sin(h.rot) * sx * 0.12 + Math.cos(h.rot) * sz * 0.09, 0, h.rot);
          at(new THREE.SphereGeometry(0.09, 7, 6).scale(1.5, 1, 0.9), 0xa8552e, x, 0.18, z, 0, h.rot); at(new THREE.SphereGeometry(0.055, 6, 5), 0xa8552e, x + Math.cos(h.rot) * 0.15, 0.24, z - Math.sin(h.rot) * 0.15);
          for (const sg of [1, -1]) at(new THREE.ConeGeometry(0.014, 0.07, 4), 0xe8dcc0, x + Math.cos(h.rot) * 0.16 + Math.sin(h.rot) * sg * 0.035, 0.31, z - Math.sin(h.rot) * 0.16 + Math.cos(h.rot) * sg * 0.035); }
        { const h = H[8 % H.length], [x, z] = front(h, h.d / 2 + 0.12, 1.5); { const [gx, gz] = front(h, h.d / 2 + 1.4, 1.5); F.hive = V(gx, 0, gz); } // a wild honeycomb hanging under the eave
          at(new THREE.SphereGeometry(0.2, 9, 7).scale(1, 1.35, 0.55), 0xc98a1e, x, 2.35, z, 0, h.rot); at(new THREE.SphereGeometry(0.13, 8, 6).scale(1, 1.2, 0.5), 0x8a5a14, x, 2.2, z, 0, h.rot); }
        scene.updateMatrixWorld(true); const fm = C.bakeStatic(fp, Mat({ vertexColors: true, roughness: 0.85, side: THREE.DoubleSide })); if (fm) fm.castShadow = false; }
    }
    W.float = new THREE.Group(); mesh(new THREE.SphereGeometry(0.09, 8, 6), red, 0, 0.05, 0, W.float); mesh(new THREE.SphereGeometry(0.07, 8, 6), paste, 0, 0.13, 0, W.float); W.float.visible = false; scene.add(W.float);
    W.floatHome = POND.clone().addScaledVector(W.fIn, 1.3).setY(0.03);
    W.fishM = new THREE.Group(); { const fm = Mat({ color: 0xc9d3d8, roughness: 0.35 }); const b = mesh(new THREE.SphereGeometry(0.2, 10, 8), fm, 0, 0, 0, W.fishM); b.scale.set(0.45, 0.6, 1.3); const tl = mesh(new THREE.ConeGeometry(0.13, 0.22, 4).rotateX(-Math.PI / 2), fm, 0, 0, -0.33, W.fishM); tl.scale.x = 0.3; } W.fishM.visible = false; scene.add(W.fishM);
    // Sarpa enej: a line of women who sing and dance on the village road at the next stop (in saris, holding the line)
    W.sarpa = [['woman', 0xf1ead9, 0xb8231f], ['worker', 0xb0148c, 0x1f6b45], ['woman', 0xe0489a, 0x3a1a78]].map(([kind, sari, edge]) => { const a = C.actor(C.loaded[kind], rand(1.55, 1.68), true); C.giveFace?.(a, kind);
      C.tint(a, { Skin: [0xa87150, 0x9a6646, 0xb57d5a][(Math.random() * 3) | 0], Hair: 0x120c08, Sari: sari, SariBorder: edge, Pallu: sari, Shirt: edge, Vest: edge, Pants: sari }); a.play('Walk', { ts: 0.6 }); a.wrap.visible = false; scene.add(a.wrap); return a; });
    // a marigold string over each door that still wants a song today
    W.jale = JALE.map(j => { const s2 = new THREE.Sprite(new THREE.SpriteMaterial({ map: C.glowTex, color: 0xffc21c, transparent: true, opacity: 0.8, depthWrite: false, blending: THREE.AdditiveBlending })); s2.scale.setScalar(1.1); s2.position.copy(j.stand).setY(2.3); scene.add(s2); return s2; });

    /* --- objective marker --- */
    W.marker = new THREE.Group(); scene.add(W.marker);
    const beamTex = C.canvasTex(8, 128, (c, w, h) => { const gr = c.createLinearGradient(0, h, 0, 0); gr.addColorStop(0, 'rgba(255,255,255,.95)'); gr.addColorStop(1, 'rgba(255,255,255,0)'); c.fillStyle = gr; c.fillRect(0, 0, w, h); });
    W.beam = mesh(new THREE.CylinderGeometry(0.5, 0.5, 6, 14, 1, true), new THREE.MeshBasicMaterial({ map: beamTex, color: 0xffb347, transparent: true, opacity: 0.5, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, fog: false }), 0, 3, 0, W.marker);
    W.mring = mesh(new THREE.RingGeometry(0.62, 0.78, 28).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0xffb347, transparent: true, opacity: 0.85, depthWrite: false }), 0, 0.04, 0, W.marker);

    for (const s of W.spots) s.k = 0;
    applyPaint(true);
  }
  function applyPaint(instant) { W.spots.forEach((s, i) => { const on = !!save.painted[i]; s.outline.visible = !on && save.ch >= 1; s.art.visible = on; if (on && instant) { s.art.material.opacity = 1; s.k = 1; } }); }

  /* ---------- villagers on story duty ---------- */
  function castCrowd() {
    mother = C.crowd.find(c => c.kind === 'woman') || C.crowd[0];
    majhi = C.crowd.find(c => c.kind === 'man' && c !== mother) || C.crowd[1];
    dancers = C.crowd.filter(c => c !== mother && c !== majhi);
    for (const c of C.crowd) { c.busy = true; c.goingHome = false; c.wrap.visible = true; c.wrap.rotation.z = 0; c.play('Idle', { fade: 0.2 }); }
    mother.wrap.position.copy(W.inside.mother); mother.wrap.rotation.y = 0.5;
    majhi.wrap.position.copy(W.majhiPos); majhi.wrap.rotation.y = faceCentre(W.majhiPos) + 0.5;
    const n = dancers.length, r = 15.4;
    dancers.forEach((c, i) => {
      const a = AA + (i - (n - 1) / 2) * (1.2 / r); c.sBase = polar(a, r).clone(); c.sYaw = Math.atan2(AKHRA.x - c.sBase.x, AKHRA.z - c.sBase.z);
      c.sTan = V(-Math.sin(a), 0, Math.cos(a)); c.wrap.position.copy(c.sBase); c.wrap.rotation.y = c.sYaw; c.sHop = 0;
    });
  }
  function releaseCrowd() {
    for (const c of C.crowd) { c.busy = false; c.goingHome = false; c.wrap.position.copy(c.home); c.wrap.rotation.set(0, c.homeYaw, 0); c.play('Idle', { fade: 0.2 }); }
    C.crowdBudget();
  }

  /* ---------- the animal ---------- */
  const atRing = () => save.ch >= 3;
  function placeAnimal() {
    const b = game.b, bull = C.bull();
    if (atRing()) { b.pos.copy(RING_SPOT); b.yaw = 0; } else { b.pos.copy(GOHAL); b.yaw = W.gohalYaw; }
    bull.wrap.position.copy(b.pos); bull.wrap.rotation.y = b.yaw;
    C.rope.visible = atRing(); C.garland.visible = atRing() || !!save.garland;
    bull.play(atRing() ? 'Idle' : 'Eating', { fade: 0.2 });
    if (save.oiled) C.tint(bull, { Horns: 0xc8301c });
  }

  /* ---------- sticks for drumming ---------- */
  function giveSticks(a) {
    if (a.sticks) return;
    a.sticks = [];
    for (const n of [['FistR', 'Fist.R'], ['FistL', 'Fist.L']]) {
      const hand = a.root.getObjectByName(n[0]) || a.root.getObjectByName(n[1]); if (!hand) continue;
      a.root.updateMatrixWorld(true); const ws = hand.getWorldScale(V());
      const h = new THREE.Group(); h.scale.set(1 / ws.x, 1 / ws.y, 1 / ws.z);
      const st = mesh(new THREE.CylinderGeometry(0.014, 0.02, 0.46, 6), Mat({ color: 0x6b4a2c, roughness: 0.8 }), 0, 0.17, 0, h);
      st.castShadow = true; hand.add(h); h.visible = false; a.sticks.push(h);
    }
  }
  const showSticks = (on) => { const pl = C.player(); if (pl.sticks) pl.sticks.forEach(s => s.visible = on); };

  /* ---------- screen pieces ---------- */
  function fade(fn, hold = 300) {
    S.lock = Math.max(S.lock, (hold + 350) / 1000); $('fade').classList.add('on');
    setTimeout(() => { fn(); setTimeout(() => $('fade').classList.remove('on'), 140); }, hold);
  }
  // Keep new dialogue elements with the module, including when an older
  // installed page picks up the current story script on reconnect.
  $('dlgText').insertAdjacentHTML('beforebegin', '<div id="dlgAward" hidden><canvas width="128" height="128" aria-hidden="true"></canvas><b></b><span></span></div>');
  $('dlgText').insertAdjacentHTML('beforebegin', '<div id="dlgSat" lang="sat" hidden></div>');
  $('dlgText').insertAdjacentHTML('afterend', '<p id="dlgNote" hidden></p><div id="dlgChoices"></div>');
  function say(lines, then, subject, { options = [], keepsake, direct = false } = {}) {
    const award = $('dlgAward');
    award.hidden = !keepsake;
    if (keepsake) {
      award.querySelector('b').textContent = keepsake.title;
      award.querySelector('span').textContent = keepsake.name;
      keepsake.draw(award.querySelector('canvas').getContext('2d'));
    }
    S.dlg = { lines, i: !direct && opens(lines[0]) ? -1 : 0, then, subject, options, t: now(), keys: {} }; $('dlg').hidden = false; showLine();
  }
  // a painted portrait over the dialogue box for the three who speak: Gogo, the Majhi and the Elder (art/face-*.webp,
  // made from Dulor's photos of a Santal wall); anyone else speaks without one
  const FACE = { Gogo: 'Gogo', 'गोगो': 'Gogo', 'ᱜᱚᱜᱚ': 'Gogo', Majhi: 'Majhi', 'माझी': 'Majhi', 'ᱢᱟᱹᱡᱷᱤ': 'Majhi', Elder: 'Elder', 'बुज़ुर्ग': 'Elder' };
  let faces = {}; if (C.murals) Promise.resolve(C.murals()).then(m => { if (m && m.faces) faces = m.faces; });
  function showFace(who) { const f = faces[FACE[who]], el = $('dlgFace'); $('dlgBox').classList.toggle('has-face', !!f); el.hidden = !f;
    if (f) { el.style.backgroundImage = `url(art/${f.file})`; el.dataset.who = FACE[who]; } }
  // A page of talk is [who, text, sets]. What a person says is a speech: two to four whole Santali sentences that people wrote (voices.js),
  // big in Ol Chiki, exactly their meaning under them, and every one of them spoken, the one you hear marked. `text` is then the
  // game's own note (what to do next), smaller and apart, never put in their mouth. (Dulor, 31 Dec: two Santali words over a long
  // line nobody said was only a title.) Which speech: `sets` on the page, else SPEECH by its place in the story; of several, the one
  // not heard for longest. A story nobody has written in Santali yet has no Ol Chiki over it: first they greet you properly, on a page
  // of its own, then the story comes as text. (d.i is -1 on that first page.)
  const hostOf = who => ({ Gogo: 'gogo', Majhi: 'majhi', Elder: 'elder' })[FACE[who]], heard = [], greeted = new Map(); let talked = -1e9;
  const setsOf = l => { if (l[2]) return l[2]; for (const k of Object.keys(T_EN)) { const i = T[k]?.indexOf?.(l) ?? -1; if (i >= 0) return k === 'gogoIdle' && GATED && !F.fin && festDay() === 2 && !festWaiting() ? [...SPEECH.alpana, ...SPEECH['gogoIdle.0']] : SPEECH[k + '.' + i]; } };
  function opens(l) { return !!l && !setsOf(l) && now() - talked > 2.5 && now() - (greeted.get(l[0]) ?? -1e9) > 90; }
  function pickSpeech(sets) { const old = x => heard.lastIndexOf(x.join()), a = sets.slice().sort((x, y) => old(x) - old(y)), fresh = a.filter(x => old(x) < 0).length, s = a[(Math.random() * fresh) | 0]; heard.push(s.join()); if (heard.length > 30) heard.shift(); return s; }
  const pageOf = d => (d.i < 0 ? [d.lines[0][0], '', hostOf(d.lines[0][0]) === 'gogo' ? SPEECH['gogoIdle.0'] : SPEECH.greet] : d.lines[d.i]);
  function speechOn(d) { const sets = setsOf(pageOf(d)); return sets ? (d.keys[d.i] ??= pickSpeech(sets)) : null; }
  function endTalk() { const d = S.dlg; if (d?.lines[0]) greeted.set(d.lines[0][0], now()); talked = now(); C.audio.clips?.stop(); C.audio.voices?.stop(); S.dlg = null; $('dlg').hidden = true; }
  function speak() { const V = C.audio.voices, d = S.dlg; if (!V || !d?.keys) return; V.stop(); if (S.dayCard || pendingDay) return; /* the day's card is up or on its way: they wait under it */
    const keys = speechOn(d), page = d.i, turn = d.turn = {}; if (!keys) return; let who = hostOf(pageOf(d)[0]);
    const mark = k => { for (const id of ['dlgSat', 'dlgText']) [...$(id).children].forEach((e, i) => e.classList.toggle('on', i === k)); };
    const next = (k, tries = 0) => { if (S.dlg !== d || d.i !== page || d.turn !== turn || S.dayCard) return; if (!who) { const s = d.speaker || d.body; who = V.voiceOf(!s || s.kind !== 'man', Math.max(0, dancers.indexOf(s))); }
      while (k < keys.length && !WORDS[keys[k]].at[who]) k++; /* (no clip of it in this voice) */ if (k >= keys.length) return mark(-1);
      const x = V.say(keys[k], { who, cut: true, vol: 1.1 }); if (!x) { if (V.on && tries < 14) setTimeout(next, 180, k, tries + 1); return; } /* the voice is still on its way: give it a moment */
      d.voiceUntil=performance.now()+x.secs*1000;
      mark(k); setTimeout(next, x.secs * 1000 + 200, k + 1); };
    setTimeout(next, 0, 0); } // who a neighbour is gets known just after their page is up
  function showLine() { const d = S.dlg, l = pageOf(d);
    d.voiceUntil=0;
    const clips=C.audio.clips; let recorded=false;
    if(clips?.catalog.size){
      clips.stop();
      for(const key of Object.keys(T_EN)){
        const i=T[key]?.indexOf?.(l)??-1;
        if(i>=0){recorded=clips.play('voice.'+key+'.'+i);break;}
      }
    }
    if(!recorded)speak(); else C.audio.voices?.stop();
    // Only cast a local speaker. Gogo can also be heard from the yard,
    // and the Majhi speaks over the dancing and the end of the round.
    const face=FACE[l[0]];
    if (face==='Gogo' && S.inside && !W.visits?.active) d.speaker=mother;
    else if (face==='Majhi' && majhi && majhi.wrap.position.distanceTo(game.p.pos)<4) d.speaker=majhi;
    else if (d.speaker===mother || d.speaker===majhi) d.speaker=null;
    $('dlgWho').textContent = l[0]; showFace(l[0]); if (OLWHO[l[0]]) { const o = document.createElement('span'); o.className = 'olname'; o.lang = 'sat'; o.textContent = OLWHO[l[0]]; $('dlgWho').appendChild(o); }
    const keys = speechOn(d), note = $('dlgNote'), fill = (el, list) => { el.replaceChildren(); list.forEach((t, i) => { if (i) el.append(' '); const s = document.createElement('span'); s.textContent = t; el.append(s); }); el.hidden = !list.length; };
    $('dlgBox').classList.toggle('speech', !!keys); fill($('dlgSat'), (keys || []).map(k => WORDS[k].sat)); note.hidden = !keys || !l[1]; note.textContent = keys ? l[1] : '';
    if (keys) fill($('dlgText'), LANG === 'sat' ? [] : keys.map(k => tr(WORDS[k].en))); else { $('dlgText').hidden = false; $('dlgText').textContent = l[1]; }
    $('dlgNext').textContent = tr(d.i < d.lines.length - 1 ? (C.isTouch ? 'Tap to go on' : 'Enter to go on') : (C.isTouch ? 'Tap to close' : 'Enter to close')); d.t = now();
    const replies = $('dlgChoices');
    replies.replaceChildren();
    if (d.i !== d.lines.length - 1 || !d.options?.length) return;
    $('dlgNext').textContent = tr(C.isTouch ? 'Tap outside to leave' : 'Choose a number or press E to leave');
    d.options.forEach(({ label, choose }, index) => {
      const button = document.createElement('button');
      button.textContent = (C.isTouch ? '' : (index + 1) + ' · ') + label;
      // An action starts on pointerdown. On slow phones the resulting
      // click can land on a newly opened answer under that same finger.
      // Keyboard and assistive clicks have no pointer press (detail 0).
      let pressed=false;
      button.onpointerdown=()=>{pressed=true;};
      button.onpointercancel=()=>{pressed=false;};
      button.onclick = e => {
        if (S.dlg !== d || (e.detail && !pressed)) return;
        endTalk();
        if (d.then?.() !== false) choose();
      };
      replies.append(button);
    });
  }
  function nextLine() {
    const d = S.dlg; if (!d || now() - d.t < 0.25) return;
    if (++d.i < d.lines.length) { showLine(); return; }
    endTalk();
    if (d.then) d.then();
  }
  $('dlg').addEventListener('pointerdown', (e) => {
    if (e.target.closest('#dlgChoices')) return;
    e.preventDefault(); nextLine();
  });

  function setChapter(n) { if (n > save.ch && C.track) C.track('ch.' + n); save.ch = n; persist(); S.objKey = ''; applyPaint(false); festCheck(); }

  /* ---------- the sickle: cut the grass, reap the paddy ---------- */
  // CUT bends you down with the sickle and reaps what stands in front of you. A few tufts of paddy make a sheaf, laid
  // where you stand; sheaves count for the day (a little XP, a word of praise at five). Grass is cut for the pleasure of it.
  const CUT_R = 1.25, CUT_FWD = 0.75, SHEAF = [4, 6, 7][C.QUALITY] || 6; // tufts to a sheaf: the paddy is planted thinner on a budget phone, so a sheaf is about the same patch of field everywhere
  function sickle() { if (W.sickle) return W.sickle; const g = new THREE.Group(), steel = C.Mat({ color: 0xc8ccd0, roughness: 0.35, metalness: 0.6 }), wood = C.Mat({ color: 0x6a4a2c, roughness: 0.9 });
    const h = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.022, 0.16, 6), wood); h.position.y = 0.02; g.add(h);
    const bl = new THREE.Mesh(new THREE.TorusGeometry(0.12, 0.011, 4, 12, Math.PI * 1.15), steel); bl.position.set(0.12, 0.12, 0); bl.rotation.z = Math.PI * 0.42; bl.scale.z = 0.5; g.add(bl);
    g.visible = false; scene.add(g); return (W.sickle = g); }
  function cutGo() { if (S.cut) return; const pl = C.player(); S.cut = { t: 0, done: false }; S.lock = 0.46; game.p.vel.set(0, 0, 0);
    pl.play('PickUp', { once: true, fade: 0.06, ts: 2.1 }); sickle().visible = true; }
  function cutUpdate(dt) { const c = S.cut; if (!c) return; c.t += dt; const p = game.p, pl = C.player(), g = sickle();
    g.rotation.set(0, p.yaw + 1.2 - c.t * 5, -0.9); // the blade sweeps across in front of you
    if (!c.done && c.t > 0.17) { c.done = true; const x = p.pos.x + Math.sin(p.yaw) * CUT_FWD, z = p.pos.z + Math.cos(p.yaw) * CUT_FWD, r = C.cut.cut(x, z, CUT_R), n = r.grass + r.paddy;
      if (C.sfx.sickle) C.sfx.sickle(); if (n) { C.buzz(18); for (let k = 0; k < Math.min(7, 2 + n); k++) C.emit(C.dustPool, V(x + rand(-0.5, 0.5), 0.25, z + rand(-0.5, 0.5)), { life: 0.4, vel: V(rand(-0.6, 0.6), rand(0.5, 1.3), rand(-0.6, 0.6)), size: 0.16, grow: 0.5 }); }
      if (r.grass && !S.grass) { S.grass = true; if (!r.paddy) toast('Grass for a goat',1200); }
      if (r.paddy) { W.errands?.friends.event('paddy'); const td = today(); td.reap = (td.reap || 0) + r.paddy; const before = Math.floor((td.reap - r.paddy) / SHEAF), now2 = Math.floor(td.reap / SHEAF);
        for (let k = before; k < now2; k++) { C.cut.sheaf(p.pos.x - Math.sin(p.yaw) * 0.5 + rand(-0.4, 0.4), p.pos.z - Math.cos(p.yaw) * 0.5 + rand(-0.4, 0.4), rand(0, 3.1)); if (k < 25) C.addXp(1, 'Paddy cut'); }
        if (now2 > before) { const got = W.farm.sheaves(now2-before); hint(got < 0 ? 'Could not save. Try again.' : got < now2-before ? 'Your basket has paddy enough for today' : 'Sheaves cut today: ' + now2, 2200); if (C.sfx.thud) C.sfx.thud(0.5); if (before < 5 && now2 >= 5) setTimeout(() => { pop('+10 XP', 'Five sheaves: a good load'); C.addXp(10, 'A good load of paddy'); if (C.track) C.track('cut.load'); }, 900); }
        if (r.plots.length) setTimeout(() => hint('This plot is reaped', 2600), 1400); persist(); }
      if (n && C.track) C.track(r.paddy ? 'cut.paddy' : 'cut.grass'); }
    if (c.t > 0.46) { S.cut = null; g.visible = false; if (pl.curName === 'PickUp') pl.play('Idle', { fade: 0.12 }); } }

  /* ---------- things you can do ---------- */
  let pumpTime = 0, filled = false;
  function usePump(empty, remote = false) {
    if (pumpTime > 0) return;
    filled = !empty;
    pumpTime = empty ? .55 : 1.2;
    const pos = C.pump.base.position;
    if (!remote) {
      C.netVev('pump',empty ? 1 : 0);
      S.lock = .45; C.buzz(18);
      motion.begin(empty?'splash':'pump',S.lock,pos);
    }
    if (pos.distanceTo(game.p.pos) < 10) {
      C.sfx.splash();
      if (empty && !C.reduceMotion) {
        const source = C.pump.water.getWorldPosition(V());
        for (let i = 0; i < 12; i++) C.emit(C.sparkPool,source,{ life:.6, grav:8, size:.09,
          vel:V(rand(-1.7,1.7),rand(1.2,3),rand(-1.7,1.7)),color:0x82dcfa });
      }
    }
  }
  // Ambient use is visual only. The player's and friends' actions take priority.
  function pumpStroke(stroke) {
    if (pumpTime || !C.pump) return false;
    const active = stroke != null && !C.reduceMotion;
    C.pump.stream.visible=active && stroke>.12;
    C.pump.handle.rotation.z=-.35+(active ? .55*stroke : 0);
    return active;
  }
  function pumpFrame(dt) {
    const pump = C.pump;
    pump.base.visible = !dt || (!S.inside && game.p.pos.distanceToSquared(pump.base.position) < 28 ** 2);
    if (!pumpTime && dt) return;
    pumpTime = Math.max(0,pumpTime - dt);
    const k = filled ? 1 - pumpTime / 1.2 : pumpTime / .55;
    pump.water.position.y = .17 + .19 * k;
    pump.stream.visible = filled && pumpTime > 0 && !C.reduceMotion;
    pump.handle.rotation.z = -.35 + (pump.stream.visible ? .55 * Math.sin(k * Math.PI * 3) ** 2 : 0);
    if (!pumpTime && filled && game.p.pos.distanceTo(pump.base.position) < 2.3) toast('Bucket full',900);
  }
  function joinDance(remote) {
    if (S.dlg || S.mode !== 'walk' || S.inside) return;
    if (!remote) {
      S.join = 2.4; C.netVev('dance',0); W.errands?.friends.event('dance');
      C.player().play('Walk',{ts:1.2,fade:.15});
    }
    S.steps = 4; S.beat = 0;
  }
  function stepDance(dt, free, moving, pl) {
    if (S.steps > 0 && free && !S.inside) {
      S.beat -= dt;
      if (S.beat <= 0) {
        S.beat += .55;
        pulse(1.7, S.steps % 2 === 0);
        if (S.join) C.effects.burst('beat',game.p.pos);
        if (game.p.pos.distanceTo(AKHRA) < 12) drumSound(S.steps % 2 ? 'U' : 'T', true);
        S.steps--;
      }
    } else S.steps = 0;
    if (!S.join) return;
    S.join = moving || !free || S.inside ? 0 : Math.max(0,S.join - dt);
    if (!S.join) {
      S.steps = 0;
      pl.wrap.rotation.z = 0;
      if (!moving && pl.curName === 'Walk') pl.play('Idle',{fade:.18});
    } else {
      pl.play('Walk',{ts:1.2,fade:.15});
      if (!C.reduceMotion) {
        pl.wrap.rotation.z = .09 * Math.cos(dance.phase);
        pl.wrap.position.y += .12 * Math.max(0,Math.sin(S.join * Math.PI / .55));
      }
    }
  }
  function villageAction(p) {
    if (!S.join && dancers.some(c => c.wrap.visible && !c.rt && c.wrap.position.distanceToSquared(p) < 1.5 ** 2))
      return { label:'DANCE', text:'Join the dancers', go:() => joinDance(false) };
    if (p.distanceTo(C.pump.base.position) < 2 && !pumpTime)
      return { label: filled ? 'SPLASH' : 'PUMP', text: filled ? 'Splash the water' : 'Fill the bucket', go: () => { if (C.track) C.track('yard.pump'); usePump(filled); } };
    const life = C.life();
    if (!life) return null;
    const goat = life.goats.find(g => !(g.friend > 0) && g.p.distanceToSquared(p) < 2.4);
    if (!goat) return null;
    return { label: S.grass ? 'FEED' : 'PET', text: S.grass ? 'Give grass to the goat' : 'Pet the goat', go() {
      S.lock = .6; if (C.track) C.track('yard.goat');
      motion.begin(S.grass?'feed':'pet',S.lock,goat.p);
      goat.yaw = Math.atan2(p.x - goat.p.x,p.z - goat.p.z);
      if (!S.grass) { goat.w = 2; C.sfx.bleat(.7); hint('Cut some grass to feed the goat',2100); return; }
      S.grass = false; life.feed(goat); C.sfx.munch(3);
      toast('The goat is following you',1500);
    } };
  }

  function interactions() {
    const shared=W.team?.interact();
    if(shared)return shared;
    if(S.inside && W.team?.guest)return {label:'GO OUT',text:'Go outside',go:leaveHouse};
    if (W.visits?.active) return W.visits.action();
    if (W.games.active) return W.games.action();
    const fight = W.wild?.action(); if (fight) return fight;
    // Arriving overland must not strand the driver in the destination menu.
    if (W.routes.away) return W.rides.current ? W.rides.action(game.p.pos) :
      W.outdoors?.action() || W.routes.action() || W.visits?.entrance(game.p.pos) || W.rides.action(game.p.pos);
    if (W.rides.current) return W.rides.action(game.p.pos);
    if (!S.inside && W.outdoors) {
      const activity = W.outdoors.action();
      if (activity || W.outdoors.busy) return activity;
    }
    const p = game.p.pos, list = [];
    const add = (pos, r, label, text, go) => { const d = Math.hypot(p.x - pos.x, p.z - pos.z); if (d < r) list.push({ d, pos, label, text, go }); };
    if (S.inside) {
      const I = W.inside;
      add(I.handi, 1.25, 'DRINK', 'Drink the handi', drinkHandi);
      if (save.ch >= 1) {
        const supper=W.errands?.suppers;
        if(supper?.ready())add(I.pitha,1.1,'SUPPER','Share supper',supper.serve);
        else add(I.pitha, 1.1, 'EAT', 'Eat a pitha', eatPitha);
        add(I.bed, 1.5, 'REST', 'Rest on the khatia', rest);
      } /* first the handi: a new player's first orange button was REST (the bed is where they wake) */
      add(mother.wrap.position, 1.3, 'TALK', 'Talk to Gogo', () => {
        if (save.ch === 0) say(T.wake.slice(1));
        else if (W.errands) W.errands.friends.visit('gogo', mother);
        else say(T.gogoIdle);
      });
      add(I.door, 1.1, 'GO OUT', 'Go outside', () => leaveHouse());
    } else {
      add(DOOR_OUT, 1.5, 'ENTER', 'Go into the house', enterHouse);
      if (save.ch >= 1) W.spots.forEach((s, i) => { if (!save.painted[i]) add(s.stand, 1.3, 'PAINT', 'Paint the wall', () => rebuke(1, 'painting the wall', () => paint(i))); });
      add(majhi.wrap.position, 1.5, 'TALK', 'Talk to the Majhi', talkMajhi);
      if (GATED && !F.fin && save.ch >= 1 && !save.alpana) add(STEP_OUT, 1.6, 'DRAW', 'Draw the alpana', () => rebuke(2, 'the alpana', drawAlpana));
      if (!atRing() && save.ch >= 2) {
        if (!save.chosen) add(W.gStand, 2.4, 'CHOOSE', 'Choose the animal', openPicker);
        else if (!save.oiled) add(W.gStand, 2.4, 'OIL', 'Oil the horns', () => rebuke(1, 'oiling the horns', oilHorns));
        else if (!save.garland) add(W.gStand, 2.4, 'GARLAND', 'Garland and paddy sheaves', () => rebuke(3, 'the garland', putGarland));
      }
      if (save.ch >= 3) { const chart = save.ch === 3 || (save.ch >= 5 && !today().drum); add(W.drumStand, 1.9, 'BEAT', chart ? 'Beat the tamak' : 'Drum freely', () => (save.ch === 3 ? rebuke(3, 'the Khuntau drumming', () => drumStart(!chart)) : drumStart(!chart))); }
      { const tk = C.talk && C.talk(); if (tk && tk.state.on) add(C.talkSpot, 2.4, 'TALK', 'Village talk', () => tk.open('spot')); } // the talking place by the log seat
      if (save.ch >= 1) {
        add(ARCH, 1.7, 'SHOOT', 'Shoot at the target', archStart);
        add(FSTAND, 1.7, 'FISH', 'Fish in the pond', () => rebuke(5, 'the fishing', fishStart));
        JALE.forEach((j, i) => { if (!today().jv[i]) add(j.stand, 1.5, 'SING', 'Join the Sarpa enej', () => rebuke(4, 'the Sarpa enej', () => echoStart(i))); });
      }
      { const d = Math.hypot(p.x, p.z); if (d < 10.6) list.push(save.ch === 4 ? { d: 0.5, label: 'START', text: 'Start the Khuntau', go: () => rebuke(3, 'the Khuntau', startRing) } // the story's finale: 3 pitha
        : { d: 0.5, label: 'RING', text: C.bullWaits?.() ? "Today's bull is waiting" : 'Play a round at the khunt', go: () => { S.prep = ''; if (!C.bullCard?.()) villageRound(); } }); } // any other time: a normal scored round
    }
    // A parked ride can be recovered even at the ring. Step back to use the landmark.
    if (!S.inside && !S.dayCard && !(S.jy > 0)) {
      const parked = W.rides.action(p, .78);
      if (parked) return parked;
      const meeting = W.errands?.rain?.action(p) || W.errands?.meeting(p);
      if (meeting) return meeting;
      const entry = W.visits?.entrance(p);
      if (entry && list.every(it => it.d > entry.d)) return entry;
    }
    if (!list.length && !S.inside && !S.dayCard && !(S.jy > 0)) {
      const play = W.errands?.giveFirst(p) || W.rides.action(p) || W.court.action(p) || W.farm.action(p) || W.stock.action(p) || villageAction(p) || W.errands?.action(p);
      if (play) return play;
    }
    // nothing else to do here, and grass or standing paddy in front of you: the sickle
    if (!list.length && !S.inside && C.cut && C.cut.reach && !(S.jy > 0)) { const r = C.cut.reach(p.x + Math.sin(game.p.yaw) * CUT_FWD, p.z + Math.cos(game.p.yaw) * CUT_FWD, CUT_R);
      if (r.n) list.push({ d: 9, label: 'CUT', text: r.paddy ? 'Cut the paddy' : 'Cut the grass', go: cutGo }); }
    list.sort((a, b) => a.d - b.d); return list[0] || null;
  }

  function enterHouse() {
    const visiting=W.team?.guest;
    C.sfx.door(); fade(() => { if(!S.on || (visiting && W.team?.guest!==visiting))return; S.inside = true; W.room.visible = true; game.p.pos.copy(W.inside.spawn); game.p.yaw = -Math.PI / 2; snapCam();
      // Keep the first win across sessions, even if the player quits here.
      if (!W.team?.guest && save.bringHome === 1 && save.done && !S.dlg) {
        say(T.homecoming, () => { delete save.bringHome; persist(); }, 'homecoming');
      }
    });
  }
  function leaveHouse() {
    W.team?.guestExit();
    C.sfx.door(); fade(() => { S.inside = false; W.room.visible = false; game.p.pos.copy(STEP_OUT); game.p.yaw = H.rot; S.camYaw = H.rot; snapCam(); });
    if (!save.kh) { save.kh = 1; persist(); if (C.track) C.track('fm.out'); /* once: the game they came for is in the middle of the village */
      setTimeout(() => { if (S.on && !S.dlg && !S.inside) hint('The bull waits at the khunt in the middle of the village. Go there any time to play a round.', 6000); }, 1500); }
  }
  function gulp() { if (!C.audio.ctx) return; const t = C.audio.ctx.currentTime; [0, 0.16, 0.32, 0.5].forEach((d, i) => C.tone(t + d, 'sine', 300 - i * 30, 150 - i * 15, 0.13, 0.4, C.audio.sfxBus)); C.play('bells', { vol: 0.4, rate: 1.4, when: 0.7 }); }
  function drinkHandi() {
    S.lock = 1.3; motion.begin('drink',S.lock,W.inside.handi); gulp(); C.buzz(30);
    setTimeout(() => {
      S.tipsy = 7; S.boost = 25; pop('Handi!', 'You feel strong');
      const wp = inW(-0.25, -2.2).setY(IN.y + 1); for (let i = 0; i < 10; i++) C.emit(C.sparkPool, wp, { life: 0.8, vel: V(rand(-1.2, 1.2), rand(0.8, 2.4), rand(-1.2, 1.2)), size: 0.26, grow: -0.2, grav: 4, color: i % 2 ? 0x9dff9a : 0xfff1c9 });
      if (save.ch === 0) setTimeout(() => { setChapter(1); say(T.drank); }, 900);
    }, 700);
  }
  function eatPitha() {
    const left = W.cakes.filter(c => c.visible); if (!left.length) { hint('The plate is empty. Gogo will make more tomorrow.', 2000); return; }
    S.lock = 0.9; motion.begin('eat',S.lock,W.inside.pitha);
    setTimeout(() => { left[left.length - 1].visible = false; C.sfx.munch(); C.play('bells', { vol: 0.5, rate: 1.2 }); pop('Pitha!', 'Sweet rice cake'); C.buzz(20); }, 450);
  }
  // resting: sit on the khatia, lie back with your head on the pillow, breathe slowly, then get up
  const REST_Q = new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(V(0, 0, -1), V(-1, 0, 0), V(0, 1, 0))); // up -> pillow end, face -> sky
  function rest() {
    const pl = C.player(); S.lock = 99; game.p.yaw = Math.PI / 2;
    pl.play('SitDown', { once: true, fade: 0.15 });
    fade(() => { S.rest = { t: 0, z: 0.6 }; S.tipsy = 0; for (const c of W.cakes) c.visible = true; pl.play('Idle', { fade: 0, ts: 0.3 }); toast('You rest a while', 1300); }, 700);
  }
  function wake() {
    const pl = C.player(); S.rest.t = -99;
    fade(() => { S.rest = null; pl.wrap.rotation.set(0, 0, 0); game.p.pos.copy(W.inside.bedSide); game.p.yaw = 0; pl.play('StandUp', { once: true, fade: 0.1 }); S.lock = 0.9; }, 350);
  }
  function paint(i) {
    const s = W.spots[i];
    S.lock = 1.2; motion.begin('paint',S.lock,s.look); C.sfx.brush();
    save.painted[i] = 1; persist(); s.art.visible = true; s.art.material.opacity = 0; s.k = 0; s.outline.visible = false;
    setTimeout(() => { C.play('bells', { vol: 0.5, rate: 1.1 }); C.buzz(20); }, 500);
    const left = save.painted.filter(v => !v).length;
    if (left) setTimeout(() => toast(left === 1 ? 'One more to paint' : left + ' more to paint', 1300), 900);
    else setTimeout(() => { C.crowdCheer(0.5); if (save.ch === 1) { setChapter(2); say(T.painted, null, s); } }, 1300);
  }
  function talkMajhi() {
    if (save.ch === 2 && !save.chosen) say(T.majhi1, openPicker);
    else if (save.ch === 2) say(T.majhi2);
    else if (save.ch === 3) say(T.majhiIdle.concat(T.drumHow));
    else say(T.majhiIdle);
  }

  /* --- choosing the animal --- */
  const pick = { on: false, i: 0, busy: false };
  function openPicker() {
    pick.on = true; pick.i = Math.max(0, C.ANIMALS.indexOf(C.animal())); $('pick').hidden = false; renderPick();
    S.focus = { pos: GOHAL.clone().addScaledVector(W.gF, 0.1).addScaledVector(W.gR, 4.8).setY(1.9), look: GOHAL.clone().addScaledVector(W.gF, 0.35).setY(1.0) }; // between the posts: the front post used to stand right in front of the animal's head
    C.bull().play('Idle', { fade: 0.3 });
  }
  function renderPick() {
    const a = C.ANIMALS[pick.i];
    $('pickName').textContent = tr(pick.busy ? 'Bringing…' : a.name);
    const marks = C.meta.ringMarks ? ' · ' + C.stampCount(a.id) : '';
    $('pickSub').textContent = tr((pick.i + 1) + ' of ' + C.ANIMALS.length) + marks;
  }
  async function stepPick(d) {
    if (pick.busy || !pick.on) return; pick.i = (pick.i + d + C.ANIMALS.length) % C.ANIMALS.length; pick.busy = true; renderPick();
    await C.setAnimal(C.ANIMALS[pick.i].id); pick.busy = false; pick.i = C.ANIMALS.indexOf(C.animal());
    const bull = C.bull(); bull.wrap.position.copy(game.b.pos); bull.wrap.rotation.y = game.b.yaw; C.garland.visible = false; bull.play('Idle', { fade: 0.2 });
    C.sfx.snort(); renderPick();
  }
  $('pickPrev').addEventListener('click', () => stepPick(-1)); $('pickNext').addEventListener('click', () => stepPick(1));
  $('pickOk').addEventListener('click', () => {
    if (pick.busy || !pick.on) return; pick.on = false; $('pick').hidden = true; S.focus = null;
    save.chosen = 1; save.oiled = 0; save.garland = 0; persist(); C.buzz(20); say(T.majhi2);
  });
  function oilHorns() {
    const bull = C.bull();
    S.lock = 1.1; motion.begin('oil',S.lock,game.b.pos);
    setTimeout(() => {
      save.oiled = 1; persist(); festCheck(); /* day 1's part ends here: say so now, before the button offers the garland (it used to say so only after the garland and a scolding) */ C.tint(bull, { Horns: 0xc8301c }); C.play('bells', { vol: 0.5, rate: 1.3 }); pop('Oiled', 'The horns shine');
      const hp = bull.head ? bull.head.getWorldPosition(V()) : game.b.pos.clone().setY(1.5);
      for (let i = 0; i < 10; i++) C.emit(C.sparkPool, hp, { life: 0.7, vel: V(rand(-1, 1), rand(0.5, 2), rand(-1, 1)), size: 0.24, grow: -0.2, grav: 3, color: i % 2 ? 0xffd27a : 0xffffff });
      bull.play('Idle_HitReact1', { once: true, fade: 0.1 }); S.bullReact = 0.9;
      cinema({ dur: 1.6, at(t, P, L) { const h = bull.head ? bull.head.getWorldPosition(t4) : game.b.pos.clone().setY(1.5); P.copy(h).addScaledVector(W.gF, 1.1).addScaledVector(W.gR, 1.35 - t * 0.25).setY(h.y + 0.15); L.copy(h); /* to the side: you stand right in front of him */ return { snap: 0.001, zoom: 0.72 }; } });
    }, 550);
  }
  // Day 2, Dakay Din: the alpana, floor art in white rice paste before the door. It stays on the ground from then on.
  function alpanaMesh() { if (W.alpana) return W.alpana; const tex = C.canvasTex(256, 256, (c, w, h) => { c.clearRect(0, 0, w, h); c.translate(w / 2, h / 2); c.strokeStyle = c.fillStyle = 'rgba(246,240,225,.95)'; c.lineCap = 'round';
      c.lineWidth = 5; c.beginPath(); c.arc(0, 0, 112, 0, 6.3); c.stroke(); c.lineWidth = 3; c.beginPath(); c.arc(0, 0, 96, 0, 6.3); c.stroke(); c.beginPath(); c.arc(0, 0, 30, 0, 6.3); c.stroke();
      for (let i = 0; i < 12; i++) { c.save(); c.rotate(i / 12 * 6.283); c.beginPath(); c.ellipse(63, 0, 30, 11, 0, 0, 6.3); c.stroke(); c.beginPath(); c.arc(104, 0, 3.5, 0, 6.3); c.fill(); c.restore(); }
      for (let i = 0; i < 8; i++) { c.save(); c.rotate(i / 8 * 6.283 + 0.39); c.beginPath(); c.arc(18, 0, 3, 0, 6.3); c.fill(); c.restore(); } c.beginPath(); c.arc(0, 0, 6, 0, 6.3); c.fill(); });
    const m = new THREE.Mesh(new THREE.CircleGeometry(1.15, 28).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ map: tex, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -3, opacity: 0 }));
    m.position.set(STEP_OUT.x, 0.03, STEP_OUT.z); scene.add(m); return (W.alpana = m); }
  function drawAlpana() { const pl = C.player(); pl.play('PickUp', { once: true, fade: 0.1, ts: 0.8 }); S.lock = 2.2; C.sfx.brush(); setTimeout(() => C.sfx.brush(), 900);
    const m = alpanaMesh(); m.visible = true; W.alpanaT = 0; /* painted in over two seconds (see the frame update) */
    // The save timer uses real time. A slow phone can still be partway through
    // the fade when the day ends, so finish the drawing with the reward.
    setTimeout(() => { W.alpanaT = null; m.material.opacity = 1;
      save.alpana = 1; persist(); pop('Alpana drawn', 'White rice paste before the door'); festCheck(); }, 2100); }
  function putGarland() {
    S.lock = 1.1; motion.begin('garland',S.lock,game.b.pos);
    setTimeout(() => {
      save.garland = 1; persist(); C.garland.visible = true; C.sfx.grab(); pop('Garlanded', 'Marigolds and paddy sheaves');
      cinema({ dur: 2.2, at(t, P, L) { const n = C.garland.position, k = Math.min(1, t / 2.0), e = k * k * (3 - 2 * k);
        P.copy(n).addScaledVector(W.gF, 1.5 + e * 2.3).addScaledVector(W.gR, 1.3 + e * 1.1).setY(n.y + 0.1 + e * 0.8); L.copy(n).lerp(game.b.pos.clone().setY(0.9), e * 0.6); return { snap: 0.002, zoom: 0.75 + e * 0.2 }; } });
      setTimeout(() => say(T.majhi3, () => fade(() => { setChapter(3); placeAnimal(); C.sfx.bellow(); }, 450)), 1000);
    }, 550);
  }

  /* ---------- tamak and tumdak ---------- */
  const BEAT = 0.62, TRAVEL = 1.5, WIN = C.isTouch ? 0.3 : 0.2, LAG = C.isTouch ? 0.045 : 0; // a finger lands a little after the ear expects it
  // each phone learns its own timing: after a chart, the median of how late (or early) the hits landed nudges this
  let calib = 0; try { calib = clamp(+localStorage.getItem('khuntau-drumlag') || 0, -0.1, 0.15); } catch (e) {}
  const off = () => LAG + calib; // judged time = when the finger landed minus this
  const evTime = (e) => { const t = e && e.timeStamp / 1000; return t > 0 && Math.abs(now() - t) < 0.5 ? t : now(); }; // when the touch really happened, not when the busy frame got to it
  const CHART = [['T', 0], ['U', 1], ['U', 1.5], ['T', 2], ['U', 3], ['T', 4], ['U', 5], ['U', 5.5], ['T', 6], ['U', 7], ['T', 8], ['T', 8.5], ['U', 9], ['T', 10], ['U', 11], ['U', 11.5], ['T', 12], ['U', 13], ['T', 14], ['T', 14.5], ['U', 15], ['T', 16]];
  const NEED = 13;
  // The story's first chart (chapter 3) is a welcome, not an exam: 10 of 22 wins it and each fail lowers the bar (8, then 6). The daily chart keeps 13.
  const need = () => save.ch === 3 ? Math.max(6, 10 - 2 * (save.df || 0)) : NEED;
  const DRUM_TEACH = !/[?&]debug\b/.test(location.search) || /[?&]coach\b/.test(location.search); /* off under plain ?debug, like the ring's lessons: older tests play the chart straight */
  const LESSON = [['When the ball sits in the ring, tap TAMAK', 'When the ball sits in the ring, press F'], ['Now the other drum: tap TUMDAK', 'Now the other drum: press J']];
  const dtrack = (k) => { if (C.track) C.track('drum.' + k); };
  const goal = () => { const el = $('drumGoal'); if (!el) return; const n = need(); el.textContent = drum.free || drum.lesson ? '' : drum.hits + ' / ' + n; el.classList.toggle('ok', drum.hits >= n); };
  const drum = { free: false, t0: 0, notes: [], hits: 0, end: 0, click: -4, lo: false, done: false };
  function drumStart(free) {
    const pl = C.player(), p = game.p;
    if (cine.shot) cinemaEnd(); S.mode = 'drum'; drum.free = free; drum.done = false; drum.hits = 0; drum.notes = []; drum.errs = []; drum.sched = -4; drum.lastTn = null; drum.gap = 0;
    p.pos.copy(W.drumStand); p.yaw = Math.atan2(W.aIn.x, W.aIn.z); p.vel.set(0, 0, 0);
    S.camYaw = Math.atan2(-W.aIn.x, -W.aIn.z); S.lookT = now() + 999;
    giveSticks(pl); showSticks(true); pl.play('Idle', { fade: 0.15 });
    C.musicLevel(0.0); $('pads').hidden = false; $('beatCount').textContent = '';
    $('laneT').textContent = ''; $('laneU').textContent = '';
    clearTimeout(drum.again); drum.lesson = 0; drum.story = !free && save.ch === 3; drum.live = !free; $('padDone').textContent = tr(free ? 'Done' : 'Leave'); $('padDone').hidden = false; goal();
    if (free) { hint('Play anything. The village follows your hands.', 2400); return; }
    drum.runs = (drum.runs || 0) + 1; dtrack(drum.runs > 1 ? 'retry' : 'start'); drum.laneH = $('laneT').clientHeight;
    if (drum.story && DRUM_TEACH && !save.dl) { lessonStep(1); return; } /* first time: two notes that wait for you, one on each drum */
    chartBegin();
  }
  function lessonStep(n) { drum.lesson = n; drum.lessonT = now(); const lane = n === 1 ? 'T' : 'U'; $('laneT').textContent = ''; $('laneU').textContent = '';
    const el = document.createElement('div'); el.className = 'note'; $(lane === 'T' ? 'laneT' : 'laneU').appendChild(el); drum.lessonEl = el;
    goal(); $('padT').classList.toggle('coach-on', n === 1); $('padU').classList.toggle('coach-on', n === 2); C.hintHold(tr(LESSON[n - 1][C.isTouch ? 0 : 1])); }
  function lessonEnd() { if (!drum.lesson) return; drum.lesson = 0; drum.lessonEl = null; $('padT').classList.remove('coach-on'); $('padU').classList.remove('coach-on'); C.hintOff(); }
  function chartBegin() {
    drum.done = false; drum.hits = 0; drum.notes = []; drum.errs = []; drum.sched = -4; drum.lastTn = null; $('laneT').textContent = ''; $('laneU').textContent = ''; goal();
    drum.t0 = now() + BEAT * 4 + 0.3; drum.click = -4;
    // The whole click track is booked on the audio clock now, at the start: no frame, however late (a slow phone, a
    // loading hitch), can make a click play off the beat. It goes through its own gain so stopping the chart cuts it.
    { const ctx = C.audio.ctx; if (drum.bus) { try { drum.bus.disconnect(); } catch (e) {} drum.bus = null; }
      if (ctx && !C.audio.muted && ctx.state === 'running') { const outLat = clamp((ctx.outputLatency || 0) + (ctx.baseLatency || 0), 0, 0.3), base = ctx.currentTime - now(); drum.bus = ctx.createGain(); drum.bus.connect(C.audio.sfxBus);
        for (let k = -4; k <= 16; k++) C.noise(Math.max(ctx.currentTime + 0.02, base + drum.t0 + k * BEAT - outLat), 0.03, k < 0 ? 0.3 : 0.1, 'highpass', 3000, 1, drum.bus); drum.sched = 17; } }
    for (const [lane, b] of CHART) { const el = document.createElement('div'); el.className = 'note'; $(lane === 'T' ? 'laneT' : 'laneU').appendChild(el); drum.notes.push({ lane, time: drum.t0 + b * BEAT, el, state: 0 }); }
    drum.end = drum.t0 + CHART[CHART.length - 1][1] * BEAT + 0.7; drum.laneH = $('laneT').clientHeight;
  }
  function drumStop() {
    clearTimeout(drum.again); lessonEnd(); if (drum.live) { drum.live = false; dtrack('quit'); } /* left a scored chart before winning it */
    if (drum.bus) { try { drum.bus.disconnect(); } catch (e) {} drum.bus = null; }
    S.mode = 'walk'; $('pads').hidden = true; showSticks(false); C.musicLevel(C.BED.village); S.lookT = -9;
    $('laneT').textContent = ''; $('laneU').textContent = ''; drum.notes = []; $('beatCount').textContent = ''; if ($('drumGoal')) $('drumGoal').textContent = '';
  }
  function judge(lane, text) { const el = $(lane === 'T' ? 'judgeT' : 'judgeU'); el.textContent = tr(text); el.classList.add('show'); void el.offsetWidth; clearTimeout(el._t); el._t = setTimeout(() => el.classList.remove('show'), 380); } /* was 60 ms: nobody could read it */
  function drumSound(lane, quiet) {
    const pl = C.player(), ctx = C.audio.ctx;
    if (ctx && !C.audio.muted) { const t = ctx.currentTime;
      if (lane === 'T') { C.sfx.dhamsa(t); C.tone(t, 'sine', 70, 38, 0.6, 0.5, C.audio.drumBus); }
      else { drum.lo = !drum.lo; drum.lo ? C.sfx.madalLo(t) : C.sfx.madalHi(t); C.sfx.madalHi(t + 0.001); } }
    const pad = $(lane === 'T' ? 'padT' : 'padU'); pad.classList.add('hit'); setTimeout(() => pad.classList.remove('hit'), quiet ? 260 : 90);
    if (quiet) return;
    if (S.mode==='drum' && !C.reduceMotion) motion.hit(lane);
    else pl.play(lane === 'T' ? 'SwordSlash' : 'Punch', { once: true, fade: 0.04, ts: lane === 'T' ? 2.6 : 2.4 });
    C.buzz(lane === 'T' ? 18 : 8);
  }
  function strike(lane, at) {
    if (S.mode === 'echo') { echoStrike(lane); return; }
    if (S.mode !== 'drum' || drum.done) return;
    const pl = C.player(), tn = (at ?? now()) - off();
    drumSound(lane); if (C.netVev) C.netVev('drum', lane === 'T' ? 0 : 1); /* friends in the village hear it */
    if (now() - (dance.peerT || -9) < 2) { dance.duet = (dance.duet || 0) + 1; /* a friend is drumming with you: twelve hits together is worth a bonus once a day */
      if (dance.duet === 4) pop('Together!', 'You and a friend on the drums'); if (dance.duet === 12 && !today().duet) { today().duet = 1; persist(); C.addXp(10, 'Drummed together'); if (C.track) C.track('duet'); setTimeout(() => pop('+10 XP', 'Drummed together'), 600); } }
    const dp = (lane === 'T' ? W.tamak.position : W.tumdak.position).clone(); dp.y = lane === 'T' ? 0.78 : 0.6;
    C.emit(C.dustPool, dp, { life: 0.35, vel: V(0, 1.4, 0), size: 0.25, grow: 0.7 });
    let power = 1;
    if (drum.lesson) { power = 0.45; const want = drum.lesson === 1 ? 'T' : drum.lesson === 2 ? 'U' : ''; /* the lesson: the ball waits in the ring until its drum is hit */
      if (lane === want && now() - drum.lessonT > 0.45) { power = 1; judge(lane, 'Perfect'); if (drum.lessonEl) drum.lessonEl.classList.add('done');
        if (drum.lesson === 1) { const n = drum.lesson; drum.lesson = -1; setTimeout(() => { if (S.mode === 'drum' && drum.lesson === -1) lessonStep(n + 1); }, 450); }
        else { lessonEnd(); save.dl = 1; persist(); dtrack('taught'); hint('Now with the beat. ' + need() + ' hits and the beat is yours', 2700); chartBegin(); } } }
    else if (!drum.free) {
      power = 0.45; let best = null;
      for (const n of drum.notes) if (n.lane === lane && n.state === 0 && Math.abs(n.time - tn) <= WIN && (!best || n.time < best.time)) best = n; // oldest open note, so a late tap can't steal the next one
      if (best) { best.state = 1; best.el.classList.add('done'); drum.hits++; goal(); drum.errs.push(tn - best.time); power = 1; judge(lane, Math.abs(best.time - tn) < 0.085 ? 'Perfect' : 'Good'); }
      else if (drum.notes.some(n => n.lane === lane && n.state === 0 && n.time - tn > WIN && n.time - tn < 0.5)) judge(lane, 'Early');
    }
    if (power>.6) C.effects.burst('beat',dp,null,lane==='T'?1:.72);
    pulse(power, lane === 'T');
  }
  // every hit is heard: the dance line steps, the cattle lift their heads, the ring drummers answer
  function pulse(power, deep) {
    dance.energy = Math.min(1.5, dance.energy + 0.26 * power); dance.hop = 1;
    dance.target += (deep ? Math.PI / 2 : Math.PI / 4) * (power > 0.6 ? 1 : 0.5);
    dancers.forEach((c, i) => { c.sHop = -i * 0.05; });
    if (deep && dance.energy > 0.7 && S.bullReact <= -2.5) { const bull = C.bull(); bull.play(Math.random() < 0.5 ? 'Idle_HitReact1' : 'Idle_HitReact2', { once: true, fade: 0.1 }); S.bullReact = 0.9; if (Math.random() < 0.5) C.sfx.snort(); }
    if (dance.energy > 1.05 && !dance.said) { dance.said = true; toast('The village is dancing!', 1500); C.crowdCheer(0.5, 1, 0, 'none'); }
  }
  for (const [id, lane] of [['padT', 'T'], ['padU', 'U']]) $(id).addEventListener('pointerdown', (e) => { e.preventDefault(); strike(lane, evTime(e)); });
  $('padDone').addEventListener('click', drumStop);
  addEventListener('pagehide', () => { if (S.mode === 'drum' && drum.live) { drum.live = false; dtrack('quit'); if (C.flushEv) C.flushEv(); } }); /* closing the game in the middle of the chart is the commonest way to give up */
  function drumUpdate(tn) {
    if (drum.lesson) { const el = drum.lessonEl, f = Math.min(1, (tn - drum.lessonT) / 0.7); if (el && drum.lesson > 0) { el.style.opacity = 1; el.style.transform = `translate3d(0,${(f * (drum.laneH || 200)).toFixed(1)}px,0) scale(${el.classList.contains('done') ? 1.5 : 1})`; } return; }
    if (drum.free || drum.done) return;
    // count-in and a soft stick click on every beat. Clicks are booked on the audio clock a little ahead, minus the
    // speaker's own delay, so you hear each one exactly when its note reaches the line (not up to a frame late).
    // The look-ahead grows with the longest recent frame gap: a hitch (garbage collection, a slow phone) longer than the
    // window used to let a click slip past and play late.
    const ctx = C.audio.ctx, outLat = ctx ? clamp((ctx.outputLatency || 0) + (ctx.baseLatency || 0), 0, 0.3) : 0;
    const gap = drum.lastTn != null ? clamp(tn - drum.lastTn, 0, 1) : 0; drum.lastTn = tn; drum.gap = Math.max(gap, (drum.gap || 0) * 0.95, S.gap || 0); /* S.gap: the slowest recent frame anywhere in the village, known before the chart starts */
    // normally the whole track was booked when the chart began; if sound was not running yet (first tap still unlocking
    // it), book everything that is left in one go as soon as it is
    if (drum.sched <= 16 && ctx && !C.audio.muted && ctx.state === 'running') { const base = ctx.currentTime - tn; if (!drum.bus) { drum.bus = ctx.createGain(); drum.bus.connect(C.audio.sfxBus); }
      for (let k = drum.sched; k <= 16; k++) { const w = base + drum.t0 + k * BEAT - outLat; if (w > ctx.currentTime + 0.02) C.noise(w, 0.03, k < 0 ? 0.3 : 0.1, 'highpass', 3000, 1, drum.bus); } drum.sched = 17; }
    while (tn >= drum.t0 + drum.click * BEAT && drum.click <= 16) { $('beatCount').textContent = drum.click < 0 ? String(-drum.click) : ''; drum.click++; }
    const tj = tn - off(); // judging clock, same offset as strike()
    const hgt = drum.laneH || 200;
    for (const n of drum.notes) {
      const f = 1 - (n.time - tn) / TRAVEL;
      if (n.state === 0 && tj - n.time > WIN + 0.12) { n.state = 2; judge(n.lane, 'Miss'); } // grace: a touch that came in time may reach us a frame or two late
      const show = f > 0 && (n.state === 0 || (n.state === 1 && tn - n.time < 0.15));
      n.el.style.opacity = show ? Math.min(1, f * 4) : 0;
      if (show) n.el.style.transform = `translate3d(0,${(Math.min(f, 1.04) * hgt).toFixed(1)}px,0) scale(${n.state === 1 ? 1.5 : 1})`;
    }
    if (tj > drum.end) {
      drum.done = true; const nd = need(), ok = drum.hits >= nd;
      if (drum.errs.length >= 6) { const e = drum.errs.slice().sort((a, b) => a - b), m = e[e.length >> 1]; calib = clamp(calib + m * 0.7, -0.1, 0.15); try { localStorage.setItem('khuntau-drumlag', calib.toFixed(3)); } catch (x) {} }
      dtrack(ok ? 'win' : 'fail'); if (!ok && drum.hits < 6) dtrack('low'); /* low: did not understand, as opposed to a near miss */
      if (!ok && drum.story) { save.df = (save.df || 0) + 1; persist(); const n2 = need(); /* the story's chart starts again by itself, with a lower bar: you used to be dropped back to walking with 'Need 13' for one second */
        pop(drum.hits + '/' + CHART.length, n2 < nd ? 'Again. ' + n2 + ' is enough now' : 'Need ' + n2 + '. Try again'); dtrack('retry');
        drum.again = setTimeout(() => { if (S.mode === 'drum' && drum.live) chartBegin(); }, 2300); return; }
      drum.live = false; pop(drum.hits + '/' + CHART.length, ok ? 'The beat is yours' : 'Need ' + nd + '. Try again');
      if (ok) { C.crowdCheer(0.9); C.buzz([30, 40, 60]); dance.energy = 1.5; for (const c of dancers) c.play('Victory', { once: true, fade: 0.2 }); S.sat = 1.6;
        const out = V(Math.cos(AA), 0, Math.sin(AA)), tan = V(-Math.sin(AA), 0, Math.cos(AA)), base = out.clone().multiplyScalar(15.4), half = Math.max(1.5, (dancers.length - 1) * 0.6);
        cinema({ dur: 1.45, at(t, P, L) { const u = -half + (t / 1.45) * 2 * half; P.copy(base).addScaledVector(tan, u).addScaledVector(out, 3.0).setY(1.15); L.copy(base).addScaledVector(tan, u + 0.9).setY(1.05); return { snap: 0.0015, zoom: 0.8 }; } }); }
      setTimeout(() => { drumStop(); if (ok && save.ch === 3) { setChapter(4); say(T.drumWin, null, 'dance'); } else if (ok && save.ch >= 5) daily('drum', 'Tamak played'); }, 1500);
    }
  }

  /* ---------- tap games: archery and fishing share one full-screen tap layer ---------- */
  $('tapzone').addEventListener('pointerdown', (e) => { if (e.target.id === 'tapQuit') return; e.preventDefault();
    if (S.mode === 'aim') { if (!arch.fly && !cine.shot && arch.wait <= 0) C.sfx.creak(); arch.drag = { id: e.pointerId, x: e.clientX, y: e.clientY, u: arch.u, v: arch.v }; arch.held = 0; try { $('tapzone').setPointerCapture(e.pointerId); } catch (x) {} return; }
    S.tap = true; });
  // archery: the crosshair follows the drag (so the thumb never covers the target), letting go shoots
  $('tapzone').addEventListener('pointermove', (e) => { const d = arch.drag; if (S.mode !== 'aim' || !d || d.id !== e.pointerId) return;
    const g = (C.sens ? C.sens() : 1) / Math.max(arch.ppm || 120, 20); arch.u = clamp(d.u + (e.clientX - d.x) * g, -1.8, 1.8); arch.v = clamp(d.v - (e.clientY - d.y) * g, -1.4, 1.4); });
  const archRelease = (e) => { const d = arch.drag; if (S.mode !== 'aim' || !d || d.id !== e.pointerId) return; arch.drag = null; arch.rel = { u: arch.u + (arch.su || 0), v: arch.v + (arch.sv || 0) }; S.tap = true; }; // the shot goes where the crosshair was when you let go
  $('tapzone').addEventListener('pointerup', archRelease); $('tapzone').addEventListener('pointercancel', (e) => { if (arch.drag && arch.drag.id === e.pointerId) arch.drag = null; });
  const reticle = document.createElement('div'); reticle.id = 'reticle'; reticle.hidden = true;
  reticle.style.cssText = 'position:absolute;left:0;top:0;width:38px;height:38px;margin:-19px 0 0 -19px;border-radius:50%;border:3px solid #fff6e0;box-shadow:0 0 0 2px rgba(20,10,6,.85),inset 0 0 0 2px rgba(20,10,6,.85);pointer-events:none;will-change:transform';
  reticle.innerHTML = '<i style="position:absolute;left:50%;top:50%;width:6px;height:6px;margin:-3px;border-radius:50%;background:#ffb347;box-shadow:0 0 0 2px rgba(20,10,6,.85)"></i>';
  $('tapzone').appendChild(reticle);
  $('tapQuit').addEventListener('click', () => { if (S.mode === 'aim' || S.mode === 'fish') tapStop(); });
  function tapOpen(mode, text) { S.mode = mode; S.tap = false; $('tapzone').hidden = false; reticle.hidden = mode !== 'aim'; tapHint(text); $('tapScore').textContent = ''; game.p.vel.set(0, 0, 0); C.player().play('Idle', { fade: 0.15 }); }
  function tapHint(text) { $('tapHint').textContent = tr(text); }
  function tapStop() { if (cine.shot) cinemaEnd(); reticle.hidden = true; arch.drag = null; S.mode = 'walk'; S.focus = null; $('tapzone').hidden = true; W.float.visible = false; W.fishM.visible = false; if (W.rod) W.rod.visible = false; if (W.line) W.line.visible = false; if (W.bow) W.bow.visible = false; if (W.nocked) W.nocked.visible = false; S.lookT = -9; S.camYaw = game.p.yaw + Math.PI; }

  const arch = { n: 0, hits: 0, t: 0, fly: null, wait: 0, over: false };
  function archStart() {
    const p = game.p; p.pos.copy(ARCH); p.yaw = Math.atan2(W.aDir.x, W.aDir.z);
    Object.assign(arch, { n: 0, hits: 0, t: rand(0, 6), fly: null, wait: 0.4, over: false, drag: null, held: 0, draw: 0 }); W.bow.visible = true; archNock(); for (const a of W.arrows) a.visible = false;
    S.focus = { pos: ARCH.clone().addScaledVector(W.aDir, -2.2).addScaledVector(W.aSide, 1.15).setY(2.3), look: TARGET.clone().addScaledVector(W.aSide, 0.35).setY(FACE_Y - 0.15) };
    $('hint').classList.remove('show');
    tapOpen('aim', C.isTouch ? 'Drag to aim, let go to shoot' : 'Drag to aim, let go to shoot. Or arrow keys and Space'); $('tapScore').textContent = '0/5';
  }
  // each arrow starts with the aim off the target, so every shot is aimed
  function archNock() { const a = rand(0, Math.PI * 2), r = rand(0.9, 1.3); arch.u = Math.cos(a) * r; arch.v = Math.sin(a) * r * 0.7; arch.held = 0; archHold(); }
  // hold the bow out: the shooting clip, frozen with the arm raised (the clip plays on from there on release)
  function archHold() { if (S.mode !== 'aim') return; const pl = C.player(), ac = pl.actions.Shoot_OneHanded; if (!ac) return; if (pl.curName !== 'Shoot_OneHanded' || !ac.paused) pl.play('Shoot_OneHanded', { once: true, fade: 0.15 }); ac.time = 0.2; ac.paused = true; }
  const FACE_R = 0.62, BULL_R = 0.13, archPt = V(), archPt2 = V();
  function archUpdate(dt) {
    // sway: a held bow never sits still; it grows a little per arrow and a lot if you hold too long (tired arms)
    arch.t += dt; if (arch.drag) arch.held += dt;
    const A = 0.07 + arch.n * 0.025 + Math.max(0, arch.held - 2.5) * 0.12, t = arch.t;
    arch.su = A * Math.sin(t * 1.9) * Math.cos(t * 0.63); arch.sv = A * 0.8 * Math.sin(t * 2.4 + 1.1);
    const u0 = arch.u + arch.su, v0 = arch.v + arch.sv;
    // crosshair: the aim point on the target's face, projected to the screen
    archPt.copy(TARGET).addScaledVector(W.aDir, -0.32).addScaledVector(W.aSide, u0).setY(FACE_Y + v0);
    archPt2.copy(archPt).addScaledVector(W.aSide, 1).project(camera); archPt.project(camera);
    const sw = innerWidth / 2, sh = innerHeight / 2, rx = (archPt.x + 1) * sw, ry = (1 - archPt.y) * sh;
    arch.ppm = Math.abs((archPt2.x - archPt.x) * sw); arch.scr = [rx, ry];
    reticle.style.transform = `translate3d(${rx.toFixed(1)}px,${ry.toFixed(1)}px,0)`;
    const r0 = Math.hypot(u0, v0); reticle.style.borderColor = r0 < FACE_R ? '#9dff9a' : '#fff6e0'; reticle.style.opacity = cine.shot ? 0 : arch.fly || arch.wait > 0 || arch.over ? 0.35 : 1;
    if (arch.fly) {
      const f = arch.fly; f.k = Math.min(1, f.k + dt / 0.42); f.a.position.lerpVectors(f.from, f.to, f.k); f.a.position.y += Math.sin(f.k * Math.PI) * 0.5;
      if (f.k >= 1) { arch.fly = null; arch.wait = 0.55;
        if (f.hit) { C.effects.burst('hit',f.to,W.aDir,f.bull?1:.7); arch.hits++; C.sfx.snap(); C.buzz(25); for (let i = 0; i < 6; i++) C.emit(C.sparkPool, f.to, { life: 0.45, vel: V(rand(-0.8, 0.8), rand(0.3, 1.4), rand(-0.8, 0.8)), size: 0.1, grow: -0.05, grav: 5, color: 0xdfeeb0 }); /* banana fibre flies */ pop(f.bull ? 'Bullseye!' : 'Hit!', ''); W.target.rotation.z = f.bull ? 0.16 : 0.09; } else { toast('Missed', 700); C.sfx.thud(0.8); for (let i = 0; i < 4; i++) C.emit(C.dustPool, f.to, { life: 0.5, vel: V(rand(-0.5, 0.5), rand(0.3, 0.8), rand(-0.5, 0.5)), size: 0.22, grow: 0.6 }); }
        $('tapScore').textContent = arch.hits + '/5';
        if (arch.n >= 5) { arch.over = true; const ok = arch.hits >= 3; setTimeout(() => { pop(arch.hits + '/5', ok ? 'Sharp eye' : 'Need 3. Try again'); if (ok) { C.crowdCheer(0.6); daily('arch', 'Archery contest'); } }, 500); setTimeout(() => { if (S.mode === 'aim') tapStop(); }, 2100); }
        else archNock(); }
    } else if (arch.wait > 0) { arch.wait -= dt; arch.rel = null; }
    else if (S.tap && !arch.over && !cine.shot) {
      const rel = arch.rel; arch.rel = null; const u = rel ? rel.u : u0, v = rel ? rel.v : v0, r = Math.hypot(u, v);
      const hit = r < FACE_R, a = W.arrows[arch.n++], pl = C.player();
      { const ac = pl.actions.Shoot_OneHanded; if (ac && pl.curName === 'Shoot_OneHanded') { ac.paused = false; ac.timeScale = 1.7; } else pl.play('Shoot_OneHanded', { once: true, fade: 0.05, ts: 1.7 }); } C.sfx.whoosh(); C.sfx.twang(); arch.draw = 0;
      const from = W.nocked.visible ? W.nocked.position.clone() : game.p.pos.clone().setY(1.3).addScaledVector(W.aDir, 0.5); W.nocked.visible = false; // leaves from the string
      // the arrow goes where the crosshair was: stuck in the face, or past the target and gone
      const to = hit ? TARGET.clone().addScaledVector(W.aSide, u).setY(FACE_Y + v).addScaledVector(W.aDir, -(0.32 + 0.4)) : TARGET.clone().addScaledVector(W.aSide, u * 1.4).addScaledVector(W.aDir, rand(1.2, 2.6)).setY(0.22); // a miss sticks in the ground
      a.visible = true; a.position.copy(from); a.lookAt(to); arch.fly = { a, from, to, k: 0, hit, bull: r < BULL_R };
      { const fl = arch.fly, dir = to.clone().sub(from).normalize(), side = V(dir.z, 0, -dir.x), bull = fl.bull, last = arch.n >= 5;
        cinema({ dur: hit ? (bull || last ? 2.3 : 1.8) : 1.3, at(t, P, L) {
          const flying = arch.fly === fl && fl.k < 0.55;
          if (flying) { P.copy(a.position).addScaledVector(dir, -1.25).addScaledVector(side, 0.22).y += 0.3; L.copy(a.position).addScaledVector(dir, 3); return { snap: 1e-7, zoom: 0.8 }; } // riding behind the arrow
          if (hit && !this.slowed) { this.slowed = true; game.slow = bull || last ? 1.0 : 0.6; } // the last stretch in slow motion
          P.copy(to).addScaledVector(W.aSide, hit ? 1.7 : 1.8).addScaledVector(W.aDir, hit ? -1.9 : -2.2).y = hit ? to.y + 0.35 : 0.9; L.copy(to).addScaledVector(W.aSide, hit ? 0.25 : 0); // the impact from the side, the whole face in frame
          return { snap: 0.002, zoom: hit ? (bull ? 0.62 : 0.72) : 0.75 }; } }); }
    }
    W.target.rotation.z *= Math.pow(0.02, dt); S.tap = false;
  }

  const fish = { st: 'idle', n: 0, got: 0, t: 0, bite: 0, jump: 0 };
  // a bamboo rod held in the right hand, aimed out over the water each frame (fixed to the fist it pointed at the
  // ground), and a line from its tip to the float. You used to fish with an empty hand.
  function fishingRod() {
    if (!W.rod) {
      W.rod = new THREE.Group(); const seg = (r0, r1, l, y, c) => mesh(new THREE.CylinderGeometry(r1, r0, l, 5), Mat({ color: c, roughness: 0.7 }), 0, y, 0, W.rod);
      seg(0.024, 0.018, 0.9, 0.3, 0xb8975a); seg(0.018, 0.012, 0.8, 1.15, 0xc9a866); seg(0.012, 0.006, 0.7, 1.9, 0xd2b277);
      W.rodTip = new THREE.Object3D(); W.rodTip.position.y = 2.25; W.rod.add(W.rodTip); W.rod.visible = false; scene.add(W.rod);
      W.line = new THREE.Line(new THREE.BufferGeometry().setFromPoints(Array.from({ length: 10 }, () => V())), new THREE.LineBasicMaterial({ color: 0xf2efe6, transparent: true, opacity: 0.85 })); W.line.frustumCulled = false; W.line.visible = false; scene.add(W.line);
    }
    return W.rod;
  }
  function ripple(x, z, s = 1) { const r = W.ripples && W.ripples.find(q => q.t > 1.6); if (!r) return; r.t = 0; r.x = x; r.z = z; r.s = s; W.rip.visible = true; }
  function fishStart(stand=FSTAND,centre=POND) {
    W.fIn.copy(stand).sub(centre).setY(0).normalize();
    fish.lake=stand!==FSTAND;
    if (fish.lake) W.floatHome.copy(stand).addScaledVector(W.fIn,-2.7).setY(.043);
    else W.floatHome.copy(centre).addScaledVector(W.fIn,1.3).setY(.03);
    const p = game.p; p.pos.copy(stand); p.yaw = Math.atan2(-W.fIn.x, -W.fIn.z);
    W.rodPitch = 1; if (fishingRod()) W.rod.visible = true;
    Object.assign(fish, { st: 'idle', n: 0, got: 0, t: 0, jump: 0 });
    S.focus = { pos: stand.clone().addScaledVector(W.fIn, 4.2).addScaledVector(V(W.fIn.z, 0, -W.fIn.x), 1.2).setY(3.1), look: W.floatHome.clone().addScaledVector(W.fIn, .3).setY(0.4) };
    tapOpen('fish', 'Tap to cast'); $('tapScore').textContent = '0';
  }
  function fishUpdate(dt, tn) {
    const tap = S.tap; S.tap = false; fish.t += dt;
    const next = (msg) => { fish.n++; fish.st = 'rest'; fish.t = 0; W.float.visible = false; tapHint(''); if (msg) toast(msg, 900); };
    if (fish.st === 'idle') { if (tap) { fish.st = 'wait'; fish.t = 0; fish.bite = rand(1.3, 3.6); C.sfx.whoosh(); W.float.visible = true; W.float.position.copy(W.floatHome); ripple(W.floatHome.x, W.floatHome.z, 0.7); C.effects.burst('splash',W.floatHome,null,.42); setTimeout(() => C.sfx.plop(), 280); tapHint('Wait for the bite…'); } }
    else if (fish.st === 'wait') {
      W.float.position.y = 0.03 + Math.sin(tn * 3) * 0.015;
      if (tap) next('Too early'); else if (fish.t > fish.bite) { fish.st = 'bite'; fish.t = 0; C.buzz(70); ripple(W.floatHome.x, W.floatHome.z, 0.5); ripple(W.floatHome.x, W.floatHome.z, 0.9); tapHint('PULL!'); if (C.audio.ctx) C.tone(C.audio.ctx.currentTime, 'sine', 500, 180, 0.18, 0.5, C.audio.sfxBus);
        for (let i = 0; i < 5; i++) C.emit(C.sparkPool, W.floatHome, { life: 0.5, vel: V(rand(-1, 1), rand(1, 2), rand(-1, 1)), size: 0.16, grow: -0.1, grav: 5, color: 0xcfe9ff }); }
    } else if (fish.st === 'bite') {
      W.float.position.y = -0.06 + Math.sin(tn * 30) * 0.02;
      if (tap) { fish.got++; fish.jump = 0.001; C.sfx.splash();
        C.effects.burst('splash',W.floatHome);
        ripple(W.floatHome.x,W.floatHome.z,1.34);
        { const side = V(W.fIn.z, 0, -W.fIn.x), mid = W.floatHome.clone().lerp(game.p.pos, 0.45);
          if (cinema({ dur: 1.0, at(t, P, L) { P.copy(mid).addScaledVector(side, 3.4).addScaledVector(W.fIn, -0.9).setY(0.5); L.copy(W.floatHome).lerp(game.p.pos, 0.3).setY(0.75); return { snap: 0.0008, zoom: 0.85 }; /* held still on the splash: the fish arcs through the frame */ } })) game.slow = 0.7; } /* low over the water; stops before the fish reaches you */ ripple(W.floatHome.x, W.floatHome.z, 1.2); for (let i = 0; i < 8; i++) C.emit(C.sparkPool, W.floatHome, { life: 0.6, vel: V(rand(-1.2, 1.2), rand(1.2, 2.6), rand(-1.2, 1.2)), size: 0.14, grow: -0.08, grav: 6, color: 0xdff2ff }); C.sfx.grab(); C.buzz([20, 30, 40]); $('tapScore').textContent = String(fish.got); next(''); pop('Got one!', ''); }
      else if (fish.t > 0.85) next('It got away');
    } else if (fish.st === 'rest' && fish.t > 1.1) {
      if (fish.n >= 3) { fish.st = 'over'; const ok = fish.got >= 2; pop(fish.got + ' fish', ok ? 'A good catch' : 'Need 2. Try again'); if (ok) daily('fish', 'Fishing'); setTimeout(() => { if (S.mode === 'fish') tapStop(); }, 1600); }
      else { fish.st = 'idle'; tapHint('Tap to cast'); }
    }
    if (fish.jump > 0) { fish.jump += dt / 0.7; const k = Math.min(1, fish.jump); W.fishM.visible = k < 1; W.fishM.position.lerpVectors(W.floatHome, t3.copy(fish.lake ? game.p.pos : W.basket || game.p.pos).setY(0.4), k); W.fishM.position.y += Math.sin(k * Math.PI) * 1.6; W.fishM.rotation.set(k * 6, 0, 0); if (k >= 1) { fish.jump = 0; const td = today(); td.fishN = (td.fishN || 0) + 1; persist(); fish.flop = 1.8; } } /* it lands in the basket */
  }

  /* ---------- going house to house: hear the beat, give it back ---------- */
  const echo = { seq: [], ph: 'show', k: 0, t: 0, i: 0, house: 0 };
  const GIFTS = ['The women sing it back', 'The road dances with you', 'The song goes down the road'];
  function echoStart(i) {
    const p = game.p, j = JALE[i]; p.pos.copy(j.stand); p.yaw = j.yaw; p.vel.set(0, 0, 0); S.camYaw = j.yaw + Math.PI; S.lookT = now() + 999;
    const n = 3 + today().jv.filter(Boolean).length; echo.seq = Array.from({ length: n }, () => Math.random() < 0.5 ? 'T' : 'U');
    Object.assign(echo, { ph: 'show', k: 0, t: 0.9, i: 0, house: i });
    S.mode = 'echo'; C.musicLevel(0.05); $('pads').hidden = false; $('padDone').hidden = true; $('laneT').textContent = ''; $('laneU').textContent = ''; $('beatCount').textContent = '';
    hint('Listen…', 1600); C.player().play('Idle', { fade: 0.15 });
  }
  function echoStop() { S.mode = 'walk'; $('pads').hidden = true; C.musicLevel(C.BED.village); S.lookT = -9; }
  function echoUpdate(dt) {
    if (echo.ph !== 'show') return; echo.t -= dt; if (echo.t > 0) return;
    if (echo.k < echo.seq.length) { drumSound(echo.seq[echo.k++], true); echo.t = 0.52; }
    else { echo.ph = 'input'; echo.i = 0; hint('Your turn', 1500); }
  }
  function echoStrike(lane) {
    if (echo.ph !== 'input') return; drumSound(lane); pulse(1, lane === 'T');
    if (lane !== echo.seq[echo.i]) { judge(lane, 'Again'); echo.ph = 'show'; echo.k = 0; echo.t = 1.1; C.buzz(60); setTimeout(() => { if (S.mode === 'echo') hint('Listen…', 1400); }, 500); return; }
    judge(lane, 'Good');
    if (++echo.i >= echo.seq.length) {
      echo.ph = 'done'; const td = today(); td.jv[echo.house] = 1; persist(); S.objKey = ''; C.crowdCheer(0.5); C.play('bells', { vol: 0.6 }); C.buzz([20, 30, 40]);
      if (td.jv.every(Boolean)) daily('jale', 'Sarpa enej sung');
      setTimeout(() => { echoStop(); toast(GIFTS[echo.house % 3], 1500); }, 700);
    }
  }

  /* ---------- the ring ---------- */
  function startRing() { fade(() => { stop(true); C.startRing(); }, 250); }
  // what today gives you in the ring: the festival day's rule (after the festival, the days keep turning) and one thing
  // for each of today's activities you have done. index.html turns this into the round's rules (buildMod).
  function ringHelp() { const td = today(), d0 = Math.floor(Date.now() / 864e5 + 5.5 / 24); return { day: GATED ? (F.fin ? d0 % 5 + 1 : festDay()) : 0, fish: !!td.fish, arch: !!td.arch, drum: !!td.drum, jale: !!td.jale }; }
  function villageRound(day) { const help = ringHelp(); fade(() => { stop(true); if (day === true) C.dayRing(); else C.villageRing(help); }, 250); }
  // today's bull (daybull.js): the thing that takes away his first trick, and the way back to him
  const PREP_AT = { arch: () => ARCH, fish: () => FSTAND, drum: () => W.drumStand }, canPrep = k => save.ch >= (k === 'drum' ? 3 : 1);
  const PREP_SAY = { arch: "Get ready for today's bull: shoot at the target", fish: "Get ready for today's bull: catch a fish", drum: "Get ready for today's bull: beat the tamak" };
  function bullGoal(asked) { const q = C.bullWaits?.(); if (!q || W.routes.away) { S.prep = ''; return null; } const k = asked || q.k;
    if (!today()[k] && canPrep(k)) return { at: PREP_AT[k](), text: tr(PREP_SAY[k]) };
    return { at: t3.set(game.p.pos.x, 0, game.p.pos.z).setLength(10).clone(), text: tr("Today's bull waits at the khunt"), khunt: true }; }
  // after a round started in the village: back on the village ground, next to the khunt
  function back() {
    game.villageRun = game.firstRun = false; $('hudScore').hidden = true; $('overScreen').hidden = true;
    if (save.ch === 0 && !save.w) { fade(() => { C.track('village'); start(); }, 200); return; } // the bull came first (index.html, bullFirst): now the first morning, in the house
    fade(() => { start(true); game.p.pos.set(0, 0, 13.5); game.p.yaw = Math.PI; S.camYaw = 0; snapCam(); }, 200);
  }
  function afterRing(won) {
    game.storyRun = false; $('hudScore').hidden = true; $('overScreen').hidden = true;
    fade(() => {
      start(true); game.p.pos.set(0, 0, 13.5); game.p.yaw = Math.PI; S.camYaw = 0; snapCam();
      if (won && !save.done) { save.done = 1; save.bringHome = 1; setChapter(5); C.addXp(60, 'Sohrai Day complete'); setTimeout(() => { if (!S.on) return; C.crowdCheer(1); say(T.ringWin, () => pop('+60 XP', 'Sohrai Day complete'), 'ring'); }, 500); }
      else if (won) setTimeout(() => pop('Johar!', 'Three more pitha'), 500);
      else setTimeout(() => { if (S.on) say(T.ringLose, null, 'ring'); }, 500);
    }, 200);
  }

  /* ---------- start / stop ---------- */
  function start(fromRing) {
    build(); S.on = true; S.mode = 'walk'; S.dlg = null; S.focus = null; S.lock = 0.4; S.tipsy = 0; pick.on = false;
    game.mode = 'story'; game.menuOpen = false; game.spectator = false; game.slow = 0;
    Object.assign(game.p, { state: 'free', t: 0, invuln: 0 }); game.p.vel.set(0, 0, 0);
    document.documentElement.classList.add('story-on');
    for (const id of ['startScreen', 'overScreen', 'hudScore', 'pads', 'pick', 'dlg']) $(id).hidden = true;
    $('hudStory').hidden = false; $('bestChip').hidden = true; $('langBtn').hidden = false; $('tapzone').hidden = true; applyLang(); today(); festCheck(); festHello();
    const pl = C.player(); pl.wrap.visible = true; if (pl.hide) pl.hide.visible = false; pl.play('Idle');
    C.pitha.visible = save.ch >= 4; C.handi.visible = false;
    castCrowd(); placeAnimal(); applyPaint(true);
    C.setMusic('game'); C.musicLevel(C.BED.village); /* the Khuntau BGM */
    if (fromRing) return;
    S.welcomeAt = welcomePending ? now() + 1.8 : 0;
    S.teach = save.ch === 0 && !save.w ? 'walk' : ''; S.teachOn = false; S.teachD = 0; S.teachPos = null; /* new players: how to walk, held until they have walked (see update) */
    if (save.ch === 0) { S.inside = true; W.room.visible = true; game.p.pos.copy(W.inside.bedSide); game.p.yaw = 0.4; setTimeout(() => { if (S.on && save.ch === 0) say(GATED && !F.fin ? T.wakeFest : T.wake); }, 700); } /* lived over five days, the first morning is Um Hilok; Khuntau is day 3 */
    else { S.inside = false; W.room.visible = false; game.p.pos.copy(YARD); game.p.yaw = H.rot; S.camYaw = H.rot; }
    snapCam();
  }
  function stop(keepUi) {
    C.audio.clips?.stop(); C.audio.voices?.stop();
    if (pendingDay) { pendingDay = null; F.seen = 0; persist(); }
    dismissDay?.(true);
    if (cine.shot) cinemaEnd();
    lens(camera,baseFov());
    W.team?.stop();
    motion.reset();
    W.outdoors?.stop(); W.wild?.stop();
    W.kickabout?.reset();
    if (S.brace) bracePose(0);
    S.brace = null; S.blocked = false; S.jy = S.jvy = 0;
    W.games?.stop();
    W.visits?.stop(); W.routes?.stop();
    W.house?.stop();
    W.errands?.stop(); W.farm?.stop(); W.stock?.stop();
    W.rides?.stop();
    if (S.rest) { S.rest = null; C.player().wrap.rotation.set(0, 0, 0); }
    S.on = false; S.dlg = null; S.focus = null; pick.on = false; if (S.mode === 'drum') drumStop(); if (S.mode === 'echo') echoStop(); if (S.mode === 'aim' || S.mode === 'fish') tapStop(); S.mode = 'walk';
    $('tapzone').hidden = true; $('langBtn').hidden = true; if (!keepUi) C.tint(C.bull(), C.animal().tint);
    document.documentElement.classList.remove('story-on');
    for (const id of ['hudStory', 'pads', 'pick', 'dlg', 'prompt']) $(id).hidden = true;
    if (W.room) W.room.visible = false; S.inside = false; if (W.marker) W.marker.visible = false;
    const pl = C.player(); if (pl.hide) pl.hide.visible = true; showSticks(false); pl.wrap.rotation.z = 0;
    S.steps = S.join = 0; W.court.reset(); C.life()?.forget(); S.grass = false;
    pumpTime = 0; filled = false; pumpFrame(0);
    releaseCrowd(); C.rope.visible = true; C.garland.visible = true; C.pitha.visible = true; C.musicLevel(C.BED.ring);
    dance.energy = 0; camera.rotation.z = 0; S.label = '';
    if (!keepUi) { game.b.pos.copy(RING_SPOT); game.b.yaw = 0; }
  }

  /* ---------- every frame ---------- */
  // Push p out of a round obstacle. If the walk was going into it, turn the blocked part of the step into a
  // sideways slide (to the side the player is already on), so you glide round people instead of stopping dead.
  function pushOut(p, cx, cz, rr, v, step) {
    let ex = p.x - cx, ez = p.z - cz;
    if (ex*ex+ez*ez >= rr*rr) return;
    const d = Math.hypot(ex, ez);
    if (d < 1e-4) { ex = 1; ez = 0; } else { ex /= d; ez /= d; }
    p.x = cx + ex * rr; p.z = cz + ez * rr;
    const vin = -(v.x * ex + v.z * ez); // speed going into the obstacle
    if (vin <= 0 || step <= 0) return;
    const side = (v.z * ex - v.x * ez) >= 0 ? 1 : -1; // which way round is shorter
    const tx = -ez * side, tz = ex * side, s = vin * step;
    p.x += tx * s; p.z += tz * s;
    const ox = p.x - cx, oz = p.z - cz, o = Math.hypot(ox, oz); p.x = cx + ox / o * rr; p.z = cz + oz / o * rr;
  }
  function houseBounds(p) {
    for (const h of C.houses) { // pushed out of each house's footprint
      const c = Math.cos(h.rot), s = Math.sin(h.rot), dx = p.x - h.x, dz = p.z - h.z;
      let lx = dx * c - dz * s, lz = dx * s + dz * c; const hx = h.w / 2 + 0.4, hz = h.d / 2 + 0.4;
      if (Math.abs(lx) < hx && Math.abs(lz) < hz) {
        if (hx - Math.abs(lx) < hz - Math.abs(lz)) lx = Math.sign(lx || 1) * hx; else lz = Math.sign(lz || 1) * hz;
        p.x = h.x + lx * c + lz * s; p.z = h.z - lx * s + lz * c;
      }
    }
  }
  // No player movement state, hints or fence history when probing a ball or flag.
  function ballBounds(p, height) {
    if (W.routes.away) return W.routes.openGround?.(p,(x,z,r)=>pushOut(p,x,z,r-.13,ZERO,0));
    houseBounds(p);
    pushOut(p, POND.x, POND.z, 3.18, ZERO, 0);
    pushOut(p, 0, 0, .68, ZERO, 0);
    pushOut(p, game.b.pos.x, game.b.pos.z, 1.34, ZERO, 0);
    pushOut(p, AKHRA.x, AKHRA.z, .94, ZERO, 0);
    for (const o of C.props) if (height < (o.top ?? 3)) pushOut(p,o.x,o.z,o.r+.19,ZERO,0);
    for (const f of fences()) {
      if (height > f.h) continue;
      const dx=f.bx-f.ax, dz=f.bz-f.az;
      const u=clamp(((p.x-f.ax)*dx+(p.z-f.az)*dz)/(dx*dx+dz*dz || 1),0,1);
      pushOut(p,f.ax+u*dx,f.az+u*dz,.23,ZERO,0);
    }
    W.outdoors?.bound(p,true);
    W.routes.openGround?.(p,(x,z,r)=>pushOut(p,x,z,r-.13,ZERO,0));
  }
  // The land has no edge of its own (30 Dec): what stops you is always something you can see. Past the houses that is
  // routes.js (the hills all round, the river, trunks, boulders), at the lake its hedge (outdoors.js).
  let cp, cv, cs; const shove = (x,z,r) => pushOut(cp,x,z,r,cv,cs);
  const openGround = (p,v,step) => { cp=p; cv=v; cs=step; if (W.routes?.openGround) W.routes.openGround(p,shove); else C.kit.land.keep(p); };
  function collide(p, v = ZERO, step = 0, tyre = false) {
    if (W.visits?.active) return W.visits.collide(p);
    if (!S.inside && (tyre || (p===game.p.pos && !(S.jy>.8)))) {
      if (!W.rides?.current) W.rides?.avoidBikes(p);
      W.outdoors?.avoidCart(p);
    }
    if (W.routes?.away) return openGround(p,v,step);
    if (S.inside) {
      const { W: RW, D: RD } = ROOM, I = W.inside, lx = p.x - IN.x, lz = p.z - IN.z;
      let x = clamp(lx, -RW / 2 + 0.4, RW / 2 - 0.4), z = clamp(lz, -RD / 2 + 0.4, RD / 2 - 0.25 + (W.extension||0));
      const b = I.box, dx = x - b.x, dz = z - b.z;
      if (Math.abs(dx) < b.hx + 0.3 && Math.abs(dz) < b.hz + 0.3) { if (b.hx + 0.3 - Math.abs(dx) < b.hz + 0.3 - Math.abs(dz)) x = b.x + Math.sign(dx || 1) * (b.hx + 0.3); else z = b.z + Math.sign(dz || 1) * (b.hz + 0.3); }
      const q = t4.set(x, 0, z);
      for (const [cx, cz, r] of I.circles) pushOut(q, cx, cz, r + .3, v, step);
      if (W.furnishings) for (const [cx, cz, r] of W.furnishings) pushOut(q, cx, cz, r + .3, v, step);
      const guest=W.errands?.suppers?.guest?.wrap.position;
      if(guest)pushOut(q,guest.x,guest.z,.6,v,step);
      pushOut(q,mother.wrap.position.x-IN.x,mother.wrap.position.z-IN.z,.35+.3,v,step);
      p.set(IN.x + q.x, IN.y, IN.z + q.z); return;
    }
    if (W.outdoors?.bound(p,tyre || !!W.rides.current)) { p.y=0; return; }
    const requestedX = p.x, requestedZ = p.z;
    houseBounds(p);
    // Keep resolution order, without allocating an array per prop per frame.
    pushOut(p,POND.x,POND.z,3+.32,v,step);
    pushOut(p,TARGET.x,TARGET.z,.5+.32,v,step);
    pushOut(p,0,0,.5+.32,v,step);
    // the animal is long, not round: his chest and his rump
    for(let k=-1;k<=1;k+=2)pushOut(p,game.b.pos.x+k*.6*Math.sin(game.b.yaw||0),game.b.pos.z+k*.6*Math.cos(game.b.yaw||0),.58+.32,v,step);
    pushOut(p,AKHRA.x,AKHRA.z,.75+.32,v,step);
    pushOut(p,majhi.wrap.position.x,majhi.wrap.position.z,.35+.32,v,step);
    pushOut(p,W.tumdak.position.x,W.tumdak.position.z,.45+.32,v,step);
    for(let sx=-1;sx<=1;sx+=2)for(let sz=-1;sz<=1;sz+=2){
      t3.copy(GOHAL).addScaledVector(W.gR,sx*2.1).addScaledVector(W.gF,sz*1.7);
      pushOut(p,t3.x,t3.z,.3+.32,v,step);
    }
    for(const c of dancers)if(c.wrap.visible && !(c.rt && c.rtRec?.budgetHidden))
      pushOut(p,c.wrap.position.x,c.wrap.position.z,.35+.32,v,step);
    for(const o of C.props)pushOut(p,o.x,o.z,o.r+.32,v,step);
    fenceBlock(p, tyre, requestedX, requestedZ);
    openGround(p,v,step);
    p.y = 0;
  }
  // routines.js: the places the village people keep clear of when they go about their day (circles and lanes, in metres)
  function routinePlaces() { const c = (v, r) => [v.x, v.z, r], ct = W.court.state, cp = C.market.couple, ms = C.market.spot, tk = C.talkSpot;
    return { pond: c(POND, 3.0), akhra: c(AKHRA, 0), talk: [tk.x, tk.z], tight: [c(YARD, 10), c(GOHAL, 11)],
      hard: [c(GOHAL, 4.8), c(AKHRA, 1.7), c(W.drumStand, 1.6), c(ARCH, 2), c(FSTAND, 2), c(POND, 4), c(DOOR_OUT, 1.6), c(STEP_OUT, 2.4), c(YARD, 1.8), c(homeW(2.65, H.d / 2 + 4.6), 1.6), c(homeW(-2.65, H.d / 2 + 4.6), 1.6),
        c(W.farm.sites[0], 3.6), c(COOP, 3.2), c(W.farm.sites[1], 1.7), [tk.x, tk.z, 2.2], ...JALE.map(j => c(j.stand, 1.5)), ...(cp ? [[cp.x, cp.z, 7]] : []), ...(ms ? [[ms[0], ms[1], 2.9]] : [])],
      lanes: [[ARCH.x, ARCH.z, TARGET.x, TARGET.z, 1.5], [ct.marks[1].x, ct.marks[1].z, ct.pots[1].x, ct.pots[1].z, 1.5]],
      soft: dancers.map(d => c(d.sBase, 1.1)), softLanes: JALE.map(j => [j.stand.x, j.stand.z, j.stand.x * 0.72, j.stand.z * 0.72, 1.3]) }; }
  // Fences: lines nobody walks through (the palings round the kitchen gardens, from index.html, and the cattle shed's
  // back wall and side rail). You get into a garden by jumping its fence: while you are high enough the fence is not
  // there. The step from where you stood to where you are is tested against each line, because on a slow frame a
  // step is longer than a fence is thick; then you are kept half a body off the rails and round the end posts.
  const FENCE_R = 0.34, STEP_LIMIT = 2.5;
  let fenceList = null, fenceFrom = null, lastRequestedX, lastRequestedZ;
  function fences() { if (fenceList) return fenceList; if (!W.gR) return C.fences || [];
    const at = (x, z) => t4.copy(GOHAL).addScaledVector(W.gR, x).addScaledVector(W.gF, z), seg = (x0, z0, x1, z1) => { const a = at(x0, z0), ax = a.x, az = a.z, b = at(x1, z1); return { ax, az, bx: b.x, bz: b.z, h: 99, goda: 1 }; };
    return (fenceList = (C.fences || []).concat([seg(-2.1, -1.7, 2.1, -1.7), seg(-2.1, -1.7, -2.1, 1.7)])); } // the wattle wall and the rail: too tall to jump
  function fenceBlock(p, tyre, requestedX, requestedZ) {
    const beforeX = p.x, beforeZ = p.z;
    // A villager can push either end of a short step far enough to look like a teleport.
    // Check the intended movement too, but sweep from the actual last position.
    const prev = !tyre && fenceFrom && (
      Math.hypot(p.x - fenceFrom.x, p.z - fenceFrom.z) < STEP_LIMIT ||
      Math.hypot(requestedX - fenceFrom.x, requestedZ - fenceFrom.z) < STEP_LIMIT ||
      Math.hypot(requestedX - lastRequestedX, requestedZ - lastRequestedZ) < STEP_LIMIT
    ) ? fenceFrom : null;
    for (const f of fences()) { if ((S.jy || 0) > f.h * 0.62) continue; // over it
      const ex = f.bx - f.ax, ez = f.bz - f.az, L2 = ex * ex + ez * ez, L = Math.sqrt(L2), nx = -ez / L, nz = ex / L, side = (p.x - f.ax) * nx + (p.z - f.az) * nz;
      if (prev) { const ps = (prev.x - f.ax) * nx + (prev.z - f.az) * nz;
        if (ps * side < 0) { const k = ps / (ps - side), cx = prev.x + (p.x - prev.x) * k, cz = prev.z + (p.z - prev.z) * k, tc = ((cx - f.ax) * ex + (cz - f.az) * ez) / L2; // where the step met the line
          if (tc > -FENCE_R / L && tc < 1 + FENCE_R / L) { const want = (ps < 0 ? -1 : 1) * (FENCE_R + 0.001); p.x += nx * (want - side); p.z += nz * (want - side); fenceBump(f); continue; } } }
      const t = clamp(((p.x - f.ax) * ex + (p.z - f.az) * ez) / L2, 0, 1), qx = f.ax + ex * t, qz = f.az + ez * t, dx = p.x - qx, dz = p.z - qz, d = Math.hypot(dx, dz);
      if (d < FENCE_R) { if (d < 1e-4) { p.x = qx + nx * FENCE_R; p.z = qz + nz * FENCE_R; } else { p.x = qx + dx / d * FENCE_R; p.z = qz + dz / d * FENCE_R; } if (!tyre && d < FENCE_R - 0.02) fenceBump(f); } }
    if (!tyre) {
      (fenceFrom || (fenceFrom = V())).copy(p);
      // A blocked step must not leave a starting point on the far side.
      const blocked = p.x !== beforeX || p.z !== beforeZ;
      lastRequestedX = blocked ? p.x : requestedX;
      lastRequestedZ = blocked ? p.z : requestedZ;
    }
  }
  // the first time a garden fence stops you, you are told how to get over it
  function fenceBump(f) { if (f.garden == null || S.fenceTold || S.mode !== 'walk' || S.jy > 0 || S.dlg) return; S.fenceTold = true; hint(C.isTouch ? 'A fence. Tap JUMP to get over it' : 'A fence. Press Space to jump over it', 3200); }

  // the pond moves: wavelets drift, ducks paddle round with small wakes, a fish rises now and then, ripples spread
  const pondM = new THREE.Matrix4(), pondQ = new THREE.Quaternion(), pondS = V(), pondP = V(), pondE = new THREE.Euler(), pondC = new THREE.Color();
  // the day's catch lies in the basket; the newest fish flops about for a moment (flopT > 0)
  function basketFish(n, flopT = 0) { if (!W.catchIM) return; n = Math.min(6, n); W.catchIM.count = n; W.catchIM.visible = n > 0;
    for (let i = 0; i < n; i++) { const a = i * 2.4, f = i === n - 1 && flopT > 0 ? Math.sin(flopT * 30) * Math.min(1, flopT) * 0.5 : 0;
      pondE.set(0.25 + f, a, 1.45 + f * 0.6); pondQ.setFromEuler(pondE); W.catchIM.setMatrixAt(i, pondM.compose(pondP.set(W.basket.x + Math.cos(a) * 0.08, 0.24 + i * 0.035 + Math.abs(f) * 0.25, W.basket.z + Math.sin(a) * 0.08), pondQ, pondS.setScalar(0.6))); }
    W.catchIM.instanceMatrix.needsUpdate = true; }
  // ---- the journal of small things seen in the village: walk close and it is noted (+5 XP each, +30 for all of them).
  // [id, name, the clue shown until it is found, how close, where: a point, or a function for things that move]
  const SIGHTS = [['nest', 'A nest with three eggs', 'Something is hidden in the shade tree', 2.4], ['kite', 'A kite caught on the thatch', 'Something bright is caught on a roof', 2.6], ['tortoise', 'A tortoise on the bank', 'Something is sunning itself by the pond', 2.2],
    ['cat', 'A cat asleep in the sun', 'Somebody is asleep by a wall', 2.2], ['toy', 'A clay bullock on wheels', 'A child left something in a yard', 2.0], ['hive', 'A wild honeycomb', 'Something hangs under an eave', 2.4],
    ['couple', 'Two who thought nobody was looking', 'Someone whispers behind a tree by the paddy', 0], ['dogs', 'The dogs asleep in the square', 'Somebody is asleep in the square', 2.4], ['carrier', 'The woman with the water pot', 'Somebody walks to the pump and back all day', 2.6], ['stall', 'The pork stall behind the house', 'There is a crowd behind a house', 5]];
  let nextSight = 0, sightX = 0, sightZ = 0;
  function sightAt(id, st) {
    if (W.finds?.[id]) return [W.finds[id]];
    st ??= C.sights?.() || {};
    if (id === 'dogs') return (st.dogs || []).map(d => Array.isArray(d) ? { x: d[0], z: d[1] } : d);
    if (id === 'couple') return st.couple && st.couple.caught ? [st.couple] : [];
    return st[id] ? [st[id]] : [];
  }
  function sightsCheck(tn) {
    if (S.dlg || S.mode !== 'walk') return;
    // Physics caps dt when frames stall. Check by real time for moving
    // sights and by distance when the player covers ground between frames.
    const p = game.p.pos, dx = p.x - sightX, dz = p.z - sightZ;
    if (tn < nextSight && dx * dx + dz * dz < 1) return;
    sightX = p.x; sightZ = p.z; nextSight = tn + .3;
    const seen = save.seen || (save.seen = {});
    let live;
    for (const [id, name, , r] of SIGHTS) {
      if (seen[id]) continue;
      const R = r || 7, fixed = W.finds?.[id];
      if (fixed) {
        if (Math.hypot(fixed.x - p.x, fixed.z - p.z) >= R) continue;
      } else {
        live ??= C.sights?.() || {};
        if (!sightAt(id, live).some(q => Math.hypot(q.x - p.x, q.z - p.z) < R)) continue;
      }
      seen[id] = 1; persist(); C.social?.('sight', SIGHTS.findIndex(s => s[0] === id)); const n = SIGHTS.filter(s => seen[s[0]]).length; C.addXp(5, 'Seen in the village'); { const al = C.album && C.album(); if (al) al.stamp(id); } C.hint(tr('Seen:') + ' ' + tr(name) + ' (' + n + '/' + SIGHTS.length + ')', 3000); /* the hint bubble wraps; the big toast ran off both edges of a phone */ C.sfx.clink && C.sfx.clink(0.8); C.buzz(25); if (C.track) C.track('found');
      if (n === SIGHTS.length) setTimeout(() => { C.addXp(30, 'You know this village'); pop('+30 XP', 'You know every corner of this village'); C.crowdCheer(0.5); }, 2800); seenUi(); break; } }
  function seenUi() { const b = $('seenBtn'), l = $('seenList'); if (!b || !l) return; const seen = save.seen || {}, n = SIGHTS.filter(s => seen[s[0]]).length;
    b.hidden = !S.on; b.textContent = tr('Seen:') + ' ' + n + '/' + SIGHTS.length; /* short: it shares a row with Photo in the pause menu */ l.innerHTML = ''; for (const [id, name, clue] of SIGHTS) { const li = document.createElement('li'); li.className = seen[id] ? '' : 'no'; li.textContent = seen[id] ? '✓ ' + tr(name) : '? ' + tr(clue); l.appendChild(li); } }
  if ($('seenBtn')) $('seenBtn').addEventListener('click', () => { const al = C.album && C.album(); if (al) { al.open('pause'); return; } seenUi(); $('seenList').hidden = !$('seenList').hidden; });
  function pondUpdate(dt, tn) {
    sightsCheck(tn);
    { const n = save.td && save.td.fishN || 0; if (fish.flop > 0) { fish.flop = Math.max(0, fish.flop - dt); basketFish(n, fish.flop); W.catchN = n; if (fish.flop > 0.3 && C.sfx.flop && C.sfx.gate('flop', 0.3)) C.sfx.flop(0.8); } else if (n !== W.catchN) { W.catchN = n; basketFish(n); } }

    // Each duck keeps its own heading. Paddle back toward its usual circuit
    // after a splash, with a short wake on the way out.
    if (W.ducks) for (let i=0;i<W.duckS.length;i++) {
      const d=W.duckS[i], [r,w,start]=d;
      d.angle??=start; d.alarm??=0; d.wake??=0;
      let x=POND.x+Math.cos(d.angle)*r, z=POND.z+Math.sin(d.angle)*r;
      const near=Math.hypot(game.p.pos.x-x,game.p.pos.z-z)<2.45 && game.p.vel.lengthSq()>3;
      const cast=fish.st==='wait' && fish.t<.35 || fish.jump>0 && fish.jump<.36;
      if (!C.reduceMotion && (near || (S.mode==='fish' && cast && Math.hypot(x-W.floatHome.x,z-W.floatHome.z)<2.5)))
        d.alarm=1;
      d.alarm=Math.max(0,d.alarm-dt*.78);
      d.retreat??=0;
      d.retreat+=(d.alarm-d.retreat)*(1-Math.exp(-6*dt));
      d.angle+=dt*w*(1+4*d.retreat);
      const a=d.angle, radius=r-.38*d.retreat;
      x=POND.x+Math.cos(a)*radius; z=POND.z+Math.sin(a)*radius;
      const t=C.kit.flow.value, dip=Math.max(0,Math.sin(.91*t+start)*8-7)*(1-d.alarm);
      pondE.set(.05*Math.sin(t*2+i)+dip*.72-d.alarm*.18,-a+(w>0?0:Math.PI),.08*Math.sin(a*19),'YXZ');
      pondQ.setFromEuler(pondE);
      W.ducks.setMatrixAt(i,pondM.compose(pondP.set(x,.05+Math.sin(t*2.3+i)*.012-dip*.035,z),pondQ,pondS.set(1,1,1)));
      d.wake-=dt;
      if (d.wake<=0) {
        d.wake=.93-.64*d.alarm;
        ripple(x+Math.sin(a)*Math.sign(w)*.24,z-Math.cos(a)*Math.sign(w)*.24,.29+.18*d.alarm);
      }
    }
    if (W.ducks) W.ducks.instanceMatrix.needsUpdate = true;
    if (Math.random() < dt * 0.25) { const a = rand(0, 6.28), r = rand(0.4, 2.6); ripple(POND.x + Math.cos(a) * r, POND.z + Math.sin(a) * r, rand(0.4, 0.8)); } // a fish rises
    if (W.rip && W.rip.visible) { let any = false;
      W.rip.boundingSphere.center.set(game.p.pos.z < -75 ? -57 : POND.x,0,game.p.pos.z < -75 ? -111 : POND.z);
      W.rip.boundingSphere.radius=game.p.pos.z < -75 ? 11 : 4;
      if (game.p.pos.z < -250) { W.rip.boundingSphere.center.copy(game.p.pos); W.rip.boundingSphere.radius = 9; }   // the river
      W.ripples.forEach((q, i) => { if (q.t > 1.6) return; q.t += dt; const k = q.t / 1.6; any = true; const s = q.s * (0.15 + k * 0.85);
        W.rip.setMatrixAt(i, pondM.compose(pondP.set(q.x, 0.04, q.z), pondQ.identity(), pondS.set(s, 1, s))); W.rip.setColorAt(i, pondC.setScalar(Math.max(0, 1 - k) * 0.5)); if (q.t > 1.6) W.rip.setMatrixAt(i, pondM.makeScale(0, 0, 0)); });
      W.rip.instanceMatrix.needsUpdate = true; W.rip.instanceColor.needsUpdate = true; W.rip.visible = any; }
  }
  // Sample props after the final hand pose, including on the first frame of a cast.
  function heldTools() {
    if (S.cut) {
      const a=C.player(), hand=a.root.getObjectByName('FistR') || a.root.getObjectByName('Fist.R');
      if (hand) hand.getWorldPosition(W.sickle.position); else W.sickle.position.copy(game.p.pos).setY(.6);
    }
    if (W.rod && W.rod.visible) { // butt in the hand, tip out over the water: raised to cast, lowered to the float, a jerk on the catch
      const pl = C.player(), hand = pl.root.getObjectByName('FistR') || pl.root.getObjectByName('Fist.R'), fw = V(Math.sin(game.p.yaw), 0, Math.cos(game.p.yaw));
      if (hand) hand.getWorldPosition(W.rod.position); else W.rod.position.copy(game.p.pos).setY(1);
      W.rod.quaternion.setFromUnitVectors(UP, fw.multiplyScalar(Math.cos(W.rodPitch)).add(V(0, Math.sin(W.rodPitch), 0)).normalize()); }
    if (W.line && W.rod && W.rod.visible && W.float.visible) { // the line hangs from the rod tip to the float with a little sag
      const a = W.rodTip.getWorldPosition(t1), b = W.float.position, pos = W.line.geometry.attributes.position;
      for (let i = 0; i < 10; i++) { const k = i / 9; pos.setXYZ(i, a.x + (b.x - a.x) * k, a.y + (b.y + 0.05 - a.y) * k - Math.sin(k * Math.PI) * 0.25, a.z + (b.z - a.z) * k); }
      pos.needsUpdate = true; W.line.visible = true; } else if (W.line) W.line.visible = false;
  }
  const archM = new THREE.Matrix4(), archZ = new THREE.Matrix4().makeScale(0, 0, 0), archB = new THREE.Matrix4(), archQ = new THREE.Quaternion();
  function archDecor(dt) {
    if (W.bow.visible) { const pl = C.player(), hand = pl.root.getObjectByName('FistR') || pl.root.getObjectByName('Fist.R');
      if (hand) hand.getWorldPosition(W.bow.position); else W.bow.position.copy(game.p.pos).setY(1.1);
      W.bow.position.addScaledVector(W.aSide, 0.38).y += 0.1; // a long bow, held a little toward the camera: behind the body it was invisible
      const x = V().crossVectors(UP, W.aDir).normalize(); W.bow.quaternion.setFromRotationMatrix(archB.makeBasis(x, UP, W.aDir)).multiply(archQ.setFromAxisAngle(V(0, 0, 1), W.bowCant ?? -0.28)); // canted, top out toward the camera
      const aiming = S.mode === 'aim' && !arch.fly && !arch.over && arch.wait <= 0 && !cine.shot; arch.draw = (arch.draw || 0) + ((aiming && arch.drag ? 1 : 0) - (arch.draw || 0)) * Math.min(1, dt * (arch.drag ? 5 : 18));
      const nz = -0.1 - arch.draw * 0.42, sp = W.bowString.geometry.attributes.position; sp.setZ(1, nz); sp.needsUpdate = true;
      if (aiming && C.player().curName !== 'Shoot_OneHanded') archHold();
      W.nocked.visible = aiming; if (aiming) { W.nocked.position.copy(W.bow.position).addScaledVector(W.aDir, nz + 0.42); W.nocked.quaternion.copy(W.bow.quaternion); } }
    let any = false; W.arrows.forEach((a, i) => { if (a.visible) { any = true; a.updateMatrix(); W.arrowIM.setMatrixAt(i, archM.copy(a.matrix)); } else W.arrowIM.setMatrixAt(i, archZ); });
    W.arrowIM.instanceMatrix.needsUpdate = true; W.arrowIM.visible = any;
  }
  // Layer a short catch over the walking clip. Running into a wall leads
  // with the hands, landing from a jump leads with the knees.
  function bracePose(weight) {
    const pl = C.player(), wall = S.brace.wall, k = weight * S.brace.power;
    const reach = (wall ? 1.35 : -.45) * k, bend = (wall ? .22 : .48) * k;
    C.pose(pl, [['Abdomen','x',(wall ? -.28 : .32)*k], ['Neck','x',.16*k],
      ['UpperArmR','z',reach], ['UpperArmL','z',-reach],
      ['UpperLegL','x',-bend], ['UpperLegR','x',-bend],
      ['LowerLegL','x',2*bend], ['LowerLegR','x',2*bend]]);
  }
  function walkPose() {
    if (S.brace) {
      const u = S.brace.t / .32;
      if (u >= 1 || S.jy > 0 || W.rides.current || S.mode !== 'walk' || S.dlg || S.rest) {
        bracePose(0);
        S.brace = null;
      } else bracePose(Math.sin(Math.PI*u) * (1-u) * 1.7);
    }
    W.rides?.pose();
    W.kickabout?.pose();
  }
  function update(dt) {
    if (W.waves && !C.reduceMotion) {
      const t = C.kit.flow.value;
      W.waves.material.map.offset.set(t * .012, t * .007);
    }
    if (S.brace) S.brace.t += dt;
    { const n = performance.now(); if (S.lastNow) S.gap = Math.max(Math.min(1.5, (n - S.lastNow) / 1000), (S.gap || 0) * 0.985); S.lastNow = n; } /* real frame gap, decaying: the drum's click look-ahead grows with it */
    const p = game.p, pl = C.player(), bull = C.bull(), tn = now();
    W.team?.update(dt);
    S.lock -= dt; S.tipsy = Math.max(0, S.tipsy - dt); S.boost -= dt; S.bullReact -= dt; S.sat -= dt;
    const free = S.mode === 'walk' && !S.dlg && !pick.on && S.lock <= 0;
    if (S.welcomeAt && tn >= S.welcomeAt && free && !S.dayCard && !cine.shot && !S.keep && !game.menuOpen && !$('hint').classList.contains('show')) {
      const line = C.welcome?.();
      if (line) { C.hint(line, 4500); welcomePending = false; S.welcomeAt = 0; }
      else S.welcomeAt = tn + 1;
    }
    if (S.keep && tn >= S.keep.at && free && !cine.shot && !S.dayCard && !game.menuOpen) { const k = S.keep, al = C.album && C.album(); S.keep = null; if (al) al.keep(k.d); }
    // a new player's first lesson: how to walk. It comes up when they are free (not under the day card or Gogo's
    // words), stays until they have walked a few steps, and a ghost stick shows where to drag on a phone.
    if (S.teach === 'walk' && save.ch >= 1) { S.teach = ''; if (S.teachOn) { S.teachOn = false; C.hintOff(); C.joyGhost(false); } save.w = 1; persist(); } /* they reached the handi: they can walk */
    if (S.teach === 'walk') { const can = free && !S.dayCard;
      if (can && !S.teachOn) { S.teachOn = true; C.hintHold(walkTip()); C.joyGhost(true, 34, 0); /* into the room: straight ahead of where you wake is the bed */ S.teachPos = p.pos.clone(); if (C.track) C.track('fm.free'); }
      else if (!can && S.teachOn) { S.teachOn = false; C.hintOff(); C.joyGhost(false); }
      if (S.teachOn) { const d = Math.hypot(p.pos.x - S.teachPos.x, p.pos.z - S.teachPos.z); if (d < 1) S.teachD += d; S.teachPos.copy(p.pos);
        if (S.teachD > 1.5) { S.teach = ''; S.teachOn = false; C.hintOff(); C.joyGhost(false); save.w = 1; persist(); if (C.track) C.track('fm.walk'); } } }

    // walking
    const camF = t1.copy(p.pos).sub(camera.position).setY(0).normalize(), camR = t2.crossVectors(camF, UP).normalize();
    const mv = t3.set(0, 0, 0).addScaledVector(camF, -input.y).addScaledVector(camR, input.x); let mag = Math.min(mv.length(), 1);
    if (steer.skew || steer.now) { // the view was pushed round: the old way on, while the stick stays as it was (see steer)
      if (mag < .1 || input.x * steer.x + input.y * steer.y < .93 * Math.hypot(input.x, input.y) * Math.hypot(steer.x, steer.y)) steer.skew = steer.now = 0; else mv.applyAxisAngle(UP, -steer.now); }
    if (!free) mag = 0;
    // a hop, high enough to clear a garden fence (JUMP on a phone, Space on a laptop)
    { const driving = W.outdoors?.mode === 'cart' || W.outdoors?.mode === 'boat', can = free && !S.inside && !S.rest && !W.wild?.dead && (!W.outdoors?.busy || driving) && !W.team?.passenger; if (S.jumpShown !== can) { S.jumpShown = can; const jb = $('jumpBtn'); if (jb) jb.hidden = !can; }
      if (driving && S.jumpAsk) { S.jumpAsk = false; W.outdoors.hurry(); }
      if (S.jumpAsk && W.wild?.fighting && !W.rides.current && !driving) { S.jumpAsk = false; W.wild.roll(mv,mag); } // a wild animal is at you: ROLL, not JUMP
      if (S.jumpAsk && !W.rides.current) { S.jumpAsk = false; if (can && !(S.jy > 0)) { S.jy = 0.001; S.jvy = JUMP_V; pl.play('Jump', { once: true, fade: 0.06, ts: 1.3 }); if (C.sfx.hop) C.sfx.hop(); if (C.track) C.track('jump'); } }
      if (S.jy > 0) {
        S.jy += (S.jvy - .5 * JUMP_G * dt) * dt;
        S.jvy -= JUMP_G * dt;
        if (S.jy <= 0) {
          if (!C.reduceMotion) S.brace = { wall: false, t: 0, power: .65 + .35 * mag };
          S.jy = 0; S.jvy = 0; C.sfx.step(1, false);
          pl.play(mag > 0.08 ? (mag > 0.55 ? 'Run' : 'Walk') : 'Idle', { fade: 0.1 });
        }
      }
    }
    const air = S.jy > 0;
    W.errands?.rain?.update(dt);
    W.farm.update(); W.errands?.growth.update(W.routes.away); W.errands?.events.update(W.routes.away); W.stock.update(dt, !S.inside && !W.routes.away);
    W.house.update(S.inside && !W.team?.guest && !W.visits?.active && free && !S.dayCard && !game.menuOpen && save.ch >= 1);
    W.rides.show(!S.inside,dt);
    if (W.team?.passenger) { mag=0; pl.play('Idle'); }
    else if (W.outdoors?.active) W.outdoors.drive(dt,free,mv,mag);
    else if (W.rides.current) W.rides.drive(dt,free);
    else if (W.wild?.busy) W.wild.drive(dt);
    else if (mag > 0.08) {
      const sp = (S.inside ? 3.4 : 5.4) * mag * (S.boost > 0 ? 1.15 : 1);
      p.vel.copy(mv).setLength(sp); p.yaw = C.turnTo(p.yaw, Math.atan2(mv.x, mv.z), 11, dt);
      // Keep cadence in proportion to speed without changing stick response.
      if (!air) {
        const run=mag>(pl.curName==='Run'?.50:.59), stride=(run?7.3:2.18)*pl.root.scale.x;
        pl.play(run?'Run':'Walk',{ts:clamp(sp/stride,.38,run?1.55:1.85)});
      }
      p.pos.addScaledVector(p.vel, dt);
    } else { p.vel.set(0, 0, 0); if (free && !air && !S.join && (pl.curName === 'Run' || pl.curName === 'Walk')) pl.play('Idle'); }
    if (!W.rides.current && !W.team?.passenger && (!W.outdoors?.active || W.outdoors.mode === 'cart')) {
      const x = p.pos.x, z = p.pos.z;
      collide(p.pos, p.vel, dt);
      if (W.outdoors?.mode==='cart') W.outdoors.resolveCart(dt); /* the cart has its own shake */
      // Use only the lost forward speed. Sliding past a person or holding
      // the stick against a wall must not replay the flinch every frame.
      const speed = p.vel.length();
      const lost = dt > 0 && speed > 0 ? ((x-p.pos.x)*p.vel.x + (z-p.pos.z)*p.vel.z) / (dt*speed) : 0;
      if (!C.reduceMotion && free && !air && !S.blocked && speed > 4 && lost > 3 && !W.outdoors?.active) {
        S.brace = { wall: true, t: 0, power: Math.min(1, lost / 5.4) };
        if (C.sfx.gate('wallBump', .55)) C.sfx.thud(.33);
      }
      S.blocked = lost > .6;
    } else S.blocked = false;
    W.routes.follow?.();
    if (S.dlg?.speaker===mother && S.inside && !C.reduceMotion) {
      const m=mother.wrap, yaw=Math.atan2(m.position.x-p.pos.x,m.position.z-p.pos.z);
      p.yaw=C.turnTo(p.yaw,yaw,3.5,dt);
      m.rotation.y=C.turnTo(m.rotation.y,yaw+Math.PI,3.5,dt);
    }
    pl.wrap.position.copy(p.pos); if (air) pl.wrap.position.y += S.jy; pl.wrap.rotation.y = p.yaw; pl.wrap.visible = S.mode !== 'decorate';
    W.errands?.suppers?.update(dt);
    W.outdoors?.update(dt,pl,free);
    W.wild?.update(dt,free);
    if (S.rest && S.rest.t >= 0) { // lying on the khatia, chest rising and falling
      const r = S.rest; r.t += dt; const a = W.inside.restAt;
      pl.wrap.position.set(a.x, a.y + 0.6 + Math.sin(r.t * 1.9) * 0.008, a.z); pl.wrap.quaternion.copy(REST_Q);
      if ((r.z -= dt) < 0) { r.z = 1.5; toast('z z z…', 900); }
      if ((r.sn = (r.sn ?? 0.4) - dt) < 0) { r.sn = 3.1; C.sfx.snore(); } /* a snore with every few breaths */
      if (r.t > 5 || (r.t > 0.8 && (Math.hypot(input.x, input.y) > 0.3 || S.act))) { S.act = false; wake(); }
    }
    input.roll = input.grab = input.tease = false;

    stepDance(dt, free, air || mag > .08, pl);
    cutUpdate(dt);
    W.kickabout.update(dt,free);
    W.court.update(dt,!S.inside && !W.routes.away,free && !S.dayCard);
    pumpFrame(dt);
    // the nearest thing to do
    const it = free ? interactions() : null; S.near = it;
    const label = it ? it.label : '';
    if (label !== S.label || (it && it.text !== S.nearText)) { S.nearText = it ? it.text : '';
      S.label = label; const b = $('actBtn'); b.textContent = tr(label) || '·'; b.classList.toggle('off', !label); b.classList.toggle('coach-on', save.ch === 0 && label === 'DRINK'); b.classList.toggle('soft', label === 'CUT'); /* the sickle is always at hand: green and still, so orange keeps meaning 'something is here' */
      if (it?.place) b.dataset.door = tr(it.text); else delete b.dataset.door;
      const pr = $('prompt'); pr.hidden = !label; if (label) pr.innerHTML = '<kbd>E</kbd>' + tr(it.text);
    }
    if (S.act) { S.act = false; if (it) it.go(); }

    if (W.visits?.active) { W.visits.update(dt); objective(camF,camR); return; }
    if (W.routes.away) { W.games.update(dt); objective(camF,camR); return; }
    // wall paint coming up
    for (const s of W.spots) if (s.art.visible && s.k < 1) { s.k = Math.min(1, s.k + dt * 0.9); s.art.material.opacity = s.k; }

    // drums, and everyone who hears them
    if (S.mode === 'drum') drumUpdate(tn);
    else if (S.mode === 'aim') archUpdate(dt); else if (S.mode === 'fish') fishUpdate(dt, tn); else if (S.mode === 'echo') echoUpdate(dt);
    if (!C.reduceMotion && W.flags) for (const f of W.flags) {
      const cloth=f.children[1], wind=C.kit.wind.value, t=C.kit.flow.value;
      cloth.rotation.y=-Math.atan2(wind.y,wind.x);
      const {position,uv}=cloth.geometry.attributes;
      for (let i=0;i<uv.count;i++) {
        const u=uv.getX(i), v=uv.getY(i), phase=t*5.4+f.position.x-u*6.4+v*.7;
        position.setXYZ(i,u*.86,(v-.5)*.5+u*(.045*Math.sin(phase)-.08/(.5+wind.z)),
          u*(.09+.07*wind.z)*Math.sin(phase+.5*Math.cos(t*2.3)));
      }
      position.needsUpdate=true; cloth.geometry.computeVertexNormals();
    }
    if (!S.inside) pondUpdate(dt, tn);
    if (save.alpana || W.alpanaT != null) { const m = alpanaMesh(); if (W.alpanaT != null) { W.alpanaT += dt; if (W.alpanaT >= 2) W.alpanaT = null; } m.material.opacity = W.alpanaT != null ? Math.min(1, W.alpanaT / 2) : 1; m.visible = !S.inside; }
    if (W.sarpa) { const td = today(), k = save.ch >= 1 ? td.jv.indexOf(0) : -1, j = k >= 0 ? JALE[k] : null; /* the Sarpa enej line at the next stop */
      const show = !!j && !S.inside && Math.hypot(game.p.pos.x - j.stand.x, game.p.pos.z - j.stand.z) < (C.QUALITY === 0 ? 18 : 24) /* three people are three draw calls: a budget phone draws them from 18 m, like the pork stall (Dulor, 18 Dec) */, hot = S.mode === 'echo' && echo.house === k;
      // the Sarpa enej as Dulor described it: the women walk bent forward, clapping all the time, toward the village road
      // and back again, back and forth, facing the house. Legs from the walk clip (run backwards while they step back),
      // the bend and the claps posed on top; each clap is heard.
      const per = hot ? 5.2 : 7.0, w = (tn % per) / per * Math.PI * 2, along = 1.3 - 1.2 * Math.cos(w), vel = 1.2 * Math.sin(w) * Math.PI * 2 / per; /* metres from the stand toward the road, and its speed */
      const cp = hot ? 0.42 : 0.55, cph = (tn % cp) / cp, clap = Math.pow(Math.max(0, Math.cos(cph * Math.PI * 2)), 6); /* hands meet once per beat */
      if (show && cph < (W.sarpaPh ?? 1)) { const v = C.sfx.near ? C.sfx.near(j.stand, 14) : 0; if (v > 0 && C.sfx.clapHand) C.sfx.clapHand(v * 0.8); } W.sarpaPh = cph;
      W.sarpa.forEach((a, i) => { a.wrap.visible = show; if (!show) return; const toRing = V(-j.stand.x, 0, -j.stand.z).normalize(), tan = V(toRing.z, 0, -toRing.x);
        a.wrap.position.copy(j.stand).addScaledVector(toRing, 1.4 + along).addScaledVector(tan, (i - 1) * 0.8); a.wrap.position.y = 0;
        a.wrap.rotation.set(0, Math.atan2(-toRing.x, -toRing.z), 0); /* facing the house; walking backward toward the road, forward back */
        if (a.curName !== 'Walk') a.play('Walk', { fade: 0.2 }); if (a.actions.Walk) a.actions.Walk.timeScale = -vel / 1.24; /* stride matches the speed; negative = stepping back */
        a.mixer.update(dt);
        C.pose(a, [['Abdomen', 'x', 0.38], ['Torso', 'x', 0.16], ['UpperArmR', 'z', 0.7 + 0.25 * clap], ['LowerArmR', 'z', 0.25 + 0.4 * clap], ['UpperArmL', 'z', -0.7 - 0.25 * clap], ['LowerArmL', 'z', -0.25 - 0.4 * clap]]); }); }
    if (!S.inside && S.mode !== 'drum') { const sf = C.sfx, p2 = game.p.pos;
      if (Math.random() < dt * 0.22) sf.chirp(rand(0.4, 1)); /* birdsong in the trees */
      { const amb = (k, v) => sf[k] && sf[k](v), edge = Math.hypot(p2.x, p2.z) > 20 ? 1 : 0.45; // the land around: insects, wind in the paddy, far-off animals
        if (Math.random() < dt * 0.1) amb('cicada', rand(0.5, 1)); if (Math.random() < dt * 0.14) amb('rustle', edge);
        if (Math.random() < dt * 0.06 && sf.gate('cowbell', 9)) amb('cowbell', rand(0.5, 1)); if (Math.random() < dt * 0.04 && sf.gate('farDog', 25)) amb('farDog', rand(0.4, 0.8));
        if (Math.random() < dt * 0.03 && sf.gate('rooster', 40)) amb('rooster', rand(0.4, 0.8));
        const pv = sf.near(POND, 9); if (pv > 0) { if (Math.random() < dt * 0.3) amb('lap', pv); if (Math.random() < dt * 0.1 && sf.gate('frog', 5)) amb('frog', pv); } }
      { const v = sf.near(POND, 11); if (v > 0 && Math.random() < dt * 0.18) sf.quack(v); }
      { const v = sf.near(AKHRA, 13); if (v > 0 && Math.random() < dt * 0.5 && sf.gate('chatter', 0.8)) { sf.chatter(v * 0.8,AKHRA); if (Math.random() < 0.1) sf.laugh(v * 0.7); } } /* the dancers and elders at the akhra talk among themselves */
      for (const o of C.props || []) if (o.top === 0.6) { const v = sf.near(o, 4); if (v > 0 && sf.gate('crackle', 0.45)) { sf.crackle(v); break; } } }
    { const td = today(); W.jale.forEach((sp, i) => { sp.visible = !S.inside && save.ch >= 1 && !td.jv[i]; if (sp.visible) sp.scale.setScalar(1 + Math.sin(tn * 3 + i) * 0.15); }); }
    dance.energy = Math.max(0, dance.energy - dt * (S.mode === 'drum' ? 0.42 : 0.7));
    if (dance.energy < 0.2) dance.said = false;
    dance.phase = lerp(dance.phase, dance.target, 1 - Math.pow(0.0008, dt));
    const amp = clamp(dance.energy, 0, 1);
    const thin = C.perf.thin; // slow phones keep two dancers
    for (let i = 0; i < dancers.length; i++) {
      const c = dancers[i]; c.wrap.visible = !thin || i < 2; if (!c.wrap.visible) continue;
      if (c.rt) continue; // out on an everyday errand (routines.js)
      const was = c.sHop; c.sHop += dt * 3.4; const hop = c.sHop > 0 && c.sHop < 1 ? Math.sin(c.sHop * Math.PI) : 0;
      if (was < 1 && c.sHop >= 1 && amp > 0.25 && !thin) for (let k = 0; k < 2; k++) C.emit(C.dustPool, V(c.wrap.position.x + rand(-0.2, 0.2), 0.06, c.wrap.position.z + rand(-0.2, 0.2)), { life: 0.6, vel: V(rand(-0.4, 0.4), rand(0.2, 0.5), rand(-0.4, 0.4)), size: 0.28, grow: 0.7 }); // dust where their feet land
      const sway = Math.sin(dance.phase) * amp;
      c.wrap.position.copy(c.sBase).addScaledVector(c.sTan, sway * 0.55); c.wrap.position.y = hop * 0.17 * amp;
      c.wrap.rotation.y = c.sYaw + sway * 0.3; c.wrap.rotation.z = Math.cos(dance.phase) * 0.1 * amp;
      if (S.sat > 0) continue;
      if (amp < .12 && free && !S.inside && W.court.react(c,dt)) continue;
      c.yardYaw = null;
      if (amp > 0.18) c.play('Walk', { ts: 0.5 + amp * 0.9, fade: 0.25 }); else c.play('Idle', { fade: 0.4 });
    }
    if (amp > 0.3) { // the Majhi turns to the sound and claps along
      const ty = Math.atan2(AKHRA.x - majhi.wrap.position.x, AKHRA.z - majhi.wrap.position.z);
      majhi.wrap.rotation.y = C.turnTo(majhi.wrap.rotation.y, ty, 2.5, dt);
      if (amp > 0.9 && majhi.curName !== 'Victory') { majhi.play('Victory', { once: true, fade: 0.2 }); majhi.vt = 1.6; }
    }
    if (majhi.vt > 0) { majhi.vt -= dt; if (majhi.vt <= 0) majhi.play('Idle', { fade: 0.3 }); }
    if (mother.curName !== 'Idle' && !S.inside) mother.play('Idle');

    // the animal: eating in the shed, watching you at the ring, startled by the tamak
    if (S.bullReact <= 0 && S.bullReact > -0.1 && bull.curName !== 'Idle') bull.play(atRing() || pick.on || save.chosen ? 'Idle' : 'Eating', { fade: 0.25 });
    if (atRing()) { const ty = Math.atan2(p.pos.x - game.b.pos.x, p.pos.z - game.b.pos.z); game.b.yaw = C.turnTo(game.b.yaw, ty, 0.5, dt); }
    bull.wrap.position.copy(game.b.pos); bull.wrap.rotation.y = game.b.yaw;

    // the shed roof clears when you stand under it, so the animal is never hidden
    { const m = W.shedRoof.material, near = pick.on || (!S.inside && Math.hypot(p.pos.x - GOHAL.x, p.pos.z - GOHAL.z) < 6.5); m.opacity = lerp(m.opacity, near ? 0.12 : 1, 1 - Math.pow(0.01, dt)); m.depthWrite = m.opacity > 0.9; W.shedRoof.castShadow = m.opacity > 0.5; }
    // house lights
    if (S.inside) {
      const sky = C.skyMesh.material.uniforms.skyCycle.value;
      W.dglow.material.opacity = .33*(1-sky.x)*(1-.73*sky.z);
      const f = C.reduceMotion ? 1 : 1 + Math.sin(tn*9)*.06 + Math.sin(tn*23)*.04;
      W.lamp.scale.setScalar(.78*f); W.ember.scale.setScalar(.89*f);
    }

    objective(camF, camR);
  }

  function objective(camF, camR) {
    const p = game.p.pos; let target = null;
    const ch = save.ch;
    if (ch === 0) target = S.inside ? W.inside.handi : DOOR_OUT;
    else if (S.inside) target = W.inside.door;
    else if (ch === 1) { const i = save.painted.indexOf(0); target = i >= 0 ? W.spots[i].stand : null; }
    else if (ch === 2) target = W.gStand;
    else if (ch === 3) target = W.drumStand;
    else if (ch === 4) target = t3.set(p.x, 0, p.z).setLength(10).clone();
    let text = T.obj[ch] || '';
    if (festWaiting()) { target = null; text = tr('Day ' + F.day + ' done. Day ' + (F.day + 1) + ' (' + FEST[F.day][0] + ') opens tomorrow'); }
    else if (GATED && !F.fin && festDay() === 2 && !save.alpana && !S.inside) { target = STEP_OUT; text = tr('Day 2, Dakay Din: draw the alpana before your door'); }
    else if (GATED && !F.fin && ch >= 5) { const td = today(), jn = td.jv.filter(Boolean).length, d = festDay();
      if (d <= 4) { if (jn < 3) { target = JALE[td.jv.indexOf(0)].stand; text = tr('Day 4, Jale: Sarpa enej on the village road (' + jn + '/3)'); } else text = ''; }
      else if (!td.fish) { target = FSTAND; text = tr('Day 5, Hako Katkom: catch fish at the pond'); } else text = ''; }
    else if (ch >= 5) { const td = today(), jn = td.jv.filter(Boolean).length;
      if (!td.arch) { target = ARCH; text = tr('Today: archery contest'); } else if (!td.fish) { target = FSTAND; text = tr('Today: catch fish at the pond'); }
      else if (!td.jale && jn < 3) { target = JALE[td.jv.indexOf(0)].stand; text = tr('Today: Sarpa enej on the village road (' + jn + '/3)'); }
      else if (!td.drum) { target = W.drumStand; text = tr('Today: beat the tamak'); } else text = tr('All done today. Come back tomorrow'); }
    // his day: what gets you ready for him, then the khunt. Only where the festival has nothing more for you today, or when you asked for it on his card.
    const bullAt = !S.inside && (S.prep || festWaiting() || (ch >= 5 && (!GATED || F.fin))) ? bullGoal(S.prep) : null; if (bullAt) { target = bullAt.at; text = bullAt.text; }
    const visitTarget = W.visits?.target();
    const farmTarget = visitTarget || W.team?.target() || W.errands?.rain?.target() || W.outdoors?.guide() || W.routes.guide?.() || (W.routes.away ? W.games.target() || W.routes.target() : W.farm.target());
    if (visitTarget || (farmTarget && !S.inside)) { target = farmTarget.pos; text = farmTarget.text; }
    if (text !== S.objKey) { S.objKey = text; $('objText').textContent = text; }
    const show = !!target && S.mode === 'walk';
    W.marker.visible = show && !S.dlg && !W.visits?.active && !visitTarget?.atDoor && !farmTarget?.road && !(W.routes.away && p.distanceToSquared(target)<4.5) && !((ch === 4 || bullAt?.khunt) && Math.hypot(p.x, p.z) < 10.6);
    $('objArrow').style.visibility = target ? 'visible' : 'hidden';
    if (!target) { $('objDist').textContent = ''; return; }
    W.marker.position.set(target.x, target.y, target.z);
    const pulse = C.reduceMotion ? 0 : Math.sin(now()*4)*.12;
    W.beam.scale.y = S.inside ? .32 : 1;
    W.beam.position.y = 3*W.beam.scale.y;
    const dx = target.x - p.x, dz = target.z - p.z, d = Math.hypot(dx, dz);
    W.beam.material.opacity = (.4+pulse)*(S.inside ? .43 : 1)*THREE.MathUtils.smoothstep(d, 1.2, 6); // it shows the way from afar; up close it swallowed you and the thing you came for (the ring stays)
    W.mring.scale.setScalar(1+pulse);
    const ang = Math.atan2(dx * camR.x + dz * camR.z, dx * camF.x + dz * camF.z);
    $('objArrow').style.transform = `rotate(${ang.toFixed(2)}rad)`;
    const dtxt = (farmTarget?.distance ?? d) > 2.5 ? Math.round(farmTarget?.distance ?? d) + ' m' : ''; if ($('objDist').textContent !== dtxt) $('objDist').textContent = dtxt;
  }

  /* ---------- camera: behind the player outside, a cut-away view indoors ---------- */
  const foeAt = V(); let duel = 0; // the animal you are fighting, and how far the view has gone over to that
  const camLook = V(), camPos = V(), firstClear = V(), nextHead = V(), nextEye = V();
  function camTarget(portrait) {
    if (S.mode === 'decorate') return W.house.camera(camPos,t3,portrait);
    const p = game.p.pos;
    if (S.focus) { camPos.copy(S.focus.pos); if (portrait) camPos.sub(S.focus.look).multiplyScalar(1.35).add(S.focus.look); t3.copy(S.focus.look); return; }
    if (W.outdoors?.camera(camPos,t3)) return;
    if (S.inside) {
      if (W.visits?.active) {
        const origin = W.visits.center, x = portrait ? p.x * .65 : p.x * .12;
        camPos.set(x, origin.y + (portrait ? 5.4 : 4.3), portrait ? 8.8 : 7.7);
        t3.set(x, origin.y + .84, -.52); return;
      }
      const lx = p.x - IN.x, deck=Math.min(W.extension||0,Math.max(0,p.z-IN.z-.9));
      camPos.set(IN.x + lx * (portrait ? 0.8 : 0.45), IN.y + (portrait ? 5.0 : 4.3), IN.z + ROOM.D / 2 + deck + (portrait ? 5.4 : 4.9));
      t3.set(IN.x + lx * (portrait ? 0.9 : 0.6), IN.y + 0.9, IN.z - 0.9 + deck*1.43); return;
    }
    const drumming = S.mode === 'drum';
    // a third-person camera you can swing (yaw), tilt (pitch) and zoom: lower and closer by default than the old high
    // view, so the village is seen from about head height with the horizon in frame
    const dist = (portrait ? 6.8 : 5.9) * (drumming ? 1 : S.camZoom || 1) * (1 - .2 * duel);
    let el = clamp(drumming ? 0.42 : (S.camPitch ?? camPitchDef(portrait) * (1 - .42 * duel)), 0.08, 1.05);
    // Look over the player's head while lining up. A manual camera drag takes priority.
    const court = W.court?.state;
    if (!C.reduceMotion && court && (S.label === 'BOWL' || (court.ball && !court.ball.remote)) &&
        p.distanceToSquared(court.origin) < 1.85 ** 2 && now() - S.lookT > 1.4) el = Math.max(el,.96);
    const back = dist * Math.cos(el), up = 1.25 + dist * Math.sin(el);
    // pull the camera in until nothing stands between it and you: a house (walls and roof), a straw stack, a tree trunk
    // or canopy. Checking only the camera's own spot let it land beyond a house with the whole house in the way.
    // if even close in it is blocked (walking out of a door, the camera trails straight into the house), swing round to
    // the nearest clear side, keeping the side it swung to last time so it does not wobble
    reachB = back; reachU = up;
    if (!clearView(p, S.camYaw)) {
      // A gap between two crowns can close again a stride later. Prefer a
      // side that stays clear through the turn, keeping the nearest valid
      // view if the walker is about to stop against the slope.
      const sw = S.camSide || 1, v = game.p.vel;
      const lead = Math.min(.16, 1 / Math.max(1, v.length()));
      nextHead.copy(p).addScaledVector(v, lead);
      let turn = 0;
      for (const off of [.45 * sw, -.45 * sw, .9 * sw, -.9 * sw, 1.4 * sw, -1.4 * sw, 2 * sw, -2 * sw]) {
        if (!clearView(p, S.camYaw + off)) continue;
        if (!turn) { turn = off; firstClear.copy(camPos); }
        if (v.lengthSq() < 1 || sightClear(nextHead, nextEye.copy(camPos).addScaledVector(v, lead))) {
          turn = off; firstClear.copy(camPos); break;
        }
      }
      if (turn) {
        camPos.copy(firstClear); S.camYaw += turn; S.camSide = Math.sign(turn);
        steer.skew += turn; steer.x = C.input.x; steer.y = C.input.y;
      } else stand(p, S.camYaw, .3);
    }
    t3.set(p.x - Math.sin(S.camYaw) * (drumming ? 3 : 1.2), p.y + 1.25, p.z - Math.cos(S.camYaw) * (drumming ? 3 : 1.2));
    if (duel && !drumming) { const dx = foeAt.x - p.x, dz = foeAt.z - p.z, l = Math.max(1, Math.hypot(dx, dz)), k = duel * Math.min(.42, 2.3 / l) * clamp(.3 - (dx * Math.sin(S.camYaw) + dz * Math.cos(S.camYaw)) / l, 0, 1); t3.x += dx * k; t3.z += dz * k; t3.y -= .2 * duel; }
  }
  let reachB = 5, reachU = 3;
  function stand(p, yw, k, low) { camPos.set(p.x + Math.sin(yw) * reachB * k, low ? p.y + 1.45 + 0.2 * k : p.y + reachU * (0.55 + 0.45 * k) + (k < 0.99 ? 0.6 : 0), p.z + Math.cos(yw) * reachB * k); }
  // From this side, is there a place that sees you? First at the usual height, nearer and nearer; then, for a low crown
  // with every such place up in its leaves, held low at your head's height, looking in under them.
  function clearView(p, yaw) { for (let i = 0; i < 16; i++) { stand(p, yaw, 1 - (i % 8) * 0.1, i > 7); if (sightClear(p, camPos)) return true; } return false; }
  // The stick means 'away from the camera'. When something pushes the view round to another side you go on where you were
  // going, until you move the stick; or else, squeezed in behind a house, you would run in circles with your thumb still.
  const steer = { skew: 0, now: 0, x: 0, y: 0 };
  function sightClear(p, c) { // samples along the line from your head to the camera
    if (W.routes?.villageSight?.(p,c)) return false;
    for (let i = 1; i <= 8; i++) { const t = i / 8; camQ.set(p.x + (c.x - p.x) * t, p.y + 1.4 + (c.y - p.y - 1.4) * t, p.z + (c.z - p.z) * t);
      if (W.routes?.away) { if (W.routes.openSight(camQ)) return false; continue; }
      if (W.outdoors?.blocked(camQ) || W.routes?.openSight?.(camQ)) return false;
      if (camQ.y < 4.9 && inHouse(camQ, 0.35 + (camQ.y > 2.5 ? 0.45 : 0))) return false;
      for (const o of C.props || []) {
        const dx=camQ.x-o.x,dz=camQ.z-o.z,d2=dx*dx+dz*dz;
        if ((d2<(o.r+.3)**2 && camQ.y<(o.top??2.2)) ||
            (o.cr && camQ.y>o.cy && d2<o.cr*o.cr)) return false;
      }
    }
    return true; }
  const camQ = V();
  function inHouse(q, m) { for (const h of C.houses) { const c = Math.cos(h.rot), s = Math.sin(h.rot), dx = q.x - h.x, dz = q.z - h.z; if (Math.abs(dx * c - dz * s) < h.w / 2 + m && Math.abs(dx * s + dz * c) < h.d / 2 + m) return true; } return false; }
  /* --- cinema: short camera shots for the moments your hands are free (an arrow in flight, a fish landing). Black bars,
     a change of lens, slow motion; a tap skips; never while you have to act; off with reduced motion. --- */
  const cine = { shot: null, t0: 0, last: 0 };
  const cineBars = [0, 1].map(i => { const d = document.createElement('div'); d.style.cssText = `position:fixed;left:0;right:0;${i ? 'bottom' : 'top'}:0;height:0;background:#000;z-index:4;pointer-events:none;transition:height .3s ease`; document.body.appendChild(d); return d; });
  function cinema(shot) { if (C.reduceMotion) return false; cine.shot = shot; cine.t0 = now(); cine.last = 0; arch.cine = true; cineBars.forEach(b => b.style.height = '7vh'); $('tapHint').style.visibility = 'hidden'; return true; }
  function cinemaEnd() { const s2 = cine.shot; cine.shot = null; arch.cine = false; cineBars.forEach(b => b.style.height = '0'); $('tapHint').style.visibility = '';
    if (S.focus) snapCam(); // exact final aim even when the player skips
    if (S.mode === 'aim') arch.wait = Math.max(arch.wait, 0.1); /* and aim only once a frame has measured the settled view (the drag scale was still the zoomed one on this frame) */ if (game.slow > 0 && s2 && s2.slowed) game.slow = 0; if (s2 && s2.end) s2.end(); }
  document.addEventListener('pointerdown', () => { if (cine.shot && now() - cine.t0 > 0.2) cinemaEnd(); }, true); // a tap skips
  const baseFov = () => camera.aspect < 1 ? 62 : 50;
  // During the last part of a natural shot, ease all the way back to
  // the fixed aim. A skip still restores it immediately for the next drag.
  const returnPos=V(), returnLook=V();
  function cineCam(portrait) {
    const sh=cine.shot;
    if (!sh) return false;
    const tn=now(), t=tn-cine.t0;
    if (t>=sh.dur) { cinemaEnd(); return false; }
    const dt=Math.min(.2,tn-(cine.last||cine.t0));
    cine.last=tn;
    const r=sh.at(t,camPos,t3)||{};
    const k=follow(t,dt,-Math.log(r.snap??.0005),.09);
    camera.position.lerp(camPos,k);
    camLook.lerp(t3,k);
    lens(camera,baseFov()*(r.zoom??1),follow(t,dt,7,.1));
    if (S.focus) {
      const span=Math.min(.42,sh.dur*.32), u=t-sh.dur+span;
      if (u>0) {
        // Capture once. Repeatedly lerping by the absolute curve value
        // would finish earlier on phones with a higher refresh rate.
        if (!sh.returning) {
          sh.returning=true;
          returnPos.copy(camera.position); returnLook.copy(camLook);
          sh.returnFov=camera.fov;
        }
        camTarget(portrait);
        const a=ease(u/span);
        camera.position.lerpVectors(returnPos,camPos,a);
        camLook.lerpVectors(returnLook,t3,a);
        lens(camera,lerp(sh.returnFov,baseFov(),a));
      }
    }
    camera.lookAt(camLook);
    return true;
  }

  // Frame each exchange once, keeping the side of the conversation
  // stable while the actors nod, gesture or turn. Recompose on rotation.
  const shotPos=V(), shotLook=V(), speakerAt=V();
  function compose(d,portrait) {
    const p=game.p.pos, subject=d.subject, s=d.speaker;
    if (s?.wrap?.visible) s.wrap.getWorldPosition(speakerAt);
    else if (d.host) speakerAt.copy(d.host);
    else if (subject==='ring' || subject==='dance') {
      const dance=subject==='dance';
      const forward=dance ? W.aIn : V(0,0,-1);
      const side=dance ? W.aR : V(-1,0,0);
      shotPos.copy(p).addScaledVector(forward,portrait ? -4.6 : -3.6)
        .addScaledVector(side,d.i?1.1:-.65).setY(d.i?2.95:1.95);
      shotLook.copy(p).addScaledVector(forward,d.i?4:1.8).setY(.85);
      return sightClear(p,shotPos) ? baseFov()*.88 : 0;
    } else if (subject?.art) {
      if (p.distanceTo(subject.stand)>2.6) return 0;
      const normal=V().subVectors(subject.stand,subject.look).normalize();
      shotPos.copy(subject.look).addScaledVector(normal,portrait?4.4:3.65).setY(2.1);
      shotPos.x+=normal.z*1.3; shotPos.z-=normal.x*1.3;
      shotLook.copy(subject.look).setY(.97);
      return sightClear(p,shotPos) ? baseFov()*.84 : 0;
    } else return 0;
    if (p.distanceTo(speakerAt)>4.5) return 0;
    const fov=conversationShot(p,speakerAt,camera.position,camera.aspect,S.inside,
      d.i>0?1:0,shotPos,shotLook);
    if (!S.inside && (!sightClear(p,shotPos) || !sightClear(speakerAt,shotPos))) return 0;
    return fov;
  }
  let framed=null, line=-1, aspect=0, shotFov=0, age=0, returnAge=1;
  function dialogueCam(dt,portrait) {
    const d=S.dlg;
    if (!d || S.dayCard || S.focus || S.mode!=='walk' || C.reduceMotion) {
      framed=null; return false;
    }
    if (d!==framed || line!==d.i || aspect!==camera.aspect) {
      age=0; framed=d; line=d.i; aspect=camera.aspect;
      shotFov=compose(d,portrait);
    }
    if (!shotFov) return false;
    age+=dt; returnAge=0;
    const k=follow(age,dt,5,.26);
    camera.position.lerp(shotPos,k);
    camLook.lerp(shotLook,k);
    camera.lookAt(camLook);
    lens(camera,shotFov*(1-.035*ease(age/3)),k);
    return true;
  }
  function camPitchDef(portrait) { return portrait ? 0.3 : 0.26; }
  function snapCam() { framed=null; returnAge=1; lens(camera,baseFov()); camTarget(camera.aspect < 1); steer.skew = steer.now = 0; camera.position.copy(camPos); camLook.copy(t3); camera.lookAt(camLook);
    // A greeting can project its bubble before the renderer sees the new camera orientation.
    camera.updateMatrixWorld(); C.positionShadows(true); }
  function cam(dt, portrait) {
    const p = game.p, moving = p.vel.lengthSq() > 1;
    // A wild animal is at you: nearer, lower, a longer lens, and the view swings to where you see it past your shoulder,
    // never behind your back. Your own drag comes first, as always.
    const foe = !S.inside && !S.focus && S.mode === 'walk' && W.wild?.watched || null;
    if (foe) foeAt.copy(foe.at);
    duel += ((foe ? 1 : 0) - duel) * (1 - Math.exp(-dt * (foe ? 3.4 : 1.8))); if (duel < .004) duel = 0;
    let face = 0, held = false; // how far to swing, and is a thumb on the stick
    if (foe && now() - S.lookT > 1.4) {
      const from = Math.atan2(p.pos.x - foeAt.x, p.pos.z - foeAt.z), off = Math.atan2(Math.sin(S.camYaw - from), Math.cos(S.camYaw - from)), a = Math.abs(off);
      held = Math.hypot(C.input.x, C.input.y) > .1;
      if (a < .46 || a > .86) face = (off < 0 ? -1 : 1) * .64 - off;
      if (held && Math.abs(face) > 1.25) face = NaN; // running from it: the view stays behind you and the arrow at the edge shows where it is
    }
    if (foe && now() - S.lookT > 1.4 && face === face) {
      if (face && clearView(p.pos, S.camYaw + clamp(face, -.5, .5))) {
        const turn = clamp(face, -1.3, 1.3) * Math.min(.05, dt) * 3; S.camYaw += turn;
        if (held) { steer.skew += turn; steer.x = C.input.x; steer.y = C.input.y; } // you go on the way you were going (see steer)
      }
    } else if (!S.inside && !S.focus && S.mode === 'walk' && moving && now() - S.lookT > 1.4) { // drift back behind the player
      const want = p.yaw + Math.PI; let d = want - S.camYaw; d = Math.atan2(Math.sin(d), Math.cos(d));
      const turn = clamp(d, -1.2, 1.2) * dt * (Math.abs(d) > 2.4 ? 0.9 : 1.5);
      // A narrow trunk may lie between the present view and a clear
      // look-ahead. Only start that return when the next angle is safe too.
      if (Math.abs(turn)>1e-6 && clearView(p.pos, S.camYaw+clamp(d,-.5,.5)) &&
          (!steer.skew || clearView(p.pos,S.camYaw+turn))) {
        S.camYaw+=turn;
        if (steer.skew*turn<0) steer.skew+=Math.sign(turn)*Math.min(Math.abs(turn),Math.abs(steer.skew));
      }
    }
    if (moving && cine.shot && !cine.shot.keep && !S.focus && S.mode==='walk' && S.lock<=0) cinemaEnd();
    if (cineCam(portrait) || dialogueCam(dt,portrait)) return;
    camTarget(portrait);
    // Let a quiet line settle. Steering or aiming takes priority immediately.
    if (moving || S.focus || S.mode!=='walk') returnAge=1;
    returnAge=Math.min(1,returnAge+dt);
    const k=follow(returnAge,dt,S.mode==='aim'?18:6.3,.19);
    camera.position.lerp(camPos,k);
    // A safe destination can still take the lens through a wall as it
    // follows a turn. Pull in promptly, ease back out at the usual rate.
    if (!S.inside && !S.focus && S.mode==='walk' && camera.position.distanceToSquared(camPos)>.16 &&
        !sightClear(p.pos,camera.position)) {
      camera.position.lerp(camPos,.65);
      if (!sightClear(p.pos,camera.position))camera.position.copy(camPos);
      camLook.copy(t3);
    }
    camLook.lerp(t3,k); camera.lookAt(camLook);
    // Moving the lens in a straight line does not interpolate its angle.
    // Especially after a rapid pull-in, compensate for the actual bearing
    // so a held stick cannot steer the player back into the obstruction.
    if (steer.skew || steer.now) {
      const actual=Math.atan2(camera.position.x-p.pos.x,camera.position.z-p.pos.z);
      const offset=actual-S.camYaw;
      steer.now=steer.skew+Math.atan2(Math.sin(offset),Math.cos(offset));
      if (!steer.skew && Math.abs(steer.now)<.01) steer.now=0;
    }
    lens(camera,baseFov()*(1-.13*duel),k);
    if (S.tipsy > 0 && !C.reduceMotion) camera.rotateZ(Math.sin(now() * 2.1) * 0.035 * Math.min(1, S.tipsy / 2));
    if (W.rides && W.rides.kick && !C.reduceMotion) camera.rotateX(W.rides.kick * 0.022); /* a ride bumped into something: the view nods once */
  }
  // drag anywhere that is not a control to look around
  // drag sideways to swing round, up and down to tilt; a second finger pinches to zoom (mouse wheel on laptops)
  const look = { id: null, x: 0, y: 0, id2: null, x2: 0, y2: 0, d0: 0, z0: 1 };
  addEventListener('pointerdown', (e) => {
    if (!S.on || game.mode !== 'story' || S.inside || S.mode !== 'walk') return;
    if (e.target.closest && e.target.closest('#joyzone, button, .overlay, #dlg, #pick, #pads, #talk')) return;
    if (look.id === null) { look.id = e.pointerId; look.x = e.clientX; look.y = e.clientY; }
    else if (look.id2 === null) { look.id2 = e.pointerId; look.x2 = e.clientX; look.y2 = e.clientY; look.d0 = Math.hypot(look.x2 - look.x, look.y2 - look.y) || 1; look.z0 = S.camZoom || 1; }
  });
  addEventListener('pointermove', (e) => {
    if (e.pointerId === look.id2) { look.x2 = e.clientX; look.y2 = e.clientY; }
    else if (e.pointerId === look.id) {
      if (look.id2 === null) { const k = C.sens ? C.sens() : 1; /* look speed, set in the pause menu */ S.camYaw -= (e.clientX - look.x) * 0.0075 * k; S.camPitch = clamp((S.camPitch ?? camPitchDef(camera.aspect < 1)) + (e.clientY - look.y) * 0.005 * k, 0.08, 1.05); }
      look.x = e.clientX; look.y = e.clientY; }
    else return;
    if (look.id2 !== null) S.camZoom = clamp(look.z0 * look.d0 / (Math.hypot(look.x2 - look.x, look.y2 - look.y) || 1), 0.6, 1.5);
    S.lookT = now(); });
  addEventListener('wheel', (e) => { if (!S.on || game.mode !== 'story' || S.inside) return; S.camZoom = clamp((S.camZoom || 1) * (e.deltaY > 0 ? 1.08 : 0.93), 0.6, 1.5); }, { passive: true });
  const lookEnd = (e) => { if (e.pointerId === look.id) { look.id = look.id2; look.x = look.x2; look.y = look.y2; look.id2 = null; } else if (e.pointerId === look.id2) look.id2 = null; };
  addEventListener('pointerup', lookEnd); addEventListener('pointercancel', lookEnd);

  $('actBtn').addEventListener('pointerdown', (e) => { e.preventDefault(); if (S.on && S.label) S.act = true; });
  if ($('jumpBtn')) $('jumpBtn').addEventListener('pointerdown', (e) => { e.preventDefault(); if (S.on) S.jumpAsk = true; });
  function key(e) {
    if(S.mode==='gathering')return;
    const k = e.code;
    if (S.dlg) {
      if (e.repeat) return;
      const choices = $('dlgChoices');
      if (k === 'Digit1' || k === 'Digit2') choices.children[Number(e.key) - 1]?.click();
      else if ((k === 'Enter' || k === 'Space') && choices.contains(e.target)) return;
      else if (k === 'Enter' || k === 'Space' || k === 'KeyE') { e.preventDefault(); nextLine(); }
      return;
    }
    if (pick.on) { if (k === 'ArrowLeft' || k === 'KeyA') stepPick(-1); else if (k === 'ArrowRight' || k === 'KeyD') stepPick(1); else if (k === 'Enter' || k === 'KeyE') $('pickOk').click(); return; }
    if (S.mode === 'aim') { const st = 0.06, mv = { ArrowLeft: [-st, 0], KeyA: [-st, 0], ArrowRight: [st, 0], KeyD: [st, 0], ArrowUp: [0, st], KeyW: [0, st], ArrowDown: [0, -st], KeyS: [0, -st] }[k];
      if (mv) { e.preventDefault(); arch.u = clamp(arch.u + mv[0], -1.8, 1.8); arch.v = clamp(arch.v + mv[1], -1.4, 1.4); return; } }
    if (S.mode === 'aim' || S.mode === 'fish') { if (e.repeat) return; if (k === 'Space' || k === 'Enter' || k === 'KeyE') { e.preventDefault(); S.tap = true; } return; }
    if (S.mode === 'drum' || S.mode === 'echo') { if (e.repeat) return; if (k === 'KeyF' || k === 'KeyD' || k === 'ArrowLeft') strike('T', evTime(e)); else if (k === 'KeyJ' || k === 'KeyK' || k === 'ArrowRight') strike('U', evTime(e)); else if (drum.free && (k === 'Enter' || k === 'KeyE')) drumStop(); return; }
    W.kickabout?.key(e);
    if (k === 'Space') { e.preventDefault(); if (!e.repeat) S.jumpAsk = true; return; } // Space did what E does; since 25 Nov it jumps
    if (k === 'KeyE' || k === 'Enter') { e.preventDefault(); if (!e.repeat) S.act = true; }
  }

  setTimeout(later, 0); // the village is ready when initStory returns: now the three late files may come
  return {
    team:(init,options)=>W.team??=init(C,S,W,{tr,hint,enterHouse,leaveHouse,snapCam,...options}),
    ridePacket: () => W.rides?.packet() || {},
    peerBike: (r,...args) => W.rides?.sync(r,...args),
    dropBike: r => W.rides?.drop(r),
    riderPose: walkPose,
    restorePose: motion.restore,
    ringPose: motion.ring,
    finishPose(dt) {
      motion.frame(dt,fish,dance,dancers,mother,majhi);
      W.team?.pose();
      heldTools();
      if (W.arrowIM && !W.routes.away) archDecor(dt);
    },
    start: () => fade(() => start(false), 220), stop, update, cam, key, afterRing, back, tr,
    farmLabels: () => { W.farm?.labels(); W.outdoors?.labels(save.ch); W.errands?.friends.labels(); W.routes?.labels(); W.games?.labels(); W.visits?.labels(); },
    area: () => S.inside ? 2 : W.routes?.area || 1,
    travel: id => W.routes?.travel(id), canTravel: () => !!W.routes?.canTravel?.(), credit: n => !!W.farm?.credit(n), // social.js: follow a friend to another village; a reward for a thing done together
    roadOffset: () => S.inside ? 0 : W.routes?.offset || 0,
    groundAt: (x, z) => W.routes?.ground?.(x, z) || 0,
    onRoad: () => !!W.routes?.onRoad?.(),
    panelBack: () => { if (dismissDay) { dismissDay(); return true; } if (W.team?.close() || W.visits?.close() || W.games?.back() || W.house?.close()) return true; if (W.errands?.close() || W.stock?.close()) return true; if (!W.farm?.ui.open) return false; W.farm.close(); return true; },
    debugInside: () => S.inside,
    // a friend in the shared village did something: their drum is heard, quieter with distance, and the dancers feel it
    peer: (k, n, r) => { if (!S.on || W.routes?.away) return;
      if (k === 'bowls' || k === 'potup') { W.court.peer(k,n); return; }
      if (S.inside) return;
      if (k === 'dance') { joinDance(true); return; }
      if (k === 'pump') { usePump(n === 1,true); return; }
      if (k === 'drum') { dance.peer = (dance.peer || 0) + 1; dance.peerT = now(); const ctx = C.audio.ctx, v = C.sfx.near(W.drumStand, 30); if (ctx && !C.audio.muted && v > 0) { const t = ctx.currentTime; if (n === 0) C.sfx.dhamsa(t); else C.sfx.madalHi(t); } dance.energy = Math.min(1.5, dance.energy + 0.12); } },
    toMenu: C.toMenu, active: () => S.on, energy: () => dance.energy,
    routine: { S, W, arch, dance, fences, pumpStroke, places: routinePlaces, get dancers() { return dancers; }, get majhi() { return majhi; } }, // routines.js: the village people's everyday routines
    langs: () => LANGS.slice(), lang: () => LANG, tr, langName, cardText: (table, key) => cardWords(table, key, SAT), // the home screen offers the language before PLAY
    setLang: (l) => { if (!LANGS.includes(l) || l === LANG) return; LANG = l; try { localStorage.setItem('khuntau-lang', LANG); } catch (e) {} applyLang(); },
    ringHelp, khuntRound: day => villageRound(day), canPrep, prepare: k => { S.prep = k; }, // daybull.js
    wantsControls: () => S.mode === 'walk' && !S.dlg && !pick.on,
    seenUi, // the journal of things seen, for the pause menu
    photo: (on) => { if (!W.marker) return; if (on) { S.markerWas = W.marker.visible; W.marker.visible = false; } else if (S.markerWas != null) { W.marker.visible = S.markerWas; S.markerWas = null; } }, // no objective beam in a photo
    sight: (p, c) => sightClear(p, c), // photo mode: is the line from you to the camera free of houses, stacks and trees
    // for album.js: which festival days are kept (the day in hand counts once its part is done) and which things are seen
    albumData: () => { const seen = save.seen || {}, d = festDay(), split = (n) => { const s = tr('Day ' + n + ' of Sohrai: ' + FEST[n - 1][0]), i = s.lastIndexOf(': '); return i > 0 ? s.slice(i + 2) : FEST[n - 1][0]; };
      return { lang: LANG, fin: !!F.fin, days: FEST.map((f, i) => ({ n: i + 1, name: split(i + 1), ol: OLD[i], task: tr(f[1]), done: !!F.fin || i + 1 < d || (i + 1 === d && !!F.on), next: i < 4 ? tr('Day ' + (i + 2) + ' (' + FEST[i + 1][0] + ') opens tomorrow') : '' })),
        sights: SIGHTS.map(([id, name, clue]) => ({ id, name: tr(name), clue: tr(clue), seen: !!seen[id] })) }; },
    todayData: () => { const td = today(), d = festDay(); return { gated: GATED, fin: !!F.fin, day: d, wait: festWaiting(), ch: save.ch | 0, arch: !!td.arch, fish: !!td.fish, jale: !!td.jale, drum: !!td.drum }; }, // for today.js: the festival day and the village round as they stand
    remindDay: () => { if (!GATED) return null; const n = festWaiting() ? Math.min(F.day + 1, 5) : festDay(), d0 = Math.floor(Date.now() / 864e5 + 5.5 / 24); return { n, d0, fin: !!F.fin, title: tr('Day ' + n + ' of Sohrai: ' + FEST[n - 1][0]), task: tr(FEST[n - 1][1]) }; }, // for the evening reminder
    tomorrow: () => !GATED ? 0 : F.fin ? (Math.floor(Date.now() / 864e5 + 5.5 / 24) + 1) % 5 + 1 : festWaiting() ? Math.min(F.day + 1, 5) : 0, // which day's rule the khunt has tomorrow (0: today's part is still open)
    dayOl: () => GATED && !F.fin && !festWaiting() ? OLD[festDay() - 1] : '', // the festival day's name in Ol Chiki, for the home screen
    label: () => GATED && !F.fin ? (festWaiting() ? `Into the village · Day ${F.day + 1} opens tomorrow` : `Into the village · Sohrai Day ${festDay()} of 5: ${FEST[festDay() - 1][0]}`) : save.done ? `Into the village · ${doneToday()}/4 done today` : save.ch > 0 ? `Into the village · Sohrai Day ${save.ch}/5` : 'Into the village · Sohrai Day',
    debug: { pump:C.pump, nextLine, tr, need, oilHorns, fences, collide, SHEAF, enterHouse, leaveHouse, dayCard, SIGHTS, sightAt, seenUi, ringHelp, villageRound, rebuke, scolded, fest: F, festDay, festWaiting, festCheck, FEST, GATED, calib: () => calib, S, save, dance, drum, W, arch, fish, echo, today, strike, setChapter, persist, placeAnimal, snapCam, say, get T() { return T; } },
  };
}
