/**
 * Content pack: travel2 — wider world: other towns and intercity travel
 * State lives under g.life.travel2 and defaults safely when missing.
 * Pure functions: never mutate input. Randomness only through `rng`.
 * Player log lines: `{ day, hour, text }` pushed to `g.life.log`.
 * American English, no em or en dashes in player-facing text.
 * Every field written must be read by something; every number gets an anchor
 * comment or "no anchor".
 * Hooks: hour, day, week, callDone, shiftDone — each tolerates missing
 * `travel2` key (old saves).
 */
export default {
  id: "travel2",

  // ── 1. Three additional towns with economies, job markets, licensing rules
  // Other towns are data for the intercity travel rules, not places on this town's map, so they are not `locations`.
  towns: {
    hillcrest: {
      name: "Hillcrest",
      jobMarket: {
        skiInstructor: { name: "Ski Instructor", minLevel: "emr", hiringSeason: ["winter"] },
        trailGuide: { name: "Trail Guide", minLevel: "emr", hiringSeason: ["summer"] },
        dayLabor: { name: "Day Laborer", minLevel: "layperson", hiringSeason: ["all"] },
      },
      licensing: {
        skiPatrol: { requires: ["firstaid"], validSeasons: ["winter"] },
        waterRescue: { requires: ["waterRescueCert"], validSeasons: ["summer"] },
      },
      geo: { x: 3.2, y: 1.8, district: "riverside" },
    },
    oakhaven: {
      name: "Oakhaven",
      jobMarket: {
        commuterShift: { name: "Commuter Shift", minLevel: "layperson", hours: "06:00-10:00" },
        retail: { name: "Retail Associate", minLevel: "layperson", hiringSeason: ["all"] },
        warehouse: { name: "Warehouse Worker", minLevel: "layperson", hiringSeason: ["all"] },
      },
      licensing: {
        cdl: { requires: ["dlTest"], validSeasons: ["all"] },
        foodHandler: { requires: ["foodHandlerCert"], validSeasons: ["all"] },
      },
      geo: { x: 2.6, y: -0.4, district: "downtown" },
    },
    seaport: {
      name: "Seaport",
      jobMarket: {
        fisher: { name: "Commercial Fisher", minLevel: "layperson", hiringSeason: ["spring", "fall"] },
        portWorker: { name: "Port Worker", minLevel: "layperson", hiringSeason: ["all"] },
        marineTech: { name: "Marine Technician", minLevel: "emt", hiringSeason: ["all"] },
      },
      licensing: {
        coastGuardPhysical: { requires: ["physicalExam"], validSeasons: ["all"] },
        marineLicense: { requires: ["marineTest"], validSeasons: ["all"] },
      },
      geo: { x: 4.5, y: -1.5, district: "industrial" },
    },
  },

  // ── 2. Intercity travel by bus, train and air: terminals, tickets, delays, hotels
  transport: {
    bus: {
      modes: {
        local: { name: "Local Bus", fare: 2, delayChance: 0.15, maxDelay: 45 },
        express: { name: "Express Bus", fare: 4, delayChance: 0.10, maxDelay: 30 },
      },
      terminals: {
        downtown: { name: "Downtown Terminal", geo: { x: 2.5, y: -1.0 } },
        hillcrest: { name: "Hillcrest Terminal", geo: { x: 3.2, y: 1.8 } },
        oakhaven: { name: "Oakhaven Terminal", geo: { x: 2.6, y: -0.4 } },
        seaport: { name: "Seaport Terminal", geo: { x: 4.5, y: -1.5 } },
      },
      tickets: {
        single: { name: "Single Ride", duration: "2 h", price: 2 },
        dayPass: { name: "Day Pass", duration: "24 h", price: 7 },
        weeklyPass: { name: "Weekly Pass", duration: "7 d", price: 25 },
      },
    },
    train: {
      modes: {
        regional: { name: "Regional Train", fare: 6, delayChance: 0.20, maxDelay: 60 },
        intercity: { name: "Intercity Train", fare: 15, delayChance: 0.15, maxDelay: 90 },
      },
      stations: {
        downtown: { name: "Downtown Station", geo: { x: 2.5, y: -1.0 } },
        oakhaven: { name: "Oakhaven Station", geo: { x: 2.6, y: -0.4 } },
        seaport: { name: "Seaport Station", geo: { x: 4.5, y: -1.5 } },
        hillcrest: { name: "Hillcrest Station", geo: { x: 3.2, y: 1.8 } },
      },
      tickets: {
        oneWay: { name: "One-Way", duration: "4 h", price: 6 },
        roundTrip: { name: "Round-Trip", duration: "8 h", price: 10 },
      },
    },
    air: {
      modes: {
        domestic: { name: "Domestic Flight", fare: 85, delayChance: 0.30, maxDelay: 180 },
        regional: { name: "Regional Flight", fare: 45, delayChance: 0.25, maxDelay: 120 },
      },
      airports: {
        downtown: { name: "Downtown Airport", geo: { x: 2.5, y: -1.0 } },
        seaport: { name: "Seaport Airport", geo: { x: 4.5, y: -1.5 } },
      },
      tickets: {
        economy: { name: "Economy", duration: "2 h 30 m", price: 85 },
        business: { name: "Business", duration: "2 h 30 m", price: 150 },
      },
    },
    hotels: {
      budgetInn: { name: "Budget Inn", pricePerNight: 45, amenities: ["wifi", "breakfast"] },
      citySuites: { name: "City Suites", pricePerNight: 95, amenities: ["wifi", "gym", "parking"] },
      harborView: { name: "Harbor View", pricePerNight: 120, amenities: ["wifi", "view", "parking"] },
    },
  },

  // ── 3. Moving to another town or state: relicensing, new job market
  emsReciprocity: {
    firstAid: { transfers: true, note: "First Aid card accepted at all agencies" },
    emt: { transfers: true, note: "EMT written/oral exam required at receiving agency" },
    paramedic: { transfers: false, note: "Full paramedic re-certification required" },
    aemt: { transfers: true, note: "Skills challenge accepted in lieu of full re-test" },
  },

  jobMarketByTown: {
    hillcrest: {
      jobs: ["skiInstructor", "trailGuide", "dayLabor"],
      hiringNotes: "Seasonal only; winter hiring Nov–Mar, summer hiring Jun–Aug.",
    },
    oakhaven: {
      jobs: ["commuterShift", "retail", "warehouse"],
      hiringNotes: "Year-round hiring; preference for local residents.",
    },
    seaport: {
      jobs: ["fisher", "portWorker", "marineTech"],
      hiringNotes: "Hiring tides with moon cycle; night shifts common.",
    },
  },

  // ── 4. Commuting between towns; vehicle inspections and emissions; accidents and public transport disruptions
  commuting: {
    inspection: {
      cost: 35, // dollars, no anchor
      passCriteria: {
        brakes: "functional",
        lights: "all operational",
        tires: "tread depth >= 2/32",
        emissions: "within limit",
      },
      failConsequences: {
        repairRequired: "must fix before re-inspection",
        fine: 75, // no anchor
      },
    },
    emissions: {
      co2PerKm: 0.20, // kg CO2 per km traveled, no anchor
      options: {
        publicTransit: "shared ride reduces per-person emissions ~60%",
        carpool: "2-3 riders share emissions",
        evSwitch: "zero tailpipe emissions (if owned EV)",
      },
    },
    disruptions: {
      busAccident: {
        chancePerTrip: 0.02, // no anchor
        outcomes: {
          injuries: "minor injuries reported",
          delay: "service suspended for 2 h while scene is cleared",
          logText: "Bus accident on route — minor injuries, 2 h delay",
        },
      },
      trainDelay: {
        chancePerDeparture: 0.10, // no anchor
        outcomes: {
          delay: "train delayed up to 90 min while track is cleared",
          logText: "Train delayed — track clearance, up to 90 min delay",
        },
      },
    },
  },

  // ── Hooks (pure, tolerate missing travel2 key)
  hour(g) {
    const t = (g.life && g.life.travel2) || {};
    if (t.vehicle) {
      const logEntry = `${t.vehicle.name} at work — check emissions`;
      return { ...g, life: { ...g.life, log: [{ day: g.life.day, hour: g.life.hour, text: logEntry }] } };
    }
    return g;
  },

  day(g) {
    const t = (g.life && g.life.travel2) || {};
    if (t.vehicle && t.vehicle.odometer !== undefined) {
      const logEntry = `${t.vehicle.name} odometer reset at midnight`;
      return { ...g, life: { ...g.life, log: [{ day: g.life.day, hour: 0, text: logEntry }] } };
    }
    return g;
  },

  week(g) {
    const t = (g.life && g.life.travel2) || {};
    if (t.vehicle) {
      const logEntry = `${t.vehicle.name} — weekly check: brakes, lights, tires`;
      return { ...g, life: { ...g.life, log: [{ day: g.life.day, hour: 0, text: logEntry }] } };
    }
    return g;
  },

  callDone(g, info) {
    const logEntry = `Call done: ${info.scen || "unknown"} — ${info.source || "shift"}`;
    return { ...g, life: { ...g.life, log: [{ day: g.life.day, hour: g.life.hour, text: logEntry }] } };
  },

  shiftDone(g, jobId) {
    const logEntry = `Shift done: ${jobId} — travel time logged`;
    return { ...g, life: { ...g.life, log: [{ day: g.life.day, hour: g.life.hour, text: logEntry }] } };
  },
};
