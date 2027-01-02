// roomDressing.js: the extra fit-out for the story rooms that still read as bare shells.
// Plain data only (no Babylon), so the story stage and verifyRoomDressing.mjs read the same plan.
//
// Coordinates are local to the room's StoryCam, in meters:
//   x = screen right (m) from the camera
//   z = depth into the room (m) from the camera
//   y = height above the room floor (m), measured to the bottom of the prop
// The room's GLB already supplies the shell and its first-pass furniture. These props add the
// things a real place of that kind has: a floor covering, wall fixtures, signage, clutter, a
// little more furniture, and a warm practical light. Each prop is a plain flat-color box or
// cylinder in the same visual language as the story-scene GLBs (tools/blender/story_common.py).
//
// `solid: false` marks flat floor coverings and fixtures above walking height so a check can
// keep walking paths and doorways clear. `category` is one of furniture, fixture, signage,
// covering, clutter.

const P = (id, category, shape, size, at, color, extra = {}) => ({
  id, category, shape, size, at, color, solid: true, ...extra,
});

// Walk paths are in the same x/z plane. `width` is the clear width kept open around the line.
const S = (id, from, to, width = 0.9) => ({ id, from, to, width });
const DOOR = (id, x0, x1, z0, z1) => ({ id, x0, x1, z0, z1 });

const INDOOR_LIGHT = (at, color = "#FFD3A0", intensity = 0.85, range = 8) => ({ at, color, intensity, range });

