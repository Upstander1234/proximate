// verifyApparatusWiring.mjs: special apparatus wired into the dispatch core, the fireground
// controller, radio traffic, the shift session and the workstation UI. Runs over a small test map
// with every apparatus kind on one station. No protected engine module is imported.
// node src/scripts/verifyApparatusWiring.mjs
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";
import { createDispatch } from "../dispatch/core/index.js";
import { attachFireground } from "../dispatch/fireground/index.js";
import { createDispatchSession } from "../dispatch/session.js";
import { GPM_TO_LPS } from "../dispatch/fireground/apparatus.js";
import { itemsFor, defaultPumpReading } from "../dispatch/fireground/inspections.js";

let pass = 0, fail = 0;
const check = (n, ok, info = "") => { ok ? pass++ : fail++; console.log(`${ok ? "PASS" : "FAIL"} ${n}${info ? "  " + info : ""}`); };
const near = (a, b, eps = 0.05) => Math.abs(a - b) <= eps;
const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..", "..");
const first = 150 * GPM_TO_LPS;

const W = 9, HALF = W / 2;
const TEST_MAP = {
  id: "apparatus-test", bounds: { width: 400, height: 400 },
  nodes: [{ id: "w", x: 0, y: 0 }, { id: "e", x: 300, y: 0 }],
  edges: [
    { id: "w>e", from: "w", to: "e", type: "local", name: "Test Street", speedMph: 25 },
    { id: "e>w", from: "e", to: "w", type: "local", name: "Test Street", speedMph: 25 },
  ],
  buildings: [
    { id: "fs9", type: "fireStation", name: "Fire Station 9", node: "w", pos: { x: 30, y: 14 }, vehicles: { engine: 1, truck: 1, rescue: 1, brush: 1, hazmat: 1, waterTender: 1, qrv: 1 } },
    { id: "near", type: "house", name: "10 Test Street", node: "e", pos: { x: 150, y: 22 } },
    { id: "far", type: "house", name: "20 Back Lane", node: "w", pos: { x: 150, y: 200 } },
  ],
};
const FIRE = { t0: -500, floor: 0, floors: 2, areaM2: 400, ventM: 40, loadMJm2: 420 };
const allOk = (kind, extra = {}) => ({ ...Object.fromEntries(itemsFor(kind).map((it) => [it.id, true])), ...extra });

function scene() {
  const d = createDispatch({ map: TEST_MAP });
  const fg = attachFireground(d, {});
  const id = d.create(null, { type: "fire", address: "near" }, 1);
  d.incident.post("fire.started", { id: "f1", at: "near", ...FIRE }, FIRE.t0);
  let t = 0;
  const step = (n = 1) => { for (let i = 0; i < n; i++) { t++; d.step(t); fg.step(t); } };
  const unitOf = (kind) => d.units().find((u) => u.kind === kind).id;
  const send = (kind, at = 50) => { const u = unitOf(kind); d.assign(id, u, 1); d.send(id, 1); d.status(u, "enroute", { at: "near", t: 2 }); d.status(u, "onscene", { t: at }); return u; };
  const air = () => d.radioLog(id).map((r) => `${r.from}>${r.kind}: ${r.text}`);
  return { d, fg, id, step, unitOf, send, air, get t() { return t; }, fire: () => d.incident.read("fire").byId.f1 };
}

