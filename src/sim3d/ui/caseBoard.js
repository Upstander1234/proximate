// caseBoard.js: the call board on the day room wall of EMS Station 1, in Medical Education Mode.
// The board itself is a mesh that shows what is up next. Using it (the interaction menu, looking at
// it from in front) opens the same board full size to write on with the mouse and keyboard: build a
// case as the 2D builder does (call/customCase.js), or draw a random one. The choice goes out as
// onPick({ key }) or onPick({ random }); Sim3dMode starts the call.
import { Color3, DynamicTexture, MeshBuilder, StandardMaterial, TransformNode } from "@babylonjs/core";
import { CONDITION_META } from "../../data/customScenario.js";
import { conditionGroups, customKey, clampAge, clampBurn } from "../call/customCase.js";
import { WALL_T } from "../world/interiors.js";

// A standard 8 x 4 ft wall board, hung with its middle a little under eye height [A].
export const BOARD_W = 2.4, BOARD_H = 1.2, BOARD_MID = 1.45;
// Where on the day room's bay wall it hangs, in the station's own frame: along the wall from the
// middle, clear of the bay door and the kitchen (world/interiors.js "quarters").
const ALONG = 4.4;
export const BOARD_REACH = 2.5; // m from the player's shoulders to the point looked at

const PAPER = "#F3F4EF", INK = "#1B1F24", BLUE = "#1D4E9E", RED = "#B4282D", PENCIL = "#6B7076";
const HAND = "'Barlow Condensed', 'Arial Narrow', sans-serif";

// What was last written, kept for the next time the board is used (the scene is rebuilt per call).
const written = { conditions: [], age: 40, gender: "female", burn: clampBurn() };

/** The board in the room: a frame, a tray with two markers, and a face showing `lines`. */
function hang(scene, home, lines) {
  const q = home.local.X - 8; // the bay wall, as the quarters plan places it
  const face = q + WALL_T / 2;
  const at = home.toW(face, ALONG), out = home.toW(face + 1, ALONG);
  const n = { x: out.x - at.x, z: out.y - at.y };
  const root = new TransformNode("callBoard", scene);
  root.position.set(at.x, 0, at.y);
  root.rotation.y = Math.atan2(-n.x, -n.z); // the root's -z is out of the wall, into the room
  const flat = (name, hex, glow = 0.35) => {
    const m = new StandardMaterial(name, scene);
    m.diffuseColor = Color3.FromHexString(hex);
    m.emissiveColor = m.diffuseColor.scale(glow);
    m.specularColor = new Color3(0.05, 0.05, 0.05);
    return m;
  };
  const metal = flat("callBoardFrame", "#AEB4B8");
  const box = (name, w, h, d, x, y, z, mat) => {
    const m = MeshBuilder.CreateBox(name, { width: w, height: h, depth: d }, scene);
    m.parent = root; m.position.set(x, y, z); m.material = mat; m.isPickable = false;
    return m;
  };
  box("callBoardFrame", BOARD_W + 0.06, BOARD_H + 0.06, 0.025, 0, BOARD_MID, -0.0125, metal);
  box("callBoardTray", 0.9, 0.02, 0.07, 0, BOARD_MID - BOARD_H / 2 - 0.04, -0.035, metal);
  for (const [x, hex] of [[-0.12, BLUE], [0.07, RED]]) box("callBoardMarker", 0.13, 0.02, 0.02, x, BOARD_MID - BOARD_H / 2 - 0.02, -0.045, flat(`callBoardPen${hex}`, hex));

  const tex = new DynamicTexture("callBoardText", { width: 1024, height: 512 }, scene, true);
  const c = tex.getContext();
  c.fillStyle = PAPER; c.fillRect(0, 0, 1024, 512);
  c.textBaseline = "alphabetic";
  let y = 24;
  for (const [text, color = INK, size = 46] of lines) {
    c.fillStyle = color; c.font = `600 ${size}px ${HAND}`;
    // Long lines are squeezed to the board rather than run off it.
    y += size * 1.25;
    c.fillText(text, 40, y, 944);
  }
  tex.update();
  const mat = new StandardMaterial("callBoardFace", scene);
  mat.diffuseColor = Color3.Black();
  mat.specularColor = Color3.Black();
  mat.emissiveTexture = tex;
  mat.emissiveColor = new Color3(0.1, 0.1, 0.1);
  mat.disableLighting = true;
  const sheet = MeshBuilder.CreatePlane("callBoard", { width: BOARD_W, height: BOARD_H }, scene);
  sheet.parent = root; sheet.position.set(0, BOARD_MID, -0.027); sheet.material = mat;
  sheet.isPickable = true;

  /** Whether a point in the world is on the room side of the wall. */
  const inFront = (p) => (p.x - at.x) * n.x + (p.z - at.y) * n.z > 0.1;
  const dispose = () => root.dispose(false, true);
  return { mesh: sheet, inFront, dispose, stand: { x: at.x + n.x * 1.8, z: at.y + n.z * 1.8, yaw: Math.atan2(-n.x, -n.z) } };
}

