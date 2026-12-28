// homeGarage.js: the player's garage in 3D, seen from the driveway with the door up. A single bay at
// real size (4.3 x 6.4 m, 2.7 m ceiling, a 2.75 x 2.13 m door): the owned car and bike as they are,
// and a board on the back wall with the license, passes, tickets and car loan.
import { SHOWROOM_CARS } from "./carShowroom.js";
import { SHOP_BIKES } from "./bikeShop.js";

const W = 4.3, D = 6.4, H = 2.7, DOOR_W = 2.75, DOOR_H = 2.13;
const CAR_X = 0.75, CAR_Z = -0.35, BIKE_AT = [-1.3, 0, -1.3];
const BOARD = { w: 1.5, h: 0.85, x: 0.75, y: 1.75 };
const OVERVIEW = { target: [0, 1.05, 0], beta: 1.47, radius: 6.6 }; // standing height on the drive
const VIEWS = {
  car: { target: [CAR_X, 0.7, CAR_Z], alpha: -Math.PI / 2 - 0.3, beta: 1.2, radius: 5 },
  bike: { target: [BIKE_AT[0], 0.6, BIKE_AT[2]], alpha: -Math.PI / 2 + 0.25, beta: 1.15, radius: 3 },
  board: { target: [BOARD.x, BOARD.y - 0.15, D / 2], beta: 1.45, radius: 2.6 },
};

