// verifyCallCrewSeat.mjs: the start menu's who-drives choice and the 3D call's start seat plan.
// Node only, no Babylon. Run: node src/scripts/verifyCallCrewSeat.mjs
import { readFileSync } from "node:fs";
import { CREW_SEAT_KEY, normalizeCrewSeat, savedCrewSeat, saveCrewSeat, startSeatPlan } from "../call/crewRole.js";

let pass = 0, fail = 0;
const check = (n, ok, info = "") => { ok ? pass++ : fail++; console.log(`${ok ? "PASS" : "FAIL"} ${n}${ok ? "" : "  " + info}`); };

// ---- saved choice -------------------------------------------------------------------------------
const store = new Map();
const storage = { getItem: (k) => store.get(k) ?? null, setItem: (k, v) => store.set(k, String(v)) };
check("with nothing saved the player drives", savedCrewSeat(storage) === "driver");
check("saving the attendant seat stores it", saveCrewSeat("attendant", storage) === "attendant" && store.get(CREW_SEAT_KEY) === "attendant");
check("the saved attendant seat is read back", savedCrewSeat(storage) === "attendant");
check("an old back value means the patient compartment", normalizeCrewSeat("back") === "attendant");
check("unknown values fall back to the driver", normalizeCrewSeat("anything") === "driver" && normalizeCrewSeat(null) === "driver");
check("storage that throws still gives the driver", savedCrewSeat({ getItem() { throw new Error("blocked"); } }) === "driver");

// ---- start seats --------------------------------------------------------------------------------
const normal = startSeatPlan({ preference: "driver", interior: true });
check("default: player drives, partner rides passenger, view cab",
  normal.playerSeat === "driver" && normal.partnerSeat === "passenger" && normal.partnerDrives === false && normal.startView === "cab");
const back = startSeatPlan({ preference: "attendant", interior: true });
check("attendant choice: player in the back, partner drives",
  back.playerSeat === "attendant" && back.partnerSeat === "driver" && back.partnerDrives === true && back.startView === "back");
check("the back value works as the saved seat too", startSeatPlan({ preference: "back", interior: true }).partnerDrives === true);
check("without a patient compartment the player still drives", startSeatPlan({ preference: "attendant", interior: false }).playerSeat === "driver");
for (const [name, opts] of [["patrol", { patrol: true }], ["on-scene test", { onScene: true }], ["bystander", { bystander: true }], ["co-op", { coop: true }]]) {
  const p = startSeatPlan({ preference: "attendant", interior: true, ...opts });
  check(`${name} keeps the player in the driver seat`, p.playerSeat === "driver" && p.partnerDrives === false, JSON.stringify(p));
}

// ---- wiring -------------------------------------------------------------------------------------
{
  const pick = readFileSync(new URL("../sim3d/menu/PartnerPick.jsx", import.meta.url), "utf8");
  const mode = readFileSync(new URL("../sim3d/Sim3dMode.jsx", import.meta.url), "utf8");
  const call = readFileSync(new URL("../sim3d/game/call3d.js", import.meta.url), "utf8");
  check("the crew picker offers who drives and who rides in back",
    /Who drives on a 3D call/.test(pick) && /You drive/.test(pick) && /You ride in the patient compartment/.test(pick));
  check("the picker saves the seat and lays out at phone width", /saveCrewSeat\(s\.id\)/.test(pick) && /sm:grid-cols-2/.test(pick));
  check("the app passes the saved seat into the call", /crewRole: savedCrewSeat\(\)/.test(mode));
  check("the call builds its start seats from the saved choice", /startSeatPlan\(\{ preference: qs\.get\("crewRole"\) \?\? qs\.get\("seat"\)/.test(call) && /const START_BACK = seatPlan\.partnerDrives/.test(call));
  check("the back view starts selected for the attendant seat", /START_BACK \|\| \(qs\.get\("cam"\) === "back"/.test(call));
  check("the partner sits at the wheel when the player rides in back", /partnerAtWheel \? -0\.46 : 0\.46/.test(call));
  check("the partner drives to the scene with the existing driver", /function startPartnerToScene\(\)/.test(call) && /partnerDriver = createPartnerDriver\(poly\);\s*\n\s*partnerDest = "scene";/.test(call));
  check("the partner's scene route reuses the curb and auto-driver rules", /function sceneRoutePoly\(\)/.test(call) && /curbStop\(MAP, MAP\.callAddress\)/.test(call) && /endAtCurb\(poly, stop\)/.test(call) && !/createAutoDriver/.test(call.slice(call.indexOf("function startPartnerToScene"), call.indexOf("function startPartnerToScene") + 600)));
  check("the player's keys do not drive from the patient compartment", /START_BACK && view === "back"/.test(call) && /Take the wheel from your partner/.test(call));
  check("the partner drives to the hospital on the existing route", /partnerDest = "hospital"/.test(call) && /routeToHospital\(\)/.test(call));
}

console.log(`\n${pass} passed, ${fail} failed.`);
process.exit(fail ? 1 : 0);
