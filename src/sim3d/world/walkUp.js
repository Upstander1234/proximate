// walkUp.js: the Babylon side of the walk-up the first call happens in. Every dimension comes from
// walkUpPlan.js, which is plain numbers and is what src/scripts/verifyApartment.mjs measures, so the
// building a player walks through and the building the check proves are the same building.
//
// What this module draws, in the building's own local frame (x across the width, z across the depth,
// origin in the middle of the footprint, street door in the +x wall):
//   - the slab at every storey with the stairwell cut out of it,
//   - the two flights a storey and the half landing between them, as solid treads,
//   - the stringers either side of a flight and the guards round the opening,
//   - the partitions of the ground-floor hall and of the unit, with their doorways,
//   - the floor finishes, the furniture, and a door leaf on every doorway that has one.
//
// Treads are drawn but not collided: feet are lifted onto them by `groundAt`, the same way
// interiors.js already does it for the generic stair, because a stack of step colliders catches an
// on-foot camera's ellipsoid on every nosing.
import { inDoorway } from "./doorway.js";
import { leverHandles } from "./doorLeaves.js";
import { createDoorWedges } from "./doorWedge.js";
import { MeshBuilder, Mesh, TransformNode } from "@babylonjs/core";
import {
  RISE, RUN, RISERS_PER_FLIGHT, FLOOR_TO_FLOOR, CEILING, SLAB_T, SOFFIT_T, FLIGHT_RUN,
  RAIL_H, WALL_T, flightHeight, stairSurfaceAt, stairColliders, floorY,
} from "./walkUpPlan.js";
import { FLOOR_TOP } from "./interiors.js";

// Colours. Interior finishes of a tired rent-controlled walk-up, picked by eye, no anchor. [A]
const C = {
  slab: "#E3DDD2", wall: "#E8E2D7", stairTread: "#9C8266", stringer: "#C8C1B4", rail: "#5F5B55",
  tile: "#C9CFD2", wood: "#9C7652", vinyl: "#C4C0B6", concrete: "#9A9A96",
  leaf: "#6E4B32", soft: "#7C7468", metal: "#8E9195", white: "#EFEDE6", dark: "#3A3A38",
};
// Which material a piece of furniture is drawn in. A prop may name its own.
const PROP_HEX = {
  couch: "#6D7A6B", armchair: "#6D7A6B", coffeeTable: "#7A5B3E", mattress: "#D6D2C6", dresser: "#7A5B3E", shelf: "#7A5B3E",
  fridge: "#D8D6D0", stove: "#8E9195", counter: "#B9B2A4", cabinet: "#C7BEAE", tub: "#EFEDE6",
  toilet: "#EFEDE6", vanity: "#C7BEAE", mirrorCab: "#CFD6D9", tvStand: "#4A4A48", backpack: "#4C5A6B",
  crate: "#A98B5F", dryingRack: "#9FA3A6", diningTable: "#7A5B3E", diningChair: "#7A5B3E",
  laundry: "#B8AEA0", closetShelf: "#C7BEAE", bathMat: "#8FA3A8", kitchenBin: "#6E7276",
  landingBoxes: "#A98B5F", mailboxes: "#8E9195", strollerHall: "#4C5A6B", binsHall: "#6E7276",
  floorLamp: "#CDC6B6",
};
const CHAIR_FOOTPRINT_R = 0.33;   // [A] a folded stair chair stood on its wheels, 0.52 by 0.66 m

/**
 * Build the walk-up. `ctx` supplies what this module must not reach for itself: the scene, how a
 * local point maps to the world, the shared material cache, and how to register a static collider.
 *   ctx = { scene, toW(lx,lz) -> {x,y}, rotY, material(key, hex), collide(name, cx,cy,cz, w,h,d, rotY), parent }
 * Returns the node to dispose, the door leaves, a walking-surface function and the prop meshes.
 */
