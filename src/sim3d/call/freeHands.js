// freeHands.js: who has a hand free while somebody is being moved or examined. It reads what each
// pair of hands is already doing and says so; it gates nothing and changes nothing. Pure, so node
// can run it (src/scripts/verifyFreeHands.mjs).

/** The rows to show, or null when nobody is being moved or examined. */
export function freeHands({ partnerName, pr = { obj: "him" }, hands = {}, examining = false, dragging = false,
  sliding = false, job = null, away = false }) {
  const carrying = dragging || sliding;
  if (!carrying && !hands.rolling && !hands.steth && !hands.cuff && !examining) return null;
  const mine = carrying ? `moving ${pr.obj}`
    : hands.rolling ? `rolling ${pr.obj}`
    : hands.steth ? "on the stethoscope"
    : hands.cuff ? "on the cuff"
    : hands.squeezing ? "on the bag"
    : hands.airway ? "holding the head"
    : "examining";
  const theirs = carrying ? `moving ${pr.obj}`
    : hands.bagHelper ? "squeezing the bag"
    : job ? job[0].toLowerCase() + job.slice(1)
    : away ? `not with ${pr.obj}`
    : null;
  return [{ name: "You", doing: mine }, { name: partnerName, doing: theirs }];
}

/** The rows as the few lines on screen. */
export const freeHandsText = (rows) => (rows ? ["Hands", ...rows.map((r) => `${r.name}: ${r.doing ?? "free"}`)].join("\n") : "");
