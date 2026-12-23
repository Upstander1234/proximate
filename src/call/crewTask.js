// crewTask.js: what a crew member's finished task does to the call. Extracted unchanged from
// App.jsx (roadmap Phase 1) so the 2D game and the 3D call carry one copy of the rule.
import { curve } from "../util.js";
import { BAGS, RN, STANDARD_BAG_KEYS } from "../gear.js";
import { DRUGS } from "../data/drugs.js";
import { PROCS } from "../data/procedures.js";
import { STOCK_ITEMS } from "../data/loadout.js";
import { SCEN } from "../data/scenarios.js";
import { giveDose } from "../physiology.js";
import { CONDITIONS } from "../physio/conditions.js";
import { woundDef } from "../physio/wounds.js";
import { CLOTH_LOCK, REGION_LABEL } from "../clothing.js";
import { LIB } from "../actions.js";
import { bagsForVehicle } from "../fleet.js";
import { orderBlockReason, orderGateCtx } from "../orderGates.js";
import { IV_GAUGES, DEFAULT_IV_GAUGE, observedLimbWounds, defaultTqLimb, defaultIvSite, validateTarget } from "../orderTargets.js";
import { buildCustomScenario } from "../data/customScenario.js";
import { DEVICES } from "../devices.js";
import { pron } from "../pronouns.js";
import { meterReading, readingSuspect } from "./glucometer.js";
import { completionLine, stampTask, recordDeviceReadings } from "../traceRules.js";

export const limitedItemsActive=(s)=>s.gmode==="career"||(s.gmode==="sandbox"&&!!s.limitedItems);
export const consumeStock=(s,itemId)=>{if(!itemId||!s.supplyStock)return;
  s.supplyStock={...s.supplyStock,[itemId]:Math.max(0,(s.supplyStock[itemId]??0)-1)};
  if((s.supplyStock[itemId]??0)<=0) s.stockoutThisCall=1;};
export const scenOf=(s)=>s.scen==="custom"?(s.customParams?buildCustomScenario(s.customParams):null):SCEN[s.scen];
export const conditionHas=(condKey,key)=>Array.isArray(condKey)?condKey.includes(key):condKey===key;
export const patientAge=(s)=>s.patient?.ageProfile?.age??scenOf(s)?.patient?.age??null;
export const crewGateCtx=(s,v)=>orderGateCtx(s,v,conditionHas(scenOf(s)?.condition,"fbao"),patientAge(s));
export const crewGateReason=(s,v,taskId)=>orderBlockReason(taskId,crewGateCtx(s,v));
export const woundsFor=(condKey)=>{const keys=Array.isArray(condKey)?condKey:[condKey];
  return keys.reduce((acc,k)=>({...acc,...(CONDITIONS[k]?.wounds||{})}),{});};
export const orderTargetState=(s,taskId,exceptCrewId)=>({
  observed:observedLimbWounds(woundsFor(scenOf(s)?.condition),s.exposed,woundDef),
  done:s.done||{},ivSites:s.ivSites||[],
  pending:Object.entries(s.cBusy||{}).filter(([id,b])=>id!==exceptCrewId&&b?.taskId===taskId&&b?.target?.limb).map(([,b])=>b.target.limb)});
export const resolveOrderTarget=(s,t,target,exceptCrewId)=>{
  if(!t.tqAttempt&&!t.ivAttempt) return null;
const st=orderTargetState(s,t.id,exceptCrewId);
const limb=target?.limb||(t.tqAttempt?defaultTqLimb(st):defaultIvSite(st))||null;
  return t.ivAttempt?{limb,gauge:IV_GAUGES.includes(target?.gauge)?target.gauge:DEFAULT_IV_GAUGE}:{limb};};
export const NOSTACK=["cpr","bvm","mouthMask","mouthMouth"];   // continuous procedures — one at a time
export const deviceRegionLocked=(s,deviceId)=>{
  const region=DEVICES[deviceId]?.region;
  return !!(region&&CLOTH_LOCK[region]?.includes(`attach_${deviceId}`)&&!s.exposed?.[region]);
  };
