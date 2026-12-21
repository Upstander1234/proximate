// Dev-only map preview (sim3d-map.html, not a production entry). Draws a map
// with the game's own CityMap renderer, debug overlay on, so a map is reviewed
// and approved before any 3D road or building is generated from it.
//   ?map=slice (default) | city3d | district | city | suburban | rural
//   ?route=<from>,<to>  draws the shortest path between two node ids
//   ?seed=<n>           district generator seed (default 1)
import { createRoot } from "react-dom/client";
import CityMap from "../../components/CityMap.jsx";
import { shortestPath } from "../../mapGraph.js";
import { MAPS } from "../../data/maps.js";
import { SLICE_MAP } from "../world/maps/sliceMap.js";

const q = new URLSearchParams(location.search);
const which = q.get("map") || "slice";
const seed = Number(q.get("seed") || 1);

async function loadMap() {
  if (which === "slice") return SLICE_MAP;
  if (which === "city3d") {
    const { buildCityMap } = await import(/* @vite-ignore */ "../world/maps/cityMap.js");
    return buildCityMap({ seed });
  }
  if (MAPS[which]) return MAPS[which];
  if (which === "district") {
    // Variable specifiers so the page still loads before these modules exist.
    const dir = "../world/maps/";
    const { buildStreets } = await import(/* @vite-ignore */ `${dir}districtStreets.js`);
    const { fillLots } = await import(/* @vite-ignore */ `${dir}fillLots.js`);
    const streets = buildStreets(seed);
    return fillLots(streets, { seed, stationPos: streets.stations?.[0]?.pos ?? null });
  }
  throw new Error(`unknown map ${which}`);
}

const map = await loadMap();
let routePath = null;
if (q.get("route")) {
  const [a, b] = q.get("route").split(",");
  routePath = shortestPath(map, { type: "node", nodeId: a }, { type: "node", nodeId: b })?.path || null;
}
const hospital = map.buildings.find((b) => b.type === "hospital");
const call = which === "district" || which === "city3d" ? map.buildings.find((b) => b.type === "house" && b.zone)
  : which === "slice" ? { node: "e2" } : null;
const zones = {};
for (const b of map.buildings) zones[b.zone || "landmark"] = (zones[b.zone || "landmark"] || 0) + 1;
createRoot(document.getElementById("root")).render(
  <div>
    <div style={{ marginBottom: 8 }}>
      {map.name}: {map.nodes.length} nodes, {map.edges.length / 2} roads, {map.buildings.length} buildings
      ({Object.entries(zones).map(([z, n]) => `${z} ${n}`).join(", ")}). Green = station, red = call, blue = hospital, dashed = route.
    </div>
    <CityMap map={map} debug incident={call && { type: "node", nodeId: call.node }}
      destination={hospital && { type: "node", nodeId: hospital.node }} routePath={routePath} />
  </div>,
);
