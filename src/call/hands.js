// hands.js: the timers on the player's own hands and every crew member's, one call tick's worth.
// Extracted unchanged from App.jsx's tick effect (docs/3d-migration-plan.md, stage 1: the call
// rules both games share). When a timer runs out its task lands through the caller's own apply();
// a finished action stamps its done entry, uses up a limited item, and closes the order an
// outranking unit gave. An action marked `commit` ends the call, which the caller resolves.
import { CONSUMES_STOCK } from "../data/loadout.js";
import { doneAfterBusy } from "../actions.js";
import { dropReleasedHolds } from "../traceRules.js";
import { limitedItemsActive, consumeStock } from "./crewTask.js";

// The stock item an action uses up, if it uses one (limited items).
export const stockIdForId=(id)=>CONSUMES_STOCK.has(id)?id:null;

/**
 * @param {object}   n         working copy of the call state
 * @param {number}   dt        seconds this tick
 * @param {Function} physioFn  (n) => engine vitals at n.t
 * @param {object}   opt
 * @param {Function} opt.apply (state, result) => state with a finished task's result landed (App.jsx's apply)
 * @returns {{n: object, commit: boolean}} the state after the timers, and whether a committing action
 *          finished, in which case the caller resolves the call at once and the crew's timers wait
 */
export function handsTick(n, dt, physioFn, { apply }) {
  if(n.busy){const l=n.busy.left-dt;
    if(l<=0){const fn=n.busy.fn,cm=n.busy.commit,bid=n.busy.id,dk=n.busy.doneKey,ended=n.busy;n.busy=null;n=apply(n,fn(n,physioFn(n)));
      // F5: start() stamps done[key].at at the moment the action is
      // CLICKED, so it can sit well before the busy timer actually
      // finishes — for a costly procedure (IV, a long drug push, a
      // multi-minute assessment) the "DONE — REGION" panel (below,
      // ~line 9520) would show the wrong instant, disagreeing with the
      // scrolling log's own t:n.t (which apply() above already stamps
      // correctly, at completion). Re-stamp here, once the action has
      // actually landed, so both readouts agree on when it happened.
      // A fumbled/stumbled attempt instead gives back the entry that existed
      // before it (doneAfterBusy), so it can be retried.
      if(dk) n.done=doneAfterBusy(n.done,ended,n.t);
      // Limited-items: the effect only lands here (not at start()), so a
      // cancelled action correctly never consumes supply — matching
      // cancelAction()'s own "the effect only lands when the timer
      // completes" comment.
      if(limitedItemsActive(n)) consumeStock(n,stockIdForId(bid));
      if(n.forcedTask&&n.forcedTask.actId===bid){n.log=[...n.log,{t:n.t,kind:"good",text:`Order complete. Command returns to you.`}];n.forcedTask=null;}
      if(cm) return {n,commit:true};}
    else n.busy={...n.busy,left:l};}
  const cb={...n.cBusy};
  Object.entries(cb).forEach(([cid,b])=>{const l=b.left-dt;
    if(l<=0){delete cb[cid];n=apply(n,b.fn(n,physioFn(n)));} else cb[cid]={...b,left:l};});
  n.cBusy=cb;
  n.done=dropReleasedHolds(n.done,n.cBusy);
  return {n,commit:false};
}
