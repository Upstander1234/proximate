// verifySliceScene.mjs: the 3D slice scene with real input. Gets out of the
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
  P.kit.setDown(mid.x - 0.9, mid.z + 0.6);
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

// Naloxone is worked by hand: the same moves the mouse makes (verifyNaloxone3d does it with a real mouse).
const spray = () => pg.evaluate(async () => {
  const s = window.__proximate3d.sceneUi, h = s.hands3d; s.run("narcan"); const m = h.moves;
  m.grip(true); for (let i = 0; i < 60; i++) m.drag(6, 8, 1 / 60); m.grip(true); for (let i = 0; i < 30; i++) m.drag(0, -8, 1 / 60);
  m.drag((-0.009 - m.state.x) / 0.00022, m.state.y / 0.00022, 1); m.grip(true); for (let i = 0; i < 80; i++) m.tick(1 / 60); h.press(); h.end();
});

const before = await read();
await pg.evaluate(() => window.__proximate3d.kit.stow());
await act("narcan");
await pg.keyboard.press("Escape");
await pg.mouse.move(500, 320);
check("nothing from the kit can be used while the bag is in the truck", await pg.evaluate(() => !window.__proximate3d.patientRt.state.doses.some((d) => /naloxone/.test(d.id))));
await pg.evaluate(() => { const P = window.__proximate3d, p = P.scenePeople.patient.root.getAbsolutePosition(); P.kit.setDown(p.x - 0.9, p.z + 0.9); });
await act("rouse");
await act("pupils");
await act("ox");
await pg.waitForTimeout(2500);
const ox0 = await oxText();
const log0 = await pg.evaluate(() => window.__proximate3d.call.log.map((e) => e.text));
check("unresponsive before naloxone: eyes closed", !before.eyesOpen && before.cons !== "awake", before.cons);
check("tap and shout reports no response", log0.includes("No response."));
check("penlight finds pinpoint pupils", log0.some((l) => /pinpoint/.test(l)), log0.find((l) => /Pupils/.test(l)));
check("oximeter shows a reading after acquiring", /SpO2 \d+%/.test(ox0), ox0);
await spray();
// About 6 sim minutes at 10x.
await pg.waitForTimeout(40000);
const after = await read();
const ox1 = await oxText();
check("naloxone wakes him (engine): eyes open", after.eyesOpen && after.cons === "awake", `${after.cons} at t=${after.t}`);
check("pupils widen on the body", after.pupilMm > before.pupilMm + 0.8, `${before.pupilMm.toFixed(1)} -> ${after.pupilMm.toFixed(1)} mm`);
const sp = (t) => Number(/SpO2 (\d+)/.exec(t)?.[1] ?? NaN);
check("oximeter reading rises", sp(ox1) > sp(ox0), `${ox0} -> ${ox1}`);
check("no page errors", errs.length === 0, errs.slice(0, 2).join(" | "));
console.log(`${pass} passed, ${fail} failed`);
await b.close();
process.exit(fail ? 1 : 0);
