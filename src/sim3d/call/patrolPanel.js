// patrolPanel.js: the "Police actions" panel for the 3D call view (wishlist W191). An officer can
// approach, question, warn, cite, arrest or release, see the plain result and read the log. It
// drives patrolActions.js (dispatch/police/patrolActions.js) and draws in the shared overlay look.
// Pure DOM, no Babylon, so a node check can drive it with a small fake document.
import { ensureLook, FONT, INK } from "../ui/look.js";
import { PATROL_ACTION_LABELS } from "../../dispatch/police/patrolActions.js";

const ORDER = ["approach", "question", "warn", "cite", "arrest", "release"];

export function createPatrolActionsPanel({ actions, mount = document.body, signal, onClose = () => {} }) {
  ensureLook();
  const scrim = document.createElement("div");
  scrim.className = "px-scrim";
  scrim.dataset.patrolPanel = "";
  const panel = document.createElement("div");
  panel.className = "px-panel";
  panel.style.cssText = "padding:20px 22px;width:min(560px,94vw);max-height:88vh;overflow:auto;box-sizing:border-box";
  scrim.append(panel);
  mount.append(scrim);
  let open = false;
  let result = "";

  const el = (tag, cls, text) => {
    const n = document.createElement(tag);
    if (cls) n.className = cls;
    if (text != null) n.textContent = text;
    return n;
  };
  const line = (text, opts = {}) => {
    const n = el("div", opts.cls ?? "", text);
    if (opts.data) for (const [k, v] of Object.entries(opts.data)) n.dataset[k] = v;
    n.style.cssText = opts.style ?? `font:500 12.5px ${FONT.mono};color:${INK.dim};padding:2px 0`;
    return n;
  };

  function draw() {
    panel.replaceChildren(el("div", "px-head", "Police actions"));
    const intro = el("div", null, "Run a police contact on this call. Each action gives a plain result and goes on the call record.");
    intro.style.cssText = `margin:8px 0 12px;color:${INK.dim}`;
    panel.append(intro);

    const row = el("div");
    row.style.cssText = "display:flex;flex-wrap:wrap;gap:8px;margin:8px 0";
    for (const id of ORDER) {
      const b = el("button", "px-btn", PATROL_ACTION_LABELS[id]);
      b.type = "button";
      b.dataset.patrolAction = id;
      b.onclick = () => {
        const fn = actions.actions?.[id];
        if (!fn) return;
        const r = fn();
        result = r?.text ?? "";
        draw();
      };
      row.append(b);
    }
    panel.append(row);

    if (result) panel.append(line(result, { data: { patrolResult: "" }, style: "margin:8px 0;color:" + INK.text + ";font-size:13px" }));

    const head = el("div", "px-label", "Log");
    head.style.cssText = "margin:14px 0 4px";
    panel.append(head);
    const log = actions.log();
    if (!log.length) panel.append(line("No police actions yet."));
    for (const e of log) {
      panel.append(line(`${PATROL_ACTION_LABELS[e.action] ?? e.action}: ${e.text}`, { data: { patrolLog: e.action }, style: "padding:2px 0;color:" + INK.dim }));
    }

    const done = el("button", "px-btn px-go", "Done");
    done.type = "button";
    done.dataset.patrolDone = "";
    done.style.cssText = "margin-top:14px;justify-content:center";
    done.onclick = close;
    panel.append(done);
  }
  function close() {
    if (!open) return;
    open = false; scrim.style.display = "none"; onClose();
  }
  addEventListener("keydown", (e) => {
    if (open && e.code === "Escape") { e.preventDefault(); e.stopImmediatePropagation(); close(); }
  }, { capture: true, signal });

  return {
    get open() { return open; },
    show() {
      open = true; result = "";
      draw();
      scrim.style.display = "flex";
      if (document.pointerLockElement) document.exitPointerLock();
    },
    close,
    refresh() { if (open) draw(); },
    dispose() { open = false; scrim.remove(); },
  };
}
