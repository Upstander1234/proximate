// roadBlockView.js: the Babylon side of roadBlocks.js: rows of orange and white striped
// barricades across every closed road, each with a ROAD CLOSED board and an amber warning lamp
// that flashes at night. It only reads the incident's road state (../../incident/domains/roads.js)
// and rebuilds when that changes, so a closure from any cause (a building fire, police traffic
// control, a reloaded save) looks the same.
//
// Cost: one merged vertex-colored mesh for all the rows (the detail paint), one thin-instanced
// lamp mesh and one small sign plane per row. With no road closed it makes no mesh and no
// material at all.
import { Color3, DynamicTexture, Matrix, Mesh, MeshBuilder, PBRMaterial, StandardMaterial, TransformNode, VertexData } from "@babylonjs/core";
import { makeBatch } from "./detailMesh.js";
import { toonMaterial } from "../render/toon.js";
import { planRoadBlocks, barricadePieces, signOf } from "./roadBlocks.js";

const LAMP_RADIUS = 0.085; // m
const LAMP_Y = 2.02;       // m above the road: on the housing on top of the board
const SIGN_OUT_M = 0.045;  // m: the face of the board, in front of its backing plate
const FLASH_HZ = 1;        // [G] 60 flashes a minute, as a barricade warning light does

/** Draw the ROAD CLOSED sign face: white board, orange bands, black border and lettering. */
export function paintRoadClosed(ctx, w = 256, h = 64) {
  const band = Math.max(4, Math.round(h * 0.11));
  ctx.fillStyle = "#F4F1E8"; ctx.fillRect(0, 0, w, h);
  ctx.fillStyle = "#E8641A"; ctx.fillRect(0, 0, w, band); ctx.fillRect(0, h - band, w, band);
  const lw = Math.max(2, Math.round(h * 0.055));
  ctx.strokeStyle = "#161616"; ctx.lineWidth = lw; ctx.strokeRect(lw / 2, lw / 2, w - lw, h - lw);
  ctx.fillStyle = "#121212";
  ctx.font = `bold ${Math.round(h * 0.5)}px Arial, Helvetica, sans-serif`;
  ctx.textAlign = "center"; ctx.textBaseline = "middle";
  ctx.fillText("ROAD CLOSED", w / 2, h / 2 + 1);
}

function meshOf(scene, list, name, material, parent) {
  const mesh = new Mesh(name, scene), data = new VertexData();
  data.positions = new Float32Array(list.positions); data.normals = new Float32Array(list.normals);
  data.colors = new Float32Array(list.colors); data.indices = new Uint32Array(list.indices);
  data.applyToMesh(mesh);
  mesh.material = material; mesh.parent = parent; mesh.isPickable = false;
  return mesh;
}

/**
 * createRoadBlockView(scene, map, incident, { hour }) -> { root, state, sync, update, dispose }.
 * hour: local clock hour, to tell whether the scene is dark (the paint gets a slight glow at night
 * so reflective stripes still read). state.rows lists the barricade rows now standing.
 */
