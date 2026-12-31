// walkUpProps.js: the walk-up's furniture, drawn as real models instead of colored boxes.
// ../world/walkUp.js draws every piece in walkUpPlan.js as a box, which is what the colliders and
// src/scripts/verifyApartment.mjs are written against. This module leaves all of that alone and
// only changes what the piece looks like: it hangs a model inside the box, scaled to fill it, and
// hides the box itself.
//
// The models are the CC0 Kenney Furniture Kit already in public/models/library/furniture (see its
// LICENSE.txt), the same kit ./furnish.js uses for an ordinary house, and for what the kit has
// nothing for, the CC0 pieces in public/models/clues built by tools/blender/clue_props.py.
//
// Two decisions worth stating, because they are not the obvious ones:
//
// 1. The model is scaled on each axis separately, not uniformly the way furnish.js does it. The
//    pieces furnish.js places have no collider at all, so a model a little smaller than its
//    nominal size costs nothing. These pieces ARE the colliders: the plan's footprint is what the
//    crew walk into, what a shove moves, and what freeStations() measures the floor against. A
//    model that did not fill its box would leave the player bumping into air, so the box wins and
//    the model is stretched to it.
//
// 2. A model is only used where it matches what the piece's own `look` line already says it is,
//    and then only if filling the box distorts it by less than a quarter. The Kenney kit is drawn
//    at about half scale and to its own proportions, so some pieces cannot be filled by anything
//    in it without the result reading as the wrong object. Those are modeled to the plan instead.
//    The distortion figure is the largest of the three axis scales' departure from their mean,
//    measured against the real .glb files; the numbers in the table are measurements, not targets.
//
// Where a run of identical units is what a real room has (a wall cabinet over a counter, two bins
// inside a street door), the model is tiled along the box's width, which is both what the thing
// looks like and what keeps the distortion down.
import { LoadAssetContainerAsync, TransformNode, Vector3, Color3 } from "@babylonjs/core";
import "@babylonjs/loaders/glTF";
import { MODELS, CLUE_PROPS, CABINETS, cabinetStockFile, clueShows } from "./walkUpPropModels.js";
import { publicUrl } from "../../publicUrl.js";
import { finishModel } from "../render/finishes.js";

/**
 * Hang a model inside each mapped piece of walk-up furniture. `walkUp` is ./walkUp.js's own api,
 * for its plan and its prop meshes. Nothing here moves a collider or changes a footprint: a piece
 * that fails to load keeps the box it already had, so a missing file costs a look, not a room.
 * Returns how many pieces were dressed.
 */
