# Developing Sohrai

[Project](../README.md) · [Player guide](PLAY.md) · [Changes](../CHANGELOG.md)

## Local setup

Use Node.js 22, npm and Git. The lockfile pins Puppeteer and Wrangler. Puppeteer downloads a browser during installation. If you supply Chromium yourself, set `PUPPETEER_EXECUTABLE_PATH` to its executable.

```sh
git clone https://github.com/Kh3rwa1/khuntau.git
cd khuntau
npm ci
npm run dev
```

Open [localhost:8787](http://localhost:8787) for the complete local game. Wrangler serves the files under `public/` and starts local Durable Objects. For solo work, `npm run serve` starts a static server at [localhost:8791](http://localhost:8791).

Use `/?debug&q=low` locally for the browser test hooks and the low graphics tier. Add `&fest` to exercise the real-day story gates in debug mode. Use a separate browser profile for test saves.

## Where to make changes

| Area | Entry points |
| --- | --- |
| Rendering, input, game loop and menus | [public/index.html](../public/index.html) |
| Five-day story, objectives and dialogue | [story.js](../public/story.js) |
| Ring physics and reactions | [impacts.js](../public/impacts.js), [toss.js](../public/toss.js) |
| Animals, village interactions and bikes | [life.js](../public/life.js), [errands.js](../public/errands.js), [friendships.js](../public/friendships.js), [family.js](../public/family.js), [growth.js](../public/growth.js), [courtyard.js](../public/courtyard.js), [rides.js](../public/rides.js) |
| Sports and weather | [sports.js](../public/sports.js), [games.js](../public/games.js), [weather.js](../public/weather.js), [weather endpoint](../src/weather.js) |
| Crops, market prices, purchases and travel | [farm.js](../public/farm.js), [economy.js](../public/economy.js), [house.js](../public/house.js), [routes.js](../public/routes.js) |
| Neighbouring homes, workshops and shop interiors | [visits.js](../public/visits.js), [rooms.js](../public/rooms.js), [interior.js](../public/interior.js) |
| Village events and market decorations | [events.js](../public/events.js), [event-art.js](../public/event-art.js) |
| Village calendar, illustrations and seasonal landscape | [season-cycle.js](../public/season-cycle.js), [almanac.js](../public/almanac.js), [surfaces.js](../public/surfaces.js), [seasons.js](../public/seasons.js) |
| Festival activities | [gatherings.js](../public/gatherings.js) |
| Chat, photos and album | [talk.js](../public/talk.js), [photo.js](../public/photo.js), [album.js](../public/album.js) |
| WebSockets, rooms, scores and recovery codes | [src/worker.js](../src/worker.js), [wrangler.jsonc](../wrangler.jsonc) |
| Offline web and packaged Android game | [sw.js](../public/sw.js), [asset manifest tool](../tools/files-manifest.mjs), [android](../android) |

The village year uses `weekAt` from `season-cycle.js` for the Monday boundary in India. It shares the existing weekly contest clock. The order of `cycle` fixes ribbon bits and the indices used by the vegetation shaders. A festival completion saves its ribbon and any harvest-week progress alongside the stamp and farm balance. Crop deadlines are calculated at planting time. The browser test moves its own clock across four weeks without changing the host clock.

Live weather uses the Worker route `GET /api/weather?area=dumka` or `?area=nearby`. For a manual integration check run Wrangler and select Dumka in the village. Nearby needs Cloudflare geolocation metadata. A local emulator may assign a test location. Static serving has no weather endpoint. Tests supply weather fixtures and exercise the fallback without external access. The free [Open-Meteo API](https://open-meteo.com/en/terms) is for non-commercial use with attribution and request limits. Review those terms before changing distribution or scale.

Preserve existing `khuntau-*` storage keys and stable item IDs. Include a regression test when changing save data or coin transactions. For new player-facing text, include English and Hindi, then add a row to the [translation inventory](../design/santali-strings.csv). Leave unreviewed Santali translations blank for a speaker to supply.

## Profiles, rooms and translations

- `tests/recovery.mjs` uses local Wrangler. It restores two independent codes through the phone form and checks the score, level and identity after the reload. The profile write must survive outstanding callbacks from the previous account.
- `tests/wardrobe.mjs` checks the walking and seated meshes and keyboard selection. `tests/wardrobe-online.mjs` checks appearance codes in a room. Keep `LOOK_MAX` in the Worker in sync with the wardrobe fields. Unlocks are checked by the client, so the room cannot certify a player's progress.
- The room sends a presence receipt in its welcome message. A recent player can request a live count with a POST to `/api/rooms`. GET still lists open rooms. Old saved codes remain usable to join. The receipt changes when the last seat leaves. Never put receipts in links or count them as player IDs.
- Run `node tests/card-words.mjs` and `node tools/strings-audit.mjs` for the [translation inventory](../design/santali-review.md). Use `--review` on the audit to refresh the counts. Card templates accept named slots for values such as names and links.

## Run the suites

Keep both servers running in separate terminals. Each command starts one server.

```sh
npm run serve
```

```sh
npx wrangler dev --local --port 8787 --ip 127.0.0.1
```

In a third terminal run the suites sequentially. Set `SWGL=1` on a CPU-only Linux runner to match GitHub Actions.

```sh
export SWGL=1
npm test
npm run test:online
```

Browser tests write screenshots under `tests/out/`. The test servers listen on ports 8791 and 8787. Keep test traffic local. Online tests create room, score and save records.

| Focus | Command | Server |
| --- | --- | --- |
| Four-week cycle, farm rollover, festival rewards and calendar on a phone | `node tests/season-cycle.mjs && node tests/season-cycle-ui.mjs` | Static |
| Live reports, sky and fallback | `node tests/weather.mjs && node tests/live-weather.mjs && node tests/weather-ui.mjs` | Static |
| Villager deliveries, visits and movement | `node tests/neighbours.mjs && node tests/routines.mjs` | Static |
| Market prices, buyer milestones and villager trades | `node tests/market.mjs && node tests/neighbours.mjs` | None |
| Farm and produce market on a phone | `node tests/farm-ui.mjs && node tests/market-ui.mjs` | Static |
| Daily progression | `node tests/festival.mjs` | Static |
| Festival stamps and replay | `node tests/gatherings.mjs` | None |
| Festival phone playthrough | `HI=1 node tests/gatherings-ui.mjs` | Static |
| House and purchases | `node tests/house.mjs && node tests/house-ui.mjs` | Static |
| Delivery routes | `node tests/routes.mjs && node tests/routes-ui.mjs` | Static |
| Village errands, friendships and growth | `node tests/errands.mjs && node tests/friendships.mjs && node tests/family.mjs && node tests/family-ui.mjs && node tests/growth.mjs && node tests/errands-ui.mjs && node tests/growth-ui.mjs` | Static |
| Village event calendar, contributions and phone walkthrough | `node tests/events.mjs && node tests/events-ui.mjs` | Static |
| Farm and market | `node tests/farm.mjs && node tests/farm-ui.mjs` | Static |
| Home and activity directory | `node tests/menu.mjs` | Static |
| Loading and retry | `node tests/loadorder.mjs` | Static |
| Mobile orientation | `node tests/landscape.mjs` | Static |
| Offline cache | `node tests/offline.mjs` | Own test server |
| Two friends in the village | `LANDSCAPE=1 node tests/shared.mjs` | Worker |
| WebSocket protocol | `node tests/online.mjs` | Worker |

Set `LANDSCAPE=1` for the impacts, courtyard, rides and sports UI tests to check the 780 × 390 layout. The [web workflow](../.github/workflows/ci.yml) defines the release checks.

## Stories and shared activities

- `public/after-rain.js` uses the existing family journal, dialogue choices and marker. `meta.afterRain` contains the step, two original choices and optional `visits`, `lastVisit` and `dog` fields. Later visits use the same local calendar as the farm. New props load on demand. See `tests/after-rain.mjs` for all paths and a browser walkthrough.
- `src/together.js` runs inside one Room. `work` messages carry a command and sequence number. The room checks presence, location, turns, capacity and ownership. In regular rooms the inventory and album stay in memory until the room empties or a ring round starts. Shared work never pays into solo saves. Ordinary movement packets retain their existing format.
- `public/together.js` loads in a shared village. Home visits use four decoration indices. The room hides a quiet visitor but preserves a visit that has already reached the interior on the same socket. Closing a house revokes access even for a quiet guest. A disconnect always ends the visit. Only the room album’s metadata is broadcast. Viewing one photo requests its fixed 144 × 81 RGB565 image. Keep the maximum of eight. Never send device photos or storage keys.
- Run `node tests/together.mjs` for state transitions and `node tests/together-ui.mjs` against local Wrangler for the two-player walkthrough. Use separate browser contexts for each save.
- With `?fps`, read the frame rate, 95th percentile and worst frame interval in milliseconds over each one-second window. Use `node tools/measure.mjs --q low --only load --runs 3` for cold startup. Distinguish Play availability from a ready village and software rendering from a physical phone.

### Saved village lifecycle

The invitation is a random 128-bit value in the URL fragment. A separate 128-bit value identifies the author on this device. Both go to the Worker during the WebSocket handshake for `/ws/saved-village`. Never log handshake headers or include them in analytics. A saved village has a distinct Room object, no public listing and no short join code. Entries in `khuntau-saved-villages` stay out of profile backups. Removing a local entry also loses the authorship key.

Only the two project states, authors and eight most recent fixed-size game images with names are stored in Room SQLite. A storage alarm and a cold-start check clear them 30 days after the last change. Actions use the server clock. `node tests/saved-village.mjs` exercises SQLite, the expiry boundary and real local sockets. `node tests/saved-village-ui.mjs` exercises the phone flow against local Wrangler.

### Measurement and playtest

Run `node tools/measure.mjs --q low --only load --enter --runs 3` to include a tap on Play in a clean touch browser. The extra row measures elapsed time from navigation through a frame after the score display appears. The first-time route starts in the ring. Village readiness measures the separate story download and setup. Omit `--enter` for the original unattended load test. Use `--root` to compare a second public directory with identical settings. Software WebGL cannot establish frame delivery on a physical display.

With the static server running, `node tests/phone-polish.mjs` holds the story import through a real tap. It compares the same rendered pixels with and without tree culling, checks the daylight shadow batch, counts initial animation bindings and verifies the reach pose restores the sampled joints.

Open `/?bench&q=low` on the test phone. Play in the village and then the ring. Tap **Frame report** for up to 3,600 foreground frame intervals per scene, sample duration, FPS, p95, worst interval, stalls over 100 ms and time to Play and village readiness. Pause and background gaps do not count. Use Android Back to close the report. Reload to clear samples. Record the device, browser version, date, conditions, build, location and any input stalls alongside the figures. Keep developer sessions isolated from player saves. The report does not upload samples. Bench and test visits suppress activity counts. Public debug and automated browser visits also skip them.

On `/stats.html`, the next-day rate uses new storage-enabled browsers counted by `u.new` and their once-only `u.back` on the following India date. Both dates must be complete with daily counts. Empty or inconsistent cohorts are excluded. A missing row cannot substitute for a day of zero returns. Use the 14-day view for a full week with follow-up. The fresh-card ratio compares visits showing a newly earned card with those where native sharing resolved on that card. Taps, cancellations and fallbacks are separate. Multiple actions of the same type in one visit count once. Delivery, people behind devices, offline gaps and cleared storage remain unknown. Collect a fresh week after rollout.

The device report records milliseconds from the first Play tap to a chapter advance, festival day completion or pitha pickup. An unfinished attempt has a null time. This field is separate from the broader historical activity counts. Optional questions record device category, where the player got stuck, whether they noticed a neighbour remembering them and any language or scenery concerns. **Copy report** puts the JSON on the local clipboard. Reloading clears the page sample. All answers stay on the device. With permission, record each result alongside the phone model, build, graphics tier, network and any timeout. Keep incomplete runs in the sample.

Run `node tools/playtest-summary.mjs reports/*.json` on consented copies from one build and test window. Count one report per session. Exact duplicate JSON is ignored. Multiple distinct snapshots from one session can still inflate counts. Report counts are observations and device categories are self-reported. Each Galaxy A34 sample keeps both scenes and their individual frame spikes. Keep missing scenes and skipped answers unknown. Record real device details and ask Santal reviewers for permission to document feedback and corrections separately.

### Supper and football checks

Use `node tests/supper.mjs` for contact maths, interrupted storage, daily limits and invitation handoffs. With the static server running, use `node tests/supper-ui.mjs` for football, the book, a home visit and a market sale in landscape. The new local data lives under `khuntau-meta.suppers`. The farm commits stock, sale income and guest memories together. The guest shares the village costume factory and leaves when the household closes.

### Return visits and startup measurements

- `tests/neighbours.mjs` follows an unprompted trip through the real scheduler, including a rain delay. `tests/supper.mjs` covers previous saves, the local day boundary, storage failures and repeated choices. The guest’s last meal day lives in `suppers.guests`. The walker’s entry in `bonds` records the last meal they returned, their last trip and a three-bit set of shared destinations. The save contains no actors.
- `tests/courtyard.mjs` checks the pot tipping, the second contact, the pieces and the repair action. `tests/physics.mjs` tests the complete dismount path and blocked exits. Both use the existing test commands.
- Run `node tools/measure.mjs --q low --only load --enter --runs 3` on both checkouts. The ring benchmark waits for the loading painting to go and the HUD to become visible, then samples the next animation frame. Times taken by the older HUD-only observer can be early. Compare fresh runs on the same host. Software rendering gives no phone FPS result.
- For a voluntary phone playtest, add `&build=abcdef1` to the bench URL with the actual Git commit prefix. The local report includes time from navigation and from the first tap to frame submission. The browser benchmark waits for a paint opportunity. Neither measures physical display latency. The summary rejects conflicting build labels and counts missing timings separately. Keep unlabelled copies apart. Help and intent to replay are self-reported. Use the complete-day cohorts for observed returns.

### Weekly reports

The seven-day section on the numbers page always ends yesterday in India. Daily totals include only days with a recorded device count. Eligible cohorts need both dates inside the week. Missing days display as unknown. Avoid combining these figures with volunteered test reports or treating them as verified individual players.

Observe three first-time players doing Day 1 without coaching. Record elapsed time to their first meaningful action, timeouts, prompts they could not follow and the first place they asked for help. Keep the cultural review separate in `design/culture-review.md`.

## Villager routines and gestures

- `public/routines.js` reserves places and assigns work. Water runs share a start time and release both reservations on interruption. Each worker walks home independently. The visual pump action in `public/story.js` yields to a player or a friend and never changes the bucket state.
- `public/motion.js` restores the last frame’s joint rotations before the mixer runs. After the mixer, hands target the rendered load or pump lever. Passing nods and glances leave pathfinding and foot speed alone.
- `public/routes.js` keeps a single attendant behind each outdoor stall. The handover follows a successful save. `public/rooms.js` reuses the host for each visit, and `public/visits.js` identifies the speaker during a conversation.
- Run `node tests/neighbours.mjs` for scheduling. With the static server running, use `node tests/routines.mjs`, `node tests/motion.mjs`, `node tests/voices.mjs`, `node tests/routes-ui.mjs` and `node tests/visits-ui.mjs` for the rendered characters and interactions.

## Ride and ring physics

- [ride-physics.js](../public/ride-physics.js) loads [Rapier](https://github.com/dimforge/rapier.js) on first mount. The service worker saves it with the offline copy. The local file `public/vendor/rapier/rapier-0.19.3.js` is the unmodified `package/rapier.mjs` from `npm pack @dimforge/rapier3d-compat@0.19.3` (Dimforge, [Apache 2.0](../public/vendor/rapier/LICENSE.txt)). The file has SHA-256 `bce2c762b440101ebf8cbff038a71fe1884488becd0a53b9a7c0a7e3daf13a2b`. Its embedded WebAssembly works without a CDN or a separate loader.
- Distances use metres on the XZ plane. Bike contacts use the closest points along the axle segments. Analytic contact and a preset fall cover startup or unavailable WebAssembly. During a hard impact, short-lived Rapier worlds step at 120 Hz for the tipping bike and nine rider joints. Reduced motion skips the animated falls. The driver owns their rider. Remote vehicles are obstacles and receive no new packets.
- [impacts.js](../public/impacts.js) sweeps the lowered head against the khunt and clears the full animal footprint when turning. The Worker and solo game use the same functions. Keep the engine out of room simulation.
- Run `node tests/physics.mjs` for numerical checks and `node tests/physics-ui.mjs` against the static server for a broadside collision, cart trip and cow charge. `node tests/offline.mjs` checks engine startup with the server stopped.

## Ship web assets

1. Update the precache list and fetch handling in [sw.js](../public/sw.js) when adding a game module. Keep network requests for live game data separate from offline assets.
2. Run `node tools/files-manifest.mjs` to refresh the Android file list and hashes. Update the service worker's `VERSION` to a new cache identifier whenever shipped files change.
3. Run `node tools/files-manifest.mjs --check`, both test suites and an offline launch. Commit the generated manifest with its matching files.
4. Push the reviewed change to `main`. GitHub Actions runs the suites and checks the branch tip before deploying to Cloudflare. Check the deploy step and compare the live [service worker](https://khuntau.dulalkisku0.workers.dev/sw.js) and [file manifest](https://khuntau.dulalkisku0.workers.dev/files.json) with the release.

GitHub Actions uses `CLOUDFLARE_API_TOKEN` and `CLOUDFLARE_ACCOUNT_ID` for deployment. A run can skip deployment if credentials are absent or a newer commit is already on main. For your own Cloudflare deployment, review the Worker name and bindings in `wrangler.jsonc`, run `npx wrangler login`, then `npm run deploy`. For optional voice relay, set the Worker secrets `TURN_KEY_ID` and `TURN_KEY_API_TOKEN` with `npx wrangler secret put`. Keep all credentials out of Git.

## Android

The [Android workflow](../.github/workflows/apk.yml) packages the web game, builds APK and AAB files, and runs offline emulator and update checks. It reads the app version from [twa-manifest.json](../twa/twa-manifest.json). The publish job uses `UPLOAD_KEYSTORE_B64` and `UPLOAD_KEYSTORE_PASSWORD` for signing and supports a separate `UPLOAD_KEY_PASSWORD`.

Check [build.txt](https://github.com/Kh3rwa1/khuntau/blob/apk-build/build.txt) for signing status, source commit and web version before distributing an artifact. The [apk-build branch](https://github.com/Kh3rwa1/khuntau/tree/apk-build) contains the latest build and test evidence. Publishing that branch does not submit an app to Google Play.
