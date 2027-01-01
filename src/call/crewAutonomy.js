// crewAutonomy.js: protocol-driven crew direction, one call tick's worth, with no framework around it.
// Extracted unchanged from App.jsx's tick effect (3D move, stage 1: the call
// rules both games share), beside monitoring.js and crewTask.js, so the 3D call can put its crew
// to work by the same protocol rules the 2D game uses instead of a second copy that drifts.
//
// It mutates `n`, the tick's working copy of the call state, exactly as the code it replaced did.
// `physioFn(n)` advances the patient to n.t and returns the engine's vitals. `crewFn` is the
// call's crew-task factory (createCrewTask() in crewTask.js), so a finished task lands through
// the same code as an ordered one.
import { LEVELS } from "../scope.js";
import { RN, TASKS } from "../gear.js";
import { failChance, effectiveCrewMorale, randRange } from "../fleet.js";
import { isTaskBlocked } from "../limitations.js";
import { orderBlockReason, padsFirst } from "../orderGates.js";
import { NO_TQ_LIMB_LINE } from "../orderTargets.js";
import { evaluateProtocol } from "../protocols/engine.js";
import { startHold } from "../traceRules.js";
import { scenarioSex } from "../physio/patient.js";
import { obstetricTaskAllowed, isObstetricCondition } from "../traumaRules.js";
import { scenOf, patientAge, crewGateCtx, resolveOrderTarget, deviceRegionLocked, doseActive } from "./crewTask.js";
import { aiCrewAllowsTask, isAiCrewMember, isTreatmentTask } from "./aiCrew.js";

// The devices a hand on the monitor reads from: with none attached there is nothing to monitor.
export const MONITOR_DEVICES=["pulseox","bpcuff","leads"];
// Crew AI: genuine life-threat tasks that may preempt a crew member currently doing something
// non-urgent. Deliberately a short, hand-picked list, not every high-lvl task: this is about
// "drop what you're doing, the patient just coded," not a general priority scale.
export const URGENT_TASKS=new Set(["cpr","bvm","mouthMask","defibrillate","applyPads","epiArrest","needleDecompTask","tq"]);

// Sedating drugs (benzodiazepine, dissociative, antipsychotic, opioid): the crew never gives these
// on its own. It asks once per drug per call and waits for the player's order.
export const ORDER_ONLY_TASKS=new Set(["midazolamSeizure","midazolamAgitation","ketamineSedation","olanzapineOdt","fentanylPain","morphinePain"]);

// Mutually-exclusive action groups: only ONE member of a group can be running at a time, across
// BOTH the player and any crew member. The ventilation group means you can't bag while someone
// pocket-masks, or mouth-to-mouth while a CPAP is on, etc.: one airway/ventilation method owns the
// patient at once. Compressions are one mechanical event whether a rescuer's hands or a device is
// producing them (see pk.js's shared pat.cprActive), so manual and mechanical CPR are one group too.
export const EXCL_GROUPS=[["bvm","mouthMask","mouthMouth","cpap","vent"],["cpr","lucas"]];
export const exclGroupOf=(id)=>EXCL_GROUPS.find(gr=>gr.includes(id));
// Returns the id of a conflicting member currently active (via a live dose or
// a hand working it), or null. `exceptId` lets a member ignore itself.
export const exclConflict=(s,id,exceptId)=>{const grp=exclGroupOf(id); if(!grp) return null;
  for(const m of grp){ if(m===exceptId) continue;
    if(doseActive(s,m)) return m;
    if(Object.values(s.cBusy||{}).some(b=>b.taskId===m||b.dose===m)) return m;
    if(s.busy&&s.busy.id===m) return m;
  }
  return null;};

// Obstetric/newborn crew rows are hidden on an adult male (traumaRules.js).
export const obstetricOk=(s,t)=>{const SC=scenOf(s);
  return obstetricTaskAllowed(t,{sex:s.patient?.sex??(SC?scenarioSex(SC,SC.patient):null),ageYears:patientAge(s),
    pregnancy:!!s.patient?._pregnancy||isObstetricCondition(SC?.condition)});};

