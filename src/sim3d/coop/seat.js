// seat.js: what co-op does inside a running 3D call (game/call3d.js). Each player's own browser
// draws the whole scene. The other player is shown as the figure in the partner's place, and the
// doors either one opens or shuts move for both. The host drives, and the host's patient is the
// one that counts: the guest's copy does not run its own physiology, it shows what the host's shows.
//
// The call itself is shared too (./shared.js): the host's call phase and times, care state, patient
// position, live vitals and new call feed lines go out with the pose stream, so both players read
// the same call. Not shared yet (WISHLIST.md): the bags, monitor and cot, patient care by the
// guest, traffic.
import { PhysicsMotionType, Quaternion, Vector3 } from "@babylonjs/core";
import { WALK_CYCLE_M } from "../people/clipPose.js";
import { createShareHub, applyShare } from "./shared.js";

const SEND_MS = 80;
const SEAT_X = 0.46;   // the partner figure's place across the cab; the driver's is the mirror of it
// Keys that work something only the host can work for now: dispatch, autopilot, cot, bags, radio,
// talking to the patient.
const HOST_KEYS = new Set(["KeyP", "KeyO", "KeyE", "KeyU", "KeyR", "KeyT", "KeyG", "KeyJ", "KeyH", "BracketLeft", "BracketRight", "Enter", "NumpadEnter", "KeyV"]);
// What the guest's interaction ring keeps: their own seat, and doors.
const GUEST_ENTRIES = /^(watch$|getin|getout|seatback|seatcab|door_|apt_door_)/;
const CAR_DOORS = ["driver", "passenger", "rearDriver", "rearCurb", "side"];

