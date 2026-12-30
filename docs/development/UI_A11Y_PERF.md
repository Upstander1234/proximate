# UI, accessibility and performance tasks (3d-game)

Team 15 (UI/UX, accessibility, performance). Branch `feat/ui-a11y-perf`, cut from `3d-game`
`384f39aa`. These entries follow the registry format in `TASKS.md`; `TASKS.md` itself is left to
the coordinator. Shipped items move from `WISHLIST.md` to `FEATURES.md` when the PR merges.

## UIX-1501 Adaptive graphics quality (comfort and access)
- Feature: graphics that lower themselves when the frame rate drops.
- Current implementation: the graphics quality setting was fixed until the player changed it;
  `render/photoreal.js` rebuilt its pipelines on every settings change in the life mode.
- Expected behavior: a governor measures the frame time of each drawn frame. When the average
  frame rate stays under 28 fps for two whole 3-second windows in a row, the picture steps down
  one level (high to medium, medium to low). It never raises the quality. A drop waits out an
  8-second cooldown. Frames longer than 250 ms (hidden tab, pause, rebuild) are ignored. The
  player's setting is the ceiling; picking a new quality in the settings starts the governor
  over. A repeated call with the quality already requested (settings stores emit on every
  change) is ignored, so an unrelated setting no longer undoes a step down or rebuilds the
  picture. A `px-quality-step` DOM event fires on each automatic step down.
- Files: `src/sim3d/render/qualityGovernor.js` (new, pure), `src/sim3d/render/photoreal.js`,
  `src/scripts/verifyQualityGovernor.mjs`, `tools/runNodeTests.mjs`.
- Dependencies: none.
- Testing: `verifyQualityGovernor` (pure node), `verifyUiWiring`, `npm test`, `npx eslint src`,
  `npx vite build`.
- Risks: the step-down rebuilds the shadow, AO and post-process pipelines once, which can show
  one hitch. Not measured on a real GPU here; the rule is unit-tested, the rebuild is not.
- Completion: implemented and lint/build checked; the rebuild path is not run in a browser here
  (no Chromium in this container).

## UIX-1502 Named loading screens with a progress bar (comfort and access)
- Feature: a loading bar that says what is loading.
- Current implementation: `RootApp` and `StartMenu3d` showed "Loading..." / "Loading 3D..." and
  the 3D shift showed a small "Loading the scene..." box.
