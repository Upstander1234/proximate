// sites.js: emergency services and medical sites across the region (owner lists,
// "City details" and "City build-out" in docs/design/3d.md). The core keeps its own
// three EMS stations, three fire stations, police headquarters and two divisions,
// two hospitals and the urgent care (cityMap.js landmarks); these are added beyond it
// on the skeleton roads (skeleton.js), after the core is complete, so nothing in the
// core moves.
//
// Each site stands in one corner of a skeleton junction (q: which corner), set back
// from both roads, with its node and offset in the same form as the core's buildings
// (offset dy positive south), and a bay on the street it faces where an ambulance stops.
// Apparatus counts are [G]; designations follow the US categories named beside them.
import { regionDistrictAt } from "./region.js";
import { bayFacingFootprint, isStation } from "../bayDoor.js";

const FIRE = "Northwood Fire & EMS", PD = "Northwood PD", EMS = "Northwood Fire & EMS";

// [x, y] of the junction, q corner, then the building.
export const SITES = [
  // EMS stations (BLS Type III and ALS Type I ambulances). The agency is Northwood City EMS,
  // run with the fire department as the core's stations are.
  [[1700, 2600], "ne", { id: "ems-4", type: "emsStation", name: "Northwood EMS Station 4", department: EMS, vehicles: { ambALS: 1, ambBLS: 2 }, footprint: { w: 34, d: 24 }, floors: 2 }],
  [[1200, 4400], "sw", { id: "ems-5", type: "emsStation", name: "Shinmachi EMS Station 5", department: EMS, vehicles: { ambALS: 1, ambBLS: 1 }, footprint: { w: 30, d: 22 }, floors: 2 }],
  [[3900, 4400], "ne", { id: "ems-6", type: "emsStation", name: "Bayview EMS Station 6", department: EMS, vehicles: { ambALS: 1, ambBLS: 2 }, footprint: { w: 34, d: 24 }, floors: 2 }],
  [[1700, 6400], "se", { id: "ems-7", type: "emsStation", name: "Ocean Park EMS Station 7", department: EMS, vehicles: { ambALS: 1, ambBLS: 1 }, footprint: { w: 30, d: 22 }, floors: 2 }],
  [[8100, 2600], "nw", { id: "ems-8", type: "emsStation", name: "Eastgate EMS Station 8", department: EMS, vehicles: { ambALS: 1, ambBLS: 1 }, footprint: { w: 30, d: 22 }, floors: 1 }],
  [[8900, 4400], "sw", { id: "ems-9", type: "emsStation", name: "Mesa Verde EMS Station 9", department: EMS, vehicles: { ambBLS: 1 }, footprint: { w: 30, d: 22 }, floors: 1 }],
  [[8100, 6400], "ne", { id: "ems-10", type: "emsStation", name: "Canyon EMS Station 10", department: EMS, vehicles: { ambALS: 1 }, footprint: { w: 30, d: 22 }, floors: 1 }],
  [[2200, 8400], "se", { id: "ems-11", type: "emsStation", name: "Palisades EMS Station 11", department: EMS, vehicles: { ambALS: 1, ambBLS: 1 }, footprint: { w: 30, d: 22 }, floors: 1 }],
  [[3900, 6400], "nw", { id: "ems-12", type: "emsStation", name: "Plaza EMS Station 12", department: EMS, vehicles: { ambALS: 1, ambBLS: 1 }, footprint: { w: 30, d: 22 }, floors: 2 }],
  [[2900, 2600], "ne", { id: "ems-hq", type: "emsStation", kind: "headquarters", name: "Northwood City EMS Headquarters", department: EMS, vehicles: { supervisor: 2 }, footprint: { w: 60, d: 40 }, floors: 3 }],
  [[6900, 1700], "se", { id: "air-base", type: "emsStation", kind: "airBase", name: "Northwood Air Medical Base", department: "Northwood Air Medical", vehicles: { helicopter: 1 }, footprint: { w: 50, d: 36 }, floors: 1 }],
  // Fire stations with differing apparatus.
  [[3900, 700], "se", { id: "fire-21", type: "fireStation", name: "Northwood Fire Station 21", department: FIRE, vehicles: { engine: 1, hazmat: 1 }, footprint: { w: 40, d: 28 }, floors: 2 }],
  [[1200, 2600], "nw", { id: "fire-24", type: "fireStation", name: "Northwood Fire Station 24", department: FIRE, vehicles: { engine: 1, truck: 1 }, footprint: { w: 40, d: 28 }, floors: 2 }],
  [[4600, 2600], "se", { id: "fire-30", type: "fireStation", name: "Northwood Fire Station 30", department: FIRE, vehicles: { engine: 1, heavyRescue: 1 }, footprint: { w: 44, d: 30 }, floors: 2 }],
  [[700, 4400], "ne", { id: "fire-33", type: "fireStation", name: "Northwood Fire Station 33", department: FIRE, vehicles: { engine: 1 }, footprint: { w: 30, d: 22 }, floors: 2 }],
  [[6900, 4400], "ne", { id: "fire-41", type: "fireStation", name: "Northwood Fire Station 41", department: FIRE, vehicles: { engine: 1, swiftwater: 1 }, footprint: { w: 38, d: 26 }, floors: 2 }],
  [[8900, 6400], "se", { id: "fire-45", type: "fireStation", name: "Northwood Fire Station 45", department: FIRE, vehicles: { engine: 1, brush: 1 }, footprint: { w: 38, d: 26 }, floors: 1 }],
  [[3900, 8400], "se", { id: "fire-51", type: "fireStation", name: "Northwood Fire Station 51", department: FIRE, vehicles: { brush: 2, waterTender: 1 }, footprint: { w: 40, d: 28 }, floors: 1 }],
  [[1200, 8400], "ne", { id: "fire-52", type: "fireStation", name: "Northwood Fire Station 52", department: FIRE, vehicles: { engine: 1, truck: 1 }, footprint: { w: 40, d: 28 }, floors: 2 }],
  [[4600, 1700], "ne", { id: "fire-60", type: "fireStation", kind: "arff", name: "Northwood Fire Station 60 (Airfield)", department: FIRE, vehicles: { arff: 2 }, footprint: { w: 44, d: 30 }, floors: 1 }],
  [[700, 6400], "nw", { id: "lifeguard-hq", type: "fireStation", kind: "lifeguard", name: "Northwood Beach Lifeguard Headquarters", department: "Northwood Lifeguards", vehicles: { rescueBoat: 1, lifeguardTruck: 2 }, footprint: { w: 30, d: 20 }, floors: 2 }],
  [[3900, 2600], "nw", { id: "fire-academy", type: "fireStation", kind: "academy", name: "Northwood Fire Training Academy", department: FIRE, vehicles: {}, footprint: { w: 70, d: 40 }, floors: 3 }],
  [[2900, 3400], "se", { id: "dispatch-center", type: "business", kind: "dispatchCenter", name: "Northwood Emergency Communications Center", footprint: { w: 44, d: 32 }, floors: 2 }],
  // Police.
  [[2200, 3400], "nw", { id: "police-midtown", type: "policeStation", name: "Midtown Precinct", department: PD, vehicles: { patrol: 4 }, footprint: { w: 44, d: 30 }, floors: 3 }],
  [[1200, 5400], "sw", { id: "police-shinmachi", type: "policeStation", kind: "koban", name: "Shinmachi Police Box", department: PD, vehicles: { patrol: 1 }, footprint: { w: 12, d: 10 }, floors: 1 }],
  [[8100, 3400], "ne", { id: "police-eastgate", type: "policeStation", name: "Eastgate Division Station", department: PD, vehicles: { patrol: 3 }, footprint: { w: 38, d: 26 }, floors: 2 }],
  [[6900, 7400], "se", { id: "police-north", type: "policeStation", name: "North Valley Division Station", department: PD, vehicles: { patrol: 2 }, footprint: { w: 38, d: 26 }, floors: 1 }],
  [[3900, 1200], "nw", { id: "police-harbor", type: "policeStation", name: "Harbor Division Station", department: PD, vehicles: { patrol: 3 }, footprint: { w: 38, d: 26 }, floors: 2 }],
  // Hospitals: the second large academic center (the core's Trauma Center is the first), the
  // children's hospital, and smaller hospitals with varied designations. [ACS trauma levels;
  // Joint Commission stroke certification; STEMI receiving center]
  [[4600, 4400], "ne", { id: "nsu-medical", type: "hospital", name: "Northwood State University Medical Center", academic: true,
    capabilities: ["trauma", "cardiac", "stroke", "burn", "obstetric"], designations: { traumaLevel: 1, stroke: "comprehensive", stemi: true, burn: true, pediatric: true },
    footprint: { w: 120, d: 80 }, floors: 9, bay: true }],
  [[4600, 5400], "ne", { id: "childrens", type: "hospital", kind: "pediatric", name: "Northwood Children's Hospital",
    capabilities: ["trauma", "pediatric"], designations: { traumaLevel: 1, pediatricOnly: true, stroke: null, stemi: false },
    footprint: { w: 90, d: 60 }, floors: 6, bay: true }],
  [[3900, 1700], "ne", { id: "harbor-hospital", type: "hospital", name: "Harbor General Hospital",
    capabilities: ["trauma", "cardiac"], designations: { traumaLevel: 2, stroke: "primary", stemi: true }, footprint: { w: 80, d: 54 }, floors: 5, bay: true }],
  [[1700, 4400], "se", { id: "shinmachi-general", type: "hospital", name: "Shinmachi General Hospital",
    capabilities: ["cardiac"], designations: { traumaLevel: 4, stroke: "primary", stemi: true }, footprint: { w: 70, d: 50 }, floors: 5, bay: true }],
  [[8900, 3400], "nw", { id: "eastgate-community", type: "hospital", name: "Eastgate Community Hospital",
    capabilities: ["trauma", "stroke"], designations: { traumaLevel: 3, stroke: "primary", stemi: false }, footprint: { w: 70, d: 50 }, floors: 4, bay: true }],
  [[8100, 7400], "sw", { id: "canyon-valley", type: "hospital", name: "Canyon Valley Hospital",
    capabilities: [], designations: { traumaLevel: null, stroke: "acute-ready", stemi: false }, footprint: { w: 60, d: 44 }, floors: 3, bay: true }],
  [[1700, 8400], "nw", { id: "palisades-medical", type: "hospital", name: "Palisades Medical Center",
    capabilities: ["cardiac", "stroke"], designations: { traumaLevel: null, stroke: "thrombectomy-capable", stemi: true }, footprint: { w: 70, d: 50 }, floors: 4, bay: true }],
  // Behavioral health, long-term care, rehabilitation, dialysis, clinics and pharmacies.
  [[6900, 6400], "ne", { id: "behavioral-health", type: "hospital", kind: "psychiatric", name: "Northwood Behavioral Health Hospital",
    capabilities: ["psychiatric"], designations: { traumaLevel: null, psychiatric: true }, footprint: { w: 70, d: 50 }, floors: 3 }],
  [[8900, 5400], "nw", { id: "sunrise-snf", type: "business", kind: "skilledNursing", name: "Sunrise Skilled Nursing", footprint: { w: 56, d: 40 }, floors: 2 }],
  [[2200, 6400], "ne", { id: "oak-grove-al", type: "business", kind: "assistedLiving", name: "Oak Grove Assisted Living", footprint: { w: 50, d: 36 }, floors: 3 }],
  [[7900 + 200, 5400], "sw", { id: "mesa-nursing", type: "business", kind: "nursingHome", name: "Mesa Verde Nursing Home", footprint: { w: 50, d: 36 }, floors: 2 }],
  [[2900, 4400], "ne", { id: "bayview-hospice", type: "business", kind: "hospice", name: "Bayview Hospice House", footprint: { w: 34, d: 24 }, floors: 1 }],
  [[6900, 3400], "ne", { id: "rehab-institute", type: "business", kind: "rehabilitation", name: "Northwood Rehabilitation Institute", footprint: { w: 60, d: 40 }, floors: 3 }],
  [[8100, 4400], "nw", { id: "eastgate-dialysis", type: "clinic", kind: "dialysis", name: "Eastgate Dialysis Center", footprint: { w: 30, d: 22 }, floors: 1 }],
  [[2200, 4400], "sw", { id: "bayview-dialysis", type: "clinic", kind: "dialysis", name: "Bayview Dialysis Center", footprint: { w: 30, d: 22 }, floors: 1 }],
  [[700, 2600], "ne", { id: "midtown-clinic", type: "clinic", name: "Midtown Community Clinic", footprint: { w: 34, d: 24 }, floors: 2 }],
  [[3900, 5400], "sw", { id: "plaza-urgent", type: "clinic", name: "Plaza Urgent Care", footprint: { w: 30, d: 22 }, floors: 1 }],
  [[7900 + 200, 1700], "ne", { id: "eastgate-pharmacy", type: "business", kind: "pharmacy", name: "Eastgate Pharmacy", footprint: { w: 24, d: 18 }, floors: 1 }],
  [[1200, 3400], "nw", { id: "midtown-pharmacy", type: "business", kind: "pharmacy", name: "Midtown Pharmacy", footprint: { w: 20, d: 16 }, floors: 1 }],
  [[700, 5400], "ne", { id: "shinmachi-pharmacy", type: "business", kind: "pharmacy", name: "Shinmachi Drugstore", footprint: { w: 16, d: 14 }, floors: 2 }],
  // Campus first aid and EMS bases: the community college's smaller patrol, and the
  // university's student EMS at its health sciences campus beside the medical center.
  [[4600, 6400], "ne", { id: "ncc-north", type: "school", kind: "communityCollege", name: "Northwood Community College, North Campus", footprint: { w: 90, d: 60 }, floors: 3 }],
  [[4600, 6400], "se", { id: "ncc-first-aid", type: "emsStation", kind: "campusPatrol", name: "Northwood Community College First Aid Patrol", department: "NCC First Aid Patrol", vehicles: { cart: 1 }, footprint: { w: 16, d: 12 }, floors: 1 }],
  [[4600, 3400], "ne", { id: "nsu-student-ems", type: "emsStation", kind: "campusPatrol", name: "Northwood State University Student EMS", department: "NSU Student EMS", vehicles: { qrv: 1, cart: 1 }, footprint: { w: 20, d: 14 }, floors: 1 }],
];

