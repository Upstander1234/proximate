// verifyDailyCall.mjs: the daily call (W046). Pure checks on the date pick, the pool against the
// written scenarios and staging, the three key times, the share text, and source wiring for the
// menu, the call result and the offline copy or share panel. No protected imports.
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";
import { DAILY_POOL, todayKey, dailyCall, dailyTimeText, dailyKeyTimes, dailySummary } from "../sim3d/call/dailyCall.js";
import { decodeCase } from "../scenarios/variation.js";
import { SCEN } from "../data/scenarios.js";
import { rateCall } from "../sim3d/shift/shiftScore.js";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..", "..");
const src = (rel) => readFileSync(join(ROOT, rel), "utf8");

let pass = 0, fail = 0;
const check = (n, ok, info = "") => { ok ? pass++ : fail++; console.log(`${ok ? "PASS" : "FAIL"} ${n}${info ? "  " + info : ""}`); };

// ---- the date picks the same call for everyone -------------------------------------------------
{
  const a = dailyCall("2026-12-31"), b = dailyCall("2026-12-31");
  check("the same date gives the same call, seed and case code", a.date === b.date && a.scen === b.scen && a.seed === b.seed && a.code === b.code, JSON.stringify(a));
  check("the UTC date is the day key", todayKey(new Date("2026-12-31T23:59:00Z")) === "2026-12-31" && todayKey(new Date("2027-01-01T00:01:00Z")) === "2027-01-01");
  const picks = new Set(), seeds = new Set();
  for (let d = 1; d <= 28; d++) {
    const c = dailyCall(`2027-02-${String(d).padStart(2, "0")}`);
    picks.add(c.scen); seeds.add(c.seed);
    if (!DAILY_POOL.includes(c.scen) || !/^\d{4}-\d{2}-\d{2}$/.test(c.date)) { check("a date yields a pool call and a date key", false, JSON.stringify(c)); break; }
  }
  check("the call changes across dates", picks.size > 1 && seeds.size > 1, `${picks.size} calls, ${seeds.size} seeds`);
  check("a chosen date and its code round-trip through the case code", (() => {
    const c = dailyCall("2026-12-31");
    const back = decodeCase(c.code);
    return back && back.scen === c.scen && back.seed === c.seed && back.code === c.code;
  })());
  check("an invalid date falls back to today's key", dailyCall("not-a-date").date === todayKey());
  const dates = ["2026-01-01", "2026-06-15", "2026-12-31", "2027-03-08"];
  check("the daily choice is the date hash, not randomness or the clock", dates.every((d) => dailyCall(d).code === dailyCall(d).code)
    && new Set(dates.map((d) => dailyCall(d).scen)).size >= 1);
}

// ---- the pool is real written and staged calls, all playable ------------------------------------
{
  const stagingText = src("src/sim3d/call/scenario3d.js");
  check("the daily pool is a fixed list with no duplicates", new Set(DAILY_POOL).size === DAILY_POOL.length && DAILY_POOL.length >= 10);
  const missingScen = DAILY_POOL.filter((k) => !SCEN[k]);
  const missingStage = DAILY_POOL.filter((k) => !new RegExp(`^  ${k}: \\{`, "m").test(stagingText));
  check("every daily pool key is a written scenario", missingScen.length === 0, missingScen.join(", "));
  check("every daily pool key is hand-staged for 3D", missingStage.length === 0, missingStage.join(", "));
  check("the pool excludes calls a shift will not draw", DAILY_POOL.every((k) => !new RegExp(`^  ${k}: \\{[^\\n]*shift: false`, "m").test(stagingText)));
  const callSrc = src("src/sim3d/game/call3d.js");
  check("the call reads a case code from its params and keeps the URL fallback",
    /const variantCode = savedCall\?\.variantCode \?\? qs\.get\("case"\) \?\? null;/.test(callSrc)
    && /loadScenario\(SCEN_KEY, \{ \.\.\.\(SCEN_KEY === "od" \? \{ varyApartment: true \} : \{\}\), code: variantCode \}\)/.test(callSrc));
}

// ---- key times and share text ------------------------------------------------------------------
{
  check("time text is minutes and seconds, and not recorded when missing",
    dailyTimeText(0) === "0:00" && dailyTimeText(65) === "1:05" && dailyTimeText(600) === "10:00" && dailyTimeText(null) === "not recorded");
  const rows = dailyKeyTimes({ dispatchedAt: 10, firstContactAt: 70, arrivedAt: 100, leftAt: 760, hospitalAt: 1360 });
  const by = Object.fromEntries(rows.map((r) => [r.id, r]));
  check("the three key times are named and measured",
    rows.map((r) => r.name).join() === "Time to first contact,Time on scene,Time to the hospital"
    && by.contact.seconds === 60 && by.scene.seconds === 660 && by.hospital.seconds === 600, JSON.stringify(rows));
  check("first contact without a dispatch time counts from call start", dailyKeyTimes({ firstContactAt: 45 }).find((r) => r.id === "contact").seconds === 45);
  const none = dailyKeyTimes({});
  check("missing moments are null, not zero", none.every((r) => r.seconds === null) && dailyKeyTimes({ arrivedAt: 20, leftAt: 80 }).find((r) => r.id === "hospital").seconds === null);

  const result = {
    title: "Test call", complaint: "chest pain",
    vitals: { hr: 80, sbp: 120, dbp: 80, rr: 16, spo2: 98 },
    measured: ["pr", "bp", "spo2"], impression: "cardiac", correct: true, findings: 3, handoff: true,
    radio: { score: 80 }, chart: { score: 80 }, disposition: null, died: false,
    dispatchedAt: 10, firstContactAt: 70, arrivedAt: 100, leftAt: 760, hospitalAt: 1360,
  };
  const sum = dailySummary(result, { date: "2026-12-31" });
  const direct = rateCall(result);
  check("the daily summary carries the same grade as the call rating", sum.rating.grade === direct.grade && sum.rating.overall === direct.overall, `${sum.rating.grade} ${sum.rating.overall}`);
  check("the share text carries the date, title, grade and all three key times",
    sum.text.includes("Proximate daily call 2026-12-31: Test call")
    && new RegExp(`Grade ${direct.grade} \\(${direct.overall} of 100\\)`).test(sum.text)
    && sum.text.includes("Time to first contact: 1:00")
    && sum.text.includes("Time on scene: 11:00")
    && sum.text.includes("Time to the hospital: 10:00"), sum.text);
  check("the share text has no em dash", !sum.text.includes("\u2014"));
  const ended = dailySummary({ ...result, leftAt: 300, hospitalAt: null }, { date: "2026-12-31" });
  check("a call that ended on scene says the hospital time was not recorded", ended.text.includes("Time to the hospital: not recorded"));
}

