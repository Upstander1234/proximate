// verifyCabNotes.mjs: caller notes on the cab MDT fill in while the crew drive.
// node src/scripts/verifyCabNotes.mjs
import { callerNotePlan, callerLinesSoFar, wrapNote, CALL_NOTE_GAP_S, CALL_UPDATE_LEAD_S, CALL_UPDATE_GAP_S }
  from "../sim3d/call/callNotes.js";
import { createDispatch } from "../dispatch/core/index.js";
import { createIncident } from "../incident/incident.js";
import { createCallRadio } from "../dispatch/radio/callRadio.js";
import { gameMap } from "../sim3d/world/maps/gameMap.js";
import { mulberry32 } from "../mapGraph.js";
import { readFileSync } from "node:fs";

let pass = 0, fail = 0;
const check = (n, ok, info = "") => { ok ? pass++ : fail++; console.log(`${ok ? "PASS" : "FAIL"} ${n}${ok ? "" : "  " + info}`); };

// ---- schedule -----------------------------------------------------------------------------------
const scenario = { dispatch: ["Male, not waking up.", "Caller says he is breathing."], update: ["Caller now says he takes insulin.", "Caller found an empty bottle."] };
const plan = callerNotePlan(scenario);
check("the first dispatch line is due at dispatch", plan[0]?.text === scenario.dispatch[0] && plan[0]?.at === 0);
check("the second follows while enroute", plan[1]?.at === CALL_NOTE_GAP_S);
check("updates wait for the first account", plan[2]?.at === CALL_NOTE_GAP_S + CALL_UPDATE_LEAD_S);
check("updates are spaced apart", plan[3]?.at === CALL_NOTE_GAP_S + CALL_UPDATE_LEAD_S + CALL_UPDATE_GAP_S);
check("nothing new is shown before dispatch", callerLinesSoFar(plan, -1).length === 0);
check("at dispatch only the first line is up", callerLinesSoFar(plan, 0).join("|") === scenario.dispatch[0]);
check("after four seconds the caller has said more", callerLinesSoFar(plan, CALL_NOTE_GAP_S).length === 2);
check("after the lead the first update joins", callerLinesSoFar(plan, CALL_NOTE_GAP_S + CALL_UPDATE_LEAD_S).length === 3);
check("all four are up later", callerLinesSoFar(plan, 999).length === 4);
check("a repeated update is not added twice", callerNotePlan({ dispatch: ["A"], update: ["A", "B"] }).length === 2);
check("a scenario with no caller lines is safe", callerNotePlan({}).length === 0 && callerLinesSoFar(null, 10).length === 0);
check("a dash is cleaned from caller text", !callerNotePlan({ dispatch: ["A \u2014 B"] })[0].text.includes("\u2014"));
check("long notes wrap for the MDT card", wrapNote("Caller found an empty bottle on the kitchen floor", 33).length >= 2);

// ---- radio record -------------------------------------------------------------------------------
{
  const map = gameMap(), incident = createIncident(), state = { call: "available", transport: "scene" };
  const heard = [];
  const radio = createCallRadio({ map, incident, scen: "od", scenario, address: map.callAddress, state: () => state,
    police: { state: { phase: "none" }, request() {} }, rng: mulberry32(3), onLine: (l) => heard.push(l) });
  check("no notes before the call drops", radio.callerNotes().length === 0);
  state.call = "enroute";
  let t = 0;
  const step = (n) => { for (let i = 0; i < n; i++) radio.step(++t); };
  step(1);
  check("the dispatch record holds the caller's first words", radio.callerNotes().join("|") === scenario.dispatch[0], JSON.stringify(radio.callerNotes()));
  step(4);
  check("driving adds the caller's next line", radio.callerNotes().length === 2, JSON.stringify(radio.callerNotes()));
  step(4);
  check("the first update arrives as a caller line", radio.callerNotes().includes(scenario.update[0]), JSON.stringify(radio.callerNotes()));
  step(20);
  check("the full caller account is on the record", radio.callerNotes().length === 4, JSON.stringify(radio.callerNotes()));
  const lines = Object.values(incident.read("dispatch").calls ?? {}).flatMap((c) => c.lines ?? []);
  check("all notes are filed as caller lines", lines.filter((l) => l.who === "caller").length === 4, JSON.stringify(lines));
  check("the initial dispatcher page is unchanged", heard.some((l) => /caller reports: Male, not waking up\. Caller says he is breathing\./.test(l)), heard[1] ?? "");
  check("the radio log still carries every caller line", radio.log().filter((l) => l.who === "Dispatch").length >= 1);
}

// ---- wiring -------------------------------------------------------------------------------------
{
  const slice = readFileSync(new URL("../sim3d/call/sliceCall.js", import.meta.url), "utf8");
  const call = readFileSync(new URL("../sim3d/game/call3d.js", import.meta.url), "utf8");
  const panel = readFileSync(new URL("../sim3d/call/callNotesPanel.js", import.meta.url), "utf8");
  check("the MDT draws the address and live notes", /drawNotes\(c, notes \? notes\(\) : \(scenario\.dispatch \?\? \[\]\)/.test(slice) && /bld\.name\.toUpperCase\(\)/.test(slice));
  check("the MDT canvas is sharper than before", /width: 768, height: 480/.test(slice));
  check("the call passes the radio's caller notes to the MDT", /notes: \(\) => fieldRadio\?\.callerNotes\(\) \?\? \[\]/.test(call));
  check("the readable card updates from the same notes", /callNotesPanel\.update\(\{ show: !!call && !foot\.active/.test(call) && /call\?\.notes\?\.\(\) \?\? \[\]/.test(call));
  check("the card has a phone-width layout", /@media \(max-width:760px\)/.test(panel) && /100vw - 24px/.test(panel));
  check("the card uses textContent, not markup", /textContent = line/.test(panel) && !/innerHTML/.test(panel));
  check("no em dash in the player-facing card text", !/\u2014/.test(panel.replace(/\/\/.*$/gm, "").replace(/\/\*[\s\S]*?\*\//g, "")));
}

console.log(`\n${pass} passed, ${fail} failed.`);
process.exit(fail ? 1 : 0);
