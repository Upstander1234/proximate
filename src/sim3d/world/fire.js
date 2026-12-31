// fire.js: how a building fire looks. The fire itself is the shared incident state
// (../../incident/domains/fires.js); this reads it and draws flames at the windows of the floors
// alight, the smoke column the wind carries, windows that glow and then stay black, and the smoke
// you walk into inside. It changes nothing but the picture, and no patient.
//
// Cost: two particle systems for every fire together, two small meshes per burned floor, and fog
// for the inside smoke (no extra lights: one more light would recompile every material).
import { ParticleSystem, DynamicTexture, Color3, Color4, Vector3, Mesh, VertexData, StandardMaterial } from "@babylonjs/core";
import { FLOOR_H } from "./interiors.js";
import { SIDES, sideOf, outward, wallWindows, WIN_W, SILL, HEAD, OUT } from "./facades.js";
import { FIRE_LOAD, fireAt, smokeAt, stepFires, pickFireSite } from "../../incident/domains/fires.js";
import { ambientConditions } from "./ambientConditions.js";
import { hazardWind, fireWeather } from "../../weather/hazards.js";

// [G] Breeze that carries the smoke, m/s toward +x (east) and +z (north): a light onshore wind.
export const WIND = { x: 2.2, z: 0.8 };
const GLASS_H = HEAD - SILL;
const FLAMES_PER_WINDOW = 26, SMOKE_PER_WINDOW = 7; // [G] particles a second at a fully involved floor
const SMOLDER_S = 600; // [G] as long as the smoke inside takes to clear (fires.js)

/** A building's frame: its record, and local (x, z) to world. */
function frame(world, id) {
  const rec = world.detail.record(id);
  if (!rec) return null;
  const cos = Math.cos(rec.rotY), sin = Math.sin(rec.rotY);
  return { rec, toW: (lx, lz) => ({ x: rec.pos.x + lx * cos + lz * sin, z: rec.pos.y - lx * sin + lz * cos }),
    dirW: (lx, lz) => ({ x: lx * cos + lz * sin, z: -lx * sin + lz * cos }),
    toL: (x, z) => { const dx = x - rec.pos.x, dz = z - rec.pos.y; return { x: dx * cos - dz * sin, z: dx * sin + dz * cos }; } };
}

/** The windows of one floor, as the shell cuts them: { x, z, nx, nz, tx, tz } in world axes. */
function windowsOf(f) {
  const { X, Z, shellDoors, walls } = f.rec.layout;
  const out = [];
  for (const side of SIDES) {
    const s = sideOf(side, X, Z), [ox, oz] = outward(side);
    const n = f.dirW(ox, oz), t = f.dirW(oz, -ox);
    for (const w of wallWindows(s.half, shellDoors?.[side] ?? [], walls ?? [], s.axis, s.fixed)) {
      const c = f.toW(s.axis === "x" ? w.mid : s.fixed, s.axis === "x" ? s.fixed : w.mid);
      out.push({ x: c.x, z: c.z, nx: n.x, nz: n.z, tx: t.x, tz: t.z });
    }
  }
  return out;
}

/** What the fire domain needs to know about a building, from the world's own plan of it. */
export function fireInputs(world, id) {
  const f = frame(world, id);
  if (!f) return null;
  const { X, Z } = f.rec.layout, windows = windowsOf(f).length;
  return { at: id, floors: f.rec.floors, areaM2: 4 * X * Z, ventM: Math.max(1, windows) * WIN_W * GLASS_H * Math.sqrt(GLASS_H),
    loadMJm2: FIRE_LOAD[f.rec.bld?.kind] ?? FIRE_LOAD[f.rec.type] ?? FIRE_LOAD.other };
}

/** A soft, ragged round puff, drawn once: flames and smoke are both many of these. */
function puffTexture(scene) {
  const tex = new DynamicTexture("fire_puff", { width: 64, height: 64 }, scene, true);
  const g = tex.getContext();
  let s = 7;
  const rnd = () => (s = (s * 16807) % 2147483647) / 2147483647;
  for (let i = 0; i < 14; i++) {
    const x = 32 + (rnd() - 0.5) * 26, y = 32 + (rnd() - 0.5) * 26, r = 9 + rnd() * 11;
    const grad = g.createRadialGradient(x, y, 0, x, y, r);
    grad.addColorStop(0, "rgba(255,255,255,0.55)"); grad.addColorStop(1, "rgba(255,255,255,0)");
    g.fillStyle = grad; g.fillRect(x - r, y - r, 2 * r, 2 * r);
  }
  tex.hasAlpha = true;
  tex.update();
  return tex;
}

