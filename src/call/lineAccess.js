// lineAccess.js: what a successful IV or IO puts on the patient and the run sheet. The 2D procedure
// action (App.jsx) and the 3D hands-on call both write it through here, so a line means the same
// thing to the drug list and the engine in either one.
import { giveDose } from "../physiology.js";

/** `kind` is "iv" or "io"; `site` a limb ("armR", ..., "legL") or "torso" for a sternal IO. */
export function placeLine(s, { kind, site, gauge = null }) {
  s.ivSites = [...new Set([...(s.ivSites || []), site])];
  const type = kind === "io" ? "IO" : "IV";
  const cur = (s.accessTypes || {})[site] || [];
  s.accessTypes = { ...(s.accessTypes || {}), [site]: cur.includes(type) ? cur : [...cur, type] };
  giveDose(s, { id: kind, at: s.t });
  if (kind === "iv" && gauge) s.ivGauge = { ...(s.ivGauge || {}), [site]: gauge };
}
