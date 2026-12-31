// verifyMciTriage.mjs: START triage rules, tags, colour roles and command roles
// (src/mci/triage.js, src/mci/roles.js). Pure data and functions; no browser, no engine.
//   node src/scripts/verifyMciTriage.mjs
import {
  TAGS, TAG_KEYS, TAG_CSS, UNTAGGED_RANK, RESP_RATE_MAX, CAP_REFILL_MAX_S, STEP_QUESTIONS,
  isTag, rankOf, tagLabel, tagShort, tagFromColor, startTriage,
} from "../mci/triage.js";
import {
  ROLES, ROLE_KEYS, AGENCIES, AGENCY_KEYS, MEDICAL_ROLES, COMMAND_MODES, commandReady, commandGaps,
} from "../mci/roles.js";

let pass = 0, fail = 0;
const check = (n, ok, info = "") => { ok ? pass++ : fail++; console.log(`${ok ? "PASS" : "FAIL"} ${n}${info ? "  " + info : ""}`); };
const noDash = (s) => !/[\u2013\u2014]/.test(String(s));
const throws = (fn, re) => { try { fn(); return false; } catch (e) { return re ? re.test(e.message) : true; } };

// ---- The four START categories ----
check("four START categories, in transport order", TAG_KEYS.join(",") === "immediate,delayed,minor,expectant"
  && TAG_KEYS.every((k) => isTag(k) && TAGS[k].rank > 0)
  && TAGS.immediate.rank < TAGS.delayed.rank && TAGS.delayed.rank < TAGS.minor.rank && TAGS.minor.rank < TAGS.expectant.rank);
check("category colours follow START: red, yellow, green, black", TAGS.immediate.color === "red" && TAGS.delayed.color === "yellow"
  && TAGS.minor.color === "green" && TAGS.expectant.color === "black");
check("expectant is held back; the other three are transportable", TAGS.expectant.transportable === false
  && TAGS.immediate.transportable && TAGS.delayed.transportable && TAGS.minor.transportable);
check("an untagged casualty sorts behind every tag", !isTag(null) && !isTag("purple") && rankOf(null) === UNTAGGED_RANK && UNTAGGED_RANK > TAGS.expectant.rank && rankOf("minor") === 3);
check("labels read as category and colour", tagLabel("immediate") === "Immediate (Red)" && tagLabel("expectant") === "Expectant (Black)"
  && tagShort("delayed") === "Delayed" && tagLabel(null) === "Not tagged" && tagShort(undefined) === "Not tagged");
check("colour roles map to tags", tagFromColor("red") === "immediate" && tagFromColor("yellow") === "delayed"
  && tagFromColor("green") === "minor" && tagFromColor("black") === "expectant" && tagFromColor("blue") === null && tagFromColor(undefined) === null);
