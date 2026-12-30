// verifyUiWiring.mjs: checks that the UI, accessibility and performance wiring is still in
// place, by reading source files as text. It guards the lazy start menu pages, the named
// loading screens, the adaptive quality hook, the fixed Start button on the character screen,
// the case search and the call board text against a later edit quietly undoing them. The
// behaviour behind each one is covered by the pure checks beside this file.
//   node src/scripts/verifyUiWiring.mjs
import { readFileSync, existsSync } from "node:fs";
import { fileURLToPath } from "node:url";

const ROOT = new URL("../../", import.meta.url);
const pathOf = (rel) => fileURLToPath(new URL(rel, ROOT));
const read = (rel) => readFileSync(pathOf(rel), "utf8");
const has = (rel) => existsSync(pathOf(rel));

let pass = 0, fail = 0;
const check = (name, ok, detail = "") => { ok ? pass++ : fail++; console.log(`${ok ? "PASS" : "FAIL"} ${name}${ok ? "" : "  " + detail}`); };
const includes = (name, src, text) => check(name, src.includes(text), `missing ${JSON.stringify(text)}`);

// --- Lazy start menu: Story Mode saves and Scope of practice are split out of the front door.
const startMenu = read("src/sim3d/StartMenu3d.jsx");
const staticImports = (src) => [...src.matchAll(/^import\b[^;\n]*\bfrom\s+["']([^"']+)["']/gm)].map((m) => m[1]);
const menuStatic = staticImports(startMenu);
for (const heavy of ["../campaign/life.js", "../data/drugs.js", "../data/procedures.js", "../scope.js", "../scopes/index.js",
  "../saves.js", "./menu/saveFiles.js", "../campaign/content/difficulty.js"]) {
  check(`the start menu does not statically import ${heavy}`, !menuStatic.includes(heavy), menuStatic.join(", "));
}
includes("the start menu lazy-loads the Story Mode saves page", startMenu, "lazy(() => import(\"./menu/StoryPick.jsx\"))");
includes("the start menu lazy-loads the scope page", startMenu, "lazy(() => import(\"./menu/ScopePage.jsx\"))");
includes("the start menu uses the shared menu page frame", startMenu, "from \"./menu/MenuPage.jsx\"");
check("the split menu files exist", has("src/sim3d/menu/StoryPick.jsx") && has("src/sim3d/menu/ScopePage.jsx") && has("src/sim3d/menu/MenuPage.jsx"));
const storyPick = read("src/sim3d/menu/StoryPick.jsx");
includes("the Story Mode saves page carries the campaign paths", storyPick, "from \"../../campaign/life.js\"");
includes("the Story Mode saves page keeps save import", storyPick, "Import a save file");
includes("the Story Mode saves page keeps new stories", storyPick, "From the beginning");
includes("the Story Mode saves page exports the screen", storyPick, "export default function StoryPick");
const scopePage = read("src/sim3d/menu/ScopePage.jsx");
includes("the scope page reads the drugs list", scopePage, "from \"../../data/drugs.js\"");
includes("the scope page reads the procedures list", scopePage, "from \"../../data/procedures.js\"");
includes("the scope page exports the screen", scopePage, "export default function ScopePage");
check("the scope page exports only its component (react-refresh safe)", !/export\s+(function|const)\s+(?!default)/.test(scopePage));

