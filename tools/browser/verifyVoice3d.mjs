// verifyVoice3d.mjs: voice commands in a 3D call, in a real page. The words are handed to the
// command router, as hold to talk and hands-free do; no microphone or speech model is needed.
//   PROXIMATE_URL=http://localhost:5395 node tools/browser/verifyVoice3d.mjs
import { chromium } from "playwright";

const url = (process.env.PROXIMATE_URL || "http://localhost:5395") + "/sim3d-pad.html?map=slice&cars=0&dispatch=0&timescale=4";
const browser = await chromium.launch({ headless: !process.env.HEADED, executablePath: process.env.PROXIMATE_CHROMIUM || undefined,
  args: ["--use-gl=swiftshader", "--enable-unsafe-swiftshader"] });
const page = await browser.newPage({ viewport: { width: 1100, height: 700 } });
let failed = 0;
const check = (n, ok, extra = "") => { console.log(`${ok ? "PASS" : "FAIL"} ${n} ${extra}`); if (!ok) failed++; };
const errors = [];
page.on("pageerror", (e) => errors.push(String(e)));
// A stand-in for the browser's speech recognition, so hands-free can be driven with words.
await page.addInitScript(() => {
  window.__rec = null;
  window.SpeechRecognition = class {
    start() { window.__rec = this; this.onstart?.(); }
    abort() { window.__rec = null; }
    hear(text) { this.onresult?.({ resultIndex: 0, results: [[{ transcript: text }]] }); }
  };
});
await page.goto(url);
await page.waitForFunction(() => window.__proximate3d?.scenePeople?.patient && window.__proximate3d.call.state.phase !== "available", null, { timeout: 200000 });
await page.keyboard.press("KeyF");
await page.waitForFunction(() => window.__proximate3d.foot.active, null, { timeout: 30000 });
const beside = () => page.evaluate(() => {
  const b = window.__proximate3d, at = b.scenePeople.patient.joints.Spine.getAbsolutePosition();
  b.foot.enter({ x: at.x + 0.9, y: at.y - 0.1, z: at.z }, -Math.PI / 2);
  b.foot.pitch = -0.6;
  b.bagsDown(at.x + 0.9, at.z + 0.6, at.y - 0.1);
  b.partnerMover.place(at.x - 1, at.z, Math.PI / 2); // skip the walk up the stairs
});
const say = (text, opts) => page.evaluate(([t, o]) => window.__proximate3d.voiceCmd.heard(t, o), [text, opts]);
const feed = () => page.evaluate(() => document.querySelector("[data-scene-feed]")?.innerText ?? "");

await beside();
await page.waitForTimeout(1500);
await page.mouse.click(550, 350);
check("a command for your own hands is taken", await say("give naloxone"));
check("it asks first", (await page.locator("[data-voice-confirm]").count()) === 1, await feed());
await page.screenshot({ path: "/tmp/voice-confirm.png" });
await page.keyboard.press("KeyN");
check("N denies", (await page.locator("[data-voice-confirm]").count()) === 0 && (await feed()).includes("Standing down"));
await say("put on gloves");
await say("do a penlight pupils check");
await page.evaluate(() => window.__proximate3d.voiceCmd.heard("confirm"));
await page.waitForTimeout(5000);
check("confirm does the action", /pupil/i.test(await feed()), await feed());

// The partner: order by name.
const near = await page.waitForFunction(() => {
  const b = window.__proximate3d, at = b.scenePeople.patient.joints.Spine.getAbsolutePosition();
  return Math.hypot(b.partnerMover.position.x - at.x, b.partnerMover.position.z - at.z) < 4;
}, null, { timeout: 120000 }).then(() => true, () => false);
check("the partner reaches the patient", near);
const name = await page.evaluate(() => window.__proximate3d.partner.name);
check("an order by name is taken", await say(`${name}, check his blood sugar`));
await page.waitForTimeout(1000);
const job = await page.evaluate(() => window.__proximate3d.partner.job?.task.id ?? null);
check("the partner is doing it", job === "glucoseCheck", `${job} | ${await feed()}`);
await say(`${name}, stop`);
await page.waitForTimeout(500);
check("stop calls it off", (await page.evaluate(() => window.__proximate3d.partner.job)) === null);
check("ordinary talk is not a command", !(await say("what did you take tonight")));
// Hands-free: off until the setting is on, shut while the game is paused.
const listening = () => page.evaluate(() => !!window.__rec);
check("the microphone is shut until asked for", !(await listening()));
await page.evaluate(() => window.__proximate3d.settings.set("handsFreeVoice", true));
const opens = await page.waitForFunction(() => window.__rec, null, { timeout: 30000 }).then(() => true, () => false);
check("the setting opens it", opens && (await page.locator("[data-voice-listening]").count()) === 1);
await page.evaluate(() => window.__rec.hear("give naloxone"));
check("an open microphone takes a command", (await page.locator("[data-voice-confirm]").count()) === 1);
await page.evaluate(() => window.__rec.hear("deny"));
check("and its answer", (await page.locator("[data-voice-confirm]").count()) === 0);
await page.keyboard.press("Escape");
const shut = await page.waitForFunction(() => !window.__rec, null, { timeout: 30000 }).then(() => true, () => false);
check("pausing shuts it", shut);
check("no page errors", errors.length === 0, errors.join(" | "));
await browser.close();
process.exit(failed ? 1 : 0);
