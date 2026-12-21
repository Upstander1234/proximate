// Regression: outfits must not leave holes in the body. Renders the player preview in underwear, then in a set of
// outfits (dresses with open necklines, skirts, shorts; trousers are left out: the body between and beside their legs is
// meant to be hidden), and counts pixels of the central torso/leg column that are
// body in the underwear render but plain background in the outfit render. Before 2026-12-02: a black triangle at the neck
// of every V/square-neck dress, black bars in the legs under the lifeguard shorts.
// Run: PROXIMATE_URL=http://localhost:5199 node tools/browser/verifyWardrobeRender.mjs
import { launch, clickText, waitForPhase, toTitleScreen } from "./driver.mjs";
const BASE_URL = process.env.PROXIMATE_URL || "http://localhost:5173";
const SETS = {
  pinkdress: { dress: { id: "pinkdress:dress" } }, polkadress: { dress: { id: "polkadress:dress" } },
  frillydress: { dress: { id: "frillydress:dress" } }, greenwrap: { dress: { id: "greenwrap:dress" } },
  halterdress: { dress: { id: "halterdress:dress" } }, denimmini: { top: { id: "denimmini:top" }, bottom: { id: "denimmini:bottom" } },
  lifeguardjacket: { top: { id: "lifeguardjacket:top" }, bottom: { id: "lifeguardjacket:bottom" } },
  lifeguard: { top: { id: "lifeguard:top" }, bottom: { id: "lifeguard:bottom" } },
  sportyskirt: { top: { id: "sportyskirt:top" }, bottom: { id: "sportyskirt:bottom" } }
};
const { browser, page } = await launch({ headless: true });
await page.setViewportSize({ width: 1600, height: 1000 });
let fails = 0; const ok = (c, m) => { console.log((c ? "PASS " : "FAIL ") + m); if (!c) fails++; };
await page.goto(BASE_URL); await page.evaluate(() => localStorage.clear()); await page.reload(); await page.waitForTimeout(600);
await toTitleScreen(page); await clickText(page, "Story Mode"); await waitForPhase(page, "storyTitle"); await clickText(page, "New Story"); await page.waitForTimeout(600);
await page.evaluate(() => window.__proximateTestSetState({ phase: "campaignCustomize" })); await page.waitForTimeout(1500);
await page.fill("input[placeholder=First]", "A"); await page.fill("input[placeholder=Last]", "B"); await clickText(page, "she/her"); await clickText(page, "Confirm"); await page.waitForTimeout(500);
await page.evaluate(() => window.__proximateTestSetState({ phase: "campaignCustomize" })); await page.waitForTimeout(1200);
const clip = { x: 410, y: 424, width: 240, height: 486 };
const decode = async (buf) => { const d = await page.evaluate(async (b64) => { const im = new Image(); im.src = "data:image/png;base64," + b64; await im.decode(); const c = document.createElement("canvas"); c.width = im.width; c.height = im.height; const x = c.getContext("2d"); x.drawImage(im, 0, 0); return Array.from(x.getImageData(0, 0, c.width, c.height).data); }, buf.toString("base64")); return { width: 240, height: 486, data: d }; };
const shot = async (w) => { await page.evaluate((w) => window.__proximateTestSetState((s) => ({ ...s, avatar: { ...s.avatar, wardrobe: { underwear: { id: "underwear:underwear" }, ...w } } })), w); await page.waitForTimeout(700); return decode(await page.screenshot({ clip })); };
const isBg = (p, i) => Math.abs(p.data[i] - 20) + Math.abs(p.data[i + 1] - 26) + Math.abs(p.data[i + 2] - 31) < 10;
const base = await shot({});
const holes = (img) => { let n = 0; for (let y = 100; y < 400; y++) for (let x = 85; x < 150; x++) { const i = (y * 240 + x) * 4; if (!isBg(base, i) && isBg(img, i)) n++; } return n; };
ok(holes(base) === 0, "metric is silent on the reference render");
const blank = { width: 240, height: 486, data: new Uint8Array(240 * 486 * 4).map((_, i) => [20, 26, 31, 255][i % 4]) };
ok(holes(blank) > 1000, "metric fires on an all-background render (two-sided)");
for (const [name, w] of Object.entries(SETS)) { const n = holes(await shot(w)); ok(n < 300, `${name}: ${n} body pixels left as holes in the torso/leg column`); }
await browser.close(); process.exitCode = fails ? 1 : 0;
