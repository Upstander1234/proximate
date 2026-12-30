// verifyBugReport.mjs: the pause menu's bug report text (src/sim3d/ui/bugReport.js).
//   node src/scripts/verifyBugReport.mjs
import { buildBugReport, recentLines } from "../sim3d/ui/bugReport.js";

let pass = 0, fail = 0;
const check = (n, ok, info = "") => { ok ? pass++ : fail++; console.log(`${ok ? "PASS" : "FAIL"} ${n}${info ? "  " + info : ""}`); };

const lines = recentLines([{ t: 65, text: "You are not at the cot." }], [{ t: 5, kind: "attach", id: "monitor_leads" }]);
check("feed and record are merged in time order", lines.join("|") === "0:05 [attach monitor_leads]|1:05 You are not at the cot.", lines.join("|"));
check("only the latest are kept", recentLines(Array.from({ length: 80 }, (_, i) => ({ t: i, text: `n${i}` }))).length === 30);

const win = { location: { pathname: "/", search: "" }, navigator: { userAgent: "TestBrowser" }, innerWidth: 800, innerHeight: 600 };
const clean = buildBugReport({ where: "Call: a test", lines, win });
check("says where, the device and what happened", ["Where: Call: a test", "Browser: TestBrowser", "Window: 800x600", "1:05 You are not at the cot."].every((s) => clean.includes(s)));
check("no error says so", clean.includes("none recorded"));
win.__PROX_LAST_CRASH = { message: "boom", stack: "Error: boom\n    at here", at: "2026-01-01T00:00:00Z" };
const crashed = buildBugReport({ where: "x", win, engine: { getGlInfo: () => ({ renderer: "TestGPU" }), getFps: () => 30.4 } });
check("the last error and its stack are in it", crashed.includes("boom") && crashed.includes("at here"));
check("graphics card and frame rate", crashed.includes("TestGPU, 30 frames a second"));

console.log(`${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