check("every category has a screen colour", TAG_KEYS.every((k) => /^#[0-9A-F]{6}$/i.test(TAG_CSS[k])));
check("START cut-offs are the published ones", RESP_RATE_MAX === 30 && CAP_REFILL_MAX_S === 2);

// ---- START algorithm ----
const r1 = startTriage({ walking: true });
check("walking casualty is Minor", r1.complete && r1.tag === "minor" && r1.step === "walking");
check("walking is decided before anything else is known", startTriage({ walking: true, breathing: false }).tag === "minor");
const p0 = startTriage({});
check("no findings yet: ask about walking first", !p0.complete && p0.tag === null && p0.next === "walking" && p0.question === STEP_QUESTIONS.walking);
check("not walking, breathing unknown: ask about breathing", startTriage({ walking: false }).next === "breathing");
const apneic = startTriage({ walking: false, breathing: false });
check("not breathing: ask about one airway position", !apneic.complete && apneic.next === "breathingAfterPosition");
check("still not breathing after the airway is opened: Expectant", startTriage({ walking: false, breathing: false, breathingAfterPosition: false }).tag === "expectant");
check("breathing again after the airway is opened: Immediate", startTriage({ walking: false, breathing: false, breathingAfterPosition: true }).tag === "immediate");
check("breathing rate over 30: Immediate", startTriage({ walking: false, breathing: true, respiratoryRate: 31 }).tag === "immediate"
  && startTriage({ walking: false, breathing: true, respiratoryRate: 36 }).tag === "immediate");
const at30 = startTriage({ walking: false, breathing: true, respiratoryRate: 30 });
check("breathing rate of 30 is not over the cut-off", !at30.complete && at30.next === "perfusion");
check("missing breathing rate: ask for it", startTriage({ walking: false, breathing: true }).next === "respiratoryRate");
const base = { walking: false, breathing: true, respiratoryRate: 20 };
check("no radial pulse: Immediate", startTriage({ ...base, radialPulse: false }).tag === "immediate" && startTriage({ ...base, radialPulse: false }).step === "perfusion");
check("capillary refill over 2 s: Immediate", startTriage({ ...base, capillaryRefillS: 3 }).tag === "immediate");
const refill2 = startTriage({ ...base, capillaryRefillS: 2 });
check("capillary refill of 2 s is adequate; ask about commands", !refill2.complete && refill2.next === "mentalStatus");
check("no perfusion finding at all: ask for it", startTriage({ ...base }).next === "perfusion");
check("does not follow simple commands: Immediate", startTriage({ ...base, radialPulse: true, followsCommands: false }).tag === "immediate"
  && startTriage({ ...base, radialPulse: true, followsCommands: false }).step === "mentalStatus");
const delayed = startTriage({ ...base, radialPulse: true, capillaryRefillS: 2, followsCommands: true });
check("not walking, breathing under 30, adequate perfusion, follows commands: Delayed", delayed.tag === "delayed" && delayed.step === "mentalStatus");
check("the education bank case (RR 20, refill 2 s, follows commands, fractured femur) is Delayed",
  startTriage({ walking: false, breathing: true, respiratoryRate: 20, capillaryRefillS: 2, followsCommands: true }).tag === "delayed");
const reasons = [r1, apneic, delayed,
  startTriage({ walking: false, breathing: false, breathingAfterPosition: false }),
  startTriage({ walking: false, breathing: false, breathingAfterPosition: true }),
  startTriage({ walking: false, breathing: true, respiratoryRate: 40 }),
  startTriage({ ...base, radialPulse: false }),
].map((r) => `${r.reason ?? ""} ${r.question ?? ""}`).join(" ");
check("triage reasons and questions carry no long dashes", noDash(reasons));

// ---- Command and medical roles ----
check("eight roles, three medical, three agencies", ROLE_KEYS.length === 8 && MEDICAL_ROLES.join(",") === "triage,treatment,transport"
  && AGENCY_KEYS.join(",") === "ems,fire,police" && ROLE_KEYS.every((r) => ROLES[r].label));
check("role text carries no long dashes", noDash([...ROLE_KEYS.map((r) => ROLES[r].label), ...AGENCY_KEYS.map((a) => AGENCIES[a]), ...Object.values(COMMAND_MODES)].join(" ")));
check("no plan: command is not set up", commandReady(null) === false && commandGaps(null).length === 4);
const plan = (o = {}) => ({ command: "single", agencies: [], roles: {}, ...o });
check("single command needs an incident commander and all three medical roles",
  !commandReady(plan({ roles: { incidentCommander: { unit: "medic1" }, triage: { unit: "medic1" }, treatment: { unit: "medic2" } } }))
  && commandGaps(plan({ roles: { incidentCommander: { unit: "medic1" }, triage: { unit: "medic1" }, treatment: { unit: "medic2" } } })).join() === "transport officer");
const ok = { incidentCommander: { unit: "medic1" }, triage: { unit: "bat1" }, treatment: { unit: "medic2" }, transport: { unit: "medic3" } };
check("single command with every role is set up", commandReady(plan({ roles: ok })) && commandGaps(plan({ roles: ok })).length === 0);
const meds = { triage: { unit: "a" }, treatment: { unit: "b" }, transport: { unit: "c" } };
check("unified command needs two agencies", !commandReady(plan({ command: "unified", agencies: ["ems"], roles: meds }))
  && /two agencies/.test(commandGaps(plan({ command: "unified", agencies: ["ems"], roles: meds })).join()));
check("unified command of two agencies with the medical roles is set up", commandReady(plan({ command: "unified", agencies: ["fire", "ems"], roles: meds })));
check("unified command does not need a separate incident commander", commandGaps(plan({ command: "unified", agencies: ["ems", "fire"], roles: meds })).length === 0);

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
