// shiftPanel.js: the screens between the calls of a Medical Education shift and at its end: the call's
// grade with what to tighten up, its objectives and learning points (education/learningPoints.js),
// Next call or End shift, and the shift's score (shift/shiftScore.js) with what to work on.
// Plain DOM in the shared overlay look (ui/look.js). A call reviewed as a story carries no grade
// and no objective tally here either.
import { ensureLook, FONT, INK } from "../ui/look.js";
import { rateCall, shiftScore, shiftScoreLines } from "./shiftScore.js";
import { reviewLines, shiftLearningLines } from "../../education/learningPoints.js";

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
  function open(head, lines, buttons) {
    panel.replaceChildren(el("div", "px-head", head));
    const body = el("pre");
    body.style.cssText = `margin:6px 0 14px;white-space:pre-wrap;font:14px/1.55 ${FONT.body};color:${INK.text};max-height:60vh;overflow:auto`;
    body.textContent = lines.join("\n");
    panel.append(body);
    const row = el("div");
    row.style.cssText = "display:flex;flex-direction:column;gap:8px";
    for (const [label, run, go, id] of buttons) {
      const b = el("button", `px-btn${go ? " px-go" : ""}`, label);
      b.dataset.shiftAction = id;
      b.onclick = () => { close(); run(); };
      row.append(b);
    }
    panel.append(row);
    scrim.style.display = "flex";
    if (document.pointerLockElement) document.exitPointerLock();
  }
  function close() { scrim.style.display = "none"; }

  return {
    /** After a call: its grade, and the choice to run another or end the shift. */
    between(result, n, { onNext, onEnd }) {
      const lines = [`${[result.title, result.complaint].filter(Boolean).join(", ")}`];
      // The story review carries no score, here either.
      if (result.review !== "story") {
        const r = rateCall(result);
        lines.push("", `Grade ${r.grade} (${r.overall} of 100): stable ${r.stab}, care ${r.practice}.`, r.line);
        if (r.gaps.length) lines.push("", "To tighten up:", ...r.gaps.map((g) => `- ${g[0].toUpperCase()}${g.slice(1)}`));
        // What the call asked of the crew, and what to take from it.
        lines.push("", ...reviewLines(result));
      }
      // A multi-patient scene brings its triage tags and transport order (mci/scene.js).
      if (result.mci?.lines?.length) lines.push("", "Triage and transport order at the scene:", ...result.mci.lines);
      open(`Call ${n} done`, lines, [["Next call", onNext, true, "next"], ["End shift", onEnd, false, "end"]]);
    },
    /** The end of the shift: its score over every call run. */
    summary(results, { onDone }) {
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
      open("End of shift", lines, [["Back to the menu", onDone, true, "done"]]);
      return score;
    },
    get open() { return scrim.style.display === "flex"; },
    dispose() { scrim.remove(); },
  };
}
