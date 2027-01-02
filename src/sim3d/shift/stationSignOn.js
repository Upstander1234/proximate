// stationSignOn.js: the shift setup done with your hands in EMS Station 1. Look at your lockers to
// choose the certification and department you work under today, at the ambulance in the bay to sign on to a unit,
// and at the supply shelves to stock your bags. The choices and their rules are ./shiftSetup.js; this only says what is being looked at and
// what the ring offers there.
//
// The station's furniture is merged into unpickable meshes (world/buildWorld.js), so the lockers are
// found by casting the eye's ray against the same pieces the floor plan lays out, as plain numbers.
import { LEVELS } from "../../scope.js";
import { quartersFixtures } from "../world/furniture.js";
import { SHIFT_LEVELS, RIGS, rigName, rigAllowed, DEPARTMENTS, departmentOf, departmentRig } from "./shiftSetup.js";
import { checkReadiness, readinessLine, normalizeCondition, fillTank, needsFuel, fixItem, ITEM_LABEL } from "../vehicle/readiness.js";
import { rigHandover } from "./rigHandover.js";
import { stationReadiness } from "./stationReadiness.js";
import { assignmentFor, assignmentLine, readinessGate } from "./readinessState.js";
import { studentResetPatch } from "../call/studentRole.js";
import { partnerById, savedPartnerId } from "../../call/partnerRoster.js";
import { normalizeControlledBox, countWithPartner, controlledLines } from "./controlledBox.js";

const REACH_M = 2.5;  // arm's length plus a step, as far as the ring's other furniture
const BAY_DEPTH_M = 8; // quarters take the last 8 m of the plan (world/interiors.js `quarters`)

/** Distance along the ray (unit `d`) to the box, or null when it misses. */
export function rayBox(o, d, min, max) {
  let near = 0, far = Infinity;
  for (let i = 0; i < 3; i++) {
    if (Math.abs(d[i]) < 1e-9) { if (o[i] < min[i] || o[i] > max[i]) return null; continue; }
    const a = (min[i] - o[i]) / d[i], b = (max[i] - o[i]) / d[i];
    near = Math.max(near, Math.min(a, b)); far = Math.min(far, Math.max(a, b));
    if (near > far) return null;
  }
  return near;
}

/**
 * `home` is the station's room record (buildWorld `rooms`: toW, local). `eye()` is the player's eye
 * as { x, z, up (above the floor), dir: {x, y, z} }, in world axes. `open()` says whether the crew
 * may still sign on (in quarters, nobody reached yet). `isTruck(mesh)` says the crosshair is on the
 * ambulance while it stands in the bay.
 */
