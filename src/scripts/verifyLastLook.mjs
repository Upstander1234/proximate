// verifyLastLook.mjs: the last look round the scene for loose gear, sharps and the patient's keys,
// glasses and phone (call/lastLook.js), and its call wiring.
// node src/scripts/verifyLastLook.mjs
import { readFileSync } from "node:fs";
import { lastLookList, lastLookSummary, createLastLook, PERSONAL_ITEMS, PERSONAL_IDS } from "../sim3d/call/lastLook.js";

let pass = 0, fail = 0;
const check = (name, ok, info = "") => { ok ? pass++ : fail++; console.log(`${ok ? "PASS" : "FAIL"} ${name}${info ? "  " + info : ""}`); };
const read = (rel) => readFileSync(new URL(rel, import.meta.url), "utf8");

// ---- the list ------------------------------------------------------------------------------------
check("the patient's three personal items are keys, glasses and phone", PERSONAL_IDS.join() === "keys,glasses,phone" && PERSONAL_ITEMS.length === 3);
{
  const list = lastLookList({ gear: [{ id: "trauma", label: "Trauma bag" }], monitor: true, sharps: true });
  check("the list is loose gear, then the monitor, then sharps, then the patient's things",
    list.map((i) => i.kind).join() === "gear,gear,sharp,personal,personal,personal"
    && list[0].label === "Trauma bag" && list[1].label === "Monitor" && list[2].id === "sharps"
    && list.slice(3).map((i) => i.ref).join() === "keys,glasses,phone");
  check("every item has its own id and a plain collect label", new Set(list.map((i) => i.id)).size === list.length
    && list.every((i) => /^(Pick up|Put|Take)/.test(i.collect)));
  check("a clean scene with personal items still lists the three personal items only",
    lastLookList({}).length === 3 && lastLookList({ personal: ["phone"] }).map((i) => i.id).join() === "personal:phone");
  check("a scene with only bags left lists only those bags", lastLookList({ gear: [{ id: "airway", label: "Airway bag" }], personal: [] }).map((i) => i.id).join() === "gear:airway");
}

// ---- the summary rule ----------------------------------------------------------------------------
{
  const list = lastLookList({ gear: [{ id: "trauma", label: "Trauma bag" }, { id: "drug", label: "Drug box" }], monitor: true, sharps: true });
  const none = lastLookSummary(list, new Set());
  check("with nothing collected, all gear, sharps and personal items count as left", !none.clean
    && none.leftGear.join() === "trauma,drug,monitor" && none.leftSharps.join() === "sharps" && none.leftPersonal.join() === "keys,glasses,phone"
    && none.carriedPersonal.length === 0 && none.gearNames.join() === "Trauma bag,Drug box,Monitor");
  const some = lastLookSummary(list, new Set(["gear:trauma", "sharps", "personal:keys", "personal:phone"]));
  check("collected gear is not left, collected sharps are cleared, collected personal goes with the patient",
    some.leftGear.join() === "drug,monitor" && some.leftSharps.length === 0 && some.leftPersonal.join() === "glasses"
    && some.carriedPersonal.join() === "keys,phone" && !some.clean);
  const all = lastLookSummary(list, new Set(list.map((i) => i.id)));
  check("collecting everything is clean and carries all three personal items", all.clean && all.carriedPersonal.join() === "keys,glasses,phone");
}

// ---- the stateful last look ----------------------------------------------------------------------
{
  const notes = [], records = [];
  let t = 100;
  const look = createLastLook({ now: () => t, note: (x) => notes.push(x), record: (k, x) => records.push({ t, kind: k, ...x }) });
  const list = lastLookList({ gear: [{ id: "trauma", label: "Trauma bag" }], monitor: true, sharps: true });
  look.setPresent(list);
  const one = look.collect("personal:keys");
  check("collecting one personal item notes it and records it with the patient",
    one.ok && look.all().find((i) => i.id === "personal:keys").collected
    && records.some((r) => r.kind === "belongings" && r.item === "keys" && r.withPatient === true)
    && records.some((r) => r.kind === "lastLook" && r.item === "personal:keys"));
  check("collecting the same item again is refused", look.collect("personal:keys").ok === false);
  check("collecting something that is not there is refused", look.collect("personal:hat").ok === false);
  const walk = look.walk();
  check("the quick walk collects everything still out in one action", walk.ok && walk.action === "walk"
    && look.all().every((i) => i.collected) && walk.items.length === list.length - 1
    && records.some((r) => r.action === "walk" && r.items.length === list.length - 1));
  check("the walk is noted as a last look and says what was collected", notes.some((n) => /walk the scene one last time/i.test(n))
    && /trauma bag/i.test(walk.text) && /keys|glasses|phone/i.test(walk.text));
  check("the walk carries the patient's three belongings", look.carriedPersonal().join() === "keys,glasses,phone");
  check("a second walk finds nothing left", look.walk().ok === false);
  check("the assessment is clean after the walk", look.assess().clean === true);
  check("history kept every collection", look.history.length === list.length);
  check("no player-facing text has an em dash", ![...notes, ...records.map((r) => r.text ?? "")].some((x) => String(x).includes("\u2014")));
}
{
  const records = [];
  const look = createLastLook({ note: () => {}, record: (k, x) => records.push({ kind: k, ...x }) });
  const empty = look.walk([]);
  check("walking when nothing is out is refused and records nothing", empty.ok === false && records.length === 0);
  look.setPresent(lastLookList({ gear: [{ id: "airway", label: "Airway bag" }], personal: [] }));
  const left = look.assess();
  check("what was never collected is reported as left gear", left.leftGear.join() === "airway" && left.leftPersonal.length === 0 && left.clean === false);
  check("a gear item collected is removed from left gear", look.collect("gear:airway").ok && look.assess().leftGear.length === 0);
}

// ---- wiring --------------------------------------------------------------------------------------
{
  const callSrc = read("../sim3d/game/call3d.js");
  check("the call creates the last look and offers the quick walk on the ring",
    callSrc.includes("createLastLook") && callSrc.includes("lastLookList") && callSrc.includes("Walk the scene for a last look")
    && callSrc.includes("lastLook.walk(") && callSrc.includes("lastLookPresent()"));
  check("the last look derives loose gear from the kit and monitor where-state",
    callSrc.includes("b.where === \"down\"") && callSrc.includes("monitor.where === \"down\""),
  );
  check("collected gear is stowed and gear left behind lands on the call record",
    callSrc.includes("bag.stow()") && callSrc.includes("monitor.stow()") && callSrc.includes("kind: \"equipmentLeft\"") && callSrc.includes("leftBehind"));
  check("collected personal items travel with the patient in the call result",
    /belongings = lastLook\.carriedPersonal\(\)/.test(callSrc) && /leftBehind, belongings/.test(callSrc));
  const reviewSrc = read("../sim3d/call/review.js");
  check("the review prints the last look, belongings and gear left behind",
    /case "lastLook":/.test(reviewSrc) && /case "belongings":/.test(reviewSrc) && /case "equipmentLeft":/.test(reviewSrc));
  check("the final message for a left item has no em dash in player-facing text", !/Left at the scene:[^\n]*\u2014/.test(callSrc));
}

console.log(`\n${pass} passed, ${fail} failed`);
if (fail) process.exit(1);
