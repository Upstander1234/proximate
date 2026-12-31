// apartmentSearch.js: what the crew can do with the apartment itself. Looking at a thing long
// enough to take it in, opening a cabinet and going through it, shoving furniture out of the way,
// and pulling a patient along the floor to somewhere there is room to work. No Babylon here, so
// src/scripts/verifyApartment.mjs checks all of it in Node; ../world/walkUp.js moves the meshes to
// match and hangs these on the interaction ring.
//
// Nothing here is a button that fixes the scene. A piece of furniture goes exactly as far as the
// crew pushes it, into the space that is actually there, and ends up somewhere else being in the
// way. Where it ends up is what decides whether anybody can kneel beside the patient, which is read
// straight off the floor by freeStations().
//
// What a search turns up is staging written per scenario (CLUES below), in the same spirit as
// call/scenario3d.js's STAGING: it says where the things the scenario already describes actually
// are. Nothing here invents a clinical fact, and nothing here is a diagnosis: a bottle says what is
// printed on a bottle, and what that means is the player's problem.
//
// Measurements and their sources:
// - One person can start a piece of furniture sliding at about 60 kg, two at about 120 kg. The
//   Liberty Mutual tables (Snook and Ciriello, Ergonomics 1991) put an initial push force
//   acceptable to 75% of men at roughly 250 N at knuckle height, and furniture on a hard floor
//   sits near a static friction coefficient of 0.4, so 250 / (0.4 x 9.81) is about 64 kg. [E, with
//   the friction coefficient an approximation]
// - A kneeling adult takes about 0.6 m across and 0.9 m from knees to toes. [A]
// - A supine adult takes about 1.9 m by 0.55 m of floor. [A]
// - Dragging speeds and the time a search takes are gameplay settings with no anchor; each says so.

import { freeAt, reachable, connectedNear, STEP_OVER_H, floorY, leafProps } from "../world/walkUpPlan.js";
import { walkUpPosture, HIP, STATURE } from "../world/walkUpPosture.js";
import { bodyMetrics, hipHeightFor, statureFor } from "../people/childBody.js";

/** What one, and two, can start sliding. */
export const SHOVE_ONE_KG = 60, SHOVE_TWO_KG = 120;
/** How fast a shoved piece travels, and how fast a patient is pulled along the floor. No anchor. */
export const SHOVE_MPS = 0.45, DRAG_ONE_MPS = 0.35, DRAG_TWO_MPS = 0.7;
/** The floor a kneeling rescuer needs, and the floor a supine adult lies in. [A] */
export const KNEEL_W = 0.6, KNEEL_D = 0.9, BODY_L = 1.9, BODY_W = 0.55;
/** Pulled along the floor in line, a body and the hands at its head need about shoulder width
 *  (0.5 m) and a little clearance, so a path of this radius. [A] */
export const DRAG_PATH_R = 0.32;
/** How long the eye has to rest on something before it has been taken in. No anchor. */
export const GAZE_S = 0.6;
/** Going through a drawer or a cabinet takes this long. No anchor. */
export const SEARCH_S = 2.5;

/**
 * Per scenario: what is in or on each searchable place. `what` is the kind of finding, which is
 * what reaches the call's record; `text` is what the crew can see with their own eyes. `stock` names
 * the shelf contents to draw in the kitchen or mirrored cabinet (world/walkUpPropModels.js). A place with
 * no row holds nothing worth reporting, which is why searching is not a guaranteed answer.
 * `sharps` marks a place with something loose in it that goes into a hand, and `sharp` says what,
 * where it is not a syringe needle (call/scenePpe.js SHARPS).
 */
