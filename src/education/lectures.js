// Lectures: real teaching content, shared by the study tab (LecturesTab.jsx) and the Zero-To-Hero courses
// (campaign/life.js COURSES: a class session plays its lecture, then a short quiz that sets how much you learn).
//
// Curriculum scope follows NHTSA's National EMS Education Standards instructional guidelines
// (src/education/raw instructional guidelines/, public domain). The EMT OB lecture used an instructor's deck only as a
// guide to scope; its wording is our own. Lay first aid follows current AHA and Red Cross lay-rescuer teaching.
// Player-facing text: American English, no em dashes.
//
// Shape:
// { id, course, sessions?, category, topic, title, kind: "lecture" | "roleplay",
//   slides: [{ title, points: [..] }], quiz: [{ q, choices: [..], answer: index, why }], keyTakeaways: [..],
//   roleplay?: { set: "cardiology", case: index }, relatedQuestionIds: [] }
// course: which game course plays it (firstaid, emr, emt, aemt, paramedic). sessions: which class meetings use it
// (1-based); omitted means "any meeting that has nothing more specific".
import { CARDIOLOGY_ROLEPLAYS } from "./roleplays/cardiology.js";

export const LECTURES = [
  // ── First Aid and CPR (one Saturday, five modules) ──────────────────────
  {
    id: "fa-role", course: "firstaid", sessions: [1], category: "Preparatory", topic: "The lay rescuer",
    title: "Your Role: Scene Safety and Calling 911", kind: "lecture",
    slides: [
      { title: "Why this matters", points: [
        "Most emergencies start with ordinary people, not ambulances. What happens in the first minutes often decides the outcome.",
        "For cardiac arrest, every minute without CPR lowers the chance of survival. Bystander CPR can double or triple it.",
        "You are not expected to fix everything. You are expected to keep the person alive until help takes over." ] },
      { title: "Check the scene first", points: [
        "Before you approach, stop and look: traffic, fire, electricity, gas, violence, unstable structures.",
        "If it isn't safe, don't go in. A second patient helps no one. Call 911 from a safe place.",
        "Put on gloves if you have them. Blood and body fluids can carry disease." ] },
      { title: "Check the person", points: [
        "Tap their shoulder and shout: Are you okay?",
        "Look at the chest for breathing for no more than 10 seconds. Gasping or occasional gulps are not normal breathing.",
        "Unresponsive and not breathing normally means cardiac arrest until proven otherwise." ] },
      { title: "Call 911 the right way", points: [
        "Point at one person: You, call 911 and get an AED. Crowds assume someone else called.",
        "Put the phone on speaker so your hands stay free. The dispatcher can coach you through CPR.",
        "Give the location first. If the call drops, they still know where to send help.",
        "Don't hang up until the dispatcher tells you to." ] },
      { title: "Consent and Good Samaritan laws", points: [
        "If the person is awake, ask: I know first aid, can I help you? They can say no.",
        "If they are unresponsive, consent is implied: a reasonable person would want help.",
        "Good Samaritan laws protect people who help in good faith, within their training, without expecting payment." ] },
    ],
    quiz: [
      { q: "You see a car crash with smoke coming from the engine and a driver slumped over the wheel. What do you do first?",
        choices: ["Run to the driver and pull them out", "Check that the scene is safe and call 911 from a safe distance", "Start CPR through the window", "Wait for someone else to act"],
        answer: 1, why: "Scene safety comes first. Becoming a second patient makes the emergency worse." },
      { q: "A man collapses and is gasping every few seconds. How should you treat that breathing?",
        choices: ["As normal breathing: put him in the recovery position", "As not breathing normally: start CPR", "As a seizure: hold him down", "Wait 2 minutes and check again"],
        answer: 1, why: "Agonal gasps are a sign of cardiac arrest, not normal breathing." },
      { q: "In a crowd, what is the best way to get someone to call 911?",
        choices: ["Shout: Somebody call 911!", "Point at one person and tell them to call and get an AED", "Call yourself before checking anything", "Text 911 from your own phone"],
        answer: 1, why: "A specific person with a specific job actually does it. A general shout gets ignored." },
    ],
    keyTakeaways: ["Scene safety first", "Unresponsive and not breathing normally: start CPR", "Point at one person to call 911 and get an AED"],
    relatedQuestionIds: [],
  },
  {
    id: "fa-cpr", course: "firstaid", sessions: [1], category: "Cardiology", topic: "Adult CPR and AED",
    title: "Adult CPR and the AED", kind: "lecture",
    slides: [
      { title: "The chain of survival", points: [
        "Recognize the arrest and call 911. Start CPR right away. Use an AED as soon as one arrives.",
        "Then advanced care from EMS and the hospital. You are the first three links." ] },
      { title: "Compressions", points: [
        "Person on their back on a firm, flat surface.",
        "Heel of one hand on the center of the chest, on the lower half of the breastbone. Other hand on top.",
        "Arms straight, shoulders over your hands. Push hard and fast: at least 2 inches deep, 100 to 120 a minute.",
        "Let the chest come all the way back up between compressions. Leaning on it stops the heart from refilling.",
        "Minimize pauses. Every stop drops blood flow to the brain." ] },
      { title: "Breaths, or hands only", points: [
        "If you are trained and willing: 30 compressions, then 2 breaths. Tilt the head, lift the chin, give each breath over 1 second until the chest rises.",
        "If you are not trained or not willing to give breaths, hands-only CPR is far better than nothing. Keep pushing.",
        "Switch with another rescuer about every 2 minutes. Compressions get shallow when you tire." ] },
      { title: "The AED", points: [
        "Turn it on and follow the voice prompts. It is designed for people who have never used one.",
        "Bare chest, wipe it if wet. One pad on the upper right chest, one on the lower left side.",
        "Stand clear while it analyzes. If it says shock, make sure nobody is touching the person and press the button.",
        "Start compressions again immediately after the shock. The AED will tell you when it checks again." ] },
      { title: "When do you stop?", points: [
        "When EMS takes over, when an AED tells you to stop, when the person starts breathing normally or moving, or when the scene becomes unsafe.",
        "Or when you are too exhausted to go on. That is the only one that should be rare." ] },
    ],
    quiz: [
      { q: "What compression rate and depth are right for an adult?",
        choices: ["60 to 80 a minute, 1 inch deep", "100 to 120 a minute, at least 2 inches deep", "140 a minute, as deep as possible", "100 a minute, half an inch deep"],
        answer: 1, why: "Push hard and fast: 100 to 120 a minute, at least 2 inches." },
      { q: "Why must you let the chest fully recoil between compressions?",
        choices: ["It gives you a rest", "It lets the heart refill with blood", "It prevents rib fractures entirely", "It helps the AED read the rhythm"],
        answer: 1, why: "Leaning on the chest keeps the heart from refilling, so each compression pushes out less blood." },
      { q: "The AED says a shock is advised. Right after the shock, what do you do?",
        choices: ["Check for a pulse for a full minute", "Start compressions immediately", "Remove the pads", "Wait for the AED to analyze again"],
        answer: 1, why: "Go straight back to compressions. The heart needs blood flow while it recovers." },
      { q: "You don't want to give rescue breaths to a stranger. What should you do?",
        choices: ["Don't do CPR at all", "Hands-only CPR: continuous compressions", "Only use the AED", "Do compressions for 30 seconds, then stop"],
        answer: 1, why: "Hands-only CPR is effective for adults and far better than doing nothing." },
    ],
    keyTakeaways: ["Hard and fast: 100 to 120 a minute, at least 2 inches", "Full recoil, minimal pauses", "AED as soon as it arrives, compressions right after a shock"],
    relatedQuestionIds: [],
  },
  {
    id: "fa-choking", course: "firstaid", sessions: [1], category: "Airway", topic: "Choking",
    title: "Choking", kind: "lecture",
    slides: [
      { title: "Mild or severe?", points: [
        "Mild: they can cough forcefully, speak or breathe. Encourage them to keep coughing and stay with them.",
        "Severe: they can't speak, breathe or cough, or the cough is silent. Often hands at the throat.",
        "Ask: Are you choking? Can you speak? A nod and no words means act now." ] },
      { title: "Responsive adult or child", points: [
        "Tell them you're going to help. Stand behind them, one foot between theirs.",
        "Abdominal thrusts: a fist just above the navel, well below the breastbone, other hand over it, quick inward and upward thrusts.",
        "Some courses teach 5 back blows between the shoulder blades, then 5 abdominal thrusts, repeating. Both approaches work. Keep going until it comes out or they become unresponsive.",
        "Pregnant or very large person: chest thrusts in the center of the chest instead." ] },
      { title: "If they become unresponsive", points: [
        "Lower them to the ground. Call 911 if nobody has.",
        "Start CPR, beginning with compressions. Compressions can push the object out.",
        "Each time you open the airway for breaths, look in the mouth. If you see the object, remove it. Never do blind finger sweeps." ] },
      { title: "Infants under 1 year", points: [
        "Face down along your forearm, head lower than the chest, supporting the jaw: 5 back blows.",
        "Turn face up: 5 chest thrusts with two fingers in the center of the chest, just below the nipple line.",
        "No abdominal thrusts on infants." ] },
    ],
    quiz: [
      { q: "A woman at a restaurant is coughing hard and can talk. What do you do?",
        choices: ["Abdominal thrusts right away", "Encourage her to keep coughing and stay with her", "Slap her back hard", "Give her water"],
        answer: 1, why: "A forceful cough moves air. Interfering can make it worse. Be ready if it becomes severe." },
      { q: "Where do your hands go for abdominal thrusts?",
        choices: ["On the breastbone", "Just above the navel, well below the breastbone", "On the lower belly below the navel", "On the back"],
        answer: 1, why: "Just above the navel pushes air up from the lungs without striking the ribs or breastbone." },
      { q: "The choking person goes unresponsive. What now?",
        choices: ["Keep doing abdominal thrusts on the floor", "Lower them down, call 911, and start CPR with compressions", "Do blind finger sweeps", "Turn them on their side and wait"],
        answer: 1, why: "Compressions can clear the obstruction. Check the mouth when you open the airway, and only remove what you can see." },
    ],
    keyTakeaways: ["Can cough or speak: let them cough", "Can't: abdominal thrusts (chest thrusts if pregnant)", "Unresponsive: CPR, look before breaths, no blind sweeps"],
    relatedQuestionIds: [],
  },
  {
    id: "fa-bleeding", course: "firstaid", sessions: [1], category: "Trauma", topic: "Severe bleeding",
    title: "Severe Bleeding and Tourniquets", kind: "lecture",
    slides: [
      { title: "Life-threatening bleeding", points: [
        "Blood that is spurting, flowing steadily, pooling, or soaking through clothing and bandages.",
        "Someone can bleed to death in minutes. Uncontrolled bleeding is the most preventable cause of death after injury.",
        "Call 911, put on gloves if you have them, and find the source." ] },
      { title: "Direct pressure", points: [
        "Expose the wound. Put a dressing or clean cloth on it and press hard with both hands, your body weight over it.",
        "Don't lift it to peek. If blood soaks through, add more on top and keep pressing.",
        "For a deep wound, pack it: push gauze or cloth into the wound until it's full, then hold pressure for at least 3 minutes." ] },
      { title: "Tourniquets", points: [
        "For bleeding from an arm or leg that pressure can't control, or when you can't keep pressure on it.",
        "Place it 2 to 3 inches above the wound, never on a joint. If you can't tell where the wound is, go high on the limb.",
        "Tighten until the bleeding stops. It will hurt. That's expected.",
        "Note the time it went on and tell EMS. Never loosen it once it's on." ] },
      { title: "Shock", points: [
        "Signs: pale, cool, clammy skin, fast breathing, fast weak pulse, anxiety or confusion, thirst.",
        "Have them lie down, keep them warm with a blanket, and don't give food or drink.",
        "Shock gets worse over time. Keep controlling the bleeding and wait for EMS." ] },
    ],
    quiz: [
      { q: "Blood soaks through the cloth you are pressing on a forearm wound. What do you do?",
        choices: ["Remove it and start over with a fresh one", "Add more cloth on top and keep pressing hard", "Stop pressing and elevate", "Pour water on the wound"],
        answer: 1, why: "Removing it pulls away the clot forming underneath. Add more and press harder." },
      { q: "Where does a tourniquet go?",
        choices: ["Directly over the wound", "2 to 3 inches above the wound, not on a joint", "Below the wound", "Around the joint above the wound"],
        answer: 1, why: "Above the wound, between it and the heart, on the limb, not over a joint." },
      { q: "A tourniquet has been on for 40 minutes and EMS is close. Should you loosen it to let blood flow?",
        choices: ["Yes, every 20 minutes", "No, leave it and tell EMS when it went on", "Yes, if the limb looks pale", "Only if the person asks"],
        answer: 1, why: "Loosening it can restart deadly bleeding. Leave it on and report the time." },
    ],
    keyTakeaways: ["Hard direct pressure, don't peek", "Pack deep wounds", "Tourniquet 2 to 3 inches above, note the time, never loosen"],
    relatedQuestionIds: [],
  },
  {
    id: "fa-medical", course: "firstaid", sessions: [1], category: "Medical", topic: "Common medical emergencies",
    title: "Common Medical Emergencies", kind: "lecture",
    slides: [
      { title: "Heart attack", points: [
        "Chest pressure, squeezing or pain, often spreading to an arm, the jaw or the back. Short of breath, sweaty, nauseated, lightheaded.",
        "Women, older adults and people with diabetes often have vaguer symptoms: tiredness, breathlessness, nausea.",
        "Call 911. Keep them resting. If they aren't allergic and have no bleeding problem, they may chew an aspirin." ] },
      { title: "Stroke: BE FAST", points: [
        "Balance: sudden loss of balance. Eyes: sudden vision loss.",
        "Face: one side droops when they smile. Arms: one drifts down when both are raised. Speech: slurred or strange.",
        "Time: call 911 now and note when they were last seen normal. Treatment depends on that time." ] },
      { title: "Seizures", points: [
        "Move hard objects away, cushion the head, and time it. Don't hold them down, and never put anything in the mouth.",
        "When it stops, roll them onto their side and let them recover. They will be confused for a while.",
        "Call 911 if it lasts more than 5 minutes, if it's their first, if they're injured, pregnant, or don't wake up." ] },
      { title: "Low blood sugar, allergies, overdose", points: [
        "Diabetic and acting confused or shaky: if they can swallow safely, give sugar: juice, regular soda, glucose tablets.",
        "Severe allergic reaction: trouble breathing, swelling, hives. Help them use their epinephrine auto-injector in the outer thigh and call 911.",
        "Suspected opioid overdose: not breathing well, pinpoint pupils, won't wake. Call 911, give naloxone nasal spray if available, and start CPR if they aren't breathing normally." ] },
      { title: "Heat and cold", points: [
        "Heat exhaustion: sweaty, weak, dizzy. Move to shade, cool them, give water if alert.",
        "Heat stroke: hot, confused, may stop sweating. A life threat. Call 911 and cool aggressively: cold water, ice packs to the neck, armpits and groin.",
        "Hypothermia: shivering, clumsy, confused. Get them out of the cold and wet, cover them, warm them gently." ] },
    ],
    quiz: [
      { q: "Which of these is part of BE FAST for stroke?",
        choices: ["Fever", "Arm drift", "Fast heart rate", "Fainting after standing"],
        answer: 1, why: "Balance, Eyes, Face, Arms, Speech, Time." },
      { q: "During a seizure, what should you do?",
        choices: ["Put something in their mouth so they don't bite their tongue", "Hold their arms still", "Clear the area, cushion the head and time it", "Give them water"],
        answer: 2, why: "Protect them from injury and time it. Never restrain or put anything in the mouth." },
      { q: "A man is confused, hot and not sweating after working outside on a 104 degree day. What is it and what do you do?",
        choices: ["Heat exhaustion: water and rest", "Heat stroke: call 911 and cool him aggressively", "Dehydration: wait and see", "Low blood sugar: give candy"],
        answer: 1, why: "Hot skin and confusion mean heat stroke, a true emergency. Cooling saves the brain." },
      { q: "Someone is unresponsive with slow, shallow breathing and pinpoint pupils. Naloxone is in the first aid kit. What do you do?",
        choices: ["Wait for EMS without touching them", "Call 911, give naloxone, and start CPR if they aren't breathing normally", "Give them coffee", "Put them in a cold shower"],
        answer: 1, why: "Naloxone reverses opioids and is safe to give. Breathing support matters most." },
    ],
    keyTakeaways: ["Heart attack: call 911, rest, aspirin if appropriate", "Stroke: BE FAST and note the time", "Heat stroke: cool hard and fast"],
    relatedQuestionIds: [],
  },

  // ── EMT course ─────────────────────────────────────────────────────────
  {
    id: "emt-ob", course: "emt", category: "OB/GYN", topic: "Obstetrics and neonatal care",
    title: "Obstetric and Neonatal Emergencies", kind: "lecture",
    slides: [
      { title: "Pregnancy changes the patient", points: [
        "Blood volume rises by up to half and the heart rate runs higher. A pregnant patient can lose a lot of blood before her vital signs change.",
        "After about 20 weeks, the uterus can press on the vena cava when she lies flat, dropping her blood pressure. Transport her tilted to her left side.",
        "There are two patients. The best care for the baby is good care for the mother." ] },
      { title: "Early pregnancy emergencies", points: [
        "Ectopic pregnancy: the embryo implants outside the uterus, usually in a tube, and can rupture and bleed internally. Think of it in any woman of childbearing age with abdominal pain and signs of shock.",
        "Miscarriage: vaginal bleeding and cramping before 20 weeks. Treat for shock, save any tissue passed, and support her emotionally." ] },
      { title: "Hypertension and bleeding later in pregnancy", points: [
        "Preeclampsia: high blood pressure after 20 weeks with headache, vision changes, swelling. It can progress to seizures (eclampsia). Keep her calm, dark and quiet, and transport.",
        "Placental abruption: the placenta tears away from the wall. Painful, often with dark bleeding and a rigid belly.",
        "Placenta previa: the placenta covers the cervix. Painless bright red bleeding. Never examine internally." ] },
      { title: "Is delivery imminent?", points: [
        "Ask: how many weeks, first baby or not, contractions how far apart, has the water broken, does she feel the urge to push or to move her bowels.",
        "Crowning, contractions 2 minutes apart or less, and a strong urge to push mean delivery is close. Prepare to deliver on scene.",
        "Labor stages: 1, contractions until the cervix is fully open. 2, the baby's birth. 3, delivery of the placenta." ] },
      { title: "Normal delivery", points: [
        "Gloves, gown, eye protection. Clean towels. Support the head as it delivers and let it rotate.",
        "If the cord is around the neck, slip it over the head. If it's too tight, clamp in two places and cut between.",
        "Guide the shoulders and support the slippery baby. Note the time of birth.",
        "Dry, warm and stimulate the baby. Keep the baby at the level of the mother until the cord is clamped." ] },
      { title: "After the birth", points: [
        "The placenta usually comes within 30 minutes. Don't pull on the cord. Keep it for the hospital.",
        "Massaging the top of the uterus firmly helps it contract and slows bleeding. Breastfeeding helps too.",
        "More than about 500 mL of blood loss is too much: treat for shock and transport fast." ] },
      { title: "The newborn", points: [
        "Most babies only need to be dried, warmed and stimulated. Rub the back, flick the soles of the feet.",
        "APGAR at 1 and 5 minutes: appearance, pulse, grimace, activity, respiration.",
        "Not breathing well or heart rate under 100: ventilate with a bag mask. Under 60 despite good ventilation: start chest compressions, 3 to 1 with breaths." ] },
      { title: "Complicated deliveries", points: [
        "Prolapsed cord: the cord comes out first. Raise her hips, push the baby's head off the cord with a gloved hand, keep the cord moist, and transport immediately.",
        "Breech: buttocks or legs first. Support the body and let it deliver. If the head doesn't come, make an airway with your fingers and transport.",
        "Limb presentation: a single arm or leg. You can't deliver this in the field. Transport now." ] },
    ],
    quiz: [
      { q: "Why do you transport a woman in late pregnancy tilted to her left?",
        choices: ["To make delivery easier", "To keep the uterus off the vena cava so blood returns to the heart", "To protect the baby from bumps", "It's more comfortable"],
        answer: 1, why: "Lying flat, the uterus can compress the vena cava and drop her blood pressure (supine hypotensive syndrome)." },
      { q: "Painless bright red bleeding late in pregnancy suggests:",
        choices: ["Placental abruption", "Placenta previa", "Normal labor", "Ectopic pregnancy"],
        answer: 1, why: "Previa is classically painless and bright red. Abruption is painful." },
      { q: "A newborn's heart rate is 50 despite 30 seconds of good ventilation. What now?",
        choices: ["Keep ventilating only", "Start chest compressions with ventilations, 3 to 1", "Give oxygen by blow-by only", "Wait for the 5 minute APGAR"],
        answer: 1, why: "Under 60 despite effective ventilation: start compressions." },
      { q: "The umbilical cord is visible before the baby. What do you do?",
        choices: ["Push the cord back in", "Raise the hips, keep pressure off the cord with a gloved hand, transport now", "Pull gently on the cord", "Have her push hard"],
        answer: 1, why: "The baby's head can crush the cord and cut off its oxygen. Relieve the pressure and go." },
    ],
    keyTakeaways: ["Tilt her left after 20 weeks", "Dry, warm, stimulate the newborn", "Prolapsed cord and limb presentation: transport now"],
    relatedQuestionIds: [],
  },
  {
    id: "emt-cardio-roleplay", course: "emt", category: "Cardiology", topic: "Chest pain history",
    title: "Lab: Taking a Cardiac History", kind: "roleplay",
    roleplay: { set: "cardiology" },
    slides: [
      { title: "Today's lab", points: [
        "A classmate plays a patient with chest symptoms. You interview them.",
        "Use OPQRST for the complaint (onset, provocation, quality, region and radiation, severity, time) and SAMPLE for the rest (signs and symptoms, allergies, medications, past history, last oral intake, events).",
        "You have a limited number of questions. Ask the ones that matter." ] },
    ],
    quiz: [],
    keyTakeaways: ["OPQRST for the complaint", "SAMPLE for the background", "Ask about radiation, shortness of breath, sweating and nausea"],
    relatedQuestionIds: [],
  },
];

/** The lectures a course meeting plays: those listed for that meeting, else the course's general lectures in turn. */
export function lecturesFor(course, session) {
  const own = LECTURES.filter((l) => l.course === course);
  const exact = own.filter((l) => l.sessions?.includes(session));
  if (exact.length) return exact;
  const general = own.filter((l) => !l.sessions);
  return general.length ? [general[(session - 1) % general.length]] : [];
}
export const roleplayCases = (set) => (set === "cardiology" ? CARDIOLOGY_ROLEPLAYS : []);

// The category list a future lecture library will organize around: reusing DOMAINS_BY_LEVEL from questions.js rather
// than a new list, so a lecture's `category` is a value that also identifies real practice questions.
export { DOMAINS_BY_LEVEL as LECTURE_CATEGORIES_BY_LEVEL } from "./questions.js";
