// tools/browser/verifyAvatarMaker.mjs: regression checks for the avatar editor rework (2026-11-30).
//   1. phone (390 px): the page does not overflow sideways (the fixed 240px + controls grid used to)
//   2. desktop and phone: the preview stays on screen after scrolling (pinned on phones by the new layout CSS)
//   3. a new character uses the illustrated art, not the old classic doll
//   4. illustrated mode only offers controls that do something (no Body/Makeup tabs) and a colour change redraws it
//   5. a new character starts in one outfit (tee and jeans) with no outfit picker
//   6. an old save with the classic doll still renders and still offers its old style
// Run: node tools/browser/verifyAvatarMaker.mjs   (needs the dev server; PROXIMATE_URL to override)
import { launch, setState, getState, toTitleScreen } from "./driver.mjs";
const URL = process.env.PROXIMATE_URL || "http://localhost:5173";
let fails = 0; const ok = (c, msg) => { console.log(c ? "PASS" : "FAIL", msg); if (!c) fails++; };
const { browser, page, consoleErrors } = await launch({ headless: true });

async function open(vw, vh, patch = {}) {
  await page.setViewportSize({ width: vw, height: vh });
  await page.goto(URL); await page.evaluate(() => localStorage.clear()); await page.reload(); await page.waitForTimeout(600);
  await toTitleScreen(page);
  await setState(page, { phase: "campaignCustomize", gmode: "career", learningMode: "zth", ...patch }); await page.waitForTimeout(1500);
}
const previewHtml = () => page.locator(".avm-pic").innerHTML();

await open(390, 844);
ok(await page.evaluate(() => document.documentElement.scrollWidth) <= 390, "phone: no sideways overflow");
await page.evaluate(() => window.scrollTo(0, 1400)); await page.waitForTimeout(300);
const pbox = await page.locator(".avm-pic").boundingBox();
ok(pbox && pbox.y >= 0 && pbox.y < 300, `phone: preview pinned at the top after scrolling (y=${pbox && Math.round(pbox.y)})`);

await open(1280, 800);
await page.evaluate(() => window.scrollTo(0, 900)); await page.waitForTimeout(300);
const box = await page.locator(".avm-pic").boundingBox();
ok(box && box.y >= 0 && box.y < 800, `desktop: preview still on screen after scrolling (y=${box && Math.round(box.y)})`);
await page.evaluate(() => window.scrollTo(0, 0));

const html0 = await previewHtml();
ok(html0.includes("<image") || html0.includes("data:image"), "new character renders the illustrated sprite (raster layers)");
const tabs = await page.getByRole("tab").allTextContents();
ok(!tabs.includes("Body") && !tabs.includes("Makeup"), `illustrated mode hides inert tabs (${tabs.join(", ")})`);

// touch the avatar so g.avatar exists, then change the top colour and expect the drawing to change
await page.getByRole("tab", { name: "Clothes" }).click(); await page.waitForTimeout(300);
const before = await previewHtml();
await page.getByLabel("Top colour").evaluate((el) => {
  const set = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value").set; set.call(el, "#c0392b");
  el.dispatchEvent(new Event("input", { bubbles: true })); el.dispatchEvent(new Event("change", { bubbles: true }));
});
await page.waitForTimeout(800);
ok((await previewHtml()) !== before, "illustrated: changing the top colour redraws the character");
ok((await getState(page)).avatar?.sprite, "the saved avatar records the illustrated art");
const av = (await getState(page)).avatar;
ok(av?.wardrobe?.top?.id === "loosetee:top" && av?.wardrobe?.bottom?.id === "loosetee:bottom", "a new character starts in the plain tee and jeans");
await page.getByRole("tab", { name: "Style" }).click(); await page.waitForTimeout(300);
ok(!(await page.getByText("Mix and match clothes").count()) && !(await page.getByText("Illustrated outfit").count()),
  "character creation offers no outfit choice (clothes are bought in the life sim)");

// old save: classic doll (no sprite) still renders and still offers the old style
const g = await getState(page); const old = { ...g.avatar }; delete old.sprite; delete old.spriteHair; delete old.spriteOutfit;
await setState(page, { avatar: old }); await page.waitForTimeout(800);
await page.getByRole("tab", { name: "Style" }).click(); await page.waitForTimeout(300);
const opts = await page.locator("select", { has: page.locator("option", { hasText: "Old style: classic doll" }) }).count();
ok(opts === 1 && (await previewHtml()).includes("<svg"), "old save: classic doll still renders and keeps its old-style option");

const errs = consoleErrors.filter((e) => !e.includes("LocalLLM"));
ok(errs.length === 0, `no console errors${errs.length ? ": " + errs[0].slice(0, 120) : ""}`);
await browser.close();
console.log(fails ? `${fails} failed` : "all passed"); process.exit(fails ? 1 : 0);
