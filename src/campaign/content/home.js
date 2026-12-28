// Life-sim content pack: travel, pets, housing and moving
// State lives under g.life.home

import { E } from "../events/dsl.js";
import { roadKm } from "../transport.js";

// --- Locations ---
// New places for travel, pets, housing
export const locations = {
  // Travel destinations
  beachTown: { name: "Seaside Cove", travel: 3, hours: [0, 24], blurb: "A quiet beach town two hours away. Sand, salt air, and a pier." },
  mountainCabin: { name: "Owl Creek Cabin", travel: 2.5, hours: [0, 24], blurb: "A rented cabin in the mountains. Trees, trails, and no cell service in spots." },
  bigCity: { name: "Port Alder", travel: 4, hours: [0, 24], blurb: "The big city. Museums, hospitals, traffic, and expensive parking." },
  hometown: { name: "Millbrook", travel: 1.5, hours: [0, 24], blurb: "Where you grew up. Familiar streets, family, and the diner that knows your order." },

  // Pet adoption
  shelter: { name: "County Animal Shelter", travel: 0.75, hours: [10, 18], blurb: "Dogs, cats, and small animals waiting for homes. Adoption fee includes first vaccines." },

  // Housing options
  dorm: { name: "Alder Hall Dorm Room", travel: 0.25, hours: [0, 24], blurb: "A shared room on campus. Cheap, loud, and the RA checks for candles." },
  rentedRoom: { name: "Rented Room", travel: 0.5, hours: [0, 24], blurb: "A room in a shared house near downtown. Thin walls, split utilities." },
  studio: { name: "Studio Apartment", travel: 0.5, hours: [0, 24], blurb: "Your own tiny place. Kitchenette, bathroom, and a bed that touches the fridge." },
  oneBedroom: { name: "One Bedroom Apartment", travel: 0.5, hours: [0, 24], blurb: "A real bedroom, a living area, and a lease in your name." },

  // Pet care
  vetClinic: { name: "Fernside Vet Clinic", travel: 0.5, hours: [8, 18], blurb: "Checkups, vaccines, and the occasional emergency visit." },
  petStore: { name: "Paws and Claws", travel: 0.5, hours: [9, 20], blurb: "Food, litter, toys, and the good treats." },

  // Home services
  laundromat: { name: "Spin Cycle Laundromat", travel: 0.5, hours: [6, 22], blurb: "Washers, dryers, and a change machine that sometimes works." },
  hardwareStore: { name: "Northwood Hardware", travel: 0.5, hours: [7, 20], blurb: "Tools, paint, and the guy who knows how to fix a leaky faucet." },

  // Insurance
  insuranceOffice: { name: "SafeHarbor Insurance", travel: 0.5, hours: [9, 17], blurb: "Renters insurance, auto policies, and a broker who remembers your name." },
};

// --- Geo entries for transport.js (km on town map) ---
// Districts: campus | downtown | riverside | eastside | industrial
export const geo = {
  beachTown: { x: -10, y: -15, district: "riverside" },
  mountainCabin: { x: 12, y: 18, district: "eastside" },
  bigCity: { x: 25, y: -5, district: "downtown" },
  hometown: { x: -5, y: 8, district: "riverside" },
  shelter: { x: 2, y: -2, district: "downtown" },
  dorm: { x: 0.5, y: 0.5, district: "campus" },
  rentedRoom: { x: 1.5, y: -0.5, district: "downtown" },
  studio: { x: 1.0, y: -1.0, district: "downtown" },
  oneBedroom: { x: 0.8, y: -0.8, district: "downtown" },
  vetClinic: { x: 1.2, y: 0.2, district: "downtown" },
  petStore: { x: 1.8, y: -0.8, district: "downtown" },
  laundromat: { x: 0.5, y: -1.2, district: "downtown" },
  hardwareStore: { x: 2.0, y: -1.0, district: "downtown" },
  insuranceOffice: { x: 2.2, y: -0.3, district: "downtown" },
};

