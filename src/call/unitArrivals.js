// unitArrivals.js: units arriving on scene, one call tick's worth, with no framework around it.
// Extracted unchanged from App.jsx's tick effect (3D move, stage 1: the call
// rules both games share), beside crewAutonomy.js. A unit whose ETA has come joins the crew; a
// pre-assigned task starts if a capable, free hand came with it; a higher-scope unit tops up the
// bags, pockets and stock; and command shifts by level (a layperson keeps going until the
// five-minute handoff, Chapter 1 ends the call, Medical Education's "always have medical
// authority" keeps command with the player).
//
// It mutates `n`, the tick's working copy of the call state, exactly as the code it replaced did.
// The caller reads the outcome off `n`: `n.ch1CallEnding` (Chapter 1's takeover ends the call this
// tick) and `n.newUnit` (the first arrival that takes command from the player, shown once on the unit screen).
import { LEVELS } from "../scope.js";
import { RN, TASKS, POCKETS, STANDARD_BAG_KEYS } from "../gear.js";
import { bagsForVehicle } from "../fleet.js";
import { defaultLoadout } from "../data/loadout.js";
import { orderBlockReason, padsFirst } from "../orderGates.js";
import { NO_TQ_LIMB_LINE } from "../orderTargets.js";
import { startHold, isRepeatArrival } from "../traceRules.js";
import { limitedItemsActive, crewGateCtx, resolveOrderTarget } from "./crewTask.js";
import { MONITOR_DEVICES } from "./crewAutonomy.js";
import { isTreatmentTask } from "./aiCrew.js";

// The order an arriving unit that takes command gives the player: the first one in scope that the
// patient needs and that has not been done, else the first in scope not yet done, else "bag them".
export const pickForcedOrder=(n,boss,physioFn)=>{const v=physioFn(n),pl=LEVELS[n.level].n;
  const cands=[
    [3,"iv","Get me a line.", !(n.ivSites&&n.ivSites.length)],
    [2,"ecgAcquire","Put them on the monitor and get a twelve-lead.", !n.done.ecgAcquire],
    [1,"bvm","Take over ventilation and bag this patient.", v.spo2<92],
    [1,"o2nrb","High-flow oxygen, non-rebreather.", v.spo2<97],
    [1,"bvm","Support their breathing: bag them.", true],
  ];
  const pick=cands.find(c=>c[0]<=pl&&c[3]&&!n.done[c[1]]) || cands.find(c=>c[0]<=pl&&!n.done[c[1]]) || cands[4];
  return {by:boss.name, actId:pick[1], label:pick[2]};};

/**
 * @param {object}   n          working copy of the call state
 * @param {Function} physioFn   (n) => engine vitals at n.t
 * @param {object}   opt
 * @param {Function} opt.crewFn (hand, task, target) => the finished task's effect (createCrewTask())
 */
