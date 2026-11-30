// Character arcs: multi-step stories for the recurring cast. Each step gates on friendship and the step before.
import { E, fr, seen, lvl, cert, calls, after } from "./dsl.js";

const step = (g, id, days = 5) => seen(g, id) && g.life.day - g.life.seen[id] >= days;

export const CAST_ARCS = [
  // ── Dana: the mentor ──
  E({ id: "dana_arc1", t: "Dana's offer", at: ["gym", "diner"], w: (g) => fr(g, "dana") >= 12 && cert(g, "firstaid"),
    l: ["dana: I need an extra pair of hands at my Saturday class. Pays in coffee and me yelling at you about compression depth. Interested?"],
    ch: [{ x: "Yes", r: ["dana: Good. 8:45. Not 8:50."], rel: { dana: 6 }, e: { confidence: 0.6, knowledge: 0.4 }, f: { danaHelper: true } }, { x: "Not right now", rel: { dana: 1 } }] }),
  E({ id: "dana_arc2", t: "Teaching the teachers", at: "gym", w: (g) => g.life.flags?.danaHelper && step(g, "dana_arc1"),
    l: ["Dana has you teach the AED section yourself. A retiree asks a question you don't know the answer to."],
    ch: [{ x: "Say you'll find out", r: ["dana: That's the right answer. Never make one up."], e: { confidence: 0.8 }, rel: { dana: 5 } },
      { x: "Guess confidently", r: ["Dana corrects you gently in front of everyone. It stings."], e: { knowledge: 0.6, confidence: -0.3 } }] }),
  E({ id: "dana_arc3", t: "Dana's bad day", at: ["diner", "gym", "park"], w: (g) => step(g, "dana_arc2", 7) && fr(g, "dana") >= 20,
    l: ["Dana is in the corner booth with untouched coffee. Her uniform still has a smear of something on the sleeve.",
      "dana: Kid. Nine years old. Pool. We got there too late. I've done this twenty two years and that one's going to stay."],
    ch: [{ x: "Sit down across from her", r: ["You don't say much. She talks for a while. Then she eats half your fries."], rel: { dana: 10 }, e: { mood: -4 } },
      { x: "Tell her it wasn't her fault", r: ["dana: I know. Knowing doesn't help. Sitting here helps."], rel: { dana: 7 } }] }),
  E({ id: "dana_arc4", t: "Why Dana teaches", at: ["gym", "diner"], w: (g) => step(g, "dana_arc3", 7),
    l: ["dana: You asked me once why I teach. Here's the real answer. My dad died on our kitchen floor when I was twelve. My mom stood there. Nobody knew CPR. I was twelve."],
    ch: [{ x: "Listen", rel: { dana: 10 }, e: { ambition: 1 } }] }),
  E({ id: "dana_arc5", t: "Dana's promotion", at: ["gym", "ems4", "diner"], w: (g) => step(g, "dana_arc4", 10),
    l: ["dana: County offered me the education coordinator job. No more street shifts. I'd train every new hire."],
    ch: [{ x: "Tell her to take it", r: ["dana: You'd miss me on the trucks? Liar. Okay. I'll take it."], rel: { dana: 6 }, f: { danaCoordinator: true } },
      { x: "Ask if she'll miss the street", r: ["dana: Every day. Ask me again in a year."], rel: { dana: 6 } }] }),
  E({ id: "dana_arc6", t: "The coordinator's request", at: ["ems4", "gym"], w: (g) => g.life.flags?.danaCoordinator && lvl(g) >= 2 && step(g, "dana_arc5", 14),
    l: ["dana: I want you to help teach the new EMT orientation. You were a terrified layperson a year ago. They need to see that."],
    ch: [{ x: "Do it", e: { confidence: 1.5, ambition: 1 }, rel: { dana: 8 }, rep: 2 }] }),
  E({ id: "dana_check_in", t: "Dana checks in", at: "any", c: 0.08, once: false, cd: 21, w: (g) => fr(g, "dana") >= 15,
    l: ["A text from Dana: Eating? Sleeping? Drinking water? Answer honestly."], ch: [{ x: "Answer honestly", e: { mood: 4, burnout: -2 }, rel: { dana: 2 } }] }),
  // ── Priya ──
  E({ id: "priya_arc1", t: "Priya's dad", at: ["station", "park"], w: (g) => fr(g, "priya") >= 20 && seen(g, "pat_priya_story"),
    l: ["priya: My dad wants to meet the people I ride with. He's making biryani. It's not optional, he's already started cooking."],
    ch: [{ x: "Go", r: ["Her dad's speech is slow on one side and his jokes are perfect. He tells you Priya made him do FAST checks on every relative at Diwali."], rel: { priya: 10 }, e: { mood: 10, satiety: 80 } }] }),
  E({ id: "priya_arc2", t: "Priya's doubt", at: ["station", "college"], w: (g) => step(g, "priya_arc1", 10),
    l: ["priya: I froze on a call yesterday. A real one. A kid seizing. Marcus took over. Maybe I'm not cut out for this."],
    ch: [{ x: "Tell her about the diner", r: ["priya: You froze? Really? And you're still here?"], rel: { priya: 10 }, e: { mood: 3 } }, { x: "Tell her freezing once means nothing", rel: { priya: 6 } }] }),
  E({ id: "priya_arc3", t: "Priya's comeback", at: "station", w: (g) => step(g, "priya_arc2", 10),
    l: ["Priya runs a cardiac arrest at the student union. She calls every step out loud. You hear it on the radio from across campus."], ch: [{ x: "Meet her at the station with a coffee", rel: { priya: 8 }, e: { mood: 8 } }] }),
  // ── Marcus ──
  E({ id: "marcus_arc1", t: "Marcus's secret", at: ["station", "park"], w: (g) => fr(g, "marcus") >= 20,
    l: ["marcus: Okay, don't laugh. I'm applying to the fire academy. I failed the physical last year. Will you train with me?"],
    ch: [{ x: "Every morning at six", r: ["You regret this immediately. You do it anyway."], rel: { marcus: 10 }, e: { fitness: 1, fatigue: 10 }, f: { marcusTraining: true } }, { x: "Cheer him on from bed", rel: { marcus: 3 } }] }),
  E({ id: "marcus_arc2", t: "The physical", at: ["station", "gym"], w: (g) => step(g, "marcus_arc1", 21),
    l: ["Marcus shows up at the station with his shirt soaked and a printout in his hand.", "marcus: I passed. I PASSED."],
    ch: [{ x: "Scream with him", rel: { marcus: 8 }, e: { mood: 12 } }] }),
  E({ id: "marcus_arc3", t: "Marcus leaves PATROL", at: "station", w: (g) => step(g, "marcus_arc2", 14),
    l: ["Marcus's last shift at PATROL. He hangs his bike helmet on the hook and makes a speech that's mostly jokes and then, at the end, isn't."], ch: [{ x: "Hug him", rel: { marcus: 6 }, e: { mood: 4 } }] }),
  // ── Theo ──
  E({ id: "theo_arc1", t: "Theo's clinical", at: ["library", "hospital"], w: (g) => fr(g, "theo") >= 18,
    l: ["theo: First clinical day on a med surg floor. A patient coded and I did compressions. I keep thinking about how her ribs felt."], ch: [{ x: "Tell him that's normal and it fades", rel: { theo: 6 }, e: { mood: -1 } }] }),
  E({ id: "theo_arc2", t: "Theo graduates", at: ["library", "hospital"], w: (g) => step(g, "theo_arc1", 30),
    l: ["Theo passes his nursing boards. He got a job in the Northwood General ED.", "theo: We're going to be handing off patients to each other. That's so weird."], ch: [{ x: "Toast to it", rel: { theo: 6 }, e: { mood: 8 } }] }),
  // ── Harper ──
  E({ id: "harper_arc1", t: "Harper's brother", at: ["college", "library"], w: (g) => fr(g, "harper") >= 22 && seen(g, "col_harper_why"),
    l: ["harper: My brother had a seizure last night. I knew exactly what to do this time. I didn't even think. I just did it."], ch: [{ x: "Tell her that's the whole point", rel: { harper: 8 }, e: { mood: 6 } }] }),
  E({ id: "harper_arc2", t: "Harper's double", at: ["college", "library"], w: (g) => step(g, "harper_arc1", 10),
    l: ["Harper hasn't been to class in a week. She texts back: Group home is short staffed. I'm working doubles. I might have to drop."],
    ch: [{ x: "Bring her your notes and a meal", r: ["She cries in her car for a minute. Then she eats the whole thing."], rel: { harper: 10 }, e: { money: -15, fatigue: 4 }, f: { savedHarper: true } }, { x: "Tell her to put school first", rel: { harper: 3 } }] }),
  // ── Renee ──
  E({ id: "renee_arc1", t: "The captain's request", at: "ems4", w: (g) => fr(g, "renee") >= 18 && lvl(g) >= 2,
    l: ["renee: We have a probie who's struggling. You're close to her level. Show her the ropes."], ch: [{ x: "Take her under your wing", rel: { renee: 6 }, e: { confidence: 1 }, rep: 2 }] }),
  E({ id: "renee_arc2", t: "The captain is human", at: "ems4", w: (g) => step(g, "renee_arc1", 14),
    l: ["You find Renee in the bay at 4 a.m. staring at the rig.", "renee: Twenty five years. My knees are gone, my marriage is gone, and I'd still do it all again. Don't do it like I did. Have a life outside this."],
    ch: [{ x: "Promise", rel: { renee: 8 }, e: { burnout: -4 } }] }),
  // ── Leo / Nathan ──
  E({ id: "leo_arc1", t: "Leo's medic plan", at: "crosswind", w: (g) => fr(g, "leo") >= 18,
    l: ["leo: I got into paramedic school. Night program. I'm going to be broke and tired for eighteen months. Want to be broke and tired with me?"], ch: [{ x: "Maybe someday", rel: { leo: 5 }, e: { ambition: 0.6 } }] }),
  E({ id: "nathan_arc1", t: "Nathan's offer", at: "crosswind", w: (g) => fr(g, "nathan") >= 20 && lvl(g) >= 2,
    l: ["nathan: Field training officer position opened up. Two extra bucks an hour. You'd train every new hire. I trust you with them."],
    ch: [{ x: "Accept", e: { ambition: 1, confidence: 1, money: 100 }, rel: { nathan: 6 }, rep: 2 }, { x: "Not ready", rel: { nathan: 2 } }] }),
  // ── Jenna ──
  E({ id: "jenna_arc1", t: "Jenna's big contract", at: "arena", w: (g) => fr(g, "jenna") >= 18,
    l: ["jenna: EventMed won the state fair contract. Ten days, a million people. I need a team lead for the midway. You."], ch: [{ x: "Lead the midway", e: { confidence: 1.5, money: 400, fatigue: 25, burnout: 6 }, rel: { jenna: 8 }, rep: 2 }, { x: "Too much", rel: { jenna: -2 } }] }),
  // ── Bea ──
  E({ id: "bea_arc1", t: "Beatrice's photo album", at: "home", w: (g) => fr(g, "bea") >= 35,
    l: ["Beatrice shows you an old photo: a young nurse in a white cap in front of an ICU, 1983.", "bea: That's me. That's the first heart monitor our unit ever got. Look at the size of it."], ch: [{ x: "Ask her to tell you about every photo", rel: { bea: 8 }, e: { mood: 8, burnout: -4 } }] }),
  E({ id: "bea_arc2", t: "Beatrice's granddaughter", at: "home", w: (g) => step(g, "bea_arc1", 20),
    l: ["A young woman with Beatrice's eyes knocks on your door.", "My grandma says you're the EMS person. I want to be a nurse. She says you'd tell me the truth."], ch: [{ x: "Tell her the truth", e: { mood: 6 }, rel: { bea: 6 } }] }),
  // ── Kit / Ames ──
  E({ id: "kit_arc1", t: "Kit's ask", at: "hospital", w: (g) => fr(g, "kit") >= 18,
    l: ["kit: We're doing an EMS and ED joint training on handoffs. Want to present the EMS side? Your reports are the best I get."], ch: [{ x: "Present", e: { confidence: 1.5 }, rel: { kit: 8 }, rep: 3 }] }),
  E({ id: "ames_arc1", t: "Dr. Ames remembers", at: "hospital", w: (g) => fr(g, "ames") >= 12 && calls(g) >= 15,
    l: ["ames: That STEMI you brought in last month. Your twelve lead got him to the cath lab nineteen minutes faster. He went home on day three. Thought you should know."], ch: [{ x: "Thank him for telling you", e: { mood: 12, burnout: -6, ambition: 1 }, rel: { ames: 6 } }] }),
  // ── Sal ──
  E({ id: "sal_arc1", t: "Sal's decision", at: "diner", w: (g) => seen(g, "diner_sal_retire") && fr(g, "sal") >= 40,
    l: ["sal: I'm not selling. Luz says she'll work weekends through medic school. Diner stays. You still get the usual."], ch: [{ x: "Cheer", e: { mood: 10 }, rel: { sal: 6 } }] }),
  // ── Gus ──
  E({ id: "gus_arc1", t: "Gus steps down", at: "rescue", w: (g) => g.life.flags?.gusMI && fr(g, "gus") >= 30 && after(g, 150),
    l: ["gus: Doctor says no more chief. Board wants to know who I'd recommend. I said you, if you want it. You'd still need to get a few more years in. But I said you."], ch: [{ x: "Thank him", e: { ambition: 2, confidence: 1 }, rel: { gus: 8 }, rep: 3 }] }),
  // ── Maya ──
  E({ id: "maya_arc1", t: "Maya's quiet night", at: "dispatch", w: (g) => fr(g, "maya") >= 18,
    l: ["maya: People hang up on me all night. Then one person says thank you and it carries me for a week. You said thank you on the radio last month. I noticed."], ch: [{ x: "Say it again", rel: { maya: 8 }, e: { mood: 6 } }] }),
];
