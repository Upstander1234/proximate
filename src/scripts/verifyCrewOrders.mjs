// verifyCrewOrders.mjs: crew rank order, commander selection, order follow/refuse and own-hands
// role/rank scope. Run: node src/scripts/verifyCrewOrders.mjs
import {
  RANK_ORDER, rankAuthority, crewRankOrder, commanderOf, orderDecision, dispatchOrder,
  ownHandsDecision, canUseOwnHands, gateOwnHands, playerCrewMember, partnerLevelFor,
} from "../sim3d/call/crewOrders.js";

let pass = 0, fail = 0;
const ok = (name, cond, note = "") => { if (cond) pass++; else { fail++; console.log(`  FAIL ${name} ${note}`); } };

const crew = [
  { id: "player", name: "You", level: "emt", role: "provider", order: 0 },
  { id: "partner", name: "Sam", level: "emt", role: "provider", ai: true, order: 1 },
  { id: "medical", name: "Dr. Lin", level: "paramedic", role: "provider", ai: true, order: 2 },
];

console.log("[RANK ORDER]");
ok("rank order lists certification levels in order", RANK_ORDER.join(",") === "layperson,emr,emt,aemt,paramedic,unlimited");
ok("rank authority rises with certification", rankAuthority("paramedic") > rankAuthority("emt") && rankAuthority("emt") > rankAuthority("emr"));
ok("unknown rank falls back to layperson", rankAuthority("not-a-rank") === 0);
const sorted = crewRankOrder(crew);
ok("crew sorts highest rank first", sorted[0].id === "medical" && sorted.map((m) => m.id).slice(1).join(",") === "player,partner");
const shuffled = [crew[1], crew[2], crew[0]];
ok("tie break is deterministic across array order", crewRankOrder(shuffled).map((m) => m.id).join(",") === sorted.map((m) => m.id).join(","));

console.log("[COMMANDER]");
ok("highest rank is in charge", commanderOf(crew)?.id === "medical");
const tied = [
  { id: "b", name: "B", level: "emt", order: 1 },
  { id: "a", name: "A", level: "emt", order: 0 },
];
ok("equal ranks break by crew order", commanderOf(tied)?.id === "a");
const tiedSameOrder = [
  { id: "z", name: "Z", level: "emt", order: 0 },
  { id: "a", name: "A", level: "emt", order: 0 },
];
ok("equal ranks and order break by id", commanderOf(tiedSameOrder)?.id === "a");
ok("empty crew has no commander", commanderOf([]) === null);

console.log("[ORDERS]");
const leadCrew = [
  { id: "player", name: "You", level: "paramedic", role: "provider", order: 0 },
  { id: "partner", name: "Sam", level: "emt", role: "provider", ai: true, order: 1 },
];
const allowed = orderDecision({ crew: leadCrew, fromId: "player", toId: "partner" });
ok("commander with more rank may order an AI crew member", allowed.allowed && !allowed.ignored && allowed.readback === "Copy.");
let followed = null;
const run = dispatchOrder({ crew: leadCrew, fromId: "player", toId: "partner", taskId: "vitals",
  follow: (id, opts) => (followed = { id, readback: opts.readback }) });
ok("allowed order is followed and reads back", run.followed && followed?.id === "vitals" && followed.readback === "Copy.");

const equal = [
  { id: "player", name: "You", level: "emt", role: "provider", order: 0 },
  { id: "partner", name: "Sam", level: "emt", role: "provider", ai: true, order: 1 },
];
const equalDecision = orderDecision({ crew: equal, fromId: "player", toId: "partner" });
ok("equal-rank commander order is refused", !equalDecision.allowed && !equalDecision.ignored && /same rank or higher/.test(equalDecision.reason));
let refused = null, ignored = null;
const equalRun = dispatchOrder({ crew: equal, fromId: "player", toId: "partner", taskId: "vitals",
  follow: () => { throw new Error("must not follow"); }, refuse: (d) => (refused = d), onIgnored: (d) => (ignored = d) });
