// Starts a Vite dev server and a Chromium page with tools/avatar/harness loaded. Returns { page, close }.
import { createServer } from "vite";
import { chromium } from "playwright";
export async function openHarness() {
  const server = await createServer({ server: { port: 0, strictPort: false }, logLevel: "error" });
  await server.listen(); const port = server.httpServer.address().port;
  const browser = await chromium.launch(process.env.PROXIMATE_CHROMIUM ? { executablePath: process.env.PROXIMATE_CHROMIUM } : {});
  const page = await browser.newPage({ viewport: { width: 1600, height: 1200 } });
  const errors = []; page.on("pageerror", (e) => errors.push(e.message)); page.on("console", (m) => { if (m.type() === "error") errors.push(m.text()); });
  await page.goto(`http://localhost:${port}/tools/avatar/harness/index.html`);
  await page.waitForFunction(() => window.harnessReady, null, { timeout: 60000 });
  return { page, errors, close: async () => { await browser.close(); await server.close(); } };
}
