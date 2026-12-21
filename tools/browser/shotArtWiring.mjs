// Screenshots of the art wired 2026-12-01: a cast portrait in a story scene, and the thrift store and mall backdrops.
// Run: PROXIMATE_URL=http://localhost:5199 node tools/browser/shotArtWiring.mjs   (needs a dev server started after the art landed)
import fs from "fs";
import { launch, toTitleScreen } from "./driver.mjs";
const URL = process.env.PROXIMATE_URL || "http://localhost:5173", OUT = process.env.OUT || "tools/browser/tmp/art";
fs.mkdirSync(OUT, { recursive: true });
let fails = 0; const ok = (c, m) => { console.log(c ? "PASS" : "FAIL", m); if (!c) fails++; };
const { browser, page, consoleErrors } = await launch({ headless: true });
await page.setViewportSize({ width: 1280, height: 800 });
await page.goto(URL); await page.evaluate(() => localStorage.clear()); await page.reload(); await page.waitForTimeout(600);
await toTitleScreen(page);
const goLife = (patch) => page.evaluate(async (patch) => {
  const m = await import("/src/campaign/life.js");
  const life = { ...m.newLife("university"), storyPending: null, seen: { arrival: true, opening: true }, flags: { openingDone: true }, ...patch };
  window.__proximateTestSetState({ phase: "life", money: 200, life });
}, patch);

// the diner collapse interrupts after moving day; click to Dana's line
await goLife({ hour: 18 }); await page.waitForTimeout(1500);
for (let i = 0; i < 6; i++) {
  if (await page.locator("img[src='/assets/characters/dana.png']").count() && /Call 911/.test(await page.locator("body").innerText())) break;
  const next = page.getByRole("button", { name: /^(Next|Continue)/ }); if (!(await next.count())) break;
  await next.first().click(); await page.waitForTimeout(300);
}
await page.screenshot({ path: `${OUT}/story_dana.png` });
const img = page.locator("img[src='/assets/characters/dana.png']");
ok(await img.count() && await img.first().evaluate((e) => e.complete && e.naturalWidth > 0 && e.style.display !== "none"), "Dana's portrait loads in the diner scene");

for (const place of ["thrift", "mall"]) {
  // leave the life phase first: the open story scene is LifeHub component state and survives a plain state patch
  await page.evaluate(() => window.__proximateTestSetState({ phase: "title" })); await page.waitForTimeout(400);
  await goLife({ location: place, seen: { arrival: true, opening: true, diner_collapse: true } }); await page.waitForTimeout(1500);
  await page.screenshot({ path: `${OUT}/${place}.png` });
  const loaded = await page.evaluate((f) => new Promise((r) => { const i = new Image(); i.onload = () => r(i.naturalWidth); i.onerror = () => r(0); i.src = f; }), `/assets/backgrounds/life/${place}.jpg`);
  const used = await page.evaluate((f) => [...document.querySelectorAll("*")].some((e) => getComputedStyle(e).backgroundImage.includes(f)), `${place}.jpg`);
  ok(loaded === 1920 && used, `${place} shows its painting (${loaded}px, in use: ${used})`);
}
// placeholder cards and off-style portraits are hidden, real art passes (assets.js realArt, 2026-12-01)
const art = await page.evaluate(async () => {
  const A = await import("/src/assets.js");
  return { card: A.portraitFor({ role: "captain", gender: "male", name: "X" }), robot: A.realArt("/assets/characters/portraits/police_officer_male_01.png"),
    pose: A.realArt(A.posePath("idle")), veh: A.vehicleArt("als"), jason: A.jasonSpritePath("firefighter"),
    real: A.realArt(A.BACKGROUNDS.hospital), banner: A.realArt(A.MODE_ART.zth) };
});
ok(art.card === null && art.robot === null && art.pose === null && art.veh === null && art.jason === null, `cards and off-style art resolve to nothing (${JSON.stringify(art)})`);
ok(!!art.real && !!art.banner, "real art still resolves");
await page.evaluate(() => window.__proximateTestSetState({ phase: "campaignIntro" })); await page.waitForTimeout(900);
await page.screenshot({ path: `${OUT}/campaign_intro.png` });
const banner = await page.evaluate(() => [...document.images].filter((i) => i.getBoundingClientRect().width > 200).map((i) => ({ src: i.getAttribute("src"), ok: i.complete && i.naturalWidth > 0 })));
ok(banner.some((b) => /mode_zero_to_hero\.jpg$/.test(b.src) && b.ok) && !banner.some((b) => /missing_portrait/.test(b.src)), `Zero-To-Hero intro shows its banner, no missing-portrait card (${JSON.stringify(banner)})`);
ok(consoleErrors.length === 0, `no console errors${consoleErrors.length ? ": " + consoleErrors.slice(0, 3).join(" | ") : ""}`);
await browser.close();
console.log(fails ? `${fails} failed` : "all passed"); process.exit(fails ? 1 : 0);
