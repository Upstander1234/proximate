// shotClips.mjs: screenshot of the clip lab (/sim3d-clips.html), a contact sheet of one pose or clip.
//   node tools/browser/shotClips.mjs --pose=walk --n=8 --out=walk.png [--view=side]
// Needs the dev server (PROXIMATE_URL, default :5391). Software GL, so it works headless on any machine.
import { chromium } from "playwright";
const args = Object.fromEntries(process.argv.slice(2).map((a) => { const [k, v] = a.replace(/^--/, "").split("="); return [k, v ?? true]; }));
const BASE = process.env.PROXIMATE_URL ?? "http://127.0.0.1:5391";
const b = await chromium.launch({ headless: true, executablePath: process.env.PROXIMATE_CHROMIUM || undefined, args: ["--use-angle=swiftshader", "--enable-unsafe-swiftshader"] });
const pg = await b.newPage({ viewport: { width: 1600, height: 520 } });
const errs = []; pg.on("pageerror", (e) => errs.push(e.message));
const qs = new URLSearchParams({ pose: args.pose ?? "walk", n: args.n ?? "8", view: args.view ?? "side", build: args.build ?? "a" });
await pg.goto(`${BASE}/sim3d-clips.html?${qs}`);
await pg.waitForFunction(() => window.__clipLabReady, null, { timeout: 120000 });
await pg.screenshot({ path: args.out ?? "clips.png" });
console.log("wrote", args.out ?? "clips.png", errs.length ? `errors: ${errs.join("; ")}` : "no page errors");
await b.close();
