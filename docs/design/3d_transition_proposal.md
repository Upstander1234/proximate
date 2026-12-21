# Proximate 3D transition: investigation and technical proposal

Status: proposal of 2026-12-14, **implementation well under way; current status is in `next_steps.md`**. The
sections after it are the original proposal and are kept as written except where a status note says otherwise.
Scope: the Medical Simulation side of Proximate, and (owner direction,
2026-12-14) Zero-To-Hero as well: the life-sim world moves into the same 3D
world. The one Zero-To-Hero element that stays 2D is the player's avatar
(`src/avatar/`, the layered illustrated portrait). `src/education/` is
untouched.

**Art direction update (2026-12-14).** The 3D world matches the avatar's art
style: the soft anime illustration look in `docs/art-brief/ART_BRIEF.md`
(clean line art, soft cel shading, realistic adult proportions, not
photoreal, not chibi), rendered in 3D. This replaces the photoreal "Arma 3
look" in sections 0, 4 and 8 wherever they conflict. What carries over from
the Arma reference is the grounded interaction design, equipment that is
shaped and behaves like the real thing, and the restrained UI; what changes
is the rendering: toon shading with outlines instead of PBR realism. See
section 8.1.

> **Status:** current state and next steps live in `next_steps.md`; this file keeps the original reasoning.

Method: read the source directly (`src/physio/`, `src/physiology.js`,
`src/App.jsx`, `src/scope.js`, `src/mapGraph.js`, `src/data/maps.js`,
`src/data/hospitals.js`, `src/devices.js`, `src/RootApp.jsx`, the deleted
`DrivingScene.jsx` and `Coop3DWalk.jsx` from git), the archived handoff, the
ACM-E reference doc, the ACM-E mod in `~/Downloads/ACM-Extended-main`, and
current engine and tooling documentation (sources at the end). Claims marked
"verify" were not confirmed by running code.

---

## 0. The short version

1. **Engine: Babylon.js 9 with Havok physics, code-first, inside the existing
   Vite app, lazy-loaded as its own mode.** Not Unity, not Godot. Three.js with
   Rapier is a credible second choice; the reasons it loses are in section 5.
2. **The physiology engine is already framework-free, and its contract with
   the game is narrow.** `physio(s)` advances every patient to `s.t`;
   interventions enter through `giveDose(s, ...)`/`s.doses`; the engine reads
   about twenty fields of `s` (listed in section 1.3). The 3D layer can drive
   it without touching `src/physio/`.
3. **The hard part is not the renderer. It is `App.jsx`.** The call runtime
   (dispatch, crew tasks, device refresh, measured vitals, scene/transport
   phases, resolve, scoring, debrief) lives inside 11,126 lines of React
   `setG` closures. A 3D mode needs all of it. Extracting a framework-free
   call runtime is the first engineering phase and the main schedule risk.
4. **Do not build on the old driving prototypes.** `DrivingScene.jsx` (2,552
   lines, Three.js) was a kinematic `{x,z,yaw,speed}` model with no physics
   engine, no wheels, axis-aligned box colliders, timed obstacle spawns and
   primitive or blocky assets, all in one React component. The owner
   deleted it, the `three` dependency and the Kenney model packs on purpose
   (confirmed 2026-12-14). Nothing in it is carried forward except lessons.
5. **The ACM-E files are reference only.** The mod has no license file, bundles
   KAT-authored content (Arma Public License family, which restricts use to
   Bohemia platforms), and most of its devices model real branded products.
   We study its interaction design and build original assets.
6. **The Babylon.js Editor and its MCP server should not be the backbone of
   the workflow.** The MCP server is version 0.1.0 and needs the desktop
   Editor running. The dependable loop is code-first scenes plus a
   development-only Proximate bridge driven by Playwright, which this repo
   already uses. Try the Editor MCP in a time-boxed spike.
7. **Realistic visuals are mostly an art-production problem.** The engine
   choice does not create Arma-grade equipment and patients. Budget for a
   human 3D artist or licensed models for the ambulance, the patient body and
   the core devices. AI-generated meshes will not reach the bar.

---

## 1. Current application architecture

### 1.1 Shell and modes

- `src/main.jsx` renders `RootApp`. `RootApp.jsx` (116 lines) chooses between
  `App` (the game, `mode === "game"`) and `EducationApp`
  (`mode === "education"`). The education platform is fully separate: its
  own auth (Firebase), its own screens, no shared code with the engine.
- `App.jsx` (11,126 lines) holds the whole game as one state object `g`
  (`blank()` defaults, `CARRY` for fields that survive resets) and a phase
  machine (`title`, `saves`, `gmodePick`, `level`, `department`, `vehicle`,
  `partners`, `scope`, `kit`, `station`, `response`, `approach`, `arrived`,
  `scene`, `transport`, `debrief`, `shiftSummary`, and the Zero-To-Hero
  phases).
- The simulation clock is a `setInterval` inside a React effect
  (`App.jsx` around line 2804) that runs while the phase is `scene`,
  `transport`, `response` or `approach` and no modal is open. Each tick
  advances `t` by `0.1 * speed` seconds (20x during "skip transport").
- `response` and `approach` are timers: `travelTimes(s)` (`scope.js`) computes
  `drive` from `shortestPath()` over the map graph times a code multiplier,
  and the phase flips when `t` passes it. Driving is not simulated today.

### 1.2 The physiology engine

- `src/physio/` is about 24,000 lines: `patient.js` (the `Patient` class,
  `update(dt, s)`, `vitals()`), `cardiovascular.js` plus the full-loop ODE,
  `respiratory.js`, `renal.js`, `metabolic.js`, `neuro.js`, `obstetric.js`,
  `pk.js` (3,034 lines), `conditions.js` (9,675 lines), and smaller modules.
- `src/physiology.js` is the public interface: `physio(s)` (step every
  patient in the roster to `s.t`, return active vitals), `roster(s)`,
  `setActivePatient`, `activePatient`, `giveDose(s, dose)`, `critical`,
  `arrestWarning`, `outcomeReport`.
- No module in `src/physio/` imports React, touches the DOM, or reads the
  clock. It is safe to run in a Web Worker or in Node, and the suites already
  run it in Node.

### 1.3 The engine's contract with game state (measured by grep)

Fields of `s` read inside `src/physio/` and `src/physiology.js`:
`t`, `doses`, `infusions`, `_roster`, `patient`, `activePatientId`,
`_spawnQueue`, `_lastSpawn`, `_deliveryEvent`, `supine`, `lifted`,
`liftedAt`, `leftLateralTilt`, `cleared`, `aspirated`, `scen`,
`customParams`, `phase` (only in the mortality grace guard), `onSceneAt`,
`neonatalBloodLoss`, `neoCompressions`, and `given` (UI bookkeeping that
conditions are told not to trust).

This is the whole seam. A 3D call runtime that maintains these fields
correctly drives the same physiology the 2D game does. Interventions are
records in `s.doses` keyed by `PROCS`/`DRUGS` ids and applied by
`applyProcedures()`/`updateDrugs()` in `pk.js`.

### 1.4 Systems around the call

- **Maps and routing:** `src/data/maps.js` defines three maps (city,
  suburban, rural) as nodes, directed edges with `speedMph`, `type`
  (`arterial`, `local`, gravel), names, and buildings with `node` and
  `offset`, in meters with +y north. `src/mapGraph.js` provides
  `shortestPath(map, from, to, weather)`, routing points mid-street,
  `nearestStation`, `pickIncidentBuilding`, `pathToWaypoints`,
  `edgesAtNode`. The functions take a map object, so a new small map does
  not need to be registered in `MAPS`.
- **Hospitals:** `src/data/hospitals.js` `chooseDestination(map, point,
  capability, weather)` with designations. The suburban map has one hospital
  (a known defect: destination choice is vacuous there).
- **Fleet and crew:** `src/fleet.js` (departments, vehicle kinds, seats,
  personnel stats, fail chances, bag access per vehicle), `src/gear.js`
  (bags, pockets, 92 crew `TASKS`, readbacks), `src/station.js` (downtime).
- **Devices:** `src/devices.js` declares pulse ox, capnography, art line, BP
  cuff, thermometer, leads, pads with region, scope level, bag and a
  `reads(v)` function. Attached devices live in `g.devices`; the game loop
  refreshes them once a second.
- **Exposure:** `src/clothing.js` is the patient clothing/exposure lock that
  gates torso devices and crew actions (pinned by `verifyPatientExposure`).
- **Minigames:** 27 components in `src/components/*Minigame.jsx`. The
  playthrough findings in `CLAUDE.md` document why most of them fail the
  realism directive (printed targets, percent sliders, coaching scripts,
  multiple choice in place of observation, no indication gating).
- **Dialogue:** `src/dialogue/` (deterministic layer, optional local LLM);
  one-way from physiology.
- **Co-op:** `src/coop.js` plus a WebSocket relay, last-write-wins.

### 1.5 Build and hosting facts that matter for 3D

