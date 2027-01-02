// exam.js: the hands-on assessment in the 3D scene. Responsiveness, skin,
// head-to-toe, breath sounds.
//
// None of the clinical content is written here. Every finding comes from the
// 2D exam library (../../actions.js LIB) run through the same composition the
// 2D game uses (../../palpation.js examSource), so a scenario's own probes
// override still wins and there is exactly one set of findings in the project
// rather than a second set that can drift from the first. What this file adds
// is the ORDER the work is done in and WHERE the hands go: a survey runs head
// to toe, and a chest is listened to field by field rather than as one verdict
// per side.
//
// Two things are deliberately read off the scene rather than assumed:
//   - which acts a region has at all. The sweep lists whatever LIB declares for
//     that region at or below the provider's level, so adding an act to the 2D
//     library puts it in the 3D sweep with no change here.
//   - whether the back of the chest can be reached. You cannot auscultate
//     posteriorly through a mattress: a patient lying down offers the anterior
//     fields only until somebody sits or rolls them.

import { LIB } from "../../actions.js";
import { examSource } from "../../palpation.js";
import { scenOf } from "../../call/crewTask.js";
import { lungSound } from "../../physio/auscultation.js";
import { HEART_SPOTS, heartWords } from "./auscultate3d.js";
import { crewHands } from "./edBay.js";
import { skinByTouch, TOO_DIM } from "./patientLight.js";
import { burnFinding } from "../people/burns.js";
import { ankleLegSteps } from "./ankleExam.js";
import { negativeFinding } from "./negativeFindings.js";

/**
 * The survey, in the order it is done, and the body region each step examines.
 * `region` is the 2D library's own region key, so the acts are looked up and
 * not listed here. Head and airway are missing on purpose: pupils, the airway
 * look and AVPU are each their own step in the medical menu already, and the
 * stroke check is too, so the head only shows for a provider with more to do there.
 */
export const SWEEP = [
  { id: "sweep_head", label: "Head and face", region: "head" },
  { id: "sweep_neck", label: "Neck", region: "neck" },
  { id: "sweep_chest", label: "Chest", region: "torso" },
  { id: "sweep_abdo", label: "Abdomen", region: "abdo" },
  { id: "sweep_armR", label: "Right arm", region: "armR" },
  { id: "sweep_armL", label: "Left arm", region: "armL" },
  { id: "sweep_legR", label: "Right leg", region: "legR" },
  { id: "sweep_legL", label: "Left leg", region: "legL" },
];

// Acts the 3D scene already offers somewhere else. Listing them twice would put
// the same finding on two pills and let a player "find" it twice. breathingCheck
// is the primary survey's own look at whether the chest is moving, which the scene
// has as "look"; askThirst is a question and belongs in the interview, not in a
// pair of hands running down a body. fetalHeartTones stays: it answers honestly for
// a patient who is not pregnant, and ruling it out is itself a finding worth filing.
// The stroke screen is done on the patient, step by step (./strokeCheck.js).
const ELSEWHERE = new Set(["loc", "pupils", "airwayLook", "skin", "cyan", "lungs", "heart", "strokeScreen",
  "bpR", "bpL", "breathingCheck", "askThirst"]);

/** Every assessment act a region has, at or below `maxLevel`, minus the ones on the menu elsewhere. */
export function regionActs(region, maxLevel = 1) {
  return LIB.filter((a) => a.region === region && a.tab === "assess"
    && (a.lvl ?? 0) <= maxLevel && !ELSEWHERE.has(a.id));
}

// Side by side at each level, top down: the comparison is the point, so the
// fields are paired rather than one lung finished before the other is started.
// A is the front of the chest, P the back.
export const LUNG_FIELDS = [
  { id: "RUA", label: "Right apex" }, { id: "LUA", label: "Left apex" },
  { id: "RMA", label: "Right mid" }, { id: "LMA", label: "Left mid" },
  { id: "RLA", label: "Right base" }, { id: "LLA", label: "Left base" },
  { id: "RLP", label: "Right base, posterior", back: true },
  { id: "LLP", label: "Left base, posterior", back: true },
];

// The postures a patient can be auscultated from behind in. Anything else means
// the back of the chest is against a bed, a sofa or the floor. Of the staged
// scenarios, ten sit and five lie, so this genuinely splits the library.
const SITTING = new Set(["bedSit", "floorSit", "sofaSit", "chairSit", "stand"]);

