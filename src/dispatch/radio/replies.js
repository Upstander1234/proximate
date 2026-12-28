// replies.js: what a dispatcher's free-text transmission is asking for. A small vocabulary, like the
// hospital patch's (../../sim3d/call/radioReport.js): anything else is just copied.
const SKIP = new Set(["northwood", "hospital", "medical", "center", "community", "general", "university", "health", "s", "the"]);
const GO = /\b(transport|take|go|divert|destination|en ?route|proceed)\b/;

export function hospitalNamed(text, hospitals) {
  const words = new Set(text.toLowerCase().split(/[^a-z]+/));
  return hospitals.find((h) => h.name.toLowerCase().split(/[^a-z]+/).some((w) => w && !SKIP.has(w) && words.has(w))) ?? null;
}

/** -> { ask: "cancel"|"destination"|"eta"|"location"|"patient"|"status"|"repeat"|"none"|"other", hospital? } */
export function readTransmission(text, hospitals = []) {
  const q = String(text ?? "").toLowerCase();
  if (/\b(cancel(l?ed)?|disregard|stand down|return to (quarters|service|station)|you can clear)\b/.test(q)) return { ask: "cancel" };
  const hospital = hospitalNamed(q, hospitals);
  if (hospital && (GO.test(q) || q.trim().split(/\s+/).length <= 4)) return { ask: "destination", hospital: hospital.id };
  if (/\b(say again|repeat|10-?9)\b/.test(q)) return { ask: "repeat" };
  if (/\b(eta|how (long|far)|time out)\b/.test(q)) return { ask: "eta" };
  if (/\b(where are you|location|your 20|10-?20)\b/.test(q)) return { ask: "location" };
  if (/\b(patient|vitals|condition|findings|assessment)\b/.test(q)) return { ask: "patient" };
  if (/\b(status|sitrep|update|report)\b/.test(q)) return { ask: "status" };
  if (/^\s*(copy|roger|10-?4|received|ok(ay)?|thanks?)\b/.test(q)) return { ask: "none" };
  return { ask: "other" };
}
