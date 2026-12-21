// shotHair.mjs: the character screen's player model, head and shoulders from the front, side, back and
// three-quarter back, for each hair style named (HAIR=a,b), on body BODY (f).
//   PROXIMATE_URL=http://localhost:5395 SHOTS=/tmp/shots HAIR=longstraight node tools/browser/shotHair.mjs
import { chromium } from "playwright";

const BASE = (process.env.PROXIMATE_URL || "http://localhost:5395") + "/sim3d-pad.html?customize&map=slice&cars=0&dispatch=0";
const SHOTS = process.env.SHOTS || ".";
const browser = await chromium.launch({ headless: !process.env.HEADED, executablePath: process.env.PROXIMATE_CHROMIUM || undefined,
  args: ["--use-gl=angle", "--use-angle=metal", "--ignore-gpu-blocklist"] });
const page = await browser.newPage({ viewport: { width: 1000, height: 800 } });
const errors = [];
page.on("pageerror", (e) => errors.push(String(e)));
page.on("console", (m) => { if (m.type() === "error") errors.push(m.text()); });
await page.goto(BASE);
await page.waitForFunction(() => window.__proximateCustomize?.swing, null, { timeout: 120000 });
for (const hair of (process.env.HAIR || "longstraight").split(",")) {
  await page.evaluate(async ([hair, body, outfit]) => {
    const c = window.__proximateCustomize;
    Object.assign(c.look, { hair, body }, outfit ? { outfit } : {});
    await c.show();
  }, [hair, process.env.BODY || "f", process.env.OUTFIT || ""]);
  await page.waitForTimeout(1500);
  for (const [view, a] of [["front", Math.PI / 2 - 0.26], ["side", Math.PI / 2 - 1.4], ["back", -Math.PI / 2 - 0.26], ["three", -Math.PI / 2 + 0.9]]) {
    await page.evaluate(([a, R, TY]) => {
      const c = window.__proximateCustomize.cam;
      c.alpha = a; c.beta = 1.45; c.radius = R; c.target.set(0, Number(TY), 0);
    }, [a, Number(process.env.R || 1.05), process.env.TY || "1.5"]);
    await page.waitForTimeout(700);
    await page.screenshot({ path: `${SHOTS}/${hair}_${view}.png`, clip: { x: 0, y: 0, width: 700, height: 800 } });
  }
}
console.log(errors.length ? `errors: ${errors.slice(0, 5).join(" | ")}` : "no page errors");
await browser.close();