export const srcOf=(id)=>DRUGS[id]||PROCS[id];
export const doseActive=(s,id)=>{const src=srcOf(id); if(!src) return false;
  return (s.doses||[]).some(d=>d.id===id&&(d.patientId==null||d.patientId===s.activePatientId)&&curve(s.t-d.at,src.onset||30,src.dur||600)>0);};

export function createCrewTask() {
  return (c,t,target)=>(m,v)=>{
    const pr=pron(scenOf(m));
    // Indication re-check at completion (src/orderGates.js): the rhythm or
    // state can change while the task timer runs (VF converts, the patient
    // wakes, the seizure stops), so a dose task re-reads the gate here and
    // delivers nothing if it no longer applies.
    if(t.dose){const why=crewGateReason(m,v,t.id);
      if(why) return {say:`${c.name.toUpperCase()}: "${why}"`,kind:"warn"};}
    if(t.vitals){
      // Crew are held to the same equipment limits the player already is —
      // HR/RR are manual skills (a pulse count at the wrist, a chest count),
      // real without any device, but SpO2 needs a pulse ox on the patient
      // and a cuff BP needs the cuff on, exactly like the player's own
      // deviceActs()/attach_<id> actions (App.jsx, above) require before
      // either reading is obtainable at all. A crew member reporting a
      // number for a vital nothing is actually attached to read was a real
      // gap — this reuses the SAME g.devices bookkeeping the player's own
      // pulseox/bpcuff actions already write.
      const hasPO=!!(m.devices?.pulseox&&DEVICES.pulseox.reads(v)), hasBP=!!m.devices?.bpcuff;
      m.vitals={...m.vitals,HR:{value:`${v.hr}`,at:m.t},RR:{value:`${v.rr}`,at:m.t},
        ...(hasBP?{"BP (R)":{value:`${v.sbp}/${v.dbp}`,at:m.t}}:{}),
        };
      if(hasPO) m.vitals=recordDeviceReadings(m.vitals,{pulseox:1},v,m.t,DEVICES);
      m.done=stampTask(m.done,t,m.t);
      const parts=[`${v.hr}`, hasBP?`${v.sbp} over ${v.dbp}`:"no cuff on, no blood pressure",
        hasPO?`sats ${v.spo2}`:m.devices?.pulseox?"pulse ox is not picking up, no sats":"no pulse ox on, no sats", `respers ${v.rr}`];
      return {say:`${c.name.toUpperCase()}: "${parts.join(", ")}."`,kind:(hasBP&&hasPO)?"good":"warn"};}
    // Mirrors the vitals branch above, for TASKS' glucoseCheck flag (LA
    // County TP 1203, Diabetic Emergencies). Stamps done.gluc so this reads
    // as complete to anything checking the same key the player's own "gluc"
    // action sets (BodyMap's touched-region marker, once-per-call gating).
    if(t.glucoseCheck){
      // What the METER read, not the engine's true glucose: the same gap the vitals
      // branch above closed for a pulse ox nobody attached. A fingerstick reads the
      // blood that reached the fingertip, so a shut-down capillary bed reads low
      // (call/glucometer.js). A crew member's own technique is clean, so only the
      // patient's perfusion moves it, and when it is bad enough they say so: they
      // are holding the hand, so they can feel that it is cold and empty.
      const g=meterReading(m.patient||{glucose:v.glu},{});
      if(g.error){m.done=stampTask(m.done,t,m.t);
        return {say:`${c.name.toUpperCase()}: "${g.why}"`,kind:"warn"};}
      const shown=g.mgdl??v.glu;
      m.vitals={...m.vitals,Glu:{value:`${shown} mg/dL`,at:m.t}};
      m.done=stampTask(m.done,t,m.t);
      const doubt=readingSuspect(m.patient||{})
        ?` ${pr.Poss} hand is cold, I would not trust that number.`:"";
      return {say:`${c.name.toUpperCase()}: "${shown} milligrams per deciliter.${doubt}"`,
        kind:doubt?"warn":"good"};}
    // Crew AI batch: a generic wrapper around an existing, real player-facing
    // exam action (src/actions.js' LIB) — reuses that action's own `run`/
    // `probe` composition (App.jsx's start(), a.probe&&(scenOf(s).probes||{})
    // [a.probe]) instead of re-deriving scenario-specific findings text a
    // second time. This is what makes assessment tasks (pupils, skin, a
    // stroke screen…) real crew-directable content rather than duplicated
    // clinical text — see TASKS' new assessId-bearing entries.
    if(t.assessId){ const a=LIB.find(x=>x.id===t.assessId); if(!a) return null;
      const apr=a.probe&&(scenOf(m).probes||{})[a.probe];
      const b=a.run?a.run(m,v):null; const r=apr?apr(m,v):null;
      const res=r?{...(b||{}),...r}:b;
      m.done=stampTask(m.done,t,m.t,{lib:LIB});
      return {...(res||{}),say:res?.say?`${c.name.toUpperCase()}: ${res.say}`:completionLine(c.name,t,pr),kind:res?.kind||"good"};}
    // LA County TP 1216-P, Newborn/Neonate Resuscitation. The newborn is a
    // real, separate roster patient (id "newborn", physiology.js's own
    // multi-patient roster) with a bespoke `_neo` vigour state machine
    // (conditions.js's neonatalTransition) — not a drug/procedure `dose`,
    // so this can't use the generic t.dose path. Mirrors the SAME
    // scenario-local action handlers `pph`'s own `nbDry`/`nbBag`/`nbComp`
    // extras already use (src/data/scenarios.js), generalized so a
    // crew-directed protocol rule can trigger the identical mechanism for
    // ANY scenario that spawns a "newborn" roster entry, not just that one
    // scenario's own player-facing buttons.
    if(t.neoAction){const nb=m._roster?.find(e=>e.id==="newborn")?.patient;
      if(!nb) return {say:`${c.name.toUpperCase()}: "No baby yet."`,kind:"obs"};
      nb._neo=nb._neo||{};
      if(t.neoAction==="stimulate"){nb._neo.stimulated=true;
        const hr=Math.round(nb.hr||0);
        return {say:`${c.name.toUpperCase()}: "Drying and stimulating. Heart rate ${hr}."`,kind:hr<100?"warn":"good"};}
      if(t.neoAction==="ppv"){nb._neo.ppv=true;
        return {say:`${c.name.toUpperCase()}: "Bagging the newborn, about forty a minute."`,kind:"good"};}
      if(t.neoAction==="compressions"){
        // Same real safety guard the scenario's own nbComp action already
        // enforces: newborn arrests are hypoxic — compressions without
        // ventilation first is the wrong order, not just a suboptimal one.
        if(!nb._neo.ppv) return {say:`${c.name.toUpperCase()}: "Not without ventilating first — their arrests are hypoxic."`,kind:"warn"};
        nb._neo.compressions=true;
        return {say:`${c.name.toUpperCase()}: "Three-to-one compressions, coordinated with the bag."`,kind:"good"};}
      if(t.neoAction==="epi"){
        // Queue item 65: real NRP epinephrine indication — HR<60 DESPITE
        // effective PPV+compressions. Same order-of-operations guard
        // `compressions` already enforces. Weight-scaled at the real NRP
        // IV/IO dose (0.01 mg/kg, 0.1 mg/mL concentration) against the
        // newborn's OWN weight (obstetric.js seeds it from preg.birthWeight
        // or a 3.3 kg term default) — the actual point of this fix: a flat
        // adult 1 mg epiIV dose would be ~30x this baby's real dose.
        // Deliberately a bespoke `_neo` flag, not a routed PK dose, matching
        // this whole state machine's own established design (see the
        // header comment above) — the newborn's course is not modeled as a
        // continuous receptor/concentration curve, so there is no PK
        // consumer for a routed dose to feed.
        if(!nb._neo.compressions) return {say:`${c.name.toUpperCase()}: "Not yet — this needs effective compressions and ventilation first."`,kind:"warn"};
        const wt=nb.weight||3.3, mg=Math.round(wt*0.01*1000)/1000;
        // A real routed dose on the newborn (patientId stamped directly; giveDose would stamp the active patient). The
        // dose resolves to 0.01 mg/kg of the baby's own weight and acts through the PK layer's alpha drive.
        m.doses=[...(m.doses||[]),{id:"epiIV",at:m.t,route:"IV/IO",patientId:nb._id}];
        return {say:`${c.name.toUpperCase()}: "Epi, ${mg} mg IV/IO — ${wt} kilo baby, point-oh-one per kilo."`,kind:"good"};}
      if(t.neoAction==="saline"){
        // NRP volume expansion for suspected blood loss: 10 mL/kg normal saline as a real
        // weight-sized fluid dose on the newborn (the fluid PK path scales every load by volumeL).
        if(!nb._neo.ppv) return {say:`${c.name.toUpperCase()}: "Ventilation first. Fluid is for the baby who stays pale despite good breaths."`,kind:"warn"};
        const wt=nb.ageProfile?.weight||nb.weight||3.3, mL=Math.round(wt*10);
        m.doses=[...(m.doses||[]),{id:"saline",at:m.t,route:"IO",volumeL:mL/1000,patientId:nb._id}];
        nb._neo.saline=(nb._neo.saline||0)+1;
        m.given={...(m.given||{}),nbSaline:((m.given||{}).nbSaline||0)+1};
        return {say:`${c.name.toUpperCase()}: "${mL} mL saline going in, ten per kilo for a ${wt} kilo baby."`,kind:"good"};}
    }
    // Limb targets (src/orderTargets.js): the limb was resolved when the order
    // was given; it is re-validated here because a line or a tourniquet may
    // have gone on that limb while the task ran. Never a different limb.
    if(t.ivAttempt){const tg=target||resolveOrderTarget(m,t,null,c.id), site=tg?.limb, gauge=tg?.gauge||DEFAULT_IV_GAUGE;
      const why=validateTarget("iv",site,orderTargetState(m,"iv",c.id));
      if(why) return {say:`${c.name.toUpperCase()}: "${why}"`,kind:"warn"};
      if(limitedItemsActive(m)&&(m.supplyStock?.iv??0)<=0)
        return {say:`${c.name.toUpperCase()}: "No catheters left in the box."`,kind:"warn"};
      m.ivSites=[...new Set([...(m.ivSites||[]),site])];
      {const cur=(m.accessTypes||{})[site]||[];m.accessTypes={...(m.accessTypes||{}),[site]:cur.includes("IV")?cur:[...cur,"IV"]};}
      m.ivGauge={...(m.ivGauge||{}),[site]:gauge};
      m.done=stampTask(m.done,t,m.t,{limb:site});
      if(limitedItemsActive(m)) consumeStock(m,"iv");
      return {say:`${c.name.toUpperCase()}: "${gauge} gauge in the ${RN[site].toLowerCase()}, flushes clean."`,kind:"good"};}
    if(t.tqAttempt){const tg=target||resolveOrderTarget(m,t,null,c.id), limb=tg?.limb;
      const why=validateTarget("tq",limb,orderTargetState(m,"tq",c.id));
      if(why) return {say:`${c.name.toUpperCase()}: "${why}"`,kind:"warn"};
      if(limitedItemsActive(m)&&(m.supplyStock?.tq??0)<=0)
        return {say:`${c.name.toUpperCase()}: "Out of tourniquets, nothing left to put on."`,kind:"warn"};
      m.done=stampTask(m.done,t,m.t,{limb});
      giveDose(m,{id:"tq",at:m.t,location:limb});
      if(limitedItemsActive(m)) consumeStock(m,"tq");
      return {say:`${c.name.toUpperCase()}: "High and tight on the ${RN[limb].toLowerCase()}, windlass locked, time written on ${pr.poss} forehead."`,kind:"good"};}
    if(t.fetch){const allowed=bagsForVehicle(m.myVeh)||STANDARD_BAG_KEYS;
      const miss=allowed.filter(b=>!m.bags.includes(b));
      if(miss[0]){ m.bags=[...m.bags,miss[0]];
        return {say:`${c.name.toUpperCase()}: "Got the ${BAGS[miss[0]].name.toLowerCase()}." You never left the patient.`,kind:"good"};}
      // Every bag category is already carried — with limited items active,
      // a crew member can instead run back to the truck's own unbagged
      // reserve and top off whatever's running low (see loadout.js's
      // truckReserve pool). Bounded by what was actually loaded onto the
      // truck at the loadout page; once that's empty too, fetch is a
      // genuine dead end until the next restock.
      if(limitedItemsActive(m)&&m.supplyStock&&m.truckReserve){
        const topped=[];
        Object.keys(m.supplyStock).forEach(id=>{
          const short=(m.loadoutSelection?.carried?.[id]??0)-(m.supplyStock[id]??0);
          const avail=m.truckReserve[id]??0;
          const take=Math.min(short,avail);
          if(take>0){m.supplyStock={...m.supplyStock,[id]:m.supplyStock[id]+take};
            m.truckReserve={...m.truckReserve,[id]:avail-take}; topped.push(STOCK_ITEMS[id]?.label||id);}});
        return {say:topped.length?`${c.name.toUpperCase()}: "Grabbed more ${topped.slice(0,3).join(", ").toLowerCase()}${topped.length>3?", and a few other things,":""} off the truck."`
          :`${c.name.toUpperCase()}: "Truck's reserve is empty too — this is all we've got."`,kind:topped.length?"good":"warn"};}
      return {say:`${c.name.toUpperCase()}: "Nothing left on the truck to bring — this rig's out of bags."`,kind:"good"};}
    // Registers the SAME s.devices[id] entry deviceActs()'s own attach_<id>
    // player action does — a real device on the patient, not just a report.
    if(t.attachDevice){
      if(deviceRegionLocked(m,t.attachDevice)){
        const region=DEVICES[t.attachDevice].region;
        // Was hardcoded "the leads" and "his": wrong on both counts once
        // attach_pads joined CLOTH_LOCK.torso (it reported pads as leads),
        // and it misgendered every female or non-binary patient regardless.
        // pr is crewFn's own pron(scenOf(m)) set, declared at the top.
        const dn=DEVICES[t.attachDevice].name;
        const dname=/^[A-Z]{2,}/.test(dn)?dn:dn[0].toLowerCase()+dn.slice(1);
        return {say:`${c.name.toUpperCase()}: "Can't get the ${dname} on, ${pr.poss} ${REGION_LABEL[region].toLowerCase()} is still covered."`,kind:"warn",staleWhenExposed:region};
      }
      m.devices={...(m.devices||{}),[t.attachDevice]:{at:m.t}};
      m.vitals=recordDeviceReadings(m.vitals,{[t.attachDevice]:1},v,m.t,DEVICES);
      // A trained crew member's own placement, not the player's minigame
      // precision — competent but not perfect, so some baseline artifact
      // is still real until the leads settle (see the artifact calc below).
      if(t.attachDevice==="leads"){m.leadsOn=1;m.leadsSecured=0;m.leadsPlacementQuality=0.85;} }
    // Contraindication enforcement, mirroring medActs()'s own d.hold(v) check
    // (App.jsx's player dosing path, e.g. nitro's SBP<100 hold) — a real gap:
    // crew-directed doses skipped this entirely, so a crew member could be
    // ordered to push a contraindicated drug (nitro on a hypotensive patient)
    // that the player's own UI would have blocked. Only drugs that declare
    // `hold` are affected (e.g. nitro); this is a no-op for every other drug
    // and for non-drug `t.dose` (DRUGS[undefined] is undefined).
    const dHold=DRUGS[t.dose];
    if(dHold&&dHold.hold){
      const h=dHold.hold(v);
      if(h) return {say:`${c.name.toUpperCase()}: "${h}"`,kind:"warn"};
    }
    // Max-dose enforcement, mirroring medActs()'s own s.given[id]/DRUGS[id].max
    // check (App.jsx's player dosing path) — a real, previously-undiscovered
    // gap: crew-directed doses called giveDose() directly with no cap check
    // at all, so a crew member could be ordered to push a capped drug past
    // its protocol ceiling indefinitely. Only DRUGS entries carry `max`
    // (procedures like cpr/bvm never do), so this is a no-op for every
    // non-drug `t.dose`.
    const dCap=DRUGS[t.dose];
    if(dCap&&dCap.max){
      const given=(m.given?.[t.dose]||0)+1;
      if(given>dCap.max) return {say:`${c.name.toUpperCase()}: "We're already at max dose on that — call Base."`,kind:"warn"};
      m.given={...(m.given||{}),[t.dose]:given};
    }
    if(t.dose&&!(NOSTACK.includes(t.dose)&&doseActive(m,t.dose))) giveDose(m,{id:t.dose,at:m.t});
    if(t.sets) Object.assign(m,t.sets);
    // Queue item 60, part 3 — FBAO-clearance was previously reachable ONLY
    // through the player's own hands (this file's start()-level special
    // cases for p.id==="cpr"/"laryngoscopy", plus fbao's own scenario-local
    // "clearFB" Magill-forceps extra) — a crew member directed to clear the
    // SAME obstructed airway had no path that ever set s.cleared at all,
    // even the crew "Compressions" task (t.dose:"cpr"), which doses CPR for
    // real but never ran through start()'s special-case check because that
    // check lives on the PLAYER action path, not crewFn. Fixed by calling
    // the exact same resolution this file's own player-facing checks
    // already use (conditionHas(...,"fbao"), the !cleared/!pushedDeeper
    // guards) from crewFn too, not a second, parallel clearance rule.
    // t.fbaoClear (BLS/lvl 0) lets ANY crew member — including a directed
    // CPR compressor — clear a complete FBAO exactly as real guidelines
    // teach (compressions ARE the maneuver once the patient is
    // unconscious, no forceps required); t.fbaoMagill (ALS/lvl 4) is the
    // definitive direct-laryngoscopy-and-forceps removal, matching the
    // scope tier fbao's own scenario-local "clearFB" extra already
    // requires (bag:"airway", lvl 4).
    if((t.fbaoClear||t.fbaoMagill)&&conditionHas(scenOf(m).condition,"fbao")&&!m.cleared&&!m.pushedDeeper){
      m.cleared=1;
      if(t.dose) giveDose(m,{id:t.dose,at:m.t});
      m.done=stampTask(m.done,t,m.t);
      return {say:completionLine(c.name,t,pr),kind:"good"};}
    if((t.fbaoClear||t.fbaoMagill)&&m.pushedDeeper){
      return {say:`${c.name.toUpperCase()}: "It's past the cords now, wedged. I can't reach it."`,kind:"warn"};}
    if((t.fbaoClear||t.fbaoMagill)&&!conditionHas(scenOf(m).condition,"fbao")){
      // Directed against a patient with no real foreign-body obstruction —
      // a real, honest refusal rather than silently no-opping or clearing
      // an airway that was never actually blocked.
      return {say:`${c.name.toUpperCase()}: "There's nothing obstructing this airway."`,kind:"warn"};}
    // A crew-ordered task never runs through start(), which is what normally
    // stamps s.done[id] for the player's own actions — so any check reading
    // s.done.X (scope-lock "already done" guards, a scenario's own resolve())
    // stayed blind to identical work a crew member did instead. A task opts
    // in with its own doneKey (see TASKS' "leads" entry) rather than this
    // defaulting to t.id, since not every crew task corresponds to a
    // player-facing action id.
    // a previous item in the queue: a TASKS entry with a bare `t.dose` and no explicit
    // `doneKey` used to stamp nothing at all, silently leaving s.done blind to
    // crew-directed work a player's own equivalent action (whose doneKey
    // defaults to a.id, e.g. "o2nrb") DOES stamp — e.g. crew-directed "o2"
    // (dose:"o2nrb") never set s.done.o2nrb, even though the player's own
    // o2nrb action does. Default to t.dose, mirroring the player-action
    // convention (a.doneKey||a.id), so a crew task's completion is visible
    // under the same key a scenario/resolve() check already reads. Any task
    // that already declares its own doneKey (e.g. TASKS' "leads" entry) is
    // completely unaffected — this only fills in the previously-blank case.
    m.done=stampTask(m.done,t,m.t,{devices:DEVICES});
    return {say:completionLine(c.name,t,pr),kind:"good"};};
}
