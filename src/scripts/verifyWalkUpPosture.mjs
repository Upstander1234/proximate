// verifyWalkUpPosture.mjs: the patient is found where the scenario says, in the posture it says,
// and can be got onto the floor from there.
//
// What this is for. call3d.js used to put every patient on the walk-up's bathroom floor, whatever
// the scenario staged: of the fifteen calls written for this flat, one is found there. The room and
// the posture are the scenario's to say, and world/walkUpPosture.js turns those two words into a
// point, a facing and a height for the body's own root. All plain numbers, so all of it is checked
// here under node rather than looked at in a browser.
//
// Two of these are written to fail, and say so: a sitter placed at the top of the box instead of on
// its seat, and the staging this flat was laid out around compared with every other one.
import { walkUpPlan } from "../sim3d/world/walkUpPlan.js";
import { walkUpPosture, bodyRoot, STATURE, SURFACES, POSTURE_PIECE, LYING, BODY_HALF, HIP, SEAT_IN }
  from "../sim3d/world/walkUpPosture.js";
import { createApartmentSearch, DRAG_TWO_MPS } from "../sim3d/life/apartmentSearch.js";
import { STAGING } from "../sim3d/call/scenario3d.js";

let pass = 0, fail = 0;
const check = (what, ok, note = "") => {
  if (ok) { pass++; console.log(`PASS ${what}`, note); }
  else { fail++; console.log(`FAIL ${what}`, note); }
};
const near = (a, b, tol = 1e-6) => Math.abs(a - b) <= tol;
const deg = (r) => Math.round((r * 180) / Math.PI);

// The same footprint the apartment check uses, so the two measure the same flat.
const plan = walkUpPlan(5.5, 7, 3);
const pieceOf = (id) => plan.props.find((q) => q.id === id);

// ---- the staging table itself ----------------------------------------------------------------
// Cases with a place of their own are not in the flat (verifyPlaces3d.mjs checks those).
const stagings = Object.entries(STAGING).filter(([, st]) => !st.place);
check("there are scenarios staged for this flat at all", stagings.length >= 10, `${stagings.length}`);

for (const [key, st] of stagings) {
  let p = null, threw = null;
  try { p = walkUpPosture(plan, st); } catch (e) { threw = e.message; }
  check(`${key}: staged in the ${st.room}, ${st.posture}`, !!p, threw ?? `(${p.x.toFixed(2)}, ${p.z.toFixed(2)}) yaw ${deg(p.yaw)} up ${p.up.toFixed(3)}`);
  if (!p) continue;

  // Inside the flat, on the storey the flat is on.
  check(`${key}: inside the building, on its room's storey`,
    Math.abs(p.x) < plan.X && Math.abs(p.z) < plan.Z && p.floor === plan.rooms[st.room].floor,
    `floor ${p.floor} of ${plan.rooms[st.room].floor}`);

  // The posture decides whether they are on the floor and whether they are flat, and nothing else.
  const onPiece = !!POSTURE_PIECE[st.posture];
  check(`${key}: on the floor is the posture's answer`, p.onFloor === !onPiece, `onFloor ${p.onFloor}`);
  check(`${key}: flat or sitting up is the posture's answer`, p.lying === LYING.has(st.posture), `lying ${p.lying}`);

  if (!onPiece) {
    // On the floor: flat on their back sits half a trunk up, sitting on it puts the hips there.
    check(`${key}: the body is at floor level, not through it or above it`,
      near(p.up + (p.lying ? 0 : HIP.a), BODY_HALF), `up ${p.up.toFixed(3)}`);
    continue;
  }

  // On a piece: it has to be a piece this flat has, in the room the scenario named.
  const q = pieceOf(p.piece);
  check(`${key}: the ${p.piece} it is on is in the ${st.room}`, !!q && q.room === st.room, `${q?.room ?? "missing"}`);
  if (!q) continue;

  const surface = SURFACES[p.piece].seat * q.h;
  // The hips, or the centreline of a body lying down, sit half a trunk above that surface.
  const bodyAt = p.up + (p.lying ? 0 : HIP.a);
  check(`${key}: the body sits half a trunk above the ${p.piece}`, near(bodyAt, surface + BODY_HALF),
    `body ${bodyAt.toFixed(3)} m, surface ${surface.toFixed(3)} m`);

  // And over the piece, not beside it: the hips, or the whole length of a body lying on it.
  const within = (x, z, pad) =>
    Math.abs(x - q.x) <= q.w / 2 + pad && Math.abs(z - q.z) <= q.d / 2 + pad;
  if (p.lying) {
    const alongX = q.w >= q.d;
    check(`${key}: lying along the ${p.piece}'s own length`,
      alongX ? Math.abs(Math.abs(deg(p.yaw)) - 90) < 1 : deg(p.yaw) % 180 === 0,
      `yaw ${deg(p.yaw)}, ${alongX ? "long side x" : "long side z"}`);
    check(`${key}: centred on the ${p.piece}`, within(p.x, p.z, 0.001), `(${p.x.toFixed(2)}, ${p.z.toFixed(2)})`);
  } else {
    // SEAT_IN of overhang is what a pair of hips does on a cushion, and no more.
    check(`${key}: the hips are on the ${p.piece}`, within(p.x, p.z, SEAT_IN + 0.001),
      `(${p.x.toFixed(2)}, ${p.z.toFixed(2)}) vs ${p.piece} at (${q.x.toFixed(2)}, ${q.z.toFixed(2)})`);
  }
}

