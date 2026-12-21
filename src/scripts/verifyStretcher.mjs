// verifyStretcher.mjs: the cot's state machine (src/sim3d/equipment/stretcher.js).
//   node src/scripts/verifyStretcher.mjs
import { createStretcher, HEIGHTS, LOAD_HEIGHT_INDEX, LOAD_S, FLOOR_H } from "../sim3d/equipment/stretcher.js";

let pass = 0, fail = 0;
const check = (n, ok, info = "") => { ok ? pass++ : fail++; console.log(`${ok ? "PASS" : "FAIL"} ${n}${info ? "  " + info : ""}`); };
const copy = (st) => JSON.stringify(st.state);
const run = (st, sec, dt = 0.1) => { for (let i = 0; i < Math.round(sec / dt); i++) st.update(dt); };
/** A cot that is ready to roll into the mount. */
function loadable() {
  const st = createStretcher({ patient: { id: "p1" } });
  st.strap(true);
  while (st.state.heightIndex < LOAD_HEIGHT_INDEX) { st.raise(); run(st, 2); }
  return st;
}

check("eight heights, low to high", HEIGHTS.length === 8 && HEIGHTS[0] === 0.34 && HEIGHTS[7] === 1.02
  && HEIGHTS.every((h, i) => i === 0 || h > HEIGHTS[i - 1]), HEIGHTS.join(" "));
check("one height meets the ambulance floor", Math.abs(HEIGHTS[LOAD_HEIGHT_INDEX] - FLOOR_H) < 0.06,
  `index ${LOAD_HEIGHT_INDEX} is ${HEIGHTS[LOAD_HEIGHT_INDEX]} m, floor ${FLOOR_H} m`);

// Height travel takes time and lands on the next stop, not between stops.
{
  const st = createStretcher();
  st.raise();
  run(st, 0.8);
  check("mid travel the cot is still at its old height", st.state.heightIndex === 0 && st.state.moving !== null);
  run(st, 1.0);
  check("one press is one step", st.state.heightIndex === 1 && st.state.moving === null, `index ${st.state.heightIndex}`);
}
{
  const st = createStretcher();
  const before = copy(st);
  check("it will not go below its lowest", st.lower() === false && copy(st) === before);
}

// Every refusal says why, in words the player can read.
{
  const empty = createStretcher();
  check("refuses with nobody on it", empty.canLoad().why === "Nobody is on the cot.", empty.canLoad().why);
  const st = createStretcher({ patient: { id: "p1" } });
  check("refuses unstrapped", st.canLoad().why === "The patient is not strapped in.", st.canLoad().why);
  st.strap(true);
  st.rail("L", "down");
  check("refuses with a rail down", st.canLoad().why === "Put the side rails up first.", st.canLoad().why);
  st.rail("L", "up");
  check("refuses at the wrong height", st.canLoad().why === "The cot is not at the floor height.", st.canLoad().why);
  while (st.state.heightIndex < LOAD_HEIGHT_INDEX) { st.raise(); run(st, 2); }
  st.raise();
  check("refuses while it is moving", st.canLoad().why === "Wait for the cot to finish moving.", st.canLoad().why);
  run(st, 2);
  st.lower();
  run(st, 2);
  check("ready to load says so", st.canLoad().ok === true && st.canLoad().why === "", JSON.stringify(st.canLoad()));
}

// Loading: monotonic, takes its time, and ends locked in the mount.
{
  const st = loadable();
  check("loading starts", st.startLoad() === true);
  let last = -1, mono = true, over = false, t = 0;
  while (st.state.site !== "mount" && t < 20) {
    st.update(0.5); t += 0.5;
    if (st.state.loadProgress < last) mono = false;
    if (st.state.loadProgress > 1) over = true;
    last = st.state.loadProgress;
  }
  check("loading runs forward only", mono && !over, `progress ended at ${st.state.loadProgress}`);
  check("loading takes about its real time", t >= LOAD_S - 0.5 && t <= LOAD_S + 0.5, `${t} s, expected ${LOAD_S}`);
  check("the cot ends locked in the mount", st.state.site === "mount" && st.state.locked === true && st.state.brake === true);
  check("already in the mount refuses to load again", st.canLoad().why === "The cot is already in the ambulance.", st.canLoad().why);
}
{
  const st = loadable();
  st.startLoad();
  st.update(2);
  const mid = st.state.loadProgress;
  check("a second start does not restart the roll", st.startLoad() === false && st.state.loadProgress === mid, `progress ${mid}`);
}

// In the mount, nothing that would drop or unlatch the cot is allowed.
{
  const st = loadable();
  st.startLoad();
  run(st, LOAD_S + 1);
  const before = copy(st);
  const refused = [st.raise(), st.lower(), st.rail("L", "down"), st.setBrake(false)];
  check("the mounted cot refuses to move, drop a rail or release the brake",
    refused.every((r) => r === false) && copy(st) === before, refused.join(","));
  check("unloading returns it to the ground", st.startUnload() === true);
  run(st, LOAD_S + 1);
  check("off the mount it is unlocked", st.state.site === "ground" && st.state.locked === false && st.state.loadProgress === 0);
}

// A cot that starts in the mount, the way a truck in quarters carries it.
{
  const st = createStretcher({ site: "mount" });
  check("starting in the mount it is locked, empty and at the floor height",
    st.state.site === "mount" && st.state.locked === true && st.state.loadProgress === 1
    && st.state.heightIndex === LOAD_HEIGHT_INDEX && st.state.patient === null);
  check("and it will not move while it is in there", st.raise() === false && st.lower() === false);
  check("but it rolls back out", st.startUnload() === true);
  run(st, LOAD_S + 1);
  check("and is then on the ground, unlocked", st.state.site === "ground" && st.state.locked === false);
  const ground = createStretcher();
  check("a cot that starts on the ground is not in the mount",
    ground.state.site === "ground" && ground.state.locked === false && ground.state.loadProgress === 0);
}

// The backrest needs somebody in it, and stops where a real one stops.
{
  const st = createStretcher();
  check("no backrest without a patient", st.backrest(40) === false && st.state.backrestDeg === 0);
  st.loadPatient({ id: "p1" });
  st.backrest(200);
  check("the backrest stops at its limit", st.state.backrestDeg === 73, `${st.state.backrestDeg} degrees`);
}

// Nothing changes on a zero step, and the description is readable.
{
  const st = loadable();
  const before = copy(st);
  st.update(0);
  check("a zero step changes nothing", copy(st) === before);
  const d = st.describe();
  check("the description names the brake", /brake (on|off)|locked in the ambulance/.test(d), d);
  check("no em dash in anything the player reads",
    !d.includes("—") && !createStretcher().canLoad().why.includes("—"));
}

console.log(`${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