// Mass casualty staging areas: open ground a dispatcher can name. [x, y, name]
export const STAGING = [
  [3650, 6650, "Northwood Plaza stadium lot"],
  [6200, 2200, "Airport long-term lot"],
  [1500, 2850, "Midtown Station plaza"],
];

const ROAD_CLEAR = 12 + 2.5 + 6; // m: half an arterial or highway, a sidewalk and a setback [G]

/** Put the sites beside their junctions; returns the map. */
export function addSites(map) {
  const byXY = new Map(map.nodes.map((n) => [`${n.x}_${n.y}`, n]));
  for (const [[x, y], q, b] of SITES) {
    const n = byXY.get(`${x}_${y}`);
    if (!n) throw new Error(`sites: no junction at ${x},${y} for ${b.id}`);
    const sx = q.includes("e") ? 1 : -1, sy = q.includes("n") ? 1 : -1;
    const w = b.footprint.w, d = b.footprint.d;
    const pos = { x: n.x + sx * (ROAD_CLEAR + w / 2), y: n.y + sy * (ROAD_CLEAR + d / 2) };
    // A station's bay (the local -x wall, interiors.js) opens on the north-south road: turn its
    // footprint to that face. The street door is moved by doors.js to a reachable wall. Other
    // sites keep their street door (local +x) toward the road.
    const face = sx > 0 ? "w" : "e";
    const footprint = isStation(b) ? bayFacingFootprint({ w, d }, face) : { w, d, rot: sx > 0 ? Math.PI : 0 };
    const rec = { ...b, node: n.id, pos, footprint, face, region: true, neighborhood: regionDistrictAt(pos.x, pos.y)?.id,
      offset: { dx: Math.round(pos.x - n.x), dy: Math.round(n.y - pos.y) } };
    if (b.bay) {
      const bx = pos.x - sx * (w / 2 + 9);
      rec.bay = { dx: Math.round(bx - n.x), dy: Math.round(n.y - pos.y) };
    }
    map.buildings.push(rec);
  }
  map.staging = STAGING.map(([x, y, name]) => ({ x, y, name }));
  return map;
}
