// dimensions.js: real-world sizes used by the 3D world, in meters. One unit is one meter
// (src/world/units.js). Numbers are ordinary US practice or published equipment sizes, tagged
// [E] evidence/spec or [A] ordinary real-world practice. No imports, so Node checks and the
// browser both read the same numbers.

// ---- People ----
export const PERSON_HEIGHT_M = 1.70;        // [A] typical adult stature
export const EYE_HEIGHT_M = 1.58;           // [A] about 93% of stature
export const PATIENT_LENGTH_M = 1.70;       // [A] supine adult, crown to feet
export const PATIENT_WIDTH_M = 0.45;        // [A] shoulder width, lying on a cot

// ---- Doors and rooms ----
export const DOOR_HEIGHT_M = 2.03;          // [E] 6 ft 8 in, IRC R311.7.2 headroom and a standard door
export const DOOR_WIDTH_M = 0.81;           // [E] 32 in clear, IRC R311.7.5.5 / ordinary US interior door
export const ENTRY_DOOR_WIDTH_M = 1.0;      // [A] accessible entrance door, about 39 in
export const CEILING_HEIGHT_M = 2.70;       // [A] typical US finished ceiling, 8 to 9 ft
export const COUNTER_HEIGHT_M = 0.90;       // [A] kitchen or service counter, 36 in
export const TABLE_HEIGHT_M = 0.75;         // [A] dining or office table, about 29 to 30 in
export const DESK_HEIGHT_M = 0.74;          // [A] standard desk, about 29 in
export const CHAIR_SEAT_HEIGHT_M = 0.45;    // [A] ordinary chair seat height, 18 in
export const CHAIR_SEAT_WIDTH_M = 0.42;     // [A] ordinary chair seat width, about 16.5 in

// ---- Cot / stretcher ----
export const COT_LENGTH_M = 2.00;           // [A] US ambulance cot, about 2.0 m long over the frame
export const COT_WIDTH_M = 0.60;            // [A] US ambulance cot track and mattress width
export const COT_MATTRESS_TOP_M = 0.75;     // [A] mid working height of the mattress top
export const COT_MIN_HEIGHT_M = 0.34;       // [A] lowest powered-cot mattress height
export const COT_MAX_HEIGHT_M = 1.02;       // [A] highest powered-cot mattress height
export const COT_FLOOR_H_M = 0.86;          // [A] Type III box floor above the ground

// ---- Cars and emergency vehicles ----
export const CAR_LENGTH_M = 4.50;           // [A] typical mid-size sedan, about 14.8 ft
export const CAR_WIDTH_M = 1.80;            // [A] typical mid-size sedan, about 70.9 in
export const CAR_HEIGHT_M = 1.45;           // [A] typical mid-size sedan
export const LANE_WIDTH_M = 3.30;           // [A] ordinary urban travel lane, about 10.8 ft
export const PARKING_LANE_WIDTH_M = 2.40;   // [A] NACTO urban curbside parking lane, 7 to 9 ft

// Ambulance outside dimensions (width, height, length), meters.
export const AMBULANCE_BOX = {
  I: { width: 2.44, height: 2.70, length: 7.70 },   // [A] Type I on a F-450 class chassis
  II: { width: 2.00, height: 2.20, length: 6.30 },  // [A] high-roof van Type II
  III: { width: 2.40, height: 2.60, length: 7.43 }, // [A] Type III module on a cutaway van
};

// Fire and rescue apparatus outside dimensions (length, width, height), meters.
export const FIRE_APPARATUS = {
  engine: { length: 9.8, width: 2.5, height: 3.0 },   // [A] typical US pumper
  ladder: { length: 11.8, width: 2.5, height: 3.5 },  // [A] rear-mount aerial
  rescue: { length: 10.4, width: 2.5, height: 3.2 },  // [A] walk-around heavy rescue
  tender: { length: 9.6, width: 2.5, height: 3.0 },   // [A] tandem-axle water tender
  hazmat: { length: 10.0, width: 2.5, height: 3.4 },  // [A] walk-in hazmat unit
  brush: { length: 6.6, width: 2.4, height: 2.5 },    // [A] type 6 brush truck
  arff: { length: 12.2, width: 3.05, height: 3.6 },   // [A] 6x6 airport crash tender
  lifeguard: { length: 5.9, width: 2.03, height: 2.3 }, // [A] 4x4 beach lifeguard pickup
};

// ---- Equipment ----
export const MONITOR_SIZE = { width: 0.33, height: 0.25, depth: 0.22 }; // [A] transport monitor/defibrillator case
export const TRAUMA_BAG_SIZE = { width: 0.55, height: 0.30, depth: 0.30 }; // [A] 55 x 30 x 30 cm jump bag
export const AIRWAY_BAG_SIZE = { width: 0.52, height: 0.28, depth: 0.28 }; // [A] airway bag, slightly smaller
export const DRUG_BAG_SIZE = { width: 0.45, height: 0.26, depth: 0.28 }; // [A] drug box / bag

// ---- Stairs and street ----
export const STAIR_RISER_M = 0.178;         // [E] IBC 1011 maximum riser, 7 in
export const STAIR_TREAD_M = 0.279;         // [E] IBC 1011 minimum tread, 11 in
export const STAIR_WIDTH_M = 1.12;          // [E] IBC 1011 minimum commercial stair width, 44 in
export const STAIR_HEADROOM_M = 2.03;       // [E] IBC 1011 / IRC headroom, 80 in
export const CURB_HEIGHT_M = 0.15;          // [A] 6 in curb
export const SIDEWALK_WIDTH_M = 2.50;       // [A] typical US residential sidewalk
export const STAIR_CLEAR_M = 0.60;          // [A] walking room kept around a stair flight

// ---- Station and hospital rooms ----
export const STATION_MIN_HEIGHT_M = 5.10;     // [A] station clear height under the roof
export const STATION_BAY_CEILING_M = 4.50;    // [A] apparatus bay clear height, about 15 ft
export const STATION_BAY_DOOR_WIDTH_M = 4.20; // [A] drive-through bay door width
export const STATION_BAY_DOOR_HEIGHT_M = 4.10; // [A] bay door clear height under the 4.3 m frame
export const HOSPITAL_CORRIDOR_WIDTH_M = 3.00; // [A] hospital corridor wide enough for a cot and crew
export const HOSPITAL_BAY_PITCH_M = 4.50;      // [A] spacing of treatment bays off the corridor
export const HOSPITAL_ED_DEPTH_M = 7.00;       // [A] two-bay resuscitation room depth
export const HOSPITAL_ED_DOOR_WIDTH_M = 3.00;  // [A] ambulance entrance sliding door clear width
export const HOSPITAL_ED_DOOR_HEIGHT_M = 2.40; // [A] 8 ft automatic sliding entrance
export const HOSPITAL_ED_INNER_DOOR_WIDTH_M = 1.80; // [A] wide doorway to the rest of the department
