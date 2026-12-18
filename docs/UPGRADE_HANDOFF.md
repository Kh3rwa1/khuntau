# Sohrai v2 upgrade: handoff

Read this first if you are picking the upgrade up without the conversation that started it.

- **Brief:** Dulor's "master game upgrade" prompt of 18 Dec 2026: three waves, twelve work areas (see `UPGRADE_PROGRESS.md`).
- **Integration branch:** `quality/sohrai-v2`, cut from `main` at `bfc817b`. Feature branches are `quality/v2-<area>`, cut from it.
- **Never merge into `main` or deploy without Dulor's word** (rule 12 of the brief). `main` deploys itself through CI.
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
