// Crew tab per-person drawer (src/crewMenu.js, src/components/CrewDrawer.jsx).
//
// 1. Pure helpers, two-sided: gated tasks land in `blocked` with the REAL
//    orderBlockReason reason and not in `available`, ungated ones the reverse;
//    search and category include matches and exclude non-matches; nothing is
//    lost with no filter; toggleOpen opens, closes and switches.
// 2. The drawer itself, server-rendered with react-dom/server after an Oxc JSX
//    transform (App.jsx cannot be imported in node, the drawer can): blocked
//    tasks render no DOM while More is closed, available ones do; limb and
//    gauge chips render for IV/tourniquet rows; no fumble odds.
// 3. App.jsx wiring (source check): the drawer renders only for the open id,
//    no task buttons remain in the roster, voice still uses
//    orderableTasksFor/order, the drawer orders with {limb,gauge}.
// Exit 1 on any failure.
import { readFileSync, writeFileSync, mkdtempSync, rmSync } from "node:fs";
import { fileURLToPath, pathToFileURL } from "node:url";
import { dirname, join } from "node:path";
import { tmpdir } from "node:os";
import { orderBlockReason } from "../orderGates.js";
import { TASKS } from "../gear.js";
import { groupCrewTasks, taskCategory, categoriesOf, toggleOpen, CREW_CATEGORIES } from "../crewMenu.js";

const here = dirname(fileURLToPath(import.meta.url));
let pass = 0, fail = 0;
const ok = (cond, label, detail = "") => {
  cond ? pass++ : fail++;
  console.log(`  ${cond ? "PASS" : "FAIL"}  ${label.padEnd(72)} ${detail}`);
};

const V = (o = {}) => ({ hr: 80, sbp: 124, dbp: 78, rr: 16, spo2: 98, rhythm: "sinus", _cons: "awake", agitation: 0, ...o });
const awake = { v: V() };                                                     // blocks defibrillate
const vfPads = { v: V({ hr: 0, sbp: 0, dbp: 0, rr: 0, rhythm: "VF", _cons: "coma" }), padsOn: true }; // allows it
const task = (id) => TASKS.find((t) => t.id === id);
const ids = (arr) => arr.map((t) => t.id);

console.log("\n1. Pure helpers");
const defib = task("defibrillate"), crowd = task("crowd"), iv = task("iv"), cpr = task("cpr");
ok(!!defib && !!crowd && !!iv && !!cpr, "fixture tasks exist in TASKS");
ok(typeof orderBlockReason("defibrillate", awake) === "string" && orderBlockReason("defibrillate", vfPads) === null,
  "real gate: defibrillate blocked awake, allowed in VF with pads");
ok(orderBlockReason("crowd", awake) === null, "real gate: crowd is ungated");

const list = [defib, crowd, iv];
const frozen = JSON.stringify(ids(list));
const gAwake = groupCrewTasks(list, (t) => orderBlockReason(t.id, awake));
ok(!ids(gAwake.available).includes("defibrillate"), "awake: defibrillate not available");
const defBlocked = gAwake.blocked.find((b) => b.task.id === "defibrillate");
ok(!!defBlocked && defBlocked.reason === orderBlockReason("defibrillate", awake), "awake: defibrillate blocked with its real reason", defBlocked?.reason);
ok(ids(gAwake.available).includes("crowd") && !gAwake.blocked.some((b) => b.task.id === "crowd"), "awake: crowd available, not blocked");
const gVf = groupCrewTasks(list, (t) => orderBlockReason(t.id, vfPads));
ok(ids(gVf.available).includes("defibrillate") && !gVf.blocked.some((b) => b.task.id === "defibrillate"), "VF with pads: defibrillate available, not blocked");
ok(JSON.stringify(ids(list)) === frozen, "input not mutated");

// Every task, no filter: nothing lost, nothing duplicated, input order kept.
const all = groupCrewTasks(TASKS, (t) => orderBlockReason(t.id, awake));
const back = [...ids(all.available), ...all.blocked.map((b) => b.task.id)];
ok(back.length === TASKS.length && new Set(back).size === TASKS.length, "no filter: every task lands in exactly one list", `${back.length}/${TASKS.length}`);
const order = (arr) => arr.every((id, i) => i === 0 || TASKS.findIndex((t) => t.id === arr[i - 1]) < TASKS.findIndex((t) => t.id === id));
ok(order(ids(all.available)) && order(all.blocked.map((b) => b.task.id)), "input order kept in both lists");
ok(all.blocked.length > 0 && all.available.length > 0, "awake ctx gives both blocked and available tasks", `${all.available.length}/${all.blocked.length}`);