- Hosting is Cloudflare Pages per the user; Firebase is used only for
  Firestore and Storage rules (`firebase.json`).
- The current `dist/` has a **55.5 MB main chunk** (`index-*.js`) plus a
  23.5 MB ONNX wasm and the LLM worker. If that build is current, the main
  chunk is above Cloudflare Pages' per-file limit (25 MiB, confirmed 2026-12-20) and is a
  load-time problem in any case. The 3D mode must be a separate dynamic
  import so neither the 2D game nor the education site pays for it, and the
  main chunk should be investigated independently.

---

## 2. Systems to preserve

| System | Where | Treatment in 3D |
|---|---|---|
| Physiology engine | `src/physio/`, `src/physiology.js` | Unchanged. Authoritative. Suites keep running. |
| Conditions, drugs, procedures | `conditions.js`, `data/drugs.js`, `data/procedures.js`, `pk.js` | Unchanged. 3D interactions emit the same dose/procedure records. |
| Scenarios | `data/scenarios.js` (188) | Reused: condition, patient block, dispatch text, location type. Prose and `resolve()` reused by the call runtime. |
| Map graph and routing | `data/maps.js`, `mapGraph.js` | Reused as the road network source for 3D road generation, GPS routing, AI traffic lanes and unit ETAs. |
| Hospital selection | `data/hospitals.js` | Reused. |
| Device read rules | `devices.js` | Reused as the starting point of a measurement layer (section 7.5). |
| Exposure lock | `clothing.js` | Reused as the rule; in 3D the clothing is a real mesh the player cuts or removes. |
| Scope of practice, protocols | `scope.js`, `scopes/`, `protocols/` | Reused. |
| Crew model | `fleet.js`, `gear.js` TASKS | Reused as data; execution moves to the call runtime. |
| Dialogue | `src/dialogue/` | Reused (text and voice), with the known quality defects. |
| Education platform | `src/education/` | Untouched. Stays on its own `RootApp` branch. |
| Zero-To-Hero | `src/campaign/` | Untouched. |
| 2D Medical Simulation | `App.jsx` and components | Keeps running until the 3D mode reaches parity per feature. Saves stay compatible. |
| Regression suites | `src/scripts/`, `tools/browser/` | Kept; new suites added for vehicle, traffic, interaction and call runtime. |

---

## 3. Existing driving and world-simulation code

### 3.1 What exists

- **Travel-time model (live):** `scope.js` `travelTimes()` from the map graph,
  code multiplier, vehicle type multiplier, weather on gravel edges. Correct
  for ETAs and other units; it becomes the GPS and AI-unit layer in 3D.
- **`DrivingScene.jsx` (deleted by the owner, present at HEAD
  `0e63025`, 2,552 lines, Three.js 0.185).** Its own header records that the
  version before it was a rail (position sampled off the route, arrival by
  timer). The rewrite added free steering, a GPS HUD, siren with Doppler,
  "pull over" by distance, cross streets from map data, building placement
  from map data, and a crash sequence.
- **`Coop3DWalk.jsx` (deleted by the owner, 270 lines)** and a
  co-op 3D drive: co-op-only first-person walk-in and drive.
- **2D `DrivingMinigame.jsx`** (recorded in the archive, no longer in the
  tree): a canvas lane-dodging game feeding a `speedBoost`.
- Assets used by them: Kenney Car Kit, City Kit, Blocky Characters,
  furniture and racing packs under `public/models/` (deleted by the owner).

### 3.2 Why none of it is a foundation

- **No vehicle dynamics.** State is `{x, z, yaw, speed, steerVel}` with
  per-vehicle `maxSpeed`, `accel`, `turnRate`, a damped steering velocity,
  constant `BRAKE` and `DRAG`, and a friction multiplier for gravel. No
  wheels, suspension, weight transfer, tire slip, mass or inertia. An
  ambulance and a sports car differ by three numbers.
- **No physics engine.** Collisions are axis-aligned boxes
  (`boardColliders` with `hw`/`hd`), so rotated vehicles collide as
  rectangles that cannot rotate, and nothing responds physically.
- **Traffic is an arcade hazard spawner.** `CODE_TUNING` spawns obstacles
  every 1.05 to 1.6 s with a pedestrian chance; traffic does not follow
  lanes, signals or right-of-way, so "pulling over" cannot be emergent.
- **Monolith.** World generation, vehicle model, cockpit, traffic,
  pedestrians, audio, HUD and walking all live in one React component's
  effect. None of it is testable without a browser.
- **Disconnected from the call.** It was a full-screen overlay between
  phases; arrival and consequences fed back as `speedBoost` and log lines.
  The patient compartment did not exist, and physiology did not run inside
  it as a place.
- **Art direction.** Primitive boxes and Kenney blocky packs are the
  opposite of the requested grounded look.

Keep the lessons: real map geometry, siren audio with Doppler, ref-based
frame loops outside React state, and real-keyboard Playwright driving tests.

---

## 4. Arma 3 reference material in Downloads

### 4.1 What is there

Searched `~/Downloads` (1,380 entries, scanned to depth 4 for `.pbo`, `.p3d`,
`.paa`, `.rtm`, `mod.cpp`, `.bisign`).

| Item | What it is | Relevant |
|---|---|---|
| `ACM-Extended-main/` (1.5 GB) | Source tree of ACM Extended (ACME) v1.4.1.1, an Arma 3 medical mod by "mavis" built on Blue's ACM, which extends ACE3 Medical. HEMTT project, SQF code, React UI. | Yes, primary reference. |
| `A3VR-ACM_PLAN.md` | A separate planning document for a VR project that interacts with ACM-E in Arma. | Context only. Its rule "ACM-E is a black box, never modify or redistribute it" matches this plan. |
| `Arma 3 Preset 72nd ESG *.html` (4 files) | Launcher mod lists (ACE, ACRE2, ACM Extended, KAT-related, animation mods). | Context only; no assets. |
| `Arma3_Uppie_72nd_Export/` | Player profile, keybinds and launcher preset. | Keybinds show the ACE interaction scheme (context only). |

No other Arma medical mod (KAT, ACE source) is on disk.

### 4.2 ACM-E asset inventory

All files are Arma-native formats. File counts across `addons/`:

| Category | Format | Count | Contents | Browser conversion | Reuse |
|---|---|---|---|---|---|
| 3D models | `.p3d` (264 MLOD editable source, 4 ODOL binarized) | 268 | IV bags 250/500/1000 mL; drip chamber, line segments (clear, blood, plasma, propofol), luer lock, carabiner, IV double hanger; NRB mask and bag; pocket BVM bag/mask/canister; airway devices on the face (ETT, i-gel, NPA, OPA); O2 D and M9 cylinders and tubing; Accuvac suction; Tempus Pro monitor and Tempus LS defibrillator with mounts, monitor cable; Ventway ventilator and circuits; blood cooler (1, 2, 4 unit, open/closed); exam gloves; medical chests and lids (many label variants); Hardigg case lids; SKED litter (open, rolled, wrapped, slings, straps); Talon II litter (folds, straps, carry bag); HPMK hypothermia kit; QTTS fluid warmer parts; eye covers; litter pump shelf; wheel carrier. | MLOD can be read by community tools (Arma Toolbox for Blender, P3D readers) and exported to glTF. | **No.** Reference only. |
| Textures and UI | `.paa` (+ `.rvmat` materials) | 3,098 | Model textures (color, normal, specular sets), device panels, body-map art, casualty card art, inventory icons, and pre-rendered image sequences for procedures (see 4.3). | Convertible with TexView or pal2pace to PNG. | **No.** Reference only. |
| Animations | `.rtm` | 146 | BVM poses (head, side, prone; standing, low, two-person, with airway variants; in/loop/out), CPR stop, lying state, recovery position, IV stand hold. | Skeleton is Arma's; retargeting is possible in principle. | **No.** Use as motion reference for original animation. |
| Sounds | `.ogg`/`.wav` | 334+ | Breaths (in/out, crackles), wet and dry gag, chest seal, syringe draw, Kelly clamp, narc box, ventilator running and dial clicks, roller clamp, IV cap, junctional packing, exposure. `addons/circulation/sound/license.txt` credits Freesound items under CC BY 4.0. | Directly playable. | **Only the credited Freesound originals, obtained from Freesound itself with attribution.** Nothing extracted from the mod. |
| Fonts | `.ttf` via frontend | 2 | Roboto Condensed (OFL), DejaVu (free license). | Yes. | Use from their original sources if wanted, not from the mod. |
| Code and docs | `.sqf`, `.hpp`, `.md`, React | thousands | Treatment logic, UI architecture docs, design rules, audit notes. | n/a | Read for design ideas. Do not copy code. |

