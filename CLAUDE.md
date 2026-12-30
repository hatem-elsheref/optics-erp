# Optics ERP

Laravel API in `backend/` (house rules: `backend/CLAUDE.md`), React SPA in `frontend/` (`frontend/CLAUDE.md`). Specs and
plans in `docs/superpowers`. Owner standards: `~/.claude/rules/engineering/`.

## Quality gate
- `scripts/gate` runs level 1 of the owner's quality gate and must be green before every commit: backend `composer
  check` (Pint, PHPCS, PHPStan, Pest on MySQL in parallel: one worker per core up to 8, `PEST_PROCESSES` to override,
  each on its own databases; see `backend/CLAUDE.md`, "Checks"), then the frontend's typecheck, lint (zero warnings), tests, build and
  format check, then the first-load budget. Every step runs even after a failure; each prints one line (`ok` / `FAIL`
  with its log, the last 25 lines shown); the exit code is non-zero if any failed. `scripts/gate backend` or
  `scripts/gate frontend` runs one side. Logs go to `$GATE_LOGS` if set, else a temp dir. Git, MySQL and Redis need
  the sandbox off.
- First-load budget (`scripts/bundle-budget.mjs`, read from the build's `dist/.vite/manifest.json`; the gate builds
  with `--manifest`, after removing the old manifest; a failed build is a failed bundle step, never measured): the static import closure of the entry plus, for login, `LoginPage`; for home, `AppShell`,
  `HomePage` and the default layout (`Brief`). Raw kB (1,000 bytes) fail over **login 850**, **home 1,000**; gzip is
  printed beside. Raise a budget only with a written reason. A renamed screen file fails the step with its key: update
  the script. 2026-12-29: login 828 / 266 kB, home 948 / 320 kB; after suppliers (ar.json +11 kB) 840 / 269, 960 / 323; after transfers (phase 2b task 10) 843 / 270, 965 / 326.
- Pre-commit hook (`.githooks/pre-commit`), on staged files only (added, copied, modified, renamed): Pint `--test` on
  backend PHP, Prettier `--check` on frontend code, JSON, CSS and Markdown, oxlint (`--deny-warnings`) on frontend
  code. It checks the staged content (copied with `git checkout-index` into a temp tree beside the tools' config),
  never the working tree, and touches neither the tree nor the index; if the staged list cannot be read it refuses
  the commit. Turn it on once per clone (this repository only):
  `git config core.hooksPath .githooks`. It is not the gate: run `scripts/gate` too.
