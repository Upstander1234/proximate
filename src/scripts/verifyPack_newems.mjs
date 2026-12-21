import pack, { newemsOf, nremtState, passProb, practiceScore, abilityOf, NREMT_FEE, MAX_ATTEMPTS, RETRY_WAIT_DAYS, PSYCH_FEE, LICENSE_DAYS } from "../campaign/content/newems.js";
import { rngOf, base, harness, structural, runAll } from "./_packKit.mjs";
const { ok, done } = harness("newems");
const act = (id) => pack.activities.find((a) => a.id === id);
const withN = (patch, extra = {}) => base({ ...extra, life: { newems: patch, ...(extra.life || {}) } });
const hit = () => 0.001, miss = () => 0.99;

structural(ok, pack);
runAll(ok, pack, withN({ nremt: { cognitive: true }, license: { status: "valid", expires: 999 }, hiring: { region: "balanced" }, partner: { kind: "angry" }, peerSupportOpen: true, career: { goal: "nursing" }, compassion: 3, coins: 2, fear: 3 }, { money: 5000 }));

// 1. NREMT: fee, wait period, attempt limit, refresher, early stop, overprediction.
const strong = base({ knowledge: 70, money: 1000 }), weak = base({ knowledge: 0, money: 1000 });
ok(passProb(strong) > 0.8 && passProb(weak) < 0.2, "ability drives pass probability");
const passed = act("newemsCognitive").run(strong, hit);
ok(nremtState(passed).cognitive && passed.money === 1000 - NREMT_FEE, "passing charges the fee and records the pass");
const failed = act("newemsCognitive").run(weak, miss);
ok(!nremtState(failed).cognitive && nremtState(failed).fails === 1 && nremtState(failed).nextDay === weak.life.day + RETRY_WAIT_DAYS, "failing sets a wait period");
ok(failed.life.mood < weak.life.mood && failed.confidence < weak.confidence && failed.money < weak.money, "a failure costs mood, confidence and money");
ok(act("newemsCognitive").block(failed) !== null && act("newemsCognitive").block({ ...failed, life: { ...failed.life, day: weak.life.day + RETRY_WAIT_DAYS } }) === null, "retake blocked until the wait ends");
ok(act("newemsCognitive").block(withN({ nremt: { attempts: MAX_ATTEMPTS } }, { money: 1000 })) !== null, "attempt limit blocks");
const three = withN({ nremt: { fails: 3 } }, { money: 1000 });
ok(act("newemsCognitive").block(three) !== null && act("newemsRefresher").block(three) === null, "three fails need a refresher first");
ok(nremtState(act("newemsRefresher").run(three, rngOf(1))).fails === 0 && act("newemsRefresher").block(base()) !== null, "refresher clears the fails and is hidden otherwise");
ok(act("newemsCognitive").block(base({ money: 10 })) !== null, "cannot pay the fee");
const studied = act("newemsStudy").run(base(), rngOf(1));
ok(abilityOf(studied) > abilityOf(base()) && practiceScore(studied) - practiceScore(base()) > (abilityOf(studied) - abilityOf(base())) , "study helps, but the practice score overpredicts the real gain");

// Psychomotor needs the cognitive pass, issues a license on success.
ok(act("newemsPsychomotor").block(base({ money: 1000 })) !== null && act("newemsPsychomotor").block(passed) === null, "psychomotor needs the cognitive pass");
const lic = act("newemsPsychomotor").run(passed, hit);
ok(newemsOf(lic).license.status === "valid" && newemsOf(lic).license.expires === lic.life.day + LICENSE_DAYS && newemsOf(lic).nremt.passed && lic.money === passed.money - PSYCH_FEE, "passing both issues a license");
const flunk = act("newemsPsychomotor").run(passed, miss);
ok(!newemsOf(flunk).nremt.passed && newemsOf(flunk).license.status === "none", "failing the skills exam issues nothing");

// 2. Licensing: expiry, offense, renewal, reciprocity.
const valid = withN({ license: { status: "valid", expires: 20 } }, { life: { day: 20 } });
ok(newemsOf(pack.hooks.day(valid, miss)).license.status === "valid", "license holds on the expiry day");
const lapsed = pack.hooks.day({ ...valid, life: { ...valid.life, day: 21 } }, miss);
ok(newemsOf(lapsed).license.status === "expired", "license lapses after expiry");
const offense = pack.hooks.shiftDone(lapsed, "x", miss);
ok(offense.reputation < lapsed.reputation && pack.hooks.shiftDone(valid, "x", miss).reputation === valid.reputation, "working on an expired card is an offense");
const renewed = act("newemsRenew").run(lapsed, rngOf(1));
ok(newemsOf(renewed).license.status === "valid" && act("newemsRenew").block(base()) !== null, "renewal restores it, nothing to renew without one");
ok(act("newemsReciprocity").block(lapsed) !== null && act("newemsReciprocity").block(valid) === null, "reciprocity needs a valid license");

