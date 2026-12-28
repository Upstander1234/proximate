// Which Zero-To-Hero story screens have a modeled 3D room (tools/blender/story_<id>.py, spec in
// src/assets/world/story_scenes.md). Pure data, no Babylon, so the story frame and node checks can both read it.
// The frame asks storyScene(placeId) and keeps the 2D picture when it gets null.
const BASE = (typeof import.meta !== "undefined" && import.meta.env?.BASE_URL) || "./";

/** Place id (src/campaign/life.js LOCATIONS) -> model file under public/models/story/. */
export const STORY_SCENES = {
  diner: "diner.glb",
  coffee: "coffee.glb",
  grocery: "grocery.glb",
  library: "library.glb",
  apartment: "apartment.glb",
  park: "park.glb",
  bar: "bar.glb",
  bikeshop: "bikeshop.glb",
  dispatch: "dispatch.glb",
  hospital: "hospital.glb",
  hospital_bay: "hospital_bay.glb",
  lecture_hall: "lecture_hall.glb",
  dorm_room: "dorm_room.glb",
  rec_center: "rec_center.glb",
  arena: "arena.glb",
  mall: "mall.glb",
  dealership: "dealership.glb",
  thrift: "thrift.glb",
  station_office: "station_office.glb",
  station_breakroom: "station_breakroom.glb",
  station_training: "station_training.glb",
  patrol_station: "patrol_station.glb",
  ems_station: "ems_station.glb",
  crosswind: "crosswind.glb",
  campus_quad_day: "campus_quad_day.glb",
  campus_quad_night: "campus_quad_night.glb",
  community_college: "community_college.glb",
  volunteer_rescue: "volunteer_rescue.glb",
  station_dusk: "station_dusk.glb",
  arrived_street: "arrived_street.glb",
  response_windshield: "response_windshield.glb",
  campus_map: "campus_map.glb",
  town_map: "town_map.glb",
};

/** { id, url, cam } for a place with a 3D room, else null. `cam` is the node the GLB names for the 2D screen's viewpoint. */
export function storyScene(placeId) {
  const f = STORY_SCENES[placeId];
  return f ? { id: placeId, url: `${BASE}models/story/${f}`, cam: "StoryCam" } : null;
}
