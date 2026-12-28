// verifyCallLoop.mjs: one call end to end in the 3D scene. The player works on the
// patient, the partner drives to the hospital, the bay screen offers the report, the
// report carries only what was measured, given or seen, and the debrief closes the
// call. Runs the dev page at ?timescale=8.
// Every wait is on the game's own state, never on wall time: a headless browser draws a few
// frames a second, so a fixed sleep covers far less sim time than it does on a real machine.
// Needs the dev server: PROXIMATE_URL (default http://127.0.0.1:5391).
import { chromium } from "playwright";

const URL = (process.env.PROXIMATE_URL ?? "http://127.0.0.1:5391") + "/sim3d-pad.html?map=slice&cars=0&dispatch=999&timescale=8";
let pass = 0, fail = 0;
const check = (n, ok, info = "") => { ok ? pass++ : fail++; console.log(`${ok ? "PASS" : "FAIL"} ${n}${info ? "  " + info : ""}`); };

const b = await chromium.launch({ headless: true, executablePath: process.env.PROXIMATE_CHROMIUM || undefined, args: ["--use-angle=swiftshader", "--enable-unsafe-swiftshader"] });
const pg = await b.newPage({ viewport: { width: 1000, height: 640 } });
const errs = [];
pg.on("pageerror", (e) => errs.push(e.message));
pg.on("console", (m) => m.type() === "error" && errs.push(m.text()));
await pg.goto(URL, { waitUntil: "load" });
await pg.waitForFunction(() => window.__proximate3d?.transportUi, null, { timeout: 180000 });
await pg.waitForTimeout(1500);
const LONG = { timeout: 600000, polling: 200 };
const until = (fn, arg) => pg.waitForFunction(fn, arg, LONG);

// Phase 4 gate (proposal 10): physiology runs continuously from dispatch to handoff with no reset. A sampler
// in the page records the patient's clock and body every 100 ms of wall time for the whole call; the end of
// the test asserts the clock never went backward, the body is the same object throughout, and the engine's
// own state (blood volume, a dose given) was never replaced by a fresh patient.
await pg.evaluate(() => {
  const R = window.__proximate3d.patientRt, first = R.patient;
  const samples = [];
  window.__continuity = { samples, first };
  setInterval(() => samples.push({ t: R.state.t, same: R.patient === first, doses: R.state.doses.length, phase: window.__proximate3d.transport.state.phase }), 100);
});

// A report cannot be given before the ambulance is at a hospital.
check("no handoff before arrival", await pg.evaluate(() => window.__proximate3d.transport.giveHandoff(0, "early") === false
  && window.__proximate3d.transport.report === null));
check("no bay screen while still on scene", await pg.evaluate(() => window.__proximate3d.transportUi.screen) === null);

// Take the call: the patient's physiology runs from dispatch onward, so nothing can
// be measured before it. P is the dev page's "dispatch now".
await pg.keyboard.press("KeyP");
await pg.waitForFunction(() => window.__proximate3d.call.state.phase !== "available", null, { timeout: 30000 });
await pg.waitForTimeout(500);

// Walk up to the patient: on foot, a step to one side. Nothing is done to them from the cab.
await pg.evaluate(() => {
  const d = window.__proximate3d, p = d.scenePeople.patient.root.getAbsolutePosition();
  d.foot.enter({ x: p.x + 1, z: p.z }, -Math.PI / 2);
});

// Work the patient: the same action handlers the on-scene menu runs. An assessment holds the
// player's hands for its own sim seconds (call/examTime.js) and a second one started meanwhile
// is refused, so each is waited out before the next.
const act = async (id) => {
  const n = await pg.evaluate((id) => { const d = window.__proximate3d, n = d.callEvents.length; d.sceneUi.run(id); return n; }, id);
  await until((n) => window.__proximate3d.callEvents.length > n, n);
};
await act("rouse"); await act("pupils"); await act("ox");
await until(() => !!window.__proximate3d.sceneUi.observed().spo2);
// Naloxone is worked by hand: the same moves the mouse makes (verifyNaloxone3d does it with a real
// mouse): open the carton, draw the card out, peel it, lift the device, seat it and press.
await pg.evaluate(() => {
  const s = window.__proximate3d.sceneUi; s.run("narcan");
  const h = s.hands3d, m = h.moves;
  const pull = (dx, dy, n) => { m.grip(true); for (let i = 0; i < n; i++) m.drag(dx, dy, 1 / 60); m.grip(false); };
  pull(0, -8, 20); pull(0, -9, 32); pull(6, 8, 60); pull(0, -9, 24);
  m.drag((-0.009 - m.state.x) / 0.00022, m.state.y / 0.00022, 1); m.grip(true); for (let i = 0; i < 80; i++) m.tick(1 / 60); h.press(); h.end();
});
const rec = await pg.evaluate(() => ({
  kinds: window.__proximate3d.callEvents.map((e) => e.kind),
  measured: Object.keys(window.__proximate3d.sceneUi.observed()),
}));
check("the record holds the findings, the device and the dose",
  rec.kinds.filter((k) => k === "finding").length === 2 && rec.kinds.includes("attach") && rec.kinds.includes("dose"),
  rec.kinds.join(","));