// --- Named loading screens with a progress bar.
const rootApp = read("src/RootApp.jsx");
includes("RootApp imports the loading screen", rootApp, "from \"./sim3d/ui/LoadingScreen.jsx\"");
includes("RootApp loads the shared labels", rootApp, "from \"./sim3d/ui/loadProgress.js\"");
check("RootApp has no bare Loading... text left", !rootApp.includes("Loading..."));
for (const key of ["LOAD_LABELS.menu", "LOAD_LABELS.app2d", "LOAD_LABELS.study"]) check(`RootApp names ${key}`, rootApp.includes(key));
check("the start menu names its loading stages", (startMenu.match(/fallback=\{<LoadingScreen label=\{LOAD_LABELS\./g) ?? []).length >= 7);
const sim3dMode = read("src/sim3d/Sim3dMode.jsx");
includes("the 3D shift imports the loading screen", sim3dMode, "from \"./ui/LoadingScreen.jsx\"");
includes("the 3D shift shows a named loading bar", sim3dMode, "<LoadingScreen fixed label={stage}");
includes("the 3D shift names the character step", sim3dMode, "LOAD_LABELS.character");
includes("the 3D shift names the scene step", sim3dMode, "LOAD_LABELS.scene");
check("the 3D shift has no old Loading the scene text left", !sim3dMode.includes("\"Loading the scene...\""));
const loadingScreen = read("src/sim3d/ui/LoadingScreen.jsx");
includes("the loading screen marks itself for tests", loadingScreen, "data-loading=\"\"");
includes("the loading screen draws a bar", loadingScreen, "data-loading-bar=\"\"");
includes("the loading screen announces its stage once", loadingScreen, "role=\"status\"");
includes("the loading screen live region is polite", loadingScreen, "aria-live=\"polite\"");
includes("the loading screen hides ticking numbers from screen readers", loadingScreen, "className=\"sr-only\"");
includes("the loading screen uses the shared labels", loadingScreen, "LOAD_LABELS");
const css = read("src/index.css");
for (const sel of [".px-loading", ".px-loading-fixed", ".px-load-bar", ".px-load-fill", ".px-contrast .px-load-bar", "prefers-reduced-motion"]) {
  includes(`the stylesheet styles ${sel}`, css, sel);
}

// --- Adaptive graphics quality.
const photoreal = read("src/sim3d/render/photoreal.js");
includes("photoreal imports the quality governor", photoreal, "from \"./qualityGovernor.js\"");
includes("photoreal samples the frame time", photoreal, "governor.sample(scene.getEngine().getDeltaTime())");
includes("photoreal steps the picture down", photoreal, "applied = next;");
includes("photoreal announces a step down", photoreal, "\"px-quality-step\"");
includes("photoreal ignores a repeated quality setting", photoreal, "if (lv === requested) return;");
includes("photoreal keeps the setting as the ceiling", photoreal, "governor.request(lv);");
const governor = read("src/sim3d/render/qualityGovernor.js");
check("the governor does not import Babylon or the engine", !/^import\b/m.test(governor));
includes("the governor has a cooldown after a drop", governor, "cooldownMs");
includes("the governor ignores long frames", governor, "dtMs > cfg.maxFrameMs");

// --- The character screen keeps Start at the top.
const customize = read("src/sim3d/ui/customize.js");
check("only the choices box scrolls on the character screen", (customize.match(/overflow-y:auto/g) ?? []).length === 1, String((customize.match(/overflow-y:auto/g) ?? []).length));
includes("the character screen has a fixed header row", customize, "const top = el(\"div\"");
includes("the character screen has a scrolling body", customize, "const body = el(\"div\"");
includes("Start sits in the header row", customize, "top.append(done)");
includes("Start is not appended to the scrolling body", customize, "panel.append(top, body)");
check("Start is not appended to the panel after the choices", !customize.includes("panel.append(done)") && !customize.includes("body.append(done)"));
check("Start is created before the scrolling body", customize.indexOf("const done = el(\"button\"") > 0 && customize.indexOf("const done = el(\"button\"") < customize.indexOf("const body = el(\"div\""));
includes("the choices append to the scrolling body", customize, "body.append(row)");

// --- Case search and call board text.
const meded = read("src/sim3d/MedEd3d.jsx");
includes("MedEd3d imports the case search", meded, "from \"./call/caseSearch.js\"");
includes("MedEd3d indexes the case id", meded, "id: SCEN[k].id");
includes("MedEd3d indexes the condition key", meded, "condition: SCEN[k].condition");
includes("MedEd3d says when nothing matches", meded, "No case matches that search.");
includes("MedEd3d keeps the case list random button", meded, "Random case");
const board = read("src/sim3d/ui/caseBoard.js");
includes("the call board imports its text module", board, "from \"./caseBoardText.js\"");
check("the call board no longer defines boardLines locally", !/function boardLines/.test(board));
includes("the call board passes condition names in", board, "CONDITION_META[k]?.name");
check("the call board text module does not import the engine or condition table", !/^import\b/m.test(read("src/sim3d/ui/caseBoardText.js")));

// --- Plain punctuation in the player-facing words added or moved here.
for (const rel of ["src/sim3d/ui/LoadingScreen.jsx", "src/sim3d/menu/MenuPage.jsx", "src/sim3d/menu/ScopePage.jsx",
  "src/sim3d/menu/StoryPick.jsx", "src/sim3d/MedEd3d.jsx", "src/sim3d/StartMenu3d.jsx"]) {
  check(`${rel} has no em dash`, !read(rel).includes("\u2014"));
}

console.log(`${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
