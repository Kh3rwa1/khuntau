// Khuntau service worker: keeps the game on the phone so solo play works offline, and sends the daily reminder.
// The page itself is always fetched fresh when there is a connection, so updates show at once.
const VERSION = '53ea2caff5';
const CACHE = 'khuntau-' + VERSION;
const FILES = [ "/audio/bellow.mp3", "/audio/bells.mp3", "/audio/bonk.mp3", "/audio/cheer1.mp3", "/audio/cheer2.mp3", "/audio/clap.mp3", "/audio/cough-f.mp3", "/audio/cough-m.mp3", "/audio/couple.mp3", "/audio/gallop.mp3", "/audio/highfive.mp3", "/audio/hit.mp3", "/audio/intro.mp3", "/audio/khuntau.mp3", "/audio/punch.mp3", "/audio/r-bleat.mp3", "/audio/r-chirp.mp3", "/audio/r-chop.mp3", "/audio/r-cicada.mp3", "/audio/r-cluck.mp3", "/audio/r-cowbell.mp3", "/audio/r-crackle.mp3", "/audio/r-door.mp3", "/audio/r-farDog.mp3", "/audio/r-flop.mp3", "/audio/r-flutter.mp3", "/audio/r-frog.mp3", "/audio/r-gasp.mp3", "/audio/r-groan.mp3", "/audio/r-gulp.mp3", "/audio/r-laugh.mp3", "/audio/r-munch.mp3", "/audio/r-ooh.mp3", "/audio/r-plop.mp3", "/audio/r-quack.mp3", "/audio/r-rooster.mp3", "/audio/r-rustle.mp3", "/audio/r-snore.mp3", "/audio/r-splash.mp3", "/audio/r-step1.mp3", "/audio/r-step2.mp3", "/audio/r-step3.mp3", "/audio/r-step4.mp3", "/audio/r-thud.mp3", "/audio/r-twang.mp3", "/audio/snap.mp3", "/audio/snort.mp3", "/audio/v-elder.mp3", "/audio/v-gogo.mp3", "/audio/v-m1.mp3", "/audio/v-m2.mp3", "/audio/v-majhi.mp3", "/audio/v-w1.mp3", "/audio/v-w2.mp3", "/audio/w-bear.mp3", "/audio/w-bigsplash.mp3", "/audio/w-growl.mp3", "/audio/w-hiss.mp3", "/audio/w-howl.mp3", "/audio/w-paddle.mp3", "/audio/w-roar.mp3", "/audio/w-snarl.mp3", "/audio/w-snarlcat.mp3", "/audio/w-yelp.mp3", "/audio/whoosh.mp3", "/fonts/baloo-2-devanagari.woff2", "/fonts/baloo-2-latin-ext.woff2", "/fonts/baloo-2-latin.woff2", "/fonts/fonts.css", "/fonts/noto-sans-ol-chiki-latin-ext.woff2", "/fonts/noto-sans-ol-chiki-latin.woff2", "/fonts/noto-sans-ol-chiki-ol-chiki.woff2", "/fonts/rubik-dirt-latin-ext.woff2", "/fonts/rubik-dirt-latin.woff2", "/icon-192.png", "/icon-512.png", "/icon-maskable-512.png", "/index.html", "/jaher.js", "/jaher-fight.js", "/jaher-world.js", "/manifest.webmanifest", "/courtyard.js", "/ride-physics.js", "/vendor/rapier/rapier-0.19.3.js", "/vendor/rapier/LICENSE.txt", "/rides.js", "/farm.js", "/seasons.js", "/season-cycle.js", "/almanac.js", "/economy.js", "/house.js", "/interior.js", "/rooms.js", "/visits.js", "/routes.js", "/gatherings.js", "/weather.js", "/soundscape.js", "/recordings.js", "/games.js", "/sports.js", "/impacts.js", "/toss.js", "/beasts.js", "/boats.js", "/cart.js", "/outdoors.js", "/sculpt.js", "/wild.js", "/motion.js", "/story.js", "/director.js", "/effects.js", "/art/village-fx.png", "/surfaces.js", "/cattle.js", "/smooth.js", "/errands.js", "/supper.js", "/friendships.js", "/family.js", "/after-rain.js", "/events.js", "/event-art.js", "/people.js", "/growth.js", "/life.js", "/creatures.js", "/routines.js", "/talk.js", "/album.js", "/photo.js", "/words.js", "/social.js", "/together.js", "/saved-village.js", "/measurements.js", "/livestock.js", "/wardrobe.js", "/today.js", "/daybull.js", "/art/murals.json", "/art/nb/sky.webp", "/art/nb/floor.webp", "/art/nb/plaster.webp", "/art/nb/earth.webp", "/art/nb/tiles.webp", "/art/nb/treeline.webp", "/art/nb/grass.webp", "/art/nb/fields.webp", "/art/nb/paddy.webp", "/art/nb/thatch.webp", "/art/nb/hills.webp", "/art/nb/leaves.webp", "/art/nb/bark.webp", "/art/chars.webp", "/art/people.webp", "/art/murals.webp", "/art/face-gogo.webp", "/art/face-majhi.webp", "/art/face-elder.webp", "/art/card.webp", "/art/day1.webp", "/art/day2.webp", "/art/day3.webp", "/art/day4.webp", "/art/day5.webp", "/art/finds.webp", "/art/complete.webp", "/models/bull.json", "/models/woman.json", "/models/cow.json", "/models/man.json", "/models/wear.json", "/models/faces.json", "/models/elder.json", "/vendor/three/build/three.module.min.js", "/vendor/three/examples/jsm/loaders/GLTFLoader.js", "/vendor/three/examples/jsm/utils/BufferGeometryUtils.js", "/vendor/three/examples/jsm/utils/SkeletonUtils.js", "/voices.js"];

