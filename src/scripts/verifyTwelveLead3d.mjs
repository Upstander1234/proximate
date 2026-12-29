// verifyTwelveLead3d.mjs: electrode placement and what the printed 12-lead records from it
// (twelveLeadElectrodes.js, twelveLead.js). Pure logic, runs in Node.
//   node src/scripts/verifyTwelveLead3d.mjs
import { twelveLead, LEAD_NAMES } from "../twelveLead.js";
import { ecgSample } from "../sim3d/equipment/monitorLogic.js";
import { physicianReply } from "../sim3d/interact/twelveLeadCall.js";
import { STANDARD_LIMBS, V_SITES, CHEST_ELECTRODES, ribY, feelAt, electrodeRecipe, missingLimbs, monitorGains } from "../twelveLeadElectrodes.js";

let failed = 0;
const check = (name, ok, extra = "") => { console.log(`${ok ? "PASS" : "FAIL"} ${name} ${extra}`); if (!ok) failed++; };

const snap = { seed: 7, hr: 80, ecg: "stemi", infarctTerritory: "inferior", qrsWidth: 0.09, pr: 0.16 };
const chest = Object.fromEntries(CHEST_ELECTRODES.map((id) => [id, { part: "torso", ...V_SITES[id] }]));
const right = { ...STANDARD_LIMBS, ...chest };
const mean = (pts) => pts.reduce((n, p) => n + p[1], 0) / pts.length;
const peak = (pts) => pts.reduce((n, p) => (Math.abs(p[1]) > Math.abs(n) ? p[1] : n), 0);
const swing = (pts) => Math.max(...pts.map((p) => p[1])) - Math.min(...pts.map((p) => p[1]));

const plain = twelveLead(snap), good = twelveLead({ ...snap, electrodes: right });
check("a correct job prints exactly what the 2D game prints", JSON.stringify(plain) === JSON.stringify(good));

const armsSwapped = { ...right, RA: STANDARD_LIMBS.LA, LA: STANDARD_LIMBS.RA };
const arms = twelveLead({ ...snap, electrodes: armsSwapped });
check("arm wires swapped: lead I upside down", peak(plain.leads.I) > 0.4 && peak(arms.leads.I) < -0.4, `${peak(plain.leads.I).toFixed(2)} ${peak(arms.leads.I).toFixed(2)}`);
check("arm wires swapped: II and III trade places", Math.abs(mean(arms.leads.II) - mean(plain.leads.III)) < 0.03 && Math.abs(mean(arms.leads.III) - mean(plain.leads.II)) < 0.03);
check("arm wires swapped: the axis goes rightward", arms.meta.axes === "130 / 120 / 140", arms.meta.axes);
check("arm wires swapped: chest leads unchanged", ["V1", "V4", "V6"].every((n) => Math.abs(peak(arms.leads[n]) - peak(plain.leads[n])) < 0.05));
check("legs swapped changes nothing", JSON.stringify(twelveLead({ ...snap, electrodes: { ...right, RL: STANDARD_LIMBS.LL, LL: STANDARD_LIMBS.RL } })) === JSON.stringify(plain));

const armOnLeg = { ...right, RA: STANDARD_LIMBS.RL, RL: STANDARD_LIMBS.RA };
const flat = twelveLead({ ...snap, electrodes: armOnLeg });
check("right arm and right leg wires swapped: lead II is nearly flat", swing(flat.leads.II) < 0.05 && swing(flat.rhythm) < 0.05, swing(flat.leads.II).toFixed(3));

const noV4 = { ...right }; delete noV4.V4;
const miss = twelveLead({ ...snap, electrodes: noV4 });
check("a chest electrode left off prints a flat line", swing(miss.leads.V4) < 0.05 && swing(miss.leads.V5) > 0.5);
check("limb electrodes missing are named", missingLimbs({ RA: STANDARD_LIMBS.RA }).join() === "LA,RL,LL");

const v = electrodeRecipe({ ...right, V1: right.V4, V4: right.V1 }).leads;
check("chest wires swapped record from where they sit", v.V1[0][0] === "V4" && v.V4[0][0] === "V1");
check("a sticker a little off still reads its own site", electrodeRecipe({ ...right, V4: { part: "torso", s: 0.104, y: -0.172 } }).leads.V4[0][0] === "V4");
check("every lead prints for any placement", LEAD_NAMES.every((n) => twelveLead({ ...snap, electrodes: { ...right, V2: { part: "armL", s: 0.23, y: -0.2 } } }).leads[n].length === 625));

// The monitor's own lead II trace follows the limb wires.
const swapped = (a, b) => monitorGains({ ...right, [a]: STANDARD_LIMBS[b], [b]: STANDARD_LIMBS[a] });
const beat = (gains) => Array.from({ length: 100 }, (_, i) => ecgSample("sinus", { phase: i / 100, hr: 75, gains }));
const top = (pts) => pts.reduce((n, p) => (Math.abs(p) > Math.abs(n) ? p : n), 0);
check("monitor: wires on their own limbs leave lead II alone", monitorGains(right) === null && swapped("RL", "LL") === null);
check("monitor: arm wires swapped shows a smaller lead II", top(beat(swapped("RA", "LA"))) > 0.4 && top(beat(swapped("RA", "LA"))) < 0.7 * top(beat(null)), top(beat(swapped("RA", "LA"))).toFixed(2));
check("monitor: right arm and left leg swapped turns lead II upside down", top(beat(swapped("RA", "LL"))) < -0.8, top(beat(swapped("RA", "LL"))).toFixed(2));
check("monitor: right arm and right leg swapped is nearly flat", swing(beat(swapped("RA", "RL")).map((v, i) => [i, v])) < 0.1);

// The chest under the fingers: a rib and a space alternate down both V4's line and the sternum's edge.
for (const s of [0.03, 0.095]) {
  let ribs = 0, was = "";
  for (let y = ribY(0, s) + 0.01; y > ribY(5, s) - 0.007; y -= 0.001) {
    const f = feelAt(s, y);
    if (f === "A rib" && was !== "A rib") ribs++;
    was = f;
  }
  check(`six ribs to feel at s=${s}`, ribs === 6, String(ribs));
}
// V3 is only "between V2 and V4", which is over a rib; the other five are in a space.
for (const id of ["V1", "V2", "V4", "V5", "V6"]) check(`${id}'s site is in a space`, feelAt(V_SITES[id].s, V_SITES[id].y) === "Soft, between two ribs");

// Sending the strip to the hospital: the physician reads what was printed, or sends it back.
const scen = {}, sent = (electrodes, extra) => physicianReply({ ...scen, ...extra }, {}, { ...snap, electrodes });
check("a good strip is read back as the 2D game reads it", sent(right).line === "We have your twelve-lead. Read is: ST ELEVATION - inferior leads (II, III, aVF).", sent(right).line);
check("a scenario's own finding wins, with no em dash", sent(right, { probes: { ecg: () => ({ say: "Anterior STEMI \u2014 big." }) } }).read === "Anterior STEMI, big.");
check("crossed limb wires are sent back", sent(armsSwapped).read === null && /crossed/.test(sent(armsSwapped).line));
check("a missing chest sticker is sent back", sent(noV4).read === null && /flat chest leads/.test(sent(noV4).line));

console.log(failed ? `${failed} FAILED` : "all passed");
process.exit(failed ? 1 : 0);
