// verifyGearSounds.mjs: each gear sound is its own synthesized part set and is played
// where the gear is used. Pure checks; no browser, no downloads and no physiology.
import { readFileSync } from "node:fs";
import { HAND_SOUNDS, playHand } from "../sim3d/audio/handSounds.js";

let pass = 0, fail = 0;
const check = (name, ok, extra = "") => { if (ok) pass++; else { fail++; console.log(`FAIL ${name} ${extra}`); } };

const GEAR = ["cotWheel", "cotLatch", "zipper", "tear", "printer", "compartment"];
for (const name of GEAR) {
  const parts = HAND_SOUNDS[name];
  check(`${name} is a defined sound with timed parts`, Array.isArray(parts) && parts.length > 0 && parts.every((p) => (p[0] === "n" || p[0] === "t") && p[1] >= 0 && p[2] > 0 && p[3] > 0 && p[4] > 0));
  check(`${name} plays without throwing under Node`, (() => { try { playHand(name); return true; } catch { return false; } })());
}
const sigs = GEAR.map((n) => JSON.stringify(HAND_SOUNDS[n]));
check("every gear sound is distinct from the others", new Set(sigs).size === GEAR.length);
check("gear sounds are distinct from the hand sounds", GEAR.every((n) => !["wipe", "crunch", "click", "strap"].some((h) => JSON.stringify(HAND_SOUNDS[h]) === JSON.stringify(HAND_SOUNDS[n]))));

// Wiring: each gear is heard where it is used.
{
  const sounds = readFileSync(new URL("../sim3d/audio/handSounds.js", import.meta.url), "utf8");
  const view = readFileSync(new URL("../sim3d/equipment/stretcherView.js", import.meta.url), "utf8");
  const bag = readFileSync(new URL("../sim3d/equipment/bagPanel.js", import.meta.url), "utf8");
  const doors = readFileSync(new URL("../sim3d/vehicle/doors.js", import.meta.url), "utf8");
  const ecg = readFileSync(new URL("../sim3d/interact/twelveLeadCall.js", import.meta.url), "utf8");
  const call = readFileSync(new URL("../sim3d/game/call3d.js", import.meta.url), "utf8");
  check("cot wheels roll and latches click from the cot state", view.includes('playHand("cotWheel"') && view.includes('playHand("cotLatch"') && view.includes("prevProgress") && view.includes("moved"));
  check("opening and closing a bag plays the zipper", bag.includes('playHand("zipper"') && (bag.match(/playHand\("zipper"/g) ?? []).length >= 2);
  check("torn packets play the tear", call.includes('playHand("tear")') && call.includes('kind === "pouch"') && call.includes('kind === "wrapper"'));
  check("the monitor printer plays when the 12-lead prints", ecg.includes('playHand("printer")') && ecg.includes("monitor prints a 12-lead"));
  check("compartment doors play when they are opened or shut", doors.includes('playHand("compartment"') && doors.includes("doors[id].target"));
  check("new gear sounds are synthesized in handSounds, with no downloads", sounds.includes("GAP_S") && !sounds.includes("fetch(") && !sounds.includes("new Audio("));
  check("gear sound modules do not touch physiology", !sounds.includes("physio/") && !view.includes("physio/") && !bag.includes("physio/") && !doors.includes("physio/") && !ecg.includes("physio/"));
}

console.log(`verifyGearSounds: ${pass}/${pass + fail} passed`);
process.exit(fail ? 1 : 0);
