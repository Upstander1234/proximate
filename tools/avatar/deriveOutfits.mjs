// Derives new outfit bases from the uniform drawing (medic_bunnoglasses) by repainting its insignia and adding
// garment details (tie, badges, patches). Because every new base is the SAME drawing, edited in place, it keeps the
// pixel registration the parts kit depends on, so each outfit gets all hairstyles and glasses through composeKit.
//   node tools/avatar/deriveOutfits.mjs        -> tools/avatar/derived/<id>/ (layers + manifest; not bundled)
// Shirt and trousers stay recolourable (player/baker colours); insignia are drawn as fixed (unrecoloured) art.
import sharp from "sharp";
import fs from "node:fs";
import path from "node:path";

const SRC = "src/avatar/sprites/medic_bunnoglasses", OUT = "tools/avatar/derived";
const W = 479, H = 1024, N = W * H;
const man = JSON.parse(fs.readFileSync(path.join(SRC, "manifest.json"), "utf8"));
const load = async (name) => { const L = man.layers.find((l) => l.name === name); return sharp(path.join(SRC, L.file)).ensureAlpha().raw().toBuffer(); };

// the four EMS insignia on the uniform, in source pixels
const BOX = { nameTag: [131, 371, 186, 397], chest: [214, 369, 288, 405], shoulder: [335, 333, 392, 407], sleeveTab: [354, 403, 402, 446] };
const inBox = (i, [x0, y0, x1, y1]) => { const x = i % W, y = (i / W) | 0; return x >= x0 && x <= x1 && y >= y0 && y <= y1; };
function erode(m, r) { let cur = m; for (let k = 0; k < r; k++) { const o = new Uint8Array(N); for (let i = W; i < N - W; i++) { const x = i % W; o[i] = cur[i] && x > 0 && x < W - 1 && cur[i - 1] && cur[i + 1] && cur[i - W] && cur[i + W] ? 1 : 0; } cur = o; } return cur; }

// placket centre line (the tie follows it), measured on the drawing
const PLACKET = [[336, 226], [350, 216], [372, 203], [395, 194], [417, 188], [445, 185], [470, 185], [500, 187], [530, 190], [572, 193]];
const placketX = (y) => { for (let k = 1; k < PLACKET.length; k++) { const [y0, x0] = PLACKET[k - 1], [y1, x1] = PLACKET[k]; if (y <= y1) return x0 + ((x1 - x0) * (y - y0)) / (y1 - y0); } return PLACKET.at(-1)[1]; };
function tiePath(top = 338, end = 578) {
  const L = [], R = []; for (let y = top + 10; y <= end - 14; y += 6) { const t = (y - top) / (end - top), w = 4 + 5.5 * t; const x = placketX(y); L.push(`${(x - w).toFixed(1)},${y}`); R.unshift(`${(x + w).toFixed(1)},${y}`); }
  const xe = placketX(end); const knot = (() => { const x = placketX(top); return `M${x - 6},${top} L${x + 6},${top} L${x + 4},${top + 11} L${x - 4},${top + 11} Z`; })();
  return { blade: `M${L.join(" L")} L${xe},${end} L${R.join(" L")} Z`, knot };
}
const shield = (cx, cy, w, h) => `M${cx - w / 2},${cy - h / 2} Q${cx},${cy - h / 2 - h * 0.12} ${cx + w / 2},${cy - h / 2} L${cx + w / 2},${cy + h * 0.05} Q${cx + w / 2},${cy + h * 0.35} ${cx},${cy + h / 2} Q${cx - w / 2},${cy + h * 0.35} ${cx - w / 2},${cy + h * 0.05} Z`;
const star = (cx, cy, r, n = 5, k = 0.45) => { const p = []; for (let i = 0; i < n * 2; i++) { const a = -Math.PI / 2 + (i * Math.PI) / n, rr = i % 2 ? r * k : r; p.push(`${(cx + rr * Math.cos(a)).toFixed(1)},${(cy + rr * Math.sin(a)).toFixed(1)}`); } return `M${p.join(" L")} Z`; };
const maltese = (cx, cy, r) => { const arm = (a) => { const c = Math.cos(a), s = Math.sin(a), q = (u, v) => `${(cx + u * c - v * s).toFixed(1)},${(cy + u * s + v * c).toFixed(1)}`; return `M${q(r * 0.12, 0)} L${q(r, -r * 0.5)} L${q(r * 0.78, 0)} L${q(r, r * 0.5)} Z`; }; return [0, 1, 2, 3].map((k) => arm((k * Math.PI) / 2)).join(" "); };
const plate = (fill, stroke) => `<path d="M136.5 375.5L181.5 380.5L179.8 392.6L134.6 388.6Z" fill="${fill}" stroke="${stroke}" stroke-width=".9"/>`;
const SH = { cx: 362, cy: 369, rot: -14 }; // shoulder patch
const shoulderPatch = (inner) => `<g transform="rotate(${SH.rot} ${SH.cx} ${SH.cy})">${inner}</g>`;
const txt = (x, y, s, fill, t, extra = "") => `<text x="${x}" y="${y}" font-family="Arial, Helvetica, sans-serif" font-weight="bold" font-size="${s}" fill="${fill}" text-anchor="middle" ${extra}>${t}</text>`;