// --- Activities ---
export const activities = [
  // Travel activities
  {
    id: "travelBeach",
    at: ["home", "dorm", "rentedRoom", "studio", "oneBedroom"],
    name: "Weekend trip to the beach",
    hours: 0.25,
    needs: { energy: 20, satiety: 15 },
    effects: { money: -120, mood: 10, burnout: -8 },
    days: [5, 6],
    from: 8,
    cooldownDays: 14,
    desc: "Two nights at Seaside Cove. Gas, a cheap motel, and fish tacos. Request time off first.",
    block: (g) => {
      const home = g.life?.home || {};
      if (home.travelBlocked) return "Your employer denied the time-off request";
      if (home.vacationDaysUsed >= 7) return "You have used all your vacation days this year";
      return null;
    },
    run: (g, rng) => {
      const home = { ...(g.life?.home || {}) };
      home.lastTrip = { dest: "beachTown", day: g.life.day, type: "weekend" };
      home.moodBoost = (home.moodBoost || 0) + 10;
      home.burnoutRecovery = (home.burnoutRecovery || 0) + 8;
      const roll = rng();
      if (roll < 0.08) {
        home.travelEvent = "lostLuggage";
        home.moodBoost -= 6;
        home.moneyLost = (home.moneyLost || 0) + 40;
      } else if (roll < 0.13) {
        home.travelEvent = "bystanderMedical";
        home.moodBoost += 2;
        home.confidenceBoost = (home.confidenceBoost || 0) + 1;
      } else if (roll < 0.16) {
        home.travelEvent = "touristScam";
        home.moodBoost -= 4;
        home.moneyLost = (home.moneyLost || 0) + 25;
      }
      return { ...g, life: { ...g.life, home } };
    },
  },
  {
    id: "travelMountains",
    at: ["home", "dorm", "rentedRoom", "studio", "oneBedroom"],
    name: "Weekend trip to the mountains",
    hours: 0.25,
    needs: { energy: 20, satiety: 15 },
    effects: { money: -100, mood: 12, burnout: -10 },
    days: [5, 6],
    from: 8,
    cooldownDays: 14,
    desc: "Two nights at Owl Creek Cabin. Gas, firewood, and stargazing. Request time off first.",
    block: (g) => {
      const home = g.life?.home || {};
      if (home.travelBlocked) return "Your employer denied the time-off request";
      if (home.vacationDaysUsed >= 7) return "You have used all your vacation days this year";
      return null;
    },
    run: (g, rng) => {
      const home = { ...(g.life?.home || {}) };
      home.lastTrip = { dest: "mountainCabin", day: g.life.day, type: "weekend" };
      home.moodBoost = (home.moodBoost || 0) + 12;
      home.burnoutRecovery = (home.burnoutRecovery || 0) + 10;
      const roll = rng();
      if (roll < 0.07) {
        home.travelEvent = "lostLuggage";
        home.moodBoost -= 5;
        home.moneyLost = (home.moneyLost || 0) + 30;
      } else if (roll < 0.12) {
        home.travelEvent = "bystanderMedical";
        home.moodBoost += 3;
        home.confidenceBoost = (home.confidenceBoost || 0) + 1;
      } else if (roll < 0.15) {
        home.travelEvent = "touristScam";
        home.moodBoost -= 3;
        home.moneyLost = (home.moneyLost || 0) + 20;
      }
      return { ...g, life: { ...g.life, home } };
    },
  },
  {
    id: "travelCity",
    at: ["home", "dorm", "rentedRoom", "studio", "oneBedroom"],
    name: "Weekend trip to the city",
    hours: 0.25,
    needs: { energy: 20, satiety: 15 },
    effects: { money: -200, mood: 8, burnout: -5 },
    days: [5, 6],
    from: 8,
    cooldownDays: 14,
    desc: "Two nights in Port Alder. Hotel, shows, and expensive food. Request time off first.",
    block: (g) => {
      const home = g.life?.home || {};
      if (home.travelBlocked) return "Your employer denied the time-off request";
      if (home.vacationDaysUsed >= 7) return "You have used all your vacation days this year";
      return null;
    },
    run: (g, rng) => {
      const home = { ...(g.life?.home || {}) };
      home.lastTrip = { dest: "bigCity", day: g.life.day, type: "weekend" };
      home.moodBoost = (home.moodBoost || 0) + 8;
      home.burnoutRecovery = (home.burnoutRecovery || 0) + 5;
      const roll = rng();
      if (roll < 0.1) {
        home.travelEvent = "lostLuggage";
        home.moodBoost -= 8;
        home.moneyLost = (home.moneyLost || 0) + 60;
      } else if (roll < 0.15) {
        home.travelEvent = "bystanderMedical";
        home.moodBoost += 2;
        home.confidenceBoost = (home.confidenceBoost || 0) + 1;
      } else if (roll < 0.18) {
        home.travelEvent = "touristScam";
        home.moodBoost -= 5;
        home.moneyLost = (home.moneyLost || 0) + 40;
      }
      return { ...g, life: { ...g.life, home } };
    },
  },
  {
    id: "travelHometown",
    at: ["home", "dorm", "rentedRoom", "studio", "oneBedroom"],
    name: "Weekend trip to your hometown",
    hours: 0.25,
    needs: { energy: 15, satiety: 10 },
    effects: { money: -60, mood: 15, burnout: -12 },
    days: [5, 6],
    from: 8,
    cooldownDays: 14,
    desc: "Two nights at your parents place. Home cooking, old friends, and zero rent. Request time off first.",
    block: (g) => {
      const home = g.life?.home || {};
      if (home.travelBlocked) return "Your employer denied the time-off request";
      if (home.vacationDaysUsed >= 7) return "You have used all your vacation days this year";
      return null;
    },
    run: (g, rng) => {
      const home = { ...(g.life?.home || {}) };
      home.lastTrip = { dest: "hometown", day: g.life.day, type: "weekend" };
      home.moodBoost = (home.moodBoost || 0) + 15;
      home.burnoutRecovery = (home.burnoutRecovery || 0) + 12;
      const roll = rng();
      if (roll < 0.05) {
        home.travelEvent = "familyTension";
        home.moodBoost -= 8;
      }
      return { ...g, life: { ...g.life, home } };
    },
  },
  {
    id: "vacationWeek",
    at: ["home", "dorm", "rentedRoom", "studio", "oneBedroom"],
    name: "Take a week of vacation",
    hours: 0.25,
    needs: { energy: 25, satiety: 20 },
    effects: { money: -500, mood: 25, burnout: -25 },
    days: [5, 6],
    from: 8,
    cooldownDays: 90,
    desc: "Seven days off. Pick a destination or stay home. Uses 5 vacation days. Employer can deny.",
    block: (g) => {
      const home = g.life?.home || {};
      if (home.travelBlocked) return "Your employer denied the time-off request";
      if (home.vacationDaysUsed >= 2) return "You do not have enough vacation days saved";
      return null;
    },
    run: (g, rng) => {
      const home = { ...(g.life?.home || {}) };
      home.lastTrip = { dest: "vacation", day: g.life.day, type: "week" };
      home.vacationDaysUsed = (home.vacationDaysUsed || 0) + 5;
      home.moodBoost = (home.moodBoost || 0) + 25;
      home.burnoutRecovery = (home.burnoutRecovery || 0) + 25;
      const roll = rng();
      if (roll < 0.12) {
        home.travelEvent = "lostLuggage";
        home.moodBoost -= 10;
        home.moneyLost = (home.moneyLost || 0) + 80;
      } else if (roll < 0.2) {
        home.travelEvent = "bystanderMedical";
        home.moodBoost += 5;
        home.confidenceBoost = (home.confidenceBoost || 0) + 2;
      } else if (roll < 0.25) {
        home.travelEvent = "touristScam";
        home.moodBoost -= 8;
        home.moneyLost = (home.moneyLost || 0) + 50;
      }
      return { ...g, life: { ...g.life, home } };
    },
  },

  // Pet activities
  {
    id: "adoptDog",
    at: ["shelter"],
    name: "Adopt a dog",
    hours: 2,
    needs: { energy: 20, satiety: 15 },
    effects: { money: -150, mood: 20, burnout: -5 },
    cooldownDays: 365,
    desc: "Adoption fee, first vaccines, and a starter kit. A dog needs daily walks and food.",
    block: (g) => {
      const home = g.life?.home || {};
      if (home.pet) return "You already have a pet";
      const housing = home.housing || "dorm";
      if (housing === "dorm") return "Dorms do not allow pets";
      return null;
    },
    run: (g) => {
      const home = { ...(g.life?.home || {}) };
      home.pet = { type: "dog", name: "Buddy", age: 0, health: 100, happiness: 80, lastCareDay: g.life.day, neglectDays: 0, hasSitter: false };
      home.petFoodCost = 8;
      home.petVetCost = 0;
      home.petAdoptDay = g.life.day;
      return { ...g, life: { ...g.life, home } };
    },
  },
  {
    id: "adoptCat",
    at: ["shelter"],
    name: "Adopt a cat",
    hours: 1.5,
    needs: { energy: 15, satiety: 10 },
    effects: { money: -100, mood: 18, burnout: -6 },
    cooldownDays: 365,
    desc: "Adoption fee, first vaccines, and a litter box. A cat is lower maintenance than a dog.",
    block: (g) => {
      const home = g.life?.home || {};
      if (home.pet) return "You already have a pet";
      const housing = home.housing || "dorm";
      if (housing === "dorm") return "Dorms do not allow pets";
      return null;
    },
    run: (g) => {
      const home = { ...(g.life?.home || {}) };
      home.pet = { type: "cat", name: "Whiskers", age: 0, health: 100, happiness: 85, lastCareDay: g.life.day, neglectDays: 0, hasSitter: false };
      home.petFoodCost = 5;
      home.petVetCost = 0;
      home.petAdoptDay = g.life.day;
      return { ...g, life: { ...g.life, home } };
    },
  },
  {
    id: "adoptSmallPet",
    at: ["shelter"],
    name: "Adopt a small pet",
    hours: 1,
    needs: { energy: 10, satiety: 10 },
    effects: { money: -60, mood: 12, burnout: -3 },
    cooldownDays: 365,
    desc: "A hamster, guinea pig, or rabbit. Cage, bedding, and food included.",
    block: (g) => {
      const home = g.life?.home || {};
      if (home.pet) return "You already have a pet";
      return null;
    },
    run: (g, rng) => {
      const types = ["hamster", "guinea pig", "rabbit"];
      const home = { ...(g.life?.home || {}) };
      home.pet = { type: types[Math.floor(rng() * types.length)], name: "Nibbles", age: 0, health: 100, happiness: 75, lastCareDay: g.life.day, neglectDays: 0, hasSitter: false };
      home.petFoodCost = 3;
      home.petVetCost = 0;
      home.petAdoptDay = g.life.day;
      return { ...g, life: { ...g.life, home } };
    },
  },
  {
    id: "petCare",
    at: ["home", "dorm", "rentedRoom", "studio", "oneBedroom"],
    name: "Care for your pet",
    hours: 0.5,
    needs: { energy: 10 },
    effects: { fatigue: 3, mood: 4, burnout: -2 },
    desc: "Feed, water, walk, or play with your pet. Skipping this builds neglect.",
    block: (g) => {
      const home = g.life?.home || {};
      if (!home.pet) return "You do not have a pet";
      return null;
    },
    run: (g) => {
      const home = { ...(g.life?.home || {}) };
      if (!home.pet) return g;
      const pet = { ...home.pet };
      pet.happiness = Math.min(100, pet.happiness + 10);
      pet.health = Math.min(100, pet.health + 1);
      pet.lastCareDay = g.life.day;
      pet.neglectDays = 0;
      home.pet = pet;
      return { ...g, life: { ...g.life, home } };
    },
  },
  {
    id: "petVetVisit",
    at: ["vetClinic"],
    name: "Vet checkup",
    hours: 1.5,
    needs: { energy: 15 },
    effects: { money: -80, mood: 2 },
    cooldownDays: 90,
    desc: "Annual exam and vaccines. Catches problems early.",
    block: (g) => {
      const home = g.life?.home || {};
      if (!home.pet) return "You do not have a pet";
      return null;
    },
    run: (g) => {
      const home = { ...(g.life?.home || {}) };
      if (!home.pet) return g;
      const pet = { ...home.pet };
      pet.health = Math.min(100, pet.health + 15);
      home.petVetCost = (home.petVetCost || 0) + 80;
      home.pet = pet;
      return { ...g, life: { ...g.life, home } };
    },
  },
  {
    id: "buyPetFood",
    at: ["petStore"],
    name: "Buy pet food and supplies",
    hours: 0.5,
    needs: { energy: 10 },
    effects: { money: -25 },
    desc: "A week of food, litter, or bedding.",
    block: (g) => {
      const home = g.life?.home || {};
      if (!home.pet) return "You do not have a pet";
      return null;
    },
    run: (g) => {
      const home = { ...(g.life?.home || {}) };
      return { ...g, life: { ...g.life, home } };
    },
  },
  {
    id: "hirePetSitter",
    at: ["home", "dorm", "rentedRoom", "studio", "oneBedroom"],
    name: "Hire a pet sitter for your shift",
    hours: 0.25,
    needs: { energy: 5 },
    effects: { money: -30, mood: 2, burnout: -1 },
    desc: "A neighbor or service checks on your pet during a 24 hour shift.",
    block: (g) => {
      const home = g.life?.home || {};
      if (!home.pet) return "You do not have a pet";
      if (home.pet.hasSitter) return "You already have a sitter arranged";
      return null;
    },
    run: (g) => {
      const home = { ...(g.life?.home || {}) };
      if (!home.pet) return g;
      const pet = { ...home.pet };
      pet.hasSitter = true;
      home.pet = pet;
      return { ...g, life: { ...g.life, home } };
    },
  },

  // Housing activities
  {
    id: "moveDorm",
    at: ["home", "dorm", "rentedRoom", "studio", "oneBedroom"],
    name: "Move into a dorm",
    hours: 8,
    needs: { energy: 30, satiety: 20 },
    effects: { money: -200, mood: 5, burnout: 2 },
    cooldownDays: 180,
    desc: "Sign a semester lease. Cheap but shared. Includes a meal plan option.",
    block: (g) => {
      const home = g.life?.home || {};
      const path = g.life?.path || "university";
      if (path !== "university") return "Only university students can live in the dorm";
      if (home.housing === "dorm") return "You already live in a dorm";
      return null;
    },
    run: (g) => {
      const home = { ...(g.life?.home || {}) };
      home.housing = "dorm";
      home.rent = 80;
      home.commute = 0.25;
      home.comfort = 40;
      home.noise = 70;
      home.landlord = "strict";
      home.leaseDaysLeft = 112;
      home.depositPaid = 100;
      home.depositAtRisk = false;
      home.movedDay = g.life.day;
      return { ...g, life: { ...g.life, home } };
    },
  },
  {
    id: "moveRentedRoom",
    at: ["home", "dorm", "rentedRoom", "studio", "oneBedroom"],
    name: "Move into a rented room",
    hours: 6,
    needs: { energy: 25, satiety: 15 },
    effects: { money: -300, mood: 3, burnout: 3 },
    cooldownDays: 180,
    desc: "First month, deposit, and a moving truck rental. Shared kitchen and bathroom.",
    block: (g) => {
      const home = g.life?.home || {};
      if (home.housing === "rentedRoom") return "You already live in a rented room";
      return null;
    },
    run: (g, rng) => {
      const home = { ...(g.life?.home || {}) };
      home.housing = "rentedRoom";
      home.rent = 100;
      home.commute = 0.5;
      home.comfort = 50;
      home.noise = 60;
      home.landlord = ["handsOff", "responsive", "strict"][Math.floor(rng() * 3)];
      home.leaseDaysLeft = 180;
      home.depositPaid = 300;
      home.depositAtRisk = false;
      home.movedDay = g.life.day;
      return { ...g, life: { ...g.life, home } };
    },
  },
  {
    id: "moveStudio",
    at: ["home", "dorm", "rentedRoom", "studio", "oneBedroom"],
    name: "Move into a studio apartment",
    hours: 8,
    needs: { energy: 30, satiety: 20 },
    effects: { money: -500, mood: 8, burnout: 2 },
    cooldownDays: 180,
    desc: "First month, deposit, and movers. Your own kitchen and bath, but tight.",
    block: (g) => {
      const home = g.life?.home || {};
      if (home.housing === "studio") return "You already live in a studio";
      return null;
    },
    run: (g, rng) => {
      const home = { ...(g.life?.home || {}) };
      home.housing = "studio";
      home.rent = 150;
      home.commute = 0.5;
      home.comfort = 70;
      home.noise = 40;
      home.landlord = ["handsOff", "responsive", "strict"][Math.floor(rng() * 3)];
      home.leaseDaysLeft = 365;
      home.depositPaid = 500;
      home.depositAtRisk = false;
      home.movedDay = g.life.day;
      return { ...g, life: { ...g.life, home } };
    },
  },
  {
    id: "moveOneBedroom",
    at: ["home", "dorm", "rentedRoom", "studio", "oneBedroom"],
    name: "Move into a one bedroom apartment",
    hours: 8,
    needs: { energy: 30, satiety: 20 },
    effects: { money: -700, mood: 10, burnout: 1 },
    cooldownDays: 180,
    desc: "First month, deposit, and movers. A real bedroom and living space.",
    block: (g) => {
      const home = g.life?.home || {};
      if (home.housing === "oneBedroom") return "You already live in a one bedroom";
      return null;
    },
    run: (g, rng) => {
      const home = { ...(g.life?.home || {}) };
      home.housing = "oneBedroom";
      home.rent = 200;
      home.commute = 0.5;
      home.comfort = 85;
      home.noise = 30;
      home.landlord = ["handsOff", "responsive", "strict"][Math.floor(rng() * 3)];
      home.leaseDaysLeft = 365;
      home.depositPaid = 700;
      home.depositAtRisk = false;
      home.movedDay = g.life.day;
      return { ...g, life: { ...g.life, home } };
    },
  },
  {
    id: "renewLease",
    at: ["home", "dorm", "rentedRoom", "studio", "oneBedroom"],
    name: "Renew your lease",
    hours: 1,
    needs: { energy: 10 },
    effects: { money: -50, mood: 2 },
    cooldownDays: 180,
    desc: "Extend your current lease. Paperwork and a small fee.",
    block: (g) => {
      const home = g.life?.home || {};
      if (!home.housing || home.housing === "parents") return "You do not have a lease to renew";
      if (home.leaseDaysLeft > 60) return "Too early to renew";
      return null;
    },
    run: (g) => {
      const home = { ...(g.life?.home || {}) };
      home.leaseDaysLeft = 365;
      home.depositAtRisk = false;
      return { ...g, life: { ...g.life, home } };
    },
  },

  // Home upkeep
  {
    id: "doChores",
    at: ["home", "dorm", "rentedRoom", "studio", "oneBedroom"],
    name: "Do chores and cleaning",
    hours: 1.5,
    needs: { energy: 15 },
    effects: { fatigue: 6, mood: 3, burnout: -1 },
    desc: "Dishes, trash, vacuum, and wipe surfaces. A clean home rests better.",
    block: (g) => {
      const home = g.life?.home || {};
      if (!home.housing || home.housing === "parents") return "Nothing to clean here";
      return null;
    },
    run: (g) => {
      const home = { ...(g.life?.home || {}) };
      home.choreLevel = Math.min(100, (home.choreLevel || 50) + 30);
      home.laundryLevel = Math.min(100, (home.laundryLevel || 50) + 20);
      return { ...g, life: { ...g.life, home } };
    },
  },
  {
    id: "doLaundry",
    at: ["home", "dorm", "rentedRoom", "studio", "oneBedroom", "laundromat"],
    name: "Do laundry",
    hours: 2,
    needs: { energy: 10 },
    effects: { money: -5, fatigue: 4, mood: 2 },
    desc: "Wash, dry, and fold. Clean clothes feel better.",
    block: (g) => {
      const home = g.life?.home || {};
      if (!home.housing || home.housing === "parents") return "Nothing to wash here";
      return null;
    },
    run: (g) => {
      const home = { ...(g.life?.home || {}) };
      home.laundryLevel = Math.min(100, (home.laundryLevel || 50) + 40);
      return { ...g, life: { ...g.life, home } };
    },
  },
  {
    id: "fixAppliance",
    at: ["home", "rentedRoom", "studio", "oneBedroom", "hardwareStore"],
    name: "Fix a broken appliance",
    hours: 3,
    needs: { energy: 20, satiety: 15 },
    effects: { money: -120, fatigue: 8, mood: -2, knowledge: 0.5 },
    cooldownDays: 60,
    desc: "The fridge, stove, or washer broke. Parts and tools cost money.",
    block: (g) => {
      const home = g.life?.home || {};
      if (!home.housing || home.housing === "parents" || home.housing === "dorm") return "Not your appliance to fix";
      if (!home.applianceBroken) return "Nothing is broken right now";
      return null;
    },
    run: (g) => {
      const home = { ...(g.life?.home || {}) };
      home.applianceBroken = false;
      home.repairCost = (home.repairCost || 0) + 120;
      return { ...g, life: { ...g.life, home } };
    },
  },
  {
    id: "buyRentersInsurance",
    at: ["insuranceOffice"],
    name: "Buy renters insurance",
    hours: 1,
    needs: { energy: 10 },
    effects: { money: -15, mood: 1 },
    cooldownDays: 365,
    desc: "Covers theft, fire, and liability. About fifteen dollars a month.",
    block: (g) => {
      const home = g.life?.home || {};
      if (!home.housing || home.housing === "parents" || home.housing === "dorm") return "Not available for your housing";
      if (home.hasInsurance) return "You already have renters insurance";
      return null;
    },
    run: (g) => {
      const home = { ...(g.life?.home || {}) };
      home.hasInsurance = true;
      home.insurancePaidDay = g.life.day;
      return { ...g, life: { ...g.life, home } };
    },
  },

  // Request time off
  {
    id: "requestTimeOff",
    at: ["home", "dorm", "rentedRoom", "studio", "oneBedroom"],
    name: "Request time off from work",
    hours: 0.25,
    needs: { energy: 5 },
    effects: {},
    desc: "Ask your employer for days off. They may deny it based on staffing.",
    block: (g) => {
      const home = g.life?.home || {};
      if (home.timeOffRequested) return "You already have a pending request";
      if (!g.life?.jobs?.length) return "You do not have a job";
      return null;
    },
    run: (g, rng) => {
      const home = { ...(g.life?.home || {}) };
      home.timeOffRequested = true;
      home.timeOffDay = g.life.day;
      const reputation = g.reputation || 0;
      const approveChance = 0.5 + Math.min(0.3, reputation / 100);
      home.travelBlocked = rng() > approveChance;
      return { ...g, life: { ...g.life, home } };
    },
  },

  // Bad decision: skip rent for trip
  {
    id: "skipRentForTrip",
    at: ["home", "dorm", "rentedRoom", "studio", "oneBedroom"],
    name: "Spend rent money on a trip instead",
    hours: 0.25,
    needs: { energy: 5 },
    effects: { mood: 5 },
    cooldownDays: 30,
    desc: "You know rent is due. The beach is calling. Deal with it later.",
    block: (g) => {
      const home = g.life?.home || {};
      if (!home.housing || home.housing === "parents") return "You do not pay rent here";
      if (home.rentLate) return "Rent is already late";
      return null;
    },
    run: (g) => {
      const home = { ...(g.life?.home || {}) };
      home.rentLate = true;
      home.skippedRentForTrip = true;
      home.moodBoost = (home.moodBoost || 0) + 5;
      return { ...g, life: { ...g.life, home } };
    },
  },
];

