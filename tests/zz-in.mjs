// temporary (claude/elegant-noether-zj5n02 only): is the picture indoors the same from draw to draw? old code against new
import puppeteer from 'puppeteer'; import fs from 'fs';
const [port, q, tag] = process.argv.slice(2);
const browser = await puppeteer.launch({ protocolTimeout: 180000, args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--no-sandbox', '--mute-audio'] });
const pg = await browser.newPage(); await pg.emulate({ viewport: { width: 390, height: 780, deviceScaleFactor: 1, isMobile: true, hasTouch: true }, userAgent: 'Mozilla/5.0 (Linux; Android 13) Mobile' });
await pg.evaluateOnNewDocument(() => { localStorage.setItem('khuntau-story', JSON.stringify({ ch: 3, painted: [1, 1, 1], chosen: 1, oiled: 1, garland: 1 })); });
await pg.goto(`http://127.0.0.1:${port}/?debug&q=${q}`, { waitUntil: 'domcontentloaded' });
await pg.waitForFunction(() => window.__k && document.getElementById('startBtn').dataset.village === 'ready' && __k.drawn, { timeout: 160000 });
await pg.evaluate(() => document.getElementById('startBtn').click()); await pg.waitForFunction(() => __k.game.mode === 'story' && __k.story.debug.S.lock <= 0 && !__k.story.debug.W.routes.stub, { timeout: 160000 });
await pg.evaluate(() => { const d = __k.story.debug; d.S.dlg = null; document.getElementById('dlg').hidden = true; __k.game.p.pos.set(0, 0, 13); d.snapCam(); d.enterHouse(); });
await pg.waitForFunction(() => __k.story.area() === 2 && __k.story.debug.S.lock <= 0 && __k.game.p.pos.y < -10 && document.getElementById('fade').style.opacity !== '1', { timeout: 60000 });
await new Promise(r => setTimeout(r, 1500));
const r = await pg.evaluate(() => { const c = __k.awayCull, r = __k.renderer, d = __k.story.debug, out = { offOn: 0, offOff: 0, onOn: 0, n: 0, box: null, max: 0 };
  const px = () => { const gl = r.getContext(), w = gl.drawingBufferWidth, h = gl.drawingBufferHeight, a = new Uint8Array(w * h * 4); gl.readPixels(0, 0, w, h, gl.RGBA, gl.UNSIGNED_BYTE, a); return { a, w, h }; };
  const cmp = (A, B) => { let n = 0; for (let i = 0; i < A.a.length; i++) { const v = Math.abs(A.a[i] - B.a[i]); if (v) { n++; out.max = Math.max(out.max, v); const p = i >> 2, x = p % A.w, y = A.h - 1 - (p / A.w | 0), b = out.box = out.box || [1e9, 1e9, 0, 0]; b[0] = Math.min(b[0], x); b[1] = Math.min(b[1], y); b[2] = Math.max(b[2], x); b[3] = Math.max(b[3], y); } } return n ? 1 : 0; };
  for (let k = 0; k < 12; k++) { d.S.camYaw = k * Math.PI / 2 + 0.3; d.snapCam(); __k.scene.updateMatrixWorld(true); __k.farCull.t = 0; __k.draw(); __k.farCull.t = performance.now() + 1e9;
    c.off = true; __k.draw(); const a = px(); __k.draw(); const a2 = px(); c.off = false; c.area = 0; __k.draw(); const b = px(); __k.draw(); const b2 = px(); if (!out.pic) out.pic = r.domElement.toDataURL(); out.n++; out.offOn += cmp(a, b); out.offOff += cmp(a, a2); out.onOn += cmp(b, b2); }
  out.sari = __k.crowd.filter(c => c.mats.Sari && c.wrap.visible && c.wrap.position.y < -10).length; return out; });
fs.writeFileSync(`tests/out/in-${tag}.png`, Buffer.from(r.pic.split(',')[1], 'base64')); delete r.pic; console.log('RESULT', tag, JSON.stringify(r)); await browser.close();
