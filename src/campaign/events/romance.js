// Optional romance. One partner at a time. Each partner shapes life differently:
//   Priya: fitness and confidence (rides, runs, pushes you).   Marcus: mood and burnout relief (fun, laughter).
//   Harper: knowledge (studying together), some fatigue.         Leo: money sense and mood (frugal, playful).
//   Theo: knowledge and calm (nurse brain, burnout relief).      Maya: confidence and grit (fighting, shift work), some fatigue.
// Romance points come from friendly choices across all events; the spark needs friendship and romance both.
import { E, fr, rom, dating, datingAnyone, met, hr, weekend, burnt, sad } from "./dsl.js";

const canAsk = (g, id, f = 25) => fr(g, id) >= f && rom(g, id) >= 10 && !datingAnyone(g);
const spark = (g, id) => met(g, id) && fr(g, id) >= 18 && !datingAnyone(g);

function arc(id, at, s) {
  return [
    E({ id: `rom_${id}_spark`, t: s.sparkT, at, c: 0.3, w: (g) => spark(g, id), l: s.spark,
      ch: [{ x: s.flirt, rom: { [id]: 10 }, rel: { [id]: 3 }, e: { mood: 6 } }, { x: "Keep it friendly", rel: { [id]: 4 } }] }),
    E({ id: `rom_${id}_ask`, t: s.askT, at, w: (g) => canAsk(g, id), l: s.ask,
      ch: [{ x: "Yes", r: s.yes, date: { [id]: true }, rom: { [id]: 15 }, e: { mood: 12 }, f: { [`dated_${id}`]: true } },
        { x: "Say you'd rather stay friends", r: s.no, rel: { [id]: -2 }, rom: { [id]: -20 } }] }),
    E({ id: `rom_${id}_first`, t: "First date", at: "any", w: (g) => dating(g, id) && hr(g, 17, 22), l: s.first,
      ch: [{ x: "Have a great time", rom: { [id]: 8 }, e: { mood: 12, money: -30, burnout: -6 } }] }),
    E({ id: `rom_${id}_date`, t: s.dateT, at: "any", c: 0.2, once: false, cd: 7, w: (g) => dating(g, id) && hr(g, 17, 22) && g.life.seen?.[`rom_${id}_first`] != null,
      l: s.date, ch: [{ x: "Go", rom: { [id]: 3 }, e: { ...s.perk, money: -(s.cost ?? 20) } }, { x: "Too tired tonight", rom: { [id]: -2 } }] }),
    E({ id: `rom_${id}_support`, t: s.supportT, at: "any", c: 0.35, once: false, cd: 14, w: (g) => dating(g, id) && (burnt(g) || sad(g)),
      l: s.support, ch: [{ x: "Let them take care of you", rom: { [id]: 3 }, e: { burnout: -8, mood: 8 } }] }),
    E({ id: `rom_${id}_fight`, t: "A fight", at: "any", c: 0.15, once: false, cd: 30, w: (g) => dating(g, id) && (g.life.burnout || 0) >= 40,
      l: s.fight, ch: [{ x: "Apologize and make time", rom: { [id]: 4 }, e: { mood: 4, burnout: -3 } },
        { x: "Defend yourself", rom: { [id]: -8 }, e: { mood: -6 } }, { x: "Say maybe this isn't working", r: s.breakup, date: { [id]: false }, rom: { [id]: -30 }, rel: { [id]: -10 }, e: { mood: -14 } }] }),
    E({ id: `rom_${id}_deep`, t: s.deepT, at: "any", w: (g) => dating(g, id) && rom(g, id) >= 50 && hr(g, 18, 24), l: s.deep,
      ch: [{ x: "Say it back", rom: { [id]: 10 }, e: { mood: 15, burnout: -8 }, f: { [`love_${id}`]: true } }, { x: "Not ready to say it", rom: { [id]: -3 } }] }),
    E({ id: `rom_${id}_future`, t: s.futureT, at: "home", w: (g) => g.life.flags?.[`love_${id}`] && rom(g, id) >= 75, l: s.future,
      ch: [{ x: "Yes", r: s.futureYes, e: { mood: 20, money: s.rentHelp ?? 0 }, f: { [`livesWith_${id}`]: true } }, { x: "Not yet", rom: { [id]: -2 } }] }),
    E({ id: `rom_${id}_home`, t: "Coming home", at: "home", c: 0.3, once: false, cd: 5, w: (g) => g.life.flags?.[`livesWith_${id}`] && hr(g, 18, 24),
      l: s.home, ch: [{ x: "Smile", e: { ...s.perk, mood: 6, satiety: 30 } }] }),
  ];
}

