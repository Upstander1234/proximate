// Plays a First Aid class session in the life sim (lectures + quiz) and the EMT cardiology interview in the study tab.
// Needs a dev server on 5210. Run: node tools/browser/verifyLifeLecture.mjs <screenshot dir>
import { chromium } from "playwright";
const S = process.argv[2];
const b = await chromium.launch(); const p = await b.newPage({ viewport: { width: 1400, height: 900 } });
const errs = []; p.on("pageerror", (e) => errs.push(String(e))); p.on("console", (m) => { if (m.type() === "error") errs.push(m.text()); });
await p.goto("http://localhost:5210/?2d"); await p.getByRole("button", { name: "Run a call" }).click();
await p.waitForFunction(() => typeof window.__proximateTestSetState === "function", null, { timeout: 60000 });
await p.evaluate(async () => {
  const L = await import("/src/campaign/life.js");
  let g = { level: "layperson", money: 500, knowledge: 10, fitness: 10, confidence: 10, fatigue: 0, playerFirst: "Alex", life: L.newLife("workforce") };
  g.life.seen = { arrival: 1, diner_collapse: 1, flyer: 1 };
  g = L.enrollCourse(g, "firstaid"); g = L.advance(g, 5 * 24 + 1); g = L.travel(g, "gym");
  window.__proximateTestSetState((s) => ({ ...s, learningMode: "zth", phase: "life", ...g }));
});
await p.waitForTimeout(1200);
await p.getByRole("button", { name: /First Aid and CPR session/ }).click(); await p.waitForTimeout(500);
await p.screenshot({ path: S + "/lect1.png" });
let quizzes = 0;
const lec = p.getByTestId("lecture");
for (let i = 0; i < 80; i++) {
  if (await lec.getByRole("button", { name: "Done ▸" }).count()) break;
  if (!(await lec.getByRole("button", { name: "Next ▸" }).count())) {   // a quiz question: answer it (second choice)
    await lec.locator("button:enabled").nth(1).click(); quizzes++;
    if (quizzes === 3) await p.screenshot({ path: S + "/lect2.png" });
  }
  await lec.getByRole("button", { name: "Next ▸" }).first().click(); await p.waitForTimeout(60);
}
await p.screenshot({ path: S + "/lect3.png" });
await lec.getByRole("button", { name: "Done ▸" }).click(); await p.waitForTimeout(500);
const st = await p.evaluate(() => { const g = window.__proximateTestGetState(); return { k: g.knowledge, hour: g.life.hour, att: g.life.course?.attended, sc: g.life.course?.scoreSum }; });
console.log("after class", JSON.stringify(st), "quizzes answered", quizzes);
console.log("errors", errs.length, errs.slice(0, 3)); await b.close();
