// closeup.js: what the hands-on close-ups for lines, drugs and fluids share. It owns the camera, the
// mouse and keys while the player is in one, the small strip naming the things laid out to hand,
// and the meshes. What the hands do to the patient is each session's own file.
//
// The mouse moves whatever is in the hand, the left button grips, number keys pick a thing up,
// Escape or the right button puts it all down. Nothing says what to do with any of it.
import { Vector3, FreeCamera, MeshBuilder, PBRMaterial, Color3, DynamicTexture } from "@babylonjs/core";
import { ensureLook, FONT, INK } from "../ui/look.js";

export const V = (x, y, z) => new Vector3(x, y, z);
export const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));

/**
 * `onDown`, `onUp`, `onKey(code)`, `onKeyUp(code)`, `onMove(dx, dy, dt)` and `onEnd` are the
 * session's. `metersPerPixel` is how far the hand travels for the mouse.
 */
export function createCloseup({ scene, canvas, signal, name, onDown, onUp, onKey, onKeyUp, onMove, onEnd }) {
  const made = [], mats = [], keys = new Set();
  const cam = new FreeCamera(name, V(0, 1, 0), scene);
  // The work is a forearm away, so anything nearer than a few inches (a tub rim, a shelf) is cut away
  // instead of filling the view.
  cam.minZ = 0.11; cam.fov = 0.8;
  let live = false, before = null, locked = false, lastT = 0, strip = null, audio = null, noise = null;

  // ---- meshes ---------------------------------------------------------------
  // The same kind of material as the patient's body, so a drawn limb takes the room's light as they do.
  const mat = (hex, { alpha = 1, glow = 0 } = {}) => {
    const m = new PBRMaterial(name, scene);
    m.albedoColor = Color3.FromHexString(hex).toLinearSpace();
    m.roughness = 0.62; m.metallic = 0;
    m.emissiveColor = m.albedoColor.scale(glow);
    m.alpha = alpha; mats.push(m); return m;
  };
  /** A material in the patient's own skin color, for anything drawn over their body. */
  const skin = (patient) => {
    const m = mat(FALLBACK_SKIN);
    skinTone(patient).then((hex) => { m.albedoColor = Color3.FromHexString(hex).toLinearSpace(); });
    return m;
  };
  const part = (mesh, material, parent = null, x = 0, y = 0, z = 0) => {
    mesh.material = material; mesh.parent = parent; mesh.position.set(x, y, z); mesh.isPickable = false;
    made.push(mesh); return mesh;
  };
  const box = (w, h, d, material, parent, x, y, z) => part(MeshBuilder.CreateBox(name, { width: w, height: h, depth: d }, scene), material, parent, x, y, z);
  const cyl = (height, top, bottom, material, parent, x, y, z) => part(MeshBuilder.CreateCylinder(name, { height, diameterTop: top, diameterBottom: bottom, tessellation: 14 }, scene), material, parent, x, y, z);
  const ball = (d, material, parent, x, y, z) => part(MeshBuilder.CreateSphere(name, { diameter: d, segments: 10 }, scene), material, parent, x, y, z);
  const node = () => { const n = MeshBuilder.CreateBox(name, { size: 0.001 }, scene); n.isVisible = false; n.isPickable = false; made.push(n); return n; };
  /** Point a mesh's +y along `dir`, with its middle at `at`. */
  const aim = (mesh, at, dir) => {
    const y = dir.normalizeToNew();
    const ref = Math.abs(y.y) < 0.95 ? V(0, 1, 0) : V(1, 0, 0);
    const x = Vector3.Cross(ref, y).normalize(), z = Vector3.Cross(x, y).normalize();
    mesh.rotationQuaternion = null;
    mesh.rotation = Vector3.RotationFromAxis(x, y, z);
    mesh.position.copyFrom(at);
  };

  /**
   * A printed label: a material drawn by `draw(line)` on a white card, `line(text, y, px, weight,
   * color)` centering one line and shrinking it to fit. The bands are colored strips top and bottom.
   */
  const textures = [];
  const print = (w, h, band, draw) => {
    const tex = new DynamicTexture(`${name}_label`, { width: w, height: h }, scene, true);
    const g = tex.getContext();
    g.fillStyle = "#fbfaf5"; g.fillRect(0, 0, w, h);
    g.fillStyle = band; g.fillRect(0, 0, w, Math.round(h * 0.18)); g.fillRect(0, h - Math.round(h * 0.08), w, Math.round(h * 0.08));
    g.textAlign = "center"; g.textBaseline = "middle";
    draw((text, y, px, weight = "bold", color = "#15181a") => {
      let size = px;
      do { g.font = `${weight} ${size}px sans-serif`; size -= 2; } while (g.measureText(text).width > w - 20 && size > 10);
      g.fillStyle = color; g.fillText(text, w / 2, y);
    });
    tex.update();
    textures.push(tex);
    const m = mat("#ffffff");
    m.albedoTexture = tex; m.emissiveTexture = tex; m.emissiveColor.set(0.35, 0.35, 0.35);
    return m;
  };

  // ---- sound ----------------------------------------------------------------
  function context() {
    const Ctx = typeof window !== "undefined" && (window.AudioContext || window.webkitAudioContext);
    if (!Ctx) return null;
    audio ??= new Ctx();
    return audio;
  }
  /** A short burst of filtered noise: a wrapper, a band, fluid moving. */
  function hiss(seconds, gain, band) {
    try {
      const a = context(); if (!a) return;
      noise ??= (() => { const b = a.createBuffer(1, a.sampleRate, a.sampleRate); const d = b.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; return b; })();
      const src = a.createBufferSource(), f = a.createBiquadFilter(), g = a.createGain(), t = a.currentTime;
      src.buffer = noise; f.type = "bandpass"; f.frequency.value = band;
      g.gain.setValueAtTime(gain, t); g.gain.exponentialRampToValueAtTime(0.0001, t + seconds);
      src.connect(f).connect(g).connect(a.destination); src.start(t, Math.random() * 0.5, seconds);
    } catch { /* no audio device */ }
  }
  /** A pitched tick or motor note. */
  function tone(freq, seconds, gain, type = "sine") {
    try {
      const a = context(); if (!a) return;
      const o = a.createOscillator(), g = a.createGain(), t = a.currentTime;
      o.type = type; o.frequency.setValueAtTime(freq, t);
      g.gain.setValueAtTime(gain, t); g.gain.exponentialRampToValueAtTime(0.0001, t + seconds);
      o.connect(g).connect(a.destination); o.start(t); o.stop(t + seconds + 0.02);
    } catch { /* no audio device */ }
  }

  // ---- the strip of things to hand -----------------------------------------
  /** `items` is [{key: "1", label}], `held` the key picked up, `extra` a line about a held thing. */
  function showItems(items, held, extra = "") {
    if (typeof document === "undefined") return;
    if (!strip) {
      ensureLook();
      strip = document.createElement("div");
      strip.dataset.closeupTray = name;
      strip.style.cssText = `position:fixed;left:50%;transform:translateX(-50%);bottom:14px;z-index:11;display:flex;gap:6px;align-items:center;font:13px ${FONT.body};color:${INK.text};pointer-events:none;white-space:nowrap`;
      document.body.append(strip);
    }
    const chip = (text, on) => `<span style="background:#0e100ee6;border:1px solid ${on ? INK.text : "#3a403a"};border-radius:4px;padding:4px 9px">${text}</span>`;
    const html = items.map((i) => chip(`<span style="font:500 11px ${FONT.mono};color:${INK.dim};margin-right:5px">${i.key}</span>${i.label}`, i.key === held)).join("")
      + (extra ? chip(extra, false) : "");
    if (strip.innerHTML !== html) strip.innerHTML = html;
  }
  const hideItems = () => { strip?.remove(); strip = null; };

  // ---- the player's hands ----------------------------------------------------
  // Captured first, so walking, the ring and the pause menu do not also act on these.
  const listen = (type, fn) => addEventListener(type, (e) => { if (!live) return; e.stopImmediatePropagation(); e.preventDefault(); fn(e); }, { capture: true, signal });
  listen("mousemove", (e) => {
    const dt = Math.max(1 / 240, (e.timeStamp - (lastT || e.timeStamp - 16)) / 1000);
    lastT = e.timeStamp;
    onMove?.(e.movementX ?? 0, e.movementY ?? 0, dt);
  });
  listen("mousedown", (e) => { if (e.button === 0) onDown?.(); else close(); });
  listen("mouseup", (e) => { if (e.button === 0) onUp?.(); });
  listen("contextmenu", () => {});
  listen("click", () => { if (document.pointerLockElement !== canvas) canvas.requestPointerLock?.()?.catch?.(() => {}); });
  listen("keydown", (e) => {
    if (e.code === "Escape") { close(); return; }
    keys.add(e.code);
    if (!e.repeat) onKey?.(e.code);
  });
  // Key releases are not swallowed: a key held when the close-up opened (W, Shift) must still come
  // up for the feet.
  addEventListener("keyup", (e) => { if (!live) return; keys.delete(e.code); onKeyUp?.(e.code); }, { signal });
  addEventListener("blur", () => { keys.clear(); if (live) onUp?.(); }, { signal });
  addEventListener("pointerlockchange", () => {
    if (document.pointerLockElement === canvas) locked = true; else if (live && locked) close();
  }, { signal });

  function open() {
    if (live) return false;
    live = true; keys.clear(); lastT = 0;
    before = scene.activeCamera;
    scene.activeCamera = cam;
    canvas.requestPointerLock?.()?.catch?.(() => {});
    return true;
  }
  function close() {
    if (!live) return;
    live = false; keys.clear();
    scene.activeCamera = before;
    if (typeof document !== "undefined" && document.pointerLockElement === canvas) document.exitPointerLock();
    locked = false;
    hideItems();
    onEnd?.();
  }

  return {
    cam, mat, skin, part, box, cyl, ball, node, aim, print, hiss, tone, showItems, keys, open, close,
    get live() { return live; },
    dispose() { close(); hideItems(); for (const n of made) n.dispose(); for (const m of mats) m.dispose(); for (const t of textures) t.dispose(); cam.dispose(); audio?.close?.(); },
  };
}

