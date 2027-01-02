// customize.js: the character screen shown on first play. Its own small scene, the player model from
// tools/blender (hair styles, outfits and body shape keys), and plain controls. The choice is saved in
// this browser. Nothing here touches the physiology.
import "../meshopt.js";
import { Engine, Scene, ArcRotateCamera, HemisphericLight, DirectionalLight, Vector3, Color3, Color4, LoadAssetContainerAsync, DynamicTexture } from "@babylonjs/core";
import "@babylonjs/loaders/glTF";
import { tintEyes } from "../people/irisTint.js";
import { createHairSwing } from "../people/hairSwing.js";
import { createHairSlot } from "../people/playerHair.js";
import { createOutfitSlot } from "../people/playerOutfit.js";
import { BASE_OUTFITS, MORE_OUTFITS, MORE_INDEX, SAME_AS, CARRIED, HIDES_HAIR, coversMore, coverBits } from "../people/outfitIds.js";
import { ensureLook, FONT, INK } from "./look.js";
import { publicUrl } from "../../publicUrl.js";

// A choice chip: nearly square and thin-ruled, in the condensed face the other overlays use.
const CHIP = `padding:6px 10px 5px;border-radius:3px;border:1px solid ${INK.rule};cursor:pointer;background:${INK.raised};color:${INK.text};`
  + `font:600 16px/1 ${FONT.label}`;

const KEY = "proximate.avatar3d";
export const BUILDS = [["f", "Body A"], ["m", "Body B"]];
export const HAIR = [["braid", "Side braid"], ["ponytail", "Ponytail"], ["highpony", "High ponytail"], ["longstraight", "Long"], ["longwavy", "Long wavy"],
  ["halfup", "Half up"], ["bob", "Bob"], ["shaggy", "Shaggy"], ["pixie", "Pixie"], ["messybun", "Messy bun"], ["spacebuns", "Space buns"],
  ["twintails", "Twin tails"], ["twinbraids", "Twin braids"]];
export const HAIR_COLORS = ["#141012", "#3A261E", "#6B4330", "#A9562F", "#C9A46A", "#E58AA6", "#9A9A9C", "#3D4E7A"];
// The model's own iris is green; the others are the game's eye colors (people/person.js EYE_COLORS, brown first for contrast).
export const EYES = ["#4C8A6A", "#3F6FA8", "#6A4A2E", "#3A2A20", "#8A7A50", "#5A6A7A"];
export const SKIN = ["#FFFFFF", "#F3DCCB", "#E2BB9E", "#C4946F", "#9C6B4A", "#6E4A33"]; // tints over the skin texture
export const OUTFITS = [["tshirtjeans", "T-shirt and jeans"], ["breton", "Striped top and chinos"], ["hoodie", "Hoodie and cargo pants"],
  ["tankcargoq", "Tank and cargo pants"], ["sweater", "Sweater"], ["bizcasual", "Shirt and pencil skirt"], ["pinkdress", "Pink wrap dress"],
  ["polkadress", "Polka dot dress"], ["flannel", "Flannel and black jeans"], ["scrubsteal", "Teal scrubs"], ["emsuniform", "EMS uniform"],
  ...MORE_OUTFITS.filter(([id]) => !SAME_AS[id])]; // the rest load from their own files (people/playerOutfit.js)