export const ROOM_DRESSING = {
  campus_quad_day: {
    room: "campus quad, daytime",
    light: INDOOR_LIGHT([-4, 3.4, 18], "#FFE0B0", 0.35, 26),
    props: [
      P("quad_path_mat", "covering", "box", [1.3, 0.012, 2.4], [-3.2, 0.006, 11.5], "#B9B1A0", { solid: false }),
      P("event_table", "furniture", "box", [1.8, 0.74, 0.8], [6.6, 0, 13.5], "#D8D5CB"),
      P("info_bench", "furniture", "box", [1.9, 0.45, 0.55], [-6.8, 0, 14], "#8A6A43"),
      P("quad_noticeboard", "signage", "box", [1.6, 0.9, 0.06], [5.4, 1.45, 16.5], "#E9E4D2"),
      P("quad_sign_post", "signage", "box", [0.07, 2.0, 0.07], [3.9, 0, 10.5], "#6B6F73"),
      P("quad_safety_poster", "signage", "box", [0.55, 0.75, 0.04], [3.88, 1.25, 10.55], "#C94A3A"),
      P("quad_lamp_post", "fixture", "cyl", [0.12, 3.2, 0.12], [-7.2, 0, 11], "#4B5054"),
      P("quad_lamp_head", "fixture", "box", [0.38, 0.24, 0.38], [-7.2, 3.2, 11], "#FFE6B8"),
      P("quad_bin", "clutter", "cyl", [0.45, 0.82, 0.45], [7.2, 0, 12.1], "#40586A"),
      P("flyer_stack", "clutter", "box", [0.34, 0.12, 0.46], [6.1, 0.74, 13.4], "#F2DF7A"),
      P("water_cooler", "clutter", "box", [0.42, 1.15, 0.42], [8.3, 0, 14.6], "#D9E8EF"),
      P("event_barrier", "clutter", "box", [1.8, 0.95, 0.18], [-8.7, 0, 16], "#C7C9CC"),
    ],
    paths: [S("main walk", [0, 2], [0, 20], 2.4), S("cross walk", [-10, 8], [10, 8], 2.2)],
    doors: [DOOR("hall doorway", -2.2, 2.2, 8, 12)],
  },
  campus_quad_night: {
    room: "campus quad, nighttime",
    light: INDOOR_LIGHT([3.9, 2.5, 10.5], "#FFD28C", 0.9, 20),
    props: [
      P("quad_path_mat_n", "covering", "box", [1.3, 0.012, 2.4], [-3.2, 0.006, 11.5], "#7D7D78", { solid: false }),
      P("night_bench", "furniture", "box", [1.9, 0.45, 0.55], [-6.8, 0, 14], "#6B5336"),
      P("night_event_table", "furniture", "box", [1.8, 0.74, 0.8], [6.6, 0, 13.5], "#BEBAB0"),
      P("night_noticeboard", "signage", "box", [1.6, 0.9, 0.06], [5.4, 1.45, 16.5], "#DDD6C2"),
      P("night_sign_post", "signage", "box", [0.07, 2.0, 0.07], [3.9, 0, 10.5], "#555A5E"),
      P("night_safety_poster", "signage", "box", [0.55, 0.75, 0.04], [3.88, 1.25, 10.55], "#A83D32"),
      P("night_lamp_post", "fixture", "cyl", [0.12, 3.2, 0.12], [-7.2, 0, 11], "#34383B"),
      P("night_lamp_head", "fixture", "box", [0.38, 0.24, 0.38], [-7.2, 3.2, 11], "#FFE2AE"),
      P("night_litter_bin", "clutter", "cyl", [0.45, 0.82, 0.45], [7.2, 0, 12.1], "#334451"),
      P("night_flyers", "clutter", "box", [0.34, 0.12, 0.46], [6.1, 0.74, 13.4], "#E3CC68"),
      P("night_backpack", "clutter", "box", [0.38, 0.44, 0.3], [-5.8, 0, 13.2], "#3E4B5B"),
      P("night_barrier", "clutter", "box", [1.8, 0.95, 0.18], [-8.7, 0, 16], "#9DA1A6"),
    ],
    paths: [S("main walk", [0, 2], [0, 20], 2.4), S("cross walk", [-10, 8], [10, 8], 2.2)],
    doors: [DOOR("hall doorway", -2.2, 2.2, 8, 12)],
  },
  hospital_bay: {
    room: "hospital ambulance bay",
    light: INDOOR_LIGHT([0, 3.4, 6], "#FFE0B8", 0.75, 14),
    props: [
      P("bay_entry_mat", "covering", "box", [2.4, 0.015, 1.2], [0, 0.007, 1.8], "#4C5C63", { solid: false }),
      P("bay_wheel_stop", "covering", "box", [0.18, 0.09, 1.8], [-4.9, 0, 5.5], "#D9B23A", { solid: false }),
      P("bay_bench", "furniture", "box", [1.9, 0.46, 0.55], [-5.7, 0, 3.2], "#5B6670"),
      P("bay_wheelchair", "furniture", "box", [0.68, 0.92, 0.75], [5.6, 0, 3.0], "#2F3A44"),
      P("bay_wall_rail", "fixture", "box", [0.06, 0.06, 4.0], [-6.8, 0.95, 5.0], "#B8BEC2", { solid: false }),
      P("bay_sanitizer", "fixture", "box", [0.18, 0.32, 0.12], [5.9, 1.25, 2.3], "#E7EEF1", { solid: false }),
      P("bay_clock", "fixture", "cyl", [0.42, 0.06, 0.42], [-6.78, 2.55, 6.2], "#F1F2EC", { solid: false, wall: "x" }),
      P("bay_sign", "signage", "box", [2.6, 0.55, 0.06], [0, 2.65, 11.8], "#2C5E8A", { solid: false }),
      P("bay_arrow_sign", "signage", "box", [0.9, 0.4, 0.05], [6.7, 1.9, 4.2], "#E8E3CB", { solid: false, wall: "x" }),
      P("bay_bins", "clutter", "box", [0.55, 0.78, 0.55], [6.2, 0, 7.5], "#B43B32"),
      P("bay_linen_cart", "clutter", "box", [0.85, 1.0, 0.55], [-5.9, 0, 8.8], "#D8DEE2"),
      P("bay_oxygen_rack", "clutter", "cyl", [0.26, 1.35, 0.26], [6.1, 0, 9.0], "#3B8B62"),
    ],
    paths: [S("bay walk", [0, 1], [0, 10.5], 2.6), S("side access", [-4.2, 7], [4.2, 7], 1.8)],
    doors: [DOOR("ambulance entrance", -2.2, 2.2, 0.2, 2.4)],
  },
  volunteer_rescue: {
    room: "volunteer rescue station",
    light: INDOOR_LIGHT([0, 3.5, 17], "#FFD39A", 0.9, 26),
    props: [
      P("rescue_apron_mat", "covering", "box", [2.8, 0.015, 2.2], [0, 0.007, 13.5], "#5B5E60", { solid: false }),
      P("rescue_gear_bench", "furniture", "box", [1.9, 0.48, 0.58], [8.2, 0, 15.2], "#6E5136"),
      P("rescue_hose_rack", "furniture", "box", [1.1, 1.25, 0.42], [-8.5, 0, 14.8], "#8F2F27"),
      P("rescue_bay_lamp", "fixture", "box", [0.5, 0.22, 0.5], [-3.4, 4.0, 14.8], "#FFE2B2", { solid: false }),
      P("rescue_noticeboard", "signage", "box", [1.8, 0.9, 0.06], [8.3, 2.0, 14.3], "#ECE5D1", { solid: false }),
      P("rescue_sign", "signage", "box", [3.0, 0.62, 0.08], [0, 5.1, 14.2], "#B02B24", { solid: false }),
      P("rescue_shift_board", "signage", "box", [1.1, 0.75, 0.05], [-8.7, 1.8, 14.0], "#E6E1CF", { solid: false }),
      P("rescue_extinguisher", "fixture", "cyl", [0.22, 0.58, 0.22], [7.4, 0.55, 14.0], "#C4302A", { solid: false }),
      P("rescue_cones", "clutter", "cyl", [0.32, 0.62, 0.32], [6.6, 0, 10.0], "#E26B26"),
      P("rescue_cooler", "clutter", "box", [0.55, 0.62, 0.42], [-7.5, 0, 14.0], "#D3DEE4"),
      P("rescue_donations", "clutter", "box", [0.7, 0.65, 0.5], [9.0, 0, 16.6], "#B79C6A"),
      P("rescue_bins", "clutter", "cyl", [0.48, 0.85, 0.48], [-7.2, 0, 16.0], "#3E4B53"),
    ],
    paths: [S("bay approach", [0, 4], [0, 17], 3.0), S("apron cross", [-9, 12], [9, 12], 2.2)],
    doors: [DOOR("bay doors", -5, 5, 13.4, 15.8)],
  },
  station_dusk: {
    room: "station at dusk",
    light: INDOOR_LIGHT([0, 3.3, 15], "#FFCE8E", 1.0, 24),
    props: [
      P("dusk_entry_mat", "covering", "box", [2.4, 0.015, 1.4], [0, 0.007, 12.2], "#454F58", { solid: false }),
      P("dusk_bench", "furniture", "box", [2.0, 0.46, 0.56], [5.8, 0, 12.5], "#5D5245"),
      P("dusk_hose_reel", "furniture", "cyl", [0.9, 0.42, 0.9], [-6.8, 0.65, 12.2], "#9A3028"),
      P("dusk_entry_lamp", "fixture", "box", [0.4, 0.26, 0.4], [2.1, 2.85, 11.9], "#FFE4B8", { solid: false }),
      P("dusk_lamp_post", "fixture", "cyl", [0.1, 3.4, 0.1], [-7.6, 0, 12.6], "#3D4246"),
      P("dusk_station_sign", "signage", "box", [3.0, 0.58, 0.08], [0, 4.15, 11.8], "#C9C5B8", { solid: false }),
      P("dusk_bay_number", "signage", "box", [0.55, 0.55, 0.06], [-2.5, 3.4, 11.85], "#E8DDC8", { solid: false }),
      P("dusk_noticeboard", "signage", "box", [1.5, 0.85, 0.05], [6.4, 1.55, 11.8], "#DDD4BC", { solid: false }),
      P("dusk_bins", "clutter", "cyl", [0.48, 0.85, 0.48], [4.4, 0, 11.7], "#39434A"),
      P("dusk_gear_bag", "clutter", "box", [0.55, 0.42, 0.34], [7.2, 0, 12.4], "#8E2E2A"),
      P("dusk_fuel_can", "clutter", "box", [0.32, 0.46, 0.22], [-5.4, 0, 12.9], "#B4472B"),
      P("dusk_barrier", "clutter", "box", [1.7, 0.95, 0.18], [8.2, 0, 14.4], "#B9B9B4"),
    ],
    paths: [S("station approach", [0, 4], [0, 18], 2.8), S("apron cross", [-9, 10], [9, 10], 2.2)],
    doors: [DOOR("bay doorway", -2.3, 2.3, 11.4, 13.4)],
  },
  patrol_station: {
    room: "campus patrol station",
    light: INDOOR_LIGHT([0.8, 2.15, 2.7], "#FFD19A", 1.0, 7),
    props: [
      P("patrol_door_mat", "covering", "box", [1.5, 0.015, 0.85], [-0.55, 0.007, 0.65], "#3C4654", { solid: false }),
      P("patrol_visitor_chair", "furniture", "box", [0.52, 0.86, 0.54], [-2.0, 0, 1.5], "#334156"),
      P("patrol_side_table", "furniture", "box", [0.55, 0.52, 0.45], [2.05, 0, 3.7], "#A77A4C"),
      P("patrol_clock", "fixture", "cyl", [0.36, 0.05, 0.36], [2.48, 2.05, 2.5], "#F2F0E8", { solid: false, wall: "x" }),
      P("patrol_key_cabinet", "fixture", "box", [0.05, 0.62, 0.45], [2.48, 1.05, 1.25], "#7E858A", { solid: false, wall: "x" }),
      P("patrol_bulletin", "signage", "box", [0.05, 0.7, 0.95], [2.48, 1.45, 3.45], "#D9C9A6", { solid: false, wall: "x" }),
      P("patrol_parking_sign", "signage", "box", [0.8, 0.42, 0.04], [0.55, 1.55, 4.1], "#263B62", { solid: false }),
      P("patrol_extinguisher", "fixture", "cyl", [0.2, 0.55, 0.2], [-2.15, 0.6, 2.0], "#B52E28", { solid: false }),
      P("patrol_case_boxes", "clutter", "box", [0.55, 0.44, 0.45], [2.0, 0, 3.7], "#B99B68"),
      P("patrol_mug", "clutter", "cyl", [0.1, 0.12, 0.1], [-1.4, 0.92, 3.0], "#EDE8DA"),
      P("patrol_patrol_bag", "clutter", "box", [0.45, 0.34, 0.3], [-2.18, 0, 3.45], "#3A4A60"),
      P("patrol_paper_stack", "clutter", "box", [0.32, 0.08, 0.42], [-1.9, 0.55, 1.0], "#E7E1CF"),
    ],
    paths: [S("right aisle", [1.25, 0.5], [1.25, 3.5], 0.75), S("entry cross", [-0.4, 0.85], [1.8, 0.85], 0.7)],
    doors: [DOOR("front doorway", -1.7, 0.7, 0.25, 1.15)],
  },
  crosswind: {
    room: "Crosswind transfer station lot",
    light: INDOOR_LIGHT([4.5, 3.0, 17], "#FFD29B", 0.9, 22),
    props: [
      P("crosswind_lot_mat", "covering", "box", [2.2, 0.014, 1.7], [-2.0, 0.007, 12.5], "#4D5052", { solid: false }),
      P("crosswind_bench", "furniture", "box", [1.9, 0.46, 0.56], [-9.2, 0, 15.0], "#68523D"),
      P("crosswind_gear_cart", "furniture", "box", [0.9, 0.95, 0.62], [8.8, 0, 17.4], "#374752"),
      P("crosswind_bay_lamp", "fixture", "box", [0.45, 0.24, 0.45], [4.5, 3.0, 16.5], "#FFE3B6", { solid: false }),
      P("crosswind_air_station", "fixture", "box", [0.45, 1.2, 0.35], [-10.0, 0.75, 18.0], "#8E9498"),
      P("crosswind_sign", "signage", "box", [3.0, 0.7, 0.08], [4.8, 2.4, 16.4], "#385B7B", { solid: false }),
      P("crosswind_dispatch_board", "signage", "box", [1.4, 0.85, 0.05], [-7.8, 1.5, 14.8], "#E5DFCC", { solid: false }),
      P("crosswind_direction_sign", "signage", "box", [0.85, 0.4, 0.06], [1.0, 1.8, 13.4], "#E8DFC0", { solid: false }),
      P("crosswind_cones", "clutter", "cyl", [0.34, 0.64, 0.34], [-4.5, 0, 11.0], "#E46B28"),
      P("crosswind_bins", "clutter", "cyl", [0.5, 0.88, 0.5], [-7.0, 0, 11.0], "#3B454B"),
      P("crosswind_tire_stack", "clutter", "cyl", [0.72, 0.56, 0.72], [9.7, 0, 15.2], "#2C2E30"),
      P("crosswind_water_jugs", "clutter", "box", [0.55, 0.5, 0.4], [-3.8, 0, 16.2], "#D5E5EC"),
    ],
    paths: [S("lot drive", [0, 4], [2, 20], 3.0), S("office walk", [-7, 14], [7, 14], 2.2)],
    doors: [DOOR("office door", 3.8, 6.2, 15.8, 17.8)],
  },
  community_college: {
    room: "community college classroom",
    light: INDOOR_LIGHT([0.5, 2.4, 5.0], "#FFD4A2", 0.85, 9),
    props: [
      P("college_door_mat", "covering", "box", [1.4, 0.014, 0.85], [0.6, 0.007, 0.6], "#4A5260", { solid: false }),
      P("college_study_table", "furniture", "box", [1.1, 0.75, 0.62], [-3.5, 0, 4.6], "#B58C5E"),
      P("college_study_chair", "furniture", "box", [0.48, 0.86, 0.5], [-3.5, 0, 5.35], "#3D4B55"),
      P("college_clock", "fixture", "cyl", [0.38, 0.05, 0.38], [-4.7, 2.45, 4.5], "#F2F1EA", { solid: false, wall: "x" }),
      P("college_fire_extinguisher", "fixture", "cyl", [0.2, 0.56, 0.2], [3.0, 0.55, 3.0], "#B5362E", { solid: false, wall: "x" }),
      P("college_noticeboard", "signage", "box", [1.5, 0.85, 0.05], [-4.68, 1.45, 6.4], "#E2D7B8", { solid: false, wall: "x" }),
      P("college_room_sign", "signage", "box", [0.65, 0.34, 0.05], [3.0, 1.85, 1.3], "#294B73", { solid: false, wall: "x" }),
      P("college_safety_poster", "signage", "box", [0.55, 0.72, 0.04], [2.98, 1.15, 5.9], "#C9483A", { solid: false, wall: "x" }),
      P("college_bags", "clutter", "box", [0.55, 0.42, 0.35], [2.45, 0, 6.6], "#3C4659"),
      P("college_boxes", "clutter", "box", [0.62, 0.5, 0.5], [-1.2, 0, 8.3], "#B89C68"),
      P("college_bin", "clutter", "cyl", [0.44, 0.78, 0.44], [2.6, 0, 3.0], "#3B4A52"),
      P("college_paper_stack", "clutter", "box", [0.32, 0.09, 0.42], [-3.1, 0.75, 4.6], "#EFE9D7"),
    ],
    paths: [S("center aisle", [0.2, 0.4], [0.2, 8.2], 0.9), S("front cross", [-3.8, 2.1], [2.7, 2.1], 0.8)],
    doors: [DOOR("classroom door", 0.0, 1.4, 0.2, 1.2)],
  },
  bikeshop: {
    room: "bike shop",
    light: INDOOR_LIGHT([0, 2.35, 3.0], "#FFD093", 0.95, 7),
    props: [
      P("bikeshop_entry_mat", "covering", "box", [1.3, 0.014, 0.85], [0, 0.007, 0.65], "#3F4548", { solid: false }),
      P("bikeshop_stool", "furniture", "cyl", [0.42, 0.56, 0.42], [-1.75, 0, 2.9], "#8E3D2D"),
      P("bikeshop_parts_cabinet", "furniture", "box", [0.55, 1.25, 0.48], [2.05, 0, 3.9], "#59636A"),
      P("bikeshop_tool_rail", "fixture", "box", [0.05, 0.22, 1.5], [-2.45, 1.35, 2.7], "#9AA0A4", { solid: false, wall: "x" }),
      P("bikeshop_clock", "fixture", "cyl", [0.35, 0.05, 0.35], [2.48, 2.05, 1.5], "#F1EFE7", { solid: false, wall: "x" }),
      P("bikeshop_open_sign", "signage", "box", [0.95, 0.42, 0.05], [0, 2.0, 4.85], "#E8D172", { solid: false }),
      P("bikeshop_price_board", "signage", "box", [1.2, 0.72, 0.05], [-2.46, 1.55, 3.8], "#293746", { solid: false, wall: "x" }),
      P("bikeshop_flyer", "signage", "box", [0.55, 0.7, 0.04], [2.47, 1.25, 2.7], "#E5DFCB", { solid: false, wall: "x" }),
      P("bikeshop_pump", "clutter", "cyl", [0.18, 0.72, 0.18], [1.7, 0, 4.25], "#3C4144"),
      P("bikeshop_helmet", "clutter", "box", [0.32, 0.22, 0.38], [2.0, 1.25, 3.9], "#D7D2C4"),
      P("bikeshop_parts_box", "clutter", "box", [0.52, 0.35, 0.42], [-2.0, 0, 4.3], "#B58F5C"),
      P("bikeshop_lube_cans", "clutter", "cyl", [0.14, 0.22, 0.14], [1.55, 0.56, 2.9], "#D9662E"),
    ],
    paths: [S("shop aisle", [0, 0.4], [0, 4.4], 0.85), S("front cross", [-1.6, 1.2], [1.6, 1.2], 0.75)],
    doors: [DOOR("shop door", -0.8, 0.8, 0.2, 1.1)],
  },
  dispatch: {
    room: "dispatch center",
    light: INDOOR_LIGHT([0, 2.4, 4.0], "#FFD0A0", 0.85, 9),
    props: [
      P("dispatch_entry_mat", "covering", "box", [1.5, 0.014, 0.9], [0, 0.007, 0.65], "#38424E", { solid: false }),
      P("dispatch_extra_chair", "furniture", "box", [0.52, 0.88, 0.54], [-2.35, 0, 3.2], "#35414B"),
      P("dispatch_credenza", "furniture", "box", [1.5, 0.78, 0.5], [2.05, 0, 5.9], "#5D6570"),
      P("dispatch_clock", "fixture", "cyl", [0.4, 0.05, 0.4], [-3.18, 2.25, 2.3], "#EFEEE6", { solid: false, wall: "x" }),
      P("dispatch_phone", "fixture", "box", [0.24, 0.1, 0.18], [1.25, 0.78, 2.0], "#272C30", { solid: false }),
      P("dispatch_roster_board", "signage", "box", [1.6, 0.9, 0.05], [-3.18, 1.45, 4.6], "#DED7C1", { solid: false, wall: "x" }),
      P("dispatch_channel_board", "signage", "box", [0.9, 0.55, 0.05], [2.68, 1.85, 2.2], "#273E5A", { solid: false, wall: "x" }),
      P("dispatch_exit_sign", "signage", "box", [0.75, 0.3, 0.05], [-1.1, 2.35, 6.85], "#2E7B4D", { solid: false }),
      P("dispatch_mug", "clutter", "cyl", [0.1, 0.12, 0.1], [1.25, 0.78, 2.4], "#E7E3D7"),
      P("dispatch_paper_tray", "clutter", "box", [0.34, 0.14, 0.44], [1.6, 0.78, 5.7], "#2F3438"),
      P("dispatch_headsets", "clutter", "box", [0.38, 0.22, 0.34], [-2.9, 1.0, 5.4], "#22272B"),
      P("dispatch_bin", "clutter", "cyl", [0.42, 0.78, 0.42], [2.45, 0, 6.5], "#3C454B"),
    ],
    paths: [S("center aisle", [0, 0.4], [0, 6.0], 0.9), S("console row", [-2.6, 1.8], [2.0, 1.8], 0.9)],
    doors: [DOOR("dispatch door", -0.8, 0.8, 0.2, 1.1)],
  },
};

export const DRESSED_ROOMS = Object.keys(ROOM_DRESSING);

export const REQUIRED_CATEGORIES = ["furniture", "fixture", "signage", "covering", "clutter"];

/** True when a prop stands in the walking volume rather than lying flat or hanging on a wall. */
export const propBlocksWalk = (p) => p.solid !== false && (p.at[1] ?? 0) < 1.2;

/** A prop's footprint in the camera-local floor plane, ignoring yaw for the wide props here. */
export function propFootprint(p) {
  const w = p.size[0], d = p.size[2];
  return { x0: p.at[0] - w / 2, x1: p.at[0] + w / 2, z0: p.at[2] - d / 2, z1: p.at[2] + d / 2 };
}

export function rectsOverlap(a, b) {
  return a.x0 < b.x1 && b.x0 < a.x1 && a.z0 < b.z1 && b.z0 < a.z1;
}

/** The rectangle of a walk-path segment expanded by half its width. */
export function pathRect(seg) {
  const [ax, az] = seg.from, [bx, bz] = seg.to, r = seg.width / 2;
  return { x0: Math.min(ax, bx) - r, x1: Math.max(ax, bx) + r, z0: Math.min(az, bz) - r, z1: Math.max(az, bz) + r };
}
