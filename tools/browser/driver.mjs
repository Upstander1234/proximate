// tools/browser/driver.mjs — reusable headless-Chromium driver for testing
// this app in a real browser. General-purpose (any future front-end batch
// can import this), not specific to any one feature.
//
// Environment variables (explicit channel/args passed to launch() take precedence;
// PROXIMATE_HEADED overrides headless):
//   PROXIMATE_HEADED=1          — run headed (headless: false)
//   PROXIMATE_CHANNEL=chrome    — Playwright channel to launch (e.g. "chrome", "msedge")
//   PROXIMATE_WEBGPU=1          — add --enable-unsafe-webgpu and
//                                 --enable-features=Vulkan,WebGPU args
//   PROXIMATE_CHROMIUM=/path    — executable path (existing behavior)
//
// Two ways to get a script to a useful screen:
//   1. Real clicks (getByText/click helpers below) — the only honest way to
//      verify a click-through PATH actually works end to end.
//   2. State injection (setState/getState) — jumps `g.phase` (and any other
//      field) directly via a dev-only hook App.jsx exposes
//      (window.__proximateTestSetState/__proximateTestGetState, gated on
//      import.meta.env.DEV so it never ships in a production build). Use
//      this to reach a screen that's many steps deep without re-walking
//      every screen in front of it every time — the same way a save's own
//      `phase` field already drives which screen renders.
//
// Neither replaces the other: establish a REAL base state via real clicks
// (character creation actually has to have happened for level/myVeh/
// gmode/etc. to be populated correctly), then use setState to jump `phase`
// around freely from there.

import { chromium } from "playwright";

export async function launch({ headless = true, channel, args } = {}) {
  // Explicit channel/args win over env vars. PROXIMATE_HEADED is a debugging
  // override and wins over `headless`, since every script passes headless: true.
  const effectiveHeadless = process.env.PROXIMATE_HEADED === "1" ? false : headless;
  const effectiveChannel = channel ?? process.env.PROXIMATE_CHANNEL;
  const effectiveArgs = args ?? (process.env.PROXIMATE_WEBGPU === "1"
    ? ["--enable-unsafe-webgpu", "--enable-features=Vulkan,WebGPU"]
    : []);

  const launchOptions = { headless: effectiveHeadless };
  if (effectiveChannel) launchOptions.channel = effectiveChannel;
  if (effectiveArgs.length) launchOptions.args = effectiveArgs;
  if (process.env.PROXIMATE_CHROMIUM) launchOptions.executablePath = process.env.PROXIMATE_CHROMIUM;

  const browser = await chromium.launch(launchOptions);
  const page = await browser.newPage();
  const consoleErrors = [];
  page.on("console", (msg) => {
    // Headless Chromium has no GPU, so the local dialogue model cannot load.
    if (msg.type() === "error" && !msg.text().includes("Unable to find a compatible GPU")) consoleErrors.push(msg.text());
  });
  page.on("pageerror", (err) => consoleErrors.push(`pageerror: ${err.stack || err.message}`));
  return { browser, page, consoleErrors };
}

// Clicks the first element containing `text` (case-sensitive substring,
// matching Playwright's default getByText behavior). Throws if not found
// within the timeout — a missing button is exactly the kind of thing this
// tooling exists to catch.
export async function clickText(page, text, opts = {}) {
  await page.getByText(text, { exact: !!opts.exact }).first().click({ timeout: opts.timeout ?? 10000 });
}

export async function setState(page, patch) {
  const hasHook = await page.evaluate(() => typeof window.__proximateTestSetState === "function");
  if (!hasHook) {
    throw new Error(
      "__proximateTestSetState not found on window. This hook only exists in `npm run dev` " +
      "(gated on import.meta.env.DEV) — make sure you're pointed at the dev server, not a production build."
    );
  }
  await page.evaluate((p) => window.__proximateTestSetState(p), patch);
}

export async function getState(page) {
  return page.evaluate(() => (window.__proximateTestGetState ? window.__proximateTestGetState() : null));
}

// RootApp's 2D home page (the ?2d address) is the first screen this loads
// (Game/Education tiles), not the game's own title screen directly. A
// cleared-localStorage session also shows a one-time first-run Credits
// screen (App.jsx's own firstCredits gate) ahead of the boot screen. Call
// this before any "Go on shift" click-through, after clearing localStorage
// and reloading. "Play" as a substring also matches "Playing as guest"
// (renders first in DOM order), so this matches the exact button text
// rather than using clickText's substring .first() match.
export async function toTitleScreen(page) {
  const url = new URL(page.url());
  if (!url.searchParams.has("2d")) { url.searchParams.set("2d", ""); await page.goto(url.href); }
  await page.getByRole("button", { name: "Run a call", exact: true }).click();
  await page.waitForTimeout(300);
  await clickText(page, "Continue");
  await page.waitForTimeout(200);
  await clickText(page, "CONTINUE WITHOUT AI");
}

export async function waitForPhase(page, phase, timeout = 5000) {
  await page.waitForFunction(
    (ph) => window.__proximateTestGetState && window.__proximateTestGetState()?.phase === ph,
    phase,
    { timeout }
  );
}

// Drag a role="slider" plunger to `target`, as a player would: grab it, move
// the mouse by the matching distance, let go. The plunger track is 220 of the
// SVG's 280 units wide. `durationMs` spreads the pull out, for push speed.
export async function dragSlider(page, label, target, { durationMs = 0 } = {}) {
  const slider = page.locator(`[role="slider"][aria-label="${label}"]`).last();
  await slider.scrollIntoViewIfNeeded();
  const [now, max] = await Promise.all(["aria-valuenow", "aria-valuemax"].map(async (a) => +(await slider.getAttribute(a))));
  const { svgWidth, x, y } = await slider.evaluate((el) => {
    const svg = el.ownerSVGElement;
    const s = svg.getBoundingClientRect();
    const r = el.getBoundingClientRect();
    return { svgWidth: s.width, x: s.left + s.width * 0.3, y: r.top + r.height / 2 };
  });
  const dx = ((target - now) / max) * svgWidth * (220 / 280);
  const steps = durationMs ? 20 : 4;
  await page.mouse.move(x, y);
  await page.mouse.down();
  for (let i = 1; i <= steps; i++) {
    if (durationMs) await page.waitForTimeout(durationMs / steps);
    await page.mouse.move(x + (dx * i) / steps, y);
  }
  await page.mouse.up();
}

// New save to the name screen. A disclaimer may or may not be shown on the way.
export async function toNameScreen(page) {
  await page.getByText("New save").first().click();
  await page.waitForFunction(() => ["disclaimer", "namesave"].includes(window.__proximateTestGetState?.()?.phase), null, { timeout: 5000 });
  if ((await getState(page)).phase === "disclaimer") await clickText(page, "I understand");
  await waitForPhase(page, "namesave", 5000);
}
