// voiceCommands.js: the 2D game's voice commands in the 3D call. Two kinds, the same as there:
// an order to the partner by name ("Sam, check a sugar") and a command for your own hands
// ("give naloxone"), which waits for "confirm" or "deny". The matching is the 2D game's own
// (hooks/useVoiceCommands.js). An order goes to the partner the way a typed or spoken line does,
// and your own command runs the same entry the interaction ring would, with the same refusals.
import { matchTask, matchPlayerAction } from "../../hooks/useVoiceCommands.js";
import { TASKS } from "../../gear.js";
import { PARTNER_TASKS } from "../../call/partner.js";
import { STEPS } from "./partnerTalk.js";
import { ensureLook } from "../ui/look.js";

// [G] how long a command waits for its "confirm" before it is dropped: seconds of play, so a pause
// or a slow frame does not use it up
export const PENDING_S = 20;

const esc = (t) => String(t).replace(/&/g, "&amp;").replace(/</g, "&lt;");
const quote = (t) => t.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

/**
 * What was said to the partner, with their name taken off, or null when the line was not to them.
 * A name counts at the start or the end of the line, where someone being spoken to is named, so
 * "do you have a partner" is not an order.
 */
export function toPartner(text, name) {
  const t = String(text ?? "").trim();
  const first = String(name ?? "").split(" ")[0];
  if (!first) return null;
  const names = [...new Set([name, first])].map(quote).join("|");
  const lead = t.match(new RegExp(`^(?:(?:hey|okay|ok|alright|yo)[\\s,]+)?(?:${names}|partner)(?![a-z])[\\s,.!?:;-]*`, "i"));
  if (lead) return t.slice(lead[0].length).trim();
  const tail = t.match(new RegExp(`[\\s,]+(?:${names})[\\s.!?]*$`, "i"));
  return tail ? t.slice(0, tail.index).trim() : null;
}

/** A command for your own hands starts with its verb. "Do you take anything?" and "give me your arm" do not. */
export const isSelfCommand = (text) => /^\s*(?:(?:okay|ok|alright)[\s,]+)?(push|give|administer|start|do|perform)\b(?!\s+(me|you|us|we|they|i|he|she|it)\b)/i.test(String(text ?? ""));

/** "yes" or "no" to a waiting command, or null. Only a short line counts. */
export function answerTo(text) {
  const t = String(text ?? "").toLowerCase().replace(/[^a-z\s]/g, " ").trim();
  if (!t || t.split(/\s+/).length > 3) return null;
  if (/\b(deny|denied|no|negative|cancel)\b/.test(t)) return "no";
  return /\b(confirm|confirmed|yes|affirmative)\b/.test(t) ? "yes" : null;
}