export function createRoadBlockView(scene, map, incident, { hour = 12 } = {}) {
  const root = new TransformNode("roadblocks", scene);
  const night = hour < 6.5 || hour > 18.5;
  let paint = null, batchMesh = null, lampMesh = null, lampMat = null, signMat = null, signTex = null;
  let signs = [], key = null;
  const state = { rows: [], closed: [] };

  function paintMaterial() {
    if (!paint) {
      paint = toonMaterial(scene, "roadblock_paint", null, { vertexColors: true });
      // Reflective sheeting catches headlights and street lamps: a faint glow once it is dark.
      if (night) paint.emissiveColor = new Color3(0.07, 0.065, 0.06);
    }
    return paint;
  }

  function signMaterial() {
    if (signMat) return signMat;
    try {
      const tex = new DynamicTexture("roadblock_sign_tex", { width: 256, height: 64 }, scene, true);
      paintRoadClosed(tex.getContext(), 256, 64);
      tex.update();
      const m = new StandardMaterial("roadblock_sign", scene);
      m.disableLighting = true; m.diffuseTexture = tex; // readable by day and by night
      signTex = tex; signMat = m;
    } catch {
      // No 2D canvas to draw with: the board stays a plain white panel.
      const m = new StandardMaterial("roadblock_sign", scene);
      m.disableLighting = true; m.diffuseColor = new Color3(0.93, 0.9, 0.84);
      signMat = m;
    }
    return signMat;
  }

  function clear() {
    batchMesh?.dispose(); batchMesh = null;
    lampMesh?.dispose(); lampMesh = null;
    for (const m of signs) m.dispose();
    signs = [];
  }

  /** Rebuild the rows from the incident's closed roads; does nothing if they did not change. */
  function sync() {
    const closed = Object.keys(incident.read("road").closed).sort();
    const k = closed.join("\n");
    if (k === key) return;
    key = k;
    clear();
    const specs = planRoadBlocks(map, closed);
    state.rows = specs; state.closed = closed;
    if (!specs.length) return;
    // Every piece of every row in one mesh.
    const batch = makeBatch();
    for (const s of specs) batch.add(barricadePieces(s), { x: s.x, y: s.y }, s.rotY);
    batchMesh = meshOf(scene, batch.lists.get("roadblock"), "roadblock_batch", paintMaterial(), root);
    // A ROAD CLOSED plane on each board, facing the traffic the row stops (a plane faces its -z).
    const sm = signMaterial();
    for (const s of specs) {
      const sg = signOf(s);
      const m = MeshBuilder.CreatePlane("roadblock_sign", { width: sg.w, height: sg.h }, scene);
      m.position.set(s.x + Math.sin(s.rotY) * SIGN_OUT_M, sg.y, s.y + Math.cos(s.rotY) * SIGN_OUT_M);
      m.rotation.y = s.rotY + Math.PI;
      m.material = sm; m.parent = root; m.isPickable = false;
      signs.push(m);
    }
    // One amber lamp on every row (thin instances of one disc, so one draw call for all of them).
    if (!lampMat) {
      lampMat = new PBRMaterial("roadblock_lamp", scene);
      lampMat.unlit = true; lampMat.backFaceCulling = false;
    }
    lampMat.albedoColor = new Color3(1, 0.62, 0.1);
    lampMesh = MeshBuilder.CreateDisc("roadblock_lamps", { radius: 1, tessellation: 10 }, scene);
    lampMesh.material = lampMat; lampMesh.parent = root; lampMesh.isPickable = false;
    lampMesh.alwaysSelectAsActiveMesh = true;
    const buf = new Float32Array(16 * specs.length);
    specs.forEach((s, i) => {
      Matrix.Scaling(LAMP_RADIUS, LAMP_RADIUS, LAMP_RADIUS).multiply(Matrix.RotationY(s.rotY + Math.PI))
        .multiply(Matrix.Translation(s.x + Math.sin(s.rotY) * SIGN_OUT_M, LAMP_Y, s.y + Math.cos(s.rotY) * SIGN_OUT_M))
        .copyToArray(buf, i * 16);
    });
    lampMesh.thinInstanceSetBuffer("matrix", buf, 16, false);
    lampMesh.thinInstanceCount = specs.length;
  }

  /** Flash the warning lamps. Call once a frame with the sim time, t. */
  function update(t = 0) {
    if (!lampMat || !lampMesh) return;
    const on = Math.floor(t * FLASH_HZ * 2) % 2 === 0;
    lampMat.albedoColor.set(on ? 1 : 0.22, on ? 0.62 : 0.13, on ? 0.1 : 0.02);
  }

  const off = incident.on("road", sync);
  sync();
  return {
    root, state, sync, update,
    dispose() {
      off();
      clear();
      lampMat?.dispose(); paint?.dispose(); signMat?.dispose(); signTex?.dispose();
      root.dispose();
    },
  };
}