check("the oximeter wrote the only measured vitals", rec.measured.sort().join(",") === "pr,spo2", rec.measured.join(","));

// The ambulance does not leave the scene without the patient on board.
await pg.keyboard.press("KeyO");
check("the truck will not leave with the patient still on the floor",
  await pg.evaluate(() => window.__proximate3d.partnerDriver === null && window.__proximate3d.transport.state.phase === "scene"));

// Load the patient: out to the back of the truck, cot out, patient on it, strapped,
// rails up, raised to the floor height, then rolled in.
// Stands the player at a point, on foot.
const standAt = (x, z) => pg.evaluate(([x, z]) => window.__proximate3d.foot.enter({ x, z }, 0), [x, z]);
const rear = await pg.evaluate(() => { const r = window.__proximate3d.rearPoint(); return { x: r.x, z: r.z }; });
await pg.evaluate(() => window.__proximate3d.doors.set(["rearDriver", "rearCurb"], true));
await standAt(rear.x, rear.z);
await pg.evaluate(() => window.__proximate3d.cotAction("KeyU"));
await until(() => window.__proximate3d.cot.state.site === "ground" && !window.__proximate3d.cot.state.moving);
// The cot goes to the patient and the player goes with it: it is only worked by someone at it.
const pt = await pg.evaluate(() => { const p = window.__proximate3d.scenePeople.patient.root.getAbsolutePosition(); return { x: p.x, z: p.z }; });
await pg.evaluate((p) => window.__proximate3d.cotView.place(p.x + 1, p.z), pt);
await standAt(pt.x + 1.6, pt.z);
check("the patient is moved onto the cot and strapped",
  await pg.evaluate(() => window.__proximate3d.cotAction("KeyG") === true && window.__proximate3d.cotAction("KeyT") === true));
await pg.evaluate((r) => window.__proximate3d.cotView.place(r.x, r.z), rear);
await standAt(rear.x, rear.z);
// The cot comes off the mount at floor height, so it goes straight back in.
await pg.evaluate(() => window.__proximate3d.doors.set(["rearDriver", "rearCurb"], true));
await pg.evaluate(() => window.__proximate3d.cotAction("KeyU"));
await until(() => window.__proximate3d.cot.state.site === "mount");
check("the patient is loaded on the cot", await pg.evaluate(() => !!window.__proximate3d.cot.state.patient));

// The patient went aboard when the cot locked in, not when the truck rolled.
const aboard = await pg.evaluate(() => ({ loadedAt: window.__proximate3d.transport.state.loadedAt, now: window.__proximate3d.clock.simTime }));
check("the patient is recorded aboard at the moment the cot locked in",
  aboard.loadedAt !== null && aboard.now - aboard.loadedAt >= 0 && aboard.loadedAt > 0, JSON.stringify(aboard));

// The partner drives to the hospital.
await pg.evaluate(() => window.__proximate3d.foot.exit());
await pg.keyboard.press("KeyO");
await until(() => ["atHospital", "handoff"].includes(window.__proximate3d.transport.state.phase));
const phase = await pg.evaluate(() => window.__proximate3d.transport.state.phase);
check("the drive ends at the hospital", phase === "atHospital", `phase ${phase}`);

// Where the hospital has a resuscitation room (map=slice does), the patient goes in first: cot out,
// beside the bed, rails, across. The report is given at the bedside.
check("no report before the patient is across", await pg.evaluate(() => window.__proximate3d.transportUi.screen) === null);
await until(() => !!window.__proximate3d.bayScene);
await pg.evaluate(() => { const d = window.__proximate3d; d.foot.enter({ x: d.rearPoint().x, z: d.rearPoint().z }, 0); d.doors.set(["rearDriver", "rearCurb"], true); d.cotAction("KeyU"); });
await until(() => window.__proximate3d.cot.state.site === "ground" && !window.__proximate3d.cot.state.moving);
await pg.evaluate(() => {
  const d = window.__proximate3d, bed = d.bayScene.bedView.host, yaw = bed.rotation.y;
  // The cot's side of the bed, 1.1 m from its middle, and the player at the cot's foot.
  const x = bed.position.x - 1.1 * Math.cos(yaw), z = bed.position.z + 1.1 * Math.sin(yaw);
  d.cotView.place(x, z, yaw);
  d.foot.enter({ x: x - 1.4 * Math.sin(yaw), z: z - 1.4 * Math.cos(yaw) }, yaw);
  d.cotAction("KeyT");   // straps off
  d.cotAction("KeyR");   // cot rails down
});
// Raise or lower the bed until the slide is taken; a refusal says why in the log.
for (let i = 0; i < 6; i++) {
  const moved = await pg.evaluate(() => {
    const d = window.__proximate3d, m = d.bedMove(), run = (id) => m.entries().find((e) => e.id === id).run();
    if (d.transport.bay.bed.state.rails === "up") run("bed_rails");
    return run("bed_slide");
  });
  if (moved) break;
  await pg.evaluate(() => { const d = window.__proximate3d; d.bedMove().entries().find((e) => e.id === (d.transport.bay.bed.height > 0.6 ? "bed_down" : "bed_up")).run(); });
  await until(() => !window.__proximate3d.transport.bay.bed.state.moving);
}
await until(() => window.__proximate3d.transport.state.onBedAt != null);
check("the patient is wheeled in and moved onto the bed", await pg.evaluate(() => window.__proximate3d.transport.state.patientAboard === false));

