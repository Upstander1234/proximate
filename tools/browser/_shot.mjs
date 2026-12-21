import { chromium } from "playwright";
const b = await chromium.launch({ headless: true, executablePath: process.env.PROXIMATE_CHROMIUM || undefined, args: ["--use-angle=swiftshader", "--enable-unsafe-swiftshader"] });
const pg = await b.newPage({ viewport: { width: 1200, height: 1100 } });
pg.on("pageerror", (e) => console.log("PAGEERROR", e.message));
await pg.goto("http://127.0.0.1:5391/sim3d-map.html?map=city3d", { waitUntil: "networkidle" });
await pg.waitForTimeout(2500);
console.log(await pg.evaluate(() => document.body.innerText.slice(0, 300)));
await pg.screenshot({ path: "/private/tmp/claude-501/s/970685284779/scratchpad/citymap.png", fullPage: true });
await b.close();
