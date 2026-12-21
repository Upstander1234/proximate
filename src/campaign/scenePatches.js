// Hand-drawn corrections over generated scene art. Image models garble text and small props; instead of regenerating,
// we paint the broken spots ourselves as SVG in the image's own 1920x1080 pixel space and lay it over the scene with
// the same "cover" fit, so each patch lands exactly on the mistake. Tones were sampled from the image at each spot
// (the painting's lighting dims everything, so true whites would glow).
//
// Each entry: scene id -> SVG markup (no <svg> wrapper). Coordinates are pixels in the source image.
// Since 2026-12-01 these are BAKED into the painting files by tools/avatar/bakePatches.mjs (unpatched sources in
// tools/avatar/scenes/raw/), so the campaign's scenes get them too; edit here, then rerun the bake.

const HAND = "'Patrick Hand', 'Bradley Hand', 'Segoe Print', cursive";
const soft = `<filter id="sp-soft"><feGaussianBlur stdDeviation="0.6"/></filter>
`;

// PATROL station: the roster whiteboard, the wall poster, a bulletin-board note, one bin label, and floor stains.
function station() {
  // Whiteboard writing surface (inside the aluminium frame): x 578-1093, y 157-472.
  const wb = { x: 578, y: 157, w: 515, h: 315 };
  const cols = ["MON", "WED", "SAT"];
  const rows = [["BIKE", "P. Anand", "M. Webb", "P. Anand"], ["CART", "Marchetti / Blackwell", "Turner / Cole", "Marchetti / Blackwell"], ["FOOT", "You + partner", "You + partner", "You + partner"]];
  const gx = wb.x + 22, gy = wb.y + 86, cw = [70, 136, 136, 136], rh = 58;
  let grid = "";
  const xAt = (i) => gx + cw.slice(0, i).reduce((s, v) => s + v, 0);
  const W = cw.reduce((s, v) => s + v, 0);
  for (let r = 0; r <= rows.length; r++) grid += `<path d="M${gx} ${gy + 34 + r * rh}h${W}" stroke="#3b4660" stroke-width="2" opacity=".55"/>`;
  for (let c = 0; c <= cw.length; c++) grid += `<path d="M${xAt(c)} ${gy}v${34 + rows.length * rh}" stroke="#3b4660" stroke-width="2" opacity=".55"/>`;
  cols.forEach((d, i) => { grid += `<text x="${xAt(i + 1) + cw[i + 1] / 2}" y="${gy + 25}" text-anchor="middle" font-size="22" fill="#26324d">${d}</text>`; });
  rows.forEach((row, r) => row.forEach((t, c) => {
    const size = c === 0 ? 19 : t.length > 14 ? 14 : 17;
    grid += `<text x="${xAt(c) + cw[c] / 2}" y="${gy + 34 + r * rh + 36}" text-anchor="middle" font-size="${size}" fill="${c === 0 ? "#26324d" : "#2d3a5a"}">${t}</text>`;
  }));
  const board = `
    <linearGradient id="sp-wb" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#bcb6b5"/><stop offset=".6" stop-color="#b3afae"/><stop offset="1" stop-color="#a9a5a6"/></linearGradient>
    <rect x="${wb.x}" y="${wb.y}" width="${wb.w}" height="${wb.h}" fill="url(#sp-wb)"/>
    <rect x="${wb.x}" y="${wb.y}" width="${wb.w}" height="${wb.h}" fill="#ffffff" opacity=".05"/>
    <g font-family="${HAND}" filter="url(#sp-soft)">
      <text x="${wb.x + wb.w / 2}" y="${wb.y + 46}" text-anchor="middle" font-size="34" fill="#26324d">PATROL SHIFT ROSTER</text>
      <path d="M${wb.x + 120} ${wb.y + 58}q${(wb.w - 240) / 2} 6 ${wb.w - 240} 0" stroke="#a8323a" stroke-width="3" fill="none" stroke-linecap="round"/>
      ${grid}
    </g>`;

  // Wall poster: x 222-288, y 145-387 (frame), navy field.
  const pst = { x: 228, y: 151, w: 55, h: 230 };
  const star = (cx, cy, r) => {
    let p = "";
    for (let i = 0; i < 3; i++) p += `<rect x="${cx - r * 0.22}" y="${cy - r}" width="${r * 0.44}" height="${r * 2}" rx="2" fill="#d9dde6" transform="rotate(${i * 60} ${cx} ${cy})"/>`;
    return p + `<path d="M${cx} ${cy - r * 0.7}v${r * 1.4}" stroke="#2b3a5c" stroke-width="2.4"/><path d="M${cx - 5} ${cy - r * 0.35}q10 6 0 12q-10 6 0 12" stroke="#2b3a5c" stroke-width="2" fill="none"/>`;
  };
  const poster = `
    <rect x="${pst.x}" y="${pst.y}" width="${pst.w}" height="${pst.h}" fill="#1f2a44"/>
    <rect x="${pst.x}" y="${pst.y}" width="${pst.w}" height="${pst.h}" fill="url(#sp-wb)" opacity=".08"/>
    <g font-family="IBM Plex Sans, sans-serif" font-weight="600" fill="#cfd5e0" text-anchor="middle" filter="url(#sp-soft)">
      <text x="${pst.x + pst.w / 2}" y="${pst.y + 30}" font-size="13" letter-spacing="1">PATROL</text>
      <text x="${pst.x + pst.w / 2}" y="${pst.y + 48}" font-size="8.5" opacity=".85">CAMPUS</text>
      <text x="${pst.x + pst.w / 2}" y="${pst.y + 60}" font-size="8.5" opacity=".85">FIRST</text>
      <text x="${pst.x + pst.w / 2}" y="${pst.y + 72}" font-size="8.5" opacity=".85">RESPONSE</text>
    </g>
    ${star(pst.x + pst.w / 2, pst.y + 175, 19)}`;

  // Bulletin-board note ("ONE RICHLY CONTACTS"): x 1250-1356, y 344-470.
  const nt = { x: 1250, y: 344, w: 106, h: 126 };
  const lines = [["Campus PD", "x4110"], ["Supervisor", "x4122"], ["Facilities", "x4300"], ["Poison Ctr", "1-800"]];
  const note = `
    <rect x="${nt.x}" y="${nt.y}" width="${nt.w}" height="${nt.h}" fill="#aaa09b"/>
    <rect x="${nt.x}" y="${nt.y}" width="${nt.w}" height="22" fill="#2a3550"/>
    <g filter="url(#sp-soft)">
      <text x="${nt.x + nt.w / 2}" y="${nt.y + 15}" text-anchor="middle" font-family="IBM Plex Sans, sans-serif" font-weight="600" font-size="10" fill="#d6dae2">CONTACTS</text>
      ${lines.map(([a, b], i) => `<text x="${nt.x + 8}" y="${nt.y + 44 + i * 21}" font-family="${HAND}" font-size="12" fill="#2a2f3d">${a}</text><text x="${nt.x + nt.w - 8}" y="${nt.y + 44 + i * 21}" text-anchor="end" font-family="${HAND}" font-size="12" fill="#2a2f3d">${b}</text>`).join("")}
    </g>`;

  // Bin label ("DIAGNOSTIC TOOLS / DIAGNOSTICS & CPRS"): x 1690-1822, y 711-751.
  const lb = { x: 1690, y: 711, w: 132, h: 40 };
  const label = `
    <rect x="${lb.x}" y="${lb.y}" width="${lb.w}" height="${lb.h}" rx="3" fill="#b3a59e"/>
    <text x="${lb.x + lb.w / 2}" y="${lb.y + 26}" text-anchor="middle" font-family="IBM Plex Sans, sans-serif" font-weight="700" font-size="15" fill="#3a3f4a" filter="url(#sp-soft)">DIAGNOSTICS</text>`;

  // The scuffed floor is left as painted: the marks are dozens of small smudges, and blurred patches over them
  // read as blobs. It passes as a well-used station.
  return `<defs>${soft}</defs>${board}${poster}${note}${label}`;
}

