// verifyDispatchRadio3d.mjs: the dispatch radio on a 3D call: the page arrives, the panel opens on X,
// the crew's copy and typed report go on the air and on the incident record.
// Needs the dev server: PROXIMATE_URL (default http://127.0.0.1:5391).
import { chromium } from "playwright";

const URL = (process.env.PROXIMATE_URL ?? "http://127.0.0.1:5391") + "/sim3d-pad.html?cars=0&dispatch=999&timescale=4";
let pass = 0, fail = 0;
const check = (n, ok, info = "") => { ok ? pass++ : fail++; console.log(`${ok ? "PASS" : "FAIL"} ${n}${info ? "  " + info : ""}`); };

const b = await chromium.launch({ headless: true, executablePath: process.env.PROXIMATE_CHROMIUM || undefined, args: ["--use-angle=swiftshader", "--enable-unsafe-swiftshader"] });
const pg = await b.newPage({ viewport: { width: 1280, height: 720 } });
const errs = [];
pg.on("pageerror", (e) => errs.push(e.message));
await pg.goto(URL, { waitUntil: "load" });
await pg.waitForFunction(() => window.__proximate3d?.fieldRadio, null, { timeout: 300000 });
const LONG = { timeout: 600000, polling: 200 };
const radio = () => pg.evaluate(() => window.__proximate3d.fieldRadio.log().map((l) => `${l.who}: ${l.text}`));

await pg.keyboard.press("KeyP");
await pg.waitForFunction(() => window.__proximate3d.fieldRadio.log().some((l) => /respond Priority/.test(l.text)), null, LONG);
check("the page comes over the radio", true, (await radio())[0]);
await pg.keyboard.press("KeyX");
const panel = pg.locator("[data-dispatch-radio]");
await panel.waitFor({ state: "visible", timeout: 60000 });
await panel.getByRole("button", { name: "Copy, responding" }).click();
await pg.waitForFunction(() => window.__proximate3d.fieldRadio.log().some((l) => l.who === "Dispatch" && /copy, responding/.test(l.text)), null, LONG);
check("copy is answered", true);
const input = panel.getByLabel("Say to dispatch");
await input.fill("We are running into heavy traffic, breathing is not the problem yet.");
await input.press("Enter");
await pg.waitForFunction(() => window.__proximate3d.fieldRadio.log().some((l) => /copy your report/.test(l.text)), null, LONG);
check("a typed transmission is filed and answered", (await radio()).some((l) => /heavy traffic/.test(l)));
await input.press("Escape");
check("Escape closes the radio", await panel.isHidden());
check("no page errors", !errs.length, errs.slice(0, 3).join(" | "));
console.log(`${pass} passed, ${fail} failed`);
await b.close();
process.exit(fail ? 1 : 0);
