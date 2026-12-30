// pursuit.js: a vehicle pursuit and the policy that limits it. A pursuit starts when a patrol unit
// calls one in (in session.js, from a driver who flees a traffic stop). The policy decides whether
// the offense can be pursued at all, a supervisor has a short window to approve it, and the
// pursuit is reviewed as it runs: speed, school zones, people on foot, wrong-way driving, heavy
// traffic, poor visibility, how long and how far it has gone. Any of those ends it, on the radio
// and on the incident record, with "Called off by policy". The supervisor can also terminate it
// at any time, and the pursuit ends on its own when the vehicle stops or is lost.
//
// [A] The shape of the policy follows elements that published model policies commonly share:
// pursuits are held to serious offenses, a supervisor reviews them and can end them, and they end
// when the danger to the public outweighs the reason for them. It is not any real department's
// policy. Every number below is a game setting [G]. This is a game, not legal or tactical advice.
//
// attachPursuits(dispatch, { rng, policy, saved, autoApprove, supervisorReplyS }) ->
//   { start(info, t, opts), approve(key, t), deny(key, t, reason), terminate(key, t, reason),
//     step(t), status(key), save(), dispose() }
// key is the pursuing unit id or the pursuit incident id.

/** Game limits [G]; the list of serious offenses follows the common shape [A], not a real policy. */
export const PURSUIT_POLICY = {
  serious: ["violentFelony", "stolenVehicle", "felonyWarrant", "impairedDriving", "recklessDriving"],
  reviewEveryS: 10,
  approvalWindowS: 60,
  maxDurationS: 300,
  maxDistanceM: 5000,
  maxSpeedMph: 85,
  maxSpeedOverMph: 30,
  schoolZoneMaxMph: 25,
  pedestrianMaxMph: 25,
  badWeather: ["fog", "snow"],
};

export const OFFENSE_LABELS = {
  violentFelony: "a violent felony", stolenVehicle: "a stolen vehicle", felonyWarrant: "a felony warrant",
  impairedDriving: "a suspected impaired driver", recklessDriving: "reckless driving",
  misdemeanorWarrant: "a misdemeanor warrant", investigation: "a suspicious vehicle", minorTraffic: "a traffic infraction",
};

export const isPursuable = (offense, policy = PURSUIT_POLICY) => policy.serious.includes(offense);

const WEATHER_SAID = { fog: "Fog is limiting visibility", snow: "Snow is limiting visibility" };

/**
 * Review a pursuit against the policy.
 * state: { offense, approved, elapsedS, distanceM, speedMph, speedLimitMph, schoolZone, pedestrians,
 *          wrongWay, traffic ("light" | "moderate" | "heavy"), weather }
 * Returns { decision: "declined" | "terminate" | "awaiting" | "continue", reasons: [text] }.
 * "declined": the offense is not one the policy allows a pursuit for.
 * "terminate": one or more limits are broken, or approval never came in time.
 */
export function reviewPursuit(state, policy = PURSUIT_POLICY) {
  const { offense, approved = false, elapsedS = 0, distanceM = 0, speedMph = 0, speedLimitMph = 35,
    schoolZone = false, pedestrians = false, wrongWay = false, traffic = "light", weather = "clear" } = state;
  if (!isPursuable(offense, policy)) {
    return { decision: "declined", reasons: [`Pursuit is not authorized for ${OFFENSE_LABELS[offense] ?? offense}`] };
  }
  const reasons = [];
  if (wrongWay) reasons.push("Driving the wrong way");
  if (WEATHER_SAID[weather] && policy.badWeather.includes(weather)) reasons.push(WEATHER_SAID[weather]);
  if (traffic === "heavy") reasons.push("Traffic is heavy");
  if (speedMph > policy.maxSpeedMph) reasons.push(`Speed ${Math.round(speedMph)} mph is over the ${policy.maxSpeedMph} mph limit`);
  if (speedMph - speedLimitMph > policy.maxSpeedOverMph) reasons.push(`Speed is more than ${policy.maxSpeedOverMph} mph over the posted limit`);
  if (schoolZone && speedMph > policy.schoolZoneMaxMph) reasons.push(`Speeding in a school zone at ${Math.round(speedMph)} mph`);
  if (pedestrians && speedMph > policy.pedestrianMaxMph) reasons.push(`People on foot nearby at ${Math.round(speedMph)} mph`);
  if (elapsedS >= policy.maxDurationS) reasons.push(`Pursuit has run past the ${Math.max(1, Math.round(policy.maxDurationS / 60))} minute limit`);
  if (distanceM >= policy.maxDistanceM) reasons.push(policy.maxDistanceM >= 1000 ? `Pursuit has covered more than ${(policy.maxDistanceM / 1000).toFixed(1).replace(/\.0$/, "")} km` : `Pursuit has covered more than ${policy.maxDistanceM} m`);
  if (reasons.length) return { decision: "terminate", reasons };
  if (!approved && elapsedS >= policy.approvalWindowS) return { decision: "terminate", reasons: ["No supervisor approval in time"] };
  if (!approved) return { decision: "awaiting", reasons: ["Waiting for supervisor approval"] };
  return { decision: "continue", reasons: [] };
}

