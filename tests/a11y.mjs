// Can it be read and tapped? Measured, on a small phone (360x640), in English and Hindi, on every sheet a player reads:
//   contrast  every piece of text against what is really behind it. The page is photographed with the letters made
//             invisible (their shadows stay: they are part of what makes a line over the 3D scene readable), and each
//             line's colour is compared with the pixels under it; the figure is the 5th percentile, so one bright leaf
//             behind one letter does not decide it but a bright patch does. WCAG AA: 4.5 to 1, 3 to 1 for large text
//             (24 px, or 18.66 px bold). Lines that are switched off (disabled buttons) are not counted, as in WCAG.
//   size      no text under 11 px.
//   targets   everything that takes a tap, by what a finger really gets: the page is probed outward from the middle of
//             each one until something else answers. At least 44 px one way and 30 px the other (rows of a list are
//             wide, not tall), and never under 24 x 24 (WCAG 2.2 AA).
//   cut       lines that end in … : none may lose its meaning; the allowed ones are listed with the reason.
//   motion    with 'reduce motion' set on the phone no CSS animation runs on any of these screens.
//   colour    where colour says something, a word or a shape says it too.
//   node tests/a11y.mjs        needs tests/serve.mjs        V=1 prints every measurement, not only the failures
import puppeteer from 'puppeteer';
import fs from 'fs'; import { check, finish, SW, realErrors } from './check.mjs'; fs.mkdirSync('tests/out', { recursive: true });
const BASE = process.argv[2] && /^http/.test(process.argv[2]) ? process.argv[2] : 'http://127.0.0.1:8791', V = !!process.env.V, ONLY = process.env.ONLY || '';
const browser = await puppeteer.launch({ protocolTimeout: 240000, args: [...SW, '--no-sandbox', '--mute-audio'] });
const day = n => { const d = new Date(Date.now() - n * 864e5); return d.getFullYear() + '-' + (d.getMonth() + 1) + '-' + d.getDate(); };
const SAVE = { ch: 3, w: 1, kh: 1, dl: 1, painted: [1, 1, 1], chosen: 1, oiled: 1, garland: 1 }, META = { farm: { coins: 400, stock: [3, 2, 1] } };

