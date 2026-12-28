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

// ---- Buildings ----
export const CEILING_HEIGHT_M = 2.7;  // [A] typical US finished ceiling, 8 to 9 ft

// ---- Street ----
export const SIDEWALK_WIDTH_M = 2.5;  // [A] typical US residential sidewalk
export const CURB_HEIGHT_M = 0.15;    // [A] 6 in
