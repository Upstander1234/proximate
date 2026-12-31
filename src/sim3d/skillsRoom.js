// skillsRoom.js: the skills room's procedure list and the short note after each attempt (W045).
// Pure: no Babylon, no DOM, no protected physiology. The 3D room reuses the call's own hands-on
// interaction code and passes what happened here to be put into plain words.
import { CUFFS, cuffSizeBiasMmHg } from "../call/measurement/biases.js";
import { ARM_CM } from "../call/manualBp.js";

/** The training patient's true pressure, used only to talk about the reading afterwards. */
export const BP_TRAIN = { sbp: 124, dbp: 76, hr: 68 };

const CUFF_LABEL = { small: "Small adult cuff", adult: "Adult cuff", large: "Large adult cuff" };
const SPLINT_SITE = { armL: "Left forearm", armR: "Right forearm", legL: "Left lower leg" };
const BANDAGE_SITE = { armR: "Right forearm", legL: "Left lower leg" };

export const SKILLS = [
  { id: "bp", name: "Manual blood pressure", short: "Cuff, bulb, valve and stethoscope. Read the dial by ear.",
    choices: Object.keys(CUFFS).map((id) => ({ id, label: CUFF_LABEL[id] ?? id })) },
  { id: "splint", name: "Splint a limb", short: "Lay a splint past the injury, then tie it above and below.",
    choices: Object.keys(SPLINT_SITE).map((id) => ({ id, label: SPLINT_SITE[id] })) },
  { id: "bandage", name: "Direct pressure and bandage", short: "Heel of the hand on the wound, held without letting up.",
    choices: Object.keys(BANDAGE_SITE).map((id) => ({ id, label: BANDAGE_SITE[id] })) },
  { id: "airway", name: "Airway adjunct", short: "Size, insert and seat an oral or nasal airway.",
    choices: [
      { id: "opa-3", label: "Oral, size 3" }, { id: "opa-4", label: "Oral, size 4" }, { id: "opa-5", label: "Oral, size 5" },
      { id: "npa-28", label: "Nasal, 28 Fr" }, { id: "npa-30", label: "Nasal, 30 Fr" }, { id: "npa-32", label: "Nasal, 32 Fr" },
    ] },
];

export const skillById = (id) => SKILLS.find((s) => s.id === id) ?? null;

const sign = (n) => `${n > 0 ? "+" : ""}${n}`;

function bpNote(choiceId, result = {}) {
  const cuff = result.cuff ?? choiceId;
  const reading = result.reading ?? null;
  if (!reading) {
    const marks = result.marks ?? {};
    if (marks.sys != null) return `You marked one sound at ${marks.sys}. Pump above the systolic, release slowly, and mark both the first and last sound before the cuff empties.`;
    if (result.aborted) return "You stopped before marking a sound. Pump above the systolic, release slowly, and mark the first and last sound you hear.";
    return "You did not mark both sounds. Pump above the systolic, release slowly, and mark the first and last sound.";
  }
  const bias = cuffSizeBiasMmHg(ARM_CM, cuff);
  const wantSys = BP_TRAIN.sbp + bias, wantDia = BP_TRAIN.dbp + bias;
  const [sys, dia] = String(reading).split("/").map(Number);
  if (Math.abs(sys - wantSys) <= 2 && Math.abs(dia - wantDia) <= 2) {
    const extra = bias > 0 ? ` This cuff reads high on the arm, so the true pressure is about ${BP_TRAIN.sbp}/${BP_TRAIN.dbp}.` : "";
    return `You read ${reading}. You pumped above the systolic, released slowly and marked the first and last sound.${extra} Keep the valve slow so you do not lose the gap.`;
  }
  const parts = [];
  if (Math.abs(sys - wantSys) > 2) {
    parts.push(sys < wantSys
      ? `Your systolic was ${sys}, below the first sound (${wantSys}). Pump higher before you start to release, then mark the first sound as the pressure falls.`
      : `Your systolic was ${sys}, above the first sound (${wantSys}). Mark the first sound as it appears, not before.`);
  }
  if (Math.abs(dia - wantDia) > 2) {
    parts.push(dia > wantDia
      ? `Your diastolic was ${dia}, above the last sound (${wantDia}). Let the pressure fall further before you mark the last sound.`
      : `Your diastolic was ${dia}, below the last sound (${wantDia}). Mark the last sound as it fades, before the cuff empties.`);
  }
  if (bias > 0) parts.push(`This cuff reads about ${sign(bias)} mmHg high on the arm; a cuff that fits reads closer to ${BP_TRAIN.sbp}/${BP_TRAIN.dbp}.`);
  return `You read ${reading}. ${parts.join(" ")}`;
}

