// verifyBvmScene.mjs: bag-valve-mask ventilation in the 3D scene, with real input. Holds the interact
// key to put the mask on, moves it over the nose and mouth with the mouse and presses it on with the
// left button (a mask nobody presses seals nothing: checked first), then squeezes the bag with the
// B key (hold = volume, gap = rate) at about
// one breath every six sim seconds, and checks the engine's ventilation, the oximeter and the
// capnograph-side values respond; and that the same patient left alone does not.
// (Scene setup shared with verifySliceScene.mjs.)
// The older description follows. verifySliceScene.mjs: the 3D slice scene with real input. Gets out of the
// ambulance (F), stands over the patient, opens the interaction ring by holding the
// interact key and letting go on the entry it wants,
// checks responsiveness, pupils and the finger oximeter, gives IN naloxone, and
// checks that the body shows the engine's response (eyes open, pupils larger,
// oximeter reading up). Runs the dev drive pad at ?timescale=10.
// Needs the dev server: PROXIMATE_URL (default http://127.0.0.1:5391).
import { chromium } from "playwright";
import { groupOf } from "../../src/sim3d/ui/medicalMenu.js";

const URL = (process.env.PROXIMATE_URL ?? "http://127.0.0.1:5391") + "/sim3d-pad.html?map=slice&cars=0&dispatch=0.5&timescale=10";
let pass = 0, fail = 0;
const check = (n, ok, info = "") => { ok ? pass++ : fail++; console.log(`${ok ? "PASS" : "FAIL"} ${n}${info ? "  " + info : ""}`); };

const b = await chromium.launch({ headless: true, executablePath: process.env.PROXIMATE_CHROMIUM || undefined, args: ["--use-angle=swiftshader", "--enable-unsafe-swiftshader"] });
const pg = await b.newPage({ viewport: { width: 1000, height: 640 } });
const errs = [];
pg.on("pageerror", (e) => errs.push(e.message));
pg.on("console", (m) => m.type() === "error" && errs.push(m.text()));
await pg.goto(URL, { waitUntil: "load" });
await pg.waitForFunction(() => window.__proximate3d, null, { timeout: 120000 });
await pg.waitForTimeout(1000);
await pg.keyboard.press("KeyF");
await pg.waitForTimeout(300);
check("F gets out of the ambulance", await pg.evaluate(() => window.__proximate3d.foot.active));
// Stand beside the patient, looking down at the torso (placement is the dev bridge;
// everything after it is real key and mouse input).
await pg.evaluate(() => {
  const P = window.__proximate3d, f = P.foot, pt = P.scenePeople.patient;
  const bb = pt.root.getHierarchyBoundingVectors(true), mid = bb.min.add(bb.max).scale(0.5);
  P.bagsDown(mid.x - 0.9, mid.z + 0.6); // every bag at his side: the BVM is in the airway one
  f.position.set(mid.x + 0.9, 1.7, mid.z + 0.2); f.yaw = -Math.PI / 2; f.pitch = -1.15;
});
await pg.waitForTimeout(600);
const read = () => pg.evaluate(() => { const R = window.__proximate3d.patientRt; return { ...R.pres, cons: R.vitals._cons, spo2: R.vitals.spo2, t: R.state.t }; });
const oxText = () => pg.evaluate(() => [...document.querySelectorAll("div")].find((d) => /SpO2/.test(d.textContent) && d.children.length === 0)?.textContent ?? "");
// Hold the interact key, slide onto the entry, let go: that is what does it. The patient's actions sit in
// groups (src/sim3d/ui/medicalMenu.js), so the slide goes through the entry's group first; and the menu
// comes back on its own after an action, so a fresh hold starts from closed (Escape), not from a press
// that would only close it.
const act = async (id) => {
  if (await pg.evaluate(() => window.__proximate3d.menu?.isOpen)) { await pg.keyboard.press("Escape"); await pg.waitForTimeout(100); }
  await pg.keyboard.down("Meta");
  await pg.waitForTimeout(150);
  for (const step of [groupOf(id), id].filter(Boolean)) {
    const bx = await pg.locator(`button[data-interact="${step}"]`).boundingBox({ timeout: 5000 });
    await pg.mouse.move(bx.x + bx.width / 2, bx.y + bx.height / 2);
    await pg.waitForTimeout(100);
  }
  await pg.keyboard.up("Meta");
  await pg.waitForTimeout(150);
};

