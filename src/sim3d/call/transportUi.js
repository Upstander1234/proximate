// transportUi.js: the screens after the drive. At the hospital bay the player
// gives their report and answers what the team asks back, and when the call is
// cleared they get the call's own record. The report and the record are built by
// transport.js from the observation record alone, so neither can say anything the
// player did not measure, give or see.
//
// The player writes the report; what was measured, given and seen is set beside it
// afterward, in the debrief.
import { buildHandoff, buildDebrief } from "./transport.js";
import { gradeRadioReport } from "./radioGrade.js";
import { reviewCareReport, reviewCareReportJudged, reviewLines } from "./careReport.js";
import { parseRadioReport, reportGaps } from "./radioReport.js";
import { answerable, bayQuestions, bayVoiceLines } from "./edStaffTalk.js";
import { judgeReportGaps } from "./radioGrade.js";
import { REVIEW_STYLES, callMoments, callStory, clockText, givenText, plain, readingText, readingsAt, transportMoments } from "./review.js";
import { keyTimeRows, keyTimeText } from "./keyTimes.js";
import { compareRuns, latestRun, runStorage, runSummary, saveRun } from "./runHistory.js";
import { evaluateSoftObjectives, softObjectiveLines } from "./softObjectives.js";
import { scoreHandoff, handoffLines } from "./handoffScore.js";
import { blankRefusal, canFile, offerPen, reviewRefusal, refusalLines, ORIENTATION } from "./refusalForm.js";
import { createFormFields } from "../ui/formFields.js";
import { DEATH_SIGNS, blankDeath, canPronounce, reviewDeath, deathLines } from "./deathForm.js";
import { clockHM, clockMinutes } from "./callClock.js";
import { blankFields, cadLines, firstContact, reviewFields, withFields } from "./reportFields.js";
import { ensureLook, FONT, INK } from "../ui/look.js";
import { rideAlongNote } from "./rideAlongChoice.js";
import { saveDraft, dropDraft, loadDrafts, draftNotice, makeChartDraft, newDraftId, chartStorage } from "./unfinishedChart.js";
import { openChartDraftEditor } from "./chartDraftEditor.js";
import { writingSeconds, writePlaceLine } from "./emsDesk.js";
import { UNIT_STATUSES, STATUS_LABELS } from "./unitStatus.js";
import { blankCrewReport, crewReportFields, crewReportForm, buildCrewReport, validateCrewReport, crewReportsText } from "./crewReports.js";

// How long the replay holds each moment.
const REPLAY_STEP_MS = 1800;
const STYLE_NAMES = { debrief: "Debrief", replay: "Replay", story: "Story", compare: "Compare" };
// A reading older than this is called out as stale in the report, the same bar the
// 2D game's monitor uses.
const STALE_S = 120;
// [G] How long the bay waits for a model to read the handoff before the word reading stands.
export const BAY_WAIT_MS = 8000;

/**
 * The browser's own speech recognition, where it has one. The patch may be dictated instead of
 * typed, and a dictated one is graded more gently (radioGrade.js), because what arrives is a
 * transcript: no punctuation, mangled drug names and numbers that come out as words.
 */
function speechRecognizer() {
  const Ctor = typeof window === "undefined" ? null : (window.SpeechRecognition || window.webkitSpeechRecognition);
  if (!Ctor) return null;
  try {
    const rec = new Ctor();
    rec.lang = "en-US"; rec.continuous = true; rec.interimResults = false;
    return rec;
  } catch { return null; }
}

