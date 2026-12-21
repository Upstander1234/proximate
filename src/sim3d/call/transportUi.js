// transportUi.js: the two screens after the drive. At the hospital bay the player
// gives their report, and when the call is cleared they get the call's own
// record back. Both are built by transport.js from the observation record alone,
// so neither can say anything the player did not measure, give or see.
//
// The player writes the report; what was measured, given and seen is set beside it
// afterward, in the debrief.
import { buildHandoff, buildDebrief } from "./transport.js";
import { ensureLook, FONT, INK } from "../ui/look.js";

// A reading older than this is called out as stale in the report, the same bar the
// 2D game's monitor uses.
const STALE_S = 120;

export function createTransportUi({ transport, observed, events, patient = {}, impressions = [], conclude, now, mount = document.body }) {
  ensureLook();
  const panel = document.createElement("div");
  panel.dataset.transportPanel = "";       // the automated checks click through these
  panel.className = "px-panel";
  panel.style.cssText = "position:fixed;left:50%;top:50%;transform:translate(-50%,-50%);z-index:12;"
    + "padding:16px 20px 18px;width:min(620px,90vw);box-sizing:border-box;display:none";
  const title = document.createElement("div");
  title.className = "px-head";
  title.style.cssText = "font-size:22px;margin-bottom:10px";
  const body = document.createElement("pre");
  body.style.cssText = `margin:0 0 12px;font:13px/1.55 ${FONT.mono};color:${INK.text};white-space:pre-wrap;max-height:60vh;overflow:auto;`
    + `background:${INK.bg};border:1px solid ${INK.rule};padding:10px 12px`;
  const act = document.createElement("button");
  act.dataset.transportAction = "";
  act.type = "button";
  act.className = "px-btn px-go";
  act.style.cssText = "width:auto;min-width:180px";
  // The report is the player's own words. Typing must not drive the truck or walk the player.
  const entry = document.createElement("textarea");
  entry.dataset.transportEntry = "";
  entry.rows = 8;
  entry.setAttribute("aria-label", "Your report");
  entry.className = "px-field";
  entry.style.cssText = `display:none;width:100%;margin:0 0 10px;padding:10px 12px;font:15px/1.55 ${FONT.body};resize:vertical`;
  for (const type of ["keydown", "keyup"]) entry.addEventListener(type, (e) => e.stopPropagation());
  // The provider impression, from the same candidate list the 2D game offers for this call.
  const pick = document.createElement("select");
  pick.dataset.transportImpression = "";
  pick.setAttribute("aria-label", "Your impression");
  pick.className = "px-field";
  pick.style.cssText = "display:none;width:100%;margin:0 0 12px";
  for (const [value, label] of [["", "Impression not chosen"], ...impressions.map((i) => [i.code, i.label])]) {
    pick.append(Object.assign(document.createElement("option"), { value, textContent: label }));
  }
  pick.addEventListener("keydown", (e) => e.stopPropagation());
  panel.append(title, body, entry, pick, act);
  mount.append(panel);

  let screen = null;   // null | "handoff" | "debrief"
  let report = null;
  let judged = null, impression = null;   // the scenario's judgement, once the debrief has shown it

  function show(which, head, text, button, onPress) {
    screen = which;
    title.textContent = head;
    body.textContent = text;
    body.style.display = which === "handoff" ? "none" : "block";
    entry.style.display = which === "handoff" ? "block" : "none";
    pick.style.display = which === "handoff" && impressions.length ? "block" : "none";
    act.textContent = button;
    act.onclick = onPress;
    panel.style.display = "block";
    if (document.pointerLockElement) document.exitPointerLock();
  }
  function hide() { screen = null; panel.style.display = "none"; }

  /** What was given or done to the patient: drugs, and the hands-on airway and ventilation. */
  function treatments() {
    const TREATMENT_NAMES = { bvm: "bag-mask ventilation", headTilt: "head tilt, chin lift", jawThrust: "jaw thrust" };
    return events.filter((e) => e.kind === "dose" || e.kind === "procedure" || (e.kind === "attach" && TREATMENT_NAMES[e.id]))
      .map((e) => (TREATMENT_NAMES[e.id] ? { ...e, id: TREATMENT_NAMES[e.id] } : e));
  }
  function buildReport() {
    const t = now(), o = {};
    for (const [k, v] of Object.entries(observed() ?? {})) {
      const ageSec = t - (v.at ?? t);
      o[k] = { value: v.value, ageSec, stale: ageSec > STALE_S };
    }
    return buildHandoff({
      observed: o,
      doses: treatments(),
      findings: events.filter((e) => e.kind === "finding"),
      hospital: transport.hospital,
      age: patient.age ?? null, sex: patient.sex ?? null, chiefComplaint: patient.chiefComplaint ?? "",
    });
  }

  function openHandoff() {
    report = buildReport();
    entry.value = "";
    show("handoff", `Handing over at ${transport.hospital?.name ?? "the hospital"}`, "", "Give the report", giveReport);
  }
  function giveReport() {
    const said = entry.value.trim();
    if (!said || !transport.giveHandoff(now(), said)) return; // nothing said is not a handover
    openDebrief();
  }
  function openDebrief() {
    const d = buildDebrief({ events, times: transport.times(), handoff: transport.report });
    // The scenario's own debrief. The impression is judged here and nowhere earlier.
    const chosen = impressions.find((i) => i.code === pick.value);
    const r = conclude?.(chosen?.code ?? null);
    judged = r ?? null; impression = chosen?.code ?? null;
    const verdict = r ? ["", `Your impression: ${chosen?.label ?? "none declared"}${r.correct ? " (correct)" : ""}`,
      `What it was: ${r.truth}`, ...(r.died && r.cause ? ["", r.cause] : []), ...(r.notes ?? []).map((n) => `\n${n}`)].join("\n") : "";
    show("debrief", "The call", `Your report:\n${entry.value.trim()}\n\nOn the record:\n${report.text}\n\n${d.text}\n${verdict}`,
      "Close", () => { transport.clear(now()); hide(); });
  }

  /** Call once a frame: the bay screen opens when the ambulance has arrived. */
  function update() {
    if (screen) return;
    if (transport.state.phase === "atHospital") openHandoff();
  }

  return {
    update, openHandoff, giveReport, openDebrief,
    get screen() { return screen; },
    get reportText() { return report?.text ?? null; },
    /** The impression the player chose and the scenario's verdict on it (shift scoring reads these). */
    get verdict() { return judged; },
    get impression() { return impression; },
    dispose() { panel.remove(); },
  };
}
