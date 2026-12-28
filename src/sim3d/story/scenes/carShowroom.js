// carShowroom.js: Northwood Motors in 3D. An 18 x 13 m showroom with a 4.5 m ceiling, glazed down
// the left, the three cars the campaign sells (campaign/transport.js) at real sizes with a price
// stand each, a sales desk and a waiting corner.
import { DynamicTexture, MeshBuilder, MirrorTexture, Plane, StandardMaterial, Texture, Color3 } from "@babylonjs/core";
import { VEHICLES } from "../../../campaign/transport.js";

const W = 18, D = 13, H = 4.5;
// Width, height, length in meters: a 2009 small hatchback, a compact sedan, a new compact crossover.
export const SHOWROOM_CARS = {
  beater: { file: "suv", size: [1.7, 1.52, 4.1], x: -4.1 },
  sedan: { file: "sedan", size: [1.78, 1.46, 4.63], x: 0 },
  compact: { file: "suv2", size: [1.82, 1.55, 4.4], x: 4.1, recolor: { "body dark purple": "#4f7fb0" } },
};
const CAR_Z = 0.6, CAR_YAW = Math.PI * 0.82;
const OVERVIEW = { target: [0, 0.8, 1], beta: 1.3, radius: 10.4 };

function tiles(scene) {
  const t = new DynamicTexture("showtile", 512, scene, true), c = t.getContext();
  c.fillStyle = "#cfcbc3"; c.fillRect(0, 0, 512, 512);
  c.strokeStyle = "#8f8a82"; c.lineWidth = 5;
  for (const p of [1, 256, 511]) { c.beginPath(); c.moveTo(p, 0); c.lineTo(p, 512); c.moveTo(0, p); c.lineTo(512, p); c.stroke(); }
  t.update();
  t.uScale = W / 2.4; t.vScale = D / 2.4; // 1.2 m porcelain tiles
  t.anisotropicFilteringLevel = 8;
  t.wrapU = t.wrapV = Texture.WRAP_ADDRESSMODE;
  return t;
}