// [G] Chance a stopped pursuit ends with the vehicle stopped rather than lost.
export const STOP_CHANCE = 0.55;
const DEFAULT_REPLY_S = [20, 40];

/**
 * attachPursuits: runs every pursuit on the shift. Starts are refused for offenses outside the
 * policy (returning { started: false, denied: true, message } so the caller can say why).
 */
export function attachPursuits(dispatch, { rng = Math.random, policy = PURSUIT_POLICY, saved = null, autoApprove = true, supervisorReplyS = DEFAULT_REPLY_S } = {}) {
  const map = dispatch.map;
  const entries = new Map(); // incident id -> pursuit
  const byUnit = new Map();   // unit id -> incident id
  const returning = new Map(); // unit id -> home building id (driving back after the pursuit)
  let now = dispatch.time;

  const between = ([a, b]) => a + rng() * (b - a);
  const placeName = (id) => (id ? dispatch.placeOf(id)?.name ?? "the address" : "the address");
  const entryOf = (key) => entries.get(key) ?? entries.get(byUnit.get(key)) ?? null;

  function randomDestination(fromId) {
    const start = fromId ? dispatch.placeOf(fromId) : null;
    const list = map.buildings.filter((b) => b.name && (b.pos || b.node));
    const nodes = new Map(map.nodes.map((n) => [n.id, n]));
    const p = (b) => b.pos ?? nodes.get(b.node);
    const far = list.map((b) => ({ b, d: start ? Math.hypot(p(b).x - start.x, p(b).y - start.y) : 0 }))
      .sort((a, b) => b.d - a.d).slice(0, Math.max(1, Math.floor(list.length / 4)));
    return far[Math.min(far.length - 1, Math.floor(rng() * far.length))].b.id;
  }

  // Conditions the route itself brings: the hour's traffic, the weather, and a few draws for
  // school zones, people on foot and wrong-way driving along the way [G].
  function conditionsFor(t, override = {}) {
    const hour = dispatch.hourAt(t);
    const rush = (hour >= 7 && hour < 9) || (hour >= 16 && hour < 19);
    const roll = Math.min(1 - 1e-6, rng());
    const traffic = rush ? (roll < 0.5 ? "heavy" : "moderate") : roll < 0.12 ? "heavy" : roll < 0.5 ? "moderate" : "light";
    const schoolHours = (hour >= 7 && hour < 9) || (hour >= 14 && hour < 16);
    return {
      traffic, weather: dispatch.weather,
      schoolZone: schoolHours && rng() < 0.25,
      pedestrians: rng() < 0.12,
      wrongWay: rng() < 0.02,
      speedLimitMph: 30 + Math.round(rng() * 15),
      ...override,
    };
  }

  /**
   * info: { unit, at (building id), offense, vehicle ({ description, plate }), reason, destination }
   * opts: { conditions (overrides), supervisor: false to wait for approve() }.
   * Returns { started: true, incident } or { started: false, denied, message }.
   */
  function start(info, t = now, opts = {}) {
    const { unit, at = null, offense = "minorTraffic", vehicle = null, reason = null, destination = null } = info ?? {};
    const view = unit ? dispatch.unit(unit) : null;
    if (!view || view.agency !== "police") return { started: false, denied: false, message: "No patrol unit for the pursuit." };
    if (byUnit.has(unit)) return { started: false, denied: false, message: "Already in a pursuit." };
    if (!isPursuable(offense, policy)) {
      return { started: false, denied: true, message: `Pursuit is not authorized for ${OFFENSE_LABELS[offense] ?? offense}. I will attempt to locate the vehicle.` };
    }
    if (view.incident) return { started: false, denied: false, message: "Unit is on another call." };
    const address = at && dispatch.placeOf(at) ? at : null;
    const dest = destination && dispatch.placeOf(destination) ? destination : randomDestination(address);
    const fields = {
      pursuitReason: OFFENSE_LABELS[offense] ?? String(offense),
      ...(vehicle?.description ? { vehicle: vehicle.description } : {}),
      ...(vehicle?.plate ? { plate: vehicle.plate } : {}),
      pursuitStatus: "started, awaiting supervisor approval",
      policyReview: "Awaiting supervisor approval",
    };
    const incident = dispatch.create(null, { type: "pursuit", address: dest, priority: 2, patients: 0, ...fields }, t);
    if (!dispatch.assign(incident, unit, t)) return { started: false, denied: false, message: "Unit is on another call." };
    dispatch.status(unit, "enroute", { at: dest, t });
    dispatch.drive(unit, dest, { code3: true });
    const cond = conditionsFor(t, opts.conditions ?? {});
    const e = {
      incident, unit, at: address, destination: dest, offense, reason, vehicle,
      startedAt: t, lastAt: t, lastReviewAt: t, approvedAt: null, deniedAt: null,
      speedLimitMph: cond.speedLimitMph, speedMph: cond.speedLimitMph + 10, distanceM: 0,
      conditions: cond, policyReview: "Awaiting supervisor approval", outcome: null, disposition: null,
      endedAt: null, endedBy: null, autoApproveAt: opts.supervisor === false || !autoApprove ? null : t + Math.max(5, Math.min(policy.approvalWindowS - 10, between(supervisorReplyS))),
    };
    entries.set(incident, e);
    byUnit.set(unit, incident);
    dispatch.report(incident, { speed: `${Math.round(e.speedMph)} mph` }, { from: unit, t });
    dispatch.radio({ from: unit, kind: "status", incident, text: `In pursuit, ${OFFENSE_LABELS[offense]}, starting at ${placeName(address)}. Requesting supervisor approval.` }, t);
    dispatch.radio({ from: "dispatch", to: unit, kind: "info", incident, text: "Copy, pursuit. Supervisor is reviewing." }, t);
    return { started: true, incident };
  }

  function approve(key, t = now) {
    const e = entryOf(key);
    if (!e || e.endedAt != null || e.approvedAt != null) return false;
    e.approvedAt = t;
    e.policyReview = "Approved by supervisor";
    e.autoApproveAt = null;
    dispatch.report(e.incident, { pursuitStatus: "approved by supervisor", policyReview: e.policyReview }, { from: "dispatcher", t });
    dispatch.radio({ from: "dispatch", to: e.unit, kind: "info", incident: e.incident, text: "Pursuit approved. Continue, and keep me posted." }, t);
    return true;
  }

  function end(e, t, { outcome, disposition, reason, by, text, status = "ended" }) {
    e.endedAt = t; e.outcome = outcome; e.disposition = disposition; e.policyReview = reason; e.endedBy = by;
    const inc = dispatch.incidentById(e.incident);
    dispatch.stop(e.unit);
    dispatch.report(e.incident, { outcome, endedBy: by, policyReview: reason, pursuitStatus: `ended: ${outcome}` }, { from: by === "unit" ? e.unit : "dispatcher", t });
    dispatch.radio({ from: by === "unit" ? e.unit : "dispatch", kind: status, incident: e.incident, text }, t);
    if (inc && !inc.disposition) dispatch.close(e.incident, disposition, t);
    for (const u of inc?.units ?? [e.unit]) {
      const v = dispatch.unit(u);
      if (!v || v.incident) continue;
      if (v.status === "clear" || v.status === "assigned") {
        if (dispatch.drive(u, v.home, { code3: false })) returning.set(u, v.home);
        else dispatch.status(u, "available", { at: v.home, t });
      }
    }
  }

  /** The supervisor calls the pursuit off at any time. */
  function terminate(key, t = now, reason = "Called off by the supervisor", by = "supervisor") {
    const e = entryOf(key);
    if (!e || e.endedAt != null) return false;
    end(e, t, { outcome: "Called off by supervisor", disposition: "Pursuit called off", reason, by, text: `Pursuit is terminated. ${reason}.` });
    return true;
  }

  /** The supervisor does not approve the pursuit. */
  function deny(key, t = now, reason = "Not approved by the supervisor") {
    const e = entryOf(key);
    if (!e || e.endedAt != null || e.approvedAt != null) return false;
    e.deniedAt = t;
    end(e, t, { outcome: "Not approved", disposition: "Pursuit not approved", reason, by: "supervisor", text: `Pursuit is not approved. ${reason}.` });
    return true;
  }

  const offArrive = dispatch.onArrive(({ unit, to }, t) => {
    if (returning.get(unit) === to && !dispatch.unit(unit)?.incident) {
      returning.delete(unit);
      const v = dispatch.unit(unit);
      if (v && (v.status === "clear" || v.status === "assigned")) dispatch.status(unit, "available", { at: to, t });
      return;
    }
    const id = byUnit.get(unit);
    const e = id ? entries.get(id) : null;
    if (!e || e.endedAt != null || to !== e.destination) return;
    if (rng() < STOP_CHANCE) {
      end(e, t, { outcome: "Stopped, suspect in custody", disposition: "Arrest made", reason: "The vehicle stopped", by: "unit", text: "The vehicle is stopped. One in custody.", status: "report" });
    } else {
      end(e, t, { outcome: "Lost, vehicle out of sight", disposition: "Pursuit lost", reason: "The vehicle was lost", by: "unit", text: "We lost them. Discontinuing.", status: "report" });
    }
  });

  // [G] The speed the fleeing car is making: it builds up over half a minute and wanders by a few
  // mph, so it sits around 24 mph over the posted limit and now and then goes past 30 over.
  function speedAt(e, elapsed) {
    const noise = (rng() - 0.5) * 14;
    return Math.max(e.speedLimitMph + 5, Math.round(e.speedLimitMph + 8 + 16 * (1 - Math.exp(-elapsed / 25)) + noise));
  }

  function step(t) {
    now = Math.max(now, t);
    for (const e of entries.values()) {
      if (e.endedAt != null) continue;
      const inc = dispatch.incidentById(e.incident);
      if (!inc || inc.disposition) { e.endedAt = now; e.outcome = e.outcome ?? "Closed by dispatch"; continue; }
      const dt = Math.max(0, now - e.lastAt);
      e.lastAt = now;
      if (dt > 0) {
        const elapsed = now - e.startedAt;
        e.speedMph = speedAt(e, elapsed);
        e.distanceM += e.speedMph * 0.44704 * dt;
      }
      if (e.autoApproveAt != null && e.approvedAt == null && now >= e.autoApproveAt) approve(e.unit, e.autoApproveAt);
      if (now - e.lastReviewAt < policy.reviewEveryS) continue;
      e.lastReviewAt = now;
      const elapsed = now - e.startedAt;
      const r = reviewPursuit({
        offense: e.offense, approved: e.approvedAt != null || e.deniedAt != null, elapsedS: elapsed, distanceM: e.distanceM,
        speedMph: e.speedMph, speedLimitMph: e.speedLimitMph, schoolZone: e.conditions.schoolZone,
        pedestrians: e.conditions.pedestrians, wrongWay: e.conditions.wrongWay, traffic: e.conditions.traffic,
        weather: e.conditions.weather,
      }, policy);
      if (r.decision === "terminate") {
        const reason = r.reasons.join("; ");
        end(e, now, { outcome: "Called off by policy", disposition: "Pursuit ended by policy", reason, by: "policy", text: `Pursuit is terminated by policy: ${reason}. Discontinue.` });
        continue;
      }
      const line = r.decision === "awaiting" ? "Awaiting supervisor approval" : `Within policy, ${e.speedMph} mph, ${Math.round(elapsed)} s`;
      if (line !== e.policyReview) {
        e.policyReview = line;
        dispatch.report(e.incident, { speed: `${e.speedMph} mph`, policyReview: line }, { from: e.unit, t: now });
      } else {
        dispatch.report(e.incident, { speed: `${e.speedMph} mph` }, { from: e.unit, t: now });
      }
    }
  }

  /** The pursuit as the dispatcher may see it: { incident, unit, offense, ... profile limits } or null. */
  function status(key) {
    const e = entryOf(key);
    if (!e) return null;
    return {
      incident: e.incident, unit: e.unit, offense: e.offense, at: e.at, destination: e.destination,
      startedAt: e.startedAt, elapsedS: Math.max(0, (e.endedAt ?? now) - e.startedAt),
      approved: e.approvedAt != null, approvedAt: e.approvedAt, speedMph: e.speedMph, distanceM: Math.round(e.distanceM),
      speedLimitMph: e.speedLimitMph, policyReview: e.policyReview, outcome: e.outcome, disposition: e.disposition,
      endedAt: e.endedAt, endedBy: e.endedBy,
    };
  }

  if (saved) for (const e of saved.pursuits) { entries.set(e.incident, structuredClone(e)); byUnit.set(e.unit, e.incident); }
  const save = () => structuredClone({ pursuits: [...entries.values()] });

  return { start, approve, deny, terminate, step, status, save, dispose() { offArrive(); entries.clear(); byUnit.clear(); returning.clear(); } };
}
