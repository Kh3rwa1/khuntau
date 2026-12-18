# Sohrai v2 upgrade: handoff

Read this first if you are picking the upgrade up without the conversation that started it.

- **Brief:** Dulor's "master game upgrade" prompt of 18 Dec 2026: three waves, twelve work areas (see `UPGRADE_PROGRESS.md`).
- **Integration branch:** `quality/sohrai-v2`, cut from `main` at `bfc817b`. Feature branches are `quality/v2-<area>`, cut from it.
- **Merging to `main` is approved (Dulor, 18 Dec: 'merge to main after ci goes green, don't wait for me').** This replaces rule 12 of the brief. The order: integrate a wave on `quality/sohrai-v2`, run `npm test` and `npm run test:online` on the merged result, recompute `files.json` and the `sw.js` VERSION, merge to `main` and push. CI runs only on `main` and deploys by itself only when its own run is green, so a red run puts nothing live; fix it on `main` at once. Never merge a wave whose local suite is red.
- **Nothing unfinished was found to recover** (18 Dec): no open or closed-unmerged pull requests; the only branches ahead of `main`
  are `apk-build` (CI's builds) and three November session branches whose work is already in `main`.
- **Rules that bind every change:** `CLAUDE.md` (phone first, draw-call budgets in `tests/calls.mjs`, the home screen holds still,
  English + Hindi for every line, never write Santali or invent a custom), `design/plan-10.md` (numbers before features).

## Working in parallel

Tests hard-code ports 8791 (static) and 8787 (Worker). `tools/isolated.sh <command>` runs a command with its own loopback
network, so each worktree can run its own servers and browser tests at the same time:

```sh
ln -s /home/user/khuntau/node_modules node_modules      # in a fresh worktree
tools/isolated.sh sh -c 'node tests/serve.mjs & sleep 1; node tests/ring.mjs; kill %1'
```

Shared files are reconciled by the integration lead only: `public/sw.js` (`VERSION`, precache list), `public/files.json`,
`package.json` (test lists), `design/santali-strings.csv`. A feature branch does not touch them; it lists what it needs
(new files, new tests, new text rows in `design/strings-<area>.csv`) in its section of `UPGRADE_PROGRESS.md`.

## Exact next action

See the last entry of `UPGRADE_PROGRESS.md`.
