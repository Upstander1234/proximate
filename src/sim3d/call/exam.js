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

/**
 * The survey, in the order it is done, and the body region each step examines.
 * `region` is the 2D library's own region key, so the acts are looked up and
 * not listed here. Head and airway are missing on purpose: pupils, the airway
 * look and AVPU are each their own step in the medical menu already, and the
 * only remaining head act (the stroke screen) sits at the top of the sweep.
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
const ELSEWHERE = new Set(["loc", "pupils", "airwayLook", "skin", "cyan", "lungs", "heart",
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
const SITTING = new Set(["bedSit", "floorSit", "sofaSit", "chairSit"]);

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
export function createExam({ runtime, note, record, maxLevel = 1 }) {
  const s = runtime.state;
  const probes = () => scenOf(s)?.probes ?? {};
  const done = new Set();

  /** Run one 2D act and tell the player what it found. */
  function act(a) {
    const out = examSource(a, probes()[a.probe], s, runtime.vitals);
    if (!out?.say) return null;
    done.add(a.id);
    note(out.say);
    record("finding", { what: a.probe ?? a.id, text: out.say, ...(out.find ? { find: out.find } : {}) });
    return out;
  }

  /** AVPU. The act reads the engine's own consciousness; this only runs it. */
  const avpu = () => act(LIB.find((a) => a.id === "loc"));

  /**
   * Skin and cyanosis together, because that is one look: you take the back of
   * your hand to the forehead and glance at the lips in the same movement.
   */
  function skin() {
    const colour = act(LIB.find((a) => a.id === "skin"));
    const lips = act(LIB.find((a) => a.id === "cyan"));
    return { colour, lips };
  }

  // Can the bell get to the back of the chest right now. Posture is the whole
  // test, because posture is the whole of what the scene models here: there is
  // no sit-forward or logroll action yet, so a patient found lying down stays
  // anterior-only for the call rather than reading a state nothing writes.
  const backReachable = () => SITTING.has(runtime.scenario?.staging?.posture);

  /** The listening fields on offer, each one a step the player takes. */
  function fields() {
    const back = backReachable();
    return LUNG_FIELDS.filter((f) => !f.back || back).map((f) => ({
      id: `lung_${f.id}`, label: f.label, run: () => listen(f),
    }));
  }

  /** One field. The finding is the engine's; the wording is the provider's. */
  function listen(f) {
    const pat = runtime.patient;
    const finding = lungSound(pat, runtime.vitals, f.id, s).finding;
    const word = FIELD_WORDS[finding] ?? finding;
    const say = `${f.label}: ${word}.`;
    done.add(`lung_${f.id}`);
    note(say);
    record("finding", { what: "breath sounds", text: say,
      ...(FIELD_SEVERE.has(finding) ? { find: `Breath sounds ${word}, ${f.label.toLowerCase()}.` } : {}) });
    return { field: f.id, finding, say };
  }

  /**
   * The head-to-toe, as regions with the acts each one holds. A region with
   * nothing to do on this patient is left out rather than offered empty.
   */
  function sweep() {
    return SWEEP.map((r) => {
      const acts = regionActs(r.region, maxLevel);
      if (!acts.length) return null;
      return {
        id: r.id,
        label: () => `${r.label}${acts.every((a) => done.has(a.id)) ? " (done)" : ""}`,
        children: () => acts.map((a) => ({
          id: `sweep_${a.id}`,
          label: () => `${a.label}${done.has(a.id) ? " (done)" : ""}`,
          run: () => act(a),
        })),
      };
    }).filter(Boolean);
  }

  return { avpu, skin, fields, sweep, listen, backReachable, done, act };
}
