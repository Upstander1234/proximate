// A caller changing their story: the comparison between what the call record holds and what the
// caller just claimed, and the note written for the incident (src/dispatch/caller/revisions.js).
// Pure: no dispatch, no engine, no patient.
// Run: node src/scripts/verifyCallerRevisions.mjs
import { isChange, revisionsIn, revisionWords, revisionNote, valueWords } from "../dispatch/caller/revisions.js";

let pass = 0, fail = 0;
const ok = (name, cond, detail = "") => {
  if (cond) { pass++; return; }
  fail++;
  console.log(`FAIL ${name}${detail ? ` (${detail})` : ""}`);
};
const only = (prior, next) => revisionsIn(prior, next).map((r) => `${r.field}:${r.from}->${r.to}`).join(",");
const note = (prior, next) => revisionNote(revisionsIn(prior, next));

// --- A changed answer is caught -------------------------------------------------------------------
ok("breathing normal to none is a change", only({ breathing: "normal" }, { breathing: "none" }) === "breathing:normal->none");
ok("the note says both sides", note({ breathing: "normal" }, { breathing: "none" }) === "Caller changed their account: breathing was normal, now not breathing.", note({ breathing: "normal" }, { breathing: "none" }));
ok("awake to not awake", note({ conscious: "yes" }, { conscious: "no" }) === "Caller changed their account: the patient was awake, now not awake.", note({ conscious: "yes" }, { conscious: "no" }));
ok("patient count 1 to 3", note({ patients: "1" }, { patients: "3" }) === "Caller changed their account: patient count was 1, now 3.", note({ patients: "1" }, { patients: "3" }));
ok("drug use denied then suspected", note({ drugs: "denied" }, { drugs: "suspected" }) === "Caller changed their account: drug use was denied, now suspected.", note({ drugs: "denied" }, { drugs: "suspected" }));
ok("scene safe then not safe", note({ sceneSafe: "yes" }, { sceneSafe: "no" }) === "Caller changed their account: the scene was safe, now not safe.", note({ sceneSafe: "yes" }, { sceneSafe: "no" }));
ok("seizure present then none", note({ seizing: true }, { seizing: false }) === "Caller changed their account: seizure activity was present, now none.", note({ seizing: true }, { seizing: false }));
ok("medicines none then named", note({ meds: "none known" }, { meds: "lisinopril" }) === "Caller changed their account: the medicine list was none, now lisinopril.", note({ meds: "none known" }, { meds: "lisinopril" }));
ok("allergies none then named", note({ allergies: "none known" }, { allergies: "penicillin" }) === "Caller changed their account: the allergy list was none, now penicillin.", note({ allergies: "none known" }, { allergies: "penicillin" }));
ok("history none then named", note({ history: "none known" }, { history: "diabetes" }) === "Caller changed their account: the medical history was none, now diabetes.", note({ history: "none known" }, { history: "diabetes" }));
ok("both directions count: not breathing then normal", note({ breathing: "none" }, { breathing: "normal" }) === "Caller changed their account: breathing was not breathing, now normal.");
ok("bleeding heavy then none", note({ bleeding: "heavy" }, { bleeding: "none" }) === "Caller changed their account: bleeding was heavy, now none.");
ok("call type can change", only({ type: "medical" }, { type: "traffic" }) === "type:medical->traffic");

// --- What is not a change -------------------------------------------------------------------------
ok("a first claim is not a change", only({}, { breathing: "none", patients: "1" }) === "");
ok("the same answer twice is not a change", only({ breathing: "normal" }, { breathing: "normal" }) === "");
ok("case and spacing are not a change", only({ breathing: "Normal " }, { breathing: "normal" }) === "");
ok("did not know before and now does is not a change", only({ breathing: "unknown" }, { breathing: "none" }) === "");
ok("knew before and now cannot check is not a change", only({ breathing: "normal" }, { breathing: "unknown" }) === "");
ok("an allergy list now unknown is not a change", only({ allergies: "none known" }, { allergies: "unknown" }) === "");
ok("null values do not count", only({ history: null }, { history: "diabetes" }) === "" && only({ history: "diabetes" }, { history: null }) === "");
ok("address is a correction, not a changed story", only({ address: "12 Oak Street" }, { address: "14 Oak Street" }) === "");
ok("phone number is not a changed story", only({ callback: "555-0101" }, { callback: "555-0102" }) === "");
ok("caller name and relation are not", only({ callerName: "Jo", relation: "friend" }, { callerName: "Jo", relation: "neighbor" }) === "");
ok("a field not about the scene or patient is not", only({ mood: "calm" }, { mood: "upset" }) === "");
ok("isChange is two sided", isChange("breathing", "normal", "none") && isChange("breathing", "none", "normal"));
ok("isChange refuses non story fields", !isChange("address", "a", "b") && !isChange("breathing", "none", "none"));

// --- More than one at once, and words -----------------------------------------------------------------
{
  const n = note({ breathing: "normal", patients: "1", bleeding: "none" }, { breathing: "none", patients: "3", bleeding: "some" });
  ok("two changes make one note", n === "Caller changed their account: breathing was normal, now not breathing; patient count was 1, now 3; bleeding was none, now some.", n);
  ok("no note for no revision", revisionNote([]) === "");
  ok("one revision in words", revisionWords({ field: "patients", from: "1", to: "3" }) === "patient count was 1, now 3");
  ok("a field with no word list reads as stored", valueWords("patients", "3") === "3" && valueWords("complaint", "chest pain") === "chest pain");
  ok("a missing label falls back to the field name", revisionWords({ field: "x", from: "a", to: "b" }) === "x was a, now b");
  ok("notes carry no em or en dash", !/[—–]/.test(n + note({ breathing: "normal" }, { breathing: "none" })));
  ok("the revisions keep the old and the new value", (() => {
    const r = revisionsIn({ bleeding: "none" }, { bleeding: "heavy" })[0];
    return r.field === "bleeding" && r.from === "none" && r.to === "heavy";
  })());
}

console.log(`${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