// Search: case-insensitive label match, both lists.
const s = groupCrewTasks(TASKS, (t) => orderBlockReason(t.id, awake), { query: "DEFIB" });
ok(s.blocked.some((b) => b.task.id === "defibrillate"), "search 'DEFIB' finds the blocked defibrillate (counts toward More)");
ok(!ids(s.available).includes("crowd") && !s.blocked.some((b) => b.task.id === "crowd"), "search 'DEFIB' excludes crowd");
const s2 = groupCrewTasks(TASKS, () => null, { query: "bystanders" });
ok(ids(s2.available).includes("crowd") && s2.available.length === TASKS.filter((t) => /bystanders/i.test(t.name)).length, "search 'bystanders' finds exactly the matching labels");
ok(groupCrewTasks(TASKS, () => null, { query: "zzqqxx" }).available.length === 0, "search with no match returns nothing");

// Categories: every task has one of the known categories; filter is exact.
ok(TASKS.every((t) => CREW_CATEGORIES.includes(taskCategory(t))), "every task maps to a known category (Other fallback)");
ok(taskCategory({ id: "madeUp" }) === "Other", "unknown task falls back to Other");
ok(taskCategory(task("assessPupils")) === "Assess" && taskCategory(task("newbornPpv")) === "Newborn" && taskCategory(defib) === "Resus",
  "categories read from task fields and the id map");
const resus = groupCrewTasks(TASKS, () => null, { category: "Resus" });
ok(ids(resus.available).includes("defibrillate") && !ids(resus.available).includes("crowd"), "category Resus includes defibrillate, excludes crowd");
const perCat = CREW_CATEGORIES.reduce((n, k) => n + groupCrewTasks(TASKS, () => null, { category: k }).available.length, 0);
ok(perCat === TASKS.length, "categories partition all tasks", `${perCat}/${TASKS.length}`);
ok(JSON.stringify(categoriesOf([crowd, defib])) === JSON.stringify(["Resus", "Other"]), "categoriesOf: present categories in fixed order");

ok(toggleOpen(null, "a") === "a", "toggleOpen: opens a closed drawer");
ok(toggleOpen("a", "a") === null, "toggleOpen: tapping the open person closes it");
ok(toggleOpen("a", "b") === "b", "toggleOpen: tapping another person switches");

console.log("\n2. Drawer render (react-dom/server)");
const { transformWithOxc } = await import("vite");
const drawerPath = join(here, "../components/CrewDrawer.jsx");
const drawerSrc = readFileSync(drawerPath, "utf8");
const out = await transformWithOxc(drawerSrc, drawerPath, { jsx: { runtime: "automatic" } });
const compDir = pathToFileURL(dirname(drawerPath) + "/").href;
const code = out.code
  .replace(/from\s+"(\.\.?\/[^"]+)"/g, (_, rel) => `from "${new URL(rel, compDir).href}"`)
  .replace(/from\s+"(react(?:\/jsx-runtime|\/jsx-dev-runtime)?)"/g, (_, m) => `from "${import.meta.resolve(m)}"`);
