# Sohrai v2 upgrade: progress

One entry per finished piece of work: feature, status, branch, commit, files, tests, known problems, what remains, next action.

## 0. Setup (18 Dec 2026)

- **Status:** done. Branch `quality/sohrai-v2` from `main` `bfc817b`.
- **Baseline:** `npm test` green on `eb5fdf4` (859 checks). Draw calls at budget quality: ring 43 (peak 48), yard 38, akhra 69,
  edge 54, goda 50, pond 54, stall 64, far 67. Before PLAY on a new phone: 40 requests; game code 141 KB page + 67 KB story
  + 39 KB for the eleven 17-18 Dec modules (zipped). Live numbers: 6 to 14 players a day, one next-day return in a week.
- **Known problem carried in:** `tests/shared.mjs` fails two drum-relay checks on the session machine (not in CI).
- **Next action:** Wave 1, four branches: `quality/v2-ui`, `quality/v2-perf`, `quality/v2-village`, `quality/v2-physics`.

## 1. Village routines and travel (18 Dec 2026)

Combined `quality/v2-village` at `864872d` and `quality/v2-world` at `d275f5e` with `quality/sohrai-v2` at `14e51d7`. This includes the budget phone singer fix from `main` at `4ecb71c`.

- Villagers run errands, shelter from rain, step aside for rides, greet the player and return to the drums. Two dancers stay on the line. The new module loads after the character models and is in the offline cache.
- The river and hill villages use the home village's materials. The Baha, Karam and Tusu stages use the game's character models. Travel tests include ten round trips and compare the renderer resource counts.
- Kept both sets of checks in `tests/calls.mjs`. The yard budget remains 40. The route test samples three stationary frames. After a camera snap, the greeting can use the new view immediately. The motorcycle test requires clear space for a full step.
- Added `tests/routines.mjs` to the browser suite, folded seven greeting rows into `design/santali-strings.csv`, and refreshed the Android file manifest and service worker version.

Remaining work includes native speaker review of the greetings and a real phone check. See the combined integration below.

## UI: home screen and the pause menu's directory (18 Dec 2026, branch `quality/v2-ui`)

