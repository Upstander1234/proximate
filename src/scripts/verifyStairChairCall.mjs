// verifyStairChairCall.mjs: the stair chair as used in a 3D call (equipment/stairChairCall.js),
// both sides: the aircraft's own rules refuse a chair with nobody in it or straps undone, and a
// complete seated, strapped, tracked descent reaches the landing with no jolt at the chair's own
// ideal tilt. Also checks that the call wires the chair, the seated body and the carrier.
import { createStairChair, idealTilt } from "../sim3d/equipment/stairChair.js";
import { createStairChairCall, CARRY_RATE, flightSeconds } from "../sim3d/equipment/stairChairCall.js";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";

let pass = 0, fail = 0;
const check = (n, ok, info = "") => { ok ? pass++ : fail++; console.log(`${ok ? "PASS" : "FAIL"} ${n}${info ? "  " + info : ""}`); };
const run = (chair, s, input) => { const ev = []; for (let t = 0; t < s; t += 0.05) { chair.update(0.05, input); ev.push(...chair.take()); } return ev; };

const fresh = () => {
  const chair = createStairChair();
  chair.unfold(); run(chair, 3, {});
  const call = createStairChairCall({ chair, steps: 8 });
  return { chair, call };
};

// Setup and refusals.
{
  const { chair, call } = fresh();
  check("the chair starts with the flight's own pitch and ideal tilt", Math.abs(call.tilt - idealTilt(call.pitch)) < 1e-9 && call.pitch > 35 && call.pitch < 39);
  check("it will not start down with nobody in it", !call.start().ok);
  const prep = call.prepare(); run(chair, 1.5, { tilt: 0, rate: 0 });
  check("prepare swings the tracks out and raises the top handle", prep.ok && chair.state.topHandle === "extended" && chair.state.tracks === "deployed");
  run(chair, 1.5, { tilt: 0, rate: 0 });
  check("it seats the patient", call.seat({ massKg: 75, cons: "awake" }).ok && !!chair.state.patient);
  check("it refuses to start before the chest strap is done", !call.start().ok && /chest/.test(call.start().why));
  call.strap("chest", true);
  call.strap("legs", true);
  check("strapped, it tips back and starts down the flight", call.start().ok && call.phase === "descending" && chair.state.tilt === call.tilt);
}

// A whole smooth descent of one flight, and then the next flight of the storey.
{
  const chair = createStairChair();
  chair.unfold(); run(chair, 3, {});
  const events = [], legs = [];
  const c = createStairChairCall({ chair, steps: 8, onEvent: (e) => events.push(e), onLeg: (l) => legs.push(l) });
  c.prepare(); run(chair, 1.5, { tilt: 0, rate: 0 });
  c.seat({ massKg: 75, cons: "awake" });
  c.strap("chest", true); c.strap("legs", true);
  c.start();
  const t = flightSeconds(8);
  for (let i = 0; i < Math.ceil((t + 1) / 0.05); i++) c.update(0.05);
  check("one flight takes the chair's own steps at its smooth rate", Math.abs(t - 8 / CARRY_RATE) < 1e-9 && chair.state.step === 8, `${t.toFixed(1)} s`);
  check("at the ideal tilt the tracked descent lands with no jolt", legs.length === 1 && legs[0] === 0 && chair.state.jolts === 0 && events.some((e) => e.type === "landing"), `jolts ${chair.state.jolts}`);
  check("the patient stays in the chair", !chair.state.fallen && chair.state.site === "level");
  check("after landing it takes the next flight", c.nextLeg().ok && c.start().ok);
  for (let i = 0; i < Math.ceil((t + 1) / 0.05); i++) c.update(0.05);
  check("and lands the second flight on the street floor", legs.length === 2 && legs[1] === 1 && chair.state.jolts === 0, `legs ${legs.join(",")}`);
}

// Wiring into the 3D call.
const root = join(dirname(fileURLToPath(import.meta.url)), "..", "..");
const call3d = readFileSync(join(root, "src", "sim3d", "game", "call3d.js"), "utf8");
check("the call builds the stair chair model and rules", /createStairChairView/.test(call3d) && /createStairChairCall/.test(call3d) && /placeChairAt/.test(call3d));
check("the patient ring seats, straps and carries down the flight", /Seat the patient in the stair chair/.test(call3d)
  && /Do the chest straps/.test(call3d) && /Do the leg straps/.test(call3d) && /Swing the tracks out/.test(call3d)
  && /Carry the patient down the flight/.test(call3d) && /Carry it down the next flight/.test(call3d));
check("the seated body is posed sitting and hangs off the chair", /setPosture\("bedSit"\)/.test(call3d)
  && /pt\.root\.parent = stairChairView\.host/.test(call3d) && /setPose\("sit"\)/.test(call3d));
check("the carrier body walks down the flight behind the chair", /chairCarry\(\)/.test(call3d) && /carryHands\(\)/.test(call3d)
  && /work = chairCarry\(\) \?\? helpWork\(\) \?\? work/.test(call3d));
check("the chair is held on the top landing and stepped every frame", /stepStairChair\(n \/ 60\)/.test(call3d) && /stairChairView\?\.sync\(stairChair\)/.test(call3d));

console.log(`${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
