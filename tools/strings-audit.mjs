// Every line the game can say, against the translators' sheet (design/santali-strings.csv).
//   node tools/strings-audit.mjs            prints what is missing and what is no longer used; exit 1 when something is missing
//   node tools/strings-audit.mjs --fix      appends the missing rows (English + Hindi, Santali empty) to the sheet
//   node tools/strings-audit.mjs --review   rewrites design/santali-review.md (what a Santali speaker has to fill, by screen)
// Where lines live: story.js T_EN/T_HI (dialogue, one row per speaker and per line), story.js HI (every other line the
// village shows, English -> Hindi), words.js HI (the page's own lines: home, boards, friends, results), and the modules that
// keep their own tables by key (album.js, talk.js, wardrobe.js, photo.js). A sheet row is found by its English text.
import fs from 'fs';
import { cardFields, cardPattern } from '../public/story.js';
const read = f => fs.readFileSync(f, 'utf8'), FIX = process.argv.includes('--fix'), REVIEW = process.argv.includes('--review');
// the text of the object literal that starts at `start` (balanced braces, strings skipped)
function cut(s, start) { const i0 = s.indexOf(start); if (i0 < 0) return null; let i = s.indexOf('{', i0 + start.length - 1), d = 0, q = null, j = i;
  for (; j < s.length; j++) { const c = s[j]; if (q) { if (c === '\\') j++; else if (c === q) q = null; } else if (c === '/' && s[j + 1] === '/') j = s.indexOf('\n', j); else if (c === '/' && s[j + 1] === '*') j = s.indexOf('*/', j) + 1; else if (c === '"' || c === "'" || c === '`') q = c; else if (c === '{') d++; else if (c === '}' && --d === 0) break; }
  return s.slice(i, j + 1); }
const obj = (s, start) => { const t = cut(s, start); if (!t) throw new Error('not found: ' + start); return new Function('return ' + t)(); };
export function parseCsv(csv) { const rows = []; let row = [], cell = '', q = false;
  for (let i = 0; i < csv.length; i++) { const c = csv[i];
    if (q) { if (c === '"' && csv[i + 1] === '"') { cell += '"'; i++; } else if (c === '"') q = false; else cell += c; }
    else if (c === '"') q = true; else if (c === ',') { row.push(cell); cell = ''; } else if (c === '\n') { row.push(cell); rows.push(row); row = []; cell = ''; } else if (c !== '\r') cell += c; }
  if (cell || row.length) { row.push(cell); rows.push(row); } return rows; }
