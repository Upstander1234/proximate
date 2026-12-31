// verifySmallFixes4.mjs: small first-call fixes that can be checked in Node.
//   W011 station dispatch: the call is timed from the station being ready (a short, shown wait),
//        never a fixed 90 s from page load, and the MDT shows the countdown
//   W096 unused files: the dead education UI files are gone, the kept ones are noted
//   W014 station frame rate: the minimap strokes only the roads in view, and the cab MDT draws
//        the city's street graph once into a cached layer instead of on every redraw
//   node src/scripts/verifySmallFixes4.mjs
import { readFileSync, existsSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";
import { NullEngine, Scene } from "@babylonjs/core";
import { createSliceCall, nextCallText } from "../sim3d/call/sliceCall.js";
import { roadsInView } from "../sim3d/ui/minimap.js";
import { SLICE_MAP } from "../sim3d/world/maps/sliceMap.js";
import { SCEN } from "../data/scenarios.js";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..", "..");
const src = (rel) => readFileSync(join(ROOT, rel), "utf8");

let pass = 0, fail = 0;
const check = (n, ok, info = "") => { ok ? pass++ : fail++; console.log(`${ok ? "PASS" : "FAIL"} ${n}${info ? "  " + info : ""}`); };

// ---- W011: the dispatch timer is driven from the ready state ---------------------------------
{
  const scene = new Scene(new NullEngine());
  const st = SLICE_MAP.nodes.find((n) => n.id === "st");
  const amb = { x: st.x + 25, y: st.y - 1.8, vx: 0, vy: 0 };
  // From the station: no dispatch time yet (Infinity), then the station sets it when it is ready.
  const call = createSliceCall(scene, { map: SLICE_MAP, scenario: SCEN.od, address: "slice-house1", dispatchAt: Infinity });
  check("state starts with the station's no-timer dispatch time", call.state.dispatchAt === Infinity && call.state.phase === "available");
  call.update(0.1, 30, amb);
  check("nothing dispatches before the station is ready", call.state.phase === "available");
  call.setDispatchAt(36);
  check("setDispatchAt updates the state the MDT reads", call.state.dispatchAt === 36);
  check("the MDT shows the wait from the ready state", nextCallText(30, call.state.dispatchAt) === "Next call in 6 s", nextCallText(30, call.state.dispatchAt));
  check("the shown wait counts down", nextCallText(33.2, 36) === "Next call in 3 s", nextCallText(33.2, 36));
  call.update(0.1, 35.9, amb);
  check("still available just before the ready-state time", call.state.phase === "available");
  call.update(0.1, 36, amb);
  check("dispatched at the ready-state time, not a fixed 90 s", call.state.phase === "enroute" && call.state.dispatchedAt === 36);
  check("a due timer reads as incoming", nextCallText(36, 36) === "Dispatch incoming", nextCallText(36, 36));
  check("no timer shows no line", nextCallText(0, Infinity) === "" && nextCallText(0, NaN) === "");

  // The old default for a call away from the station stays 15 s; ?dispatch= keeps working the same way.
  const away = createSliceCall(scene, { map: SLICE_MAP, scenario: SCEN.od, address: "slice-house1", dispatchAt: 15 });
  away.update(0.1, 14.9, amb);
  check("a call away from the station still waits 15 s", away.state.phase === "available");
  away.update(0.1, 15, amb);
  check("and dispatches at 15 s", away.state.phase === "enroute" && away.state.dispatchedAt === 15);
  call.setDispatchAt(null);
  check("setDispatchAt(null) means no timer", call.state.dispatchAt === Infinity);

  // The call3d patch and workflow shipped for the runner.
  const patchFile = join(ROOT, "handoff-small-fixes-4/hook-edits-call3d.patch");
  const flowFile = join(ROOT, ".github/workflows/apply-small-fixes-4-wiring.yml");
  check("a small call3d patch and its workflow are shipped", existsSync(patchFile) && existsSync(flowFile));
  if (existsSync(patchFile)) {
    const p = readFileSync(patchFile, "utf8");
    const added = p.split("\n").filter((l) => l.startsWith("+") && !l.startsWith("+++")).join("\n");
    check("the station no longer waits a fixed 90 s", !/\? Infinity : 90\)/.test(added) && /dispatchAt: PATROL \? 0 : Number\(qs\.get\("dispatch"\) \?\? \(home \? Infinity : 15\)\)/.test(added));
    check("the call time is set from the ready state", /call\.setDispatchAt\(clock\.simTime \+ STATION_READY_WAIT_S\)/.test(p) && /const STATION_READY_WAIT_S = 6;/.test(p));
    check("the board-wait and ?dispatch= cases are kept", /\(onBoard && qs\.get\("board"\) === "wait"\)/.test(p) && /qs\.get\("dispatch"\) == null/.test(p));
  }
  if (existsSync(flowFile)) {
    const f = readFileSync(flowFile, "utf8");
    check("the workflow applies the patches on fix/small-fixes-4 and commits them",
      /handoff-small-fixes-4\/hook-edits-call3d\.patch/.test(f) && /ref: fix\/small-fixes-4/.test(f)
      && /git apply/.test(f) && /git push/.test(f));
  }
  const c3 = src("src/sim3d/game/call3d.js");
  check("call3d sets the station dispatch time once the scene is ready",
    /call\.setDispatchAt\(clock\.simTime \+ STATION_READY_WAIT_S\)/.test(c3) && /STATION_READY_WAIT_S = 6/.test(c3));
}

