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
// The patient's own actions come sorted by body part, through ./medicalMenu.js.
//
// A node with an anchor() ({x, y} in window px) is drawn as a dot at that place instead of
// a label on the ring, and then everything without one lines up in a row near the bottom.
// Reaching a dot opens its column beside it.

import { ensureLook, FONT, INK } from "./look.js";
import { spreadBoxes } from "./ringSpread.js";

const Z = 20;
const RADIUS = 150;        // px from the crosshair to the root ring
const CHILD_GAP = 30;      // px between stacked children
const COL_GAP = 120;       // px from a branch to its children's column
const EDGE = 90;           // px kept clear of the window edge, so a deep column stays readable
const DOT = 26;            // px across a dot's target
const DOT_EDGE = 28;       // px a dot is kept in from the window edge
const ROW_AT = 0.76;       // how far down the window the row of other entries sits
const DWELL_MS = 160;      // a mouse crossing another dot must rest on it to switch menus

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
 * onClosed: called once each time an open ring closes, after the entry's run has
 *           finished, so the caller can take the mouse back for looking around.
 */
export function createInteraction({ host = document.body, signal, list = false, onClosed = null } = {}) {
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

  let dwell = null, follow = null;
  const stopDwell = () => { if (dwell !== null) { clearTimeout(dwell); dwell = null; } };

  function pillFor(node, x, y) {
    const b = document.createElement("button");
    b.type = "button";
    b.dataset.interact = node.id;
    const isDot = !column && !!node._dot;
    if (isDot) {
      const name = document.createElement("span");
      name.textContent = val(node.label, state.ctx);
      b.append(name);
      b.setAttribute?.("aria-label", val(node.label, state.ctx));
    } else b.textContent = val(node.label, state.ctx);
    const disabled = !!val(node.disabled, state.ctx);
    b.className = isDot ? "px-dot" : "px-pill";
    b.style.left = `${x}px`; b.style.top = `${y}px`;
    if (disabled) b.dataset.off = "1";
    // An open dot stays lit while the mouse is down its own column.
    if (state.highlight === node || (isDot && state.path[0]?.id === node.id)) b.dataset.on = "1";
    if (node.children && !isDot) b.dataset.branch = "1";
    // A finger has no hover: entering on touch would redraw the menu before the tap lands.
    b.addEventListener("pointerenter", (e) => {
      if (column || e.pointerType === "touch" || e.pointerType === "pen") return;
      stopDwell();
      const open = state.path[0];
      if (!isDot || !open || open.id === node.id) { highlight(node); return; }
      // On the way down a column the mouse may cross another dot. Until it rests there,
      // letting go of the key must not take what it has just left.
      state.highlight = null;
      dwell = setTimeout(() => { dwell = null; if (state.open) highlight(node); }, DWELL_MS);
    });
    b.addEventListener("pointerleave", stopDwell);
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

  // The root labels sit on a circle, so the wide ones near the horizontal axis land on their
  // neighbours (./ringSpread.js). A moved label takes its node's new place, so a branch still
  // opens from where the label is.
  function spreadRoot(nodes, els) {
    const boxes = nodes.map((node, i) => ({ x: node._at.x, y: node._at.y, w: els[i].offsetWidth, h: els[i].offsetHeight }));
    spreadBoxes(boxes);
    nodes.forEach((node, i) => {
      node._at.x = boxes[i].x; node._at.y = boxes[i].y;
      els[i].style.left = `${boxes[i].x}px`; els[i].style.top = `${boxes[i].y}px`;
    });
  }

  // ---- dots ----------------------------------------------------------------------------------
  const widthOf = (el) => el.offsetWidth || 0;
  const clamp = (v, lo, hi) => Math.max(lo, Math.min(Math.max(lo, hi), v));
  const anchorOf = (node) => node.anchor?.(state.ctx) ?? null;
  const rowY = () => wrap.clientHeight * ROW_AT;

  /** Where the dots go now: each on its part, held inside the window and clear of each other. */
  function dotSpots(nodes) {
    const boxes = nodes.map((node) => {
      const at = anchorOf(node) ?? { x: wrap.clientWidth / 2, y: wrap.clientHeight / 2 };
      return { x: clamp(at.x, DOT_EDGE, wrap.clientWidth - DOT_EDGE), y: clamp(at.y, DOT_EDGE, rowY() - 50), w: DOT, h: DOT };
    });
    return spreadBoxes(boxes, 4);
  }

  /** The other entries, side by side near the bottom, on more lines when one will not hold them. */
  function drawRow(nodes) {
    const els = nodes.map((node) => pillFor(node, 0, 0));
    const max = wrap.clientWidth * 0.8, gap = 10;
    const lines = [[]];
    let width = 0;
    els.forEach((el, i) => {
      const w = widthOf(el) + 24;   // room for the branch arrow and the space between
      if (width + w > max && lines.at(-1).length) { lines.push([]); width = 0; }
      lines.at(-1).push(i); width += w + gap;
    });
    lines.forEach((line, n) => {
      const total = line.reduce((sum, i) => sum + widthOf(els[i]), 0) + gap * (line.length - 1);
      let x = wrap.clientWidth / 2 - total / 2;
      const y = rowY() + (n - (lines.length - 1) / 2) * (CHILD_GAP + 6);
      for (const i of line) {
        const node = nodes[i], w = widthOf(els[i]);
        node._at = { x: x + w / 2, y };
        els[i].style.left = `${node._at.x}px`; els[i].style.top = `${y}px`;
        x += w + gap;
      }
    });
  }

  /**
   * One open branch's column, all one width. `from` is the dot or the row pill it hangs off
   * for the first column, and the column before it (with its pill) for a deeper one.
   */
  function drawColumn(kids, from, dots) {
    const els = kids.map((k) => pillFor(k, 0, 0));
    const w = Math.max(0, ...els.map(widthOf)) + 16, h = kids.length * CHILD_GAP;
    const W = wrap.clientWidth, H = wrap.clientHeight;
    const fit = (x, y) => ({ x: clamp(x, 8, W - w - 8), y: clamp(y, 8, H - h - 8), w, h });
    let box;
    if (from.box) {
      // A deeper column goes on the same way as the one before, or turns back at the edge.
      const right = from.box.x + from.box.w + 6, left = from.box.x - 6 - w;
      const goRight = from.dir > 0 ? right + w <= W - 8 || left < 8 : left < 8;
      box = fit(goRight ? right : left, from.pill.y - h / 2);
      box.dir = goRight ? 1 : -1;
    } else if (from.dot) {
      const p = from.dot, out = p.x >= from.middle ? 1 : -1, gap = DOT / 2 + 6;
      const side = (d) => ({ ...fit(d > 0 ? p.x + gap : p.x - gap - w, p.y - h / 2), dir: d });
      // Past the last dot on either side, for when every place next to this one hides some.
      const past = (d) => ({ ...fit(d > 0 ? Math.max(...dots.map((q) => q.x)) + gap : Math.min(...dots.map((q) => q.x)) - gap - w, p.y - h / 2), dir: d });
      const places = [side(out), side(-out), { ...fit(p.x - w / 2, p.y + gap), dir: out }, { ...fit(p.x - w / 2, p.y - gap - h), dir: out },
        past(out), past(-out)];
      // Cover as few dots as can be, and never the one it hangs from.
      const covered = (b) => dots.reduce((n, d) => {
        const under = d.x > b.x - DOT / 2 && d.x < b.x + b.w + DOT / 2 && d.y > b.y - DOT / 2 && d.y < b.y + b.h + DOT / 2;
        return n + (under ? (d.x === p.x && d.y === p.y ? 100 : 1) : 0);
      }, 0);
      box = places.reduce((best, b) => (covered(b) < covered(best) ? b : best));
    } else {
      box = { ...fit(from.pill.x - w / 2, from.pill.y - CHILD_GAP - h), dir: 1 };
    }
    kids.forEach((k, i) => {
      const y = box.y + (i + 0.5) * CHILD_GAP;
      k._at = { x: box.x + w / 2, y };
      els[i].style.width = `${w}px`;
      els[i].style.zIndex = "3";   // over any dot it does have to hide
      els[i].style.left = `${k._at.x}px`; els[i].style.top = `${y}px`;
    });
    return box;
  }

  function drawDots(dotNodes) {
    for (const n of state.nodes) { n._depth = 0; n._dot = false; }
    for (const n of dotNodes) n._dot = true;
    const spots = dotSpots(dotNodes);
    dotNodes.forEach((node, i) => {
      node._at = { x: spots[i].x, y: spots[i].y };
      node._anchored = anchorOf(node);
      pillFor(node, spots[i].x, spots[i].y);
    });
    drawRow(state.nodes.filter((n) => !n._dot));
    const middle = spots.reduce((sum, p) => sum + p.x, 0) / spots.length;
    const shown = [];
    let box = null;
    for (let level = 0; level < state.path.length; level++) {
      const ex = state.path[level];
      if (!ex._at) break;
      const kids = val(ex.children, state.ctx) ?? [];
      adopt(kids, level, ex);
      const from = box ? { box, dir: box.dir, pill: ex._at } : ex._dot ? { dot: ex._at, middle } : { pill: ex._at };
      box = drawColumn(kids, from, spots);
      shown.push(...kids);
    }
    state.kids = shown;
  }

  // children may be a function, so each draw hands back fresh objects: carry the open chain
  // and the highlight over to them by id, or the pill the mouse is on loses its highlight and
  // a deeper branch stops drawing.
  function adopt(kids, level, parent) {
    kids.forEach((k) => {
      k._depth = (parent._depth ?? 0) + 1;
      if (state.highlight?.id === k.id) state.highlight = k;
      const at = state.path.findIndex((x) => x.id === k.id);
      if (at > level) state.path[at] = k;
    });
  }

  /** The body can move under an open menu (the player steps, the patient shifts): follow it. */
  function track() {
    follow = null;
    if (!state.open || column) return;
    const moved = state.nodes.some((n) => {
      if (!n._dot || !n._anchored) return false;
      const at = anchorOf(n);
      return !!at && Math.hypot(at.x - n._anchored.x, at.y - n._anchored.y) > 10;
    });
    if (moved) draw();
    follow = globalThis.requestAnimationFrame?.(track) ?? null;
  }

  function say(dotMode) {
    const h = state.highlight;
    const why = h && val(h.disabled, state.ctx) ? val(h.reason, state.ctx) : null;
    caption.textContent = why ?? state.title;
    // Over the dots the crosshair and its caption would sit on the body: both make way.
    dot.style.display = dotMode ? "none" : "";
    caption.style.top = dotMode ? `${rowY() - CHILD_GAP - 14}px` : "calc(50% + 24px)";
  }

  function draw() {
    clear();
    if (column) { drawList(); return; }
    const dotNodes = state.nodes.filter((n) => anchorOf(n));
    if (dotNodes.length) { drawDots(dotNodes); say(true); return; }
    const cx = wrap.clientWidth / 2, cy = wrap.clientHeight / 2;
    const n = state.nodes.length;
    // The ring starts at the top and goes clockwise, so the first action is where
    // the eye already is.
    const rootPills = state.nodes.map((node, i) => {
      const a = -Math.PI / 2 + (i * 2 * Math.PI) / Math.max(1, n);
      node._depth = 0;
      node._at = { x: cx + Math.cos(a) * RADIUS, y: cy + Math.sin(a) * RADIUS, a };
      return pillFor(node, node._at.x, node._at.y);
    });
    spreadRoot(state.nodes, rootPills);
    // Children stack outward from the branch they hang from, away from the
    // crosshair, so the mouse keeps moving in one direction to reach them. A
    // column that would run off the window stops at the edge and shares the one
    // before it, which is cramped but still reachable.
    const shown = [];
    for (let level = 0; level < state.path.length; level++) {
      const ex = state.path[level];
      if (!ex._at) break;
      const kids = val(ex.children, state.ctx) ?? [];
      const dir = Math.sign(Math.cos(ex._at.a)) || 1;
      const x = Math.max(EDGE, Math.min(Math.max(EDGE, wrap.clientWidth - EDGE), ex._at.x + dir * COL_GAP));
      adopt(kids, level, ex);
      kids.forEach((k, i) => {
        const y = ex._at.y + (i - (kids.length - 1) / 2) * CHILD_GAP;
        k._at = { x, y, a: ex._at.a };
        pillFor(k, x, y);
      });
      shown.push(...kids);
    }
    state.kids = shown;
    say(false);
  }

  function highlight(node) {
    stopDwell();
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
    hide();
    node.run?.(ctx);
    onClosed?.();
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
    if (follow === null && nodes.some((n) => n._dot)) follow = globalThis.requestAnimationFrame?.(track) ?? null;
    return true;
  }

  /** The key went down on a pinned ring: it is in hand again, as if just opened. */
  function grab() {
    if (!state.open) return false;
    state.held = true; state.grabbed = true; state.moved = false;
    return true;
  }

  /**
   * The key came back up: do whatever the mouse was put on. Letting go over a
   * branch leaves the ring pinned so the player can still reach a child. Letting
   * go with nothing on the mouse closes the ring: it was held for nothing. A tap
   * of the key on a pinned ring, or Escape, closes it too.
   */
  function release() {
    if (!state.open) return false;
    const wasHeld = state.held;
    state.held = false;
    if (!state.moved) { if (wasHeld || state.grabbed) close(); return false; }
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

  function hide() {
    const wasOpen = state.open;
    stopDwell();
    if (follow !== null) { globalThis.cancelAnimationFrame?.(follow); follow = null; }
    state.open = false; state.held = false; state.path = []; state.kids = []; state.highlight = null;
    clear();
    wrap.style.display = "none";
    return wasOpen;
  }

  function close() {
    if (hide()) onClosed?.();
  }

  const onKey = (e) => { if (e.key === "Escape" && state.open) { e.preventDefault(); close(); } };
  addEventListener("keydown", onKey, signal ? { signal } : undefined);
  addEventListener("resize", () => { if (state.open) draw(); }, signal ? { signal } : undefined);

  return {
    addProvider: (fn) => { providers.push(fn); return fn; },
    open, grab, release, close, step, confirm, back,
    get isOpen() { return state.open; },
    get isHeld() { return state.held; },
    /** Labels now on screen, root entries then children: for checks and the HUD. */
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
