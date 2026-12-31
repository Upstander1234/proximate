// verifySmallFixes3.mjs: small first-call fixes that can be checked in Node.
//   W006 walking and driving stutter: the fixed-step traffic and truck updates no longer allocate
//        per step, so the garbage collector stops hitching the shared frame loop
//   W017 kit bags: a rounded body, lid and zipper, straps, handle and a medical cross
//        (src/sim3d/equipment/kitBagShape.js)
//   W008 on-screen hints on the first call: click the view to look, and P to answer the call
//        (src/sim3d/ui/firstHints.js), plus the call3d handoff patch and workflow.
//   node src/scripts/verifySmallFixes3.mjs
import { readFileSync, existsSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";
import { createTraffic, sampleAt, sampleAtInto } from "../sim3d/traffic/traffic.js";
import { SLICE_MAP } from "../sim3d/world/maps/sliceMap.js";
import { mulberry32 } from "../mapGraph.js";
import { BAG_LOOK, bagParts, bagTop } from "../sim3d/equipment/kitBagShape.js";
import { HINT_TEXT, hintLines, createFirstHints, resetFirstHints, HINTS_SEEN } from "../sim3d/ui/firstHints.js";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..", "..");
const src = (rel) => readFileSync(join(ROOT, rel), "utf8");

let pass = 0, fail = 0;
const check = (n, ok, info = "") => { ok ? pass++ : fail++; console.log(`${ok ? "PASS" : "FAIL"} ${n}${info ? "  " + info : ""}`); };

// ---- W006: the fixed-step update loops do not allocate per step ------------------------------
{
  // A sample written into a caller's object gives the same numbers as a fresh one.
  const poly = { pts: [{ x: 0, y: 0, s: 0 }, { x: 10, y: 0, s: 10 }, { x: 10, y: 10, s: 20 }] };
  const fresh = sampleAt(poly, 5), out = { x: 0, y: 0, ux: 0, uy: 0 };
  const same = sampleAtInto(poly, 5, out);
  check("sampleAtInto writes the same sample as sampleAt", same === out && out.x === fresh.x && out.y === fresh.y
    && out.ux === fresh.ux && out.uy === fresh.uy, JSON.stringify(out));

  // Stepping traffic reuses its sample slots, obstacle result and history slots instead of
  // building new objects every step.
  const T = createTraffic(SLICE_MAP, { signals: [] }, { rng: mulberry32(3), count: 8, hour: 14, avoid: ["st"] });
  const amb = { x: 0, y: 0, vx: 0, vy: 0, len: 7, sirenOn: false };
  T.step(1 / 60, 0, amb);
  check("traffic starts with cars", T.cars.length > 0, String(T.cars.length));
  const look1 = T.cars.map((c) => [...(c.look ?? [])]);
  const obs1 = T.cars.map((c) => c.obs);
  const slots = new Map(T.cars.map((c) => [c, new Set()]));
  const seenEntries = new Map(T.cars.map((c) => [c, 0]));
  for (let i = 1; i <= 480; i++) {
    T.step(1 / 60, i / 60, i % 2 ? amb : null);
    for (const c of T.cars) {
      seenEntries.set(c, seenEntries.get(c) + c.hist.length);
      for (const h of c.hist) slots.get(c).add(h);
    }
  }
  check("every car has its look-ahead samples", T.cars.every((c) => (c.look ?? []).length === 30));
  check("look-ahead sample objects are reused every step",
    T.cars.every((c, i) => c.look.length === look1[i].length && c.look.every((p, k) => p === look1[i][k])));
  check("the obstacle result object is reused every step", T.cars.every((c, i) => c.obs === obs1[i]));
  const mostSlots = Math.max(...[...slots.values()].map((s) => s.size));
  const leastSeen = Math.min(...seenEntries.values());
  check("the history slots are reused instead of allocated every step", mostSlots <= 130 && leastSeen > mostSlots * 3,
    `max ${mostSlots} objects, ${leastSeen} history entries seen per car over 480 steps`);

  // The truck step: no temporaries created inside the fixed 60 Hz update.
  const rv = src("src/sim3d/vehicle/raycastVehicle.js");
  const m = rv.match(/function step\(dt\) \{([\s\S]*?)\n  \}\n\n  return \{/);
  const stepBody = m?.[1] ?? "";
  const allocs = [/new\s+(Vector3|Quaternion|Matrix)\b/, /\.clone\(/, /\.scale\(/, /\.subtract\(/, /\{\s*collideWith/,
    /body\.getLinearVelocity\(/, /body\.getAngularVelocity\(/, /rotationAbout\(/]
    .filter((re) => re.test(stepBody)).map(String);
  check("the truck step body is found", stepBody.length > 0, String(stepBody.length));
  check("the truck step allocates nothing per fixed step", stepBody.length > 0 && allocs.length === 0, allocs.join(" "));
  check("the truck step reads velocity into scratch vectors",
    /getLinearVelocityToRef\(v\)/.test(stepBody) && /getAngularVelocityToRef\(omega\)/.test(stepBody)
    && /TransformCoordinatesToRef/.test(stepBody) && /CrossToRef/.test(stepBody) && /RotationAxisToRef/.test(stepBody));
  check("the truck speed getters read into scratch vectors too",
    /speed: \(\) => \{ body\.getLinearVelocityToRef\(S\.v\)/.test(rv)
    && !/forwardSpeed: \(\) => Vector3\.Dot\(body\.getLinearVelocity\(\)/.test(rv));
}

// ---- W017: kit bags look like medical bags -----------------------------------------------
{
  const look = (hex) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
  for (const kind of ["trauma", "airway", "drug"]) {
    const parts = bagParts(kind), B = BAG_LOOK[kind].body;
    const body = parts.find((p) => p.role === "body");
    const straps = parts.filter((p) => p.role === "strap");
    const handles = parts.filter((p) => p.role === "handle");
    const cross = parts.filter((p) => p.role === "cross");
    check(`${kind}: the body is a rounded capsule`, body?.shape === "capsule" && body.radius > 0.1
      && Math.abs(body.radius - Math.min(B.height, B.depth) / 2) < 1e-6);
    check(`${kind}: the body is the bag's own colour`, body?.color === BAG_LOOK[kind].color);
    const [r, g, b] = look(BAG_LOOK[kind].color);
    const medical = kind === "trauma" ? r > g && r > b : kind === "airway" ? g > r && g > b : r > g && g > b;
    check(`${kind}: the colour reads as a medical bag (${kind})`, medical, BAG_LOOK[kind].color);
    check(`${kind}: two webbing straps round the body`, straps.length === 2
      && straps.every((p) => p.shape === "box" && p.size.height >= B.height && p.size.depth >= B.depth));
    check(`${kind}: a grab handle stands above the body`, handles.length >= 3
      && handles.some((p) => p.name === "handle_grip") && bagTop(kind) > B.height + 0.08, bagTop(kind).toFixed(3));
    check(`${kind}: a white medical cross on the front`, cross.length === 2
      && cross.every((p) => p.color === cross[0].color && p.at[2] > B.depth / 2)
      && cross[0].size.width > cross[0].size.height && cross[1].size.height > cross[1].size.width);
    const inside = parts.every((p) => Math.abs(p.at[0]) <= B.width / 2 + 1e-6 && p.at[1] >= 0
      && Math.abs(p.at[2]) <= B.depth / 2 + 0.02 && (p.shape === "capsule" ? p.height <= B.width + 1e-6 : true));
    check(`${kind}: every part sits within the bag's footprint`, inside);
  }
  const kb = src("src/sim3d/equipment/kitBag.js");
  check("kitBag builds its meshes from the shape list", /import \{ BAG_LOOK, bagParts \} from "\.\/kitBagShape\.js"/.test(kb)
    && /for \(const p of bagParts\(kind\)\)/.test(kb) && /CreateCapsule/.test(kb) && /export \{ BAG_LOOK \}/.test(kb));
}

// ---- W008: first-call hints --------------------------------------------------------------
{
  check("the look hint says to click the view", /click/i.test(HINT_TEXT.lookMouse) && /look/i.test(HINT_TEXT.lookMouse));
  check("the answer hint names P and the call", /^Press P/.test(HINT_TEXT.answer) && /call/i.test(HINT_TEXT.answer));
  const two = hintLines({ touch: false, looked: false, answered: false, busy: false });
  check("a new desktop player sees both hints", two.length === 2 && two[0] === HINT_TEXT.lookMouse && two[1] === HINT_TEXT.answer);
  check("no hint while a panel or menu is up", hintLines({ busy: true }).length === 0);
  check("the look hint goes once the player has clicked", JSON.stringify(hintLines({ looked: true })) === JSON.stringify([HINT_TEXT.answer]));
  check("the answer hint goes once the call has come in", JSON.stringify(hintLines({ answered: true })) === JSON.stringify([HINT_TEXT.lookMouse]));
  check("no hints once both are used", hintLines({ looked: true, answered: true }).length === 0);
  const touch = hintLines({ touch: true });
  check("touch sees drag to look and no P hint", touch.length === 1 && touch[0] === HINT_TEXT.lookTouch);

  // The card itself, on a small fake DOM.
  const el = (tag) => {
    const e = {
      tag, style: { cssText: "" }, dataset: {}, children: [], textContent: "", parent: null, isConnected: true, on: {},
      append(...c) { for (const x of c) { x.parent = e; e.children.push(x); } },
      remove() { const p = e.parent; if (p) p.children.splice(p.children.indexOf(e), 1); e.parent = null; },
      addEventListener(type, fn) { (e.on[type] ??= []).push(fn); },
      removeEventListener(type, fn) { e.on[type] = (e.on[type] ?? []).filter((f) => f !== fn); },
    };
    return e;
  };
  const doc = { body: el("body"), head: el("head"), createElement: el, querySelector: () => null };
  const canvas = el("canvas");
  resetFirstHints();
  const card = createFirstHints({ canvas, parent: doc.body, doc });
  const shown = doc.body.children.find((c) => c.dataset.firstHints === "1");
  check("the hint card is added to the page hidden", !!shown && /display:none/.test(shown.style.cssText));
  card.update({ touch: false, answered: false, busy: false });
  check("the card shows both lines on the first call", shown.style.display === "block"
    && shown.textContent === `${HINT_TEXT.lookMouse}\n${HINT_TEXT.answer}`, JSON.stringify(shown.textContent));
  check("the card never takes the pointer", /pointer-events:none/.test(shown.style.cssText));
  for (const fn of canvas.on.pointerdown ?? []) fn();
  card.update({ touch: false, answered: false, busy: false });
  check("a click on the view removes only the look hint", shown.textContent === HINT_TEXT.answer, JSON.stringify(shown.textContent));
  card.update({ touch: false, answered: true, busy: false });
  check("the call coming in hides the card", shown.style.display === "none" && shown.textContent === "");
  card.update({ touch: false, answered: true, busy: false });
  check("the used hints stay hidden on a later call", shown.style.display === "none" && HINTS_SEEN.looked && HINTS_SEEN.answered);
  card.dispose();
  check("dispose removes the card and the view listener", !doc.body.children.includes(shown) && (canvas.on.pointerdown ?? []).length === 0);

  // The call3d patch and workflow shipped for the runner.
  const patchFile = join(ROOT, "handoff-small-fixes-3/hook-edits-call3d.patch");
  const flowFile = join(ROOT, ".github/workflows/apply-small-fixes-3-wiring.yml");
  check("a small call3d patch and its workflow are shipped", existsSync(patchFile) && existsSync(flowFile));
  if (existsSync(patchFile)) {
    const p = readFileSync(patchFile, "utf8");
    check("the patch imports the hints and puts them on the call", /import \{ createFirstHints \} from "\.\.\/ui\/firstHints\.js"/.test(p)
      && /const firstHints = createFirstHints\(\{ canvas \}\)/.test(p));
    check("the patch updates the hints with the call state", /firstHints\.update\(\{/.test(p)
      && /answered: !call \|\| call\.state\.phase !== "available"/.test(p) && /firstHints\.dispose\(\)/.test(p));
    check("the patch removes the partner steering allocation per step",
      /const partnerAxis = new Vector3\(0, 0, 1\), partnerDir = new Vector3\(\)/.test(p)
      && /Vector3\.TransformNormalToRef\(partnerAxis, chassis\.computeWorldMatrix\(true\), partnerDir\)/.test(p));
  }
  if (existsSync(flowFile)) {
    const f = readFileSync(flowFile, "utf8");
    check("the workflow applies the patch on fix/small-fixes-3 and commits it",
      /handoff-small-fixes-3\/hook-edits-call3d\.patch/.test(f) && /ref: fix\/small-fixes-3/.test(f)
      && /git apply/.test(f) && /git push/.test(f));
  }
}

// ---- Docs ----------------------------------------------------------------------------------
{
  const features = src("FEATURES.md"), wishlist = src("WISHLIST.md");
  check("FEATURES names W006, W017 and W008", ["W006", "W017", "W008"].every((id) => new RegExp(id).test(features)));
  check("WISHLIST no longer lists the three finished items",
    !/Walking and driving can stutter\./.test(wishlist) && !/No on screen hint to click to look/.test(wishlist)
    && !/Kit bags are plain boxes\./.test(wishlist));
}

console.log(`${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