const OUTFITS = {
  police: {
    label: "Police uniform", tie: "#1b2236",
    svg: () => plate("#c9ccd2", "#7d828c")
      + `<g transform="rotate(5 246 387)"><path d="${shield(246, 387, 24, 30)}" fill="#d6b04a" stroke="#7a5b14" stroke-width="1"/><circle cx="246" cy="386" r="6.4" fill="#b8902c" stroke="#7a5b14" stroke-width=".7"/><path d="${star(246, 386, 4.6)}" fill="#f3dc8c"/></g>`
      + shoulderPatch(`<path d="${shield(SH.cx, SH.cy, 40, 54)}" fill="#1c2747" stroke="#d6b04a" stroke-width="2.2"/>${txt(SH.cx, SH.cy - 13, 7.5, "#e7c766", "POLICE")}<path d="${star(SH.cx, SH.cy + 5, 10, 7, 0.55)}" fill="#d6b04a" stroke="#7a5b14" stroke-width=".6"/>`),
  },
  fire: {
    label: "Fire station uniform", tie: null,
    svg: () => plate("#c9ccd2", "#7d828c")
      + `<g transform="rotate(5 246 387)"><path d="${maltese(246, 387, 14)}" fill="#d6b04a" stroke="#7a5b14" stroke-width=".8"/><circle cx="246" cy="387" r="3.4" fill="#b52a22" stroke="#7a5b14" stroke-width=".5"/></g>`
      + shoulderPatch(`<path d="${shield(SH.cx, SH.cy, 40, 54)}" fill="#1c2340" stroke="#c9332a" stroke-width="2.2"/><path d="${maltese(SH.cx, SH.cy + 2, 15)}" fill="#c9332a" stroke="#f0d27a" stroke-width=".8"/>${txt(SH.cx, SH.cy + 5, 6.5, "#fff", "FIRE")}`)
      + `<g transform="rotate(-16 378 424)"><rect x="361" y="416" width="34" height="15" rx="2" fill="#b52a22" stroke="#5e1410" stroke-width="1"/>${txt(378, 427.5, 9, "#fff", "FIRE")}</g>`,
  },
  security: {
    label: "Security uniform", tie: "#14151a",
    svg: () => plate("#c9ccd2", "#7d828c")
      + `<g transform="rotate(5 246 387)"><path d="${shield(246, 387, 24, 30)}" fill="#c8ccd4" stroke="#5c616c" stroke-width="1"/><path d="${star(246, 386, 6.5)}" fill="#8d939e"/></g>`
      + shoulderPatch(`<rect x="${SH.cx - 21}" y="${SH.cy - 16}" width="42" height="32" rx="5" fill="#111216" stroke="#c8ccd4" stroke-width="1.8"/>${txt(SH.cx, SH.cy + 3.5, 7.2, "#e9ebef", "SECURITY")}`),
  },
  ranger: {
    label: "Park ranger uniform", tie: null,
    svg: () => plate("#d8c48a", "#7d6a34")
      + `<g transform="rotate(5 246 387)"><circle cx="246" cy="387" r="12.5" fill="#d6b04a" stroke="#7a5b14" stroke-width="1"/><path d="${star(246, 387, 7.5)}" fill="#f3dc8c" stroke="#7a5b14" stroke-width=".5"/></g>`
      + shoulderPatch(`<path d="M${SH.cx},${SH.cy - 28} Q${SH.cx + 24},${SH.cy - 14} ${SH.cx + 20},${SH.cy + 6} Q${SH.cx + 12},${SH.cy + 22} ${SH.cx},${SH.cy + 28} Q${SH.cx - 12},${SH.cy + 22} ${SH.cx - 20},${SH.cy + 6} Q${SH.cx - 24},${SH.cy - 14} ${SH.cx},${SH.cy - 28} Z" fill="#6b4a2b" stroke="#e9dcb5" stroke-width="1.6"/><path d="M${SH.cx - 13},${SH.cy + 10} L${SH.cx - 4},${SH.cy - 10} L${SH.cx + 2},${SH.cy} L${SH.cx + 6},${SH.cy - 6} L${SH.cx + 14},${SH.cy + 10} Z" fill="#2f5d34"/>${txt(SH.cx, SH.cy - 14, 5.8, "#efe3bd", "RANGER")}<rect x="${SH.cx - 14}" y="${SH.cy + 11}" width="28" height="4" fill="#efe3bd"/>`),
  },
};

