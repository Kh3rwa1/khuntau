// The villagers speak Santali: short lines written or corrected by Dulor (tools/voices/lines.json), spoken by seven
// invented voices made with OmniVoice (tools/voices/README.md). Nothing here is translated by a machine.
//   say(key, {who, at, vol})  one clear line; one at a time, so two people never talk over each other
//   murmur(v, at)             people talking further off: the same voices, muffled, so you hear Santali without the words
// Loaded after the village is up; each person's lines are one small file, fetched the first time that voice is needed.
// Until it has arrived (or with "Santali voices" off) the old synthesized murmur plays and the bubbles show as before.
const PACK = {"files":{"gogo":"v-gogo.mp3","majhi":"v-majhi.mp3","elder":"v-elder.mp3","w1":"v-w1.mp3","w2":"v-w2.mp3","m1":"v-m1.mp3","m2":"v-m2.mp3"},"lines":{"johar":{"sat":"ᱡᱳᱦᱟᱨ !","en":"Johar!","at":{"gogo":[0.1,0.625],"majhi":[0.1,0.589],"elder":[0.1,0.579],"w1":[0.1,0.609],"w2":[0.1,1.074],"m1":[0.1,0.655],"m2":[0.1,0.56]}},"sohrai":{"sat":"ᱥᱚᱦᱨᱟᱭ ᱡᱳᱦᱟᱨ !","en":"Sohrai Johar!","at":{"w1":[0.869,0.894],"w2":[1.334,1.081],"m1":[0.915,0.962],"m2":[0.82,1.028]}},"tamak":{"sat":"ᱴᱟᱢᱟᱠ ᱨᱩᱭ ᱢᱮ !","en":"Beat the tamak!","at":{"majhi":[0.849,0.958],"w1":[1.923,1.052],"w2":[2.576,1.315],"m1":[2.037,0.932],"m2":[2.008,0.916]}},"bow":{"sat":"ᱟᱜ ᱵᱮᱱᱟᱣ ᱢᱮ !","en":"Draw the bow!","at":{"w1":[3.136,0.958],"w2":[4.051,1.207],"m1":[3.129,1.136],"m2":[3.084,1.138]}},"fish":{"sat":"ᱦᱟᱠᱩ ᱥᱟᱵᱽ ᱢᱮ !","en":"Catch the fish!","at":{"majhi":[1.967,1.146],"w1":[4.253,0.972],"w2":[5.418,1.615],"m1":[4.425,1.042],"m2":[4.381,0.988]}},"reap":{"sat":"ᱦᱳᱲᱳ ᱤᱨ ᱢᱮ !","en":"Reap the paddy!","at":{"w1":[5.386,0.981],"w2":[7.193,0.83],"m1":[5.627,1.018],"m2":[5.529,1.139]}},"together":{"sat":"ᱜᱚᱴᱟ ᱟᱛᱳ... ᱢᱤᱫ ᱥᱟᱶᱛᱮ᱾","en":"The whole village, together.","at":{"gogo":[0.885,1.844],"majhi":[3.272,1.786],"w1":[6.527,1.826],"w2":[8.184,2.006],"m1":[6.805,1.714],"m2":[6.828,1.616]}},"bull":{"sat":"ᱡᱚᱛᱚ ᱥᱚᱦᱨᱟᱭ... ᱢᱤᱫᱴᱟᱝ ᱨᱟᱹᱜᱤ ᱰᱟᱝᱜᱽᱨᱟ ᱾","en":"Every Sohrai, one angry bull.","at":{"elder":[0.839,2.984],"w1":[8.512,3.218],"w2":[10.349,3.667],"m1":[8.679,2.82],"m2":[8.604,2.838]}},"pitha":{"sat":"ᱟᱨ ᱠᱷᱩᱱᱴᱤ ᱪᱮᱛᱟᱱ ᱨᱮ ? ᱞᱚᱞᱚ ᱯᱤᱴᱷᱟ !","en":"And on the post? Hot pitha!","at":{"w1":[11.891,2.524],"m1":[11.659,2.47],"m2":[11.603,2.453]}},"hide":{"sat":"ᱩᱱᱤ ᱨᱚᱦᱚᱲ ᱦᱟᱨᱛᱟ ᱩᱫᱩᱜ ᱢᱮ ᱾","en":"Show him the dried hide!","at":{"w1":[14.575,2.202],"m2":[14.216,1.846]}},"grab":{"sat":"ᱱᱤᱛᱚᱜ! ᱯᱤᱴᱷᱟ ᱛᱤᱭᱳᱜ ᱢᱮ!","en":"Now! Grab the pitha!","at":{"w1":[16.937,1.829],"w2":[14.176,2.098],"m1":[14.289,1.661],"m2":[16.222,1.863]}},"keep":{"sat":"ᱯᱩᱭᱞᱩ ᱨᱮ, ᱯᱚᱨᱚᱵᱽ ᱢᱟᱱᱟᱣ ᱢᱮ᱾","en":"First, keep the festival.","at":{"gogo":[2.889,1.826],"majhi":[5.219,2.036]}},"five":{"sat":"ᱢᱚᱬᱮ ᱫᱤᱱ᱾","en":"Five days.","at":{"gogo":[4.875,0.629]}},"paint":{"sat":"ᱠᱟᱸᱛ-ᱨᱮ ᱨᱚᱝ ᱞᱟᱜᱟᱣ᱾","en":"Paint on the walls.","at":{"gogo":[5.664,1.481]}},"alpana":{"sat":"ᱥᱤᱧᱠᱷᱟᱹ ᱨᱮ ᱟᱞᱯᱟᱱᱟ᱾","en":"Alpana at the door.","at":{"gogo":[7.305,1.546],"majhi":[7.415,1.601]}},"day1":{"sat":"ᱩᱢ ᱦᱤᱞᱚᱜ᱾","en":"Um Hilok.","at":{"gogo":[9.011,0.657]}},"day2":{"sat":"ᱫᱟᱠᱟᱭ ᱫᱤᱱ᱾","en":"Dakay Din.","at":{"gogo":[9.829,0.824]}},"day3":{"sat":"ᱠᱷᱩᱱᱴᱟᱣ᱾","en":"Khuntau.","at":{"gogo":[10.812,0.6]}},"day4":{"sat":"ᱡᱟᱞᱮ᱾","en":"Jale.","at":{"gogo":[11.573,0.603]}},"day5":{"sat":"ᱦᱟᱠᱚ ᱠᱟᱴᱠᱚᱢ᱾","en":"Hako Katkom.","at":{"gogo":[12.335,1.484]}}}};
const HOST = { gogo: 1, majhi: 1, elder: 1 };                       // the ones with a name; everybody else shares four voices
export function initVoices({ audio, LINES = PACK.lines || {}, FILES = PACK.files || {}, light = false, on = true, rand = (a, b) => a + Math.random() * (b - a) }) {
  const bufs = new Map(), last = new Map(); let cur = null, until = 0, clear = 0, muffled = 0;
  const now = () => (audio.ctx ? audio.ctx.currentTime : 0), ready = () => api.on && audio.ctx && !audio.muted;
  function load(who) { let b = bufs.get(who); if (b) return b; if (!FILES[who] || !audio.ctx) return null;
    bufs.set(who, b = {}); fetch('audio/' + FILES[who]).then(r => (r.ok ? r.arrayBuffer() : Promise.reject())).then(d => audio.ctx.decodeAudioData(d)).then(x => { b.buf = x; }).catch(() => { if (bufs.get(who) === b) setTimeout(() => bufs.delete(who), 15000); });
    return b; }
  // which of the four a villager has: always the same one for the same person
  const voiceOf = (woman, i = 0) => (woman ? (light || i % 2 === 0 ? 'w1' : 'w2') : (light || i % 2 === 0 ? 'm1' : 'm2'));
  const pick = (key, who) => { const w = LINES[key]?.at; if (!w) return null; if (who && w[who]) return who; if (who && HOST[who]) return null;
    const all = Object.keys(w).filter(k => !HOST[k] && (!light || k === 'w1' || k === 'm1')), sex = who && all.filter(k => k[0] === who[0]); const p = sex && sex.length ? sex : who ? [] : all; return p[(Math.random() * p.length) | 0] || null; };
  function start(who, [at, sec], { gain, rate, source, secs, low }) {
    const c = audio.ctx, s = c.createBufferSource(), g = c.createGain(); s.buffer = bufs.get(who).buf; s.playbackRate.value = rate; g.gain.value = gain;
    const out = (source && audio.spatial?.(source, secs)) || audio.microBus || audio.sfxBus; let tail = g;
    if (low) { const f = c.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = low; f.Q.value = 0.4; g.connect(f); tail = f; }
    s.connect(g); tail.connect(out); s.start(c.currentTime + 0.01, at, sec); s.onended = () => { s.disconnect(); tail.disconnect(); if (cur && cur.s === s) cur = null; }; return { s, g };
  }
  const api = { on, LINES, FILES, load, voiceOf, said: [], get speaking() { return now() < until; }, get buffers() { return bufs; },
    preload() { for (const w of light ? ['gogo', 'm1', 'w1'] : Object.keys(FILES)) load(w); },
    line: key => LINES[key] || null,
    quiet: (key, s) => now() - (last.get(key) ?? -1e9) > s,         // has this line rested for s seconds?
    stop() { if (cur) { const t = now(); cur.g.gain.setTargetAtTime(0, t, 0.03); try { cur.s.stop(t + 0.15); } catch (e) {} cur = null; } until = 0; },
    // returns the line ({sat, en}) if it is being said, null if not (not loaded yet, switched off, somebody is speaking)
    say(key, { who, at, vol = 1, rate = 1, cut = false, over = false } = {}) {
      if (!ready()) return null; const w = pick(key, who); if (!w) return null; const b = load(w); if (!b || !b.buf) return null;
      if (!over && !cut && api.speaking) return null; if (cut) api.stop();
      const r = rate * rand(0.985, 1.015), clip = LINES[key].at[w], secs = clip[1] / r, h = start(w, clip, { gain: 0.5 * vol, rate: r, source: at, secs });
      if (!over) { cur = h; until = now() + secs; } last.set(key, now()); clear = now(); api.said.push(key + '.' + w); if (api.said.length > 40) api.said.shift(); return { ...LINES[key], secs };
    },
    // people talking at a little distance. False = not possible now: the caller plays its synthesized murmur instead
    murmur(v = 1, at) { if (!ready()) return false; const has = Object.keys(FILES).filter(w => !HOST[w] && bufs.get(w)?.buf); if (!has.length) { load('w1'); load('m1'); return false; }
      if (now() < muffled) return true;
      const w = has[(Math.random() * has.length) | 0], keys = Object.keys(LINES).filter(k => LINES[k].at[w]?.[1] > 1), key = keys[(Math.random() * keys.length) | 0]; if (!key) return false;
      const r = rand(0.93, 1.05), clip = LINES[key].at[w]; start(w, clip, { gain: 0.34 * v, rate: r, source: at, secs: clip[1] / r, low: 780 }); muffled = now() + clip[1] / r * rand(0.6, 1.1); api.murmurs = (api.murmurs || 0) + 1; return true; },
    since: () => now() - clear,                                      // seconds since anyone last said a clear line
  };
  return api;
}
