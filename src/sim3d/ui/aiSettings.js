// aiSettings.js: the pause menu's rows for how people in the call talk and listen.
import { PROVIDERS, BROWSER_MODELS } from "../../dialogue/conversation/aiConfig.js";
import { askModel, loadBrowserModel, onModelProgress } from "../../dialogue/conversation/providers.js";
import { REPLY_SCHEMA, parseReply } from "../../dialogue/conversation/brain.js";

const el = (tag, props = {}, ...children) => { const e = Object.assign(document.createElement(tag), props); e.append(...children); return e; };
const FIELD = "background:#0d161b;color:#e8eef0;border:1px solid #3b5562;border-radius:4px;padding:6px;font:inherit;width:230px";

export function aiRows(config, redraw) {
  const c = config.get();
  const row = (label, control) => {
    const r = el("label", {}, el("span", { textContent: label }), control);
    r.style.cssText = "display:flex;align-items:center;justify-content:space-between;gap:12px";
    return r;
  };
  const note = (text) => { const n = el("div", { textContent: text }); n.style.cssText = "max-width:420px;font-size:12px;color:#8fb3c0"; return n; };
  const select = (key, options, again) => {
    const s = el("select", {}, ...options.map(([value, textContent]) => el("option", { value, textContent })));
    s.value = c[key]; s.style.cssText = FIELD; s.dataset.ai = key;
    s.onchange = () => { config.set(key, s.value); if (again) redraw(); };
    return s;
  };
  const input = (key, type = "text") => {
    const i = el("input", { type, value: c[key], autocomplete: "off", spellcheck: false });
    i.style.cssText = FIELD; i.dataset.ai = key;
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

  const rows = [el("div", { textContent: "Talking with people" }),
    row("Spoken voices", check("voice")), row("Voice volume", volume), row("Graphics card for live speech (330 MB)", check("voiceGpu")),
    row("Push to talk (hold V)", check("mic")),
    row("Who answers", select("provider", PROVIDERS, true))];
  if (c.provider === "off") return rows;
  rows.push(row("Use the model for", select("scope", [["unmatched", "What the script cannot answer"], ["all", "Every answer, reworded"]])));
  if (c.provider === "browser") rows.push(row("Model", select("browserModel", BROWSER_MODELS)), note("Runs on this computer's graphics card. Nothing you say is sent anywhere."));
  if (c.provider === "anthropic") rows.push(row("API key", input("claudeKey", "password")), row("Model", input("claudeModel")),
    note("The key stays in this browser and is sent only to Anthropic. What you ask and the scenario's history go with it, billed to your account."));
  if (c.provider === "server") rows.push(row("Address", input("serverUrl")), row("Model", input("serverModel")), row("API key, if it needs one", input("serverKey", "password")),
    note("Any OpenAI-compatible server: Ollama, LM Studio, llama.cpp or a hosted provider. What you ask and the scenario's history are sent to it."));

  const status = note("");
  const test = el("button", { textContent: c.provider === "browser" ? "Download and test" : "Test" });
  test.style.cssText = "padding:8px 14px;border-radius:4px;border:1px solid #3b5562;cursor:pointer;font:inherit;color:#dfe9ec;background:#1c2f3b";
  test.onclick = async () => {
    status.textContent = "Working...";
    const off = c.provider === "browser" ? onModelProgress((p) => { if (p) status.textContent = `${Math.round(p.progress * 100)}% ${p.text}`; }) : null;
    try {
      const now = config.get();
      if (now.provider === "browser") await loadBrowserModel(now.browserModel);
      const reply = parseReply(await askModel({ system: `Reply with JSON only, matching ${JSON.stringify(REPLY_SCHEMA)}`, user: "Say hello in five words or fewer." }, now));
      status.textContent = reply ? `Working: "${reply.reply}"` : "Connected, but the reply was not readable. Try another model.";
    } catch (e) { status.textContent = `Failed: ${e?.message || e}`; } finally { off?.(); }
  };
  return [...rows, test, status];
}
