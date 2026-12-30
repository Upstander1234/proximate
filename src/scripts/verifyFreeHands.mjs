// verifyFreeHands.mjs: the list of who has a hand free during a move or an exam.
import { freeHands, freeHandsText, radioHandsBusy } from "../sim3d/call/freeHands.js";
let pass = 0, fail = 0;
const ok = (n, c, x = "") => { if (c) pass++; else { fail++; console.log(`FAIL ${n} ${x}`); } };
const show = (s) => freeHandsText(freeHands({ partnerName: "Sam", ...s }));

ok("nothing shows with no move, exam or partner task", show({}) === "" && show({ hands: { squeezing: true } }) === "" && show({ examining: false, job: null }) === "");
ok("nor for holding the head alone", show({ hands: { airway: "headTilt" } }) === "");
ok("a partner elsewhere with nothing to do shows nothing", show({ away: true }) === "");
ok("a partner on a crew task shows even with your hands free", show({ job: "Full set of vitals" }) === "Hands\nYou: free\nSam: full set of vitals", show({ job: "Full set of vitals" }));
ok("the task reads lowercase after a colon, whatever the task's own label", show({ job: "Apply the BP cuff" }) === "Hands\nYou: free\nSam: apply the BP cuff");
ok("your own work and the partner's task show side by side", show({ hands: { rolling: "left" }, job: "Full set of vitals" }) === "Hands\nYou: rolling him\nSam: full set of vitals");
ok("a mate on the bag is named over their task", /Sam: squeezing the bag/.test(show({ examining: true, job: "Full set of vitals", hands: { bagHelper: true } })));
ok("a roll", show({ hands: { rolling: "left" } }) === "Hands\nYou: rolling him\nSam: free", show({ hands: { rolling: "left" } }));
ok("a busy partner is named with the job", /Sam: apply the BP cuff/.test(show({ examining: true, job: "Apply the BP cuff" })));
ok("an exam with a partner elsewhere", /You: examining\nSam: not with him/.test(show({ examining: true, away: true })));
ok("the partner on the bag", /Sam: squeezing the bag/.test(show({ hands: { steth: true, bagHelper: true } })));
ok("a move takes both", /You: moving them\nSam: moving them/.test(show({ dragging: true, pr: { obj: "them" } })));
ok("so does the slide across", /Sam: moving him/.test(show({ sliding: true })));

ok("free hands key the radio", radioHandsBusy({}) === null && radioHandsBusy({ hands: { cuff: true, steth: false } }) === null);
ok("not while doing compressions", radioHandsBusy({ hands: { compressing: true } }) === "doing compressions");
ok("nor on the mask and bag", radioHandsBusy({ bagging: true }) === "on the mask and bag");
ok("a partner on the bag leaves yours free", radioHandsBusy({ bagging: true, hands: { bagHelper: true } }) === null);
ok("nor holding the cot or the head", !!radioHandsBusy({ holdingCot: true }) && !!radioHandsBusy({ hands: { airway: "headTilt" } }));
ok("nor in a close-up job", !!radioHandsBusy({ session: true }));

console.log(`${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
