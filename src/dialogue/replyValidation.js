// Last check on a local-model reply before the player sees it. Pure. A rejected reply is thrown away by the
// provider, which leaves the tier-2 line in place.

const SPEECH_VERBS = "said|says|whispered|whispers|replied|replies|asked|asks|murmured|murmurs|muttered|mutters|cried|cries|shouted|shouts|groaned|groans|sighed|sighs|gasped|gasps|answered|answers|exclaimed|rushed|clutched|winced|grimaced";
const SPEECH_NARRATION = new RegExp(`\\b(he|she|they|the (patient|man|woman))\\s+(\\w+ly\\s+)?(${SPEECH_VERBS})\\b`, "i");
const STAGE_DIRECTION = /[*[\]]|^\s*\(|\)\s*$/;
const SELF_WRONG = {
  male: /\bi(['’]m| am) (a |an )?(\w+ )?(woman|girl|lady|mother|mom|pregnant)\b|\bmy (period|uterus|ovar(y|ies))\b/i,
  female: /\bi(['’]m| am) (a |an )?(\w+ )?(man|guy|boy|father|dad)\b|\bmy (prostate|testicles?)\b/i,
};
// A crew member or bystander naming the patient's current state with the other sex's pronoun.
const PRONOUN_WRONG = {
  male: /\bshe(['’]s| is| just)\b/i,
  female: /\bhe(['’]s| is| just)\b/i,
};
const OUT_OF_WORLD = /\bas an ai\b|language model|\bassistant\b|how (can|may) i (help|assist)|\bthanks?\b|thank[\s-]+you|what['’]?s up\b|keep working/i;
const BARE_STATE = /^\W*((i )?in |feeling )?(pain|distress|anxious|anxiety|scared|calm|confused|hurting|agitated|frightened|irritable|exhausted)( unprompted)?\W*$/i;

const hasQuotedProse = (t) => /["“”]/.test(t) || /(^|\s)['‘][^'’]{2,}['’](?=$|[\s.,!?])|[,.!?]['’](?=\s|$)/.test(t);

export function validateReply(text, { sex, eventType, speaker } = {}) {
  const t = String(text || "").trim();
  const bad = (reason) => ({ ok: false, reason });
  if (!t) return bad("empty");
  const patient = !speaker || speaker === "patient";
  if (STAGE_DIRECTION.test(t) || SPEECH_NARRATION.test(t) || (patient && /\bthe patient\b/i.test(t))) return bad("narration");
  if (hasQuotedProse(t)) return bad("quoted");
  if ((patient ? SELF_WRONG : PRONOUN_WRONG)[sex]?.test(t)) return bad("sex");
  if (patient && (eventType === "player_question" || /_unprompted$/.test(eventType || ""))) {
    const sentences = t.split(/[.!?]+/).filter((x) => x.trim()).length;
    if (OUT_OF_WORLD.test(t) || BARE_STATE.test(t) || sentences > 3 || t.split(/\s+/).length > 30) return bad("off-topic");
  }
  return { ok: true, reason: null };
}
