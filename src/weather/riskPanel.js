// riskPanel.js: the "Scene risk" panel for the 3D call, drawn in the shared overlay look
// (sim3d/ui/look.js). It shows the live weather hazard, its risk, what it does to the ground and
// to crews, and the calls it brings. Read only: it never touches the patient or the weather.
// Pure DOM, so src/scripts/verifyWeatherHazards.mjs can drive it with a small fake document.
import { ensureLook, FONT, INK } from "../sim3d/ui/look.js";
import { riskLines, exposureAt, weatherReadout } from "./hazards.js";

export function createRiskPanel({ state = () => null, nextKind = () => null, elapsedS = () => 0, sheltered = () => false, mount = document.body, signal, onClose = () => {} }) {
  ensureLook();
  const scrim = document.createElement("div");
  scrim.className = "px-scrim";
  scrim.dataset.weatherRiskPanel = "";
  const panel = document.createElement("div");
  panel.className = "px-panel";
  panel.style.cssText = "padding:20px 22px;width:min(620px,94vw);max-height:88vh;overflow:auto;box-sizing:border-box";
  scrim.append(panel);
  mount.append(scrim);
  let open = false;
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
    const s = state();
    panel.replaceChildren(el("div", "px-head", "Scene risk"));
    const intro = el("div", null, "The weather hazard on scene right now, what it does to the ground and to crews, and what to watch for.");
    intro.style.cssText = `margin:8px 0 12px;color:${INK.dim}`;
    panel.append(intro);
    if (!s) {
      panel.append(line("No weather reading is available.", { data: { weatherRiskEmpty: "" } }));
    } else {
      const r = weatherReadout(s, { nextKind: nextKind() });
      panel.append(line(r.now, { data: { weatherNow: s.kind }, style: `font:600 14px ${FONT.mono};color:${INK.text};padding:2px 0` }));
      panel.append(line(`Next: ${r.next}`, { data: { weatherNext: "" } }));
      if (s.remainingS != null) panel.append(line(`This spell lasts about ${Math.max(1, Math.ceil(s.remainingS / 60))} more minutes.`, { data: { weatherLeft: "" } }));
      const head = el("div", "px-label", `Risk: ${s.level}`);
      head.dataset.weatherRiskLevel = s.level;
      head.style.cssText = "margin:14px 0 4px";
      panel.append(head);
      for (const row of riskLines(s)) {
        panel.append(line(row, { data: { weatherRiskLine: "" }, style: `padding:2px 0;color:${INK.text}` }));
      }
      if (["heat", "cold", "snow", "ice"].includes(s.kind)) {
        const e = exposureAt(s.kind, s.intensity, elapsedS(), { sheltered: sheltered() });
        panel.append(line(e.text, { data: { weatherExposure: e.level }, style: `margin-top:8px;color:${INK.text}` }));
      }
    }
    const done = el("button", "px-btn px-go", "Done");
    done.type = "button";
    done.dataset.weatherRiskDone = "";
    done.style.cssText = "margin-top:14px;justify-content:center";
    done.onclick = close;
    panel.append(done);
  }
  function close() {
    if (!open) return;
    open = false; scrim.style.display = "none"; onClose();
  }
  if (typeof addEventListener === "function") addEventListener("keydown", (e) => {
    if (open && e.code === "Escape") { e.preventDefault(); e.stopImmediatePropagation(); close(); }
  }, { capture: true, signal });

  return {
    get open() { return open; },
    show() {
      open = true;
      draw();
      scrim.style.display = "flex";
      if (typeof document !== "undefined" && document.pointerLockElement) document.exitPointerLock();
    },
    close,
    refresh() { if (open) draw(); },
    dispose() { open = false; scrim.remove(); },
  };
}
