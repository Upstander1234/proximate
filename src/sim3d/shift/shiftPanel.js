// shiftPanel.js: the screens between the calls of a Medical Education shift and at its end: the call's
// grade with what to tighten up, its objectives and learning points (education/learningPoints.js),
// Next call or End shift, and the shift's score (shift/shiftScore.js) with what to work on.
// Plain DOM in the shared overlay look (ui/look.js). A call reviewed as a story carries no grade
// and no objective tally here either.
import { ensureLook, FONT, INK } from "../ui/look.js";
import { rateCall, shiftScore, shiftScoreLines } from "./shiftScore.js";
import { reviewLines, shiftLearningLines } from "../../education/learningPoints.js";
import { dailySummary, dailyTimeText } from "../call/dailyCall.js";
import { cleaningCleared, cleaningStatusLine } from "./rigCleaning.js";
import { supervisorShiftEvaluation } from "../call/supervisor.js";
import { loadDrafts, draftNotice } from "../call/unfinishedChart.js";
import { openChartDraftEditor } from "../call/chartDraftEditor.js";
import { controlledLines } from "./controlledBox.js";
import { crewReportReviewLines } from "../call/crewReports.js";

export function createShiftPanel({ mount = document.body } = {}) {
  ensureLook();
  const scrim = document.createElement("div");
  scrim.className = "px-scrim";
  scrim.dataset.shiftPanel = "";           // the automated checks find it by this
  const panel = document.createElement("div");
  panel.className = "px-panel";
  panel.style.cssText = "padding:20px 22px;min-width:min(420px,92vw);max-width:min(680px,92vw);box-sizing:border-box";
  scrim.append(panel);
  mount.append(scrim);

  const el = (tag, cls, text) => { const n = document.createElement(tag); if (cls) n.className = cls; if (text != null) n.textContent = text; return n; };
  function open(head, lines, buttons, extra = null, afterOpen = null) {
    panel.replaceChildren(el("div", "px-head", head));
    const body = el("pre");
    body.style.cssText = `margin:6px 0 14px;white-space:pre-wrap;font:14px/1.55 ${FONT.body};color:${INK.text};max-height:60vh;overflow:auto`;
    body.textContent = lines.join("\n");
    panel.append(body);
    if (extra) panel.append(extra);
    const row = el("div");
    row.style.cssText = "display:flex;flex-direction:column;gap:8px";
    const refs = {};
    for (const [label, run, go, id] of buttons) {
      const b = el("button", `px-btn${go ? " px-go" : ""}`, label);
      b.dataset.shiftAction = id;
      b.onclick = () => { if (b.disabled) return; close(); run(); };
      refs[id] = b;
      row.append(b);
    }
    panel.append(row);
    if (afterOpen) afterOpen({ refs, panel, body });
    scrim.style.display = "flex";
    if (document.pointerLockElement) document.exitPointerLock();
  }
  function close() { scrim.style.display = "none"; }

  return {
    /** After a call: its grade, and the choice to run another or end the shift. */
    between(result, n, { onNext, onEnd, cleaning = null }) {
      const lines = [`${[result.title, result.complaint].filter(Boolean).join(", ")}`];
      if (result.known?.line) lines.push("", result.known.line);
      // The story review carries no score, here either.
      if (result.review !== "story") {
        const r = rateCall(result);
        lines.push("", `Grade ${r.grade} (${r.overall} of 100): stable ${r.stab}, care ${r.practice}.`, r.line);
        if (r.gaps.length) lines.push("", "To tighten up:", ...r.gaps.map((g) => `- ${g[0].toUpperCase()}${g.slice(1)}`));
        // W313/W327: the radio habits and the rig state the call started with.
        if (result.radioHabits?.lines?.length) lines.push("", "Radio habits:", ...result.radioHabits.lines.map((l) => `- ${l}`));
        if (result.rigSupply?.texts?.length) lines.push("", "Rig at the start of the call:", ...result.rigSupply.texts.map((l) => `- ${l}`));
        // What the call asked of the crew, and what to take from it.
        lines.push("", ...reviewLines(result));
      }
      if (result.supervisor?.text) lines.push("", "Supervisor evaluation", result.supervisor.text);
      // W182: witnessed waste and any discrepancy report to the supervisor.
      if (result.controlledBox) {
        const boxLines = controlledLines(result.controlledBox);
        const notable = boxLines.filter((l) => l.startsWith("Wasted") || l.startsWith("Discrepancy report"));
        if (notable.length) lines.push("", "Controlled medicine box", ...boxLines);
      }
      // W333: separate crew reports, apart from the patient care report.
      if (result.crewReports?.length) lines.push("", "Crew reports (filed separately from the patient care report)", ...crewReportReviewLines(result.crewReports));
      if (result.reputation?.line) lines.push("", result.reputation.line);
      if (result.rideAlong?.line) lines.push("", result.rideAlong.line);
      // A multi-patient scene brings its triage tags and transport order (mci/scene.js).
      if (result.mci?.lines?.length) lines.push("", "Triage and transport order at the scene:", ...result.mci.lines);
      let extra = null, afterOpen = null, recordCleaning = () => true;
      const extras = el("div");
      const openDrafts = loadDrafts();
      if (openDrafts.length) {
        const box = el("div");
        box.dataset.openChart = "1";
        box.style.cssText = `margin:0 0 14px;padding:10px 12px;border:1px solid ${INK.rule};border-radius:3px;background:${INK.panel}`;
        const notice = el("div", "", draftNotice(openDrafts));
        notice.dataset.openChartNotice = "";
        notice.style.cssText = `margin:0 0 8px;font:13px/1.4 ${FONT.body};color:${INK.text}`;
        const btn = el("button", "px-btn", "Finish the open chart");
        btn.dataset.openChartAction = "open";
        const refresh = () => {
          const left = loadDrafts();
          notice.textContent = left.length ? draftNotice(left) : "No chart is left open.";
          btn.disabled = !left.length;
        };
        btn.onclick = () => {
          const left = loadDrafts();
          if (!left.length) { refresh(); return; }
          openChartDraftEditor({ draft: left[0], mount, onClose: refresh });
        };
        box.append(notice, btn);
        extras.append(box);
      }
      if (cleaning?.tasks?.length) {
        const done = new Set();
        let handedDirty = false, dirtyNote = "";
        const box = el("div");
        box.dataset.rigCleaning = "1";
        box.style.cssText = `margin:0 0 14px;padding:10px 12px;border:1px solid ${INK.rule};border-radius:3px;background:${INK.panel}`;
        box.append(el("div", "", "Clean and restock the rig"));
        const status = el("div");
        status.dataset.cleanStatus = "";
        status.style.cssText = `margin:4px 0 8px;font:13px/1.4 ${FONT.body};color:${INK.dim}`;
        box.append(status);
        const taskRow = el("div");
        taskRow.style.cssText = "display:flex;flex-direction:column;gap:6px;margin:0 0 8px";
        for (const task of cleaning.tasks) {
          const b = el("button", "px-btn", task.label);
          b.dataset.cleanTask = task.id;
          b.onclick = () => {
            done.add(task.id);
            b.dataset.done = "1";
            if (task.id === "replace") cleaning.onRestock?.();
            sync();
          };
          taskRow.append(b);
        }
        box.append(taskRow);
        const note = el("textarea");
        note.placeholder = "Note what is left dirty or missing";
        note.setAttribute?.("aria-label", "Dirty handover note");
        note.dataset.cleanNote = "";
        note.style.cssText = `box-sizing:border-box;width:100%;min-height:54px;margin:0 0 8px;padding:7px 9px;font:14px/1.4 ${FONT.body};color:${INK.text};background:${INK.bg};border:1px solid ${INK.rule};border-radius:3px`;
        note.oninput = () => { dirtyNote = note.value; sync(); };
        const dirtyBtn = el("button", "px-btn", "Hand the rig over dirty");
        dirtyBtn.dataset.cleanAction = "dirty";
        dirtyBtn.onclick = () => {
          if (!dirtyNote.trim()) return;
          handedDirty = true;
          dirtyBtn.dataset.done = "1";
          note.disabled = true;
          sync();
        };
        box.append(note, dirtyBtn);
        extras.append(box);
        let sync = () => {};
        const ready = () => cleaningCleared({ done: [...done], handedDirty, note: dirtyNote });
        recordCleaning = () => {
          if (!ready()) return false;
          result.rigCleaning = { tasks: [...done], handedDirty, note: handedDirty ? dirtyNote.trim() : "", used: cleaning.used ?? [], missing: cleaning.missing ?? [] };
          return true;
        };
        afterOpen = ({ refs }) => {
          sync = () => {
            const cleared = ready();
            status.textContent = cleaningStatusLine({ done: [...done], handedDirty, note: dirtyNote });
            dirtyBtn.disabled = handedDirty || !dirtyNote.trim();
            refs.next.disabled = !cleared;
            refs.end.disabled = !cleared;
          };
          sync();
        };
      }
      if (extras.children?.length) extra = extras;
      const next = () => { if (recordCleaning()) onNext(); };
      const end = () => { if (recordCleaning()) onEnd(); };
      open(`Call ${n} done`, lines, [["Next call", next, true, "next"], ["End shift", end, false, "end"]], extra, afterOpen);
    },
    /** The daily call's result (W046): grade, score, the three key times and shareable text. */
    daily(result, { date = "", onDone } = {}) {
      const summary = dailySummary(result, { date });
      const lines = [
        [result.title, result.complaint].filter(Boolean).join(", ") || "Daily call",
        "",
        `Grade ${summary.rating.grade} (${summary.rating.overall} of 100): stable ${summary.rating.stab}, care ${summary.rating.practice}.`,
        summary.rating.line,
        "",
        "Key times",
        ...summary.keyTimes.map((row) => `${row.name}: ${dailyTimeText(row.seconds)}`),
      ];
      panel.replaceChildren(el("div", "px-head", `Daily call ${date}`));
      const body = el("pre");
      body.style.cssText = `margin:6px 0 12px;white-space:pre-wrap;font:14px/1.55 ${FONT.body};color:${INK.text}`;
      body.textContent = lines.join("\n");
      const share = el("textarea");
      share.readOnly = true;
      share.value = summary.text;
      share.rows = 5;
      share.dataset.dailyShare = "1";
      share.style.cssText = `box-sizing:border-box;width:100%;resize:vertical;margin:0 0 12px;padding:8px 9px;font:13px/1.45 ${FONT.mono};color:${INK.text};background:#0E1416;border:1px solid #2C444E;border-radius:4px`;
      panel.append(body, share);
      const row = el("div");
      row.style.cssText = "display:flex;flex-direction:column;gap:8px";
      const copy = el("button", "px-btn px-go", "Copy grade and key times");
      copy.dataset.dailyAction = "copy";
      copy.onclick = async () => {
        try {
          if (navigator.clipboard?.writeText) await navigator.clipboard.writeText(summary.text);
          else throw new Error("no clipboard");
        } catch {
          share.focus(); share.select();
          try { document.execCommand("copy"); } catch { /* selectable text stays on screen */ }
        }
        copy.textContent = "Copied";
        setTimeout(() => { copy.textContent = "Copy grade and key times"; }, 1800);
      };
      row.append(copy);
      if (typeof navigator !== "undefined" && typeof navigator.share === "function") {
        const send = el("button", "px-btn", "Share grade and key times");
        send.dataset.dailyAction = "share";
        send.onclick = () => { navigator.share({ title: "Proximate daily call", text: summary.text }).catch(() => {}); };
        row.append(send);
      }
      const back = el("button", "px-btn", "Back to the menu");
      back.dataset.dailyAction = "done";
      back.onclick = () => { close(); onDone?.(); };
      row.append(back);
      panel.append(row);
      scrim.dataset.dailyPanel = "1";
      scrim.style.display = "flex";
      if (document.pointerLockElement) document.exitPointerLock();
    },
    /** The end of the shift: its score over every call run. */
    summary(results, { onDone, title = "End of shift", backLabel = "Back to the menu" }) {
      const score = shiftScore(results);
      const story = results.every((r) => r.review === "story");
      const lines = story ? results.map((r) => [r.title, r.complaint].filter(Boolean).join(", "))
        : [...shiftScoreLines(score), ...shiftLearningLines(results)];
      // The triage board of every multi-patient scene run in this shift.
      const scenes = results.filter((r) => r.mci?.lines?.length);
      if (scenes.length) {
        lines.push("", "Major incidents in this shift:");
        for (const r of scenes) lines.push("", [r.title, r.complaint].filter(Boolean).join(", "), ...r.mci.lines);
      }
      const allCrew = results.flatMap((r) => r?.crewReports ?? []);
      if (allCrew.length) lines.push("", "Crew reports (filed separately from the patient care report)", ...crewReportReviewLines(allCrew));
      const boxNotable = [...new Set(results.flatMap((r) => r?.controlledBox ? controlledLines(r.controlledBox)
        .filter((l) => l.startsWith("Wasted") || l.startsWith("Discrepancy report")) : []))];
      if (boxNotable.length) lines.push("", "Controlled medicine box", ...boxNotable);
      const lastRep = [...results].reverse().find((r) => r?.reputation?.line);
      if (lastRep) lines.push("", lastRep.reputation.line);
      const supervisor = supervisorShiftEvaluation(results);
      if (supervisor?.text) lines.push("", "Supervisor evaluation", supervisor.text);
      const dirty = results.filter((r) => r.rigCleaning?.handedDirty);
      if (dirty.length) {
        lines.push("", "Rig handed over dirty:");
        for (const r of dirty) lines.push(`${[r.title, r.complaint].filter(Boolean).join(", ")}: ${r.rigCleaning.note}`);
      }
      open(title, lines, [[backLabel, onDone, true, "done"]]);
      return score;
    },
    get open() { return scrim.style.display === "flex"; },
    dispose() { scrim.remove(); },
  };
}
