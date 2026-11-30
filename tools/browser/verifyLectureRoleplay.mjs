// Opens the study tab's Lectures, plays the cardiology patient interview (owner's roleplay script). Dev server on 5210.
// Run: node tools/browser/verifyLectureRoleplay.mjs <screenshot dir>
import { chromium } from "playwright";
const S = process.argv[2];
const b = await chromium.launch(); const p = await b.newPage({ viewport: { width: 1300, height: 900 } });
const errs = []; p.on("pageerror", (e) => errs.push(String(e))); p.on("console", (m) => { if (m.type() === "error") errs.push(m.text()); });
await p.goto("http://localhost:5210/"); await p.getByText("Open the question bank").click(); await p.waitForTimeout(1500);
await p.getByRole("button", { name: "Lectures" }).first().click(); await p.waitForTimeout(600);
await p.screenshot({ path: S + "/rp0.png" });
await p.getByRole("button", { name: /Taking a Cardiac History/ }).click();
const lec = p.getByTestId("lecture");
await lec.getByRole("button", { name: "Next ▸" }).click();
for (const q of [/What brought you in/, /When did your symptoms start/, /describe the symptom/, /spread anywhere/]) {
  const b2 = lec.getByRole("button", { name: q }); if (await b2.count()) await b2.first().click();
}
await p.screenshot({ path: S + "/rp1.png" });
await lec.getByRole("button", { name: /interview/ }).click(); await p.waitForTimeout(300);
await p.screenshot({ path: S + "/rp2.png" });
console.log("errors", errs.length, errs.slice(0, 3)); await b.close();
