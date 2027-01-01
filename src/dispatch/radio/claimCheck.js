// claimCheck.js: reads a crew radio claim from the words themselves, then checks it against what
// the crew can see or measure in the scene state. A claim needs both halves: it must name the
// thing it is about, and the held scene state (through the W073 fact guard) must support it.
// Pure: no Babylon, no DOM, no patient engine.
import { truthfulLine } from "../../dialogue/dialogueFactGuard.js";

const CLAUSE = /[.,;!?]+|\b(?:but|however|although|though|and|yet)\b/i;
const NEG = /\b(?:no|not|without|absent|none|never|negative|cannot|can't|couldn't|don't|doesn't|didn't|isn't|aren't|wasn't|hasn't|haven't|won't|unable|failed|lost|missing)\b/i;

const clausesOf = (text) => String(text ?? "").split(new RegExp(CLAUSE.source, "gi")).map((s) => s.trim()).filter(Boolean);

function consciousClaim(text) {
  const low = String(text ?? "");
  if (/\b(?:unresponsive|unconscious|comatose|coma|out cold|passed out|obtunded|no response|doesn't respond|not responding|won't wake|won'?t wake|not waking|won'?t wake up|not awake)\b/i.test(low)) return "no";
  if (/\b(?:awake|alert|conscious|oriented|talking|responds|responding|answers|rousable)\b/i.test(low)
    && !/\b(?:not|isn't|aren't|unresponsive|unconscious)\b[^.,;!?]{0,20}\b(?:awake|alert|responding|talking)\b/i.test(low)) return "yes";
  return null;
}

function breathingClaim(text) {
  const low = String(text ?? "");
  if (/\b(?:not breathing|no breathing|no respirations?|isn'?t breathing|stopped breathing|apnei?c|apnoe?ic)\b/i.test(low)) return "none";
  if (/\b(?:agonal|barely breathing|labou?red|shallow|slow(?:ly)? breath|breathing slow|breathing shallow|breathing heavily|difficulty breathing|struggling to breathe|gasping|grunting|stridor|wheezing|fast breathing|rapid breathing|tachypneic|irregular breathing|abnormal breathing)\b/i.test(low)
    || /\bbreathing\s+(?:slowly|shallowly|rapidly|fast)\b/i.test(low)
    || /\brespirations?\b[^.,;!?]{0,20}\b(?:slow|shallow|fast|labou?red|irregular|agonal)\b/i.test(low)) return "abnormal";
  if (/\b(?:breathing (?:normally|fine|adequately|well|okay|ok|regular)|normal breathing|breathing on (?:his|her|their) own|breathing steadily|respirations? (?:are |of )?(?:normal|regular|fine))\b/i.test(low)) return "normal";
  if (/\b(?:is|he'?s|she'?s|they'?re|patient is|still)\s+breathing\b/i.test(low)
    && !/\b(?:not|isn'?t|aren'?t|stopped|difficulty)\b[^.,;!?]{0,15}\bbreathing\b/i.test(low)) return "normal";
  return null;
}

function bleedingClaim(text) {
  const low = String(text ?? "");
  if (/\b(?:no bleeding|not bleeding|bleeding (?:has )?stopped|stopped bleeding|no blood|without bleeding)\b/i.test(low)) return "no";
  if (/\b(?:bleeding|blood loss|ha?emorrhag(?:e|ing)?|spurting blood|blood (?:is )?(?:pooling|spurting|everywhere))\b/i.test(low)) return "yes";
  return null;
}

const pulseField = /\b(?:pulse|pulses?|pulseless|carotid|radial)\b/i;
function pulseClaim(text) {
  const low = String(text ?? "");
  let found = null;
  for (const clause of clausesOf(low)) {
    const m = pulseField.exec(clause);
    if (!m) continue;
    // "pulse ox" is an oxygen saturation device, not a claim that a pulse was felt.
    if (/^pulse\s+ox/i.test(clause.slice(m.index))) continue;
    const before = clause.slice(0, m.index), after = clause.slice(m.index + m[0].length);
    const negated = /\bpulseless\b/i.test(clause) || NEG.test(before)
      || /^\s*(?:is |was |are |were )?(?:absent|missing|gone|not palpable|negative|none)\b/i.test(after);
    found = !negated;
  }
  return found;
}

function ageSex(text) {
  const s = String(text ?? "");
  const ageM = s.match(/\b(\d{1,3})\s*(?:y\/o|yo\b|yof\b|yom\b|year|yr)/i);
  const age = ageM ? Number(ageM[1]) : null;
  const sex = /\b(male|man|gentleman|yom\b|\bm\/)/i.test(s) ? "male"
    : /\b(female|woman|lady|yof\b|\bf\/)/i.test(s) ? "female" : null;
  return { age, sex };
}

/** What the scene holds for one claim, normalized to the claim's own value, or null when unseen. */
function sceneValue(scene, field) {
  if (!scene) return undefined;
  const raw = scene[field];
  if (field === "pulse") {
    if (raw === true || raw === "yes") return true;
    if (raw === false || raw === "no") return false;
    const found = [...(scene.findings ?? scene.events ?? [])].reverse()
      .find((e) => e.kind === "finding" && e.what === "pulse");
    return found ? !!found.present : null;
  }
  if (raw == null) return null;
  if (field === "conscious") {
    if (raw === true || raw === "yes" || raw === "awake" || raw === "confused" || raw === "drowsy") return "yes";
    if (raw === false || raw === "no" || raw === "unconscious" || raw === "coma") return "no";
    return null;
  }
  if (field === "breathing") {
    if (["none", "normal", "abnormal"].includes(raw)) return raw;
    return null;
  }
  if (field === "bleeding") {
    if (raw === true || raw === "yes" || raw === "heavy" || raw === "severe") return "yes";
    if (raw === false || raw === "no" || raw === "none" || raw === "stopped") return "no";
    return null;
  }
  return null;
}

/**
 * Read the crew's radio claim and keep only claims the scene state supports.
 * With no scene (an isolated dispatch record test) the named claim stands on its own; with a
 * scene, each claim must match the held state and pass the W073 fact guard.
 * Returns { conscious?, breathing?, bleeding?, pulse?, age?, sex? }.
 */
export function readRadioClaims(text, scene = null) {
  const words = String(text ?? "");
  const out = {};
  const guardScene = scene && {
    ...scene,
    facts: [
      ...(scene.facts ?? []),
      ...(scene.bleeding === false ? ["no bleeding"] : []),
      ...(scene.pulse === false ? ["no pulse"] : []),
    ],
  };
  const guardOk = !guardScene || truthfulLine(words, guardScene).ok;
  if (guardOk) {
    const claims = {
      conscious: consciousClaim(words),
      breathing: breathingClaim(words),
      bleeding: bleedingClaim(words),
      pulse: pulseClaim(words),
    };
    for (const [field, claim] of Object.entries(claims)) {
      if (claim == null) continue;
      if (scene) {
        const seen = sceneValue(scene, field);
        if (seen !== claim) continue;
      }
      out[field] = field === "pulse" ? (claim ? "yes" : "no") : claim;
    }
  }
  const { age, sex } = ageSex(words);
  if (age != null) out.age = age;
  if (sex) out.sex = sex;
  return out;
}

/** True when a claim about this field is named and the scene supports it. */
export function isGroundedClaim(text, scene, field) {
  const claims = readRadioClaims(text, scene);
  return claims[field] != null;
}