const tmp = mkdtempSync(join(tmpdir(), "crewdrawer-"));
let CrewDrawer;
try {
  const f = join(tmp, "CrewDrawer.mjs");
  writeFileSync(f, code);
  CrewDrawer = (await import(pathToFileURL(f).href)).default;
} finally { rmSync(tmp, { recursive: true, force: true }); }
const React = (await import("react")).default;
const { renderToStaticMarkup } = await import("react-dom/server");
const targetState = () => ({ observed: [], done: {}, ivSites: [], pending: [] });
const render = (props) => renderToStaticMarkup(React.createElement(CrewDrawer, {
  c: { id: "p1", name: "Test" }, busy: null, tasks: [], gctx: awake, targetState, orderPick: {}, setOrderPick: () => {}, order: () => {}, ...props,
}));
const tasks4 = [defib, crowd, iv, cpr];
const nBlocked = groupCrewTasks(tasks4, (t) => orderBlockReason(t.id, awake)).blocked.length;
const hAwake = render({ tasks: tasks4 });
ok(hAwake.includes(crowd.name) && hAwake.includes(iv.name), "awake: available tasks render");
ok(!hAwake.includes(defib.name), "awake: blocked defibrillate renders no DOM while More is closed");
ok(nBlocked >= 1 && hAwake.includes(`More (${nBlocked})`), `awake: More shows the blocked count`, `More (${nBlocked})`);
ok(!hAwake.includes(orderBlockReason("defibrillate", awake)), "awake: blocked reason not rendered while More is closed");
ok(/>• [^<]*<|>• 18g</.test(hAwake) && hAwake.includes("18g") && hAwake.includes("14g"), "IV row renders gauge chips with the default marked");
ok((hAwake.match(/<button/g) || []).length >= 4 + 6 + 2, "IV row renders limb chips too (4 limbs, 6 gauges, 2 tasks)");
const textOnly = (h) => h.replace(/<[^>]*>/g, " ");
ok(!/fumble|risky|\d%/.test(textOnly(hAwake)) && /\d+g/.test(textOnly(hAwake)), "no fumble odds or percentages in the drawer text");
const hVf = render({ tasks: tasks4, gctx: vfPads });
ok(hVf.includes(defib.name), "VF with pads: defibrillate renders as an available row");
ok(render({ tasks: [] }).includes("Nothing to order right now."), "empty list: empty state");
ok(!render({ tasks: [crowd] }).includes("Nothing to order right now."), "non-empty list: no empty state");
const hBusy = render({ tasks: [crowd, iv], busy: { taskId: "crowd", task: crowd.name } });
ok(hBusy.includes(`↳ ${iv.name}`) && !hBusy.includes(`↳ ${crowd.name}`), "busy: redirect prefix on other tasks only");

console.log("\n3. App.jsx wiring (source check)");
const app = readFileSync(join(here, "../App.jsx"), "utf8");
const a = app.indexOf('{g.panel==="crew"&&('), b = app.indexOf('{g.panel==="monitor"&&', a);
const panel = a >= 0 && b > a ? app.slice(a, b) : "";
ok(panel.length > 0, "crew panel slice found");
ok((app.match(/<CrewDrawer\b/g) || []).length === 1 && /\{openCrewId===c\.id&&\(\(\)=>\{const visible=orderableTasksFor\(c\);[\s\S]{0,200}<CrewDrawer key=\{c\.id\}/.test(panel),
  "CrewDrawer renders once, only for the open id, keyed by crew id");
const beforeDrawer = panel.slice(0, panel.indexOf("{openCrewId===c.id&&"));
ok(!beforeDrawer.includes("orderableTasksFor"), "closed cards never call orderableTasksFor");
ok(!panel.includes("visible.map") && !/\bTASKS\b/.test(panel) && !panel.includes("order(c,t") && !panel.includes("TARGET_LIMBS.map"),
  "no task buttons or chips remain in the roster");
ok(panel.includes('data-testid="crew-order-card"') && /<button data-testid="crew-toggle" aria-expanded=\{open\} onClick=\{\(\)=>setOpenCrewId\(o=>toggleOpen\(o,c\.id\)\)\}/.test(panel),
  "card keeps its testid; name/level header is the toggle");
ok(/const \[openCrewId,setOpenCrewId\]=useState\(null\);/.test(app) && !/[gsnm]\.openCrewId/.test(app), "openCrewId is local UI state, not a game field");
ok(/visibleTasksFor:orderableTasksFor, onOrder:order/.test(app), "voice still passes orderableTasksFor and order");
const orderable = app.slice(app.indexOf("const orderableTasksFor=(c)=>"), app.indexOf("const canDeclareDeath"));
ok(orderable.length > 0 && !orderable.includes("orderBlockReason"), "orderableTasksFor unchanged: no indication gate in it");
ok(drawerSrc.includes("TARGET_LIMBS.map") && drawerSrc.includes("IV_GAUGES.map") && drawerSrc.includes("order(c,t,{limb,gauge})")
  && drawerSrc.includes("pickKey = `${c.id}|${t.id}`") && drawerSrc.includes("delete q[pickKey]"),
  "drawer has limb and gauge chips, orders with {limb,gauge}, clears the pick");
ok(/order\(c, t\)/.test(drawerSrc), "drawer orders other tasks with order(c,t)");

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