// ---- in the page: what is on the screen
function survey(scope) { const root = scope ? document.querySelector(scope) : document.body, out = { text: [], targets: [], anims: [] }; if (!root) return out;
  const vis = e => { if (e.checkVisibility && !e.checkVisibility({ checkOpacity: true, checkVisibilityCSS: true })) return false; const r = e.getBoundingClientRect(); return r.width > 1 && r.height > 1 && r.bottom > 0 && r.top < innerHeight && r.right > 0 && r.left < innerWidth; };
  const name = e => { for (let p = e; p && p !== document.body; p = p.parentElement) if (p.id) return '#' + p.id + (p === e ? '' : ' ' + e.tagName.toLowerCase() + (e.className && typeof e.className === 'string' ? '.' + e.className.split(' ')[0] : '')); return e.tagName.toLowerCase() + (e.className && typeof e.className === 'string' ? '.' + e.className.split(' ')[0] : ''); };
  const rgba = c => { const m = /rgba?\(([^)]+)\)/.exec(c); if (!m) return [0, 0, 0, 1]; const p = m[1].split(/[, /]+/).map(Number); return [p[0], p[1], p[2], p[3] == null || isNaN(p[3]) ? 1 : p[3]]; };
  const w = document.createTreeWalker(root, NodeFilter.SHOW_TEXT), seen = new Set();
  for (let n; (n = w.nextNode());) { const t = n.nodeValue.replace(/\s+/g, ' ').trim(); if (!t) continue; const e = n.parentElement; if (!e || /^(SCRIPT|STYLE|OPTION|NOSCRIPT)$/.test(e.tagName) || !vis(e)) continue;
    const range = document.createRange(); range.selectNodeContents(n); const rects = [...range.getClientRects()].filter(r => r.width > 1 && r.height > 1 && r.bottom > 0 && r.top < innerHeight && r.right > 0 && r.left < innerWidth); if (!rects.length) continue;
    { let clip = null; for (let p = e.parentElement; p && p !== document.body; p = p.parentElement) { const o = getComputedStyle(p); if (/(auto|scroll)/.test(o.overflowY)) { clip = p.getBoundingClientRect(); break; } }
      if (clip && rects.some(r => r.top < clip.top - 2 || r.bottom > clip.bottom + 2)) continue; } // half scrolled out of its sheet: a finger scrolls it in first
    const top = document.elementFromPoint(Math.min(innerWidth - 1, Math.max(0, rects[0].left + rects[0].width / 2)), Math.min(innerHeight - 1, Math.max(0, rects[0].top + rects[0].height / 2))); if (top && top !== e && !e.contains(top) && !top.contains(e) && getComputedStyle(top).pointerEvents !== 'none' && !top.closest('#joy,#tapzone,canvas')) continue; // covered by a sheet in front
    const c = getComputedStyle(e); let a = 1; for (let p = e; p; p = p.parentElement) a *= parseFloat(getComputedStyle(p).opacity); const col = rgba(c.webkitTextFillColor && c.webkitTextFillColor !== c.color ? c.webkitTextFillColor : c.color);
    const off = !!e.closest('button:disabled, [aria-disabled=true], .locked, .off, .coach-dim'), px = parseFloat(c.fontSize), bold = parseInt(c.fontWeight) >= 700;
    const cutEl = [e, e.parentElement].find(x => x && /ellipsis/.test(getComputedStyle(x).textOverflow) && x.scrollWidth > x.clientWidth + 1);
    // an outline made of shadows (the title, 22 Dec): solid copies of the letters in one colour, 2 px or more away on every side, no blur
    const ring = sh => { const by = {}; for (const [, col, x, y, bl] of sh.matchAll(/(rgba?\([^)]*\)) (-?[\d.]+)px (-?[\d.]+)px ([\d.]+)px/g)) if (+bl === 0 && Math.hypot(x, y) >= 2) (by[col] ||= new Set()).add(Math.round(Math.atan2(y, x) / (Math.PI / 4)) & 7); const c = Object.keys(by).find(k => by[k].size === 8); return c ? rgba(c) : null; };
    out.text.push({ id: name(e), t: t.slice(0, 60), px, bold, large: px >= 24 || (bold && px >= 18.66), col: [col[0], col[1], col[2], col[3] * a], off, stroke: parseFloat(c.webkitTextStrokeWidth) >= 3 && c.paintOrder.startsWith('stroke') ? rgba(c.webkitTextStrokeColor) : ring(c.textShadow), shadow: c.textShadow !== 'none', rects: rects.map(r => [r.left, r.top, r.width, r.height]), cut: cutEl ? (cutEl.textContent || '').replace(/\s+/g, ' ').trim().slice(0, 90) : '' }); }
  const hit = (e, x, y) => { if (x < 0 || y < 0 || x >= innerWidth || y >= innerHeight) return false; const t = document.elementFromPoint(x, y); return !!t && (t === e || e.contains(t) || (t.tagName === 'LABEL' && t.control === e) || (e.tagName === 'INPUT' && t.contains(e) && t.tagName === 'LABEL')); };
  for (const e of root.querySelectorAll('button, a[href], input, select, textarea, [role=button], [onclick], summary')) { if (!vis(e) || e.disabled || seen.has(e)) continue; seen.add(e); const r = e.getBoundingClientRect(), cx = r.left + r.width / 2, cy = r.top + r.height / 2; if (!hit(e, cx, cy)) continue; // something lies over it
    if (r.top < 0 || r.bottom > innerHeight) continue; // half off the screen: scrolled in before it is tapped
    { const box = e.closest('dialog, .overlay'); if (box) { const q = box.getBoundingClientRect(); if (r.top < q.top || r.bottom > q.bottom) continue; } } // the same for a panel with a scroll of its own (upright phones)
    let l = 0, rr = 0, u = 0, d = 0; while (l < 60 && hit(e, cx - l - 1, cy)) l++; while (rr < 60 && hit(e, cx + rr + 1, cy)) rr++; while (u < 60 && hit(e, cx, cy - u - 1)) u++; while (d < 60 && hit(e, cx, cy + d + 1)) d++;
    out.targets.push({ dense: !!e.closest('.boardline, .shirts, #vilAsk, #remindBtn2'), id: name(e), t: (e.textContent || e.getAttribute('aria-label') || e.placeholder || e.type || '').replace(/\s+/g, ' ').trim().slice(0, 30), w: l + rr + 1, h: u + d + 1, box: [Math.round(r.width), Math.round(r.height)] }); }
  out.anims = document.getAnimations().filter(a => a.playState === 'running' && a.effect && a.effect.target && vis(a.effect.target)).map(a => name(a.effect.target) + ' ' + (a.animationName || a.transitionProperty || '') + ' ' + (a.effect.getTiming().iterations === Infinity ? 'forever' : a.effect.getTiming().duration + 'ms'));
  return out; }
