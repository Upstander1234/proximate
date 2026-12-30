# Proximate development dashboard (3d-game)

Updated: 2026-12-30. Base: `3d-game` at `06a39c5` (1009 commits ahead of `master` `0e63025`).
This operation never pushes to `master` or `3d-game`; it pushes `feat/*` branches and opens pull
requests against `3d-game`.

## Operation

- Coordinator / integration branch: `integration/2026-12-30` (base `3d-game`).
- Owned areas: dispatch/CAD, communications, EMS equipment, patient care workflows, EMS operations,
  scenario authoring, education, career, QA and integration, final integration of sibling PRs.
- Sibling areas (not duplicated here): world, traffic, civilian AI (`feat/world-traffic-ai`); fire,
  police, unit management (`feat/fire-police-units`).
- Active workers: wave 1 finished (5 branches); wave 2 not started.

## Baseline on 3d-game 06a39c5 (measured in this container)

| Check | Result |
|---|---|
| `npx vite build` | exit 0, about 14 s; entry `index-*.js` 465.60 kB (gzip 122.28 kB), `App-*.js` 6,502.80 kB, `EducationApp` in entry |
| `npx eslint src` | exit 0, clean (0 errors, 0 warnings) |
| No `npm test`, no CI | before wave 1 |
| Node checks (read-only audit) | 21 of 23 lightweight scripts pass; `auditActivityRefs.mjs` crashes on `campus.schedule` undefined (`src/campaign/content/campus.js:469,494`); `verifyTemplateBuckets` is flaky (random sample) |
| Playwright `tools/browser/*.mjs` | not run: no Chromium in this container |
| Physiology suites | not run by design (proprietary boundary) |

## Wave 1 branches (all verified on the rebased integration branch)

| Branch | Tasks | State | Pushed |
|---|---|---|---|
| `feat/qa-ci-3d` | QA-101 npm test runner, QA-102 CI workflow, CRR-101 campus crash (local only) | tests pass | PR #434 (runner + CI only) |
| `feat/perf-lazy-3d` | PRF-101 lazy App/EducationApp in RootApp | build verified | PR #435 |
| `feat/dispatch-cad-3d` | DSP-101 reopen incident, DSP-102 duplicate-call suggestions, DSP-103 shift summary | 3 new node tests pass, 7 existing dispatch tests pass | local commit `15ba570f` |
| `feat/ems-stock-3d` | EQP-101 multi-route drug stock, EQP-102 crew dose stock, SCN-101 body systems, SCN-102 scenario validator | node tests pass, build/lint verified | local commit `3720b2c5` |
| `feat/education-3d` | EDU-101 education core tests, EDU-102 lecture coverage, EDU-103 dashboard truth-up | node tests pass | local commit `10550481` |

Integration verification (local `integration/2026-12-30`, after merging all five):
- `npm test`: 17 passed, 0 failed in 10.7 s.
- `npx eslint src`: exit 0.
- `npx vite build`: exit 0; entry `index-*.js` 196.55 kB (gzip 62.48 kB), `App-*.js` 1,987.23 kB,
  `EducationApp-*.js` 273.51 kB (lazy).

## Blocked / not pushed

- Large files cannot be sent through the connected GitHub tool without re-sending whole files
  (App.jsx 727 KB, campus.js 62 KB, lectures.js 36 KB, panels.jsx 27 KB, crewTask.js 23 KB). Those
  edits exist on the local branches above and are not yet on GitHub. The redundant App.jsx edit was
  dropped because `stockIdForId` now strips the `@ROUTE` suffix (fallback path covers old saves).
- Browser verification of any UI change: no Chromium here.
- Physiology-side items: proprietary boundary.

## Next priorities

1. Mirror or cherry-pick the local feature commits once a git push path is available, or re-apply the
   same edits through smaller PRs.
2. Dispatch wishlist next slices: desk notes outside an incident, new-shift options (start hour,
   weather, pace), text-to-911 caller, radio channel tag and filter, incident search and closed history.
3. Career: fix `campus.schedule` guards (CRR-101) and add `auditActivityRefs` to `npm test`.
4. EMS: wire stock expiry metadata (first slice), restock/debrief consistency, education lecture score
   persistence.
5. Integrate sibling PRs (`feat/world-traffic-ai`, `feat/fire-police-units`) when they are pushed.
