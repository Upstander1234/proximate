# Phase 0 spike results

Plan: `docs/design/3d_transition_proposal.md`, section 10. Measured on this Mac (Apple silicon), 2026-12-14.

## S1 Vehicle (partial: headless model and a browser pad; gamepad and Rapier comparison still open)
- `src/sim3d/vehicle/raycastVehicle.js`: Havok chassis plus four raycast wheels (spring/damper, slip-angle
  lateral force, power-limited rear drive, friction circle with an ABS efficiency factor). Every parameter is
  tagged evidence/approximation/gameplay.
- `src/scripts/verifyVehicle.mjs`: 14/14 headless in Node. Rest compression 0.076 m (expected 0.080), 0-60 mph
  13.9 s, 60-0 mph 53.3 m in 4.0 s (FMVSS 105 limit 102 m), coast-down 0.16 m/s^2, turning circle ~17.3 m
  (crude measure, target 13-18), 3.6 deg body roll at 25 mph, reverse and brake hold.
- Havok runs in Node when given the wasm bytes (`wasmBinary`) and stepped with `physicsEngine._step(dt)`.
- Bug found and fixed while building: Havok `setMassProperties` takes inertia per unit mass; passing kg m^2
  made the ambulance crab sideways instead of yawing.
- Browser pad: `/sim3d-pad.html` (dev server only; not a production entry). Keyboard W drive, S brake then reverse, A/D,
  C cab/chase camera, gamepad triggers and stick. Headless Playwright drove it: accelerated to 13 m/s, hit a
  static block at z~135 and rebounded (collisions work), 0 console errors, ~120 fps.
- Open: gamepad and steering-wheel test, Rapier vehicle controller comparison, wheel meshes, a feel session
  by a human.

## S2 Physiology tick cost (done)
- `src/scripts/benchTick.mjs`: one 0.1 s tick of one patient costs mean ~0.29 ms, p95 ~0.38 ms, p99 ~1.1 ms
  across 8 scenarios; four patients per tick p95 1.8 ms.
- Decision: the call runtime and physiology stay on the main thread. A worker is only worth it for MCI-sized
  rosters; revisit then.

## S5 Bundle (done)
- `tools/bundleReport.mjs` over the current `dist/`: 344 MiB in 5,723 files; one file over the 25 MiB Pages
  limit, the main chunk `assets/index-*.js` at 53 MiB; next largest is the ONNX wasm at 22.5 MiB.
- The 3D mode must load by dynamic import. The main chunk needs its own investigation (separate from 3D).

## S9 Clock (done)
- `src/call/simClock.js` (fixed step, accumulator, catch-up cap, pause, alpha for interpolation) and
  `src/scripts/verifySimClock.mjs` 14/14, including 15 fps and mixed-frame inputs giving exact sim time.
- The drive pad uses it for the 60 Hz physics step.

## S4 Patient body (done, 2026-12-15)
- `sim3d/people/patientBody.js` drives a spawned body from `call/patientRuntime.js`: chest excursion from the
  engine's respiratory rate and depth, pupils and rousing. Checked in the scene by `tools/browser/verifySliceScene.mjs`.

## S8 Stretcher and loading (done, 2026-12-17)
- Rules: `sim3d/equipment/stretcher.js` (heights, rails, straps, brake, mount), `verifyStretcher.mjs` 30/30.
- Model: `tools/blender/stretcher.py` -> `public/models/stretcher.glb`, spec `src/assets/equipment/stretcher.md`,
  built to the reference photographs the owner supplied.
- In the scene: `sim3d/equipment/stretcherView.js` plus the cot keys in `call3d.js`. The cot starts locked in the
  mount, is rolled out on foot at the back of the truck, takes the patient, and goes back in on the compartment's
  own floor rails. Loading is refused until the patient is on it, strapped, rails up and at the floor height, and
  the ambulance will not leave the scene without them. Checks: `tools/browser/verifyCotLoad.mjs` 17/17 and
  `verifyCallLoop.mjs` 20/20. Not done: the player pushing the cot across the ground (it is placed, not driven),
  a scissor undercarriage, and the patient's body on the pad.

## S3 Automation (done, 2026-12-20)
- `tools/browser/shot3d.mjs`: screenshots a 3D page once `window.__proximate3d` exists, returns a bridge round trip
  (scene mesh count and engine class), and with `--backend=webgl2|webgpu|both` loads `src/sim3d/dev/gpuProbe.js` to draw
  the toon material on that backend. Headless and headed both supported.
- Results on this Mac (Chrome 151, Apple silicon): **WebGL2** compiles the toon material and renders in both headless
  (SwiftShader) and headed. **WebGPU**: an adapter is available in both; headed it draws the toon `ShaderMaterial`
  (Babylon converts the GLSL itself); headless on SwiftShader the material did not compile within the probe's 0.8 s.
  The product engine is still `new Engine(canvas)` (WebGL2) everywhere; WebGPU stays an upgrade, as the proposal says,
  and nothing in the product switches to it. Bridge round trip works.

## S6 Editor MCP trial (not run)
It needs the Babylon Editor desktop app and a half day of a person at the keyboard, so it was not attempted in an
unattended session. The decision stands as the proposal's default: **no-go for now**. Everything built so far (world,
vehicle, interiors, stretcher, interaction ring) was written code-first and checked with Playwright, so the Editor is
not on the critical path (risk table: "Editor MCP maturity, not on the critical path"). Revisit if a hand-authored
scene (an interior fit-out by eye) becomes the bottleneck.