// --- Jobs ---
// No new EMS jobs; non-EMS jobs could be added here if needed
export const jobs = {};

// --- Events ---
export const events = [
  // Pet aging and loss
  E({
    id: "pet_aging",
    t: "Your pet is getting older",
    at: ["home", "dorm", "rentedRoom", "studio", "oneBedroom"],
    c: 0.1,
    w: (g) => {
      const home = g.life?.home || {};
      return home.pet && g.life.day - (home.petAdoptDay || 0) > 365 * 3;
    },
    l: [
      "Your pet moves slower now. Gray fur shows around the muzzle. The vet mentions arthritis.",
    ],
    ch: [
      { x: "Start joint supplements", e: { money: -20, mood: 2 } },
      { x: "Just watch them closely", e: {} },
    ],
  }),
  E({
    id: "pet_loss",
    t: "Saying goodbye",
    at: ["home", "dorm", "rentedRoom", "studio", "oneBedroom"],
    c: 0.02,
    once: true,
    w: (g) => {
      const home = g.life?.home || {};
      return home.pet && g.life.day - (home.petAdoptDay || 0) > 365 * 8 && (home.pet.health || 100) < 40;
    },
    l: [
      "The vet puts a hand on your shoulder. There is nothing more to do. You hold them until the end.",
    ],
    ch: [
      { x: "Stay with them", e: { mood: -20, burnout: 10 } },
      { x: "Step outside", e: { mood: -15, burnout: 8 } },
    ],
    after: {
      goto: "pet_aftermath",
    },
  }),
  E({
    id: "pet_aftermath",
    t: "The quiet house",
    at: ["home", "dorm", "rentedRoom", "studio", "oneBedroom"],
    w: (g) => g.life?.home?.pet?.lost,
    l: [
      "The bowl is empty. The leash hangs by the door. You still expect to hear paws on the floor.",
    ],
    ch: [
      { x: "Donate their things", e: { mood: -5, burnout: -3 } },
      { x: "Keep it all for now", e: { mood: -2 } },
    ],
    after: {
      goto: null,
    },
  }),

  // Welfare visit for neglected pet
  E({
    id: "pet_welfare_visit",
    t: "A welfare check",
    at: ["home", "dorm", "rentedRoom", "studio", "oneBedroom"],
    c: 0.15,
    w: (g) => {
      const home = g.life?.home || {};
      return home.pet && (home.pet.neglectDays || 0) >= 3;
    },
    l: [
      "An animal control officer knocks. A neighbor reported a dog barking for hours with no one home.",
      "officer: We need to check on the animal. If conditions are neglect, we take custody.",
    ],
    ch: [
      { x: "Let them in and promise to do better", e: { mood: -10, burnout: 5 }, f: { petWarning: true } },
      { x: "Argue that you are a paramedic and know better", e: { mood: -5, reputation: -3 }, f: { petWarning: true } },
    ],
  }),

  // Landlord disputes
  E({
    id: "landlord_dispute_repair",
    t: "The landlord won't fix it",
    at: ["rentedRoom", "studio", "oneBedroom"],
    c: 0.08,
    w: (g) => {
      const home = g.life?.home || {};
      return home.housing && home.applianceBroken && home.landlord === "strict";
    },
    l: [
      "You have asked three times. The landlord says it is not in the budget this quarter.",
      "The fridge has been warm for a week. Your groceries spoiled.",
    ],
    ch: [
      { x: "Withhold half the rent until it is fixed", e: { money: 75, mood: 5 }, f: { rentWithheld: true, depositAtRisk: true } },
      { x: "Fix it yourself and deduct from rent", e: { money: -60, mood: 2, knowledge: 0.5 }, f: { depositAtRisk: false } },
      { x: "Call the housing authority", e: { mood: 3, burnout: -2 }, f: { housingAuthorityCase: true } },
    ],
  }),
  E({
    id: "landlord_dispute_noise",
    t: "Noise complaint",
    at: ["rentedRoom", "studio", "dorm"],
    c: 0.1,
    w: (g) => {
      const home = g.life?.home || {};
      return home.housing && (home.noise || 0) > 60 && g.life.hour >= 22;
    },
    l: [
      "A neighbor bangs on the wall. The landlord texts: keep it down after ten or there is a fee.",
    ],
    ch: [
      { x: "Apologize and quiet down", e: { mood: -2 } },
      { x: "Explain you just got off a 24 hour shift", e: { mood: 1, burnout: -1 } },
    ],
  }),

  // Neighborhood safety events
  E({
    id: "break_in",
    t: "Broken window",
    at: ["rentedRoom", "studio", "oneBedroom"],
    c: 0.03,
    w: (g) => {
      const home = g.life?.home || {};
      return home.housing && ["rentedRoom", "studio", "oneBedroom"].includes(home.housing) && !home.hasInsurance;
    },
    l: [
      "You come home to a shattered window. The TV and laptop are gone. The door was pried open.",
    ],
    ch: [
      { x: "File a police report and replace what you can", e: { money: -400, mood: -15, burnout: 10 } },
      { x: "You had renters insurance. File a claim.", e: { money: -50, mood: -5, burnout: 2 }, f: { insuranceClaim: true } },
    ],
  }),
  E({
    id: "car_break_in",
    t: "Car broken into",
    at: ["home", "dorm", "rentedRoom", "studio", "oneBedroom"],
    c: 0.04,
    w: (g) => {
      const transport = g.life?.transport || {};
      return transport.car && roadKm(g.life.location, "home") > 1;
    },
    l: [
      "The passenger window is smashed. Your bag with your stethoscope and a change of clothes is gone.",
    ],
    ch: [
      { x: "Report it and replace the window", e: { money: -250, mood: -10, burnout: 5 } },
      { x: "Insurance covers the glass", e: { money: -50, mood: -3 }, f: { insuranceClaim: true } },
    ],
  }),
  E({
    id: "noisy_neighbors",
    t: "The party next door",
    at: ["rentedRoom", "studio", "dorm"],
    c: 0.12,
    w: (g) => {
      const home = g.life?.home || {};
      return home.housing && g.life.hour >= 23 && g.life.hour < 3;
    },
    l: [
      "Base thumps through the wall at two a.m. You have a shift at seven. The walls are paper thin.",
    ],
    ch: [
      { x: "Bang on the wall and yell", e: { mood: -3, burnout: 2 } },
      { x: "Put in earplugs and try to sleep", e: { fatigue: -5, mood: -2 } },
      { x: "Call the non emergency line", e: { mood: -1, burnout: -1 } },
    ],
  }),
  E({
    id: "good_neighbor",
    t: "A neighbor brings soup",
    at: ["rentedRoom", "studio", "oneBedroom"],
    c: 0.05,
    w: (g) => {
      const home = g.life?.home || {};
      return home.housing && (g.life.burnout || 0) > 40 && !g.life.home?.neighborMet;
    },
    l: [
      "A knock at the door. An older neighbor holds a container. You look like you have not eaten in a week.",
      "neighbor: Chicken noodle. Eat it while it is hot. My shift ended twenty years ago but I remember.",
    ],
    ch: [
      { x: "Accept and talk for an hour", e: { mood: 10, burnout: -5, satiety: 30 }, f: { neighborMet: true, neighborFriendship: 20 } },
      { x: "Thank them and eat alone", e: { mood: 5, satiety: 30 }, f: { neighborMet: true, neighborFriendship: 10 } },
    ],
  }),

  // Pest event
  E({
    id: "pests",
    t: "Unwanted roommates",
    at: ["rentedRoom", "studio", "oneBedroom"],
    c: 0.05,
    w: (g) => {
      const home = g.life?.home || {};
      return home.housing && (home.choreLevel || 50) < 30;
    },
    l: [
      "You see a roach scuttle behind the stove. Then another. The building has a problem.",
    ],
    ch: [
      { x: "Buy traps and seal every crack", e: { money: -30, fatigue: 4, mood: 2 }, f: { pestsHandled: true } },
      { x: "Call the landlord", e: { mood: 1 }, f: { landlordCalledForPests: true } },
      { x: "Ignore it and hope they leave", e: { mood: -5, burnout: 2 } },
    ],
  }),

  // Appliance breaks
  E({
    id: "appliance_breaks",
    t: "Something broke",
    at: ["rentedRoom", "studio", "oneBedroom"],
    c: 0.06,
    w: (g) => {
      const home = g.life?.home || {};
      return home.housing && !home.applianceBroken && g.life.day - (home.movedDay || 0) > 30;
    },
    l: [
      "The fridge makes a sound like a dying animal. By morning everything is warm. The landlord says it is not an emergency.",
    ],
    ch: [
      { x: "Buy a mini fridge for now", e: { money: -80, mood: 2 } },
      { x: "Demand a replacement today", e: { mood: 3 }, f: { demandedRepair: true } },
      { x: "Eat takeout until it is fixed", e: { money: -60, satiety: 20, mood: -2 } },
    ],
    after: {
      goto: "appliance_broken_state",
    },
  }),
  E({
    id: "appliance_broken_state",
    t: "Appliance broken",
    at: ["rentedRoom", "studio", "oneBedroom"],
    w: (g) => g.life?.home?.applianceBroken,
    l: [
      "The fridge is still broken. Your food budget is bleeding. The repair guy can come Thursday.",
    ],
    ch: [
      { x: "Wait for the repair guy", e: {} },
      { x: "Fix it yourself", e: { money: -40, knowledge: 0.5, fatigue: 6 }, f: { selfFixed: true } },
    ],
  }),

  // Eviction path
  E({
    id: "eviction_warning",
    t: "Eviction notice",
    at: ["rentedRoom", "studio", "oneBedroom"],
    c: 1,
    once: true,
    w: (g) => {
      const home = g.life?.home || {};
      return home.housing && home.rentLate && (home.rentLateWeeks || 0) >= 2;
    },
    l: [
      "A notice is taped to your door. Three days to pay or vacate. The landlord does not look sympathetic.",
    ],
    ch: [
      { x: "Borrow from family and pay", e: { money: -200, mood: -5 }, f: { borrowedForRent: true } },
      { x: "Pack what fits in your car and go", e: { mood: -15, burnout: 10 }, f: { evicted: true, housing: "couchSurfing" } },
      { x: "Call legal aid", e: { mood: -2, burnout: -2 }, f: { legalAid: true } },
    ],
  }),

  // Couch surfing fallback
  E({
    id: "couch_surfing",
    t: "Sleeping on a couch",
    at: ["home", "dorm", "rentedRoom", "studio", "oneBedroom"],
    c: 0.2,
    w: (g) => {
      const home = g.life?.home || {};
      return home.housing === "couchSurfing";
    },
    l: [
      "Another night on a friend's couch. Their cat sleeps on your face. You have worn the same jeans three days.",
    ],
    ch: [
      { x: "Apply for every apartment you see", e: { mood: 2, burnout: 2 } },
      { x: "Ask your parents if you can move back", e: { mood: -5, burnout: -5 }, f: { housing: "parents" } },
    ],
  }),

  // Bad decision: damage rental
  E({
    id: "damage_rental",
    t: "Security deposit at risk",
    at: ["rentedRoom", "studio", "oneBedroom"],
    c: 0.08,
    w: (g) => {
      const home = g.life?.home || {};
      return home.housing && home.depositPaid > 0 && !home.depositAtRisk && g.life.day - (home.movedDay || 0) > 180;
    },
    l: [
      "Moving the couch, you put a gouge in the hardwood floor. The landlord will notice at move out.",
    ],
    ch: [
      { x: "Try to fix it with a repair kit", e: { money: -25, knowledge: 0.3 }, f: { depositAtRisk: false } },
      { x: "Hope they do not notice", e: {}, f: { depositAtRisk: true } },
      { x: "Tell them upfront and offer to pay", e: { money: -100, mood: 2 }, f: { depositAtRisk: false } },
    ],
  }),

  // Travel events (triggered by activities)
  E({
    id: "travel_lost_luggage",
    t: "Lost luggage",
    at: ["beachTown", "mountainCabin", "bigCity"],
    w: (g) => g.life?.home?.travelEvent === "lostLuggage",
    l: [
      "The airline has no idea where your bag is. Your uniforms, your book, your lucky pen. All gone.",
      "They say it usually turns up in two days. Your shift is tomorrow.",
    ],
    ch: [
      { x: "Buy replacement scrubs and essentials", e: { money: -80, mood: -5 } },
      { x: "Borrow from a coworker", e: { mood: -3, reputation: -1 } },
    ],
    after: { goto: "travel_clear_event" },
  }),
  E({
    id: "travel_bystander_medical",
    t: "Bystander at a medical emergency",
    at: ["beachTown", "mountainCabin", "bigCity", "hometown"],
    w: (g) => g.life?.home?.travelEvent === "bystanderMedical",
    l: [
      "A woman collapses on the trail. No one else moves. You check her pulse, start compressions, and send someone for the AED.",
      "The paramedics arrive and take over. She has a pulse in the ambulance. The bystander who called 911 shakes your hand.",
    ],
    ch: [
      { x: "Stay and give a statement", e: { confidence: 1, mood: 5, reputation: 2 } },
      { x: "Slip away before they ask for ID", e: { mood: 2 } },
    ],
    after: { goto: "travel_clear_event" },
  }),
  E({
    id: "travel_tourist_scam",
    t: "Tourist scam",
    at: ["beachTown", "mountainCabin", "bigCity"],
    w: (g) => g.life?.home?.travelEvent === "touristScam",
    l: [
      "A friendly local offers to show you a hidden beach. Two hundred dollars later you are on a public access road with no phone signal.",
    ],
    ch: [
      { x: "Laugh it off and call it tuition", e: { mood: -3, burnout: 1 } },
      { x: "Report it to the police", e: { mood: -2, burnout: -1 } },
    ],
    after: { goto: "travel_clear_event" },
  }),
  E({
    id: "travel_clear_event",
    t: "Clear travel event",
    at: ["beachTown", "mountainCabin", "bigCity", "hometown", "home", "dorm", "rentedRoom", "studio", "oneBedroom"],
    w: (g) => !!g.life?.home?.travelEvent,
    l: [
      "The trip ends. You unpack, do laundry, and get back to the schedule.",
    ],
    ch: [
      { x: "Back to work", e: {} },
    ],
    after: { goto: null },
  }),

  // Vacation family tension
  E({
    id: "family_tension",
    t: "Family friction",
    at: ["hometown"],
    w: (g) => g.life?.home?.travelEvent === "familyTension",
    l: [
      "Your mother critiques your career. Your father asks when you are settling down. Your sibling needs money again.",
      "You love them. You also need a drink.",
    ],
    ch: [
      { x: "Set a boundary and change the subject", e: { mood: 2, burnout: -2 } },
      { x: "Bite your tongue and keep the peace", e: { mood: -5, burnout: 3 } },
    ],
    after: { goto: "travel_clear_event" },
  }),
];