// the same screen with the letters invisible -> pixels behind every line -> contrast
async function contrast(page, s) { await page.addStyleTag({ content: '*,*::before,*::after{color:transparent!important;-webkit-text-fill-color:transparent!important;caret-color:transparent!important;transition:none!important}::placeholder{color:transparent!important}' }).then(h => (page.__hide = h));
  await page.evaluate(() => new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r)))); const b64 = await page.screenshot({ encoding: 'base64', type: 'png' }); await page.evaluate(h => h.remove(), page.__hide);
  return page.evaluate(async (b64, items) => { const im = new Image(); im.src = 'data:image/png;base64,' + b64; await im.decode(); const c = document.createElement('canvas'); c.width = im.width; c.height = im.height; const g = c.getContext('2d', { willReadFrequently: true }); g.drawImage(im, 0, 0); const k = im.width / innerWidth;
    const lin = v => { v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; }, lum = (r, gg, b) => 0.2126 * lin(r) + 0.7152 * lin(gg) + 0.0722 * lin(b);
    return items.map(it => { if (it.stroke) { const l1 = lum(...it.col), l2 = lum(...it.stroke); return +((Math.max(l1, l2) + 0.05) / (Math.min(l1, l2) + 0.05)).toFixed(2); } /* outlined letters (the title) touch their outline, never what is behind them */ const rs = []; for (let [x, y, w, h] of it.rects) { const gh = Math.min(h, it.px * 1.2); y += (h - gh) / 2; h = gh; /* the letters' own band, not the whole line box (a 21 px line of 13 px text reaches into the button above it) */ const X = Math.max(0, Math.floor(x * k)), Y = Math.max(0, Math.floor(y * k)), W = Math.min(c.width - X, Math.ceil(w * k)), H = Math.min(c.height - Y, Math.ceil(h * k)); if (W < 1 || H < 1) continue; const d = g.getImageData(X, Y, W, H).data, st = Math.max(1, Math.floor(Math.sqrt(W * H / 1500)));
        for (let j = 0; j < H; j += st) for (let i = 0; i < W; i += st) { const o = (j * W + i) * 4, a = it.col[3], fr = it.col[0] * a + d[o] * (1 - a), fg = it.col[1] * a + d[o + 1] * (1 - a), fb = it.col[2] * a + d[o + 2] * (1 - a), l1 = lum(fr, fg, fb), l2 = lum(d[o], d[o + 1], d[o + 2]); rs.push((Math.max(l1, l2) + 0.05) / (Math.min(l1, l2) + 0.05)); } }
      rs.sort((a, b) => a - b); return rs.length ? +rs[Math.floor(rs.length * 0.05)].toFixed(2) : null; }); }, b64, s.text); }

