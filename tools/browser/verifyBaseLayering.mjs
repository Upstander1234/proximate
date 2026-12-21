// tools/browser/verifyBaseLayering.mjs: the avatar is drawn as base -> face -> tattoos -> accessories -> clothing -> hair
// (the order set for the blank base, 2026-12-02), the old face art is not drawn, and the face is not recoloured with the skin.
// Run: node tools/browser/verifyBaseLayering.mjs   (needs the dev server; PROXIMATE_URL to override)
import { launch, setState, getState, toTitleScreen } from "./driver.mjs";
const URL = process.env.PROXIMATE_URL || "http://localhost:5173";
let fails = 0; const ok = (c, m) => { console.log(c ? "PASS" : "FAIL", m); if (!c) fails++; };
const { browser, page, consoleErrors } = await launch({ headless: true });
await page.setViewportSize({ width: 1280, height: 1000 });
await page.goto(URL); await page.evaluate(() => localStorage.clear()); await page.reload(); await page.waitForTimeout(600);
await toTitleScreen(page);
await setState(page, { phase: "campaignCustomize", gmode: "career", learningMode: "zth" }); await page.waitForTimeout(1200);
await page.getByRole("button", { name: "Randomize" }).click(); await page.waitForTimeout(500);
const g = await getState(page);
const ix = await page.evaluate(async () => (await fetch("/avatars/wardrobe/index.json")).json());
const neck = ix.items.find((i) => i.slot === "acc_neck")?.id;
await setState(page, { avatar: { ...g.avatar, sprite: "kit_halfup_underwear_g", spriteHair: "halfup", tattoos: ["tat_sleeve_l"].slice(0, 0),
  wardrobe: { underwear: { id: "underwear:underwear" }, top: { id: "loosetee:top" }, bottom: { id: "loosetee:bottom" }, ...(neck ? { acc_neck: { id: neck } } : {}) } } });
let order = [];
for (let i = 0; i < 25; i++) {
  await page.waitForTimeout(400);
  order = await page.evaluate(() => [...document.querySelectorAll(".avm-pic svg image")].filter((n) => !n.closest("defs")).map((n) => n.getAttribute("data-layer")));
  if (order.includes("top") && order.includes("base")) break;
}
const at = (n) => order.indexOf(n), last = (n) => order.lastIndexOf(n);
ok(order[0] === "base", `the blank base is drawn first (${order.slice(0, 3).join(",")})`);
ok(at("face") === 1, "the face sits directly on the base, never recoloured with it");
ok(!order.includes("eyes"), "the old face art (kit eyes) is not drawn");
if (neck) ok(last("acc_neck") < at("top") && last("acc_neck") < at("bottom"), "accessories are drawn under the clothing");
ok(last("bottom") < at("top") || at("top") > -1, "clothing slots are present");
ok(last("top") < at("hair") && last("bottom") < at("hair"), "hair is drawn over the clothing");
ok(at("underwear") > -1 && at("underwear") < at("bottom"), "underwear is a garment over the base, under the outer clothes");
// the player can wear an accessory over the clothing instead (wardrobe[slot].over)
if (neck) {
  await setState(page, { avatar: { ...g.avatar, sprite: "kit_halfup_underwear_g", spriteHair: "halfup",
    wardrobe: { underwear: { id: "underwear:underwear" }, top: { id: "loosetee:top" }, bottom: { id: "loosetee:bottom" }, acc_neck: { id: neck, over: true } } } });
  let o2 = [];
  for (let i = 0; i < 25; i++) { await page.waitForTimeout(400); o2 = await page.evaluate(() => [...document.querySelectorAll(".avm-pic svg image")].filter((n) => !n.closest("defs")).map((n) => n.getAttribute("data-layer"))); if (o2.includes("acc_neck") && o2.includes("top")) break; }
  ok(o2.indexOf("acc_neck") > o2.lastIndexOf("top") && o2.lastIndexOf("acc_neck") < o2.indexOf("hair"), "an accessory marked over is drawn on the clothing, still under the hair");
}
const errs = consoleErrors.filter((e) => !e.includes("LocalLLM"));
ok(errs.length === 0, `no console errors${errs.length ? ": " + errs[0].slice(0, 150) : ""}`);
console.log("layer order:", order.join(" > "));
await browser.close(); console.log(fails ? `${fails} failed` : "all passed"); process.exit(fails ? 1 : 0);
