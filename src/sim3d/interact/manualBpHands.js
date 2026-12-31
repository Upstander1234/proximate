// manualBpHands.js: the manual blood pressure interaction, shared by the call overlay
// (call/sceneUi.js) and the skills room (SkillsRoom3d.jsx). A cuff of the size picked, a bulb
// (hold H), a valve (hold V, Shift wide open), a stethoscope listening in the elbow, and M to
// mark the number under the needle. The reading is only what the player marked.
import { CUFFS } from "../../call/measurement/biases.js";
import { createManualBp } from "../../call/manualBp.js";
import { onKeysLost } from "../player/keyGuard.js";

/** A dial from 0 to 300 mmHg over 300 degrees, ticked every 10 and numbered every 40. */
export function bpGaugeSvg() {
  const at = (mmHg, r) => { const a = (mmHg - 150) * Math.PI / 180; return [85 + r * Math.sin(a), 85 - r * Math.cos(a)]; };
  let marks = "";
  for (let p = 0; p <= 300; p += 2) {
    const [x1, y1] = at(p, 78), [x2, y2] = at(p, p % 20 === 0 ? 66 : p % 10 === 0 ? 70 : 74);
    marks += `<line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" stroke="#1b2226" stroke-width="${p % 20 === 0 ? 1.6 : 0.6}"/>`;
    if (p % 40 === 0) { const [x, y] = at(p, 55); marks += `<text x="${x}" y="${y + 3}" font-size="9" text-anchor="middle" fill="#1b2226">${p}</text>`; }
  }
  return `<svg viewBox="0 0 170 170" width="170" height="170"><circle cx="85" cy="85" r="83" fill="#e9ecea" stroke="#2d3a40" stroke-width="3"/>${marks}
    <line data-needle x1="85" y1="85" x2="85" y2="14" stroke="#b3261e" stroke-width="2" transform="rotate(-150 85 85)"/><circle cx="85" cy="85" r="5" fill="#2d3a40"/></svg>`;
}

/**
 * Options: signal, now, dial (the gauge element, optional), getVitals, say(text), record(kind, extra),
 * onReading(reading), poss. The call passes its own note and event record; the skills room passes
 * its own note sink and a no-op record.
 */
export function createManualBpHands({ signal, now, dial = null, getVitals, say = () => {}, record = () => {}, onReading, poss = "their" }) {
  const state = { bp: null, steth: false, last: 0, beat: 0, beats: 0 };
  const held = new Set();
  const needle = dial?.querySelector?.("[data-needle]") ?? null;
  let audio = null;
  const tap = () => {
    state.beats++;
    const Ctx = typeof window !== "undefined" && (window.AudioContext || window.webkitAudioContext);
    if (!Ctx) return;
    audio ??= new Ctx();
    const osc = audio.createOscillator(), gain = audio.createGain(), t = audio.currentTime;
    osc.frequency.setValueAtTime(85, t); osc.frequency.exponentialRampToValueAtTime(60, t + 0.08);
    gain.gain.setValueAtTime(0.5, t); gain.gain.exponentialRampToValueAtTime(0.001, t + 0.1);
    osc.connect(gain).connect(audio.destination); osc.start(t); osc.stop(t + 0.11);
  };
  const BP_KEYS = new Set(["KeyH", "KeyV", "ShiftLeft", "ShiftRight"]);
  const mark = () => {
    if (!state.bp) return;
    const before = state.bp.reading();
    state.bp.mark();
    const r = state.bp.reading();
    if (r && !before) {
      if (onReading) onReading(r);
      else say(`Blood pressure ${r} by cuff and stethoscope.`);
    }
  };
  if (typeof addEventListener === "function") {
    addEventListener("keydown", (e) => {
      if (BP_KEYS.has(e.code)) held.add(e.code);
      if (e.code === "KeyM" && !e.repeat) mark();
    }, { signal });
    addEventListener("keyup", (e) => held.delete(e.code), { signal });
    // A release that will never arrive: let the bulb and valve go.
    onKeysLost(() => held.clear(), { signal });
  }
  const remove = () => {
    state.bp = null;
    if (dial) dial.style.display = "none";
    say("Cuff off.");
    record("detach", { id: "bpcuff" });
  };
  const put = (size) => {
    state.bp = createManualBp(size);
    state.last = now();
    if (dial) dial.style.display = "block";
    say(`${size[0].toUpperCase()}${size.slice(1)} cuff (${CUFFS[size].w} x ${CUFFS[size].l} cm) on ${poss} left upper arm.`);
    record("attach", { id: "bpcuff", size });
  };
  const setSteth = (on, silent = false) => {
    state.steth = !!on;
    if (!silent) say(state.steth ? `Stethoscope bell in the crook of ${poss} left elbow.` : "Stethoscope away.");
  };
  const toggleSteth = () => setSteth(!state.steth);
  function update() {
    const bp = state.bp;
    if (!bp) return;
    const t = now(), dt = Math.max(0, Math.min(1, t - state.last));
    state.last = t;
    if (held.has("KeyH")) bp.pump(dt);
    else if (held.has("KeyV")) bp.release(dt, held.has("ShiftLeft") || held.has("ShiftRight"));
    if (needle) needle.setAttribute("transform", `rotate(${-150 + bp.pressure} 85 85)`);
    const v = getVitals();
    if (state.steth && v.hr > 0 && t - state.beat >= 60 / v.hr) {
      state.beat = t;
      if (bp.audible(v)) tap();
    }
  }
  return {
    put, remove, setSteth, toggleSteth, update, mark,
    get cuffed() { return !!state.bp; },
    get steth() { return state.steth; },
    get hands() {
      return {
        cuff: !!state.bp, steth: state.steth,
        pumping: !!state.bp && held.has("KeyH"), releasing: !!state.bp && held.has("KeyV"),
      };
    },
    /** For checks: cuff pressure, what has been marked, and how many sounds have played. */
    get value() { return state.bp && { pressure: state.bp.pressure, ...state.bp.marks, beats: state.beats }; },
    dispose() { audio?.close(); },
  };
}
