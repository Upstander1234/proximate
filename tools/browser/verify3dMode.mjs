// verify3dMode.mjs: the 3D call mounted inside the app, not on the dev page.
// Opens the home screen, enters 3D, waits for the scene to render, leaves, and
// checks the teardown: the canvas is gone, the scene's listeners are off (a key
// press after leaving does nothing), and no error reached the console.
// Needs the dev server: PROXIMATE_URL (default http://127.0.0.1:5391).
import { chromium } from "playwright";

const URL = process.env.PROXIMATE_URL ?? "http://127.0.0.1:5391";
let pass = 0, fail = 0;
const check = (n, ok, info = "") => { ok ? pass++ : fail++; console.log(`${ok ? "PASS" : "FAIL"} ${n}${info ? "  " + info : ""}`); };

const b = await chromium.launch({ headless: true, executablePath: process.env.PROXIMATE_CHROMIUM || undefined, args: ["--use-angle=swiftshader", "--enable-unsafe-swiftshader"] });
const pg = await b.newPage({ viewport: { width: 1100, height: 700 } });
const errs = [];
pg.on("pageerror", (e) => errs.push(e.message));
pg.on("console", (m) => m.type() === "error" && errs.push(m.text()));

await pg.goto(URL, { waitUntil: "load" });
await pg.getByRole("button", { name: "3D call (early preview)" }).click();
check("the home screen offers the 3D call", true);

// The scene is ready when the HUD prints the driving line (speed, gear, fps).
await pg.waitForFunction(() => /mph/.test(document.body.textContent ?? ""), null, { timeout: 180000 });
const hud1 = await pg.evaluate(() => [...document.querySelectorAll("div")].map((d) => d.textContent).find((t) => /mph/.test(t ?? "")) ?? "");
check("the scene runs inside the app", /mph/.test(hud1) && /fps/.test(hud1), hud1.trim().slice(0, 90));

// It is the real vehicle: driving changes the speed the HUD reports.
await pg.keyboard.down("KeyW");
await pg.waitForTimeout(3000);
await pg.keyboard.up("KeyW");
const mph = Number((await pg.evaluate(() => [...document.querySelectorAll("div")].map((d) => d.textContent).find((t) => /mph/.test(t ?? "")) ?? "")).match(/(\d+) mph/)?.[1] ?? 0);
check("the ambulance drives", mph > 5, `${mph} mph`);

await pg.keyboard.press("Escape");
await pg.getByRole("button", { name: "Leave" }).click();
await pg.waitForTimeout(500);
check("leaving removes the scene", await pg.evaluate(() => !document.querySelector("canvas")));
check("leaving returns to the home screen", await pg.getByRole("button", { name: "Run a call" }).isVisible());
check("the scene's panels are gone", await pg.evaluate(() => !/mph/.test(document.body.textContent ?? "")));
check("no dev bridge in the app build", await pg.evaluate(() => typeof window.__proximate3d === "undefined"));

// A key press after leaving must not reach a disposed scene.
await pg.keyboard.press("KeyF");
await pg.keyboard.press("KeyW");
await pg.waitForTimeout(400);
check("no page errors", errs.length === 0, errs.slice(0, 3).join(" | "));

console.log(`${pass} passed, ${fail} failed`);
await b.close();
process.exit(fail ? 1 : 0);