export const CLUES = {
  od: {
    // The scenario's own impression already says there is a needle on the tile. This is where.
    bathroomFloor: { what: "paraphernalia", text: "A syringe on the tile by his hip, the plunger down, the cap nowhere.", sharps: true },
    mirrorCabinet: { what: "medications", text: "A pharmacy bottle in his name: oxycodone 5 mg, sixty dispensed eleven days ago. Four left.", stock: "oxycodone" },
    coffeeTable: { what: "paraphernalia", text: "A bent spoon, a lighter and a square of torn foil, pushed under the edge of the table." },
    kitchenBin: { what: "paraphernalia", text: "Take-out boxes, and under them an empty blister card with the foil pushed through. A needle with no cap is caught in the side of the bag.", sharps: true },
    // The bed he sleeps in. Needles in bedding are where a searching hand really meets them.
    mattress: { what: "paraphernalia", text: "Two more syringes under the loose corner of the sheet, neither of them capped.", sharps: true },
    backpack: { what: "medications", text: "A blue inhaler and a folded hospital discharge paper from two weeks ago." },
    dresser: { what: "medications", text: "A prescription bottle with somebody else's name on it. Empty." },
    diningTable: { what: "lastSeen", text: "A delivery receipt printed at 6:48 PM, and the food still in the box beside it." },
    counter: { what: "lastSeen", text: "His phone face down. The screen wakes: a missed call at 7:12 PM and messages nobody answered." },
    kitchenCabinet: { what: null, text: "Cough syrup, a pack of antihistamines, half a box of tea. Nothing else.", stock: "coughAndTea" },
  },

  // The rows below are for the other calls the house stages (call/scenario3d.js STAGING). Until
  // they existed a player could open every cabinet and drawer on fourteen of the fifteen calls and
  // find nothing at all, while the search, the props and the clue reading were all built.
  //
  // Which slot a clue goes in is not free: the clue props are keyed by slot and not by scenario
  // (world/walkUpPropModels.js), so a slot already carrying a prop shows that prop whatever the
  // text says. The pill bottle is on mirrorCabinet and dresser, the inhaler and the folded paper on
  // backpack, the blister card in kitchenBin, the phone on counter, the receipt and the take-out
  // box on diningTable, and the spoon, lighter and foil on coffeeTable. kitchenCabinet and crate
  // carry none, so anything that is not one of those objects goes in those two. A medication clue
  // on coffeeTable would put a bent spoon and a lighter in front of the player, which is a
  // different story than the one the text is telling. The backpack carries two objects at once, an
  // inhaler and a folded paper, so a row there has to be able to account for both: that is why only
  // the overdose and the COPD call use it, and why a cancer patient's clinic letter is not in a bag.
  //
  // Nothing here states a vital sign or a diagnosis. A bottle says what is printed on a bottle and
  // a dial says where it is set, and what any of it means is still the player's problem.

  // Weakness and a missed dialysis run. The salt substitute is the one that matters: the label says
  // potassium chloride, and nothing in the kitchen says what that is for.
  hyperkalemiaMissedDialysis: {
    mirrorCabinet: { what: "medications", text: "A pharmacy bottle: sevelamer, one with each meal. Ninety dispensed last month, and it is nearly full.", stock: "sevelamer" },
    kitchenCabinet: { what: "medications", text: "A tub of salt substitute at the front of the shelf. Potassium chloride, says the label. Three quarters gone.", stock: "saltSubstitute" },
    counter: { what: "treatment", text: "The phone on the counter, screen up. Two missed calls from the dialysis center, both Thursday." },
    diningTable: { what: "lastSeen", text: "Yesterday's take-out, still in the box, and a glass of orange juice gone warm beside it." },
    kitchenBin: { what: null, text: "Packaging and peel. Nothing with a label on it." },
  },

  // Known COPD, worse today. The question the search answers is how much has already been taken at
  // home, which decides what is left to give.
  copdExacerbationCall: {
    backpack: { what: "medications", text: "A blue inhaler in the side pocket, and a discharge paper from a chest admission five weeks ago." },
    mirrorCabinet: { what: "medications", text: "A prednisone pack with four days punched out, and azithromycin dispensed on Tuesday.", stock: "prednisone" },
    kitchenCabinet: { what: "medications", text: "Three more inhalers pushed to the back of the shelf. All of them rattle empty.", stock: "emptyInhalers" },
    crate: { what: "treatment", text: "An oxygen concentrator beside the chair, hose coiled on top, the dial still set at two liters." },
    kitchenBin: { what: null, text: "Tins and a cereal box. Nothing else in it." },
  },

  // Dizzy and weak for two days. Two bottles of the same drug at different strengths, dispensed in
  // the same month, is the find: somebody changed the dose and both are still in the drawer.
  symptomaticBradycardia: {
    dresser: { what: "medications", text: "Metoprolol, dispensed this month. Under it an older bottle of the same drug at half the strength, dispensed three weeks before." },
    mirrorCabinet: { what: "medications", text: "Digoxin, dispensed eight days ago, and the cap is not on it.", stock: "digoxin" },
    counter: { what: "lastSeen", text: "A phone on the counter with three missed calls from the same number, all this morning." },
    kitchenCabinet: { what: null, text: "Tea, soup tins, a box of crackers.", stock: "teaSoupCrackers" },
  },

  // Fever for days, and a 24-year-old who cannot answer for herself. Nothing here says pneumonia.
  // What it says is how long this has been going on, which is the thing her family's account is
  // worth checking against.
  respArrest: {
    mirrorCabinet: { what: "medications", text: "Paracetamol and ibuprofen, both boxes open on the shelf and nearly through. Nothing prescription.", stock: "painkillers" },
    kitchenBin: { what: "medications", text: "Four blister cards pushed through, on top of the rest of the week." },
    diningTable: { what: "lastSeen", text: "A delivery from yesterday, the bag still stapled shut, and the receipt under it." },
    counter: { what: "lastSeen", text: "Her phone face up. The screen wakes: messages from this morning, none of them answered." },
    kitchenCabinet: { what: null, text: "Tea, a jar of honey, a box of lemon sachets.", stock: "teaHoneyLemon" },
  },

  // Tired and cold all the time. She says "no medications, haven't seen a doctor in a while", and
  // the drawer says otherwise: a bottle dispensed five months ago that is still nearly full. That
  // is not a contradiction of the scenario, it is a contradiction of her own account of herself,
  // which is what searching a room is for and what a patient who has quietly stopped a tablet
  // genuinely says. The bottle states what is printed on a bottle; what it means is still the
  // player's problem.
  hypothyroidSluggish: {
    dresser: { what: "medications", text: "Levothyroxine, ninety dispensed five months ago. The bottle is nearly full and there is no newer one behind it." },
    mirrorCabinet: { what: "medications", text: "A pharmacy bag at the back of the shelf, stapled shut, her name and a date on the label.", stock: "pharmacyBag" },
    diningTable: { what: "lastSeen", text: "A meal brought in and left with the lid still on, and a mug of tea gone cold beside it." },
    kitchenCabinet: { what: null, text: "Tins, a bag of flour, a half-used box of stock cubes.", stock: "tinsFlourStock" },
  },

  // Back pain, worse today, a couple of times a year. The room agrees with him, which is the point:
  // he says he took ibuprofen this morning and it barely touched it, and that is what is in the
  // cabinet. A call where the search turns up nothing alarming is a call worth having.
  chronicBackPain: {
    mirrorCabinet: { what: "medications", text: "Ibuprofen from the supermarket and a tube of gel squeezed from the middle. Both well used.", stock: "ibuprofenGel" },
    dresser: { what: "medications", text: "Cyclobenzaprine, thirty dispensed last year, nine left." },
    crate: { what: "treatment", text: "A heat pad plugged in beside the couch, the cord running under it, the dial at its highest setting." },
    kitchenCabinet: { what: null, text: "Shelves of tins and a jar of coffee.", stock: "tinsCoffee" },
  },

  // Known cancer, weeks of getting worse, acutely worse today. The pharmacy labels say where she is
  // being treated and roughly when, which is the half of her story the hospital will want and the
  // half her daughter is least likely to have right.
  pleuralEffusionCall: {
    mirrorCabinet: { what: "medications", text: "Ondansetron and oxycodone, both from an oncology pharmacy, dispensed three weeks ago.", stock: "oncology" },
    dresser: { what: "medications", text: "A short course of dexamethasone with two days punched out." },
    diningTable: { what: "lastSeen", text: "Food brought round and barely touched, pushed to the far side of the table." },
    kitchenCabinet: { what: null, text: "Tinned soup and crackers, most of it unopened.", stock: "soupCrackers" },
  },

  // A low reading on the son's own oximeter and a woman who says she did not need anyone called.
  // The room is five days of not coping, which is the case for taking her in that her appearance
  // is not going to make.
  covidPneumonia: {
    crate: { what: "treatment", text: "A fingertip oximeter on the arm of the chair, still in its box with the leaflet folded back." },
    mirrorCabinet: { what: "medications", text: "Paracetamol, a cough linctus, and one bottle with a pharmacy label on it: amlodipine, dispensed last month.", stock: "amlodipine" },
    kitchenCabinet: { what: "medications", text: "Three test kits on the shelf, two of them used and face up.", stock: "testKits" },
    diningTable: { what: "lastSeen", text: "Food half eaten and left, and a receipt from three days ago under the box." },
    kitchenBin: { what: null, text: "Tissues and packaging. Nothing with a label on it." },
  },

  // Belly pain and vomiting. An opioid bottle with nothing in the cabinet to go with it, and an old
  // operation on the discharge paper, are both worth saying out loud at the hospital.
  bowelObstruction: {
    mirrorCabinet: { what: "medications", text: "Oxycodone from a shoulder repair, dispensed in the spring and still half full. Nothing beside it for the constipation.", stock: "oldOxycodone" },
    dresser: { what: "medications", text: "An ondansetron packet with two of the eight gone." },
    diningTable: { what: "lastSeen", text: "A meal barely started and pushed away, and a bowl beside the chair." },
    kitchenCabinet: { what: null, text: "Shelves of tins and a bag of rice.", stock: "tinsRice" },
  },

  // A fall at home and an aide who has already helped her up. The aide tidied, too.
  firstDegreeAVBlock: {
    kitchenBin: { what: null, text: "A broken tumbler swept in on top of the packaging, the big pieces edge up.", sharps: true, sharp: "glass" },
  },

  // The three calls below are not staged by hand, but Medical Education Mode runs them in this flat
  // (call/scenario3d.js CASES). Each scenario says its patient takes insulin, so the sharps are the
  // ones that go with it, left out the way people who live alone with them leave them. They go on
  // the crate because no other free slot draws nothing of its own.
  severeHypoglycemiaFound: {
    crate: { what: "treatment", text: "An open box of pen needles on the crate, and a used one lying beside it with no cover on.", sharps: true, sharp: "penNeedle" },
    diningTable: { what: "lastSeen", text: "Dinner still in its box, not touched, and the receipt from this evening beside it." },
    kitchenBin: { what: null, text: "Packaging and peel. Nothing with a label on it." },
  },
  diabeticKetoacidosisCall: {
    crate: { what: "treatment", text: "A glucose meter on the crate, and used lancets loose all around it.", sharps: true, sharp: "lancet" },
    kitchenBin: { what: null, text: "Tissues and empty water bottles." },
  },
  maskedBleed: {
    crate: { what: "treatment", text: "A coffee jar half full of used insulin needles, no lid, and one on the crate that missed.", sharps: true },
    kitchenBin: { what: null, text: "Tea bags and a bread wrapper." },
  },
};

