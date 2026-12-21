import { createServer } from "vite";
import { preload } from "./preload.mjs";
const s = await createServer({ server: { middlewareMode: true }, appType: "custom", logLevel: "error", root: process.cwd() });
const idx = await s.ssrLoadModule("/src/avatar/index.js"); let bad = 0;
await preload(idx);
for (let i = 1; i <= 200; i++) for (const pose of ["stand","three","sit","lean","back"]) { try { const svg = idx.avatarSvg(idx.newAvatar(i), { pose, uniform: i % 2 ? "ems911" : undefined }); if (!svg.startsWith("<svg") || /NaN|undefined/.test(svg)) bad++; } catch (e) { bad++; if (bad < 3) console.log(e.message); } }
console.log("bad", bad); await s.close();
