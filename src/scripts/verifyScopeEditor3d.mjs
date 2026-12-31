// verifyScopeEditor3d.mjs: the 3D scope editor's saved choices, the pure scope gate used by the
// 3D call menu, and the wiring from the 3D start menu settings. Plain Node, no protected clinical
// imports: the gate is checked with fake base levels.
//   node src/scripts/verifyScopeEditor3d.mjs
import { readFileSync } from "node:fs";
import { normalizeScopeChoice, readScopeChoice, writeScopeChoice, createScopeChoice, SCOPE_CHOICE_KEY } from "../sim3d/scope/scopeChoice.js";
import { scopeBlock, gateByScope, scopeOff } from "../sim3d/shift/scopeGate.js";
import northwood from "../scopes/northwood.js";
import { effectiveLvl } from "../scopes/engine.js";

let pass = 0, fail = 0;
const ok = (c, name, info = "") => { if (c) pass++; else { fail++; console.log(`FAIL ${name}${info ? "  " + info : ""}`); } };
const read = (f) => readFileSync(new URL(f, import.meta.url), "utf8");

const memory = () => {
  const data = new Map();
  return { getItem: (k) => (data.has(k) ? data.get(k) : null), setItem: (k, v) => { data.set(k, String(v)); } };
};

// ---- saved choice: default, clean-up and round trip -------------------------------------------
const empty = normalizeScopeChoice(null);
ok(empty.profile === "northwood" && Object.keys(empty.off).length === 0 && Object.keys(empty.override).length === 0,
  "a missing choice is Northwood with no disabled or overridden items");
const cleaned = normalizeScopeChoice({ profile: "  rural ", off: { opa: 1, npa: 0, ett: 3 }, override: { cric: true, blood: 0 } });
ok(cleaned.profile === "rural" && cleaned.off.opa === 1 && !cleaned.off.npa && cleaned.off.ett === 1 && cleaned.override.cric === 1 && !cleaned.override.blood,
  "the choice trims the profile and keeps only truthy item flags", JSON.stringify(cleaned));

const store = memory();
const missing = readScopeChoice(store);
ok(missing.profile === "northwood", "an empty browser reads as the default choice");
const written = writeScopeChoice({ profile: "rural", off: { opa: 1 }, override: { npa: 1 } }, store);
const raw = JSON.parse(store.getItem(SCOPE_CHOICE_KEY));
ok(written.profile === "rural" && raw.profile === "rural" && raw.off.opa === 1 && raw.override.npa === 1,
  "the choice is saved under the 3D scope key");
const live = createScopeChoice(store);
ok(live.get().profile === "rural" && live.get().off.opa === 1, "the live store reads the saved choice");
live.set({ profile: "northwood", off: {}, override: {} });
ok(live.get().profile === "northwood" && readScopeChoice(store).off.opa === undefined, "the live store writes patches back to storage");
const broken = { getItem: () => "{not json", setItem: () => { throw new Error("blocked"); } };
ok(readScopeChoice(broken).profile === "northwood" && writeScopeChoice({ profile: "rural" }, broken).profile === "rural",
  "unreadable storage and blocked writes still give a usable choice");

// ---- pure gate: profile level, disabled items and overrides ------------------------------------
const base = { npa: 4, opa: 3, naloxone_in: 3, aspirin: 1, bvm: 3, iv: 3 };
const minLevel = (item, scope) => effectiveLvl(item, base[item] ?? 0, scope);
const emt = "emt";
const narrow = { ...northwood, levels: { ...northwood.levels, npa: 4, opa: 3 }, off: {}, override: {} };
ok(scopeBlock("iv_18", emt, northwood, minLevel) === "Outside your scope. AEMT and up.",
  "an item above the certification is blocked with the existing wording", scopeBlock("iv_18", emt, northwood, minLevel));
ok(scopeBlock("iv_18", "aemt", northwood, minLevel) === null, "the same item is open at the required level");
ok(scopeBlock("aspirin", emt, northwood, minLevel) === null, "an item under the certification is open");

const actions = [
  { id: "aspirin", label: "Aspirin" },
  { id: "adjunct", label: "Airway adjunct", children: () => [{ id: "opa_70", label: "Oral airway" }, { id: "npa_28", label: "Nasal airway" }] },
  { id: "iv_18", label: "IV" },
];
const gated = gateByScope(actions, emt, northwood, minLevel);
ok(gated.length === 3 && gated[0].disabled === undefined && gated[2].disabled === true,
  "a call's menu keeps usable items and greys out items above the certification");