function splintNote(result = {}) {
  const ties = result.ties ?? [];
  if (result.holds) return `The splint holds above and below the injury, covers it both ways, and no tie is cutting off the limb. You laid it along the limb and pulled both ties snug. Keep the same length and check the skin below the ties.`;
  if (result.at == null) return "You did not lay the splint. Lay it along the limb first, so it reaches well past the injury both ways, then tie it above and below.";
  if (!result.covers) return "The splint did not reach well past the injury both ways. Lay it longer along the limb, with the joint on one side and the far end past the injury.";
  if (!ties.length) return "You laid the splint but did not tie it. Tie once above the injury and once below, each at least a hand width from the wound.";
  const snug = ties.filter((t) => t.snug >= 0.4 && t.snug <= 0.85);
  const loose = ties.some((t) => t.snug < 0.4), tight = ties.some((t) => t.snug > 0.85);
  const above = snug.some((t) => t.d >= 0.06), below = snug.some((t) => t.d <= -0.06);
  if (tight) return "A tie is too tight and can cut off the limb below it. Pull it less on the next try, snug enough to hold the splint without denting the skin.";
  if (loose) return "A tie is slack. Drag toward yourself until it holds the splint steady without denting the skin.";
  if (!above || !below) return `You tied ${ties.length === 1 ? "one tie" : "the ties"} too close to the injury. Put one tie above the injury and one below, each at least a hand width away.`;
  return "The splint is close, but it does not hold yet. Check that both ties are snug and that the splint reaches past the injury both ways.";
}

function bandageNote(result = {}) {
  if (result.done) return "You kept pressure on the wound without letting up until the bleeding stopped. You held the heel of your hand over the dressing. Keep that steady pressure and check the dressing before you loosen it.";
  if (result.aborted) return "You stopped before the pressure held. Put the heel of one hand on the dressing and keep it there without lifting.";
  if (result.pressing && !result.done) return "You let up before the bleeding stopped. Pressure builds only while it is steady, so keep your hand on the dressing and do not lift it to look.";
  return "You did not keep steady pressure on the wound. Put the heel of one hand on the dressing and hold it there without letting up.";
}

function airwayNote(choiceId, result = {}) {
  const info = result.result ?? result;
  const kind = result.kind ?? (String(choiceId).startsWith("opa") ? "opa" : "npa");
  const name = kind === "opa" ? "The oral airway" : "The nasal airway";
  if (info.opensAirway) {
    return kind === "opa"
      ? `${name} opened the airway. You turned it as it passed the palate and seated it at the right depth for this face. Keep the flange at the lips and recheck the fit.`
      : `${name} opened the airway. You lubricated it, kept the bevel toward the septum and ran it along the floor of the nose. Keep the flange at the nostril and recheck the fit.`;
  }
  if (info.fault === "tongueBack") return "The tip pushed the tongue back. Start the oral airway inverted (or sideways) and turn it as the tip passes the palate.";
  if (info.fault === "palate") return "The rotation tore the soft palate. In a child, go straight in over a tongue depressor without turning.";
  if (info.fault === "turbinate") return "The tip went up into the turbinates. Aim straight back along the floor of the nose, not upward, with the bevel toward the septum.";
  if (info.fault === "epistaxis") return "The nose bled. Lubricate the tip, keep the bevel toward the septum, and do not force it if it will not pass.";
  if (info.fault === "short") {
    return kind === "opa"
      ? `${name} was too short for this face. Measure from the corner of the mouth to the angle of the jaw and choose that size.`
      : `${name} was too short for this face. Measure from the nostril to the tragus and choose that size.`;
  }
  if (info.fault === "long") {
    return kind === "opa"
      ? `${name} was too long for this face. Measure from the corner of the mouth to the angle of the jaw and choose that size.`
      : `${name} was too long for this face. Measure from the nostril to the tragus and choose that size.`;
  }
  if (!info.seated) {
    return `${name} did not seat. Carry it to the opening and push steadily until the flange rests at the ${kind === "opa" ? "lips" : "nostril"}. Recheck the angle before you push again.`;
  }
  return `${name} did not open the airway. Recheck the size and the technique and try again.`;
}

/** The short note after each skills room attempt: what the player did and what to change. */
export function skillNote(skillId, choiceId, result = {}) {
  if (skillId === "bp") return bpNote(choiceId, result);
  if (skillId === "splint") return splintNote(result);
  if (skillId === "bandage") return bandageNote(result);
  if (skillId === "airway") return airwayNote(choiceId, result);
  return "The attempt is over. Pick a procedure and try again.";
}
