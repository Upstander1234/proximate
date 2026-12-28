// interact.js: the interaction menu, in the style of ACE's for Arma. The key is
// HELD, not tapped: holding it opens a ring of labels around the crosshair for
// whatever is under it, the self key opens the self-interaction ring
// (yourself and the seat you are sitting in), the mouse moves onto a label, and
// LETTING GO of the key does that one thing. A label with a branch opens its
// children as soon as the mouse reaches it, so a siren mode is one hold and one
// slide away, not a hunt for a 5 cm button on the console.
//
// Nothing on the ring does a step for the player: every entry is one action the
// player's own hands would take, and an action that cannot be done right now
// keeps its place with its own reason instead of disappearing.
//
// The menu owns no game state. Providers hand it nodes:
//   { id, label, children?, run?, disabled?, reason? }
// label and children may be functions, so a node reads the live state when the
// ring opens rather than when the provider was registered. Children nest as deep
// as a provider needs: each open branch stacks its own children in a column one
// step further out, so a size inside a group inside the ring is still one slide.
// The patient's own actions come grouped, through ./medicalMenu.js.

import { ensureLook, FONT, INK } from "./look.js";

const Z = 20;
const RADIUS = 150;        // px from the crosshair to the root ring
const ROUND_MAX = 8;       // more entries than this overlap on a circle, so they open as two arcs
const ROW_GAP = 40;        // px between the rows of an arc
const ARC_IN = 24;         // px from the middle to the inner edge of an arc's end rows
const ARC_BOW = 100;       // px further out that the middle rows of an arc sit
const CHILD_GAP = 32;      // px between stacked children
const COL_GAP = 10;        // px from a branch to its children's column
const EDGE = 8;            // px kept clear of the window edge, so a deep column stays readable

// The pills themselves are styled by look.js (.px-pill); these place the parts.
const CSS = {
  wrap: `position:fixed;inset:0;z-index:${Z};font:15px ${FONT.body};color:${INK.text};pointer-events:none;display:none`,
  dot: `position:absolute;left:50%;top:50%;width:6px;height:6px;margin:-3px 0 0 -3px;background:${INK.vis};box-shadow:0 0 0 1px #000a`,
  caption: `position:absolute;left:50%;top:calc(50% + 24px);transform:translate(-50%,0);max-width:40vw;text-align:center;`
    + `font:500 14px/1.35 ${FONT.body};color:${INK.text};text-shadow:0 1px 3px #000,0 0 12px #000`,
};

const val = (v, ctx) => (typeof v === "function" ? v(ctx) : v);

/**
 * host: where the overlay goes (the page body by default).
 * signal: an AbortSignal that takes the listeners off again.
 * list: draw one column of large rows that drills into branches, for a finger on a
 *       phone or tablet, in place of the ring round the crosshair.
 */
