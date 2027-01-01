// verifyLooseKit.mjs: loose kit slides and lifts; strapped kit stays put (W279).
// node src/scripts/verifyLooseKit.mjs
import { createLooseKit, LOOSE_ITEMS, looseHitText, ZONES, SLIDE_G, LIFT_G } from "../sim3d/call/looseKit.js";
import { callMoments } from "../sim3d/call/review.js";
import { GRAVITY } from "../world/units.js";
import { readFileSync } from "node:fs";

let pass = 0, fail = 0;
const check = (n, ok, info = "") => { ok ? pass++ : fail++; console.log(`${ok ? "PASS" : "FAIL"} ${n}${ok ? "" : "  " + info}`); };
const home = (id) => LOOSE_ITEMS.find((i) => i.id === id).home;
const dist = (p, q) => Math.hypot(p.x - q.x, p.z - q.z);

// ---- the main props are there and match existing spots -----------------------------------------
check("five main items cover the box and the cab", LOOSE_ITEMS.map((i) => i.id).join(",") === "trauma,airway,drug,monitor,bottle"
  && LOOSE_ITEMS.filter((i) => i.zone === "box").length === 4 && LOOSE_ITEMS.filter((i) => i.zone === "cab").length === 1);
check("the light item is the cab bottle", LOOSE_ITEMS.filter((i) => i.light).map((i) => i.id).join() === "bottle");
check("kit stow spots match the model frame", home("trauma").x === -0.70 && home("trauma").z === -0.15 && home("airway").y === 1.20 && home("monitor").x === -0.72 && home("monitor").z === 0.32);
check("the cab bottle sits inside the cab zone", home("bottle").z >= ZONES.cab.zMin && home("bottle").z <= ZONES.cab.zMax && home("bottle").x >= ZONES.cab.xMin && home("bottle").x <= ZONES.cab.xMax);
check("the slide and lift thresholds are real fractions of gravity", SLIDE_G > 0 && SLIDE_G < LIFT_G && LIFT_G < 1);

function run(kit, seconds, accel, extra = {}) {
  const out = { hits: [], lifted: [], landed: [] };
  for (let t = 0; t < seconds - 1e-9; t += 1 / 60) {
    const r = kit.step(1 / 60, { ...accel, ...extra });
    out.hits.push(...r.hits); out.lifted.push(...r.lifted); out.landed.push(...r.landed);
  }
  return out;
}

// ---- gentle driving does not move anything -----------------------------------------------------
{
  const kit = createLooseKit();
  run(kit, 2, { ax: 0.1 * GRAVITY, az: -0.2 * GRAVITY });
  check("gentle driving leaves every item where it is", dist(kit.position("trauma"), home("trauma")) < 0.01 && dist(kit.position("bottle"), home("bottle")) < 0.01 && !kit.isMoved("trauma"));
}

// ---- hard braking and sharp turns move loose items ---------------------------------------------
{
  const kit = createLooseKit();
  run(kit, 1, { ax: 0, az: -0.7 * GRAVITY });
  check("hard braking slides the loose trauma bag", dist(kit.position("trauma"), home("trauma")) > 0.1 && kit.isMoved("trauma"), JSON.stringify(kit.position("trauma")));
  check("the bag stays inside the patient box bounds", kit.position("trauma").z <= ZONES.box.zMax + 1e-9 && kit.position("trauma").x >= ZONES.box.xMin - 1e-9);
}
{
  const kit = createLooseKit();
  run(kit, 1, { ax: 0.7 * GRAVITY, az: 0 });
  check("a sharp turn slides loose items sideways", dist(kit.position("drug"), home("drug")) > 0.1 && dist(kit.position("monitor"), home("monitor")) > 0.1);
}

// ---- strapped items stay put -------------------------------------------------------------------
{
  const kit = createLooseKit();
  check("strapping an item works and toggles back", kit.setStrapped("trauma", true) && kit.isStrapped("trauma") && !kit.setStrapped("trauma", true));
  run(kit, 1, { ax: 0.8 * GRAVITY, az: -0.8 * GRAVITY });
  check("the strapped trauma bag does not move", dist(kit.position("trauma"), home("trauma")) === 0 && !kit.isMoved("trauma"));
  check("an unstrapped item still slides beside it", dist(kit.position("drug"), home("drug")) > 0.1);
  run(kit, 1, { ax: 0, az: 0 });
  kit.toggleStrap("trauma");
  run(kit, 1, { ax: 0.8 * GRAVITY, az: 0 });
  check("once unstrapped it slides again", dist(kit.position("trauma"), home("trauma")) > 0.1 && kit.isStrapped("trauma") === false);
}

