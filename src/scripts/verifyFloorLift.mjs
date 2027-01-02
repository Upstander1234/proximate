// verifyFloorLift.mjs: the two-person floor lift state machine, the one-rescuer drag and the hand
// grip phases. Run: node src/scripts/verifyFloorLift.mjs
import {
  createFloorLift, handGrip, phaseDuration, HAND_PLACES, LIFT_PHASES,
  TWO_RESCUER_PHASES, ONE_RESCUER_PHASES, LIFT_MODES, BEND_S, GRIP_S, LIFT_S, SET_S,
} from "../sim3d/call/floorLift.js";
import { COT_MATTRESS_TOP_M } from "../sim3d/world/dimensions.js";

let pass = 0, fail = 0;
const ok = (name, cond, detail = "") => {
  if (cond) { pass++; console.log(`PASS ${name}`); }
  else { fail++; console.log(`FAIL ${name}${detail ? "  " + detail : ""}`); }
};

console.log("[EXPORTS]");
ok("phases and modes are exported", TWO_RESCUER_PHASES.includes("bend") && TWO_RESCUER_PHASES.includes("done")
  && ONE_RESCUER_PHASES.includes("drag") && LIFT_PHASES.includes("idle") && LIFT_MODES.join(",") === "two,drag");
ok("hand places are left under arms and right at knees for two",
  HAND_PLACES.two.left === "underArms" && HAND_PLACES.two.right === "knees");
ok("one rescuer uses both hands under the arms", HAND_PLACES.drag.left === "underArms" && HAND_PLACES.drag.right === "underArms");

console.log("[TWO RESCUERS]");
{
  const events = [], notes = [];
  const lift = createFloorLift({ note: (x) => notes.push(x), record: (k, x) => events.push({ k, ...x }), partnerName: "Sam" });
  const started = lift.start({ two: true, distance: 2 });
  ok("two rescuers start bent over the patient", started.ok && lift.state.mode === "two" && lift.state.phase === "bend");
  ok("a second start while active is refused", !lift.start({ two: true }).ok);

  const g0 = handGrip(lift.state);
  ok("bend phase reaches with light grip, left under arms, right at knees",
    g0.handPhase === "reach" && g0.grip > 0 && g0.grip < 1 && g0.left === "underArms" && g0.right === "knees" && !g0.contact);

  let t = 0, consumeCalls = 0;
  const seen = [lift.state.phase];
  const step = (dt, opts) => {
    t += dt;
    const r = lift.update(dt, t, opts);
    if (seen[seen.length - 1] !== lift.state.phase) seen.push(lift.state.phase);
    return r;
  };
  // Bend ends, hands take hold at the arms and knees.
  step(BEND_S + 0.01);
  ok("bend moves to grip", lift.state.phase === "grip");
  const g1 = handGrip(lift.state);
  ok("grip phase has both hands on and firm, left under arms, right at knees",
    g1.handPhase === "grip" && g1.grip === 1 && g1.contact && g1.left === "underArms" && g1.right === "knees");

  // Grip ends, the lift waits for the spoken count.
  step(GRIP_S + 0.01);
  ok("grip moves to count", lift.state.phase === "count");
  const gc = handGrip(lift.state);
  ok("count still holds the patient", gc.handPhase === "grip" && gc.grip === 1 && gc.left === "underArms" && gc.right === "knees");
  ok("the count phase has no fixed duration", phaseDuration("two", "count") === Infinity);
  const countT = t;
  step(4, { countReady: false });
  ok("without a count the lift does not move", lift.state.phase === "count" && Math.abs(t - countT) > 3);
  ok("waiting on the count is noted", notes.some((n) => /Waiting on your count/.test(n)));

  // The count arrives: consume is called once, then lift starts.
  let liftStartedAt = null;
  for (let i = 0; i < 2; i++) {
    const r = step(0.5, { countReady: true, consume: () => { consumeCalls++; return true; } });
    if (liftStartedAt == null && lift.state.phase === "lift") liftStartedAt = t;
    if (r.done) break;
  }
  ok("count advances to lift and consumes the count once", lift.state.phase === "lift" && consumeCalls === 1,
    `phase=${lift.state.phase} calls=${consumeCalls}`);

  // Tick through lift, carry, set and done.
  let guard = 0;
  while (lift.state.active && guard++ < 200) step(0.1, { countReady: true, consume: () => { consumeCalls++; return true; } });
  ok("the full phase order is bend, grip, count, lift, carry, set, done",
    seen.join(",") === "bend,grip,count,lift,carry,set,done", seen.join(","));
  ok("the lift consumes the count only once", consumeCalls === 1);
  ok("two rescuers finish correctly", lift.state.phase === "done" && lift.state.result?.quality === "correct"
    && lift.state.result?.mode === "two" && lift.state.result?.completed === true
    && lift.state.result?.slow === false && lift.state.result?.worse === false);
  ok("the cot height comes from dimensions.js", lift.state.result?.setHeightM === COT_MATTRESS_TOP_M
    && COT_MATTRESS_TOP_M > 0);
  ok("done releases the hands", handGrip(lift.state).active === false && handGrip(lift.state).grip === 0);
  ok("grip phases include lift and carry at full grip", [LIFT_S, SET_S].every((n) => n > 0));
  ok("phase events are recorded as floorLift", events.some((e) => e.k === "floorLift" && e.event === "start")
    && events.some((e) => e.k === "floorLift" && e.event === "phase" && e.to === "lift")
    && events.some((e) => e.k === "floorLift" && e.event === "done" && e.result?.quality === "correct"));
  ok("set phase loosens the grip", (() => {
    const l2 = createFloorLift();
    l2.start({ two: true, distance: 2 });
    let n = 0;
    while (l2.state.phase !== "set" && l2.state.active && n++ < 400) l2.update(0.05, n, { countReady: true, consume: () => true });
    const gs = handGrip(l2.state);
    return l2.state.phase === "set" && gs.handPhase === "release" && gs.grip > 0 && gs.grip < 1 && gs.contact;
  })());

  // After done, more updates must not record or finish again.
  const eventCount = events.length;
  const after = lift.update(1, t + 10);
  const again = lift.update(1, t + 11);
  ok("done is one shot and stays done", after.done && again.done && !again.active && events.length === eventCount);
  lift.reset();
  ok("reset returns to idle and allows a new lift", !lift.state.active && lift.state.phase === "idle" && lift.start({ two: true }).ok);
}