// County EMS Station 4 garage (ems_station.jpg): the right ambulance's rear stood open on a whole room (a window,
// shelves, a doorway) inside the box. Close its rear doors. Opening measured on the raw painting: x 1104-1346,
// y 303-682. Colours sampled beside it: body (240,228,207), pink stripe y 514-559 (533-558 where sampled, wider at the door edge) (237,157,145), orange stripe
// y 567-587 (233,140,74); the closed door to its right has a dark window about 60x70 px at y 400-470.
function ems() {
  const x0 = 1104, x1 = 1346, y0 = 303, y1 = 682, mid = Math.round((x0 + x1) / 2);
  const win = (x) => `<rect x="${x}" y="400" width="62" height="72" rx="9" fill="#4b4442" stroke="#2f2826" stroke-width="3"/>
    <path d="M${x + 6} ${406} l20 0 l-14 40 l-6 0 z" fill="#6e6664" opacity=".6"/>`;
  return `<defs>${soft}<linearGradient id="sp-door" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0" stop-color="#f3e8d3"/><stop offset="1" stop-color="#e2d3ba"/></linearGradient></defs>
    <g filter="url(#sp-soft)">
    <rect x="${x0}" y="${y0}" width="${x1 - x0}" height="${y1 - y0}" fill="url(#sp-door)" stroke="#8c7c68" stroke-width="3"/>
    <rect x="${x0}" y="514" width="${x1 - x0}" height="46" fill="#ed9d91"/>
    <rect x="${x0}" y="563" width="${x1 - x0}" height="23" fill="#e98c4a"/>
    <line x1="${mid}" y1="${y0}" x2="${mid}" y2="${y1}" stroke="#7d6d5b" stroke-width="3"/>
    ${win(mid - 92)}${win(mid + 30)}
    <rect x="${mid - 22}" y="604" width="14" height="5" rx="2" fill="#5a5048"/>
    <rect x="${mid + 8}" y="604" width="14" height="5" rx="2" fill="#5a5048"/>
    <rect x="${x0 + 10}" y="${y0 + 8}" width="${x1 - x0 - 20}" height="5" fill="#fffaf0" opacity=".45"/>
    </g>`;
}

