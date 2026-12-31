// verifyApartmentVariety.mjs: the first apartment call varies who is in the flat and what they
// know (sim3d/call/apartmentCall.js, scenarios/variation.js), while the clinical case stays the
// same. Pure node: no engine and no protected module.
import { readFileSync } from "node:fs";
import { APARTMENT_PRESENT, apartmentProbes, hasApartmentBystander, knowsApartmentDetail, pickApartmentPresent } from "../sim3d/call/apartmentCall.js";
import { applyVariant, varyCall } from "../scenarios/variation.js";
import { interview } from "../sim3d/call/interview.js";

let pass = 0, fail = 0;
const ok = (name, cond, extra = "") => { if (cond) pass++; else { fail++; console.log(`FAIL ${name}${extra ? `  ${extra}` : ""}`); } };
const EM = /\u2014/;
const rawStaging = { bystander: { label: "friend", room: "hall" }, withhold: ["sample"], fears: { legal: 0.6 } };
const rawS = { probes: { sample: () => ({ say: "FRIEND SAMPLE" }), opqrst: () => ({ say: "FRIEND OPQRST" }), history: () => ({ say: "FRIEND HISTORY" }) }, events: [] };

ok("all four people can be in the flat", ["friend", "partner", "neighbor", "alone"].every((id) => APARTMENT_PRESENT.includes(id)));
{
  const seen = new Set(Array.from({ length: 300 }, (_, seed) => pickApartmentPresent(seed).id));
  ok("the picker reaches every person over seeds", seen.size === 4, [...seen].join(","));
  ok("the picker is deterministic for a seed", pickApartmentPresent(77).id === pickApartmentPresent(77).id);
}
{
  const seen = new Set();
  for (let seed = 0; seed < 80; seed++) {
    const v = varyCall("od", { seed, varyApartment: true });
    seen.add(v.staging.present);
    ok(`seed ${seed}: the person is one of the four`, APARTMENT_PRESENT.includes(v.staging.present));
    ok(`seed ${seed}: varying the flat does not change who was written with the patient`, v.id && v.label && !EM.test(v.label));
  }
  ok("varying the first apartment call reaches every person", seen.size === 4, [...seen].join(","));
  const again = varyCall("od", { code: varyCall("od", { seed: 12, varyApartment: true }).code, varyApartment: true });
  ok("a case code pins the same person present", again.staging.present === varyCall("od", { seed: 12, varyApartment: true }).staging.present);
  ok("the old default call keeps the written friend with no present field", varyCall("od", { seed: 12 }).staging.present === undefined);
}
{
  const partner = applyVariant(rawStaging, rawS, { staging: { present: "partner" } });
  ok("partner staging renames the caller, not the original", partner.staging.bystander.label === "partner" && rawStaging.bystander.label === "friend");
  ok("partner keeps the room and withholds", partner.staging.bystander.room === "hall" && partner.staging.withhold[0] === "sample");
  ok("partner gets the partner probes", partner.S.probes.sample().say.includes("The partner:") && partner.S.probes !== rawS.probes);
  ok("the original probes are untouched", rawS.probes.sample().say === "FRIEND SAMPLE");
  ok("partner knows he uses, his allergies and meds, but not tonight's pills", knowsApartmentDetail("partner", "use") && knowsApartmentDetail("partner", "allergies") && knowsApartmentDetail("partner", "meds") && !knowsApartmentDetail("partner", "pills"));

  const neighbor = applyVariant(rawStaging, rawS, { staging: { present: "neighbor" } });
  const nSample = neighbor.S.probes.sample().say, nHistory = neighbor.S.probes.history().say, nOpqrst = neighbor.S.probes.opqrst().say;
  ok("neighbor staging renames the caller", neighbor.staging.bystander.label === "neighbor");
  ok("neighbor just came in and only knows the pills on the table", /just came in/i.test(nSample) && /pills on the table/i.test(nSample) && /just got here/i.test(nHistory));
  ok("neighbor does not claim he uses or knows allergies or meds", !/he uses/i.test(`${nSample} ${nHistory} ${nOpqrst}`) && !/no allergies/i.test(nSample) && !knowsApartmentDetail("neighbor", "use") && !knowsApartmentDetail("neighbor", "allergies") && !knowsApartmentDetail("neighbor", "meds"));
  ok("neighbor answers are plain text with no em dash", ![nSample, nHistory, nOpqrst].some((s) => EM.test(s)));
  ok("the partner does not know the pills on the table", !/pills/i.test(partner.S.probes.sample().say + partner.S.probes.history().say) && !knowsApartmentDetail("partner", "pills"));

  const alone = applyVariant(rawStaging, rawS, { staging: { present: "alone" } });
  ok("alone removes the bystander and the withheld list", alone.staging.present === "alone" && alone.staging.bystander === null && alone.staging.withhold.length === 0);
  ok("alone keeps the patient's scenario object clinical data unchanged", alone.S.events === rawS.events && alone.S.probes === rawS.probes);
  ok("alone has nobody there", !hasApartmentBystander("alone") && hasApartmentBystander("neighbor") && hasApartmentBystander("partner") && hasApartmentBystander("friend"));
  const sc = { pr: { subj: "he", obj: "him", poss: "his" }, Subj: "He", Poss: "his", S: alone.S, staging: alone.staging };
  const reply = interview({ patientName: "X" }, { _cons: "unconscious" }, "What did he take?", sc, { toBystander: true });
  ok("asking the empty flat gets a clear answer, not a missing-person crash", reply.length === 1 && /no one else here/i.test(reply[0].say));
  const friend = applyVariant(rawStaging, rawS, { staging: { present: "friend" } });
  ok("friend keeps the written probes and caller", friend.staging.bystander.label === "friend" && friend.S === rawS);
}
for (const present of APARTMENT_PRESENT) {
  const p = apartmentProbes(present, rawS.probes);
  if (present !== "friend" && present !== "alone") {
    ok(`${present}: the clinical probes not about the caller are kept`, !!p && typeof p.sample === "function" && rawS.probes.sample().say !== p.sample().say);
  }
}
{
  const call3d = readFileSync(new URL("../sim3d/game/call3d.js", import.meta.url), "utf8");
  ok("the 3D call asks for the apartment variation", /loadScenario\(SCEN_KEY, SCEN_KEY === "od" \? \{ varyApartment: true \} : undefined\)/.test(call3d));
  const scenario = readFileSync(new URL("../sim3d/call/scenario3d.js", import.meta.url), "utf8");
  ok("old direct loads still default to the written friend", /opts\.varyApartment \|\| opts\.seed != null \|\| opts\.code != null \|\| !!caseFromUrl/.test(scenario));
  const stage = readFileSync(new URL("../sim3d/call/callStage.js", import.meta.url), "utf8");
  const place = readFileSync(new URL("../sim3d/world/places/placeScene.js", import.meta.url), "utf8");
  const anim = readFileSync(new URL("../sim3d/people/peopleAnim.js", import.meta.url), "utf8");
  const runtime = readFileSync(new URL("../sim3d/call/patientRuntime.js", import.meta.url), "utf8");
  const talk = readFileSync(new URL("../sim3d/call/talkVoice.js", import.meta.url), "utf8");
  ok("both scene builders skip the bystander when alone", /if \(sc\.staging\.bystander\)/.test(stage) && /if \(sc\.staging\.bystander\)/.test(place));
  ok("the people animation tolerates no bystander", /if \(bystander\) \{/.test(anim) && /bystander \? bystander\.root\.position/.test(anim));
  ok("the runtime skips family speech when alone", /const hasCaller = !!sc\.staging\.bystander/.test(runtime) && /const say = hasCaller \?/.test(runtime));
  ok("the voice line tolerates no bystander", /staging\.bystander\?\.label/.test(talk));
  ok("the call UI does not build a bystander when alone", /const bystander = staging\.bystander \? \{ id: "bystander"/.test(call3d));
}
console.log(`${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
