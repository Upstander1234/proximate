// verifyShiftTexts.mjs: friends and family shift texts (W364). Pure rules: reasons, contacts,
// short bodies, one text per event, fatigue noticing, and no advice or queue numbers.
// Source checks: the phone pack calls the rules from its callDone and shiftDone hooks.
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";
import { planShiftText, readMemory, shiftTextBody } from "../campaign/shiftTexts.js";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..", "..");
const src = (rel) => readFileSync(join(ROOT, rel), "utf8");
let pass = 0, fail = 0;
const check = (n, ok, info = "") => { ok ? pass++ : fail++; console.log(`${ok ? "PASS" : "FAIL"} ${n}${info ? "  " + info : ""}`); };

const CONTACTS = [
  { id: "mom", name: "Mom", relationship: "family", closeness: 72 },
  { id: "sister", name: "Tess", relationship: "family", closeness: 61 },
  { id: "friend", name: "Jules", relationship: "friend", closeness: 52 },
  { id: "boss", name: "Supervisor", relationship: "coworker", closeness: 38 },
];
const withLife = (life, rest = {}) => ({ fatigue: 10, life: { day: 2, hour: 19, mood: 60, callsRun: 1, log: [], phone: { contacts: CONTACTS }, ...life }, ...rest });

// ---- reasons and contacts ----------------------------------------------------------------------
{
  const hard = planShiftText(withLife({ day: 2, hour: 19 }), { scen: "chest", source: "shift", correct: false, died: false }, CONTACTS);
  check("a hard call texts someone close", hard?.reason === "hardCall" && ["mom", "friend"].includes(hard.contact.id));
  check("the hard call text is short", hard && hard.body.length > 10 && hard.body.length <= 90 && hard.body.split(/\n/).length === 1);
  const second = planShiftText(withLife({ day: 2, hour: 19, shiftTexts: hard.memory }), { scen: "chest", source: "shift", correct: false, died: false }, CONTACTS);
  check("the same hard call is not texted twice", second === null);
  const later = planShiftText(withLife({ day: 2, hour: 21, shiftTexts: hard.memory }), { scen: "od", source: "shift", correct: false, died: false }, CONTACTS);
  check("a later hard call in a new hour texts again", later?.reason === "hardCall");

  const ot = planShiftText(withLife({ day: 2, hour: 23, payStub: { overtimeHours: 1.5 } }), { source: "shift", overtime: true }, CONTACTS);
  check("overtime texts about being late", ot?.reason === "overtime" && /clock|late|shift/i.test(ot.body));
  check("overtime is remembered", ot?.memory.overtime === true);
  check("overtime does not repeat on the next shift", planShiftText(withLife({ day: 3, hour: 23, payStub: { overtimeHours: 2 }, shiftTexts: ot.memory }), { source: "shift", overtime: true }, CONTACTS) === null);

  const tired = planShiftText(withLife({ day: 4, hour: 20, shiftTexts: { lastDay: 2 } }, { fatigue: 82 }), { source: "shift" }, CONTACTS);
  check("high fatigue texts about wearing out", tired?.reason === "wornOut" && tired.contact.id !== "boss");
  check("worn out is remembered", tired?.memory.wornOut === true);

  const long = planShiftText(withLife({ day: 3, hour: 17, callsRun: 6 }), { source: "shift", correct: false }, CONTACTS);
  check("a long run of calls texts about the run", long?.reason === "longRun");

  const good = planShiftText(withLife({ day: 3, hour: 16 }), { scen: "od", source: "shift", correct: true }, CONTACTS);
  check("a good call gets a short good-day text", good?.reason === "goodCall");

  check("no scenario and no reason sends nothing", planShiftText(withLife({ day: 3, hour: 16 }), { source: "shift" }, CONTACTS) === null);
  check("a boss or dealer is never chosen for a shift text", planShiftText(withLife({ day: 3, hour: 17, callsRun: 6 }), { source: "shift" }, [{ id: "boss", relationship: "coworker", closeness: 99 }, { id: "dealer", relationship: "dealer", closeness: 99 }]) === null);
}

// ---- wording and memory ------------------------------------------------------------------------
{
  const bodies = [];
  for (const reason of ["hardCall", "overtime", "wornOut", "longRun", "goodCall"]) {
    for (const id of ["mom", "sister", "friend"]) bodies.push(shiftTextBody(reason, id, 18));
  }
  check("every reason and contact has a line", bodies.every((b) => typeof b === "string" && b.length > 5));
  check("lines are short and one line each", bodies.every((b) => b.length <= 90 && !/\n/.test(b)));
  check("lines use no em dash, queue number, or advice wording", bodies.every((b) => !/\u2014|\bW\d{2,}\b|\byou should\b|\bmust\b/i.test(b)));
  check("the same input gives the same line", shiftTextBody("hardCall", "mom", 18) === shiftTextBody("hardCall", "mom", 18));
  const mem = readMemory(withLife({ shiftTexts: { overtime: true, lastDay: 3 } }));
  check("saved memory keeps all fields and the saved values", mem.overtime === true && mem.lastDay === 3 && mem.longRun === false);
  check("the reason helper matches the plan", planShiftText(withLife({ day: 3, hour: 17, callsRun: 6 }), { source: "shift" }, CONTACTS)?.reason === "longRun");
}

// ---- wiring ------------------------------------------------------------------------------------
{
  const phone = src("src/campaign/content/phone.js");
  check("the phone pack imports the shift-text rules", /from "\.\.\/shiftTexts\.js"/.test(phone));
  check("callDone and shiftDone both plan a shift text", /callDone\(g, info\)[\s\S]*?planShiftText\(g[\s\S]*?shiftDone\(g, jobId\)[\s\S]*?planShiftText\(g/.test(phone));
  check("a shift text is a real phone message with reply choices", phone.includes('type: "shift_text"') && /option\("thanks"/.test(phone) && /option\("ghost"/.test(phone));
  const files = ["src/campaign/shiftTexts.js", "src/campaign/content/phone.js"];
  check("shift-text code has no protected imports", files.every((f) => !/physiology|physio\/|ecg|twelveLead|data\/drugs|data\/procedures/.test(src(f))));
}

console.log(`verifyShiftTexts: ${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
