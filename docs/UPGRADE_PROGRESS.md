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

Remaining work includes native speaker review of the greetings and a real phone check. The UI, performance and physics branches are separate work. Reconcile their changes to the game loop and tests against this integration.
