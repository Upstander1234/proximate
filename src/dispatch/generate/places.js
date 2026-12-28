// places.js: the city as somewhere calls come from: what each building is for, which district it
// is in and how many people it stands for. Read off the game map; no Babylon.
import { regionDistrictAt, REGION_DISTRICTS } from "../../sim3d/world/maps/region.js";

export const PLACE_TAGS = ["home", "dorm", "careHome", "hospital", "clinic", "restaurant", "bar", "work",
  "industrial", "store", "pharmacy", "gym", "school", "campus", "park", "shelter", "encampment",
  "beach", "farm", "street"];

const CARE = new Set(["skilledNursing", "assistedLiving", "nursingHome", "hospice", "rehabilitation"]);
const BEACH_ENDS = 12; // [G] streets that end at the sand
const INDUSTRIAL = /warehouse|freight|scrap|mechanic|auto body|tire|yard shed|day labor/;

/** The place tag of a building, or null for one that no call is placed in. */
export function tagOf(b) {
  const use = b.use ?? "", kind = b.kind ?? "";
  if (CARE.has(kind)) return "careHome";
  if (b.type === "hospital") return kind === "psychiatric" || b.academic ? null : "hospital";
  if (b.type === "clinic") return "clinic";
  if (kind === "pharmacy" || use === "pharmacy") return "pharmacy";
  if (kind === "dormitory") return "dorm";
  if (b.type === "house" || b.type === "apartment" || b.type === "condo") return "home";
  if (b.type === "school") return ["university", "communityCollege", "tradeSchool", "academic hall"].includes(kind) ? "campus" : "school";
  if (b.type === "shelter") return "shelter";
  if (b.type === "park") return kind === "encampment" ? "encampment" : "park";
  if (b.type === "skyscraper") return "work";
  if (b.type !== "business") return null;
  if (use === "gym") return "gym";
  if (/restaurant|cafe|noodle|diner|bakery/.test(use)) return "restaurant";
  if (/^bar$|nightclub|karaoke/.test(use)) return "bar";
  if (INDUSTRIAL.test(use) || (!use && INDUSTRIAL.test(kind))) return "industrial";
  if (/office|bank/.test(use) || kind === "tower" || kind === "office block") return "work";
  if (kind === "campus annex") return "campus";
  if (kind === "dispatchCenter") return null;
  return "store";
}

// [G] How many people a building stands for next to a single house, from its storeys.
const sizeOf = (b, tag) => {
  const floors = Math.max(1, b.floors ?? 1);
  if (tag === "home") return b.type === "house" ? 1 : floors * 2.5;
  if (tag === "dorm" || tag === "careHome") return floors * 4;
  return floors;
};

/** A road node's name: the streets that meet there, or the one it is on. */
function nodeNames(map) {
  const names = new Map();
  for (const e of map.edges) {
    if (!e.name) continue;
    const set = names.get(e.from) ?? names.set(e.from, new Set()).get(e.from);
    set.add(e.name);
  }
  return (id) => [...(names.get(id) ?? [])].slice(0, 2).join(" and ") || "an unnamed road";
}

const districtId = (x, y) => regionDistrictAt(x, y)?.id ?? "oldCore";

const cache = new WeakMap();

/**
 * { districts: [{ id, name, residents, daytime, mix }], at(districtId, tag) -> spots, node(id) }.
 * A spot is { tag, at (building id or null), node, size, address, onRoad }.
 */
export function census(map) {
  const known = cache.get(map);
  if (known) return known;
  const nodeById = new Map(map.nodes.map((n) => [n.id, n]));
  const streets = nodeNames(map);
  const index = new Map(); // "district/tag" -> spots
  const add = (district, spot) => {
    const key = `${district}/${spot.tag}`;
    (index.get(key) ?? index.set(key, []).get(key)).push(spot);
  };
  for (const b of map.buildings) {
    const tag = tagOf(b);
    const pos = b.pos ?? nodeById.get(b.node);
    if (!tag || !pos) continue;
    add(districtId(pos.x, pos.y), { tag, at: b.id, node: b.node, size: sizeOf(b, tag), address: b.name ?? streets(b.node), onRoad: false });
  }
  // The road itself, and open ground that has no building: beaches and farmland.
  const busy = new Map();
  for (const e of map.edges) {
    const w = e.type === "highway" || e.type === "freeway" ? 4 : e.type === "arterial" ? 3 : 1; // [G] crashes follow traffic
    busy.set(e.from, Math.max(busy.get(e.from) ?? 0, w));
  }
  // The Pacific is the west edge: the beach is reached from the westernmost streets north of the core.
  const shore = new Set(map.nodes.filter((n) => n.y > 1900 && busy.has(n.id)).sort((a, b) => a.x - b.x).slice(0, BEACH_ENDS).map((n) => n.id));
  for (const n of map.nodes) {
    const district = districtId(n.x, n.y), size = busy.get(n.id);
    if (!size) continue;
    const spot = { at: null, node: n.id, size, address: streets(n.id), onRoad: true };
    add(district, { ...spot, tag: "street" });
    if (shore.has(n.id)) add(district, { ...spot, tag: "beach", size: 1, onRoad: false });
    if (district === "northFarms") add(district, { ...spot, tag: "farm", size: 1, onRoad: false });
    if (REGION_DISTRICTS.find((d) => d.id === district)?.use === "parks") add(district, { ...spot, tag: "park", size: 1, onRoad: false });
  }
  const districts = (map.region?.districts ?? REGION_DISTRICTS).map((d) => {
    const [x0, y0, x1, y1] = d.rect;
    return { id: d.id, name: d.name, residents: d.people.density * (x1 - x0) * (y1 - y0) / 1e6, daytime: d.people.daytime, mix: d.mix };
  });
  const out = {
    // Only districts with somewhere to send a unit to.
    districts: districts.filter((d) => PLACE_TAGS.some((t) => index.has(`${d.id}/${t}`))),
    at: (district, tag) => index.get(`${district}/${tag}`) ?? [],
    node: (id) => nodeById.get(id),
  };
  cache.set(map, out);
  return out;
}