/** The postures with the back of the chest against something. The rest of the library sits. */
export const LYING = new Set(["supine", "bed", "sofaLie", "bedProp", "bedLegUp", "bedLeft", "bedRight"]);

/**
 * Where a patient sat forward ends up: onto the edge of the bed, up against the sofa, or up off
 * the floor. A posture with nowhere to sit keeps the patient where they are.
 */
export const SIT_FORWARD = { supine: "floorSit", bed: "bedSit", sofaLie: "sofaSit", bedProp: "bedSit", bedLegUp: "bedSit", bedLeft: "bedSit", bedRight: "bedSit" };

/**
 * [G] Hands needed to roll a patient onto their side and hold them there. Two is one rescuer at
 * the shoulder and hip and one listening, which is the least a roll can be done with; a single
 * medic cannot hold a patient on their side and work the bell at the same time, which is the real
 * reason the posterior fields get skipped in the field. Spinal precautions make it three in life
 * and are not modelled: nothing in the 3D scene tracks them yet.
 */
export const ROLL_HANDS = 2;

/** Said when the posterior fields are not on offer, so their absence reads as a reason. */
export const BACK_OUT_OF_REACH = "The back of the chest is against the bed. You would have to sit them forward to listen there.";

/** What one field sounds like, in the words a provider would use out loud. */
const FIELD_WORDS = {
  clear: "clear", wheeze: "wheezing", crackles: "crackles", rhonchi: "rhonchi",
  rub: "a rub", stridor: "stridor", dull: "dull and reduced",
  diminished: "diminished", absent: "no air moving at all", none: "nothing, no air moving",
};
// Findings that belong in the handoff on their own, not just in the log.
const FIELD_SEVERE = new Set(["absent", "diminished", "none", "dull", "stridor"]);

/**
 * The exam, bound to one patient runtime.
 *
 * `note` prints a line for the player, `record` files it with the call so the
 * chart and the handoff can be audited against it (../call/careReport.js), and
 * both are the scene UI's own, handed in rather than reinvented.
 */
/**
 * `takes(id, run)` is how long the act holds the player's hands (call/examTime.js). It answers
 * "later" (it has the act and will run it), "refused" (the hands are full, nothing happens) or
 * "now" (run it). Left out, every act is instant, which is what it was before.
 * `hear(id)` is called as the stethoscope goes on, so it can be heard (./auscultate3d.js).
 * `seesColor()` is whether there is light enough on the patient to tell color (./patientLight.js).
 * `burns` is what was painted on the body for a built burn case (../people/burns.js), or null.
 */
