// verifyWallSounds.mjs: muffled sounds from the next room through walls (W343).
// Pure wall and door rules over the existing walk-up plan, the synthesized sounds, the room tone
// wiring and the small call3d patch that passes the listener's place and floor.
//   node src/scripts/verifyWallSounds.mjs
import { readFileSync, existsSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";
import { walkUpPlan } from "../sim3d/world/walkUpPlan.js";
import { wallSpot, wallSoundGap, pickWallSound, createWallSounds, WALL_SOUND_KINDS } from "../sim3d/audio/wallSounds.js";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..", "..");
const src = (rel) => readFileSync(join(ROOT, rel), "utf8");

let pass = 0, fail = 0;
const check = (name, ok, detail = "") => { ok ? pass++ : fail++; console.log(`${ok ? "PASS" : "FAIL"} ${name}${ok ? "" : "  " + detail}`); };

// The real walk-up plan: walls, doors and room rectangles, no Babylon.
const plan = walkUpPlan(5.2, 7, 3);
check("the walk-up plan loads", !!plan && plan.unitFloor === 1);
const u = plan.rects.unit;

// Near the party wall with the neighbor's flat: a television is what comes through.
{
  const p = plan.rects.nook;
  const spot = wallSpot(plan, { x: (p.x0 + p.x1) / 2, z: u.z1 - 0.18 }, plan.unitFloor);
  check("near the shared wall the sound is close and a television", spot.near > 0.7 && spot.kind === "television", JSON.stringify(spot));
}
// Near the bathroom wall: pipes.
{
  const b = plan.rects.bathroom;
  const spot = wallSpot(plan, { x: b.x1 - 0.15, z: (b.z0 + b.z1) / 2 }, plan.unitFloor);
  check("near the bathroom plumbing the sound is a pipe", spot.near > 0.7 && spot.kind === "pipe", JSON.stringify(spot));
}
// Near the locked neighbor's door on the landing: a neighbor's television or voice.
{
  const door = plan.doors.find((d) => d.id === "apt2b");
  const spot = wallSpot(plan, { x: door.fixed - 0.25, z: door.at }, door.floor);
  check("near a locked neighbor's door the sound is close", spot.near > 0.5 && WALL_SOUND_KINDS.includes(spot.kind), JSON.stringify(spot));
}
// In the middle of the living room: farther from every wall than a step from one.
{
  const spot = wallSpot(plan, { x: 4.2, z: -3.9 }, plan.unitFloor);
  const close = wallSpot(plan, { x: u.z1 - 0.18, z: -3.9 }, plan.unitFloor);
  check("a room's middle is farther from walls than a spot against one", spot.near < close.near, `${spot.near} vs ${close.near}`);
}
// Outside the plan or with no plan: silent.
check("no plan or no listener means no wall sound", wallSpot(null, { x: 0, z: 0 }).near === 0 && wallSpot(plan, null).near === 0);

// Scheduling: rare, and farther walls mean longer waits; never constant.
const nearGap = wallSoundGap(1, () => 0.5), farGap = wallSoundGap(0.25, () => 0.5);
check("the gap is longer a step away from the wall", farGap > nearGap * 2, `${nearGap} vs ${farGap}`);
check("the gap is at least several seconds near a wall", nearGap >= 14, `${nearGap}`);
check("every place can pick only a real wall sound", ["pipe", "television", "neighbor"].every((p) => WALL_SOUND_KINDS.includes(pickWallSound(p, () => 0.1)) && WALL_SOUND_KINDS.includes(pickWallSound(p, () => 0.9))));
check("the kitchen and bath favour pipes", pickWallSound("pipe", () => 0) === "pipe");
check("the party wall favours the television", pickWallSound("television", () => 0) === "television");

// A small Web Audio stub: enough to build and run the synthesized sounds.
function stubCtx() {
  const param = () => ({ value: 0, setValueAtTime() {}, linearRampToValueAtTime() {}, exponentialRampToValueAtTime() {}, setTargetAtTime() {}, cancelScheduledValues() {} });
  const node = (extra = {}) => ({ connect() {}, disconnect() {}, start() {}, stop() {}, ...extra });
  return {
    sampleRate: 100, currentTime: 0, destination: node(),
    createGain: () => node({ gain: param() }),
    createBiquadFilter: () => node({ frequency: param(), Q: param(), type: "" }),
    createOscillator: () => node({ frequency: param(), type: "" }),
    createBufferSource: () => node({ buffer: null, loop: false }),
    createStereoPanner: () => node({ pan: param() }),
    createBuffer: (ch, len) => ({ getChannelData: () => new Float32Array(len) }),
  };
}
{
  const ctx = stubCtx();
  let seed = 0.31;
  const rnd = () => { seed = (seed * 9301 + 49297) % 1; return seed; };
  const wall = createWallSounds(ctx, ctx.destination, { noise: {}, rnd });
  let played = 0;
  for (const kind of WALL_SOUND_KINDS) check(`the ${kind} sound synthesizes without a recording`, wall.play(kind) > 0.5);
  // A listener away from walls hears nothing; near a wall, sound comes at intervals.
  check("no sound far from a wall", wall.update(0.1, { near: 0, kind: "neighbor" }, 1) === null);
  let firstAt = null;
  for (let i = 0; i < 600; i++) {
    ctx.currentTime += 0.1;
    const k = wall.update(0.1, { near: 1, kind: "neighbor" }, 1);
    if (k) { played++; firstAt ??= ctx.currentTime; }
  }
  check("near a wall, sounds come now and then, not every step", played >= 1 && played <= 5, `${played} plays in 60 s, first at ${firstAt}`);
  wall.dispose();
}

// The room tone owns the wall sounds and passes the listener's place from the walk-up plan.
{
  const tone = src("src/sim3d/audio/roomTone.js");
  check("the room tone creates the wall sounds", /createWallSounds/.test(tone) && /wallSpot/.test(tone));
  check("the room tone update takes the listener's local point, plan and floor", /local = null, plan = null, floor = 0/.test(tone));
  check("the room tone passes the wall spot and its own volume to the wall sounds", /walls\.update\(dt, spot, paused \? 0 : vol \* inside\)/.test(tone));
  const patch = join(ROOT, "handoff-map-sound/call3d-wall.patch");
  const flow = join(ROOT, ".github/workflows/apply-map-sound-wiring.yml");
  check("the call3d patch and its workflow are shipped", existsSync(patch) && existsSync(flow));
  if (existsSync(patch)) {
    const p = readFileSync(patch, "utf8");
    check("the patch passes the local point, the plan and the active foot's floor", /local: l, plan: walkUp\?\.plan, floor/.test(p) && /switchFloorOfY\(foot\.position\.y - foot\.eyeM\)/.test(p));
  }
  if (existsSync(flow)) {
    const f = readFileSync(flow, "utf8");
    check("the workflow applies the patch on this branch and commits it", /fix\/map-and-sound-details/.test(f) && /handoff-map-sound\/call3d-wall\.patch/.test(f) && /git apply/.test(f) && /git push/.test(f));
  }
  check("the new audio module never imports the protected engine", (() => {
    const t = src("src/sim3d/audio/wallSounds.js").replace(/\/\/.*$/gm, "").replace(/\/\*[\s\S]*?\*\//g, "");
    return !/physiology|physio\/|ecg\.js|twelveLead|data\/drugs|data\/procedures/.test(t);
  })());
}

console.log(`${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
