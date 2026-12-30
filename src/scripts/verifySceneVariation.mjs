// verifySceneVariation.mjs: scene variation, case codes and dynamic events
// (scenarios/variation.js, scenarios/dynamicEvents.js), and the small wiring in the 3D call.
// Pure node: imports only data/scenarios.js (pure), scenarios/* and node built-ins. The 3D
// modules that use these are checked as source text, not imported, so no protected module loads.
//   node src/scripts/verifySceneVariation.mjs
import { readFileSync } from "node:fs";
import { SCEN } from "../data/scenarios.js";
import {
  VARIATIONS, UPDATE_MIN_S, UPDATE_MAX_S, applyVariant, caseFromUrl, decodeCase, encodeCase,
  seededRandom, varyCall,
} from "../scenarios/variation.js";
import { DEFAULT_UPDATE_AT, DISPATCH_UPDATE_PREFIX, SCENE_BEATS, UPDATE_GAP_S, beatEvents, dynamicEvents, updateEvents } from "../scenarios/dynamicEvents.js";

let pass = 0, fail = 0;
const check = (name, ok, extra = "") => {
  if (ok) pass++;
  else { fail++; console.log(`FAIL ${name}${extra !== "" ? `  ${extra}` : ""}`); }
};
const EM_DASH = /\u2014/;
const CODE_RE = /^[0-9A-HJKMNP-TV-Z]{3}-[0-9A-HJKMNP-TV-Z]{4}$/;
const ROOMS = ["hall", "living", "kitchen", "bedroom", "bathroom"];
const KEYS = Object.keys(SCEN).filter((k) => k !== "baseline");
const eq = (a, b) => JSON.stringify(a) === JSON.stringify(b);

// -- Case codes ----------------------------------------------------------------------------
{
  check("there are written scenarios to encode", KEYS.length > 150);
  const bad = [], notRoundTrip = [], usedCodes = new Set();
  for (const k of KEYS) {
    for (let seed = 0; seed < 4; seed++) {
      const code = encodeCase(k, seed);
      if (!CODE_RE.test(code ?? "")) bad.push(`${k}:${code}`);
      const back = decodeCase(code);
      if (!back || back.scen !== k || back.seed !== seed || back.code !== code) notRoundTrip.push(`${k}:${code}`);
      usedCodes.add(code);
    }
  }
  check("every code has the ABC-DEFG shape with the unambiguous alphabet", bad.length === 0, bad.slice(0, 3).join(", "));
  check("every written scenario round-trips through encode/decode", notRoundTrip.length === 0, notRoundTrip.slice(0, 3).join(", "));
  check("no two scenario/seed pairs share a code", usedCodes.size === KEYS.length * 4, `${usedCodes.size} vs ${KEYS.length * 4}`);
  check("a key that is not a written scenario has no code", encodeCase("baseline", 0) === null && encodeCase("nope", 0) === null && encodeCase(undefined, 0) === null);
  check("a seed overflows into the same 15-bit space, not out of the alphabet", CODE_RE.test(encodeCase("od", 999999)) && decodeCase(encodeCase("od", 999999)).seed === 999999 % 32768);
  check("a negative seed is taken by size", decodeCase(encodeCase("od", -3)).seed === 3);

  const { code } = decodeCase(encodeCase("od", 0));
  check("case, missing dash and O for 0 are forgiven",
    eq(decodeCase(code.toLowerCase()), decodeCase(code)) && eq(decodeCase(code.replace("-", "")), decodeCase(code)));
  const withZero = KEYS.map((k) => encodeCase(k, 0)).find((c) => c.includes("0"));
  if (withZero) {
    const typed = withZero.replace(/0/g, "O");
    check("a typed letter O reads back as zero", decodeCase(typed)?.code === withZero, typed);
  } else check("a typed letter O reads back as zero", true);

  // Mistyping any one character must be caught by the check character, never quietly become another case.
  let slips = 0, slipsCaught = 0;
  const ALPHA = "0123456789ABCDEFGHJKMNPQRSTVWXYZ";
  for (const k of ["od", "anaph", "fbao", "chest", "respArrest"]) {
    const c = encodeCase(k, 7);
    for (let i = 0; i < c.length; i++) {
      if (c[i] === "-") continue;
      for (const ch of ALPHA) {
        if (ch === c[i]) continue;
        slips++;
        if (decodeCase(c.slice(0, i) + ch + c.slice(i + 1)) === null) slipsCaught++;
      }
    }
  }
  check("every single-character typo is rejected", slips > 0 && slipsCaught === slips, `${slipsCaught}/${slips}`);
  check("garbage codes are rejected, not thrown on", [decodeCase(""), decodeCase(null), decodeCase("ABC"), decodeCase("ABC-DEFGH"), decodeCase("ABC-DEFX"), decodeCase("!@#$%^&")].every((r) => r === null));

  check("caseFromUrl reads ?case=, and nothing else", eq(caseFromUrl(`?scen=x&case=${code}`), decodeCase(code))
    && caseFromUrl("?scen=od") === null && caseFromUrl("") === null && caseFromUrl(undefined) === null && caseFromUrl("?case=not-a-code") === null);
}

