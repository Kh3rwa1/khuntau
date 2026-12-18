# Sohrai v2 upgrade: progress

One entry per finished piece of work: feature, status, branch, commit, files, tests, known problems, what remains, next action.

## 0. Setup (18 Dec 2026)

- **Status:** done. Branch `quality/sohrai-v2` from `main` `bfc817b`.
- **Baseline:** `npm test` green on `eb5fdf4` (859 checks). Draw calls at budget quality: ring 43 (peak 48), yard 38, akhra 69,
  edge 54, goda 50, pond 54, stall 64, far 67. Before PLAY on a new phone: 40 requests; game code 141 KB page + 67 KB story
  + 39 KB for the eleven 17-18 Dec modules (zipped). Live numbers: 6 to 14 players a day, one next-day return in a week.
- **Known problem carried in:** `tests/shared.mjs` fails two drum-relay checks on the session machine (not in CI).
- **Next action:** Wave 1, four branches: `quality/v2-ui`, `quality/v2-perf`, `quality/v2-village`, `quality/v2-physics`.

## UI: home screen and the pause menu's directory (18 Dec 2026, branch `quality/v2-ui`)

- **Status:** built and tested on the branch; not merged, not live.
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
- **Known problems:** homeshift's `landscape-slow` failed once in four full runs (PLAY 97 px lower in one look), then passed
  alone three times and in the next two full runs: it looks like the known paint of a half-parsed page (CLAUDE.md, 'Home
  screen moved while it loaded', 'Not proven'), not shown to be older than this branch. Hindi lines are Claude's: Dulor reads
  them. Not tried on a real phone. Whether a short home screen makes more new players tap PLAY is unknown until
  `tap.play` / `home.more` are read against `open.new`.
- **Next action:** integrate; then step 3 of the brief (loading feedback) if wanted: a failed load still shows the loading bar.