const narrowGated = gateByScope(actions, emt, narrow, minLevel);
const kids = narrowGated[1].children();
ok(kids[0].disabled === true && kids[1].disabled === true && /Outside your scope/.test(kids[0].reason),
  "items above the certification stay on the ring greyed out, down through the children");

const offOpa = gateByScope(actions, emt, { ...narrow, off: { opa: 1 } }, minLevel);
const offKids = offOpa[1].children();
ok(scopeOff("opa_70", { ...narrow, off: { opa: 1 } }) === true && offKids.length === 1 && offKids[0].id === "npa_28",
  "a disabled item never shows on the call, while its sibling item still can");
const offIvs = gateByScope(actions, emt, { ...northwood, off: { iv: 1 } }, minLevel);
ok(offIvs.length === 2 && offIvs.every((a) => a.id !== "iv_18"), "an off item at the top level is removed from the menu");

const overNpa = gateByScope(actions, emt, { ...narrow, override: { npa: 1 } }, minLevel);
const overKids = overNpa[1].children();
ok(overKids[1].id === "npa_28" && overKids[1].disabled === undefined,
  "an overridden item stays open above the certification level");
const fakeScope = { ...northwood, levels: { ...northwood.levels, iv: 1 }, off: {}, override: {} };
ok(scopeBlock("iv_18", emt, fakeScope, minLevel) === null && scopeBlock("iv_18", emt, northwood, minLevel) !== null,
  "a different scope profile changes the level the gate uses");

// ---- wiring: 3D settings page, 2D editor reuse, saved choice in the 3D call --------------------
const startMenu = read("../sim3d/StartMenu3d.jsx");
ok(/const ScopeEditor3d = lazy\(\(\) => import\("\.\/menu\/ScopeEditor3d\.jsx"\)\);/.test(startMenu),
  "the start menu lazy-loads the 3D scope editor with its other split pages");
ok(/scopeEditor/.test(startMenu) && /<Settings[^>]*onScope=\{\(\) => setScreen\("scopeEditor"\)\}/.test(startMenu),
  "the 3D settings screen opens the scope editor");
ok(/onScope[^>]*>Scope editor/.test(startMenu), "the settings screen has a Scope editor button with plain wording");
const labels = read("../sim3d/ui/loadProgress.js");
ok(/scopeEditor: "Loading the scope editor"/.test(labels), "the scope editor has its own loading label");
const editor = read("../sim3d/menu/ScopeEditor3d.jsx");
ok(/from "\.\.\/\.\.\/components\/ScopeEditor\.jsx"/.test(editor), "the 3D editor reuses the 2D scope editor component");
ok(/readScopeChoice/.test(editor) && /writeScopeChoice/.test(editor), "the 3D editor reads and saves the 3D scope choice");
ok(/locked=\{false\}/.test(editor) && !/locked=\{true\}/.test(editor), "the 3D editor stays editable");
const overlay = read("../components/SettingsOverlay.jsx");
ok(/<ScopeEditor\b/.test(overlay), "the 2D settings still mount the 2D scope editor");
const call = read("../sim3d/game/call3d.js");
ok(/import \{ createScopeChoice \} from "\.\.\/scope\/scopeChoice\.js"/.test(call)
  && /import \{ getScope \} from "\.\.\/\.\.\/scopes\/index\.js"/.test(call)
  && /const activeScope = \(\) => \{/.test(call),
  "the 3D call reads the saved scope profile and its off and override choices");
ok((call.match(/gateByScope\([^\n]*activeScope\(\)\)/g) ?? []).length >= 3,
  "the 3D call passes the chosen scope to every menu scope gate");
const setup = read("../sim3d/shift/shiftSetup.js");
ok(/from "\.\/scopeGate\.js"/.test(setup) && /scopeGateBlock\(id, level, scope, minLevel\)/.test(setup)
  && /gateScope\(actions, level, scope, minLevel\)/.test(setup),
  "shift setup keeps its public scope functions over the pure gate module");

for (const rel of ["../sim3d/menu/ScopeEditor3d.jsx", "../sim3d/StartMenu3d.jsx", "../sim3d/scope/scopeChoice.js"]) {
  ok(!read(rel).includes("\u2014"), `${rel} has no em dash`);
}

console.log(`${pass} passed, ${fail} failed`);
if (fail) process.exit(1);