// ---- the surfaces are real heights -------------------------------------------------------------
// Real seat heights cluster tightly: a sofa cushion 0.40-0.45 m, a dining chair 0.44-0.47. A
// mattress on the floor is its own top. Anything outside this band is a number somebody guessed.
for (const [id, { seat, yaw }] of Object.entries(SURFACES)) {
  const q = pieceOf(id);
  check(`the ${id} is a piece this flat has`, !!q, q ? `${q.room}` : "missing");
  if (!q) continue;
  const h = seat * q.h;
  const bed = id === "mattress";
  check(`the ${id}'s surface is a real height`, bed ? near(h, q.h) : h >= 0.38 && h <= 0.50,
    `${h.toFixed(3)} m of a ${q.h.toFixed(2)} m piece`);
  check(`the ${id}'s surface is not above the piece itself`, seat > 0 && seat <= 1, `${seat.toFixed(3)}`);
  check(`the ${id} faces somewhere, in whole degrees`, Number.isFinite(yaw) && yaw === Math.round(yaw), `${yaw}`);
}
check("every posture on a piece names a piece with a surface",
  Object.values(POSTURE_PIECE).every((id) => SURFACES[id]), Object.values(POSTURE_PIECE).join(","));

// ---- a sitter on the box top would be most of a seat too high ----------------------------------
// FAILABLE, and the reason the seat is a fraction of the box rather than the box: the walk-up draws
// a sofa as a box as tall as its back, so putting a body on the top of it floats them.
for (const id of ["couch", "diningChair"]) {
  const q = pieceOf(id);
  const err = q.h - SURFACES[id].seat * q.h;
  check(`a body on top of the ${id}'s box instead of its seat floats`, err > 0.2,
    `${err.toFixed(3)} m too high`);
}

// ---- the flat's own staging against every other one --------------------------------------------
// FAILABLE: before this, every one of these came out at the same point on the bathroom floor.
const od = walkUpPosture(plan, STAGING.od);
const elsewhere = stagings.filter(([k]) => k !== "od")
  .map(([k, st]) => [k, walkUpPosture(plan, st)]);
check("the overdose call is found lying at street level, so there are no stairs to get him down",
  od.onFloor && od.lying && od.piece === null && od.floor === 0, `floor ${od.floor} (${od.x.toFixed(2)}, ${od.z.toFixed(2)})`);
check("and no other call is staged on top of it",
  elsewhere.every(([, p]) => Math.hypot(p.x - od.x, p.z - od.z) > 0.5),
  `nearest ${Math.min(...elsewhere.map(([, p]) => Math.hypot(p.x - od.x, p.z - od.z))).toFixed(2)} m away`);
check("and the calls are spread over more than one room",
  new Set(stagings.map(([, st]) => st.room)).size >= 3,
  [...new Set(stagings.map(([, st]) => st.room))].join(", "));

// ---- a room or a piece this flat has not got is an error, not a patient in the street -----------
let threw = false;
try { walkUpPosture(plan, { room: "conservatory", posture: "supine" }); } catch { threw = true; }
check("a room this flat has not got throws rather than staging them nowhere", threw);
threw = false;
try { walkUpPosture(plan, { room: "bedroom", posture: "sofaSit" }); } catch { threw = true; }
check("and a sofa in the bedroom throws rather than reaching through the wall", threw);

