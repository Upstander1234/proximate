// awardsBoard.js: the awards board on the day room wall of the player's station (call3d.js), with a
// brass plate for each achievement earned. The list and what counts as earned are the start menu
// screen's own (./achievements3d.js); this only draws it on the wall.
import { Color3, DynamicTexture, MeshBuilder, StandardMaterial } from "@babylonjs/core";
import { achievementRows } from "./achievements3d.js";
import { WALL_T } from "../world/interiors.js";

export const PLATES = 16;          // two columns of eight
const W = 2.2, H = 1.45;           // [A] m, a large office notice board
const CENTER_Y = 1.6;              // [A] m, about eye height
const PX = 1024, PY = Math.round((PX * H) / W);

/** What the board says, from achievementRows(). Pure, so the Node check can run it. */
export function boardText(rows) {
  const names = rows.filter((r) => r.on).map((r) => r.name);
  // The last plate counts the rest when there are more than fit.
  const plates = names.length > PLATES ? [...names.slice(0, PLATES - 1), `and ${names.length - PLATES + 1} more`] : names;
  return {
    count: `${names.length} of ${rows.length} earned`,
    plates,
    empty: names.length ? null : "Finish a call to earn the first plate.",
  };
}

function draw(tex, { count, plates, empty }) {
  const c = tex.getContext();
  c.fillStyle = "#3B2A1C"; c.fillRect(0, 0, PX, PY);
  c.textAlign = "center"; c.textBaseline = "middle";
  c.fillStyle = "#E8D9A8"; c.font = "bold 60px sans-serif"; c.fillText("NORTHWOOD EMS AWARDS", PX / 2, 56);
  c.fillStyle = "#C7B98F"; c.font = "32px sans-serif"; c.fillText(count, PX / 2, 112);
  const top = 148, gap = 12, pw = (PX - 3 * 28) / 2, ph = (PY - top - 20 - 7 * gap) / 8;
  for (let i = 0; i < PLATES; i++) {
    const x = 28 + Math.floor(i / 8) * (pw + 28), y = top + (i % 8) * (ph + gap), name = plates[i];
    c.fillStyle = name ? "#B99A4E" : "#4A3728"; c.fillRect(x, y, pw, ph);
    if (!name) continue;
    c.fillStyle = "#231A0E";
    let size = 34;
    do { c.font = `bold ${size--}px sans-serif`; } while (c.measureText(name).width > pw - 24 && size > 16);
    c.fillText(name, x + pw / 2, y + ph / 2 + 1);
  }
  if (empty) { c.fillStyle = "#E8D9A8"; c.font = "34px sans-serif"; c.fillText(empty, PX / 2, PY / 2 + 40); }
  tex.update();
}

/**
 * Hang the board in the station. `home` is the station's room anchors (world.rooms.get). It goes on
 * the day room side of the bunk room wall, left of the bunk door. Redraws when something is earned.
 */
export function hangAwardsBoard(scene, home, { signal, rows = achievementRows, doc = document } = {}) {
  const tex = new DynamicTexture("awardsTex", { width: PX, height: PY }, scene, true);
  const face = new StandardMaterial("awardsMat", scene);
  face.diffuseColor = Color3.Black(); face.specularColor = Color3.Black(); face.emissiveTexture = tex;
  tex.level = 0.85;
  const wood = new StandardMaterial("awardsFrame", scene);
  wood.diffuseColor = Color3.FromHexString("#5B3F28"); wood.specularColor = Color3.Black();
  const x = home.local.X - 8 + 1.7; // the bay wall is at X - 8 (../world/interiors.js, quarters)
  const hang = (mesh, out, material) => {
    const p = home.toW(x, WALL_T / 2 + out);
    mesh.position.set(p.x, CENTER_Y, p.y);
    mesh.rotation.y = home.rotY + Math.PI; // a plane faces -z; this one faces into the day room
    mesh.material = material; mesh.isPickable = false;
    return mesh;
  };
  const frame = hang(MeshBuilder.CreateBox("awards_frame", { width: W + 0.12, height: H + 0.12, depth: 0.03 }, scene), 0.016, wood);
  const board = hang(MeshBuilder.CreatePlane("awards_board", { width: W, height: H }, scene), 0.034, face);
  const redraw = () => draw(tex, boardText(rows()));
  redraw();
  doc.addEventListener("proximate:achievements", redraw, signal ? { signal } : undefined);
  return { board, frame, redraw };
}
