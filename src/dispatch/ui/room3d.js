// room3d.js: the 3D emergency communications center. The player sits at a console facing the video
// wall; the three desk monitors and the wall panels are painted live by the caller (DispatchCenter),
// and clicking one opens the workstation. Units are meters (world/units.js), +z toward the wall.
import "../../sim3d/meshopt.js";
import { Engine, Scene, UniversalCamera, HemisphericLight, PointLight, Vector3, Color3, Color4, MeshBuilder, StandardMaterial, DynamicTexture, PointerEventTypes } from "@babylonjs/core";
import { spawnPerson, randomLook } from "../../sim3d/people/person.js";
import { mulberry32 } from "../../mapGraph.js";

// Third person: behind and above the dispatcher seated at the player's console, looking toward the desk.
const CAM = new Vector3(0, 1.72, -2.25);
const AHEAD = new Vector3(0, 1.05, 0.85);
const FOV = 1.02, LOOK_YAW = 2.6, LOOK_PITCH = 0.55;

/** Screen ids, each with its texture size in px. The caller supplies a paint function for each. */
export const SCREENS = {
  wallIncidents: [640, 512], wallMap: [1024, 512], wallUnits: [640, 512],
  deskCalls: [640, 360], deskMap: [640, 360], deskUnits: [640, 360],
};