// ---- where the body itself ends up ------------------------------------------------------------
// The rig's origin is its feet, so the root has to sit half a body back from the middle. FAILABLE:
// with the root at the middle, the overdose patient's trunk was in the tub and the head past the wall.
for (const [key, st] of stagings) {
  const made = createApartmentSearch({ plan, staging: st });
  if (!made.patient.lying) continue;
  const root = bodyRoot(made.patient, "a");
  const feet = { x: root.x, z: root.z };
  const head = { x: root.x + Math.sin(root.yaw) * STATURE.a, z: root.z + Math.cos(root.yaw) * STATURE.a };
  const q = made.patient.piece ? pieceOf(made.patient.piece) : null;
  const inside = (p) => (q
    ? Math.abs(p.x - q.x) <= q.w / 2 + 1e-9 && Math.abs(p.z - q.z) <= q.d / 2 + 1e-9
    : (() => { const r = plan.rects[st.room]; return p.x > r.x0 && p.x < r.x1 && p.z > r.z0 && p.z < r.z1; })());
  check(`${key}: head and feet are both ${q ? `on the ${q.id}` : `inside the ${st.room}`}`, inside(feet) && inside(head),
    `feet (${feet.x.toFixed(2)}, ${feet.z.toFixed(2)}) head (${head.x.toFixed(2)}, ${head.z.toFixed(2)})`);
}
// Along the front hall: clear of what stands in it.
{
  const st = STAGING.od, root = bodyRoot(createApartmentSearch({ plan, staging: st }).patient, "a");
  const head = { x: root.x + Math.sin(root.yaw) * STATURE.a, z: root.z + Math.cos(root.yaw) * STATURE.a };
  // [A] An adult's shoulders are about 0.45 m across.
  const body = { x0: Math.min(root.x, head.x), x1: Math.max(root.x, head.x), z0: root.z - 0.22, z1: root.z + 0.22 };
  const hit = plan.props.filter((q) => q.room === st.room && !q.pass
    && q.x - q.w / 2 < body.x1 && q.x + q.w / 2 > body.x0 && q.z - q.d / 2 < body.z1 && q.z + q.d / 2 > body.z0);
  check("the overdose patient lies clear of the things in the hall", hit.length === 0, hit.map((q) => q.id).join(", ") || "clear");
}

// ---- getting them off it -----------------------------------------------------------------------
const recorded = [];
const made = (st, crew = 2) => createApartmentSearch({ plan, staging: st, crew: () => crew,
  note: () => {}, record: (kind, extra) => recorded.push({ kind, ...extra }) });
const sofa = made({ room: "living", posture: "sofaSit" });
check("a patient on the sofa is not on the floor", !sofa.patient.onFloor);
check("and cannot be dragged along a floor they are not on",
  sofa.startDragOk({ x: 2.05, z: -3.0 }).why === "They are not on the floor yet.",
  sofa.startDragOk({ x: 2.05, z: -3.0 }).why);
check("but can be laid flat", sofa.lowerOk().ok, sofa.lowerOk().why);
check("and the spot is in the room they are in", sofa.lowerSpot().room === "living",
  `${sofa.lowerSpot().room} at (${sofa.lowerSpot().x}, ${sofa.lowerSpot().z})`);
check("and the ring says so plainly", sofa.lowerLabel() === "Lay them flat on the floor", sofa.lowerLabel());

const alone = made({ room: "living", posture: "sofaSit" }, 1);
check("one person does not get a limp adult off a sofa", alone.lowerOk().why === "Not on your own.",
  alone.lowerOk().why);

const floor = made({ room: "bathroom", posture: "supine" });
check("and somebody already on the floor is not offered it",
  floor.lowerOk().why === "They are already on the floor.", floor.lowerOk().why);

// From the bedroom it is a carry, because the mattress fills the room and leaves no floor.
const inBed = made({ room: "bedroom", posture: "bed" });
check("a patient in bed has no bedroom floor to go on, so it is a carry",
  inBed.lowerSpot().room !== "bedroom" && inBed.lowerLabel().startsWith("Carry them to the"),
  `${inBed.lowerLabel()} (${inBed.lowerSpot().room})`);

// And the carry takes longer than the lift on its own, by the walk at the two-person speed.
const d = Math.hypot(inBed.lowerSpot().x - inBed.patient.local.x, inBed.lowerSpot().z - inBed.patient.local.z);
const near0 = Math.hypot(sofa.lowerSpot().x - sofa.patient.local.x, sofa.lowerSpot().z - sofa.patient.local.z);
check("and it takes the walk longer than the lift beside the sofa does",
  d / DRAG_TWO_MPS > near0 / DRAG_TWO_MPS + 1,
  `${(d / DRAG_TWO_MPS).toFixed(1)} s of walking against ${(near0 / DRAG_TWO_MPS).toFixed(1)} s`);

