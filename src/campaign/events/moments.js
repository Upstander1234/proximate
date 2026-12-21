// Small moments: quiet scenes that give the town texture. Short, cheap, frequent.
import { E, hr, season, weekend, lvl, anyJob, calls, tired, happy } from "./dsl.js";

const m = (id, t, at, c, w, text, x, e, extra = {}) => E({ id, t, at, c, w, l: [].concat(text), ch: [{ x, e }], ...extra });

export const MOMENTS = [
  m("mo_dawn_walk", "Dawn", "park", 0.12, (g) => hr(g, 5, 7), "The river is mist and birdsong at dawn. A heron stands perfectly still in the shallows.", "Stand still too", { mood: 6, burnout: -3 }),
  m("mo_rain_window", "Rain on the window", "home", 0.12, (g) => season(g) !== 3, "Rain on the window and nowhere to be for two hours.", "Listen to it", { mood: 5, burnout: -3 }),
  m("mo_neighbor_music", "Piano downstairs", "home", 0.1, (g) => hr(g, 17, 21), "Someone downstairs is practicing piano. The same piece, over and over, getting a little better each time.", "Root for them", { mood: 4 }),
  m("mo_star", "Stars", "park", 0.08, (g) => hr(g, 21, 24) && season(g) !== 0, "Out past the lights by the river, you can actually see stars.", "Find the Big Dipper", { mood: 6, burnout: -3 }),
  m("mo_first_coffee", "First sip", "home", 0.1, (g) => hr(g, 6, 9), "The first sip of coffee on a morning with no alarm.", "Savor it", { mood: 4 }),
  m("mo_kid_wave", "A kid waves", ["park", "diner"], 0.1, anyJob, "A little kid sees your uniform and waves with his whole arm.", "Wave back with yours", { mood: 6 }),
  m("mo_siren_kid", "The siren", ["park", "library"], 0.08, anyJob, "A toddler on the sidewalk asks his mom to make the ambulance sing again.", "Smile", { mood: 4 }),
  m("mo_old_couple", "An old couple", "diner", 0.1, null, "An old couple in the corner booth split one slice of pie and do the crossword together without talking.", "Hope for that someday", { mood: 5 }),
  m("mo_lost_glove", "One glove", "any", 0.06, (g) => season(g) === 3, "Someone has put a single lost mitten on top of a fence post so its owner can find it.", "Leave it there", { mood: 3 }),
  m("mo_leaves", "Leaves", "park", 0.12, (g) => season(g) === 2, "The trees along the river are completely orange now. People keep stopping to take pictures of the same tree.", "Take one too", { mood: 5 }),
  m("mo_first_snow_kids", "Sleds", "park", 0.12, (g) => season(g) === 3, "Kids are sledding down the hill by the bridge. One of them is wearing a helmet. Good parenting.", "Approve", { mood: 4 }),
  m("mo_late_bus", "The last bus", "any", 0.08, (g) => hr(g, 22, 24), "You and one other tired person ride the last bus. Neither of you says anything. It's nice.", "Ride", { mood: 3 }),
  m("mo_crossword", "The crossword", "diner", 0.1, null, "Sal leaves the newspaper crossword on the counter. 14 across: heart chamber, 9 letters.", "Ventricle", { mood: 3, knowledge: 0.1 }),
  m("mo_textbook_note", "A note in the margin", "library", 0.08, null, "In a used textbook, a previous owner wrote in the margin next to the shock chapter: you've got this. 2011.", "Write your own underneath", { mood: 6 }),
  m("mo_bird", "Pigeon", "any", 0.06, null, "A pigeon walks into the open door of the station like it works there.", "Escort it out", { mood: 4 }),
  m("mo_uniform_folded", "Folded uniform", "home", 0.08, anyJob, "You fold your uniform for tomorrow. The patch on the shoulder is starting to fade from washing.", "Earned", { mood: 4 }),
  m("mo_good_sleep", "A full night", "home", 0.08, (g) => hr(g, 7, 10) && !tired(g), "You slept eight hours straight and woke up before the alarm. You don't know what to do with yourself.", "Make pancakes", { mood: 6, satiety: 40 }),
  m("mo_thunder", "Thunder", "home", 0.08, (g) => season(g) <= 1 && hr(g, 0, 6), "Thunder at 3 a.m. You lie awake counting seconds between flash and boom like you did as a kid.", "Count", { mood: 2 }),
  m("mo_pager", "Phantom tones", "home", 0.1, (g) => calls(g) >= 15, "You hear a sound in the apartment and your heart jumps. It was the microwave. You hear dispatch tones in everything now.", "Laugh at yourself", { mood: 1 }),
  m("mo_sunrise_shift", "Sunrise from the rig", ["ems4", "crosswind", "rescue"], 0.1, (g) => hr(g, 5, 8) && anyJob(g), "The sun comes up over the highway while you're parked waiting for a call. Pink and gold over the water tower.", "Take a picture for your partner's group chat", { mood: 5 }),
  m("mo_ems_shirt", "Someone's shirt", ["park", "diner"], 0.06, (g) => lvl(g) >= 1, "A man at the store is wearing a faded EMS shirt from a squad that closed years ago. You nod at each other.", "Nod", { mood: 3 }),
  m("mo_hospital_chapel", "The chapel", "hospital", 0.06, null, "You find the hospital chapel by accident. It's empty, quiet, and smells like old wood.", "Sit for five minutes", { mood: 5, burnout: -4 }),
  m("mo_bea_garden", "Beatrice's tomatoes", "home", 0.1, (g) => season(g) === 1, "Beatrice's tomato plants on the fire escape have taken over half the railing.", "Accept a tomato", { mood: 4, satiety: 10 }, { bg: "fire_escape" }),
  m("mo_marathon", "Race day", "park", 0.12, (g) => weekend(g) && season(g) === 2, "The city marathon goes past the park. You stand at the medical tent watching runners wobble across the finish.", "Cheer the last runner in", { mood: 8 }),
  m("mo_mail", "Real mail", "home", 0.06, null, "A real letter in the mail, handwritten, from a grandparent. Mostly about the weather. Perfect.", "Write back", { mood: 8, burnout: -3 }),
  m("mo_lunch_break", "Lunch outside", ["hospital", "college", "library"], 0.1, (g) => hr(g, 11, 14) && season(g) <= 2, "You eat lunch on a bench in the sun instead of in a break room.", "Make this a habit", { mood: 5, burnout: -2 }),
  m("mo_streetlight", "The flicker", "home", 0.06, (g) => hr(g, 20, 24), "The streetlight outside your window flickers in a rhythm that looks like atrial fibrillation.", "Irregularly irregular", { mood: 2 }),
  m("mo_good_mood", "Humming", "any", 0.1, happy, "You catch yourself humming on the walk. Things are, at this moment, okay.", "Keep humming", { mood: 4 }),
  m("mo_bridge_lock", "Love locks", "park", 0.06, null, "Someone has started putting padlocks on the footbridge railing. Initials and dates.", "Read a few", { mood: 3 }, { bg: "river_bridge_night" }),
  m("mo_puddle", "Puddle", "park", 0.06, (g) => season(g) !== 3, "A bus drives through a puddle and soaks you from the knees down.", "Accept your fate", { mood: -2 }),
];
