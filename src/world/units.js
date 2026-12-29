// units.js: the one unit of distance for everything that lives in the world, and the real sizes
// more than one module has to agree on. No imports, so node, the 3D game, the 2D campaign and a
// port to another engine or a mod all read the same numbers.
//
// ONE UNIT IS ONE METER. Babylon units, Havok units, GLB files and Blender scenes are all meters;
// there is no scale factor anywhere between them. Time is seconds, mass is kilograms, speed is
// m/s. A measure published in feet, inches or miles per hour is converted here, with the constants
// below, at the place it is written down (const DOOR_W = 32 * INCH), never later.
//
// Sizes are tagged [E] a published code or spec, or [A] ordinary real-world practice.

export const METERS_PER_UNIT = 1;
export const INCH = 0.0254, FOOT = 0.3048;
export const MPH = 0.44704; // m/s
export const GRAVITY = 9.81; // m/s^2, downward

// ---- People ----
export const ADULT_HEIGHT_M = 1.75;   // [A] the rig's build "a"; eye height and seat heights follow it
export const EYE_HEIGHT_M = 1.63;     // [A] about 93% of stature
// Standing eye height of each playable body at height 1, measured from the eye meshes of
// public/models/player_f.glb and player_m.glb (crowns about 1.65 and 1.76 m).
export const PLAYER_EYE_M = { f: 1.54, m: 1.65 };
/** The eyes of a 3D character look ({ body, height: scale }), meters above its feet. */
export const eyeHeightOf = (look) => (PLAYER_EYE_M[look?.body] ?? EYE_HEIGHT_M) * (look?.height ?? 1);

// ---- Buildings ----
export const CEILING_HEIGHT_M = 2.7;  // [A] typical US finished ceiling, 8 to 9 ft

// ---- Street ----
export const SIDEWALK_WIDTH_M = 2.5;  // [A] typical US residential sidewalk
export const CURB_HEIGHT_M = 0.15;    // [A] 6 in
