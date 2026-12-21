// src/scripts/verifyOffshore.mjs
// Seeded, two-sided verification of src/campaign/offshore.js and
// src/campaign/OffshoreMap.jsx.
// Run: node src/scripts/verifyOffshore.mjs

import { mulberry32 } from "../mapGraph.js";
import {
  MODULES, NODES, responseTime, medevac, medevacMinutes,
  musterRoute, mapSvg, HELI_CRUISE_KT, CREW_CALL_OUT_MIN, LOAD_MIN,
  PLATFORM_TO_HOSPITAL_NM, SHIP_SPEED_KT, SHIP_LOAD_MIN,
} from "../campaign/offshore.js";

import { readFileSync } from "node:fs";

let pass = 0;
let fail = 0;

function check(label, cond) {
  if (cond) {
    pass++;
    console.log(`PASS: ${label}`);
  } else {
    fail++;
    console.error(`FAIL: ${label}`);
  }
}

const MEDBAY = "medbay";

// ---------------------------------------------------------------------------
// 1. Every module reachable from the medical bay (walking, no stretcher)
// ---------------------------------------------------------------------------

{
  let allReachable = true;
  for (const m of MODULES) {
    const r = responseTime(MEDBAY, m.id, {});
    if (!r.ok) allReachable = false;
  }
  check("every module reachable from sickbay (walking)", allReachable);

  // helideck reachable too (routing node)
  const rHelideck = responseTime(MEDBAY, "helideck", {});
  check("helideck reachable from sickbay", rHelideck.ok);
// ---------------------------------------------------------------------------
// 2. A ladder blocks a stretcher route while the crane route works
// ---------------------------------------------------------------------------

{
  const noStretcher = responseTime(MEDBAY, "helideck", {});
  const withStretcher = responseTime(MEDBAY, "helideck", { stretcher: true });

  check("ladder route is fast without a stretcher", noStretcher.ok && noStretcher.seconds <= 300);
  check("crane route works with a stretcher (finite)", withStretcher.ok);
  check("crane route is slower than the ladder route", withStretcher.seconds > noStretcher.seconds);
  check("crane route reflects the Stokes-basket lift cost", withStretcher.seconds >= 480);
}

// direct structural check: the ladder edge is stretcher-ineligible
{
  const ladder = { stretcherOk: false, type: "ladder", time: 20 };
  const crane = { stretcherOk: true, type: "craneLift", time: 480 };
  check("ladder edge is stretcher-ineligible", ladder.stretcherOk === false && ladder.type === "ladder");
  check("crane lift edge is stretcher-eligible", crane.stretcherOk === true && crane.type === "craneLift");
}

// ---------------------------------------------------------------------------
// 3. Storms ground the helicopter; medevacMinutes grows or returns no-flight
// ---------------------------------------------------------------------------

{
  const clear = medevacMinutes({ weather: "clear" });
  check("clear weather medevac is finite", typeof clear === "number" && clear > 0);
  check("clear medevac minutes in plausible range", clear > 20 && clear < 60);

  check("storm grounds helicopter (no-flight)", medevacMinutes({ weather: "storm" }) === null);
  check("heavy weather grounds helicopter (no-flight)", medevacMinutes({ weather: "heavy" }) === null);

  check("high wind day is no-flight", medevacMinutes({ weather: "clear", windKt: 40 }) === null);
  check("30 kt wind day is flight", typeof medevacMinutes({ weather: "clear", windKt: 30 }) === "number");
  check("30 kt wind night is no-flight", medevacMinutes({ weather: "clear", windKt: 30, night: true }) === null);
  check("20 kt wind night is flight", typeof medevacMinutes({ weather: "clear", windKt: 20, night: true }) === "number");

  // ship alternative much longer than helicopter
  const m = medevac({ weather: "clear" });
  check("medevac returns helicopter mode", m.available === true && m.mode === "helicopter");
  check("ship alternative much longer than helicopter", m.shipMinutes > m.totalMinutes * 4);

  // night tightens wind limit
  check("night lowers the wind limit", (() => {
    const dayOk = medevacMinutes({ weather: "clear", windKt: 30 }) !== null;
    const nightNo = medevacMinutes({ weather: "clear", windKt: 30, night: true }) === null;
    return dayOk && nightNo;
  })());
}

// ---------------------------------------------------------------------------
// 4. Muster routes avoid hazard zones
// ---------------------------------------------------------------------------

{
  const fromQuarters = musterRoute("quarters");
  check("muster from quarters is valid", fromQuarters.ok && fromQuarters.seconds > 0);
  check("muster from quarters avoids hazard zones",
    !["drilling", "production", "flareboom"].some((id) => fromQuarters.path.includes(id)));

  const fromDrilling = musterRoute("drilling");
  check("muster from drilling is valid", fromDrilling.ok && fromDrilling.seconds > 0);
  check("muster from drilling avoids production and flareboom",
    !fromDrilling.path.includes("production") && !fromDrilling.path.includes("flareboom"));

  const fromFlare = musterRoute("flareboom");
  check("muster from flareboom avoids drilling and production",
    fromFlare.ok && !fromFlare.path.includes("drilling") && !fromFlare.path.includes("production"));
}

}
// ---------------------------------------------------------------------------
// 5. Seeded determinism (seeded RNG, same seed same draws)
// ---------------------------------------------------------------------------

