// Extrication gate, borrowed transport driver, deferred unit screen.
// Tests the real helpers in src/extrication.js against the real crush
// scenario, then checks App.jsx really calls them.
import { readFileSync } from "node:fs";
import { isPinned, pinnedReason, pickFallbackDriver, unitScreenShows } from "../extrication.js";
import { SCEN } from "../data/scenarios.js";

let pass = 0, fail = 0;
const ok = (c, m) => { if (c) { pass++; console.log("PASS", m); } else { fail++; console.log("FAIL", m); } };

// 1. Pinned gate on the real crush scenario
const crush = SCEN.crush;
ok(!!crush && !!crush.pinned, "SCEN.crush declares pinned");
ok(isPinned(crush, crush.seed()), "crush pinned at its seed state");
ok(isPinned(crush, { lifted: 0 }), "crush pinned with lifted 0");
ok(isPinned(crush, {}), "crush pinned for an old save with lifted undefined");
ok(!isPinned(crush, { lifted: 1 }), "crush not pinned with lifted 1");
ok(pinnedReason(crush, { lifted: 0 }) === crush.pinned.reason && crush.pinned.reason.length > 0, "pinnedReason when pinned");
ok(pinnedReason(crush, { lifted: 1 }) === "", "pinnedReason empty when lifted");
ok(!/—/.test(crush.pinned.reason), "pinned reason has no em dash");
ok(!isPinned(SCEN.od, {}), "scenario without pinned (od) is never pinned");
ok(Object.entries(SCEN).filter(([, v]) => v?.pinned).map(([k]) => k).join() === "crush", "only crush is pinned");
ok(!isPinned(null, {}) && !isPinned(undefined, undefined), "null scenario not pinned");
const lift = crush.extra.find((x) => x.id === "lift");
const st = { lifted: 0, t: 0 };
ok(isPinned(crush, st), "pinned before the lift action");
lift.run(st);
ok(!isPinned(crush, st), "lift action frees the patient");
// Debrief outcome unchanged: still under the girder means death.
ok(crush.resolve({ lifted: 0 }, {}, null).died === 1, "crush.resolve unlifted still died");

// 2. pickFallbackDriver on crew shaped like App.jsx's arrival loop builds them
const mk = (id, level, unitId, extra = {}) => ({ id, name: id, level, unitId, vehicle: { type: "engine" }, solo: false,
  role: "onscene", pilot: false, ...extra });
const medic = mk("E1_0", "paramedic", "E1"), emt = mk("E1_1", "emt", "E1"), aemt = mk("S3_0", "aemt", "S3");
ok(pickFallbackDriver([medic, emt])?.id === "E1_1", "picks the EMT over the paramedic");
ok(pickFallbackDriver([emt, medic])?.id === "E1_1", "order-independent: EMT still picked");
ok(pickFallbackDriver([medic, aemt])?.id === "S3_0", "picks AEMT over paramedic");
ok(pickFallbackDriver([medic])?.id === "E1_0", "a lone paramedic drives if nobody else can");
ok(pickFallbackDriver([mk("p0", "emr", "PD")]) === null, "EMR refused");
ok(pickFallbackDriver([mk("p1", "layperson", "B")]) === null, "layperson refused");
ok(pickFallbackDriver([mk("h0", "paramedic", "H1", { pilot: true })]) === null, "pilot refused");
ok(pickFallbackDriver([{ ...mk("own0", "emt", "own"), role: undefined, mine: true }]) === null, "own partner refused");
ok(pickFallbackDriver([mk("m0", "emt", "M4")], { ownUnitIds: ["M4"] }) === null, "transporting unit's own crew refused");
ok(pickFallbackDriver([emt], { taken: ["E1_1"] }) === null, "already-riding crew refused");
ok(pickFallbackDriver([{ ...emt, role: "bystander" }]) === null, "non-onscene role refused");
ok(pickFallbackDriver([mk("x0", "nope", "X")]) === null, "unknown level refused");
ok(pickFallbackDriver([]) === null && pickFallbackDriver(undefined) === null && pickFallbackDriver(null) === null,
  "empty/undefined crew gives null");
ok(pickFallbackDriver([mk("p0", "emr", "PD"), emt, medic], { taken: ["E1_1"] })?.id === "E1_0",
  "skips taken EMT and EMR, falls back to paramedic");

// 3. Deferred unit screen
ok(unitScreenShows({ newUnit: { unit: {} }, accessMinigame: null }), "unit screen shows with no minigame");
ok(!unitScreenShows({ newUnit: { unit: {} }, accessMinigame: { kind: "iv" } }), "unit screen deferred during a minigame");
ok(unitScreenShows({ newUnit: { unit: {} } }), "unit screen shows once the minigame field is gone");
ok(!unitScreenShows({ newUnit: null, accessMinigame: null }), "no unit screen without newUnit");
ok(!unitScreenShows(undefined), "undefined state: no unit screen");

// 4. App.jsx really calls them
const app = readFileSync(new URL("../App.jsx", import.meta.url), "utf8");
const body = (name) => { const i = app.indexOf(`const ${name}=`); return i < 0 ? "" : app.slice(i, app.indexOf("\n  const ", i + 10)); };
ok(/import \{[^}]*isPinned[^}]*\} from "\.\/extrication\.js"/.test(app), "App imports from ./extrication.js");
ok(/isPinned\(scenOf\(s\), ?s\)\) return s/.test(body("depart")), "depart refuses when pinned");
ok(/isPinned\(scenOf\(s\), ?s\)\) return s/.test(body("beginTransport")), "beginTransport refuses when pinned");
ok(body("autoAssign").includes("pickFallbackDriver(s.crew"), "autoAssign calls pickFallbackDriver");
ok(/onClick=\{depart\} disabled=\{[^}]*isPinned\(SC, ?g\)/.test(app), "Doors shut button disabled when pinned");
ok(app.includes("pinnedReason(SC, g)"), "pinned reason shown");
ok(!app.includes("if(g.newUnit){"), "render gate no longer reads g.newUnit directly");
ok(app.includes("if(unitScreenShows(g)){"), "render gate uses unitScreenShows");
ok(app.includes("live.includes(g.phase)||g.micnOpen||unitScreenShows(g)||"), "clock effect gate uses unitScreenShows");
ok(app.includes("live.includes(s.phase)||s.micnOpen||unitScreenShows(s)||"), "clock interval gate uses unitScreenShows");
ok(!/live\.includes\([gs]\.phase\)\|\|[gs]\.micnOpen\|\|[gs]\.newUnit/.test(app), "no clock gate reads newUnit directly");
// Every minigame renders from g.accessMinigame; another open-state field would need adding to unitScreenShows.
const mgGates = [...app.matchAll(/\{g\.([a-zA-Z]+)&&[^\n]*<[A-Za-z]+Minigame\b/g)].map((m) => m[1]);
ok(mgGates.length > 10 && mgGates.every((f) => f === "accessMinigame"), "every minigame is gated on accessMinigame");
const dep = body("depart");
ok(!dep.includes("${driverName} drives"), "no unconditional '<driverName> drives.' log");
ok(/borrowedDriver\?\[\{t:s\.t,kind:"beat",text:`\$\{borrowedDriver\.name\} drives\.`\}\]/.test(dep), "borrowed driver logged by name");
ok(!dep.includes("You — no crew"), "no-driver text has no em dash");

console.log(`${pass} passed, ${fail} failed`);
if (fail) process.exit(1);