export async function dressWalkUp(scene, walkUp) {
  if (!walkUp?.plan || !walkUp.propMeshes) return 0;
  const cache = new Map();
  const load = async (f) => {
    const url = `/models/${f}.glb`;
    if (!cache.has(f)) cache.set(f, LoadAssetContainerAsync(publicUrl(url), scene).then((c) => finishModel(c, url)));
    return cache.get(f);
  };
  const byId = new Map(walkUp.plan.props.map((q) => [q.id, q]));
  let dressed = 0;
  for (const [id, [file, yawDeg, tiles, style = {}]] of Object.entries(MODELS)) {
    const q = byId.get(id), host = walkUp.propMeshes.get(id);
    if (!q || !host) continue;
    let container;
    try { container = await load(file); } catch { continue; }
    const yaw = (yawDeg * Math.PI) / 180;
    const across = yawDeg % 180 !== 0;   // a quarter turn swaps which box side each model axis fills
    const tileW = q.w / tiles;
    for (let i = 0; i < tiles; i++) {
      const inst = container.instantiateModelsToScene((n) => `${n}_${id}${i}`, false);
      const m = inst.rootNodes[0];
      if (!m) continue;
      // Measured while the model still stands at the origin on its own, so these extents are in the
      // model's own frame, the glTF root's handedness flip included.
      m.computeWorldMatrix(true);
      const b = m.getHierarchyBoundingVectors(true);
      const ext = b.max.subtract(b.min);
      if (!(ext.x > 1e-4 && ext.y > 1e-4 && ext.z > 1e-4)) { inst.dispose(); continue; }
      // fit carries the turn and where this unit of the run sits; scaler carries the stretch, in
      // the model's own axes, so turning the model does not turn the stretch with it.
      const fit = new TransformNode(`fit_${id}${i}`, scene);
      fit.parent = host;
      fit.rotation.y = yaw;
      fit.position.set(-q.w / 2 + tileW * (i + 0.5), -q.h / 2, 0);
      const scaler = new TransformNode(`scale_${id}${i}`, scene);
      scaler.parent = fit;
      const fitScale = [(across ? q.d : tileW) / ext.x, q.h / ext.y, (across ? tileW : q.d) / ext.z];
      const k = style.uniform ? Math.min(...fitScale) : null;
      scaler.scaling.set(k ?? fitScale[0], k ?? fitScale[1], k ?? fitScale[2]);
      m.parent = scaler;
      // Centered across, and standing on the box's floor rather than sunk through it.
      const mid = b.min.add(b.max).scale(0.5);
      m.position.subtractInPlace(new Vector3(mid.x, b.min.y, mid.z));
      // The model is what the player points at now, so it carries the piece's own label.
      const tint = style.tint ? Color3.FromHexString(style.tint) : null;
      const done = new Set();
      for (const mesh of m.getChildMeshes()) {
        mesh.isPickable = true;
        mesh.metadata = { ...mesh.metadata, prop: id, look: q.look ?? null };
        if (tint && mesh.material && !done.has(mesh.material)) {
          done.add(mesh.material);
          mesh.material = mesh.material.clone(`${mesh.material.name}_${id}`);
          if (mesh.material.albedoColor) mesh.material.albedoColor = tint;
          if (mesh.material.diffuseColor) mesh.material.diffuseColor = tint;
          mesh.material.roughness = 0.85;
          mesh.material.metallic = 0;
        }
      }
    }
    // The box stays: it is still the collider, and shoving still moves it and the model with it.
    host.isVisible = false;
    dressed++;
  }
  return dressed;
}

/**
 * The clue objects: the syringe on the tile, the bottle in the cabinet, the phone on the counter.
 * Placed from CLUE_PROPS at true size, parented to the piece they sit on so shoving a table takes
 * the spoon under it along, and switched on only once the crew have done whatever CLUE_PROPS says
 * has to happen first. None of them is pickable: looking at a flat and going through it are the
 * search layer's job, and these are the objects that layer is already describing.
 *
 * Returns { update(apartment) }, cheap enough to call every frame: it only writes when a thing's
 * state has actually changed. There is no dispose, deliberately: every node here hangs under the
 * walk-up or under one of its pieces, so walkUp.js's own dispose already takes them.
 */