- Expected behavior: one `LoadingScreen` component shows the named stage ("Loading the study
  platform", "Loading the Dispatch Center", "Building the call: the city, the models and the
  lights", "Preparing your character"), a bar that moves with time toward 95% and never claims
  to be finished, the seconds waited and a note after 15 seconds that the first load is the
  longest. Screen readers hear only the stage and the slow note (`role="status"`,
  `aria-live="polite"`, `sr-only`), not the ticking clock. High-contrast and reduced-motion
  styles are in `src/index.css`.
- Files: `src/sim3d/ui/loadProgress.js` (new, pure), `src/sim3d/ui/LoadingScreen.jsx` (new),
  `src/RootApp.jsx`, `src/sim3d/StartMenu3d.jsx`, `src/sim3d/Sim3dMode.jsx`, `src/index.css`,
  `src/scripts/verifyLoadProgress.mjs`, `src/scripts/verifyUiWiring.mjs`.
- Dependencies: none.
- Testing: `verifyLoadProgress` (pure node), `verifyUiWiring`, `npm test`, `eslint`, `vite build`.
- Risks: the bar is time-based because a lazy chunk or the 3D scene reports no byte progress; it
  is honest about that (it stops at 95%). Layout and contrast are not viewed in a browser here.
- Completion: implemented; not browser-verified.

## PRF-1503 Split Story Mode saves and Scope of practice out of the start menu
- Feature: smaller first menu download.
- Current implementation: `StartMenu3d.jsx` statically imported `campaign/life.js` (78 KB),
  `data/drugs.js`, `data/procedures.js`, `scope.js` and `scopes/index.js` to draw the Story Mode
  saves page and the scope table.
- Expected behavior: both pages are their own lazy chunks (`menu/StoryPick.jsx`,
  `menu/ScopePage.jsx`) that share a small `menu/MenuPage.jsx` frame. The front door no longer
  imports the campaign paths, the drug and procedure lists or the scope tables.
- Files: `src/sim3d/menu/MenuPage.jsx`, `src/sim3d/menu/StoryPick.jsx`,
  `src/sim3d/menu/ScopePage.jsx` (new), `src/sim3d/StartMenu3d.jsx`.
- Dependencies: none.
- Testing: `npx vite build` chunk sizes before and after; `verifyUiWiring` checks that the heavy
  static imports are gone and the lazy imports are present.
- Risks: none to behaviour; both pages are the same markup moved into new files. Clicking them
  now fetches a small chunk first, covered by the new named loading screen.
- Completion: implemented and measured in the build; not browser-clicked here.

## UIX-1504 Case search finds overdose cases
- Feature: Medical Education Mode search (wishlist: "Searching overdose gives a blank list").
- Current implementation: `MedEd3d.jsx` matched the query against the title and body system
  only, and no case title contains "overdose".
- Expected behavior: every case is indexed by title, id, condition key, scenario key and body
  system, with camelCase keys split into words, prefix matching on every query word, and a
  two-way OD/overdose alias (`call/caseSearch.js`). A search with no results says so. Searching
  "overdose" finds the 9 overdose-keyed cases and the first opioid overdose (`od`, condition
  `opioidOD`).
- Files: `src/sim3d/call/caseSearch.js` (new, pure), `src/sim3d/MedEd3d.jsx`,
  `src/scripts/verifyCaseSearch.mjs`.
- Dependencies: none.
- Testing: `verifyCaseSearch` runs the pure rule and the real 187-case list from
  `src/data/scenarios.js` (content data; no protected import).
- Risks: the 2D case picker inside `App.jsx` was not changed; that file is 727 KB and cannot be
  sent through the connected GitHub tool. The item stays open for 2D until that path exists.
- Completion: 3D search implemented and tested; 2D search open (noted in the report).

## UIX-1505 Call board names the next call
- Feature: station call board (wishlist: "The call board still says drawn at random after you
  pick a call").
- Current implementation: `boardLines` showed "Next call: drawn at random." for every call that
  was not built at the board, including a loaded or drawn call.
- Expected behavior: a loaded call (`{ key, S: { title } }`), a title or a string next call is
  shown as "Next call:" with its title wrapped onto up to three lines. "Drawn at random" stays
  only for an unnamed next call. Built cases keep their age and gender line and condition names,
  and the condition-name lookup is passed in so the text module stays free of the engine.
- Files: `src/sim3d/ui/caseBoardText.js` (new, pure), `src/sim3d/ui/caseBoard.js`,
  `src/scripts/verifyCaseBoardText.mjs`.
- Dependencies: none.
- Testing: `verifyCaseBoardText` (pure node), `verifyUiWiring`, `eslint`, `vite build`.
- Risks: the board canvas draws the new lines through the same code; not viewed in a browser.
- Completion: implemented; not browser-verified.

## UIX-1506 P in the key list
- Feature: pause menu key list (wishlist: "The key list leaves out P to skip the wait").
- Current implementation: `P` calls `call.dispatchNow()` in `call3d.js` but was not listed.
- Expected behavior: the On foot section lists P, "Skip the wait for the call to come in".
- Files: `src/sim3d/ui/keyList.js`, `src/scripts/verifyKeyList.mjs`.
- Dependencies: none.
- Testing: `verifyKeyList` (pure node), `verifyUiWiring`, `eslint`, `vite build`.
- Risks: none.
- Completion: done.

## UIX-1507 Character screen keeps Start visible
- Feature: character screen (wishlist: "The character screen's Start button sits below dozens
  of outfits").
- Current implementation: the whole side panel scrolled, with Start appended after the full
  outfit list.
- Expected behavior: the panel is a fixed header row (title and Start button) above a scrolling
  body that holds the choices. Start is always on screen with a mouse, touch or keyboard, in
  wide and portrait layouts.
- Files: `src/sim3d/ui/customize.js`.
- Dependencies: none.
- Testing: `verifyUiWiring` (source structure check), `eslint`, `vite build`.
- Risks: layout is not viewed in a browser here (no Chromium in this container).
- Completion: implemented; not browser-verified.