/** @param {object} coop  { session, role: "host" | "guest" } */
export function createCoopSeat({ session, role }) {
  const guest = role === "guest";
  let parts = null, off = null, last = null, sentAt = 0, stepAt = 0, phase = 0, seated = false, gone = false;
  let hub = null;                  // host only: watches the call log and paces the shared snapshot
  const shut = new Map();          // door key -> open, for every door moved in this call
  const setters = new Map();       // "car" | "flat" | "street" -> the setter as it was
  const target = new Vector3(), truckAt = new Vector3(), truckTo = new Quaternion();
  let truck = null;

  /** Move a door here without telling the other side back. */
  function apply(key, open) {
    const cut = key.indexOf(":"), kind = key.slice(0, cut), id = key.slice(cut + 1);
    shut.set(key, open);
    setters.get(kind)?.(id, open, null);
    if (kind === "flat") parts.apartment?.setDoor?.(id, open);
  }
  function moved(kind, id, open) {
    shut.set(`${kind}:${id}`, open);
    session.send("door", { key: `${kind}:${id}`, open });
  }
  function watchDoors() {
    const { doors, walkUp, world } = parts;
    if (doors) {
      const set = doors.set;
      setters.set("car", (id, open) => set(id, open));
      doors.set = (ids, open) => {
        for (const id of [].concat(ids)) {
          if (!CAR_DOORS.includes(id) || !doors.has(id)) continue;
          const was = doors.isOpen(id);
          set(id, open);
          if (was !== !!open) moved("car", id, !!open);
        }
      };
    }
    for (const [kind, owner, name] of [["flat", walkUp, "setDoor"], ["street", world?.doors, "set"]]) {
      if (!owner) continue;
      const set = owner[name];
      setters.set(kind, set);
      owner[name] = (id, open, at) => {
        const ok = set(id, open, at);
        if (ok) moved(kind, id, !!open);
        return ok;
      };
    }
  }

  function receive(msg) {
    if (!parts) return;
    if (msg.k === "door") apply(msg.key, msg.open);
    else if (msg.k === "doors") for (const [key, open] of msg.list) apply(key, open);
    else if (msg.k === "pose") {
      last = msg;
      if (guest && msg.truck) {
        truck = msg.truck;
        if (msg.pres && parts.patientRt) Object.assign(parts.patientRt.pres, msg.pres);
        if (msg.dispatched && parts.call?.state.phase === "available") parts.call.dispatchNow();
      }
      if (guest && msg.share) applyShare(parts, msg.share);
    } else if (msg.k === "ready" && !guest) session.send("doors", { list: [...shut] });
  }

  function send(now) {
    if (now - sentAt < SEND_MS || !session.peer) return;
    sentAt = now;
    const { foot, chassis, veh, eyeM, call, patientRt } = parts;
    const p = foot.position;
    const msg = { foot: foot.active ? [p.x, p.y - eyeM, p.z, foot.viewYaw] : null };
    if (!guest) {
      const v = veh.body.getLinearVelocity(), q = chassis.rotationQuaternion;
      msg.truck = { p: chassis.position.asArray(), q: [q.x, q.y, q.z, q.w], v: [v.x, v.y, v.z] };
      msg.dispatched = !!call && call.state.phase !== "available";
      msg.pres = patientRt?.pres;
      // The guest's calls show the host's call state; throttled inside the hub (changed, or heartbeat).
      const share = hub?.next(now);
      if (share) msg.share = share;
    }
    session.send("pose", msg);
  }

  /** The guest's truck goes where the host's is. */
  function follow(dt) {
    const { chassis, veh } = parts;
    if (!truck) return;
    const k = 1 - Math.exp(-15 * dt);
    truckAt.fromArray(truck.p);
    Quaternion.FromArrayToRef(truck.q, 0, truckTo);
    if (Vector3.Distance(chassis.position, truckAt) > 8) { chassis.position.copyFrom(truckAt); chassis.rotationQuaternion.copyFrom(truckTo); }
    else {
      Vector3.LerpToRef(chassis.position, truckAt, k, chassis.position);
      Quaternion.SlerpToRef(chassis.rotationQuaternion, truckTo, k, chassis.rotationQuaternion);
    }
    veh.body.setLinearVelocity(new Vector3(truck.v[0], truck.v[1], truck.v[2]));
  }

  /** The other player, as the figure in the partner's place. */
  function show(dt) {
    const person = parts.partnerPerson;
    if (!person || !last) return;
    const root = person.root;
    if (!last.foot) {
      if (!seated) {
        parts.seatPartner();
        root.position.x = guest ? -SEAT_X : SEAT_X;
        seated = true;
      }
      return;
    }
    const [x, y, z, yaw] = last.foot;
    target.set(x, y, z);
    if (seated || root.parent) {
      seated = false;
      root.parent = null;
      root.rotationQuaternion = null;
      root.scaling.setAll(1);
      root.position.copyFrom(target);
    }
    const from = root.position, gap = Vector3.Distance(from, target);
    const before = { x: from.x, z: from.z };
    if (gap > 4) from.copyFrom(target);
    else Vector3.LerpToRef(from, target, 1 - Math.exp(-14 * dt), from);
    root.rotation.set(0, yaw, 0);
    const step = Math.hypot(from.x - before.x, from.z - before.z);
    if (step > 0.004 && step < 1) { phase = (phase + step / WALK_CYCLE_M) % 1; person.setPose("walk", phase); }
    else person.setPose("stand");
  }

  return {
    /** Guest only: keys for what the host works are dropped before the call sees them. */
    blockKeys(signal) {
      if (!guest) return;
      for (const type of ["keydown", "keyup"]) {
        addEventListener(type, (e) => {
          if (HOST_KEYS.has(e.code) && !e.target?.closest?.("input, textarea, select, button")) e.stopImmediatePropagation();
        }, { capture: true, signal });
      }
    },
    /** Guest only: the interaction ring offers seats and doors, and says why the patient does not. */
    limitMenu(menu) {
      if (!guest) return;
      const add = menu.addProvider;
      menu.addProvider = (fn) => add((ctx) => {
        const all = fn(ctx) ?? [];
        const kept = all.filter((e) => GUEST_ENTRIES.test(e.id));
        if (all.some((e) => e.id === "talk_patient")) {
          kept.push({ id: "coop_patient", label: "Patient care", disabled: true, reason: "Only the host can treat the patient for now." });
        }
        return kept;
      });
    },
    /** Once the scene is built: { veh, chassis, foot, eyeM, partnerPerson, seatPartner, doors, walkUp, apartment, world, call, patientRt } */
    attach(p) {
      parts = p;
      if (guest) {
        parts.veh.body.setMotionType(PhysicsMotionType.ANIMATED);
        parts.veh.body.disablePreStep = false;
        if (parts.patientRt) parts.patientRt.update = () => {};
      }
      if (!guest) hub = createShareHub(parts);
      watchDoors();
      off = session.onMessage(receive);
      // For the browser check (tools/browser/verifyCoop3d.mjs); not in a production build.
      if (import.meta.env?.DEV) window.__proximateCoop = { ...parts, role, session };
      session.seek(false);
      if (guest) session.send("ready"); // the host answers with the doors as they stand
    },
    /** Once a frame, after physics. */
    step() {
      if (!parts || gone) return;
      const now = performance.now(), dt = Math.min(0.1, (now - (stepAt || now)) / 1000);
      stepAt = now;
      if (guest) follow(dt);
      if (!session.peer) last = null;
      show(dt);
      send(now);
    },
    dispose() { gone = true; off?.(); },
  };
}
