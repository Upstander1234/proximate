// Pure town-plan geometry for the Go out map: street grid, snapping, routing, buildings, labels.
// No React, no life.js import, so it is testable on its own.

// ---- Town plan art -------------------------------------------------------------------------
// Everything below is deterministic (hash of grid cell), so the plan never shimmers between renders.
export const W = 800, H = 600;
export const AVE_STEP = 66, ST_STEP = 50, AVE_OFF = 40, ST_OFF = 30; // avenue spacing (x), street spacing (y)
const BUILD_TINT = {
  campus: ["#3a4a6a", "#44577a", "#34415c"],
  downtown: ["#5a4d38", "#6b5b40", "#4d4332"],
  riverside: ["#3b5a4a", "#46665a", "#34503f"],
  eastside: ["#5a3f5e", "#664869", "#4d3550"],
  industrial: ["#4a4d55", "#575b64", "#3f424a"],
  offshore: ["#3a4f5e", "#44596a", "#344653"],
};
function hash2(i, j, k = 0) {
  let h = (i * 374761393 + j * 668265263 + k * 2147483647) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

// The street network: avenues (x) and streets (y). Landmarks sit on intersections.
export const AVE_X = [], ST_Y = [];
for (let x = AVE_OFF; x < W - 20; x += AVE_STEP) AVE_X.push(x);
for (let y = ST_OFF; y < H - 20; y += ST_STEP) ST_Y.push(y);
export const isMajor = (i) => i % 3 === 1;
export const riverYFor = (base, x) => base + Math.sin(x / 130) * 18;

// Put every place on its own intersection, nearest its real position, keeping the river clear.
export function snapToGrid(pins, riverBase) {
  const nodes = [];
  AVE_X.forEach((x, i) => ST_Y.forEach((y, j) => {
    if (Math.abs(y - riverYFor(riverBase, x)) < 30) return;
    nodes.push({ i, j, x, y, taken: false });
  }));
  const order = [...pins].sort((a, b) => (b.here - a.here) || a.id.localeCompare(b.id));
  const placed = {};
  for (const pin of order) {
    let best = null, bd = Infinity;
    for (const n of nodes) {
      if (n.taken) continue;
      const d = Math.hypot(n.x - pin.svgX, n.y - pin.svgY);
      if (d < bd) { bd = d; best = n; }
    }
    if (!best) { placed[pin.id] = { ...pin, node: null }; continue; }
    best.taken = true;
    placed[pin.id] = { ...pin, svgX: best.x, svgY: best.y, node: [best.i, best.j] };
  }
  return pins.map((p) => placed[p.id]);
}

// Shortest drive along the street grid (Dijkstra; major roads are quicker). Returns grid nodes, start to end.
export function routeOnGrid(from, to) {
  if (!from || !to) return [];
  const key = (i, j) => i + "," + j;
  const dist = { [key(...from)]: 0 }, prev = {}, done = new Set();
  const open = [[0, from[0], from[1]]];
  while (open.length) {
    open.sort((a, b) => a[0] - b[0]);
    const [d, i, j] = open.shift();
    const k = key(i, j);
    if (done.has(k)) continue;
    done.add(k);
    if (i === to[0] && j === to[1]) break;
    for (const [di, dj] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const ni = i + di, nj = j + dj;
      if (ni < 0 || nj < 0 || ni >= AVE_X.length || nj >= ST_Y.length) continue;
      // moving along a street (di) or an avenue (dj); the road being driven decides the speed
      const len = di ? AVE_STEP : ST_STEP;
      const road = di ? isMajor(j) : isMajor(i);
      const nd = d + len * (road ? 0.75 : 1);
      const nk = key(ni, nj);
      if (nd < (dist[nk] ?? Infinity)) { dist[nk] = nd; prev[nk] = k; open.push([nd, ni, nj]); }
    }
  }
  const path = [];
  let k = key(...to);
  if (dist[k] === undefined) return [];
  while (k) { const [i, j] = k.split(",").map(Number); path.unshift([i, j]); k = prev[k]; }
  return path;
}

function nearestPin(pins, x, y) {
  let best = null, bd = Infinity;
  for (const p of pins) {
    const d = Math.hypot(p.svgX - x, p.svgY - y);
    if (d < bd) { bd = d; best = p; }
  }
  return { pin: best, dist: bd };
}

// Streets, river, parks and buildings for the plan.
export function buildPlan(pins, riverBase) {
  const riverY = (x) => riverYFor(riverBase, x);
  const river = `M0 ${riverY(0)} ` + Array.from({ length: 17 }, (_, i) => `L${(i + 1) * 50} ${riverY((i + 1) * 50).toFixed(1)}`).join(" ");
  const avenues = AVE_X.map((at, i) => ({ at, major: isMajor(i) }));
  const streets = ST_Y.map((at, i) => ({ at, major: isMajor(i) }));
  const blocks = [];
  const xs = [0, ...avenues.map((a) => a.at), W], ys = [0, ...streets.map((s) => s.at), H];
  for (let i = 0; i < xs.length - 1; i++) {
    for (let j = 0; j < ys.length - 1; j++) {
      const w0 = i === 0 ? 0 : (avenues[i - 1].major ? 8 : 5), w1 = i === xs.length - 2 ? 0 : (avenues[i].major ? 8 : 5);
      const h0 = j === 0 ? 0 : (streets[j - 1].major ? 8 : 5), h1 = j === ys.length - 2 ? 0 : (streets[j].major ? 8 : 5);
      const x0 = xs[i] + w0 + 3, x1 = xs[i + 1] - w1 - 3, y0 = ys[j] + h0 + 3, y1 = ys[j + 1] - h1 - 3;
      if (x1 - x0 < 14 || y1 - y0 < 14) continue;
      const cx = (x0 + x1) / 2, cy = (y0 + y1) / 2;
      if (Math.abs(cy - riverY(cx)) < 30) continue; // river band
      const { pin, dist } = nearestPin(pins, cx, cy);
      const district = pin?.district || "downtown";
      const park = pin && pin.category === "outdoors" && dist < 70;
      const tints = BUILD_TINT[district] || BUILD_TINT.downtown;
      const lots = [];
      if (park) {
        for (let t = 0; t < 7; t++) lots.push({ tree: true, x: x0 + 8 + hash2(i, j, t) * (x1 - x0 - 16), y: y0 + 8 + hash2(j, i, t + 9) * (y1 - y0 - 16), r: 3 + hash2(i, t, j) * 3 });
      } else {
        const cols = (x1 - x0) > 60 ? 2 : 1, rows = (y1 - y0) > 46 ? 2 : 1;
        const lw = (x1 - x0) / cols, lh = (y1 - y0) / rows;
        for (let cc = 0; cc < cols; cc++) for (let rr = 0; rr < rows; rr++) {
          const r1 = hash2(i * 7 + cc, j * 5 + rr, 1), r2 = hash2(i * 7 + cc, j * 5 + rr, 2), r3 = hash2(i * 7 + cc, j * 5 + rr, 3);
          if (r1 < 0.1) continue; // empty lot
          const inset = 2 + r2 * 3;
          const bx = x0 + cc * lw + inset, by = y0 + rr * lh + inset, bw = lw - inset * 2 - r3 * 6, bh = lh - inset * 2 - r2 * 5;
          if (bw < 8 || bh < 8) continue;
          // keep the landmark's own lot clear
          if (pins.some((p) => Math.abs(p.svgX - (bx + bw / 2)) < bw / 2 + 12 && Math.abs(p.svgY - (by + bh / 2)) < bh / 2 + 12)) continue;
          lots.push({ x: bx, y: by, w: bw, h: bh, fill: tints[Math.floor(r1 * 3) % 3], roof: hash2(i, j, cc * 3 + rr) > 0.55 });
        }
      }
      blocks.push({ x0, y0, x1, y1, park, lots, key: `${i}-${j}` });
    }
  }
  return { river, riverY, avenues, streets, blocks };
}

// ---- Projection (shared with the component so tests lay out pins exactly as drawn) -----------

// Convert GEO coordinates (km-ish) to SVG viewBox coordinates
export function geoToSvg(geo, bounds, padding = 60) {
  const { minX, maxX, minY, maxY } = bounds;
  const width = Math.max(maxX - minX, 0.01);
  const height = Math.max(maxY - minY, 0.01);
  const scale = Math.min((800 - padding * 2) / width, (600 - padding * 2) / height);
  const x = padding + (800 - padding * 2 - width * scale) / 2 + (geo.x - minX) * scale;
  const y = padding + (600 - padding * 2 - height * scale) / 2 + (maxY - geo.y) * scale; // north is up
  return { x: Math.min(800 - padding / 2, Math.max(padding / 2, x)), y: Math.min(600 - padding / 2, Math.max(padding / 2, y)) };
}

// Bounds from the 8th to 92nd percentile of each axis (plus a margin) so one far-off place,
// like an offshore platform, does not squash the town into a corner. Outliers clamp to the frame edge.
export function computeBounds(geos) {
  const span = (key) => {
    const v = geos.map((geo) => geo[key]).sort((x, y) => x - y);
    if (!v.length) return [0, 1];
    const lo = v[Math.floor((v.length - 1) * 0.12)], hi = v[Math.ceil((v.length - 1) * 0.88)];
    const m = Math.max(hi - lo, 0.5) * 0.06;
    return [lo - m, hi + m];
  };
  const [minX, maxX] = span("x"), [minY, maxY] = span("y");
  return { minX, maxX, minY, maxY };
}

export function riverBaseFor(pins) {
  const river = pins.filter((p) => p.district === "riverside");
  return river.length ? river.reduce((a, p) => a + p.svgY, 0) / river.length + 46 : 520;
}

// ---- Markers, district titles and labels ----------------------------------------------------

export const PIN_SIZE = 22;

// Half-width of a marker's footprint: the disc plus hover growth and stroke, or the "here" halo.
const markerHalf = (pin) => PIN_SIZE / 2 + (pin.here ? 8 : 2);
export function markerBox(pin) {
  const r = markerHalf(pin);
  return { x: pin.svgX - r, y: pin.svgY - r, w: r * 2, h: r * 2 };
}

export const DISTRICT_LABELS = {
  campus: "Campus",
  downtown: "Downtown",
  riverside: "Riverside",
  eastside: "Eastside",
  industrial: "Industrial",
  offshore: "Offshore",
};

// Where each district title is drawn, with its box (11px mono plus letterSpacing 2, about 8.6 per char).
export function districtTitles(pins) {
  const groups = {};
  for (const p of pins) (groups[p.district] ||= []).push(p);
  return Object.entries(groups).map(([district, list]) => {
    const text = (DISTRICT_LABELS[district] || DISTRICT_LABELS.campus).toUpperCase();
    const x = list.reduce((a, p) => a + p.svgX, 0) / list.length;
    const y = Math.max(14, Math.min(...list.map((p) => p.svgY)) - 24);
    const w = text.length * 8.6;
    return { district, text, x, y, box: { x: x - w / 2, y: y - 10, w, h: 13 } };
  });
}

// The one source of label geometry: placement and the drawn background rect both use it.
export function labelBox(pin, cand) {
  const w = pin.name.length * 5.4 + 8, h = 14;
  const left = cand.anchor === "start" ? cand.dx - 3 : cand.anchor === "end" ? cand.dx - w + 3 : cand.dx - w / 2;
  return { x: pin.svgX + left, y: pin.svgY + cand.dy - 10, w, h };
}

// Candidate positions in preference order, each clear of the pin's own marker.
export function labelCandidates(pin) {
  const r = markerHalf(pin);
  const side = r + 4, above = -(r + 5), below = r + 11;
  return [
    { dx: side, dy: 4, anchor: "start" },
    { dx: -side, dy: 4, anchor: "end" },
    { dx: 0, dy: below, anchor: "middle" },
    { dx: 0, dy: above, anchor: "middle" },
    { dx: 6, dy: above, anchor: "start" },
    { dx: -6, dy: above, anchor: "end" },
    { dx: 6, dy: below, anchor: "start" },
    { dx: -6, dy: below, anchor: "end" },
  ];
}

// Greedy label placement: priority first. A label that would cover a marker, a district title or a
// label already placed, or leave the map, is dropped (hover or focus still shows it).
export function placeLabels(pins, cap = 18, obstacles = []) {
  const taken = [...pins.map(markerBox), ...obstacles];
  const out = {};
  const hit = (a, b) => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;
  const order = [...pins].sort((a, b) => (b.here - a.here) || (a.disabled - b.disabled) || a.name.localeCompare(b.name));
  for (const pin of order) {
    if (Object.keys(out).length >= cap) break;
    for (const cand of labelCandidates(pin)) {
      const box = labelBox(pin, cand);
      if (box.x < 2 || box.x + box.w > W - 2 || box.y < 2 || box.y + box.h > H - 2) continue;
      if (taken.some((q) => hit(box, q))) continue;
      taken.push(box);
      out[pin.id] = { ...cand, box };
      break;
    }
  }
  return out;
}
