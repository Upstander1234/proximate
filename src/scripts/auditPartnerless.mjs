// Audit: on a fresh life with no partner, no dating matches and no phone contacts, list every activity that is
// available (blockedReason null) and every event that is eligible whose name/text assumes a partner, ex, match or contact.
// Run: node src/scripts/auditPartnerless.mjs
import { newLife, ACTIVITIES, blockedReason, LOCATIONS, doActivity } from "../campaign/life.js";
import { EVENTS } from "../campaign/storyEvents.js";

const RX = /partner|boyfriend|girlfriend|spouse|husband|wife|fianc|\bex\b|ghost|breakup|break up|anniversary|\bdate\b|dating|match|propose|wedding|kiss|romance|flirt|crush|left on read|leave them on read/i;
const base = () => ({ level: "layperson", fatigue: 10, money: 500, reputation: 0, fitness: 10, knowledge: 10, confidence: 10, playerFirst: "Sam", pronouns: "they",
  life: { ...newLife("university"), jobs: [], seen: { arrival: true, opening: true, diner_collapse: true }, flags: { openingDone: true }, day: 70 } });
const out = [];
for (const a of ACTIVITIES) {
  const text = `${a.id} ${a.name} ${a.desc || ""}`;
  if (!RX.test(text)) continue;
  for (const place of a.at || []) {
    if (!LOCATIONS[place]) continue;
    const g = base(); g.life.location = place; g.life.hour = a.from ?? 12; if (a.days) g.life.day = 70 - ((70 - 1) % 7) + a.days[0];
    const why = blockedReason(a, g);
    if (!why) { let ran = "ok"; try { const n = doActivity(g, a.id, () => 0.5); ran = n === g ? "NO-OP" : "ran"; } catch (e) { ran = "THROWS " + e.message; } out.push(`ACT   ${a.id} @${place}: AVAILABLE with no partner (${ran})  "${a.name}"`); break; }
  }
}
for (const ev of EVENTS) {
  const text = `${ev.id} ${ev.t || ev.title || ""} ${JSON.stringify(ev.lines || ev.l || "")}`;
  if (!RX.test(text)) continue;
  const places = ev.where === "any" || !ev.where ? ["home"] : [].concat(ev.where);
  const g = base(); g.life.location = places[0];
  let w = true; try { w = !ev.when || !!ev.when(g); } catch { w = false; }
  if (w) out.push(`EVENT ${ev.id}: eligible with no partner (chance ${ev.chance ?? "story"})  "${ev.t || ev.title || ""}"`);
}
console.log(out.join("\n"));
console.log(`\n${out.length} suspicious items`);
