// freeHands.js: who has a hand free while somebody is being moved or examined, or while your AI
// partner is working a crew task (vitals, a cuff, compressions, the cot). It reads what each pair
// of hands is already doing and says so; it gates nothing and changes nothing. Pure, so node can
// run it (src/scripts/verifyFreeHands.mjs).

/** The rows to show, or null when nobody is being moved, examined or working a task. */
export function freeHands({ partnerName, pr = { obj: "him" }, hands = {}, examining = false, dragging = false,
  sliding = false, job = null, away = false }) {
  const carrying = dragging || sliding;
  const mineBusy = carrying || hands.rolling || hands.steth || hands.cuff || examining;
  // A partner on a crew task is shown even when your own hands are free, so their job reads on the
  // HUD. `away` alone is not a task: it only says where the partner is while you work.
  if (!mineBusy && !job) return null;
  const mine = carrying ? `moving ${pr.obj}`
    : hands.rolling ? `rolling ${pr.obj}`
    : hands.steth ? "on the stethoscope"
    : hands.cuff ? "on the cuff"
    : hands.squeezing ? "on the bag"
    : hands.airway ? "holding the head"
    : examining ? "examining"
    : null;
  const theirs = carrying ? `moving ${pr.obj}`
    : hands.bagHelper ? "squeezing the bag"
    : job ? job[0].toLowerCase() + job.slice(1)
    : away ? `not with ${pr.obj}`
    : null;
  return [{ name: "You", doing: mine }, { name: partnerName, doing: theirs }];
}

/** What both of your hands are doing when you cannot key a radio, or null with one free. Driving
 * keeps a hand free, and so does a cuff left on the arm. `session` is a close-up job with the
 * hands (../interact/), `bagging` your own hands on the mask and bag. */
export function radioHandsBusy({ hands = {}, bagging = false, dragging = false, sliding = false,
  holdingCot = false, examining = false, session = false }) {
  if (hands.compressing) return "doing compressions";
  if (bagging && !hands.bagHelper) return "on the mask and bag";
  if (hands.airway) return "holding the head";
  if (hands.rolling) return "rolling the patient";
  if (dragging || sliding) return "moving the patient";
  if (holdingCot) return "holding the cot";
  if (session || examining) return "busy with what you are doing";
  return null;
}

/** The rows as the few lines on screen. */
export const freeHandsText = (rows) => (rows ? ["Hands", ...rows.map((r) => `${r.name}: ${r.doing ?? "free"}`)].join("\n") : "");
