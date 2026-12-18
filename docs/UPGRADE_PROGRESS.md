# Sohrai v2 upgrade: progress

One entry per finished piece of work: feature, status, branch, commit, files, tests, known problems, what remains, next action.

## 0. Setup (18 Dec 2026)

- **Status:** done. Branch `quality/sohrai-v2` from `main` `bfc817b`.
- **Baseline:** `npm test` green on `eb5fdf4` (859 checks). Draw calls at budget quality: ring 43 (peak 48), yard 38, akhra 69,
  edge 54, goda 50, pond 54, stall 64, far 67. Before PLAY on a new phone: 40 requests; game code 141 KB page + 67 KB story
  + 39 KB for the eleven 17-18 Dec modules (zipped). Live numbers: 6 to 14 players a day, one next-day return in a week.
- **Known problem carried in:** `tests/shared.mjs` fails two drum-relay checks on the session machine (not in CI).
- **Next action:** Wave 1, four branches: `quality/v2-ui`, `quality/v2-perf`, `quality/v2-village`, `quality/v2-physics`.
