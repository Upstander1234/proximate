// verifyVehicleReadiness.mjs: the before-shift walk-around of the ambulance (vehicle/readiness.js).
// Pure: no engine, no protected imports, runs in a moment.
// Run: node src/scripts/verifyVehicleReadiness.mjs
import {
  FUEL_MIN_FRAC, OXYGEN_MIN_FRAC, TIRE_LIMIT, REQUIRED_SUPPLIES, WHEELS,
  freshCondition, shiftTruck, normalizeCondition, checkReadiness, readinessLine, fillTank, needsFuel, vehicleStart, fixItem,
} from "../sim3d/vehicle/readiness.js";

let pass = 0, fail = 0;
function ok(name, cond, detail = "") {
  if (cond) pass++;
  else { fail++; console.log(`FAIL ${name}${detail ? ": " + detail : ""}`); }
}
const noEmDash = (s) => !String(s).includes("\u2014");
const item = (r, id) => r.items.find((i) => i.id === id);

// A sound truck fresh from the shop passes every check.
{
  const c = freshCondition();
  const r = checkReadiness(c);
  ok("fresh truck passes", r.ok && r.failed.length === 0, r.failed.join(","));
  ok("checklist items, in walk-around order", r.items.map((i) => i.id).join(",") === "lights,siren,brakes,tires,fuel,oxygen,suction,stretcherLock,cabinetSeals,radio,supplies");
  ok("brakes, suction, stretcher lock, cabinet seals and radio are on the checklist", ["brakes", "suction", "stretcherLock", "cabinetSeals", "radio"].every((id) => item(r, id)?.ok));
  ok("fresh pass line, no em dash", r.ok && noEmDash(readinessLine(r)) && /passes/i.test(readinessLine(r)));
  ok("full tank needs no fuel", !needsFuel(c));
}

// The station's truck starts a shift low on fuel and fails only that.
{
  const c = shiftTruck();
  ok("shift truck is low on fuel", c.fuelFrac < FUEL_MIN_FRAC && c.fuelFrac > 0, `${c.fuelFrac}`);
  const r = checkReadiness(c);
  ok("station truck fails only fuel", !r.ok && r.failed.join(",") === "fuel", r.failed.join(","));
  ok("fuel note says low", /low/i.test(item(r, "fuel").note) && item(r, "fuel").note.includes("20%"), item(r, "fuel").note);
  const line = readinessLine(r);
  ok("fail line names fuel and no em dash", /fuel/i.test(line) && noEmDash(line) && line.startsWith("Truck check:"), line);
  ok("everything else passes", WHEELS.every((w) => c.tires[w] === 0) && r.items.filter((i) => !i.ok).length === 1);
}

// Filling the tank makes it ready; nothing else changes.
{
  const filled = fillTank(shiftTruck());
  const r = checkReadiness(filled);
  ok("filled tank passes", r.ok && filled.fuelFrac === 1, r.failed.join(","));
  ok("filling leaves tires alone", filled.tires.FL === 0 && filled.lights && filled.siren && filled.oxygenFrac === 1);
  ok("fillTank does not mutate its input", (() => { const c = shiftTruck(); fillTank(c); return c.fuelFrac === 0.2; })());
  ok("half a tank passes", checkReadiness({ ...filled, fuelFrac: FUEL_MIN_FRAC }).ok);
  ok("just under a quarter fails", !checkReadiness({ ...filled, fuelFrac: FUEL_MIN_FRAC - 0.01 }).ok);
  ok("a partly filled tank still needs fuel", needsFuel({ ...filled, fuelFrac: 0.6 }));
}