// 3. Hiring: saturation lowers odds, disclosure lowers them more, hiding risks discovery.
const rate = (region, disclose) => { let n = 0; for (let s = 1; s <= 300; s++) { const g = withN({ nremt: { passed: true }, license: { status: "valid", expires: 999 }, hiring: { region } }); if (newemsOf((disclose ? act("newemsDisclose") : act("newemsHide")).run(g, rngOf(s))).hiring.hired) n++; } return n; };
ok(rate("starved", false) > rate("balanced", false) && rate("balanced", false) > rate("flooded", false), "saturated regions hire less");
ok(rate("balanced", true) < rate("balanced", false), "disclosure costs a little in odds");
ok(act("newemsHide").block(base()) !== null, "cannot apply without passing and a license");
const hired = withN({ nremt: { passed: true }, license: { status: "valid", expires: 999 }, hiring: { hired: true, disclosed: false, turnoverHigh: true } });
ok(pack.hooks.week(hired, hit).reputation < 0 && pack.hooks.week(withN({ ...hired.life.newems, hiring: { hired: true, disclosed: true } }), hit).reputation === 0, "hidden history is discovered later, disclosed history is not");
ok(pack.hooks.week(hired, miss).life.burnout > hired.life.burnout, "high-turnover employer raises burnout");

// 4. Fear: exposure lowers it, avoidance raises it, high fear freezes, first death opens peer support.
ok(newemsOf(act("newemsExposure").run(base(), rngOf(1))).fear === 4 && newemsOf(act("newemsAvoid").run(base(), rngOf(1))).fear === 6, "exposure lowers, avoidance raises fear");
ok(act("newemsExposure").block(withN({ fear: 0 })) !== null, "no exposure when unafraid");
const frozen = pack.hooks.callDone(withN({ fear: 8 }, { confidence: 10 }), { died: false, correct: true }, hit);
ok(frozen.confidence < 10 && pack.hooks.callDone(withN({ fear: 2 }, { confidence: 10 }), { died: false, correct: true }, hit).confidence === 10, "high fear can freeze you, low fear cannot");
const death = pack.hooks.callDone(base(), { died: true, correct: false }, miss);
ok(newemsOf(death).firstDeath && newemsOf(death).peerSupportOpen && death.life.mood < base().life.mood, "first death hurts and opens peer support");
const second = pack.hooks.callDone(death, { died: true, correct: false }, miss);
ok(second.life.mood === death.life.mood, "only the first death is the first death");
ok(act("newemsPeer").block(base()) !== null && newemsOf(act("newemsPeer").run(death, rngOf(1))).peerSupportOpen === false && act("newemsPeer").run(death, rngOf(1)).life.mood > death.life.mood, "peer support helps once");
const therapy = act("newemsTherapy").run(withN({ compassion: 5 }, { life: { burnout: 20 } }), rngOf(1));
ok(newemsOf(therapy).compassion === 2 && therapy.life.burnout === 15, "therapy lowers compassion fatigue and burnout");

// 5. Partner: choices differ in outcome; safety report only helps a real issue.
const prob = (kind) => withN({ partner: { kind } });
ok(act("newemsPartnerTalk").block(base()) !== null && act("newemsPartnerTalk").block(prob("angry")) === null, "partner actions need a partner problem");
ok(newemsOf(act("newemsPartnerTalk").run(prob("angry"), hit)).partner.resolved && !newemsOf(act("newemsPartnerTalk").run(prob("angry"), miss)).partner.resolved, "talking sometimes works");
ok(newemsOf(act("newemsPartnerSwap").run(prob("angry"), rngOf(1))).partner.standing < 50, "a new partner spends standing");
ok(act("newemsPartnerReport").run(prob("wrong"), rngOf(1)).reputation > 0 && act("newemsPartnerReport").run(prob("loud"), rngOf(1)).reputation < 0, "a safety report helps only for a real safety issue");
ok(act("newemsPartnerEndure").run(prob("angry"), rngOf(1)).morale < 50, "enduring costs morale");
ok(newemsOf(act("newemsPartnerTalk").run(prob("angry"), hit)).partner.resolved && act("newemsPartnerTalk").block(act("newemsPartnerTalk").run(prob("angry"), hit)) !== null, "resolved problems close");
ok(pack.hooks.week(withN({ partner: { kind: "angry", standing: 10 } }), miss).morale < 50 && pack.hooks.week(withN({ partner: { kind: "angry", standing: 60 } }), miss).morale === 50, "a bad partner relationship wears on morale");
const assigned = pack.hooks.shiftDone(base(), "x", () => 0.1);
ok(newemsOf(assigned).partner.kind !== null, "a partner problem can appear on a shift");

