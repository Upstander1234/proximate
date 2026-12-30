// crowd.js: a crowd that gathers at a call, grows while nobody holds it back, and needs a police
// line to break up. Officers who are on scene form the line on their own; the line needs enough
// officers for the size and mood of the crowd, takes a short while to set, and then holds until
// the crowd disperses. A line that is too thin breaks, the crowd keeps growing and turns hostile,
// and the officers on scene keep asking for more units until enough arrive.
//
// All numbers are game values [G]; nothing here is real crowd-control procedure or advice.
//
// attachCrowds(dispatch, { rng, saved }) -> { step(t), status(incidentId), save(), dispose() }
// The pure crowd lives in createCrowd / crowdNeeded / stepCrowd, so a node check can drive it.

export const CROWD = {
  growEveryS: 30,        // [G] a wave of people arrives this often while no line holds them
  growBy: 2,             // [G] people per wave
  maxSize: 60,           // [G] most this crowd will reach
  perOfficer: 12,        // [G] people one officer on a line holds when the crowd is calm or tense
  perOfficerHostile: 8,  // [G] ... and once it has turned hostile
  minLine: 2,            // [G] officers for a line at all
  opposingExtra: 1,      // [G] one more officer when two groups face each other
  lineSetupS: 45,        // [G] officers on a line this long before the crowd sees the line as set
  disperseS: 90,         // [G] a set line holds this long before the crowd breaks up
  hostileAfterS: 150,    // [G] a crowd left without a line this long after police arrive turns hostile
  callForUnitsS: 60,     // [G] the shortfall is keyed again this often
};

/** Officers a line needs for this crowd right now. */
export function crowdNeeded(c) {
  const per = c.mood === "hostile" ? CROWD.perOfficerHostile : CROWD.perOfficer;
  return Math.max(CROWD.minLine, Math.ceil(c.size / per)) + (c.opposing ? CROWD.opposingExtra : 0);
}

/**
 * A crowd as plain data. truth: { kind: "gathering" | "opposing" | "hostile" } from the call, or
 * pass size, mood and opposing directly. t is the sim time it was made.
 */
export function createCrowd({ rng = Math.random, truth = {}, size = null, mood = null, opposing = null, t = 0 } = {}) {
  const kind = truth.kind ?? "gathering";
  const range = kind === "hostile" ? [25, 40] : kind === "opposing" ? [18, 30] : [12, 22];
  const draw = Math.min(1 - 1e-6, Math.max(0, rng()));
  const startSize = size ?? (range[0] + Math.floor(draw * (range[1] - range[0] + 1)));
  const startMood = mood ?? (kind === "hostile" ? "hostile" : kind === "opposing" ? "tense" : rng() < 0.5 ? "tense" : "calm");
  const c = {
    size: startSize, mood: startMood, opposing: opposing ?? kind === "opposing",
    needed: 2, officers: 0, firstPoliceAt: null, lineSince: null, formed: false, holdS: 0,
    nextGrowAt: t + CROWD.growEveryS, nextCallAt: null, outcome: null, resolved: false,
  };
  c.needed = crowdNeeded(c);
  return c;
}

/**
 * Advance the crowd to time t. dt is the time since the last call; officers is how many police
 * officers are on scene. Changes c in place and returns what happened:
 *   { type: "grew", size } | { type: "lineForming", needed, officers }
 *   { type: "lineFormed", needed } | { type: "lineLost", needed, officers }
 *   { type: "moodTurned", mood: "hostile" } | { type: "callForUnits", needed, officers, shortfall }
 *   { type: "dispersed", at }
 */
export function stepCrowd(c, { t, dt = 0, officers = 0 }) {
  const events = [];
  if (c.resolved) return events;
  c.officers = officers;
  if (officers > 0 && c.firstPoliceAt == null) { c.firstPoliceAt = t; c.nextCallAt = t; }
  c.needed = crowdNeeded(c);

  let justFormed = false;
  if (officers >= c.needed) {
    if (c.lineSince == null) { c.lineSince = t; events.push({ type: "lineForming", needed: c.needed, officers }); }
    else if (!c.formed && t - c.lineSince >= CROWD.lineSetupS) { c.formed = true; c.holdS = 0; justFormed = true; events.push({ type: "lineFormed", needed: c.needed, officers }); }
  } else {
    if (c.formed) { c.formed = false; c.holdS = 0; events.push({ type: "lineLost", needed: c.needed, officers }); }
    c.lineSince = null;
  }

  if (c.formed) {
    // The hold starts at the moment the line is set; a step that only sets it adds no time.
    if (!justFormed) c.holdS += Math.max(0, dt);
    if (c.holdS >= CROWD.disperseS) {
      c.resolved = true; c.outcome = "dispersed";
      events.push({ type: "dispersed", at: t });
    }
    return events;
  }

  while (t >= c.nextGrowAt) {
    c.size = Math.min(CROWD.maxSize, c.size + CROWD.growBy);
    c.nextGrowAt += CROWD.growEveryS;
    events.push({ type: "grew", size: c.size });
  }
  if (c.mood !== "hostile" && c.firstPoliceAt != null && t - c.firstPoliceAt >= CROWD.hostileAfterS) {
    c.mood = "hostile"; events.push({ type: "moodTurned", mood: "hostile" });
  }
  c.needed = crowdNeeded(c);
  if (c.firstPoliceAt != null && officers < c.needed && t >= c.nextCallAt) {
    c.nextCallAt = t + CROWD.callForUnitsS;
    events.push({ type: "callForUnits", needed: c.needed, officers, shortfall: c.needed - officers });
  }
  return events;
}