// Versioned engine files never change at the same URL. Keep the offline
// copy across game updates and avoid downloading it again on every ride.
const immutable = path => path.startsWith('/vendor/rapier/rapier-');

// The host answers /index.html with a redirect to /. A response that came through a redirect cannot be given to a
// page navigation (the browser shows an error), so the saved page is re-wrapped as a plain response.
const clean = async (r) => r && r.redirected ? new Response(await r.blob(), { status: r.status, statusText: r.statusText, headers: r.headers }) : r;
self.addEventListener('install', (e) => {
  e.waitUntil((async () => {
    const c = await caches.open(CACHE);
    // one by one, so a single failed file doesn't stop the rest from being saved
    await Promise.all(FILES.map(async f => {
      try {
        const saved = immutable(f) && await caches.match(f);
        if (saved) await c.put(f, saved);
        else await c.add(new Request(f, { cache: 'reload' }));
      } catch (_) {} // the next visit can fill in a missed asset
    }));
    await c.put('/', await clean((await c.match('/index.html')) || await fetch('/')));
    self.skipWaiting();
  })());
});
self.addEventListener('activate', (e) => e.waitUntil((async () => {
  for (const k of await caches.keys()) if (k.startsWith('khuntau-') && k !== CACHE) await caches.delete(k);
  await self.clients.claim();
})()));

