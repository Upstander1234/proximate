// readout.js: the small weather HUD: what it is now, what is coming, and how long the spell
// lasts (src/weather/hazards.js weatherReadout). Plain DOM, no Babylon. Absent in Node, where
// createWeatherReadout returns a no-op.
import { weatherReadout } from "./hazards.js";

export function createWeatherReadout({ doc = globalThis.document, parent = doc?.body, mount = null } = {}) {
  if (!doc || !parent) return { update() {}, dispose() {} };
  const box = doc.createElement("div");
  box.dataset.weatherHud = "";
  box.style.cssText = "position:fixed;right:14px;top:14px;z-index:7;pointer-events:none;font:600 12px ui-monospace,monospace;"
    + "color:#F2F0EA;background:rgba(10,12,16,0.62);border-radius:6px;padding:5px 9px;line-height:1.45;text-align:right;max-width:min(330px,60vw);";
  (mount ?? parent).append(box);
  return {
    update(state, { nextKind = null } = {}) {
      const r = weatherReadout(state, { nextKind });
      box.replaceChildren();
      for (const line of r.lines) {
        const row = doc.createElement("div");
        row.textContent = line;
        box.append(row);
      }
      box.dataset.weatherNow = state?.kind ?? "clear";
      box.dataset.weatherRisk = state?.level ?? "low";
    },
    dispose() { box.remove(); },
  };
}
