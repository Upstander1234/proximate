// types.js: the fictional Northwood dispatch tables: incident types, priorities, unit kinds and
// the words for each status. Plain data, meant to be tuned by hand. [G] throughout.

/** 1 is worked first. */
export const PRIORITIES = {
  1: { label: "Priority 1", note: "Immediate threat to life" },
  2: { label: "Priority 2", note: "Emergent" },
  3: { label: "Priority 3", note: "Urgent" },
  4: { label: "Priority 4", note: "Non-urgent" },
};

/** needs: how many of each resource the type usually gets. The dispatcher may send anything. */
export const INCIDENT_TYPES = {
  cardiacArrest: { label: "Cardiac arrest", priority: 1, needs: { als: 1, engine: 1 } },
  breathing: { label: "Breathing problem", priority: 1, needs: { als: 1 } },
  unconscious: { label: "Unconscious person", priority: 1, needs: { als: 1, engine: 1 } },
  overdose: { label: "Overdose or poisoning", priority: 1, needs: { als: 1, police: 1 } },
  choking: { label: "Choking", priority: 1, needs: { als: 1, engine: 1 } },
  allergic: { label: "Allergic reaction", priority: 1, needs: { als: 1 } },
  chestPain: { label: "Chest pain", priority: 2, needs: { als: 1 } },
  stroke: { label: "Stroke signs", priority: 2, needs: { als: 1 } },
  seizure: { label: "Seizure", priority: 2, needs: { als: 1 } },
  trauma: { label: "Traumatic injury", priority: 2, needs: { als: 1 } },
  assault: { label: "Assault", priority: 2, needs: { bls: 1, police: 2 } },
  mvc: { label: "Vehicle collision", priority: 2, needs: { als: 1, engine: 1, police: 1 } },
  fire: { label: "Structure fire", priority: 1, needs: { engine: 2, rescue: 1, als: 1, police: 1 } },
  behavioral: { label: "Behavioral emergency", priority: 3, needs: { bls: 1, police: 1 } },
  fall: { label: "Fall", priority: 3, needs: { bls: 1 } },
  sick: { label: "Sick person", priority: 3, needs: { bls: 1 } },
  other: { label: "Unknown problem", priority: 2, needs: { als: 1 } },
  // Police-only calls (../police/): no medical unit by default. The caller's fields and what the
  // officers find are in police/patrolTypes.js; searches, crowds, stops and pursuits in their files.
  welfareCheck: { label: "Welfare check", priority: 3, needs: { police: 1 } },
  suspicious: { label: "Suspicious activity", priority: 3, needs: { police: 1 } },
  noise: { label: "Noise complaint", priority: 4, needs: { police: 1 } },
  domestic: { label: "Domestic disturbance", priority: 2, needs: { police: 2 } },
  missingPerson: { label: "Missing person", priority: 2, needs: { police: 2 } },
  alarm: { label: "Alarm activation", priority: 3, needs: { police: 1 } },
  theft: { label: "Theft report", priority: 4, needs: { police: 1 } },
  publicAssist: { label: "Public assistance", priority: 4, needs: { police: 1 } },
  crowd: { label: "Crowd disturbance", priority: 2, needs: { police: 2 } },
  trafficStop: { label: "Traffic stop", priority: 4, needs: { police: 1 } },
  pedestrianStop: { label: "Pedestrian stop", priority: 4, needs: { police: 1 } },
  pursuit: { label: "Vehicle pursuit", priority: 2, needs: { police: 1 } },
};

/** The unit kinds the roster puts on the books, by the key a map station lists in `vehicles`. */
export const UNIT_KINDS = {
  ambALS: { name: "Medic", agency: "ems", level: "ALS", equipment: ["Cardiac monitor", "Advanced airway", "IV and medications", "Stretcher"] },
  ambBLS: { name: "BLS", agency: "ems", level: "BLS", equipment: ["AED", "Bag mask", "Oxygen", "Stretcher"] },
  engine: { name: "Engine", agency: "fire", level: "BLS", equipment: ["Water and hose", "AED", "Trauma bag"] },
  truck: { name: "Truck", agency: "fire", level: "BLS", equipment: ["Aerial ladder", "Forcible entry", "AED"] },
  rescue: { name: "Rescue", agency: "fire", level: "BLS", equipment: ["Extrication tools", "Rope rescue", "Trauma bag"] },
  patrol: { name: "Patrol", agency: "police", level: null, equipment: ["Naloxone", "Trauma kit"] },
  supervisor: { name: "Supervisor", agency: "ems", level: "ALS", equipment: ["Cardiac monitor", "Command kit"] },
  heavyRescue: { name: "Heavy Rescue", agency: "fire", level: "BLS", equipment: ["Heavy extrication tools", "Cribbing and struts", "Trauma bag"] },
  hazmat: { name: "Hazmat", agency: "fire", level: "BLS", equipment: ["Chemical suits", "Gas detectors", "Decontamination kit"] },
  swiftwater: { name: "Swiftwater", agency: "fire", level: "BLS", equipment: ["Throw ropes", "Flotation gear", "Trauma bag"] },
  brush: { name: "Brush", agency: "fire", level: "BLS", equipment: ["Water and hose", "Hand tools", "Trauma bag"] },
  waterTender: { name: "Tender", agency: "fire", level: "BLS", equipment: ["Water tank and pump", "Trauma bag"] },
  arff: { name: "Crash", agency: "fire", level: "BLS", equipment: ["Foam turret", "Forcible entry", "Trauma bag"] },
  lifeguardTruck: { name: "Lifeguard", agency: "fire", level: "BLS", equipment: ["Rescue boards", "AED", "Oxygen"] },
  qrv: { name: "QRV", agency: "ems", level: "BLS", equipment: ["AED", "Bag mask", "Oxygen"] },
  helicopter: { name: "Air Medical", agency: "ems", level: "ALS", equipment: ["Stretcher", "Cardiac monitor", "Ventilator", "Flight medical kit"] },
};

/** What fills each need in INCIDENT_TYPES, best match first. */
export const FILLS = { als: ["ambALS"], bls: ["ambBLS", "ambALS"], engine: ["engine", "truck"], rescue: ["rescue", "heavyRescue"], police: ["patrol"], supervisor: ["supervisor"] };
export const NEED_LABELS = { als: "ALS ambulance", bls: "Ambulance", engine: "Fire engine", rescue: "Rescue", police: "Police", supervisor: "Supervisor" };

export const UNIT_STATUS_LABELS = {
  available: "Available", requested: "Requested", assigned: "Assigned", dispatched: "Dispatched",
  enroute: "Responding", onscene: "On scene", patientContact: "Patient contact",
  transporting: "Transporting", atHospital: "At hospital", clear: "Returning", unavailable: "Out of service",
};

export const INCIDENT_STATUS_LABELS = {
  pending: "Waiting for a unit", assigned: "Assigned", dispatched: "Dispatched", responding: "Responding",
  onscene: "On scene", patientContact: "Patient contact", transporting: "Transporting",
  atHospital: "At hospital", cleared: "Cleared", closed: "Closed",
};