// tools/blender/outfits.json order: bit k of a vertex's second UV says outfit k covers it. The outfits in their
// own files have a third UV, "hide2" (people/playerOutfit.js coversMore), or a mask in their file (cover).
const OUTFITS_ORDER = BASE_OUTFITS;
const full = new WeakMap();
function hideCovered(meshes, outfit, cover = null) {
  const k = OUTFITS_ORDER.indexOf(outfit), j = CARRIED.has(outfit) ? -1 : MORE_INDEX.get(outfit) ?? -1;
  for (const m of meshes) {
    if (/^MH_Hair/.test(m.material?.name ?? "") || !m.getVerticesData?.("uv2")) continue; // hair's second UV is its swing, not a cover mask
    if (!full.has(m)) full.set(m, Array.from(m.getIndices()));
    const own = cover?.[/(?:^|_)(body|base_\d)(?:_primitive\d+)?$/.exec(m.name)?.[1]];
    const mask = own ? null : m.getVerticesData(k >= 0 ? "uv2" : "uv3");
    if (!own && (!mask || (k < 0 && j < 0))) { m.setIndices(full.get(m)); continue; }
    const all = full.get(m), keep = [];
    const on = own ? coverBits(own) : k >= 0 ? (i) => (Math.round(mask[2 * i]) >> k) & 1 : (i) => coversMore(mask[2 * i], mask[2 * i + 1], j);
    for (let t = 0; t < all.length; t += 3) if (!(on(all[t]) && on(all[t + 1]) && on(all[t + 2]))) keep.push(all[t], all[t + 1], all[t + 2]);
    m.setIndices(keep);
  }
}
export const SHAPES = [["build", "Build"], ["waist", "Waist"], ["hips", "Hips"], ["chest", "Chest"], ["shoulders", "Shoulders"]];
export const DEFAULT_LOOK = { body: "f", hair: "braid", hairColor: "#141012", skin: "#FFFFFF", outfit: "tshirtjeans", eyes: EYES[0], height: 1, shapes: {} };

export function savedLook() {
  try { const v = JSON.parse(localStorage.getItem(KEY)); return v ? { ...DEFAULT_LOOK, ...v } : null; } catch { return null; }
}

/** Keep a look in this browser as the default for the next new character. */
export function saveLook(look) {
  try { localStorage.setItem(KEY, JSON.stringify(look)); } catch { /* storage unavailable */ }
}

/** The skinned body mesh of a loaded player model (or of a person spawned from one). */
export const bodyMeshOf = (meshes) => meshes.find((m) => m.skeleton && /(?:^|_)body$/.test(m.name)) ?? meshes.find((m) => m.skeleton);

// The player's body was built slimmed toward the old 2D figure (tools/blender/hair_shapes.py BASE_SHAPE).
// These shape key values undo that, under whatever the sliders add, on the body and every garment.
const NATURAL = { m: { build: 0.25 }, f: { build: 0.6, waist: 0.9, hips: -0.15, chest: -0.2, shoulders: 0.45 } };
export const naturalShapes = (look) => Object.fromEntries(SHAPES.map(([k]) => [k, (NATURAL[look.body]?.[k] ?? 0) + (look.shapes?.[k] ?? 0)]));

/**
 * Show the chosen hair and outfit, color them and shape the body. An outfit in its own file is put on through
 * outfits (createOutfitSlot): the returned promise settles once it is worn.
 */
export function applyLook(meshes, root, look, outfits = null) {
  const shapes = naturalShapes(look);
  for (const m of meshes) {
    if (outfits?.meshes.includes(m)) continue;
    const part = /(?:^|_)(G|H)_([a-z0-9]+)/.exec(m.name); // a two-material hair mesh loads as H_x_primitive0 and 1
    if (part) m.setEnabled(part[1] === "H" ? part[2] === look.hair && !HIDES_HAIR.has(look.outfit) : part[2] === look.outfit);
    const name = m.material?.name ?? "";
    if (/MH_Hair/.test(name)) m.material.albedoColor = Color3.FromHexString(look.hairColor).toLinearSpace();
    if (/MH_skin|MH_Lid$/.test(name)) m.material.albedoColor = Color3.FromHexString(look.skin).toLinearSpace();
    if (/MH_eyes/.test(name) && look.eyes) tintEyes(m.material, look.eyes === EYES[0] ? null : look.eyes, { DynamicTexture });
    if (/MH_LidLine|MH_Lid$/.test(name)) m.isVisible = false; // eyes open
    const mm = m.morphTargetManager;
    for (let i = 0; i < (mm?.numTargets ?? 0); i++) { const t = mm.getTarget(i); t.influence = shapes[t.name] ?? 0; }
  }
  hideCovered(meshes, look.outfit);
  root.scaling.setAll(look.height);
  root.scaling.z *= -1; // the glTF loader's handedness flip
  if (!outfits) return Promise.resolve([]);
  const { body, outfit } = look; // the customizer changes look while a file loads
  return outfits.wear(body, outfit, shapes).then((worn) => {
    const cover = outfits.coverFor(body, outfit); // null unless that file is the one now worn
    if (cover) hideCovered(meshes, outfit, cover);
    // After the clothes: legwear shows on the skin they leave, and a belt goes round them.
    return [...worn, ...outfits.accessorize(look.accessories, [...meshes, ...worn])];
  });
}