// -- Variation table -----------------------------------------------------------------------
{
  const badKeys = Object.keys(VARIATIONS).filter((k) => !SCEN[k]);
  check("every scenario with variations is a written scenario", badKeys.length === 0, badKeys.join(", "));
  const problems = [];
  for (const [k, list] of Object.entries(VARIATIONS)) {
    if (!Array.isArray(list) || list.length < 2) problems.push(`${k}: fewer than two variations`);
    const ids = new Set();
    for (const v of list) {
      if (!v.id || ids.has(v.id)) problems.push(`${k}: bad or duplicate id ${v.id}`);
      ids.add(v.id);
      if (!v.label || EM_DASH.test(v.label)) problems.push(`${k}:${v.id}: label`);
      const room = v.staging?.bystanderRoom;
      if (room !== undefined && !ROOMS.includes(room)) problems.push(`${k}:${v.id}: room ${room}`);
      const w = v.staging?.withhold;
      if (w !== undefined && (!Array.isArray(w) || w.some((p) => !["sample", "opqrst"].includes(p)))) problems.push(`${k}:${v.id}: withhold ${w}`);
      if (room === undefined && w === undefined) problems.push(`${k}:${v.id}: varies nothing`);
      if (!(v.weight > 0)) problems.push(`${k}:${v.id}: weight`);
    }
  }
  check("every variation is well formed and actually varies something", problems.length === 0, problems.join("; "));
  check("od never moves the friend out of the hallway (the scenario says he is in the hallway)",
    VARIATIONS.od.every((v) => v.staging.bystanderRoom === "hall"));
  check("od's first variation is the staging the case already had", eq(VARIATIONS.od[0].staging, { bystanderRoom: "hall", withhold: ["sample"] }));
  check("the testicular torsion mother is not moved (the scenario places her in the hallway)", !VARIATIONS.testicularTorsion);
  check("a guarded variation exists that holds back more of the scenario's own history",
    Object.values(VARIATIONS).some((list) => list.some((v) => (v.staging.withhold ?? []).includes("opqrst"))));

  // One variation happens without any code, and the spread is real.
  const seen = new Map();
  for (let seed = 0; seed < 60; seed++) {
    const v = varyCall("od", { seed });
    seen.set(v.id, (seen.get(v.id) ?? 0) + 1);
  }
  check("both od variations turn up over the seeds", seen.size === 2 && [...seen.values()].every((n) => n > 0), JSON.stringify([...seen]));
  const resp = new Set(Array.from({ length: 80 }, (_, seed) => varyCall("respArrest", { seed }).id));
  check("respArrest draws all three of its variations", resp.size === 3, [...resp].join(","));
  const plain = new Set(Array.from({ length: 20 }, (_, seed) => varyCall("fbao", { seed }).id));
  check("a scenario with no table entry always gets the standard variation", eq([...plain], ["standard"]));
  const rng = seededRandom(12345);
  check("seededRandom is deterministic and stays in [0, 1)", (() => {
    const a = seededRandom(9), b = seededRandom(9);
    const xs = Array.from({ length: 200 }, () => a());
    return xs.every((x, i) => x === b() && x >= 0 && x < 1) && rng() >= 0 && rng() < 1;
  })());
}

