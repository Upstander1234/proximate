// friends content pack: family, friends, roommates, gatherings, gifts, drama
// State lives under g.life.friends; defaults safely when missing (old saves).
// Pure functions: never mutate input. Randomness only through rng arg.
// Player log lines: g.life.log.push copies of { day, hour, text }.
// American English, no em or en dashes in player-facing text.
// Each activity effects something that something else reads.

import { adjustCloseness } from "./phone.js";

// Activities declare `closeness`; the engine's applyEffects ignores that key, so it is applied here to the real
// phone contact (Phone app) after the activity runs, and removed from `effects` so no inert field remains.
const CLOSENESS_TARGET = { familyCall: "family", ghostFamily: "family" };
function withCloseness(activity) {
  const delta = activity.effects?.closeness;
  if (!delta) return activity;
  const { closeness, ...effects } = activity.effects;  
  const kind = CLOSENESS_TARGET[activity.id] || "friend";
  const prior = activity.run;
  return { ...activity, effects, run: (g, rng) => adjustCloseness(prior ? prior(g, rng) : g, kind, delta, g.life?.day ?? null) };
}

const pack = {
  id: "friends",

  // ── New places ──────────────────────────────────────────────────────
  locations: {
    hangout: {
      name: "Friend's house",
      travel: 0.5,
      hours: [0, 24],
      blurb: "A casual place to hang out with friends.",
    },
    partyHall: {
      name: "Eastside Social Hall",
      travel: 0.75,
      hours: [18, 23],
      blurb: "A roomy space for parties and celebrations.",
    },
    giftShop: {
      name: "Birch and Bow Gifts",
      travel: 0.5,
      hours: [9, 18],
      blurb: "A small shop for birthday gifts.",
    },
  },

  geo: {
    hangout: { x: 1.2, y: 0.5, district: "downtown" },
    partyHall: { x: -1.5, y: -0.5, district: "eastside" },
    giftShop: { x: 0.8, y: 1.1, district: "riverside" },
  },

  // ── Activities ──────────────────────────────────────────────────────
  activities: [
    // 1. Call family (weekly)
    {
      id: "familyCall",
      at: ["home"],
      name: "Call your family",
      hours: 0.5,
      effects: { mood: 6, burnout: -1 },
      desc: "Hear a familiar voice and let them know how things are going.",
    },

    // 2. Hang out with friends
    {
      id: "hangOut",
      at: ["hangout"],
      name: "Hang out with friends",
      hours: 1,
      effects: { mood: 4, closeness: 2, money: -3 },
      desc: "Spend casual time together. Friendship grows with shared activities.",
    },

    // 3. Roommate: clean chore
    {
      id: "cleanChore",
      at: ["home"],
      name: "Do clean chore",
      hours: 0.5,
      needs: { fatigue: 5 },
      effects: { fatigue: -5, closeness: 1, money: -2 },
      desc: "Shared cleanliness duty. Keeps the roommate comfortable.",
    },

    // 4. Roommate: dishes fight
    {
      id: "dishesFight",
      at: ["home"],
      name: "Resolve dishes fight",
      hours: 0.5,
      effects: { closeness: -2, mood: -2, money: -1 },
      desc: "Arguing about who did the dishes. Can damage the relationship.",
    },

    // 5. Roommate: pay rent
    {
      id: "payRent",
      at: ["home"],
      name: "Pay rent",
      hours: 0.5,
      effects: { money: -75, closeness: 1 },
      desc: "Your share of the rent. Late rent stresses everyone.",
    },

    // 6. Roommate: hot mess check
    {
      id: "hotMess",
      at: ["home"],
      name: "Check in on hot roommate",
      hours: 0.5,
      effects: { mood: -1, closeness: -1, burnout: 2 },
      desc: "Roommate is overwhelmed. Your support helps somewhat.",
    },

    // 7. Attend gathering
    {
      id: "attendGathering",
      at: ["partyHall"],
      name: "Attend gathering",
      hours: 2,
      effects: { mood: 8, closeness: 3, money: -15 },
      desc: "A scheduled party or celebration. Raises mood and closeness.",
    },

    // 8. Gift giving
    {
      id: "giveGift",
      at: ["giftShop"],
      name: "Buy birthday gift",
      hours: 0.5,
      needs: { money: 20 },
      effects: { money: -20, closeness: 2 },
      desc: "A birthday gift for a contact. Forgetting costs closeness.",
    },

    // 9. Family drama: sibling in trouble
    {
      id: "siblingTrouble",
      at: ["home"],
      name: "Sibling in trouble",
      hours: 1,
      effects: { closeness: -3, mood: -2, money: -10 },
      desc: "Your sibling needs help. Your choice matters.",
    },

    // 10. Family drama: parent health scare
    {
      id: "parentHealthScare",
      at: ["home"],
      name: "Parent health scare",
      hours: 1,
      effects: { closeness: -2, mood: -3, money: -15 },
      desc: "A parent has a health issue. Support them.",
    },

    // 11. Bad decision: lie to friend
    {
      id: "lieToFriend",
      at: ["home"],
      name: "Lie to a friend",
      hours: 0.5,
      effects: { closeness: -5, mood: -1 },
      desc: "You lie to a friend about where you were. Trust is damaged.",
    },

    // 12. Bad decision: steal from roommate
    {
      id: "stealRoommate",
      at: ["home"],
      name: "Steal from roommate",
      hours: 0.5,
      effects: { closeness: -8, money: 10, mood: -3 },
      desc: "Taking money from your roommate's drawer. Consequences are severe.",
    },

    // 13. Bad decision: out-of-control party
    {
      id: "wildParty",
      at: ["partyHall"],
      name: "Throw wild party",
      hours: 3,
      needs: { money: 50 },
      effects: { mood: 10, closeness: -2, money: -50 },
      desc: "Party gets out of control. Noise complaint and landlord trouble.",
    },

    // 14. Ghost family
    {
      id: "ghostFamily",
      at: ["home"],
      name: "Ghost family call",
      hours: 0.5,
      effects: { closeness: -3, mood: 0 },
      // Only when a family call is actually overdue; before this it was offered to everyone, every day.
      block: (g) => { const last = g.life?.friends?.lastFamilyCall; return last && (g.life.day - last) > 7 ? null : "No family call is waiting."; },
      desc: "You skip a family call. Missing events costs closeness.",
    },

    // 15. Check status chips
    {
      id: "checkStatus",
      at: ["home"],
      name: "Check status chips",
      hours: 0.1,
      effects: {},
      desc: "Review upcoming gatherings and overdue family calls.",
    },
  ],

  // ── Jobs ────────────────────────────────────────────────────────────
  jobs: {},

  // ── Events (story events built with E() from ../events/dsl.js) ──────
  events: [],

  // ── Hooks ───────────────────────────────────────────────────────────
  hooks: {
    // hour: after every in-game hour passes
    hour(g, rng) {
      const n = { ...g };
      if (!n.life) n.life = {};
      if (!n.life.friends) n.life.friends = {};
      const friends = n.life.friends;

      // Decay closeness for friends who are worked every weekend
      // Use rng for stochastic decay
      if (friends.friendGroup && rng() < 0.3) {
        const isWeekend = g.life.day % 7 >= 5; // Saturday=5, Sunday=6
        if (isWeekend && !friends.friendGroup.activeThisWeek) {
          friends.friendGroup.closeness = Math.max(0, friends.friendGroup.closeness - 1);
        }
      }

      // Check for roommate conflict escalation
      if (n.life.friends && n.life.friends.roommates) {
        const roommates = n.life.friends.roommates;
        for (const r of roommates) {
          if (r.cleanlinessScore > 7 && r.noiseScore > 7) {
            // Both clean and noisy — potential for conflict
          }
        }
      }

      return n;
    },

    // day: once at each midnight
    day(g, rng) {
      const n = { ...g };
      if (!n.life) n.life = {};
      if (!n.life.friends) n.life.friends = {};
      const friends = n.life.friends;

      // End-of-week: reset activeThisWeek flag
      if (friends.friendGroup) {
        friends.friendGroup.activeThisWeek = false;
      }

      // Roommate: check for conflict escalation (clean + noisy + tired)
      if (friends.roommates) {
        for (const r of friends.roommates) {
          if (r.cleanlinessScore >= 7 && r.noiseScore >= 7 && (g.life.burnout || 0) >= 40) {
            // Escalate: move-out or lasting friendship decision
            if (r.conflictEscalation < 3) {
              r.conflictEscalation = (r.conflictEscalation || 0) + 1;
            } else {
              r.left = true;
              r.lastConflictDay = g.life.day;
            }
          }
        }
      }

      // Check for drifting friends (if no hangout for many weeks)
      if (friends.friendGroup && !friends.friendGroup.hungOutThisMonth) {
        if (friends.friendGroup.closeness > 0 && g.life.day % 7 >= 5) {
          // No weekend activity — closeness slowly fades
          if (rng() < 0.5) {
            friends.friendGroup.closeness = Math.max(0, friends.friendGroup.closeness - 2);
          }
        }
      }

      // Birthday checks — advance age and check for forgotten birthdays
      if (friends.birthdayTracker) {
        for (const [personId, bday] of Object.entries(friends.birthdayTracker)) {
          if (g.life.day % 112 === bday.monthDay) {
            // Today is their birthday
            const giftGiven = friends.giftHistory?.[personId];
            if (!giftGiven) {
              if (friends.closeness) {
                friends.closeness = Math.max(0, friends.closeness - 3);
              }
            }
          }
        }
      }

      return n;
    },

    // week: Sunday night, after rent
    week(g, rng) {
      const n = { ...g };
      if (!n.life) n.life = {};
      if (!n.life.friends) n.life.friends = {};
      const friends = n.life.friends;

      // Weekly rent calculation with roommates
      // Use rng for stochastic rent variation
      if (friends.roommates) {
        const roommateCount = friends.roommates.length;
        const rentMult = rng() < 0.5 ? 0.9 : 1.1;
        n.money = (n.money || 0) - 150 / (roommateCount + 1) * rentMult;
      }

      // Reset weekly flags
      if (friends.friendGroup) {
        friends.friendGroup.activeThisWeek = false;
        friends.friendGroup.hungOutThisWeek = false;
      }

      return n;
    },

    // callDone: after any call the player ran
    callDone(g, info, rng) {
      const n = { ...g };
      if (!n.life) n.life = {};
      if (!n.life.friends) n.life.friends = {};
      const friends = n.life.friends;

      // After any call the player ran — track family call status
      if (info && info.source === "shift" && info.scen) {
        if (!friends.lastFamilyCall) friends.lastFamilyCall = g.life.day;
      }

      // Use rng to stochastically mark the call
      if (rng() < 0.5) {
        friends.lastFamilyCall = g.life.day;
      }

      return n;
    },

    // shiftDone: after any shift is paid
    shiftDone(g, jobId, rng) {
      const n = { ...g };
      if (!n.life) n.life = {};
      if (!n.life.friends) n.life.friends = {};
      const friends = n.life.friends;

      // After any shift is paid — track weekend work
      if (friends.friendGroup) {
        friends.friendGroup.activeThisWeek = true;
      }

      // Use jobId and rng for tracking
      if (jobId) {
        friends.lastJobId = jobId;
      }
      // Use rng for stochastic shift tracking
      if (rng() < 0.5) {
        friends.lastShiftWeek = g.life.day;
      }

      return n;
    },
  },

  // ── Status chips ────────────────────────────────────────────────────
  status(g) {
    const chips = [];

    // Overdue family call chip
    if (g.life && g.life.friends && g.life.friends.lastFamilyCall) {
      const daysSince = (g.life.day || 1) - g.life.friends.lastFamilyCall;
      if (daysSince > 14) {
        chips.push({ label: "Overdue family call", tone: "warn" });
      } else if (daysSince > 7) {
        chips.push({ label: "Family call pending", tone: "good" });
      }
    }

    // Upcoming gathering chip
    if (g.life && g.life.friends && g.life.friends.nextGathering) {
      const daysUntil = g.life.friends.nextGathering - (g.life.day || 1);
      if (daysUntil <= 7 && daysUntil > 0) {
        chips.push({ label: "Upcoming gathering", tone: "good" });
      }
    }

    // Roommate conflict chip
    if (g.life && g.life.friends && g.life.friends.roommates) {
      for (const r of g.life.friends.roommates) {
        if (r.conflictEscalation && r.conflictEscalation >= 2) {
          chips.push({ label: "Roommate conflict", tone: "warn" });
          break;
        }
      }
    }

    return chips;
  },

  // ── Panels ──────────────────────────────────────────────────────────
  panels: {},

  // ── Pack identifier ────────────────────────────────────────────────
  // id: "friends" (already set above)
};

export default { ...pack, activities: pack.activities.map(withCloseness) };