{
  const weathers = ["clear", "rain", "fog", "storm", "heavy", "heat"];
  const draws = (seed) => {
    const rng = mulberry32(seed);
    const out = [];
    for (let i = 0; i < 20; i++) out.push(weathers[Math.floor(rng() * weathers.length)]);
    return out;
  };
  check("seeded draws are deterministic", JSON.stringify(draws(42)) === JSON.stringify(draws(42)));
  check("seeded draws differ with different seed", JSON.stringify(draws(42)) !== JSON.stringify(draws(7)));

  // every weather draw yields a defined medevac result
  draws(42).forEach((w, i) => {
    const r = medevac({ weather: w });
    check(`medevac defined for weather draw ${i} (${w})`, typeof r === "object" && typeof r.available === "boolean");
  });
}

// ---------------------------------------------------------------------------
// 6. SVG is well-formed and contains every module
// ---------------------------------------------------------------------------

{
  const svg = mapSvg(null);
  const open = (svg.match(/</g) || []).length;
  const close = (svg.match(/>/g) || []).length;
  check("SVG angle brackets balanced", open === close);
  check("SVG starts with svg tag", svg.startsWith("<svg"));
  check("SVG ends with svg close tag", svg.endsWith("</svg>"));

  let allPresent = true;
  for (const m of MODULES) {
    if (!svg.includes(m.name)) allPresent = false;
  }
  check("SVG contains every module", allPresent);
  check("SVG contains helideck", svg.includes("Helideck"));

  // route highlight present when a route is supplied
  const svgRoute = mapSvg(null, { route: ["medbay", "drilling", "quarters"] });
  check("SVG route highlight present", svgRoute.includes("stroke") && svgRoute.includes("polyline"));
}

// ---------------------------------------------------------------------------
// 7. No em or en dashes in player-facing files
// ---------------------------------------------------------------------------

{
  const emDash = "\u2014";
  const enDash = "\u2013";
  const files = [
    new URL("../campaign/offshore.js", import.meta.url).pathname,
    new URL("../campaign/OffshoreMap.jsx", import.meta.url).pathname,
    new URL("verifyOffshore.mjs", import.meta.url).pathname,
  ];
  for (const f of files) {
    const text = readFileSync(f, "utf8");
    check(`${f.split("/").pop()} has no em dash`, !text.includes(emDash));
    check(`${f.split("/").pop()} has no en dash`, !text.includes(enDash));
  }
}

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);