const FALLBACK_SKIN = "#D9A684";
const tones = new WeakMap();
/** The middle color of the patient's skin texture (their skin is a picture, not one color). */
export function skinTone(patient) {
  const texture = patient.root?.getChildMeshes?.(false)?.find((x) => /skin$/i.test(x.material?.name ?? ""))?.material?.albedoTexture;
  if (!texture?.readPixels) return Promise.resolve(FALLBACK_SKIN);
  if (!tones.has(texture)) {
    tones.set(texture, Promise.resolve(texture.readPixels()).then((px) => {
      const channels = [[], [], []];
      // Every 37th pixel is plenty; lips, nails and the blank parts of the sheet drop out of a median.
      for (let i = 0; i < px.length; i += 4 * 37) if (px[i + 3] > 200 && px[i] > px[i + 2]) for (let k = 0; k < 3; k++) channels[k].push(px[i + k]);
      const mid = channels.map((c) => c.sort((a, b) => a - b)[c.length >> 1] ?? 180);
      return `#${mid.map((v) => Math.round(v).toString(16).padStart(2, "0")).join("")}`;
    }).catch(() => FALLBACK_SKIN));
  }
  return tones.get(texture);
}

const noses = new WeakMap();
/**
 * Where the drawn nose tip is, in the head's own frame. The posed skin can sit a couple of
 * centimeters off the head joint, so it is read off the skin's vertices: once as a close-up opens,
 * and kept for faceFrame. The model's measured point if there is no skin to read.
 */