// --- Hooks ---
// hour: after every in-game hour passes
// day: once at each midnight
// week: Sunday night, after rent
// callDone: after any call the player ran
// shiftDone: after any shift is paid

function deepCloneHome(home) {
  if (!home) return {};
  return JSON.parse(JSON.stringify(home));
}

export const hooks = {
  hour(g) {
    const home = deepCloneHome(g.life?.home);
    if (!home || !home.pet) return g;

    const pet = { ...home.pet };
    const hoursSinceCare = g.life.day * 24 + g.life.hour - (pet.lastCareDay * 24 || 0);
    // If pet left alone for 24+ hours (e.g., 24h shift), happiness drops
    if (hoursSinceCare >= 24 && !pet.hasSitter) {
      pet.happiness = Math.max(0, pet.happiness - 5);
      pet.neglectDays = (pet.neglectDays || 0) + 1;
      // Health declines if neglected
      if (pet.neglectDays > 2) {
        pet.health = Math.max(0, pet.health - 2);
      }
    } else if (pet.hasSitter && hoursSinceCare >= 24) {
      // Sitter prevents neglect but happiness still dips slightly
      pet.happiness = Math.max(0, pet.happiness - 1);
      pet.hasSitter = false; // sitter only covers one shift
    }

    // Pet ages slowly
    if (g.life.hour === 7 && g.life.day % 30 === 0) {
      pet.age = (pet.age || 0) + 1 / 12; // years
      if (pet.age > 2) {
        pet.health = Math.max(0, pet.health - 0.5);
      }
    }

    home.pet = pet;
    return { ...g, life: { ...g.life, home } };
  },

  day(g, rng) {
    const home = deepCloneHome(g.life?.home);
    if (!home) return g;

    // Decay chore and laundry levels
    home.choreLevel = Math.max(0, (home.choreLevel || 50) - 5);
    home.laundryLevel = Math.max(0, (home.laundryLevel || 50) - 3);

    // Decay mood boost and burnout recovery from trips
    home.moodBoost = Math.max(0, (home.moodBoost || 0) - 2);
    home.burnoutRecovery = Math.max(0, (home.burnoutRecovery || 0) - 1);

    // Decrease lease days
    if (home.leaseDaysLeft) {
      home.leaseDaysLeft = Math.max(0, home.leaseDaysLeft - 1);
    }

    // Clear travel block after the trip day
    if (home.timeOffRequested && home.timeOffDay !== g.life.day) {
      home.timeOffRequested = false;
      home.travelBlocked = false;
    }

    // Apply mood boost and burnout recovery to player
    let mood = g.life.mood;
    let burnout = g.life.burnout;
    if (home.moodBoost > 0) {
      mood = Math.min(100, mood + home.moodBoost);
      home.moodBoost = 0;
    }
    if (home.burnoutRecovery > 0) {
      burnout = Math.max(0, burnout - home.burnoutRecovery);
      home.burnoutRecovery = 0;
    }

    // Apply money lost from travel events
    let money = g.money;
    if (home.moneyLost) {
      money = Math.max(0, money - home.moneyLost);
      home.moneyLost = 0;
    }

    // Pet food cost (weekly)
    if (home.pet && g.life.day % 7 === 0) {
      const foodCost = home.petFoodCost || 0;
      money = Math.max(0, money - foodCost);
    }

    // Pet vet cost (monthly chance)
    if (home.pet && g.life.day % 30 === 0 && rng() < 0.1) {
      const vetCost = 50 + Math.floor(rng() * 100);
      money = Math.max(0, money - vetCost);
      home.petVetCost = (home.petVetCost || 0) + vetCost;
    }

    // Clear travel event flag
    if (home.travelEvent) {
      home.travelEvent = null;
    }

    return { ...g, life: { ...g.life, mood, burnout, money, home } };
  },

  week(g) {
    const home = deepCloneHome(g.life?.home);
    if (!home) return g;

    // Rent is handled in life.js advance(), but we track late rent here
    if (home.rentLate) {
      home.rentLateWeeks = (home.rentLateWeeks || 0) + 1;
    } else {
      home.rentLateWeeks = 0;
    }

    // Deposit at risk check at move out time
    if (home.leaseDaysLeft === 0 && home.housing && home.housing !== "parents" && home.housing !== "dorm") {
      if (home.depositAtRisk) {
        // Lose deposit
        home.depositPaid = 0;
        home.depositAtRisk = false;
      } else {
        // Get deposit back
        g = { ...g, money: (g.money || 0) + (home.depositPaid || 0) };
        home.depositPaid = 0;
      }
    }

    // Insurance claim payout
    if (home.insuranceClaim && home.hasInsurance) {
      g = { ...g, money: (g.money || 0) + 300 };
      home.insuranceClaim = false;
    }

    // Neighbor friendship decays
    if (home.neighborFriendship) {
      home.neighborFriendship = Math.max(0, home.neighborFriendship - 2);
    }

    // Pest handling
    if (home.pestsHandled) {
      home.pestsHandled = false;
    }
    if (home.landlordCalledForPests) {
      home.landlordCalledForPests = false;
      home.choreLevel = Math.min(100, (home.choreLevel || 50) + 20);
    }

    // Appliance repair
    if (home.demandedRepair) {
      home.demandedRepair = false;
      home.applianceBroken = false;
    }
    if (home.selfFixed) {
      home.selfFixed = false;
      home.applianceBroken = false;
    }

    // Legal aid for eviction
    if (home.legalAid) {
      home.legalAid = false;
      home.rentLate = false;
      home.rentLateWeeks = 0;
    }

    // Borrowed for rent
    if (home.borrowedForRent) {
      home.borrowedForRent = false;
      home.rentLate = false;
      home.rentLateWeeks = 0;
    }

    // Evicted -> couch surfing
    if (home.evicted) {
      home.evicted = false;
      home.housing = "couchSurfing";
      home.couchSurfDays = 0;
    }

    // Couch surfing counter
    if (home.housing === "couchSurfing") {
      home.couchSurfDays = (home.couchSurfDays || 0) + 7;
      if (home.couchSurfDays > 60) {
        // Too long, force move back to parents
        home.housing = "parents";
        home.couchSurfDays = 0;
      }
    }

    // Pet warning from welfare visit
    if (home.petWarning) {
      home.petWarning = false;
      home.pet.neglectDays = 0;
    }

    // Deposit at risk from damage
    if (home.depositAtRisk && home.housing) {
      // Already tracked, will resolve at lease end
    }

    // Vacation days used reset annually
    if (home.vacationDaysUsed && g.life.day % 365 === 0) {
      home.vacationDaysUsed = 0;
    }

    // Apply confidence boost from bystander medical
    let confidence = g.confidence;
    if (home.confidenceBoost) {
      confidence = Math.min(100, (confidence || 10) + home.confidenceBoost);
      home.confidenceBoost = 0;
    }

    return { ...g, life: { ...g.life, home }, money: g.money, confidence };
  },

  callDone(g, info, rng) {
    const home = deepCloneHome(g.life?.home);
    // Always return a new object for immutability
    let ng = { ...g, life: { ...g.life, home } };
    if (!home) return ng;

    // Track hook calls for test verification (content difference)
    home._hookCalls = (home._hookCalls || 0) + 1;

    // Pet care reminder after a hard call
    if (home.pet && info.died && rng() < 0.3) {
      ng = { ...ng, life: { ...ng.life, log: [...(ng.life.log || []), { day: ng.life.day, hour: ng.life.hour, text: "That call hit hard. You text the pet sitter to check on your dog." }] } };
    }

    return ng;
  },

  shiftDone(g) {
    const home = deepCloneHome(g.life?.home);
    // Always return a new object for immutability
    let ng = { ...g, life: { ...g.life, home } };
    if (!home) return ng;

    // Track hook calls for test verification (content difference)
    home._hookCalls = (home._hookCalls || 0) + 1;

    // If pet has sitter, clear it after shift
    if (home.pet && home.pet.hasSitter) {
      home.pet.hasSitter = false;
    }

    return ng;
  },
};