// 6. Physical: gym and technique cut injury odds; injury pays workers comp; soreness fatigues.
const injuries = (patch) => { let n = 0; for (let s = 1; s <= 4000; s++) if (pack.hooks.shiftDone(withN(patch), "x", rngOf(s)).life.log.some((l) => /back/.test(l.text))) n++; return n; };
const plain = injuries({}), gym = injuries({ physical: { gym: true } }), trained = injuries({ physical: { gym: true, drill: 5 } });
ok(plain > gym && gym > trained && trained > 0, `gym and drills cut injuries (${plain}, ${gym}, ${trained})`);
const hurt = Array.from({ length: 4000 }, (_, s) => pack.hooks.shiftDone(base({ money: 0 }), "x", rngOf(s + 1))).find((o) => o.life.log.some((l) => /back/.test(l.text)));
ok(hurt && hurt.money === 240 && newemsOf(hurt).physical.injuredUntil === base().life.day + 7, "injury pays two thirds of a week's wage and sets recovery");
ok(pack.hooks.day(hurt, miss).fatigue > hurt.fatigue && pack.hooks.day({ ...hurt, life: { ...hurt.life, day: 99 } }, miss).fatigue === hurt.fatigue, "soreness fatigues until healed");
ok(newemsOf(act("newemsGym").run(base(), rngOf(1))).physical.gym && newemsOf(act("newemsStairChair").run(base(), rngOf(1))).physical.drill === 1, "gym plan and drill record");

// 7. Compassion fatigue builds with calls and costs burnout past the line.
let c = base(); for (let i = 0; i < 9; i++) c = pack.hooks.callDone(c, { died: false, correct: true }, miss);
ok(newemsOf(c).compassion === 9 && pack.hooks.week(c, miss).life.burnout > 0 && pack.hooks.week(withN({ compassion: 2 }), miss).life.burnout === 0, "compassion fatigue costs burnout only past the line");
ok(newemsOf(act("newemsDecompress").run(c, rngOf(1))).compassion === 7 && act("newemsDecompress").block(base()) !== null, "decompressing lowers it");

// 8. Culture: coins are social capital; Ricky behavior costs reputation weekly once repeated.
const coined = withN({ coins: 2 });
ok(act("newemsCoin").run(coined, rngOf(1)).reputation === 1 && newemsOf(act("newemsCoin").run(coined, rngOf(1))).coins === 1 && act("newemsCoin").block(base()) !== null, "trading a coin spends it for standing");
let ricky = base(); for (let i = 0; i < 3; i++) ricky = act("newemsRickyOff").run(ricky, rngOf(1));
ok(pack.hooks.week(ricky, miss).reputation < ricky.reputation && pack.hooks.week(withN({ ricky: 1 }), miss).reputation === 0, "Ricky Rescue behavior costs standing only when repeated");

// 9. Career: plan, prerequisites burn you out, application needs the units.
const planned = act("newemsPlan").run(base(), rngOf(1));
ok(newemsOf(planned).career.goal && act("newemsPlan").block(planned) !== null && act("newemsPrereq").block(base()) !== null, "plan first, then classes");
const classy = act("newemsPrereq").run(planned, rngOf(1));
ok(newemsOf(classy).career.progress === 1 && classy.life.burnout === planned.life.burnout + 1, "each class advances and burns you out a little");
ok(act("newemsApplyProgram").block(classy) !== null && act("newemsApplyProgram").block(withN({ career: { goal: "medic", progress: 5 } })) === null, "applying needs the prerequisites");

// 10. Social cost: heavy shift weeks strain friends and family closeness.
const phoneG = (n) => base({ life: { newems: { social: { shiftsThisWeek: 3, missed: n } }, phone: { contacts: [{ id: "f1", relationship: "friend", closeness: 50 }, { id: "f2", relationship: "family", closeness: 50 }] } } });
const strain = pack.hooks.week(phoneG(1), miss);
ok(strain.life.phone.contacts.every((x) => x.closeness === 49) && newemsOf(strain).social.missed === 0, "second heavy week lowers closeness and resets the count");
const light = pack.hooks.week(base({ life: { newems: { social: { shiftsThisWeek: 1, missed: 1 } }, phone: { contacts: [{ id: "f1", relationship: "friend", closeness: 50 }] } } }), miss);
ok(light.life.phone.contacts[0].closeness === 50, "light weeks cost nothing");

// Status.
ok(pack.status(lapsed).some((x) => x.label === "License expired") && pack.status(base()).length === 0, "status flags an expired license only when expired");
done();
