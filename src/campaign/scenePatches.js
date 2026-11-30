// Hand-drawn corrections over generated scene art. Image models garble text and small props; instead of regenerating,
// we paint the broken spots ourselves as SVG in the image's own 1920x1080 pixel space and lay it over the scene with
// the same "cover" fit, so each patch lands exactly on the mistake. Tones were sampled from the image at each spot
// (the painting's lighting dims everything, so true whites would glow).
//
// Each entry: scene id -> SVG markup (no <svg> wrapper). Coordinates are pixels in the source image.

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

export const SCENE_PATCHES = { station };
