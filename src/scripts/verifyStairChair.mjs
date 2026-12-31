// verifyStairChair.mjs: the stair chair's rules (src/sim3d/equipment/stairChair.js), both sides of
// each: what the frame refuses and why, seating and straps, a tracked descent laid along the
// flight against one held too upright or too far back, the tip and the spotter's catch, a two-person
// carry, and the operator's grip giving out under a load held off the tracks.
//
// Then the model itself (tools/blender/stair_chair.py -> public/models/stair_chair.glb), measured
// out of the .glb with no renderer and held against the figures the other modules already assume:
// the belts long enough to bridge two nosings of this building's own stair, the open chair narrow
// enough to leave the operator hands on that stair, every node the spec names present, and each
// node's origin where the game's own motion starts from.
import { createStairChair, idealTilt, pitchDeg, TRACK_TOL_DEG, TRACK_RAKE_DEG, TIP_DEG, SUSTAIN_KG, CHAIR_KG, NODES, UNFOLD_S, HANDLE_RISE }
  from "../sim3d/equipment/stairChair.js";
import { carryHands } from "../sim3d/people/stairCarry.js";
import { RISE, RUN, STAIR_W } from "../sim3d/world/walkUpPlan.js";
import { nodeBounds, extentOf } from "./_glbBounds.mjs";
import { existsSync, statSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join as joinPath } from "node:path";

let pass = 0, fail = 0;
const check = (n, ok, info = "") => { ok ? pass++ : fail++; console.log(`${ok ? "PASS" : "FAIL"} ${n}${info ? "  " + info : ""}`); };
const run = (c, s, input) => { const ev = []; for (let t = 0; t < s; t += 0.05) { c.update(0.05, input); ev.push(...c.take()); } return ev; };
const ready = ({ patient = { massKg: 80, cons: "unresponsive" }, chest = true, legs = true } = {}) => {
  const c = createStairChair();
  c.unfold(); run(c, 3);
  c.set("footrest", "down"); c.set("topHandle", "extended"); c.set("tracks", "deployed"); run(c, 1.5);
  if (patient) c.seat(patient);
  if (chest) c.strap("chest", true);
  if (legs) c.strap("legs", true);
  c.take();
  return c;
};

// The frame.
const c0 = createStairChair();
check("folded, it takes nobody", c0.seat({ massKg: 70, cons: "awake" }).ok === false && /folded/.test(c0.seat({ massKg: 70, cons: "awake" }).why));
c0.unfold();
check("unfolding takes time: not open at once", !c0.state.open && c0.busy === "unfold");
run(c0, 3);
check("then it is open", c0.state.open);
check("tracks cannot go down a flight while folded up", ready().startDown(12).ok && (() => { const c = createStairChair(); c.unfold(); run(c, 3); c.set("topHandle", "extended"); c.seat({ massKg: 70, cons: "awake" }); const r = c.startDown(12); return !r.ok && /tracks/.test(r.why); })());
check("nor with the top handle stowed", (() => { const c = createStairChair(); c.unfold(); run(c, 3); c.set("tracks", "deployed"); run(c, 1.5); const r = c.startDown(12); return !r.ok && /handle/.test(r.why); })());
check("a two-person carry needs two", (() => { const c = ready(); c.set("liftBar", "out"); const r = c.startDown(12, { mode: "lift", crew: 1 }); return !r.ok && /two/.test(r.why); })());
check("it does not fold with somebody in it", ready().fold().ok === false);
check("unbuckle before getting them out", ready().unseat().ok === false);

// Seating.
check("an unresponsive patient slumps in the chair", ready({ patient: { massKg: 80, cons: "unresponsive" } }).state.slumped);
check("an awake one sits up", !ready({ patient: { massKg: 80, cons: "awake" } }).state.slumped);

