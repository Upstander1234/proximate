// room.js: the Northwood Credit Union lobby in 3D, built in code at real sizes (meters). The room is
// 9 m wide, 7 m deep and 3.2 m high: a double glass door and windows at the front, a cash machine on
// the left, the teller counter at the back and the loan desk on the right. Figures are drawn on the
// three screens in the room. Babylon only; the rules and the figures come from model.js.
import { Color3, Color4, DirectionalLight, DynamicTexture, HemisphericLight, MeshBuilder, PBRMaterial,
  PointLight, ShadowGenerator, TransformNode, Vector3 } from "@babylonjs/core";
import { surfaceFor, worldUVs } from "../../render/surfaces.js";
import { spawnPerson, randomLook } from "../../people/person.js";

const ROOM = { w: 9, d: 7, h: 3.2 };

/**
 * Camera views: eye and the point looked at. `lobby` shows the whole room from just inside the door;
 * each station view faces its screen, aimed a little right of it so the screen sits left of the panel.
 */
export const VIEWS = {
  lobby: { eye: [0, 2.05, -3.3], at: [0, 0.95, 1.0] },
  atm: { eye: [-2.55, 1.45, 1.95], at: [-4.0, 1.18, 2.32] },
  teller: { eye: [0.0, 1.65, 0.45], at: [0.55, 1.22, 1.95] },
  loans: { eye: [2.55, 1.5, -0.5], at: [3.45, 0.98, 0.95] },
};

const hex = (h) => Color3.FromHexString(h).toLinearSpace();