// 1. Station inspections and pump tests change whether the apparatus is ready.
{
  const d = createDispatch({ map: TEST_MAP });
  const fg = attachFireground(d, {});
  const engine = d.units().find((u) => u.kind === "engine").id;
  const rescue = d.units().find((u) => u.kind === "rescue").id;
  check("an apparatus starts available and not inspected yet", d.unit(engine).status === "available" && fg.apparatus(engine).readiness.state === "not inspected");
  check("the apparatus view names the role, seats, capacity and jobs", fg.apparatus(engine).role === "Engine" && fg.apparatus(engine).seats === 4 && fg.apparatus(engine).jobs.includes("fire attack") && fg.apparatus(rescue).role === "Rescue");
  check("a non-fire unit has no apparatus view", fg.apparatus(d.units().find((u) => u.kind === "qrv").id) === null);
  const failed = fg.inspect(rescue, allOk("rescue", { extrication: false }), 1);
  check("a failed station inspection takes the unit out of service", failed.ok && !failed.ready && failed.state === "out of service" && d.unit(rescue).status === "unavailable");
  check("the failed inspection is named on the radio", d.radioLog().some((r) => r.from === rescue && /Inspection failed/.test(r.text) && /Out of service/.test(r.text)));
  const passed = fg.inspect(rescue, allOk("rescue"), 2);
  check("a later passed inspection puts it back in service", passed.ok && passed.ready && passed.state === "ready" && d.unit(rescue).status === "available");
  const badPump = fg.pumpTest(engine, { ...defaultPumpReading("engine"), flowGpm: 400 }, 3);
  check("a failed pump test takes the engine out of service", badPump.ok && !badPump.ready && d.unit(engine).status === "unavailable" && badPump.reasons.some((x) => /Flow/.test(x)));
  check("pump test failure is said on the radio with the reason", d.radioLog().some((r) => r.from === engine && /Pump test failed/.test(r.text) && /Flow must reach/.test(r.text)));
  const goodPump = fg.pumpTest(engine, defaultPumpReading("engine"), 4);
  check("a passed pump test is recorded but the engine is still not ready without its inspection", goodPump.ok && !goodPump.ready && goodPump.reasons.some((x) => /Inspection not done/.test(x)) && fg.apparatus(engine).inspection === null && fg.apparatus(engine).pumpTest?.pass === true);
  check("the engine stays out of service until its inspection also passes", d.unit(engine).status === "unavailable");
  const goodInspect = fg.inspect(engine, allOk("engine"), 5);
  check("passed inspection plus passed pump test puts it back in service", goodInspect.ok && goodInspect.ready && d.unit(engine).status === "available");
  check("a rescue has no pump to test", /no pump/.test(fg.pumpTest(rescue, defaultPumpReading("engine"), 6).reason));
  check("an inspection fails at the station only after the unit is sent out", (() => {
    d.assign(d.create(null, { type: "fire", address: "near" }, 7), rescue, 7); d.send(d.units().find((u) => u.id === rescue).incident, 7); d.status(rescue, "enroute", { at: "near", t: 8 });
    const r = fg.inspect(rescue, allOk("rescue"), 9);
    return !r.ok && /station/.test(r.reason);
  })());
}

