// verifyRigHandover.mjs: the off-going crew's handover (sim3d/shift/rigHandover.js), read from
// the real truck condition and supply counts, plus the station and call wiring.
//   node src/scripts/verifyRigHandover.mjs
import { readFileSync } from "node:fs";
import { rigHandover, handoverLine } from "../sim3d/shift/rigHandover.js";
import { freshCondition, fillTank, checkReadiness } from "../sim3d/vehicle/readiness.js";

let pass = 0, fail = 0;
const check = (n, ok, info = "") => { ok ? pass++ : fail++; console.log(`${ok ? "PASS" : "FAIL"} ${n}${info ? "  " + info : ""}`); };
const noDash = (s) => !/[\u2013\u2014]/.test(s);

// The station truck at shift start: low fuel is the real default fault.
const station = rigHandover();
check("the station truck reports its real low fuel", station.items.length === 1 && station.items[0].id === "fuel" && /20% of a tank/.test(station.items[0].text), station.line);
check("the handover is one spoken line and has no em dash", station.line.startsWith("Off-going crew:") && noDash(station.line) && !station.allClear);
check("filling the tank clears the fault", (() => { const full = rigHandover({ vehicle: fillTank(stationVehicle()) }); return full.allClear && full.items.length === 0 && /nothing is broken/.test(full.line); })());

function stationVehicle() { return { ...freshCondition(), fuelFrac: 0.2 }; }

// Every real condition field shows up as plain text.
const broken = rigHandover({ vehicle: {
  ...freshCondition(), fuelFrac: 0.1, tires: { FL: 0.8, FR: 0, RL: 0, RR: 0.6 }, lights: false, siren: false,
  oxygenFrac: 0.15, supplies: { naloxone_in: 0, pack: 1, tq: 0 },
} });
const by = (id) => broken.items.find((i) => i.id === id)?.text ?? "";
check("low fuel reads plainly", /The fuel is low, 10% of a tank\./.test(by("fuel")), by("fuel"));
check("worn tires name the real wheels", /left front tire and right rear tire are worn or hurt/.test(by("tires")), by("tires"));
check("dead lamps and silent siren are named", /lamps do not answer/.test(by("lights")) && /siren is silent/.test(by("siren")));
check("low oxygen reads plainly", /oxygen bottle is low, 15% full/.test(by("oxygen")), by("oxygen"));
check("short truck supplies name the real items", /Missing from the truck: naloxone, tourniquet\./.test(by("supplies")), by("supplies"));
check("the multi-fault line joins every item and has no em dash", broken.items.length === 6 && noDash(broken.line) && broken.line.startsWith("Off-going crew:"));
check("the readiness rules agree with the handover faults", checkReadiness({ ...freshCondition(), fuelFrac: 0.1, tires: { FL: 0.8, FR: 0, RL: 0, RR: 0.6 }, oxygenFrac: 0.15, lights: false, siren: false, supplies: { naloxone_in: 0, pack: 1, tq: 0 } }).failed.length === 6);

// Stock: read from the same counts as the readiness board; restocking or topping up clears it.
const items = [
  { id: "pack", name: "Trauma dressings", carried: true, bags: 0, truck: 0 },
  { id: "naloxone_in", name: "Naloxone", carried: true, bags: 0, truck: 1 },
  { id: "opa", name: "OPA", carried: true, bags: 2, truck: 0 },
  { id: "npa", name: "NPA", carried: false, bags: 0, truck: 0 },
];
const short = rigHandover({ vehicle: fillTank(stationVehicle()), items });
check("empty bags and truck are missing", short.items.some((i) => i.id === "stock:pack" && /No trauma dressings left in the bags or on the truck\./.test(i.text)), short.line);
check("empty bags with a spare are low", short.items.some((i) => i.id === "stock:naloxone_in" && /No naloxone left in the bags; 1 on the truck\./.test(i.text)), short.line);
check("stocked or uncarried items are not listed", !short.items.some((i) => i.id === "stock:opa" || i.id === "stock:npa"));
const restocked = items.map((i) => (i.id === "pack" ? { ...i, bags: 3, truck: 2 } : i.id === "naloxone_in" ? { ...i, bags: 2 } : i));
const afterRestock = rigHandover({ vehicle: fillTank(stationVehicle()), items: restocked });
check("a restock or top-up clears the item", afterRestock.allClear && !afterRestock.items.some((i) => i.id.startsWith("stock:")), afterRestock.line);
check("the all-clear handover says the rig is ready", /stocked and nothing is broken/.test(afterRestock.line));
check("handoverLine has no em dash on either case", noDash(handoverLine(short.items)) && noDash(handoverLine([])));

// Wiring: station ring line and the shift start feed use the same live handover.
{
  const station = readFileSync(new URL("../sim3d/shift/stationSignOn.js", import.meta.url), "utf8");
  const call = readFileSync(new URL("../sim3d/game/call3d.js", import.meta.url), "utf8");
  check("station sign-on computes the handover from real setup state", /rigHandover\(\{ vehicle: setup\.get\(\)\.vehicle, items: stationReadiness\(setup\.get\(\)\)\.items \}\)/.test(station));
  check("the rig ring offers the handover line", /id: "signon_handover"/.test(station) && /Ask the off-going crew about the rig/.test(station) && /rigNode\(\), handoverNode\(\), checkNode\(\), fuelNode\(\)/.test(station));
  check("the shift start feed says the handover", /if \(signOn\) say\(signOn\.handover\(\)\);/.test(call));
  check("the station exposes the live handover method", /handover,\s*\n\s*\/\*\* What the ring says/.test(station));
}

console.log(`verifyRigHandover: ${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