export async function createClueProps(scene, walkUp) {
  const nodes = [];   // { slot, when, node }
  if (!walkUp?.plan || !walkUp.propMeshes) return { update: () => {} };
  const cache = new Map();
  const load = async (f) => {
    const url = `/models/${f}.glb`;
    if (!cache.has(f)) cache.set(f, LoadAssetContainerAsync(publicUrl(url), scene).then((c) => finishModel(c, url)));
    return cache.get(f);
  };
  // A clue is keyed by its search slot; unless the row names another piece, it sits on the piece
  // carrying that slot.
  const byId = new Map(walkUp.plan.props.map((q) => [q.id, q]));
  const hostFor = (slot) => walkUp.plan.props.find((q) => q.search?.slot === slot) ?? null;
  for (const [slot, rows] of Object.entries(CLUE_PROPS)) {
    for (const row of rows) {
      let container;
      try { container = await load(row.file); } catch { continue; }
      const inst = container.instantiateModelsToScene((n) => `${n}_${slot}`, false);
      const m = inst.rootNodes[0];
      if (!m) continue;
      const holder = new TransformNode(`clue_${slot}_${row.file.split("/").pop()}`, scene);
      m.parent = holder;
      const yaw = ((row.yaw ?? 0) * Math.PI) / 180, tilt = ((row.tilt ?? 0) * Math.PI) / 180;
      const [ax, ay, az] = row.at ?? [0, 0, 0];
      if (row.room) {
        // On a floor rather than on a thing: a point in the flat, offset in the plan's own frame.
        const r = walkUp.plan.rooms[row.room];
        if (!r) { inst.dispose(); holder.dispose(); continue; }
        const w = walkUp.worldAt(r.x + ax, r.z + az, r.floor ?? walkUp.plan.unitFloor);
        holder.parent = walkUp.node;
        holder.position.set(w.x, w.y + ay, w.z);
        holder.rotation.set(tilt, walkUp.rotY + yaw, 0);
      } else {
        const host = row.host ? byId.get(row.host) : hostFor(slot);
        const mesh = host ? walkUp.propMeshes.get(host.id) : null;
        if (!mesh) { inst.dispose(); holder.dispose(); continue; }
        holder.parent = mesh;
        // y in the table is measured up from the box's floor; the box itself is centered.
        holder.position.set(ax, -host.h / 2 + ay, az);
        holder.rotation.set(tilt, yaw, 0);
      }
      for (const child of holder.getChildMeshes()) child.isPickable = false;
      holder.setEnabled(false);
      nodes.push({ slot, when: row.when ?? "sight", node: holder, on: false });
    }
  }
  const cabinets = await Promise.all(CABINETS.map((c) => fitCabinet(scene, walkUp, load, c)));
  /** Which places have been gone through, as the crew left them. */
  function update(apartment) {
    if (!apartment) return;
    for (const c of cabinets) c?.update(apartment);
    const searched = new Set(apartment.searched?.() ?? []);
    for (const n of nodes) {
      // Per slot AND per scenario: a prop belongs in this call only where this call's own clue row
      // says something is there. See clueShows for what was wrong before.
      const want = clueShows({ when: n.when, clue: apartment.clueAt?.(n.slot), searched: searched.has(n.slot) });
      if (want === n.on) continue;
      n.on = want;
      n.node.setEnabled(want);
    }
  }
  return { update };
}

/**
 * A cabinet's doors and what is on its shelves (CABINETS), hung on the piece dressWalkUp has
 * already drawn as an open case. The contents are one file, chosen by this call's own clue row and
 * loaded the first time the call is known. All of it is pickable as the cabinet, so pointing at a
 * door or a tin offers the same "Open it" the case does.
 */
async function fitCabinet(scene, walkUp, load, spec) {
  const q = walkUp.plan.props.find((p) => p.id === spec.id);
  const host = walkUp.propMeshes.get(spec.id);
  if (!q || !host) return null;
  const hang = async (file, parent) => {
    let container;
    try { container = await load(file); } catch { return null; }
    const m = container.instantiateModelsToScene((n) => `${n}_${spec.id}`, false).rootNodes[0];
    if (!m) return null;
    m.parent = parent;
    for (const mesh of m.getChildMeshes()) {
      mesh.isPickable = true;
      mesh.metadata = { ...mesh.metadata, prop: spec.id, look: q.look ?? null };
    }
    return m;
  };
  const rad = Math.PI / 180;
  const doors = [];
  for (const d of spec.doors) {
    const hinge = new TransformNode(`${spec.id}Hinge_${d.hinge}`, scene);
    hinge.parent = host;
    hinge.position.set(d.hinge * q.w / 2, -q.h / 2, -q.d / 2);
    const m = await hang(d.file, hinge);
    if (!m) { hinge.dispose(); continue; }
    m.position.set(-d.hinge * spec.doorW / 2, 0, -spec.doorT / 2);
    hinge.rotation.y = -d.hinge * d.ajar * rad;
    doors.push({ d, hinge });
  }
  let asked = false;
  function update(apartment) {
    if (!asked) {
      asked = true;
      const shelves = new TransformNode(`${spec.id}Stock`, scene);
      shelves.parent = host;
      shelves.position.y = -q.h / 2;
      hang(cabinetStockFile(apartment.clueAt?.(q.search?.slot), spec), shelves);
    }
    const open = !!apartment.isOpen?.(spec.id);
    const step = spec.degPerSec * rad * Math.min(0.1, scene.getEngine().getDeltaTime() / 1000);
    for (const { d, hinge } of doors) {
      const want = -d.hinge * (open ? d.open : d.ajar) * rad;
      const gap = want - hinge.rotation.y;
      if (gap) hinge.rotation.y += Math.sign(gap) * Math.min(Math.abs(gap), step);
    }
  }
  return { update };
}
