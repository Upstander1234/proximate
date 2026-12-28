// bayMove.js: the player's side of the cot-to-bed move at the receiving bay. call/edBay.js holds the rules
// (the bed, its rails, who has hands, how hard the slide is) and call/transport.js holds the handoff and the
// clear; neither had anything in the scene that used them. This is the glue: the menu entries, the bed's travel
// each frame, and telling the transport when the patient is across. It decides nothing: every refusal is
// the rule's own sentence. Pure (no Babylon), so node can run it with stand-ins.
import { createBedTransfer, BED_STEP } from "./edBay.js";
import { bayQuestions, bayVoiceLines } from "./edStaffTalk.js";
import { HEIGHTS } from "../equipment/stretcher.js";

/** The cot's mattress is this much above its deck (tools/blender/stretcher.py: the pad is 70 mm). */
export const COT_PAD = 0.07;
/** One press of raise or lower moves the bed this far: two of the bed's own 5 cm steps. [no anchor] */
export const BED_PRESS = 2 * BED_STEP;
/** The cot counts as alongside the bed when their centres are this close, meters. [no anchor; the bay puts the bed 1.1 m beside where the cot comes off] */
export const ALONGSIDE_M = 1.6;

/**
 * transport: createTransport. cot: the stretcher (equipment/stretcher.js createStretcher, with its .state). cotPos / bedPos: () => { x, z }.
 * crew: () => the crew list (edBay.js crewAtBed). say: puts a line in the call log. now: () => seconds.
 * weightKg: () => the patient's weight. onBed: called once when the patient is across.
 */
export function createBayMove({ transport, cot, cotPos, bedPos, crew = () => 2, say = () => {}, now = () => 0, weightKg = () => 80, onBed = () => {} }) {
  let tr = null, reported = false, ease = null;
  const staff = [];

  function transfer() {
    const bay = transport.bay;
    if (!bay) return null;
    if (!tr) {
      tr = createBedTransfer({
        cot, bed: bay.bed, staff, crew,
        alongside: () => { const a = cotPos(), b = bedPos(); return Math.hypot(a.x - b.x, a.z - b.z) < ALONGSIDE_M; },
        on: (kind, info) => {
          if (kind !== "slideStart") return;
          ease = info.ease;
          say(`You and the team start the slide across. About ${Math.round(info.seconds)} seconds.`);
        },
      });
      // From here the transport will not let the crew clear with the patient still on our cot (transport.js clear).
      transport.attachBedTransfer(tr);
    }
    // whoever is standing in the bay now, in place, so the transfer reads the live list
    staff.splice(0, staff.length, ...transport.staffNow(now()));
    return tr;
  }

  const bed = () => transport.bay?.bed ?? null;

  function raise(dir) {
    const b = bed();
    if (!b) return false;
    if (!b.moveTo(b.height + dir * BED_PRESS)) { say(dir > 0 ? "The bed is as high as it goes." : "The bed is as low as it goes."); return false; }
    say(dir > 0 ? "You raise the bed." : "You lower the bed.");
    return true;
  }
  function rails() {
    const b = bed();
    if (!b) return false;
    const up = b.state.rails === "up";
    b.setRails(!up);
    say(up ? "You drop the bed's rails." : "You put the bed's rails up.");
    return true;
  }
  function slide() {
    const t = transfer();
    if (!t) return false;
    const top = HEIGHTS[cot.state.heightIndex] + COT_PAD;
    const r = t.begin({ cotTop: top, weightKg: weightKg() });
    if (!r.ok) { say(r.why); return false; }
    return true;
  }

  return {
    /** Menu entries for a player standing at the bay's bed. */
    entries() {
      const b = bed();
      if (!b || b.state.patient) return [];
      const t = transfer();
      return [
        { id: "bed_up", label: "Raise the bed", run: () => raise(1) },
        { id: "bed_down", label: "Lower the bed", run: () => raise(-1) },
        { id: "bed_rails", label: () => (b.state.rails === "up" ? "Drop the bed's rails" : "Put the bed's rails up"), run: rails },
        { id: "bed_slide", label: "Slide the patient across", disabled: () => !!t?.state.moving, reason: "Already moving.", run: slide },
      ];
    },
    /** Every frame. Returns true once, on the frame the patient arrives on the bed. */
    update(dt) {
      const b = bed();
      if (!b) return false;
      b.update(dt);
      if (!tr) transfer();   // attached as soon as there is a bay, not when the menu is first opened
      if (!tr) return false;
      tr.update(dt);
      if (tr.state.done && !reported) {
        reported = true;
        transport.patientToBed(now());
        // A move the team strained through gets a word from whoever had the sheet (edStaffTalk.js).
        for (const line of bayVoiceLines(bayQuestions({ ease, staff }))) say(line);
        onBed();
        return true;
      }
      return false;
    },
    get moving() { return !!tr?.state.moving; },
    get done() { return reported; },
  };
}