export async function buildGarage(stage) {
  const { paint, surface, box, tube, sign, model, bike, pickable, group } = stage;
  const wall = paint("wall", "#d9d3c6", { rough: 0.95 }), wood = surface("w_floor_wood"), steel = paint("steel", "#9aa3a9", { rough: 0.35, metal: 0.8 });
  const dark = paint("dark", "#2a3136", { rough: 0.6 }), siding = paint("siding", "#8fa3ab", { rough: 0.9 }), trim = paint("trim", "#eef0ee", { rough: 0.6 });

  box("floor", [W, 0.1, D], [0, -0.05, 0], surface("w_floor_concrete"), { cast: false });
  box("drive", [8, 0.08, 6], [0, -0.06, -D / 2 - 3], surface("w_floor_concrete", "#b9b6ae"), { cast: false });
  box("lawn", [30, 0.05, 24], [0, -0.11, -2], surface("w_ground"), { cast: false });
  box("back", [W, H, 0.12], [0, H / 2, D / 2 + 0.06], wall, { cast: false });
  for (const s of [-1, 1]) box("side", [0.12, H, D], [s * (W / 2 + 0.06), H / 2, 0], wall, { cast: false });
  box("roof", [W + 0.3, 0.12, D], [0, H + 0.06, 0], paint("roof", "#4b4f55"), { cast: false });
  box("lamp", [1.2, 0.05, 0.16], [0, H - 0.03, 0], paint("lamp", "#fff6e2", { glow: 1.3 }), { cast: false });

  // The front of the house round the door, and the door rolled up over the car.
  const jamb = (W + 0.24 - DOOR_W) / 2;
  for (const s of [-1, 1]) {
    box("front", [jamb, H, 0.14], [s * (DOOR_W / 2 + jamb / 2), H / 2, -D / 2], siding);
    box("frame", [0.09, DOOR_H, 0.17], [s * (DOOR_W / 2 + 0.045), DOOR_H / 2, -D / 2], trim);
  }
  box("header", [DOOR_W, H - DOOR_H, 0.14], [0, DOOR_H + (H - DOOR_H) / 2, -D / 2], siding);
  box("head", [DOOR_W + 0.18, 0.09, 0.17], [0, DOOR_H + 0.045, -D / 2], trim);
  for (let i = 0; i < 4; i++) box("doorPanel", [DOOR_W, 0.04, 0.51], [0, DOOR_H + 0.12, -D / 2 + 0.35 + i * 0.53], trim, { cast: false });
  for (const s of [-1, 1]) box("track", [0.04, 0.05, 2.3], [s * (DOOR_W / 2 + 0.03), DOOR_H + 0.11, -D / 2 + 1.2], steel, { cast: false });

  // Workbench with a pegboard, shelves of boxes, and an oil stain where a car stands.
  box("benchTop", [1.5, 0.06, 0.6], [-1.2, 0.9, D / 2 - 0.32], wood);
  for (const x of [-1.9, -0.5]) for (const z of [D / 2 - 0.55, D / 2 - 0.08]) box("benchLeg", [0.07, 0.87, 0.07], [x, 0.435, z], steel);
  box("pegboard", [1.5, 0.75, 0.02], [-1.2, 1.55, D / 2 - 0.02], paint("peg", "#a9875b"), { cast: false });
  [[-1.75, 0.45], [-1.5, 0.32], [-1.25, 0.38], [-0.98, 0.24], [-0.75, 0.3]].forEach(([x, len], i) => {
    tube([x, 1.75, D / 2 - 0.05], [x, 1.75 - len, D / 2 - 0.05], 0.014, steel);
    box("toolHead", [i % 2 ? 0.11 : 0.06, 0.06, 0.03], [x, 1.75, D / 2 - 0.05], dark);
  });
  box("shelf", [0.4, 0.04, 1.8], [-W / 2 + 0.22, 1.85, 1.7], wood);
  const stain = paint("stain", "#3a3733", { rough: 0.35, alpha: 0.5 });
  const disc = stage.cylinder("drip", { diameter: 0.55, height: 0.004 }, [CAR_X - 0.1, 0.003, 0.9], stain);
  disc.scaling.z = 1.35;

  const board = sign("board", [BOARD.w, BOARD.h], [BOARD.x, BOARD.y, D / 2 - 0.02], () => {}, { pixels: 620 });
  pickable(board.mesh, "board");
  await Promise.all([
    model("/models/library/furniture/cardboardBoxClosed.glb", [-1.95, 1.87, 1.2], [null, 0.32, null], { rotY: 0.2 }),
    model("/models/library/furniture/cardboardBoxClosed.glb", [-1.95, 1.87, 2.0], [null, 0.26, null], { rotY: -0.3 }),
    model("/models/library/furniture/cardboardBoxOpen.glb", [-1.8, 0, 2.2], [null, 0.4, null], { rotY: 0.4 }),
    model("/models/library/furniture/trashcan.glb", [1.8, 0, 2.8], [null, 0.95, null]),
  ]);

  // The vehicles follow the save: made when first owned, hidden when sold.
  const made = new Map();
  let gone = false;
  stage.scene.onDisposeObservable.add(() => { gone = true; });
  async function vehicle(kind, id) {
    const key = `${kind}:${id}`;
    if (!made.has(key)) {
      made.set(key, (async () => {
        if (kind === "bike") {
          const spec = SHOP_BIKES[id];
          if (!spec) return null;
          const node = group(`own_${id}`);
          bike(id, BIKE_AT, { color: spec.color, rotY: 0.95, parent: node, ...spec.look });
          return pickable(node, "bike");
        }
        const spec = SHOWROOM_CARS[id];
        if (!spec) return null;
        const car = await model(`/models/vehicles/${spec.file}.glb`, [CAR_X, 0, CAR_Z], spec.size, { recolor: spec.recolor });
        return car && pickable(car, "car");
      })());
    }
    return made.get(key);
  }

  let shown, state;
  stage.view(OVERVIEW, { snap: true, swing: 0.5 });
  return {
    update(next) {
      state = next;
      for (const kind of ["car", "bike"]) {
        const id = next[kind];
        if (id) vehicle(kind, id);
        for (const [key, ready] of made) {
          if (!key.startsWith(`${kind}:`)) continue;
          ready.then((node) => { if (!gone) node?.setEnabled(key === `${kind}:${state[kind]}`); });
        }
      }
      board.redraw((c, w, h) => {
        c.fillStyle = "#b08d5f"; c.fillRect(0, 0, w, h);
        c.textAlign = "left"; c.textBaseline = "middle";
        const card = (x, y, cw, ch, head, lines, tone) => {
          c.fillStyle = "#fbfaf6"; c.fillRect(x * w, y * h, cw * w, ch * h);
          c.fillStyle = tone; c.fillRect(x * w, y * h, cw * w, h * 0.09);
          c.fillStyle = "#fff"; c.font = `600 ${h * 0.058}px system-ui, sans-serif`;
          c.fillText(head, x * w + w * 0.015, y * h + h * 0.047, cw * w * 0.94);
          c.fillStyle = "#17242b"; c.font = `600 ${h * 0.075}px system-ui, sans-serif`;
          lines.forEach((line, i) => c.fillText(line, x * w + w * 0.018, y * h + h * (0.16 + i * 0.1), cw * w * 0.92));
        };
        card(0.03, 0.06, 0.46, 0.4, "DRIVER LICENSE", [next.license], next.licenseOk ? "#1f6f8b" : "#a23b32");
        card(0.51, 0.06, 0.46, 0.4, "PASSES", [next.busPass, next.permit], "#1f7a4d");
        card(0.03, 0.52, 0.46, 0.42, "PARKING TICKETS", next.tickets.length ? next.tickets.slice(-3) : ["None"], next.tickets.length ? "#c2641c" : "#66747c");
        card(0.51, 0.52, 0.46, 0.42, "CAR LOAN", next.loan, "#66747c");
      });
      if (next.selected !== shown) {
        shown = next.selected;
        const at = VIEWS[shown];
        stage.view(at || OVERVIEW, { swing: at ? 0.9 : 0.5 });
      }
    },
  };
}
