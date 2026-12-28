// bikeShop.js: Riverside Cycles in 3D. A 7 x 6 m shop with a 2.8 m ceiling and a window at the back:
// the three bikes the campaign sells (campaign/transport.js) on floor stands, spares on the wall,
// helmets on shelves and a workbench.
import { MeshBuilder } from "@babylonjs/core";
import { VEHICLES } from "../../../campaign/transport.js";

const W = 7, D = 6, H = 2.8;
export const SHOP_BIKES = {
  usedBike: { x: -2.15, color: "#7b6f63", look: { fenders: true, rack: true, lock: "cable" } },
  hybridBike: { x: 0, color: "#2c4f8f", look: { lock: "ulock" } },
  ebike: { x: 2.15, color: "#2f6b5a", look: { electric: true, rack: true, fenders: true, lock: "ulock" } },
};
const BIKE_Z = 0.1, STAND = 0.08;
const OVERVIEW = { target: [0, 0.8, 0.3], beta: 1.32, radius: 4.6 };

export async function buildBikeShop(stage) {
  const { scene, paint, surface, box, tube, sign, model, add, bike, pickable, group } = stage;
  const wall = paint("wall", "#e8e1d3", { rough: 0.95 }), wood = surface("w_floor_wood"), steel = paint("steel", "#9aa3a9", { rough: 0.35, metal: 0.8 });
  const dark = paint("dark", "#2a3136", { rough: 0.6 });

  box("floor", [W, 0.1, D], [0, -0.05, 0], wood, { cast: false });
  box("back", [W, H, 0.15], [0, H / 2, D / 2], wall, { cast: false });
  box("left", [0.15, H, D], [-W / 2, H / 2, 0], wall, { cast: false });
  box("right", [0.15, H, D], [W / 2, H / 2, 0], wall, { cast: false });
  box("ceiling", [W, 0.08, D], [0, H + 0.04, 0], paint("ceiling", "#ded8cc", { glow: 0.12 }), { cast: false });
  box("lamp", [0.9, 0.04, 0.25], [0, H - 0.02, 0.4], paint("lamp", "#fff3dc", { glow: 1.4 }), { cast: false });

  // The window: daylight, a sill and a cross of frame.
  const zw = D / 2 - 0.085;
  box("daylight", [2.6, 1.5, 0.01], [0, 1.65, zw], paint("daylight", "#dbeefa", { glow: 1.0 }), { cast: false, receive: false });
  for (const x of [-1.3, 0, 1.3]) box("jamb", [0.08, 1.58, 0.07], [x, 1.65, zw - 0.02], wood, { cast: false });
  for (const y of [0.88, 2.05, 2.42]) box("rail", [2.68, 0.07, 0.07], [0, y, zw - 0.02], wood, { cast: false });
  sign("name", [2.4, 0.3], [0, 2.63, zw - 0.02], (c, w, h) => {
    c.fillStyle = "#173039"; c.fillRect(0, 0, w, h);
    c.fillStyle = "#f4f1ea"; c.font = `600 ${h * 0.62}px system-ui, sans-serif`; c.textAlign = "center"; c.textBaseline = "middle";
    c.fillText("RIVERSIDE CYCLES", w / 2, h / 2);
  });

  // Left wall: two spare bikes on a rack. Right wall: helmets on shelves.
  box("rackRail", [0.04, 0.08, 3.4], [-W / 2 + 0.1, 2.3, 0.6], steel);
  bike("spare1", [-W / 2 + 0.22, 1.2, -0.1], { color: "#35407a", rotY: Math.PI / 2 });
  bike("spare2", [-W / 2 + 0.36, 1.15, 1.6], { color: "#8c3b33", rotY: Math.PI / 2, rack: true });
  const shells = ["#b9c2c9", "#c4562f", "#3b4a63", "#d9b23a", "#e8e6e1", "#a8485b"];
  [1.45, 1.95].forEach((y, row) => {
    box("shelf", [0.3, 0.035, 2.4], [W / 2 - 0.23, y, 0.7], wood);
    for (let i = 0; i < 6; i++) {
      const helmet = MeshBuilder.CreateSphere("helmet", { diameterX: 0.22, diameterY: 0.2, diameterZ: 0.27, slice: 0.55, segments: 14 }, scene);
      helmet.position.set(W / 2 - 0.24, y + 0.035, -0.3 + i * 0.4);
      add(helmet, paint(`helmet${(i + row * 3) % 6}`, shells[(i + row * 3) % 6], { rough: 0.3 }), null, { receive: false });
    }
  });
  box("benchTop", [0.65, 0.05, 2.2], [W / 2 - 0.45, 0.9, 0.7], wood);
  for (const z of [-0.35, 1.75]) for (const x of [W / 2 - 0.73, W / 2 - 0.17]) box("benchLeg", [0.06, 0.88, 0.06], [x, 0.44, z], steel);
  for (let i = 0; i < 5; i++) box("tool", [0.04, 0.025, 0.22], [W / 2 - 0.62 + (i % 2) * 0.2, 0.94, 0.05 + i * 0.3], i % 2 ? dark : steel, { rotY: i * 0.4 });

  const cards = {};
  for (const [id, spec] of Object.entries(SHOP_BIKES)) {
    const unit = group(`unit_${id}`);
    const b = bike(id, [spec.x, STAND, BIKE_Z], { color: spec.color, parent: unit, rotY: 0.18, ...spec.look });
    // Floor stand: a plate with a cradle under the bottom bracket.
    box("plate", [0.6, 0.02, 0.4], [spec.x - 0.09, 0.01, BIKE_Z], dark, { parent: unit });
    tube([spec.x - 0.09, 0, BIKE_Z], [spec.x - 0.09, 0.29 + STAND, BIKE_Z], 0.016, steel, unit);
    cards[id] = sign(`price_${id}`, [0.52, 0.3], [spec.x, 0.2, BIKE_Z - 0.55], () => {}, { parent: unit, pixels: 640 });
    cards[id].mesh.rotation.x = 0.5;
    pickable(unit, id); pickable(b, id);
  }
  await Promise.all([
    model("/models/library/furniture/cardboardBoxClosed.glb", [-2.9, 0, 2.5], [null, 0.45, null]),
    model("/models/library/furniture/cardboardBoxOpen.glb", [-2.35, 0, 2.6], [null, 0.35, null], { rotY: 0.5 }),
    model("/models/library/furniture/pottedPlant.glb", [2.9, 0, 2.55], [null, 0.9, null]),
  ]);

  let shown;
  stage.view(OVERVIEW, { snap: true, swing: 0.45 });
  return {
    update({ owned, selected }) {
      for (const [id, card] of Object.entries(cards)) {
        const v = VEHICLES[id];
        card.redraw((c, w, h) => {
          c.fillStyle = "#fbfaf6"; c.fillRect(0, 0, w, h);
          c.textAlign = "center"; c.textBaseline = "middle";
          c.fillStyle = "#17242b"; c.font = `600 ${h * 0.17}px system-ui, sans-serif`;
          c.fillText(v.name, w / 2, h * 0.2, w * 0.92);
          c.font = `700 ${h * 0.36}px system-ui, sans-serif`;
          c.fillText(`$${v.price.toLocaleString("en-US")}`, w / 2, h * 0.55);
          c.font = `600 ${h * 0.13}px system-ui, sans-serif`; c.fillStyle = id === owned ? "#1f7a4d" : "#4a5a63";
          c.fillText(id === owned ? "YOURS" : `${v.speed} km/h · ${v.lock === "ulock" ? "U-lock" : "cable lock"}`, w / 2, h * 0.85);
        });
      }
      if (selected !== shown) {
        shown = selected;
        const spec = SHOP_BIKES[selected];
        stage.view(spec ? { target: [spec.x, 0.55, BIKE_Z], beta: 1.3, radius: 2.6 } : OVERVIEW, { swing: spec ? 1.1 : 0.45 });
      }
    },
  };
}
