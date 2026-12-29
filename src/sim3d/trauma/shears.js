// shears.js: trauma shears on clothing, by hand. The blades start below the wound; held closed on
// with the button and pushed up the line, they cut, and the cloth falls open behind them. Only the
// stretch round the wound is opened. The patient's clothes are one solid model, so the opening is
// bare skin draped just over them, with the two cut edges turned back in the same cloth.
import { Mesh, MeshBuilder, VertexData, VertexBuffer, Vector3, PBRMaterial, Color3 } from "@babylonjs/core";
import { skinTone } from "../interact/closeup.js";
import { woundSite, surfaceHits, faceAlong, raise, raisedBy } from "./sites.js";
import { createCut } from "./rules.js";
import { playHand } from "../audio/handSounds.js";

// The opening: its length and its widest half width, meters. [G]
const TRUNK = { length: 0.18, half: 0.065 }, LIMB = { length: 0.2, half: 0.05 };
const ROWS = 14, COLS = 8;
// How far off the clothes the skin is drawn, so that they do not come through it.
const LIFT_M = 0.007;
// The cloth parts fully this far behind the blades, meters.
const PART_M = 0.05;
const METERS_PER_PIXEL = 0.0004, REACH_M = 0.2;

/** Where the skin and the two turned-back edges can lie, sampled once off the posed model. */
function sample(patient, site, size) {
  const y = site.n.normalizeToNew(), x = Vector3.Cross(y, site.along).normalize(), z = Vector3.Cross(x, y).normalize();
  const origin = site.at.subtract(y.scale(raisedBy(patient, site.wound)));
  const depth = Vector3.Dot(origin.subtract(site.core), y);
  const half = (i) => size.half * Math.max(0.12, Math.sqrt(Math.max(0, 1 - (2 * i / ROWS - 1) ** 2))) * (1 + 0.1 * Math.sin(i * 7.3));
  const froms = [], dirs = [];
  for (let i = 0; i <= ROWS; i++) for (let j = 0; j <= COLS; j++) {
    const s = (i / ROWS - 0.5) * size.length, u = (2 * j / COLS - 1) * half(i);
    const up = site.core.add(z.scale(s));
    if (site.radius) {
      // Round the limb, out from the bone.
      const a = u / Math.max(0.03, depth);
      froms.push(up); dirs.push(y.scale(Math.cos(a)).add(x.scale(Math.sin(a))));
    } else { froms.push(up.add(x.scale(u))); dirs.push(y); }
  }
  const hits = surfaceHits(patient, froms, dirs);
  return froms.map((from, k) => {
    // A line that slips past the body, or runs on into the other leg, is held at the wound's own depth.
    const d = Math.max(depth * 0.6, Math.min(depth + 0.04, hits[k]?.distance ?? depth));
    const p = from.add(dirs[k].scale(d + LIFT_M)).subtract(origin);
    const local = [Vector3.Dot(p, x), Vector3.Dot(p, y), Vector3.Dot(p, z)];
    const out = [Vector3.Dot(dirs[k], x), Vector3.Dot(dirs[k], y), Vector3.Dot(dirs[k], z)];
    return { p: local, out, uv: hits[k]?.uv ?? [0, 0], mesh: hits[k]?.mesh };
  });
}