export async function buildBankRoom(scene, { shadows = true } = {}) {
  scene.clearColor = new Color4(0.55, 0.64, 0.74, 1);
  const ip = scene.imageProcessingConfiguration;
  ip.toneMappingEnabled = true; ip.toneMappingType = 1; ip.exposure = 1; ip.contrast = 1.1;

  const fill = new HemisphericLight("bank_fill", new Vector3(0.2, 1, -0.3), scene);
  fill.intensity = 0.75; fill.groundColor = new Color3(0.55, 0.5, 0.45); fill.specular = Color3.Black();
  const key = new DirectionalLight("bank_key", new Vector3(0.3, -1, 0.45).normalize(), scene);
  key.position = new Vector3(-2, 6, -3); key.intensity = 0.9;
  for (const [i, x] of [-2.2, 2.2].entries()) {
    const p = new PointLight(`bank_lamp${i}`, new Vector3(x, ROOM.h - 0.25, 0.3), scene);
    p.intensity = 6; p.range = 7; p.diffuse = new Color3(1, 0.93, 0.84);
  }
  let shadow = null;
  if (shadows) {
    shadow = new ShadowGenerator(1024, key);
    shadow.useBlurExponentialShadowMap = true; shadow.blurKernel = 24; shadow.darkness = 0.45;
  }

  const mats = new Map();
  function mat(name, color, { rough = 0.8, metal = 0, surface = null, alpha = 1, glow = 0 } = {}) {
    let m = mats.get(name);
    if (m) return m;
    m = new PBRMaterial(`bank_${name}`, scene);
    m.albedoColor = hex(color); m.roughness = rough; m.metallic = metal;
    m.environmentIntensity = 0.5;
    if (surface) surfaceFor(scene, surface)?.(m);
    if (alpha < 1) { m.alpha = alpha; m.transparencyMode = PBRMaterial.PBRMATERIAL_ALPHABLEND; }
    if (glow) m.emissiveColor = hex(color).scale(glow);
    m.maxSimultaneousLights = 6;
    mats.set(name, m);
    return m;
  }
  function place(mesh, pos, material, { parent = null, cast = true, station = null } = {}) {
    mesh.position.set(pos[0], pos[1], pos[2]);
    mesh.material = material;
    if (parent) mesh.parent = parent;
    mesh.isPickable = !!station;
    if (station) mesh.metadata = { station };
    mesh.receiveShadows = true;
    if (cast && shadow) shadow.addShadowCaster(mesh);
    return mesh;
  }
  const box = (name, [w, h, d], pos, material, opts) => place(MeshBuilder.CreateBox(name, { width: w, height: h, depth: d }, scene), pos, material, opts);
  const cyl = (name, dia, h, pos, material, opts) => place(MeshBuilder.CreateCylinder(name, { diameter: dia, height: h, tessellation: 20 }, scene), pos, material, opts);
  const textured = (mesh) => { worldUVs(mesh); return mesh; };

  // ---- the shell ---------------------------------------------------------------------------
  const { w: W, d: D, h: H } = ROOM;
  const floor = mat("floor", "#b9b4aa", { rough: 0.35, surface: "w_floor_concrete" });
  const wall = mat("wall", "#e7e2d6", { rough: 0.9, surface: "w_interiorWall" });
  const accent = mat("accent", "#1f4e79", { rough: 0.7 });
  const wood = mat("wood", "#8a6a48", { rough: 0.5, surface: "w_floor_wood" });
  wood.albedoColor.scaleInPlace(1.7);        // the floorboard photo reads nearly black on an upright face
  const stone = mat("stone", "#3d4248", { rough: 0.25 });
  const steel = mat("steel", "#9aa0a6", { rough: 0.3, metal: 0.8 });
  const dark = mat("dark", "#22262b", { rough: 0.55 });
  const glass = mat("glass", "#cfe4ee", { rough: 0.05, alpha: 0.22 });

  textured(box("bank_floor", [W, 0.1, D], [0, -0.05, 0], floor, { cast: false }));
  textured(box("bank_ceiling", [W, 0.1, D], [0, H + 0.05, 0], wall, { cast: false }));
  textured(box("bank_back", [W, H, 0.1], [0, H / 2, D / 2 + 0.05], wall, { cast: false }));
  textured(box("bank_left", [0.1, H, D], [-W / 2 - 0.05, H / 2, 0], wall, { cast: false }));
  textured(box("bank_right", [0.1, H, D], [W / 2 + 0.05, H / 2, 0], wall, { cast: false }));
  box("bank_band", [W, 0.75, 0.04], [0, 2.55, D / 2 - 0.02], accent, { cast: false });
  for (const [x, z, bw, bd] of [[0, D / 2 - 0.01, W, 0.02], [-W / 2 + 0.01, 0, 0.02, D], [W / 2 - 0.01, 0, 0.02, D]]) {
    box("bank_skirting", [bw, 0.1, bd], [x, 0.05, z], dark, { cast: false });
  }
  // Ceiling light panels, 0.6 x 1.2 m.
  const panel = mat("panel", "#fff6e8", { glow: 0.9 });
  for (const x of [-2.2, 2.2]) for (const z of [-1.4, 1.6]) box("bank_ceilLight", [0.6, 0.03, 1.2], [x, H - 0.02, z], panel, { cast: false });
  // Front: a pair of 0.915 x 2.13 m glass doors between two windows.
  const zf = -D / 2 - 0.05;
  textured(box("bank_front_top", [W, H - 2.3, 0.1], [0, (H + 2.3) / 2, zf], wall, { cast: false }));
  for (const sx of [-1, 1]) {
    textured(box("bank_front_end", [0.7, 2.3, 0.1], [sx * (W / 2 - 0.35), 1.15, zf], wall, { cast: false }));
    textured(box("bank_front_sill", [2.75, 0.7, 0.1], [sx * 2.4, 0.35, zf], wall, { cast: false }));
    box("bank_window", [2.75, 1.6, 0.02], [sx * 2.4, 1.5, zf], glass, { cast: false });
    box("bank_door", [0.9, 2.13, 0.04], [sx * 0.46, 1.065, zf], glass, { cast: false });
    box("bank_handle", [0.03, 0.5, 0.06], [sx * 0.09, 1.05, zf + 0.05], steel);
    box("bank_doorFrame", [0.07, 2.3, 0.14], [sx * 0.97, 1.15, zf], dark, { cast: false });
  }
  box("bank_doorHead", [2.0, 0.1, 0.14], [0, 2.24, zf], dark, { cast: false });

  // ---- screens -----------------------------------------------------------------------------
  // A screen is a plane with a drawn texture; it faces -z until its parent turns it.
  function screen(name, [w, h], pos, { parent = null, station = null } = {}) {
    const px = 1024, py = Math.round((px * h) / w);
    const tex = new DynamicTexture(`${name}_tex`, { width: px, height: py }, scene, true);
    tex.anisotropicFilteringLevel = 8;
    const m = new PBRMaterial(`bank_${name}`, scene);
    m.unlit = true; m.albedoTexture = tex;
    const plane = MeshBuilder.CreatePlane(name, { width: w, height: h }, scene);
    place(plane, pos, m, { parent, cast: false, station });
    return {
      draw(title, rows) {
        const c = tex.getContext();
        const pad = 48, head = Math.round(py * 0.2);
        c.fillStyle = "#0c1f2e"; c.fillRect(0, 0, px, py);
        c.fillStyle = "#1f4e79"; c.fillRect(0, 0, px, head);
        c.textBaseline = "middle"; c.textAlign = "left";
        c.fillStyle = "#ffffff"; c.font = `600 ${Math.round(head * 0.46)}px system-ui, sans-serif`;
        c.fillText(title, pad, head / 2, px - pad * 2);
        const rowH = Math.min((py - head - pad / 2) / Math.max(1, rows.length), 150);
        const size = Math.min(58, Math.round(rowH * 0.5));
        rows.forEach(([label, value], i) => {
          const y = head + pad / 4 + rowH * (i + 0.5);
          c.font = `500 ${size}px system-ui, sans-serif`;
          c.textAlign = "left"; c.fillStyle = "#9fc3d9"; c.fillText(label, pad, y, px * 0.4);
          c.textAlign = "right"; c.fillStyle = "#ffffff"; c.fillText(value, px - pad, y, px * 0.52);
        });
        tex.update();
      },
    };
  }
  function sign(name, text, [w, h], pos, { bg = "#1f4e79", fg = "#ffffff", parent = null, station = null } = {}) {
    const px = 1024, py = Math.round((px * h) / w);
    const tex = new DynamicTexture(`${name}_tex`, { width: px, height: py }, scene, true);
    const c = tex.getContext();
    c.fillStyle = bg; c.fillRect(0, 0, px, py);
    c.fillStyle = fg; c.textAlign = "center"; c.textBaseline = "middle";
    c.font = `700 ${Math.round(py * 0.56)}px system-ui, sans-serif`;
    c.fillText(text, px / 2, py / 2, px * 0.94);
    tex.update();
    const m = new PBRMaterial(`bank_${name}`, scene);
    m.unlit = true; m.albedoTexture = tex;
    return place(MeshBuilder.CreatePlane(name, { width: w, height: h }, scene), pos, m, { parent, cast: false, station });
  }
  sign("bank_name", "Northwood Credit Union", [4.2, 0.45], [-0.6, 2.62, D / 2 - 0.05]);
  sign("bank_hours", "Open 9 to 5", [1.3, 0.3], [-0.6, 2.15, D / 2 - 0.05], { bg: "#e7e2d6", fg: "#1f4e79" });

  // ---- cash machine: 0.55 wide, 0.6 deep, 1.55 high, screen center 1.22 ---------------------
  const atm = new TransformNode("bank_atm", scene);
  atm.position.set(-W / 2 + 0.31, 0, 2.0);
  atm.rotation.y = -Math.PI / 2;            // built facing -z, turned to face +x
  const shell = mat("atmShell", "#2c5f8a", { rough: 0.35, metal: 0.2 });
  const at = { parent: atm, station: "atm" };
  box("atm_base", [0.55, 0.95, 0.6], [0, 0.475, 0], shell, at);
  box("atm_shelf", [0.55, 0.06, 0.16], [0, 0.98, -0.34], steel, at);
  box("atm_upper", [0.55, 0.6, 0.45], [0, 1.25, 0.075], shell, at);
  box("atm_bezel", [0.4, 0.32, 0.03], [0, 1.23, -0.16], dark, at);
  for (let r = 0; r < 4; r++) for (let c = 0; c < 3; c++) {
    box("atm_key", [0.022, 0.008, 0.018], [-0.03 + c * 0.03, 1.016, -0.39 + r * 0.025], dark, { ...at, cast: false });
  }
  box("atm_cardSlot", [0.09, 0.012, 0.01], [0.17, 1.0, -0.425], dark, { ...at, cast: false });
  box("atm_cashSlot", [0.2, 0.025, 0.01], [0, 0.82, -0.303], dark, { ...at, cast: false });
  const atmScreen = screen("atm_screen", [0.34, 0.26], [0, 1.23, -0.177], at);
  sign("atm_sign", "CASH", [0.45, 0.1], [0, 1.48, -0.153], at);

  // ---- teller counter: 1.07 high, with a 0.86 high accessible end ---------------------------
  const tz = 1.95;
  const counter = (x, w, h) => {
    textured(box("teller_front", [w, h - 0.04, 0.62], [x, (h - 0.04) / 2, tz + 0.06], wood, { station: "teller" }));
    box("teller_top", [w + 0.02, 0.04, 0.78], [x, h - 0.02, tz + 0.02], stone, { station: "teller" });
  };
  counter(-1.25, 2.3, 1.07);
  counter(0.5, 1.2, 1.07);
  counter(1.55, 0.9, 0.86);
  box("teller_kick", [4.4, 0.1, 0.02], [-0.2, 0.05, tz - 0.26], dark, { station: "teller" });
  // The customer display: a 0.5 x 0.34 screen on a short post.
  const t = { station: "teller" };
  box("teller_post", [0.05, 0.14, 0.05], [0.45, 1.14, tz - 0.12], steel, t);
  box("teller_bezel", [0.54, 0.38, 0.035], [0.45, 1.39, tz - 0.1], dark, t);
  const tellerScreen = screen("teller_screen", [0.5, 0.34], [0.45, 1.39, tz - 0.119], t);
  // The teller's own monitor, back to the lobby, and a pen on a chain.
  box("teller_monitor", [0.5, 0.32, 0.04], [-1.15, 1.34, tz + 0.2], dark, t);
  box("teller_monitorFoot", [0.18, 0.12, 0.16], [-1.15, 1.13, tz + 0.22], dark, t);
  cyl("teller_penCup", 0.07, 0.09, [-0.2, 1.115, tz - 0.18], steel, t);

  // ---- loan desk: 1.6 x 0.8 x 0.75, two chairs with 0.46 seats ------------------------------
  const dx = 3.05, dz = 0.95;
  const l = { station: "loans" };
  textured(box("loan_top", [1.6, 0.04, 0.8], [dx, 0.73, dz], wood, l));
  for (const sx of [-1, 1]) textured(box("loan_side", [0.04, 0.71, 0.74], [dx + sx * 0.76, 0.355, dz], wood, l));
  textured(box("loan_modesty", [1.48, 0.42, 0.03], [dx, 0.48, dz - 0.28], wood, l));
  const seat = mat("seat", "#3b4a5a", { rough: 0.9 });
  function chair(x, z, rotY) {
    const n = new TransformNode("chair", scene);
    n.position.set(x, 0, z); n.rotation.y = rotY;
    const o = { parent: n };
    box("chair_seat", [0.48, 0.07, 0.46], [0, 0.425, 0], seat, o);
    box("chair_back", [0.46, 0.46, 0.06], [0, 0.75, -0.21], seat, o);
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) box("chair_leg", [0.04, 0.39, 0.04], [sx * 0.2, 0.195, sz * 0.19], steel, o);
  }
  chair(dx - 0.1, dz + 0.72, Math.PI);
  chair(dx - 0.55, dz - 0.75, 0.35);
  // Monitor turned to the customer: 24 inch (0.53 x 0.31).
  box("loan_monitorFoot", [0.2, 0.015, 0.18], [dx + 0.38, 0.757, dz + 0.02], dark, l);
  box("loan_monitorNeck", [0.04, 0.12, 0.03], [dx + 0.38, 0.82, dz + 0.04], dark, l);
  box("loan_monitorBack", [0.57, 0.35, 0.035], [dx + 0.38, 1.04, dz + 0.02], dark, l);
  const loanScreen = screen("loan_screen", [0.53, 0.31], [dx + 0.38, 1.04, dz + 0.001], l);
  box("loan_papers", [0.22, 0.01, 0.3], [dx - 0.35, 0.756, dz - 0.05], mat("paper", "#f4f2ea"), l);
  sign("loan_sign", "Loans", [0.9, 0.26], [dx, 1.95, D / 2 - 0.05], l);

  // ---- lobby: coffee station, waiting chairs, queue posts, a plant --------------------------
  textured(box("coffee_cabinet", [0.6, 0.9, 1.0], [W / 2 - 0.32, 0.45, -1.7], wood));
  box("coffee_machine", [0.34, 0.4, 0.3], [W / 2 - 0.3, 1.1, -1.85], dark);
  box("coffee_tray", [0.14, 0.02, 0.2], [W / 2 - 0.53, 0.96, -1.85], steel);
  for (let i = 0; i < 3; i++) cyl("coffee_cup", 0.08, 0.1, [W / 2 - 0.35, 0.95, -1.45 + i * 0.11], mat("cup", "#f4f2ea"));
  chair(-W / 2 + 0.4, -1.5, Math.PI / 2);
  chair(-W / 2 + 0.4, -2.2, Math.PI / 2);
  const posts = [-1.9, -0.6, 0.7].map((x) => [x, 0.55]);
  for (const [x, z] of posts) { cyl("queue_base", 0.32, 0.03, [x, 0.015, z], steel); cyl("queue_post", 0.06, 0.98, [x, 0.49, z], steel); }
  for (let i = 0; i + 1 < posts.length; i++) box("queue_belt", [posts[i + 1][0] - posts[i][0], 0.05, 0.008], [(posts[i][0] + posts[i + 1][0]) / 2, 0.93, posts[i][1]], accent);
  cyl("plant_pot", 0.42, 0.45, [-W / 2 + 0.45, 0.225, D / 2 - 0.45], mat("pot", "#8f5b3f"));
  const leaf = mat("leaf", "#3f6b3a", { rough: 0.9 });
  for (const [x, y, z, s] of [[0, 0.68, 0, 0.46], [0.14, 0.86, -0.08, 0.34], [-0.13, 0.9, 0.06, 0.36], [0.02, 1.08, 0.02, 0.34], [0.08, 0.98, 0.12, 0.24], [-0.06, 1.24, -0.04, 0.2]]) {
    place(MeshBuilder.CreateIcoSphere("plant_leaves", { radius: s / 2, subdivisions: 2 }, scene),
      [-W / 2 + 0.45 + x, y, D / 2 - 0.4 + z], leaf);
  }

  // ---- staff: a teller standing, a loan officer seated --------------------------------------
  let seed = 7;
  const rng = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  const SEAT = 0.46; // m, the chair's seat: a seated body keeps its standing hip height until lowered onto it
  async function person(name, pose, pos, rotY, station) {
    try {
      const p = await spawnPerson(scene, { ...randomLook(rng), role: "office", shoes: "#2A2A2E" }, { name });
      const holder = new TransformNode(`${name}_at`, scene);
      holder.position.set(pos[0], pos[1], pos[2]); holder.rotation.y = rotY;
      p.root.parent = holder;
      p.setPose(pose);
      if (pose === "sit") holder.position.y = SEAT - p.seatDrop;
      for (const m of p.root.getChildMeshes(false)) { m.isPickable = true; m.metadata = { ...m.metadata, station }; shadow?.addShadowCaster(m); }
    } catch (e) {
      console.warn("bank: a staff model did not load", e);   // the room works without them
    }
  }
  await Promise.all([
    person("bank_teller", "stand", [-0.55, 0, tz + 0.72], Math.PI, "teller"),
    person("bank_officer", "sit", [dx - 0.1, 0, dz + 0.68], Math.PI, "loans"),
  ]);

  const screens = { atm: atmScreen, teller: tellerScreen, loans: loanScreen };
  const titles = { atm: "Your accounts", teller: "Teller window", loans: "Loans and credit" };
  return {
    /** rows: { atm: [[label, value]], teller: [...], loans: [...] } */
    setFigures(rows) { for (const id of Object.keys(screens)) screens[id].draw(titles[id], rows[id] ?? []); },
    /** The station a picked mesh belongs to, or null. */
    stationOf: (mesh) => mesh?.metadata?.station ?? null,
  };
}