export function createStationSignOn({ home, setup, eye, open, isTruck, say, openShelves = null, openBoard = null }) {
  const o = home.toW(0, 0);
  const ax = home.toW(1, 0), cos = ax.x - o.x, sin = -(ax.y - o.y);
  const { X, Z } = home.local;
  const { lockers, shelves } = quartersFixtures(X, Z);

  /** Whether the player, in the bay, is looking at one of these pieces within reach. */
  function lookingAt(pieces) {
    const e = eye();
    const dx = e.x - o.x, dz = e.z - o.y;
    const from = [dx * cos - dz * sin, e.up, dx * sin + dz * cos];
    // Behind the day room wall the lockers are on the other side of it.
    if (Math.abs(from[2]) > Z || from[0] < -X || from[0] > X - BAY_DEPTH_M) return false;
    const dir = [e.dir.x * cos - e.dir.z * sin, e.dir.y, e.dir.x * sin + e.dir.z * cos];
    return pieces.some(([x, z, w, d, h]) => {
      const t = rayBox(from, dir, [x - w / 2, 0, z - d / 2], [x + w / 2, h, z + d / 2]);
      return t != null && t <= REACH_M;
    });
  }

  const sign = (patch) => {
    const was = setup.get();
    const next = patch.rig && patch.rig !== was.rig ? { ...patch, vehicle: null, readiness: null } : patch;
    const now = setup.set(next);
    if (now.level !== was.level) say(`You sign on as ${LEVELS[now.level].name}.`);
    if (now.rig !== was.rig) {
      const a = assignmentFor(now);
      say(`Your unit today is the ${rigName(now.rig)}, with ${departmentOf(now.rig)}. ${a.bay}, ${a.locker}. Check the truck before going available.`);
    }
  };
  const levelNode = () => ({ id: "signon_level", label: `Certification: ${LEVELS[setup.get().level].name}`,
    children: () => SHIFT_LEVELS.map((k) => ({ id: `signon_level_${k}`,
      label: k === setup.get().level ? `${LEVELS[k].name} (signed on)` : LEVELS[k].name, run: () => sign({ level: k }) })) });
  const deptNode = () => ({ id: "signon_dept", label: `Department: ${departmentOf(setup.get().rig)}`,
    children: () => DEPARTMENTS.map((d) => {
      const { level, rig: now } = setup.get(), rig = departmentRig(d, level);
      return { id: `signon_dept_${d}`, label: d === departmentOf(now) ? `${d} (signed on)` : d,
        ...(rig ? {} : { disabled: true, reason: "Your certification cannot lead that crew." }),
        run: () => sign({ rig }) };
    }) });
  const rigNode = () => ({ id: "signon_rig", label: `Unit: ${rigName(setup.get().rig)}`,
    children: () => RIGS.map((k) => ({ id: `signon_${k}`,
      label: k === setup.get().rig ? `${rigName(k)} (signed on)` : rigName(k),
      ...(rigAllowed(k, setup.get().level) ? {} : { disabled: true, reason: "Your certification cannot lead that crew." }),
      run: () => sign({ rig: k }) })) });
  // The player can sign on as crew or ride along as a student for the shift. A student watches
  // and carries bags until the partner clears them for patient contact (call/studentRole.js).
  const roleNode = () => {
    const riding = !!setup.get().student;
    const pick = (student, line) => () => { setup.set(studentResetPatch(student)); say(line); };
    return { id: "signon_role", label: `Shift role: ${riding ? "Student ride-along" : "Crew"}`,
      children: () => [
        { id: "signon_role_crew", label: riding ? "Crew" : "Crew (signed on)", run: pick(false, "You sign on as crew.") },
        { id: "signon_role_student", label: riding ? "Student ride-along (signed on)" : "Ride along as a student",
          run: pick(true, "You sign on as a student. Watch and carry the bags until your partner clears you for patient contact.") },
      ] };
  };

  // The walk-around before the shift (vehicle/readiness.js): what passes and what needs fixing,
  // and the station's fuel pump. What it finds is stored on the shift setup, so the truck in
  // the call starts with the fuel and tire condition the player left it in.
  const condition = () => normalizeCondition(setup.get().vehicle);
  // The off-going crew's handover: read fresh each time, so a restock or fuel top-up clears its line.
  const handover = () => rigHandover({ vehicle: setup.get().vehicle, items: stationReadiness(setup.get()).items }).line;
  const handoverNode = () => ({ id: "signon_handover", label: "Ask the off-going crew about the rig", run: () => say(handover()) });
  const checkNode = () => ({ id: "signon_check", label: "Check the truck before the shift", run: () => {
    const cond = condition(), result = checkReadiness(cond);
    setup.set({ vehicle: cond, readiness: { ok: result.ok, failed: result.failed, items: result.items } });
    say(readinessLine(result));
  } });
  const fuelNode = () => {
    const cond = condition();
    return { id: "signon_fuel", label: `Fuel the truck (${Math.round(cond.fuelFrac * 100)}% full)`,
      disabled: !needsFuel(cond), reason: "The tank is full.",
      run: () => { setup.set({ vehicle: fillTank(cond), readiness: null }); say("You fill the diesel tank. Check the truck again before you roll."); } };
  };
  const failedItems = () => {
    const r = checkReadiness(condition());
    return r.failed.map((id) => r.items.find((i) => i.id === id)).filter(Boolean);
  };
  const fixNode = () => {
    const failed = failedItems();
    return { id: "signon_fix", label: failed.length ? `Fix a failed check (${failed.length})` : "Fix a failed check",
      disabled: !failed.length, reason: "Nothing on the walk-around is failing.",
      children: () => failed.map((it) => ({ id: `signon_fix_${it.id}`, label: `Fix ${(ITEM_LABEL[it.id] ?? it.label).toLowerCase()}`,
        run: () => {
          setup.set({ vehicle: fixItem(condition(), it.id), readiness: null });
          say(`You fix the ${(ITEM_LABEL[it.id] ?? it.label).toLowerCase()}. Check the truck again before you go available.`);
        } })) };
  };
  const swapNode = () => {
    const now = setup.get();
    const other = RIGS.find((k) => k !== now.rig && rigAllowed(k, now.level));
    return { id: "signon_swap", label: other ? `Swap vehicle to the ${rigName(other)}` : "Swap vehicle",
      disabled: !other, reason: "Your certification cannot lead the other unit.",
      run: () => { if (other) { sign({ rig: other }); say("You move your gear to the other truck."); } } };
  };
  const assignmentNode = () => {
    const a = assignmentFor(setup.get());
    return { id: "signon_assignment", label: `Station assignment: ${a.rigName}, ${a.bay}, ${a.locker}`,
      run: () => { const g = readinessGate(setup.get()); say(`${assignmentLine(setup.get())}${g.ready ? " The truck is ready." : ` ${g.reason}`}`); } };
  };
  const boardNode = () => (openBoard ? [{ id: "signon_board", label: "Readiness board", run: () => openBoard() }] : []);
  // W182: the locked controlled medicine box in the ambulance cabinet. The shift-start count is
  // done with the partner: it breaks the seal, records who counted, and files any mismatch to the
  // supervisor (shift/controlledBox.js).
  const box = () => normalizeControlledBox(setup.get().controlledBox);
  const partnerName = () => partnerById(savedPartnerId())?.name ?? "your partner";
  const controlledCount = () => {
    const r = countWithPartner(box(), { partner: partnerName() });
    if (!r.ok) { say(r.why); return r; }
    setup.set({ controlledBox: r.box });
    say(r.text);
    return r;
  };
  const controlledNode = () => {
    const b = box();
    return { id: "signon_controlled", label: `Controlled medicine box: ${b.sealed ? "sealed" : "open"}`,
      children: () => [
        { id: "signon_controlled_count",
          label: b.sealed ? "Break the seal and count the box with your partner" : "Count the box with your partner",
          run: controlledCount },
        { id: "signon_controlled_read", label: "Read the controlled medicine count",
          run: () => say(controlledLines(box()).join(" ")) },
      ] };
  };

  return {
    /** A ring provider (ui/interact.js). */
    actions(ctx) {
      if (ctx.self || !ctx.onFoot || !open()) return [];
      if (lookingAt(lockers)) return [levelNode(), deptNode(), roleNode(), assignmentNode(), ...boardNode()];
      if (openShelves && lookingAt(shelves)) return [{ id: "signon_shelves", label: "Stock your bags", run: openShelves }];
      return ctx.distance <= REACH_M && isTruck(ctx.mesh)
        ? [rigNode(), handoverNode(), checkNode(), fuelNode(), fixNode(), swapNode(), controlledNode(), ...boardNode()] : [];
    },
    /** The off-going crew's handover line, read from the rig's current real state. */
    handover,
    /** What the ring says it is pointed at, or null when that is not one of the station's own. */
    labelFor(ctx) {
      if (!ctx.onFoot || !open()) return null;
      if (lookingAt(lockers)) return "Your lockers";
      return openShelves && lookingAt(shelves) ? "Supply shelves" : null;
    },
    /** Open the readiness board where the station screen offers it. */
    openBoard: () => openBoard?.(),
  };
}