self.addEventListener('fetch', (e) => {
  const req = e.request, url = new URL(req.url);
  if (req.method !== 'GET' || url.origin !== location.origin) return;            // nothing from other sites
  if (url.pathname.startsWith('/api/') || url.pathname.startsWith('/ws/') || url.pathname === '/turn' || url.pathname === '/sw.js') return; // live data never cached
  // other pages (stats, privacy) are their own pages: network first, saved under their own path. Before, any
  // navigation counted as the home page, so opening /stats.html replaced the saved offline copy of the game.
  const other = req.mode === 'navigate' && /^\/(stats|privacy)(\.html)?$/.test(url.pathname);
  if (other) { e.respondWith(caches.open(CACHE).then(c => fetch(req).then(r => { if (r.ok && r.status === 200) c.put(url.pathname, r.clone()); return r; }).catch(async () => (await clean(await c.match(url.pathname))) || Response.error()))); return; }
  const page = req.mode === 'navigate' || url.pathname === '/' || url.pathname === '/index.html';
  if (page || ['/cart.js', '/sculpt.js', '/beasts.js', '/wild.js', '/boats.js', '/voices.js', '/daybull.js', '/jaher.js', '/jaher-fight.js', '/jaher-world.js', '/outdoors.js', '/creatures.js', '/motion.js', '/story.js', '/director.js', '/effects.js', '/errands.js', '/supper.js', '/friendships.js', '/family.js', '/after-rain.js', '/events.js', '/event-art.js', '/people.js', '/growth.js', '/life.js', '/routines.js', '/courtyard.js', '/ride-physics.js', '/rides.js', '/farm.js', '/seasons.js', '/season-cycle.js', '/almanac.js', '/house.js', '/interior.js', '/rooms.js', '/visits.js', '/surfaces.js', '/cattle.js', '/smooth.js', '/routes.js', '/gatherings.js', '/weather.js', '/soundscape.js', '/recordings.js', '/games.js', '/sports.js', '/impacts.js', '/toss.js', '/words.js', '/social.js', '/together.js', '/saved-village.js', '/measurements.js', '/livestock.js', '/wardrobe.js', '/today.js'].includes(url.pathname)) {
    // the page and gameplay modules: network first, so a fresh page always gets the matching fresh story.js
    // (cache-first story.js could pair a new page with old code after a deploy); saved copy when offline or very slow
    e.respondWith((async () => {
      const c = await caches.open(CACHE), key = page ? '/' : url.pathname;
      try {
        const net = await Promise.race([fetch(req), new Promise((_, rej) => setTimeout(() => rej(new Error('slow')), 4000))]);
        if (net.ok) c.put(key, net.clone());
        return net;
      } catch (err) { return (await clean(await c.match(key))) || (page && await clean(await c.match('/index.html'))) || Response.error(); }
    })());
    return;
  }
  // everything else (models, sounds, fonts, three.js): saved copy first, refreshed quietly in the background
  e.respondWith((async () => {
    const c = await caches.open(CACHE), hit = await c.match(req, { ignoreSearch: true });
    if (hit && immutable(url.pathname)) return hit;
    const refresh = fetch(req).then(r => { if (r.ok && r.status === 200) c.put(req, r.clone()); return r; }).catch(() => null);
    if (hit) { e.waitUntil(refresh); return hit; }
    return (await refresh) || Response.error();
  })());
});

self.addEventListener('push', (e) => {
  e.waitUntil((async () => {
    // the page left a line for each of the coming evenings, in the player's language (leaveNote() in index.html); the board only when there is none
    let body = 'The bull is waiting at the khunt.', title = 'Sohrai';
    try { const day = new Date(Date.now() + 5.5 * 3600e3).toISOString().slice(0, 10), r = await (await caches.open('sohrai-note')).match('/note'), line = r && (await r.json()).find(l => l.day === day);
      if (line) { title = line.title; body = line.text; }
      else { const d = await (await fetch('/api/board')).json(); if (d.top && d.top[0]) body = `${d.top[0].n} leads today with ${d.top[0].p}. Can you beat it?`; }
    } catch (err) {}
    await self.registration.showNotification(title, { body, icon: '/icon-192.png', badge: '/icon-192.png', tag: 'khuntau-daily', renotify: true, data: { url: '/?src=rem' } });
  })());
});
self.addEventListener('notificationclick', (e) => {
  e.notification.close();
  e.waitUntil((async () => {
    const all = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
    for (const c of all) if ('focus' in c) return c.focus();
    return self.clients.openWindow('/?src=rem');
  })());
});
