// readinessBoard.js: the readiness board on the day room wall of the player's station (call3d.js):
// what the crew signed on as and whether the unit and the bags are stocked for the shift (wishlist
// W168). The words are ./readiness.js, the setup read is ./stationReadiness.js; this only draws it
// on the wall and redraws when the shift setup changes (the "proximate:shiftsetup" event that
// shiftSetup.js's writeSetup sends).
//
// Cost: one plane with a 1024 px texture and one thin frame box, redrawn only when the setup
// changes, so the station costs nothing per frame.
import { Color3, DynamicTexture, MeshBuilder, StandardMaterial } from "@babylonjs/core";
import { WALL_T } from "../world/interiors.js";

export const BOARD_W = 2.0, BOARD_H = 1.3; // [A] m, a wall notice board
const CENTER_Y = 1.62;                     // [A] m, about eye height
const PX = 1024, PY = Math.round((PX * BOARD_H) / BOARD_W);
const STATE_INK = { ok: "#A8E6A3", low: "#FFC15A", out: "#FF8A7A", off: "#9FB0B8" };
const FOOT = { ok: { bg: "#2F6B45", ink: "#F2FBF1" }, low: { bg: "#7A5416", ink: "#FFE9C2" }, out: { bg: "#7A2C25", ink: "#FFE0DA" } };
const SANS = "Arial, Helvetica, sans-serif";

/** Draw a readiness report on a 2D canvas: title, station, one line per row with its state color, footer banner. */
export function paintReadiness(ctx, report, w = PX, h = PY) {
  ctx.fillStyle = "#1C2A33"; ctx.fillRect(0, 0, w, h);
  ctx.strokeStyle = "#33454F"; ctx.lineWidth = Math.max(2, h * 0.008); ctx.strokeRect(h * 0.012, h * 0.012, w - h * 0.024, h - h * 0.024);
  ctx.textAlign = "center"; ctx.textBaseline = "middle";
  ctx.fillStyle = "#F4EEDF"; ctx.font = `bold ${Math.round(h * 0.064)}px ${SANS}`;
  ctx.fillText(report.title, w / 2, h * 0.085);
  let y = h * 0.155;
  if (report.sub) { ctx.fillStyle = "#B9C8CE"; ctx.font = `${Math.round(h * 0.04)}px ${SANS}`; ctx.fillText(report.sub, w / 2, y); y += h * 0.055; }
  const rows = report.rows ?? [], pad = w * 0.045, footH = h * 0.13;
  const top = y + h * 0.02, bottom = h - footH - h * 0.045, rh = (bottom - top) / Math.max(1, rows.length);
  rows.forEach((r, i) => {
    const cy = top + rh * (i + 0.5);
    if (i) {
      ctx.strokeStyle = "#2B3B45"; ctx.lineWidth = Math.max(1, h * 0.003); ctx.beginPath();
      ctx.moveTo(pad, top + rh * i); ctx.lineTo(w - pad, top + rh * i); ctx.stroke();
    }
    ctx.textAlign = "left"; ctx.fillStyle = "#D5DEE2"; ctx.font = `${Math.round(rh * 0.44)}px ${SANS}`;
    ctx.fillText(r.label, pad, cy);
    ctx.textAlign = "right"; ctx.fillStyle = STATE_INK[r.state] ?? "#D5DEE2";
    let size = Math.round(rh * 0.44);
    do { ctx.font = `bold ${size--}px ${SANS}`; } while (ctx.measureText(r.value).width > w * 0.5 && size > 10);
    ctx.fillText(r.value, w - pad, cy);
  });
  const f = FOOT[report.footer.state] ?? FOOT.ok;
  const bx = pad, by = h - footH - h * 0.02, bw = w - 2 * pad, bh = footH;
  ctx.fillStyle = f.bg; ctx.fillRect(bx, by, bw, bh);
  ctx.fillStyle = f.ink; ctx.textAlign = "center"; ctx.font = `bold ${Math.round(footH * 0.4)}px ${SANS}`;
  ctx.fillText(report.footer.text, w / 2, by + bh / 2 + 1);
}

/**
 * Hang the readiness board in the station. `home` is the station's room anchors (world.rooms.get):
 * toW(lx, lz) and local { X, Z }. It goes on the day room side of the bay wall, between the bay
 * doorway and the kitchen, facing into the day room. `report()` returns the readinessReport() to
 * draw; `doc` receives the "proximate:shiftsetup" event that redraws it.
 */
export function hangReadinessBoard(scene, home, { signal, report, doc = document } = {}) {
  const tex = new DynamicTexture("readinessTex", { width: PX, height: PY }, scene, true);
  const face = new StandardMaterial("readinessMat", scene);
  face.diffuseColor = Color3.Black(); face.specularColor = Color3.Black(); face.emissiveTexture = tex;
  tex.level = 0.85;
  const frameMat = new StandardMaterial("readinessFrame", scene);
  frameMat.diffuseColor = Color3.FromHexString("#2B3A43"); frameMat.specularColor = Color3.Black();
  const q = home.local.X - 8; // the bay wall is at X - 8 (../world/interiors.js, quarters)
  // Day room side of that wall: clear of the doorway (z = 2, 0.9 m wide) and the kitchen (from Z - 5.5).
  const z = Math.min(4.5, Math.max(2.5 + BOARD_W / 2, home.local.Z - 5.5 - BOARD_W / 2));
  const hang = (mesh, out, material) => {
    const p = home.toW(q + WALL_T / 2 + out, z);
    mesh.position.set(p.x, CENTER_Y, p.y);
    mesh.rotation.y = home.rotY - Math.PI / 2; // a plane faces -z; this one faces +x, into the day room
    mesh.material = material; mesh.isPickable = false;
    return mesh;
  };
  const frame = hang(MeshBuilder.CreateBox("readiness_frame", { width: BOARD_W + 0.1, height: BOARD_H + 0.1, depth: 0.03 }, scene), 0.016, frameMat);
  const board = hang(MeshBuilder.CreatePlane("readiness_board", { width: BOARD_W, height: BOARD_H }, scene), 0.034, face);
  const redraw = () => { paintReadiness(tex.getContext(), report(), PX, PY); tex.update(); };
  redraw();
  doc.addEventListener("proximate:shiftsetup", redraw, signal ? { signal } : undefined);
  return { board, frame, redraw };
}