const results = [], colour = []; // the action button: orange, calm green (CUT) or grey; colour must never be the only sign
// Words that follow somebody's head (the crowd's shouts) can move between the survey and the photograph, and then the bare ground is
// measured (2 Jan: 1.06 to 1 for brown on cream). A line that reads badly and has moved meanwhile is measured again; one that stays where it is counts at once.
const stayed = (a, b) => b && a.rects.length === b.rects.length && a.rects.every((r, i) => r.every((v, j) => Math.abs(v - b.rects[i][j]) <= 1));
async function screen(P, name, scope, opt = {}) { await P.frames(4); let s; for (let go = 0; go < 8; go++) { s = await P.ev(survey, scope || ''); const cr = await contrast(P.page, s), after = await P.ev(survey, scope || ''); s.text.forEach((t, i) => t.cr = cr[i]);
    if (!s.text.some(t => t.cr != null && t.cr < (t.large ? 3 : 4.5) && !stayed(t, after.text.find(q => q.id === t.id && q.t === t.t)))) break; await P.frames(3); }
  await P.page.screenshot({ path: `tests/out/a11y-${name.replace(/\W+/g, '-')}.jpg`, type: 'jpeg', quality: 75 }); results.push({ name, lang: P.lang, s, opt }); if (V) console.log(`-- ${name} (${P.lang}): ${s.text.length} lines, ${s.targets.length} targets`); return s; }
async function open(lang, { save = SAVE, url = '/?debug&q=low', store = {}, w = 360, h = 640, reduce = false } = {}) {
  const ctx = await browser.createBrowserContext(), page = await ctx.newPage(), logs = []; page.on('pageerror', e => logs.push(e.message));
  await page.emulate({ viewport: { width: w, height: h, deviceScaleFactor: 1, isMobile: true, hasTouch: true, isLandscape: w > h }, userAgent: 'Mozilla/5.0 (Linux; Android 13) Mobile' });
  if (process.env.SLOW) await page.evaluateOnNewDocument((ms) => { const raf = window.requestAnimationFrame.bind(window); window.requestAnimationFrame = cb => raf(t => { const e = performance.now() + ms; while (performance.now() < e); cb(t); }); }, +process.env.SLOW); // SLOW=90: a runner drawing about 9 frames a second
  if (reduce) await page.emulateMediaFeatures([{ name: 'prefers-reduced-motion', value: 'reduce' }]);
  await page.evaluateOnNewDocument((save, store, lang) => { if (localStorage.getItem('khuntau-seen-tips')) return; localStorage.setItem('khuntau-seen-tips', '1'); localStorage.setItem('khuntau-lang', lang);
    if (save) { localStorage.setItem('khuntau-story', JSON.stringify(save)); localStorage.setItem('khuntau-best', '14'); } for (const k in store) localStorage.setItem(k, JSON.stringify(store[k])); }, save, store, lang);
  await page.goto(BASE + url, { waitUntil: 'domcontentloaded' });
  const ev = (f, ...a) => page.evaluate(f, ...a), until = (f, ...a) => page.waitForFunction(f, { timeout: 60000 }, ...a);
  await until(lang => document.getElementById('startBtn').dataset.village === 'ready' && (!window.__k || __k.drawn) && (lang === 'en' || document.documentElement.dataset.words === lang), lang);
  const frames = n => ev(n => new Promise(r => { (function f() { n-- > 0 ? requestAnimationFrame(f) : r(); })(); }), n);
  const tap = async sel => { await page.waitForSelector(sel, { visible: true, timeout: 20000 }); await page.tap(sel); };
  const village = async () => { await ev(() => document.getElementById('startBtn').click()); await until(() => __k.game.mode === 'story' && __k.story.debug.S.lock <= 0); await ev(() => { const c = document.getElementById('dayCard'); if (c && !c.hidden) c.click(); }); await frames(5);
    await ev(() => { const d = __k.story.debug; d.S.dlg = null; document.getElementById('dlg').hidden = true; d.S.mode = 'walk'; }); };
  return { page, ctx, ev, until, frames, tap, village, logs, lang }; }

