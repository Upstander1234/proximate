// verifyFreeHands.mjs: the list of who has a hand free during a move or an exam.
import { freeHands, freeHandsText } from "../sim3d/call/freeHands.js";
let pass = 0, fail = 0;
const ok = (n, c, x = "") => { if (c) pass++; else { fail++; console.log(`FAIL ${n} ${x}`); } };
const show = (s) => freeHandsText(freeHands({ partnerName: "Sam", ...s }));

ok("nothing shows with no move or exam", show({}) === "" && show({ job: "Full set of vitals" }) === "");
ok("nor for holding the head alone", show({ hands: { airway: "headTilt" } }) === "");
ok("a roll", show({ hands: { rolling: "left" } }) === "Hands\nYou: rolling him\nSam: free", show({ hands: { rolling: "left" } }));
ok("a busy partner is named with the job", /Sam: apply the BP cuff/.test(show({ examining: true, job: "Apply the BP cuff" })));
ok("an exam with a partner elsewhere", /You: examining\nSam: not with him/.test(show({ examining: true, away: true })));
ok("the partner on the bag", /Sam: squeezing the bag/.test(show({ hands: { steth: true, bagHelper: true } })));
ok("a move takes both", /You: moving them\nSam: moving them/.test(show({ dragging: true, pr: { obj: "them" } })));
ok("so does the slide across", /Sam: moving him/.test(show({ sliding: true })));

console.log(`${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