// 2. Manual pump work on an engine takes over the fire attack, flows, uses tank, supply and saves.
{
  const s = scene();
  const engine = s.send("engine");
  s.step(1);
  check("the engine is committed to the fire automatically", s.fg.status(s.id).units.length === 1 && s.fg.status(s.id).apparatus.length === 1);
  check("the pump starts off and the tank is full", s.fg.apparatus(engine).work.pumpOn === false && s.fg.apparatus(engine).work.tankL === s.fg.apparatus(engine).work.tankMaxL);
  check("engaging the pump is accepted and said on the radio", s.fg.engagePump(engine).ok && s.fg.apparatus(engine).work.pumpOn && s.air().some((x) => x.startsWith(`${engine}>`) && /Pump engaged/.test(x)));
  check("auto water is handed over to manual control", s.fg.status(s.id).units[0].manual === true);
  check("opening the line before it is stretched is refused", !s.fg.openLine(engine, 0).ok);
  s.fg.deployHose(engine, 0);
  s.step(29);
  check("the line is not ready before 30 s of stretch", !s.fg.apparatus(engine).work.lines[0].deployed && s.fg.status(s.id).lps === 0);
  s.step(1);
  check("after 30 s the line is deployed", s.fg.apparatus(engine).work.lines[0].deployed);
  check("opening the line flows 150 gpm", s.fg.openLine(engine, 0).ok && near(s.fg.status(s.id).lps, first, 0.01), `${s.fg.status(s.id).lps.toFixed(2)} L/s`);
  s.step(1);
  check("the manual flow is posted into the incident state", near(s.fire().water.lps, first, 0.01), JSON.stringify(s.fire().water));
  check("\"Water on the fire\" is said once by the engine", s.air().filter((x) => /Water on the fire/.test(x)).length === 1 && s.air().some((x) => x.startsWith(`${engine}>`) && /Water on the fire/.test(x)));
  const tankBefore = s.fg.apparatus(engine).work.tankL;
  s.step(10);
  check("the tank runs down at the line flow", near(tankBefore - s.fg.apparatus(engine).work.tankL, first * 10, 1), `${s.fg.apparatus(engine).work.tankL} L left`);
  const savedD = JSON.parse(JSON.stringify(s.d.save())), savedF = JSON.parse(JSON.stringify(s.fg.save()));
  const d2 = createDispatch({ map: TEST_MAP, saved: savedD }), fg2 = attachFireground(d2, { saved: savedF });
  check("a reloaded shift keeps the manual pump state and flow", fg2.apparatus(engine).work.pumpOn && fg2.apparatus(engine).work.lines[0].open && near(fg2.status(s.id).lps, first, 0.01));
  for (let now = s.t + 1; now <= s.t + 5; now++) { d2.step(now); fg2.step(now); }
  check("and keeps draining the tank after reload", fg2.apparatus(engine).work.tankL < s.fg.apparatus(engine).work.tankL);
  check("connecting the hydrant starts a charge at the nearest hydrant", s.fg.connectSupply(engine).ok && s.fg.apparatus(engine).work.supply.charging && !s.fg.apparatus(engine).work.supply.charged);
  s.step(150);
  check("the supply charges after 150 s and is said on the radio", s.fg.apparatus(engine).work.supply.charged && s.air().some((x) => x.startsWith(`${engine}>`) && /Hydrant supply charged/.test(x)));
  const tankAt = s.fg.apparatus(engine).work.tankL;
  s.step(20);
  check("a charged supply holds the tank level while the line flows", s.fg.apparatus(engine).work.tankL === tankAt && near(s.fg.status(s.id).lps, first, 0.01));
  check("disengaging the pump shuts the line and stops the water", s.fg.disengagePump(engine).ok && s.fg.status(s.id).lps === 0 && s.air().some((x) => x.startsWith(`${engine}>`) && /Pump disengaged/.test(x)));
}

// 3. Ladder raise, hazmat entry with suit and air, and non-pumping refusals.
{
  const s = scene();
  const truck = s.send("truck");
  const hazmat = s.send("hazmat");
  const rescue = s.send("rescue");
  s.step(1);
  check("the ladder truck has an aerial ready, the engine does not", s.fg.apparatus(truck).work.ladder.available && !s.fg.apparatus(hazmat).work.ladder.available);
  check("raising the aerial starts and is said on the radio", s.fg.raiseLadder(truck).ok && s.fg.apparatus(truck).work.ladder.raising && s.air().some((x) => x.startsWith(`${truck}>`) && /Raising the aerial/.test(x)));
  s.step(44);
  check("the aerial is not yet raised one second early", !s.fg.apparatus(truck).work.ladder.raised);
  s.step(1);
  check("after 45 s the aerial is at 70 degrees and reported", s.fg.apparatus(truck).work.ladder.raised && s.fg.apparatus(truck).work.ladder.angleDeg === 70 && s.air().some((x) => /Aerial ladder at working angle, 70 degrees/.test(x)));
  check("the ladder truck can lower its aerial", s.fg.lowerLadder(truck).ok && !s.fg.apparatus(truck).work.ladder.raised);

  check("rescue cannot run a pump", !s.fg.engagePump(rescue).ok && /no pump/.test(s.fg.engagePump(rescue).reason));
  check("a rescue has no aerial to raise", !s.fg.raiseLadder(rescue).ok);
  check("hazmat entry without a suit is refused and not on the radio", !s.fg.enterHazmat(hazmat).ok && /suit/.test(s.fg.enterHazmat(hazmat).reason) && !s.air().some((x) => /Entering the hot zone/.test(x)));
  check("donning the suit starts and is reported", s.fg.donSuit(hazmat).ok && s.air().some((x) => /Donning a chemical suit/.test(x)));
  s.step(30);
  check("after 30 s the suit is on", s.fg.apparatus(hazmat).work.hazmat.suitDone);
  check("entry without air is still refused", !s.fg.enterHazmat(hazmat).ok && /air/.test(s.fg.enterHazmat(hazmat).reason));
  check("air on, then entry succeeds and is reported", s.fg.airOn(hazmat).ok && s.fg.enterHazmat(hazmat).ok && s.fg.apparatus(hazmat).work.hazmat.entered && s.air().some((x) => /Entering the hot zone in suit and air/.test(x)));
  s.step(1800);
  check("30 minutes of air runs out: the crew is out and the radio says so", s.fg.apparatus(hazmat).work.hazmat.airFraction === 0 && !s.fg.apparatus(hazmat).work.hazmat.entered && s.air().some((x) => x.startsWith(`${hazmat}>`) && /Air supply is out/.test(x)));
  check("an apparatus action on a unit not on scene is refused", (() => { const t = scene(); return !t.fg.engagePump(t.unitOf("engine")).ok; })());
}

