// Builds ART_BRIEF.pdf: the brief with each section's reference images embedded where it says "Attach:".
// Run: node docs/art-brief/build_pdf.mjs   (uses playwright's Chromium; PROXIMATE_CHROMIUM overrides the browser)
import fs from "node:fs"; import path from "node:path";
import { chromium } from "playwright";
const HERE = path.dirname(new URL(import.meta.url).pathname);
const md = fs.readFileSync(path.join(HERE, "ART_BRIEF.md"), "utf8");
const esc = (s) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
const inline = (s) => esc(s).replace(/`([^`]+)`/g, "<code>$1</code>").replace(/\*\*([^*]+)\*\*/g, "<b>$1</b>");
const img = (f) => `<figure><img src="data:image/jpeg;base64,${fs.readFileSync(path.join(HERE, f)).toString("base64")}"><figcaption>${f.replace("refs/", "")}</figcaption></figure>`;
const lines = md.split("\n"); let html = "", i = 0;
while (i < lines.length) {
  const l = lines[i];
  if (/^#{1,3} /.test(l)) { const n = l.match(/^#+/)[0].length, t = l.slice(n + 1); html += `<h${n}${t.startsWith("Section") ? ' class="sec"' : ""}>${inline(t)}</h${n}>`; i++; }
  else if (/^---\s*$/.test(l)) { html += "<hr>"; i++; }
  else if (l.startsWith("Attach:")) {   // gather the paragraph, then show the images it names
    let p = l; while (lines[i + 1] && lines[i + 1].trim()) p += " " + lines[++i]; i++;
    const files = [...p.matchAll(/`(refs\/[^`]+)`/g)].map((m) => m[1]);
    html += `<p class="attach"><b>Attach these reference images:</b></p><div class="refs">${files.map(img).join("")}</div>`;
  }
  else if (l.startsWith(">")) { let q = ""; while (lines[i]?.startsWith(">")) q += lines[i++].replace(/^>\s?/, "") + " "; html += `<blockquote>${inline(q.trim())}</blockquote>`; }
  else if (l.startsWith("|")) {
    const rows = []; while (lines[i]?.startsWith("|")) rows.push(lines[i++]);
    const cells = (r) => r.slice(1, -1).split(/(?<!\\)\|/).map((c) => inline(c.trim()));
    html += "<table><tr>" + cells(rows[0]).map((c) => `<th>${c}</th>`).join("") + "</tr>" +
      rows.slice(2).map((r) => "<tr>" + cells(r).map((c) => `<td>${c}</td>`).join("") + "</tr>").join("") + "</table>";
  }
  else if (/^(\d+\.|-) /.test(l)) { const ord = /^\d/.test(l); let items = [];
    while (lines[i] && /^(\d+\.|-) |^   /.test(lines[i])) { if (/^(\d+\.|-) /.test(lines[i])) items.push(lines[i].replace(/^(\d+\.|-) /, "")); else items[items.length - 1] += " " + lines[i].trim(); i++; }
    html += `<${ord ? "ol" : "ul"}>${items.map((t) => `<li>${inline(t)}</li>`).join("")}</${ord ? "ol" : "ul"}>`; }
  else if (l.trim()) { let p = l; while (lines[i + 1]?.trim() && !/^(#|\||>|-|\d+\.)/.test(lines[i + 1])) p += " " + lines[++i]; i++; html += `<p>${inline(p)}</p>`; }
  else i++;
}
const page = `<!doctype html><meta charset="utf-8"><style>
body{font:11.5px/1.5 -apple-system,Helvetica,Arial,sans-serif;color:#1d2328;margin:0}
h1{font-size:22px;margin:0 0 6px}h2{font-size:16px;margin:22px 0 6px;padding-top:6px;border-top:2px solid #c96b2c}
h2.sec{break-before:page}hr{display:none}
blockquote{margin:8px 0;padding:8px 12px;background:#fff6ec;border-left:4px solid #c96b2c;font-style:italic}
table{border-collapse:collapse;width:100%;margin:8px 0}th,td{border:1px solid #d5d9dc;padding:4px 6px;vertical-align:top;text-align:left}
th{background:#eef1f3}tr{break-inside:avoid}code{background:#eef1f3;padding:0 3px;border-radius:3px;font-size:10.5px}
.refs{display:flex;gap:8px;flex-wrap:wrap;margin:6px 0 10px;break-inside:avoid}
figure{margin:0;text-align:center}figure img{height:150px;border:1px solid #d5d9dc;border-radius:4px}
figcaption{font-size:9.5px;color:#66707a}.attach{margin-bottom:2px}</style><body>${html}</body>`;
fs.writeFileSync(path.join(HERE, "ART_BRIEF.html"), page);
const browser = await chromium.launch(process.env.PROXIMATE_CHROMIUM ? { executablePath: process.env.PROXIMATE_CHROMIUM } : {});
const p = await browser.newPage(); await p.setContent(page, { waitUntil: "load" });
await p.pdf({ path: path.join(HERE, "ART_BRIEF.pdf"), format: "Letter", margin: { top: "0.6in", bottom: "0.6in", left: "0.6in", right: "0.6in" }, printBackground: true });
await browser.close(); console.log("wrote ART_BRIEF.pdf and ART_BRIEF.html");
