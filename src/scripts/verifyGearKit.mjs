// verifyGearKit.mjs: every gear item can be picked up from the vehicle or locker, carried, placed,
// used from its own action and returned to its own slot. Pure rules plus source text wiring.
import { readFileSync } from "node:fs";
import {
  GEAR_ITEMS, GEAR_IDS, GEAR_CAMERAS, GEAR_SOURCES, createGearKit, gearItems, gearSlot, canPickFrom,
  RADIO_STATUSES, RADIO_REPORTS, computerBoard,
} from "../sim3d/gear/gearKit.js";

let pass = 0, fail = 0;
const ok = (cond, what, detail = "") => { if (cond) pass++; else { fail++; console.log("FAIL", what, detail); } };
const noDash = (s) => !String(s).includes("\u2014");

// Every required item is present, with its own slot and a valid source.
const required = ["carComputer", "radio", "bodyCam", "dashCam", "cone", "flare", "barricade", "sign", "evidenceKit", "firstAid", "aed"];
for (const id of required) ok(GEAR_IDS.includes(id), `gear includes ${id}`);
const slots = GEAR_ITEMS.map((g) => g.slot);
ok(new Set(slots).size === slots.length && slots.every((s) => typeof s === "string" && s.length), "every item has its own slot");
ok(gearItems().length === GEAR_ITEMS.length && gearSlot("aed") === GEAR_ITEMS.find((g) => g.id === "aed").slot, "slot lookup works");
ok(GEAR_ITEMS.every((g) => g.sources.every((s) => GEAR_SOURCES.includes(s))), "sources are vehicle or locker");

// Pick each item from a valid source, use it, and return it.
for (const id of GEAR_IDS) {
  const kit = createGearKit({ unit: "MEDIC 1", now: () => 10 });
  const src = GEAR_ITEMS.find((g) => g.id === id).sources[0];
  ok(canPickFrom(id, src), `${id} can be taken from ${src}`);
  const bad = GEAR_SOURCES.find((s) => !GEAR_ITEMS.find((g) => g.id === id).sources.includes(s));
  if (bad) ok(!kit.pickup(id, bad).ok, `${id} is not taken from ${bad}`);
  const p = kit.pickup(id, src);
  ok(p.ok && kit.get(id).where === "carried", `${id} picked up and carried`, p.reason ?? "");
  if (kit.get(id).state.placeable) {
    const pl = kit.place(id, { x: 2, y: 0, z: 3, yaw: 1 });
    ok(pl.ok && kit.get(id).where === "placed" && kit.get(id).at.x === 2, `${id} can be placed in the world`);
  } else {
    ok(!kit.place(id, { x: 1, z: 1 }).ok, `${id} is worn, not placed`);
  }
  const r = kit.returnAll();
  ok(r.some((x) => x.id === id && x.slot === gearSlot(id)) && kit.get(id).where === "stowed", `${id} returns to its own slot`);
}

