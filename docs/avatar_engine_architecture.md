# Procedural raster character engine: inspection, technology decision and plan

Status: proposal, 2026-11-25. Nothing in this document has been built yet beyond what section 1 describes as existing.
Companion log: `docs/avatar_renderer_plan.md`.

## 1. What exists today

### 1.1 Consumers (what must not break)

| Consumer | Call | Contract |
|---|---|---|
| `campaign/LifeHub.jsx` | `avatarSrc(g.avatar, {uniform, expression, painted, name, rank})` + `spriteFraming()` | synchronous `<img src>` data URL, cached |
| `App.jsx` (3 VN scenes) | `avatarSrc(g.avatar)` into `VNSprite` | same |
| `avatar/AvatarMaker.jsx` | `avatarSvg()` injected as innerHTML, width/height rewritten | synchronous SVG string |
| tools (`compare`, `sheet`, `smoke`, `verifyLife*`) | `avatarSvg()` via Vite SSR, plus browser | must run in node for smoke |

Everything goes through two functions in `src/avatar/index.js`. That is the seam for a new engine: `avatarSrc` can
return a raster data URL just as well as an SVG one. Only the editor depends on SVG markup.

### 1.2 Appearance schema (`model.ts`, `v: 1`, persisted in saves)

- **body:** base (standard / masculine variants), height, build, bust, hips, shoulders, muscle (small integer steps).
- **skin:** tone or hex, freckles, moles, beauty marks, scars, vitiligo, blush.
- **face:** jaw, eyeShape, eyeColor (+2, low), lash, liner, brow, browColor, nose, lips, lipColor, glasses, glassesColor.
- **makeup:** shadow, lipstick, blush, highlighter, gloss.
- **hair:** style (art2 catalogue plus lock styles), color, bangs, highlight, tip, roots, streak, length.
- **Other:** tattoos, piercings, outfit items `{id, main, trim, accent}` drawn from the garment registry (wear0/wear2, with a slot and z order), pose, expression, state.
- **Sprite fields:** `sprite`, `spriteHair`.

The new engine must read v1 appearances unchanged. New continuous parameters (section 5) are added as an optional
`shape` block with defaults derived from the existing integer steps, so old saves map onto the new model.

### 1.3 Renderers

- **art2 (procedural SVG):** `geom.ts` landmarks, `face.ts`, `hair.ts` / `locks.ts`, `wear0.ts` / `wear2.ts`,
  `render.ts`, `style.ts`. Deterministic, node-capable, about 1,500 lines. Measured against the sprite with
  `tools/avatar/compare.mjs`: silhouette IoU about 0.63, SSIM about 0.61, colour delta E about 17.
- **sprite (illustrated, recolourable layers):** eight medic variants, luminance-ramp recolouring. This is the visual
  reference. It stays as an option, but it is not the procedural solution.

### 1.4 Constraints the application imposes

- React 19 SPA built with Vite. `three` 0.185 is already a dependency (co-op 3D scenes), so WebGL is available without
  a new package.
- The main bundle is already about 8.9 MB, so a new engine must lazy-load as its own chunk.
- `avatarSrc` is synchronous. A GPU renderer produces its pixels asynchronously the first time it runs (shader
  compile, texture upload), so the adapter needs a placeholder-then-swap path or a pre-warmed render.
- Node-side tools have no WebGL. Browser tools (Playwright) do, and the comparison tooling already runs in Chromium.
- Saves must stay compatible, and the sprite path must keep working.

## 2. What the reference art actually is

Measured on the 479x1024 medic sprites (eight variants, same body):

- **Proportion:** about 7 heads, cut at the knee, in a three-quarter view with one arm behind the back. The eye line
  sits at about 0.62 of skull height.
- **Line:** 1 to 2 px, coloured as a dark version of the local material, thinner on interior folds, with tapered ends.
- **Shading:**
  - a soft painted gradient carries the form;
  - one cel edge carries the core shadow;
  - light comes from the upper left;
  - skin shadows are warm pink;
  - cloth shadows are cooler and shifted toward blue.
- **Hair:**
  - silhouette masses broken into pointed clumps;
  - inside each clump, many thin strands with darker edges;
  - long, broken gloss bands about a third of the way down;
  - flyaway strands at the silhouette.
- **Cloth:**
  - folds drawn as lines with a soft shadow on one side;
  - seams with dashed stitching;
  - pocket flaps with cast shadow;
  - the weave is not visible.
- **Eyes:** large almond shape, heavy upper lash, iris gradient dark at the top, two catchlights.

## 3. Technology evaluation

