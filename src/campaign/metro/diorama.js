// diorama.js: the same generated metro tiles and search helpers MetroMap.jsx uses, as plain data
// that the 3D metro diorama can build meshes from without touching React or the DOM.
import { formatAddress } from "./render.js";

export const TILE_SIZE = 512;

function mulberry32(a) {
  return function () {
    let t = (a += 0x6D2B79F5);
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function emptyTile() {
  return { buildings: [], streets: [], parcels: [], transitStops: [], emsPosts: [], trafficSegments: [] };
}

function generateTile(tx, ty) {
  const seed = tx * 1000 + ty;
  const rand = mulberry32(seed);
  const buildings = [], streets = [], parcels = [], transitStops = [], emsPosts = [], trafficSegments = [];

  const parcelCount = 3 + Math.floor(rand() * 4);
  for (let i = 0; i < parcelCount; i++) {
    const x = 0.1 + rand() * 0.8, y = 0.1 + rand() * 0.8, w = 0.1 + rand() * 0.2, h = 0.1 + rand() * 0.2;
    const type = rand() < 0.15 ? "park" : rand() < 0.18 ? "water" : "block";
    parcels.push({
      id: "parcel-" + tx + "-" + ty + "-" + i, type,
      points: [[x, y], [x + w, y], [x + w, y + h], [x, y + h]],
      name: type === "park" ? ["Central Park", "Riverside Green", "Oak Grove", "Memorial Park"][Math.floor(rand() * 4)] : undefined,
      municipality: rand() < 0.3 ? ["Northwood", "Eastside", "Westport", "Harborview", "University District"][Math.floor(rand() * 5)] : undefined,
      regionName: rand() < 0.1 ? ["Downtown", "Midtown", "Uptown", "Suburbs"][Math.floor(rand() * 4)] : undefined,
    });
  }

  const streetCount = 4 + Math.floor(rand() * 4);
  const streetNames = ["Main St", "Oak Ave", "Pine Rd", "Elm Blvd", "Cedar Ln", "Maple Dr", "Washington St", "Lincoln Ave", "Jefferson Rd", "Franklin Blvd", "Commerce St", "Industrial Way", "University Ave", "Hospital Rd", "Station Blvd"];
  for (let i = 0; i < streetCount; i++) {
    const vertical = rand() < 0.5, classRoll = rand();
    let streetClass = "local";
    if (classRoll < 0.1) streetClass = "freeway";
    else if (classRoll < 0.25) streetClass = "arterial";
    else if (classRoll < 0.45) streetClass = "collector";
    const pts = [];
    if (vertical) {
      const x = 0.05 + rand() * 0.9;
      for (let y = 0; y <= 1; y += 0.1 + rand() * 0.1) pts.push([x, Math.min(1, y)]);
    } else {
      const y = 0.05 + rand() * 0.9;
      for (let x = 0; x <= 1; x += 0.1 + rand() * 0.1) pts.push([Math.min(1, x), y]);
    }
    streets.push({ id: "street-" + tx + "-" + ty + "-" + i, name: streetNames[Math.floor(rand() * streetNames.length)], class: streetClass, pts });
  }

  const buildingCount = 5 + Math.floor(rand() * 10);
  const buildingTypes = ["residential", "commercial", "hospital", "ems", "transit", "government"];
  const buildingNames = {
    residential: ["Apartment Complex", "Condominiums", "Townhomes", "Senior Living"],
    commercial: ["Office Tower", "Shopping Center", "Business Park", "Mixed Use"],
    hospital: ["General Hospital", "Medical Center", "Community Clinic", "Specialty Hospital"],
    ems: ["EMS Station", "Fire Dept", "Ambulance Bay", "Rescue Squad"],
    transit: ["Transit Center", "Subway Station", "Bus Terminal", "Light Rail Stop"],
    government: ["City Hall", "Courthouse", "Police HQ", "Admin Building"],
  };
  for (let i = 0; i < buildingCount; i++) {
    const x = 0.05 + rand() * 0.85, y = 0.05 + rand() * 0.85, w = 0.03 + rand() * 0.08, h = 0.03 + rand() * 0.08;
    const type = buildingTypes[Math.floor(rand() * buildingTypes.length)];
    const typeNames = buildingNames[type] || ["Building"];
    const name = typeNames[Math.floor(rand() * typeNames.length)];
    const number = Math.floor(100 + rand() * 9900);
    const street = streetNames[Math.floor(rand() * streetNames.length)];
    const city = ["Northwood", "Eastside", "Westport", "Harborview"][Math.floor(rand() * 4)];
    const entrances = [];
    const entranceCount = 1 + Math.floor(rand() * 2);
    for (let e = 0; e < entranceCount; e++) entrances.push({ x: rand() * w, y: rand() * h });
    buildings.push({
      id: "bldg-" + tx + "-" + ty + "-" + i, x, y, w, h, type, name,
      address: { number: String(number), street, city, region: "Metro" },
      entrances, hours: type === "hospital" || type === "ems" ? "24/7" : "8am-6pm",
      openNow: type === "hospital" || type === "ems" || rand() < 0.7,
    });
  }

  if (rand() < 0.4) {
    const stopCount = 1 + Math.floor(rand() * 3);
    for (let i = 0; i < stopCount; i++) {
      transitStops.push({
        id: "transit-" + tx + "-" + ty + "-" + i,
        x: 0.1 + rand() * 0.8, y: 0.1 + rand() * 0.8,
        name: ["Station", "Stop", "Terminal", "Platform"][Math.floor(rand() * 4)] + " " + (i + 1),
      });
    }
  }
  if (rand() < 0.3) {
    emsPosts.push({
      id: "ems-" + tx + "-" + ty, x: 0.2 + rand() * 0.6, y: 0.2 + rand() * 0.6,
      name: ["Station 1", "Station 2", "Station 3", "HQ"][Math.floor(rand() * 4)],
    });
  }
  if (rand() < 0.3) {
    const segCount = 1 + Math.floor(rand() * 2);
    for (let i = 0; i < segCount; i++) {
      const pts = [], vertical = rand() < 0.5;
      if (vertical) {
        const x = 0.1 + rand() * 0.8;
        for (let y = 0.1; y < 0.9; y += 0.2) pts.push([x, y]);
      } else {
        const y = 0.1 + rand() * 0.8;
        for (let x = 0.1; x < 0.9; x += 0.2) pts.push([x, y]);
      }
      trafficSegments.push({ id: "traffic-" + tx + "-" + ty + "-" + i, pts, severity: 1 + Math.floor(rand() * 3) });
    }
  }
  return { buildings, streets, parcels, transitStops, emsPosts, trafficSegments };
}

export function generateMetro() {
  const tiles = {};
  for (let tx = 0; tx < 8; tx++) for (let ty = 0; ty < 8; ty++) tiles[tx + "," + ty] = generateTile(tx, ty);
  return { tile: (tx, ty) => tiles[tx + "," + ty] || emptyTile(), bounds: { minTx: 0, maxTx: 7, minTy: 0, maxTy: 7 } };
}

export function geocode(metro, text) {
  const results = [], query = String(text || "").toLowerCase();
  for (let tx = 0; tx < 8; tx++) for (let ty = 0; ty < 8; ty++) {
    const tile = metro.tile(tx, ty);
    for (const bldg of tile.buildings || []) {
      const name = (bldg.name || "").toLowerCase();
      const addr = formatAddress(bldg.address).toLowerCase();
      if (name.includes(query) || addr.includes(query)) {
        results.push({ x: (tx + bldg.x) * TILE_SIZE, y: (ty + bldg.y) * TILE_SIZE, tx, ty, building: { ...bldg, tx, ty } });
      }
    }
  }
  return results.slice(0, 10);
}

/** Every building in the generated metro, in tile order, with tile coordinates attached. */
export function metroBuildings(metro) {
  const out = [];
  for (let tx = 0; tx < 8; tx++) for (let ty = 0; ty < 8; ty++) {
    const tile = metro.tile(tx, ty);
    for (const bldg of tile.buildings || []) out.push({ ...bldg, tx, ty });
  }
  return out;
}

export const METRO_TILES = Array.from({ length: 64 }, (_, i) => ({ tx: i % 8, ty: Math.floor(i / 8) }));
