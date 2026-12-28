// holdCase.js: where a case carried by its handle hangs from the carrier's right hand, as pure numbers (no Babylon), so a
// check can hold them against the rig. The monitor (equipment/monitor.js) is the case today; partnerMover.hold() puts the
// hand on the handle. Frame: the carrier's root (x toward their right hand, y up from the floor, z ahead).

/** The handle's middle above the case's base, m: the modeled bar spans 0.322 to 0.347 (tools/blender/monitor.py), the primitive one is at 0.335. */
export const HANDLE_Y = 0.335;
/** The case's depth about its own origin, m: the modeled shell runs -0.125 to 0.136 (monitor.glb). */
export const CASE_BACK = 0.125;
/**
 * The grip. It is the arm's own hang rather than a height chosen for the case: the shoulder is 1.41 m up and the palm's
 * reach 0.56 m (pose.js), so with the grip 0.155 m outside the shoulder line and the arm bent a few degrees the hand
 * hangs 0.89 m up (the arm is straight to within 4 percent at the top of the walk's hip bob). The case's inner face is
 * then at 0.225, which clears the thigh at the extreme of the walk's own pelvis sway by 1.7 cm (see THIGH_OUT). The old
 * placement had the handle at 0.755 m, 10 cm below anything the hand could reach, with the arm swinging beside it.
 */
export const CARRIED = { x: 0.35, gripY: 0.89, z: 0.03 };
/**
 * The thigh's outer surface from the body's middle at the outermost point of the walk, m: the hip joint's 0.088, the walk
 * clip's pelvis sway of 0.035 to the stance side (walkLoop hips x, measured), and a thigh radius of about 0.085 (an
 * estimate, with no anchor; tools/browser/verifyCarryCase.mjs reads the real leg joints).
 */
export const THIGH_OUT = 0.088 + 0.035 + 0.085;