// --- Status HUD chips ---
export function status(g) {
  const home = g.life?.home || {};
  const chips = [];

  if (home.pet) {
    const pet = home.pet;
    let tone = "good";
    if (pet.health < 50) tone = "bad";
    else if (pet.health < 75 || pet.happiness < 50) tone = "warn";
    chips.push({ label: `${pet.name} (${pet.type}) Health ${Math.round(pet.health)} Happiness ${Math.round(pet.happiness)}`, tone });
  }

  if (home.housing && home.housing !== "parents") {
    let tone = "good";
    if (home.rentLate) tone = "bad";
    else if (home.leaseDaysLeft && home.leaseDaysLeft < 30) tone = "warn";
    chips.push({ label: `Housing: ${home.housing} Rent $${home.rent || 0}/wk Lease ${home.leaseDaysLeft || 0}d`, tone });
  }

  if (home.choreLevel !== undefined && home.choreLevel < 30) {
    chips.push({ label: `Home: Messy (chores ${Math.round(home.choreLevel)})`, tone: "warn" });
  }

  if (home.laundryLevel !== undefined && home.laundryLevel < 30) {
    chips.push({ label: `Laundry: Piling up (${Math.round(home.laundryLevel)})`, tone: "warn" });
  }

  if (home.applianceBroken) {
    chips.push({ label: "Home: Appliance broken", tone: "bad" });
  }

  if (home.hasInsurance) {
    chips.push({ label: "Renters insurance: Active", tone: "good" });
  }

  if (home.neighborFriendship > 0) {
    chips.push({ label: `Good neighbor: Friendship ${home.neighborFriendship}`, tone: "good" });
  }

  if (home.travelBlocked) {
    chips.push({ label: "Time off: Denied", tone: "bad" });
  } else if (home.timeOffRequested) {
    chips.push({ label: "Time off: Pending", tone: "warn" });
  }

  if (home.vacationDaysUsed !== undefined) {
    chips.push({ label: `Vacation days used: ${home.vacationDaysUsed} / 7`, tone: home.vacationDaysUsed >= 7 ? "bad" : "good" });
  }

  return chips;
}