| Option | Quality ceiling | Bundle cost | Node/SSR | Fit |
|---|---|---|---|---|
| SVG paths (art2 today) | low to medium: no per-pixel materials, filters are slow and inconsistent | 0 | yes | current |
| Canvas 2D | medium: gradients and compositing work, but no per-pixel shading model and the CPU cost grows with detail | 0 | no (without node-canvas) | good for texture *generation* |
| **WebGL via three.js** (ShaderMaterial, OrthographicCamera, BufferGeometry meshes, render targets) | high: per-pixel material shaders, SDF outlines, multipass | 0 extra (already installed); lazy chunk | no | **recommended** |
| PixiJS v8 | high, with a nicer 2D mesh API | about 450 kB new dependency, duplicating three | no | rejected: duplicate GPU stack |
| Raw WebGL2 | same as three | smallest | no | possible, but more code to maintain than three's thin layer |
| Spine / Live2D runtimes | high, but built around artist-authored textures and proprietary editors | large, licence issues | no | references only |

**Decision: three.js (already in the bundle) as the GPU layer, plus Canvas 2D / GLSL for procedural texture
generation, lazy-loaded as `src/avatar/engine/`.**

- An orthographic 2D scene of textured triangle meshes with custom `ShaderMaterial`s.
- Output goes to an offscreen render target, read back to a PNG data URL (or blitted to a canvas) behind a
  renderer-neutral interface.

**Honest caveat.** Spine and Live2D reach illustrated quality because an artist painted every texture. A fully
procedural engine must produce those textures from rules. The GPU removes the *rendering* ceiling, not the
*authorship* ceiling. The quality will come from:

- shading models fitted to the reference;
- SDF-based outlines;
- procedurally generated strand and fold detail.

Expect a clear step up from art2, scored by the comparison tool. Do not expect the reference to be matched pixel for
pixel. That is why phase 1 is a measured feasibility spike.

## 4. Architecture

```
Appearance (v1 + optional shape block)
  -> Parameter resolver      (continuous params from integer steps; defaults; clamps)
  -> Canonical rig           (landmarks, bones, attachment points; one topology for everyone)
  -> Mesh deformation        (base mesh + blend shapes + corrective shapes, linear blend skinning for pose)
  -> Components              (body, face parts, hair hierarchy, garments) as meshes with material ids,
                             region masks and depth
  -> Materials               (per-material shader: base colour ramp, form gradient, cel core shadow, rim,
                             procedural detail maps)
  -> Passes                  (1 colour/material, 2 id + depth + normal buffers, 3 screen-space outline from
                             id/depth/normal edges, 4 composite + AA)
  -> RenderResult            { canvas | bitmap, dataUrl(), width, height, landmarks }
```

### 4.1 Canonical topology

- **One body mesh in a normalized 2D space** (head height = 1 unit) with named landmark vertices: crown, eyes, chin,
  neck base, shoulders, armpits, bust, waist, hips, crotch, knees, elbows, wrists.
- **Regions:** head, neck, torso, upper arm, forearm, hand, thigh, shin, foot. These double as garment attachment
  regions.
- **Every vertex carries:** region id, skin weights to a small bone set (spine, neck, head, shoulder L/R, elbow, wrist,
  hip, knee), and a "surface normal" for 2.5D shading (derived from a fitted body-volume function, not modelled by
  hand).
- **Garments and hair are built from the same landmarks and inherit weights.** Shoulder width therefore moves sleeves,
  collar and neck transition together (requirement 5).

### 4.2 Blend shapes

Each anatomical parameter is a delta field over the canonical mesh, applied additively. Corrective shapes fire on
parameter combinations, for example wide shoulders with a thin neck adding trapezius slope. Facial parameters work the
same way on the face mesh, and expressions are just more blend shapes (the Live2D parameter model).

### 4.3 Materials and colour

- **Every material shader takes the same inputs:** a base colour and a lightness-preserving ramp (the sprite path's
  ramp, which is already proven), the form normal, the light direction and style constants from `style.ts`.
- **Recolouring changes only the ramp input**, so folds, shadows and seams survive (requirement 9).
- **Detail maps are deterministic:** hair strand maps, fold maps, freckle maps, generated from a seed hashed from the
  appearance.

### 4.4 Outlines

The outline pass runs over id and depth edges, with a width taken from `style.ts`. Its colour is the darkened local
material, which matches the sprite's coloured lines. Interior lines (folds, lids) are thinner, emitted as stroke
meshes.

### 4.5 Integration

- **`renderCharacter(appearance, opts) -> Promise<RenderResult>`** is the new neutral API.
- **`avatarSrc()` adapter:**
  - returns the cached raster when ready;
  - otherwise returns the art2 SVG as a placeholder, starts the GPU render, and notifies subscribers;
  - a small `useAvatarSrc` hook re-renders the image.

  Node-side calls keep art2.
