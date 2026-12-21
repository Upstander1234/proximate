// Audit: run every available activity once on a fresh life (no partner, no kids, no roommate, no car, no pets) and flag
// log lines / activity names that mention a person or thing the player does not have.
// Run: node src/scripts/auditActivityRefs.mjs
import { newLife, ACTIVITIES, blockedReason, LOCATIONS, doActivity } from "../campaign/life.js";
const REF = { partner: /\b(your|my) (partner|boyfriend|girlfriend|spouse|husband|wife|fianc[eé]e?)\b|\b(boyfriend|girlfriend|husband|wife)\b/i,
  child: /\b(your|the) (child|children|kid|kids|baby|son|daughter|toddler)\b/i, roommate: /\b(your )?roommate/i, pet: /\byour (dog|cat|pet)\b/i,
  car: /\byour (car|vehicle|truck)\b/i, ex: /\byour ex\b/i, job: /\byour (supervisor|boss|partner on the rig|crew)\b/i };
const base = () => ({ level: "layperson", fatigue: 10, money: 800, reputation: 0, fitness: 10, knowledge: 10, confidence: 10, playerFirst: "Sam", pronouns: "they",
  life: { ...newLife("university"), jobs: [], seen: { arrival: true, opening: true, diner_collapse: true }, flags: { openingDone: true }, day: 70 } });
const out = [];
for (const a of ACTIVITIES) {
  const hits = Object.entries(REF).filter(([, rx]) => rx.test(`${a.name} ${a.desc || ""}`)).map(([k]) => k);
  for (const place of a.at || []) {
    if (!LOCATIONS[place]) continue;
    const g = base(); g.life.location = place; g.life.hour = a.from ?? 12; if (a.days) g.life.day = 70 - ((70 - 1) % 7) + a.days[0];
    if (blockedReason(a, g)) continue;
    let n; try { n = doActivity(g, a.id, () => 0.5); } catch (e) { out.push(`THROWS ${a.id}@${place}: ${e.message}`); break; }
    const added = (n.life.log || []).slice((g.life.log || []).length).map((l) => l.text || String(l));
    const lineHits = Object.entries(REF).filter(([, rx]) => added.some((t) => rx.test(t))).map(([k]) => k);
    const all = [...new Set([...hits, ...lineHits])];
    if (all.length) out.push(`${a.id}@${place}  refs[${all.join(",")}]  "${a.name}"  log: ${added.join(" / ").slice(0, 120)}`);
    break;
  }
}
console.log(out.join("\n")); console.log(`\n${out.length} flagged`);
