// sceneEvents.js: the scene's own events in one call tick, with no framework around it. Extracted
// unchanged from App.jsx's tick effect (docs/3d-migration-plan.md, stage 1: the call rules both
// games share), beside crewAutonomy.js and unitArrivals.js:
//   - an unsafe scene that nobody made safe can interrupt the work once, a minute after arrival;
//   - a layperson's care passes to EMS once the ambulance is there and they have held five minutes;
//   - the scenario's own scripted events fire on their times from arrival.
// Each mutates `n`, the tick's working copy of the call state, exactly as the code it replaced did.
import { LEVELS } from "../scope.js";
import { randRange } from "../fleet.js";

/**
 * F7: an unsafe scene (SC.hazard) costs something real if it isn't addressed. Once sized up (so the
 * player has actually been told), a hazard that hasn't been mitigated (police called, or the scene
 * secured) has one chance, about 60 s after arrival, to force an interruption: hands off the patient,
 * the in-progress action lost, logged plainly. A single roll (hazardEventRolled) so it cannot repeat
 * or be farmed.
 * @param {object} n  working copy of the call state
 * @param {object} S  the call's scenario (scenOf(n))
 * @param {object} [opt]
 * @param {Function} [opt.rng] 0..1, for the interruption roll
 */
export function hazardTick(n, S, { rng = Math.random } = {}) {
  if(n.phase==="scene"&&S.hazard&&n.sizedUp&&!n.hazardEventRolled&&n.onSceneAt&&(n.t-n.onSceneAt)>=60){
    n.hazardEventRolled=1;
    const mitigated=!!n.policeCalled||(n.securedIds||[]).length>0;
    if(!mitigated&&rng()<0.3){
      n.busy=null;
      n.log=[...n.log,{t:n.t,kind:"crit",
        // Bug AA: the player never "flags" anything; the hazard was reported to them at size-up.
        text:"The hazard noted at size-up interrupts the work. Everyone's attention is pulled off the patient for a moment, and whatever you were doing is lost. Calling police or assigning someone to secure the scene prevents this."}];
      n.crew=(n.crew||[]).map(c=>({...c,morale:Math.max(0,(c.morale??90)-randRange(3,10))}));
    }
  }
}

/**
 * Layperson: an arriving ambulance marks the scene pending handoff (unitArrivals.js), but care does
 * not transfer until the layperson has held the scene alone for at least five minutes. Sets
 * n.handoffPending; the caller resolves the call when it is set. Practice Scenarios never hand off.
 * @returns {boolean} whether the handoff is now pending
 */
export function laypersonHandoffTick(n) {
  if(LEVELS[n.level].n===0&&!n.practiceScenarios&&n.pendingHandoffUnit&&n.onSceneAt&&(n.t-n.onSceneAt)>=300&&!n.handoffPending)
    n.handoffPending=1;
  return !!n.handoffPending;
}

/**
 * The scenario's own scripted events, each fired once when its time from arrival comes. A fired
 * event is logged and may set state; one at kind "crit" also goes on the on-screen alert queue,
 * since the scenario author chose to call it out as a visible emergent moment (the choking
 * scenario's vomiting beat is the one example today).
 * @returns {object[]} the results fired this tick, in order (empty when none)
 */
export function fireScenarioEvents(n, S) {
  const out=[];
  (S.events||[]).forEach((e,i)=>{ if(n.onSceneAt&&(n.t-n.onSceneAt)>=e.at&&!n.fired[i]){
    n.fired={...n.fired,[i]:1}; const r=e.fire(n);
    if(r){out.push(r); n.log=[...n.log,{t:n.t,kind:r.kind,text:r.text}]; if(r.set) Object.assign(n,r.set);
      if(r.kind==="crit") n.eventAlertQueue=[...(n.eventAlertQueue||[]),{id:`scenEvt_${i}_${Math.round(n.t)}`,text:r.text}];}}});
  return out;
}