- **Editor:** shows the engine's canvas directly. Parameter changes re-run only deformation and the affected passes,
  with no texture regeneration unless material inputs change.
- **Gating:** a `renderer: 'engine' | 'art2' | sprite` choice per avatar or setting, so the new engine ships behind a
  flag until its scores beat art2.

## 5. Parameters (target set)

| Region | Parameters |
|---|---|
| Head | width, height, jaw width, chin shape, cheek volume, forehead |
| Torso | shoulder, chest, ribcage, waist, hip width, torso length |
| Arms | upper-arm and forearm thickness, length, hand size |
| Legs | thigh, calf, leg length, foot |
| Face | face width and height, eye size, spacing, shape, tilt, iris size, brow shape, nose width and length, mouth width and height |
| Hair | length, volume, direction, part, curl, bangs, side profile, front and back layers |

v1 integer steps (height 0 to 4 and so on) map to these as presets, so the existing editor controls keep working and
can later expose sliders.

## 6. Plan

Each phase ends with the comparison suite and a go / no-go.

| Phase | Work | Exit criterion |
|---|---|---|
| **0. Feasibility spike** | Lazy `engine/` chunk; three.js orthographic render target; one canonical head-and-neck mesh with a skin material (ramp, form gradient, cel core shadow), SDF outline, and one hair mass with a strand detail map. Rendered in Chromium beside art2 and the sprite head. | Head-crop SSIM and perceptual score clearly above art2's head crop; render under 30 ms warm; chunk under 150 kB. If it does not beat art2, stop and rethink before going further. |
| 1. Foundation | `renderCharacter` API, `avatarSrc` adapter with placeholder swap, `useAvatarSrc`, engine flag, compare tool extended to the engine and to head, torso and leg crops | hub and VN scenes show engine output behind the flag; existing tests pass |
| 2. Canonical anatomy | full body mesh, landmarks, bones, blend shapes, correctives, v1 parameter mapping | landmark error and silhouette IoU against the sprite; no seams across 200 random bodies |
| 3. Face | face mesh, eye stack (white, iris, pupil, highlights, lids), brows, nose, mouth, blush, freckles, makeup, marks, piercings, glasses, expressions | face-crop metrics; every v1 face option renders |
| 4. Hair | scalp, masses, clumps, strands, shadows, highlights, hairline; hairstyle definitions as parameter sets; port the art2 catalogue | hair-crop metrics; every art2 style id maps |
| 5. Garments | panels on body regions, collars, sleeves, cuffs, pockets, belts, seams, stitching, folds; port every registry id | every uniform in `UNIFORMS` renders; recolour keeps folds |
| 6. Materials polish | shared style tuning, rim light, painted-scene lighting (the `painted` option) | full-figure metrics |
| 7. Integration | engine as default for Custom avatars; editor live canvas | hub, VN and editor tests; saves load |
| 8. Optimization and tests | mesh and material caches, texture atlas, resolution scaling, benchmark script, test matrix (bodies, skins, hair colours and styles, faces, uniforms) | benchmark report; regression suite in CI tools |

## 7. Risks

- **Quality from rules alone may plateau below the sprite.** Phase 0 measures this early.
- **The async GPU render inside a synchronous API.** The adapter and hook handle it; the first frame shows art2.
- **WebGL is unavailable on some devices.** Keep art2 as the automatic fallback.
- **Scope.** Phases 2 to 5 are each several sessions; the flag keeps partial work shippable.

## 8. Implementation status (2026-11-25)

Built in `src/avatar/engine/` (lazy chunk, 36 kB; three.js was already in the main bundle):

| Module | What it does |
|---|---|
| `rig.ts` | canonical rig: one construction for every body. `Shape` (36 continuous parameters), `resolveShape()` maps v1 integer steps, eye shapes and jaws, plus optional `a.shape` overrides. Landmarks, torso width function, arm, leg, hand and foot frames |
| `mesh.ts` | the two primitives: TUBE (centre line + widths) and BLOB (star-shaped outline). Each carries a 2D normal so flat meshes shade as volumes, and an `edge` direction for the outline |
| `body.ts` | legs, torso, neck, arms, hands, feet from the rig |
| `face.ts` | head mesh; eye stack (white, iris with gradient, pupil, two catchlights clipped to the eye; upper lid with lash flick, liner, lower lid); brows, nose, mouth (closed or open); blush, freckles, moles, piercings, glasses; expressions as Live2D-style weights (`smile`, `open`, `eyeOpen`, `browUp`, `browIn`, `blush`) |
| `hair.ts` | hierarchical hair: back mass, tails / buns / braids, crown cap fanned from the part, side locks, bang clumps. `hairDef()` maps every existing style id to a parameter set (back type, bangs, volume, curl, part, side length) |
| `garments.ts` | every registry garment by slot plus id features: torso panels, sleeves, cuffs, collars, plackets, buttons, chest pockets, epaulettes, side seams with stitching, trousers (cargo pockets, fly), skirts (pleats), coats with lapels, belts with buckles, shoes and boots, legwear, accessories, hats, masks, sunglasses, hoops |
| `color.ts`, `style.ts` | material ramps (warm skin shadows, cool cloth shadows, readable lines on dark colours) and the single style specification |
| `shader.ts`, `gpu.ts` | one shader for all materials (lit, hair strands and gloss, cloth folds, iris, soft, stitch, eye white, outline); the whole character is one merged mesh drawn in one call, rendered at 2 to 4x and downsampled |
| `index.ts` | `renderCharacter(appearance, opts) -> { canvas, dataUrl(), landmarks, ms }` (renderer-neutral) |