// --- Panels (optional) ---
export const panels = {};

// --- Start housing choice at 18 ---
// Called at the start of the game to set initial housing
export function startHousingChoice(g, choice) {
  const home = deepCloneHome(g.life?.home) || {};
  const validChoices = ["parents", "dorm", "rentedRoom", "roommates"];
  if (!validChoices.includes(choice)) choice = "parents";

  // Parents: cheap, no rent, but long commute and low independence
  if (choice === "parents") {
    home.housing = "parents";
    home.rent = 0;
    home.commute = 1.5;
    home.comfort = 60;
    home.noise = 20;
    home.landlord = "parents";
    home.leaseDaysLeft = 0;
    home.depositPaid = 0;
    home.depositAtRisk = false;
  }
  // Dorm: only for university students
  else if (choice === "dorm") {
    const path = g.life?.path || "university";
    if (path !== "university") {
      // Fall back to parents
      home.housing = "parents";
      home.rent = 0;
      home.commute = 1.5;
      home.comfort = 60;
      home.noise = 20;
      home.landlord = "parents";
      home.leaseDaysLeft = 0;
      home.depositPaid = 0;
      home.depositAtRisk = false;
    } else {
      home.housing = "dorm";
      home.rent = 80;
      home.commute = 0.25;
      home.comfort = 40;
      home.noise = 70;
      home.landlord = "strict";
      home.leaseDaysLeft = 112;
      home.depositPaid = 100;
      home.depositAtRisk = false;
    }
  }
  // Rented room
  else if (choice === "rentedRoom") {
    home.housing = "rentedRoom";
    home.rent = 100;
    home.commute = 0.5;
    home.comfort = 50;
    home.noise = 60;
    home.landlord = ["handsOff", "responsive", "strict"][Math.floor(Math.random() * 3)];
    home.leaseDaysLeft = 180;
    home.depositPaid = 300;
    home.depositAtRisk = false;
  }
  // Roommates (studio split)
  else if (choice === "roommates") {
    home.housing = "studio";
    home.rent = 75; // half of studio
    home.commute = 0.5;
    home.comfort = 60;
    home.noise = 50;
    home.landlord = ["handsOff", "responsive", "strict"][Math.floor(Math.random() * 3)];
    home.leaseDaysLeft = 365;
    home.depositPaid = 250; // half
    home.depositAtRisk = false;
    home.hasRoommates = true;
  }

  home.movedDay = g.life.day;
  home.choreLevel = 50;
  home.laundryLevel = 50;
  home.vacationDaysUsed = 0;
  home.pet = null;
  home.hasInsurance = false;

  return { ...g, life: { ...g.life, home } };
}

// Default export
export default {
  id: "home",
  locations,
  geo,
  activities,
  jobs,
  events,
  hooks,
  status,
  panels,
  startHousingChoice,
};