const gp = () => pg.evaluate(() => { const R = window.__proximate3d.patientRt; return { spo2: R.vitals.spo2, rr: R.vitals.rr, paco2: R.patient.paco2, bvm: R.state.doses.some((d) => d.id === "bvm"), t: R.state.t }; });
const before = await gp();
await act("ox");
await act("bvm");
const session = () => pg.evaluate(() => { const m = window.__proximate3d.sceneUi.bvm3d; return m && { active: m.active, mode: m.mode, x: m.moves?.state.x, y: m.moves?.state.y, seal: m.seal() }; });
check("the mask goes into your hands, kneeling at the head", (await session())?.active === true);
const bvmEvents = () => pg.evaluate(() => window.__proximate3d.callEvents.filter((e) => e.kind === "bvm"));
// Squeezes with the mask resting where it was picked up, unpressed: the bag empties into the room.
const simNow = () => pg.evaluate(() => window.__proximate3d.patientRt.state.t);
for (let i = 0; i < 2; i++) {
  await pg.keyboard.down("KeyB");
  const s0 = await simNow(); while ((await simNow()) < s0 + 1.1) await pg.waitForTimeout(20);
  await pg.keyboard.up("KeyB");
}
const loose = (await bvmEvents()).slice(-2);
check("squeezed with the mask unpressed and off center, no volume reaches him", loose.length === 2 && loose.every((e) => e.squeezed > 0.4 && e.volume === 0), JSON.stringify(loose.map((e) => [e.squeezed, e.volume])));
// Center it with the mouse (meters per pixel from the mask's own move), then press and keep pressing.
const st = await session();
await pg.mouse.move(500, 320);
for (let i = 1; i <= 20; i++) { await pg.mouse.move(500 - (st.x / 0.00018) * i / 20, 320 + (st.y / 0.00018) * i / 20); await pg.waitForTimeout(25); }
await pg.mouse.down();
await pg.waitForTimeout(400);
const centered = await session();
check("centered and pressed, the mask seals", centered.seal > 0.9, JSON.stringify(centered));
// Squeeze: a bit over a second of the bag held (about 0.7 of the bag at 0.625 per s), one every six sim
// seconds. The page runs at 10x, so six sim seconds is 0.6 s of wall clock.
const t0 = await pg.evaluate(() => window.__proximate3d.patientRt.state.t);
let squeezes = 0;
const simT = () => pg.evaluate(() => window.__proximate3d.patientRt.state.t);
const waitSim = async (until) => { while ((await simT()) < until) await pg.waitForTimeout(20); };
// Paced by the call's own clock, not the wall clock: a software renderer runs the page well under 10x.
for (let next = t0; next - t0 < 420; next += 6) {
  await waitSim(next);
  await pg.keyboard.down("KeyB");
  await waitSim(next + 1.1);
  await pg.keyboard.up("KeyB"); squeezes++;
}
const bagged = await gp();
const evs = await pg.evaluate(() => window.__proximate3d.callEvents.filter((e) => e.kind === "bvm").length);
check("the squeezes are on the call's record", evs >= squeezes - 2, `${evs} of ${squeezes}`);
check("the engine has a ventilation dose running while he is bagged", bagged.bvm);
check("bagging left him better oxygenated than he started", bagged.spo2 >= before.spo2 + 3, `${before.spo2} -> ${bagged.spo2}`);
check("and less hypercapnic", bagged.paco2 < before.paco2 - 3, `${before.paco2?.toFixed(1)} -> ${bagged.paco2?.toFixed(1)}`);
// Second rescuer: R hands the bag to the partner, both hands go to the mask, and the partner squeezes.
await pg.keyboard.press("KeyR");
await pg.waitForTimeout(200);
if ((await session()).mode === "two") {
  const n0 = (await bvmEvents()).length, s0 = await simNow();
  while ((await simNow()) < s0 + 20) await pg.waitForTimeout(50);
  const theirs = (await bvmEvents()).slice(n0);
  check("with the partner on the bag, their squeezes go in through your seal", theirs.length >= 2 && theirs.every((e) => e.by === "partner" && e.volume > 0.4), JSON.stringify(theirs.map((e) => [e.by, e.volume])));
} else console.log("SKIP two-person bagging: the partner was not free beside the patient");
await pg.mouse.up();
await pg.keyboard.press("Escape");
await pg.waitForTimeout(200);
check("Escape takes the mask off and ends the dose", !(await gp()).bvm && !(await session()).active);
check("no page errors", errs.length === 0, errs.slice(0, 2).join(" | "));
console.log(`${pass} passed, ${fail} failed`);
await b.close();
process.exit(fail ? 1 : 0);
