// verifyResponseMode.mjs: per-call choice of lights and siren or a quiet response (W311).
// The choice, the default priority rule, the saved choice, the ETA difference and the wiring into
// the dispatch core, the crews and the workstation panel.
//   node src/scripts/verifyResponseMode.mjs
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";
import { gameMap } from "../sim3d/world/maps/gameMap.js";
import { createDispatch } from "../dispatch/core/index.js";
import { responseModeOf, responseText, responseSetting, RESPONSE_LABELS } from "../dispatch/core/response.js";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..", "..");
const src = (rel) => readFileSync(join(ROOT, rel), "utf8");

let pass = 0, fail = 0;
const check = (name, ok, detail = "") => { ok ? pass++ : fail++; console.log(`${ok ? "PASS" : "FAIL"} ${name}${ok ? "" : "  " + detail}`); };

// The rule: automatic keeps the old priority rule; the dispatcher can override either way.
check("automatic priority 1 and 2 go with lights and siren", responseModeOf({ priority: 1 }) === "lights" && responseModeOf({ priority: 2 }) === "lights");
check("automatic priority 3 and 4 go quietly", responseModeOf({ priority: 3 }) === "quiet" && responseModeOf({ priority: 4 }) === "quiet");
check("a quiet pick overrides a priority 1 call", responseModeOf({ priority: 1, responseMode: "quiet" }) === "quiet");
check("a lights pick overrides a priority 4 call", responseModeOf({ priority: 4, responseMode: "lights" }) === "lights");
check("the words are plain", responseText({ priority: 1 }) === "Lights and siren" && responseText({ priority: 3 }) === "Quiet" && !JSON.stringify(RESPONSE_LABELS).includes("\u2014"));
check("an unknown saved mode is not taken", responseSetting("warp") === null && responseSetting("quiet") === "quiet");

// On the city map: per incident, saved, shown in the timeline, and it changes the ETA.
const map = gameMap();
const d = createDispatch({ map });
const at = map.callAddress;
const id = d.create(null, { type: "fall", address: at, priority: 1 }, 1);
check("a new call starts automatic", d.incidentById(id).responseMode == null && responseModeOf(d.incidentById(id)) === "lights");
check("the dispatcher can set a quiet response", d.response(id, "quiet", 2) === true && d.incidentById(id).responseMode === "quiet");
check("setting the same mode again changes nothing", d.response(id, "quiet", 3) === false);
check("the timeline records the response choice", d.timeline(id).some((e) => e.text === "Response: Quiet"), d.timeline(id).map((e) => e.text).join(" | "));
check("an invalid response mode is refused", (() => { try { d.response(id, "warp", 4); return false; } catch { return true; } })());
check("the response choice survives a save and resume", createDispatch({ map, saved: d.save() }).incidentById(id).responseMode === "quiet");

// Recommendation ETAs follow the chosen response: quiet arrives later.
const unit = d.units().find((u) => (u.kind === "ambALS" || u.kind === "ambBLS") && !u.incident);
d.assign(id, unit.id, 5);
d.response(id, "lights", 6);
const pick = d.recommend(id).needs.flatMap((n) => n.options)[0];
const lightsEta = pick?.etaS;
d.response(id, "quiet", 7);
const quietEta = pick ? d.recommend(id).needs.flatMap((n) => n.options).find((o) => o.unit === pick.unit)?.etaS : null;
check("a quiet recommendation shows a longer arrival time", lightsEta != null && quietEta != null && quietEta > lightsEta, `${lightsEta} vs ${quietEta}`);

// Quiet traffic is not cleared: the drive itself takes longer, and more so in rush hour.
const trip = (startHour, code3) => {
  const x = createDispatch({ map, startHour });
  return x.drive(x.units()[0].id, at, { code3 }).etaS;
};
const quietNight = trip(3, false), lightsNight = trip(3, true);
const quietRush = trip(17, false), lightsRush = trip(17, true);
check("a quiet drive arrives after a lights-and-siren drive", quietNight > lightsNight, `${lightsNight} vs ${quietNight}`);
check("a quiet drive loses more time in rush hour", quietRush / lightsRush > quietNight / lightsNight,
  `${(quietNight / lightsNight).toFixed(2)} at night, ${(quietRush / lightsRush).toFixed(2)} at 5 pm`);

// The wiring: the crew responds in the call's chosen mode and the panel offers the pick before send.
{
  const radio = src("src/dispatch/radio/index.js");
  check("the crews drive in the call's chosen response mode", /responseModeOf\(call\) === "lights"/.test(radio) && /dispatch\.drive\(c\.id, c\.address, \{ code3: responseModeOf\(call\) === "lights" \}\)/.test(radio));
  const core = src("src/dispatch/core/dispatch.js");
  check("the dispatch core exposes the response choice and uses it for recommendations", /function response\(id, mode/.test(core) && /const code3 = responseModeOf\(inc\) === "lights"/.test(core));
  const panel = src("src/dispatch/ui/panels.jsx");
  check("the incident panel offers the response pick before sending", /dispatch\.response\(inc\.id, e\.target\.value\)/.test(panel) && /RESPONSE_LABELS/.test(panel));
  check("the incident panel shows the response once units are moving", /Response: \{responseText\(inc\)\}/.test(panel));
  const domain = src("src/incident/domains/dispatch.js");
  check("the incident record stores the response choice", /responseMode: null/.test(domain) && /response\(s, \{ incident, mode \}\)/.test(domain));
}

console.log(`${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