// The partner's jobs under the words people say for them. The 2D task names are used without
// their everyday words ("check", "with", "apply"), which would turn small talk into an order.
const PLAIN = /\b(check|with|apply|attach|full|set|of|the|blood|ventilate)\b/gi;
const VOCAB = [
  ...PARTNER_TASKS.flatMap((p) => {
    const t = TASKS.find((x) => x.id === p.id);
    const name = t?.name.replace(PLAIN, " ").replace(/\s+/g, " ").trim();
    return name ? [{ id: p.id, name }] : [];
  }),
  { id: "cpr", name: "CPR" },
];
// Lines the partner's own talk already handles: it must not be read again as an order.
const NOT_AN_ORDER = /\?\s*$|^(no,?\s+)?(don'?t|do not|hold|stop|never ?mind|cancel|what|whats|what's|did|do we|is|are|how|let'?s|we|i)\b/i;

// What people call a few of the ring's actions, beside the label on it. Keyed by action id.
const ALIASES = {
  narcan: ["narcan"], gluc: ["blood sugar", "sugar", "finger stick"], cuff: ["BP cuff"], ox: ["pulse ox"],
  pupils: ["pupils"], avpu: ["AVPU"], suction: ["suction"], fast: ["stroke check"],
};

const val = (v) => (typeof v === "function" ? v() : v);

/** Every entry of the ring, branches opened: {leaf, branch}, each {id, label, node}. */
export function flattenActions(nodes) {
  const leaves = [], branches = [];
  const walk = (list, above) => {
    for (const node of list ?? []) {
      const disabled = above ?? (val(node.disabled) ? val(node.reason) || "You can't do that now." : null);
      const entry = { id: node.id, label: String(val(node.label) ?? ""), node, why: disabled };
      if (node.children) { branches.push(entry); walk(val(node.children), disabled); }
      else if (node.run) leaves.push(entry);
    }
  };
  walk(nodes, null);
  return { leaves, branches };
}

const named = (entries) => entries.flatMap((e) => [e, ...(ALIASES[e.id] ?? []).map((label) => ({ ...e, label }))]);

// Errors after which asking again would only fail again.
const NO_MIC = new Set(["not-allowed", "service-not-allowed", "audio-capture", "language-not-supported"]);

/**
 * The 2D game's open microphone: the browser's own speech recognition, kept running while wanted.
 * A small sign says when it is listening. set(false) drops whatever was half heard.
 */
export function createListener({ onText, mount = globalThis.document?.body,
  Ctor = globalThis.SpeechRecognition ?? globalThis.webkitSpeechRecognition }) {
  let rec = null, wanted = false, retry = 0, sign = null;
  function show(text) {
    if (!mount) return;
    if (!text) { sign?.remove(); sign = null; return; }
    if (!sign) {
      ensureLook();
      sign = document.createElement("div");
      sign.dataset.voiceListening = "1";
      sign.className = "px-glass px-label";
      sign.style.cssText = "position:fixed;left:50%;top:12px;transform:translateX(-50%);z-index:20;padding:5px 10px;color:#E8E6DD;pointer-events:none";
      mount.append(sign);
    }
    sign.textContent = text;
  }
  function start() {
    const r = new Ctor();
    let failed = false, trouble = false;
    r.continuous = true; r.interimResults = false; r.lang = "en-US";
    r.onstart = () => show("Voice commands: listening");
    r.onresult = (e) => {
      for (let i = e.resultIndex ?? e.results.length - 1; i < e.results.length; i++) {
        const text = e.results[i]?.[0]?.transcript;
        if (text) onText(text);
      }
    };
    r.onerror = (e) => { trouble = e?.error !== "no-speech"; failed = NO_MIC.has(e?.error); };
    // Browsers end a session after a silence: start another while still wanted.
    r.onend = () => {
      rec = null;
      if (failed) show("Voice commands: the microphone is not available");
      else if (wanted) retry = setTimeout(start, trouble ? 3000 : 250);
    };
    rec = r;
    try { r.start(); } catch { rec = null; show("Voice commands: the microphone is not available"); }
  }
  function stop() {
    clearTimeout(retry);
    const r = rec; rec = null;
    if (r) { r.onstart = r.onresult = r.onerror = r.onend = null; try { r.abort(); } catch { /* not started */ } }
    show(null);
  }
  return {
    set(on) {
      if (!Ctor || !!on === wanted) return;
      wanted = !!on;
      if (wanted) start(); else stop();
    },
    dispose() { wanted = false; stop(); },
  };
}

/**
 * @param {function} p.partner   () => {name, orderable, offering, hear(text), order(id), stopBagging()} or null
 * @param {function} p.actions   () => the patient's ring entries
 * @param {function} p.blocked   () => why your own hands cannot take a command now, or null
 * @param {function} p.note      writes a line to the call's feed
 */
export function createVoiceCommands({ partner, actions, blocked = () => null, note, mount = globalThis.document?.body, signal }) {
  let pending = null; // { id, label, left }
  let banner = null;

  function show() {
    if (!mount) return;
    banner?.remove(); banner = null;
    if (!pending) return;
    ensureLook();
    banner = document.createElement("div");
    banner.dataset.voiceConfirm = "1";
    banner.className = "px-glass";
    banner.style.cssText = "position:fixed;right:12px;top:64px;z-index:22;max-width:300px;padding:10px 12px;color:#E8E6DD";
    const text = document.createElement("div");
    text.textContent = `${pending.label}: are you sure? Say "confirm" or "deny".`;
    const row = document.createElement("div");
    row.style.cssText = "display:flex;gap:8px;margin-top:8px";
    for (const [label, yes] of [["Confirm (Y)", true], ["Deny (N)", false]]) {
      const b = document.createElement("button");
      b.type = "button"; b.className = "px-btn" + (yes ? " px-go" : ""); b.textContent = label;
      b.style.cssText = "width:auto;justify-content:center";
      b.addEventListener("click", () => answer(yes));
      row.append(b);
    }
    banner.append(text, row);
    mount.append(banner);
  }

  function drop(line) { pending = null; show(); if (line) note(line); }

  function answer(yes) {
    if (!pending) return;
    const { id, label } = pending;
    if (!yes) { drop("Standing down."); return; }
    // Looked up again now: the scene may have moved on since it was asked.
    const entry = flattenActions(actions()).leaves.find((e) => e.id === id);
    const why = blocked() ?? (entry ? entry.why : `"${label}" is no longer there to do.`);
    drop(why ? esc(why) : null);
    if (!why) entry.node.run();
  }

  function order(rest, mate) {
    if (!rest) { mate.say("Yeah?"); return; }
    if (/^(stop|quit)\s+(bagging|squeezing|ventilating)\b/i.test(rest) && mate.stopBagging()) return;
    const direct = !NOT_AN_ORDER.test(rest) && !STEPS.some((s) => s.re.test(rest));
    const job = direct && mate.orderable ? matchTask(rest, VOCAB) : null;
    if (job) mate.order(job.id);
    else mate.hear(rest);
  }

  /** A command for your own hands. True when the line was taken as one. */
  function self(text) {
    if (!isSelfCommand(text)) return false;
    const { leaves, branches } = flattenActions(actions());
    const hit = matchPlayerAction(text, named(leaves));
    if (!hit) {
      // A whole group was named ("start oxygen"): which one is the player's to say.
      const group = matchPlayerAction(text, named(branches));
      if (!group) return false;
      note(`${esc(group.label)}: say which one.`);
      return true;
    }
    const why = blocked() ?? hit.why;
    if (why) { note(esc(why)); return true; }
    const label = leaves.find((e) => e.id === hit.id).label;
    pending = { id: hit.id, label, left: PENDING_S };
    note(`You want to: ${esc(label)}. Say confirm or deny.`);
    show();
    return true;
  }

  if (typeof addEventListener === "function" && signal) {
    addEventListener("keydown", (e) => {
      if (!pending || e.repeat || (e.code !== "KeyY" && e.code !== "KeyN")) return;
      answer(e.code === "KeyY");
    }, { signal });
  }

  return {
    /**
     * A line the player said aloud. True when it was a command and has been dealt with; false means
     * it is ordinary talk. Hands-free (an open microphone) takes commands and ignores the rest.
     */
    heard(text, { handsFree = false } = {}) {
      const said = String(text ?? "").trim();
      if (!said) return false;
      const yn = answerTo(said);
      if (pending && yn) { answer(yn === "yes"); return true; }
      const mate = partner();
      const rest = mate ? toPartner(said, mate.name) : null;
      if (rest != null) { order(rest, mate); return true; }
      if (handsFree && mate?.offering && yn) { mate.hear(said); return true; }
      if (self(said)) return true;
      if (handsFree && isSelfCommand(said)) note(`"${esc(said)}": didn't catch what to do.`);
      return false;
    },
    /** Called as the call runs: an unanswered command lapses. */
    tick(dt) { if (pending && (pending.left -= dt) <= 0) drop("Standing down."); },
    get pending() { return pending && { id: pending.id, label: pending.label }; },
    dispose() { pending = null; banner?.remove(); banner = null; },
  };
}
