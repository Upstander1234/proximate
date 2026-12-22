// verifyMedicalMenu3d.mjs: the medical menu in a real browser (src/sim3d/ui/medicalMenu.js over
// src/sim3d/ui/interact.js). The patient ring opens on the groups rather than on every action at
// once, a group opens as the mouse reaches it, an instantaneous action brings the menu back with
// that group still showing, and an action that puts a device in the player's hands keeps the menu
// away until the session lets go.
//
// NEVER RUN. Playwright could not be installed where this was written, so this file has not been
// executed once and nothing in it counts as passing. Run it against the dev server:
//   PROXIMATE_URL=http://127.0.0.1:5391 node tools/browser/verifyMedicalMenu3d.mjs
import { chromium } from "playwright";

const URL = (process.env.PROXIMATE_URL ?? "http://127.0.0.1:5391") + "/sim3d-pad.html?map=slice&cars=0&dispatch=1";
let pass = 0, fail = 0;
const check = (n, ok, info = "") => { ok ? pass++ : fail++; console.log(`${ok ? "PASS" : "FAIL"} ${n}${info ? "  " + info : ""}`); };

const b = await chromium.launch({ headless: true, executablePath: process.env.PROXIMATE_CHROMIUM || undefined, args: ["--use-angle=swiftshader", "--enable-unsafe-swiftshader"] });
const pg = await b.newPage({ viewport: { width: 1200, height: 760 } });
const errs = [];
pg.on("pageerror", (e) => errs.push(e.message));
pg.on("console", (m) => m.type() === "error" && errs.push(m.text()));
await pg.goto(URL, { waitUntil: "load" });
await pg.waitForFunction(() => window.__proximate3d?.sceneUi && window.__proximate3d?.scenePeople?.patient, null, { timeout: 240000 });

const M = () => pg.evaluate(() => { const m = window.__proximate3d.menu; return { open: m.isOpen, held: m.isHeld, labels: m.labels(), on: m.highlighted }; });
const feed = () => pg.evaluate(() => window.__proximate3d.call.log.slice(-3).map((l) => l.text).join(" | "));
// On foot, kneeling distance from the patient, crosshair on him.
await pg.keyboard.press("KeyF");
await pg.waitForFunction(() => window.__proximate3d.foot.active, null, { timeout: 30000 });
await pg.evaluate(() => {
  const d = window.__proximate3d, at = d.scenePeople.patient.joints.Spine.getAbsolutePosition();
  d.foot.enter({ x: at.x + 1.0, z: at.z }, -Math.PI / 2);
  d.kit.setDown(at.x + 0.9, at.z + 0.6, d.scenePeople.patient.root.position.y);
});
await pg.waitForTimeout(600);

const hold = async () => { if ((await M()).open) await pg.keyboard.press("Escape"); await pg.keyboard.down("Meta"); await pg.waitForTimeout(150); };
const letGo = async () => { await pg.keyboard.up("Meta"); await pg.waitForTimeout(350); };
const onto = async (id) => {
  const bx = await pg.locator(`button[data-interact="${id}"]`).boundingBox({ timeout: 4000 }).catch(() => null);
  if (!bx) return false;
  await pg.mouse.move(bx.x + bx.width / 2, bx.y + bx.height / 2);
  await pg.waitForTimeout(120);
  return true;
};

await hold();
const ring = await M();
check("the patient ring opens on the groups", ring.open && ["Responsiveness and exam", "Airway", "Breathing", "Circulation", "Medications"].every((g) => ring.labels.includes(g)), ring.labels.join(" | "));
check("and not on every action at once", !ring.labels.includes("Penlight: pupils"), ring.labels.join(" | "));
check("the airway group opens as the mouse reaches it", await onto("med_airway") && (await M()).labels.includes("Suction the airway"));
check("a size inside it is still one slide away", await onto("adjunct") && (await M()).labels.some((l) => /Oral airway, size/.test(l)));
await pg.keyboard.press("Escape");
await letGo();

// An instantaneous action: the menu comes back with its own group showing.
await hold();
await onto("med_exam");
await onto("pupils");
await letGo();
check("the action was taken", /pupil|reactive|Equal/i.test(await feed()), await feed());
await pg.waitForTimeout(400);
const back = await M();
check("the menu came back", back.open === true && back.held === false, back.labels.join(" | "));
check("and came back where it was", back.labels.includes("Tap shoulders and shout"), back.labels.join(" | "));
await pg.keyboard.press("Escape");

// An action that hands the player a device: the menu stays away until it goes down.
await hold();
await onto("med_meds");
await onto("narcan");
await letGo();
check("the naloxone device is in the player's hands", await pg.evaluate(() => window.__proximate3d.sceneUi.hands3d.active === true));
await pg.waitForTimeout(900);
check("the menu stays away while the hands are busy", (await M()).open === false);
await pg.keyboard.press("Escape");                   // puts the device down
await pg.waitForTimeout(500);
const after = await M();
check("and comes back when the session ends, in Medications", after.open === true && after.labels.includes("Naloxone 4 mg intranasal"), after.labels.join(" | "));
await pg.keyboard.press("Escape");

check("no page errors", errs.length === 0, errs.slice(0, 2).join(" | "));
console.log(`${pass} passed, ${fail} failed`);
await b.close();
process.exit(fail ? 1 : 0);