// -- A code pins the variation -------------------------------------------------------------
{
  const base = varyCall("od", { seed: 42 });
  check("a seeded call reports its own code", base.code === encodeCase("od", 42) && base.scen === "od" && base.label && Array.isArray(base.events));
  const again = varyCall("od", { code: base.code });
  check("the same code plays the same variation: id, label, seed and staging", again.id === base.id && again.label === base.label
    && again.seed === base.seed && eq(again.staging, base.staging) && again.code === base.code);
  check("and sends the same dynamic events at the same seconds", eq(again.events.map((e) => [e.id, e.at, e.fire({})]),
    base.events.map((e) => [e.id, e.at, e.fire({})])));
  const lower = varyCall("od", { code: base.code.toLowerCase().replace("-", " ") });
  check("a code typed in lowercase or without the dash pins the same call", lower.id === base.id && lower.seed === base.seed);

  const other = varyCall("od", { code: encodeCase("fbao", 5) });
  check("a code for another case is ignored, never applied to this one", other.scen === "od" && decodeCase(other.code).scen === "od");

  const custom = varyCall("custom:abc", { seed: 3 });
  check("a custom case gets the standard variation, no code and no events",
    custom.id === "standard" && custom.code === null && custom.events.length === 0 && eq(custom.staging, {}));
}

// -- Applying a variation changes copies only ----------------------------------------------
{
  const staging = { bystander: { name: "Marcus", room: "hall", lines: ["calls him his brother"] }, withhold: ["sample"], fears: { police: 1 } };
  const scripted = () => ({ text: "He vomits.", kind: "crit" });
  const S = { events: [{ at: 150, fire: scripted }], update: ["Caller says his breathing keeps getting slower."] };
  const snapshot = eq(staging, { ...staging }) && JSON.stringify(staging) + JSON.stringify(S);

  const v = varyCall("od", { seed: 0 });
  const out = applyVariant(staging, S, { staging: { bystanderRoom: "living", withhold: ["sample", "opqrst"] }, events: v.events });
  check("the bystander moves in the copy, not the original", out.staging.bystander.room === "living" && staging.bystander.room === "hall"
    && out.staging.bystander.name === "Marcus" && out.staging.bystander !== staging.bystander);
  check("withheld paragraphs replace the list in the copy only", eq(out.staging.withhold, ["sample", "opqrst"]) && eq(staging.withhold, ["sample"]));
  check("other staging fields are carried over", eq(out.staging.fears, { police: 1 }));
  check("the scenario's own events stay first and the dynamic ones are appended", out.S.events.length === 1 + v.events.length
    && out.S.events[0].fire === scripted && eq(out.S.events.slice(1), v.events));
  check("the original scenario and staging are untouched", JSON.stringify(staging) + JSON.stringify(S) === snapshot && S.events.length === 1);
  check("no dynamic events means the scenario object is passed through as is", applyVariant(staging, S, { staging: {}, events: [] }).S === S);
  const none = applyVariant(staging, S, null);
  check("no variation means nothing is copied", none.S === S && none.staging === staging);
  const noBystander = applyVariant({ withhold: ["sample"] }, S, { staging: { bystanderRoom: "kitchen" } });
  check("a staging row without a bystander ignores a room", noBystander.staging.bystander === undefined && noBystander.staging.withhold !== undefined);
}