/** What the board in the room says. `next` is the case about to be dispatched, or null. */
export function boardLines(next) {
  const head = [["CALL BOARD", RED, 72]];
  if (!next) return [...head, ["Next call: nothing up yet.", INK, 56], ["Build one, or draw one at random.", PENCIL, 44]];
  if (!next.custom) return [...head, ["Next call: drawn at random.", INK, 56]];
  const { conditions, age, gender, burn } = next.custom;
  const shown = conditions.slice(0, 4).map((k) => [CONDITION_META[k].name + (k === "thermalBurn" ? `, ${burn}%` : ""), BLUE, 50]);
  if (conditions.length > shown.length) shown.push([`and ${conditions.length - shown.length} more`, BLUE, 40]);
  return [...head, [`Next call: ${age} ${gender === "male" ? "M" : gender === "female" ? "F" : "patient"}`, INK, 56], ...shown];
}

const CSS = `
.px-board{position:fixed;inset:0;z-index:90;display:none;align-items:center;justify-content:center;background:#0e100ecc;padding:16px;box-sizing:border-box}
.px-board-sheet{display:flex;flex-direction:column;gap:10px;width:min(980px,100%);max-height:100%;box-sizing:border-box;padding:14px 18px 16px;
  background:${PAPER};color:${INK};border:10px solid #AEB4B8;border-radius:4px;box-shadow:0 18px 60px #000a;font:19px/1.25 ${HAND}}
.px-board h2{margin:0;font:700 34px/1 ${HAND};color:${RED}}
.px-board h3{margin:8px 0 4px;font:700 21px/1 ${HAND}}
.px-board-top,.px-board-row{display:flex;gap:8px;align-items:center;flex-wrap:wrap}
.px-board-top{justify-content:space-between}
.px-board-cols{display:grid;grid-template-columns:minmax(0,3fr) minmax(0,2fr);gap:18px;min-height:0;flex:1}
.px-board-col{overflow:auto;min-height:0;padding-right:6px}
@media (max-width:700px){.px-board-cols{display:block;overflow:auto}.px-board-col{overflow:visible}}
.px-board button,.px-board input{font:600 19px/1.2 ${HAND};color:${INK};background:#fff;border:1.5px solid #9AA0A6;border-radius:4px;padding:6px 11px}
.px-board button{cursor:pointer;text-align:left}
.px-board button:hover:not(:disabled){border-color:${INK}}
.px-board button:focus-visible,.px-board input:focus-visible{outline:3px solid ${BLUE};outline-offset:1px}
.px-board button[aria-pressed="true"],.px-board button.px-board-go{background:${BLUE};border-color:${BLUE};color:#fff}
.px-board button.px-board-go{margin-top:10px;align-self:flex-start}
.px-board button:disabled{opacity:.45;cursor:default}
.px-board-cat{display:flex;justify-content:space-between;width:100%;margin-top:4px}
.px-board-list{display:grid;grid-template-columns:repeat(auto-fill,minmax(230px,1fr));gap:4px;margin:4px 0 6px}
.px-board-list button{font-weight:500}
.px-board p{margin:4px 0;color:${PENCIL}}
`;

/**
 * home: the station's anchors (world.rooms.get). next: the loaded scenario about to be dispatched, or
 * null. onPick: what was chosen. onToggle(open): so the game holds while the board is being used.
 */
