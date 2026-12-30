// Friends (19 Dec). Loaded with the first room, or the first tap that needs it; builds its own DOM and styles; draws nothing
// in the 3D scene. What is here:
// - the invitation: from the pause menu in the village a room is opened without leaving the village, and the link brings the
//   friend straight to it (?room=CODE&from=Name&go=v);
// - who is where: friends you cannot see are listed under the friend arrow ("Biru · River village"); a tap follows them;
// - lines when a friend arrives, leaves, loses the connection, comes back, or when the room becomes yours to run;
// - things done together, paid once a day on this phone (khuntau-meta `co`: { d: day, k: { kind: 1 } }): a delivery with a
//   friend beside you, and reaching the River or the Hill village together. The room only says who was together; what it is
//   worth is decided here, and every player's coins, story and things seen stay their own;
// - a thing found (one of the ten) is pointed out to the friends who have not seen it;
// - the friends played with before (khuntau-friends: the last four rooms and who was in them), offered again on the home screen.
export const CO = { deliver: { coins: 4 }, river: { xp: 5 }, hill: { xp: 5 } };
const HI = {
  'On the road': 'रास्ते में', 'Meet in River village': 'नदी वाले गाँव में मिलो', 'Meet in Hill village': 'पहाड़ी गाँव में मिलो',
  'Deliver a parcel together': 'साथ में सामान पहुँचाओ',
  'One of you delivers while the other stands by the stall.': 'एक दोस्त सामान पहुँचाए और दूसरा दुकान के पास खड़ा रहे।',
  'Invite a friend': 'दोस्त को बुलाओ', 'Reconnecting…': 'फिर से जुड़ रहे हैं…', 'Reconnected': 'फिर से जुड़ गए', 'Connection lost': 'कनेक्शन टूट गया',
  'Connection lost. You are on your own in the village.': 'कनेक्शन टूट गया। अब तुम गाँव में अकेले हो।', 'The round ended while you were away': 'तुम्हारे लौटने से पहले राउंड ख़त्म हो गया',
  'You are the host now. You start the rounds.': 'अब तुम मेज़बान हो। राउंड तुम शुरू करोगे।',
  'is here': 'आ गए', 'left': 'चले गए', 'lost the connection': 'का कनेक्शन टूट गया', 'is back': 'लौट आए', 'went to': 'गए:',
  'reconnecting…': 'जुड़ रहे हैं…', 'in the house': 'घर के अंदर', 'in the lobby': 'लॉबी में', 'in the ring': 'अखाड़े में',
  'Home village': 'अपना गाँव', 'River village': 'नदी वाला गाँव', 'Hill village': 'पहाड़ी गाँव',
  'You cannot travel right now.': 'अभी सफ़र नहीं कर सकते।', 'Room': 'रूम', 'is open. Your friend arrives here with the link.': 'खुला है। लिंक से दोस्त यहीं आएगा।',
  'Link copied': 'लिंक कॉपी हो गया', 'Play again with': 'फिर साथ खेलो:', 'here now': 'अभी यहाँ', 'room': 'रूम',
  'Carried together with': 'साथ में पहुँचाया:', 'coins': 'सिक्के', 'You reached the River village together with': 'नदी वाले गाँव साथ पहुँचे:', 'You reached the Hill village together with': 'पहाड़ी गाँव साथ पहुँचे:',
  'Together': 'साथ में', 'a friend': 'दोस्त', 'found something new. Walk over and look.': 'को कुछ नया मिला। पास जाकर देखो।',
  'invites you to walk the village together in Sohrai, the game of the Santal harvest festival. Tap to join:': 'ने तुम्हें सोहराय में साथ गाँव घूमने बुलाया है। यह संताल फ़सल-पर्व का खेल है। जुड़ने के लिए दबाओ:',
};
const AREA = { 1: 'Home village', 3: 'River village', 4: 'Hill village' };
export function initSocial(C) {
  const { $, net, netSend, game, toast, hint, track, meta, saveMeta } = C;
  const story = () => C.story();
  const hi = () => { try { return (story()?.lang?.() || localStorage.getItem('khuntau-lang')) === 'hi'; } catch (e) { return false; } };
  const t = s => (hi() && HI[s]) || s;
  const nameOf = id => { const r = net.roster.find(p => p.id === id); return r ? r.name : t('a friend'); };

  const css = document.createElement('style');
  css.textContent = '#socWho{position:fixed;z-index:4;left:12px;top:calc(64px + env(safe-area-inset-top,0px));display:flex;flex-direction:column;gap:4px;align-items:flex-start;max-width:calc(100vw - 96px);pointer-events:none}' +
    '#socWho.low{top:calc(104px + env(safe-area-inset-top,0px))}' +
    '#socWho button{font:inherit;font-size:13px;line-height:18px;height:28px;padding:4px 10px;border:0;border-radius:14px;background:rgba(255, 248, 228, .94);color:#4a1f0c;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;max-width:100%;pointer-events:auto}' +
    '#socWho button.go{background:rgba(174, 62, 10, .9)}#socWho button:disabled{opacity:.85}' +
    'html.gathering #socWho{display:none}' +
    '#socRecent{display:grid;gap:6px;margin-top:2px}#socRecent b{font-size:12px;line-height:16px;height:16px;opacity:.8;font-weight:600}' +
    '#socRecent button{font:inherit;font-size:14px;line-height:20px;height:36px;padding:0 12px;border-radius:12px;border:1px solid rgba(190, 92, 24, .49);background:transparent;color:inherit;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}';
  document.head.appendChild(css);
  const who = document.createElement('div'); who.id = 'socWho'; who.hidden = true; document.body.appendChild(who);

  /* ---------- friends played with before ---------- */
  const readFriends = () => { try { const v = JSON.parse(localStorage.getItem('khuntau-friends') || '[]'); return Array.isArray(v) ? v.filter(e => e && /^[A-Z0-9]{4}$/.test(e.c) && Array.isArray(e.n)).slice(0, 4) : []; } catch (e) { return []; } };
  function remember() {
    const names = net.roster.filter(p => p.id !== net.id).map(p => String(p.name).slice(0, 14)).filter(n => n && !/^Player \d+$/.test(n)).slice(0, 4);
    if (!names.length || !/^[A-Z0-9]{4}$/.test(net.code)) return;
    const list = readFriends(), old = list.find(e => e.c === net.code);
    const same = old && (!old.presence || old.presence === net.presence);
    const all = [...new Set([...names, ...(same ? old.n : [])])].slice(0, 4);
    const next = [{ c: net.code, n: all, t: Date.now(), presence: net.presence }, ...list.filter(e => e.c !== net.code)].slice(0, 4);
    try { localStorage.setItem('khuntau-friends', JSON.stringify(next)); } catch (e) {}
  }
  let recentBox = null;
  async function recent() {
    const box = $('onlineBox'); if (!box || box.hidden) return;
    const list = readFriends(); if (!list.length || new URLSearchParams(location.search).get('room')) return;
    if (!recentBox) { recentBox = document.createElement('div'); recentBox.id = 'socRecent'; $('netNote').before(recentBox); }
    const draw = (live) => { recentBox.innerHTML = ''; const h = document.createElement('b'); h.textContent = t('Play again with'); recentBox.appendChild(h);
      for (const e of list) { const b = document.createElement('button'); b.type = 'button'; b.dataset.code = e.c; const on = live.find(r => r.code === e.c);
        b.textContent = e.n.join(', ') + ' · ' + (on ? t('here now') + ' (' + on.n + ')' : t('room') + ' ' + e.c); if (on) b.dataset.live = '1';
        b.onclick = () => { track('soc.again'); $('codeIn').value = e.c; C.connect(e.c); }; recentBox.appendChild(b); } };
    draw([]);
    // Older saved rooms have only a code. They remain joinable, with no live badge until the next visit.
    const mine = list.filter(e => typeof e.presence === 'string' && e.presence).map(e => ({ code: e.c, presence: e.presence }));
    if (!mine.length) return;
    try { const r = await fetch('/api/rooms', { method: 'POST', body: JSON.stringify({ mine }) }); if (r.ok) { const j = await r.json(); if (j.mine && j.mine.length) draw(j.mine); } } catch (e) {}
  }

  /* ---------- the invitation ---------- */
  function invite() {
    track('soc.invite'); C.closePause();
    const fresh = !net.ws && C.villageRoom(); // not in a room yet: open one here, in the village
    if (!net.code || (!net.ws && !fresh)) return;
    const link = C.roomLink(), name = C.myName();
    const text = (name !== 'Player' ? name + ' ' : '') + t('invites you to walk the village together in Sohrai, the game of the Santal harvest festival. Tap to join:') + '\n' + link;
    api.lastInvite = { text, link };
    const note = () => hint(t('Room') + ' ' + net.code + ' ' + t('is open. Your friend arrives here with the link.'), 4200);
    if (window.SohraiApp?.share) { try { window.SohraiApp.share(text); note(); return; } catch (e) {} }
    if (navigator.share) { navigator.share({ title: 'Sohrai', text }).then(note, note); return; }
    if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(link).then(() => toast(t('Link copied'), 1600), () => {});
    try { window.open('https://wa.me/?text=' + encodeURIComponent(text), '_blank', 'noopener'); } catch (e) {}
    note();
  }

  /* ---------- who came, who went, whose room it is ---------- */
  function roster(old, wasHost) {
    remember();
    if (!old || !net.id) return;
    const inVil = net.village && game.mode === 'story', say = (s) => { if (inVil) toast(s, 1800); };
    const before = new Map(old.map(p => [p.id, p]));
    if (before.has(net.id)) { // not the first list after joining
      for (const p of net.roster) { if (p.id === net.id) continue; const o = before.get(p.id);
        if (!o) say(p.name + ' ' + t('is here'));
        else if (p.away && !o.away) { say(p.name + ' ' + t('lost the connection')); track('soc.away'); }
        else if (!p.away && o.away) say(p.name + ' ' + t('is back')); }
      for (const o of old) if (o.id !== net.id && !net.roster.some(p => p.id === o.id)) say(o.name + ' ' + t('left'));
      if (wasHost && wasHost !== net.id && net.host === net.id && net.roster.length > 1) { track('soc.host'); hint(t('You are the host now. You start the rounds.'), 3600); }
    }
  }

  /* ---------- who is where (the shared village) ---------- */
  const places = new Map(); let whoKey = '';
  function follow(v) { const s = story(); if (!s) return; if (!s.canTravel()) { toast(t('You cannot travel right now.'), 1800); return; } track('soc.follow'); s.travel(v); }
  function frame(smp) {
    if (!smp || !net.village || game.mode !== 'story' || game.menuOpen) { if (!who.hidden) { who.hidden = true; whoKey = ''; } if (!net.village) places.clear(); return; }
    const s = story(), mine = s.onRoad() ? 5 : s.area(), ps = new Map(smp.a.ps.map(p => [p[0], p])), rows = [];
    for (const p of net.roster) { if (p.id === net.id) continue;
      const A = ps.get(p.id), v = p.away || !A ? -1 : A[9] | 0, was = places.get(p.id), seen = v !== 2 && !!net.remotes.get(p.id)?.a.wrap.visible; // one open land: whoever stands near enough is in view, whatever the place is called
      if (was !== undefined && was !== v && AREA[v] && v !== mine && was !== -1 && !seen) toast(p.name + ' ' + t('went to') + ' ' + t(AREA[v]), 2000);
      places.set(p.id, v);
      if (seen || (v === mine && v !== 2 && v !== 5)) continue; // you can see them
      rows.push([p.id, p.name, v === -1 ? t('reconnecting…') : v === 2 ? t('in the house') : v === 0 ? t(net.phase === 'play' ? 'in the ring' : 'in the lobby') : t(v === 5 ? 'On the road' : AREA[v] || ''), AREA[v] && v !== mine ? v : 0]);
    }
    for (const id of [...places.keys()]) if (!net.roster.some(p => p.id === id)) places.delete(id);
    const low = !$('friendGuide').hidden, key = rows.slice(0, 3).map(r => r.join('|')).join('/') + '#' + low + hi();
    if (key === whoKey) return; whoKey = key;
    who.innerHTML = ''; who.className = low ? 'low' : ''; who.hidden = !rows.length;
    for (const [id, name, where, go] of rows.slice(0, 3)) { const b = document.createElement('button'); b.type = 'button'; b.dataset.id = id; b.dataset.v = go;
      b.textContent = name + ' · ' + where + (go ? ' →' : ''); if (go) { b.className = 'go'; b.onclick = () => follow(go); } else b.disabled = true; who.appendChild(b); }
  }

  /* ---------- things done together ---------- */
  const today = () => C.istDay();
  const paid = () => { const c = meta.co; return c && c.d === today() && c.k && typeof c.k === 'object' ? c.k : {}; };
  // Each row comes from the same room events and daily rewards on every phone.
  // Presence alone never completes a task. Only the Room can send the completion.
  function objectives() {
    if (!net.village) return null;
    const done = paid(), rows = [
      { k: 'river', t: t('Meet in River village'), way: 'travel3' },
      { k: 'hill', t: t('Meet in Hill village'), way: 'travel4' },
      { k: 'deliver', t: t('Deliver a parcel together'), sub: t('One of you delivers while the other stands by the stall.') }
    ];
    for (const r of rows) {
      const reward = CO[r.k];
      r.done = !!done[r.k];
      r.r = r.done ? '✓' : reward.xp ? '+' + reward.xp + ' XP' : '+' + reward.coins + ' ' + t('coins');
    }
    return { h: t('Together') + ' · ' + rows.filter(r => r.done).length + '/' + rows.length, rows };
  }
  function together(m) {
    const k = String(m.k), r = CO[k]; if (!r || !net.village) return;
    const done = paid(); if (done[k]) return; // once a day on this phone, whatever any room says
    const s = story(); if (r.coins && !(s && s.credit(r.coins))) return;
    meta.co = { d: today(), k: { ...done, [k]: 1 } }; saveMeta();
    const names = (Array.isArray(m.with) ? m.with : []).map(nameOf).slice(0, 2).join(', ') || t('a friend');
    if (r.xp) C.addXp(r.xp, t('Together'));
    track('soc.' + k);
    if (game.menuOpen) C.refreshGoals();
    hint(k === 'deliver' ? t('Carried together with') + ' ' + names + ' · +' + r.coins + ' ' + t('coins') : t(k === 'river' ? 'You reached the River village together with' : 'You reached the Hill village together with') + ' ' + names + ' · +' + r.xp + ' XP', 3600);
  }
  function did(k, n) {
    if (!net.ws || !net.village) return;
    if (k === 'deliver') netSend({ t: 'co', k });
    else if (k === 'sight' && n >= 0 && n <= 9) { netSend({ t: 'vev', k: 'sight', n }); track('soc.point'); }
  }
  // a friend found one of the ten things: if you have not seen it, you are told (their arrow already points at them)
  function sight(m) {
    const s = story(); if (!s || !s.albumData || s.area() !== 1) return;
    const it = s.albumData().sights[m.n | 0]; if (!it || it.seen) return;
    hint(nameOf(m.id) + ' ' + t('found something new. Walk over and look.'), 3600);
  }
  function alone() { who.hidden = true; whoKey = ''; places.clear(); if (game.menuOpen) C.refreshGoals(); }

  const api = { t, invite, recent, roster, frame, objectives, together, did, sight, alone, paid, lastInvite: null };
  return api;
}