// The flight: 190 mm risers on 250 mm treads, 12 steps, at a steady half step a second.
const pitch = pitchDeg(0.19, 0.25), ideal = idealTilt(pitch);
check("the default flight is a legal residential stair (37.7 degrees at most)", pitch > 30 && pitch <= 37.8, pitch.toFixed(1));
check("with the real chair's 36 degree track rake it sits about 17 degrees from vertical", Math.abs(ideal - 17) < 1 && ideal > TIP_DEG, `${ideal.toFixed(1)} deg`);
check("the tracks and the flight line meet at the measured rake (90 - pitch - tilt)", Math.abs((ideal + TRACK_RAKE_DEG) - (90 - pitch)) < 0.001);
// The operator tilts the chair back on the landing before the front wheels go over the edge.
const over = (c, tilt, steps, opts) => { run(c, 2, { tilt, rate: 0 }); return c.startDown(steps, opts); };
const down = (tilt, { rate = 0.5, ...o } = {}) => { const c = ready(o); over(c, tilt, 12); const ev = run(c, 40, { tilt, rate, spotter: o.spotter }); return { c, ev }; };
const along = down(ideal);
check("laid along the flight, the tracks take it down every step smoothly", along.c.state.step === 12 && along.c.state.jolts === 0 && along.ev.some((e) => e.type === "landing"), `jolts ${along.c.state.jolts}`);
const upright = down(ideal + TRACK_TOL_DEG + 2);
check("held off the flight line, it drops at each nosing", upright.c.state.jolts >= 10, `jolts ${upright.c.state.jolts}`);
const back = down(ideal + TRACK_TOL_DEG + 8);
check("held too far back, it drops too, and the hands carry more of it", back.c.state.jolts >= 10 && back.c.state.heldN > along.c.state.heldN * 2);
check("strapped in, jolts do not throw the patient out", !upright.c.state.fallen);
const loose = down(ideal + TRACK_TOL_DEG + 2, { chest: false });
check("unstrapped and slumped, the first drop throws the patient forward", loose.c.state.fallen && loose.ev.some((e) => e.type === "fall"));
const awakeLoose = down(ideal, { chest: false, patient: { massKg: 70, cons: "awake" } });
check("an awake patient on a smooth descent stays in without the chest straps", !awakeLoose.c.state.fallen);
const rushed = down(ideal, { rate: 2 });
check("let down faster than the tracks take the nosings, it skips", rushed.c.state.jolts >= 10);

// Tipping: on the flight with the chair nearly upright, its weight goes past the front contact.
const tip = down(5);
check("nearly upright on the flight, it tips forward", tip.c.state.tipped && tip.c.state.fallen && tip.ev.some((e) => e.type === "tip"));
const caught = down(5, { spotter: true });
check("a spotter at the foot catches it", !caught.c.state.tipped && caught.ev.some((e) => e.type === "caught"));

// Load on the hands.
const heavyBack = (() => { const c = ready({ patient: { massKg: 140, cons: "unresponsive" } }); over(c, ideal + 20, 40); return { c, ev: run(c, 160, { tilt: ideal + 20, rate: 0.25 }) }; })();
check("a heavy patient held off the tracks wears the operator's grip out", heavyBack.ev.some((e) => e.type === "runaway"), `strain ${heavyBack.c.state.strain.toFixed(2)}`);
const heavyAlong = (() => { const c = ready({ patient: { massKg: 140, cons: "unresponsive" } }); over(c, ideal, 40); return { c, ev: run(c, 160, { tilt: ideal, rate: 0.25 }) }; })();
check("the same patient on the tracks does not", !heavyAlong.ev.some((e) => e.type === "runaway"), `strain ${heavyAlong.c.state.strain.toFixed(2)}`);
check("on the tracks, an 80 kg patient puts less on the hands than one person's sustainable lift", along.c.state.heldN / 9.81 < SUSTAIN_KG && (80 + CHAIR_KG) * 0.15 < SUSTAIN_KG, (along.c.state.heldN / 9.81).toFixed(1));
const lift = (() => { const c = ready({ patient: { massKg: 80, cons: "unresponsive" } }); c.set("liftBar", "out"); const r = over(c, 20, 12, { mode: "lift", crew: 2 }); return { r, c, ev: run(c, 40, { rate: 0.5 }) }; })();
check("two rescuers can carry it down a flight", lift.r.ok && lift.c.state.step === 12 && lift.c.state.jolts === 0);

// How far through a move, for a view that draws a fold part way rather than snapping it.
const bp = createStairChair();
check("idle, nothing is part way through", bp.busyPart === 1 && bp.busy === null);
bp.unfold();
check("a fold starts at nothing done", bp.busyPart === 0, `${bp.busyPart}`);
run(bp, UNFOLD_S / 2);
check("half way through, it is about half done", bp.busyPart > 0.4 && bp.busyPart < 0.6, `${bp.busyPart.toFixed(2)}`);
run(bp, UNFOLD_S);
check("and done, it is back to 1", bp.busyPart === 1 && bp.busy === null && bp.state.open === true);
bp.set("tracks", "deployed");
check("the tracks name which way they are swinging", bp.busy === "tracks_deployed", `${bp.busy}`);

