// Today: one calm list of what there is to do and what waits for you, built from what the game already has (the
// festival day, the village round, the ring's three missions, the orders at the hens, crops and eggs, the album, the
// ring stamps, the wardrobe), and what you have not tried yet. Nothing new to earn: it shows what exists.
// Three lines of it stand on the home screen where the missions stood (same rows, nothing moves); a tap opens the
// whole list. The pause menu's 'Things to do' gets the same progress and one suggestion ('Next').
// Also here: the two achievement cards (the ring stamps of an animal, the album as it stands), drawn on a canvas from
// paintings the game already carries, and the invitation link. Every link sent carries a `src` that is counted.
// Rules kept: nothing is ever lost by staying away, no countdowns, no reward for inviting.
// Loaded after the game boots; builds its own DOM and styles (like album.js). Nothing is drawn in the 3D scene.
export function initToday(C) {
  const doc = document, $ = C.$, FINDS = 'art/finds.webp';
  const el = (tag, cls, text) => { const e = doc.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };
  const STR = {
    en: { today: 'Today', welcome: 'Welcome back!', close: 'Close', days: n => n === 1 ? '1 day played' : `${n} days played`, days0: 'Johar!',
      fest: (n, name) => `Day ${n} of Sohrai: ${name}`, festKept: (n, name) => `Day ${n} kept: ${name}`, festNext: (n, name) => `Day ${n} (${name}) opens tomorrow`, festFin: 'Sohrai complete: all five days kept',
      festHome: (n, name, task) => `Day ${n}: ${name} · ${task}`, festWait: (n, m) => `Day ${n} kept · Day ${m} opens tomorrow`, story: (n) => `The story of the day: ${n} of 5`, hDay: (n, name) => `Day ${n}: ${name}`, hNext: m => `Day ${m}: tomorrow`, hFin: 'All five days kept', hStory: n => `Story: ${n} of 5`, hRound: n => `To do today: ${n}`, hDone: 'All done today',
      round: 'The village round', roundNext: what => `Village round: ${what}`, roundDone: 'Village round: all four done', each: '+15 XP',
      arch: 'Archery at the banana trunk', fish: 'Catch fish at the pond', jale: 'Sarpa enej on the village road', drum: 'Beat the tamak at the akhra',
      ring: 'At the khunt', missDone: 'Ring missions: all three done', all3: 'All three: +30 XP more',
      stamps: (who, n) => `${who}: ${n} of 3 stamps`, stampNext: what => `Next stamp: ${what}`, book: n => `Ring stamps: ${n} of 15`,
      wait: 'Waiting for you', crops: n => n === 1 ? '1 crop is ready to harvest' : `${n} crops are ready to harvest`, eggs: n => n === 1 ? '1 egg waits in the nest' : `${n} eggs wait in the nest`,
      orders: 'Orders at the hens', ordersDone: 'Orders at the hens: all three filled', coins: 'coins',
      keep: 'What you have kept', album: (a, b) => `Album: ${a} of ${b}`, clue: c => `Still to find: ${c}`, level: (l, name) => `Level ${l} · ${name}`,
      ward: w => `Wardrobe: a new piece at ${w}`, wLvl: n => `level ${n}`, wBest: n => `a best score of ${n}`, wDays: n => n === 1 ? '1 festival day kept' : `${n} festival days kept`, wFinds: n => `${n} things found`,
      nott: 'Not tried yet', nottHome: w => `Not tried yet: ${w}`, allSeen: 'You have tried everything here. Johar!',
      next: w => `Next: ${w}`, done: 'Done today', never: 'Not tried yet', todayBtn: 'Today\'s list',
      invite: 'Invite a friend on WhatsApp', copy: 'Copy the link', copied: 'Link copied', inviteNote: 'They open the link and play at once. Nothing to install.',
      invText: link => `Johar! Play Sohrai with me: a free game about the Santal harvest festival. In your first minute you wake in a village house, drink the handi and walk out to the khunt, where the bull is waiting. It opens in the browser, nothing to install: ${link}`,
      invLine: who => `${who || 'A friend'} invites you: the village, then the bull`,
      share: 'Share', shareStamps: 'Share', shareAlbum: 'Share my album', saved: 'Card saved. Attach it to your WhatsApp message.',
      ringTitle: 'All three stamps', ringLine: (who, animal) => who ? `${who} earned all three with the ${animal}` : `I earned all three with the ${animal}`, ringBest: n => `Best round: ${n} points`,
      ringText: (animal, best, link) => `I earned all three ring stamps with the ${animal} in Sohrai, the Santal harvest festival game. My best round: ${best}. Can you? ${link}`,
      albTitle: 'My album', albLine: (who, a, b) => who ? `${who}: ${a} of ${b} kept and seen` : `${a} of ${b} kept and seen`, albKhunt: n => `Ring stamps: ${n} of 15`,
      albText: (a, b, link) => `My Sohrai album: ${a} of ${b}. Five festival days to keep and ten things to find in a Santal village. Come and see: ${link}`, free: 'Play free:',
      tried: { ring: 'a round at the khunt', drum: 'the tamak and tumdak at the akhra', arch: 'archery at the banana trunk', fish: 'fishing at the pond', cut: 'cutting paddy with the sickle', hens: 'your hens and their eggs', farm: 'your own field',
        photo: 'photo mode (pause menu)', look: 'the wardrobe', house: 'decorating your house', ride: 'a ride on the bicycle', river: 'the walk to the River village', hill: 'the walk to the Hill village', talk: 'the village talk', friends: 'a round with friends' } },
    hi: { today: 'आज', welcome: 'फिर से स्वागत है!', close: 'बंद करो', days: n => `${n} दिन खेले`, days0: 'जोहार!',
      fest: (n, name) => `सोहराय का दिन ${n}: ${name}`, festKept: (n, name) => `दिन ${n} मनाया: ${name}`, festNext: (n, name) => `दिन ${n} (${name}) कल खुलेगा`, festFin: 'सोहराय पूरा: पाँचों दिन मनाए',
      festHome: (n, name, task) => `दिन ${n}: ${name} · ${task}`, festWait: (n, m) => `दिन ${n} मनाया · दिन ${m} कल खुलेगा`, story: (n) => `आज की कहानी: 5 में से ${n}`, hDay: (n, name) => `दिन ${n}: ${name}`, hNext: m => `दिन ${m}: कल`, hFin: 'पाँचों दिन मनाए', hStory: n => `कहानी: ${n}/5`, hRound: n => `आज बाकी: ${n}`, hDone: 'आज का सब पूरा',
      round: 'गाँव का फेरा', roundNext: what => `गाँव का फेरा: ${what}`, roundDone: 'गाँव का फेरा: चारों पूरे', each: '+15 XP',
      arch: 'केले के तने पर तीरंदाज़ी', fish: 'तालाब में मछली पकड़ो', jale: 'गाँव की सड़क पर सरपा एनेज', drum: 'अखड़ा में तामाक बजाओ',
      ring: 'खूँटे पर', missDone: 'खूँटे के काम: तीनों पूरे', all3: 'तीनों पूरे: +30 XP और',
      stamps: (who, n) => `${who}: 3 में से ${n} मोहर`, stampNext: what => `अगली मोहर: ${what}`, book: n => `खूँटे की मोहरें: 15 में से ${n}`,
      wait: 'तुम्हारा इंतज़ार', crops: n => `${n} फ़सल कटने को तैयार`, eggs: n => `घोंसले में ${n} अंडे रखे हैं`,
      orders: 'मुर्गियों के पास माँगें', ordersDone: 'मुर्गियों के पास माँगें: तीनों पूरी', coins: 'सिक्के',
      keep: 'जो तुमने सँजोया', album: (a, b) => `एल्बम: ${b} में से ${a}`, clue: c => `अभी ढूँढना है: ${c}`, level: (l) => `स्तर ${l}`,
      ward: w => `पहनावा: नई चीज़ ${w} पर`, wLvl: n => `स्तर ${n}`, wBest: n => `${n} के सबसे अच्छे स्कोर`, wDays: n => `${n} पर्व-दिन मनाने`, wFinds: n => `${n} चीज़ें ढूँढने`,
      nott: 'अभी तक नहीं आज़माया', nottHome: w => `अभी नहीं आज़माया: ${w}`, allSeen: 'तुमने यहाँ सब आज़मा लिया। जोहार!',
      next: w => `अगला: ${w}`, done: 'आज हो गया', never: 'अभी नहीं आज़माया', todayBtn: 'आज की सूची',
      invite: 'WhatsApp पर दोस्त को बुलाओ', copy: 'लिंक कॉपी करो', copied: 'लिंक कॉपी हो गया', inviteNote: 'वे लिंक खोलकर तुरंत खेलते हैं। कुछ इंस्टॉल नहीं करना।',
      invText: link => `जोहार! मेरे साथ सोहराय खेलो: संताल फसल पर्व का मुफ़्त खेल। पहले मिनट में तुम गाँव के घर में जागते हो, हँड़िया पीते हो और खूँटे तक जाते हो, जहाँ बैल इंतज़ार कर रहा है। ब्राउज़र में खुलता है, कुछ इंस्टॉल नहीं करना: ${link}`,
      invLine: who => `${who || 'एक दोस्त'} ने बुलाया है: पहले गाँव, फिर बैल`,
      share: 'शेयर करो', shareStamps: 'शेयर करो', shareAlbum: 'मेरा एल्बम शेयर करो', saved: 'कार्ड सेव हो गया। इसे अपने WhatsApp संदेश में जोड़ो।',
      ringTitle: 'तीनों मोहरें', ringLine: (who, animal) => who ? `${who} ने ${animal} के साथ तीनों पाईं` : `मैंने ${animal} के साथ तीनों पाईं`, ringBest: n => `सबसे अच्छा दौर: ${n} अंक`,
      ringText: (animal, best, link) => `मैंने सोहराय में ${animal} के साथ खूँटे की तीनों मोहरें पाईं। मेरा सबसे अच्छा दौर: ${best}। तुम कर सकते हो? ${link}`,
      albTitle: 'मेरा एल्बम', albLine: (who, a, b) => who ? `${who}: ${b} में से ${a} सँजोए और देखे` : `${b} में से ${a} सँजोए और देखे`, albKhunt: n => `खूँटे की मोहरें: 15 में से ${n}`,
      albText: (a, b, link) => `मेरा सोहराय एल्बम: ${b} में से ${a}। संताल गाँव में पर्व के पाँच दिन और ढूँढने को दस चीज़ें। आओ, देखो: ${link}`, free: 'मुफ़्त खेलो:',
      tried: { ring: 'खूँटे पर एक दौर', drum: 'अखड़ा में तामाक और तुमदाक', arch: 'केले के तने पर तीरंदाज़ी', fish: 'तालाब में मछली पकड़ना', cut: 'हँसिया से धान काटना', hens: 'तुम्हारी मुर्गियाँ और उनके अंडे', farm: 'तुम्हारा अपना खेत',
        photo: 'फ़ोटो मोड (रुकने का मेन्यू)', look: 'पहनावा', house: 'अपना घर सजाना', ride: 'साइकिल की सवारी', river: 'नदी के गाँव तक पैदल', hill: 'पहाड़ी गाँव तक पैदल', talk: 'गाँव की बातचीत', friends: 'दोस्तों के साथ एक दौर' } },
  };
  const lang = () => {
    const story = C.story();
    if (story?.lang) return story.lang();
    try { return localStorage.getItem('khuntau-lang') === 'hi' ? 'hi' : 'en'; } catch { return 'en'; }
  };
  const t = k => lang() === 'sat' ? C.story().cardText(STR.en, k) : STR[lang()][k];
  const who = () => { let n = ''; try { n = (localStorage.getItem('khuntau-name') || '').trim(); } catch (e) {} return n.slice(0, 14); };
  // the ring's daily missions were English only: their Hindi is here (# = the number)
  const MISS_HI = { 'Snatch # pithas': '# पीठा झपटो', 'Dodge # charges': '# टक्करों से बचो', 'Play # runs': '# दौर खेलो', 'Score # in one run': 'एक दौर में # अंक लाओ', 'Reach a ×# combo': '×# कॉम्बो तक पहुँचो',
    'Drink a handi': 'एक हँड़िया पियो', 'Drink # handi': '# हँड़िया पियो', 'Play a round with friends': 'दोस्तों के साथ एक दौर खेलो' };
  const tr = s => { const o = C.tr ? C.tr(s) : s; if (o !== s || lang() !== 'hi') return o; const n = (String(s).match(/\d+/) || [''])[0], h = MISS_HI[n ? String(s).replace(n, '#') : s] || MISS_HI[s]; return h ? h.replace('#', n) : s; };

  /* ---------- what has been tried: remembered on the phone from the game's own step names (khuntau-tried) ---------- */
  // [key, the steps that count as having tried it, where the pause menu's directory shows the way]
  const TRY = [['ring', /^round_end$/, 'farmGo3'], ['arch', /^daily\.arch$/, 'farmGo5'], ['fish', /^daily\.fish$/, 'farmGo6'], ['drum', /^(drum\.win|daily\.drum)$/, 'farmGo4'], ['hens', /^stock\.(hello|collect)$/, 'farmGo7'],
    ['farm', /^farm\.(plant|harvest)$/, 'farmGo0'], ['cut', /^cut\.paddy$/, ''], ['photo', /^photo\.shot$/, ''], ['look', /^look\.set$/, ''], ['house', /^house\.set$/, 'farmGo2'], ['ride', /^ride\./, ''],
    ['river', /^go\.river$/, 'travel3'], ['hill', /^go\.hill$/, 'travel4'], ['talk', /^talk\.(say|quick)$/, ''], ['friends', /^(room\.(create|join)|online\.play)$/, '']];
  let tried = {}; try { tried = JSON.parse(localStorage.getItem('khuntau-tried') || '{}') || {}; } catch (e) {}
  const saveTried = () => { try { localStorage.setItem('khuntau-tried', JSON.stringify(tried)); } catch (e) {} };
  { // a player from before this list: what the saves already prove
    const m = C.meta, st = (() => { try { return JSON.parse(localStorage.getItem('khuntau-story') || '{}') || {}; } catch (e) { return {}; } })(); let ch = false;
    const mark = (k, on) => { if (on && !tried[k]) { tried[k] = 1; ch = true; } };
    mark('ring', C.best() > 0); mark('drum', st.ch >= 4); mark('hens', m.live && m.live.hens > 0); mark('farm', m.farm && Array.isArray(m.farm.plots) && m.farm.plots.some(Boolean)); mark('look', !!m.look); mark('house', !!m.house);
    if (ch) saveTried(); }
  function saw(k) { let ch = false; for (const [key, re] of TRY) if (!tried[key] && re.test(k)) { tried[key] = 1; ch = true; } if (ch) saveTried(); if (/^(daily\.|fest\.|round_end|stock\.(order|collect)|farm\.harvest|found)/.test(k)) later(); }
  let laterT = 0; const later = () => { clearTimeout(laterT); laterT = setTimeout(home, 400); };

  /* ---------- the farm and the hens: read with their own rules (the modules the village already loaded) ---------- */
  let econ = null;
  C.afterVillage.then(() => Promise.all([import('./farm.js'), import('./livestock.js')])).then(([f, l]) => { econ = { f, l }; home(); }).catch(() => {});
  function waiting() { const out = { crops: 0, eggs: 0, orders: -1, hens: 0 }; if (!econ) return out;
    try { const now = Date.now(), f = econ.f.readFarm(C.meta.farm, now), y = econ.l.readLive(C.meta.live, now);
      out.crops = f.plots.filter(p => p && p.end <= now).length; out.hens = y.hens;
      if (y.hens) { econ.l.advance(y, now); econ.l.today(y, now); out.eggs = y.nest; out.orders = y.ord.done.filter(Boolean).length; } } catch (e) {}
    return out; }

  /* ---------- the wardrobe's next piece. Keep in step with NEED in wardrobe.js (and SHIRTS for the levels) ---------- */
  const WARD = { lvl: [2, 3, 4], best: [5, 6, 8, 10, 16], days: [1, 2, 3, 5], finds: [2, 3, 4, 5, 6] };
  function wardNext(have) { let pick = null; const lv = [...new Set([...WARD.lvl, ...C.SHIRTS.map(s => s[0])])].sort((a, b) => a - b);
    for (const [k, list, f] of [['finds', WARD.finds, 'wFinds'], ['days', WARD.days, 'wDays'], ['best', WARD.best, 'wBest'], ['lvl', lv, 'wLvl']]) { const n = list.find(v => v > have[k]); if (n == null) continue; const gap = n - have[k]; if (!pick || gap < pick.gap) pick = { gap, text: t(f)(n) }; }
    return pick && pick.text; }

  /* ---------- the list ---------- */
  function state() {
    const s = C.story(), d = s && s.todayData ? s.todayData() : null, a = s && s.albumData ? s.albumData() : { days: [], sights: [], fin: false };
    const kept = a.days.filter(q => q.done).length, seen = a.sights.filter(q => q.seen).length, have = kept + (a.fin ? 1 : 0) + seen, all = a.days.length + 1 + a.sights.length;
    const ring = C.ring(), bits = r => [1, 2, 4].filter(b => r.bits & b).length, stamps = ring.reduce((n, r) => n + bits(r), 0), cur = ring.find(r => r.cur) || ring[0];
    const lvl = C.levelOf(C.meta.xp || 0);
    return { d, a, kept, seen, have, all, ring, bits, stamps, cur, lvl, miss: C.missions(), w: waiting(), clue: (a.sights.find(q => !q.seen) || {}).clue || '',
      ward: wardNext({ lvl, best: C.best() | 0, days: Math.min(5, kept), finds: seen }), nott: TRY.filter(([k]) => !tried[k]).map(([k, , way]) => ({ k, way, text: t('tried')[k] })) };
  }
  const ROUND = [['arch', 1, 'farmGo5'], ['fish', 1, 'farmGo6'], ['jale', 5, ''], ['drum', 3, 'farmGo4']]; // [key, the chapter it opens at, where the directory shows the way]
  const festWay = d => d === 3 ? 'farmGo4' : d === 5 ? 'farmGo6' : '';
  // rows: { t: text, r: what stands at the right (progress or the honest reward), done, sub, way: a directory button's id }
  function sections(S = state()) {
    const { d, a } = S, out = [], todayRows = [];
    const bull = C.bull && C.bull(); if (bull) todayRows.push({ t: bull.long, sub: bull.sub, r: bull.r, done: bull.done, way: 'farmGo3', k: 'bull' });
    if (d && d.gated) {
      if (d.fin) todayRows.push({ t: t('festFin'), r: '✓', done: true });
      else { const q = a.days[d.day - 1] || { name: '', task: '' };
        if (d.wait) todayRows.push({ t: t('festKept')(d.day, q.name), sub: d.day < 5 ? t('festNext')(d.day + 1, (a.days[d.day] || {}).name) : '', r: '✓', done: true });
        else todayRows.push({ t: t('fest')(d.day, q.name), sub: q.task, r: '+20 XP', way: festWay(d.day), k: 'fest' }); } }
    if (d) for (const [k, ch, way] of ROUND) if (d.ch >= ch) todayRows.push({ t: t(k), r: d[k] ? '✓' : t('each'), done: !!d[k], way, k });
    for (const m of S.miss) todayRows.push({ t: tr(m.label), r: m.done ? '✓' : `${Math.min(m.have, m.n)}/${m.n} · +20 XP`, done: m.done, way: 'farmGo3', k: 'miss' });
    if (S.w.orders >= 0) todayRows.push({ t: t('orders'), r: S.w.orders >= 3 ? '✓' : `${S.w.orders}/3 · ${t('coins')}`, done: S.w.orders >= 3, way: 'farmGo7', k: 'orders' });
    out.push({ h: t('today'), rows: todayRows });
    const wait = []; if (S.w.crops) wait.push({ t: t('crops')(S.w.crops), way: 'farmGo0', k: 'crops' }); if (S.w.eggs) wait.push({ t: t('eggs')(S.w.eggs), way: 'farmGo7', k: 'eggs' });
    if (wait.length) out.push({ h: t('wait'), rows: wait });
    const keep = [{ t: t('album')(S.have, S.all), sub: S.clue ? t('clue')(S.clue) : '', r: S.have >= S.all ? '✓' : '', done: S.have >= S.all, k: 'album' },
      { t: t('stamps')(tr(S.cur.name), S.bits(S.cur)), sub: S.bits(S.cur) < 3 ? t('stampNext')(tr(C.marks[[1, 2, 4].findIndex(b => !(S.cur.bits & b))][1])) : t('book')(S.stamps), r: S.bits(S.cur) >= 3 ? '✓' : '', done: S.bits(S.cur) >= 3, way: 'farmGo3', k: 'stamps' }];
    if (S.ward) keep.push({ t: t('ward')(S.ward), k: 'ward' });
    keep.push({ t: t('level')(S.lvl, C.levelName(S.lvl)), r: C.days() > 0 ? t('days')(C.days()) : '', k: 'lvl' });
    out.push({ h: t('keep'), rows: keep });
    const listed = new Set(todayRows.concat(wait).filter(r => r.way && !r.done).map(r => r.way)), nott = S.nott.filter(q => !listed.has(q.way)); // a thing already on today's list above is not repeated here
    if (!S.nott.length) out.push({ h: t('nott'), rows: [{ t: t('allSeen'), done: true }] });
    else if (nott.length) out.push({ h: t('nott'), rows: nott.slice(0, 4).map(q => ({ t: q.text.charAt(0).toUpperCase() + q.text.slice(1), way: q.way, k: 'try' })) });
    return out;
  }
  // A single greeting once the player is free to move. Prefer changes since the last visit.
  function welcome() {
    const S = state(), w = S.w, d = S.d;
    const task = w.crops ? t('crops')(w.crops) : w.eggs ? t('eggs')(w.eggs)
      : d?.gated && !d.wait && !d.fin ? S.a.days[d.day - 1]?.task
      : next(S, true)?.t || (S.clue && t('clue')(S.clue)) || t('roundDone');
    return t('welcome') + ' ' + task;
  }
  // h: the short way to say it, for the home tile (room for about 18 letters); the whole line is in the list it opens
  // the three lines of the home screen: the day, what waits or the next ring mission, something not tried or still to find
  function lines(S = state()) {
    const { d, a } = S, L = [], bull = C.bull && C.bull(); if (bull && !bull.done) L.push({ t: bull.t, r: bull.r }); // today's bull first: the one thing that is different every day
    if (d && d.gated && !d.fin) { const q = a.days[d.day - 1] || { name: '', task: '' }; L.push(d.wait ? { t: d.day < 5 ? t('festWait')(d.day, d.day + 1) : t('festFin'), h: d.day < 5 ? t('hNext')(d.day + 1) : t('hFin'), r: '✓', done: true } : { t: t('festHome')(d.day, q.name, q.task), h: t('hDay')(d.day, q.name), r: '+20 XP' }); }
    else if (d && d.ch >= 5) { const open = ROUND.filter(([k, ch]) => d.ch >= ch && !d[k]), n = ROUND.length - open.length; L.push(open.length ? { t: t('roundNext')(t(open[0][0])), h: t('hRound')(open.length), r: `${n}/4` } : { t: t('roundDone'), h: t('hDone'), r: '✓', done: true }); }
    else if (d) L.push({ t: t('story')(d.ch), h: t('hStory')(d.ch), r: '' });
    if (S.w.crops) L.push({ t: t('crops')(S.w.crops), r: '' }); else if (S.w.eggs) L.push({ t: t('eggs')(S.w.eggs), r: '' });
    else if (S.w.orders >= 0 && S.w.orders < 3 && S.miss.every(m => m.done)) L.push({ t: t('orders'), r: `${S.w.orders}/3` });
    else { const m = S.miss.find(q => !q.done); L.push(m ? { t: tr(m.label), r: `${Math.min(m.have, m.n)}/${m.n}` } : { t: t('missDone'), r: '✓', done: true }); }
    if (S.nott.length && (d ? d.ch > 0 : true)) L.push({ t: t('nottHome')(S.nott[0].text), r: '' });
    else if (S.clue) L.push({ t: t('clue')(S.clue), r: `${S.have}/${S.all}` });
    else L.push({ t: t('stamps')(tr(S.cur.name), S.bits(S.cur)), r: '' });
    while (L.length < 3) L.push({ t: t('album')(S.have, S.all), r: '' });
    return L.slice(0, 3);
  }
  // one suggestion: the first thing of today that is open, then what waits, then something not tried
  function next(S = state(), wayOnly = false) { const secs = sections(S), ok = r => !r.done && (!wayOnly || (r.way && !$(r.way)?.classList.contains('later'))); // 'later': not yet on a new player's list (dirFew in index.html)
    const order = [...secs[0].rows.filter(r => r.k === 'fest'), ...(secs.find(s => s.h === t('wait')) || { rows: [] }).rows, ...secs[0].rows.filter(r => r.k !== 'fest' && r.k !== 'miss'), ...secs[0].rows.filter(r => r.k === 'miss'), ...secs[secs.length - 1].rows, ...secs[secs.length - 2].rows];
    return order.find(ok) || null; }

  /* ---------- the home screen: three lines in the missions' rows, and the days played ---------- */
  function home() { const ul = $('missions'); if (!ul || !C.story()) return false; let L; try { L = lines(); } catch (e) { console.error(e); return false; }
    ul.textContent = ''; ul.classList.add('td-home'); ul.setAttribute('role', 'button'); ul.tabIndex = 0; ul.setAttribute('aria-label', t('todayBtn'));
    for (const q of L) { const li = el('li', q.done ? 'done' : ''); li.append(el('span', '', q.h || q.t), el('span', '', q.r)); if (q.h) li.title = q.t; ul.appendChild(li); }
    const sl = $('streakLine'); if (sl) sl.textContent = C.days() > 0 ? t('days')(C.days()) : t('days0');
    return true; }

  /* ---------- styles and DOM ---------- */
  const css = el('style'); css.textContent = `
#missions.td-home { cursor: pointer; border-radius: 8px; } #missions.td-home:focus-visible { outline: 2px solid var(--saffron); outline-offset: 2px; }
#tdSheet, #tdCard { position: fixed; inset: 0; z-index: 22; background: rgba(255, 248, 228, .96); overflow-y: auto; touch-action: pan-y; -webkit-overflow-scrolling: touch; overscroll-behavior: contain; box-sizing: border-box;
  padding: calc(12px + env(safe-area-inset-top, 0px)) max(14px, env(safe-area-inset-right, 0px)) calc(20px + env(safe-area-inset-bottom, 0px)) max(14px, env(safe-area-inset-left, 0px)); }
#tdSheet[hidden], #tdCard[hidden] { display: none; }
.td-in { width: min(560px, 100%); margin: 0 auto; display: grid; gap: 10px; }
.td-top { display: flex; align-items: center; gap: 10px; }
.td-top h2 { margin: 0 auto 0 0; font: 400 clamp(26px, 7vw, 34px) var(--font-display); color: var(--title); text-shadow: 0 1px 0 #fff; }
.td-x { all: unset; cursor: pointer; width: 42px; height: 42px; display: grid; place-items: center; border-radius: 12px; background: rgba(214, 104, 24, .13); font-size: 22px; font-weight: 800; }
.td-x:focus-visible { outline: 3px solid var(--saffron); outline-offset: 2px; }
.td-in h3 { margin: 6px 0 0; font: 800 13px/18px var(--font-ui); letter-spacing: .08em; text-transform: uppercase; color: #a63608; text-align: left; }
.td-row { display: flex; align-items: baseline; gap: 10px; padding: 7px 10px; border-radius: 12px; background: rgba(214, 104, 24, .08); border: 1px solid rgba(190, 92, 24, .2); text-align: left; font: 800 14px/19px var(--font-ui); color: var(--text); }
.td-row > span { min-width: 0; flex: 1; overflow-wrap: anywhere; } .td-row small { display: block; font: 600 12px/16px var(--font-ui); opacity: .72; }
.td-row > b { flex: none; font: 800 13px/19px var(--font-ui); color: #a63608; white-space: nowrap; }
button.td-row { cursor: pointer; min-height: 44px; align-items: center; border-color: rgba(255,179,71,.55); }
button.td-row::after { content: '→'; color: var(--title); }
button.td-row:focus-visible { outline: 2px solid var(--saffron); outline-offset: 2px; }
.td-row.done { opacity: .62; } .td-row.done > b { color: #4a1f0c; }
.td-foot { display: grid; gap: 8px; justify-items: center; margin-top: 8px; } .td-foot .fine { margin: 0; }
@media (orientation: landscape) and (max-height: 520px) { .td-in { width: min(780px, 100%); gap: 8px; } .td-col { grid-template-columns: 1fr 1fr; } .td-foot { display: flex; flex-wrap: wrap; justify-content: center; align-items: center; gap: 4px 14px; margin-top: 0; } }
@media (orientation: landscape) and (max-height: 372px) { .td-foot .fine:not(:empty) { display: none; } .td-in { gap: 6px; } .td-col { gap: 5px; } .td-row { padding: 4px 9px; font-size: 13px; line-height: 17px; } .td-row small { white-space: nowrap; overflow: hidden; text-overflow: ellipsis; } button.td-row { min-height: 36px; } }
.td-col { display: grid; gap: 8px; align-content: start; } .td-col[hidden] { display: none; }
#tdCard { z-index: 23; display: grid; place-items: center; align-content: center; gap: 10px; text-align: center; }
#tdCard img { width: min(86vw, calc(62vh * .8), 420px); aspect-ratio: .8; border-radius: 14px; border: 2px solid #eaa2a6; background: #ffe7b8; box-shadow: 0 10px 40px rgba(150, 72, 12, .3); display: block; object-fit: cover; }
#tdCard .td-btns { display: grid; gap: 4px; justify-items: center; } #tdCard .fine { margin: 0; min-height: 1em; max-width: min(92vw, 460px); }
@media (orientation: landscape) and (max-height: 520px) { #tdCard { grid-template-columns: auto minmax(180px, 300px); column-gap: 18px; } #tdCard img { grid-row: 1 / span 3; width: auto; height: min(86vh, 380px); } }
#dirBox button.td-next { border-color: var(--saffron); } #dirBox button[data-p]::before { content: attr(data-p); float: right; margin-left: 8px; font: 800 11px/18px var(--font-ui); color: #a63608; }
#dirBox button[data-p="✓"]::before { color: #4a1f0c; }
#dirTop { grid-column: 1 / -1; display: flex; flex-wrap: wrap; gap: 6px; } #dirTop .btn { margin: 0; min-width: 0; max-width: 100%; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; font-size: 14px; line-height: 20px; padding: 8px 14px; } #dirTop .btn[hidden] { display: none; }
#markShare { all: unset; cursor: pointer; font: 800 13px/1.2 var(--font-ui); color: var(--ink, #2a140a); background: var(--saffron); border-radius: 999px; padding: 5px 12px; } #markShare[hidden] { display: none; } #markShare:focus-visible { outline: 2px solid var(--paste); outline-offset: 2px; }
`; doc.head.appendChild(css);

  const sheet = el('div'); sheet.id = 'tdSheet'; sheet.hidden = true; sheet.setAttribute('role', 'dialog'); sheet.setAttribute('aria-modal', 'true');
  const sIn = el('div', 'td-in'), sTop = el('div', 'td-top'), sH = el('h2'), sX = el('button', 'td-x', '✕'), foot = el('div', 'td-foot');
  const bInv = el('button', 'btn small'), bCopy = el('button', 'linkbtn'), fNote = el('p', 'fine'), bClose = el('button', 'linkbtn'); sX.type = bInv.type = bCopy.type = bClose.type = 'button'; bInv.id = 'tdInvite'; bCopy.id = 'tdCopy';
  sTop.append(sH, sX); foot.append(bInv, bCopy, fNote, bClose); const tabs = el('div', 'ptabs'), body = el('div', 'td-body'); let tab = 0; // one part at a time, in two columns on a phone held sideways: the list was a long page to scroll
  const setTab = i => { tab = i; [...tabs.children].forEach((b, k) => b.classList.toggle('on', k === i)); [...body.children].forEach((p, k) => { p.hidden = k !== i; }); };
  sIn.append(sTop, tabs, body, foot); sheet.appendChild(sIn); doc.body.appendChild(sheet);
  const card = el('div'); card.id = 'tdCard'; card.hidden = true; card.setAttribute('role', 'dialog'); card.setAttribute('aria-modal', 'true');
  const cImg = el('img'), cBtns = el('div', 'td-btns'), cShare = el('button', 'btn'), cClose = el('button', 'linkbtn'), cNote = el('p', 'fine'); cImg.alt = ''; cShare.type = cClose.type = 'button'; cShare.id = 'tdShare';
  cBtns.append(cShare, cClose); card.append(cImg, cBtns, cNote); doc.body.appendChild(card);
  const A = { open: false, card: null, urls: {} };

  function paint() { const secs = sections(); sH.textContent = t('today'); sX.setAttribute('aria-label', t('close')); bClose.textContent = t('close'); bInv.textContent = t('invite'); bCopy.textContent = t('copy'); fNote.textContent = t('inviteNote');
    body.textContent = ''; tabs.textContent = '';
    const shared = A.dir && C.objectives();
    (shared ? [shared, ...secs] : secs).forEach((s, i) => { const p = el('div', 'td-col'), b = el('button', '', s.h); b.type = 'button'; b.addEventListener('click', () => setTab(i)); tabs.append(b); paintRows(s, p); body.append(p); });
    setTab(tab < tabs.children.length ? tab : 0);
  }
  function targetFor(way) {
    const b = way && $(way);
    return b && !b.disabled && !b.hidden && !b.parentElement.hidden ? b : null;
  }
  function go(way) {
    const b = targetFor(way);
    if (!b || $('dirBox').hidden || $('pauseScreen').hidden) return;
    close(); C.track('dir.next');
    if (b.classList.contains('on')) C.closePause(); // resume an active marker without toggling it off
    else b.click();
  }
  function paintRows(section, col) {
    for (const r of section.rows) {
      const active = A.dir && !r.done && targetFor(r.way);
      const row = el(active ? 'button' : 'div', 'td-row' + (r.done ? ' done' : '')), sp = el('span', '', r.t);
      if (active) { row.type = 'button'; row.onclick = () => go(r.way); }
      if (r.k) row.dataset.k = r.k;
      if (r.sub) sp.appendChild(el('small', '', r.sub));
      row.appendChild(sp);
      if (r.r) row.appendChild(el('b', '', r.r));
      col.appendChild(row);
    }
  }
  function refreshGoals() {
    const shared = C.objectives(), b = $('dirToday');
    if (b) b.textContent = shared ? t('today') + ' · ' + shared.h : t('todayBtn');
    if (A.open && A.dir) paint();
  }
  function open(from) { if (A.open) return; A.open = true; A.dir = from === 'dir'; tab = 0; paint(); sheet.hidden = false; sheet.scrollTop = 0; C.track('today.open'); if (from === 'dir') C.track('today.dir'); sX.focus({ preventScroll: true }); }
  function close() { if (A.card) return closeCard(); if (!A.open) return; A.open = false; sheet.hidden = true; }

  /* ---------- the invitation: a link that says what the first minute is ---------- */
  const invLink = () => location.origin + '/?src=inv' + (who() ? '&from=' + encodeURIComponent(who()) : '');
  function invite() { C.track('inv.share'); const text = t('invText')(invLink());
    if (window.SohraiApp && window.SohraiApp.share) { try { window.SohraiApp.share(text); } catch (e) {} return; } // the Android app: its own share sheet
    window.open('https://wa.me/?text=' + encodeURIComponent(text), '_blank', 'noopener'); } // WhatsApp itself on a phone, WhatsApp Web on a laptop
  async function copy() { C.track('inv.copy'); const link = invLink(); try { await navigator.clipboard.writeText(link); fNote.textContent = t('copied'); } catch (e) { fNote.textContent = link; } }

  /* ---------- the two achievement cards ---------- */
  const load = src => { const i = new Image(); i.src = src; return i.decode().then(() => i, () => null); };
  const rr = (g, x, y, w, h, r) => { g.beginPath(); g.moveTo(x + r, y); g.arcTo(x + w, y, x + w, y + h, r); g.arcTo(x + w, y + h, x, y + h, r); g.arcTo(x, y + h, x, y, r); g.arcTo(x, y, x + w, y, r); g.closePath(); };
  const cover = (g, img, x, y, w, h, sx = 0, sy = 0, sw = img.width, sh = img.height) => { const s = Math.max(w / sw, h / sh), cw = w / s, chh = h / s; g.drawImage(img, sx + (sw - cw) / 2, sy + (sh - chh) / 2, cw, chh, x, y, w, h); };
  async function compose(kind, arg) {
    const S = state(), W = 1080, H = 1350, hi = lang() === 'hi', key = kind + (arg || '') + lang() + who() + S.have + S.stamps; if (A.urls[key]) return A.urls[key];
    const c = doc.createElement('canvas'); c.width = W; c.height = H; const g = c.getContext('2d');
    try { await Promise.all([doc.fonts.load('96px "Rubik Dirt"'), doc.fonts.load('800 40px "Baloo 2"'), doc.fonts.load('600 40px "Noto Sans Ol Chiki"', 'ᱥᱚᱦᱨᱟᱭ')]); } catch (e) {}
    const fit = (text, font, size, max) => { do { g.font = font.replace('#', size); if (g.measureText(text).width <= max) break; size -= 4; } while (size > 24); };
    const title = (text, y, size) => { fit(text, hi ? '800 #px "Baloo 2", "Noto Sans Ol Chiki", sans-serif' : '#px "Rubik Dirt", "Baloo 2", "Noto Sans Ol Chiki", sans-serif', size, W - 120); g.fillStyle = kind === 'ring' ? '#7a2a14' : '#fff'; g.fillText(text, W / 2, y + 7); g.fillStyle = kind === 'ring' ? '#f6eedd' : '#cb2b05'; g.fillText(text, W / 2, y); };
    g.textAlign = 'center'; g.textBaseline = 'alphabetic'; let painted = true;
    if (kind === 'ring') { // the Khuntau painted on a Santal house wall (the score card's painting): title on the plain wall, the stamps under the painted strip
      const r = S.ring.find(q => q.id === arg) || S.cur, art = await load('art/card.webp'); painted = !!art;
      const bg = g.createLinearGradient(0, 0, 0, H); bg.addColorStop(0, '#3a1d10'); bg.addColorStop(1, '#1a0c06'); g.fillStyle = bg; g.fillRect(0, 0, W, H); if (art) cover(g, art, 0, 0, W, H);
      g.fillStyle = '#ffb347'; g.font = '600 38px "Noto Sans Ol Chiki", sans-serif'; g.fillText('ᱠᱷᱩᱱᱴᱟᱣ', W / 2, 104); title(t('ringTitle'), 222, hi ? 104 : 112);
      const foot = g.createLinearGradient(0, 860, 0, H); foot.addColorStop(0, 'rgba(20,10,6,0)'); foot.addColorStop(.3, 'rgba(20,10,6,.84)'); foot.addColorStop(1, 'rgba(20,10,6,.96)'); g.fillStyle = foot; g.fillRect(0, 860, W, H - 860);
      const svgs = [...doc.querySelectorAll('#stampRow .ringStamp svg')];
      [0, 1, 2].forEach(i => { const cx = W / 2 + (i - 1) * 300, cy = 1006, R = 74, on = !!(r.bits & (1 << i));
        g.beginPath(); g.arc(cx, cy, R, 0, 7); g.fillStyle = on ? '#ffb64a' : 'rgba(246,238,221,.08)'; g.fill(); g.lineWidth = 6; g.strokeStyle = on ? '#ffda85' : 'rgba(246,238,221,.4)'; g.stroke();
        if (svgs[i]) { g.save(); g.translate(cx - 56, cy - 56); g.scale(3.5, 3.5); g.lineWidth = 2.3; g.lineJoin = g.lineCap = 'round'; g.strokeStyle = on ? '#592d19' : 'rgba(246,238,221,.5)';
          for (const p of svgs[i].querySelectorAll('path')) g.stroke(new Path2D(p.getAttribute('d')));
          for (const e of svgs[i].querySelectorAll('ellipse')) { g.beginPath(); g.ellipse(+e.getAttribute('cx'), +e.getAttribute('cy'), +e.getAttribute('rx'), +e.getAttribute('ry'), 0, 0, 7); g.stroke(); } g.restore(); }
        g.font = '800 34px "Baloo 2", "Noto Sans Ol Chiki", sans-serif'; g.fillStyle = on ? '#ffdb88' : 'rgba(246,238,221,.6)'; g.fillText(tr(C.marks[i][0]), cx, cy + R + 46); });
      const line = t('ringLine')(who(), tr(r.name)); fit(line, '800 #px "Baloo 2", "Noto Sans Ol Chiki", sans-serif', 54, W - 110); g.fillStyle = '#ffb347'; g.fillText(line, W / 2, 1206);
      g.font = '800 38px "Baloo 2", "Noto Sans Ol Chiki", sans-serif'; g.fillStyle = '#f6eedd'; g.fillText(t('ringBest')(r.best), W / 2, 1258);
    } else { // the album as it stands: the day paintings kept, the keepsake, the stamps of the things seen, on the sunny paper
      { const sun = g.createLinearGradient(0, 0, 0, H); sun.addColorStop(0, '#ffcf57'); sun.addColorStop(.35, '#fff3cf'); sun.addColorStop(1, '#ffd3df'); g.fillStyle = sun; g.fillRect(0, 0, W, H); }
      g.fillStyle = '#ff7fa6'; for (const y of [22, H - 22]) for (let x = 30; x < W; x += 60) { g.beginPath(); g.arc(x, y, 30, y < 100 ? 0 : Math.PI, y < 100 ? Math.PI : 2 * Math.PI); g.fill(); }
      g.fillStyle = '#ffffff'; for (const y of [30, H - 30]) for (let x = 30; x < W; x += 60) { g.beginPath(); g.arc(x, y, 5, 0, 7); g.fill(); }
      g.fillStyle = '#a63608'; g.font = '600 42px "Noto Sans Ol Chiki", sans-serif'; g.fillText('ᱥᱚᱦᱨᱟᱭ', W / 2, 128); title(t('albTitle'), 236, hi ? 100 : 108);
      const empty = (x, y, w, h, ch) => { rr(g, x, y, w, h, 14); g.setLineDash([12, 10]); g.lineWidth = 3; g.strokeStyle = 'rgba(166,54,8,.4)'; g.stroke(); g.setLineDash([]); g.font = '64px "Rubik Dirt", "Baloo 2", "Noto Sans Ol Chiki", sans-serif'; g.fillStyle = 'rgba(166,54,8,.4)'; g.fillText(ch, x + w / 2, y + h / 2 + 22); };
      const frame = (x, y, w, h) => { rr(g, x, y, w, h, 14); g.lineWidth = 4; g.strokeStyle = '#ff7fa6'; g.stroke(); };
      const dw = 152, dh = 190, dg = 18, dx = (W - 6 * dw - 5 * dg) / 2, dy = 296; let bad = 0;
      const arts = await Promise.all([...S.a.days.map(q => q.done ? load(`art/day${q.n}.webp`) : null), S.a.fin ? load('art/complete.webp') : null]);
      for (let i = 0; i < 6; i++) { const x = dx + i * (dw + dg), on = i < 5 ? S.a.days[i] && S.a.days[i].done : S.a.fin;
        if (on && arts[i]) { g.save(); rr(g, x, dy, dw, dh, 14); g.clip(); cover(g, arts[i], x, dy, dw, dh); g.restore(); frame(x, dy, dw, dh); } else { if (on) bad++; empty(x, dy, dw, dh, i < 5 ? String(i + 1) : '★'); } }
      const fw = 176, fg = 16, fx = (W - 5 * fw - 4 * fg) / 2, fy = 540, sheetImg = S.seen ? await load(FINDS) : null; if (S.seen && !sheetImg) bad++;
      S.a.sights.forEach((q, i) => { const x = fx + (i % 5) * (fw + fg), y = fy + Math.floor(i / 5) * (fw + fg);
        if (q.seen && sheetImg) { const cw = sheetImg.width / 5, chh = sheetImg.height / 2; g.save(); rr(g, x, y, fw, fw, 14); g.clip(); g.drawImage(sheetImg, (i % 5) * cw, Math.floor(i / 5) * chh, cw, chh, x, y, fw, fw); g.restore(); frame(x, y, fw, fw); } else empty(x, y, fw, fw, '?'); });
      painted = !bad;
      const line = t('albLine')(who(), S.have, S.all); fit(line, '800 #px "Baloo 2", "Noto Sans Ol Chiki", sans-serif', 64, W - 110); g.fillStyle = '#a63608'; g.fillText(line, W / 2, 1030);
      g.font = '800 40px "Baloo 2", "Noto Sans Ol Chiki", sans-serif'; g.fillStyle = '#4a1f0c'; g.fillText(t('albKhunt')(S.stamps), W / 2, 1104);
    }
    g.font = '700 32px "Baloo 2", "Noto Sans Ol Chiki", sans-serif'; g.fillStyle = kind === 'ring' ? 'rgba(246,238,221,.9)' : '#4a1f0c'; g.fillText(t('free') + ' ' + location.host, W / 2, kind === 'ring' ? 1300 : 1222);
    const blob = await new Promise(r => c.toBlob(r, 'image/jpeg', .9)); return (A.urls[key] = { blob, url: URL.createObjectURL(blob), painted });
  }
  async function showCard(kind, arg) { A.card = { kind, arg }; cNote.textContent = ''; cShare.textContent = t('share'); cClose.textContent = t('close'); cImg.removeAttribute('src'); card.hidden = false; cShare.focus({ preventScroll: true }); C.track('card.' + kind);
    const made = await compose(kind, arg).catch(e => { console.error(e); return null; }); if (made && A.card && A.card.kind === kind) cImg.src = made.url; return made; }
  function closeCard() { if (!A.card) return; A.card = null; card.hidden = true; }
  async function share() { const v = A.card; if (!v) return; C.track('card.share'); const S = state(), link = location.origin + '/?src=card', r = S.ring.find(q => q.id === v.arg) || S.cur;
    const text = v.kind === 'ring' ? t('ringText')(tr(r.name), r.best, link) : t('albText')(S.have, S.all, link);
    try { const made = await compose(v.kind, v.arg), file = new File([made.blob], v.kind === 'ring' ? 'sohrai-stamps.jpg' : 'sohrai-album.jpg', { type: 'image/jpeg' });
      if (navigator.canShare && navigator.canShare({ files: [file] })) { await navigator.share({ files: [file], text, title: 'Sohrai' }); return; }
      if (navigator.share) { await navigator.share({ text, title: 'Sohrai' }); return; } // the Android app lands here: text only
      const a = doc.createElement('a'); a.href = made.url; a.download = file.name; a.click(); window.open('https://wa.me/?text=' + encodeURIComponent(text), '_blank', 'noopener'); cNote.textContent = t('saved');
    } catch (e) { if (e && e.name === 'AbortError') return; window.open('https://wa.me/?text=' + encodeURIComponent(text), '_blank', 'noopener'); } }

  /* ---------- the pause menu's directory: progress on each place, and one suggestion ---------- */
  function dir() { const box = $('dirBox'), nb = $('dirNext'), tb = $('dirToday'); if (!box) return; let S, secs; try { S = state(); secs = sections(S); } catch (e) { console.error(e); return; }
    const by = {}; for (const s of secs) if (s.h === t('today') || s.h === t('wait')) for (const r of s.rows) if (r.way) (by[r.way] = by[r.way] || []).push(r);
    for (const [k, , way] of TRY) if (way && !tried[k] && !by[way]) by[way] = [{ never: true }];
    for (const b of box.querySelectorAll('button:not(.btn)')) { const rows = by[b.id]; b.classList.remove('td-next'); if (!rows) { delete b.dataset.p; continue; }
      b.dataset.p = rows[0].never ? t('never') : rows.every(r => r.done) ? '✓' : rows.length > 1 && rows.every(r => r.k === rows[0].k) ? `${rows.filter(r => r.done).length}/${rows.length}` : ((rows.find(r => !r.done && r.r) || {}).r || '').replace(/ · .*$/, '') || '•'; }
    const n = next(S, true), target = n && targetFor(n.way);
    if (nb) { nb.hidden = !target; if (target) { nb.textContent = t('next')(n.t); nb.dataset.way = n.way; target.classList.add('td-next'); } }
    if (tb) refreshGoals(); }

  for (const e of [sheet, card]) e.addEventListener('pointerdown', ev => ev.stopPropagation()); // or a drag here swings the camera behind
  sX.addEventListener('click', close); bClose.addEventListener('click', close); bInv.addEventListener('click', invite); bCopy.addEventListener('click', copy);
  cClose.addEventListener('click', closeCard); cShare.addEventListener('click', share); card.addEventListener('click', e => { if (e.target === card) closeCard(); });
  addEventListener('keydown', e => { if (!A.open && !A.card) return; if (e.key === 'Escape') { close(); e.preventDefault(); } e.stopImmediatePropagation(); }, true); // immediate: the album's own listener on window must not see the Escape that closed a card over it (which runs first depends on which file loaded first)
  addEventListener('keyup', e => { if (A.open || A.card) e.stopPropagation(); }, true);
  { const ul = $('missions'); if (ul) { ul.addEventListener('click', () => { if (ul.classList.contains('td-home')) { C.track('today.home'); open('home'); } }); ul.addEventListener('keydown', e => { if ((e.key === 'Enter' || e.key === ' ') && ul.classList.contains('td-home')) { e.preventDefault(); e.stopPropagation(); open('home'); } }); } }
  if ($('dirNext')) $('dirNext').addEventListener('click', () => go($('dirNext').dataset.way));
  if ($('dirToday')) $('dirToday').addEventListener('click', () => open('dir'));
  if ($('markShare')) $('markShare').addEventListener('click', () => showCard('ring', $('markShare').dataset.a));
  if (C.onTrack) C.onTrack(saw);
  home();
  return { home, open, close, dir, welcome, refreshGoals, invite, card: showCard, compose, lines, sections, next, invText: () => t('invText')(invLink()), invLine: n => t('invLine')(n), shareWord: () => t('shareStamps'), albumWord: () => t('shareAlbum'),
    daysText: () => t('days')(C.days()), isOpen: () => A.open || !!A.card, state: () => A, tried: () => ({ ...tried }), triedWays: () => TRY.filter(([k, , way]) => way && tried[k]).map(q => q[2]) };
}