// ---- a light item lifts and lands --------------------------------------------------------------
{
  const kit = createLooseKit();
  let lifted = [], landed = [], maxY = home("bottle").y;
  for (let i = 0; i < 6; i++) {
    const r = kit.step(1 / 60, { ax: 0.9 * GRAVITY, az: 0 });
    lifted.push(...r.lifted); landed.push(...r.landed);
    maxY = Math.max(maxY, kit.position("bottle").y);
  }
  check("hard cornering lifts the light bottle off the console", lifted.includes("bottle") && maxY > home("bottle").y, `max ${maxY}`);
  const rest = run(kit, 2, { ax: 0, az: 0 });
  check("the bottle lands back on the console", rest.landed.includes("bottle") && Math.abs(kit.position("bottle").y - home("bottle").y) < 1e-9);
}
{
  const kit = createLooseKit();
  const r = run(kit, 0.5, { ax: 0.75 * GRAVITY, az: 0 });
  check("a heavy bag does not lift even when it slides", dist(kit.position("trauma"), home("trauma")) > 0.05 && !r.lifted.includes("trauma") && Math.abs(kit.position("trauma").y - home("trauma").y) < 1e-9);
}

// ---- hits on the patient or the player are reported --------------------------------------------
{
  const kit = createLooseKit();
  const r = run(kit, 0.5, { ax: 0.8 * GRAVITY, az: 0 }, { obstacles: [{ id: "patient", x: home("trauma").x, z: home("trauma").z, r: 0.3 }] });
  const hit = r.hits.find((h) => h.item === "trauma" && h.who === "patient");
  check("a sliding item on top of the patient reports a patient hit", !!hit && looseHitText(hit) === "The loose trauma bag slid into the patient.", JSON.stringify(r.hits));
  const kit2 = createLooseKit();
  const r2 = run(kit2, 0.5, { ax: 0.8 * GRAVITY, az: 0 }, { obstacles: [{ id: "player", x: home("trauma").x, z: home("trauma").z, r: 0.3 }] });
  const hit2 = r2.hits.find((h) => h.item === "trauma" && h.who === "player");
  check("a hit on the player says you", !!hit2 && looseHitText(hit2) === "The loose trauma bag slid into you.", JSON.stringify(r2.hits));
  const review = callMoments([{ t: 30, kind: "looseHit", item: "trauma", who: "patient", text: looseHitText(hit) }], { pr: { subj: "he", obj: "him", poss: "his" } }).map((m) => m.text);
  check("the review repeats the hit line", review.some((x) => /loose trauma bag slid into the patient/.test(x)), review.join(" | "));
}
{
  const kit = createLooseKit();
  kit.setPresent("trauma", false);
  const r = run(kit, 0.5, { ax: 0.8 * GRAVITY, az: 0 });
  check("an item that is not in the truck does not move or hit", dist(kit.position("trauma"), home("trauma")) === 0 && !r.hits.some((h) => h.item === "trauma"));
  kit.setPresent("trauma", true);
  check("when it is put back, it starts at its stow spot again", dist(kit.position("trauma"), home("trauma")) === 0 && !kit.isMoved("trauma"));
}

// ---- wiring: existing props, physics loop, strap entries and protected files -------------------
{
  const src = (p) => readFileSync(new URL(p, import.meta.url), "utf8");
  const mod = src("../sim3d/call/looseKit.js");
  check("the kit module imports only the shared gravity constant, no physiology", !/physio|physiology|ecg|data\/drugs|data\/procedures/i.test(mod.replace(/\/\/.*$/gm, "")) && /world\/units\.js/.test(mod));
  const call = src("../sim3d/game/call3d.js");
  check("call3d uses the existing water bottle prop and existing kit/monitor roots", /OUTDOOR_PROPS\.waterBottle/.test(call) && /looseRoots = loose \? new Map/.test(call) && /\[k, b\.root\]/.test(call) && /monitor\.root/.test(call));
  check("call3d steps loose kit inside the fixed physics step", /veh\.step\(1 \/ 60\); pe\._step\(1 \/ 60\);\s*\n\s*stepLoose\(1 \/ 60\);/.test(call));
  check("call3d passes both the patient and the player as obstacles", /id: "patient"/.test(call) && /id: "player"/.test(call));
  check("call3d logs a hit to the feed and the call record", /looseHitText\(hit\)/.test(call) && /kind: "looseHit"/.test(call));
  check("the self ring offers strapping and unstrapping the main items", /loose_strap_/.test(call) && /Strap down/.test(call) && /Unstrap/.test(call) && /loose\.toggleStrap/.test(call));
  const review = src("../sim3d/call/review.js");
  check("review has a loose hit sentence", /case "looseHit"/.test(review));
}

console.log(`\n${pass} passed, ${fail} failed.`);
process.exit(fail ? 1 : 0);