/** Flat panels over the windows of one floor, a little out from the wall. */
function panels(scene, name, windows, floor, out, material) {
  const positions = [], indices = [];
  windows.forEach((w, i) => {
    const hx = (w.tx * WIN_W) / 2, hz = (w.tz * WIN_W) / 2, x = w.x + w.nx * out, z = w.z + w.nz * out;
    const y0 = floor * FLOOR_H + SILL, y1 = floor * FLOOR_H + HEAD;
    positions.push(x - hx, y0, z - hz, x + hx, y0, z + hz, x + hx, y1, z + hz, x - hx, y1, z - hz);
    const b = i * 4;
    indices.push(b, b + 1, b + 2, b, b + 2, b + 3);
  });
  const mesh = new Mesh(name, scene), data = new VertexData();
  data.positions = positions; data.indices = indices;
  data.applyToMesh(mesh);
  mesh.material = material; mesh.isPickable = false; mesh.alwaysSelectAsActiveMesh = false;
  return mesh;
}

/**
 * createFireView(scene, world, incident, { lite, range }) -> { start, update, freeze, dispose }.
 * lite: fewer particles (phones and tablets). range(): how far fires are drawn, m.
 */
export function createFireView(scene, world, incident, { lite = false, range = () => 300, wind = null } = {}) {
  // Without an explicit wind, the smoke leans with the live weather (ambientConditions.js).
  const liveWind = () => wind ?? hazardWind(ambientConditions());
  let made = null; // built on the first fire, so a call without one costs nothing
  const views = new Map(); // fire id -> { f, windows, rooms, floors: Map, outAt }
  let flamePoints = [], smokePoints = [], scanAt = -Infinity, inside = null, steaming = false;

  const pickFrom = (list) => list[Math.floor(Math.random() * list.length)];

  function build() {
    const puff = puffTexture(scene);
    const system = (name, capacity) => {
      const p = new ParticleSystem(name, capacity, scene);
      p.particleTexture = puff; p.emitter = Vector3.Zero(); p.emitRate = 0;
      p.minAngularSpeed = -1; p.maxAngularSpeed = 1; p.minInitialRotation = 0; p.maxInitialRotation = 6.28;
      p.updateSpeed = 1 / 60;
      return p;
    };

    const w = liveWind();
    const flames = system("fire_flames", lite ? 350 : 1100);
    flames.blendMode = ParticleSystem.BLENDMODE_ADD;
    flames.minLifeTime = 0.35; flames.maxLifeTime = 0.9;
    flames.minEmitPower = 0.8; flames.maxEmitPower = 1.6;
    flames.gravity = new Vector3(w.x * 0.4, 3, w.z * 0.4);
    flames.addSizeGradient(0, 0.55, 0.9); flames.addSizeGradient(0.5, 0.8, 1.3); flames.addSizeGradient(1, 0.15, 0.35);
    flames.addColorGradient(0, new Color4(1, 0.85, 0.45, 0.75));
    flames.addColorGradient(0.45, new Color4(1, 0.42, 0.06, 0.6));
    flames.addColorGradient(1, new Color4(0.35, 0.05, 0.01, 0));
    let at = null; // the point the particle being made belongs to: position is asked first
    flames.startPositionFunction = (_m, pos) => {
      at = pickFrom(flamePoints);
      if (!at) { pos.set(0, -100, 0); return; }
      const across = (Math.random() - 0.5) * at.w, out = at.out + Math.random() * 0.15;
      pos.set(at.x + at.tx * across + at.nx * out, at.y + Math.random() * at.h, at.z + at.tz * across + at.nz * out);
    };
    flames.startDirectionFunction = (_m, dir) => {
      const push = at?.kind === "window" ? 0.6 : 0;
      dir.set((at?.nx ?? 0) * push + (Math.random() - 0.5) * 0.4, 0.8 + Math.random() * 0.7, (at?.nz ?? 0) * push + (Math.random() - 0.5) * 0.4);
    };

    const smoke = system("fire_smoke", lite ? 220 : 650);
    smoke.blendMode = ParticleSystem.BLENDMODE_STANDARD;
    smoke.minLifeTime = 9; smoke.maxLifeTime = 15;
    smoke.minEmitPower = 0.9; smoke.maxEmitPower = 1.6;
    // Buoyancy, and a drift that leans the column further the higher it gets.
    smoke.gravity = new Vector3(w.x * 0.18, 0.12, w.z * 0.18);
    smoke.addSizeGradient(0, 1, 1.8); smoke.addSizeGradient(0.4, 4, 6); smoke.addSizeGradient(1, 9, 14);
    smoke.minAngularSpeed = -0.25; smoke.maxAngularSpeed = 0.25;
    tone(smoke, false);
    let from = null;
    smoke.startPositionFunction = (_m, pos) => {
      from = pickFrom(smokePoints);
      if (!from) { pos.set(0, -100, 0); return; }
      const across = (Math.random() - 0.5) * from.w;
      pos.set(from.x + from.tx * across + from.nx * from.out, from.y + Math.random() * 0.4, from.z + from.tz * across + from.nz * from.out);
    };
    smoke.startDirectionFunction = (_m, dir) => {
      const wv = liveWind();
      dir.set((from?.nx ?? 0) * 0.7 + wv.x * 0.2, 1.4 + Math.random() * 0.8, (from?.nz ?? 0) * 0.7 + wv.z * 0.2);
    };
    flames.start(); smoke.start();

    const flat = (name, color) => {
      const m = new StandardMaterial(name, scene);
      m.disableLighting = true; m.emissiveColor = color; m.backFaceCulling = false;
      return m;
    };
    made = { puff, flames, smoke, glow: flat("fire_glow", new Color3(1, 0.45, 0.08)), char: flat("fire_char", new Color3(0.025, 0.02, 0.018)) };
  }

  /** Dark smoke from a burning building; white once water is turning to steam. */
  function tone(smoke, steam) {
    for (const g of [0, 0.15, 0.7, 1]) smoke.removeColorGradient(g);
    const a = steam ? 0.72 : 0.17, b = steam ? 0.82 : 0.36;
    smoke.addColorGradient(0, new Color4(a, a, a, 0));
    smoke.addColorGradient(0.15, new Color4(a, a, a, 0.42));
    smoke.addColorGradient(0.7, new Color4(b, b, b, 0.22));
    smoke.addColorGradient(1, new Color4(b, b, b, 0));
  }

  function viewOf(fire) {
    let v = views.get(fire.id);
    if (v) return v;
    const f = frame(world, fire.at);
    if (!f) return null;
    const rooms = Object.values(f.rec.layout.rooms ?? {}).map((p) => f.toW(p.x, p.z));
    views.set(fire.id, (v = { f, windows: windowsOf(f), rooms, floors: new Map(), outAt: null }));
    return v;
  }

  /** What burns where, right now: the points particles come from, and the panels on the windows. */
  function scan(t, eye) {
    flamePoints = []; smokePoints = [];
    let flameRate = 0, smokeRate = 0, wet = false;
    for (const fire of Object.values(incident.read("fire").byId)) {
      const v = viewOf(fire);
      if (!v) continue;
      const near = !eye || Math.hypot(v.f.rec.pos.x - eye.x, v.f.rec.pos.y - eye.z) < range();
      const now = fireAt(fire, t), alight = new Map(now.floors.map((x) => [x.floor, x.share]));
      wet ||= now.waterKw > 0;
      for (const floor of fire.reached) {
        let p = v.floors.get(floor);
        if (!p) v.floors.set(floor, (p = {
          glow: panels(scene, `fire_glow_${fire.id}_${floor}`, v.windows, floor, OUT + 0.035, made.glow),
          char: panels(scene, `fire_char_${fire.id}_${floor}`, v.windows, floor, OUT + 0.03, made.char),
        }));
        const burning = alight.has(floor);
        p.glow.setEnabled(near && burning);
        p.char.setEnabled(near && !burning && t > fire.t0 + 60);
      }
      if (now.floors.length) v.outAt = null;
      else v.outAt ??= t;
      if (!near) continue;
      const window = (w, floor) => ({ kind: "window", x: w.x, z: w.z, nx: w.nx, nz: w.nz, tx: w.tx, tz: w.tz, w: WIN_W * 0.9, out: OUT,
        y: floor * FLOOR_H + SILL + 0.3, h: GLASS_H - 0.4 });
      for (const { floor, share } of now.floors) {
        // A young fire shows at one window, then more, then all of them.
        const n = Math.max(1, Math.round(v.windows.length * Math.min(1, share * 1.6)));
        for (let i = 0; i < Math.min(n, v.windows.length); i++) {
          const w = v.windows[(i * 7) % v.windows.length];
          flamePoints.push(window(w, floor));
          smokePoints.push({ ...window(w, floor), y: floor * FLOOR_H + HEAD - 0.1 });
        }
        flameRate += n * FLAMES_PER_WINDOW; smokeRate += n * SMOKE_PER_WINDOW;
        for (const r of v.rooms) flamePoints.push({ kind: "room", x: r.x, z: r.z, nx: 0, nz: 0, tx: 1, tz: 0, w: 1.4, out: 0, y: floor * FLOOR_H + 0.1, h: 0.5 });
        // Through the roof, once the top floor is well alight.
        if (floor === fire.floors - 1 && share > 0.5) {
          const { X, Z } = v.f.rec.layout;
          for (let i = 0; i < 6; i++) {
            const p = v.f.toW(((i % 3) - 1) * X * 0.55, (i < 3 ? -1 : 1) * Z * 0.45);
            const roof = { kind: "roof", x: p.x, z: p.z, nx: 0, nz: 0, tx: 1, tz: 0, w: 1.8, out: 0, y: v.f.rec.h, h: 0.6 };
            flamePoints.push(roof); smokePoints.push(roof);
          }
          flameRate += 6 * FLAMES_PER_WINDOW; smokeRate += 6 * SMOKE_PER_WINDOW;
        }
      }
      // Smoldering: a thin trail from the windows for a while after the last flame.
      if (!now.floors.length && v.outAt !== null && t - v.outAt < SMOLDER_S) {
        for (const floor of fire.reached) for (const w of v.windows) smokePoints.push({ ...window(w, floor), y: floor * FLOOR_H + HEAD - 0.1 });
        smokeRate += 4;
      }
    }
    if (wet !== steaming) tone(made.smoke, (steaming = wet));
    const cap = (p, rate, life) => Math.min(rate, p.getCapacity() / life);
    made.flames.emitRate = flamePoints.length ? cap(made.flames, flameRate, 0.6) : 0;
    made.smoke.emitRate = smokePoints.length ? cap(made.smoke, smokeRate, 12) : 0;
  }

  /** Inside a building with smoke in it, the fog closes in to what that smoke lets one see. */
  function breathe(t, eye) {
    let k = 0;
    for (const fire of Object.values(incident.read("fire").byId)) {
      const v = views.get(fire.id);
      if (!v || !eye) continue;
      const { X, Z } = v.f.rec.layout, p = v.f.toL(eye.x, eye.z);
      if (Math.abs(p.x) > X || Math.abs(p.z) > Z || eye.y > v.f.rec.h) continue;
      k = Math.max(k, smokeAt(fire, Math.max(0, Math.floor(eye.y / FLOOR_H)), t));
    }
    const sky = scene.getMeshByName("sky");
    if (k <= 0.01) {
      if (!inside) return;
      scene.fogDensity = inside.density; scene.fogColor.copyFrom(inside.color); scene.clearColor.copyFrom(inside.clear);
      if (sky) sky.isVisible = true;
      inside = null;
      return;
    }
    inside ??= { density: scene.fogDensity, color: scene.fogColor.clone(), clear: scene.clearColor.clone() };
    // Exponential-squared fog is down to 5% at 1.73 / density, and smoke at 3 / K.
    scene.fogDensity = Math.max(inside.density, 0.58 * k);
    scene.fogColor.set(0.2, 0.18, 0.16); scene.clearColor.set(0.2, 0.18, 0.16, 1);
    if (sky) sky.isVisible = k < 0.3; // the sky ignores fog, and would shine through the smoke
  }

  return {
    /**
     * Start a fire. site: a building id, or anything else to pick one near `near` ({x, y}, map
     * frame), leaving `avoid` alone. t: the sim time it started, which may be in the past.
     * Returns the fire's id, or null when there is no building for it.
     */
    start(site, { near, avoid = [], t = 0 } = {}) {
      let building = world.detail.record(site)?.id;
      if (!building && near) building = pickFireSite(world.buildings.map((b) => world.detail.record(b.id)).filter(Boolean), near, { avoid })?.id;
      const inputs = building ? fireInputs(world, building) : null;
      if (!inputs) return null;
      const id = `fire@${building}`;
      incident.post("fire.started", { ...inputs, id, t0: t }, t);
      scanAt = -Infinity;
      return id;
    },
    /** Every frame. t: sim time; dt: sim seconds this frame (0 holds the flames still). */
    update(t, dt) {
      if (!Object.keys(incident.read("fire").byId).length) return;
      if (!made) build();
      const eye = scene.activeCamera?.globalPosition;
      made.flames.updateSpeed = made.smoke.updateSpeed = dt > 0 ? 1 / 60 : 0;
      const w = liveWind();
      made.flames.gravity.set(w.x * 0.4, 3, w.z * 0.4);
      made.smoke.gravity.set(w.x * 0.18, 0.12, w.z * 0.18);
      if (t - scanAt >= 0.5 || t < scanAt) {
        scanAt = t;
        stepFires(incident, t, fireWeather(ambientConditions()));
        scan(t, eye);
      }
      const flicker = 0.82 + 0.12 * Math.sin(t * 13) + 0.06 * Math.sin(t * 31);
      made.glow.emissiveColor.set(flicker, 0.42 * flicker, 0.07 * flicker);
      breathe(t, eye);
    },
    /** While the game is paused the flames and smoke hang where they are. */
    freeze() { if (made) made.flames.updateSpeed = made.smoke.updateSpeed = 0; },
    dispose() {
      if (!made) return;
      for (const v of views.values()) for (const p of v.floors.values()) { p.glow.dispose(); p.char.dispose(); }
      made.flames.dispose(false); made.smoke.dispose(false);
      made.puff.dispose(); made.glow.dispose(); made.char.dispose();
      made = null; views.clear();
    },
  };
}