const dist = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
const centerOf = (r) => ({ x: (r.x0 + r.x1) / 2, z: (r.z0 + r.z1) / 2 });

/**
 * plan: ../world/walkUpPlan.js's own plan object. scenarioKey picks the clue rows.
 * note(text): a line for the observation feed. record(kind, extra): the call's own record, the
 * same one call/sceneUi.js writes findings to. crew(): how many pairs of hands are on the job.
 * handsFree(): whether the player's hands are empty enough to take hold of something.
 */
export function createApartmentSearch({ plan, scenarioKey = "od", note = () => {}, record = () => {},
  crew = () => 1, handsFree = () => true,
  // Where the scenario says this patient was found, and in what posture (call/scenario3d.js).
  // Defaults to the overdose call's own staging, which is what this flat was laid out around.
  staging = { room: "bathroom", posture: "supine" },
  // The patient's rig ("a" or "b"): the two do not have the same hip height.
  build = "a",
  // The patient's child or elderly body profile, so placement and floor fit follow the smaller body.
  profile = null,
  // Called when the crew's hands go into a place, before anything about it is said. What happens
  // to a hand that finds a loose needle is the call's business (call/scenePpe.js), not this
  // layer's: all this knows is that the hands went in and whether the clue says there is one.
  onHandsInto = () => {} } = {}) {
  const clues = CLUES[scenarioKey] ?? {};
  // A live copy of the plan's pieces: shoving one moves this copy, never the plan.
  const pieces = plan.props.map((q) => ({ ...q, x0: q.x, z0: q.z }));
  const byId = new Map(pieces.map((q) => [q.id, q]));
  const opened = new Set();     // cabinets and drawers standing open
  const searched = new Set();   // places already gone through
  const seen = new Set();       // things already taken in by eye
  const found = [];             // what the search turned up, in order
  const openDoors = new Set();
  const gazing = new Map();
  let shoveJob = null;          // { id, dirX, dirZ, moved }
  let searchJob = null;         // { slot, left, at }
  let dragJob = null;           // { to, left, path }
  const size = bodyMetrics(profile);
  const bodyLength = BODY_L * size.heightScale, bodyWidth = BODY_W * size.widthScale;
  // Where the body is, from the scenario's own room and posture rather than always the bathroom
  // floor: of the fifteen calls written for this flat, one is found there. world/walkUpPosture.js
  // works out the point and the facing; onFloor is what decides whether there is anything to drag
  // them off, so a patient already sitting on a sofa is not offered it.
  const staged = walkUpPosture(plan, staging, build, profile);
  const patient = { local: { x: staged.x, z: staged.z }, floor: staged.floor, yaw: staged.yaw,
    onFloor: staged.onFloor, posture: staging.posture, up: staged.up, lying: staged.lying,
    piece: staged.piece };
  // Which room they are in is derived from where they are lying, never set: dragging them changes it.
  Object.defineProperty(patient, "room", { get: () => nameOfPoint(patient.local, patient.floor), enumerable: true });

  const liveProps = () => pieces;
  /** The pieces plus any door leaf standing open, which is as solid as a table. */
  const withLeaves = (floor) => [...pieces, ...leafProps(plan, openDoors).filter((q) => q.floor === floor)];
  const no = (why) => ({ ok: false, why });
  const yes = { ok: true, why: "" };

  // ---- looking -----------------------------------------------------------------------------
  /**
   * The crosshair is resting on this piece. Once an eye has been on it long enough it is taken in,
   * once, and what is plainly visible about it goes in the feed. Nothing is highlighted and nothing
   * is announced: a thing nobody looks at stays unknown.
   */
  function gaze(id, dt) {
    if (!id) { gazing.clear(); return null; }
    const q = byId.get(id);
    if (!q || seen.has(id)) return null;
    const t = (gazing.get(id) ?? 0) + dt;
    gazing.set(id, t);
    if (t < GAZE_S) return null;
    seen.add(id);
    if (q.look) note(q.look);
    return q.look ?? null;
  }

  // ---- opening and searching ----------------------------------------------------------------
  const isOpen = (id) => opened.has(id);
  function openPiece(id) {
    const q = byId.get(id);
    if (!q?.openable) return no("There is nothing to open.");
    if (opened.has(id)) { opened.delete(id); return yes; }
    opened.add(id);
    return yes;
  }

  /**
   * Go through a place with both hands. It takes time, and what turns up is whatever the scenario
   * put there, which may be nothing. A find reaches the call's record as a finding, the same way a
   * pupil check does, so the handoff and the debrief can only use what was actually turned up.
   */
  function search(id) {
    const q = byId.get(id);
    const slot = q?.search?.slot ?? (id === "bathroomFloor" ? "bathroomFloor" : null);
    if (!slot) return no("There is nothing in it to go through.");
    if (searched.has(slot)) return no("You have been through it already.");
    if (!handsFree()) return no("Your hands are full.");
    if (q?.openable && !opened.has(id)) return no("It is shut.");
    if (searchJob) return no("You are already going through something.");
    searchJob = { slot, left: SEARCH_S, id };
    return yes;
  }
  function finishSearch() {
    const { slot, id } = searchJob;
    searchJob = null;
    searched.add(slot);
    const clue = clues[slot];
    // The hands are in it at the moment it is found, which is when a needle in it finds them.
    // Said before the clue, because that is the order it happens in.
    // bathroomFloor is the one slot with no piece of its own (search() special-cases it the same
    // way), and its name is the room, so take it from there rather than from where the patient
    // happens to be lying by then.
    const q = byId.get(id);
    onHandsInto({ slot, sharps: !!clue?.sharps, ...(clue?.sharp && { sharp: clue.sharp }), room: q?.room ?? (slot === "bathroomFloor" ? "hall" : null) });
    if (!clue) { note("Nothing in there worth anything."); return null; }
    note(clue.text);
    if (clue.what) {
      found.push({ slot, ...clue });
      record("finding", { what: `scene:${clue.what}`, text: clue.text });
      if (clue.sharps) record("hazard", { what: "sharps", text: clue.text });
    }
    return clue;
  }

  // ---- shoving furniture ----------------------------------------------------------------------
  /** What the crew can shift between them. */
  const shoveLimit = () => (crew() >= 2 ? SHOVE_TWO_KG : SHOVE_ONE_KG);

  function startShove(id) {
    const q = byId.get(id);
    if (!q) return no("Nothing there.");
    if (!q.mass) return no("It is not going anywhere: it is plumbed in.");
    if (!handsFree()) return no("Your hands are full.");
    if (q.mass > shoveLimit()) {
      return no(crew() >= 2 ? "Even the two of you cannot shift it." : "You cannot shift it on your own.");
    }
    shoveJob = { id, moved: 0 };
    return yes;
  }
  const endShove = () => { const j = shoveJob; shoveJob = null; return j; };

  /**
   * Push the piece the way the crew is leaning, this frame. It goes until it runs into something
   * that is actually there: a wall, another piece, the open stairwell. Heavier goes slower.
   */
  function shove(dt, dirX, dirZ) {
    if (!shoveJob) return 0;
    const q = byId.get(shoveJob.id);
    const len = Math.hypot(dirX, dirZ);
    if (!len) return 0;
    const speed = SHOVE_MPS * Math.max(0.3, 1 - q.mass / (shoveLimit() * 1.6));
    const step = speed * dt;
    const nx = q.x + (dirX / len) * step, nz = q.z + (dirZ / len) * step;
    const floor = q.floor ?? plan.unitFloor;
    const others = pieces.filter((o) => o !== q);
    if (!fits(q, nx, nz, floor, others)) return 0;
    q.x = nx; q.z = nz;
    shoveJob.moved += step;
    return step;
  }

  /** Would this piece stand clear here? Its own footprint against the walls and everything else. */
  function fits(q, x, z, floor, others) {
    const r = { x0: x - q.w / 2, x1: x + q.w / 2, z0: z - q.d / 2, z1: z + q.d / 2 };
    const pad = 0.02;
    if (Math.abs(r.x0) > plan.X - 0.08 || Math.abs(r.x1) > plan.X - 0.08) return false;
    if (Math.abs(r.z0) > plan.Z - 0.08 || Math.abs(r.z1) > plan.Z - 0.08) return false;
    // The corners and the middle of each edge have to be on floor that exists.
    const pts = [[r.x0 + pad, r.z0 + pad], [r.x1 - pad, r.z0 + pad], [r.x0 + pad, r.z1 - pad], [r.x1 - pad, r.z1 - pad],
      [x, r.z0 + pad], [x, r.z1 - pad], [r.x0 + pad, z], [r.x1 - pad, z]];
    for (const [px, pz] of pts) if (!freeAt(plan, floor, px, pz, 0.02, others, STEP_OVER_H)) return false;
    return true;
  }

  // ---- the floor beside the patient ------------------------------------------------------------
  /**
   * Which of the four stations round a patient lying at `at` are clear floor: the head, the feet,
   * and either side. The partner cannot work from a station that is not there, and a stair chair
   * cannot be set down in one.
   */
  function freeStations(at = patient.local, yaw = patient.yaw, floor = patient.floor) {
    const c = Math.cos(yaw), s = Math.sin(yaw);
    const along = (d, across) => ({ x: at.x + c * d - s * across, z: at.z + s * d + c * across });
    const half = bodyLength / 2, side = bodyWidth / 2 + KNEEL_W / 2;
    const spots = {
      head: along(half + KNEEL_D / 2, 0), feet: along(-(half + KNEEL_D / 2), 0),
      left: along(0, -side), right: along(0, side),
    };
    const out = [];
    for (const [name, p] of Object.entries(spots)) {
      // A kneeling rescuer is a 0.6 by 0.9 patch: four probes across it, not one.
      const w = name === "head" || name === "feet" ? KNEEL_W : KNEEL_D;
      const d = name === "head" || name === "feet" ? KNEEL_D : KNEEL_W;
      let ok = true;
      for (const dx of [-w / 4, w / 4]) for (const dz of [-d / 4, d / 4]) {
        const q = { x: p.x + c * dz - s * dx, z: p.z + s * dz + c * dx };
        if (!freeAt(plan, floor, q.x, q.z, 0.12, pieces, STEP_OVER_H)) ok = false;
      }
      if (ok) out.push(name);
    }
    return out;
  }

  /**
   * Would a supine adult lie clear here, head along `yaw`? The body's own 1.9 by 0.55 m, probed
   * along its length, not a disc.
   * `clears` is how tall a thing has to be before it is in the way, and the default is a walker's:
   * a mattress on the floor is something you step over. Pass 0 to ask for bare floor instead,
   * which is the question lowerSpot has to ask, because laying a body on the mattress it is
   * already on is not getting it onto the floor.
   */
  function bodyFits(at = patient.local, yaw = patient.yaw, floor = patient.floor, clears = STEP_OVER_H) {
    const c = Math.cos(yaw), s = Math.sin(yaw);
    for (let d = -bodyLength / 2 + 0.12; d <= bodyLength / 2 - 0.12 + 1e-9; d += 0.2) {
      const q = { x: at.x + c * d, z: at.z + s * d };
      if (!freeAt(plan, floor, q.x, q.z, bodyWidth / 2, pieces, clears)) return false;
    }
    return true;
  }

  /** Is there room to work on somebody here? Two sets of hands need two stations, one of them the head. */
  const roomToWork = (at = patient.local, yaw = patient.yaw, floor = patient.floor) => {
    if (!bodyFits(at, yaw, floor)) return false;
    const f = freeStations(at, yaw, floor);
    return f.includes("head") && f.length >= 2;
  };

  // ---- moving the patient ------------------------------------------------------------------------
  /**
   * Pull the patient along the floor to `to` (a point in the building's local frame). There has to
   * be a way through wide enough for a body and the people holding it, and floor at the far end to
   * put them down on. It takes real time, and the engine keeps running while it does.
   */
  function startDragOk(to, floor = patient.floor, yaw = to?.yaw ?? patient.yaw) {
    if (dragJob) return no("You are already moving them.");
    if (!handsFree()) return no("Your hands are full.");
    if (!patient.onFloor) return no("They are not on the floor yet.");
    if (!to) return no("Nowhere to put them.");
    if (floor !== patient.floor) return no("Not up or down the stairs by hand.");
    if (!bodyFits(to, yaw, floor)) return no("There is no floor to put them down on.");
    if (!connectedNear(plan, floor, patient.local, to, 0.4, { r: DRAG_PATH_R, props: withLeaves(floor), clears: STEP_OVER_H })) {
      return no("Nothing is going through there without moving something first.");
    }
    return yes;
  }
  /**
   * Where the crew could put somebody down: free floor with room to kneel at the head and at
   * least one side, nearest the middle of each room. Scanned off the floor as it stands, so
   * shoving a table changes the answer.
   */
  function workSpotsIn(floor = plan.unitFloor, { cell = 0.1 } = {}) {
    const out = [];
    for (const name of ["living", "bedroom", "nook", "kitchen", "bathroom"]) {
      const rect = plan.rects[name];
      if (!rect || rect.x0 === undefined) continue;
      const c = centerOf(rect);
      let best = null, bestD = Infinity;
      for (let x = rect.x0 + 0.5; x <= rect.x1 - 0.5; x += cell) {
        for (let z = rect.z0 + 0.5; z <= rect.z1 - 0.5; z += cell) {
          const d = (x - c.x) ** 2 + (z - c.z) ** 2;
          if (d >= bestD) continue;
          for (const yaw of [0, Math.PI / 2]) {
            if (!roomToWork({ x, z }, yaw, floor)) continue;
            best = { room: name, x: Math.round(x * 100) / 100, z: Math.round(z * 100) / 100, yaw, stations: freeStations({ x, z }, yaw, floor).length };
            bestD = d; break;
          }
        }
      }
      if (best) out.push(best);
    }
    return out;
  }

  // ---- getting them off the furniture --------------------------------------------------------
  /**
   * How long two people take to get a limp adult off a sofa or a bed and flat on the floor.
   * [A] a few seconds of lifting, not the half-minute a drag down a hallway takes.
   */
  const LOWER_S = 7;
  /**
   * Where a patient sitting or lying on a piece of furniture can be laid out flat. Tried in front
   * of them first and then further out, lying across their facing before along it, because across
   * is parallel to the sofa or bed they are coming off and wants less room in front of it.
   * Returns null when nothing fits, which is a real answer: something has to be shoved first.
   */
  function lowerSpot() {
    // Scanned off the floor as it stands rather than guessed at from where they are sitting: the
    // same scan workSpots uses, so a spot is somewhere a body fits AND somebody can kneel at the
    // head and a side, and shoving the coffee table out of the way changes the answer.
    // Bare floor, not steppable floor: laying a body back down on the mattress it is already on
    // is not getting it onto the floor.
    const room = nameOfPoint(patient.local, patient.floor);
    const spots = workSpotsIn(patient.floor).filter((sp) => bodyFits(sp, sp.yaw, patient.floor, 0));
    const near = (a, b) => (a.x - patient.local.x) ** 2 + (a.z - patient.local.z) ** 2
      - ((b.x - patient.local.x) ** 2 + (b.z - patient.local.z) ** 2);
    // Their own room first, because carrying somebody through a doorway is not lowering them.
    const here = spots.filter((sp) => sp.room === room).sort(near);
    return here[0] ?? spots.sort(near)[0] ?? null;
  }
  // Sat forward (call/exam.js sitForward): the same body, sitting. What they were lying like is held
  // here so laying them back is exact, and so a lift or a drag starts from them lying.
  let laidAs = null;
  /** `to` is the sitting posture the exam moved them to. Someone on the floor sits where they lie. */
  function sitUp(to) {
    if (!patient.lying || dragJob) return;
    const { local, yaw, up, posture } = patient;
    laidAs = { local, yaw, up, posture };
    if (patient.onFloor) {
      // Lying, `local` is the middle of the body and `yaw` is in the floor's own convention
      // (walkUpPosture.js bodyRoot). Sitting, `local` is the hips and `yaw` is the renderer's, facing
      // the way their feet were.
      const hip = hipHeightFor(HIP[build] ?? HIP.a, profile), turn = Math.PI / 2 - yaw;
      const along = hip - statureFor(STATURE[build] ?? STATURE.a, profile) / 2;
      patient.local = { x: local.x + Math.sin(turn) * along, z: local.z + Math.cos(turn) * along };
      patient.yaw = turn;
      patient.up = size.bodyHalf - hip;
      patient.posture = "floorSit";
    } else {
      const s = walkUpPosture(plan, { room: staging.room, posture: to }, build, profile);
      patient.local = { x: s.x, z: s.z };
      patient.yaw = s.yaw;
      patient.up = s.up;
      patient.posture = to;
    }
    patient.lying = false;
  }
  function layBack() {
    if (!laidAs) return;
    Object.assign(patient, laidAs, { lying: true });
    laidAs = null;
  }
  function lowerOk() {
    if (patient.onFloor) return no("They are already on the floor.");
    if (dragJob) return no("You are already moving them.");
    if (!handsFree()) return no("Your hands are full.");
    if (crew() < 2) return no("Not on your own.");
    const to = lowerSpot();
    if (!to) return no("There is nowhere in here with floor enough to lay them on.");
    // Where the floor is in another room they have to be carried to it, so the way has to be open:
    // the same route check a drag along the floor makes, and the same reason back when it is not.
    if (nameOfPoint(to, patient.floor) !== nameOfPoint(patient.local, patient.floor)
      && !connectedNear(plan, patient.floor, patient.local, to, 0.4,
        { r: DRAG_PATH_R, props: withLeaves(patient.floor), clears: STEP_OVER_H })) {
      return no("Nothing is going through there without moving something first.");
    }
    return yes;
  }
  /** What the ring calls it, which depends on whether the floor is in the room they are in. */
  function lowerLabel() {
    const to = lowerSpot();
    if (!to) return "Lay them flat on the floor";
    const where = nameOfPoint(to, patient.floor);
    if (where === nameOfPoint(patient.local, patient.floor)) return "Lay them flat on the floor";
    return `Carry them to the ${where === "living" ? "living room" : where} floor`;
  }
  /**
   * Get them off whatever they are on and flat on the floor. LOWER_S for the lift itself plus the
   * walk, at the same two-person speed a drag along the floor runs at, because that is the same
   * two people carrying the same body.
   */
  function lower() {
    const ok = lowerOk();
    if (ok.why) return ok;
    layBack();
    const to = lowerSpot();
    const secs = LOWER_S + dist(patient.local, to) / DRAG_TWO_MPS;
    dragJob = { to: { x: to.x, z: to.z }, yaw: to.yaw, left: secs, from: { ...patient.local },
      total: secs, lowering: true };
    record("procedure", { id: "lowerPatient", to: nameOfPoint(to, patient.floor) });
    note("The two of you get them off and down onto the floor.");
    return yes;
  }

  function startDrag(to, floor = patient.floor, yaw = to.yaw ?? patient.yaw) {
    const ok = startDragOk(to, floor, yaw);
    if (ok.why) return ok;
    layBack();
    const d = dist(patient.local, to);
    const speed = crew() >= 2 ? DRAG_TWO_MPS : DRAG_ONE_MPS;
    dragJob = { to: { x: to.x, z: to.z }, yaw, left: d / speed, from: { ...patient.local }, total: d / speed };
    record("procedure", { id: "movePatient", to: nameOfPoint(to, floor) });
    note(crew() >= 2 ? "The two of you take him under the arms and at the knees." : "You take him under the arms on your own and start to pull.");
    return yes;
  }

  /** Which room a point is in, for the record and the log. */
  function nameOfPoint(p, floor = plan.unitFloor) {
    // Rooms before the shells that contain them, or everything in the unit reads as "unit".
    const order = ["kitchen", "bathroom", "living", "nook", "bedroom", "closet", "landing", "hall",
      "half", "core", "neighbor", "unit"];
    for (const name of order) {
      const rect = plan.rects[name];
      if (!rect || rect.x0 === undefined) continue;
      if (p.x >= rect.x0 && p.x <= rect.x1 && p.z >= rect.z0 && p.z <= rect.z1) return name;
    }
    return floor === 0 ? "the entry" : "the landing";
  }

  // ---- doors ---------------------------------------------------------------------------------
  function setDoor(id, open) {
    const d = plan.doors.find((x) => x.id === id);
    if (!d) return no("No such door.");
    if (d.locked) return no("It is locked.");
    if (open) openDoors.add(id); else openDoors.delete(id);
    return yes;
  }

  /**
   * One frame. `dir` is the way the crew is leaning while they shove, in the building's own frame.
   */
  function update(dt, { dirX = 0, dirZ = 0 } = {}) {
    if (searchJob) {
      searchJob.left -= dt;
      if (searchJob.left <= 0) finishSearch();
    }
    if (shoveJob) shove(dt, dirX, dirZ);
    if (dragJob) {
      dragJob.left -= dt;
      const k = Math.max(0, Math.min(1, 1 - dragJob.left / dragJob.total));
      patient.local = { x: dragJob.from.x + (dragJob.to.x - dragJob.from.x) * k,
        z: dragJob.from.z + (dragJob.to.z - dragJob.from.z) * k };
      if (dragJob.left <= 0) {
        patient.yaw = dragJob.yaw;
        const where = nameOfPoint(patient.local, patient.floor);
        const lowering = dragJob.lowering;
        dragJob = null;
        // Off the furniture or along the floor, they end up flat on it either way, which is what
        // startDragOk and the scene's own menu read to decide what can be done with them next.
        patient.onFloor = true;
        patient.lying = true;
        patient.up = size.bodyHalf;
        patient.posture = "supine";
        const place = where === "living" ? "living room" : where;
        if (lowering) {
          record("finding", { what: "scene:lowered", text: `Laid flat on the floor in the ${place}.` });
        } else {
          note(`He is down on the floor in the ${place}.`);
          record("finding", { what: "scene:moved", text: `Moved onto the floor in the ${place}.` });
        }
      }
    }
  }

  /** Ring entries for the piece under the crosshair, or none. */
  function entriesFor(id, atLocal) {
    const q = byId.get(id);
    if (!q) return [];
    const out = [];
    const reach = atLocal ? dist(atLocal, { x: q.x, z: q.z }) <= 1.5 : true;
    if (!reach) return [{ id: `prop_far_${id}`, label: "Out of reach", disabled: () => true, reason: "Step up to it." }];
    if (q.openable) {
      out.push({ id: `prop_open_${id}`, label: () => (isOpen(id) ? "Close it" : "Open it"), run: () => openPiece(id) });
    }
    if (q.search) {
      out.push({ id: `prop_search_${id}`, label: "Go through it",
        disabled: () => !!searchOk(id).why, reason: () => searchOk(id).why,
        run: () => { const r = search(id); if (r.why) note(r.why); } });
    }
    if (q.mass) {
      out.push({ id: `prop_push_${id}`, label: "Take hold of it and push",
        disabled: () => !!startShoveOk(id).why, reason: () => startShoveOk(id).why,
        run: () => { const r = startShove(id); if (r.why) note(r.why); } });
    }
    return out;
  }
  /** The same refusals the actions give, without doing anything, so the ring can show the reason. */
  function searchOk(id) {
    const q = byId.get(id);
    const slot = q?.search?.slot;
    if (!slot) return no("There is nothing in it to go through.");
    if (searched.has(slot)) return no("You have been through it already.");
    if (!handsFree()) return no("Your hands are full.");
    if (q.openable && !opened.has(id)) return no("It is shut.");
    return yes;
  }
  function startShoveOk(id) {
    const q = byId.get(id);
    if (!q?.mass) return no("It is not going anywhere.");
    if (!handsFree()) return no("Your hands are full.");
    if (q.mass > shoveLimit()) return no(crew() >= 2 ? "Even the two of you cannot shift it." : "You cannot shift it on your own.");
    return yes;
  }

  return {
    props: liveProps, piece: (id) => byId.get(id), plan,
    gaze, openPiece, isOpen, search, searchOk, searched: () => [...searched], found: () => found.slice(),
    startShove, startShoveOk, shove, endShove, get shoving() { return shoveJob?.id ?? null; },
    freeStations, roomToWork, bodyFits, startDrag, startDragOk, get dragging() { return !!dragJob; },
    lower, lowerOk, lowerSpot, lowerLabel, sitUp, layBack,
    /** A piece's name in plain words, for whatever is naming what the crosshair is on. */
    label: (id) => byId.get(id)?.name ?? String(id).replace(/([a-z])([A-Z])/g, "$1 $2").toLowerCase(),
    patient, nameOfPoint, setDoor, doorOpen: (id) => openDoors.has(id), openDoorIds: () => new Set(openDoors),
    /**
     * This scenario's own clue row for a slot, or null. The scene reads it to decide whether a clue
     * prop belongs in this call at all (world/walkUpPropModels.js clueShows), because the props are
     * keyed by slot and the rows are keyed by scenario.
     */
    clueAt: (slot) => clues[slot] ?? null,
    entriesFor, update,
    /** For the check: the floor a storey sits at. */
    floorY,
    /**
     * Where the crew could put somebody down: free floor with room to kneel at the head and at
     * least one side. Scanned off the floor as it stands, so shoving a table changes the answer.
     */
    workSpots: workSpotsIn,
    /** For the check: how much of this storey the crew can walk. */
    walkableCells: (floor, from) => reachable(plan, floor, from, { props: pieces }).cells.size,
  };
}