export function readNose(patient) {
  const head = patient.joints.Head; head.computeWorldMatrix(true);
  const [, ny, nz] = patient.face?.nose ?? [0, 0.034, 0.104];
  const inverse = head.getWorldMatrix().clone().invert(), world = new Vector3(), local = new Vector3();
  let tip = null;
  for (const mesh of patient.root?.getChildMeshes?.(false) ?? []) {
    if (!mesh.isEnabled() || !/skin/i.test(mesh.material?.name ?? "")) continue;
    const data = mesh.getPositionData?.(true, true);
    if (!data) continue;
    const m = mesh.computeWorldMatrix(true);
    for (let i = 0; i < data.length; i += 3) {
      Vector3.TransformCoordinatesFromFloatsToRef(data[i], data[i + 1], data[i + 2], m, world);
      Vector3.TransformCoordinatesToRef(world, inverse, local);
      if (Math.abs(local.x) > 0.04 || Math.abs(local.y - ny) > 0.025 || local.z < nz - 0.03 || local.z > nz + 0.02) continue;
      if (!tip || local.z > tip[2]) tip = [local.x, local.y, local.z];
    }
  }
  tip ??= [0, ny, nz];
  noses.set(patient, tip);
  return tip;
}

/** The face in world space: the mouth, and which way is up the face and out of it. */
export function faceFrame(patient) {
  const head = patient.joints.Head; head.computeWorldMatrix(true);
  const m = head.getWorldMatrix();
  const [x, y, z] = noses.get(patient) ?? [0, ...(patient.face?.nose ?? [0, 0.034, 0.104]).slice(1)];
  const dir = (dx, dy, dz) => Vector3.TransformNormal(V(dx, dy, dz), m).normalize();
  return { mouth: Vector3.TransformCoordinates(V(x, y - 0.038, z - 0.012), m), up: dir(0, 1, 0), out: dir(0, 0, 1) };
}