const cell = s => /[",\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s;

export function collect() { const out = []; // { screen, where, en, hi, src }
  const story = read('public/story.js'), T_EN = obj(story, 'const T_EN = {'), T_HI = obj(story, 'const T_HI = {'), HI = obj(story, 'const HI = {');
  const flat = v => v.flat(); // [speaker, text] pairs -> flat; obj is flat already
  for (const k in T_EN) { const en = flat(T_EN[k]), hi = T_HI[k] ? flat(T_HI[k]) : []; en.forEach((e, i) => e && out.push({ screen: k === 'obj' ? 'Story: objectives' : 'Story: dialogue', where: `dialogue.${k}.${i}`, en: e, hi: hi[i] || '', src: 'story.js T_EN' })); }
  // story.js HI holds the lines of the December and Wave 1-2 modules too: each is filed under the module that writes it
  const MODS = [['almanac.js', 'Village calendar'], ['season-cycle.js', 'Village calendar'], ['farm.js', 'Farm and market'], ['house.js', 'House designs'], ['visits.js', 'Village interiors'], ['routes.js', 'Travel: River and Hill villages, deliveries'], ['gatherings.js', 'Baha, Karam, Tusu stages'], ['rides.js', 'Rides (bicycle, motorcycle)'], ['weather.js', 'Weather and sky'], ['courtyard.js', 'Yard play'], ['photo.js', 'Photo mode'], ['routines.js', 'Villagers'], ['errands.js', 'Village errands'], ['friendships.js', 'Village friendships'], ['family.js', 'Family stories'], ['events.js', 'Village events'], ['growth.js', 'Village projects'], ['index.html', 'Ring, pause card, How to play (index.html)']].map(([f, n]) => [read('public/' + f), n]);
  const home = en => { const q = [`'${en.replace(/'/g, "\\'")}'`, `"${en}"`, `'${en.replace(/#/g, "' +")}`]; for (const [src, n] of MODS) if (q.some(x => src.includes(x))) return n; return 'Village and story (story.js)'; };
  for (const en in HI) out.push({ screen: home(en), where: 'ui', en, hi: HI[en], src: 'story.js HI' });
  { const L = obj(read('public/livestock.js'), 'export const HI={'); for (const en in L) { if (HI[en] == null) HI[en] = L[en]; out.push({ screen: 'Hens, orders, farm tools (livestock.js)', where: 'ui', en, hi: L[en], src: 'livestock.js HI' }); } }
  { const L = obj(read('public/seasons.js'), 'export const HI={'); for (const en in L) { if (HI[en] == null) HI[en] = L[en]; out.push({ screen: 'After Sohrai (seasons.js)', where: 'ui', en, hi: L[en], src: 'seasons.js HI' }); } }
  const words = read('public/words.js'), W = obj(words, 'const HI = {'); let sec = 'Home screen';
  { // the comments inside words.js HI name the screens
    const body = cut(words, 'const HI = {'), names = { 'home screen': 'Home screen', 'ranks': 'Ranks, levels, shirts, missions', 'the board': 'Board and villages', 'keep my progress': 'Keep my progress, reminders', 'friends': 'Friends: rooms, lobby, voice', 'Village Cup': 'Village Cup', 'results': 'Results and ring notices' };
    const at = []; for (const m of body.matchAll(/^\s*\/\/ (.+)$/gm)) { const n = Object.keys(names).find(k => m[1].startsWith(k)); if (n) at.push([m.index, names[n]]); }
    for (const en in W) { const i = body.indexOf(JSON.stringify(en).slice(1, -1).replace(/'/g, "\\'")) >= 0 ? body.indexOf(JSON.stringify(en).slice(1, -1).replace(/'/g, "\\'")) : body.indexOf(en); sec = (at.filter(a => a[0] <= i).pop() || [0, 'Home screen'])[1];
      out.push({ screen: sec, where: 'ui', en, hi: W[en], src: 'words.js HI' }); } }
  const pairs = (file, start, screen) => { const s = read(file), t = obj(s, start); if (!t.en || !t.hi) return; const walk = (e, h, path) => { if (typeof e === 'function') {
        if ((file === 'public/album.js' || file === 'public/today.js') && cardFields.has(path.split('.').pop())) {
          walk(cardPattern(e), cardPattern(h), path);
          if (['kept', 'keptAll', 'ringLine', 'albLine', 'invLine'].includes(path.split('.').pop()))
            walk(cardPattern(e, true), cardPattern(h, true), path);
          return;
        }
        for (const args of [[1, 9, 15], [3, 9, 15], [5, 9, 15]]) { let x, y; try { x = e(...args); y = typeof h === 'function' ? h(...args) : ''; } catch (err) { continue; } if (typeof x === 'string') walk(x.replace(/\d+/g, '#'), String(y || '').replace(/\d+/g, '#'), path); } return; } // a line built from numbers: the translator looks it up with # for each number
      if (typeof e === 'string') out.push({ screen, where: 'ui', en: e, hi: typeof h === 'string' ? h : '', src: `${file.split('/').pop()} ${path}` });
      else if (Array.isArray(e)) e.forEach((x, i) => walk(x, h && h[i], path + '.' + i)); else if (e && typeof e === 'object') for (const k in e) walk(e[k], h && h[k], path + '.' + k); };
    walk(t.en, t.hi, start.replace(/const | = \{/g, '')); };
  pairs('public/album.js', 'const STR = {', 'Album');
  pairs('public/talk.js', 'const STR = {', 'Village talk'); pairs('public/talk.js', 'const QUICK = {', 'Village talk: quick phrases');
  pairs('public/today.js', 'const STR = {', 'Today panel, days played, ring and album cards');
  pairs('public/daybull.js', 'const STR = {', "Today's bull");
  pairs('public/jaher.js', 'const STR = {', 'Axes in the dark (the night forest)');
  { const L = obj(read('public/social.js'), 'const HI = {'); for (const en in L) out.push({ screen: 'Friends: invite, rejoin, host (social.js)', where: 'ui', en, hi: L[en], src: 'social.js HI' }); }
  pairs('public/wardrobe.js', 'const STR = {', 'Wardrobe'); pairs('public/wardrobe.js', 'const CN = {', 'Wardrobe: colour names');
  // lines written as  hi ? 'हिन्दी' : 'English'  where they are used (share cards, photo frame, a few hints)
  for (const f of ['public/index.html', 'public/story.js', 'public/photo.js', 'public/album.js', 'public/rides.js', 'public/routes.js', 'public/gatherings.js', 'public/farm.js', 'public/house.js', 'public/livestock.js', 'public/seasons.js', 'public/almanac.js', 'public/wardrobe.js', 'public/today.js', 'public/social.js']) { const s = read(f);
    for (const m of s.matchAll(/\?\s*(['`])((?:(?!\1)[^\\\n]|\\.)*[\u0900-\u097F](?:(?!\1)[^\\\n]|\\.)*)\1\s*:\s*(['`])((?:(?!\3)[^\\\n]|\\.)*[A-Za-z]{3}(?:(?!\3)[^\\\n]|\\.)*)\3/g))
      if (!/[\u0900-\u097F]/.test(m[4])) out.push({ screen: 'Lines written where they are used (share texts, cards, hints)', where: 'ui', en: m[4].replace(/\\'/g, "'"), hi: m[2].replace(/\\'/g, "'"), src: f.split('/').pop() + ' inline', inline: true }); }
  out.push({ screen: 'The language button (its own name for Santali)', where: 'ui', en: 'Santali', hi: 'संताली', src: 'story.js langName' }); // story.js: SAT['Santali'] names the language on the button
  return { out, T_EN, T_HI, HI, W };
}
// tr('literal') / toast('literal') in the modules: a literal the story's table does not know is English forever
export function untranslated({ HI, W }) { const miss = [], known = s => { const k = s.replace(/\d+/g, '#'); return HI[s] != null || HI[k] != null || W[s] != null || W[k] != null; };
  for (const f of fs.readdirSync('public').filter(f => /\.js$/.test(f) && !/^(sw|words|sports)\.js$/.test(f))) { const s = read('public/' + f);
    for (const m of s.matchAll(/\b(?:tr|toast|hint|pop|T2|L)\(\s*'((?:[^'\\\n]|\\.)+)'/g)) { const t = m[1].replace(/\\'/g, "'"); if (/[A-Za-z]{3}/.test(t) && !/[ (]$/.test(t) && !known(t) && !/^[a-z]+(\.[a-z0-9]+)+$/.test(t)) miss.push(f + ': ' + t); } }
  return [...new Set(miss)]; }

if (import.meta.url === 'file://' + process.argv[1]) {
  const all = collect(), { out } = all, sheetFile = 'design/santali-strings.csv', rows = parseCsv(read(sheetFile)), body = rows.slice(1).filter(r => r.length > 1);
  const byEn = new Map(body.filter(r => !/^dialogue\./.test(r[0])).map(r => [r[1], r])), byWhere = new Map(body.filter(r => /^dialogue\./.test(r[0])).map(r => [r[0], r])), isUi = r => !/^dialogue\./.test(r[0]); // rows named ui, ui.wardrobe, ...: found by their English
  const have = o => o.where === 'ui' ? byEn.get(o.en) : byWhere.get(o.where);
  const seen = new Set(), uniq = out.filter(o => { const k = o.where === 'ui' ? 'ui|' + o.en : o.where; if (seen.has(k)) return false; seen.add(k); return true; });
  const missing = uniq.filter(o => !have(o)), noHi = uniq.filter(o => !o.hi && /[A-Za-z]{3}/.test(o.en)), stale = body.filter(r => isUi(r) ? !seen.has('ui|' + r[1]) : !seen.has(r[0]));
  const changed = uniq.filter(o => { const r = have(o); return r && o.where !== 'ui' && r[1] !== o.en; }), hiDiff = uniq.filter(o => { const r = have(o); return r && o.hi && r[2] && r[2] !== o.hi; });
  const lit = untranslated(all), filled = body.filter(r => (r[3] || '').trim()).length;
  console.log(`${uniq.length} lines in the game (${out.length} with repeats); the sheet has ${body.length} rows, ${filled} with Santali`);
  console.log(`missing from the sheet: ${missing.length}` + missing.slice(0, FIX ? 0 : 400).map(o => `\n  [${o.src}] ${o.en.slice(0, 100)}`).join(''));
  console.log(`in the sheet but no longer in the game: ${stale.length}` + stale.map(r => `\n  ${r[0]}: ${r[1].slice(0, 100)}`).join(''));
  console.log(`dialogue rows whose English changed in the game: ${changed.length}` + changed.map(o => `\n  ${o.where}: ${o.en.slice(0, 80)}`).join(''));
  console.log(`rows whose Hindi differs from the game's: ${hiDiff.length}` + hiDiff.map(o => `\n  ${o.en.slice(0, 60)} | game: ${o.hi.slice(0, 50)} | sheet: ${have(o)[2].slice(0, 50)}`).join(''));
  console.log(`lines with no Hindi: ${noHi.length}` + noHi.map(o => `\n  [${o.src}] ${o.en.slice(0, 100)}`).join(''));
  console.log(`English passed to the translator that no table knows: ${lit.length}` + lit.map(l => '\n  ' + l).join(''));
  if (FIX && missing.length) { let csv = read(sheetFile); if (!csv.endsWith('\n')) csv += '\n'; csv += missing.map(o => [o.where, o.en, o.hi, ''].map(cell).join(',')).join('\n') + '\n'; fs.writeFileSync(sheetFile, csv); console.log(`\n${missing.length} rows appended to ${sheetFile}`); }
  if (REVIEW) { const g = new Map(); for (const o of uniq) { if (!g.has(o.screen)) g.set(o.screen, []); g.get(o.screen).push(o); } const done = o => { const r = have(o); return r && (r[3] || '').trim(); };
    const lines = [...g].map(([s, l]) => `| ${s} | ${l.length} | ${l.filter(done).length} | ${l.reduce((a, o) => a + o.en.split(/\s+/).length, 0)} |`);
    fs.writeFileSync('design/santali-review.counts.md', `| Screen | Lines | Done | English words |\n|---|---|---|---|\n${lines.join('\n')}\n| **All** | **${uniq.length}** | **${uniq.filter(done).length}** | **${uniq.reduce((a, o) => a + o.en.split(/\s+/).length, 0)}** |\n`); console.log('\ncounts written to design/santali-review.counts.md'); }
  process.exit(!FIX && (missing.length || noHi.length || lit.length) ? 1 : 0);
}