export const ROMANCE = [
  ...arc("priya", ["station", "park"], {
    sparkT: "After the night patrol", flirt: "Say you like riding with her", supportT: "Priya drags you outside",
    spark: ["Walking back from a late call, Priya's shoulder bumps yours and she doesn't move away.", "priya: You know you're my favorite partner, right? Don't tell Marcus."],
    askT: "Priya's question", ask: ["priya: Okay, I'm just going to say it before I lose my nerve. Do you want to get dinner? Like, a date dinner. Not a call dinner."],
    yes: ["priya: Oh thank god. Friday. I know a place with the best dosa in the county."], no: ["priya: Okay. Totally okay. Still my favorite partner."],
    first: ["Dinner at a tiny South Indian place. She orders for both of you, talks with her hands, and walks you home the long way along the river."],
    dateT: "Sunrise ride", date: ["priya: Sunrise ride tomorrow. Six a.m. Bring water. Complaining is allowed but not encouraged."], perk: { fitness: 0.6, confidence: 0.4, mood: 6 }, cost: 5,
    support: ["Priya shows up with two bikes and refuses to leave until you ride with her. By the end you're laughing, out of breath."],
    fight: ["priya: You canceled on me three times this week. I get it, you're busy. But I'm busy too and I still show up."],
    breakup: ["priya: Okay. I'll see you at the station. It's fine. It'll be fine."],
    deepT: "On the bridge", deep: ["On the footbridge at night, Priya stops and looks at you.", "priya: I love you. That's all. I just wanted to say it out loud once."],
    futureT: "One key", future: ["priya: My lease is up. Yours is too small. What if we got a two bedroom with a bike room?"], futureYes: ["You sign a lease together. Rent splits in half."], rentHelp: 150,
    home: ["Priya is fixing a bike tire in the living room. She's saved you dinner."] }),
  ...arc("marcus", ["station", "park"], {
    sparkT: "Marcus is weird today", flirt: "Tease him back", supportT: "Marcus's comedy show",
    spark: ["Marcus keeps starting sentences and not finishing them. Priya rolls her eyes at both of you."],
    askT: "Marcus, nervously", ask: ["marcus: So. Hypothetically. If a guy who is very funny and very handsome asked you to mini golf. What would you say. Hypothetically."],
    yes: ["marcus: YES. I mean. Cool. Cool cool cool."], no: ["marcus: Totally hypothetical. Forget it. I'm fine. Frisbee Sunday still?"],
    first: ["Mini golf. He loses on purpose on the windmill hole, then wins every other hole on purpose too."],
    dateT: "Karaoke night", date: ["marcus: Karaoke. You and me. I've been practicing a duet. You don't get a choice."], perk: { mood: 10, burnout: -6 }, cost: 15,
    support: ["Marcus does a forty minute impression of every instructor you've ever had, on your couch, until you can't breathe from laughing."],
    fight: ["marcus: You never let me in when it's bad. I make jokes, sure. But I can do serious. Let me do serious."],
    breakup: ["marcus: Yeah. Okay. I'll still be funny at you at work. That's a promise and a threat."],
    deepT: "The serious version", deep: ["marcus: No jokes. I love you. That's it. Okay, one joke: you're stuck with me."],
    futureT: "Moving in", future: ["marcus: The fire academy is giving me a stipend. Live with me? My place has a real couch. A grownup couch."], futureYes: ["You move in. The couch is, in fact, very grownup."], rentHelp: 120,
    home: ["Marcus has the music on loud and is dancing badly while cooking. He grabs your hand without missing a beat."] }),
  ...arc("harper", ["college", "library"], {
    sparkT: "Late in the library", flirt: "Tell her you'd study anywhere if she was there", supportT: "Harper's flashcards",
    spark: ["It's midnight in the library. Harper falls asleep on your shoulder halfway through cardiology. You don't move for an hour."],
    askT: "Not a study date", ask: ["harper: Can we get coffee? Not a study coffee. A, um, the other kind."],
    yes: ["harper: Okay. Good. I made a color code for this. Don't look at it."], no: ["harper: Of course. Study partners. The best study partners."],
    first: ["Coffee turns into dinner turns into walking the whole downtown. She knows the history of every building."],
    dateT: "Study date", date: ["harper: Study date? I'll bring snacks. You bring the cardiology chapter you keep avoiding."], perk: { knowledge: 0.8, fatigue: 4, mood: 5 }, cost: 8,
    support: ["Harper takes your textbook away, wraps you in a blanket, and makes you a cup of tea and a schedule for tomorrow."],
    fight: ["harper: I feel like you only see me when there's an exam. I'm more than a study buddy."],
    breakup: ["harper: I'll still share notes. I'm not petty. Mostly."],
    deepT: "Harper's confession", deep: ["harper: I love you. I made a whole list of reasons. I'm not going to read it to you. Okay maybe one."],
    futureT: "Harper's plan", future: ["harper: I've thought about this in detail. I have a spreadsheet. Should we live together?"], futureYes: ["She has already found three apartments. The second one is perfect."], rentHelp: 140,
    home: ["Harper is on the couch with highlighters and your coffee mug. She's quizzing herself out loud and smiles when you come in."] }),
  ...arc("leo", ["crosswind"], {
    sparkT: "Long transfer", flirt: "Let him pick the music for the whole drive", supportT: "Leo's soup",
    spark: ["Four hours on the highway with Leo. Somewhere around hour three, you notice you've been laughing the whole time."],
    askT: "Leo at the wash bay", ask: ["leo: I know a taco truck that's better than any restaurant in this town. You and me. Saturday. It's a date. I'm calling it a date."],
    yes: ["leo: Wear something you can get salsa on."], no: ["leo: Your loss. Their al pastor is life changing. Still your partner, though."],
    first: ["The taco truck is in a gas station parking lot and it is the best thing you've ever eaten. He knew it would be."],
    dateT: "Cheap date night", date: ["leo: Free museum night, then the dollar menu. Romance on an EMT budget."], perk: { mood: 8, burnout: -3 }, cost: 4,
    support: ["Leo shows up with his lola's chicken soup and a stack of terrible movies."],
    fight: ["leo: You're never home. I'm never home. We're two people passing in a parking lot."],
    breakup: ["leo: I'll still save you the good rig. Take care of yourself."],
    deepT: "At the gas station taco truck", deep: ["leo: I love you. I'm saying it at a taco truck because this is where it started."],
    futureT: "Leo's apartment", future: ["leo: My lease is cheap and my roommate moved out. It's not fancy. But it's ours if you want it."], futureYes: ["His apartment is small and the rent is half what you pay now."], rentHelp: 200,
    home: ["Leo has a budget spreadsheet open and a pot of adobo on. He's proud of both."] }),
  ...arc("theo", ["library", "hospital"], {
    sparkT: "Coffee debt", flirt: "Tell him he can pay off his coffee debt at dinner", supportT: "Theo's quiet night",
    spark: ["Theo shows up at your table with two coffees and a muffin, a little red in the face. theo: Coffee debt. Plus interest."],
    askT: "Theo asks", ask: ["theo: I've been trying to figure out how to ask this for three weeks. Do you want to have dinner with me? Real dinner."],
    yes: ["theo: Okay. Wow. Okay. I'll make a reservation. Somewhere with tablecloths."], no: ["theo: That's okay. I value our study table very much."],
    first: ["A quiet restaurant with tablecloths. He's nervous until the bread comes, then he's funny."],
    dateT: "Cooking at Theo's", date: ["theo: I'm attempting a recipe from my grandmother. If it goes wrong, you have medical training."], perk: { knowledge: 0.3, mood: 7, burnout: -5 }, cost: 6,
    support: ["Theo takes your pulse as a joke, then gets serious. He makes you sleep and sits up reading until you do."],
    fight: ["theo: We work opposite shifts. I see you on handoffs more than at home."],
    breakup: ["theo: I understand. I'll see you in the ED. I'll be professional. Mostly."],
    deepT: "After a night shift", deep: ["theo: I love you. I wanted to say it when I wasn't too tired to mean it. I'm a little tired. I mean it."],
    futureT: "Theo's question", future: ["theo: Move in with me? My place is near the hospital. We'd see each other more than at triage."], futureYes: ["You move closer to the hospital. Your commute gets shorter and your nights get better."], rentHelp: 130,
    home: ["Theo is asleep on the couch in scrubs with a textbook on his chest. He wakes up when you come in and smiles."] }),
  ...arc("maya", ["dispatch"], {
    sparkT: "Maya on the radio", flirt: "Thank her on the radio with a little extra in it", supportT: "Maya's gym",
    spark: ["You hear Maya's voice on the radio during a bad call. Calm, precise, exactly what you needed. After shift there's a text: You did good out there."],
    askT: "Maya, direct", ask: ["maya: I don't do the guessing game. I like you. Dinner Friday?"],
    yes: ["maya: Good. 7:30. Don't be late. I time things for a living."], no: ["maya: Okay. Appreciate the honesty. See you on the radio."],
    first: ["Maya picks a ramen place, eats twice as fast as you, and tells the funniest dispatch stories you've ever heard."],
    dateT: "Muay thai date", date: ["maya: Come to my gym. I'll teach you how to throw a kick. You'll be sore. It's romantic."], perk: { confidence: 0.6, fitness: 0.4, fatigue: 6, mood: 5 }, cost: 10,
    support: ["Maya brings you to her gym and makes you hit a heavy bag until you're crying, and then laughing, and then fine."],
    fight: ["maya: You talk to everyone about your calls except me. I hear them. I'm on the other end of every one of them."],
    breakup: ["maya: Okay. No hard feelings. I'll still give you the good addresses."],
    deepT: "The night shift", deep: ["maya: I love you. I'm saying it because I hear a lot of people lose their chance to say it. I'm not going to be one of them."],
    futureT: "Maya's plan", future: ["maya: I'm tired of driving between two apartments at two a.m. Live with me."], futureYes: ["Maya clears out half a closet with military precision."], rentHelp: 150,
    home: ["Maya is asleep at noon after a night shift, blackout curtains drawn. She left you a note: Coffee is made. Love you. Don't wake me."] }),
  // Pressure and grace notes that apply to any relationship
  E({ id: "rom_any_anniv", t: "Six months", at: "any", w: (g) => datingAnyone(g) && Object.keys(g.life.seen || {}).some((k) => k.endsWith("_first") && k.startsWith("rom_") && g.life.day - g.life.seen[k] >= 168),
    l: ["It's been six months. You realize the person you're with knows your schedule better than you do."], ch: [{ x: "Plan something special", e: { mood: 10, money: -60, burnout: -6 } }] }),
  E({ id: "rom_any_crewtease", t: "The crew noticed", at: ["station", "ems4", "crosswind"], c: 0.2, w: datingAnyone,
    l: ["Someone on the crew notices you smiling at your phone and the whole room starts making kissing noises."], ch: [{ x: "Own it", e: { mood: 5 } }] }),
  E({ id: "rom_any_weekend", t: "A weekend away", at: "home", c: 0.08, w: (g) => datingAnyone(g) && weekend(g),
    l: ["A weekend with no shifts lines up for both of you. A cabin two hours north is cheap this time of year."], ch: [{ x: "Go", e: { mood: 15, burnout: -15, money: -150 } }, { x: "Save the money", e: { mood: 2 } }] }),
  E({ id: "rom_single_fine", t: "On your own", at: "home", c: 0.08, w: (g) => !datingAnyone(g) && g.life.day > 60,
    l: ["Everyone at work seems to be pairing off. You sit with the question for a minute and realize you're actually okay on your own right now."], ch: [{ x: "Make a nice dinner for one", e: { mood: 6, satiety: 40 } }] }),
];