// Coffee shop: the chalkboard menu came out as garbled glyphs. Board interior x 1205-1585, y 140-385.
function coffee() {
  const b = { x: 1203, y: 138, w: 384, h: 248 };
  const lines = [["TODAY", 28, 38, "#e9ece4"], ["Drip coffee", 88, 28, "#d9ddd2"], ["Latte", 130, 28, "#d9ddd2"], ["Cold brew", 172, 28, "#d9ddd2"], ["Fresh pastries", 214, 28, "#d9ddd2"]];
  return `<defs>${soft}<linearGradient id="sp-cb" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#2f3b36"/><stop offset="1" stop-color="#26312d"/></linearGradient></defs>
    <rect x="${b.x}" y="${b.y}" width="${b.w}" height="${b.h}" fill="url(#sp-cb)"/>
    <g font-family="${HAND}" filter="url(#sp-soft)" text-anchor="middle">
      ${lines.map(([t, dy, sz, c]) => `<text x="${b.x + b.w / 2}" y="${b.y + dy + 26}" font-size="${sz}" fill="${c}" opacity=".88">${t}</text>`).join("")}
      <path d="M${b.x + 110} ${b.y + 66}q${80} 6 ${160} 0" stroke="#d9ddd2" stroke-width="2.5" fill="none" opacity=".7" stroke-linecap="round"/>
    </g>`;
}

// Library: the wall plaque above the shelves came out as garbled pseudo-Japanese. The plaque is seen at an angle, so
// the patch is a quad (interior corners 1553,322 1663,311 1663,349 1553,358) and the lettering is tilted to match.
function library() {
  return `<defs>${soft}</defs><polygon points="1553,322 1663,311 1663,349 1553,358" fill="#e9e6e0"/>
    <text transform="translate(1608 342) rotate(-5.7)" text-anchor="middle" font-family="${HAND}" font-size="20" fill="#4a5058" opacity=".85" filter="url(#sp-soft)">LIBRARY</text>`;
}

export const SCENE_PATCHES = { station, ems4: ems, coffee, library };