/**
 * @param {object}   n          working copy of the call state
 * @param {Function} physioFn   (n) => engine vitals at n.t
 * @param {object}   opt
 * @param {Function} opt.crewFn      (hand, task, target) => the finished task's effect (createCrewTask())
 * @param {Function} opt.getProtocol (id) => the protocol to run. Passed in, not imported, because the
 *                                   registry (protocols/index.js) is built by Vite's import.meta.glob
 *                                   and this module must also run in Node.
 * @param {Function} [opt.rng]       0..1, for the fumble roll
 */
export function crewAutonomyTick(n, physioFn, { crewFn, getProtocol, rng = Math.random }) {
  /* Protocol-driven crew direction. A capable crew member — F14 broadened
     this from "a provider who OUTRANKS the player" to "a provider at or
     above the player's OWN level" — "runs the protocol": the engine reads
     the selected protocol against the live patient and puts free,
     capable crew onto the tasks it calls for (compressions, bagging,
     suction, monitor, vitals…). The old gate meant a same-level partner
     (the common case — your own EMT partner when you're an EMT) never
     helped autonomously at all, which is not how a real partner behaves;
     a peer follows the same protocol just as readily as a superior does.
     Throttled to a re-evaluation every few seconds; within one
     evaluation it assigns EVERY indicated task that has a hand for it
     (never overrides a hand already working a task — except an urgent
     one preempting non-urgent busywork, see below), and is skipped
     entirely once every rule's task is already running.

     Crew-AI batch: hand selection is now best-fit (lowest predicted
     failChance, the same realism model order() already uses) rather
     than first-array-match; the boss can pick up a task themself when no
     other free hand qualifies (previously always excluded); an
     auto-directed task now carries the SAME real fumble risk/morale cost
     a manually-ordered one does, via assignHand() below (reusing
     order()'s own willFail/morale logic, not a second copy of it); a
     genuinely urgent task (URGENT_TASKS) with no free hand can pull a
     crew member off non-urgent busywork instead of waiting; and nothing
     non-urgent/non-assessment auto-assigns until the patient has had
     SOME real assessment (a monitor device attached, or a vitals/
     glucose check completed) — a real partner checks before they treat,
     the same discipline the monitor task's own MONITOR_DEVICES gate
     already enforces for the player's manual order(). */
  if(n.onSceneAt){
    const boss=n.crew.find(c=>LEVELS[c.level].n>=LEVELS[n.level].n && !c.pilot);
    if(boss && n.t-(n.lastProtocol||0)>=4){
      const proto=getProtocol(n.protocol);
      const running=new Set(Object.values(n.cBusy).map(b=>b.taskId).filter(Boolean));
      const protoV=physioFn(n);
      const recs=evaluateProtocol(proto,{v:protoV,s:n},running);
      let assigned=false;
      const assessed=!!(n.devices&&MONITOR_DEVICES.some(d=>n.devices[d]))||!!(n.vitals&&Object.keys(n.vitals).length>0);
      // Best-fit candidate for a task: every eligible crew member who
      // isn't the boss, scored by predicted failChance (lower wins) —
      // falling back to the boss themself only when nobody else
      // qualifies, so a solo provider (or a fully-occupied crew) still
      // gets the task done rather than leaving it unassigned.
      const pickHand=(t)=>{
        const canTask=(c)=>!isAiCrewMember(c)||aiCrewAllowsTask(t);
        const nonBoss=n.crew.filter(c=>!c.pilot&&c.id!==boss.id&&LEVELS[c.level].n>=t.lvl&&!n.cBusy[c.id]&&!isTaskBlocked(c,t.id)&&canTask(c));
        const pool=nonBoss.length?nonBoss
          :(!n.cBusy[boss.id]&&LEVELS[boss.level].n>=t.lvl&&!isTaskBlocked(boss,t.id)&&canTask(boss)?[boss]:[]);
        if(!pool.length) return null;
        return pool.reduce((best,c)=>
          failChance(effectiveCrewMorale(c,n.morale),t.lvl)<failChance(effectiveCrewMorale(best,n.morale),t.lvl)?c:best);
      };
      // Assign hand to task with the same real fumble-risk/morale-hit
      // model order() uses for a manual order — an auto-directed
      // intervention is no longer guaranteed-perfect.
      const assignHand=(hand,t,note,tg)=>{
        if(t.monitor){ n.monitorBy=hand.id; n.lastMon=n.t-99;
          n.cBusy={...n.cBusy,[hand.id]:{name:hand.name,task:t.name,taskId:t.id,dur:9999,left:9999,startedAt:n.t,fn:()=>null}};
          n.done=startHold(n.done,t,hand.id,n.t);
        } else {
          const willFail=rng()<failChance(effectiveCrewMorale(hand,n.morale),t.lvl);
          const fn=willFail?()=>({say:`${hand.name.toUpperCase()}: "Damn, that didn't go right."`,kind:"warn"}):crewFn(hand,t,tg);
          n.cBusy={...n.cBusy,[hand.id]:{name:hand.name,task:t.name,taskId:t.id,dur:t.dur,left:t.dur,startedAt:n.t,fn,...(tg?{target:tg}:{})}};
          n.done=startHold(n.done,t,hand.id,n.t);
          if(willFail){ const hit=randRange(0,15);
            n.crew=n.crew.map(cm=>cm.id===hand.id?{...cm,morale:Math.max(0,(cm.morale??90)-hit)}:cm);
            n.roster=(n.roster||[]).map(p=>p.id===hand.id?{...p,morale:Math.max(0,(p.morale??90)-hit)}:p);
          }
        }
        // Bug H: a solo crew member is both director and doer; don't log "X directs X".
        const who=boss.id===hand.id?`${hand.name} starts`:`${boss.name} directs ${hand.name}`;
        n.log=[...n.log,{t:n.t,kind:"good",text:`${who}: ${t.name.toLowerCase()}${tg?.limb?`, ${RN[tg.limb].toLowerCase()}`:""}, ${note}.`}];
      };
      // Two DIFFERENT rules can legitimately name the same task (e.g. LA
      // County's saline_shock/saline_rosc/saline_sepsis rules all point
      // at "salineBolus" from different clinical triggers) — `running`
      // above only reflects what was already in progress BEFORE this
      // cycle, so without this set two such recs would each find their
      // own free hand and double-assign the identical intervention to
      // two crew members at once. Tracked locally per cycle, not folded
      // into `running` itself (which evaluateProtocol also uses to
      // decide whether a rule fires at all, a broader/different check).
      const claimedThisCycle=new Set();
      // Indication gate (src/orderGates.js), read once per cycle. A
      // blocked task is skipped silently (no hand is pulled off other work
      // for it), except an electrical therapy blocked only because pads
      // are not on yet: then the crew puts the pads on, so the indicated
      // shock/pace/cardioversion is not stranded behind a missing step.
      const gctx=crewGateCtx(n,protoV);
      for(const rec of recs){
        let t=TASKS.find(x=>x.id===rec.task); if(!t) continue;
        let note=rec.note;
        if(!obstetricOk(n,t)) continue;
        if(padsFirst(t.id,gctx)){
          if(running.has("applyPads")||claimedThisCycle.has("applyPads")) continue;
          t=TASKS.find(x=>x.id==="applyPads"); if(!t) continue;
          note="pads on first";
        }
        if(orderBlockReason(t.id,gctx)) continue;
        if(claimedThisCycle.has(t.id)) continue;
        if(exclGroupOf(t.id)&&exclConflict(n,t.id,null)) continue;   // don't double up a ventilation method
        if(t.monitor&&!MONITOR_DEVICES.some(d=>n.devices?.[d])) continue;   // nothing attached to read from yet
        if(t.attachDevice&&deviceRegionLocked(n,t.attachDevice)) continue;   // region still covered
        // Limb target (src/orderTargets.js), from what is observable only.
        // No observed bleeding limb: skip the tourniquet without pulling a
        // hand, and say so once per call (this loop cycles repeatedly).
        const tg=resolveOrderTarget(n,t,null,null);
        if(tg&&!tg.limb){
          if(t.tqAttempt&&!n.tqNoLimbSaid){n.tqNoLimbSaid=1;n.log=[...n.log,{t:n.t,kind:"warn",text:`${boss.name.toUpperCase()}: "${NO_TQ_LIMB_LINE}"`}];}
          continue;}
        const urgent=URGENT_TASKS.has(t.id);
        const isAssessTask=!!(t.vitals||t.glucoseCheck||t.monitor||t.assessId||t.attachDevice);
        if(!urgent&&!isAssessTask&&!assessed) continue;   // assess before treat
        // Sedating drugs: whoever is licensed to give it says so, busy or not, then waits.
        if(ORDER_ONLY_TASKS.has(t.id)){
          const who=n.crew.find(c=>!c.pilot&&LEVELS[c.level].n>=t.lvl&&!isTaskBlocked(c,t.id));
          if(who&&!n.crewAsked?.[t.dose]){ n.crewAsked={...n.crewAsked,[t.dose]:1};
            n.log=[...n.log,{t:n.t,kind:"warn",text:`${who.name.toUpperCase()}: "I'd give ${t.dose} here. Say the word."`}]; }
          continue;
        }
        let hand=pickHand(t);
        if(!hand&&urgent){
          // No free/capable hand for a genuine life threat — pull a
          // crew member off non-urgent busywork instead of waiting.
          // Never preempts another urgent task, a held C-spine, or the
          // live monitor — those are structurally "must stay held."
          const candidate=n.crew.find(c=>!c.pilot&&c.id!==boss.id&&LEVELS[c.level].n>=t.lvl&&!isTaskBlocked(c,t.id)
            &&(!isAiCrewMember(c)||aiCrewAllowsTask(t))
            &&n.cBusy[c.id]&&!URGENT_TASKS.has(n.cBusy[c.id].taskId)
            &&n.cBusy[c.id].taskId!=="cspine"&&n.cBusy[c.id].taskId!=="monitor");
          if(candidate){
            n.log=[...n.log,{t:n.t,kind:"warn",text:`${boss.name} pulls ${candidate.name} off ${n.cBusy[candidate.id].task.toLowerCase()}: ${t.name.toLowerCase()} now.`}];
            const cb={...n.cBusy}; delete cb[candidate.id]; n.cBusy=cb;
            if(n.monitorBy===candidate.id) n.monitorBy=null;
            hand=candidate;
          }
        }
        if(!hand){
          // An AI crew from another unit may assess and transport only. When the patient needs
          // hands-on treatment it says what it found and asks dispatch for the treating unit.
          if(isTreatmentTask(t)){
            const ai=n.crew.find(c=>isAiCrewMember(c)&&!c.pilot);
            if(ai&&!n.aiCrewAsked?.[t.id]){
              n.aiCrewAsked={...n.aiCrewAsked,[t.id]:1};
              n.log=[...n.log,{t:n.t,kind:"warn",text:`${ai.name.toUpperCase()}: "I can assess and transport. ${t.name} needs your unit. Dispatch, send the treating crew."`}];
            }
          }
          continue;
        }
        claimedThisCycle.add(t.id);
        assignHand(hand,t,note,tg);
        assigned=true;
      }
      if(assigned) n.lastProtocol=n.t;
    }
  }
}