export async function createDispatchRoom(canvas, { onPick = () => {}, onReady = () => {} } = {}) {
  const engine = new Engine(canvas, true);
  const scene = new Scene(engine);
  scene.clearColor = new Color4(0.02, 0.025, 0.03, 1);
  const disposers = [() => engine.dispose()];

  const sky = new HemisphericLight("sky", new Vector3(0, 1, 0.2), scene);
  sky.intensity = 0.7; sky.groundColor = new Color3(0.3, 0.3, 0.34);
  const glow = new PointLight("wallGlow", new Vector3(0, 2.2, 3.6), scene);
  glow.diffuse = new Color3(0.55, 0.7, 1); glow.intensity = 0.55; glow.range = 9;
  const desk = new PointLight("deskLamp", new Vector3(0.9, 1.5, 0.4), scene);
  desk.diffuse = new Color3(1, 0.86, 0.66); desk.intensity = 0.45; desk.range = 3;

  const mats = new Map();
  const mat = (hex, emissive = 0) => {
    const key = `${hex} ${emissive}`;
    if (!mats.has(key)) {
      const m = new StandardMaterial(`m${mats.size}`, scene);
      m.diffuseColor = Color3.FromHexString(hex); m.specularColor = new Color3(0.04, 0.04, 0.04);
      if (emissive) m.emissiveColor = m.diffuseColor.scale(emissive);
      m.maxSimultaneousLights = 4;
      mats.set(key, m);
    }
    return mats.get(key);
  };
  const box = (name, w, h, d, x, y, z, m, ry = 0) => {
    const b = MeshBuilder.CreateBox(name, { width: w, height: h, depth: d }, scene);
    b.position.set(x, y, z); b.rotation.y = ry; b.material = m; b.isPickable = false;
    return b;
  };

  // ---- The room: 12 m by 9 m, 3.2 m ceiling ----
  box("floor", 12, 0.1, 9.4, 0, -0.05, 0.5, mat("#23262B"));
  box("ceiling", 12, 0.1, 9.4, 0, 3.25, 0.5, mat("#2A2D31"));
  box("front", 12, 3.2, 0.1, 0, 1.6, 5.2, mat("#1A1D22"));
  box("back", 12, 3.2, 0.1, 0, 1.6, -4.2, mat("#3A3D42"));
  box("left", 0.1, 3.2, 9.4, -6, 1.6, 0.5, mat("#34373C"));
  box("right", 0.1, 3.2, 9.4, 6, 1.6, 0.5, mat("#34373C"));
  for (const x of [-3.6, -1.2, 1.2, 3.6]) for (const z of [-2, 1.2, 3.6]) box("panel", 0.6, 0.02, 1.2, x, 3.19, z, mat("#D8D9D2", 0.55));
  box("door", 0.06, 2.1, 0.95, -5.93, 1.05, -2.6, mat("#6A5440"));

  // ---- Screens ----
  const screens = {};
  const screen = (id, w, h, x, y, z, ry = 0) => {
    const [tw, th] = SCREENS[id];
    const tex = new DynamicTexture(`tex-${id}`, { width: tw, height: th }, scene, true);
    const m = new StandardMaterial(`screen-${id}`, scene);
    m.disableLighting = true; m.emissiveTexture = tex; m.diffuseColor = Color3.Black(); m.specularColor = Color3.Black();
    const p = MeshBuilder.CreatePlane(id, { width: w, height: h }, scene);
    p.position.set(x, y, z); p.rotation.y = ry; p.material = m;
    p.metadata = { screen: id };
    const c = tex.getContext();
    c.fillStyle = "#0B0D0F"; c.fillRect(0, 0, tw, th); tex.update();
    screens[id] = { tex, c, w: tw, h: th };
    return p;
  };
  // The video wall, above the line from the seated eye over the monitor tops.
  box("wallFrame", 6.3, 1.65, 0.08, 0, 2.27, 5.12, mat("#0D0E10"));
  screen("wallIncidents", 1.75, 1.4, -2.2, 2.27, 5.07);
  screen("wallMap", 2.5, 1.25, 0, 2.27, 5.07);
  screen("wallUnits", 1.75, 1.4, 2.2, 2.27, 5.07);

  // A console: a 0.75 m desk, its cabinets, three 27 inch monitors, keyboard, mouse and phone.
  const console_ = (name, x, z, live) => {
    box(`${name}Top`, 2.3, 0.04, 0.8, x, 0.73, z + 0.82, mat("#4A4F57"));
    box(`${name}Edge`, 2.3, 0.05, 0.03, x, 0.73, z + 0.41, mat("#22252A"));
    for (const s of [-1, 1]) box(`${name}Cab`, 0.42, 0.71, 0.66, x + s * 0.9, 0.355, z + 0.86, mat("#2B2E33"));
    box(`${name}Modesty`, 1.4, 0.45, 0.03, x, 0.45, z + 1.19, mat("#2B2E33"));
    const at = [[-0.655, 1.01, -0.32], [0, 1.05, 0], [0.655, 1.01, 0.32]];
    ["deskCalls", "deskMap", "deskUnits"].forEach((id, i) => {
      const [dx, dz, ry] = at[i];
      box(`${name}Bezel${i}`, 0.625, 0.36, 0.025, x + dx, 1.06, z + dz + 0.014, mat("#101113"), ry);
      box(`${name}Stand${i}`, 0.06, 0.16, 0.04, x + dx, 0.82, z + dz + 0.04, mat("#101113"), ry);
      box(`${name}Foot${i}`, 0.22, 0.012, 0.18, x + dx, 0.757, z + dz + 0.03, mat("#101113"), ry);
      const face = [x + dx - Math.sin(ry) * 0.001, 1.06, z + dz];
      if (live) screen(id, 0.6, 0.3375, ...face, ry);
      else box(`${name}Face${i}`, 0.6, 0.335, 0.004, ...face, mat(i === 1 ? "#16324A" : "#1B2B22", 0.9), ry);
    });
    box(`${name}Keys`, 0.44, 0.02, 0.15, x - 0.05, 0.76, z + 0.62, mat("#17181B"));
    box(`${name}Mouse`, 0.065, 0.03, 0.11, x + 0.28, 0.765, z + 0.62, mat("#17181B"));
    box(`${name}Phone`, 0.22, 0.07, 0.24, x - 0.6, 0.785, z + 0.68, mat("#1F2126"), -0.25);
    box(`${name}Handset`, 0.055, 0.04, 0.22, x - 0.68, 0.838, z + 0.66, mat("#2E3137"), -0.25);
    box(`${name}MicBase`, 0.12, 0.035, 0.12, x + 0.62, 0.768, z + 0.6, mat("#1F2126"));
    box(`${name}MicArm`, 0.015, 0.2, 0.015, x + 0.62, 0.885, z + 0.6, mat("#8D9196"));
    box(`${name}Mic`, 0.04, 0.04, 0.07, x + 0.62, 0.995, z + 0.58, mat("#17181B"));
    const mug = MeshBuilder.CreateCylinder(`${name}Mug`, { diameter: 0.082, height: 0.095 }, scene);
    mug.position.set(x + 0.86, 0.80, z + 0.55); mug.material = mat("#A65B5B"); mug.isPickable = false;
  };
  const chair = (x, z) => {
    box("seat", 0.5, 0.07, 0.48, x, 0.47, z, mat("#2C2F35"));
    box("backrest", 0.46, 0.55, 0.06, x, 0.82, z - 0.27, mat("#2C2F35"));
    box("post", 0.07, 0.36, 0.07, x, 0.26, z, mat("#8D9196"));
    box("legsX", 0.62, 0.05, 0.07, x, 0.06, z, mat("#1B1C1F"));
    box("legsZ", 0.07, 0.05, 0.62, x, 0.06, z, mat("#1B1C1F"));
  };
  console_("mine", 0, 0, true);
  chair(0, 0);
  const others = [[-3.4, 0.2], [3.4, 0.2], [-1.8, -2.6], [1.8, -2.6]];
  others.forEach(([x, z], i) => console_(`desk${i}`, x, z, false));
  others.forEach(([x, z]) => chair(x, z));

  const camera = new UniversalCamera("seat", CAM.clone(), scene);
  camera.minZ = 0.05; camera.fov = FOV; camera.inputs.clear();
  camera.setTarget(AHEAD.clone());
  const home = camera.rotation.clone();
  // A narrow window would crop the side monitors off, so there the picture widens instead.
  const fit = () => {
    engine.resize();
    camera.fov = Math.max(FOV, 2 * Math.atan(0.98 / Math.max(0.5, engine.getAspectRatio(camera))));
  };
  fit();
  addEventListener("resize", fit);
  disposers.push(() => removeEventListener("resize", fit));

  // Drag to look round; a click that did not drag picks a screen.
  let drag = null;
  scene.onPointerObservable.add((info) => {
    const e = info.event;
    if (info.type === PointerEventTypes.POINTERDOWN) drag = { x: e.clientX, y: e.clientY, moved: 0 };
    else if (info.type === PointerEventTypes.POINTERMOVE && drag) {
      const dx = e.clientX - drag.x, dy = e.clientY - drag.y;
      drag.x = e.clientX; drag.y = e.clientY; drag.moved += Math.abs(dx) + Math.abs(dy);
      const clamp = (v, c, r) => Math.max(c - r, Math.min(c + r, v));
      camera.rotation.y = clamp(camera.rotation.y - dx * 0.004, home.y, LOOK_YAW);
      camera.rotation.x = clamp(camera.rotation.x - dy * 0.003, home.x, LOOK_PITCH);
    } else if (info.type === PointerEventTypes.POINTERUP) {
      const click = drag && drag.moved < 6;
      drag = null;
      if (!click) return;
      const hit = scene.pick(scene.pointerX, scene.pointerY, (m) => !!m.metadata?.screen);
      if (hit?.hit) onPick(hit.pickedMesh.metadata.screen);
    }
  });

  engine.runRenderLoop(() => scene.render());

  // The player and the other dispatchers, at the consoles. The room works without them.
  const rng = mulberry32(911);
  const seats = [[0, 0, "dispatcherMine"], ...others.map(([x, z], i) => [x, z, `dispatcher${i}`])];
  Promise.all(seats.map(async ([x, z, name]) => {
    const look = { ...randomLook(rng), role: "ems" };
    const p = await spawnPerson(scene, look, { name });
    // Thigh underside on the 0.5 m seat.
    p.root.position.set(x, 0.505 - p.seatDrop, z + 0.02);
    p.root.rotation.set(0, Math.PI, 0);
    p.setPose("sit");
  })).catch(() => {}).finally(onReady);

  return {
    scene, camera,
    /** paint: { screenId: (ctx, width, height) => void }. */
    paint(paint) {
      for (const [id, s] of Object.entries(screens)) {
        const draw = paint[id];
        if (!draw) continue;
        draw(s.c, s.w, s.h);
        s.tex.update();
      }
    },
    faceFront() { camera.rotation.copyFrom(home); },
    /** Stop drawing while the workstation covers the whole view. */
    setRunning(on) {
      engine.stopRenderLoop();
      if (on) { fit(); engine.runRenderLoop(() => scene.render()); }
    },
    dispose() { for (const d of disposers.reverse()) d(); },
  };
}