/** World position of one of the patient's joints. */
export function jointAt(patient, name) {
  const j = patient.joints[name] ?? patient.joints.Chest;
  j.computeWorldMatrix(true);
  return j.getAbsolutePosition().clone();
}

/**
 * How far out along `n` from `point` the patient reaches, clothes and all, or null. A patch of bared
 * skin is drawn just outside this, or the shirt or trouser leg would cover it. The meshes are
 * skinned, so their posed vertices are read, once as a close-up opens.
 */
export function surfaceAt(patient, point, n, within = 0.03) {
  let best = null;
  const p = new Vector3();
  for (const mesh of patient.root?.getChildMeshes?.(false) ?? []) {
    if (!mesh.isEnabled() || /hair|brow|eye|lid|pupil/i.test(mesh.name)) continue;
    const data = mesh.getPositionData?.(true, true);
    if (!data) continue;
    const world = mesh.computeWorldMatrix(true);
    for (let i = 0; i < data.length; i += 3) {
      Vector3.TransformCoordinatesFromFloatsToRef(data[i], data[i + 1], data[i + 2], world, p);
      const dx = p.x - point.x, dy = p.y - point.y, dz = p.z - point.z, out = dx * n.x + dy * n.y + dz * n.z;
      if (out > 0.3 || out < -0.05 || dx * dx + dy * dy + dz * dz - out * out > within * within) continue;
      if (best === null || out > best) best = out;
    }
  }
  return best;
}

/**
 * A stretch of limb in the world: from `distal` to `proximal`, with the way "out of the skin" as
 * near to straight up as the limb allows, and the way across it.
 */
export function limbFrame(patient, distal, proximal) {
  const span = proximal.subtract(distal), len = Math.max(0.05, span.length()), axis = span.normalizeToNew();
  const flat = (v) => v.subtract(axis.scale(Vector3.Dot(v, axis)));
  let n = flat(V(0, 1, 0));
  if (n.length() < 0.35) {
    // A limb that hangs straight down has no "up" side: take the side the chest faces.
    const chest = patient.joints.Chest;
    chest.computeWorldMatrix(true);
    n = flat(Vector3.TransformNormal(V(0, 0, 1), chest.getWorldMatrix()));
  }
  n = n.normalize();
  const right = Vector3.Cross(axis, n.scale(-1)).normalize();
  return { distal, proximal, axis, n, right, len };
}
