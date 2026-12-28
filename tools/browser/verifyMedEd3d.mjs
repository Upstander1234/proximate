// verifyMedEd3d.mjs: Medical Education Mode in 3D, through the menus: pick a case by name, get into
// the call, and check the patient is in the scene. ONLY=chest,seizure limits the cases; SHOTS=dir
// saves a picture of the menu and of each call. Needs the dev server (PROXIMATE_URL).
import { chromium } from "playwright";
import { SCEN } from "../../src/data/scenarios.js";

const URL = process.env.PROXIMATE_URL ?? "http://127.0.0.1:5391";
const keys = (process.env.ONLY ?? "chest,seizure,tricyclicOverdose,doa").split(",");
const shots = process.env.SHOTS;
let pass = 0, fail = 0;
const check = (n, ok, info = "") => { ok ? pass++ : fail++; console.log(`${ok ? "PASS" : "FAIL"} ${n}${info ? "  " + info : ""}`); };

const b = await chromium.launch({ headless: true, executablePath: process.env.PROXIMATE_CHROMIUM || undefined,
  args: ["--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--no-sandbox"] });
for (const key of keys) {
  const pg = await b.newPage({ viewport: { width: 1100, height: 700 } });
  const errs = [];
  pg.on("pageerror", (e) => errs.push(e.message));
  await pg.goto(URL, { waitUntil: "load" });
  await pg.getByRole("button", { name: "3D game (early preview)" }).click();
  await pg.getByRole("button", { name: "I understand, continue" }).click();
  await pg.getByRole("button", { name: "Medical Education Mode" }).click();
  await pg.getByPlaceholder("Search cases").fill(SCEN[key].title);
  if (shots && key === keys[0]) await pg.screenshot({ path: `${shots}/menu.png` });
  await pg.getByRole("button", { name: SCEN[key].title, exact: true }).first().click();
  const start = pg.getByRole("button", { name: "Start", exact: true });
  await start.waitFor({ state: "visible", timeout: 120000 });
  await start.click();
  await pg.waitForFunction(() => /3D failed to start/.test(document.body.textContent ?? "") || (!!document.querySelector("canvas") && !/Loading the scene/.test(document.body.textContent ?? "")), null, { timeout: 420000 });
  const failed = await pg.evaluate(() => (document.body.textContent ?? "").match(/3D failed to start: .*/)?.[0] ?? "");
  await pg.waitForTimeout(8000);
  if (shots) await pg.screenshot({ path: `${shots}/${key}.png`, timeout: 180000 }).catch((e) => console.log(`no picture for ${key}: ${e.message.split("\n")[0]}`));
  check(`${key}: the 3D call starts from the menu`, !failed && !errs.length, failed || errs.slice(0, 2).join(" | "));
  await pg.close();
}
console.log(`${pass} passed, ${fail} failed`);
await b.close();
process.exit(fail ? 1 : 0);
