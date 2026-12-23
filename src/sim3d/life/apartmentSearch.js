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
// - A nitrile glove is not a barrier to a needle. What it changes is the blood the needle carries
//   through: Bennett and Howard (J Am Coll Surg 1994) measured a 46 to 86% drop for a solid suture
//   needle, which does not transfer to a hollow syringe needle carrying blood in its lumen, so the
//   reduction here is smaller and estimated. The chance of a stick per reach is a game setting. [A, G]

import { freeAt, reachable, connectedNear, STEP_OVER_H, floorY, leafProps } from "../world/walkUpPlan.js";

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
 * Putting a bare or gloved hand into a place that holds an uncapped needle. The chance of a stick
 * per reach has no published figure (EMS surveys report sticks per worker per year, not per
 * search), so this is a game setting chosen to make the lesson land: do not sweep a hand across a
 * floor where you can see a syringe. [G]
 */
export const STICK_CHANCE = 0.35;
/**
 * A glove does not stop a needle, and nothing here pretends it does: the chance of a stick is the
 * same either way. What a glove changes is how much blood arrives with it, because the needle wipes
 * on the way through. Bennett and Howard (J Am Coll Surg 1994) measured a 46 to 86% drop in the
 * blood a SUTURE needle carried through a glove, but a syringe needle is hollow and holds its blood
 * inside the lumen where a glove cannot reach it, so that figure does not transfer and this is a
 * smaller, estimated reduction. [A]
 */
export const GLOVE_INOCULUM_DROP = 0.25;

/**
 * Per scenario: what is in or on each searchable place. `what` is the kind of finding, which is
 * what reaches the call's record; `text` is what the crew can see with their own eyes. A place with
 * no row holds nothing worth reporting, which is why searching is not a guaranteed answer.
 */