// Laid down, they are flat on the floor and the drag is open again.
inBed.lower();
for (let i = 0; i < 2000 && inBed.dragging; i++) inBed.update(0.05, {});
check("once down they are flat on the floor", inBed.patient.onFloor && inBed.patient.lying
  && near(inBed.patient.up, BODY_HALF) && inBed.patient.posture === "supine",
  `${inBed.patient.posture} at up ${inBed.patient.up.toFixed(3)} in the ${inBed.patient.room}`);
check("and it goes on the record as something the crew did, where the debrief reads it",
  recorded.some((r) => r.kind === "procedure" && r.id === "lowerPatient")
  && recorded.some((r) => r.kind === "finding" && r.what === "scene:lowered"),
  recorded.map((r) => r.id ?? r.what).join(", ") || "nothing recorded");
// Where they were laid down is somewhere there is room to work, which is the whole point of it.
check("and where they ended up has room to kneel at the head and a side",
  inBed.roomToWork(), `${inBed.freeStations().join(",") || "no"} stations`);
check("and the floor drag no longer refuses them for being off it",
  inBed.startDragOk({ x: 2.05, z: -3.0 }).why !== "They are not on the floor yet.",
  inBed.startDragOk({ x: 2.05, z: -3.0 }).why || "ok");

// ---- the coffee table in front of the sofa is a real obstruction --------------------------------
// FAILABLE the other way: with the table where it stands there is still floor in the living room,
// and pulling the sofa's own spot out from under it has to change the answer.
const blocked = made({ room: "living", posture: "sofaSit" });
const spotBefore = blocked.lowerSpot();
blocked.startShove("coffeeTable");
for (let i = 0; i < 400; i++) blocked.update(0.05, { dirX: 0, dirZ: 1 });
blocked.endShove();
const spotAfter = blocked.lowerSpot();
check("shoving the coffee table changes where they can be laid down",
  spotBefore && spotAfter && (spotBefore.x !== spotAfter.x || spotBefore.z !== spotAfter.z),
  `(${spotBefore?.x}, ${spotBefore?.z}) -> (${spotAfter?.x}, ${spotAfter?.z})`);

// ---- sat forward and laid back (call/exam.js) ---------------------------------------------------
const flat = made({ room: "bathroom", posture: "supine" });
const lay = { ...flat.patient.local }, layYaw = flat.patient.yaw;
const lyingRoot = bodyRoot(flat.patient, "a");
const hipsAt = { x: lyingRoot.x + Math.sin(lyingRoot.yaw) * HIP.a, z: lyingRoot.z + Math.cos(lyingRoot.yaw) * HIP.a };
flat.sitUp("floorSit");
const satRoot = bodyRoot(flat.patient, "a");
check("sat forward off the floor they are upright, hips where the hips were, facing their feet",
  !flat.patient.lying && flat.patient.posture === "floorSit" && near(satRoot.x, hipsAt.x) && near(satRoot.z, hipsAt.z)
  && near(satRoot.yaw, lyingRoot.yaw) && near(flat.patient.up + HIP.a, BODY_HALF),
  `(${satRoot.x.toFixed(2)}, ${satRoot.z.toFixed(2)}) against (${hipsAt.x.toFixed(2)}, ${hipsAt.z.toFixed(2)})`);
flat.layBack();
check("and laid back they are exactly where they were",
  flat.patient.lying && flat.patient.posture === "supine" && flat.patient.yaw === layYaw && near(flat.patient.local.x, lay.x) && near(flat.patient.local.z, lay.z));
const onSofa = made({ room: "living", posture: "sofaLie" });
onSofa.sitUp("sofaSit");
const want = walkUpPosture(plan, { room: "living", posture: "sofaSit" });
check("sat forward on the sofa they sit on its seat",
  !onSofa.patient.lying && !onSofa.patient.onFloor && near(onSofa.patient.up, want.up) && near(onSofa.patient.local.z, want.z));
onSofa.lower();
for (let i = 0; i < 2000 && onSofa.dragging; i++) onSofa.update(0.05, {});
onSofa.layBack();
check("lifted to the floor after that, a late lay back does not put them back on the sofa",
  onSofa.patient.onFloor && onSofa.patient.lying && onSofa.patient.posture === "supine");

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