export function createCaseBoard({ scene, home, next = null, onPick, onToggle, signal }) {
  const board = hang(scene, home, boardLines(next));
  if (!document.getElementById("px-board-css")) document.head.append(Object.assign(document.createElement("style"), { id: "px-board-css", textContent: CSS }));
  const el = document.createElement("div");
  el.className = "px-board";
  el.dataset.callBoard = "1";
  document.body.append(el);
  let open = false, find = "", unfolded = new Set(), listScroll = 0;

  const make = (tag, props = {}, kids = []) => {
    const node = Object.assign(document.createElement(tag), props);
    node.append(...kids);
    return node;
  };
  const button = (text, onclick, props = {}) => make("button", { type: "button", textContent: text, onclick, ...props });

  function set(v) {
    if (open === v) return;
    open = v;
    el.style.display = v ? "flex" : "none";
    if (v) { document.exitPointerLock?.(); render(); el.querySelector("button")?.focus(); }
    else { el.replaceChildren(); scene.getEngine().getRenderingCanvas()?.focus(); }
    onToggle?.(v);
  }
  function pick(choice) { set(false); onPick(choice); }
  const toggle = (k) => {
    const i = written.conditions.indexOf(k);
    if (i < 0) written.conditions.push(k); else written.conditions.splice(i, 1);
    render(k);
  };

  function list() {
    const q = find.trim().toLowerCase();
    const out = [];
    let tier = null;
    for (const g of conditionGroups()) {
      const keys = q ? g.keys.filter((k) => `${CONDITION_META[k].name} ${g.category}`.toLowerCase().includes(q)) : g.keys;
      if (!keys.length) continue;
      if (g.tier !== tier) { tier = g.tier; out.push(make("h3", { textContent: tier === "emergent" ? "Emergent" : "Chronic / baseline", style: `color:${tier === "emergent" ? RED : BLUE}` })); }
      const id = `${g.tier}|${g.category}`, shown = !!q || unfolded.has(id);
      const chosen = g.keys.filter((k) => written.conditions.includes(k)).length;
      const head = button("", () => { if (unfolded.has(id)) unfolded.delete(id); else unfolded.add(id); render(id); }, { className: "px-board-cat" });
      head.append(make("span", { textContent: g.category }), make("span", { textContent: chosen ? `${chosen} selected` : String(keys.length) }));
      head.setAttribute("aria-expanded", String(shown));
      head.dataset.key = id;
      out.push(head);
      if (!shown) continue;
      out.push(make("div", { className: "px-board-list" }, keys.map((k) => {
        const b = button(CONDITION_META[k].name, () => toggle(k));
        b.setAttribute("aria-pressed", String(written.conditions.includes(k)));
        b.dataset.key = k;
        return b;
      })));
    }
    if (!out.length) out.push(make("p", { textContent: "Nothing by that name." }));
    return out;
  }

  function chosen() {
    const picked = written.conditions.length
      ? make("div", { className: "px-board-row" }, written.conditions.map((k) => button(`${CONDITION_META[k].name}  ✕`, () => toggle(k), { title: "Rub out" })))
      : make("p", { textContent: "Pick one or more conditions. An emergency can carry any number of chronic ones." });
    const age = make("input", { type: "number", min: 1, max: 105, value: written.age, style: "width:6em" });
    age.setAttribute("aria-label", "Age");
    age.oninput = () => { written.age = age.value; };
    age.onchange = () => { written.age = clampAge(age.value); age.value = written.age; };
    const genders = make("div", { className: "px-board-row" }, [["female", "F"], ["male", "M"], ["other", "Other"]].map(([k, n]) => {
      const b = button(n, () => { written.gender = k; render(`gender-${k}`); });
      b.setAttribute("aria-pressed", String(written.gender === k));
      b.dataset.key = `gender-${k}`;
      return b;
    }));
    const burnArea = [];
    if (written.conditions.includes("thermalBurn")) {
      const burn = make("input", { type: "number", min: 1, max: 100, value: written.burn, style: "width:6em" });
      burn.setAttribute("aria-label", "Burned area, percent of body surface");
      burn.oninput = () => { written.burn = burn.value; };
      burn.onchange = () => { written.burn = clampBurn(burn.value); burn.value = written.burn; };
      burnArea.push(make("h3", { textContent: "Burned area (% of body surface)" }), burn);
    }
    const go = button("Take this call", () => pick({ key: customKey(written) }), { className: "px-board-go", disabled: !written.conditions.length });
    go.dataset.go = "1";
    const random = make("div", { className: "px-board-row" }, [["any", "Any"], ["medical", "Medical"], ["trauma", "Trauma"]]
      .map(([k, n]) => { const b = button(n, () => pick({ random: k })); b.dataset.random = k; return b; }));
    const test = button("Test patient", () => pick({ key: "baseline" }), { title: "A healthy adult, for trying any treatment or device" });
    return [
      make("h3", { textContent: "This call" }), picked, ...burnArea,
      make("h3", { textContent: "Age" }), age,
      make("h3", { textContent: "Gender" }), genders,
      go,
      make("h3", { textContent: "Or a random one", style: `color:${RED}` }), random,
      make("p", { textContent: "Or nobody sick at all" }), test,
    ];
  }

  // The whole sheet is written again on a change; `focus` is the data-key to give the keyboard back to.
  function render(focus) {
    listScroll = el.querySelector("[data-list]")?.scrollTop ?? listScroll;
    const search = make("input", { type: "search", value: find, placeholder: "Search conditions" });
    search.setAttribute("aria-label", "Search conditions");
    const column = make("div", { className: "px-board-col" }, list());
    column.dataset.list = "1";
    search.oninput = () => { find = search.value; column.replaceChildren(...list()); };
    const top = make("div", { className: "px-board-top" }, [
      make("h2", { textContent: "Call board" }), search, button("Step back (Esc)", () => set(false)),
    ]);
    const cols = make("div", { className: "px-board-cols" }, [column, make("div", { className: "px-board-col" }, chosen())]);
    el.replaceChildren(make("div", { className: "px-board-sheet" }, [top, cols]));
    column.scrollTop = listScroll;
    if (focus) el.querySelector(`[data-key="${focus}"]`)?.focus();
  }

  // The game's own keys stay quiet while the board is up. Typing and pressing buttons still work:
  // stopping the event here does not stop what the field or button does with it.
  addEventListener("keydown", (e) => {
    if (!open) return;
    e.stopImmediatePropagation();
    if (e.code === "Escape") { e.preventDefault(); set(false); }
  }, { capture: true, signal });
  signal?.addEventListener("abort", () => { el.remove(); board.dispose(); });

  return { get open() { return open; }, set, mesh: board.mesh, inFront: board.inFront, stand: board.stand };
}
