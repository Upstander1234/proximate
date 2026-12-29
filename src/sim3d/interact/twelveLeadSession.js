// twelveLeadSession.js: putting the ten 12-lead electrodes on with the player's own hands. They look
// down on the patient's bared chest, arms and thighs, take a lead wire's sticker from the strip at
// the bottom, and put it where they think it goes. A stuck one peels off again and can be moved.
// The free hand's fingertips report what is under them, which is how a rib space is found. The
// wheel (or the Lean in button) brings the chest closer. Right click or Escape drops what is held,
// then ends. Q and E change the wire in the fingers and W leans, which is also how a controller
// works it: its stick moves a pointer and its grip sticks or peels.
//
// Nothing marks a site, names a space or says a sticker is in the wrong place. The printed tracing
// records from wherever they were put (../../twelveLeadElectrodes.js).
//
// The body here is drawn by this file and seen only by this file's camera (layerMask), so the view
// never fights the room, the furniture or how the patient is lying.
import { Vector3, FreeCamera, Mesh, MeshBuilder, VertexData, StandardMaterial, DynamicTexture, TransformNode, Color3, Quaternion, Matrix } from "@babylonjs/core";
import { ELECTRODES, CHEST_ELECTRODES, STANDARD_LIMBS, missingLimbs, feelAt } from "../../twelveLeadElectrodes.js";
import { playHand } from "../audio/handSounds.js";

const LAYER = 0x20000000;               // a bit no other camera in the game draws
const AT = new Vector3(0, -60, 0);      // where the drawn body is kept, out of the world's way
const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
const lerp = (a, b, t) => a + (b - a) * t;

// ---- the body --------------------------------------------------------------------------------
// The torso is an ellipse in cross section: half width A, half depth B, for an adult chest.
const A = 0.17, B = 0.11, TH = 1.95; // drawn to a little past each side
const ARC = (() => {
  const out = [[0, 0]];
  for (let i = 1, s = 0; i <= 200; i++) {
    const t = (i / 200) * TH, m = t - TH / 400;
    s += Math.hypot(A * Math.cos(m), B * Math.sin(m)) * (TH / 200);
    out.push([t, s]);
  }
  return out;
})();
const table = (rows, x, i, o) => {
  if (x >= rows[rows.length - 1][i]) return rows[rows.length - 1][o];
  const k = rows.findIndex((r) => r[i] >= x);
  if (k <= 0) return rows[0][o];
  return lerp(rows[k - 1][o], rows[k][o], (x - rows[k - 1][i]) / (rows[k][i] - rows[k - 1][i] || 1));
};
const arcOf = (theta) => Math.sign(theta) * table(ARC, Math.abs(theta), 0, 1);
const thetaOf = (s) => Math.sign(s) * table(ARC, Math.abs(s), 1, 0);
/** Width of the body by height: shoulders, waist, hips. */
const WIDTHS = [[-0.52, 0.93], [-0.38, 0.84], [-0.2, 0.93], [-0.06, 1.04], [0.0, 1.08], [0.025, 0.8]];
const widthAt = (y) => table(WIDTHS, y, 0, 1);
const torsoPoint = (s, y, lift = 0) => {
  const t = thetaOf(s), w = widthAt(y);
  return new Vector3((A * w + lift) * Math.sin(t), y, -(B + lift) * Math.cos(t));
};

