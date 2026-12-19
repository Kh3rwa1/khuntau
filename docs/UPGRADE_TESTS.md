# Sohrai v2 upgrade: test record

Real runs only: date, commit, command, result. A check that was not run is not listed as passed.

| Date | Commit | Command | Result |
|---|---|---|---|
| 18 Dec | `eb5fdf4` | `npm test` | green, 859 checks |
| 18 Dec | `ad90105` | weather, weather-ui, sports, sports-ui, offline, loadorder, landscape, gatherings-ui, routes-ui, farm-ui, house-ui, rides, courtyard, counts, settings, homeshift, ring, calls | green |
| 18 Dec | `ad90105` | sports-online, online, online-ui against local Worker | green |
| 18 Dec | `ad90105` | shared.mjs against local Worker | 2 failed (drum relay); same on `eb5fdf4` |
| 18 Dec | `bfc817b` | landscape, sports-ui, offline, homeshift | green |
| 18 Dec | Village + world integration on `14e51d7` | `node tests/routes.mjs`, `node tests/gatherings.mjs`, `node tools/files-manifest.mjs --check` | passed, 114 game files |
| 18 Dec | Village + world integration on `14e51d7` | `SWGL=1 node tests/routines.mjs` | 60 checks passed in Chromium, including the simulated day, rain, vehicle response, greetings, reduced motion and the return from the ring |

## Wave 2 merged (19 Dec 2026, `quality/sohrai-v2` at the merge of all three branches)

- `npm test`, every test run on its own so one failure cannot hide the rest: 57 of 58 green, 1,306 `ok` lines. The one red:
  `look2.mjs` 'rain: two draw calls more than by day' (72 against 69). A fault in the test: it compared with a reading taken
  a minute earlier, and villagers walk into view meanwhile (the day figure alone ran 68, 69, 69, 73 over four loads). It now
  draws one frame without and with the weather's objects: lamps 1, rain + wet ground 2, nothing left in daylight. 3 runs + `SLOW=90`: 53 of 53 each.
- New tests: `look2.mjs` 53, `wardrobe.mjs` 70, `livestock.mjs`, `economy-rules.mjs`; `menu.mjs` now expects thirteen directory rows ('My hens').
- `npm run test:online` against `wrangler dev --local`, each on its own: sports-online, online 94, talk 29, homeshift 23,
  online-ui 12, village 27, merged 22, wardrobe-online 27, ring 38: all green. `shared.mjs` 38 ok, 2 failed: the two drum
  checks that fail on this machine on every commit and pass in CI.
- No draw-call budget raised. Nothing run on a real phone. No sound heard.
