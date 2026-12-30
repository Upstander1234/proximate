// hospitals.js: where the patient of a call could be taken, by drive time, with the hospitals
// equipped for what has been reported first and, when a hospital status board is given, with
// each hospital's live diversion status and whether it would accept this patient right now.
// It only informs: the crew and dispatch choose.
import { timesTo } from "./travel.js";
import { checkAcceptance, needFromCall } from "../../hospital/accept.js";

// The capability a call type asks of a hospital (the map's `capabilities`). [G]
const WANTED = { trauma: "trauma", mvc: "trauma", assault: "trauma", fire: "trauma", stroke: "stroke", chestPain: "cardiac", cardiacArrest: "cardiac" };
const CHILD_UNDER = 15;
const STREET_MS = 8; // [G] the last stretch, where both ends are on one junction

/**
 * Returns [{ id, name, etaS, suited, accept?, divert?, code?, reason?, advisory?, diversion?,
 * status?, offloadMin? }], suited first, then nearest.
 *
 * statusOf(id, t) and profileOf(id) (a hospital status board: hospital/status.js) turn on live
 * status. A hospital that would refuse this patient right now is no longer `suited`, and the
 * reason rides beside it so the dispatch desk can show why. Without a board the list is the
 * plain drive-time list it always was.
 */
export function hospitalsFor(map, node, { type, age = null, hour = 12, weather = "clear", closed = null, statusOf = null, profileOf = null, now = 0, tags = [], reported = null } = {}) {
  const child = age != null && age < CHILD_UNDER;
  const wanted = WANTED[type];
  const from = map.nodes.find((n) => n.id === node);
  const live = !!(statusOf || profileOf);
  const need = live ? needFromCall({ type, age, tags, reported: reported ?? {} }) : null;
  return map.buildings
    .filter((b) => b.type === "hospital" && b.kind !== "psychiatric" && (child || !b.designations?.pediatricOnly))
    .map((b) => {
      const out = {
        id: b.id, name: b.name,
        etaS: Math.round(Math.max(timesTo(map, b.node, { hour, weather, closed })(node), b.pos ? Math.hypot(b.pos.x - from.x, b.pos.y - from.y) / STREET_MS : 30)),
        suited: (!wanted || (b.capabilities ?? []).includes(wanted)) && (!child || !!b.designations?.pediatric),
      };
      if (need) {
        const profile = profileOf ? profileOf(b.id) : null;
        const status = statusOf ? statusOf(b.id, now) : null;
        out.diversion = status?.diversion?.level ?? "open";
        out.status = status;
        if (profile) {
          const check = checkAcceptance(profile, status, need);
          // Signs on the building do not matter if the door will not take this patient.
          out.suited = out.suited && check.accept;
          out.accept = check.accept; out.divert = !check.accept;
          out.code = check.code; out.reason = check.reason; out.advisory = check.advisory;
          out.need = need.service;
          out.offloadMin = status?.ed?.beds > 0 ? Math.round((status.offloadS ?? 0) / 60) : null;
        }
      }
      return out;
    })
    .filter((h) => Number.isFinite(h.etaS))
    .sort((a, b) => b.suited - a.suited || a.etaS - b.etaS);
}