export function createTransportUi({ transport, observed, events, patient = {}, impressions = [], conclude, now, judge = null, speak = null, onSaid = null, exposures = () => [], settings = null, mount = document.body, ready = () => true, notes = () => "",
  refusalNow = () => ({ capacity: { has: false }, refusing: false }), note = () => {},
  lifeNow = () => ({ pulse: true, breathing: true, reactive: true }), startHour = 14,
  cad = () => ({}), partnerName = null, rideAlong = () => null, supervisor = () => null,
  reputation = () => null,
  onSceneAt = () => null, handsOffS = () => null, softState = () => ({}), greeting = () => "", unitStatus = () => null,
  getGrade = () => null, storage = null, writePlace = () => "hallway" }) {
  const runStore = storage ?? runStorage();
  const draftStore = storage ?? chartStorage();
  ensureLook();
  const panel = document.createElement("div");
  panel.dataset.transportPanel = "";       // the automated checks click through these
  panel.className = "px-panel";
  panel.style.cssText = "position:fixed;left:50%;top:50%;transform:translate(-50%,-50%);z-index:21;"
    + "padding:16px 20px 18px;width:min(620px,90vw);max-height:94vh;overflow:auto;box-sizing:border-box;display:none";
  const title = document.createElement("div");
  title.className = "px-head";
  title.style.cssText = "font-size:22px;margin-bottom:10px";
  const body = document.createElement("pre");
  body.style.cssText = `margin:0 0 12px;font:14px/1.6 ${FONT.body};color:${INK.text};white-space:pre-wrap;max-height:60vh;overflow:auto;`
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
  // Releases are let through, so a key held when the field took the focus still comes up.
  entry.addEventListener("keydown", (e) => e.stopPropagation());
  entry.addEventListener("input", () => syncChartDraft());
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
  // Where to take the patient when the hospital refuses them (hospital/receiving.js). Shown only then.
  const divertPick = document.createElement("select");
  divertPick.dataset.transportDivert = "";
  divertPick.setAttribute("aria-label", "Divert to");
  divertPick.className = "px-field";
  divertPick.style.cssText = "display:none;width:100%;margin:0 0 12px";
  divertPick.addEventListener("keydown", (e) => e.stopPropagation());
  // Dictation, where the browser has it. Hidden otherwise, with no explanation: a control that is
  // not there says enough, and the patch can always be typed.
  const talk = document.createElement("button");
  talk.dataset.transportDictate = "";
  talk.type = "button";
  talk.className = "px-btn";
  talk.style.cssText = "display:none;width:auto;min-width:120px;margin-right:10px";
  // Keying the radio by mistake has a way back, which a phone needs: it has no other key to press.
  const shut = document.createElement("button");
  shut.dataset.transportClose = "";
  shut.type = "button";
  shut.className = "px-btn px-quiet";
  shut.textContent = "Close";
  shut.style.cssText = "display:none;width:auto;min-width:100px;margin-left:10px";
  shut.onclick = () => {
    if (listening) { try { rec?.stop(); } catch { /* already stopped */ } }
    if (screen === "chart") { syncChartDraft(); finish(); return; }
    hide();
  };
  // The review's own controls: which way to look back over the call, and the replay's transport.
  const button = (text, label) => {
    const b = document.createElement("button");
    b.type = "button";
    b.className = "px-btn";
    b.textContent = text;
    b.style.cssText = "width:auto;min-width:88px;justify-content:center";
    if (label) b.setAttribute("aria-label", label);
    return b;
  };
  const tabs = document.createElement("div");
  tabs.style.cssText = "display:none;flex-wrap:wrap;gap:8px;margin:0 0 10px";
  const tabButtons = REVIEW_STYLES.map((id) => {
    const b = button(STYLE_NAMES[id]);
    b.dataset.review = id;
    b.onclick = () => { reviewStyle = id; settings?.set("callReview", id); renderReview(); };
    tabs.append(b);
    return b;
  });
  const replayBar = document.createElement("div");
  replayBar.style.cssText = "display:none;flex-wrap:wrap;align-items:center;gap:8px;margin:0 0 12px";
  const back = button("Back", "Previous moment"), play = button("Play"), ahead = button("Next", "Next moment");
  const scrub = document.createElement("input");
  scrub.type = "range";
  scrub.dataset.replayScrub = "";
  scrub.min = "0"; scrub.step = "1";
  scrub.setAttribute("aria-label", "Moment in the call");
  scrub.style.cssText = `flex:1;min-width:120px;accent-color:${INK.vis}`;
  scrub.addEventListener("keydown", (e) => e.stopPropagation());
  back.dataset.replayBack = ""; play.dataset.replayPlay = ""; ahead.dataset.replayNext = "";
  back.onclick = () => { stopReplay(); seek(step - 1); };
  ahead.onclick = () => { stopReplay(); seek(step + 1); };
  play.onclick = () => { if (playing) stopReplay(); else startReplay(); };
  scrub.oninput = () => { stopReplay(); seek(Number(scrub.value)); };
  replayBar.append(back, play, ahead, scrub);
  // The compare view: this run and an earlier saved run of the same case in two columns.
  const compareHost = document.createElement("div");
  compareHost.dataset.reviewCompare = "";
  compareHost.style.cssText = "display:none;margin:0 0 12px;";
  const formHost = document.createElement("div");
  // The player's own jot pad (../ui/jotPad.js), beside whatever they are writing from it.
  const jotted = document.createElement("pre");
  jotted.dataset.transportNotes = "";
  jotted.style.cssText = `display:none;margin:0 0 12px;font:13px/1.6 ${FONT.mono};color:${INK.text};white-space:pre-wrap;max-height:22vh;overflow:auto;`
    + `border-left:3px solid ${INK.rule};padding:2px 0 2px 12px`;
  panel.append(title, tabs, body, compareHost, replayBar, jotted, formHost, entry, pick, divertPick, talk, act, shut);
  mount.append(panel);

  let screen = null;   // null | "radio" | "handoff" | "bay" | "debrief" | "chart" | "chartReview"
  let bayAsked = [];   // what the team asked, each with the player's answer ("" is none)
  let bayTimer = null;
  let report = null;
  let handoffScore = null;      // the report against what mattered for this patient, once filed
  let radioGrade = null;        // the patch's grade, once it has been given and judged
  let radioVia = "typed";       // how the last patch was given
  let rec = null, listening = false;
  let judged = null, impression = null;   // the scenario's judgement, once the debrief has shown it
  let chart = null, chartReview = null;   // the patient care report and the audit of it
  let chartPlace = null, chartSeconds = null; // where the report was written (call/emsDesk.js) and how long
  let chartDraft = null, chartForm = null; // the saved unfinished chart and its open form
  let fields = blankFields();             // its times, crew and signatures (call/reportFields.js)
  // W333: separate crew reports (call/crewReports.js), filed apart from the patient care report.
  let crewReports = [], crewReportKind = null, crewReportDraft = null, crewForm = null;
  let reviewStyle = settings?.get?.().callReview ?? "debrief";
  let review = null;            // what the review screens draw from, fixed when the call ends
  let runSaved = false;         // the current summary goes into local history once per call
  let step = 0, playing = null; // the replay's moment, and its timer while it plays
  const history = [];           // every reading as it changed, for the replay: { t, key, value }
  const lastRead = new Map();

  function show(which, head, text, label, onPress, form = null) {
    stopReplay();
    tabs.style.display = which === "debrief" ? "flex" : "none";
    replayBar.style.display = "none";
    compareHost.style.display = "none";
    screen = which;
    body.style.maxHeight = "60vh";
    formHost.textContent = "";
    if (form) formHost.append(form.node);
    title.textContent = head;
    body.textContent = text;
    const typing = which === "handoff" || which === "radio" || which === "chart" || which === "bay";
    body.style.display = which === "handoff" || which === "chart" || form ? "none" : "block";
    entry.style.display = typing ? "block" : "none";
    const own = typing ? notes() : "";
    jotted.textContent = own ? `Your notes\n${own}` : "";
    jotted.style.display = own ? "block" : "none";
    pick.style.display = (which === "handoff" || which === "refusal" || which === "death") && impressions.length ? "block" : "none";
    divertPick.style.display = which === "divert" ? "block" : "none";
    talk.style.display = which === "radio" && speechRecognizer() ? "inline-block" : "none";
    entry.rows = which === "bay" ? 3 : 8;
    entry.setAttribute("aria-label", which === "bay" ? "Your answer" : "Your report");
    shut.style.display = which === "radio" || which === "refusal" || which === "death" || which === "chart" || which === "crewReport" ? "inline-block" : "none";
    shut.textContent = which === "chart" ? "Leave it open" : "Close";
    act.disabled = false;
    act.textContent = label;
    act.onclick = onPress;
    panel.style.display = "block";
    if (document.pointerLockElement) document.exitPointerLock();
  }
  function hide() { stopReplay(); screen = null; panel.style.display = "none"; }

  /**
   * What was given or done to the patient: drugs, and the hands-on airway and ventilation.
   *
   * The id stays the record's own id and the readable name rides beside it as `label`. It used
   * to REPLACE the id, which quietly broke every check that reads the record by id: a player
   * who bagged the patient and then said so on the radio had "ventilating" marked as a claim
   * the record did not support, because the record held "bag-mask ventilation" and the
   * vocabulary holds "bvm". Found while building the chart audit, which reads the same ids.
   */
  function treatments() {
    const TREATMENT_NAMES = { bvm: "bag-mask ventilation", headTilt: "head tilt, chin lift", jawThrust: "jaw thrust", recovery: "the recovery position",
      aedShock: "AED shock", defib: "defibrillation", cardiovert: "synchronized cardioversion", pacing: "transcutaneous pacing", shock: "low-energy shock" };
    return events.filter((e) => e.kind === "dose" || e.kind === "procedure" || (e.kind === "attach" && TREATMENT_NAMES[e.id]))
      .map((e) => ({ ...e, label: e.id === "tqTime" ? `tourniquet time written ${e.clock}` : (TREATMENT_NAMES[e.id] ?? e.id) }));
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

  /** The patch to the receiving hospital, on the way in. Opened by the player, never forced. */
  function openRadio() {
    if (transport.state.phase !== "transporting" || screen) return false;
    radioVia = "typed";
    entry.value = "";
    show("radio", `Patch to ${transport.hospital?.name ?? "the hospital"}`,
      "", "Send it", sendRadio);
    talk.textContent = "Dictate";
    talk.onclick = toggleDictation;
    return true;
  }
  function toggleDictation() {
    if (listening) { try { rec?.stop(); } catch { /* already stopped */ } return; }
    rec = speechRecognizer();
    if (!rec) return;
    listening = true; talk.textContent = "Stop";
    radioVia = "speech";
    rec.onresult = (e) => {
      let said = "";
      for (let i = e.resultIndex; i < e.results.length; i++) said += e.results[i][0]?.transcript ?? "";
      if (said.trim()) entry.value = `${entry.value} ${said.trim()}`.trim();
    };
    const done = () => { listening = false; talk.textContent = "Dictate"; };
    rec.onend = done; rec.onerror = done;
    try { rec.start(); } catch { done(); }
  }
  function sendRadio() {
    const said = entry.value.trim();
    if (!said || !transport.radioIn(now(), said)) return;   // keying the mic and saying nothing is not a patch
    onSaid?.(said);   // whatever else the hospital was told, like the crew's own exposure
    if (listening) { try { rec?.stop(); } catch { /* already stopped */ } }
    const via = radioVia;
    hide();
    speak?.(transport.state.readback);   // the hospital's readback, out loud where voices are on
    // The grade is judged in the background: the truck keeps rolling, and nothing in the call waits
    // on the model. It is read at the end, by the shift score.
    gradeRadioReport({ text: said, via, record: recordForReport(), judge })
      .then((g) => { radioGrade = g; })
      .catch(() => { radioGrade = null; });
  }

  /** The observation record, as both the reference patch and the bedside report are built from. */
  function recordForReport(extra = {}) {
    const o = {};
    // The time rides with the value. The chart is audited against when things happened as well as
    // what they were, and this seam used to drop it.
    for (const [k, v] of Object.entries(observed() ?? {})) o[k] = { value: v.value, at: v.at ?? null };
    return {
      observed: o, treatments: treatments(),
      // What the crew saw. buildReport() has carried these to the player's own chart draft since
      // it was written, but the record the patch and the bay's questions are graded against never
      // had them, so a crew who searched the apartment and found the bottle got no credit for it
      // and the team at the bay could not ask about it. Scene clues and exam findings are both
      // "finding" events; the clues carry a "scene:" prefix, and reportGaps splits on it.
      findings: events.filter((e) => e.kind === "finding")
        .map((e) => ({ what: e.what ?? "", text: e.text ?? "", at: e.t ?? null })),
      negatives: events.filter((e) => e.kind === "negative")
        .map((e) => ({ what: e.what ?? "", label: e.label ?? "", text: e.text ?? "", at: e.t ?? null })),
      age: patient.age ?? null, sex: patient.sex ?? null,
      complaint: patient.chiefComplaint ?? "", hospital: transport.hospital?.name ?? null, ...extra,
    };
  }

  function openHandoff() {
    report = buildReport();
    entry.value = "";
    const greetingLine = typeof greeting === "function" ? greeting() : "";
    if (greetingLine) { speak?.(greetingLine); transport.sayAtBay?.(now(), [greetingLine]); }
    show("handoff", `Handing over at ${transport.hospital?.name ?? "the hospital"}`, "", "Give the report", giveReport);
  }
  /** The hospital refused the patient (hospital/accept.js): say why and where they can go instead. */
  function openDivert() {
    const r = transport.state.refusal;
    const alts = transport.state.alternatives ?? [];
    if (!r || !alts.length || typeof transport.divertTo !== "function") return false;
    divertPick.textContent = "";
    for (const a of alts) divertPick.append(Object.assign(document.createElement("option"), { value: a.id, textContent: a.name }));
    const text = `${r.reason}\n\nThey cannot take this patient. Choose where to take them instead.`;
    show("divert", `${transport.hospital?.name ?? "The hospital"}: refused`, text, "Divert", () => {
      const to = divertPick.value;
      if (!to || !transport.divertTo(to, now())) return;
      hide();
    });
    return true;
  }
  function giveReport() {
    const said = entry.value.trim();
    if (!said || !transport.giveHandoff(now(), said)) return; // nothing said is not a handover
    onSaid?.(said);
    askAtBay(said);
  }
  /**
   * What the team says back: the gaps in what was just said, in the voice of whoever is standing
   * there. Worked out here because this is where the record and the bay's own staff both are.
   * A handoff that left nothing out goes straight to the debrief. Where there is a model it reads
   * the report first, so the team does not ask about something that was said in other words; it can
   * only take questions away, and if it is slow the word reading stands.
   */
  function askAtBay(said) {
    const gaps = reportGaps(parseRadioReport(said), recordForReport());
    const staff = transport.staffNow(now());
    // No `ease` here: what the team says about the move onto the bed is said when the move
    // finishes (bayMove.js).
    const ask = (g) => bayQuestions({ gaps: g, staff, ...(patient.pr ? { pr: patient.pr } : {}) });
    const first = ask(gaps);
    if (!judge || !answerable(first).length) { hearBay(first); return; }
    let heard = false;
    const once = (questions) => {
      if (heard || screen !== "bay") return;
      heard = true;
      clearTimeout(bayTimer);
      hearBay(questions);
    };
    entry.value = "";
    show("bay", title.textContent, "", "Done", () => {});
    act.disabled = true;   // nobody has said anything to answer yet
    bayTimer = setTimeout(() => once(first), BAY_WAIT_MS);
    judgeReportGaps({ said, gaps, judge }).then((g) => once(ask(g))).catch(() => once(first));
  }
  /** The team speaks, and each question waits for the player, one at a time. */
  function hearBay(questions) {
    transport.sayAtBay(now(), bayVoiceLines(questions.filter((q) => q.move)));
    const queue = answerable(questions);
    const next = () => {
      const q = queue.shift();
      if (!q) { openDebrief(); return; }
      const [line] = bayVoiceLines([q]);
      transport.sayAtBay(now(), [line]);
      entry.value = "";
      show("bay", `Handing over at ${transport.hospital?.name ?? "the hospital"}`, line, "Done", () => {
        const answer = entry.value.trim();
        transport.answerAtBay(now(), answer);
        onSaid?.(answer);
        bayAsked.push({ role: q.role, about: q.about, line, answer });
        next();
      });
    };
    next();
  }
  function openDebrief() {
    handoffScore = disposition ? null : scoreHandoff({ scen: patient.scen, said: transport.report ?? "", asked: bayAsked,
      treatments: treatments(), complaint: patient.chiefComplaint });
    const also = transportMoments(transport.state, transport.hospital?.name);
    const d = buildDebrief({ events, times: transport.times(), handoff: transport.report, pr: patient.pr, also, exposures: exposures() });
    if (disposition) d.text = d.lines.filter((l) => l !== "No handoff recorded.").join("\n");
    // The scenario's own debrief. The impression is judged here and nowhere earlier.
    const chosen = impressions.find((i) => i.code === pick.value);
    const r = conclude?.(chosen?.code ?? null);
    judged = r ?? null; impression = chosen?.code ?? null;
    // Key times (W032) and the CPR hands-off total (W030): targets from the Northwood protocol file.
    const disp = events.filter((e) => e.kind === "disposition");
    const dispositionAt = disp.length ? Math.max(...disp.map((e) => e.t ?? 0)) : null;
    const leftAt = transport.state.departedAt ?? dispositionAt ?? transport.state.loadedAt ?? null;
    const keyTimes = keyTimeRows({ events, arrivedAt: onSceneAt(), leftAt, handsOffS: handsOffS() });
    const soft = evaluateSoftObjectives(softState());
    const moments = callMoments(events, { pr: patient.pr, also });
    const rating = getGrade?.() ?? null;
    const current = runSummary({ scen: patient.scen ?? "", title: patient.title ?? patient.name ?? patient.scen ?? "",
      at: now(), grade: rating?.grade ?? null, overall: rating?.overall ?? null, keyTimes, moments });
    const earlier = current.scen ? latestRun(runStore, current.scen) : null;
    if (!runSaved && current.scen) { saveRun(runStore, current); runSaved = true; }
    const comparison = compareRuns(current, earlier);
    review = { d, also, verdict: judged, chosen: chosen?.label ?? null, moments, keyTimes, soft,
      current, earlier, comparison, supervisor: supervisor?.() ?? null };
    step = 0;
    show("debrief", "The call", "", "Close", () => { if (!disposition) transport.clear(now()); openChart(); });
    renderReview();
  }

  /** The whole record: what it was, what happened, what was measured and what was said. */
  function debriefText() {
    const { d, verdict: r, chosen } = review;
    const sections = [];
    if (sceneLines) sections.push(sceneLines.join("\n"));
    if (r) {
      sections.push([`What it was: ${r.truth}`, `Your impression: ${chosen ?? "none declared"}${r.correct ? " (correct)" : ""}`,
        ...(r.died && r.cause ? [plain(r.cause)] : []), ...(r.notes ?? []).map(plain)].join("\n"));
    }
    sections.push(`On the call\n${d.text}`);
    if (review.keyTimes?.length) sections.push(`Key times\n${keyTimeText(review.keyTimes)}`);
    const unit = unitStatus?.();
    if (unit?.times) {
      const rows = UNIT_STATUSES.filter((id) => unit.times[id] != null).map((id) => `${STATUS_LABELS[id].padEnd(12)} ${clockText(unit.times[id])}`);
      if (rows.length) sections.push(`Unit status\n${rows.join("\n")}`);
    }
    const softLines = softObjectiveLines(review.soft ?? []);
    if (softLines) sections.push(`Soft objectives\n${softLines}`);
    const readings = Object.entries(observed() ?? {})
      .map(([k, v]) => `${readingText(k, v.value)}${v.at != null ? `, last read at ${clockText(v.at)}` : ""}`);
    sections.push(`What you measured\n${readings.length ? readings.join("\n") : "No vitals were taken."}`);
    if (bayAsked.length) {
      sections.push(`Asked at the bay\n${bayAsked.map((q) => `${q.line}\n${q.answer ? `You: ${q.answer}` : "(no answer)"}`).join("\n")}`);
    }
    const guestLine = rideAlongNote(rideAlong?.());
    if (guestLine) sections.push(`Ride-along\n${guestLine}`);
    if (review.supervisor?.text) sections.push(`Supervisor\n${review.supervisor.text}`);
    if (crewReports.length) sections.push(`Crew reports (filed separately from the patient care report)\n${crewReportsText(crewReports)}`);
    const rep = reputation?.();
    if (rep?.line) sections.push(rep.line);
    if (disposition) return sections.join("\n\n");
    sections.push(`Your report\n${transport.report ?? "You gave none."}`);
    if (handoffScore) sections.push(handoffLines(handoffScore).join("\n"));
    // The patch, its grade and the reference it was graded against. Shown here and nowhere earlier:
    // before the player writes it, a reference would be a script to copy.
    sections.push(radioGrade
      ? `Your patch (${radioGrade.via === "speech" ? "dictated" : "typed"}): ${radioGrade.score} of 100`
        + `${radioGrade.missing?.length ? `\nLeft out: ${radioGrade.missing.join(", ")}` : ""}`
        + `\nA full patch for this call: ${radioGrade.reference}`
      : "No patch to the hospital.");
    return sections.join("\n\n");
  }

  /** One moment of the call: what happened, and what was on record by then. */
  function replayText() {
    const { moments } = review;
    if (!moments.length) return "Nothing went on the record.";
    const m = moments[step];
    const given = events.filter((e) => e.kind === "dose" && (e.t ?? 0) <= m.t);
    const readings = readingsAt(history, m.t);
    const before = moments.slice(Math.max(0, step - 4), step).reverse();
    return [
      `${clockText(m.t)}  ${m.text}`,
      `Moment ${step + 1} of ${moments.length}. The call ended at ${clockText(moments[moments.length - 1].t)}.`,
      `\nMeasured by then\n${readings.length ? readings.join("\n") : "Nothing yet."}`,
      given.length ? `Given by then: ${givenText(given)}` : "No drugs given yet.",
      ...(before.length ? [`\nBefore this\n${before.map((x) => `${clockText(x.t)}  ${x.text}`).join("\n")}`] : []),
    ].join("\n");
  }

  function storyText() {
    return callStory({
      events, pr: patient.pr, also: review.also, complaint: patient.chiefComplaint ?? "", said: transport.report ?? "",
      asked: bayAsked, impression: review.chosen, verdict: review.verdict,
    });
  }

  /** This run beside the latest saved run of the same case, highlighting what differs. */
  function renderCompare() {
    const { current, earlier, comparison } = review;
    compareHost.textContent = "";
    const cmp = comparison ?? compareRuns(current, earlier);
    const hasEarlier = !!cmp.hasEarlier;
    compareHost.dataset.hasEarlier = hasEarlier ? "1" : "0";
    compareHost.dataset.differences = String(cmp.differences ?? 0);
    const el = (tag, css, text) => {
      const n = document.createElement(tag);
      if (css) n.style.cssText = css;
      if (text != null) n.textContent = text;
      return n;
    };
    const grid = (a, b, attr = null) => {
      const g = el("div", "display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1fr);gap:8px;align-items:start;margin:0 0 8px");
      g.append(a, b);
      if (attr) for (const [k, v] of Object.entries(attr)) g.dataset[k] = v;
      return g;
    };
    const label = (text) => el("div", `font:600 12px/1.3 ${FONT.body};color:${INK.dim};margin:10px 0 5px;text-transform:uppercase;letter-spacing:.04em`, text);
    const sub = (text) => el("div", `font:12px/1.35 ${FONT.body};color:${INK.dim};margin:0 0 5px`, text);
    const cell = (text, { changed = false, missing = false, big = false } = {}) => el("div",
      `min-width:0;box-sizing:border-box;padding:${big ? "9px 10px" : "7px 8px"};border:1px solid ${changed ? INK.amber : INK.rule};`
      + `border-radius:3px;background:${changed ? "#332B14" : INK.bg};color:${missing ? INK.dim : INK.text};`
      + `font:${big ? `700 22px/1.1 ${FONT.label}` : `13px/1.45 ${FONT.body}`};overflow-wrap:anywhere`,
      text);
    const gradeText = (grade, overall) => `${grade ?? "not graded"}${overall != null ? ` (${overall} of 100)` : ""}`;
    const timeText = (row) => (row.time == null ? "not done" : clockText(row.time)) + " · " + (row.met ? "met" : "missed");

    const head = grid(
      el("div", `font:600 13px/1.3 ${FONT.body};color:${INK.text}`, "This run"),
      el("div", `font:600 13px/1.3 ${FONT.body};color:${INK.text}`, "Earlier run"));
    compareHost.append(head, sub(hasEarlier
      ? (cmp.differences ? "Highlighted rows differ. Times are on the call clock." : "No differences on grade, key times or main steps.")
      : "No earlier run of this case is saved on this device yet. Run the same case again to compare."));

    compareHost.append(label("Grade"));
    const gRow = grid(
      cell(gradeText(cmp.grade.current, cmp.grade.currentOverall), { big: true, changed: hasEarlier && cmp.grade.changed }),
      cell(hasEarlier ? gradeText(cmp.grade.earlier, cmp.grade.earlierOverall) : "No earlier run saved", { big: true, missing: !hasEarlier, changed: hasEarlier && cmp.grade.changed }),
      { compareGrade: hasEarlier && cmp.grade.changed ? "different" : "same" });
    compareHost.append(gRow);

    compareHost.append(label("Key times"));
    if (!cmp.keyTimes.length) {
      compareHost.append(grid(cell("No key times on this call."), cell(hasEarlier ? "No key times on this call." : "No earlier run saved", { missing: !hasEarlier })));
    }
    for (const row of cmp.keyTimes) {
      const diff = hasEarlier && row.status !== "same";
      compareHost.append(sub(`${row.name}${row.target != null ? ` · target ${clockText(row.target)}` : ""}`));
      compareHost.append(grid(
        cell(row.current ? timeText(row.current) : "Not on this run", { changed: diff && !!row.current, missing: !row.current }),
        cell(row.earlier ? timeText(row.earlier) : (hasEarlier ? "Not on the earlier run" : "No earlier run saved"),
          { changed: diff && !!row.earlier, missing: !row.earlier }),
        { compareTime: row.id, compareStatus: hasEarlier ? row.status : "none" }));
    }

    compareHost.append(label("Main steps"));
    if (!cmp.steps.length) {
      compareHost.append(grid(cell("Nothing went on the record."), cell(hasEarlier ? "Nothing went on the record." : "No earlier run saved", { missing: !hasEarlier })));
    }
    for (const row of cmp.steps) {
      const diff = hasEarlier && row.status !== "same";
      const stepText = (s) => `${clockText(s.t)}  ${s.text}`;
      compareHost.append(grid(
        cell(row.current ? stepText(row.current) : (hasEarlier ? "Not on this run" : ""), { changed: diff && !!row.current, missing: !row.current }),
        cell(row.earlier ? stepText(row.earlier) : (hasEarlier ? "Not on the earlier run" : "No earlier run saved"),
          { changed: diff && !!row.earlier, missing: !row.earlier }),
        { compareStep: hasEarlier ? row.status : "none" }));
    }
  }

  function renderReview() {
    if (screen !== "debrief") return;
    stopReplay();
    for (const b of tabButtons) {
      b.dataset.on = b.dataset.review === reviewStyle ? "1" : "0";
      b.setAttribute("aria-pressed", String(b.dataset.review === reviewStyle));
    }
    replayBar.style.display = reviewStyle === "replay" && review.moments.length ? "flex" : "none";
    const comparing = reviewStyle === "compare";
    compareHost.style.display = comparing ? "block" : "none";
    body.style.display = comparing ? "none" : "block";
    // A phone on its side is short: the review's own rows come out of the text's height.
    const room = `min(60vh, calc(94vh - ${reviewStyle === "replay" ? 230 : 180}px))`;
    body.style.maxHeight = room;
    compareHost.style.maxHeight = room;
    compareHost.style.overflowY = "auto";
    if (reviewStyle === "replay") seek(step);
    else if (comparing) renderCompare();
    else body.textContent = reviewStyle === "story" ? storyText() : debriefText();
    body.scrollTop = 0;
    compareHost.scrollTop = 0;
  }

  function seek(to) {
    step = Math.max(0, Math.min(review.moments.length - 1, to));
    scrub.max = String(Math.max(0, review.moments.length - 1));
    scrub.value = String(step);
    body.textContent = replayText();
    body.scrollTop = 0;
  }
  function startReplay() {
    if (step >= review.moments.length - 1) seek(0);
    play.textContent = "Pause";
    playing = setInterval(() => {
      seek(step + 1);
      if (step >= review.moments.length - 1) stopReplay();
    }, REPLAY_STEP_MS);
  }
  function stopReplay() {
    if (playing) clearInterval(playing);
    playing = null;
    play.textContent = "Play";
  }

  /** Note each reading as it changes, at most every few seconds, so the replay can go back to it. */
  function sampleReadings() {
    const t = now();
    for (const [key, v] of Object.entries(observed() ?? {})) {
      const prev = lastRead.get(key);
      if (prev && (prev.value === v.value || t - prev.seen < 5)) continue;
      history.push({ t: v.at ?? t, key, value: v.value });
      lastRead.set(key, { value: v.value, seen: t });
    }
  }

  /**
   * The chart. The record is not on this screen on purpose: the player has just read it on the
   * debrief, which is their monitor printout, and a chart written with the answers beside it is a
   * copying exercise. What they left out is told to them afterwards, which is how a chart review
   * works and how a crew learns to write notes during the call.
   */
  function openChart() {
    chartPlace = writePlace();
    chartSeconds = null;
    const transported = !disposition && !!transport.report;
    const rec = recordForReport({ refusal: events.find((e) => e.kind === "refusal") ?? null, disposition });
    const title = patient.title ?? patient.name ?? patient.scen ?? "the call";
    chartDraft = makeChartDraft({ id: newDraftId(), savedAt: Date.now(), scen: patient.scen ?? "", title,
      narrative: "", fields: blankFields(), record: rec, cad: cad() ?? {}, startHour, transported,
      truth: { contact: firstContact(events), partner: partnerName ?? null, transported, startHour } });
    saveDraft(draftStore, chartDraft);
    fields = { ...blankFields(), ...chartDraft.fields };
    entry.value = chartDraft.narrative;
    const others = loadDrafts(draftStore).filter((d) => d.id !== chartDraft.id);
    const form = createFormFields([
      ...(others.length ? [
        { type: "note", id: "unfinishedChart", label: draftNotice(others) },
        { id: "finishOpenChart", type: "button", label: "Finish the open chart", onPress: () => {
          const open = loadDrafts(draftStore).filter((d) => d.id !== chartDraft?.id);
          if (!open.length) { form.note("unfinishedChart", "The open chart is filed."); return; }
          openChartDraftEditor({ draft: open[0], storage: draftStore, mount, onClose: (res) => {
            const left = loadDrafts(draftStore).filter((d) => d.id !== chartDraft?.id);
            form.note("unfinishedChart", left.length ? draftNotice(left) : (res ? "The open chart is filed." : "The open chart is still open."));
          } });
        } },
      ] : []),
      { type: "heading", label: "From dispatch" },
      { type: "note", id: "cad", label: cadLines(cad(), startHour).join("\n") },
      { id: "contact", type: "text", label: "Patient contact time", value: fields.contact },
      { id: "crew", type: "text", label: "Crew on this call", value: fields.crew },
      { id: "signature", type: "text", label: "Your signature", value: fields.signature },
      ...(transported ? [
        { type: "note", id: "received", label: fields.received ? "Received by: signed" : "Received by: not signed" },
        { id: "receive", type: "button", label: "Get the receiving signature", onPress: () => {
          fields.received = true;
          form.note("received", `Received by: signed, ${transport.hospital?.name ?? "the hospital"} emergency department`);
          syncChartDraft();
        } },
      ] : []),
      { type: "heading", label: "Narrative" },
    ]);
    chartForm = form;
    form.node.style.maxHeight = "none";
    form.node.addEventListener("input", () => syncChartDraft());
    form.node.addEventListener("change", () => syncChartDraft());
    show("chart", "Patient care report", "", "File it", () => { Object.assign(fields, form.values()); fileChart(); }, form);
    entry.rows = 6;
  }
  /** Save what has been typed so far, so a reload or a next call never loses it. */
  function syncChartDraft() {
    if (!chartDraft || screen !== "chart") return;
    chartDraft.narrative = entry.value;
    if (chartForm) Object.assign(fields, chartForm.values());
    Object.assign(chartDraft.fields, fields);
    chartDraft.savedAt = Date.now();
    saveDraft(draftStore, chartDraft);
  }
  /** The narrative against the record, and the fields against the clock. */
  function fieldFaults() {
    return reviewFields(fields, { contact: firstContact(events), partner: partnerName, transported: !disposition && !!transport.report, startHour });
  }
  function fileChart() {
    chart = entry.value.trim();
    chartSeconds = writingSeconds((chart.match(/\S+/g) ?? []).length, chartPlace ?? "hallway");
    events.push({ t: now(), kind: "chartWritten", place: chartPlace ?? "hallway", seconds: chartSeconds,
      text: writePlaceLine(chartPlace ?? "hallway") });
    const rec = chartDraft?.record ?? recordForReport({ refusal: events.find((e) => e.kind === "refusal") ?? null, disposition });
    if (chartDraft) { dropDraft(draftStore, chartDraft.id); chartDraft.filed = true; }
    const read = reviewCareReport(chart, rec), faults = fieldFaults();
    chartReview = withFields(read, faults);
    showChartReview();
    // The word audit is on the screen at once, and a model, where there is one, reads the chart
    // again behind it: a chart written in prose says things the word audit cannot see. The screen
    // is only redrawn if the reading actually changed and the player is still looking at it, which
    // is the same background pattern the patch's own grade uses.
    if (!judge) return;
    const before = reviewLines(chartReview).join("\n");
    reviewCareReportJudged({ text: chart, record: rec, judge })
      .then((r) => {
        const next = withFields(r, faults);
        if (screen !== "chartReview" || reviewLines(next).join("\n") === before) return;
        chartReview = next;
        showChartReview();
      })
      .catch(() => {});
  }
  function showChartReview() {
    const signed = `Patient contact ${fields.contact.trim() || "not written"}. Crew: ${fields.crew.trim() || "not listed"}. `
      + `Signed: ${fields.signature.trim() || "no"}.`;
    const place = chartPlace ?? "hallway";
    show("chartReview", "Chart review", `${cadLines(cad(), startHour).join("\n")}\n${signed}\n${writePlaceLine(place)}\n\n${chart}\n\n${reviewLines(chartReview).join("\n")}`, "Close", () => finish());
  }

  // --- W333: separate short reports, filed apart from the patient care report ------------------
  /** Open one crew report on the same report screen style as the chart. */
  function openCrewReport(kind) {
    const def = crewReportForm(kind);
    if (screen || !def) return false;
    crewReportKind = kind;
    crewReportDraft = blankCrewReport(kind);
    const form = createFormFields([
      ...crewReportFields(kind, crewReportDraft),
      { type: "note", id: "crewReportNote", label: "Filed separately from the patient care report." },
    ]);
    crewForm = form;
    const keep = () => Object.assign(crewReportDraft, form.values());
    form.node.addEventListener("input", keep);
    form.node.addEventListener("change", keep);
    show("crewReport", def.title, "", def.action, () => { keep(); fileCrewReport(); }, form);
    return true;
  }
  function fileCrewReport() {
    if (screen !== "crewReport" || !crewReportKind) return false;
    const check = validateCrewReport(crewReportKind, crewReportDraft);
    if (!check.ok) { crewForm?.note("crewReportNote", check.why); return false; }
    const built = buildCrewReport(crewReportKind, crewReportDraft, {
      id: `cr-${crewReports.length + 1}-${crewReportKind}`, at: now(),
      callTitle: patient.title ?? patient.name ?? patient.scen ?? "",
      crew: partnerName ? ["you", partnerName] : ["you"],
    });
    if (!built.ok) { crewForm?.note("crewReportNote", built.why); return false; }
    const report = built.report;
    crewReports.push(report);
    events.push({ t: now(), kind: "crewReport", report: report.kind, id: report.id, text: report.summary });
    note(report.summary);
    crewReportKind = null; crewReportDraft = null; crewForm = null;
    show("crewReportFiled", report.title, report.text, "Close", () => hide());
    return true;
  }

  // --- a call that ends on scene: a signed refusal or a death (refusalForm.js, deathForm.js) ------
  let disposition = null, sceneReview = null, sceneLines = null, draft = null, deathDraft = null;
  const onScene = () => transport.state.phase === "scene" || transport.state.phase === "loading";
  /** The form stays as written if the crew put it down and go back to the patient. */
  function openRefusal() {
    if (screen || disposition || !onScene()) return false;
    draft ??= blankRefusal();
    const form = createFormFields([
      { id: "name", type: "text", label: "Patient name", value: draft.name },
      { type: "heading", label: "Capacity" },
      ...ORIENTATION.map((o) => ({ id: o.id, type: "check", label: o.label, value: draft[o.id] })),
      { id: "understands", type: "check", label: "Understands the risks of refusing", value: draft.understands },
      { id: "risks", type: "area", label: "Risks explained to the patient", value: draft.risks },
      { id: "alternatives", type: "area", label: "Alternatives to transport offered", value: draft.alternatives },
      { type: "heading", label: "Signatures" },
      { type: "note", id: "patientSig", label: draft.signed ? `Patient: signed, ${draft.name || "the patient"}` : "Patient: not signed" },
      { id: "pen", type: "button", label: "Hand the patient the pen", onPress: () => {
        const r = offerPen(refusalNow());
        note(r.say);
        draft.signed = r.signed;
        form.note("patientSig", r.signed ? `Patient: signed, ${form.values().name || "the patient"}` : `Patient: not signed. ${r.say}`);
      } },
      { id: "wouldNotSign", type: "check", label: "Patient would not sign", value: draft.wouldNotSign },
      { id: "witness", type: "text", label: "Witness", value: draft.witness },
      { id: "crew", type: "text", label: "Crew signature", value: draft.crew },
    ]);
    const keep = () => { Object.assign(draft, form.values()); };
    form.node.addEventListener("input", keep);
    form.node.addEventListener("change", keep);
    show("refusal", "Refusal of care", "", "File the refusal", () => { keep(); fileRefusal(); }, form);
    return true;
  }
  function fileRefusal() {
    if (screen !== "refusal" || !canFile(draft)) return false;
    const { capacity } = refusalNow();
    if (!capacity.has) { note("The patient can no longer follow this well enough to sign. A refusal cannot be taken."); draft.signed = false; hide(); return false; }
    disposition = "refused";
    sceneReview = reviewRefusal(draft, {
      patientName: patient.name, capacity,
      asked: events.filter((e) => e.kind === "orientation").map((e) => e.id),
      measured: Object.keys(observed() ?? {}),
      naloxone: treatments().some((d) => d.id === "naloxone_in"),
    });
    sceneLines = refusalLines(sceneReview);
    closeCall();
    return true;
  }
  function closeCall() {
    events.push({ t: now(), kind: "disposition", id: disposition });
    note(disposition === "refused" ? "Call closed: the patient refused transport and the refusal form was filed." : "Call closed: the patient was pronounced on scene and the death record was filed.");
    report = buildReport();
    openDebrief();
  }
  function openDeath() {
    if (screen || disposition || !onScene()) return false;
    deathDraft ??= blankDeath();
    const form = createFormFields([
      { id: "time", type: "text", label: "Time of death", value: deathDraft.time },
      { type: "heading", label: "Found" },
      ...DEATH_SIGNS.map((d) => ({ id: d.id, type: "check", label: d.label, value: deathDraft[d.id] })),
      { type: "heading", label: "Signature" },
      { id: "crew", type: "text", label: "Crew signature", value: deathDraft.crew },
    ]);
    const keep = () => { Object.assign(deathDraft, form.values()); };
    form.node.addEventListener("input", keep);
    form.node.addEventListener("change", keep);
    show("death", "Record of death", "", "Record the death", () => { keep(); fileDeath(); }, form);
    return true;
  }
  function fileDeath() {
    if (screen !== "death" || !canPronounce(deathDraft)) return false;
    disposition = "deceased";
    sceneReview = reviewDeath(deathDraft, { events, at: clockMinutes(startHour, now()), ...lifeNow() });
    sceneLines = [`Time of death written: ${deathDraft.time.trim()}. Filed at ${clockHM(startHour, now())}.`, ...deathLines(sceneReview)];
    closeCall();
    return true;
  }
  /** The last screen closed. A call that ended on scene is only over now. */
  function finish() {
    hide();
    if (disposition) transport.closeOnScene(now(), disposition);
  }

  /** Call once a frame: the bay screen opens when the ambulance has arrived and `ready` says so. */
  function update() {
    sampleReadings();
    if (screen) return;
    if (transport.state.phase === "diverted" && ready()) openDivert();
    else if (transport.state.phase === "atHospital" && ready()) openHandoff();
  }

  return {
    update, openRadio, sendRadio, openHandoff, openDivert, giveReport, openDebrief, openChart, fileChart, openRefusal, fileRefusal, openDeath, fileDeath,
    openCrewReport, fileCrewReport,
    /** How the call ended on scene ("refused" or "deceased"), or null for a transport. */
    get disposition() { return disposition; },
    /** The audit of the form that ended it: { faults, score, alive? }. */
    get sceneReview() { return sceneReview; },
    /** How many things the team asked and how many went unanswered, for the shift score. */
    get bayAsked() { return { asked: bayAsked.length, unanswered: bayAsked.filter((q) => !q.answer).length }; },
    /** The handoff against what mattered for this patient (handoffScore.js). Null until the debrief. */
    get handoffScore() { return handoffScore; },
    /** Separate short reports filed apart from the patient care report, in filing order. */
    get crewReports() { return crewReports.slice(); },
    /** The chart the player filed and the audit of it against the record. Null until they file one. */
    get chart() { return chart; },
    get chartReview() { return chartReview; },
    /** Where the report was written: "desk", "cab" or "hallway". Null until a chart is opened. */
    get chartPlace() { return chartPlace; },
    get chartSeconds() { return chartSeconds; },
    get screen() { return screen; },
    /** How the player is looking back over the call: "debrief", "replay", "story" or "compare". */
    get reviewStyle() { return reviewStyle; },
    /** The patch's grade, once one has been given and judged. Null until then, which is what the
     *  shift score marks as no radio report. */
    get radioGrade() { return radioGrade; },
    get listening() { return listening; },
    get reportText() { return report?.text ?? null; },
    /** The impression the player chose and the scenario's verdict on it (shift scoring reads these). */
    get verdict() { return judged; },
    get impression() { return impression; },
    dispose() { clearTimeout(bayTimer); stopReplay(); panel.remove(); },
  };
}