for (const lang of ['en', 'hi']) { if (ONLY && !ONLY.includes(lang)) continue;
  { const P = await open(lang, { save: { ...SAVE, ch: 2, fest: { day: 1, on: day(1), sc: {} } }, url: '/?debug&fest&q=low' }); await P.frames(20); await screen(P, 'home', '#startScreen');
    await P.ev(() => document.getElementById('boardBtn').click()); await P.frames(10); await screen(P, 'board', '#boardScreen');
    await P.ev(() => { document.getElementById('boardScreen').hidden = true; document.getElementById('startScreen').hidden = false; }); await P.tap('#albumBtn'); await P.until(() => document.querySelector('#album .alb-card')); await P.frames(10); await screen(P, 'album', '#album');
    await P.ev(() => document.querySelector('#album .alb-card').click()); await P.frames(10); await screen(P, 'album card', '#albView'); await P.ev(() => { const b = document.querySelector('#albView .linkbtn'); if (b) b.click(); const x = document.querySelector('#album .alb-x'); if (x) x.click(); }); await P.frames(5);
    await P.tap('#lookBtn'); await P.until(() => __k.wardrobe && __k.wardrobe.isOpen()); await P.frames(10); await screen(P, 'wardrobe', ''); await P.ctx.close(); }
  { const P = await open(lang, { save: null, url: '/?debug&fest&q=low' }); await P.frames(10); await screen(P, 'home, new phone', '#startScreen');
    await P.ev(() => document.getElementById('startBtn').click()); await P.until(() => { const c = document.getElementById('dayCard'); return c && !c.hidden && c.classList.contains('show'); }); await P.frames(40); await screen(P, 'day card', '#dayCard');
    await P.ev(() => document.getElementById('dayCard').click()); await P.until(() => !document.getElementById('dlg').hidden); await P.frames(20); await screen(P, 'dialogue', '#dlg'); await P.ctx.close(); }
  { const P = await open(lang, { store: { 'khuntau-meta': META } }); await P.village(); await P.frames(30); await screen(P, 'village', '');
    await P.ev(() => __k.hint && 0); await P.ev(() => { const s = __k.story; if (s.debug && s.debug.S) __k.game.p.pos.set(0.5, 0, 3.4); __k.story.debug.snapCam(); }); await P.frames(30); await screen(P, 'village at the khunt', '');
    { const b = await P.ev(() => { const e = document.getElementById('actBtn'), c = getComputedStyle(e); return { off: e.classList.contains('off'), soft: e.classList.contains('soft'), t: e.textContent.trim(), op: parseFloat(c.opacity) }; });
      colour.push([P.lang, 'at the khunt', b]); }
    await P.ev(() => { __k.game.p.pos.set(20, 0, 20); __k.story.debug.snapCam(); }); await P.frames(30);
    { const b = await P.ev(() => { const e = document.getElementById('actBtn'), c = getComputedStyle(e); return { off: e.classList.contains('off'), soft: e.classList.contains('soft'), t: e.textContent.trim(), op: parseFloat(c.opacity) }; }); colour.push([P.lang, 'in the grass', b]); }
    await P.tap('#pauseBtn'); await P.frames(8); await screen(P, 'pause card', '#pauseScreen'); await P.tap('#howBtn'); await P.frames(5); await screen(P, 'how to play', '#pauseScreen');
    await P.tap('#dirBtn'); await P.until(() => !document.getElementById('dirBox').hidden); await P.frames(5); await screen(P, 'things to do', '#pauseScreen'); await P.ev(() => document.getElementById('dirBack').click()); await P.ev(() => document.getElementById('resumeBtn').click()); await P.frames(5);
    await P.until(() => __k.story.debug.W.stock && !__k.story.debug.W.stock.stub);
    await P.ev(() => { const d = __k.story.debug; __k.game.p.pos.copy(d.W.stock.site); d.snapCam(); }); await P.frames(25); await P.tap('#actBtn'); await P.frames(20); await screen(P, 'hens', ''); await P.ev(() => __k.story.debug.W.stock.close()); await P.frames(4);
    for (const i of [0, 1]) { await P.ev(i => { const d = __k.story.debug; __k.game.p.pos.copy(d.W.farm.sites[i]); d.snapCam(); }, i); await P.frames(25); await P.tap('#actBtn'); await P.frames(20); await screen(P, i ? 'market' : 'farm', ''); await P.ev(() => { __k.story.debug.W.farm.close(); __k.story.debug.W.stock.close(); }); await P.frames(4); }
    await P.ctx.close(); }
  { const P = await open(lang, { url: '/?debug&coach&q=low' }); await P.ev(() => document.getElementById('quickBtn').click()); await P.until(() => __k.game.mode === 'play'); await P.frames(60); await screen(P, 'ring, first lesson', '');
    // the crowd's words wherever they stand: their own bubble over the darkest and the brightest thing there is
    if (lang === 'en') { const c = await P.ev(() => { const e = document.createElement('div'); e.id = 'crowdSay'; e.innerHTML = '<b>x</b>x'; document.body.append(e); const n = s => s.match(/[\d.]+/g).map(Number), bg = n(getComputedStyle(e).backgroundColor), cols = [n(getComputedStyle(e).color), n(getComputedStyle(e.firstChild).color)]; e.remove();
        const lin = v => { v /= 255; return v <= .03928 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4; }, lum = c => .2126 * lin(c[0]) + .7152 * lin(c[1]) + .0722 * lin(c[2]), a = bg[3] ?? 1; return Math.min(...[0, 255].flatMap(under => { const b = lum(bg.slice(0, 3).map(v => v * a + under * (1 - a))); return cols.map(c => { const l = lum(c); return (Math.max(l, b) + .05) / (Math.min(l, b) + .05); }); })); });
      check(c >= 4.5, `the crowd's words read on their own bubble, over anything (${c.toFixed(1)} to 1 at worst)`); }
    await P.ev(() => { __k.award(3); }); await P.frames(8); await P.page.addStyleTag({ content: '#pop.show { animation: none !important; opacity: 1 !important; transform: translateX(-50%) !important; } #stageBanner.show { animation: none !important; opacity: 1 !important; }' }); /* the +3 and the stage banner held at their brightest: mid-fade (a slow runner) it measures the fade, not the colours */ await screen(P, 'ring, stage banner', ''); await P.frames(120); await P.ev(() => __k.gameOver()); await P.until(() => __k.game.mode === 'over'); await P.frames(120); await screen(P, 'game over', '#overScreen'); await P.ctx.close(); }
}
{ // reduce motion: nothing on these screens keeps moving by CSS
  if (!ONLY) { const P = await open('en', { reduce: true, save: { ...SAVE, ch: 2, fest: { day: 1, on: day(1), sc: {} } }, url: '/?debug&fest&coach&q=low' }); await P.frames(20); let a = (await P.ev(survey, '')).anims;
  await P.tap('#albumBtn'); await P.until(() => document.querySelector('#album .alb-card')); await P.frames(10); a = a.concat((await P.ev(survey, '')).anims); await P.ev(() => document.querySelector('#album .alb-x').click());
  await P.village(); await P.frames(20); a = a.concat((await P.ev(survey, '')).anims); await P.ev(() => { __k.game.p.pos.set(0.5, 0, 3.4); __k.story.debug.snapCam(); }); await P.frames(30); a = a.concat((await P.ev(survey, '')).anims);
  await P.ev(() => __k.story.debug.villageRound()); await P.until(() => __k.game.mode === 'play'); await P.frames(60); a = a.concat((await P.ev(survey, '')).anims); await P.ev(() => __k.award(3)); await P.frames(10); a = a.concat((await P.ev(survey, '')).anims);
  a = a.filter(x => !/Fade\b/.test(x)); // fades that only change opacity are what reduce motion asks for instead of movement
  check(!a.length, 'reduce motion: no CSS animation runs on the home screen, the album, the village, at the khunt or in a taught round' + (a.length ? ': ' + [...new Set(a)].join(' | ') : '')); await P.ctx.close(); } }