// ---- the model -------------------------------------------------------------------------------
// Exported Y up, so the .glb's axes are x across, y up and z front to back, whatever the Blender
// script's own frame was. Measured, never assumed: the figures below are read out of the file.
const GLB = joinPath(dirname(fileURLToPath(import.meta.url)), "..", "..", "public", "models", "stair_chair.glb");
if (!existsSync(GLB)) {
  check("the model is built", false, "run: blender -b -P tools/blender/stair_chair.py");
} else {
  const node = nodeBounds(GLB);
  const whole = extentOf(GLB);
  const [W, H] = whole;

  // The spec's own open figures.
  check("open, it is about half a metre across", W > 0.50 && W < 0.58, `${W.toFixed(3)} m`);
  check("and about 0.95 m tall with the top handle stowed", H > 0.93 && H < 0.97, `${H.toFixed(3)} m`);
  const seat = node.get("ChairSeat");
  check("the seat is at the height a patient transfers onto", seat && seat.hi[1] > 0.46 && seat.hi[1] < 0.50,
    `${seat?.hi[1].toFixed(3)} m`);

  // THE BELTS AGAINST THIS BUILDING'S OWN STAIR. A belt shorter than two tread diagonals can only
  // ever touch one nosing at a time, which is a drop at every step rather than a slide. FAILS if
  // either the model or walkUpPlan.js's stair moves without the other.
  const diag = Math.hypot(RISE, RUN);
  const tracks = node.get("ChairTracks");
  const belt = tracks ? Math.max(...tracks.ext) : 0;
  check("a belt bridges two nosings of this building's stair", belt >= diag * 2,
    `belt ${belt.toFixed(3)} m, two treads ${(diag * 2).toFixed(3)} m`);
  check("and not so long it overhangs a third", belt < diag * 3,
    `three treads ${(diag * 3).toFixed(3)} m`);
  check("one tread's worth of belt would not do", diag * 1 < diag * 2 && belt > diag * 1.5,
    `one tread ${diag.toFixed(3)} m`);

  // THE OPERATOR'S HANDS ON THAT STAIR. FAILS if the chair is widened past what the flight leaves.
  const perSide = (STAIR_W - W) / 2;
  check("it leaves the operator hands on a 0.95 m flight", perSide > 0.15,
    `${(perSide * 1000).toFixed(0)} mm a side`);

  // Every node the view drives, because it drives them by name and a rename is silent on both
  // sides. NODES lives in the rules module so this can be read under node; equipment/
  // stairChairView.js imports the same list rather than keeping its own.
  for (const name of NODES) check(`the model has ${name}`, node.has(name));
  check("and carries nothing the view does not drive", [...node.keys()].every((n) => NODES.includes(n)),
    [...node.keys()].filter((n) => !NODES.includes(n)).join(" ") || "none spare");

  // Each origin where its own motion starts, which is what makes rotating or sliding the node
  // look like the hinge or the slide it stands for.
  const frame = node.get("ChairFrame");
  check("the frame's origin is on the floor, the line it tilts about", frame && Math.abs(frame.origin[1]) < 0.002,
    `y ${frame?.origin[1].toFixed(4)}`);
  check("the frame stands on the floor and not through it", frame && Math.abs(frame.lo[1]) < 0.005,
    `lo y ${frame?.lo[1].toFixed(4)}`);
  check("the seat's origin is at its own hinge, not the floor", seat && Math.abs(seat.origin[1] - seat.lo[1]) < 0.002
    && seat.origin[1] > 0.4, `y ${seat?.origin[1].toFixed(3)}`);
  check("the tracks hinge at the lower rear of the back frame, not hung from its top", tracks
    && tracks.origin[1] < 0.3 && Math.abs(tracks.origin[1] - tracks.lo[1]) < 0.002
    && tracks.hi[1] > 0.8, `y ${tracks?.origin[1].toFixed(3)} to ${tracks?.hi[1].toFixed(3)}`);
  const handle = node.get("ChairTopHandle");
  check("the top handle starts stowed at the top of the frame", handle && handle.origin[1] > 0.88,
    `y ${handle?.origin[1].toFixed(3)}`);
  // THE HANDLE AT THE CARRIER'S HANDS. The measured carry hold (stairCarry.js) and the model's own
  // extended handle are put in the same flight frame at stairChair.js's own idealTilt; the gap is
  // the vertical distance from palms to handle bar, and FAILS if either side drifts.
  if (handle) {
    const th = (ideal * Math.PI) / 180, tan = Math.tan((pitch * Math.PI) / 180);
    const hands = carryHands(), hy = (hands[0][1] + hands[1][1]) / 2, hz = (hands[0][2] + hands[1][2]) / 2;
    const gy = (handle.lo[1] + handle.hi[1]) / 2 + HANDLE_RISE, gz = (handle.lo[2] + handle.hi[2]) / 2;
    const zrel = gz + 0.255;   // ChairFrame pivot is at z = -0.255 in the model
    const yp = gy * Math.cos(th) + zrel * Math.sin(th), zp = zrel * Math.cos(th) - gy * Math.sin(th);
    const gap = yp - hy - (hz - zp) * tan;
    check("extended at its own tilt rule, the top handle meets the carrier's hands", Math.abs(gap) < 0.03,
      `gap ${(gap * 1000).toFixed(0)} mm`);
  }
  check("the straps sit at seat height, where they go round a patient",
    node.get("ChairStraps") && Math.abs(node.get("ChairStraps").origin[1] - 0.48) < 0.01);

  // The budget the spec set, because this is carried into a scene that already holds a building.
  const kb = statSync(GLB).size / 1024;
  check("it is inside the spec's size budget", kb < 150, `${kb.toFixed(0)} KB`);
}

console.log(`${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