## S7 Frame time (done for this Mac; the Intel target is NOT measured)
- `tools/browser/frameTime3d.mjs` (headed, 1080p, slice map, holding W for the window), 6 s runs, headed Chrome:
  fps 118 on every run (the display's refresh, so the GPU has headroom); frame interval p50 8.3 ms, p99 9.7 ms.
  That says nothing about an Iris Xe: an Apple GPU is far faster. Headless SwiftShader numbers are meaningless.
- **Draw calls were over budget, and traffic was the cause.** Budget in the proposal: under about 300 in the cab view.
  0 cars: mean 283, max 515. 24 cars before the fix: mean 636, max 807 (each car was five meshes plus their outline passes,
  about 14 draw calls per car). Fix 2026-12-20: every car of a model is a thin instance of one merged mesh
  (`sim3d/traffic/trafficView.js`); 24 cars now mean 451, max 622. What remains is mostly pedestrians: each person is
  about 29 primitives (the head alone is 8: skin, eye white, iris, pupil, highlight, lash, hair, mouth), so 7 on the
  street cost about 170 draw calls. Open: a distance level of detail for people (drop the eye detail beyond a few
  meters; merge the body into one mesh per material when the pose is static).
- `tools/assetBudget.mjs` (new) checks every GLB against the per-file, texture and triangle caps: 183 models, 11.7 MB on
  disk; the only file over a cap is `vehicles/golfcart.glb` (66,762 triangles, unused by any scene).

## VRM loader evaluation (done: no-go)
The community loader `babylon-vrm-loader` supports VRM 0.x only (VRM 1.0 is listed as a TODO), targets Babylon ^5.19 for
its 2.x line (this project is on Babylon 9), calls itself work in progress, and a Babylon forum thread reports it broken
against the newer material system. Patients and crew are built from the Blender rigs (`person_a.glb`, `person_b.glb`,
spec `src/assets/characters/people3d.md`) with their own toon materials, which already do what the VRM route was for
(per-person look, a rig the pose code drives). Decision: **do not adopt VRM**; the Blender rigs are the character
system. Revisit only if an external VRM library becomes a requirement.

## Minimum hardware profile (named, not yet measured)
Target machine: an Intel Iris Xe class integrated GPU (a 2021 thin laptop), 8 GB RAM, current Chrome, 1080p, WebGL2.
Budgets to hold there: 60 fps with the cab view and a block of street, under about 300 draw calls, about 60 MB first
load. **No such machine was available**; the measurements above are from an Apple-silicon Mac. Any milestone claiming
the budget is met needs a run on a real Iris Xe (or a CI runner with a comparable iGPU) first.

## Verify items closed (2026-12-20)
- **Cloudflare Pages per-file limit: 25 MiB, confirmed** against Cloudflare's own limits page (the cap is per file, not
  per site; 20,000 files per deployment on the free plan). The current build still violates it: `dist/assets/index-*.js`
  is 55.7 MB (53 MiB). Workers static assets have the same 25 MiB cap.
- **Why the main chunk is 53 MiB (found 2026-12-20):** `src/avatar/sprite.js` imports every avatar sprite layer with
  `import.meta.glob("./sprites/*/*.{png,webp}", { eager: true, query: "?inline" })`, which base64-inlines 1,098 WebP images
  (37 MB of source) into the main bundle. It does this deliberately ("an SVG shown through `<img>` cannot fetch external
  images"). The fix is to load layers as URLs and turn them into data URLs at render time (or render them with canvas),
  and it is the avatar subsystem's change, not the 3D mode's, so it was not made here. Until it is, the app cannot be
  hosted on Cloudflare Pages as is, 3D or not.
- **Havok wasm size: 2.09 MB** (`node_modules/@babylonjs/havok/lib/esm/HavokPhysics.wasm`, 2,094,563 bytes); the proposal's
  "about 2 MB" holds.
- **Keyboard Lock (Chrome docs, WICG spec):** only while JavaScript-initiated fullscreen is active; needs a user gesture;
  Esc held about two seconds always exits; the OS may refuse keys it reserves, and the spec says so. **Not confirmed:**
  whether Chrome hands the Meta/Windows or Command key to the page. No source says either way and it was not tried on a
  Windows machine. The held interaction key therefore stays remappable, as the proposal already requires.

## Owner test drive (2026-12-14)
- "Flips out a bit too easily": added front and rear anti-roll bars (computed from same-step compression on
  both sides), halved keyboard steering lock speed (falloff 12 -> 6 m/s) and slowed keyboard steering slew.
  New check: full keyboard lock at 30 mph stays upright (tilt 2.1 deg) and still turns (123 deg). 16/16.
- "Reverse doesn't work": R was a toggle that still needed W. Now S brakes while moving forward and reverses
  once nearly stopped (W does the mirror); verified in the browser (8 m/s forward, then backward).

## Browser physics stepping (2026-12-15)
- `scene.enablePhysics` also steps Havok inside `scene.render()`. The pad steps physics itself (vehicle forces, then
  `pe._step(1/60)`), so every frame got a second step with no tire forces, after the camera was placed: the
  first-person eye trailed the cab by one frame (0.27 m at 16 m/s, into the bulkhead). Any page that steps physics
  manually must set `scene.physicsEnabled = false`. Check: `tools/browser/verifyCockpitCamera.mjs` 4/4.
- Parked drift at headings other than 0 was a period-2 sign flip of the low-speed lateral slip force under the
  explicit 60 Hz step; the force is now capped at half the one-step stopping force (roll effective mass included).
  `verifyVehicle.mjs` 19/19 per type, including parked at three headings.