export async function buildShowroom(stage) {
  const { scene, paint, surface, box, tube, sign, model, add, pickable } = stage;
  const wall = paint("wall", "#e4ded2", { rough: 0.95 }), trim = paint("trim", "#8d969c", { rough: 0.35, metal: 0.7 });
  const wood = surface("w_floor_wood", "#ffffff"), dark = paint("dark", "#2a3136", { rough: 0.5 });

  const floor = MeshBuilder.CreateGround("floor", { width: W, height: D }, scene);
  const gloss = new StandardMaterial("gloss", scene);
  gloss.diffuseTexture = tiles(scene); gloss.specularColor = new Color3(0.15, 0.15, 0.15);
  const mirror = new MirrorTexture("mirror", 1024, scene, true);
  mirror.mirrorPlane = new Plane(0, -1, 0, 0); mirror.level = 0.09; mirror.blurKernel = 12;
  gloss.reflectionTexture = mirror;
  add(floor, gloss, null, { cast: false });

  box("back", [W, H, 0.2], [0, H / 2, D / 2], wall, { cast: false });
  box("right", [0.2, H, D], [W / 2, H / 2, 0], wall, { cast: false });
  box("ceiling", [W, 0.1, D], [0, H + 0.05, 0], paint("ceiling", "#dedad2", { glow: 0.12 }), { cast: false });
  const lamp = paint("lamp", "#fff6e2", { glow: 1.4 });
  for (const x of [-5, 0, 5]) for (const z of [-2, 2.5]) box("panel", [1.2, 0.03, 0.3], [x, H - 0.01, z], lamp, { cast: false });

  // The glazed front of the lot: frames every 1.5 m, a transom, and the street outside.
  const glass = paint("glass", "#cfe4ef", { rough: 0.05, alpha: 0.12 });
  for (let z = -D / 2; z <= D / 2 + 0.01; z += D / 8) box("mullion", [0.1, H, 0.07], [-W / 2, H / 2, z], trim, { cast: false });
  for (const y of [0.08, 2.7, H - 0.06]) box("transom", [0.1, 0.09, D], [-W / 2, y, 0], trim, { cast: false });
  box("glazing", [0.02, H, D], [-W / 2, H / 2, 0], glass, { cast: false, receive: false });
  box("lot", [14, 0.05, 30], [-W / 2 - 7.2, -0.04, 0], surface("w_asphalt"), { cast: false });
  const leaf = paint("leaf", "#4f7a45"), bark = paint("bark", "#6b5138");
  for (const z of [-6, -1, 4, 9]) {
    const x = -W / 2 - 9;
    tube([x, 0, z], [x, 1.8, z], 0.12, bark);
    const crown = MeshBuilder.CreateSphere("crown", { diameter: 2.4, segments: 10 }, scene);
    crown.position.set(x, 2.8, z); add(crown, leaf, null, { receive: false });
  }

  // The dealer's name, and the sales desk under it.
  sign("name", [6, 0.8], [1.5, 3.4, D / 2 - 0.11], (c, w, h) => {
    c.fillStyle = "#14232c"; c.fillRect(0, 0, w, h);
    c.fillStyle = "#f4f1ea"; c.font = `600 ${h * 0.55}px system-ui, sans-serif`; c.textAlign = "center"; c.textBaseline = "middle";
    c.fillText("NORTHWOOD MOTORS", w / 2, h / 2);
  }, { pixels: 200 });
  box("desk", [2.6, 1.05, 0.7], [5.6, 0.525, 4.6], wood);
  box("deskTop", [2.75, 0.05, 0.82], [5.6, 1.075, 4.6], dark);

  // Balloons by the desk, as in the drawn showroom.
  ["#e46a6a", "#e8a33d", "#e3d24d", "#6fbf73", "#5a93d6", "#9a7fd1"].forEach((hex, i) => {
    const x = 7.7 + Math.cos(i * 2.1) * 0.28, y = 2.3 + (i % 3) * 0.24, z = 3.4 + Math.sin(i * 2.1) * 0.28;
    const b = MeshBuilder.CreateSphere("balloon", { diameterX: 0.3, diameterY: 0.37, diameterZ: 0.3, segments: 12 }, scene);
    b.position.set(x, y, z); add(b, paint(`balloon${i}`, hex, { rough: 0.25 }), null, { receive: false });
    tube([7.7, 0.06, 3.4], [x, y - 0.18, z], 0.003, trim);
  });
  box("weight", [0.18, 0.12, 0.18], [7.7, 0.06, 3.4], dark);

  const stands = {};
  const cars = Object.entries(SHOWROOM_CARS).map(async ([id, spec]) => {
    const car = await model(`/models/vehicles/${spec.file}.glb`, [spec.x, 0, CAR_Z], spec.size, { rotY: CAR_YAW, recolor: spec.recolor });
    if (!car) return;
    pickable(car, id);
    mirror.renderList.push(...car.getChildMeshes());
    const sx = spec.x - 0.75, sz = CAR_Z - 2.35;
    const post = stage.group(`stand_${id}`);
    tube([sx, 0, sz], [sx, 0.82, sz], 0.022, trim, post);
    box("foot", [0.36, 0.03, 0.36], [sx, 0.015, sz], dark, { parent: post });
    stands[id] = sign(`price_${id}`, [0.62, 0.42], [sx, 1.02, sz - 0.03], () => {}, { parent: post, pixels: 640 });
    pickable(post, id);
  });
  await Promise.all([...cars,
    model("/models/library/furniture/computerScreen.glb", [5.2, 1.1, 4.6], [null, 0.45, null], { rotY: Math.PI }),
    model("/models/library/furniture/chairDesk.glb", [5.4, 0, 5.4], [null, 0.95, null]),
    model("/models/library/furniture/pottedPlant.glb", [8.4, 0, 5.8], [null, 1.3, null]),
    model("/models/library/furniture/pottedPlant.glb", [-8.3, 0, 5.8], [null, 1.3, null]),
    model("/models/library/furniture/loungeChair.glb", [-6.9, 0, 5.2], [null, 0.85, null], { rotY: Math.PI * 0.15 }),
    model("/models/library/furniture/loungeChair.glb", [-4.9, 0, 5.2], [null, 0.85, null], { rotY: -Math.PI * 0.15 }),
    model("/models/library/furniture/tableCoffee.glb", [-5.9, 0, 4.6], [null, 0.45, null]),
  ]);

  let shown;
  stage.view(OVERVIEW, { snap: true, swing: 0.5 });
  return {
    update({ owned, selected }) {
      for (const [id, stand] of Object.entries(stands)) {
        const v = VEHICLES[id];
        stand.redraw((c, w, h) => {
          c.fillStyle = "#fbfaf6"; c.fillRect(0, 0, w, h);
          c.fillStyle = id === owned ? "#1f7a4d" : "#1f6f8b"; c.fillRect(0, 0, w, h * 0.2);
          c.textAlign = "center"; c.textBaseline = "middle";
          c.fillStyle = "#fff"; c.font = `600 ${h * 0.11}px system-ui, sans-serif`;
          c.fillText(id === owned ? "YOURS" : "FOR SALE", w / 2, h * 0.1);
          c.fillStyle = "#17242b"; c.font = `600 ${h * 0.13}px system-ui, sans-serif`;
          c.fillText(v.name, w / 2, h * 0.38, w * 0.92);
          c.font = `700 ${h * 0.26}px system-ui, sans-serif`;
          c.fillText(`$${v.price.toLocaleString("en-US")}`, w / 2, h * 0.68);
          c.font = `${h * 0.09}px system-ui, sans-serif`; c.fillStyle = "#4a5a63";
          c.fillText(`Insurance $${v.insuranceWeekly} a week`, w / 2, h * 0.9);
        });
      }
      if (selected !== shown) {
        shown = selected;
        const spec = SHOWROOM_CARS[selected];
        stage.view(spec ? { target: [spec.x - 0.35, 0.75, CAR_Z - 0.5], beta: 1.32, radius: 5.6 } : OVERVIEW, { swing: spec ? 1.2 : 0.5 });
      }
    },
  };
}
