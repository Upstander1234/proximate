// Copies the Spaced Lab web app into public/spacedlab/ so Proximate can serve
// it as the Education Mode flashcard tab (src/education/SpacedLabTab.jsx).
//
//   node scripts/sync-spacedlab.mjs [path/to/SpacedLab]
//
// Defaults to ../SpacedLab next to this repo. Copies the renderer only, never
// the personal lecture content (lectures/content, slides, fc), and adds the
// iframe bridge script ahead of app.js. Rerun after changing Spaced Lab.

import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const src = path.resolve(process.argv[2] || path.join(root, "..", "SpacedLab"));
const renderer = path.join(src, "renderer");
const out = path.join(root, "public", "spacedlab");

if (!fs.existsSync(path.join(renderer, "app.js"))) {
  console.error(`No Spaced Lab renderer at ${renderer}`);
  process.exit(1);
}

const SKIP = new Set(["lectures"]);
const LECTURE_FILES = ["cardmech.js", "ptable.svg", "ptable-large.svg"];

fs.rmSync(out, { recursive: true, force: true });
fs.mkdirSync(out, { recursive: true });
for (const name of fs.readdirSync(renderer)) {
  if (SKIP.has(name) || name.startsWith(".")) continue;
  fs.cpSync(path.join(renderer, name), path.join(out, name), { recursive: true });
}
fs.mkdirSync(path.join(out, "lectures"), { recursive: true });
for (const f of LECTURE_FILES) {
  const p = path.join(renderer, "lectures", f);
  if (fs.existsSync(p)) fs.copyFileSync(p, path.join(out, "lectures", f));
}

fs.copyFileSync(path.join(src, "tools", "proximate-bridge.js"), path.join(out, "proximate-bridge.js"));
const indexPath = path.join(out, "index.html");
let html = fs.readFileSync(indexPath, "utf8");
const tag = '<script src="proximate-bridge.js"></script>';
if (!html.includes('<script src="app.js">')) throw new Error("index.html has no app.js script tag");
html = html.replace('<script src="app.js">', `${tag}<script src="app.js">`);
// Spaced Lab's desktop CSP is kept; it already limits the page to its own files.
fs.writeFileSync(indexPath, html);

let files = 0;
let bytes = 0;
const walk = (d) => {
  for (const e of fs.readdirSync(d, { withFileTypes: true })) {
    const p = path.join(d, e.name);
    if (e.isDirectory()) walk(p);
    else {
      files++;
      bytes += fs.statSync(p).size;
    }
  }
};
walk(out);
console.log(`Synced ${files} files (${(bytes / 1e6).toFixed(1)} MB) from ${renderer} to ${out}`);
