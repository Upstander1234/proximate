// verifyGraphicContent.mjs: the Graphic content setting and the 3D blood looks it controls (W051).
// Run: node src/scripts/verifyGraphicContent.mjs
import { readFileSync } from "node:fs";
import { SPEC, createSettings } from "../sim3d/ui/settings.js";
import {
  GRAPHIC_MODES, GRAPHIC_DEFAULT, graphicMode, bloodLook,
  gauzeBloodHex, testStripBloodHex,
} from "../sim3d/render/graphicContent.js";

let pass = 0, fail = 0;
const check = (name, cond, detail = "") => {
  if (cond) pass++;
  else { fail++; console.log("FAIL", name, detail); }
};
const read = (f) => readFileSync(new URL(f, import.meta.url), "utf8");
const memory = () => { const m = new Map(); return { getItem: (k) => m.get(k) ?? null, setItem: (k, v) => m.set(k, v) }; };

// The setting: in Graphics, two choices, default full to match today's look, saved, live.
check("graphic content is a graphics choice with full and reduced",
  SPEC.graphicContent?.group === "graphics" && SPEC.graphicContent?.choices?.join(",") === "full,reduced",
  JSON.stringify(SPEC.graphicContent));
check("the default matches the game's existing full look", SPEC.graphicContent?.def === "full" && GRAPHIC_DEFAULT === "full");
const mem = memory();
const a = createSettings({ storage: mem, prefersReducedMotion: false });
check("a fresh store starts on full", a.get().graphicContent === "full");
let seen = null;
const off = a.subscribe((v) => { seen = v.graphicContent; });
check("the subscriber sees the starting value", seen === "full");
check("reduced can be chosen without a reload", a.set("graphicContent", "reduced") === true && a.get().graphicContent === "reduced" && seen === "reduced");
off();
a.set("graphicContent", "full");
check("unsubscribe stops the live updates", seen === "reduced");
check("junk values are refused", a.set("graphicContent", "less") === false && a.get().graphicContent === "full");
a.set("graphicContent", "reduced");
const b = createSettings({ storage: mem, prefersReducedMotion: false });
check("the choice is saved with the other settings", b.get().graphicContent === "reduced");
check("the saved mode survives a bad stored value and falls back to full",
  createSettings({ storage: memory() }).get().graphicContent === "full" && graphicMode("junk") === "full");

// The drawn looks: full matches the old hex values, reduced is visibly quieter and less detailed.
check("there are exactly two graphic modes", GRAPHIC_MODES.join(",") === "full,reduced");
const full = bloodLook("full"), reduced = bloodLook("reduced");
check("full keeps the old blood stain and wet colors", full.stain === "#300609" && full.wet === "#56090F");
check("reduced changes the blood colors", reduced.stain !== full.stain && reduced.wet !== full.wet);
check("reduced hides the wet bead and pool and shortens the spread",
  full.bead === true && full.pool === true && reduced.bead === false && reduced.pool === false && reduced.growth < full.growth);
check("reduced lowers the stain alpha", reduced.stainAlpha < full.stainAlpha);
check("the gauze and test strip blood are muted when reduced",
  gauzeBloodHex("full") === "#B86A62" && gauzeBloodHex("reduced") !== gauzeBloodHex("full")
  && testStripBloodHex("full") === "#8A2A28" && testStripBloodHex("reduced") !== testStripBloodHex("full"));
check("an unknown mode gets the full look", bloodLook("???").stain === full.stain && gauzeBloodHex("???") === "#B86A62");

// Wiring: the setting reaches the 3D scene live and each drawn blood source reads the look module.
const blood = read("../sim3d/trauma/blood.js");
const pressure = read("../sim3d/trauma/pressure.js");
const spent = read("../sim3d/world/spentItems.js");
const trauma = read("../sim3d/trauma/index.js");
const call = read("../sim3d/game/call3d.js");
check("bleeding stains, bead and pool follow the look and update live",
  blood.includes("bloodLook") && blood.includes("setGraphicContent") && blood.includes("applyGraphic"));
check("bloody gauze follows the reduced color and updates live",
  pressure.includes("gauzeBloodHex") && pressure.includes("setGraphicContent"));
check("the bloodied test strip follows the reduced color and updates live",
  spent.includes("testStripBloodHex") && spent.includes("setGraphicContent"));
check("the trauma object owns the live mode switch for bleeding and its tools",
  trauma.includes("graphicContent") && trauma.includes("setGraphicContent") && trauma.includes("blood.setGraphicContent"));
check("the call applies the saved mode on start and changes it from the settings subscription",
  call.includes("graphicContent: settings.get().graphicContent") && call.includes("graphicContent = v.graphicContent")
  && call.includes("spent.setGraphicContent(graphicContent)") && call.includes("trauma?.setGraphicContent(graphicContent)"));

if (fail) { console.log(`verifyGraphicContent: ${pass} passed, ${fail} failed`); process.exit(1); }
console.log(`verifyGraphicContent: ${pass} passed, 0 failed`);