// ---- W096: dead files removed, kept ones still present ----------------------------------------
{
  const removed = [
    "src/education/analytics.js", "src/education/ankiExport.js", "src/education/AnkiExport.jsx",
    "src/education/assessment.js", "src/education/diagnosticStore.js", "src/education/EducationDashboard.jsx",
    "src/education/GlobalStatsTab.jsx", "src/education/LecturesTab.jsx", "src/education/MCQPracticeTab.jsx",
    "src/education/ProviderAssessmentTab.jsx", "src/education/QuestionSessionView.jsx", "src/education/QuizRunner.jsx",
    "src/education/quizSessions.js", "src/education/recommendations.js", "src/education/StatsTab.jsx",
    "src/education/studyLog.js", "src/education/StudyTab.jsx",
  ];
  check("the replaced education dashboard files are removed", removed.every((rel) => !existsSync(join(ROOT, rel))),
    removed.filter((rel) => existsSync(join(ROOT, rel))).join(","));
  const kept = ["src/education/exampleItemTypeQuestions.js", "src/call/callRuntime.js", "src/campaign/scenePatches.js",
    "src/protocols/_template.js", "src/scopes/_template.js", "src/sim3d/dev/gpuProbe.js"];
  check("the files kept with a note are still there", kept.every((rel) => existsSync(join(ROOT, rel))),
    kept.filter((rel) => !existsSync(join(ROOT, rel))).join(","));
  const app = src("src/education/EducationApp.jsx");
  check("the education app still loads its current tabs", /SpacedLabTab/.test(app) && /AdaptiveTestTab/.test(app));
}

// ---- W014: road strokes only where they show, and the static street map is cached ------------
{
  const road = (ax, ay, bx, by, width = 8) => ({ a: { x: ax, y: ay }, b: { x: bx, y: by }, width });
  const roads = [road(0, 0, 60, 0), road(15, -100, 15, 100), road(1000, 1000, 1200, 1000), road(-500, 0, -450, 0), road(-40, 10, -10, 10)];
  const me = { x: 0, y: 0 };
  const near = roadsInView(roads, me);
  check("roads in view include one through the player and one crossing the window", near.includes(roads[0]) && near.includes(roads[1]));
  check("roads far outside the window are left out", !near.includes(roads[2]) && !near.includes(roads[3]));
  check("a road ending inside the window's reach is included", near.includes(roads[4]));
  // Brute force: any road with a sampled point inside the window must be kept; nothing outside may be.
  const half = 160, many = [];
  for (let i = 0; i < 4000; i++) { const x = (i * 37) % 2400, y = (i * 91) % 1900; many.push(road(x, y, x + ((i % 7) - 3) * 20, y + ((i % 5) - 2) * 20)); }
  const kept = new Set(roadsInView(many, { x: 600, y: 500 }));
  let missing = 0;
  for (const r of many) {
    let touches = false;
    for (let s = 0; s <= 20; s++) { const u = s / 20, x = r.a.x + (r.b.x - r.a.x) * u, y = r.a.y + (r.b.y - r.a.y) * u; if (Math.abs(x - 600) <= half && Math.abs(y - 500) <= half) { touches = true; break; } }
    if (touches && !kept.has(r)) missing++;
    if (!touches && kept.has(r)) { const p = r.width / 2 + 1; if (Math.max(r.a.x, r.b.x) + p < 600 - half || Math.min(r.a.x, r.b.x) - p > 600 + half || Math.max(r.a.y, r.b.y) + p < 500 - half || Math.min(r.a.y, r.b.y) - p > 500 + half) missing += 1000; }
  }
  check("no road touching the window is missed and no far road is drawn", missing === 0, `kept ${kept.size} of ${many.length}, problems ${missing}`);

  const mm = src("src/sim3d/ui/minimap.js");
  check("the minimap draw strokes only the roads in view", /for \(const r of roadsInView\(roads, me\)\)/.test(mm));
  const sc = src("src/sim3d/call/sliceCall.js");
  const panels = (sc.match(/for \(const e of map\.edges\)/g) ?? []).length;
  const panelAt = sc.indexOf("for (const e of map.edges)"), drawAt = sc.indexOf("function drawMdt(");
  check("the MDT street graph is stroked once, in the cached layer, not in drawMdt", panels === 1 && panelAt > 0 && panelAt < drawAt);
  check("the MDT redraw copies the cached layer", /c\.drawImage\(roadPanel\(\), 0, 0\)/.test(sc) && !/c\.stroke\(\);\s*\}\s*if \(state\.routeNodes\?\.length > 1 && state\.phase === "enroute"\) \{/.test(sc.slice(drawAt)));
}

// ---- Docs ----------------------------------------------------------------------------------
{
  const features = src("FEATURES.md"), wishlist = src("WISHLIST.md");
  check("FEATURES names W011, W096 and W014", ["W011", "W096", "W014"].every((id) => new RegExp(id).test(features)));
  check("WISHLIST no longer lists the three finished items",
    !/dispatch waits another 90/.test(wishlist) && !/About 36 frames per second at the station\./.test(wishlist)
    && !/Unused files to check and remove\./.test(wishlist));
}

console.log(`${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
