// verifySceneRealism.mjs: scene hazards, room noise, blocked paths and cot ground rules.
// Pure rules only: sceneHazards.js, sceneNoise.js, sceneClutter.js and equipment/cotGround.js,
// plus their review sentences and how the shift score reads missed consequential hazards.
// node src/scripts/verifySceneRealism.mjs
import { hazardsFor, createSceneHazards } from "../sim3d/call/sceneHazards.js";
import { noiseFor, createSceneNoise, NOISE_BACK_UP_S } from "../sim3d/call/sceneNoise.js";
import { clutterFor, createSceneClutter, poseHitsItem } from "../sim3d/call/sceneClutter.js";
import { groundType, createCotGround, GROUND_RULES } from "../sim3d/equipment/cotGround.js";
import { callMoments } from "../sim3d/call/review.js";
import { rateCall } from "../sim3d/shift/shiftScore.js";

let pass = 0, fail = 0;
const check = (n, ok, info = "") => { ok ? pass++ : fail++; console.log(`${ok ? "PASS" : "FAIL"} ${n}${info ? "  " + info : ""}`); };

// ---- W294: hazards from existing scene/call data ----------------------------
{
  const co = hazardsFor({ key: "carbonMonoxidePoisoning", scenario: { S: { dispatch: ["Found confused in the closed garage, generator running."], impression: "Carbon monoxide poisoning." } }, placeId: "loadingDock" });
  check("carbon monoxide in a closed garage with a generator yields one consequential hazard", co.length === 1 && co[0].id === "running_generator" && co[0].consequential === true, co.map((h) => h.id).join(","));

  const smoke = hazardsFor({ key: "copdExacerbationCall", scenario: { S: { dispatch: ["COPD patient with home oxygen, short of breath."], update: ["Someone is smoking beside the oxygen."] } }, staging: { bystander: { label: "wife" } } });
  check("smoking beside oxygen is a consequential hazard", smoke.some((h) => h.id === "smoking_oxygen" && h.consequential));

  const many = hazardsFor({ scenario: { S: { dispatch: ["Broken glass on the floor. Gas smell in the kitchen. Downed wire outside."] } } });
  check("a call holds at most two hazards", many.length === 2);
  const glass = hazardsFor({ scenario: { S: { dispatch: ["Broken glass on the floor."] } } });
  check("plain broken glass is noticed or missed but not scored", glass.some((h) => h.id === "broken_glass") && glass.find((h) => h.id === "broken_glass").consequential === false);

  const notes = [], records = [];
  let t = 5;
  const hz = createSceneHazards({ hazards: smoke.slice(0, 1), now: () => t, note: (x) => notes.push(x), record: (k, extra) => records.push({ t, kind: k, ...extra }) });
  check("a hazard cannot be fixed before it is noticed", hz.fix("smoking_oxygen").ok === false);
  check("getting close spots the hazard", hz.spot("smoking_oxygen").ok && hz.state.hazards[0].spotted);
  t = 12;
  const fixed = hz.fix("smoking_oxygen");
  check("the short fix records what was fixed", fixed.ok && hz.state.hazards[0].fixed && records.some((r) => r.action === "fixed" && r.id === "smoking_oxygen"));
  check("spotting and fixing are both on the record", records.some((r) => r.action === "spotted") && records.some((r) => r.action === "fixed") && notes.length >= 2);
  const rev = hz.finalize();
  check("review shows spotted and fixed", rev.fixed.includes("smoking_oxygen") && rev.spotted.includes("smoking_oxygen"));

  const hz2 = createSceneHazards({ hazards: smoke.slice(0, 1), record: (k, extra) => records.push({ kind: k, ...extra }) });
  const left = hz2.finalize();
  check("an untreated consequential hazard stays missed for the score", left.consequentialMissed.includes("smoking_oxygen") && hz2.review().missed.includes("smoking_oxygen"));
  check("missed hazard events are recorded", records.some((r) => r.kind === "sceneHazard" && r.action === "missed" && r.consequential));

  const base = { kind: "ems", impression: "COPD", correct: true, handoff: true, chart: null, radio: null, measured: ["pr", "bp", "spo2"], vitals: { hr: 80, sbp: 120, spo2: 96, rr: 16 }, findings: 3, disposition: null };
  const clean = rateCall(base);
  const marked = rateCall({ ...base, sceneHazards: { consequentialMissed: ["smoking_oxygen"] } });
  check("an untreated consequential hazard costs existing shift score points", marked.practice < clean.practice && marked.practice === clean.practice - 4, `${clean.practice} -> ${marked.practice}`);
  check("the gap names the missed hazard", marked.gaps.some((g) => /smoking|oxygen|hazard/i.test(g)));
}