export function unitArrivalsTick(n, physioFn, { crewFn }) {
  /* arriving units (mode complement) — personnel become crew, command may shift */
  (n.sceneUnits||[]).forEach((u)=>{ if(!u.arrived && !u.cancelled && n.onSceneAt && n.t>=u.eta){
    n.sceneUnits=n.sceneUnits.map(x=>x.id===u.id?{...x,arrived:true}:x);
    if(isRepeatArrival(n.arrivedUnits,u)) return;
    n.arrivedUnits=[...(n.arrivedUnits||[]),u.name];
    const newCrew=u.personnel.map((p,pi)=>({id:u.id+"_"+pi,name:p.name,
      level:p.level,unitId:u.id,vehicle:u.vehicle,solo:u.solo,role:"onscene",pilot:!!p.pilot,
      fatigue:p.fatigue,morale:p.morale,baseSkill:p.baseSkill,yearsExp:p.yearsExp}));
    n.crew=[...n.crew,...newCrew];
    // Whether this arrival would have raised the unit screen. The screen
    // itself is decided after the command hierarchy below: a player who
    // keeps command gets a log line instead (no pause, no panel switch).
    const unitNotice=!n.lifeCallActive||Math.max(0,...newCrew.map(c=>LEVELS[c.level].n))>(n.commandLevel||0);
    let ch1Takeover=false, firstOrder=false;
    n.log=[...n.log,{t:n.t,kind:"disp",text:`${u.name} ${u.preArrived?"is already on scene":"on scene"}: ${u.personnel.map(p=>`${p.name} (${p.pilot?"Pilot":LEVELS[p.level].name})`).join(", ")}.`}];
    // pre-assigned task auto-starts if a capable, free hand is on this unit
    // Indication gate (src/orderGates.js): a pre-assigned task is re-read
    // against the patient the unit actually finds. An electrical therapy
    // blocked only for lack of pads becomes "apply pads"; anything else
    // blocked is refused out loud and not started.
    const pt=n.planned[u.id]; if(pt){let t=TASKS.find(x=>x.id===pt);
      const gctx=t?crewGateCtx(n,physioFn(n)):null;
      if(t&&padsFirst(t.id,gctx)) t=TASKS.find(x=>x.id==="applyPads");
      const why=t?orderBlockReason(t.id,gctx):null;
      const hand=t&&newCrew.find(c=>LEVELS[c.level].n>=t.lvl&&!n.cBusy[c.id]&&!c.pilot);
      // Limb target (src/orderTargets.js): a pre-assigned tourniquet or
      // line goes on a limb derived from what is observable; with no
      // observed bleeding limb the task is skipped, no hand occupied.
      const tg=t&&hand&&!why?resolveOrderTarget(n,t,null,null):null;
      if(hand&&isTreatmentTask(t)){
        // AI crews assess and transport only; a treatment order is handed back to dispatch.
        n.log=[...n.log,{t:n.t,kind:"warn",text:`${hand.name.toUpperCase()}: "We can assess and transport, but not ${t.name.toLowerCase()}. Dispatch, send the treating unit."`}];}
      else if(hand&&why){n.log=[...n.log,{t:n.t,kind:"warn",text:`${hand.name.toUpperCase()}: "${why}"`}];}
      else if(hand&&tg&&!tg.limb){
        if(t.tqAttempt&&!n.tqNoLimbSaid){n.tqNoLimbSaid=1;n.log=[...n.log,{t:n.t,kind:"warn",text:`${hand.name.toUpperCase()}: "${NO_TQ_LIMB_LINE}"`}];}}
      else if(hand&&t.monitor&&!MONITOR_DEVICES.some(d=>n.devices?.[d])){
        n.log=[...n.log,{t:n.t,kind:"warn",text:`${hand.name.toUpperCase()}: "Nothing's attached to read from, get a pulse ox, cuff, or leads on first."`}];}
      else if(hand){n.cBusy={...n.cBusy,[hand.id]:{name:hand.name,task:t.name,taskId:t.id,dur:t.dur,left:t.dur,fn:crewFn(hand,t,tg),...(tg?{target:tg}:{})}};
        if(t.monitor){n.monitorBy=hand.id;n.lastMon=n.t-99;}
        n.done=startHold(n.done,t,hand.id,n.t);
        n.log=[...n.log,{t:n.t,kind:"good",text:`${hand.name} begins ${t.name.toLowerCase()}${tg?.limb?` on the ${RN[tg.limb].toLowerCase()}`:""}, pre-assigned.`}];}}
    // command hierarchy
    const topN=Math.max(...newCrew.map(c=>LEVELS[c.level].n));
    // F32: a unit arriving at a higher scope than anyone already on
    // scene brings its OWN default bags/pockets/supply — not the
    // player's. Previously every action (and pickForcedOrder's chosen
    // order) still checked the PLAYER's own g.bags/g.pockets/
    // g.supplyStock regardless of who was actually in command, which
    // could deadlock a forced order (e.g. "Get me a line" with no drug
    // /* F8: Arriving-unit supply merging only ever ADDS bags/pockets/stock; 
 // it never restricts what a LOWER-scope arriving unit can't provide. 
 // Correct today because no arriving unit currently takes command 
 // with lower/equal scope, but if that changes, this logic will still 
 // only add (never remove) due to the topN>(n.commandLevel||0) condition.
//bag on the player's own rig to satisfy it). Merged in, not
    // replaced — vehBags/pockets are ADDED to whatever's already
    // carried, and stock is topped up to whichever is HIGHER (their own
    // default vs. whatever's already there), so this never takes supply
    // away, only ever adds what the arriving unit itself would carry.
    if(topN>(n.commandLevel||0)){
      const vehBags=bagsForVehicle(u.vehicle)||STANDARD_BAG_KEYS;
      n.bags=[...new Set([...(n.bags||[]),...vehBags])];
      n.pockets=[...new Set([...(n.pockets||[]),...Object.keys(POCKETS)])];
      if(limitedItemsActive(n)&&n.supplyStock){
        const theirs=defaultLoadout(topN).carried, stock={...n.supplyStock};
        Object.entries(theirs).forEach(([id,qty])=>{ if(qty>(stock[id]||0)) stock[id]=qty; });
        n.supplyStock=stock;
      }
    }
    // Chapter 1 only: an arriving EMR+ unit doesn't wait for a
    // 5-minute hold like the ordinary Layperson handoff below — it
    // immediately takes over and sends the player home. Chapter 1's
    // calls are deliberately small; this is what makes the shift feel
    // handled, not run to a full transport/debrief. The
    // !n.ch1CallEnding guard means only the FIRST qualifying arrival
    // in this tick sets the marker/log line if several units arrive at
    // once — later ones still fall into the topN>(n.commandLevel||0)
    // supply-merge above (harmless, the call is ending regardless).
    if(n.learningMode==="zth"&&!n.ch1Done&&LEVELS[n.level].n===0&&topN>=1&&!n.ch1CallEnding){
      const boss=newCrew.find(c=>LEVELS[c.level].n===topN);
      n.ch1CallEnding={by:boss.name}; ch1Takeover=true;
    } else if(LEVELS[n.level].n===0){
      // Layperson: an arriving ambulance marks the scene "pending" handoff,
      // but care does not actually transfer — and the call does not end —
      // until they have held the scene alone for at least five minutes.
      if(u.vehicle&&u.vehicle.transport) n.pendingHandoffUnit=n.pendingHandoffUnit||u.id;
      if(topN>(n.commandLevel||0)){const boss=newCrew.find(c=>LEVELS[c.level].n===topN);
        n.commandLevel=topN; n.commander={name:boss.name,level:boss.level,id:boss.id};
        n.log=[...n.log,{t:n.t,kind:"good",text:`${boss.name} arrives and starts helping. As a layperson, you keep going and `+
          `care fully passes to EMS once the ambulance is here and you've held the scene at least five minutes.`}];}
    } else if(!(n.gmode==="sandbox"&&n.alwaysCommand)&&topN>(n.commandLevel||0)){
      // Medical Education Mode's "Always have medical authority" option
      // (scope screen) skips this entirely — the mode is for running
      // calls and getting feedback on your own decisions, not for
      // practicing being outranked and directed by an arriving unit.
      const boss=newCrew.find(c=>LEVELS[c.level].n===topN);
      firstOrder=LEVELS[n.level].n>=(n.commandLevel||0);   // the player held command until now
      n.commandLevel=topN; n.commander={name:boss.name,level:boss.level,id:boss.id};
      n.forcedTask=pickForcedOrder(n,boss,physioFn);
      n.log=[...n.log,{t:n.t,kind:"warn",text:`${boss.name} assumes command: "${n.forcedTask.label}"`}];}
    // The "unit on scene" screen pauses the clock and blocks every click,
    // so it is raised once, by the arrival that first takes command from
    // the player and hands them an order. A player who keeps command gets
    // a dispatch log line instead. Later changes of commander are in the
    // log and on the order card, a layperson is never ordered about, and
    // Chapter 1's takeover ends the call with its own log line.
    if(unitNotice){
      const keeps=!ch1Takeover&&(LEVELS[n.level].n>=(n.commandLevel||0)||(n.gmode==="sandbox"&&n.alwaysCommand));
      if(keeps) n.log=[...n.log,{t:n.t,kind:"disp",text:`${u.name} reports to you. You keep medical command.`}];
      else if(firstOrder) n.newUnit={unit:u,crew:newCrew};
    }
  }});
}
