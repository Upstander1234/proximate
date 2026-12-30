# Ownership areas and working rules (3d-game)

Twenty ownership areas cover the non-physiology project. This operation owns areas marked "this
operation"; two sibling operations own the rest and are integrated here through their PRs.

## Branch, worktree and integration rules

- `3d-game` is the active development branch and the base for every branch here. `master` is stale
  and is not used. Nobody pushes to `3d-game` or `master` directly.
- Feature branches are named `feat/<slug>`, cut from `3d-game` (`06a39c5`), one worker and one git
  worktree each (`wt/<slug>`, `node_modules` symlinked from the main clone).
- The coordinator keeps `integration/2026-12-30` (base `3d-game`), merges verified feature branches
  there, runs `npm test`, `npx eslint src` and `npx vite build`, and pushes it as a pull request
  against `3d-game`.
- Commit style: American English, plain message, no AI attribution (CLAUDE.md standing order), no
  em dashes in player-facing text.
- GitHub delivery uses the connected GitHub tool (`GITHUB_COMMIT_MULTIPLE_FILES`). It needs whole
  file contents, so large files (>~20 KB) cannot be pushed without re-sending them in full. Work on
  such files stays on the local branch and is listed in DASHBOARD.md as not pushed.
- Every batch passes `npx eslint src` (clean on 3d-game) and `npx vite build`, plus its own node
  checks. Checks whose relative import graph reaches the proprietary engine are not run here.

## Shared interface contracts

1. `src/dispatch/core/` pure modules export plain functions and plain data; UI imports them; no React
   or engine imports in `duplicates.js`, `summary.js`.
2. `src/dispatch/core/index.js` stays the single re-export point for dispatch core helpers.
3. `src/call/crewTask.js` owns `stockIdForId` (strips `@ROUTE`); `src/call/hands.js` re-exports it;
   `busy.stockId` is optional and old saves fall back to `stockIdForId(busy.id)`.
4. `src/data/bodySystems.js` maps every scenario key except `baseline`; guarded by
   `verifyBodySystems.mjs`.
5. `src/education/lectures.js` keeps the existing lecture shape and course vocabulary; every course
   session used by `COURSES` resolves through `lecturesFor`.
6. `tools/runNodeTests.mjs` is the only runner; its allow-list is edited by the QA owner only, and
   every entry must have a clean relative import graph (no protected path).

## The 20 ownership areas

| # | Area | Task prefix | Primary files on 3d-game | Owner here |
|---|---|---|---|---|
| 1 | Dispatch and CAD | DSP | `src/dispatch/**`, `src/incident/domains/dispatch.js` | this operation |
| 2 | Communications | COM | `src/dispatch/caller/**`, `src/dispatch/radio/**`, `src/dialogue/**` | this operation |
| 3 | Unit Management | UNT | `src/dispatch/core/roster.js`, stations, `src/incident/domains/units*` | sibling: fire/police/units |
| 4 | Fire Service | FIR | `src/incident/domains/**`, fire content | sibling: fire/police/units |
| 5 | Police Service | POL | police routes, scene security | sibling: fire/police/units |
| 6 | EMS Equipment | EQP | `src/call/hands.js`, `src/call/crewTask.js`, `src/data/loadout.js`, `src/sim3d/equipment/**` | this operation |
| 7 | Patient Care Workflows | CAR | `src/sim3d/call/**`, `src/call/**`, `src/components/**Minigame.jsx`, `src/scopes/**`, `src/protocols/**` | this operation |
| 8 | EMS Operations | OPS | `src/sim3d/call/**` transport/handoff/ED bay, `src/data/hospitals.js` | this operation |
| 9 | Scenario Authoring | SCN | `src/data/scenarios.js`, `src/data/bodySystems.js`, `src/data/customScenario.js` | this operation |
| 10 | EMS Education | EDU | `src/education/**` | this operation |
| 11 | Civilian AI | CIV | `src/sim3d/people/**`, passers-by, family | sibling: world/traffic/civilian AI |
| 12 | Traffic AI | TRF | `src/sim3d/traffic/**` | sibling: world/traffic/civilian AI |
| 13 | World and Environment | WLD | `src/sim3d/world/**`, weather | sibling: world/traffic/civilian AI |
| 14 | Buildings and Interiors | BLD | `src/sim3d/world/**` buildings, `src/data/maps.js` | sibling: world/traffic/civilian AI |
| 15 | Vehicle Systems | VEH | `src/sim3d/vehicle/**` | sibling: world/traffic/civilian AI |
| 16 | Career and Agency | CRR | `src/campaign/**`, `src/relationships.js` | this operation |
| 17 | Multiplayer and Crew AI | COP | `src/coop.js`, `server/coopServer.mjs`, `src/sim3d/coop/**`, partner in `src/call/partner*.js` | shared: partner in this operation, coop with owner |
| 18 | UI and UX | UIX | `src/sim3d/ui/**`, `src/components/**`, `src/sim3d/menu/**` | shared |
| 19 | Performance and Optimization | PRF | `src/RootApp.jsx`, `vite.config.js`, chunking | this operation |
| 20 | QA and Integration | QA | `tools/runNodeTests.mjs`, `.github/**`, `src/scripts/verify*.mjs`, integration branch | this operation |

## Conflict rules

- `src/App.jsx` (10,184 lines, 727 KB): avoid unless a task needs it; one writer per wave. It is not
  pushable through the GitHub tool at its size, so changes to it stay local until a git push path or
  a smaller extraction exists.
- Sibling areas are not edited here. Sibling branches `feat/world-traffic-ai` and
  `feat/fire-police-units` have not appeared on origin yet; when they do, the coordinator reviews
  and merges them into the integration branch and runs the full check set.
- Physiology boundary (`PHYSIOLOGY_BOUNDARY.md`) overrides every task.
- CLAUDE.md says shipped work moves from `WISHLIST.md` to `FEATURES.md`; that bookkeeping happens
  when a PR merges to `3d-game`.