**License position.** The repository has no LICENSE file, so by default all
rights are reserved by its authors. `addons/*/config.cpp` lists authors
"mavis", "ACME", "INFERNO", "Lynx", and the KAT Advanced Medical authors
(`Katalam`, `MiszczuZPolski`, `Mazinski`); KAT is published under the Arma
Public License Share Alike, which limits use to Bohemia Interactive
products. ACE3's code is GPLv2 but that does not license this mod's art.
Several models depict trademarked products (Tempus Pro, Ventway, Accuvac,
SKED, Talon II, HPMK). Conclusion: **no ACM-E asset is reused, converted or
redistributed. The originals are not modified.** They are studied, and
Proximate builds original, unbranded equivalents.

### 4.3 What makes ACM-E visually effective (design lessons)

From the files and `docs/design/acme_ui_reference.md`:

1. **Outcomes are physical observations, not announcements.** An IV flush
   plays `blood_return_flush` (180 frames, then `post_flush_secure`) when the
   line is patent and `resisted_no_return` when it is not
   (`fn_ivFinishFrame.sqf`). The player reads patency from the hub. The
   thoracostomy has `thora_hole`, `thora_hole_wide`, `thora_pleura` stages.
   This is exactly the "failures are discovered, not announced" rule.
2. **Equipment exists as objects with states.** Bags hang or are held, lines
   connect with luer locks, cylinders feed masks, litters fold and strap.
   Inventory has custody (self, patient, vehicle).