// -- Dynamic events ------------------------------------------------------------------------
{
  check("the default update time sits inside the seeded range", DEFAULT_UPDATE_AT >= UPDATE_MIN_S && DEFAULT_UPDATE_AT <= UPDATE_MAX_S && UPDATE_GAP_S > 0);
  const spaced = updateEvents(["one", "  ", "two", "three"], 50);
  check("update lines are sent in order, spaced apart, blank lines dropped",
    spaced.length === 3 && eq(spaced.map((e) => e.at), [50, 50 + UPDATE_GAP_S, 50 + 2 * UPDATE_GAP_S])
    && eq(spaced.map((e) => e.fire().text), ["one", "two", "three"].map((l) => `${DISPATCH_UPDATE_PREFIX}${l}`)));
  check("no input means no update events", updateEvents(undefined).length === 0 && updateEvents("x").length === 0);

  const odEvents = dynamicEvents("od", SCEN.od, { updateAt: 55 });
  check("od sends its own dispatch update at the chosen second", odEvents.length === 1 && odEvents[0].at === 55
    && odEvents[0].fire().kind === "beat" && odEvents[0].fire().text === `${DISPATCH_UPDATE_PREFIX}${SCEN.od.update[0]}`);
  const custom = dynamicEvents("od", { update: ["Line A", "Line B"] }, { updateAt: 60 });
  check("longer update lists arrive one line at a time", custom.length === 2 && custom[1].at === 60 + UPDATE_GAP_S && custom[1].fire().text.endsWith("Line B"));

  // Every written scenario: events are well formed, all update text is carried, no em dashes.
  const problems = [], missingUpdate = [];
  let updateScenarios = 0, eventTotal = 0;
  for (const k of KEYS) {
    const S = SCEN[k];
    const evs = dynamicEvents(k, S, { updateAt: 70 });
    const lines = (S.update ?? []).filter((l) => l && l.trim());
    if (lines.length) updateScenarios++;
    if (evs.length !== lines.length + (SCENE_BEATS[k]?.length ?? 0)) missingUpdate.push(k);
    eventTotal += evs.length;
    const ids = new Set();
    for (const e of evs) {
      if (typeof e.at !== "number" || !(e.at > 0) || typeof e.fire !== "function") problems.push(`${k}: shape`);
      if (e.id && ids.has(e.id)) problems.push(`${k}: duplicate id ${e.id}`);
      ids.add(e.id);
      const out = e.fire({});
      if (out !== null && (typeof out.text !== "string" || !out.text.trim() || typeof out.kind !== "string" || EM_DASH.test(out.text))) problems.push(`${k}: text`);
    }
  }
  check("every scenario's dynamic events are well formed with unique ids and no em dash", problems.length === 0, problems.slice(0, 3).join("; "));
  check("every scenario with update lines sends all of them", missingUpdate.length === 0, missingUpdate.slice(0, 5).join(", "));
  check("the update lines are actually used across the game", updateScenarios > 50 && eventTotal >= updateScenarios, `${updateScenarios} scenarios, ${eventTotal} events`);

  // Scene beats stay tied to what the scenario text says.
  check("only written scenarios have beats", Object.keys(SCENE_BEATS).every((k) => SCEN[k]));
  for (const [k, list] of Object.entries(SCENE_BEATS)) {
    for (const b of list) {
      check(`${k} beat ${b.id} stays inside the first two minutes`, b.at > 0 && b.at <= 120);
      check(`${k} beat carries no em dash`, !EM_DASH.test(b.text) && b.text.trim().length > 0);
    }
  }
  check("the fbao beat stays with the dentist the scenario's bystanders describe",
    /dentist/.test(SCENE_BEATS.fbao[0].text) && /dentist/.test(SCEN.fbao.bystanders));
  check("the choking40 beat stays with the diners and the back blows the scenario describes",
    /back blows/.test(SCENE_BEATS.choking40[0].text) && /back blows/.test(SCEN.choking40.bystanders));
  const fbaoBeat = beatEvents("fbao");
  check("a beat fires once as a plain note with no state change", fbaoBeat.length === 1 && eq(Object.keys(fbaoBeat[0].fire({})).sort(), ["kind", "text"])
    && eq(fbaoBeat[0].fire({}), fbaoBeat[0].fire({})));
  check("a scenario without beats has none", beatEvents("od").length === 0);

  // The seeded update time moves across calls.
  const times = new Set(Array.from({ length: 60 }, (_, seed) => varyCall("od", { seed }).events[0].at));
  check("the first update arrives at different seconds on different calls, within the range",
    times.size >= 8 && [...times].every((t) => t >= UPDATE_MIN_S && t <= UPDATE_MAX_S), [...times].sort((a, b) => a - b).join(","));
  const applied = applyVariant({ bystander: { room: "hall" }, withhold: ["sample"] }, SCEN.od, varyCall("od", { seed: 1 }));
  check("a varied od call keeps its scripted vomit event and adds its update after it",
    applied.S.events.length === 1 + (SCEN.od.update?.length ?? 0) && /vomits/.test(applied.S.events[0].fire().text)
    && applied.S.events.at(-1).at >= UPDATE_MIN_S);
}