// Upper arms, forearms and thighs as tapering tubes: [x, y, radius] at each end.
const TUBES = [
  { part: "armR", a: [-0.205, -0.02, 0.05], b: [-0.245, -0.3, 0.041] }, { part: "armR", a: [-0.245, -0.3, 0.039], b: [-0.268, -0.55, 0.026] },
  { part: "armL", a: [0.205, -0.02, 0.05], b: [0.245, -0.3, 0.041] }, { part: "armL", a: [0.245, -0.3, 0.039], b: [0.268, -0.55, 0.026] },
  { part: "legR", a: [-0.09, -0.5, 0.082], b: [-0.108, -0.92, 0.055] }, { part: "legL", a: [0.09, -0.5, 0.082], b: [0.108, -0.92, 0.055] },
];
/** The skin of a limb facing up, at a height and a sideways position. */
function limbPoint(part, x, y, lift = 0) {
  const tube = TUBES.filter((t) => t.part === part).find((t) => y <= t.a[1] && y >= t.b[1])
    ?? TUBES.find((t) => t.part === part);
  const u = clamp((tube.a[1] - y) / (tube.a[1] - tube.b[1]), 0, 1);
  const cx = lerp(tube.a[0], tube.b[0], u), r = lerp(tube.a[2], tube.b[2], u);
  const dx = clamp(x - cx, -r * 0.8, r * 0.8);
  const p = new Vector3(cx + dx, y, -Math.sqrt(r * r - dx * dx));
  const n = new Vector3(dx, 0, p.z).normalize();
  return { p: p.add(n.scale(lift)), n };
}
/** Where an electrode sits on the drawn body, and which way the skin faces there. */
function spot(e, lift) {
  if (e.part !== "torso") return limbPoint(e.part, e.s, e.y, lift);
  const p = torsoPoint(e.s, e.y, lift), t = thetaOf(e.s);
  return { p, n: new Vector3(Math.sin(t) / A, 0, -Math.cos(t) / B).normalize() };
}

// Lead wire colors, the AHA set.
const COLORS = { RA: ["#F2F2EE", "#111111"], LA: ["#17181A", "#FFFFFF"], RL: ["#2E9D4A", "#FFFFFF"], LL: ["#C5302B", "#FFFFFF"],
  V1: ["#C5302B", "#FFFFFF"], V2: ["#E8C32E", "#111111"], V3: ["#2E9D4A", "#FFFFFF"], V4: ["#2F62C4", "#FFFFFF"], V5: ["#E07C24", "#111111"], V6: ["#7C3FA8", "#FFFFFF"] };