// The bay screen then opens by itself and offers the report.
await until(() => window.__proximate3d.transportUi.screen === "handoff");
const at = await pg.evaluate(() => ({ screen: window.__proximate3d.transportUi.screen, text: window.__proximate3d.transportUi.reportText,
  shown: document.querySelector("[data-transport-panel]")?.style.display }));
check("the bay screen opens on arrival", at.screen === "handoff" && at.shown === "block", `${at.screen} / ${at.shown}`);
const text = await pg.evaluate(() => window.__proximate3d.transportUi.reportText ?? "");
check("the report names the patient", /24 year old man/.test(text), text.split("\n")[0]);
check("the report carries the measured vitals", /spo2 \d+, taken \d+ s ago/.test(text) && /pr \d+/.test(text), text);
check("the report carries the dose", /naloxone_in 4 mg at \d+:\d\d/.test(text));
check("the report carries the findings", /Findings:/.test(text));
check("the report names the receiving hospital", /Receiving: /.test(text));
check("the report invents nothing that was never measured", !/sbp|dbp|etco2|temp/i.test(text));

// Give it, then close the call.
await pg.click("[data-transport-action]");
check("saying nothing is not a handover", await pg.evaluate(() => window.__proximate3d.transport.state.phase === "atHospital"));
await pg.fill("[data-transport-entry]", "Adult male, opioid overdose, naloxone 4 mg nasal, now breathing.");
await pg.click("[data-transport-action]");
await pg.waitForTimeout(400);
// Whatever the team asks back is left unanswered here; verifyBayAnswers.mjs covers answering.
while (await pg.evaluate(() => window.__proximate3d.transportUi.screen === "bay")) await pg.click("[data-transport-action]");
const deb = await pg.evaluate(() => ({ screen: window.__proximate3d.transportUi.screen, phase: window.__proximate3d.transport.state.phase,
  text: document.querySelector("[data-transport-panel] pre")?.textContent ?? "" }));
check("giving the report moves the call to handoff", deb.screen === "debrief" && deb.phase === "handoff", `${deb.screen} / ${deb.phase}`);
check("the debrief recounts the call in order", /Handoff given\./.test(deb.text) && /\d+:\d\d  You gave 4 mg of naloxone/.test(deb.text) && !/\b(dose|attach|finding) \w/.test(deb.text), deb.text.slice(0, 160));
check("the debrief times the gap between loading and rolling", /From loading to rolling took \d+ /.test(deb.text), (deb.text.match(/From loading to rolling took [^.]*/) ?? [""])[0]);
// Closing the debrief clears the call and opens the patient care report, then its review.
await pg.click("[data-transport-action]");
await until(() => window.__proximate3d.transportUi.screen === "chart");
check("closing the debrief clears the call and opens the care report",
  await pg.evaluate(() => window.__proximate3d.transport.state.phase === "cleared"));
await pg.fill("[data-transport-entry]", "Adult male found unresponsive. Naloxone 4 mg nasal given. Transported, report given to the ED team.");
await pg.click("[data-transport-action]");
await until(() => window.__proximate3d.transportUi.screen === "chartReview");
await pg.click("[data-transport-action]");
await until(() => window.__proximate3d.transportUi.screen === null);
const done = await pg.evaluate(() => ({ shown: document.querySelector("[data-transport-panel]")?.style.display }));
check("filing the report closes the last screen", done.shown === "none", JSON.stringify(done));
const cont = await pg.evaluate(() => window.__continuity.samples);
let backward = 0, lostDose = 0, swapped = 0;
for (let i = 1; i < cont.length; i++) {
  if (cont[i].t < cont[i - 1].t) backward++;
  if (cont[i].doses < cont[i - 1].doses) lostDose++;
}
for (const c of cont) if (!c.same) swapped++;
const phases = [...new Set(cont.map((c) => c.phase))];
check("physiology ran across every transition: the clock never went backward", backward === 0 && cont.length > 50, `${cont.length} samples, phases ${phases.join(" > ")}`);
check("the patient was the same body from dispatch to the bay", swapped === 0);
check("and the doses given were never dropped", lostDose === 0);
check("the call crossed more than one phase", phases.length >= 3, phases.join(" > "));
check("no page errors", errs.length === 0, errs.slice(0, 3).join(" | "));

console.log(`${pass} passed, ${fail} failed`);
await b.close();
process.exit(fail ? 1 : 0);
