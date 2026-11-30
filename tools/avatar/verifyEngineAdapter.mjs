// Checks the avatarSrc adapter: an engine avatar first gets the classic SVG placeholder, subscribers are notified, then
// avatarSrc returns the engine PNG. A classic avatar is untouched.  node tools/avatar/verifyEngineAdapter.mjs
import { openHarness } from "./harness.mjs";
const { page, errors, close } = await openHarness();
await page.addScriptTag({ type: "module", content: `import * as I from '/src/avatar/index.js'; window.I = I; window.Iready = true;` });
await page.waitForFunction(() => window.Iready);
const r = await page.evaluate(async () => {
  const I = window.I; const a = { ...I.newAvatar(7), renderer: "engine" }; const c = I.newAvatar(7);
  const first = I.avatarSrc(a, { uniform: "ems911" }); let notified = 0; const off = I.subscribeAvatars(() => notified++);
  for (let i = 0; i < 100 && !I.avatarSrc(a, { uniform: "ems911" }).startsWith("data:image/png"); i++) await new Promise((res) => setTimeout(res, 50));
  off(); const second = I.avatarSrc(a, { uniform: "ems911" });
  return { firstIsSvg: first.startsWith("data:image/svg"), notified, secondIsPng: second.startsWith("data:image/png"), classicIsSvg: I.avatarSrc(c).startsWith("data:image/svg") };
});
let ok = 0, bad = 0; for (const [k, v] of Object.entries(r)) { const pass = k === "notified" ? v > 0 : v === true; console.log(pass ? "PASS" : "FAIL", k, v); pass ? ok++ : bad++; }
console.log(`${ok} passed, ${bad} failed; console errors: ${errors.length}`, errors.slice(0, 2)); await close(); process.exit(bad ? 1 : 0);