// Each fault on its own fails its own check.
{
  const base = freshCondition();
  const fault = (patch) => checkReadiness({ ...base, ...patch });
  for (const w of WHEELS) {
    const r = fault({ tires: { ...base.tires, [w]: TIRE_LIMIT } });
    ok(`worn tire ${w} fails tires`, !r.ok && r.failed.join(",") === "tires" && /tire/i.test(item(r, "tires").note), item(r, "tires").note);
    ok(`worn tire ${w} names the corner`, /(left|right) (front|rear) tire/.test(item(r, "tires").note), item(r, "tires").note);
  }
  ok("sound tire at the limit passes", checkReadiness({ ...base, tires: { ...base.tires, FR: TIRE_LIMIT - 0.01 } }).ok);
  ok("lights out fails lights", fault({ lights: false }).failed.join(",") === "lights");
  for (const id of ["brakes", "suction", "stretcherLock", "cabinetSeals", "radio"]) {
    ok(`${id} out fails ${id}`, fault({ [id]: false }).failed.join(",") === id, fault({ [id]: false }).failed.join(","));
    ok(`fixItem repairs ${id}`, checkReadiness(fixItem({ ...base, [id]: false }, id)).ok);
  }
  ok("siren silent fails siren", fault({ siren: false }).failed.join(",") === "siren");
  ok("low oxygen fails oxygen", (() => { const r = fault({ oxygenFrac: OXYGEN_MIN_FRAC - 0.05 }); return r.failed.join(",") === "oxygen" && /oxygen/i.test(readinessLine(r)); })());
  ok("oxygen at the limit passes", checkReadiness({ ...base, oxygenFrac: OXYGEN_MIN_FRAC }).ok);
  for (const id of REQUIRED_SUPPLIES) {
    const r = fault({ supplies: { ...base.supplies, [id]: 0 } });
    ok(`missing ${id} fails supplies`, r.failed.join(",") === "supplies", r.failed.join(","));
  }
  const many = fault({ lights: false, oxygenFrac: 0, supplies: { ...base.supplies, tq: 0 } });
  ok("several faults are all reported", many.failed.join(",") === "lights,oxygen,supplies", many.failed.join(","));
  const line = readinessLine(many);
  ok("multi-fault line lists each and no em dash", noEmDash(line) && /lights/i.test(line) && /oxygen/i.test(line) && /tourniquet/i.test(line), line);
  ok("no doubled punctuation in the line", !/\.\.|;;/.test(line) && line.endsWith(".") && line.split(";").length === 3, line);
}

// Stored or half-filled conditions are made whole.
{
  ok("no stored condition gives the station truck", (() => { const c = normalizeCondition(null); return c.fuelFrac === 0.2 && c.tires.FL === 0 && c.lights === true; })());
  ok("undefined and junk give the station truck", normalizeCondition(undefined).fuelFrac === 0.2 && normalizeCondition("junk").fuelFrac === 0.2 && normalizeCondition(42).fuelFrac === 0.2);
  const c = normalizeCondition({ fuelFrac: 7, tires: { FL: 2, FR: -1 }, lights: 0, siren: null, oxygenFrac: "x", supplies: { tq: 0.5, pack: 3 } });
  ok("numbers are clamped, junk takes the station truck's value", c.fuelFrac === 1 && c.tires.FL === 1 && c.tires.FR === 0 && c.tires.RL === 0 && c.oxygenFrac === 1, JSON.stringify(c));
  ok("flags are strict", c.lights === true && c.siren === true);
  ok("supplies are whole counts", c.supplies.tq === 0 && c.supplies.pack === 3 && c.supplies.naloxone_in === 1);
  ok("junk-free result fails only its real faults", checkReadiness(c).failed.join(",") === "tires,supplies", checkReadiness(c).failed.join(","));
  ok("normalize is idempotent", JSON.stringify(normalizeCondition(c)) === JSON.stringify(c));
}

// What the call reads back.
{
  const c = normalizeCondition({ fuelFrac: 0.4, tires: { FR: 0.7 } });
  const v = vehicleStart(c);
  ok("vehicleStart carries fuel and tires", v.fuelFrac === 0.4 && v.tires.FR === 0.7 && v.tires.FL === 0 && Object.keys(v.tires).length === 4);
  ok("vehicleStart returns a copy", (() => { v.tires.FR = 0; return c.tires.FR === 0.7; })());
  ok("vehicleStart of null is the station truck", vehicleStart(null).fuelFrac === 0.2 && vehicleStart(null).tires.FL === 0);
}

console.log(`verifyVehicleReadiness: ${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