export function createShearsTool({ scene, patient, handsOn, wound, onCut }) {
  const size = wound.loc === "torso" || wound.loc === "abdo" ? TRUNK : LIMB;
  const cut = createCut(size.length), made = [], mats = [];
  const body = patient.root.getChildMeshes(false).find((m) => /skin$/i.test(m.material?.name ?? ""));

  const mat = (name, hex, { metal = 0, rough = 0.6 } = {}) => {
    const m = new PBRMaterial(name, scene);
    m.albedoColor = Color3.FromHexString(hex).toLinearSpace();
    m.metallic = metal; m.roughness = rough; m.backFaceCulling = false;
    mats.push(m); return m;
  };
  // The patient's own skin: the middle color of its picture, under whatever tint the body has now.
  const skin = mat("tr_cut_skin", "#D9A684"), tone = skin.albedoColor.clone();
  skinTone(patient).then((h) => tone.copyFrom(Color3.FromHexString(h).toLinearSpace()));
  const tint = () => {
    const b = body?.material;
    if (b?.albedoColor) tone.multiplyToRef(b.albedoColor, skin.albedoColor);
    if (b?.emissiveColor) skin.emissiveColor.copyFrom(b.emissiveColor);
  };

  // ---- the shears -----------------------------------------------------------
  const steel = mat("tr_steel", "#C8CDD2", { metal: 0.85, rough: 0.3 }), grip = mat("tr_grip", "#17181B");
  const node = () => { const m = new Mesh("tr_shears", scene); made.push(m); return m; };
  const part = (m, material, parent, x, z) => { m.material = material; m.parent = parent; m.position.set(x, 0, z); m.isPickable = false; made.push(m); return m; };
  const shears = node();
  const halves = [-1, 1].map((s) => {
    const half = node(); half.parent = shears; half.position.z = -0.055;
    part(MeshBuilder.CreateBox("tr_blade", { width: 0.008, height: 0.003, depth: 0.075 }, scene), steel, half, s * 0.003, 0.018);
    part(MeshBuilder.CreateBox("tr_shank", { width: 0.009, height: 0.006, depth: 0.03 }, scene), grip, half, -s * 0.008, -0.032);
    part(MeshBuilder.CreateTorus("tr_loop", { diameter: 0.036, thickness: 0.008, tessellation: 20 }, scene), grip, half, -s * 0.022, -0.058);
    return half;
  });
  shears.setEnabled(false);

  // ---- the opening ----------------------------------------------------------
  let grid = null, patch = null, edges = null, cloth = null, shown = -1;
  const at = (i, j) => grid[i * (COLS + 1) + j];
  /** Row `i` at `v` across it, from -1 to 1. */
  function across(i, v) {
    const f = (v + 1) / 2 * COLS, j = Math.min(COLS - 1, Math.floor(f)), t = f - j;
    const a = at(i, j), b = at(i, j + 1);
    return { p: a.p.map((c, k) => c + (b.p[k] - c) * t), out: a.out };
  }
  function mesh(name, positions, indices, material, uvs) {
    const m = new Mesh(name, scene), data = new VertexData(), normals = [];
    VertexData.ComputeNormals(positions, indices, normals);
    Object.assign(data, { positions, indices, normals }, uvs && { uvs });
    data.applyToMesh(m, true);
    m.material = material; m.isPickable = false; made.push(m);
    return m;
  }
  /** The skin and edges as far as the cut has got. */
  function shape() {
    if (!grid || cut.at === shown) return;
    shown = cut.at;
    const skinPos = [], edgePos = [];
    const open = [];
    for (let i = 0; i <= ROWS; i++) {
      const s = i / ROWS * size.length;
      open.push(cut.done ? 1 : Math.max(0, Math.min(1, (cut.at - s) / PART_M)));
      for (let j = 0; j <= COLS; j++) skinPos.push(...across(i, (2 * j / COLS - 1) * open[i]).p);
    }
    for (const side of [-1, 1]) for (let i = 0; i <= ROWS; i++) {
      // The cut edge, and the cloth turned back and standing off it.
      const e = across(i, side * open[i]), k = open[i];
      edgePos.push(e.p[0], e.p[1] + 0.001, e.p[2]);
      edgePos.push(e.p[0] + side * 0.014 * k + e.out[0] * 0.01 * k, e.p[1] + e.out[1] * 0.01 * k, e.p[2] + e.out[2] * 0.01 * k);
    }
    for (const [m, positions] of [[patch, skinPos], [edges, edgePos]]) {
      const normals = [];
      VertexData.ComputeNormals(positions, m.getIndices(), normals);
      m.updateVerticesData(VertexBuffer.PositionKind, positions);
      m.updateVerticesData(VertexBuffer.NormalKind, normals);
      m.setEnabled(cut.at > 0);
    }
  }
  function build(site) {
    grid = sample(patient, site, size);
    const skinIdx = [], edgeIdx = [], uvs = [];
    for (let i = 0; i < ROWS; i++) for (let j = 0; j < COLS; j++) {
      const a = i * (COLS + 1) + j, b = a + COLS + 1;
      skinIdx.push(a, a + 1, b, a + 1, b + 1, b);
    }
    for (let side = 0; side < 2; side++) {
      for (let i = 0; i <= ROWS; i++) {
        const [u, v] = at(i, side ? COLS : 0).uv;
        uvs.push(u, v, u, v + 0.01);
      }
      for (let i = 0; i < ROWS; i++) {
        const a = side * (ROWS + 1) * 2 + i * 2;
        // The two sides wind opposite ways, so that both face out of the body.
        if (side) edgeIdx.push(a, a + 1, a + 2, a + 2, a + 1, a + 3);
        else edgeIdx.push(a, a + 2, a + 1, a + 2, a + 3, a + 1);
      }
    }
    const zero = (n) => new Array(n * 3).fill(0);
    cloth = at(ROWS >> 1, COLS >> 1).mesh?.material?.clone("tr_cut_cloth") ?? mat("tr_cut_cloth", "#3A4150");
    cloth.backFaceCulling = false;
    cloth.albedoColor?.scaleToRef(0.7, cloth.albedoColor); // the inside of the cloth is in its own shade
    if (!mats.includes(cloth)) mats.push(cloth);
    patch = mesh("tr_cut_patch", zero((ROWS + 1) * (COLS + 1)), skinIdx, skin);
    edges = mesh("tr_cut_edges", zero((ROWS + 1) * 4), edgeIdx, cloth, uvs);
    patch.setEnabled(false); edges.setEnabled(false);
  }
  function lie(site) {
    const origin = site.at.subtract(site.n.scale(raisedBy(patient, wound)));
    for (const m of [patch, edges]) { m.position.copyFrom(origin); faceAlong(m, site.n, site.along); }
    tint(); shape();
  }

  // ---- the hands ------------------------------------------------------------
  // Meters on the skin from the wound, to the player's right and away from them.
  let hx = 0, hy = 0, held = false, started = false, snip = 0, view = null;
  const site = () => { const s = woundSite(patient, wound); return s && { ...s, wound }; };
  /** The line of the cut as the player sees it: up it (toward the head), and across. */
  const line = () => {
    const a = Vector3.Dot(view.along, view.right), b = Vector3.Dot(view.along, view.away), n = Math.hypot(a, b) || 1;
    return [a / n, b / n];
  };
  function push() {
    const [ax, ay] = line(), s = hx * ax + hy * ay + size.length / 2, off = hx * -ay + hy * ax;
    const gain = cut.push(s, off);
    if (!gain) return;
    snip += gain;
    playHand("snip");
    if (cut.done) { held = false; raise(patient, wound, LIFT_M); onCut?.(); }
  }

  return {
    site,
    begin() { view = null; },
    end() { held = false; shears.setEnabled(false); },
    grip(down) { held = down && !cut.done; },
    drag(dx, dy) {
      if (!view) return;
      hx = Math.max(-REACH_M, Math.min(REACH_M, hx + dx * METERS_PER_PIXEL));
      hy = Math.max(-REACH_M, Math.min(REACH_M, hy - dy * METERS_PER_PIXEL));
      if (held) push();
    },
    update(dt, next) {
      view = next;
      if (!started) {
        started = true;
        // The shears come to the near end of the line, at the foot of where it will be cut.
        const [ax, ay] = line();
        hx = -ax * size.length / 2; hy = -ay * size.length / 2;
      }
      if (!grid) build(site());
      lie(site());
      if (cut.done) {
        shears.setEnabled(false);
        handsOn.hold({ R: view.point(0.13, -0.06, 0.05), pose: "rest", grip: 0.2, L: view.point(-0.13, -0.06, 0.05), poseL: "rest", gripL: 0.2, elbowL: view.elbowL, elbowR: view.elbowR });
        return;
      }
      const tip = view.point(hx, hy, LIFT_M + (held ? 0.004 : 0.025));
      const [ax, ay] = line(), up = view.right.scale(ax).add(view.away.scale(ay));
      shears.position.copyFrom(tip); faceAlong(shears, view.n, up); shears.setEnabled(true);
      // The blades work as they travel.
      const gape = held ? 0.05 + 0.22 * Math.abs(Math.sin(snip * 140)) : 0.28;
      halves[0].rotation.y = -gape; halves[1].rotation.y = gape;
      handsOn.hold({ R: tip.add(up.scale(-0.17)).add(view.n.scale(0.035)), pose: "pinch", grip: held ? 0.9 : 0.6,
        L: view.point(-ay * 0.1, ax * 0.1, 0.02), poseL: "rest", gripL: 0.3, elbowL: view.elbowL, elbowR: view.elbowR });
    },
    /** The opening stays when the hands leave it, however far the cut had got. */
    settle() {
      if (!grid) return;
      const s = cut.at > 0 && patient.root.isEnabled() ? site() : null;
      if (s) { lie(s); patch.setEnabled(true); edges.setEnabled(true); }
      else { patch.setEnabled(false); edges.setEnabled(false); }
    },
    get done() { return cut.done; },
    /** For checks. */
    get state() { return { cut: cut.at, length: cut.length, done: cut.done, x: hx, y: hy, line: view ? line() : null }; },
    dispose() { for (const m of made) m.dispose(); for (const m of mats) m.dispose(); },
  };
}