export const CLUES = {
  od: {
    // The scenario's own impression already says there is a needle on the tile. This is where.
    bathroomFloor: { what: "paraphernalia", text: "A syringe on the tile by his hip, the plunger down, the cap nowhere.", sharps: true },
    mirrorCabinet: { what: "medications", text: "A pharmacy bottle in his name: oxycodone 5 mg, sixty dispensed eleven days ago. Four left." },
    coffeeTable: { what: "paraphernalia", text: "A bent spoon, a lighter and a square of torn foil, pushed under the edge of the table." },
    kitchenBin: { what: "paraphernalia", text: "Take-out boxes, and under them an empty blister card with the foil pushed through." },
    backpack: { what: "medications", text: "A blue inhaler and a folded hospital discharge paper from two weeks ago." },
    dresser: { what: "medications", text: "A prescription bottle with somebody else's name on it. Empty." },
    diningTable: { what: "lastSeen", text: "A delivery receipt printed at 6:48 PM, and the food still in the box beside it." },
    counter: { what: "lastSeen", text: "His phone face down. The screen wakes: a missed call at 7:12 PM and messages nobody answered." },
    kitchenCabinet: { what: null, text: "Cough syrup, a pack of antihistamines, half a box of tea. Nothing else." },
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
  crew = () => 1, handsFree = () => true, gloved = () => false, roll = Math.random } = {}) {
  const clues = CLUES[scenarioKey] ?? {};
  // A live copy of the plan's pieces: shoving one moves this copy, never the plan.
  const pieces = plan.props.map((q) => ({ ...q, x0: q.x, z0: q.z }));
  const byId = new Map(pieces.map((q) => [q.id, q]));
  const opened = new Set();     // cabinets and drawers standing open
  const searched = new Set();   // places already gone through
  const seen = new Set();       // things already taken in by eye
  const stuck = new Set();      // places that have already drawn blood
  const found = [];             // what the search turned up, in order
  const openDoors = new Set();
  const gazing = new Map();
  let shoveJob = null;          // { id, dirX, dirZ, moved }
  let searchJob = null;         // { slot, left, at }
  let dragJob = null;           // { to, left, path }
  // The bathroom is 1.7 m across and 2.1 m deep, so a body on that floor lies along z, not across it.
  const patient = { local: { ...plan.rooms.bathroom }, floor: plan.unitFloor, yaw: Math.PI / 2, onFloor: true };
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
    const { slot } = searchJob;
    searchJob = null;
    searched.add(slot);
    const clue = clues[slot];
    if (!clue) { note("Nothing in there worth anything."); return null; }
    note(clue.text);
    if (clue.what) {
      found.push({ slot, ...clue });
      record("finding", { what: `scene:${clue.what}`, text: clue.text });
      if (clue.sharps) {
        record("hazard", { what: "sharps", text: clue.text });
        stick(slot);
      }
    }
    return clue;
  }

  /**
   * A hand has just gone into a place with an uncapped needle in it. Whether it finds the needle is
   * a roll, and gloves do not change that roll: a nitrile glove is no barrier to a needle. What
   * gloves change is the exposure, because the needle wipes on the way through. The stick reaches
   * the call's record as its own kind, so the shift score can see that somebody got hurt on this
   * scene (shift/shiftScore.js), which it otherwise cannot.
   */
  function stick(slot) {
    if (stuck.has(slot) || roll() >= STICK_CHANCE) return false;
    stuck.add(slot);
    const g = gloved();
    note(g ? "A sting through the glove on the side of your finger. The needle got you."
      : "A sting in the side of your finger. Bare hand, and the needle got you.");
    record("exposure", { what: "needlestick", gloved: g,
      inoculum: Number((1 - (g ? GLOVE_INOCULUM_DROP : 0)).toFixed(2)),
      text: g ? "Needlestick through a glove while searching." : "Needlestick, bare-handed, while searching." });
    return true;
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
    const half = BODY_L / 2, side = BODY_W / 2 + KNEEL_W / 2;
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

  /** Would a supine adult lie clear here, head along `yaw`? The body's own 1.9 by 0.55 m, probed
   *  along its length, not a disc. */
  function bodyFits(at = patient.local, yaw = patient.yaw, floor = patient.floor) {
    const c = Math.cos(yaw), s = Math.sin(yaw);
    for (let d = -BODY_L / 2 + 0.12; d <= BODY_L / 2 - 0.12 + 1e-9; d += 0.2) {
      const q = { x: at.x + c * d, z: at.z + s * d };
      if (!freeAt(plan, floor, q.x, q.z, BODY_W / 2, pieces, STEP_OVER_H)) return false;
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
    if (!to) return no("Nowhere to put them.");
    if (floor !== patient.floor) return no("Not up or down the stairs by hand.");
    if (!bodyFits(to, yaw, floor)) return no("There is no floor to put them down on.");
    if (!connectedNear(plan, floor, patient.local, to, 0.4, { r: DRAG_PATH_R, props: withLeaves(floor), clears: STEP_OVER_H })) {
      return no("Nothing is going through there without moving something first.");
    }
    return yes;
  }
  function startDrag(to, floor = patient.floor, yaw = to.yaw ?? patient.yaw) {
    const ok = startDragOk(to, floor, yaw);
    if (ok.why) return ok;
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
        dragJob = null;
        patient.onFloor = true;
        note(`He is down on the floor in the ${where === "living" ? "living room" : where}.`);
        record("finding", { what: "scene:moved", text: `Moved onto the floor in the ${where === "living" ? "living room" : where}.` });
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
    /** A piece's name in plain words, for whatever is naming what the crosshair is on. */
    label: (id) => byId.get(id)?.name ?? String(id).replace(/([a-z])([A-Z])/g, "$1 $2").toLowerCase(),
    /** For the check: the places that have stuck somebody. */
    stuck: () => [...stuck],
    patient, nameOfPoint, setDoor, doorOpen: (id) => openDoors.has(id), openDoorIds: () => new Set(openDoors),
    entriesFor, update,
    /** For the check: the floor a storey sits at. */
    floorY,
    /**
     * Where the crew could put somebody down: free floor with room to kneel at the head and at
     * least one side. Scanned off the floor as it stands, so shoving a table changes the answer.
     */
    workSpots(floor = plan.unitFloor, { cell = 0.1 } = {}) {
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
    },
    /** For the check: how much of this storey the crew can walk. */
    walkableCells: (floor, from) => reachable(plan, floor, from, { props: pieces }).cells.size,
  };
}
