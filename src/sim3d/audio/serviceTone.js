// serviceTone.js: the alert tones for the three services that answer in Northwood. Fire, EMS and
// police each get their own rhythm and pitch range so they can be told apart without looking at a
// screen. The tones are synthesized with Web Audio, so no recorded alert files are needed.
// No DOM and no Babylon here, so node can check the patterns and a stub context can play them.
export const SERVICES = Object.freeze(["fire", "ems", "police"]);
export const SERVICE_LABELS = Object.freeze({ fire: "Fire", ems: "EMS", police: "Police" });

// Each entry is [frequency Hz, start s, duration s]. Fire is a low rising run, EMS is the classic
// two-tone pair, police is a quick high double run. [G] set by ear, kept apart by pitch and rhythm.
export const SERVICE_TONES = Object.freeze({
  fire: Object.freeze([
    Object.freeze({ hz: 640, start: 0, dur: 0.16 }),
    Object.freeze({ hz: 640, start: 0.24, dur: 0.16 }),
    Object.freeze({ hz: 700, start: 0.48, dur: 0.16 }),
    Object.freeze({ hz: 800, start: 0.72, dur: 0.22 }),
  ]),
  ems: Object.freeze([
    Object.freeze({ hz: 853.2, start: 0, dur: 1.0 }),
    Object.freeze({ hz: 960, start: 1.0, dur: 1.0 }),
  ]),
  police: Object.freeze([
    Object.freeze({ hz: 1320, start: 0, dur: 0.12 }),
    Object.freeze({ hz: 1320, start: 0.2, dur: 0.12 }),
    Object.freeze({ hz: 1320, start: 0.4, dur: 0.12 }),
    Object.freeze({ hz: 1560, start: 0.62, dur: 0.12 }),
    Object.freeze({ hz: 1560, start: 0.82, dur: 0.12 }),
  ]),
});

export const toneService = (service) => (SERVICES.includes(service) ? service : "ems");
/** How long a service's alert tone runs, in seconds. */
export const toneLength = (service) => Math.max(...SERVICE_TONES[toneService(service)].map((n) => n.start + n.dur));

/** Which service answers a call. A scenario may name one; otherwise a fire or crime call picks it. */
export function serviceForScenario(sc = {}, override = null) {
  const forced = override ?? sc.service ?? sc.S?.service ?? sc.S?.agency;
  if (SERVICES.includes(forced)) return forced;
  // Camel-case scenario keys (thermalBurn, fireCall) read as words, so the match is not fooled.
  const text = `${sc.key ?? ""} ${sc.S?.condition ?? ""} ${sc.S?.title ?? ""} ${sc.name ?? ""}`.replace(/([a-z])([A-Z])/g, "$1 $2");
  if (/\b(fire|burn|burned|burning|smoke|flame|explosion)\b/i.test(text)) return "fire";
  if (sc.S?.crimeSuspected || /\b(police|assault|stab|stabbed|gun|gunshot|shoot|shooting|crime)\b/i.test(text)) return "police";
  return "ems";
}

/**
 * Schedule one service's alert tone on an AudioContext. out is the destination node (the radio's
 * input or the context destination), level is the peak gain for that path. hold(length) lets the
 * radio key its carrier for the same length when the sound stage is up. Returns the tone's length.
 */
export function playServiceTone(ctx, service, out, { level = 0.12, at = ctx?.currentTime ?? 0, hold = null } = {}) {
  if (!ctx || !out) return 0;
  const tone = SERVICE_TONES[toneService(service)];
  const total = toneLength(service);
  hold?.(total);
  for (const note of tone) {
    const o = ctx.createOscillator(), gn = ctx.createGain();
    const a = at + note.start, b = a + note.dur;
    o.frequency.value = note.hz;
    gn.gain.setValueAtTime(0, a);
    gn.gain.linearRampToValueAtTime(level, a + 0.02);
    gn.gain.setValueAtTime(level, Math.max(a + 0.021, b - 0.02));
    gn.gain.linearRampToValueAtTime(0, b);
    o.connect(gn).connect(out);
    o.start(a);
    o.stop(b + 0.05);
  }
  return total;
}
