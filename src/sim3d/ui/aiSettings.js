// aiSettings.js: the pause menu's rows for how people in the call talk and listen.
import { PROVIDERS, BROWSER_MODELS } from "../../dialogue/conversation/aiConfig.js";
import { askModel, askCloud, loadBrowserModel, onModelProgress } from "../../dialogue/conversation/providers.js";
import { REPLY_SCHEMA, parseReply } from "../../dialogue/conversation/brain.js";
import { isTouchDevice } from "./touchControls.js";

const el = (tag, props = {}, ...children) => { const e = Object.assign(document.createElement(tag), props); e.append(...children); return e; };
const FIELD = "width:230px";
let stopBackupProgress = null; // one listener, however often the menu is redrawn

export function aiRows(config, redraw) {
  const c = config.get();
  const row = (label, control) => {
    const r = el("label", {}, el("span", { textContent: label }), control);
    r.className = "px-row";
    return r;
  };
  const note = (text) => { const n = el("div", { textContent: text }); n.className = "px-note"; return n; };
  const select = (key, options, again) => {
    const s = el("select", {}, ...options.map(([value, textContent]) => el("option", { value, textContent })));
    s.value = c[key]; s.className = "px-field"; s.style.cssText = FIELD; s.dataset.ai = key;
    s.onchange = () => { config.set(key, s.value); if (again) redraw(); };
    return s;
  };
  const input = (key, type = "text") => {
    const i = el("input", { type, value: c[key], autocomplete: "off", spellcheck: false });
    i.className = "px-field"; i.style.cssText = FIELD; i.dataset.ai = key;
    // Typing here must not drive, walk or talk. Escape still closes the menu.
    i.onkeydown = (e) => { if (e.code !== "Escape") e.stopPropagation(); };
    i.oninput = () => config.set(key, i.value.trim());
    return i;
  };
  const check = (key) => {
    const i = el("input", { type: "checkbox", checked: c[key] });
    i.dataset.ai = key; i.onchange = () => config.set(key, i.checked);
    return i;
  };
  const volume = el("input", { type: "range", min: "0", max: "1", step: "0.05", value: String(c.voiceVolume) });
  volume.oninput = () => config.set("voiceVolume", Number(volume.value));

  const rows = [el("div", { textContent: "Talking with people", className: "px-label", style: "margin-top:10px" }),
    row("Spoken voices", check("voice")), row("Voice volume", volume), row("Graphics card for live speech (330 MB)", check("voiceGpu")),
    row(isTouchDevice() ? "Hold to talk button" : "Push to talk (hold V)", check("mic")),
    row("Who answers", select("provider", PROVIDERS, true))];
  if (c.provider === "off") return rows;
  rows.push(row("Use the model for", select("scope", [["unmatched", "What the script cannot answer"], ["all", "Every answer, reworded"]])));
  if (c.provider === "cloud") {
    rows.push(note("What you say and the patient's history are sent to outside AI companies to write the reply. If none of them answers, you get the scripted answer."));
    if (globalThis.navigator?.gpu) {
      const state = note("");
      const download = () => loadBrowserModel(config.get().browserModel).catch((e) => { state.textContent = `Backup model failed: ${e?.message || e}`; });
      const box = el("input", { type: "checkbox", checked: c.backupModel });
      box.dataset.ai = "backupModel";
      box.onchange = () => { config.set("backupModel", box.checked); if (box.checked) download(); redraw(); };
      rows.push(row("Download a backup model in the background", box));
      stopBackupProgress?.();
      stopBackupProgress = null;
      if (c.backupModel) {
        const model = select("browserModel", BROWSER_MODELS);
        model.onchange = () => { config.set("browserModel", model.value); download(); };
        rows.push(row("Backup model", model), note("A download of about 1 to 4.5 GB, kept by this browser. It answers on this computer when the cloud does not."), state);
        stopBackupProgress = onModelProgress((p) => { if (p) state.textContent = p.progress >= 1 ? "Backup model ready." : `Backup model: ${Math.round(p.progress * 100)}%`; });
      }
    } else rows.push(note("This browser cannot run a backup model."));
  }
  if (c.provider === "browser") rows.push(row("Model", select("browserModel", BROWSER_MODELS)), note("Runs on this computer's graphics card. Nothing you say is sent anywhere."));
  if (c.provider === "anthropic") rows.push(row("API key", input("claudeKey", "password")), row("Model", input("claudeModel")),
    note("The key stays in this browser and is sent only to Anthropic. What you ask and the scenario's history go with it, billed to your account."));
  if (c.provider === "server") rows.push(row("Address", input("serverUrl")), row("Model", input("serverModel")), row("API key, if it needs one", input("serverKey", "password")),
    note("Any OpenAI-compatible server: Ollama, LM Studio, llama.cpp or a hosted provider. What you ask and the scenario's history are sent to it."));

  const status = note("");
  const test = el("button", { textContent: c.provider === "browser" ? "Download and test" : "Test" });
  test.type = "button"; test.className = "px-btn";
  test.onclick = async () => {
    status.textContent = "Working...";
    const off = c.provider === "browser" ? onModelProgress((p) => { if (p) status.textContent = `${Math.round(p.progress * 100)}% ${p.text}`; }) : null;
    try {
      const now = config.get();
      if (now.provider === "browser") await loadBrowserModel(now.browserModel);
      // The cloud test goes to the route itself, so a backup model cannot answer for it.
      const reply = parseReply(now.provider === "cloud" ? await askCloud({ kind: "test" })
        : await askModel({ system: `Reply with JSON only, matching ${JSON.stringify(REPLY_SCHEMA)}`, user: "Say hello in five words or fewer." }, now));
      status.textContent = reply ? `Working: "${reply.reply}"` : "Connected, but the reply was not readable. Try another model.";
    } catch (e) { status.textContent = `Failed: ${e?.message || e}`; } finally { off?.(); }
  };
  return [...rows, test, status];
}
