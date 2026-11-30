// Growing into the role: moments that only make sense at a given certification level, EMR through paramedic.
import { E, lvl, calls, anyJob, fr, met, hr } from "./dsl.js";

const at = (n) => (g) => lvl(g) === n;
const min = (n) => (g) => lvl(g) >= n;
const shift = ["station", "rescue", "arena", "crosswind", "ems4", "hospital"];

export const LEVELS = [
  // ── EMR ──
  E({ id: "lv_emr_oxygen", t: "Your first oxygen", at: shift, c: 0.2, w: (g) => at(1)(g) && anyJob(g),
    l: ["You put a nonrebreather on a patient for the first time without anyone telling you to. Her color comes back. You did that."], ch: [{ x: "Notice it", e: { confidence: 1, mood: 5 } }] }),
  E({ id: "lv_emr_limits", t: "The limit", at: shift, c: 0.15, w: (g) => at(1)(g) && calls(g) >= 4,
    l: ["A diabetic patient who can't swallow. You know what he needs and you're not allowed to give it. You wait four minutes for ALS that feel like an hour."],
    ch: [{ x: "Decide to keep going in school", e: { ambition: 1.5 } }] }),
  E({ id: "lv_emr_bvm", t: "Bagging", at: shift, c: 0.12, w: (g) => at(1)(g) && calls(g) >= 5,
    l: ["You bag a patient for twelve minutes while the medics work. Your hands cramp. The chest rises every time."], ch: [{ x: "Shake out your hands after", e: { confidence: 1, knowledge: 0.4 } }] }),
  E({ id: "lv_emr_story", t: "Just an EMR", at: ["diner", "park"], c: 0.1, w: at(1),
    l: ["Someone at a party asks what you do and when you say EMR they say oh, so you're like, not a real paramedic."], ch: [{ x: "Explain it, patiently", e: { confidence: 0.4 } }, { x: "Say you're the one who shows up first", e: { confidence: 0.8, mood: 2 } }] }),
  // ── EMT ──
  E({ id: "lv_emt_first_transport", t: "Your patient", at: shift, c: 0.2, w: (g) => at(2)(g) && anyJob(g),
    l: ["Your first transport as the EMT in charge in the back. Just you and the patient and the road. Every bump feels personal."], ch: [{ x: "Talk to her the whole way", e: { confidence: 1.2, mood: 4 } }] }),
  E({ id: "lv_emt_glucose", t: "The glucometer", at: shift, c: 0.15, w: min(2),
    l: ["You check a sugar: 34. You give oral glucose and he comes around enough to tell you his name. This time, you didn't have to wait for anyone."], ch: [{ x: "Recheck in fifteen", e: { confidence: 1, knowledge: 0.3 } }] }),
  E({ id: "lv_emt_lift", t: "Stairs", at: shift, c: 0.15, w: (g) => min(2)(g) && anyJob(g),
    l: ["A fifth floor walkup, a 250 pound patient, a stair chair, and a partner who keeps saying pivot."], ch: [{ x: "Pivot", e: { fitness: 0.5, fatigue: 10 } }] }),
  E({ id: "lv_emt_refusal", t: "The refusal", at: shift, c: 0.15, w: (g) => min(2)(g) && calls(g) >= 6,
    l: ["A patient with chest pain refuses transport. He's alert, he understands, and he's making a bad choice."],
    ch: [{ x: "Explain the risks clearly, document everything, leave the door open", r: ["He calls back four hours later. You're glad you left the door open."], e: { knowledge: 0.6, confidence: 0.5 } }] }),
  E({ id: "lv_emt_als_intercept", t: "Waiting for ALS", at: shift, c: 0.12, w: (g) => at(2)(g) && calls(g) >= 8,
    l: ["Your patient needs a medic and the medic is twenty minutes out. You do every BLS thing you know, twice."], ch: [{ x: "Decide you want to be the one they wait for", e: { ambition: 1.5 } }] }),
  E({ id: "lv_emt_new_emr", t: "The new EMR", at: shift, c: 0.12, w: (g) => at(2)(g) && calls(g) >= 12,
    l: ["An EMR on scene looks at you for direction. A year ago that was you, looking at someone else."], ch: [{ x: "Give clear, calm directions", e: { confidence: 1.2 }, rep: 1 }] }),
  E({ id: "lv_emt_ecg_curious", t: "Over the medic's shoulder", at: shift, c: 0.12, w: (g) => at(2)(g) && calls(g) >= 10,
    l: ["The medic prints a twelve lead and you're staring at it. She notices.", "Inferior STEMI. See these? II, III, aVF. Now look for the mirror image."], ch: [{ x: "Ask her to teach you more", e: { knowledge: 0.8, ambition: 0.5 } }] }),
  // ── AEMT ──
  E({ id: "lv_aemt_first_iv", t: "First field IV", at: shift, c: 0.2, w: (g) => at(3)(g) && anyJob(g),
    l: ["Your first IV in the field, in a moving ambulance, in a dehydrated patient with no veins. It goes on the first try."], ch: [{ x: "Pretend that was normal", e: { confidence: 1.5, mood: 6 } }] }),
  E({ id: "lv_aemt_d10", t: "Dextrose", at: shift, c: 0.15, w: min(3),
    l: ["Unresponsive diabetic. Sugar is 22. You push D10 through your own line and watch her open her eyes and ask what happened."], ch: [{ x: "Tell her gently", e: { confidence: 1.2, mood: 8 } }] }),
  E({ id: "lv_aemt_naloxone_iv", t: "Titrate to breathing", at: shift, c: 0.12, w: min(3),
    l: ["You titrate naloxone through the IV, a little at a time, aiming for breathing, not for awake. He breathes. He doesn't come up swinging."], ch: [{ x: "That's the art of it", e: { knowledge: 0.6, confidence: 0.8 } }] }),
  E({ id: "lv_aemt_miss", t: "The miss", at: shift, c: 0.12, w: min(3),
    l: ["You miss an IV on a frail woman and leave a bruise the size of a plum. She pats your hand and tells you it's okay, honey."], ch: [{ x: "Learn from it", e: { knowledge: 0.4, mood: -3 } }] }),
  // ── Paramedic ──
  E({ id: "lv_medic_weight", t: "The weight", at: shift, c: 0.15, w: at(4),
    l: ["It's 3 a.m. and a patient is crashing and everyone on scene turns to look at you. There is no one else to look at."], ch: [{ x: "Breathe and decide", e: { confidence: 1.5, burnout: 2 } }] }),
  E({ id: "lv_medic_pacing", t: "Pacing", at: shift, c: 0.08, w: at(4),
    l: ["Complete heart block, heart rate 28, pressure barely there. You set up the pacer and watch capture come in on the monitor."], ch: [{ x: "Check the femoral pulse to confirm", e: { knowledge: 0.8, confidence: 1.5 } }] }),
  E({ id: "lv_medic_cric", t: "Can't intubate, can't oxygenate", at: shift, c: 0.03, w: at(4),
    l: ["Massive facial trauma. You can't see anything. You can't ventilate. Your hand goes to the cric kit before your brain finishes the thought."],
    ch: [{ x: "Cut", r: ["It's the hardest thirty seconds of your life. The tube goes in. The end tidal comes up."], e: { confidence: 3, burnout: 6, knowledge: 1 }, rep: 4 }] }),
  E({ id: "lv_medic_dnr", t: "The paperwork", at: shift, c: 0.08, w: at(4),
    l: ["A family hands you a POLST form in the middle of a code. Comfort measures only. You stop. You help the family say goodbye. That is also medicine."], ch: [{ x: "Stay a few minutes longer", e: { mood: -6, burnout: 2 } }] }),
  E({ id: "lv_medic_mentor_dana", t: "Dana's question", at: ["diner", "gym", "ems4"], w: (g) => at(4)(g) && fr(g, "dana") >= 25,
    l: ["dana: So. Paramedic. Was it worth it?"], ch: [{ x: "Yes", r: ["dana: Good. Ask me if it's worth it in ten years. That's the real question."], rel: { dana: 6 }, e: { mood: 6 } }, { x: "Ask me on a better day", r: ["dana: Fair. That's the honest answer."], rel: { dana: 8 } }] }),
  E({ id: "lv_medic_ego", t: "Ego check", at: shift, c: 0.08, w: (g) => at(4)(g) && calls(g) >= 60,
    l: ["An EMT gently points out that you forgot to check the glucose on an altered patient. She's right. It's 41."], ch: [{ x: "Thank her in front of the crew", e: { knowledge: 0.6, confidence: 0.4 }, rep: 2 }, { x: "Brush it off", e: { mood: -2 }, rep: -1 }] }),
  E({ id: "lv_medic_student", t: "Your old textbook", at: "home", c: 0.08, w: at(4),
    l: ["A first aid student from one of Dana's classes messages you asking for advice on starting EMS. You find your first aid notes and take a picture of CHECK, CALL, CARE."],
    ch: [{ x: "Send it with a long message", e: { mood: 8 } }] }),
  // ── Across levels ──
  E({ id: "lv_scope_creep", t: "Out of scope", at: shift, c: 0.08, w: (g) => min(1)(g) && lvl(g) < 4 && calls(g) >= 5,
    l: ["A bystander nurse on scene tells you to do something you're not credentialed for. She's not wrong about the medicine. She's wrong about who gets to do it."],
    ch: [{ x: "Politely stay in your scope and call for ALS", e: { knowledge: 0.5, confidence: 0.4 } }, { x: "Do it anyway", e: { mood: -4 }, rep: -3 }] }),
  E({ id: "lv_level_pride", t: "Level up", at: "home", c: 0.25, w: (g) => min(2)(g) && hr(g, 20, 24),
    l: ["You look at your certification card next to your old first aid card on the fridge."], ch: [{ x: "Keep both up there", e: { mood: 6, ambition: 0.5 } }] }),
  E({ id: "lv_dana_sees", t: "Dana sees you work", at: shift, c: 0.1, w: (g) => min(2)(g) && met(g, "dana"),
    l: ["You run a call where Dana happens to be the medic. She lets you lead the assessment. At the end she says nothing, just bumps your fist."], ch: [{ x: "Bump back", e: { confidence: 1, mood: 8 }, rel: { dana: 5 } }] }),
];