export function createInteraction({ host = document.body, signal, list = false } = {}) {
  ensureLook();
  const wrap = document.createElement("div");
  wrap.style.cssText = CSS.wrap;
  const dot = document.createElement("div");
  dot.style.cssText = CSS.dot;
  const caption = document.createElement("div");
  caption.style.cssText = CSS.caption;
  caption.dataset.interactCaption = "1";   // what the ring is on, or why an entry cannot run
  wrap.append(dot, caption);
  // The list form: a scrolling column in the middle, clear of both thumbs.
  const column = list ? document.createElement("div") : null;
  if (column) {
    column.dataset.interactList = "1";
    column.style.cssText = "position:absolute;left:50%;top:50%;transform:translate(-50%,-50%);width:min(340px,88vw);max-height:78vh;"
      + "overflow-y:auto;overscroll-behavior:contain;touch-action:pan-y;pointer-events:auto;display:flex;flex-direction:column;gap:6px;padding:8px;"
      + "background:#0e100ee6;border:1px solid #30352F;border-radius:6px";
    caption.style.cssText = `font:500 14px/1.35 ${FONT.body};color:${INK.text};text-align:center;padding:2px 0 4px`;
    dot.style.display = "none";
    wrap.append(column);
  }
  host.append(wrap);

  const providers = [];
  // open: the key is down or the ring is pinned. held: the key is still down, so
  // letting go commits. path: the chain of open branches, outermost last.
  // moved: the mouse has been put on an entry since the ring opened or the key took it in hand.
  // grabbed: the key that is down took a pinned ring in hand, so a plain tap puts it away.
  const state = { open: false, held: false, moved: false, grabbed: false, ctx: null, nodes: [], path: [], kids: [], highlight: null, title: "" };
  const pills = [];

  function clear() {
    for (const p of pills) p.remove();
    pills.length = 0;
  }

  /** side: 0 centers the pill on x; 1 puts its left edge there, -1 its right edge. */
  function pillFor(node, x, y, side = 0) {
    const b = document.createElement("button");
    b.type = "button";
    b.dataset.interact = node.id;
    b.textContent = val(node.label, state.ctx);
    const disabled = !!val(node.disabled, state.ctx);
    b.className = "px-pill";
    b.style.left = `${x}px`; b.style.top = `${y}px`;
    b.style.transform = `translate(${side > 0 ? "0" : side < 0 ? "-100%" : "-50%"},-50%)`;
    if (disabled) b.dataset.off = "1";
    if (state.highlight === node) b.dataset.on = "1";
    if (node.children) b.dataset.branch = "1";
    // A finger has no hover: entering on touch would redraw the menu before the tap lands.
    b.addEventListener("pointerenter", (e) => { if (!column && e.pointerType !== "touch" && e.pointerType !== "pen") highlight(node); });
    b.addEventListener("click", () => commit(node));
    wrap.append(b);
    pills.push(b);
    return b;
  }

  const ROW = "position:static;transform:none;width:100%;min-height:46px;white-space:normal;flex:none;text-align:left";
  function row(node) {
    const b = pillFor(node, 0, 0);
    b.style.cssText = ROW;
    column.append(b);
    return b;
  }
  function extra(id, text, run) {
    const b = document.createElement("button");
    b.type = "button"; b.className = "px-pill"; b.dataset.interact = id; b.textContent = text;
    b.style.cssText = ROW + ";text-align:center";
    b.addEventListener("click", run);
    column.append(b);
    pills.push(b);
  }
  /** One level at a time: the root, or the children of the deepest open branch. */
  function drawList() {
    const open = state.path[state.path.length - 1];
    const nodes = open ? val(open.children, state.ctx) ?? [] : state.nodes;
    const depth = open ? (open._depth ?? 0) + 1 : 0;
    const h = state.highlight;
    const why = h && val(h.disabled, state.ctx) ? val(h.reason, state.ctx) : null;
    caption.textContent = why ?? (open ? val(open.label, state.ctx) : state.title);
    column.append(caption);
    for (const node of nodes) {
      node._depth = depth;
      if (h?.id === node.id) state.highlight = node;   // fresh objects each draw, matched by id
      row(node);
    }
    state.kids = open ? nodes : [];
    if (open) extra("menu_back", "Back", () => { state.path = state.path.slice(0, -1); state.highlight = null; draw(); });
    extra("menu_close", "Close", () => close());
  }

  /** An open column lies over some of the labels behind it: fade those right back, so no two read as one. */
  function fade(column) {
    const on = column.map((p) => p.getBoundingClientRect?.()).filter(Boolean);
    for (const p of pills) {
      if (column.includes(p) || state.path.some((x) => x.id === p.dataset.interact)) continue;
      const r = p.getBoundingClientRect?.();
      if (r && on.some((c) => r.left < c.right && c.left < r.right && r.top < c.bottom && c.top < r.bottom)) p.style.opacity = "0.12";
    }
  }

  function draw() {
    clear();
    if (column) { drawList(); return; }
    const W = wrap.clientWidth, H = wrap.clientHeight, cx = W / 2, cy = H / 2;
    const n = state.nodes.length;
    // _at is where a branch's children hang from: its outer edge, its row and which way is out.
    const place = (node, x, y, side, dir) => {
      const w = pillFor(node, x, y, side).offsetWidth || 0;
      node._at = { x: x + (side ? side * w : dir * w / 2), y, dir };
    };
    // The entries start at the top and go clockwise, so the first action is where
    // the eye already is: round a circle when they fit on one, else down the right
    // arc and up the left, where no label covers another.
    let below = 24;
    if (n <= ROUND_MAX) {
      state.nodes.forEach((node, i) => {
        const a = -Math.PI / 2 + (i * 2 * Math.PI) / Math.max(1, n);
        node._depth = 0;
        place(node, cx + Math.cos(a) * RADIUS, cy + Math.sin(a) * RADIUS, 0, Math.sign(Math.cos(a)) || 1);
      });
    } else {
      const half = Math.ceil(n / 2);
      // Placed in ring order, whichever arc an entry is on, so labels() reads clockwise.
      state.nodes.forEach((node, k) => {
        const dir = k < half ? 1 : -1;
        const count = dir > 0 ? half : n - half;
        const i = dir > 0 ? k : n - 1 - k; // row from the top: the left arc is filled upward
        const mid = (count - 1) / 2;
        const t = mid ? (i - mid) / mid : 0;
        node._depth = 0;
        place(node, cx + dir * (ARC_IN + ARC_BOW * Math.sqrt(1 - 0.9 * t * t)), cy + (i - mid) * ROW_GAP, dir, dir);
      });
      below = ((half - 1) / 2) * ROW_GAP + 28;
    }
    caption.style.top = `calc(50% + ${below}px)`; // under the arcs, so a long reason is not covered
    // Children stack outward from the branch they hang from, away from the
    // crosshair, so the mouse keeps moving in one direction to reach them. A
    // column that would run off the window stops at the edge and lies over the one
    // before it, which is cramped but still reachable.
    const shown = [];
    for (let level = 0; level < state.path.length; level++) {
      const ex = state.path[level];
      if (!ex._at) break;
      const kids = val(ex.children, state.ctx) ?? [];
      const { dir } = ex._at;
      const x = ex._at.x + dir * COL_GAP;
      const tall = (kids.length - 1) * CHILD_GAP;
      const top = Math.max(20, Math.min(ex._at.y - tall / 2, H - 20 - tall));
      const column = [];
      kids.forEach((k, i) => {
        const y = top + i * CHILD_GAP;
        k._depth = (ex._depth ?? 0) + 1;
        // children may be a function, so each draw hands back fresh objects: carry
        // the open chain and the highlight over to them by id, or the pill the mouse
        // is on loses its highlight and a deeper branch stops drawing.
        if (state.highlight?.id === k.id) state.highlight = k;
        const at = state.path.findIndex((x2) => x2.id === k.id);
        if (at > level) state.path[at] = k;
        place(k, x, y, dir, dir);
        column.push(pills[pills.length - 1]);
      });
      // Now that the column's width is known, pull it back inside the window.
      const wide = Math.max(0, ...column.map((p) => p.offsetWidth || 0));
      const over = dir > 0 ? x + wide - (W - EDGE) : EDGE - (x - wide);
      if (over > 0 && wide) {
        column.forEach((p) => { p.style.left = `${x - dir * over}px`; });
        for (const k of kids) k._at.x -= dir * over;
      }
      fade(column);
      shown.push(...kids);
    }
    state.kids = shown;
    const h = state.highlight;
    const why = h && val(h.disabled, state.ctx) ? val(h.reason, state.ctx) : null;
    caption.textContent = why ?? state.title;
  }

  function highlight(node) {
    state.moved = true;
    // Reaching a branch opens it under whatever it hangs from; reaching a leaf
    // closes anything deeper than it but leaves its own siblings up.
    const path = state.path.slice(0, node._depth ?? 0);
    if (node.children) path.push(node);
    // The pill the mouse is already on: draw() replaces every button, and the fresh
    // one under a still mouse gets its own pointerenter, so redrawing for it would
    // rebuild the ring over and over and swap the button out between a press and
    // its release, which loses the click on a pinned ring.
    const same = state.highlight?.id === node.id && path.length === state.path.length && path.every((p, i) => p.id === state.path[i]?.id);
    state.highlight = node;
    state.path = path;
    if (!same) draw();
  }

  /** Do this one thing, if it can be done. A branch only opens. */
  function commit(node) {
    if (!node) { close(); return false; }
    if (val(node.disabled, state.ctx)) { state.highlight = node; draw(); return false; }
    if (node.children) { highlight(node); return false; }
    const ctx = state.ctx;
    close();
    node.run?.(ctx);
    return true;
  }

  /**
   * The key went down. ctx reaches every provider and every label, so it carries
   * whatever the game knows about what is under the crosshair. Returns false, and
   * shows nothing, when there is nothing here to do.
   *
   * held false pins the ring open without a key down, so a key coming up commits
   * nothing until the mouse has been put on an entry; at is the chain of ids from
   * the ring down to an entry to come back to, with its branches open and the
   * entry marked (../ui/medicalMenu.js reopens that way).
   */
  function open(ctx = {}, title = "", { held = true, at = [] } = {}) {
    const nodes = [];
    for (const p of providers) {
      try { nodes.push(...(p(ctx) ?? [])); } catch { /* a provider that throws offers nothing */ }
    }
    if (!nodes.length) return false;
    state.open = true; state.held = held; state.ctx = ctx; state.nodes = nodes;
    state.moved = false; state.grabbed = false;
    state.path = []; state.kids = []; state.highlight = null; state.title = title;
    // As far down the chain as is still there to be taken: an entry that has gone or
    // cannot be done now leaves the mark on the branch it was in.
    let level = nodes;
    for (let depth = 0; depth < at.length; depth++) {
      const node = level.find((x) => x.id === at[depth]);
      if (!node || val(node.disabled, ctx)) break;
      node._depth = depth;
      state.highlight = node;
      if (!node.children) break;
      state.path.push(node);
      level = val(node.children, ctx) ?? [];
    }
    wrap.style.display = "block";
    if (document.pointerLockElement) document.exitPointerLock();
    draw();
    return true;
  }

  /** The key went down on a pinned ring: it is in hand again, as if just opened. */
  function grab() {
    if (!state.open) return false;
    state.held = true; state.grabbed = true; state.moved = false;
    return true;
  }

  /**
   * The key came back up: do whatever the mouse was put on. Letting go over
   * nothing, or over a branch, leaves the ring pinned so the player can still
   * reach a child. A tap of the key on a pinned ring, or Escape, closes it.
   */
  function release() {
    if (!state.open) return false;
    state.held = false;
    if (!state.moved) { if (state.grabbed) close(); return false; }
    const h = state.highlight;
    if (h && !h.children) return commit(h);
    return false;
  }

  // A controller (./gamepad.js) has no pointer: it steps the mark along the entries of one
  // level, goes into a branch, and backs out again.
  const depthOf = () => (column ? state.path.length : state.highlight?._depth ?? 0);
  function level() {
    const depth = depthOf();
    return depth ? val(state.path[depth - 1]?.children, state.ctx) ?? [] : state.nodes;
  }
  function mark(node, depth) {
    node._depth = depth;
    // The list form drills into a branch on highlight, so only the mark moves there.
    if (column) { state.highlight = node; draw(); } else highlight(node);
  }
  function step(dir) {
    if (!state.open) return;
    const nodes = level(), depth = depthOf();
    if (!nodes.length) return;
    const i = nodes.findIndex((n) => n.id === state.highlight?.id);
    const next = i < 0 ? (dir > 0 ? 0 : nodes.length - 1) : (i + dir + nodes.length) % nodes.length;
    mark(nodes[next], depth);
  }
  function confirm() {
    if (!state.open) return false;
    const h = state.highlight;
    if (!h) { step(1); return false; }
    if (!h.children || val(h.disabled, state.ctx)) return commit(h);
    const depth = (h._depth ?? depthOf()) + 1;
    highlight(h);
    const first = (val(h.children, state.ctx) ?? [])[0];
    if (first) mark(first, depth);
    return false;
  }
  function back() {
    if (!state.open) return;
    const depth = depthOf();
    const parent = depth ? state.path[depth - 1] : null;
    if (!parent) { close(); return; }
    state.path = state.path.slice(0, depth - 1);
    mark(parent, depth - 1);
  }

  function close() {
    state.open = false; state.held = false; state.path = []; state.kids = []; state.highlight = null;
    clear();
    wrap.style.display = "none";
  }

  const onKey = (e) => { if (e.key === "Escape" && state.open) { e.preventDefault(); close(); } };
  addEventListener("keydown", onKey, signal ? { signal } : undefined);
  addEventListener("resize", () => { if (state.open) draw(); }, signal ? { signal } : undefined);

  return {
    addProvider: (fn) => { providers.push(fn); return fn; },
    open, grab, release, close, step, confirm, back,
    get isOpen() { return state.open; },
    get isHeld() { return state.held; },
    /** Labels now on screen, in ring order then children: for checks and the HUD. */
    labels: () => pills.map((p) => p.textContent.replace(/ {2}>$/, "")),
    /** Put the mouse on the entry whose label starts with `text` (checks only). */
    hover: (text) => {
      const all = [...state.nodes, ...(state.kids ?? [])];   // every level now open
      const node = all.find((x) => String(val(x.label, state.ctx)).toLowerCase().startsWith(text.toLowerCase()));
      if (node) highlight(node);
      return !!node;
    },
    get highlighted() { const h = state.highlight; return h ? String(val(h.label, state.ctx)) : null; },
    dispose() { close(); wrap.remove(); },
  };
}
