// verifyGraphicsAutoLower.mjs: the adaptive graphics notice and off switch (W394).
// Pure Node with a stand-in document. Run: node src/scripts/verifyGraphicsAutoLower.mjs
import { readFileSync } from "node:fs";
import { SPEC, createSettings } from "../sim3d/ui/settings.js";
import { qualityMessage, showQualityNotice } from "../sim3d/ui/qualityNotice.js";

let pass = 0, fail = 0;
const ok = (c, name) => { if (c) pass++; else { fail++; console.log("FAIL", name); } };
const read = (f) => readFileSync(new URL(f, import.meta.url), "utf8");
const memory = () => { const m = new Map(); return { getItem: (k) => m.get(k) ?? null, setItem: (k, v) => m.set(k, v) }; };

// The off switch is a graphics setting, on by default, and persists when turned off.
ok(SPEC.autoLowerGraphics?.group === "graphics" && SPEC.autoLowerGraphics?.toggle === true && SPEC.autoLowerGraphics?.def === true, "automatic lowering is a graphics toggle, on by default");
const mem = memory();
const store = createSettings({ storage: mem });
ok(store.get().autoLowerGraphics === true, "the default lets the governor lower graphics");
ok(store.set("autoLowerGraphics", false) && store.get().autoLowerGraphics === false, "the player can turn automatic lowering off");
const again = createSettings({ storage: mem });
ok(again.get().autoLowerGraphics === false, "the off choice is saved");
ok(store.set("autoLowerGraphics", "yes") === false, "bad values are refused");

// Notice text and DOM behavior.
for (const level of ["low", "medium", "high"]) {
  const msg = qualityMessage(level);
  ok(msg.includes(level) && msg.includes("Graphics lowered") && !msg.includes("\u2014"), `the notice names ${level} and has no em dash`);
}
const kids = [];
const doc = { body: { append(el) { kids.push(el); } }, createElement: () => ({ style: {}, attrs: {}, hidden: false, setAttribute(k, v) { this.attrs[k] = v; } }) };
const notice = showQualityNotice("low", { doc, after: 1 });
ok(notice && notice.textContent.includes("low") && notice.attrs.role === "status" && notice.attrs["aria-live"] === "polite", "the notice is a polite status message");
ok(kids.length === 1 && kids[0] === notice, "the notice is added to the page once");
const same = showQualityNotice("medium", { doc, after: 1 });
ok(same === notice && notice.textContent.includes("medium") && kids.length === 1, "a second notice reuses the same element");
await new Promise((resolve) => setTimeout(resolve, 15));
ok(notice.hidden === true, "the notice hides after a few seconds");

// Wiring: photoreal samples only when automatic lowering is on, restores the setting when off, and shows the notice.
const photoreal = read("../sim3d/render/photoreal.js");
ok(photoreal.includes("autoLower = true"), "photoreal takes an automatic-lowering option");
ok(photoreal.includes("if (!auto) return;") && photoreal.includes("governor.sample(scene.getEngine().getDeltaTime())"), "photoreal skips the governor when automatic lowering is off");
ok(photoreal.includes("showQualityNotice(next)"), "photoreal shows the notice on a step down");
ok(photoreal.includes("setAutoLower(on)") && photoreal.includes("governor.request(requested)"), "photoreal has a setter to turn automatic lowering off and start the governor over");
ok(photoreal.includes("px-quality-step"), "photoreal still announces the step down");
const governor = read("../sim3d/render/qualityGovernor.js");
ok(!/\braise\b|stepUp|higherQuality/.test(governor.replace(/never raises|raises the quality/g, "")), "the governor still has no step up path");
const call3d = read("../sim3d/game/call3d.js"), life3d = read("../sim3d/game/life3d.js");
for (const [name, src] of [["call3d", call3d], ["life3d", life3d]]) {
  ok(src.includes("autoLower: settings.get().autoLowerGraphics"), `${name} reads the automatic-lowering setting`);
  ok(src.includes("setAutoLower(") && src.includes("autoLowerGraphics"), `${name} applies setting changes during play`);
}
const css = read("../index.css");
ok(css.includes(".px-quality-notice"), "the stylesheet styles the graphics notice");
ok(!read("../sim3d/ui/qualityNotice.js").includes("\u2014"), "the notice module has no em dash");

console.log(`${pass} passed, ${fail} failed`);
if (fail) process.exit(1);