// Cones, flares, barricades and signs close a lane or mark a scene.
{
  const kit = createGearKit({ now: () => 5 });
  kit.pickup("cone", "vehicle"); kit.place("cone", { x: 1, z: 1 });
  const closed = kit.use("cone", { mode: "closeLane" });
  ok(closed.ok && kit.state.laneClosed, "a cone closes a lane");
  kit.pickup("flare", "vehicle");
  const marked = kit.use("flare", { mode: "markScene" });
  ok(marked.ok && kit.state.sceneMarked, "a flare marks the scene");
  kit.pickup("barricade", "vehicle"); ok(kit.use("barricade", { mode: "closeLane" }).ok, "a barricade closes a lane");
  kit.pickup("sign", "vehicle"); ok(kit.use("sign", { mode: "markScene" }).ok, "a sign marks the scene");
}
// Car computer shows the call and the unit board.
{
  const kit = createGearKit({ unit: "MEDIC 1" });
  kit.pickup("carComputer", "vehicle");
  const b = kit.use("carComputer", { call: { address: "12 Oak St", complaint: "Chest pain", phase: "onScene", time: 120 }, units: [{ unit: "MEDIC 1", status: "onScene" }, { unit: "ENGINE 1", status: "available" }] });
  ok(b.ok && b.action === "board" && b.board.callLines.some((l) => l.includes("12 Oak St")) && b.board.unitLines.some((l) => l.includes("ENGINE 1")), "car computer board shows call and units");
  const bare = computerBoard();
  ok(bare.callLines.length >= 2 && bare.unitLines.length >= 1, "board works with no call data");
}
// Radio sends canned statuses and reports with short canned dispatch outcomes.
{
  const kit = createGearKit({ unit: "MEDIC 1" });
  ok(!kit.use("radio", { kind: "status", choice: "onScene" }).ok, "radio needs picking up first");
  kit.pickup("radio", "vehicle");
  for (const key of Object.keys(RADIO_STATUSES)) {
    const r = kit.use("radio", { kind: "status", choice: key });
    ok(r.ok && r.sent.includes("MEDIC 1") && /Dispatch:/.test(r.outcome), `radio status ${key} has a canned dispatch outcome`);
  }
  for (const key of Object.keys(RADIO_REPORTS)) {
    const r = kit.use("radio", { kind: "report", choice: key });
    ok(r.ok && /Dispatch:/.test(r.outcome), `radio report ${key} has a canned dispatch outcome`);
  }
  ok(kit.summary().radio.length === Object.keys(RADIO_STATUSES).length + Object.keys(RADIO_REPORTS).length, "radio transmissions are on the record");
  ok(!kit.use("radio", { kind: "status", choice: "nonsense" }).ok, "unknown radio choice refused");
}
// Body and dash cameras toggle and record that they were running.
for (const cam of GEAR_CAMERAS) {
  const kit = createGearKit({ now: () => 20 });
  kit.pickup(cam, "vehicle");
  const on = kit.use(cam);
  ok(on.ok && on.on === true && kit.camerasOn().includes(cam), `${cam} switches on`);
  const off = kit.use(cam);
  ok(off.ok && off.on === false && !kit.camerasOn().includes(cam), `${cam} switches off`);
  const iv = kit.summary().cameras[cam];
  ok(iv.ran && iv.intervals.length === 1 && iv.intervals[0].from === 20 && iv.intervals[0].to === 20, `${cam} running interval is on the record`);
  ok(kit.summary().cameraToggles[cam].length === 2, `${cam} toggles are recorded`);
  kit.use(cam);
  kit.returnAll();
  ok(kit.summary().cameras[cam].intervals[0].to != null, `${cam} stops when returned`);
}
// First aid kit and AED go to the patient.
for (const id of ["firstAid", "aed"]) {
  const kit = createGearKit({ now: () => 7 });
  kit.pickup(id, "vehicle"); kit.place(id, { x: 4, z: 4 });
  ok(!kit.use(id).ok, `${id} cannot be used away from the patient`);
  const r = kit.use(id, { atPatient: true });
  ok(r.ok && r.action === "atPatient" && kit.get(id).atPatient, `${id} is taken to the patient`);
  ok(id === "aed" ? kit.summary().aedAtPatient : kit.summary().firstAidAtPatient, `${id} is on the call record`);
}
ok(noDash(Object.keys(RADIO_STATUSES).map((k) => RADIO_STATUSES[k].text).join(" ") + Object.keys(RADIO_STATUSES).map((k) => RADIO_STATUSES[k].outcome).join(" ")), "radio canned text has no em dash");

// Call scene wiring.
const callSrc = readFileSync(new URL("../sim3d/game/call3d.js", import.meta.url), "utf8");
ok(/createGearKit/.test(callSrc) && /gearK\.pickup/.test(callSrc) && /gearK\.use/.test(callSrc) && /gearK\.place/.test(callSrc), "call picks up, places and uses gear");
ok(/gearK\.returnAll\(/.test(callSrc), "call returns the gear at call end");
ok(/createGearBoardPanel/.test(callSrc) && /carComputer/.test(callSrc), "car computer opens its board in 3D");
ok(/kind === "camera"/.test(callSrc) && /GEAR_ITEMS/.test(callSrc) && GEAR_CAMERAS.includes("bodyCam") && GEAR_CAMERAS.includes("dashCam"), "body and dash cameras are wired on the call");
ok(/firstAid/.test(callSrc) && /aed/i.test(callSrc), "first aid and AED actions are wired to the patient ring");

console.log(`verifyGearKit: ${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
