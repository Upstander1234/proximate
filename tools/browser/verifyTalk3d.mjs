// verifyTalk3d.mjs: in a 3D call, scripted answers are spoken from the recordings, an unscripted
// question goes to the player's own server (a stub here), generated speech works, and holding V turns
// speech into a question. Needs the dev server, and the network once for the voice and speech models.
//   PROXIMATE_URL=http://localhost:5395 WAV=question.wav node tools/browser/verifyTalk3d.mjs
// WAV is a recording of "Do you have any allergies?" used as the microphone.
import { readFileSync } from "node:fs";
import http from "node:http";
import { chromium } from "playwright";

let asked = [];
const stub = http.createServer((req, res) => {
  res.setHeader("access-control-allow-origin", "*");
  res.setHeader("access-control-allow-headers", "*");
  if (req.method === "OPTIONS") return res.end();
  let body = ""; req.on("data", (d) => (body += d));
  req.on("end", () => {
    asked.push({ auth: req.headers.authorization, body: JSON.parse(body) });
    res.setHeader("content-type", "application/json");
    res.end(JSON.stringify({ choices: [{ message: { content: '{"reply":"A dog? No, just me here.","facts":[]}' } }] }));
  });
});
await new Promise((r) => stub.listen(8791, r));

const url = (process.env.PROXIMATE_URL || "http://localhost:5395") + "/sim3d-pad.html?map=slice&cars=0&dispatch=0&timescale=4&scen=panicAttackHyperventilation";
const browser = await chromium.launch({ headless: !process.env.HEADED, args: ["--use-gl=swiftshader", "--enable-unsafe-swiftshader", "--autoplay-policy=no-user-gesture-required"] });
const context = await browser.newContext({ viewport: { width: 1100, height: 700 } });
// A headless browser on a Mac never gets a microphone, so the recording is played into a stream of its own.
if (process.env.WAV) await context.addInitScript((wav) => {
  navigator.mediaDevices.getUserMedia = async () => {
    const ctx = new AudioContext(), out = ctx.createMediaStreamDestination();
    const src = ctx.createBufferSource();
    src.buffer = await ctx.decodeAudioData(Uint8Array.from(atob(wav), (c) => c.charCodeAt(0)).buffer);
    src.connect(out); src.start(ctx.currentTime + 0.3);
    return out.stream;
  };
}, readFileSync(process.env.WAV).toString("base64"));
const page = await context.newPage();
let failed = 0;
const check = (n, ok, extra = "") => { console.log(`${ok ? "PASS" : "FAIL"} ${n} ${extra}`); if (!ok) failed++; };
const errors = [];
page.on("pageerror", (e) => errors.push(String(e)));
page.on("console", (m) => { if (m.type() === "warning" || m.type() === "error") console.log("  page:", m.text().slice(0, 200)); });
await page.goto(url);
await page.waitForFunction(() => window.__proximate3d?.scenePeople?.patient && window.__proximate3d.call.state.phase !== "available", null, { timeout: 200000 });
await page.keyboard.press("KeyF");
await page.waitForFunction(() => window.__proximate3d.foot.active, null, { timeout: 30000 });
await page.evaluate(() => {
  const b = window.__proximate3d, at = b.scenePeople.patient.root.getAbsolutePosition();
  b.foot.enter({ x: at.x + 1, z: at.z }, -Math.PI / 2);
  b.foot.pitch = -0.5;
});
const stats = () => page.evaluate(() => ({ ...window.__proximate3d.voice.speaker.stats }));
const feed = () => page.evaluate(() => document.body.innerText);
const ask = (q) => page.evaluate((t) => window.__proximate3d.sceneUi.ask(t).pending, q);

await page.mouse.click(550, 350);
await ask("Do you have any allergies?");
await page.waitForTimeout(3000);
let s = await stats();
check("a scripted answer plays from a recording", s.bank > 0 && s.played > 0, JSON.stringify(s));

await page.evaluate(() => { const a = window.__proximate3d.ai; a.set("provider", "server"); a.set("serverUrl", "http://localhost:8791/v1"); a.set("serverKey", "k123"); });
await ask("Do you have a dog?");
check("an unscripted question goes to the player's server", asked.length === 1 && asked[0].auth === "Bearer k123" && /Facts:/.test(asked[0].body.messages[0].content));
check("its answer is shown", (await feed()).includes("A dog? No, just me here."), await page.evaluate(() => window.__proximate3d.voice.lastWhy ?? ""));
const gen = await page.waitForFunction(() => window.__proximate3d.voice.speaker.stats.generated > 0, null, { timeout: 180000 }).then(() => true, () => false);
s = await stats();
check("a line nobody recorded is generated in the browser", gen, JSON.stringify(s));

if (process.env.WAV) {
  const before = (await feed()).split("YOU:").length;
  await page.keyboard.down("KeyV");
  await page.waitForTimeout(4500);
  await page.keyboard.up("KeyV");
  const heard = await page.waitForFunction((n) => document.body.innerText.split("YOU:").length > n, before, { timeout: 180000 }).then(() => true, () => false);
  const line = (await feed()).split("YOU:").pop().split("\n")[0];
  check("holding V asks what was said", heard && /allerg/i.test(line), `${line} | sign: ${await page.locator("[data-mic-sign]").textContent()}`);
}
// The partner: talked to, not only ordered.
await page.evaluate(() => window.__proximate3d.talk.show({ id: "partner", name: "Sam" }));
await page.locator("[data-talk-box] input").fill("What do you think?");
await page.locator("[data-talk-box] input").press("Enter");
await page.locator("[data-talk-box] input").press("Escape");
await page.waitForTimeout(500);
check("the partner answers with an idea", /SAM: ".*\?"/.test(await feed()));

await page.keyboard.press("Escape");
await page.getByRole("button", { name: "Settings" }).click();
await page.locator('[data-ai="claudeKey"]').count();
await page.locator('[data-ai="provider"]').selectOption("anthropic");
const key = page.locator('[data-ai="claudeKey"]');
await key.click();
await key.pressSequentially("sk-cvfjk");
check("typing a key does nothing in the game", (await key.inputValue()) === "sk-cvfjk" && await page.evaluate(() => window.__proximate3d.foot.active && window.__proximate3d.pause.open));
if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/talk-settings.png` });
check("no page errors", !errors.length, errors.join(" | "));
await browser.close();
stub.close();
process.exit(failed ? 1 : 0);