// ---- W296: room noise gates quiet findings ----------------------------------
{
  const spec = noiseFor({ key: "benignFaint", scenario: { S: { dispatch: ["Found on the floor, loud television playing."] } }, seed: 7 });
  check("loud television data gives a tv source", spec?.id === "tv");
  const notes = [], records = [];
  let t = 0;
  const n = createSceneNoise({ spec: { ...spec, family: true }, now: () => t, note: (x) => notes.push(x), record: (k, extra) => records.push({ t, kind: k, ...extra }) });
  check("the noise is muffled while it plays", n.muffled() === true);
  check("quiet exam while it plays records that it was not off", n.quietExam() === false && n.review().offBeforeQuiet === false);
  const off = n.turnOff();
  check("the player turns it off with one short action", off.ok && !n.muffled() && n.state.on === false);
  t = 2;
  n.update(t);
  check("a family member has not yet turned it back up", n.state.on === false);
  t = NOISE_BACK_UP_S + 3;
  n.update(t);
  check("a family member turns it back up if not told to leave it off", n.state.on === true && n.state.turnedBackUp === true);

  const n2 = createSceneNoise({ spec: { ...spec, family: true }, now: () => t, note: () => {}, record: (k, extra) => records.push({ kind: k, ...extra }) });
  n2.tellLeaveOff();
  n2.turnOff();
  n2.update(t + NOISE_BACK_UP_S + 5);
  check("told to leave it off, it stays off", n2.state.on === false && n2.state.toldOff === true);
  check("quiet exam with the noise off records that it was off first", n2.quietExam() === true && n2.review().offBeforeQuiet === true);
  check("ring actions and records exist for off, told off and back up", records.some((r) => r.action === "toldOff") && records.some((r) => r.action === "backUp") && records.some((r) => r.action === "quietExam"));
  check("no noise data leaves a call quiet", noiseFor({ scenario: { S: { dispatch: ["Found unresponsive on the floor."] } }, seed: 3 }) === null);
}

// ---- W299: clutter blocks the path, moves visibly, heavy needs two ----------
{
  const stairs = clutterFor({ walkUp: true, room: "bathroom" });
  check("the walk-up call has boxes blocking the stair head", stairs.length >= 1 && stairs[0].kind === "boxes" && stairs[0].where === "stairs" && stairs[0].needsTwo === false);
  const wedged = clutterFor({ placeId: "house", room: "living", staging: { blockedWay: true } });
  check("a blocked way from staging gives a heavy sofa that needs two", wedged.some((q) => q.kind === "sofa" && q.needsTwo && q.heavy));
  const bed = clutterFor({ placeId: "house", room: "bedroom", staging: {} });
  check("a bedroom call can have a bed too close to the wall", bed.some((q) => q.kind === "bed" && q.needsTwo));

  const notes = [], records = [];
  let t = 1;
  const c = createSceneClutter({ items: [{ ...wedged[0], x: 2, z: 0, y: 0 }, { ...bed[0], x: 9, z: 9, y: 0 }], partnerName: "Sam", now: () => t, note: (x) => notes.push(x), record: (k, extra) => records.push({ t, kind: k, ...extra }) });
  check("the clutter blocks a cot pose at its place", !!c.blocks({ x: 2, z: 0, yaw: 0 }));
  check("the clutter does not block a cot pose far from it", c.blocks({ x: 20, z: 20, yaw: 0 }) === null);
  check("a heavy piece refuses to move until the partner is called over", c.move("sofa_angle").ok === false);
  const call = c.callPartner("sofa_angle");
  check("calling the partner over is one action and is recorded", call.ok && records.some((r) => r.action === "partnerCalled"));
  t = 4;
  const moved = c.move("sofa_angle");
  check("the sofa shifts after the partner comes over", moved.ok && moved.item.cleared && c.blocks({ x: 2, z: 0, yaw: 0 }) === null);
  check("the blocked path and the move are both recorded", records.some((r) => r.action === "blocked" && r.id === "sofa_angle") && records.some((r) => r.action === "moved" && r.id === "sofa_angle"));
  check("the moved piece says what became of it", /shift the sofa/.test(moved.text));

  const light = createSceneClutter({ items: [{ ...stairs[0], x: 0, z: 0, y: 0 }], record: (k, extra) => records.push({ kind: k, ...extra }) });
  check("boxes clear on one person's action", light.move("stairs_boxes").ok && light.review().moved.includes("stairs_boxes"));
  const left = c.finalize();
  check("remaining clutter is left on the review", left.left.includes("bed_wall"));
  check("a pose test checks the footprint against the item", poseHitsItem({ x: 0, z: 0, yaw: 0 }, { x: 0, z: 0.4, blockR: 0.4 }) && !poseHitsItem({ x: 0, z: 0, yaw: 0 }, { x: 5, z: 0, blockR: 0.4 }));
}

