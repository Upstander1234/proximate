// verify3dMode.mjs: the 3D call mounted inside the app, not on the dev page.
// Opens the home screen, enters 3D, gets past the character screen, waits for the scene, leaves, and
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

// A first play (a fresh browser has no saved look) opens the character screen before the call.
const start = pg.getByRole("button", { name: "Start", exact: true });
await start.waitFor({ state: "visible", timeout: 120000 });
check("a first play opens the character screen", await start.isVisible());
await start.click();

// The app build has no dev HUD (call3d.js writes the speed line only with the dev bridge), so the
// scene is ready when the loading line is gone and the crosshair is up.
await pg.waitForFunction(() => !/Loading the scene|3D failed to start/.test(document.body.textContent ?? "") && !!document.querySelector("canvas"), null, { timeout: 180000 });
const failed = await pg.evaluate(() => (document.body.textContent ?? "").match(/3D failed to start: .*/)?.[0] ?? "");
check("the scene runs inside the app", !failed, failed);
check("no dev speed line in the app", await pg.evaluate(() => !/mph/.test(document.body.textContent ?? "")));

// The ambulance takes input without a page error (its speed is only readable on the dev pages).
await pg.keyboard.down("KeyW");
await pg.waitForTimeout(3000);
await pg.keyboard.up("KeyW");

await pg.keyboard.press("Escape");
const leaveBtn = () => pg.getByRole("button", { name: "Leave", exact: true });
await leaveBtn().click();
await pg.getByRole("button", { name: "Stay" }).click();
check("Leave asks first, and Stay keeps the call", await pg.evaluate(() => !!document.querySelector("canvas")) && await leaveBtn().isVisible());
await leaveBtn().click();
await pg.getByRole("button", { name: "Yes, leave" }).click();
await pg.waitForTimeout(500);
check("leaving removes the scene", await pg.evaluate(() => !document.querySelector("canvas")));
check("leaving returns to the menu", await pg.getByRole("button", { name: "Medical Education Mode" }).isVisible());
check("the scene's panels are gone", await pg.evaluate(() => !/Loading the scene/.test(document.body.textContent ?? "")));
check("no dev bridge in the app build", await pg.evaluate(() => typeof window.__proximate3d === "undefined"));

// A key press after leaving must not reach a disposed scene.
await pg.keyboard.press("KeyF");
await pg.keyboard.press("KeyW");
await pg.waitForTimeout(400);
check("no page errors", errs.length === 0, errs.slice(0, 3).join(" | "));

console.log(`${pass} passed, ${fail} failed`);
await b.close();
process.exit(fail ? 1 : 0);