ok("refused order does not run", !equalRun.followed && refused && !ignored);

const lower = [
  { id: "player", name: "You", level: "emt", role: "provider", order: 0 },
  { id: "partner", name: "Sam", level: "paramedic", role: "provider", ai: true, order: 1 },
  { id: "junior", name: "Jo", level: "emr", role: "provider", ai: true, order: 2 },
];
const higherCommander = orderDecision({ crew: lower, fromId: "player", toId: "junior" });
ok("higher-ranked partner is in charge, player order is ignored", !higherCommander.allowed && higherCommander.ignored && higherCommander.commanderId === "partner");
const fromAssistant = orderDecision({ crew: lower, fromId: "junior", toId: "player" });
ok("non-commander order is ignored even to a lower rank", !fromAssistant.allowed && fromAssistant.ignored);
const commanderToJunior = orderDecision({ crew: lower, fromId: "partner", toId: "junior" });
ok("new commander with more rank may order a junior member", commanderToJunior.allowed);
const refusalReason = orderDecision({ crew: [
  { id: "p", name: "Pat", level: "paramedic", order: 0 },
  { id: "q", name: "Quinn", level: "paramedic", order: 1 },
], fromId: "p", toId: "q" });
ok("same-rank order from commander is refused", !refusalReason.allowed);
ok("no crew context keeps old allow behavior", orderDecision({ crew: null, fromId: "player", toId: "partner" }).allowed);
ok("unknown sender is ignored", orderDecision({ crew: leadCrew, fromId: "ghost", toId: "partner" }).ignored);

console.log("[OWN HANDS]");
const paramedic = playerCrewMember({ level: "paramedic" });
const student = playerCrewMember({ level: "paramedic", student: true });
ok("provider within rank may use own hands", canUseOwnHands({ member: paramedic }));
const rankBlock = ownHandsDecision({ member: { id: "p", level: "emt", role: "provider" }, requiredLevel: 4 });
ok("rank below an action level is blocked", !rankBlock.allowed && rankBlock.blockedBy === "rank" && /Outside your rank/.test(rankBlock.reason));
ok("rank above an action level is allowed", ownHandsDecision({ member: paramedic, requiredLevel: 4 }).allowed);
const studentBlock = ownHandsDecision({ member: student, studentRefusal: "Not cleared." });
ok("student role is blocked until cleared", !studentBlock.allowed && studentBlock.blockedBy === "role" && studentBlock.reason === "Not cleared.");
ok("cleared student within rank is allowed", ownHandsDecision({ member: student, studentRefusal: null }).allowed);
const scopeBlock = ownHandsDecision({ member: paramedic, scopeRefusal: "Outside your scope. Paramedic and up." });
ok("scope gate still blocks own hands", !scopeBlock.allowed && scopeBlock.blockedBy === "scope");
ok("plain memberless context keeps existing scope result", !ownHandsDecision({ scopeRefusal: "blocked" }).allowed && ownHandsDecision({}).allowed);

const tree = [
  { id: "assess", label: "Assess", children: () => [{ id: "bp", label: "Blood pressure", run: () => 1 }] },
];
const blockedTree = gateOwnHands(tree, { member: student, studentRefusal: "Not cleared." });
const leaf = blockedTree[0].children()[0];
ok("student gate disables a nested action tree with the clear reason", blockedTree[0].disabled && leaf.disabled && leaf.reason === "Not cleared.");
const openTree = gateOwnHands(tree, { member: student, studentRefusal: null });
ok("allowed own hands leave actions untouched", !openTree[0].disabled && !openTree[0].children()[0].disabled && openTree[0].children()[0].run() === 1);

console.log("[CREW DEFAULTS]");
ok("paramedic leads an EMT partner", partnerLevelFor("paramedic") === "emt");
ok("EMT shift gets an EMR partner so the player leads", partnerLevelFor("emt") === "emr");
ok("layperson is outranked by an EMR partner", rankAuthority(partnerLevelFor("layperson")) > rankAuthority("layperson"));

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