const layers0 = {}; for (const L of man.layers) layers0[L.name] = await load(L.name);
const sil = new Uint8Array(N); for (const b of Object.values(layers0)) for (let i = 0; i < N; i++) if (b[i * 4 + 3] > 40) sil[i] = 1;
const interior = erode(sil, 3);
const shirtA = new Uint8Array(N); for (let i = 0; i < N; i++) shirtA[i] = layers0.shirt[i * 4 + 3] > 40 || layers0.fixed[i * 4 + 3] > 40 ? 1 : 0;

function stripInsignia() {
  const shirt = Buffer.from(layers0.shirt), fixed = Buffer.from(layers0.fixed), ink = Buffer.from(layers0.ink);
  const hole = new Uint8Array(N);
  for (let i = 0; i < N; i++) { if (!Object.values(BOX).some((b) => inBox(i, b))) continue; if (fixed[i * 4 + 3]) { fixed[i * 4 + 3] = 0; if (sil[i]) hole[i] = 1; } if (interior[i] && (ink[i * 4 + 3] || shirt[i * 4 + 3])) { ink[i * 4 + 3] = 0; hole[i] = 1; } }
  // fill holes from surrounding shirt by diffusion, then keep a little of the original fold value where the patch was
  const known = new Uint8Array(N); for (let i = 0; i < N; i++) known[i] = !hole[i] && shirt[i * 4 + 3] > 200 ? 1 : 0;
  const col = new Float32Array(N * 3); for (let i = 0; i < N; i++) if (known[i]) for (let c = 0; c < 3; c++) col[i * 3 + c] = shirt[i * 4 + c];
  const todo = []; for (let i = 0; i < N; i++) if (hole[i]) todo.push(i);
  const has = Uint8Array.from(known);
  for (let it = 0; it < 400; it++) for (const i of todo) { let s0 = 0, s1 = 0, s2 = 0, n = 0; for (const j of [i - 1, i + 1, i - W, i + W]) if (has[j]) { s0 += col[j * 3]; s1 += col[j * 3 + 1]; s2 += col[j * 3 + 2]; n++; } if (n) { col[i * 3] = s0 / n; col[i * 3 + 1] = s1 / n; col[i * 3 + 2] = s2 / n; has[i] = 1; } }
  for (const i of todo) { for (let c = 0; c < 3; c++) shirt[i * 4 + c] = Math.round(col[i * 3 + c]); shirt[i * 4 + 3] = 255; }
  return { shirt, fixed, ink };
}

const lum = (b, i) => (0.299 * b[i * 4] + 0.587 * b[i * 4 + 1] + 0.114 * b[i * 4 + 2]) / 255;
fs.mkdirSync(OUT, { recursive: true });
for (const [key, o] of Object.entries(OUTFITS)) {
  const { shirt, fixed, ink } = stripInsignia();
  // fold shading of the shirt (local value against its own mean), applied to everything drawn on top of it
  let ms = 0, mn = 0; for (let i = 0; i < N; i++) if (shirt[i * 4 + 3] > 200) { ms += lum(shirt, i); mn++; } ms /= mn;
  const shadeAt = (i) => (shirt[i * 4 + 3] > 100 ? Math.min(1.25, Math.max(0.6, 0.35 + 0.65 * (lum(shirt, i) / ms))) : 1);
  let svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}">`;
  if (o.tie) { const t = tiePath(); svg += `<path d="${t.blade}" fill="${o.tie}" stroke="#08090c" stroke-width="1.1"/><path d="${t.knot}" fill="${o.tie}" stroke="#08090c" stroke-width="1.1"/><path d="M${placketX(470) - 7},470 L${placketX(470) + 7},468" stroke="#c9ccd2" stroke-width="2"/>`; }
  svg += o.svg() + "</svg>";
  const art = await sharp(Buffer.from(svg)).ensureAlpha().raw().toBuffer();
  for (let i = 0; i < N; i++) {
    const a = art[i * 4 + 3]; if (!a || !shirtA[i]) continue; const s = shadeAt(i), f = a / 255, fa = fixed[i * 4 + 3] / 255, oa = f + fa * (1 - f);
    for (let c = 0; c < 3; c++) fixed[i * 4 + c] = Math.round((Math.min(255, art[i * 4 + c] * s) * f + fixed[i * 4 + c] * fa * (1 - f)) / oa);
    fixed[i * 4 + 3] = Math.round(oa * 255);
  }
  const id = `medic_bun_${key}`, dir = path.join(OUT, id); fs.mkdirSync(dir, { recursive: true });
  const bufs = { ...layers0, shirt, fixed, ink }; const layers = [];
  for (const L of man.layers) { await sharp(bufs[L.name], { raw: { width: W, height: H, channels: 4 } }).webp({ quality: 90, alphaQuality: 95, effort: 6 }).toFile(path.join(dir, L.file)); layers.push(L); }
  fs.writeFileSync(path.join(dir, "manifest.json"), JSON.stringify({ ...man, id, label: `EMT (${o.label})`, overlay: null, outfitKind: key, outfitLabel: o.label, derivedFrom: man.id, layers }, null, 1));
  console.log(id);
}