/**
 * attachCrowds: starts a crowd on every open crowd incident (whether the patrol module rang it in
 * or the dispatcher opened it), updates the record as the crowd grows and the line forms, asks
 * for more units when the line is short, and closes the incident when the crowd disperses.
 */
export function attachCrowds(dispatch, { rng = Math.random, saved = null } = {}) {
  const crowds = new Map(); // incident id -> { incident, crowd, lastT, outcome, disposition, resolved, lastSize, lastMood }
  let now = dispatch.time;

  const nameOf = (id) => dispatch.placeOf(id)?.name ?? "the address";

  function setup(inc, t) {
    if (!inc.address || inc.disposition || crowds.has(inc.id)) return null;
    const truth = dispatch.truth(inc.id)?.police?.truth ?? {};
    const crowd = createCrowd({ rng, truth, t });
    const entry = {
      incident: inc.id, crowd, lastT: t, outcome: null, disposition: null, resolved: false,
      lastSize: crowd.size, lastMood: crowd.mood, lastLine: "",
    };
    crowds.set(inc.id, entry);
    dispatch.report(inc.id, { size: `about ${crowd.size} people`, mood: crowd.mood, policeLine: "none on scene" }, { from: "dispatcher", t });
    return entry;
  }

  function step(t) {
    now = Math.max(now, t);
    for (const inc of dispatch.incidents({ open: true })) {
      if (inc.type === "crowd" && !crowds.has(inc.id)) setup(inc, now);
    }
    for (const e of crowds.values()) {
      if (e.resolved) continue;
      const inc = dispatch.incidentById(e.incident);
      if (!inc || inc.disposition) { e.resolved = true; e.crowd.resolved = true; continue; }
      const dt = Math.max(0, now - e.lastT);
      e.lastT = now;
      const on = inc.units.map((u) => dispatch.unit(u)).filter((v) => v && v.agency === "police" && v.incident === e.incident && v.status === "onscene");
      const first = on[0] ?? inc.units.map((u) => dispatch.unit(u)).find((v) => v && v.agency === "police" && v.incident === e.incident);
      const who = first?.id ?? "dispatch";
      const place = nameOf(inc.address);
      const c = e.crowd;
      for (const ev of stepCrowd(c, { t: now, dt, officers: on.length })) {
        if (ev.type === "lineForming") {
          e.lastLine = `${on.length} of ${c.needed} officers, forming a line`;
          dispatch.report(e.incident, { policeLine: e.lastLine }, { from: who, t: now });
          dispatch.radio({ from: who, kind: "status", incident: e.incident, text: `Forming a police line at ${place}. ${on.length} officers on scene.` }, now);
        } else if (ev.type === "lineFormed") {
          e.lastLine = `set, ${on.length} of ${c.needed} officers`;
          dispatch.report(e.incident, { policeLine: e.lastLine }, { from: who, t: now });
          dispatch.radio({ from: who, kind: "status", incident: e.incident, text: `The police line is set at ${place}. The crowd is holding back.` }, now);
        } else if (ev.type === "lineLost") {
          e.lastLine = `too thin, ${on.length} of ${c.needed} officers`;
          dispatch.report(e.incident, { policeLine: e.lastLine }, { from: who, t: now });
          dispatch.radio({ from: who, kind: "status", incident: e.incident, text: `The line is too thin at ${place}. Send more units.` }, now);
        } else if (ev.type === "moodTurned") {
          e.lastMood = c.mood;
          dispatch.report(e.incident, { mood: c.mood }, { from: who, t: now });
          dispatch.radio({ from: who, kind: "status", incident: e.incident, text: `The crowd at ${place} is turning hostile. Send more units.` }, now);
        } else if (ev.type === "callForUnits") {
          e.lastLine = `${on.length} of ${c.needed} officers, ${ev.shortfall} more needed`;
          dispatch.report(e.incident, { policeLine: e.lastLine }, { from: who, t: now });
          dispatch.radio({ from: who, kind: "status", incident: e.incident, text: `We are short at ${place}. We need ${ev.shortfall} more officer${ev.shortfall === 1 ? "" : "s"}.` }, now);
        } else if (ev.type === "grew") {
          if (c.size - e.lastSize >= 6 || c.size >= CROWD.maxSize) {
            e.lastSize = c.size;
            dispatch.report(e.incident, { size: `about ${c.size} people` }, { from: who, t: now });
          }
        } else if (ev.type === "dispersed") {
          e.outcome = "Crowd dispersed"; e.disposition = "Crowd dispersed"; e.resolved = true;
          dispatch.report(e.incident, { outcome: e.outcome, policeLine: `set, ${on.length} of ${c.needed} officers` }, { from: who, t: now });
          dispatch.radio({ from: who, kind: "report", incident: e.incident, text: "The crowd is breaking up and leaving. We are clearing." }, now);
          dispatch.close(e.incident, e.disposition, now);
        }
      }
    }
  }

  /** The crowd at an incident as the dispatcher may see it, or null. */
  function status(incidentId) {
    const e = crowds.get(incidentId);
    if (!e) return null;
    const c = e.crowd;
    return {
      incident: e.incident, size: c.size, mood: c.mood, opposing: c.opposing, needed: c.needed, officers: c.officers,
      forming: c.lineSince != null && !c.formed, formed: c.formed, holdS: c.holdS, outcome: e.outcome, disposition: e.disposition, resolved: e.resolved,
    };
  }

  if (saved) for (const e of saved.crowds) crowds.set(e.incident, structuredClone(e));
  const save = () => structuredClone({ crowds: [...crowds.values()] });

  return { step, status, save, dispose() { crowds.clear(); } };
}
