// Contact sheet of every illustrated sprite, drawn twice: as authored and recoloured.
//   node tools/avatar/sheet.mjs [out.png]
import { createServer } from "vite";
import { chromium } from "playwright";
import fs from "node:fs";
import { preload } from "./preload.mjs";

const out = process.argv[2] || "tools/avatar/compare-out/sheet.png";
const server = await createServer({ server: { middlewareMode: true }, appType: "custom", logLevel: "error" });
const idx = await server.ssrLoadModule("/src/avatar/index.js");
await preload(idx);
const model = await server.ssrLoadModule("/src/avatar/model.ts");
const base = JSON.parse(JSON.stringify(model.DEFAULT_APPEARANCE));
const asDrawn = { ...base, skin: { ...base.skin, hex: "#fadac8" }, hair: { ...base.hair, color: "#ed9ea3" }, face: { ...base.face, eyeColor: "#65735d" }, outfit: [{ id: "uniformshort", main: "#444a64" }, { id: "cargo", main: "#424149" }] };
const recol = { ...base, skin: { ...base.skin, hex: "#a8735a" }, hair: { ...base.hair, color: "#2b2320" }, face: { ...base.face, eyeColor: "#6b4a2a" }, outfit: [{ id: "uniformshort", main: "#7a1f24" }, { id: "cargo", main: "#2f3a2a" }] };
const ids = Object.keys(idx.SPRITES).sort();
const cells = [];
for (const id of ids) for (const a of [asDrawn, recol]) cells.push(idx.avatarSvg({ ...a, sprite: id }, { name: "TRAN", rank: "EMT" }));
await server.close();
const html = `<body style="margin:0;background:#e4e4e4;display:grid;grid-template-columns:repeat(${Math.min(8, cells.length)},240px)">${cells.map((s) => `<img style="width:240px" src="data:image/svg+xml;base64,${Buffer.from(s).toString("base64")}">`).join("")}</body>`;
const b = await chromium.launch(); const p = await b.newPage({ viewport: { width: 240 * Math.min(8, cells.length), height: 600 } });
await p.setContent(html); await p.waitForTimeout(500);
await p.screenshot({ path: out, fullPage: true }); await b.close();
console.log(out, ids.join(", "));
