// verifyReadinessState.mjs: W168 vehicle checklist and station bay/locker assignments.
// Pure rules plus a source wiring check; no protected imports.
import { readFileSync } from "node:fs";
import { freshCondition, shiftTruck, checkReadiness, fixItem, CHECK_ORDER, FIXABLE_ITEMS } from "../sim3d/vehicle/readiness.js";
import { readinessGate, shiftReady, vehicleRows, assignmentFor, assignmentLine, BAYS, LOCKERS } from "../sim3d/shift/readinessState.js";

let pass = 0, fail = 0;
const ok = (cond, what, detail = "") => { if (cond) pass++; else { fail++; console.log("FAIL", what, detail); } };
const noDash = (s) => !String(s).includes("\u2014");

const fresh = freshCondition();
const r = checkReadiness(fresh);
ok(r.ok && r.failed.length === 0, "fresh truck passes");
ok(r.items.map((i) => i.id).join(",") === "lights,siren,brakes,tires,fuel,oxygen,suction,stretcherLock,cabinetSeals,radio,supplies", "full checklist order", r.items.map((i) => i.id).join(","));
for (const id of ["lights", "siren", "brakes", "tires", "fuel", "oxygen", "suction", "stretcherLock", "cabinetSeals", "radio", "supplies"]) {
  ok(CHECK_ORDER.includes(id) && FIXABLE_ITEMS.includes(id), `checklist includes ${id}`);
}
const fault = (patch) => checkReadiness({ ...fresh, ...patch });
for (const id of ["lights", "siren", "brakes", "suction", "stretcherLock", "cabinetSeals", "radio"]) {
  ok(fault({ [id]: false }).failed.join(",") === id, `${id} fails on its own`);
  ok(checkReadiness(fixItem({ ...fresh, [id]: false }, id)).ok, `fixItem repairs ${id}`);
}
ok(fault({ tires: { FL: 0.8 } }).failed.join(",") === "tires", "worn tire fails");
ok(fault({ fuelFrac: 0.1 }).failed.join(",") === "fuel", "low fuel fails");
ok(fault({ oxygenFrac: 0.1 }).failed.join(",") === "oxygen", "low oxygen fails");
ok(!fixItem({ ...fresh, tires: { FL: 0.8 } }, "tires").tires.FL, "fixItem repairs tires");
ok(fixItem({ ...fresh, fuelFrac: 0.1 }, "fuel").fuelFrac === 1, "fixItem fills fuel");
ok(fixItem({ ...fresh, oxygenFrac: 0.1 }, "oxygen").oxygenFrac === 1, "fixItem fills oxygen");

// Not checked yet means not ready to go available.
const unchecked = { level: "paramedic", rig: "ambALS", vehicle: null, readiness: null };
ok(!readinessGate(unchecked).ready && /Check the truck/.test(readinessGate(unchecked).reason), "unchecked truck blocks going available");
ok(!shiftReady(unchecked), "shiftReady false before check");
const low = { level: "paramedic", rig: "ambALS", vehicle: shiftTruck(), readiness: { ok: false, failed: ["fuel"] } };
ok(!readinessGate(low).ready && /fuel/i.test(readinessGate(low).reason), "failed check blocks going available");
const fixedCond = fixItem(shiftTruck(), "fuel");
ok(!readinessGate({ ...low, vehicle: fixedCond }).ready, "fix without recheck still blocks");
const checked = { level: "paramedic", rig: "ambALS", vehicle: fixedCond, readiness: { ok: true, failed: [] } };
ok(readinessGate(checked).ready && shiftReady(checked), "fixed and checked truck is ready");
ok(!readinessGate({ ...checked, vehicle: fault({ brakes: false }) }).ready, "a new fault after check blocks again");

// Station bay and locker assignments are part of the board and gate.
const a = assignmentFor({ level: "paramedic", rig: "ambALS" });
ok(a.bay === BAYS.ambALS && a.locker === LOCKERS.paramedic, "ALS paramedic assignment");
ok(assignmentFor({ level: "emt", rig: "ambBLS" }).bay === BAYS.ambBLS, "BLS bay assignment");
ok(assignmentFor({ level: "paramedic", rig: "ambALS", student: true }).locker === LOCKERS.student, "student locker assignment");
ok(noDash(assignmentLine(checked)) && /Bay 1/.test(assignmentLine(checked)) && /Locker 3/.test(assignmentLine(checked)), "assignment line plain text");
const rows = vehicleRows(checked);
ok(rows.some((x) => x.label === "Vehicle check" && x.state === "ok"), "board shows ready vehicle");
ok(rows.some((x) => x.label === "Station bay" && x.value === "Bay 1") && rows.some((x) => x.label === "Locker" && x.value === "Locker 3"), "board shows bay and locker");
ok(vehicleRows(low).some((x) => x.label === "Vehicle check" && x.state === "out" && /fuel/i.test(x.value)), "board shows failed vehicle");

// Wiring in the station and call source.
const signSrc = readFileSync(new URL("../sim3d/shift/stationSignOn.js", import.meta.url), "utf8");
const callSrc = readFileSync(new URL("../sim3d/game/call3d.js", import.meta.url), "utf8");
const boardSrc = readFileSync(new URL("../sim3d/shift/stationReadiness.js", import.meta.url), "utf8");
ok(/Fix a failed check/.test(signSrc) && /Swap vehicle/.test(signSrc), "station ring offers fix and swap");
ok(/Readiness board/.test(signSrc) && /readinessPanel/.test(callSrc) && /Readiness board/.test(callSrc), "readiness board opens in station and vehicle screen");
ok(/readinessGate/.test(callSrc) && /callboard/.test(callSrc), "going available on the call board is gated");
ok(/KeyP/.test(callSrc) && /readinessGate\(shift\.get\(\)\)/.test(callSrc), "keyboard dispatch and unit status use the same readiness gate");
ok(/vehicleRows/.test(boardSrc) && /checklist/.test(boardSrc), "station board includes vehicle rows and checklist");

console.log(`verifyReadinessState: ${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