export function buildWalkUp(ctx, plan) {
  const { scene, toW, rotY, material, collide, parent } = ctx;
  const node = new TransformNode("walkUp", scene);
  if (parent) node.parent = parent;
  const parts = new Map();          // material key -> meshes, merged at the end
  const keep = [];                  // meshes that must stay their own object (props, leaves)
  const cols = [];

  const emit = (m, key, hexColor) => {
    m.material = material(key, hexColor);
    if (!parts.has(key)) parts.set(key, []);
    parts.get(key).push(m);
  };
  /** A box in the local frame, y from y0 to y1. */
  const box = (name, x0, x1, z0, z1, y0, y1, key, hexColor, collides = false, holds = false) => {
    const w = x1 - x0, d = z1 - z0, h = y1 - y0;
    if (w <= 0.001 || d <= 0.001 || h <= 0.001) return null;
    const m = MeshBuilder.CreateBox(name, { width: w, height: h, depth: d }, scene);
    const c = toW((x0 + x1) / 2, (z0 + z1) / 2);
    m.position.set(c.x, (y0 + y1) / 2, c.y); m.rotation.y = rotY;
    emit(m, key, hexColor);
    if (collides) { const col = collide(name, c.x, (y0 + y1) / 2, c.y, w, h, d, rotY); if (col) cols.push(col); }
    // `holds`: walked on by its own surface, so not a wall to the walker, but what is dropped lands on it.
    else if (holds) { const col = ctx.solid?.(name, c.x, (y0 + y1) / 2, c.y, w, h, d, rotY); if (col) cols.push(col); }
    return m;
  };

  // ---- slabs, with the stairwell cut out of every one but the lowest ----------------------------
  // Four rectangles round the hole, so the opening is a real hole and not a transparent patch.
  const slabRing = (hole) => {
    const { X, Z } = plan;
    if (!hole) return [{ x0: -X, x1: X, z0: -Z, z1: Z }];
    return [
      { x0: -X, x1: X, z0: -Z, z1: hole.z0 },
      { x0: -X, x1: X, z0: hole.z1, z1: Z },
      { x0: -X, x1: hole.x0, z0: hole.z0, z1: hole.z1 },
      { x0: hole.x1, x1: X, z0: hole.z0, z1: hole.z1 },
    ];
  };
  for (let k = 1; k < plan.storeys; k++) {
    const top = k * FLOOR_TO_FLOOR;
    for (const r of slabRing(plan.hole)) box("slab", r.x0, r.x1, r.z0, r.z1, top - SLAB_T, top, "slab", C.slab, true);
  }
  // The roof slab closes the shaft off at the top.
  {
    const top = (plan.storeys - 1) * FLOOR_TO_FLOOR + CEILING;
    for (const r of slabRing(null)) box("roofslab", r.x0, r.x1, r.z0, r.z1, top, top + SLAB_T, "slab", C.slab, false);
  }

  // ---- the flights and the half landings ---------------------------------------------------------
  for (const f of plan.flights) {
    for (let i = 0; i < f.steps; i++) {
      const u0 = i * RUN, u1 = u0 + RUN;
      const a = f.xFoot + f.dir * u0, b = f.xFoot + f.dir * u1;
      const top = f.base + flightHeight(u0 + RUN * 0.5);
      box("tread", Math.min(a, b), Math.max(a, b), f.z0, f.z1, f.base, top, "stair_tread", C.stairTread, false);
      // Only the step itself holds things up: under the flight stays open.
      const at = toW((a + b) / 2, (f.z0 + f.z1) / 2);
      const col = ctx.solid?.("treadTop", at.x, top - RISE / 2, at.y, Math.abs(b - a), RISE, f.z1 - f.z0, rotY);
      if (col) cols.push(col);
    }
    // The soffit under the flight, which is what gives the flight below its headroom. Its own
    // extent is the stringer's, so it is taken from the same knee-height line.
    const uKnee = Math.max(0, (0.55 / RISE - 0.5) * RUN);
    const xa = f.xFoot + f.dir * uKnee, xb = f.xFoot + f.dir * FLIGHT_RUN;
    const [lo, hi] = [Math.min(xa, xb), Math.max(xa, xb)];
    box("soffit", lo, hi, f.z0, f.z1, f.base - 0.02, f.base + 0.02, "stair_stringer", C.stringer, false);
  }
  for (let f = 0; f < plan.storeys - 1; f++) {
    const y = f * FLOOR_TO_FLOOR + RISE * RISERS_PER_FLIGHT;
    const h = plan.half;
    box("halfLanding", h.x0, h.x1, h.z0, h.z1, y - 0.12, y, "stair_tread", C.stairTread, false, true);
  }
  // The solid pieces of the stair, stringers and half-landing faces, drawn from the one list
  // walkUpPlan.js exports and verifyApartment.mjs walks a body against, so the stair a player is
  // stopped by is the stair the check proves.
  for (const c of stairColliders(plan)) {
    box(c.kind, c.x0, c.x1, c.z0, c.z1, c.y0, c.y1, "stair_stringer", C.stringer, true);
  }
  // Guards: along the open side of each flight and round the shaft at every landing. IRC R312.1.2
  // wants 914 mm; RAIL_H is 960 mm, which is what these buildings are usually built to.
  for (const r of plan.rails ?? []) {
    const y = floorY(r.floor ?? 0), t = 0.05;
    const [x0, x1, z0, z1] = r.axis === "x"
      ? [Math.min(r.a, r.b), Math.max(r.a, r.b), r.fixed - t, r.fixed + t]
      : [r.fixed - t, r.fixed + t, Math.min(r.a, r.b), Math.max(r.a, r.b)];
    // A balustrade: a handrail at the top and an infill under it, collided as one piece.
    box("rail", x0, x1, z0, z1, y + RAIL_H - 0.07, y + RAIL_H, "stair_rail", C.rail, false);
    box("railinfill", x0 + 0.015, x1 - 0.015, z0 + 0.015, z1 - 0.015, y + 0.05, y + RAIL_H - 0.07, "stair_rail", C.rail, false);
    const c = toW((x0 + x1) / 2, (z0 + z1) / 2);
    const col = collide("railcol", c.x, y + RAIL_H / 2, c.y, x1 - x0, RAIL_H, z1 - z0, rotY);
    if (col) cols.push(col);
  }

  // ---- partitions -------------------------------------------------------------------------------
  // A wall is its solid runs plus a lintel over each doorway. The gaps come from the plan, which
  // only ever leaves one for a door that is not locked: a locked flat reads as a solid wall.
  const spans = (a, b, gaps) => {
    const out = [];
    let at = a;
    for (const [g0, g1] of [...(gaps ?? [])].sort((p, q) => p[0] - q[0])) {
      if (g0 > at) out.push([at, g0]);
      at = Math.max(at, g1);
    }
    if (at < b) out.push([at, b]);
    return out;
  };
  for (const [floorKey, list] of Object.entries(plan.walls)) {
    const floor = Number(floorKey), y0 = floorY(floor), t = WALL_T / 2;
    for (const w of list) {
      const rect = (s0, s1) => w.axis === "x"
        ? [s0, s1, w.fixed - t, w.fixed + t]
        : [w.fixed - t, w.fixed + t, s0, s1];
      for (const [s0, s1] of spans(w.a, w.b, w.gaps)) {
        const [x0, x1, z0, z1] = rect(s0, s1);
        box("part", x0, x1, z0, z1, y0, y0 + CEILING, "interiorWall", C.wall, true);
      }
      for (const [g0, g1] of w.gaps ?? []) {
        const [x0, x1, z0, z1] = rect(g0, g1);
        box("lintel", x0, x1, z0, z1, y0 + 2.08, y0 + CEILING, "interiorWall", C.wall, false);
      }
    }
  }

  // ---- floor finishes ---------------------------------------------------------------------------
  const FLOOR_HEX = { tile: C.tile, wood: C.wood, vinyl: C.vinyl, concrete: C.concrete };
  for (const [floorKey, list] of Object.entries(plan.floors)) {
    const y = floorY(Number(floorKey));
    list.forEach((f, i) => {
      // Full rects, not inset: the hall, landing and half-landing patches meet edge to edge on
      // the ground floor, and an inset left seams of bare ground between them.
      box("finish", f.x0, f.x1, f.z0, f.z1, y, y + FLOOR_TOP + 0.0015 * i,
        `floor_${f.mat}`, FLOOR_HEX[f.mat] ?? C.wall, false);
    });
  }

  // ---- furniture --------------------------------------------------------------------------------
  // Every piece is its own mesh so it can be looked at, searched, and shoved. A piece that is only
  // visible (a wall cabinet, a bath mat) carries no collider; everything else does, and the collider
  // travels with the mesh when the crew moves it.
  const propMeshes = new Map();
  for (const q of plan.props) {
    const y0 = floorY(q.floor ?? plan.unitFloor) + (q.lift ?? 0);
    const m = MeshBuilder.CreateBox(`prop_${q.id}`, { width: q.w, height: q.h, depth: q.d }, scene);
    const c = toW(q.x, q.z);
    m.position.set(c.x, y0 + q.h / 2, c.y); m.rotation.y = rotY;
    m.material = material(`prop_${q.id}`, q.hex ?? PROP_HEX[q.id] ?? C.soft);
    m.parent = node;
    m.isPickable = true;
    m.checkCollisions = !q.pass;
    m.metadata = { ...m.metadata, prop: q.id, look: q.look ?? null };
    propMeshes.set(q.id, m);
    keep.push(m);
    if (!q.pass) { const col = collide(`prop_${q.id}`, c.x, y0 + q.h / 2, c.y, q.w, q.h, q.d, rotY); if (col) { col.prop = q.id; cols.push(col); } }
  }

  // ---- door leaves ---------------------------------------------------------------------------------
  // The leaf pivots on its hinge, so a door standing open really does take up the floor its swing
  // covers. `leafProps` in the plan is the same rectangle, which is how the check measures it.
  const leaves = new Map();
  const wedges = createDoorWedges();
  for (const d of plan.doors) {
    // The street door is one of the shell's doorways, and buildWorld hangs those itself.
    if (d.kind === "street") continue;
    const y = floorY(d.floor);
    const alongZ = d.axis === "z";                     // the opening runs along z, the leaf swings in x
    const hingeAt = d.at + d.hinge * d.w / 2;
    const h = toW(alongZ ? d.fixed : hingeAt, alongZ ? hingeAt : d.fixed);
    const mid = toW(alongZ ? d.fixed : d.at, alongZ ? d.at : d.fixed);
    const pivot = new TransformNode(`leaf_${d.id}`, scene);
    pivot.parent = node; pivot.position.set(h.x, y, h.y);
    const m = MeshBuilder.CreateBox(`leaf_${d.id}_m`, { width: alongZ ? 0.05 : d.w - 0.02, height: 2.04, depth: alongZ ? d.w - 0.02 : 0.05 }, scene);
    m.parent = pivot;
    // Shut, the leaf lies in its own doorway; the pivot's spin takes it out into the room.
    m.position.set(alongZ ? 0 : -d.hinge * d.w / 2, 1.02, alongZ ? -d.hinge * d.w / 2 : 0);
    m.material = material("leaf", C.leaf);
    m.isPickable = true;
    m.metadata = { ...m.metadata, door: d.id, locked: !!d.locked };
    keep.push(m);
    // A small wood wedge under the open leaf, hidden until the crew drives it in.
    const wedgeMesh = MeshBuilder.CreateBox(`door_wedge_${d.id}`, { width: alongZ ? 0.09 : 0.22, height: 0.035, depth: alongZ ? 0.22 : 0.09 }, scene);
    wedgeMesh.position.set(mid.x, y + 0.02, mid.y); wedgeMesh.rotation.y = rotY;
    wedgeMesh.material = material("door_wedge", "#A97B48"); wedgeMesh.parent = node; wedgeMesh.isPickable = false; wedgeMesh.setEnabled(false);
    keep.push(wedgeMesh);
    keep.push(leverHandles(scene, `leaf_${d.id}`, { pivot, alongZ, dir: -d.hinge, w: d.w, thick: 0.05, material: material("door_hardware", "#B8B5AC") }));
    const blockW = alongZ ? 0.08 : d.w, blockD = alongZ ? d.w : 0.08;
    const leaf = {
      id: d.id, def: d, pivot, mesh: m, wedgeMesh, angle: 0,
      // Which way the pivot turns to swing the leaf out of its doorway.
      turn: d.swing * d.hinge * (alongZ ? 1 : -1) * (Math.PI / 2),
      col: null,
      box: { x: mid.x, y: y + 1.02, z: mid.y, w: blockW, d: blockD, rotY },
      block: () => collide(`dcol_${d.id}`, mid.x, y + 1.02, mid.y, blockW, 2.04, blockD, rotY),
    };
    pivot.rotation.y = rotY;
    leaf.col = leaf.block();
    if (leaf.col) cols.push(leaf.col);
    leaves.set(d.id, leaf);
  }

  // Everything that is not a prop or a leaf is merged per material: a walk-up is a few hundred boxes.
  for (const [key, list] of parts) {
    const merged = list.length > 1 ? Mesh.MergeMeshes(list, true, true, undefined, false, false) : list[0];
    if (!merged) continue;
    merged.name = `walkUp_${key}`;
    merged.material = material(key);
    merged.parent = node;
    merged.isPickable = false;
  }

  // ---- what the rest of the game asks this building -------------------------------------------------
  /** The floor or tread under a point, or null where the building has none there. */
  function groundAt(lx, lz, feet) {
    const stair = stairSurfaceAt(plan, lx, lz, feet);
    let best = stair;
    for (let k = 0; k < plan.storeys; k++) {
      const y = floorY(k);
      if (y > feet + 0.55) continue;
      if (!(plan.floors[k] ?? []).some((f) => lx >= f.x0 && lx <= f.x1 && lz >= f.z0 && lz <= f.z1)) continue;
      if (best === null || y > best) best = y;
    }
    return best;
  }

  /** Open or shut a leaf. The collider in the doorway goes with it. `at`: the player on foot; false, and
   * nothing moves, if they are standing where it would shut. */
  function setDoor(id, open, at = null) {
    const leaf = leaves.get(id);
    if (!leaf || leaf.def.locked) return false;
    if (!open && !wedges.canClose(id)) return false;
    if (!open && inDoorway(leaf.box, at)) return false;
    leaf.want = open ? 1 : 0;
    if (open && leaf.col) { leaf.col.agg?.dispose(); leaf.col.mesh?.dispose(); leaf.col = null; }
    if (!open && !leaf.col) leaf.col = leaf.block();
    return true;
  }
  const openIds = () => new Set([...leaves.values()].filter((l) => wedges.has(l.id) || (l.want ?? 0) > 0.5).map((l) => l.id));
  const openFrac = (id) => leaves.get(id)?.angle ?? 0;

  /** Drive the wedge under an unlocked leaf and leave the door standing open. */
  function wedgeDoor(id) {
    const leaf = leaves.get(id);
    if (!leaf || leaf.def.locked || !wedges.wedge(id)) return false;
    leaf.wedgeMesh?.setEnabled(true);
    return setDoor(id, true);
  }
  /** Pull the wedge free. The door stays open until someone shuts it. */
  function freeWedge(id) {
    if (!wedges.has(id)) return false;
    wedges.free(id);
    leaves.get(id)?.wedgeMesh?.setEnabled(false);
    return true;
  }

  /** Move a piece of furniture to where the search layer now says it is. */
  function syncProp(q) {
    const m = propMeshes.get(q.id);
    if (!m) return;
    const c = toW(q.x, q.z);
    m.position.x = c.x; m.position.z = c.y;
    // Its collider travels with it, both for the walker and for whatever was resting on it.
    const col = cols.find((k) => k.prop === q.id);
    if (col?.mesh && (col.mesh.position.x !== c.x || col.mesh.position.z !== c.y)) {
      col.mesh.position.x = c.x; col.mesh.position.z = c.y;
      ctx.moved?.(col);
    }
  }

  /** Half a second a swing, the same rate the street doors already use. */
  function update(dt, props) {
    for (const l of leaves.values()) {
      const want = wedges.has(l.id) ? 1 : (l.want ?? 0);
      if (l.angle !== want) {
        l.angle += Math.max(-dt * 2, Math.min(dt * 2, want - l.angle));
        l.pivot.rotation.y = rotY + l.turn * l.angle;
      }
    }
    if (props) for (const q of props) syncProp(q);
  }

  function dispose() {
    for (const c of cols) { c.agg?.dispose(); c.mesh?.dispose(); }
    node.dispose(false, false);
  }

  return {
    node, plan, groundAt, setDoor, openIds, openFrac, update, dispose, propMeshes,
    wedge: wedgeDoor, freeWedge, isWedged: (id) => wedges.has(id),
    /** The building's own turn in the world, which anything hung off its plan has to share. */
    rotY,
    doors: () => [...leaves.values()].map((l) => ({ id: l.id, locked: !!l.def.locked, open: (l.want ?? 0) > 0.5 || wedges.has(l.id), wedged: wedges.has(l.id) })),
    /** What a mesh in this building is, for the interaction ring and the look layer. */
    labelOf(mesh) {
      const md = mesh?.metadata;
      if (md?.prop) return { kind: "prop", id: md.prop, look: md.look };
      if (md?.door) return { kind: "door", id: md.door, locked: md.locked };
      return null;
    },
    /** Where a chair can be stood down, for the stair-chair handover. */
    chairFootprintR: CHAIR_FOOTPRINT_R,
    /** A point in the building's local frame as a world position at the storey's floor. */
    worldAt(lx, lz, floor = plan.unitFloor) { const c = toW(lx, lz); return { x: c.x, y: floorY(floor), z: c.y }; },
  };
}

export { SOFFIT_T };
