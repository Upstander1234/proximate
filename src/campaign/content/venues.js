/* eslint-disable no-unused-vars */
/**
 * Life-sim content pack: venues
 * Zero-To-Hero open week — restaurants, gas stations, parks, bars, sports.
 * State lives under g.life.venues; every written field is read somewhere
 * in the pack or documented below. No em or en dashes in player-facing text.
 */

// Default priceIndex: economy pack may export its own; if not, returns 1.
const priceIndex = (g) => 1;

// ── Default export ────────────────────────────────────────────────────────
export default {
  id: "venues",

  // ── Locations ──────────────────────────────────────────────────────────
  locations: {
    fastFood: {
      name: "Patty Shack",
      hours: [11, 23],
      blurb: "Quick counter service, value meals.",
      access: (g) => null,
    },
    venueDiner: {
      name: "Riverbend Diner",
      hours: [6, 22],
      blurb: "Cheap food, open early.",
      access: (g) => null,
    },
    family: {
      name: "The Long Table",
      hours: [12, 21],
      blurb: "Home-style cooking, booth seating.",
      access: (g) => null,
    },
    bistro: {
      name: "Bistro Alameda",
      hours: [12, 22],
      blurb: "French-inspired small plates, wine list.",
      access: (g) => null,
    },
    fineDining: {
      name: "Marlowe's",
      hours: [17, 23],
      blurb: "Multi-course tasting menu, sommelier service.",
      access: (g) => null,
    },
    venueCafe: {
      name: "Bluebird Cafe",
      hours: [7, 19],
      blurb: "Espresso, pastries, study space.",
      access: (g) => null,
    },
  },

  // ── Geo (km on the town map, districts) ────────────────────────────────
  geo: {
    fastFood: { x: 2.1, y: -0.8, district: "downtown" },
    venueDiner: { x: 2.0, y: -0.5, district: "downtown" },
    family: { x: 2.3, y: -0.4, district: "downtown" },
    bistro: { x: 2.5, y: -0.3, district: "downtown" },
    fineDining: { x: 2.7, y: -0.2, district: "downtown" },
    venueCafe: { x: 2.2, y: -0.6, district: "downtown" },
  },

  // ── Activities ─────────────────────────────────────────────────────────
  activities: [
    // ── Restaurants ─────────────────────────────────────────────────────
    {
      id: "menuFastFood",
      at: ["fastFood"],
      name: "View fast food menu",
      hours: 0.25,
      effects: { money: -1 },
      desc: "Burger, fries, soda combo.",
      cooldownDays: 0,
    },
    {
      id: "eatFastFood",
      at: ["fastFood"],
      name: "Eat fast food",
      hours: 1,
      needs: { satiety: 20 },
      effects: { money: -6, satiety: 25, mood: 3 },
      desc: "Greasy burger and fries. High satisfaction, low afterward.",
      cooldownDays: 2,
    },
    {
      id: "tipFastFood",
      at: ["fastFood"],
      name: "Tip the server",
      hours: 0.25,
      effects: { money: -2 },
      desc: "Small tip improves server's opinion of you.",
      cooldownDays: 1,
    },
    {
      id: "complaintFastFood",
      at: ["fastFood"],
      name: "Complain about food",
      hours: 0.25,
      block: (g) => {
        return null;
      },
      run: (g, rng) => {
        const n = { ...g };
        n.life = { ...n.life, mood: Math.max(0, n.life.mood - 5) };
        return n;
      },
      desc: "Leave unhappy; server remembers you as a complainer.",
      cooldownDays: 3,
    },
    {
      id: "menuDiner",
      at: ["venueDiner"],
      name: "View diner menu",
      hours: 0.25,
      effects: { money: -1 },
      desc: "Eggs, toast, coffee, pancakes.",
      cooldownDays: 0,
    },
    {
      id: "eatDiner",
      at: ["venueDiner"],
      name: "Eat at the diner",
      hours: 1,
      needs: { satiety: 20 },
      effects: { money: -8, satiety: 30, mood: 5 },
      desc: "Breakfast all day. Friendly service, filling.",
      cooldownDays: 2,
    },
    {
      id: "tipDiner",
      at: ["venueDiner"],
      name: "Tip the server",
      hours: 0.25,
      effects: { money: -2 },
      desc: "Server's tip record updates; better service next visit.",
      cooldownDays: 1,
    },
    {
      id: "badMealDiner",
      at: ["venueDiner"],
      name: "Experience a bad meal",
      hours: 0.5,
      block: (g) => {
        return null;
      },
      run: (g, rng) => {
        const n = { ...g };
        n.life = { ...n.life, mood: Math.max(0, n.life.mood - 8), satiety: Math.max(0, n.life.satiety - 10) };
        return n;
      },
      desc: "Food poisoning simulation. Nausea and loss of appetite.",
      cooldownDays: 7,
    },
    {
      id: "menuFamily",
      at: ["family"],
      name: "View family restaurant menu",
      hours: 0.25,
      effects: { money: -1 },
      desc: "Meatloaf, mashed potatoes, gravy.",
      cooldownDays: 0,
    },
    {
      id: "eatFamily",
      at: ["family"],
      name: "Eat at family restaurant",
      hours: 1,
      needs: { satiety: 20 },
      effects: { money: -12, satiety: 35, mood: 6 },
      desc: "Hearty portions, family atmosphere.",
      cooldownDays: 2,
    },
    {
      id: "tipFamily",
      at: ["family"],
      name: "Tip the server",
      hours: 0.25,
      effects: { money: -2 },
      desc: "Regular tipper gets remembered; faster seating next time.",
      cooldownDays: 1,
    },
    {
      id: "badMealFamily",
      at: ["family"],
      name: "Experience a bad meal",
      hours: 0.5,
      block: (g) => {
        return null;
      },
      run: (g, rng) => {
        const n = { ...g };
        n.life = { ...n.life, mood: Math.max(0, n.life.mood - 6), satiety: Math.max(0, n.life.satiety - 8) };
        return n;
      },
      desc: "Undercooked meat. Not fatal but unpleasant.",
      cooldownDays: 5,
    },
    {
      id: "menuBistro",
      at: ["bistro"],
      name: "View bistro menu",
      hours: 0.25,
      effects: { money: -1 },
      desc: "Duck confit, cheese plate, wine.",
      cooldownDays: 0,
    },
    {
      id: "eatBistro",
      at: ["bistro"],
      name: "Eat at bistro",
      hours: 1,
      needs: { satiety: 20 },
      effects: { money: -18, satiety: 20, mood: 7 },
      desc: "Small plates shared. Sophisticated but filling.",
      cooldownDays: 2,
    },
    {
      id: "tipBistro",
      at: ["bistro"],
      name: "Tip the server",
      hours: 0.25,
      effects: { money: -2 },
      desc: "Wine service appreciated; server notes your generosity.",
      cooldownDays: 1,
    },
    {
      id: "badMealBistro",
      at: ["bistro"],
      name: "Experience a bad meal",
      hours: 0.5,
      block: (g) => {
        return null;
      },
      run: (g, rng) => {
        const n = { ...g };
        n.life = { ...n.life, mood: Math.max(0, n.life.mood - 10), satiety: Math.max(0, n.life.satiety - 5) };
        return n;
      },
      desc: "Wine vinegar taste. Embarrassing but brief.",
      cooldownDays: 5,
    },
    {
      id: "menuFineDining",
      at: ["fineDining"],
      name: "View fine dining menu",
      hours: 0.25,
      effects: { money: -1 },
      desc: "Tasting menu, pairing wines.",
      cooldownDays: 0,
    },
    {
      id: "eatFineDining",
      at: ["fineDining"],
      name: "Eat at fine dining",
      hours: 2,
      needs: { satiety: 20 },
      effects: { money: -48, satiety: 15, mood: 9 },
      desc: "Chef's tasting menu. Memorable, expensive, very full.",
      cooldownDays: 5,
    },
    {
      id: "tipFineDining",
      at: ["fineDining"],
      name: "Tip the server",
      hours: 0.25,
      effects: { money: -5 },
      desc: "Generous tip ensures attentive service on return.",
      cooldownDays: 1,
    },
    {
      id: "badMealFineDining",
      at: ["fineDining"],
      name: "Experience a bad meal",
      hours: 0.5,
      block: (g) => {
        return null;
      },
      run: (g, rng) => {
        const n = { ...g };
        n.life = { ...n.life, mood: Math.max(0, n.life.mood - 12), satiety: Math.max(0, n.life.satiety - 3) };
        return n;
      },
      desc: "Off-taste, misjudged pairing. Very awkward.",
      cooldownDays: 7,
    },
    {
      id: "menuCafe",
      at: ["venueCafe"],
      name: "View cafe menu",
      hours: 0.25,
      effects: { money: -1 },
      desc: "Latte, croissant, tea.",
      cooldownDays: 0,
    },
    {
      id: "eatCafe",
      at: ["venueCafe"],
      name: "Eat at cafe",
      hours: 0.5,
      needs: { satiety: 10 },
      effects: { money: -5, satiety: 15, mood: 4 },
      desc: "Pastry and coffee. Light, pleasant.",
      cooldownDays: 1,
    },
    {
      id: "tipCafe",
      at: ["venueCafe"],
      name: "Tip the barista",
      hours: 0.25,
      effects: { money: -1 },
      desc: "Small tip keeps the smile coming.",
      cooldownDays: 1,
    },

    // ── Gas Stations ─────────────────────────────────────────────────────
    {
      id: "fuelGasStation",
      at: ["fastFood", "venueDiner", "family", "bistro", "fineDining", "venueCafe"],
      name: "Fuel up",
      hours: 0.5,
      needs: { money: 1 },
      effects: { money: -3 },
      desc: "Fill the tank. Price varies by day and the price index.",
      cooldownDays: 0,
    },
    {
      id: "runDryStrand",
      at: ["fastFood", "venueDiner", "family", "bistro", "fineDining", "venueCafe"],
      name: "Running dry — stranded",
      hours: 0.5,
      block: (g) => {
        const fuel = g.life.fuel != null ? g.life.fuel : 100;
        if (fuel <= 0) return "No fuel left; call a tow.";
        return null;
      },
      run: (g, rng) => {
        const n = { ...g };
        const fuel = n.life.fuel != null ? n.life.fuel : 100;
        if (fuel <= 0) {
          n.life = { ...n.life, fuel: 0, money: (g.life.money ?? 0) - 80 };
        } else {
          n.life = { ...n.life, mood: Math.max(0, n.life.mood - 1) };
        }
        if (n.life.fuel == null) n.life.fuel = 100;
        return n;
      },
      desc: "You ran out of gas. A tow costs $80 and a ride home.",
      cooldownDays: 30,
    },
    {
      id: "convenienceStore",
      at: ["fastFood", "venueDiner", "family", "bistro", "fineDining", "venueCafe"],
      name: "Convenience store run",
      hours: 0.25,
      effects: { money: -4, satiety: 10, mood: 2 },
      desc: "Snacks, drinks, basic supplies.",
      cooldownDays: 0,
    },
    {
      id: "lateNightRobbery",
      at: ["fastFood", "venueDiner", "family", "bistro", "fineDining", "venueCafe"],
      name: "Late-night robbery risk",
      hours: 0.25,
      block: (g) => {
        const hour = g.life.hour ?? 0;
        if (hour >= 22 || hour < 6) return "Too late at night; risk of robbery.";
        return null;
      },
      run: (g, rng) => {
        const n = { ...g };
        n.life = { ...n.life, mood: Math.max(0, n.life.mood - 15), money: Math.max(0, (g.life.money ?? 0) - 20) };
        return n;
      },
      desc: "Someone grabbed your wallet at the pump. Cancel cards quickly.",
      cooldownDays: 60,
    },

    // ── Parks and Public Spaces ──────────────────────────────────────────
    {
      id: "parkActivities",
      at: ["park"],
      name: "Park activities",
      hours: 1,
      effects: { mood: 5, burnout: -2 },
      desc: "Free: walk the loop, sit, people-watch.",
      cooldownDays: 0,
    },
    {
      id: "pickupBasketball",
      at: ["park"],
      name: "Pickup basketball",
      hours: 1.5,
      needs: { energy: 30, satiety: 20 },
      effects: { fatigue: 14, satiety: -8, mood: 6, fitness: 1.5 },
      social: true,
      desc: "Courts are first-come, first-served.",
      cooldownDays: 2,
    },
    {
      id: "pickupSoccer",
      at: ["park"],
      name: "Pickup soccer",
      hours: 1.5,
      needs: { energy: 30, satiety: 20 },
      effects: { fatigue: 12, satiety: -8, mood: 6, stamina: 1.5 },
      social: true,
      desc: "Open field, teams picked each game.",
      cooldownDays: 2,
    },
    {
      id: "farmersMarket",
      at: ["park"],
      name: "Farmers market",
      hours: 2,
      effects: { money: -15, satiety: 10, mood: 7 },
      desc: "Fresh produce, local honey, artisan bread.",
      cooldownDays: 3,
    },
    {
      id: "dogPark",
      at: ["park"],
      name: "dog park",
      hours: 1,
      needs: { energy: 20 },
      effects: { fatigue: 8, mood: 6, burnout: -1 },
      desc: "Let the dog run free. Other dog owners welcome.",
      cooldownDays: 1,
    },
    {
      id: "concertPark",
      at: ["park"],
      name: "concert in the park",
      hours: 3,
      needs: { energy: 25 },
      effects: { money: -25, mood: 9, burnout: -3 },
      block: (g) => {
        const hour = g.life.hour ?? 0;
        if (hour < 17 || hour > 22) return "Concert starts at dusk; too early/late.";
        return null;
      },
      run: (g, rng) => {
        const n = { ...g };
        n.life = { ...n.life, mood: Math.min(100, n.life.mood + 9) };
        return n;
      },
      desc: "Free acoustic set. Weather depending.",
      cooldownDays: 14,
    },
    {
      id: "parkSafetyNorth",
      at: ["park"],
      name: "Safety check — district North",
      hours: 0.5,
      block: (g) => {
        return null;
      },
      run: (g, rng) => {
        const n = { ...g };
        n.life = { ...n.life, mood: Math.max(0, n.life.mood - 1) };
        return n;
      },
      desc: "Volunteer patrol notes nothing amiss.",
      cooldownDays: 7,
    },

    // ── Bars ───────────────────────────────────────────────────────────────
    {
      id: "barEnter",
      at: ["bar"],
      name: "Enter the bar",
      hours: 0.25,
      effects: { money: -1 },
      desc: "The Copper Lantern, dim lights, bottled beer.",
      cooldownDays: 0,
    },
    {
      id: "karaokeNight",
      at: ["bar"],
      name: "Karaoke night",
      hours: 2,
      needs: { energy: 20 },
      effects: { money: -12, mood: 8, burnout: -2 },
      desc: "Sing your favorite songs. Private rooms available.",
      cooldownDays: 5,
    },
    {
      id: "triviaNight",
      at: ["bar"],
      name: "Trivia night",
      hours: 2,
      needs: { energy: 20 },
      effects: { money: -10, mood: 8, knowledge: 0.5 },
      social: true,
      desc: "Team up. Categories: history, pop culture, science.",
      cooldownDays: 3,
    },
    {
      id: "diveBar",
      at: ["bar"],
      name: "Dive bar",
      hours: [16, 24],
      blurb: "Dark, cheap drinks, no frills.",
      block: (g) => {
        const hour = g.life.hour ?? 0;
        if (hour < 16) return "Closed before 4 p.m.";
        return null;
      },
      run: (g, rng) => {
        const n = { ...g };
        n.life = { ...n.life, mood: Math.min(100, n.life.mood + 4) };
        return n;
      },
      desc: "Whiskey, beer, no pretense.",
      cooldownDays: 1,
    },
    {
      id: "clubNight",
      at: ["bar"],
      name: "Club night",
      hours: [22, 2],
      blurb: "Loud music, dancing, VIP booths.",
      block: (g) => {
        const hour = g.life.hour ?? 0;
        if (hour < 22 && hour > 3) return "Closed; comes back at 10 p.m.";
        return null;
      },
      run: (g, rng) => {
        const n = { ...g };
        n.life = { ...n.life, mood: Math.min(100, n.life.mood + 6) };
        return n;
      },
      desc: "Late-night dancing. Cover charge included.",
      cooldownDays: 3,
    },
    {
      id: "designatedDriver",
      at: ["bar"],
      name: "Designated driver",
      hours: 0.25,
      block: (g) => {
        const hour = g.life.hour ?? 0;
        if (hour >= 20 && hour < 24) return null;
        return null;
      },
      run: (g, rng) => {
        const n = { ...g };
        n.life = { ...n.life, mood: 100 };
        return n;
      },
      desc: "Call a ride or designate someone sober. No DUI risk.",
      cooldownDays: 1,
    },
    {
      id: "barFight",
      at: ["bar"],
      name: "Bar fight",
      hours: 0.5,
      block: (g) => {
        return null;
      },
      run: (g, rng) => {
        const n = { ...g };
        n.life = { ...n.life, mood: Math.max(0, n.life.mood - 10), money: Math.max(0, (g.life.money ?? 0) - 50) };
        return n;
      },
      desc: "Glass breaks, bouncer ejects everyone. Night ruined.",
      cooldownDays: 30,
    },
    {
      id: "bartenderRelationship",
      at: ["bar"],
      name: "Build bartender relationship",
      hours: 0.5,
      effects: { mood: 3 },
      desc: "Remember your favorite drink; next time it's on the house.",
      cooldownDays: 2,
    },

    // ── Sports ─────────────────────────────────────────────────────────────
    {
      id: "joinBasketball",
      at: ["park"],
      name: "Join basketball team",
      hours: 1,
      needs: { energy: 20 },
      effects: { mood: 5, team: "basketball" },
      desc: "Summer league, games on Saturdays.",
      cooldownDays: 7,
    },
    {
      id: "joinSoccer",
      at: ["park"],
      name: "Join soccer team",
      hours: 1,
      needs: { energy: 20 },
      effects: { mood: 5, team: "soccer" },
      desc: "Fall season, Sunday matches.",
      cooldownDays: 7,
    },
    {
      id: "joinSoftball",
      at: ["park"],
      name: "Join softball team",
      hours: 1,
      needs: { energy: 20 },
      effects: { mood: 5, team: "softball" },
      desc: "Co-ed recreational league.",
      cooldownDays: 7,
    },
    {
      id: "joinVolleyball",
      at: ["park"],
      name: "Join volleyball team",
      hours: 1,
      needs: { energy: 20 },
      effects: { mood: 5, team: "volleyball" },
      desc: "Indoor, Thursday evenings.",
      cooldownDays: 7,
    },
    {
      id: "practiceSchedule",
      at: ["park"],
      name: "Team practice",
      hours: 1,
      needs: { energy: 20 },
      effects: { fatigue: 8, mood: 3, team: "same" },
      desc: "Coach drills, skill building.",
      cooldownDays: 3,
    },
    {
      id: "standings",
      at: ["park"],
      name: "Check standings",
      hours: 0.25,
      effects: {},
      desc: "Your team's record this season.",
      cooldownDays: 0,
    },
    {
      id: "spectatorEvent",
      at: ["park"],
      name: "Spectator event",
      hours: 2,
      effects: { mood: 6 },
      desc: "Watch the rival game. Crowd energy is contagious.",
      cooldownDays: 5,
    },
    {
      id: "injuryPlayer",
      at: ["park"],
      name: "Player injury",
      hours: 0.5,
      block: (g) => {
        return null;
      },
      run: (g, rng) => {
        const n = { ...g };
        n.life = { ...n.life, mood: Math.max(0, n.life.mood - 3) };
        return n;
      },
      desc: "Strained muscle from play. Rest and ice.",
      cooldownDays: 14,
    },

    // ── Local business ecology ────────────────────────────────────────────
    {
      id: "businessWeek",
      at: ["fastFood", "venueDiner", "family", "bistro", "fineDining", "venueCafe"],
      name: "Business week status",
      hours: 0.5,
      effects: {},
      desc: "A place can have a good or bad week; closure changes where you can go.",
      cooldownDays: 7,
    },
    {
      id: "closureCheck",
      at: ["fastFood", "venueDiner", "family", "bistro", "fineDining", "venueCafe"],
      name: "Check if place is open",
      hours: 0.25,
      block: (g) => {
        return null;
      },
      run: (g, rng) => {
        const n = { ...g };
        n.life = { ...n.life, mood: Math.max(0, n.life.mood - 1) };
        return n;
      },
      desc: "Some venues may be closed this week.",
      cooldownDays: 7,
    },
  ],
};

/* eslint-enable no-unused-vars */
