// converse.js: scripted first, a model only where it adds something. A question the script answers is
// answered at once. A question it cannot place goes to the player's model, with the scenario's facts
// and nothing else; if that fails or the reply does not hold up, the scripted answer stands.
import { buildPrompt, parseReply, guardReply } from "./brain.js";
import { askModel } from "./providers.js";

const SPOKEN = /^([A-Z][A-Z ]*):\s*"([\s\S]*)"\s*$/;

/** True when this turn should go to a model. Someone who cannot answer is never voiced by one. */
export function wantsModel(scripted, config) {
  if (!config || config.provider === "off") return false;
  if (scripted.some((h) => h.unmatched)) return true;
  return config.scope === "all" && scripted.some((h) => SPOKEN.test(h.say));
}

/**
 * @param {string} question
 * @param {{say:string, find?:string, unmatched?:boolean}[]} scripted  the instant answer
 * @returns {Promise<{heard:object[], source:"model"|"script", why?:string}>}
 */
export async function converse(question, scripted, { sheet, config, recent = [], ask = askModel, signal } = {}) {
  const unmatched = scripted.some((h) => h.unmatched);
  // Rewording: only the spoken part, and the chart keeps what the scenario wrote.
  const spoken = scripted.map((h) => SPOKEN.exec(h.say)).filter(Boolean);
  const restate = unmatched || !spoken.length ? null : spoken.map((m) => m[2]).join(" ");
  try {
    const raw = await ask(buildPrompt(sheet, question, { restate, recent }), config, { signal });
    const out = guardReply(parseReply(raw), sheet, question, { restate });
    if (!out.ok) return { heard: scripted, source: "script", why: out.why };
    const label = sheet.toBystander ? sheet.speaker.toUpperCase() : "PATIENT";
    const say = `${label}: "${out.reply}"`;
    if (restate) return { heard: [{ say }, ...scripted.filter((h) => h.find).map((h) => ({ say: "", find: h.find }))], source: "model" };
    const finds = out.factIds.map((id) => sheet.facts.find((f) => f.id === id).text);
    return { heard: [{ say }, ...finds.map((text) => ({ say: "", find: text }))], source: "model" };
  } catch (e) {
    return { heard: scripted, source: "script", why: e?.message || String(e) };
  }
}