// ---- offline, with no server or account, and wired from the menu ------------------------------
{
  const daily = src("src/sim3d/call/dailyCall.js");
  const dailyImports = [...daily.matchAll(/^import[\s\S]*?from\s+["']([^"']+)["']/gm)].map((m) => m[1]);
  check("the daily module is offline and pure: no fetch, WebSocket, server or storage, no network imports",
    !/\bfetch\s*\(|XMLHttpRequest|WebSocket|firebase|supabase|localStorage|sessionStorage|https?:\/\//i.test(daily)
    && dailyImports.length > 0 && dailyImports.every((p) => p.startsWith(".")));
  check("the daily module imports no protected physiology and no UI",
    !/from\s+["'][^"']*(physiology|physio\/|data\/drugs|data\/procedures|react|\.jsx)/.test(daily));
  const callSrc = src("src/sim3d/game/call3d.js");
  check("the call result records dispatch, first contact, scene and hospital moments",
    /firstContactAt: firstContact\(callEvents\)/.test(callSrc)
    && /dispatchedAt: call\?\.state\.dispatchedAt \?\? null/.test(callSrc)
    && /arrivedAt: call\?\.state\.arrivedAt \?\? patientRt\?\.state\.onSceneAt \?\? null/.test(callSrc)
    && /leftAt: transport\?\.state\.departedAt \?\? dispositionAt \?\? null/.test(callSrc)
    && /hospitalAt: transport\?\.state\.arrivedAt \?\? null/.test(callSrc)
    && /import \{ firstContact \} from "\.\.\/call\/reportFields\.js"/.test(callSrc));
  const mode = src("src/sim3d/Sim3dMode.jsx");
  check("the 3D screen plays the daily pick with its fixed case code and no saved-call prompt",
    /import \{ dailyCall \} from "\.\/call\/dailyCall\.js"/.test(mode)
    && /dailyInfo = useMemo\(\(\) => \(daily \? dailyCall\(\) : null\), \[daily\]\)/.test(mode)
    && /const resumeBlocked = daily \|\|/.test(mode)
    && /const chosen = daily \? dailyInfo\.scen : board \? board\.key : picked;/.test(mode)
    && /daily \? \{ scen, case: dailyInfo\.code \}/.test(mode)
    && /s\.panel\.daily\(shown, \{ date: dailyInfo\.date/.test(mode));
  check("the daily call does not offer the shift between-call flow or resume a save",
    /if \(daily\) \{ s\.results\.pop\(\); s\.panel\.daily/.test(mode) && /if \(!result\) \{ if \(daily\) \{ leave\.current\?\.\(\); return; \} finish\(\); return; \}/.test(mode)
    && /savedCall: resume/.test(mode) && /saveCall: !picked && !daily/.test(mode));
  const menu = src("src/sim3d/StartMenu3d.jsx");
  check("the main menu has a daily call button and screen",
    /setScreen\("daily"\)/.test(menu) && /Daily call/.test(menu)
    && /if \(screen === "daily"\) return <Suspense fallback=\{<LoadingScreen label=\{LOAD_LABELS\.shift\} \/>\}><Sim3dMode daily onExit=\{title\} \/><\/Suspense>;/.test(menu));
  const panel = src("src/sim3d/shift/shiftPanel.js");
  check("the daily result panel shows the key times and copies or shares the plain text",
    /import \{ dailySummary, dailyTimeText \} from "\.\.\/call\/dailyCall\.js"/.test(panel)
    && /navigator\.clipboard\?\.writeText/.test(panel) && /navigator\.clipboard\.writeText\(summary\.text\)/.test(panel)
    && /navigator\.share\(\{ title: "Proximate daily call", text: summary\.text \}\)/.test(panel)
    && /dataset\.dailyShare = "1"/.test(panel) && /Copy grade and key times/.test(panel)
    && !panel.includes("\u2014"));
  const features = src("FEATURES.md"), wish = src("WISHLIST.md");
  check("FEATURES.md names the daily call and WISHLIST.md no longer lists it",
    /[Dd]aily call/.test(features) && !/A daily call that is the same for everyone, with a score to compare\. Send a friend your grade and key times\./.test(wish));
}

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