// -- Wiring in the 3D call (source text only: these modules import the engine and the patient) --
{
  const scenario3d = readFileSync(new URL("../sim3d/call/scenario3d.js", import.meta.url), "utf8");
  check("scenario3d imports the variation module", /import \{[^}]*varyCall[^}]*applyVariant[^}]*caseFromUrl[^}]*\} from "\.\.\/\.\.\/scenarios\/variation\.js"/.test(scenario3d));
  check("loadScenario takes options and applies the variation to the written staging and scenario",
    /export function loadScenario\(key = "od", opts = \{\}\)/.test(scenario3d) && /varyCall\(key, \{ code: opts\.code \?\? caseFromUrl\(globalThis\.location\?\.search\), seed: opts\.seed \}\)/.test(scenario3d)
    && /applyVariant\(written, base, variant\)/.test(scenario3d) && /opts\.fixed/.test(scenario3d));
  check("loadScenario reports which variation it loaded", /variant: variant \? \{ id: variant\.id, label: variant\.label, seed: variant\.seed, code: variant\.code \} : null/.test(scenario3d));
  check("the written staging row is still chosen before the variation", scenario3d.indexOf("const written = STAGING[key]") > 0 && scenario3d.indexOf("const written = STAGING[key]") < scenario3d.indexOf("varyCall(key,"));

  // Every row in the variation table starts from the staging the case already had, and its labels
  // name the person that staging row puts with the patient.
  const rows = scenario3d.split("\n");
  const rowProblems = [];
  for (const [k, list] of Object.entries(VARIATIONS)) {
    const line = rows.find((l) => l.startsWith(`  ${k}: {`)) ?? "";
    const m = line.match(/bystander: \{ label: "([^"]+)", room: "([^"]+)" \}/);
    if (!m) { rowProblems.push(`${k}: no bystander row`); continue; }
    if (list[0].staging.bystanderRoom !== m[2]) rowProblems.push(`${k}: first variation is ${list[0].staging.bystanderRoom}, staging is ${m[2]}`);
    const who = m[1].split(" ")[0].toLowerCase();
    for (const v of list) if (!v.label.toLowerCase().includes(who)) rowProblems.push(`${k}:${v.id}: label does not name the ${m[1]}`);
  }
  check("each variation row starts from its written staging and keeps the right person with the patient", rowProblems.length === 0, rowProblems.join("; "));

  const mode = readFileSync(new URL("../sim3d/Sim3dMode.jsx", import.meta.url), "utf8");
  check("Sim3dMode reads ?case= and plays the scenario the code names",
    /import \{ caseFromUrl \} from "\.\.\/scenarios\/variation\.js"/.test(mode) && /const recase = chosen \|\| board \? null : caseFromUrl\(location\.search\)/.test(mode)
    && /const scen = chosen \?\? recase\?\.scen \?\? onScene \?\? pool\[/.test(mode));
}

console.log(`${pass} passed, ${fail} failed`);
if (fail) process.exit(1);