/** Open the screen; resolves with the look when the player is done. opts.look starts from a given look (a
 * save's own); either way the result is also kept in this browser as the default for the next new character. */
export function openCustomizer(parent = document.body, { look: start = null } = {}) {
  const look = structuredClone(start ? { ...DEFAULT_LOOK, ...start } : savedLook() ?? DEFAULT_LOOK);
  const el = (tag, style, text) => { const n = document.createElement(tag); if (style) n.style.cssText = style; if (text) n.textContent = text; return n; };
  ensureLook();
  const box = el("div", `position:fixed;inset:0;z-index:1000;display:flex;background:${INK.bg};color:${INK.text};font:14px ${FONT.body}`);
  const canvas = el("canvas", "flex:1;min-width:0;height:100%;touch-action:none;outline:none");
  // The title and Start stay put at the top; the choices under them scroll in their own box.
  // Start used to sit at the very bottom, below the whole outfit list.
  const panel = el("div", `width:320px;display:flex;flex-direction:column;min-height:0;background:${INK.panel};border-left:1px solid ${INK.rule}`);
  const top = el("div", `display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:12px;padding:18px 22px 14px;border-bottom:1px solid ${INK.rule};flex:none`);
  top.append(el("div", `min-width:0;font:700 30px/1 ${FONT.label}`, "Your character"));
  const done = el("button", "width:auto;flex:none;margin-left:auto;justify-content:center;padding:8px 16px", "Start");
  done.className = "px-btn px-go";
  top.append(done);
  const body = el("div", "flex:1;min-height:0;overflow-y:auto;padding:0 22px 24px");
  panel.append(top, body);
  // A screen held upright: the character on top, the choices under it.
  if (globalThis.matchMedia?.("(max-width: 760px) and (orientation: portrait)").matches) {
    box.style.flexDirection = "column";
    canvas.style.cssText += ";flex:none;width:100%;height:44%";
    panel.style.cssText += ";flex:1;min-height:0;width:auto;border-left:0";
  } else if (globalThis.matchMedia?.("(max-width: 760px)").matches) panel.style.width = "260px";
  box.append(canvas, panel); parent.append(box);
  const engine = new Engine(canvas, true);
  const scene = new Scene(engine);
  scene.clearColor = new Color4(0.16, 0.18, 0.22, 1);
  const cam = new ArcRotateCamera("c", Math.PI / 2, 1.45, 3.4, new Vector3(0, 0.9, 0), scene);
  cam.attachControl(canvas, true);
  cam.lowerRadiusLimit = 0.7; cam.upperRadiusLimit = 4.5; cam.wheelPrecision = 60; cam.minZ = 0.05; cam.panningSensibility = 0;
  new HemisphericLight("h", new Vector3(0, 1, 0), scene).intensity = 0.9;
  new DirectionalLight("d", new Vector3(-0.4, -0.5, -0.75), scene).intensity = 1.6;

  const loaded = new Map();
  let current = null;
  async function show() {
    const body = look.body;
    if (!loaded.has(body)) loaded.set(body, LoadAssetContainerAsync(publicUrl(`/models/player_${body}.glb`), scene));
    const c = await loaded.get(body);
    if (body !== look.body || scene.isDisposed) return;
    if (current !== c) { current?.removeAllFromScene(); for (const [k, h] of slots) if (k !== c) h.hide(); for (const [k, o] of dressed) if (k !== c) o.hide(); c.addAllToScene(); current = c; }
    if (!dressed.has(c)) dressed.set(c, createOutfitSlot(scene, bodyMeshOf(c.meshes)));
    applyLook(c.meshes, c.meshes[0], look, dressed.get(c));
    const head = c.transformNodes.find((n) => n.name === "Head");
    if (!slots.has(c)) slots.set(c, createHairSlot(scene, head));
    const worn = await slots.get(c).wear(body, look.hair, look.hairColor);
    for (const m of slots.get(c).meshes) m.setEnabled(!HIDES_HAIR.has(look.outfit));
    if (current !== c) return;
    swing = worn.length ? createHairSwing(worn, head) : null;
  }
  const slots = new Map(), dressed = new Map();
  let swing = null;
  if (navigator.webdriver) window.__proximateCustomize = { scene, cam, look, show, get swing() { return swing; } }; // browser checks

  const section = (title) => { const h = el("div", "margin:18px 0 8px", title); h.className = "px-label"; body.append(h); const row = el("div", "display:flex;flex-wrap:wrap;gap:6px"); body.append(row); return row; };
  function choices(title, list, key, swatch) {
    const row = section(title), buttons = [];
    const mark = () => buttons.forEach(([v, b]) => { b.style.borderColor = look[key] === v ? INK.vis : (b.dataset.swatch ? "transparent" : INK.rule); });
    for (const [value, label] of list) {
      const b = el("button", swatch
        ? `width:30px;height:30px;border-radius:3px;border:2px solid transparent;outline:1px solid #0006;outline-offset:-3px;cursor:pointer;background:${swatch(value)}`
        : CHIP, swatch ? "" : label);
      b.title = label; b.dataset.value = value;
      if (swatch) b.dataset.swatch = "1";
      b.onclick = () => { look[key] = value; mark(); show(); };
      buttons.push([value, b]); row.append(b);
    }
    mark();
  }
  function slider(label, min, max, get, set) {
    const row = el("label", "display:flex;align-items:center;gap:8px;margin:6px 0", null);
    const input = el("input", "flex:1");
    Object.assign(input, { type: "range", min, max, step: (max - min) / 40, value: get() });
    input.oninput = () => { set(Number(input.value)); show(); };
    input.style.accentColor = INK.vis;
    row.append(el("span", `width:78px;color:${INK.dim}`, label), input); body.append(row);
  }
  const views = section("View");
  for (const [label, y, r] of [["Full body", 0.9, 3.4], ["Face", 1.53, 0.85]]) {
    const b = el("button", CHIP, label);
    b.onclick = () => { cam.target.y = y * look.height; cam.radius = r; };
    views.append(b);
  }
  choices("Body", BUILDS, "body");
  body.append(el("div", "height:8px"));
  slider("Height", 0.94, 1.06, () => look.height, (v) => { look.height = v; });
  for (const [k, label] of SHAPES) slider(label, -1, 1, () => look.shapes[k] ?? 0, (v) => { look.shapes[k] = v; });
  choices("Skin", SKIN.map((v, i) => [v, `Tone ${i + 1}`]), "skin", (v) => (v === "#FFFFFF" ? "#F6E0D2" : v));
  choices("Hair", HAIR, "hair");
  choices("Hair color", HAIR_COLORS.map((v, i) => [v, `Color ${i + 1}`]), "hairColor", (v) => v);
  choices("Eye color", EYES.map((v, i) => [v, `Color ${i + 1}`]), "eyes", (v) => v);
  choices("Outfit", OUTFITS, "outfit");

  engine.runRenderLoop(() => { swing?.update(engine.getDeltaTime() / 1000); scene.render(); });
  const resize = () => engine.resize(); addEventListener("resize", resize);
  show();
  return new Promise((resolve) => {
    done.onclick = () => {
      saveLook(look);
      removeEventListener("resize", resize); engine.dispose(); box.remove();
      resolve(look);
    };
  });
}