export function createExam({ runtime, note, record, maxLevel = 1, takes = null, hear = null, seesColor = () => true, burns = null, extraSweep = null, quietGate = null }) {
  // A number, or a function read each time: a shift's certification can change at the lockers.
  const top = () => (typeof maxLevel === "function" ? maxLevel() : maxLevel);
  const s = runtime.state;
  const probes = () => scenOf(s)?.probes ?? {};
  const done = new Set();

  /** A check that came back clear is kept as its own record, apart from the positive finding. */
  function fileNegative(step, out) {
    const n = negativeFinding(step, out);
    if (n) record("negative", { what: n.what, text: n.text, label: n.label });
  }

  /** The ankle call's extra leg exam: static findings on the right leg, in the survey's own style. */
  function legAct(step) {
    done.add(step.id);
    note(step.text);
    record("finding", { what: step.id, text: step.text, ...(step.find ? { find: step.find } : {}) });
    return { id: step.id, say: step.text };
  }
  const legExam = () => {
    const steps = ankleLegSteps(runtime.scenario?.S?.condition);
    if (!steps.length) return [];
    const allDone = () => steps.every((x) => done.has(x.id));
    return [{
      id: "sweep_leg_exam",
      label: () => `Examine the leg above the ankle${allDone() ? " (done)" : ""}`,
      children: () => steps.map((step) => ({
        id: `sweep_${step.id}`,
        label: () => `${step.label}${done.has(step.id) ? " (done)" : ""}`,
        run: () => (!takes || takes(`sweep_${step.id}`, () => legAct(step)) === "now" ? legAct(step) : null),
      })),
    }];
  };

  /** Run one 2D act and tell the player what it found. */
  function act(a) {
    // A refill is watched: pink coming back into a nail bed, which is color and nothing else.
    if (a.id === "capRefill" && !seesColor()) { note("It is too dim to see the color come back."); return null; }
    const out = examSource(a, probes()[a.probe], s, runtime.vitals);
    if (!out?.say) return null;
    done.add(a.id);
    note(out.say);
    record("finding", { what: a.probe ?? a.id, text: out.say, ...(out.find ? { find: out.find } : {}) });
    fileNegative({ id: a.id, label: a.label }, out);
    return out;
  }

  /** AVPU. The act reads the engine's own consciousness; this only runs it. */
  const avpu = () => act(LIB.find((a) => a.id === "loc"));

  /**
   * Skin and cyanosis together, because that is one look: you take the back of
   * your hand to the forehead and glance at the lips in the same movement.
   */
  function skin() {
    if (!seesColor()) return skinInTheDim();
    const colour = act(LIB.find((a) => a.id === "skin"));
    const lips = act(LIB.find((a) => a.id === "cyan"));
    if (burns?.seen.has("head")) lookAtSkin("head");
    return { colour, lips };
  }

  /**
   * The burns in one survey region, or over the whole body with no region. The skin is the same
   * one that was painted, so the finding cannot disagree with what is on screen.
   */
  function lookAtSkin(region = null) {
    if (!burns) return null;
    if (!seesColor()) { if (region) note("It is too dim to see the skin."); return null; }
    const { burned, text } = burnFinding(burns, region, backReachable());
    if (region) done.add(`skin_${region}`);
    note(text);
    record("finding", { what: "burns", text, ...(burned ? { find: text } : {}) });
    return { burned, text };
  }

  /** The same movement with the glance left out of it: what the hand feels, and nothing of the lips. */
  function skinInTheDim() {
    const a = LIB.find((x) => x.id === "skin");
    const felt = skinByTouch(examSource(a, probes()[a.probe], s, runtime.vitals)?.say);
    note(`${felt} ${TOO_DIM}`.trim());
    if (felt) record("finding", { what: "skin", text: `${felt} Color not seen.` });
    return { colour: null, lips: null };
  }

  // How the patient is lying, which starts as the scenario staged them and is the player's to
  // change. The scenario's own field stays read-only: this is the live posture.
  let posture = runtime.scenario?.staging?.posture ?? null;
  // Held on their side by somebody, for as long as somebody is holding them. A roll is not a
  // posture: the moment the hands come off, the patient is flat again.
  let rolled = posture === "bedLeft" || posture === "bedRight";   // staged on a side: already rolled
  // Which side the two-rescuer roll turns them onto. A staged side keeps that side; otherwise
  // the roll goes toward the patient's left, away from the arm folded across the chest.
  let rollSide = posture === "bedRight" ? "right" : "left";
  // What they were lying like before they were sat forward, or null if they have not been.
  let satFrom = null;

  /** Hands at the patient, our crew's own. The bay counts the same way (call/edBay.js). */
  const handsHere = () => crewHands(runtime.crew ?? 2);

  /**
   * Can the bell get to the back of the chest right now. Either the patient is sitting, or
   * somebody is holding them on their side.
   */
  const backReachable = () => rolled || SITTING.has(posture);

  /**
   * Sitting a patient forward is theirs to do as much as ours: somebody who cannot hold
   * themselves up has to be held there, which takes a second pair of hands.
   */
  function canSitForward() {
    if (!LYING.has(posture) || !SIT_FORWARD[posture]) return { ok: false, why: "They are already sitting up." };
    const holdsSelf = (runtime.vitals?._cons ?? runtime.vitals?.cons) === "alert";
    if (!holdsSelf && handsHere() < 2) {
      return { ok: false, why: "They cannot hold themselves up, and you have nobody to hold them there." };
    }
    return { ok: true, holdsSelf };
  }

  /** A roll is hands only: the patient does nothing, which is the point of rolling them. */
  function canLogroll() {
    if (!LYING.has(posture)) return { ok: false, why: "They are sitting up. Lean them forward instead." };
    if (rolled) return { ok: false, why: "They are already on their side." };
    const hands = handsHere();
    if (hands < ROLL_HANDS) {
      return { ok: false, why: "You cannot hold them on their side and listen at the same time." };
    }
    return { ok: true, hands };
  }

  /**
   * Tell the engine how the patient is lying. Five pregnancy conditions in ../../physio/
   * conditions.js read `s.supine` to decide whether the uterus is compressing the vena cava
   * (obstetric.js, aortocaval compression), and nothing in the project wrote it, so every one of
   * them was permanently relieved. Flat on the back compresses; held on her side does not, because
   * a roll onto the side IS the left lateral position the tilt procedure exists to reach.
   */
  function tellPosture() {
    s.supine = LYING.has(posture) && !rolled;
  }
  tellPosture();

  function sitForward() {
    const can = canSitForward();
    if (!can.ok) { note(can.why); return can; }
    const was = posture;
    posture = SIT_FORWARD[posture];
    satFrom = was;
    rolled = false;
    note(can.holdsSelf
      ? "You help them sit forward. They hold themselves there."
      : "Your partner holds them forward while you get behind the chest.");
    tellPosture();
    record("position", { from: was, to: posture, how: "sitForward", held: !can.holdsSelf });
    return { ok: true, posture };
  }

  function logroll() {
    const can = canLogroll();
    if (!can.ok) { note(can.why); return can; }
    rolled = true;
    rollSide = posture === "bedRight" ? "right" : "left";
    note("You roll them towards you and hold them there. The back of the chest is open.");
    tellPosture();
    record("position", { how: "logroll", posture, hands: can.hands });
    return { ok: true };
  }

  /** Laying them back down. A patient left on their side is a patient nobody is holding. */
  function rollBack() {
    if (!rolled) return { ok: false, why: "They are not on their side." };
    rolled = false;
    note("You lay them back down.");
    tellPosture();
    record("position", { how: "rollBack", posture });
    return { ok: true };
  }

  /** Undoing a sit forward, so sitting somebody up is not a one-way step. */
  function layBack() {
    if (!satFrom) return { ok: false, why: "You have not sat them forward." };
    const was = posture;
    posture = satFrom;
    satFrom = null;
    rolled = posture === "bedLeft" || posture === "bedRight";
    rollSide = posture === "bedRight" ? "right" : "left";
    note("You lay them back down.");
    tellPosture();
    record("position", { from: was, to: posture, how: "layBack" });
    return { ok: true, posture };
  }

  /**
   * The moves on offer, each one a step the player takes. A move that cannot be made is still
   * listed, with its reason, because the reason is the teaching: you learn why the back is out of
   * reach by being told what it would take.
   */
  function moves() {
    const sit = canSitForward(), roll = rolled ? { ok: true } : canLogroll();
    const out = [];
    if (LYING.has(posture) && SIT_FORWARD[posture]) {
      out.push({ id: "sit_forward", label: () => (sit.ok ? "Sit them forward" : `Sit them forward (${sit.why})`),
        run: sitForward });
    }
    if (satFrom) out.push({ id: "lay_back", label: () => "Lay them back down", run: layBack });
    if (rolled) out.push({ id: "roll_back", label: () => "Lay them back down", run: rollBack });
    else if (LYING.has(posture)) {
      out.push({ id: "logroll", label: () => (roll.ok ? "Roll them onto their side" : `Roll them onto their side (${roll.why})`),
        run: logroll });
    }
    return out;
  }

  /** The listening fields on offer, each one a step the player takes. */
  function fields() {
    const back = backReachable();
    return LUNG_FIELDS.filter((f) => !f.back || back).map((f) => ({
      id: `lung_${f.id}`, label: f.label,
      run: () => auscultate(`lung_${f.id}`, () => listen(f)),
    }));
  }

  /** The bell goes on: heard at once, and written down when the act is over. */
  function auscultate(id, find) {
    const how = takes ? takes(id, find) : "now";
    if (how !== "refused") hear?.(id);
    return how === "now" ? find() : null;
  }

  /** One heart spot. A scenario's own words for this heart win, as they do in 2D. */
  function listenHeart(spot) {
    const blocked = quietGate?.();
    if (blocked) {
      const say = `${spot.label}: unclear, muffled by ${blocked.source}.`;
      note(say);
      record("finding", { what: "heart", text: say, key: `heart:${spot.id}`, label: `heart sounds at the ${spot.label.toLowerCase()}`, unclear: true });
      return { spot: spot.id, say, unclear: true };
    }
    const own = probes().heart;
    let say, find;
    if (own) {
      const out = examSource(LIB.find((a) => a.id === "heart"), own, s, runtime.vitals);
      say = out.say; find = out.find;
    } else {
      const h = heartWords(runtime.patient, runtime.vitals);
      say = `${spot.label}: ${h.words}.`;
      if (h.finding !== "normal" && h.finding !== "block") find = `Heart sounds: ${h.words}.`;
    }
    done.add("heart");
    note(say);
    record("finding", { what: "heart", text: say, key: `heart:${spot.id}`, label: `heart sounds at the ${spot.label.toLowerCase()}`,
      ...(find ? { find } : {}) });
    fileNegative({ id: `heart_${spot.id}`, label: `heart sounds at the ${spot.label.toLowerCase()}` }, { say, kind: find ? "warn" : "obs" });
    return { spot: spot.id, say };
  }

  /** The heart spots on offer. Like the act in 2D, it takes a provider who carries a scope. */
  function heartSpots() {
    if ((LIB.find((a) => a.id === "heart").lvl ?? 0) > top()) return [];
    return HEART_SPOTS.map((h) => ({
      id: `heart_${h.id}`, label: h.label,
      run: () => auscultate(`heart_${h.id}`, () => listenHeart(h)),
    }));
  }

  /** One field. The finding is the engine's; the wording is the provider's. */
  function listen(f) {
    const blocked = quietGate?.();
    if (blocked) {
      const say = `${f.label}: unclear, muffled by ${blocked.source}.`;
      note(say);
      record("finding", { what: "breath sounds", text: say, key: `lung:${f.id}`, label: `breath sounds at the ${f.label.toLowerCase()}`, unclear: true });
      return { field: f.id, say, unclear: true };
    }
    const pat = runtime.patient;
    const finding = lungSound(pat, runtime.vitals, f.id, s).finding;
    const word = FIELD_WORDS[finding] ?? finding;
    const say = `${f.label}: ${word}.`;
    done.add(`lung_${f.id}`);
    note(say);
    record("finding", { what: "breath sounds", text: say, key: `lung:${f.id}`, label: `breath sounds at the ${f.label.toLowerCase()}`,
      ...(FIELD_SEVERE.has(finding) ? { find: `Breath sounds ${word}, ${f.label.toLowerCase()}.` } : {}) });
    fileNegative({ id: `lung_${f.id}`, label: `breath sounds at the ${f.label.toLowerCase()}` },
      { say, kind: finding === "clear" ? "obs" : "warn" });
    return { field: f.id, finding, say };
  }

  /**
   * The head-to-toe, as regions with the acts each one holds. A region with
   * nothing to do on this patient is left out rather than offered empty.
   */
  function sweep() {
    return SWEEP.map((r) => {
      const acts = regionActs(r.region, top());
      // On a burn case every region can be looked at, burned or not, so the list gives nothing away.
      const skinId = burns ? `skin_${r.region}` : null;
      const extra = extraSweep ? extraSweep(r.region) : [];
      if (!acts.length && !skinId && !extra.length) return null;
      return {
        id: r.id,
        label: () => `${r.label}${acts.every((a) => done.has(a.id)) && (!skinId || done.has(skinId)) ? " (done)" : ""}`,
        children: () => [
          ...(skinId ? [{ 
            id: `sweep_${skinId}`,
            label: () => `Look at the skin${done.has(skinId) ? " (done)" : ""}`,
            // Priced as the skin check (./examTime.js).
            run: () => (!takes || takes("sweep_skin", () => lookAtSkin(r.region)) === "now" ? lookAtSkin(r.region) : null),
          }] : []),
          ...extra,
          ...(r.region === "legR" ? legExam() : []),
          ...acts.map((a) => ({
            id: `sweep_${a.id}`,
            label: () => `${a.label}${done.has(a.id) ? " (done)" : ""}`,
            run: () => (!takes || takes(`sweep_${a.id}`, () => act(a)) === "now" ? act(a) : null),
          })),
        ],
      };
    }).filter(Boolean);
  }

  return { avpu, skin, lookAtSkin, fields, heartSpots, sweep, listen, backReachable, done, act,
    moves, sitForward, layBack, logroll, rollBack, canSitForward, canLogroll,
    get posture() { return posture; }, get rolled() { return rolled; },
    /** Which side the held roll is on, or null when they are flat. */
    get rollSide() { return rolled ? rollSide : null; },
    /** The posture they are sat forward in, or null. The scene moves the body to match. */
    get satForward() { return satFrom ? posture : null; } };
}