// 4. Shift session exposes and saves the fireground, and the workstation and source stay wired.
{
  const s = createDispatchSession({ map: TEST_MAP });
  check("the shift session hands out the fireground controller", typeof s.fireground.engagePump === "function" && typeof s.fireground.inspect === "function" && typeof s.fireground.apparatus === "function");
  const engine = s.dispatch.units().find((u) => u.kind === "engine").id;
  s.fireground.inspect(engine, allOk("engine"), 1);
  s.fireground.pumpTest(engine, defaultPumpReading("engine"), 2);
  const saved = JSON.parse(JSON.stringify(s.save()));
  const s2 = createDispatchSession({ map: TEST_MAP, saved });
  check("check records survive a shift save and resume", s2.fireground.apparatus(engine).inspection?.pass === true && s2.fireground.apparatus(engine).pumpTest?.pass === true && s2.fireground.apparatus(engine).readiness.state === "ready");
  s.dispose(); s2.dispose();

  const read = (p) => readFileSync(join(ROOT, p), "utf8");
  const session = read("src/dispatch/session.js");
  const dc = read("src/dispatch/ui/DispatchCenter.jsx");
  const panels = read("src/dispatch/ui/panels.jsx");
  check("the session attaches and steps the fireground", /attachFireground\(dispatch/.test(session) && /fireground\.step\(t\)/.test(session) && /fireground: fireground\.save\(\)/.test(session));
  check("the workstation passes the fireground to the incident record and the roster", /fireground=\{shift\.fireground\}/.test(dc) && (dc.match(/fireground=\{shift\.fireground\}/g) ?? []).length >= 2);
  check("the incident panel has apparatus actions", ["Engage pump", "Connect hydrant", "Raise aerial", "Don suit", "Enter hazmat", "Pump off"].every((x) => panels.includes(x)));
  check("the roster has station inspections and pump tests", panels.includes("Record inspection") && panels.includes("Record pump test") && /fireground\.apparatus\(/.test(panels));
  const index = read("src/dispatch/fireground/index.js");
  check("the fireground exports the apparatus actions and checks", ["apparatus, inspect, pumpTest", "engagePump, disengagePump, deployHose, openLine, closeLine, connectSupply", "raiseLadder, lowerLadder, donSuit, airOn, airOff, enterHazmat, leaveHazmat"].every((x) => index.includes(x)));
  const sources = ["src/dispatch/fireground/roles.js", "src/dispatch/fireground/work.js", "src/dispatch/fireground/inspections.js", "src/dispatch/fireground/index.js"].map(read).join("\n");
  const imports = [...sources.matchAll(/from\s+["']([^"']+)["']/g)].map((m) => m[1]);
  const bad = imports.filter((i) => /physio|physiology|ecg|twelveLead|drugs\.js|procedures\.js/.test(i));
  check("the new apparatus modules import no protected engine path", bad.length === 0, bad.join(", "));
}

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
