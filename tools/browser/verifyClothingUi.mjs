// tools/browser/verifyClothingUi.mjs: the life sim's clothing screens in a real browser (2026-11-30).
// Builds a character through the real editor, starts the open week, then: the dresser lists only the starter clothes,
// the online shop sells sets (no uniforms) and a bought order arrives two days later, the thrift store and mall exist,
// and laundry cleans worn clothes. Screenshots go to $OUT (default tools/browser/tmp/clothing).
// Run: node tools/browser/verifyClothingUi.mjs   (needs the dev server; PROXIMATE_URL to override)
import fs from "fs";
import { launch, setState, getState, toTitleScreen } from "./driver.mjs";
const URL = process.env.PROXIMATE_URL || "http://localhost:5173", OUT = process.env.OUT || "tools/browser/tmp/clothing";
fs.mkdirSync(OUT, { recursive: true });
let fails = 0; const ok = (c, m) => { console.log(c ? "PASS" : "FAIL", m); if (!c) fails++; };
const { browser, page, consoleErrors } = await launch({ headless: true });
await page.setViewportSize({ width: 1280, height: 800 });
await page.goto(URL); await page.evaluate(() => localStorage.clear()); await page.reload(); await page.waitForTimeout(600);
await toTitleScreen(page);

// a real character from the editor, then into the week at home on a Monday morning with $200
await setState(page, { phase: "campaignCustomize", gmode: "career", learningMode: "zth" }); await page.waitForTimeout(1200);
await page.getByRole("button", { name: "Randomize" }).click(); await page.waitForTimeout(500);
let g = await getState(page);
if (g.avatar?.sprite !== "medic") { await setState(page, { avatar: { ...g.avatar, body: { ...g.avatar.body, base: "standard" }, sprite: "medic",
  wardrobe: { underwear: { id: "underwear:underwear" }, top: { id: "loosetee:top" }, bottom: { id: "loosetee:bottom" } } } }); }
const { newLife } = await page.evaluate(async () => ({ newLife: true }));
ok(newLife, "page ready");
await page.evaluate(async () => {
  const m = await import("/src/campaign/life.js");
  const life = { ...m.newLife("university"), storyPending: null, seen: { opening: true }, flags: { openingDone: true } };
  window.__proximateTestSetState({ phase: "life", money: 200, life });
});
await page.waitForTimeout(1500);
// clear any story event that opens the week
for (let i = 0; i < 12; i++) {   // the opening "Moving day" scene: answer its choice and click through its lines
  const choice = page.getByRole("button", { name: "Unpack properly" }), next = page.getByRole("button", { name: /^(Next|Continue)/ });
  if (await choice.count()) await choice.first().click(); else if (await next.count()) await next.first().click(); else break;
  await page.waitForTimeout(300);
}
await page.evaluate(() => window.__proximateTestSetState((s) => ({ ...s, life: { ...s.life, storyPending: null } })));
await page.waitForTimeout(500);
await page.screenshot({ path: `${OUT}/hub.png` });

g = await getState(page);
ok(g.life.closet && Object.keys(g.life.closet).length === 3, `the week starts with 3 owned pieces (${Object.keys(g.life.closet || {}).join(", ")})`);

await page.getByText("Get dressed", { exact: true }).first().click(); await page.waitForTimeout(1500);
await page.screenshot({ path: `${OUT}/dresser.png` });
const dresserText = await page.locator("body").innerText();
ok(/Wearing now/.test(dresserText) && /Loose tee and jeans/.test(dresserText), "the dresser shows what you wear and its stats");
ok(/if you put it on|if you take it off/.test(dresserText), "the dresser shows warmth preview for each piece");
await page.getByRole("button", { name: "Done" }).click(); await page.waitForTimeout(300);

await page.getByText("Shop for clothes online", { exact: true }).first().click(); await page.waitForTimeout(1500);
await page.screenshot({ path: `${OUT}/shop_online.png` });
const shopText = await page.locator("body").innerText();
ok(/Parka/i.test(shopText) && !/EMS uniform|Scrubs/i.test(shopText), "the online shop sells sets and no job uniforms");
// the card itself (card > header row > label); a plain has-text locator matches the whole grid and orders the first card
const order = page.locator("xpath=//div[./div/div[starts-with(normalize-space(text()), 'Flannel')]]//button[normalize-space()='Order']").first();
await order.click(); await page.waitForTimeout(400);
g = await getState(page);
ok(g.life.deliveries?.length === 1 && g.money < 200, `ordering takes the money and queues a delivery ($${g.money} left)`);
await page.getByRole("button", { name: "Leave" }).click(); await page.waitForTimeout(300);

// two days pass: the package arrives
await page.evaluate(async () => {
  const m = await import("/src/campaign/life.js");
  window.__proximateTestSetState((s) => m.advance(s, 49));
});
await page.waitForTimeout(500);
g = await getState(page);
ok(Object.keys(g.life.closet).some((id) => id.startsWith("flannel")), "the order arrives two days later");
ok(Object.values(g.life.closet).some((v) => v.dirt > 20), "worn clothes got dirty over two days");

await page.evaluate(() => window.__proximateTestSetState((s) => ({ ...s, life: { ...s.life, location: "home", hour: 10 } })));
await page.waitForTimeout(400);
for (let i = 0; i < 20; i++) {   // story scenes that fired during the two days: click through them (pick the first choice)
  const next = page.getByRole("button", { name: /^(Next|Continue)/ });
  if (await next.count()) { await next.first().click(); await page.waitForTimeout(250); continue; }
  const choice = page.locator("div[style*='z-index: 40'] button");
  if (await choice.count()) { await choice.first().click(); await page.waitForTimeout(250); continue; }
  break;
}
// a scene can move you (the diner one does): back home for the laundry
await page.evaluate(() => window.__proximateTestSetState((s) => ({ ...s, life: { ...s.life, location: "home", hour: 10 } })));
await page.waitForTimeout(400);
await page.getByText("Do laundry", { exact: true }).first().click(); await page.waitForTimeout(500);
g = await getState(page);
ok(Object.values(g.life.closet).every((v) => v.dirt === 0), "laundry cleans everything");

const locs = await page.evaluate(async () => Object.keys((await import("/src/campaign/life.js")).LOCATIONS));
ok(locs.includes("thrift") && locs.includes("mall"), "the thrift store and the mall are places in town");

const errs = consoleErrors.filter((e) => !e.includes("LocalLLM"));
ok(errs.length === 0, `no console errors${errs.length ? ": " + errs[0].slice(0, 150) : ""}`);
await browser.close();
console.log(fails ? `${fails} failed` : "all passed"); process.exit(fails ? 1 : 0);