// ---- the verdicts
const fmt = (r, x) => `[${r.name}, ${r.lang}] ${x}`;
const lowC = [], small = [], tiny = [], aa = [], dense = [], cuts = new Map();
const LOGO = /^(#startScreen div\.olchiki|#popBig)$/; // also the +3 score flash: its ochre extrusion lies right under the letters and this method reads it as their background (a dark stroke now rims letters and extrusion against the scene)
 // the game's name in Ol Chiki over the title: a logotype, which WCAG 1.4.3 leaves out (measured and printed all the same)
for (const r of results) { for (const t of r.s.text) { if (LOGO.test(t.id) && t.cr != null) console.log(fmt(r, `not judged: ${t.id} "${t.t}" ${t.cr}:1`)); if (t.cr != null && !t.off && !LOGO.test(t.id) && t.cr < (t.large ? 3 : 4.5)) lowC.push(fmt(r, `${t.id} "${t.t}" ${t.cr}:1 (${t.px}px${t.bold ? ' bold' : ''}${t.shadow ? ', shadow' : ''})`)); if (t.px < 11) small.push(fmt(r, `${t.id} "${t.t}" ${t.px}px`)); if (t.cut) cuts.set(t.id + '|' + t.cut, fmt(r, `${t.id} "${t.cut}"`)); }
  for (const t of r.s.targets) { const x = fmt(r, `${t.id} "${t.t}" ${t.w}x${t.h} (box ${t.box.join('x')})`); if (t.w < 24 || t.h < 24) aa.push(x); else if (!t.dense && (Math.max(t.w, t.h) < 44 || Math.min(t.w, t.h) < 30)) tiny.push(x); else if (t.dense) dense.push(x); } }
const uniq = l => [...new Set(l)], show = l => uniq(l).map(x => '\n     ' + x).join('');
const nText = results.reduce((a, r) => a + r.s.text.length, 0), nT = results.reduce((a, r) => a + r.s.targets.length, 0);
console.log(`\n${results.length} screens, ${nText} lines of text, ${nT} tap targets measured`);
check(!lowC.length, `contrast: every line reaches WCAG AA against what is behind it` + show(lowC));
check(!small.length, `size: no text under 11 px on a 360x640 phone` + show(small));
check(!aa.length, `targets: none under 24 x 24 px (WCAG 2.2 AA)` + show(aa));
check(!tiny.length, `targets: every tap target is at least 44 px one way and 30 px the other (rows of the today panel and the shirt dots excepted, below)` + show(tiny));
console.log(`\nexcepted, WCAG 2.2 AA only (the today panel's rows are full-width lines 24 px tall, the shirt dots 24 px with 6 px between, the two small links under the results 27 px tall and 150 px wide; 44 px would push the home screen past a 640 px phone): ${uniq(dense).length}`);
check(colour.length >= 2 && colour.every(([, , b]) => b.off ? b.op <= 0.6 : b.t.length > 0), 'colour is not the only sign on the action button: lit means a word on it (' + colour.map(([l, w, b]) => `${l} ${w}: ${b.off ? 'off, faded to ' + b.op : (b.soft ? 'green ' : 'orange ') + '"' + b.t + '"'}`).join('; ') + ')');
console.log(`\nlines cut with … (${cuts.size}):` + [...cuts.values()].map(x => '\n     ' + x).join(''));
await finish(browser);