export function createTwelveLeadSession({ scene, canvas, patient = null, signal, onChange = null, onEnd = null }) {
  const root = new TransformNode("ecg12", scene);
  root.position.copyFrom(AT);
  const cam = new FreeCamera("ecg12Cam", AT.add(new Vector3(0, 0, -1)), scene);
  cam.minZ = 0.02; cam.maxZ = 20; cam.fov = 0.7; cam.layerMask = LAYER;
  const made = [], mats = [], texs = [];
  const own = (mesh, material) => {
    mesh.parent = root; mesh.material = material; mesh.layerMask = LAYER;
    mesh.isPickable = false; mesh.applyFog = false; made.push(mesh); return mesh;
  };
  // Unlit, so the view reads the same in a dark bathroom as at noon; the shading is in the colors.
  const flatMat = (name, { color = "#FFFFFF", tex = null } = {}) => {
    const m = new StandardMaterial(`ecg12_${name}`, scene);
    m.disableLighting = true; m.backFaceCulling = false;
    m.diffuseColor = Color3.Black(); m.specularColor = Color3.Black();
    if (tex) { m.emissiveTexture = tex; m.emissiveColor = Color3.Black(); } else m.emissiveColor = Color3.FromHexString(color);
    mats.push(m); return m;
  };

  const skin = (() => {
    const m = patient?.root?.getChildMeshes?.(false)?.find((x) => x.material?.name?.endsWith("P_Skin"));
    const c = m?.material?.albedoColor;
    return c ? new Color3(c.r, c.g, c.b) : Color3.FromHexString("#D9A684");
  })();
  const css = (c, k = 1) => `rgb(${[c.r, c.g, c.b].map((v) => Math.round(clamp(v * k, 0, 1) * 255)).join(",")})`;

  /** A surface from a grid of points, shaded by how much it faces up, carrying a part name. */
  function surface(name, nu, nv, fn, { tex = null, color = skin, part = null } = {}) {
    const positions = [], uvs = [], indices = [];
    for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) {
      const p = fn(i / nu, j / nv);
      positions.push(p.x, p.y, p.z); uvs.push(i / nu, j / nv);
    }
    for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) {
      const a = j * (nu + 1) + i, b = a + 1, c = a + nu + 1, d = c + 1;
      indices.push(a, b, c, b, d, c);
    }
    const normals = [];
    VertexData.ComputeNormals(positions, indices, normals);
    const colors = [];
    for (let i = 0; i < normals.length; i += 3) {
      const k = 0.62 + 0.38 * Math.abs(normals[i] * -0.25 + normals[i + 1] * 0.3 + normals[i + 2] * -0.92);
      const c = tex ? Color3.White() : color;
      colors.push(c.r * k, c.g * k, c.b * k, 1);
    }
    const mesh = new Mesh(`ecg12_${name}`, scene);
    const data = new VertexData();
    Object.assign(data, { positions, indices, normals, uvs, colors });
    data.applyToMesh(mesh);
    const mat = flatMat(name);
    mat.emissiveColor = Color3.White();
    if (tex) mat.diffuseTexture = tex;
    own(mesh, mat);
    if (part) mesh.metadata = { ecg12: part };
    return mesh;
  }

  // The torso's skin, painted with the landmarks a real one shows: collarbones, the notch, the
  // groove down the sternum, the edge of the chest muscles, the nipples, the ribs' lower margin and
  // the navel.
  const Y0 = -0.52, Y1 = 0.025;
  const paint = new DynamicTexture("ecg12_skin", { width: 1024, height: 1024 }, scene, true);
  texs.push(paint);
  {
    const c = paint.getContext();
    const px = (s) => ((thetaOf(s) + TH) / (2 * TH)) * 1024, py = (y) => (1 - (y - Y0) / (Y1 - Y0)) * 1024;
    c.fillStyle = css(skin); c.fillRect(0, 0, 1024, 1024);
    const line = (pts, color, w) => {
      c.strokeStyle = color; c.lineWidth = w; c.lineCap = "round"; c.beginPath();
      c.moveTo(px(pts[0][0]), py(pts[0][1]));
      if (pts.length === 3) c.quadraticCurveTo(px(pts[1][0]), py(pts[1][1]), px(pts[2][0]), py(pts[2][1]));
      else c.lineTo(px(pts[1][0]), py(pts[1][1]));
      c.stroke();
    };
    const shade = css(skin, 0.86), soft = css(skin, 0.93), light = css(skin, 1.07);
    for (const side of [-1, 1]) {
      line([[side * 0.022, 0.002], [side * 0.08, 0.012], [side * 0.17, 0.012]], light, 9);
      line([[side * 0.022, -0.012], [side * 0.08, -0.002], [side * 0.17, -0.002]], soft, 8);
      line([[side * 0.012, -0.17], [side * 0.11, -0.215], [side * 0.165, -0.11]], soft, 7);
      line([[side * 0.008, -0.212], [side * 0.08, -0.235], [side * 0.15, -0.31]], soft, 9);
      c.fillStyle = css(skin, 0.74); c.beginPath(); c.arc(px(side * 0.1), py(-0.168), 14, 0, 7); c.fill();
      c.fillStyle = css(skin, 0.62); c.beginPath(); c.arc(px(side * 0.1), py(-0.168), 5, 0, 7); c.fill();
    }
    c.fillStyle = shade; c.beginPath(); c.arc(px(0), py(0.004), 11, 0, 7); c.fill();
    line([[0, -0.02], [0, -0.19]], soft, 6);
    line([[0, -0.25], [0, -0.38]], soft, 4);
    c.fillStyle = css(skin, 0.66); c.beginPath(); c.arc(px(0), py(-0.4), 9, 0, 7); c.fill();
    paint.update();
  }
  surface("torso", 72, 60, (u, v) => {
    const t = lerp(-TH, TH, u), y = lerp(Y0, Y1, v), w = widthAt(y);
    return new Vector3(A * w * Math.sin(t), y, -B * Math.cos(t));
  }, { tex: paint, part: "torso" });
  const tubeSurface = (name, a, b, part, color) => surface(name, 24, 10, (u, v) => {
    const t = lerp(-Math.PI, Math.PI, u), r = lerp(a[2], b[2], v);
    return new Vector3(lerp(a[0], b[0], v) + r * Math.sin(t), lerp(a[1], b[1], v), -r * Math.cos(t));
  }, { part, color });
  TUBES.forEach((t, i) => tubeSurface(`limb${i}`, t.a, t.b, t.part));
  const ball = (name, cx, cy, cz, r, ry = 1) => surface(name, 20, 12, (u, v) => {
    const t = u * 2 * Math.PI, p = v * Math.PI;
    return new Vector3(cx + r * Math.sin(p) * Math.sin(t), cy + r * ry * Math.cos(p), cz - r * Math.sin(p) * Math.cos(t));
  });
  for (const x of [-1, 1]) { ball(`shoulder${x}`, x * 0.19, -0.022, 0, 0.052); ball(`hand${x}`, x * 0.275, -0.6, 0, 0.033, 1.7); }
  tubeSurface("neck", [0, 0.085, 0.055], [0, 0.005, 0.062], null);
  ball("head", 0, 0.155, 0.005, 0.078, 1.15);
  // A garment over the hips, which nothing sticks to.
  surface("garment", 48, 8, (u, v) => {
    const t = lerp(-TH, TH, u), y = lerp(-0.575, -0.455, v), w = widthAt(y);
    return new Vector3((A * w + 0.02) * Math.sin(t), y, -(B + 0.006) * Math.cos(t));
  }, { color: Color3.FromHexString("#5D6470"), part: "cloth" });
  const floor = own(MeshBuilder.CreatePlane("ecg12_floor", { size: 6 }, scene), flatMat("floor", { color: "#4A453F" }));
  floor.position.z = 0.16;

  // ---- electrodes ------------------------------------------------------------------------------
  const stickerMats = {};
  for (const id of ELECTRODES) {
    const tex = new DynamicTexture(`ecg12_${id}`, { width: 128, height: 128 }, scene, true);
    texs.push(tex);
    const c = tex.getContext(), [bg, fg] = COLORS[id];
    c.fillStyle = "#D7DADD"; c.fillRect(0, 0, 128, 128);
    c.fillStyle = bg; c.beginPath(); c.arc(64, 64, 50, 0, 7); c.fill();
    c.fillStyle = fg; c.font = "bold 46px sans-serif"; c.textAlign = "center"; c.textBaseline = "middle"; c.fillText(id, 64, 66);
    tex.update(false); // the disc's own texture coordinates run the other way up
    stickerMats[id] = flatMat(id, { tex });
  }
  const discs = {};
  for (const id of ELECTRODES) {
    const d = own(MeshBuilder.CreateDisc(`ecg12_pad_${id}`, { radius: 0.0135, tessellation: 24, sideOrientation: Mesh.DOUBLESIDE }, scene), stickerMats[id]);
    d.metadata = { ecg12: "sticker", id };
    d.rotationQuaternion = Quaternion.Identity();
    d.setEnabled(false);
    discs[id] = d;
  }
  const ghost = own(MeshBuilder.CreateDisc("ecg12_held", { radius: 0.0135, tessellation: 24, sideOrientation: Mesh.DOUBLESIDE }, scene), stickerMats.V1);
  ghost.rotationQuaternion = Quaternion.Identity(); ghost.visibility = 0.7; ghost.setEnabled(false);
  const FACE = new Vector3(0, 0, -1);
  const lay = (mesh, e, lift) => {
    const { p, n } = spot(e, lift);
    mesh.position.copyFrom(p);
    Quaternion.FromUnitVectorsToRef(FACE, n, mesh.rotationQuaternion);
  };
  root.setEnabled(false);

  const placed = {}; // id -> { part, s, y }
  let live = false, held = null, hover = null, before = null, lean = 0, leanTo = 0, ui = null, wasLocked = false;
  let point = null; // where a controller's pointer is, in client pixels

  const changed = () => { for (const id of ELECTRODES) { const e = placed[id]; discs[id].setEnabled(!!e); if (e) lay(discs[id], e, 0.0015); } paintTray(); onChange?.(); };
  function place(id, e) { if (!ELECTRODES.includes(id)) return false; placed[id] = { part: e.part, s: e.s, y: e.y }; if (held === id) held = null; changed(); return true; }
  function peel(id) { if (!placed[id]) return false; delete placed[id]; changed(); return true; }

  // ---- the strip at the bottom -------------------------------------------------------------------
  function buildUi() {
    const el = document.createElement("div");
    el.dataset.twelveLead = "";
    el.style.cssText = "position:fixed;inset:0;z-index:45;pointer-events:none;font:13px/1.3 system-ui,sans-serif;color:#eee;display:none;";
    const feel = document.createElement("div");
    feel.style.cssText = "position:absolute;left:50%;top:12px;transform:translateX(-50%);background:rgba(10,12,14,.72);border-radius:6px;padding:6px 12px;white-space:nowrap;";
    const bar = document.createElement("div");
    bar.style.cssText = "position:absolute;left:0;right:0;bottom:0;display:flex;flex-wrap:wrap;gap:6px;justify-content:center;padding:10px;background:rgba(10,12,14,.82);pointer-events:auto;";
    const button = (label, press) => {
      const b = document.createElement("button");
      b.type = "button"; b.textContent = label;
      b.style.cssText = "min-width:44px;min-height:40px;border-radius:8px;border:2px solid #555b61;background:#22272c;color:#eee;font:600 13px system-ui,sans-serif;cursor:pointer;padding:4px 10px;";
      b.addEventListener("click", (e) => { e.preventDefault(); b.blur(); press(e); });
      bar.appendChild(b); return b;
    };
    const chips = {};
    for (const id of ELECTRODES) {
      chips[id] = button(id, () => { if (held === id) held = null; else { if (placed[id]) peel(id); held = id; } paintTray(); });
      chips[id].dataset.electrode = id;
    }
    const zoom = button("Lean in", () => { leanTo = leanTo > 0.5 ? 0 : 1; });
    button("Done", () => end(true));
    const dot = document.createElement("div");
    dot.style.cssText = "position:absolute;width:12px;height:12px;margin:-6px 0 0 -6px;border:2px solid #FFD84D;border-radius:50%;display:none;";
    el.append(feel, dot, bar);
    document.body.appendChild(el);
    return { el, feel, bar, chips, zoom, dot };
  }
  function paintTray() {
    if (!ui) return;
    for (const id of ELECTRODES) {
      const b = ui.chips[id], [bg, fg] = COLORS[id];
      b.style.background = placed[id] ? "#22272c" : bg;
      b.style.color = placed[id] ? "#7d848b" : fg;
      b.style.borderColor = held === id ? "#FFD84D" : placed[id] ? bg : "#555b61";
      b.setAttribute("aria-pressed", String(held === id));
      b.title = placed[id] ? `${id} is on the patient` : id;
    }
  }

  // The call's line feed sits low on the left, over the legs; it goes up to the top right meanwhile.
  let feedWas = null;
  function moveFeed(aside) {
    const f = document.querySelector("[data-scene-feed]");
    if (!f) return;
    if (aside) {
      feedWas = { left: f.style.left, right: f.style.right, top: f.style.top, bottom: f.style.bottom, maxWidth: f.style.maxWidth };
      Object.assign(f.style, { left: "auto", right: "12px", top: "12px", bottom: "auto", maxWidth: "28vw" });
    } else if (feedWas) { Object.assign(f.style, feedWas); feedWas = null; }
  }

  // ---- hands -------------------------------------------------------------------------------------
  /** What the pointer is over on the drawn body: { id } for a sticker, else { part, s, y }. */
  function under(clientX, clientY) {
    const r = canvas.getBoundingClientRect();
    const hit = scene.pick(clientX - r.left, clientY - r.top, (m) => !!m.metadata?.ecg12 && m.isEnabled(), false, cam);
    if (!hit?.hit) return null;
    const what = hit.pickedMesh.metadata.ecg12;
    if (what === "sticker") return { id: hit.pickedMesh.metadata.id };
    const p = hit.pickedPoint.subtract(AT);
    if (what === "torso") {
      const w = widthAt(p.y);
      return { part: "torso", s: arcOf(clamp(Math.atan2(p.x / (A * w), -p.z / B), -TH, TH)), y: p.y };
    }
    return { part: what, s: p.x, y: p.y };
  }
  function show(at) {
    hover = at;
    let text = held ? `${held} in your fingers` : "";
    if (at?.part === "torso") text = [text, feelAt(at.s, at.y)].filter(Boolean).join(". ");
    else if (at?.part === "cloth") text = [text, "Cloth"].filter(Boolean).join(". ");
    if (ui) { ui.feel.textContent = text; ui.feel.style.display = text ? "" : "none"; }
    const on = !!held && !!at && !at.id && at.part !== "cloth";
    ghost.setEnabled(on);
    if (on) { ghost.material = stickerMats[held]; lay(ghost, at, 0.006); }
  }
  function press(at) {
    if (!at) return;
    // A stuck one peels off into the fingers (whatever was held goes back to the strip).
    if (at.id) { peel(at.id); held = at.id; paintTray(); playHand("peel", 0.6); }
    else if (held && at.part !== "cloth" && place(held, at)) playHand("stick");
    show(at);
  }
  const drop = () => { held = null; paintTray(); show(hover); };

  const WIRES = ELECTRODES;
  /** The next wire still on the strip, either way round. */
  function cycle(by) {
    const free = WIRES.filter((id) => !placed[id]);
    if (!free.length) return;
    const from = held ? WIRES.indexOf(held) : by > 0 ? -1 : 0;
    for (let k = 1; k <= WIRES.length; k++) {
      const id = WIRES[(from + by * k + WIRES.length * 2) % WIRES.length];
      if (free.includes(id)) { held = id; break; }
    }
    paintTray(); show(hover);
  }
  /** A controller's stick, which arrives as mouse movement the page made itself. */
  function steer(dx, dy) {
    const r = canvas.getBoundingClientRect();
    point ??= { x: r.left + r.width / 2, y: r.top + r.height * 0.4 };
    point = { x: clamp(point.x + dx, r.left, r.right), y: clamp(point.y + dy, r.top, r.bottom) };
    Object.assign(ui.dot.style, { display: "", left: `${point.x}px`, top: `${point.y}px` });
    show(under(point.x, point.y));
  }

  const inUi = (e) => !!ui && e.target instanceof Node && ui.el.contains(e.target);
  const listen = (type, fn, opts = {}) => addEventListener(type, (e) => {
    if (!live || inUi(e)) return;
    e.stopImmediatePropagation();
    if (e.cancelable) e.preventDefault();
    fn(e);
  }, { capture: true, signal, ...opts });
  listen("pointermove", (e) => { point = null; ui.dot.style.display = "none"; show(under(e.clientX, e.clientY)); });
  listen("pointerdown", (e) => {
    if (e.button === 2) { if (held) drop(); else end(true); return; }
    if (e.button === 0) press(under(e.clientX, e.clientY));
  });
  // A real mouse also sends pointer events, handled above; only the made-up ones act here.
  listen("mousemove", (e) => { if (!e.isTrusted) steer(e.movementX, e.movementY); });
  listen("mousedown", (e) => { if (!e.isTrusted && point) press(under(point.x, point.y)); });
  for (const t of ["pointerup", "mouseup", "click", "contextmenu", "touchstart"]) listen(t, () => {}, t === "touchstart" ? { passive: false } : {});
  listen("wheel", (e) => { leanTo = e.deltaY < 0 ? 1 : 0; }, { passive: false });
  addEventListener("keydown", (e) => {
    if (!live) return;
    e.stopImmediatePropagation();
    if (e.code === "Escape") { e.preventDefault(); if (e.repeat) return; if (held) drop(); else end(false); }
    else if (!e.repeat && (e.code === "KeyQ" || e.code === "KeyE")) cycle(e.code === "KeyQ" ? -1 : 1);
    else if (!e.repeat && e.code === "KeyW") leanTo = leanTo > 0.5 ? 0 : 1;
  }, { capture: true, signal });

  // The camera: the whole of them, or leaning over the chest and round toward the left side, where
  // the last two electrodes go. Fitted to the screen, clear of the strip.
  const VIEWS = [{ x: 0, y: -0.34, w: 0.33, h: 0.5, turn: 0.05 }, { x: 0.05, y: -0.12, w: 0.18, h: 0.15, turn: 0.42 }];
  function aim() {
    const [a, b] = VIEWS;
    const v = Object.fromEntries(Object.keys(a).map((k) => [k, lerp(a[k], b[k], lean)]));
    const H = canvas.clientHeight || 700, W = canvas.clientWidth || 1100;
    const strip = clamp((ui?.bar.offsetHeight ?? 0) / H, 0, 0.45);
    const tan = Math.tan(cam.fov / 2);
    const dist = Math.max(v.h / (1 - strip) / tan, v.w / (tan * (W / H)));
    const target = AT.add(new Vector3(v.x, v.y - dist * tan * strip, -B * lean));
    cam.position = target.add(new Vector3(Math.sin(v.turn) * dist, 0, -Math.cos(v.turn) * dist));
    cam.setTarget(target);
  }

  function start() {
    if (live) return;
    live = true; held = null; hover = null; point = null; lean = leanTo = 0;
    ui ??= buildUi();
    ui.el.style.display = ""; ui.dot.style.display = "none";
    root.setEnabled(true); ghost.setEnabled(false);
    changed();
    before = scene.activeCamera;
    scene.activeCamera = cam;
    moveFeed(true);
    wasLocked = document.pointerLockElement === canvas;
    if (wasLocked) document.exitPointerLock();
    aim(); show(null);
  }
  function end(relock = false) {
    if (!live) return;
    live = false; held = null;
    ui.el.style.display = "none";
    root.setEnabled(false);
    scene.activeCamera = before;
    moveFeed(false);
    if (relock && wasLocked) canvas.requestPointerLock?.()?.catch?.(() => {});
    onEnd?.();
  }
  function update(dt) {
    if (!live) return;
    lean += clamp(leanTo - lean, -dt * 3, dt * 3);
    ui.zoom.textContent = leanTo > 0.5 ? "Sit back" : "Lean in";
    aim();
  }

  return {
    start, end, update, place, peel,
    get active() { return live; },
    get held() { return held; },
    /** Where every electrode on the patient is, as a copy: { id: { part, s, y } }. */
    electrodes: () => Object.fromEntries(Object.entries(placed).map(([k, v]) => [k, { ...v }])),
    missingLimbs: () => missingLimbs(placed),
    chestOn: () => CHEST_ELECTRODES.filter((id) => placed[id]).length,
    /** The four limb electrodes where the plain "apply the electrodes" action puts them. */
    standardLimbs() { for (const [id, e] of Object.entries(STANDARD_LIMBS)) placed[id] ??= { ...e }; changed(); },
    clear() { for (const id of ELECTRODES) delete placed[id]; held = null; changed(); },
    /** For checks: the client point over a place on the drawn body. */
    screenPoint(e) {
      const { p } = spot(e, 0);
      const engine = scene.getEngine(), r = canvas.getBoundingClientRect();
      const v = Vector3.Project(p.add(AT), Matrix.Identity(), cam.getViewMatrix(true).multiply(cam.getProjectionMatrix(true)),
        cam.viewport.toGlobal(engine.getRenderWidth(), engine.getRenderHeight()));
      const k = r.width / engine.getRenderWidth();
      return { x: r.left + v.x * k, y: r.top + v.y * k };
    },
    dispose() {
      end();
      for (const m of made) m.dispose(); for (const m of mats) m.dispose(); for (const t of texs) t.dispose();
      root.dispose(); cam.dispose(); ui?.el.remove();
    },
  };
}