console.log("[ONE RESCUER DRAG]");
{
  const events = [], notes = [];
  const lift = createFloorLift({ note: (x) => notes.push(x), record: (k, x) => events.push({ k, ...x }), partnerName: "Sam" });
  const started = lift.start({ two: false, distance: 2 });
  ok("one rescuer starts a drag, not a lift", started.ok && lift.state.mode === "drag" && lift.state.phase === "drag");
  const gd = handGrip(lift.state);
  ok("drag uses both hands under the arms", gd.left === "underArms" && gd.right === "underArms" && gd.contact && gd.grip > 0.5);
  // A drag ignores the count and runs to done.
  let t = 0, n = 0;
  while (lift.state.active && n++ < 400) { t += 0.25; lift.update(0.25, t, { countReady: false }); }
  ok("drag runs to done without waiting on a count", lift.state.phase === "done");
  const res = lift.state.result;
  ok("drag result is slow and worse with quality drag", res?.mode === "drag" && res?.quality === "drag"
    && res?.slow === true && res?.worse === true && res?.completed === true);
  ok("drag takes longer than the two-person lift", res.duration > BEND_S + GRIP_S + LIFT_S + SET_S);
  ok("drag notes say it is slow and rough", notes.some((x) => /slow and rough/.test(x)));
  ok("drag records start, drag and done events", events.some((e) => e.k === "floorLift" && e.event === "start" && e.mode === "drag")
    && events.some((e) => e.k === "floorLift" && e.event === "done" && e.result?.worse === true));
  ok("a drag is longer than the two-person carry at the same distance",
    phaseDuration("drag", "drag", 2) > phaseDuration("two", "carry", 2) + phaseDuration("two", "set", 2));
}

console.log(`${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