- **Status:** integrated with the performance and physics branches.
- **Home:** one main button: "Play" on a phone that has never played, "Continue" with the festival day under it on one that
  has. A new phone held upright shows PLAY, the language and "More" only (flag `hs-new`, set before the first paint); More
  (a plain `onclick`, so it answers before the game's script is in) brings today's panel, the quick round and the small links
  in under it. Sideways and on a laptop the panel stays beside PLAY. The page's main lines are in Hindi from the first paint
  on a Hindi phone (small script under the home markup, `HOME_HI`).
- **Directory:** the pause card's "Things to do" page (`#dirBtn`, `#dirBox`) replaces the loose farm/travel/festival rows:
  khunt, drums, archery, fishing, farm, market, house (objective beam), the two villages (travel), the three festival games.
  Fits 390x780, 360x640, 780x390, 1280x720. `farm.js` takes the extra places from story.js (`villageFarm(..., more)`).
- **Files:** `public/index.html`, `public/story.js` (translator rows, four places), `public/farm.js`, `public/routes.js`,
  `src/worker.js` (`EV_KEY`: `home.more`, `dir.open`, `dir.way`), `tools/netup.py`, tests below.
- **For the integration lead:** new test `tests/menu.mjs` (static server; add to `npm test`); text rows in
  `design/strings-ui.csv` (31, Santali column empty); no new files under `public/`, so the `sw.js` precache list is unchanged;
  `files.json` and `VERSION` must be recomputed. `EV_KEY` is one long line in `src/worker.js`: expect a conflict if another
  branch adds names.
- **Tests run on the final code (18 Dec, `tools/isolated.sh` + `tools/netup.py`):** homeshift 97 ok (static) and 23 ok
  (Worker), menu 39, settings 46, firstminute 34, farm-ui 7, merged 21, album 49, counts 23, loadorder 18, offline 11,
  `HI=1 story1 390 780 p` 17, talk 29, online 93; landscape, routes-ui, gatherings-ui, house-ui pass (they print OK lines).
- **Known problems:** homeshift's `landscape-slow` failed once in three full runs (PLAY 97 px lower in one look), then passed
  alone three times and in the next full run: it looks like the known paint of a half-parsed page (CLAUDE.md, 'Home
  screen moved while it loaded', 'Not proven'), not shown to be older than this branch. Hindi lines are Claude's: Dulor reads
  them. Not tried on a real phone. Whether a short home screen makes more new players tap PLAY is unknown until
  `tap.play` / `home.more` are read against `open.new`.
- **Next action:** step 3 of the brief (loading feedback) if wanted: a failed load still shows the loading bar.

## Wave 1 / Agent 04: physics and comedy of play (18 Dec 2026)

- **Branch:** `quality/v2-physics`. **Status:** integrated with the directory and performance changes.
- **Looked first:** `node tools/feelstrip.mjs <dir> [q=low|mid] [only=...] [reduced]` films frame strips of the ring and the
  motorcycle on a virtual clock (phone 390x780; the game's own camera and a close one). What the 'before' strips showed:
  the charge-warning arrow was never on screen (its strip lay *behind* the bull); the windup was a head-low idle, unreadable
  at phone size; a tossed player came down bolt upright; a hit on the horn's tip threw him the same way as a square hit
  (and the spin swung the lean across the charge); a dodge got a number and a clap, nothing from the player or the crowd;
  a ride into a wall, fence, tree or person stopped dead with no sound or picture; the bike rides through the akhra's pots.
- **Built** (commits `88486a4`, `fbe50a7`, `f8e07a3` and small test fixes between):
  1. Windup: the arrow runs from the bull toward where he will charge and beats faster and brighter as the windup runs
     out; the model draws back 0.34 m, swings its horns and quivers (`bullDetail`; model only); a hoof scrape per paw
     (`sfx.paw`); a missed charge skids (`sfx.skid`, dust). Windup length, charge speed and hitbox untouched.
  2. Dodge (`dodgeReact`/`dodgeFlair` in index.html): `sfx.pass`, `sfx.ooh` or a laugh, the spectators nearest his line
     react, and the player answers once standing (Victory / a flourish of the hide / a punch in the air, in turn; any
     input ends it; never in the taught round). Solo only, as `closeCall` always was.
  3. Toss (`impacts.js`, `toss.js`): `impact()` also returns `glance`; `trajectory()` adds `lateral` (thrown toward the
     horn that caught you), `lean` (still leaning when the feet touch; rights itself through the bounce) and `sway`, the
     last two varied by the hit's seed. `height`, `flight`, `bounce`, `duration` unchanged and pinned in `tests/toss.mjs`.
     Landing dust scales with the hit.
  4. Rides (`rides.js`): a bump = small bounce back; from 2.2 m/s thud + frame ring + dust + shudder + camera nod (one
     line in story.js `cam`); from 7 m/s the rider is bucked off the saddle and lands back on it. `rides.onBump(fn)` and
     window event `sohrai:ridebump` `{x,z,speed,motor}` for the villagers' routines. `courtyard.js`: standing pots rock
     when something passes fast and close.
- **Files changed:** `public/index.html` (ring code only), `public/impacts.js`, `public/toss.js`, `public/rides.js`,
  `public/courtyard.js`, `public/story.js` (one line in `cam`), `tests/impacts.mjs`, `tests/toss.mjs`, `tests/rides.mjs`,
  new `tools/feelstrip.mjs`. No new files in `public/`, no new text, no new test files: nothing for the precache list,
  `package.json` or the strings CSVs. `public/files.json` and `sw.js` `VERSION` must be regenerated by the lead.
- **Fairness and online:** nothing changes a timing, speed, hitbox, score or where the collision point goes. The one
  judgement call: the arrow is now visible (it was drawn where nobody could see it), which makes the charge easier to
  read for everyone, solo and online alike. The Worker imports `impacts.js`: after a deploy the room sends `glance` in the
  `hit` event; old pages ignore it, and a room still on old code for its five minutes sends none (new pages fall back).
  Peers of a bucked rider see only the frame's shudder (the lean in the ride packet), not the buck.
- **Known problems / what still reads badly:** the stagger after a landing is 0.2 s long because the toss must end inside
  the 0.9 s control lock (tests pin the model at rest by then): there is no real fall-and-get-up. After a hit the bull
  often stands on top of where you land (the planar simulation throws you along his line). At phone size the bull's
  drawing back is small; the arrow carries the telegraph. The motorcycle still rides through the akhra's pots and ball
  (they are not solid; the pots only rock). All new sounds are synthesized and unheard by a person.
- **Next action:** Dulor plays on the A34: is the arrow too
  much help, are the scrape/ooh/pass sounds right, is the buck funny or annoying on the third wall.

### Agent 04, second sitting (18 Dec, after an interruption)

- **Merged** `origin/quality/sohrai-v2` (test-only commits). **Checked the first sitting's test edits:** every changed line in
  `tests/impacts.mjs`, `toss.mjs`, `rides.mjs` is a check that sitting itself added; no check that exists on the base was
  loosened. The two 'fix' commits: forcing the crowd visible before the dodge is fair (who the camera culls is chance, and
  `dodgeReact` rightly skips people nobody can see); hooking the crowd before the dodge and asking for 2 reactions instead
  of 1 is stricter. One regression put right: `rides.mjs` no longer closed the browser when its first part threw.
- **Added** (`1e1a370`): the diyas within 4 m of where a tossed player lands gutter for half a second (`flames.shock`, the
  same instanced flames: no draw calls; `impacts.mjs` checks it against the flame's own flicker formula, and that reduced
  motion and the far side of the ring are untouched). `tools/feelstrip.mjs`: the `wall` scenario rode into the yard's
  stove 1 m from its start and filmed a parked bike; it now rides at a side wall from 12 m, as `rides.mjs` does.
- **`tools/isolated.sh` makes the browser think it is offline** (loopback only: `navigator.onLine` is false), so the
  counters are never sent and the open-rooms list never loads: `online-ui.mjs` and `ring.mjs <worker>` fail there on the
  base code too. `tools/isolated.sh python3 -I tools/online-iface.py <command>` adds an unused tap interface with an
  address first; with it online 92, online-ui 12 and ring 38 checks pass.
- **Strips** (390x780, budget and mid, before = base): `tools/feelstrip.mjs`. What still reads badly: on the phone's own
  camera a hit happens behind the bull's body (you see the toss only once he has passed); the body's drawing back in the
  windup is too small to see at that size (the arrow and the lowered head carry it); the buck off the saddle is small at
  the village camera's distance; the pots only rock, and at phone size that is nearly invisible; holding the stick
  against a wall leaves the bike's speed flickering between +0.3 and -0.06 m/s (millimetres; not visible in the strips).
- **A side effect to know:** the flourish after a dodge turns the standing player to face the bull, so a ROLL with no
  direction while he is *not* coming (it goes the way you face) then goes toward him. While he winds up or charges the
  flourish is dropped and the roll goes across his line as before.

## Combined integration (18 Dec 2026)

The integration begins at `af81566` and includes the UI branch at `a7fc3cf`, performance at `b89142b` and physics at `031ffe3`. The three merge commits retain the original branch history.

- The directory works with deferred routes, festivals and decorating. Reopening the menu is unnecessary when downloads finish.
- Tests cover a failed route download, the open directory, travel, the festival trail and budget-phone collisions. The UI translation rows are in `design/santali-strings.csv`. New Santali cells await speaker review.
- For automated release results, check the [GitHub Actions run for the merge commit](https://github.com/Kh3rwa1/khuntau/actions/workflows/ci.yml). A physical Galaxy A34 test and native speaker review are still outstanding.

## Wave 2 (19 Dec 2026)

Three engineers on `quality/v2-look`, `quality/v2-wardrobe`, `quality/v2-economy`, merged on `quality/sohrai-v2`
(merge commits keep each branch's history). Agent 06 (open world) had gone in with Wave 1. What each built, what is weak
and what waits for Dulor's customs check is in `CLAUDE.md`, status-board row 'Upgrade plan, Wave 2'.

- Conflicts at the merge were four lists every branch appends to (`package.json` test chains, `sw.js` file lists, `EV_KEY`
  in `src/worker.js`, `design/santali-strings.csv`); every side's entries were kept.
- Not done from the brief: Hill village has no slope; the river's water was not reworked; home-village terrain, trees and
  houses were audited, not changed; Baha/Karam/Tusu stages untouched (their content was never customs-checked); goats and
  milk left out; 'village businesses' is a standing ladder on orders filled, no new trades; more than two hair shapes would
  need new geometry.
- Measured: River 21 draw calls / 52,780 -> 56,906 triangles (budget phone), Hill 20 / 58,558 -> 62,868; lamps 1 draw, rain +
  wet ground 2; a dressed character costs the same draws as a plain one (46 = 46 in one view); coop + hens 2 draws within 11 m.
  Before PLAY: index.html +1.9 KB zipped, rides.js +0.2 KB, farm.js 12.1 -> 18.5 KB raw. soundscape.js (5.2 KB zipped),
  wardrobe.js (16.4 KB), livestock.js (11.7 KB) load after the village or on first use.

## Wave 3 (19 Dec 2026)

Three engineers on `quality/v3-return`, `quality/v3-social`, `quality/v3-culture`. All three first sittings stopped on a
usage limit; each was finished by a second engineer who checked the first one's work before building on it. Merged on
`quality/sohrai-v2` (merge commits keep each branch's history). What each built, what is weak and what waits for Dulor is in
`CLAUDE.md`, status-board row 'Upgrade plan, Wave 3'.

- Conflicts at the merge: the same four lists as before, plus one real clash: both `return` and `social` created an element
  `id="inviteBtn"` (home screen and pause menu). The pause-menu one is now `#pcInviteBtn`. `tools/strings-audit.mjs` (culture)
  did not know `today.js` or `social.js` (written in parallel); it reads them now, and 32 rows were appended to the sheet.
- A test that kept failing at random (`routines.mjs`, about one run in three, on three different checks) was a real fault in
  `routines.js`: villagers walk where they face, and a late turn at a corner cut up to 0.7 m into the ring's edge, a doorway,
  a kept-clear place or a lane. A step that goes deeper into one of those is now refused (`deeper()`). 1 failure in 12 runs
  remains: a vehicle sidestep brushing a prop.
- Not done from the brief: a returning-player line in the village; shared objective lists for friends (too few players);
  a public village for strangers (the brief said not to); Santali text (needs a speaker; the plumbing is complete).
- Measured: nothing added to the 3D scene; before PLAY index.html +2.3 KB zipped (social hooks); `today.js` 14 KB zipped
  after boot, `social.js` 5 KB on demand, `words.js` 9.4 KB for non-English players only, when PLAY is ready.
- Next: the merged suites, `main`, CI, live check, then final QA (Agent 12).

## Final QA and Dulor's 19 Dec answers (19 Dec 2026)
- Agent 12 (`quality/qa`, merged): five phone bugs fixed (landscape home panel off-screen, dead speaker/full-screen buttons on the home screen, mute not kept, Android back leaving the app from home cards and results, damaged story saves stopping the game for good); Wave 2/3 panels in the game's fonts; new tests `homefit`, `appback`, `savecompat` in `npm test`. Rated 6.5/10. Open: 29-31 px pause-menu buttons, black house interior at q=low, restore overwriting a higher best, nothing on the A34. Details: CLAUDE.md status board, row 'Final QA'.
- Dulor's customs answers applied (`design/culture-review.md`, 'Dulor, 19 Dec'); drums rebuilt from his photos (deep tamak; tumdak with leather heads, held across the belly with a hand on each head); no door lamps at night; Gogo about 50. Row 'Dulor's customs answers and drum photos'.
- Not declared 10/10: the game has not been played on the target phone or by players since these waves.