Integration:
- `avatarSrc()` serves engine avatars (`renderer: "engine"`): the classic SVG is a placeholder until the GPU render is ready, then subscribers are notified.
- `useAvatarVersion()` re-renders LifeHub and the VN scenes when that happens.
- `engineSrc()` is the async path.
- No WebGL (or node) means the classic doll stays.
- Editor: the Art menu offers "Custom (procedural engine, beta)", which shows a live engine preview and 36 fine-shape sliders with a reset. Saved v1 avatars are unchanged; the engine is opt-in.

Tools (all in `tools/avatar/`):

| Tool | Purpose |
|---|---|
| `harness.mjs` | Vite plus Chromium page exposing the renderers |
| `renderEngine.mjs` | quick render of a few looks |
| `renderHeads.mjs` | head close-ups next to the sprite head |
| `compareEngine.mjs` | sprite, engine and classic side by side, with overlay, diff, full and head metrics, landmarks |
| `metrics.mjs` | shared metrics: IoU, delta E, SSIM, edge F1 |
| `benchEngine.mjs` | cold and warm timings plus the 20-character test matrix |
| `verifyEngineAdapter.mjs` | the `avatarSrc` placeholder-then-swap path |

### Measurements

Against the medic sprite, aligned by chin and crotch, same appearance; classic scored with the same `metrics.mjs`:

| | silhouette IoU | delta E | SSIM | edge F1 | head SSIM | head edge F1 |
|---|---|---|---|---|---|---|
| classic (art2 SVG) | 0.624 | 16.3 | 0.602 | 0.347 | 0.331 | 0.495 |
| engine | 0.647 | 18.4 | 0.595 | 0.353 | 0.330 | 0.510 |

**These numbers say the engine is not yet measurably closer to the sprite overall.** Both procedural renderers are
front-facing, full-length and stiff, while the sprite is a three-quarter, knee-cut pose with an arm behind the back.
At this alignment, pose dominates the metrics. The visible gains (eye construction, hair strands, consistent materials
and lines, garment details) show in the side-by-side images (`tools/avatar/compare-out/engine-side.png`,
`heads.png`, `matrix.png`) more than in these global scores. A pose system is therefore the next requirement for the
metrics to move.

Performance (headless Chromium, which may be software GL; real GPUs should be faster):
- first render: about 200 ms (shader compile);
- warm full-size render: about 41 ms (build under 1 ms; GPU, readback and downsample the rest);
- 240 px portrait: about 29 ms;
- PNG encode: about 10 ms.

Merging all parts into one draw cut warm renders from 135 ms to 41 ms.

### Known limitations and next steps

1. **Pose:** front-facing standing only. `pose` (sit, lean, three-quarter, back) still uses the classic renderer's
   framing. A three-quarter turn (offset face components, foreshortened far side) and arm poses on the existing rig
   bones are the largest remaining visual gap and the main lever on the metrics.
2. **Hair:** clumps are tubes with procedural strands. The sprite's long sweeping S-curves, interleaved clump depth and
   crisp gloss shapes are not reached. Curl is a small wave only.
3. **Cloth:** folds are a noise pattern, not geometry-driven (no compression folds at elbows or waist, no drape).
4. **Anatomy blend shapes** are expressed as parametric width/length functions rather than stored delta fields.
   Corrective shapes exist only implicitly (shared landmarks); there is no explicit corrective table yet.
5. **Not drawn:** tattoos, vitiligo, scars, hair highlight / tip / roots / streak colours, eyeColor2 (heterochromia),
   makeup eyeshadow and highlighter.
6. **Painted scenes:** only a light tint. Scene shadow colour and direction are not applied.
7. **Masculine bodies** differ mainly by widths; jaw, brow and neck differ, but a masculine reference sprite would be
   needed to tune them.
8. The engine stays opt-in ("beta") until a pose system lets it beat the classic doll on the comparison metrics.
