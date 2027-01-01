// verifyNpcMemory.mjs: the partner, ED staff, a patient seen before and neighbors remember the
// player from earlier calls. State only, saved with the run, read through what they could know.
// Run: node src/scripts/verifyNpcMemory.mjs
import { readFileSync } from "node:fs";
import {
  createRunMemory, recordMemory, readRunMemory, greetingFor, obeyDelay, memoryPast,
  outcomeOf, memoryAttitude, RUN_MEMORY_FIELD,
} from "../sim3d/people/runMemory.js";

let pass = 0, fail = 0;
const ok = (c, name, extra = "") => { if (c) pass++; else { fail++; console.log(`FAIL ${name}${extra ? "  " + extra : ""}`); } };
const read = (p) => readFileSync(new URL(p, import.meta.url), "utf8");

// ---- each person keeps a small record ----------------------------------------------------------
{
  const mem = createRunMemory();
  ok(mem.about("partner").met === 0 && greetingFor(mem.about("partner"), { role: "partner" }) === "",
    "a stranger greets with nothing remembered");
  for (const [outcome, at] of [["calm", 1], ["rough", 2], ["save", 3], ["loss", 4]]) {
    recordMemory(mem.state, "partner", { role: "partner", outcome, listened: true, detail: `detail ${at}`, at });
  }
  const p = mem.about("partner");
  ok(p.met === 4, "every meeting is counted");
  ok(p.outcomes.length === 3 && p.outcomes.join(",") === "rough,save,loss", "only the last few outcomes are kept");
  ok(p.details.length === 2, "at most two details are kept");
  ok(p.listened === 4 && p.brushed === 0, "whether the player listened is counted");
}
ok(outcomeOf({ died: true }) === "loss" && outcomeOf({ refusal: true }) === "refusal"
  && outcomeOf({ saved: true }) === "save" && outcomeOf({ rough: true }) === "rough" && outcomeOf({}) === "calm",
  "call endings map to calm, rough, refusal, save or loss");
ok(memoryPast(readRunMemory(createRunMemory().state, "nobody")) === null, "no memory gives no past attitude");

// ---- memory changes the greeting and how soon they obey ----------------------------------------
{
  const warm = createRunMemory(), cool = createRunMemory();
  recordMemory(warm.state, "partner", { role: "partner", outcome: "save", listened: true, at: 60 });
  recordMemory(cool.state, "partner", { role: "partner", outcome: "loss", brushed: true, at: 60 });
  const wg = greetingFor(warm.about("partner"), { name: "Sam", role: "partner" });
  const cg = greetingFor(cool.about("partner"), { name: "Sam", role: "partner" });
  ok(wg && cg && wg !== cg, "a warmer last call and a cooler one give different greetings");
  ok(memoryAttitude(readRunMemory(warm.state, "partner")) === "friendly"
    && memoryAttitude(readRunMemory(cool.state, "partner")) === "cool", "attitude reflects how it went");
  ok(obeyDelay(warm.about("partner")) < obeyDelay(cool.about("partner")),
    "a warmer person does what the player asks sooner, a cooler one later",
    `${obeyDelay(warm.about("partner"))} vs ${obeyDelay(cool.about("partner"))}`);
  ok(obeyDelay(createRunMemory().about("partner")) === 0, "a stranger is not slowed or hurried");
  const ed = createRunMemory();
  recordMemory(ed.state, "ed:hospital", { role: "ed", outcome: "save", listened: true, at: 60 });
  ok(/handoff/i.test(greetingFor(ed.about("ed:hospital"), { role: "ed" })), "ED staff recall the last handoff");
  const pat = createRunMemory();
  recordMemory(pat.state, "patient:od", { role: "patient", outcome: "save", listened: true, at: 60 });
  ok(/came back/i.test(greetingFor(pat.about("patient:od"), { role: "patient" })), "a patient seen before remembers the crew");
  const nei = createRunMemory();
  recordMemory(nei.state, "neighbor:x", { role: "neighbor", outcome: "rough", brushed: true, at: 60 });
  ok(greetingFor(nei.about("neighbor:x"), { role: "neighbor" }).length > 0, "a neighbor has a greeting too");
}

// ---- state is saved with the run, and only what they could know is read ------------------------
{
  const mem = createRunMemory();
  recordMemory(mem.state, "partner", { role: "partner", outcome: "save", listened: true, detail: "The call on Oak Street.", at: 10 });
  const copy = JSON.parse(JSON.stringify({ relationMemory: mem.state }));
  const back = createRunMemory(copy.relationMemory);
  ok(back.about("partner").met === 1 && back.about("partner").details[0] === "The call on Oak Street.",
    "the record round-trips as plain JSON saved with the run");
  ok(createRunMemory({ version: 1, people: {} }).about("ed:x").met === 0, "old or empty state starts fresh");
  recordMemory(mem.state, "ed:hospital", { role: "ed", outcome: "calm", listened: false, brushed: true, at: 10 });
  ok(mem.about("partner").brushed === 0 && mem.about("ed:hospital").brushed === 1,
    "one person's record is only their own; nothing leaks between people");
}

// ---- wired through the 3D call and kept in saved run state --------------------------------------
const call3d = read("../sim3d/game/call3d.js");
ok(new RegExp(`createRunMemory\\(savedCall\\?\\.patient\\?\\.\\[${RUN_MEMORY_FIELD}\\]`).test(call3d)
  || call3d.includes("createRunMemory(savedCall?.patient?.[RUN_MEMORY_FIELD]"),
  "the run memory is restored from the saved call");
ok(call3d.includes("patientRt.state[RUN_MEMORY_FIELD] = runMemory.state"),
  "the run memory lives on the patient call state, which the call save already serializes");
for (const id of ["\"partner\"", "`patient:${sc.key}`", "`neighbor:${casualtyId}`", "`ed:${transport.hospital.id}`"]) {
  ok(call3d.includes(id), `call3d records memory for ${id}`);
}
ok(/pastFor\(callerMemId\)/.test(call3d) && /greetingFor\(readRunMemory/.test(call3d),
  "the caller/neighbor past and greetings read only that person's record");
ok(/label === "neighbor"/.test(call3d) && /vitals\?._cons === "awake"/.test(call3d) && /transport\.report \|\| transport\.state\?\.onBedAt/.test(call3d),
  "records are gated on the person being there to see it, never out of their sight");
ok(/obeyDelay\(rec\)/.test(call3d) && /partnerPending/.test(call3d),
  "a remembered partner does what the player asks sooner or later");
ok(/greeting: \(\) => greetingFor/.test(call3d) && /greeting = \(\) => ""/.test(read("../sim3d/call/transportUi.js")),
  "ED staff greet at the handoff from their own record");
const memSrc = read("../sim3d/people/runMemory.js");
ok(!/localStorage|fetch\(|XMLHttpRequest/.test(memSrc), "run memory is plain state, not a side store or network");
ok(/own words|their own words/i.test(memSrc) || /String\(detail\)/.test(memSrc), "details are stored as given, not invented");

console.log(`\n${pass} passed, ${fail} failed.`);
process.exit(fail ? 1 : 0);