// ---- W323: ground that stops, slows or tips the cot -------------------------
{
  check("scene data maps to curb, gravel, grass, sill and hard", groundType({ nearCurb: true }) === "curb"
    && groundType({ surface: "sand" }) === "gravel" && groundType({ zone: "park" }) === "grass"
    && groundType({ doorway: true }) === "sill" && groundType({ floorMat: "tile" }) === "hard");
  check("gravel slows and grass drags", GROUND_RULES.gravel.factor < 1 && GROUND_RULES.grass.factor < GROUND_RULES.gravel.factor);

  const notes = [], records = [];
  let t = 10;
  const g = createCotGround({ now: () => t, note: (x) => notes.push(x), record: (k, extra) => records.push({ t, kind: k, ...extra }) });
  const stop = g.cross("curb", { lifted: false, hard: false });
  check("a curb stops the cot until it is lifted", stop.blocked && stop.ok === false && g.moveFactor("curb") === 0);
  check("the curb problem is recorded with lifted false", records.some((r) => r.action === "stopped" && r.type === "curb" && r.lifted === false));
  g.setLifted(true);
  const over = g.cross("curb", { lifted: true, hard: true });
  check("a lifted cot goes over the curb with visible tilt", over.ok && over.lifted && g.tilt > 0 && g.moveFactor("curb") === 1);
  check("the review records the problem and that the cot was lifted", g.review().problems.some((p) => p.type === "curb" && p.lifted) && g.review().anyLifted);
  const gravel = g.cross("gravel");
  check("gravel slows the cot without stopping it", gravel.ok && gravel.factor === GROUND_RULES.gravel.factor && gravel.factor > 0);
  const grass = g.cross("grass");
  check("grass drags harder than gravel", grass.ok && grass.factor < gravel.factor);

  const records2 = [], notes2 = [];
  const g2 = createCotGround({ note: (x) => notes2.push(x), record: (k, extra) => records2.push({ kind: k, ...extra }) });
  const tip = g2.cross("curb", { lifted: false, hard: true, moving: true });
  check("a hard push over an unlifted curb tips the cot", tip.tipped && tip.blocked && g2.review().tipped === 1);
  check("the tip is recorded as a ground problem", records2.some((r) => r.action === "tipped" && r.type === "curb" && r.tip));
  const sill = g2.cross("sill", { lifted: false, hard: false });
  check("a door sill catches a wheel until lifted", sill.blocked && sill.catchWheel && records2.some((r) => r.action === "stopped" && r.type === "sill" && r.catchWheel));
  check("a lifted sill lets the cot through", g2.cross("sill", { lifted: true }).ok);
  check("review lists each ground problem and its lifted flag", g2.review().problems.some((p) => p.type === "curb" && p.tipped) && g2.review().problems.some((p) => p.type === "sill" && p.lifted));
}

// ---- Review sentences for all four records ----------------------------------
{
  const events = [
    { t: 1, kind: "sceneHazard", action: "spotted", text: "You notice: Someone is smoking beside the oxygen." },
    { t: 2, kind: "sceneHazard", action: "fixed", text: "You tell the smoker to put the cigarette out and move away from the oxygen." },
    { t: 3, kind: "sceneNoise", text: "You turn off the television." },
    { t: 4, kind: "sceneClutter", text: "You clear the boxes out of the path." },
    { t: 5, kind: "cotGround", action: "problem", type: "curb", text: "The cot reaches the curb.", lifted: false },
    { t: 6, kind: "cotGround", action: "crossed", type: "curb", text: "You lift the cot over the curb.", lifted: true },
  ];
  const lines = callMoments(events).map((m) => m.text);
  check("the review shows the hazard, noise, clutter and cot ground lines", lines.some((x) => /notice/.test(x)) && lines.some((x) => /turn off the television/.test(x)) && lines.some((x) => /clear the boxes/.test(x)) && lines.some((x) => /lift(ed)? the cot over the curb/.test(x)));
  const review = callMoments(events).find((m) => /cot reach(es|ed) the curb/.test(m.text));
  check("the cot ground review line says whether it was lifted", /not lifted/.test(review?.text ?? "") || /lifted: false/.test(JSON.stringify(review)) || /without lifting/.test(review?.text ?? ""));
}

console.log(`\n${pass} passed, ${fail} failed`);
if (fail) process.exit(1);