3. **Restrained UI.** Their own `design.md`: flat charcoal palette, no glass,
   reflection, backdrop filter or glow; motion only where it reports a
   physical fact (flow stripes only when fluid actually flows; "held, stopped,
   empty, disconnected, nonperfusing and stale bags cannot claim moving
   flow"). Their architecture doc: "a missing value is not a zero reading",
   and the UI "must not expose underlying simulation values merely because it
   can read them."
4. **One menu for the patient, close-up views for the hands.** A medical menu
   with a body silhouette, overview of findings, activity log and quick
   view; then full-screen close-up procedure screens with a tool palette on
   the right (counts), drag the tool to the anatomy.
5. **Animation sells the work.** Many BVM pose variants exist because the
   provider's posture depends on where they kneel and whether a second
   person helps.

Translation to Proximate: keep 1, 2, 3 and 5 literally; replace 4's 2D
close-up screens with a 3D focus mode on the real patient model (section 7.4).

---

## 5. Engine comparison

Requirements that decide it: runs in a browser tab at proximate-ems.org with
no install; shares memory and code with a JavaScript physiology engine
stepping at 10 Hz; first-person on foot and in a vehicle; real vehicle
physics; traffic; React UI integration; Cloudflare static hosting; and an
agent (Claude Code) that can build, inspect and playtest it.

| | Babylon.js 9 | Three.js (+ Rapier) | Godot 4 web | Unity 6 web | PlayCanvas |
|---|---|---|---|---|---|
| Runs as JS in the page | Yes | Yes | WASM, own runtime | WASM, own runtime | Yes |
| Shares the JS physiology engine directly | Yes | Yes | No: JavaScriptBridge per call | No: jslib bridge, or a forbidden C# port | Yes |
| Renderer | WebGPU or WebGL2, fallback built in | WebGL2; WebGPURenderer with fallback | Compatibility renderer only (WebGL2); no WebGPU | WebGL2 default; WebGPU experimental/limited | WebGL2, WebGPU beta |
| Physics | Havok (WASM) integrated: rigid bodies, constraints, raycast/shapecast, character controller | Rapier (WASM): rigid bodies, character controller, `DynamicRayCastVehicleController` | Built-in | PhysX | ammo.js |
| Vehicle | No official controller; community Havok raycast vehicles | Rapier raycast vehicle (thin docs) | VehicleBody3D | WheelCollider | Community |
| Animation | Skeletons, blending, retargeting (9.0) | Skeletons, blending | Strong | Strong | Good |
| Editor | Babylon.js Editor 5 (desktop) | Minimal | Strong desktop editor | Strong desktop editor | Cloud editor (SaaS) |
| Agent tooling | Official Editor MCP (0.1.0), official Inspector CLI (experimental), Babylon tool MCP sessions | Community MCPs | Community MCPs | Community and vendor AI tools | Official editor MCP (verify) |
| React integration | Canvas in a React tree; UI as React overlays | Same, plus React Three Fiber | iframe | iframe | Canvas |
| Download size | Tree-shakable ES modules plus Havok wasm (2.09 MB, measured 2026-12-20) | Smallest core | 10+ MB engine wasm (verify) | Tens of MB typical | Moderate |
| Mobile | WebGL2 on mobile works | Same | Works, single-threaded | Supported, heavy | Good |
| Language | TypeScript native | JS/TS | GDScript (C# cannot export to web) | C# | JS |

### 5.1 Ruled out

- **Unity WebGL.** The physiology engine is JavaScript. Unity would hold it
  across a jslib bridge every tick or push toward porting it to C#, which the
  project forbids. Large builds, slow iteration, iframe isolation from React,
  and the engine's runtime terms. The only argument for it (tooling and
  vehicle assets) does not outweigh owning two languages and two runtimes
  around the core asset.
- **Godot web.** Same bridge problem. Web export is limited to the
  Compatibility renderer on WebGL2, single-threaded by default, and C# cannot
  export to the web. Good engine, wrong deployment shape for this project.
- **PlayCanvas.** Credible engine, but the editor is a hosted service, so the
  source of truth for scenes would live outside git, and its physics
  (ammo.js) is the weakest of the JS options.

### 5.2 Babylon.js versus Three.js

Three.js would work. It has the largest community and Rapier has a shipped
raycast vehicle controller. It loses here because the project would assemble
and maintain the integration layer itself: physics, character controller,
spatial audio, in-world GUI, inspector, asset loaders and compression,
navigation, and debugging tools come from different authors with different
release cadences. Babylon.js ships these as one versioned engine: Havok
integration, a physics character controller, the audio engine, GUI on
meshes, navmesh, glTF with Draco/meshopt/KTX2, Inspector v2, frame graph,
and an engine-team-maintained agent bridge (Inspector CLI). Babylon is also
TypeScript-first, which matters because the whole design depends on typed
boundaries between eight concerns.

The real Babylon weakness is the vehicle: there is no official Havok vehicle
controller (a long-standing feature request). That is acceptable. A raycast
suspension vehicle is a well-understood ~500-line component, and we want our
own anyway so it can be tuned against ambulance data and tested headless.
If the Havok raycast API proves inadequate in the spike, Rapier can run as
the vehicle physics inside a Babylon scene; physics and rendering are
separable.

### 5.3 Recommendation

**Babylon.js 9 + Havok, written as code (TypeScript under a new top-level
module), rendered into a canvas mounted by a new lazily loaded React mode.**
WebGPU when available, WebGL2 otherwise, chosen at startup. The Babylon.js
Editor is optional tooling, not a dependency.

---

## 6. Proposed architecture

### 6.1 Layers and boundaries

```
  React UI (overlays, menus, debrief, settings)      src/sim3d/ui/
        |  subscribes to snapshots, sends intents
  Presentation (Babylon scene, cameras, materials)   src/sim3d/render/
        |  reads world, vehicle, character, presentation state
  Interaction (focus, grab, attach, use, sites)      src/sim3d/interaction/
        |  emits clinical commands, never writes physiology
  Characters and animation (player, crew, patient)   src/sim3d/characters/
  Vehicle simulation (ambulance dynamics, lights)    src/sim3d/vehicle/
  World simulation (roads, traffic, pedestrians)     src/sim3d/world/
        |
  Call runtime (scenario, dispatch, crew, devices,   src/call/   (framework-free JS)
     measurement, commands, scoring, debrief)
        |  maintains the s-fields in section 1.3, calls physio()/giveDose()
  Physiology engine (unchanged)                       src/physio/, src/physiology.js
```

Rules:

1. Nothing below the call runtime knows that 3D exists.
2. The call runtime imports no React and no Babylon. It runs in Node for
   tests and can run in a Web Worker.
3. The interaction layer emits **commands** (`ApplyDevice`, `RemoveDevice`,
   `CutClothing`, `PositionPatient`, `Administer`, `Ventilate`, `Speak`,
   `AssignCrewTask`, `LoadPatient`...). The call runtime validates them
   against scope, kit custody, exposure and the patient's physical state,
   then writes `s.doses`, `s.devices`, `s.supine` and so on. A command can
   be refused by the physical world (no cuff in hand) but never by a hidden
   rule that the player cannot see.
4. The call runtime emits **observations**:
   `{channel, value | null, quality, measuredAt, source}` per attached
   device and per finding the player physically elicited. The monitor mesh,
   the HUD and the debrief render observations only. This is the stateful
   monitor design already in the engine queue (value, measuredAt, quality,
   status) and it removes the unmeasured-vitals leak class for good.
5. The **patient presentation adapter** is read-only: it maps engine fields
   to visual parameters (breathing rate and depth from the engine's
   respiration, chest asymmetry for pneumothorax, skin tone from saturation
   and perfusion, diaphoresis, seizure state from `pat.seizing`, eye opening
   and motor response from the neuro model, bleeding rate per wound). Where
   the engine lacks a field (stored pupil diameter, per-region pain), the
   visual waits for an engine mechanism; it is not faked.
6. Rendering and UI never call `physio()`.

### 6.2 Time and synchronization

One authoritative clock, owned by the call runtime.

- **Fixed step with an accumulator.** Sim time advances in fixed 0.1 s steps
  (matching the current game and `verifyTickSize`'s coverage), driven from
  `performance.now()`, not from `setInterval` firing. A dropped or slow frame
  runs the missed steps on the next frame, so physiology never slows down
  relative to elapsed time. Catch-up is capped per frame (a long stall is
  treated as a pause, the same reasoning as the engine's own `MAX_TICK`
  clamp). Vehicle and character physics run their own fixed 60 Hz substep
  from the same clock source.
- **Commands are timestamped** with the sim time at which the player acted,
  queued, and applied at the next sim step boundary by the call runtime,
  which validates them first. Their effects reach the patient only through
  `s.doses`, device state and the other engine-read fields.
- **Observations are timestamped** (`measuredAt`) and published with each
  snapshot. Rendering interpolates presentation state between the last two
  snapshots, so animation is smooth at any frame rate without inventing
  values.
- **Vehicle physics never writes physiology.** It publishes accelerations
  and impacts. The call runtime may turn them into measurement artifact or,
  later, into an injury command processed by an engine trauma mechanism
  (section 11, crash consequences).
- **Pause is global.** Menu open, settings, or a hidden tab
  (`visibilitychange`) pauses the sim clock, physics, traffic and audio
  together. Nothing else pauses physiology; a unit arriving is a radio call
  and a vehicle pulling up.
- 3D mode runs sim time equal to wall time. No speed multiplier during a
  call. An explicit skip, where offered, keeps physiology running exactly as
  "skip transport" does now.

### 6.3 Continuity

There is one world and one call. Station, street, scene, ambulance
interior, and hospital bay are places in the same scene graph (streamed in
cells), not phases that replace each other. The ambulance is one entity: cab
and patient compartment are connected interiors; the player moves between
the driver seat, the bench and the captain's chair, or through the side door.
When the player treats in the back, the partner drives: an AI driver
controls the same vehicle dynamics along the GPS route. That AI driver is
required anyway and doubles as the accessibility option for players who
cannot drive.

### 6.4 Where the physiology runs

Start on the main thread inside the call runtime. Measure tick cost in the
first spike. If one 10 Hz step (all patients, all substeps) exceeds about
2 ms on a mid laptop, move the call runtime to a Web Worker and send
snapshots (observations plus presentation fields, a few KB) to the main
thread. The engine is already worker-safe.

### 6.5 Integration with the existing app

- `RootApp.jsx` gains a third mode, loaded with `React.lazy(() =>
  import("./sim3d/Sim3DApp"))`. The 2D game and education never download
  Babylon.
- 3D mode reuses save slots through `saves.js` with a new `renderMode` field
  defaulting to 2D; old saves load unchanged.
- Shared screens (title, scope, kit selection, debrief) are reused as React
  components where they make sense; the scene itself is the canvas.
- `App.jsx` is not rewritten. Logic moves out of it into `src/call/` one
  piece at a time, with the 2D game switched to call the extracted
  functions, so both modes share one runtime (section 10, phase 1).

### 6.6 Vehicle

- Chassis rigid body (Havok) with mass and inertia of a Type III ambulance
  (a cutaway van chassis with a modular box; gross weight on the order of
  6 to 7 t, high center of gravity; the exact numbers come from a
  manufacturer spec sheet and get cited in the code, per the "identify
  numbers" rule).
- Four raycast or shapecast wheels: spring and damper suspension, a simple
  slip-based tire model with load sensitivity, rear-wheel drive with an
  automatic transmission and torque curve, brakes with ABS approximation,
  steering ratio and speed-sensitive assist.
- Scope tiers, to keep driving from eating the project. First release:
  weight and inertia, convincing acceleration and braking, steering, basic
  suspension over road irregularities, collisions, mirrors and dash, traffic
  that yields to lights and siren, GPS and dispatch. Deferred: detailed tire
  model, transmission detail, ABS nuance, complex traffic behavior. The
  vehicle module keeps those as replaceable parts, not rewrites.
- Three driving modes, all on the same vehicle physics: **manual** (the
  player drives), **partner-driven** (the AI partner drives the GPS route
  while the player treats or rides), and **assisted** (the player drives with
  optional aids: route guidance on the windshield, speed-sensitive steering
  help, automatic braking before a collision). The physics never changes
  between modes, only who or what supplies the inputs. Driving is never a
  barrier to the medical content.
- Validation targets (headless Node tests on the vehicle module): stopping
  distance from 30 and 60 mph, curb-to-curb turning circle, 0 to 60 time,
  body roll in a lane change, rollover threshold. Each target cites a source.
- Controls: keyboard, mouse steering, gamepad and steering wheels through the
  Gamepad API. Emergency lights and siren modes (wail, yelp, hi-lo, air
  horn) on dash switches the player can press in the cockpit and on keys.
- Cockpit: first-person camera at the driver's eye point; working mirrors
  (render targets at low resolution and rate), gauges, MDT screen with the
  GPS route, radio head.

### 6.7 World, traffic, pedestrians

- **Roads from the map graph.** Generate road meshes, lanes, sidewalks,
  intersections and signals from a map in the existing schema (nodes, edges
  with `type` and `speedMph`). The first prototype uses a new small map in
  that schema so `shortestPath`, `chooseDestination` and ETAs keep working.
- **Traffic** is agent-based on a lane graph: Intelligent Driver Model car
  following, signal and stop-sign logic, gap acceptance at turns, and an
  emergency-vehicle response (perceive lights and siren within range and
  line of sight, slow, move right, stop) so pulling over is emergent.
  Agents are kinematic on lane splines and switch to physics bodies only
  when they collide. Traffic density and a seed are part of the scenario.
- **Pedestrians** walk sidewalk graphs, cross at crosswalks, and react to
  sirens. Few, well animated, rather than many.
- **Bystanders and scene composition** come from the scenario and
  incident type (the existing scene-composition queue item).
- **Every building is enterable** (owner direction, 2026-12-17). Built
  2026-12-17: `src/sim3d/world/interiors.js` holds the ground-floor plans
  (residence, shop, hospital, station, corridor block) as plain numbers, and
  `buildWorld` gives every building a hollow shell with its doorways cut. The
  fit-out inside (partitions, floor finishes) is streamed: built within 60 m of
  the player, dropped past 95 m, and pinned for the call address so the room the
  patient is lying in is never dropped. Checks: `src/scripts/verifyInteriorLayouts.mjs`
  (every room reachable on foot from the street, two-sided against a bricked-up
  doorway) and `tools/browser/verifyInteriors.mjs`. **Upper floors and stairs
  built 2026-12-20**: a building of more than one floor gets a straight stair
  (riser 17.8 cm, tread 27.9 cm, 1.2 m wide, headroom over 2.03 m: the model-code
  limits, cited in `interiors.js`), a slab at every floor level with the stairwell
  cut out, open-plan unfurnished storeys, solid sides under each flight and rails
  round the top opening. The stair is placed clear of every partition and every
  street door. The camera collider cannot climb a riser, so a flight is a walking
  surface the on-foot player is lifted onto (`onFoot.setGround`, `world.groundAt`).
  Checks: `verifyInteriorLayouts.mjs` (code limits, headroom, the foot reachable from
  the street, two-sided against a partition in the way) and `tools/browser/verifyStairs.mjs`
  (real W-key walk up a floor, off the top, and not through the side). A footprint with
  no free wall run (a small house plan) keeps solid upper floors. Open: furniture for
  anything but the call address, and a second stair or an elevator for the hospital.

### 6.8 Characters and patient

- Player: first-person arms and hands (IK onto tools), a full body for
  shadows and for the co-op future.
- Crew: the partner drives, carries, assists (holds traction, bags while you
  do compressions), executes crew tasks through the same commands.
- Patient: one rigged adult body to start, with clothing layers as separate
  meshes (so exposure is a real cut or removal and the existing lock rules
  apply), poses for supine, recovery, lateral tilt, sitting, and on the
  stretcher, plus procedural layers driven by the presentation adapter
  (breathing from engine respiratory rate and tidal volume, seizure,
  agonal breathing, posturing, vomiting). Breathing is procedural so the
  player can count it against a stopwatch and get the engine's number.

**Patient character system (spec to write before Phase 3):**

- One canonical base body and skeleton for adults (sex and body-size
  variants as blend shapes on the same skeleton, so every pose, animation
  and attach site works on all of them). Pediatric bodies are a later,
  separate skeleton.
- Clothing and equipment as independent layers skinned to that skeleton,
  each with cut and removed states; proportions never change with clothing.
- Animation in layers: base pose (supine, recovery, sitting, on stretcher),
  physiology-driven procedural layer (breathing, seizure, posturing,
  shivering), reactions (withdrawal to pain, gag, eye opening to voice), and
  face (expression from the neuro and pain state, eyes and lids). An apneic
  patient does not breathe: no animation runs independently of the engine.
- IK for the provider's hands on the patient and for patient limbs moved by
  the provider (positioning a limb, holding an arm out for an IV).
- Transfers (ground to stretcher, stretcher to hospital bed) as physical
  procedures with a crew member, not cuts.

### 6.9 Interaction

See section 7.4 for the design. Implementation: an entity-component model
(`Interactable`, `Grabbable`, `Container`, `AttachPoint`, `Device`) with
anatomical **sites** on the patient skeleton (both upper arms, fingertips,
antecubital and hand veins, chest lead positions, nares, mouth, neck, chest
wall landmarks, thighs). Placement quality is computed from transforms (cuff
center over the brachial artery, sensor on the nail bed, lead at the
landmark) and passed to the measurement layer.

---

## 7. Medical interaction design

### 7.1 Principles (from `CLAUDE.md`, applied to 3D)

- No printed targets, no percent sliders, no numbered scripts, no multiple
  choice in place of observation, no announced failure, no flat timers where
  a technique exists, no procedure without its indication, no reset of a
  procedure by an unrelated event, no unmeasured vitals.

### 7.2 Indication gating becomes physical

In 3D every tool can be picked up. The gate is the patient's body and the
engine state behind it: an OPA meets a gag in a patient whose neuro state
keeps protective reflexes (gagging, vomiting into the existing aspiration
chain in `airwayAttempt.js`); a laryngoscope meets a clenched jaw in a
conscious patient; a BVM on a breathing, awake patient is pushed away.
Defibrillation and cardioversion run through a monitor that analyzes the
rhythm the engine produces. Where the engine does not yet produce the
resisting state, that state is an engine mechanism to build under the
engine rules, not a UI refusal. Destructive actions with no physical
expression (declaring death) need confirmation and evidence (a pulse check
performed, a rhythm strip).

### 7.3 Measurement layer (device models)

`src/call/measurement/` turns true engine values plus physical placement
into observations. Examples: cuff too small or loose reads high; arm below
heart reads high by the hydrostatic offset; a pulse oximeter off the nail
bed or on a cold, vasoconstricted finger gives a poor pleth and dropouts;
leads misplaced distort the trace; motion in a moving ambulance adds
artifact. Each bias cites a published number. This layer does not write
patient state; it only shapes what the device reports.

Built 2026-12-20 (first entries): `src/call/measurement/biases.js`, checked by
`src/scripts/verifyMeasurementBiases.mjs`. Hydrostatic offset 0.77 mmHg per cm (physics,
rho g h, direction per Pickering 2005); cuff-size error (the 80% bladder rule and size
table are the AHA's, the direction is Pickering's, the **magnitude has no anchor and is
tagged so**); pulse oximeter error with Arms 2.0 (FDA: recently cleared devices are
typically within 2 to 3%), drawn once per attachment. Skin-pigmentation bias is documented
by the FDA and is deliberately not modeled until the patient has a skin-tone state to key it
to. The 3D oximeter uses the error; the 2D game does not yet. Not built: poor pleth from a
cold finger or an off-nail sensor, lead misplacement distortion, motion artifact (no single
published number was found for these, so each will be an [A] with the gap stated).

### 7.3a Labeling what is evidence and what is not

Every behavior in the measurement and interaction layers is tagged in code
and in its spec as one of: **evidence-based** (cited physiology or device
data), **approximation** (a simplified version of a real process, stating
what is simplified), or **gameplay abstraction** (a usability concession,
stating why). Debrief and in-game text never present an approximation or an
abstraction as clinical fact. Small technique imperfections produce
realistic variation (a noisier reading, a slower flow, a lower tidal volume),
not a fixed penalty; whether the result matters is decided by the engine.

### 7.4 How the player does things

- **World mode:** walk, look, open compartments and bags, carry items,
  kneel at the patient, move around them, position them, talk.
- **Focus mode:** when the player commits to a body region (look at it and
  hold the interact key), the camera moves to a close working view of that
  region on the real model; the opened bag sits beside them as physical
  items; the hands do the work with mouse movement (wrap and tighten the
  cuff, palpate for the brachial pulse, insert the needle at an angle, push
  the plunger over time). The world keeps running: the monitor alarms, the
  partner talks, the patient moves.
- **Outcomes are read:** flashback in the catheter hub, flush that flows or
  resists, chest that rises or does not, condensation in the mask, EtCO2
  waveform present or flat, Korotkoff sounds through the stethoscope
  (the existing recordings and the auscultation model).
- **Minimal UI:** a contextual verb on hover (no coaching), a patient chart
  that lists only what the player has observed and done (the useful part of
  the ACM-E medical menu and of the current `MedicalMenu.jsx`), and the radio.

### 7.5 First procedures, chosen for fidelity per effort

1. Pulse oximeter (site, sensor seat, pleth quality).
2. Pupils with a penlight (needs pupil state from the engine).
3. Counting breathing by watching the chest (procedural breathing).
4. Intranasal naloxone with an atomizer (draw, attach, split between nares;
   PK already exists as `naloxone_in`).
5. BVM with a two-hand seal (mask leak is a function of hand placement; the
   chest rises only with a seal and an open airway).
6. Manual blood pressure with cuff and stethoscope (later phase; it replaces
   the dead 2D gate rather than reviving `BpMinigame.jsx`).

Status 2026-12-20: 1 (oximeter, with its measurement error), 2, 3 and 4 are in the 3D
scene; 5 is in as timed squeezes (hold the B key: how long is the volume, the gap is the
rate, through the same `bvmQuality` rule the 2D minigame uses), with the mask seal as a
single "mask on his face" state, **not** yet hand placement and not yet airway opening; 6
is not built.

### 7.6 One interaction grammar

Every object uses the same controls, so no device needs its own scheme:
look at it to identify it; reach range to interact; pick up changes custody
and location; held items combine with targets (held thing plus looked-at
thing decides the verb); focus mode is the single way to do fine work and
uses the same mouse gestures everywhere (drag to move, hold to apply force,
release to stop). Mouse and keyboard first, gamepad second. Build this
grammar and two devices on it before adding more equipment.

Interact key (owner direction, 2026-12-14): a held key opens the contextual
interaction for the held item and looked-at target, in the ACE style. The
owner's preferred default is the Windows key. In a browser that key is
reserved by the OS (Start menu on Windows; on macOS it is Command, where
Cmd+W closes the tab). Chromium's Keyboard Lock API can capture it, but only
in fullscreen, and Firefox and Safari do not support that API. Plan: offer the
Windows key as the default when fullscreen Keyboard Lock is active in
Chromium, fall back to a held ordinary key (proposed: F) everywhere else, and
make it remappable. Keyboard Lock checked 2026-12-20 against Chrome's documentation and the WICG spec: fullscreen only, needs a user gesture, a two-second Esc hold always exits, and the OS can refuse reserved keys. Whether Chrome gives a page the Meta or Windows key is **not confirmed** by any source and was not tried on Windows, so the remappable fallback stays.

Built 2026-12-17: `src/sim3d/ui/interact.js`. Holding the key opens a ring of
labels around the crosshair for whatever is under it (ctrl with it opens the
self ring: yourself and the seat you are in), the mouse moves onto a label, and
letting go does that one thing. A label with a branch opens its children when
the mouse reaches it. Providers answer with what the player's own hands can
reach: the light and siren head, the cot, getting in and out, the partner
driving, and the patient's own actions. An action that cannot be done now keeps
its place with its reason, and every entry runs the same code the keyboard
shortcut runs. Before this the key acted on press, which made the warning lights
and the siren reachable only by pixel-hunting a 5 cm button on the console: the
owner reported them as not working. Check: `tools/browser/verifyInteractRing.mjs`.

### 7.7 Assessment from events

The call runtime writes an event log from the start: commands, observations
elicited, device placement quality, delivered effects (tidal volume actually
reaching the lungs, not "BVM selected"), timing, scope checks, scene hazards.
Debrief and scoring read only this log, in separate dimensions: clinical
decisions, assessment, technical execution, timing, reassessment, protocol
and scope, scene management. "Did the right thing" and "did it adequately"
stay distinct.

---

## 8. Asset pipeline

### 8.0 How things get modeled (decision, 2026-12-14)

Importing ACM-E models with renamed labels was considered and rejected.
Renaming removes the trademark problem (a "LifePak" label) but not the
copyright one: the mesh, UVs and textures are the mod authors' work, the
repository grants no license, and part of it is KAT content under a license
that restricts use to Bohemia products. A converted, relabeled copy is still
a copy. The one clean route to those exact models is **written permission
from the authors** ("mavis" for ACM-E, the KAT team for their parts, and
whoever made any model they themselves sourced). That is worth asking for;
until it exists, nothing from the mod enters the repo.

Tiers, by object type:

| Tier | Objects | Method |
|---|---|---|
| A. Simple hard-surface | IV bags, tubing, cylinders, bag-valve masks, OPA/NPA, syringes, vials, gloves, trauma shears, cases, bags, stretcher frame | Built in Blender from real dimensions and photos, by script where possible (Blender 5.3.1 is installed and scriptable headless; verified a scripted .glb export 2026-12-14), then hand-finished. Generic labels. |
| B. Complex devices | Monitor/defibrillator, suction, ventilator, glucometer | Licensed models with commercial game rights (CGTrader, TurboSquid, Sketchfab "standard" license), de-branded; or commissioned. Screens are our own render targets, so only the shell needs to be bought. |
| C. Hero and characters | Ambulance (exterior plus a full interior), patient and crew bodies, clothing | Commissioned artist, or a licensed ambulance model plus a commissioned interior; human bases from CC0 MakeHuman/MPFB output with our own rig. |
| D. Environment | Roads, houses, station, hospital bay, props | CC0 (Poly Haven, ambientCG) plus modular kits we build. |

**Quality over quantity.** A short list of convincing, reusable assets
comes first: the ambulance (exterior and interior), the patient body, the
stretcher, the core equipment (monitor/defibrillator, airway bag and
contents, oxygen, IV supplies) and one well-built station, street block and
residence. Environments are modular kits built in code and Blender, reused
across scenarios; no one-off models per scenario.

Every asset records its source and license in its spec. Device names are
generic or invented (for example "LifeAED") and no logo or trade dress is
copied. ACM-E stays a visual and interaction reference.

### 8.1 Rendering the avatar's style in 3D

- **Shading:** a toon material for everything (two or three lit bands plus a
  soft rim, matching the illustrations' soft cel shading), screen-space or
  inverted-hull outlines at a line weight tuned to the avatar art, and
  painted-look skies and fog. Babylon supports this through Node Material or
  a custom shader; the MToon shading model used by VRM characters is the
  reference. Lighting stays physically placed (sun, interior lights, light
  bars) so night calls and emergency lights still read correctly.
- **Characters:** patients, crew, bystanders and Zero-To-Hero NPCs are 3D
  anime-style humans. VRoid Studio (free) produces exactly this look and
  exports VRM (glTF with a humanoid skeleton and MToon materials); models we
  author there are ours to license. They share one skeleton convention, so
  the patient character system (section 6.8) still applies: blend shapes,
  layered clothing, physiology-driven breathing and faces. A VRM loader for
  Babylon was evaluated 2026-12-20: `babylon-vrm-loader` supports VRM 0.x only and targets Babylon 5, so it is a no-go; the Blender rigs are the character system (`docs/spikes/phase0.md`).
- **The player's avatar stays 2D** (the layered portrait): shown in dialogue,
  the phone UI and menus, never as the 3D body. In first person the player
  has 3D hands and sleeves colored from the avatar's chosen outfit.
- **Equipment and vehicles** keep real-world shapes, sizes and states (the
  clinical realism rules do not change), drawn with the same toon materials.
- **Environments** are built in code and Blender as before, textured with
  painted, low-detail materials instead of photo-scanned PBR textures, which
  is also cheaper on integrated GPUs.

1. **Spec first.** Every asset gets a spec `.md` under
   `src/assets/<category>/` (purpose, real-world reference, dimensions in
   meters, interaction points, states, polygon and texture budget, license).
2. **Sources, in order of preference:** original work by a contracted 3D
   artist (ambulance, patient body, monitor/defibrillator, airway kit);
   CC0 libraries for environment (Poly Haven, ambientCG for materials and
   HDRIs); CC0 human bases (MakeHuman/MPFB output) for patients and crew;
   case-by-case CC-BY models with attribution recorded in the spec. No
   brand names or logos on devices. No Kenney or Quaternius style assets in
   the 3D simulator (wrong art direction).
3. **Authoring** in Blender, exported as glTF 2.0 binary.
4. **Processing** by a script (`tools/assets/pipeline.mjs`, gltf-transform):
   dedupe, weld, prune, generate LODs with meshoptimizer simplification,
   meshopt compression, textures to KTX2 (UASTC for normals, ETC1S for
   color), and a budget check that fails on overruns.
5. **Hosting.** Small assets ship in the Pages build. Large assets go to a
   Cloudflare R2 bucket behind an asset subdomain with immutable,
   content-hashed URLs and a manifest; the game streams world cells and
   loads equipment on demand. Local development serves the same manifest from
   disk.
6. **Budgets** (initial, to verify on hardware in Phase 0): 60 fps at 1080p
   on an integrated GPU (Apple M1, Intel Iris Xe class); under ~300 draw
   calls in the cab view; total first-load download for the vertical slice
   under ~60 MB compressed; textures 2K maximum on hero devices.

---

## 9. Claude Code authoring and playtesting workflow

### 9.1 Facts found

- **Babylon.js Editor MCP** (official, in `BabylonJS/Editor` under `mcp/`,
  package version 0.1.0, Apache-2.0): tools for scene hierarchy, node
  transforms, primitives, lights, cameras, materials, scripts, physics,
  `get_screenshot`, play mode with `simulate_input` and console logs. It
  talks to the running desktop Editor over loopback HTTP, so the Editor app
  must be open. Its own contract document calls itself a shared
  implementation spec, so not every listed tool may be shipped.
- **Babylon tool MCP sessions** (official, June 2026): node material,
  particle and GUI editors expose MCP session URLs.
- **Inspector CLI** (official, experimental, April 2026):
  `npx @babylonjs/inspector` attaches to a running scene that calls
  `StartInspectable(scene)`; queries entities, properties and stats;
  extensible with custom commands. MCP front end planned.
- **Community MCPs** can drive a live browser scene over WebSocket
  (camera, materials, snapshots). Useful prior art, not dependencies.
- This repo already drives Chromium with Playwright (`tools/browser/
  driver.mjs`) and exposes dev hooks (`__proximateTestSetState`).

### 9.2 Proposed workflow

1. **Code-first scenes as data.** Levels are JSON placement files
   (`src/sim3d/world/levels/<id>.json`: prefab id, transform, parameters)
   plus prefabs in code. Claude edits text, the dev server hot-reloads.
2. **Proximate dev bridge** (`window.__proximate3d`), compiled only when
   `import.meta.env.DEV` or a dedicated build flag is set, stripped from
   production builds and checked by a test that greps `dist/`. Commands:
   scene graph, entity properties, numeric spatial queries (bounding boxes,
   distances, raycasts, overlap and reachability checks, which compensate
   for weak spatial reasoning from screenshots), teleport, set camera,
   orthographic top-down debug render with a labeled grid, screenshot,
   perform semantic interactions, read observations and presentation state,
   step the sim N ticks, read performance counters.
3. **A local MCP server** (`tools/mcp/proximate-dev/`) that launches the dev
   server and a Playwright browser and exposes the bridge as MCP tools, so
   Claude Code can inspect, act, screenshot and iterate in one loop. Playwright
   MCP is an alternative for generic clicking; the custom server adds the
   game-aware tools.
4. **Inspector CLI** enabled in the dev build for property-level debugging.
5. **Tests in three tiers:** Node (vehicle dynamics against cited targets,
   traffic, call runtime, command validation, measurement models), browser
   (scripted playthroughs of the slice with real keyboard input and bridge
   assertions, screenshot comparisons), and the existing physiology suites,
   unchanged and rerun per the handoff rules.
6. **Babylon.js Editor:** a time-boxed spike to try its MCP for level layout.
   Adopt it only if it saves work without becoming a second source of truth.
7. **GPU in automation:** headless Chromium falls back to software rendering
   (SwiftShader) when no GPU is available; good for correctness screenshots,
   useless for performance. Performance runs use a headed browser on real
   hardware. Verify both on this Mac in Phase 0.

---

## 10. Phased roadmap

Each phase ends with a gate. No dates; scope is the variable.

**Phase 0, spikes (no product code).** Each spike writes a short report.
(Status of each in `docs/spikes/phase0.md`; summarized in the box at the top.)
- S1 Vehicle feel: Babylon + Havok raycast ambulance on a test pad,
  keyboard and gamepad, measured against cited stopping distance and turning
  circle.
- S2 Physiology tick cost: `physio()` for 1 and 4 patients on the main
  thread and in a worker, on this Mac.
- S3 Automation: Playwright screenshot of a WebGPU and a WebGL2 Babylon
  scene, headless and headed; bridge round trip.
- S4 Patient body: one CC0-based rigged adult, procedural breathing driven by
  the engine's respiratory rate and depth for the `od` scenario, counted by
  eye against the engine value.
- S5 Bundle: lazy 3D mode, measure download; confirm whether the 55.5 MB main
  chunk in `dist/` is current.
- S6 Editor MCP trial (half a day; go or no go).
- S7 Integrated-GPU frame time for a cab view with a block of street.
- S8 Stretcher and loading: a physical stretcher (raise, lower, lock, roll),
  a ragdoll-free patient secured to it, pushed from a doorway into the
  ambulance and locked into the mount, then unloaded, with no clipping and no
  teleport. Gate for building out the treatment environment.
- S9 Clock: the accumulator keeps sim time equal to wall time under
  throttled frame rates (forced 15 fps and frame stalls), and pause stops
  every system together.

**Phase 1, call runtime extraction (hard prerequisite for 3D work beyond
the spikes).** Move the call loop out of `App.jsx` into `src/call/` as pure
modules: phase machine, sim tick, device refresh and observations, command
handling, crew task execution, resolve, scoring and debrief inputs. The 2D
game calls them. Before the first move, record **golden traces**: seeded 2D
runs of a scenario set with a scripted action list, capturing per-tick
patient state, observations and log. After each extraction slice the same
scripts must reproduce the traces (exact for deterministic fields, within
noise for the stochastic ones, judged over repeated trials). Also built
here: the **assessment event log** (section 7.6). Gate: every suite at
baseline, golden traces match, `tools/browser/` checks pass.

**Phase 2, vertical slice A: drive.** Station, one ambulance with interior,
a small road network from a new map in the existing schema, traffic and a
few pedestrians, dispatch on the MDT, drive with lights and siren, park,
exit. Gate: a scripted Playwright run drives from bay to scene; vehicle
tests pass.

**Phase 3, vertical slice B: patient.** The `od` scenario at the scene: kit
from the compartment, approach, responsiveness, breathing by observation,
pulse oximeter, pupils, intranasal naloxone, BVM if needed. Gate: the patient's
breathing rate and saturation change because naloxone entered `s.doses` and
the engine responded; two-sided checks (naloxone given vs not given, assessed
over repeated trials).

**Phase 4, vertical slice C: transport.** Stretcher, loading, partner drives
on the AI controller while the player treats in the back with the monitor
mounted, renarcotization possible as the engine dictates, arrival at the
hospital bay, handoff report from observations, debrief. Gate: physiology runs
continuously from dispatch to handoff with no reset (assert `t` and patient
state continuity across every transition).

**Phase 5, breadth.** Order (user, 2026-12-20): finish everything else before
detailed procedure work. Everything still needed for the 3D game to carry the
whole of Proximate (scope widened by the user, 2026-12-20). Built in slices,
each playable on its own, with a per-feature parity checklist against 2D.

*Call world and vehicle* (built 2026-12-20; checks in `tools/browser/`, chiefly
`verifyCallWorld.mjs` and `verifyCityCall.mjs`)
- The game plays on the city map (`world/maps/cityMap.js` through `gameMap.js`;
  `?map=slice` is the small test map), with signs, parking in front of shops and
  furnished, occupied rooms.
- Doors: cab, rear and curb-side ambulance doors, and building street doors.
- The kit bag rides in the ambulance and its contents work only where it is.
- The player pushes the cot, and writes the handoff report.
- The partner starts in its lane, brakes for cars and passes a stopped one.
- Still rough: furniture and the bag are plain boxes, residents stand still, the
  curb-side door cannot be walked through, the partner swings wide into the bay.

*Built 2026-12-21* (crew, menu, rendering)
- One partner who gets out, follows, kneels and does vitals, pulse ox, cuff, pupils and BVM
  through the 2D crew rules (`call/crewTask.js`, `call/partner.js`, `verifyPartner3d`).
- Escape menu (render distance, sound, sensitivity, text size), minimap, ambient sound,
  see-through windows, kit bag kept out of walls (`verifyPauseMap`).
- A call is loaded as data (`sim3d/call/scenario3d.js`, `?scen=`): od, respArrest,
  panicAttackHyperventilation and benignFaint, staged by `callStage.js`. The in-app mode picks one
  at random. History is a typed line (Enter or the ring) through `call/history.js`, shared with 2D;
  the handoff takes an impression and shows the scenario's own debrief
  (`verifyScenario3d`, `verifyScenarios3d`).
- Built but not wired: `people/playerAvatar.js`, `life/apartment*.js` (needs campaign state
  in 3D). Scenario porting order: `3d_scenario_parity.md`.

*Procedures*
- Manual BP by direct manipulation (click the bulb and valve, place the bell,
  needle bounce), IV with flashback and flush, airway adjuncts with gag, mask
  seal by hand, oxygen delivery, cardiac arrest with CPR and pads, exam and
  auscultation, and the other 2D procedures on the parity checklist.
- A unified medical menu (see `acme_ui_reference.md`).

*Scenarios and crew*
- More scenarios, then the whole library. Crew tasks performed in 3D, partner
  and patient animation, bystanders, voice lines, MCI.

*Avatar*
- 3D player avatar replacing the 2D picture: rigged bodies, face and hair
  options, outfits built from reference images (CC0 or owner-supplied),
  used on foot, in mirrors, menus and dialogue.

*Life and career (Zero-To-Hero in 3D)*
- Player apartment (enter, leave, sleep, eat, change clothes), then daily
  life: travel between places, school, shifts, money, shops, relationships,
  story scenes.

*Polish*
- Audio, accessibility, settings, performance budget on an integrated GPU,
  save compatibility.

Any slice that needs game rules still inside `App.jsx` does its Phase 1
extraction first, so 2D and 3D never carry two copies of a rule.

**Phase 6, consolidation.** Decide per feature whether 2D stays as a fallback
(low-end devices, accessibility) or retires. Mobile input. Co-op on a single
authoritative sim host.

---

## 11. Risks and unknowns

| Risk | Why it matters | Mitigation |
|---|---|---|
| Call runtime extraction | `App.jsx` mixes UI, state and rules; regressions are likely and suites do not cover the front end | Extract in small slices, run both modes on the extracted code, add browser checks per slice |
| Art cost and quality | The requested look depends on assets, not the engine | Fund a 3D artist for hero assets; strict specs and budgets; ship fewer, better objects |
| Patient body and animation | Rig, clothing layers, IK hands on tools, positions, loading onto a stretcher are each hard | Start with one adult body and a few poses; procedural where physiology drives motion |
| Vehicle handling | Too arcade feels fake; too real is frustrating | Tune to cited data, then add optional assists that do not change the physics |
| Motion sickness and accessibility | First-person driving in a browser | FOV, head-bob off, partner-drives option, remappable controls |
| Performance on integrated GPUs | Traffic, mirrors, interiors and shadows add up | Budgets from Phase 0, LODs, cell streaming, mirror resolution and rate limits |
| WebGPU availability | Not universal | WebGL2 is the baseline; WebGPU is an upgrade |
| Main-thread contention | React, Babylon and physiology on one thread | Worker for the call runtime if S2 says so |
| Babylon vehicle | No official controller | Own module, built and tested (`verifyVehicle`); the Rapier comparison was never run because Havok met every check |
| Editor MCP maturity | 0.1.0, desktop app required | Not on the critical path; the trial (S6) was not run and the decision is no-go |
| Hosting limits | 25 MiB per Pages file (**confirmed** 2026-12-20); the main chunk is 53 MiB | Cause found: `src/avatar/sprite.js` inlines 1,098 sprite layers as base64 (37 MB of source). Load them as URLs instead. R2 for the 3D assets. |
| Physics choice | Vehicle simulation is harder than rigid bodies | S1 benchmarks Havok raycasts against Rapier's vehicle controller in the same Babylon scene before committing |
| Minimum hardware | Budgets are guesses until measured | Profile named (Intel Iris Xe class, 8 GB, Chrome, 1080p, WebGL2); **still unmeasured**, the only numbers are from an Apple-silicon Mac (`docs/spikes/phase0.md`, S7) |
| Engine gaps exposed by 3D | 3D shows things the 2D game never had to (pupil size, gag, per-region pain, crash trauma) | Treat each as an engine mechanism under the engine rules, never a visual-only fake |
| Crash consequences | A collision with a patient on board should injure people | Defer; it needs a trauma mechanism, not a stat write |

---

## 12. First playable prototype (the vertical slice)

No features beyond this list. The slice proves four things together: a
convincing drivable ambulance, a convincing physically interactive patient,
procedures that change the existing physiology, and one complete call from
dispatch to hospital handoff. The world stays small until all four work.

**Place:** a station with one bay; about six to ten intersections of a small
suburban grid with one signal and two stop signs; one residence; one
hospital with an ambulance bay. Authored as a new map in the existing
`maps.js` schema so routing, ETAs and destination selection use the
existing code.

**Call:** scenario `od` (`opioidOD`, "Male, 20s. Unresponsive, shallow
breathing, pinpoint pupils."). Chosen because assessment is observable
(responsiveness, breathing, pupils, saturation), the intervention is real PK
(`naloxone_in`, Gaddum antagonism already in the engine), the response is
visible in the body (breathing deepens, the patient rouses), and the
physiology can relapse during transport by itself.

**Flow:**
1. Player stands in the bay beside the ambulance; walks to the cab, opens
   the door, sits.
2. Dispatch tones; the call appears on the MDT with an address; route on the
   GPS.
3. Player starts the engine, switches lights and siren, drives through
   traffic that yields or does not, stops and parks.
4. Exits, opens the side compartment, takes the airway bag and the monitor.
5. Finds the patient; checks responsiveness; watches the chest; applies the
   pulse oximeter; checks pupils with a penlight.
6. Prepares the naloxone atomizer and gives it into both nares; may bag the
   patient with a two-hand seal.
7. The engine changes the patient: breathing rate and depth rise, saturation
   follows, eyes open. Nothing is scripted.
8. Stretcher, load through the rear doors; the partner drives on the AI
   controller; the player rides in the back with the monitor mounted.
9. The engine keeps running; the player re-assesses as needed.
10. Arrival at the hospital bay; handoff built from what was measured;
    debrief from the same observation log.

**Acceptance:** one continuous session from the bay to the debrief with no
phase reset of physiology; every number on any screen traceable to an
observation; the physiology suites at baseline; a Playwright script that
completes the slice end to end with real input; a vehicle test file with
cited targets; frame time recorded on an integrated GPU.

---

## Sources

- Babylon.js 9.0 announcement and follow-ups (Windows Developer Blog,
  March to April 2026): https://blogs.windows.com/windowsdeveloper/2026/03/26/announcing-babylon-js-9-0 ;
  https://blogs.windows.com/windowsdeveloper/2026/04/02/part-3-babylon-js-9-0-openpbr-and-additional-engine-updates/
- Babylon.js Editor repository and MCP contract: https://github.com/BabylonJS/Editor ;
  https://github.com/BabylonJS/Editor/blob/master/mcp/mcp-tools-contract.md
- "Babylon.js MCP servers are out" (June 2026): https://forum.babylonjs.com/t/babylon-js-mcp-servers-are-out/63591
- Inspector CLI for AI agents (April 2026): https://forum.babylonjs.com/t/inspector-cli-for-ai-agents/63243
- MCP for Babylon (community): https://forum.babylonjs.com/t/mcp-for-babylon-let-ai-agents-control-your-scene/62756
- Havok vehicle discussions: https://forum.babylonjs.com/t/havok-raycastvehicle/40314 ;
  https://forum.babylonjs.com/t/babylon-toolkit-havok-vehicle-physics-system/62636
- Rapier vehicle controller: https://rapier.rs/javascript3d/classes/DynamicRayCastVehicleController.html
- Godot web export: https://docs.godotengine.org/en/4.5/tutorials/export/exporting_for_web.html
- Unity web and WebGPU: https://docs.unity3d.com/Manual/WebGPU-limitations.html ;
  https://docs.unity3d.com/Manual/webgl-browsercompatibility
- KAT Advanced Medical (license reference): https://github.com/Katalam/kat_aceAdvMedical
- ACE3: https://github.com/acemod/ACE3

---

## 13. What weak delegate models can do (assessed 2026-12-14)

Evidence from `tools/delegate/runs/` (201 runs, 110 tasks, all Zero-To-Hero
life-sim work; nothing from the engine or 3D has been delegated yet):
Copilot left a diff that passed its checks in 28 of 44 runs, Cline (free
models) 43 of 126, Kilo 0 of 31 (24 produced no files). 71 of 110 tasks
eventually got a passing run, usually after a retry or a worker switch.
Passing checks was not acceptance: the clothing fix passed parts of its
checks but changed behavior it was not asked to touch and was rejected,
and roughly one claimed bug in five from the delegated bug hunts did not
reproduce.

Rule that follows: a weak model may do a task only when (a) the brief fully
specifies inputs, outputs and the assertions, (b) a mechanical check decides
correctness, and (c) no clinical number, physics tuning, or visual judgment
is involved. Claude writes the assertions; the worker writes the code
around them.

| Work item | Tier |
|---|---|
| S2 physiology tick benchmark script | Weak (Cline) |
| S5 bundle size report | Weak |
| S9 fixed-step clock module and its fake-time tests | Weak, Claude writes the assertions |
| S3 Playwright screenshot harness for Babylon | Copilot or Kilo |
| S7 frame-time harness (measuring is Claude's) | Copilot or Kilo |
| Lazy `RootApp` mode, `renderMode` save field and its compatibility test | Weak |
| Dev bridge commands (thin wrappers) and the "stripped from `dist/`" test | Weak |
| Asset budget checker over glTF files | Weak |
| Traffic: IDM car-following, signal state machine, lane graph from the map graph, with numeric tests | Weak to Copilot or Kilo |
| Road mesh generation from the map graph (geometry tests: no overlaps, lane counts) | Copilot or Kilo |
| Golden-trace recorder harness; scenario action scripts (data) | Copilot or Kilo; data is Weak |
| Local MCP server around Playwright and the bridge | Copilot or Kilo |
| Asset processing script (gltf-transform; Claude adds the dependency first) | Copilot or Kilo |
| Simple prop Blender scripts from exact dimensions | Copilot or Kilo, Claude reviews renders |
| `App.jsx` extraction slices | Copilot or Kilo only, one function per brief, golden traces as the gate |
| Vehicle dynamics, tuning, cited validation targets | Claude |
| Measurement layer device models (cited biases) | Claude |
| Patient presentation adapter (reads engine fields) | Claude |
| Interaction grammar, focus mode, procedure design | Claude |
| Patient rig and animation layers, stretcher S8, S1, S4, S6 | Claude (plus an artist for art) |
| Anything in `src/physio/` | Not delegated |

By count, 15 of the 21 rows can go to a worker (7 to the free Cline
models, 8 to Copilot or Kilo); by effort it is closer to a quarter, because the
Claude rows are the large ones. Every delegated diff is still read in full
and its checks re-run.

Kilo (restored 2026-12-14, Copilot's monthly quota is used up): its 0 of 31
record was mostly the harness, not the model. Logs show its bash calls
auto-rejected (it could not run its own checks), context-compaction errors on
the free auto model, and runs that ended before writing. A smoke test the
same day wrote a correct file. Until Copilot's quota resets, Kilo takes the
Copilot rows, with briefs kept small (few files to read, one output) to stay
under the free model's context, and `delegate.sh` running the checks.

## Traffic response to the siren (user direction, 2026-12-14)

Each civilian car that comes within earshot draws one reaction from a seeded rng, with configurable weights:
pull to the right and slow or stop; stop dead in place ("freeze"); or never hear the siren and keep driving
under normal car-following. Hearing range depends on the siren mode, the car's windows and the ambient noise.
Siren audio gets a real Doppler shift: f' = f * (c + v_listener·n) / (c - v_source·n), with c = 343 m/s, applied
every frame to the synthesized wail and yelp. From the chase camera the listener moves with the source, so the
shift is heard mainly from other units' sirens and on foot.

## Civilian traffic: trips and drivers (user direction, 2026-12-14)

Every car is a trip, not decoration. It is spawned at an origin lot (a home, shop or office from `fillLots`), picks a
destination lot by zone and time of day (homes to offices in the morning, shops midday, the reverse at night), routes
on the road graph with `mapGraph.shortestPath`, drives there, parks and despawns. The trip purpose feeds the driver
(late for work raises urgency).

Each driver is a person with a state drawn from seeded distributions: blood alcohol, hours awake, phone distraction,
age, and an aggression trait. That state does not pick canned behaviors; it sets the parameters of one driving model,
`src/sim3d/traffic/driver.js`:

- Car following is the Intelligent Driver Model (Treiber, Hennecke and Helbing 2000): desired speed, time headway,
  minimum gap, comfortable acceleration and braking.
- Perception is delayed by a reaction time, and attention fails in lapses (a short window of no perception).
- Lane keeping wanders with a standard deviation of lateral position (SDLP), the standard impairment measure.
- Signal and stop-sign compliance, gap acceptance at turns, and how quickly the siren is noticed all come from the
  same state.

Anchors: impairment by alcohol scales SDLP and reaction time (Verster and Roth; the 0.05 BAC SDLP rise is the
standard reference). Sleep loss of 17 to 19 hours awake impairs like about 0.05 BAC and 24 hours like about 0.10
(Dawson and Reid 1997; Williamson and Feyer 2000). Crash relative risk rises steeply with BAC (Blomberg et al. 2005).
Phone use produces 2 s eyes-off-road glances and slower braking. The exact coefficients and their sources are in
the module's comments; any that have no anchor say so.

The siren reaction (pull right, freeze, never hear) is drawn per car from weights that the same state shifts: a
drunk, exhausted or phone-distracted driver is more likely to freeze or never notice. Ideas borrowed from the deleted
`DrivingScene.jsx`: noticing is an integral of loudness over time rather than a radius check, and a turn-signal
tell precedes the pull-over. Its Doppler applied the shift to the player's own siren based on the nearest car,
which is wrong (the driver moves with the source); here the shift is per listener.
