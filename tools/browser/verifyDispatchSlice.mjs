// verifyDispatchSlice.mjs: one call end to end at the dispatcher's workstation, clicking and
// typing as a dispatcher would: ring, interview, incident, assign, send, the crew's radio
// traffic, the record, transport, hospital, clear, and the timeline they leave behind.
// window.__dispatch (dev builds) is read for unit positions and used only to run time faster.
// Needs the dev server: PROXIMATE_URL (default http://127.0.0.1:5391). SHOTS=dir saves pictures.
import { chromium } from "playwright";

const URL = (process.env.PROXIMATE_URL ?? "http://127.0.0.1:5391") + "/?ecc";
const SEED = Number(process.env.SEED ?? 7), SHOTS = process.env.SHOTS;
let pass = 0, fail = 0;
const check = (n, ok, info = "") => { ok ? pass++ : fail++; console.log(`${ok ? "PASS" : "FAIL"} ${n}${info ? "  " + info : ""}`); };

const b = await chromium.launch({ headless: true, executablePath: process.env.PROXIMATE_CHROMIUM || undefined, args: ["--use-angle=swiftshader", "--enable-unsafe-swiftshader"] });
const pg = await b.newPage({ viewport: { width: 1600, height: 900 } });
const errs = [];
pg.on("pageerror", (e) => errs.push(e.message));
pg.on("console", (m) => m.type() === "error" && errs.push(m.text()));
// The same city day every run.
await pg.addInitScript((seed) => {
  let s = seed >>> 0;
  Math.random = () => { s = (s + 0x6d2b79f5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}, SEED);
await pg.goto(URL, { waitUntil: "load" });
const LONG = { timeout: Number(process.env.TIMEOUT ?? 240000), polling: 250 };
// A first visit opens on the "Before you start" notice.
await pg.getByRole("button", { name: "I understand, continue" }).click({ timeout: 30000 }).catch(() => {});
const shot = (name) => (SHOTS ? pg.screenshot({ path: `${SHOTS}/${name}.png`, timeout: 120000 }) : null);
const speed = (n) => pg.evaluate((n) => window.__dispatch.speed(n), n);
const state = (fn, arg) => pg.evaluate(fn, arg);
const until = async (fn, arg) => { try { await pg.waitForFunction(fn, arg, LONG); return true; } catch { return false; } };

// 1. A caller rings in.
await pg.waitForFunction(() => window.__dispatch?.shift.dispatch.calls().some((c) => c.state === "ringing"), null, LONG);
await pg.keyboard.press("F2");
const call = await state(() => window.__dispatch.shift.dispatch.calls().find((c) => c.state === "active")?.id);
check("1. a call rings in and is answered", !!call, call);

// 2 and 3. The interview, in the dispatcher's own words.
const box = pg.getByLabel("Say to the caller");
for (const words of ["911, what is the address of the emergency?", "Tell me exactly what happened.", "How many people are hurt?", "Is the patient awake?", "Is the patient breathing normally?", "What number are you calling from?"]) {
  await box.fill(words); await box.press("Enter");
  await pg.waitForTimeout(1500);
}
const talk = await state((id) => { const c = window.__dispatch.shift.dispatch.call(id); return { lines: c.lines.length, reported: Object.keys(c.reported), said: c.lines.map((l) => `${l.who}: ${l.text}`) }; }, call);
console.log(talk.said.join("\n"));
check("2. the caller answers what is asked", talk.lines >= 10, `${talk.lines} lines`);
if (!talk.reported.includes("address")) await pg.getByRole("button", { name: /Nearest to phone ping/ }).click();
check("3. the location and the problem are established", talk.reported.includes("complaint"), talk.reported.join(","));
await shot("1-interview");

// 4. The incident.
const type = pg.getByLabel("Type", { exact: true });
if (!(await type.inputValue())) await type.selectOption("other");
await pg.keyboard.press("F8");
const id = await state((c) => window.__dispatch.shift.dispatch.call(c).incident, call);
const inc = () => state((i) => window.__dispatch.shift.dispatch.incidentById(i), id);
check("4. an incident is created", !!id && !!(await inc()).address, id ?? "none");

// 5 and 6. An ambulance.
await pg.getByRole("button", { name: "Assign", exact: true }).first().click();
const unit = (await inc()).units[0];
check("5. the dispatcher assigns an ambulance", /^medic|^bls/.test(unit ?? ""), unit);
await pg.getByRole("button", { name: /Send units/ }).click();
check("6. the crew gets the assignment", (await inc()).unitStatus[unit] !== "assigned");

const radioed = (kind) => until(({ i, u, k }) => window.__dispatch.shift.dispatch.radioLog(i).some((r) => r.from === u && (!k || r.kind === k)), { i: id, u: unit, k: kind });
const reached = (statuses) => until(({ i, u, s }) => s.includes(window.__dispatch.shift.dispatch.incidentById(i).unitStatus[u]), { i: id, u: unit, s: statuses });
await speed(4);
check("7. the crew acknowledges and responds", (await radioed("ack")) && (await reached(["enroute", "onscene", "patientContact"])));
const from = await state((u) => window.__dispatch.shift.dispatch.position(u), unit);
await pg.waitForTimeout(3000);
const to = await state((u) => window.__dispatch.shift.dispatch.position(u), unit);
check("8. the ambulance moves on the map", Math.hypot(to.x - from.x, to.y - from.y) > 10);
await shot("2-responding");
await speed(20);
check("9. the crew arrives and gets to the patient", await reached(["patientContact", "transporting", "atHospital", "clear", "available"]));
check("10. the crew radios what it finds", await until(({ i, u }) => window.__dispatch.shift.dispatch.radioLog(i).some((r) => r.from === u && r.info), { i: id, u: unit }));
await speed(1);
await shot("3-findings");
// What the crew reports goes on the record under its name; the dispatcher adds their own note.
await pg.getByLabel("Add a note").fill("Crew report taken.");
await pg.getByLabel("Add a note").press("Enter");
const after = await inc();
check("11. the record is updated with what the crew said", Object.values(after.reported).some((v) => v.from === unit) && after.notes.length === 1,
  Object.entries(after.reported).filter(([, v]) => v.from === unit).map(([k]) => k).join(","));
await speed(20);
check("12. the crew transports", await reached(["transporting", "atHospital", "clear", "available"]));
check("13. the hospital is on the record and the unit gets there", (await reached(["atHospital", "clear", "available"])) && !!(await inc()).destination);
check("14. the incident clears and the unit returns to service", (await until((i) => window.__dispatch.shift.dispatch.incidentById(i).status === "cleared", id)) && (await until((u) => window.__dispatch.shift.dispatch.unit(u).status === "available", unit)));
await speed(0);
const timeline = await state((i) => window.__dispatch.shift.dispatch.timeline(i).map((e) => e.text), id);
console.log(timeline.join("\n"));
const need = ["Call received", "Call answered", "Location established", `Incident ${id} created`, "assigned", "Dispatched", "Responding", "On scene", "Patient contact", "Transporting", "At hospital"];
const missing = need.filter((w) => !timeline.some((t) => t.includes(w)));
check("15. the record holds the whole timeline", !missing.length, missing.join(", "));
await shot("4-cleared");
check("no page errors", !errs.length, errs.slice(0, 3).join(" | "));

console.log(`${pass} passed, ${fail} failed`);
await b.close();
process.exit(fail ? 1 : 0);
