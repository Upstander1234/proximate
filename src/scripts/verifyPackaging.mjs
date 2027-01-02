// verifyPackaging.mjs: sealed packs that have to be opened, and their wrappers as litter (W277).
// Pure: no browser. Rules in src/sim3d/call/packaging.js and src/sim3d/call/lastLook.js.
import { PACKS, packById, createPackaging, openSlow, sealedWhy, BARE_HAND_SLOW, WALKING_SLOW } from "../sim3d/call/packaging.js";
import { lastLookList, lastLookSummary } from "../sim3d/call/lastLook.js";

let pass = 0, fail = 0;
const ok = (cond, msg) => { if (cond) pass++; else { fail++; console.log("FAIL", msg); } };

// The five sealed items the task names.
const ids = PACKS.map((p) => p.id);
for (const id of ["dressing", "saline", "tourniquet", "tablets", "oxygenMask"]) {
  ok(ids.includes(id), `the ${id} arrives sealed`);
}
ok(PACKS.length === 5 && new Set(ids).size === 5, "there are five distinct sealed items");
ok(packById("dressing").spent === "wrapper" && packById("tourniquet").spent === "pouch", "wrappers and the tourniquet pouch use the existing litter kinds");

// A sealed item cannot be used; the short message says to open it first.
const pk = createPackaging();
ok(pk.isSealed("dressing") && !pk.isOpen("dressing"), "packs start sealed");
ok(sealedWhy("dressing").includes("still sealed") && sealedWhy("dressing").includes("Open it first"), "a sealed item gives a short message");
ok(!pk.open("nope").ok, "an unknown pack is refused");

// Opening takes a moment and both hands: slower with gloves off or while walking.
ok(openSlow({ gloves: true, walking: false }) === 1, "gloved and standing is the quickest open");
ok(openSlow({ gloves: false, walking: false }) === BARE_HAND_SLOW && BARE_HAND_SLOW > 1, "gloves off is slower");
ok(openSlow({ gloves: true, walking: true }) === WALKING_SLOW && WALKING_SLOW > 1, "walking is slower");
ok(openSlow({ gloves: false, walking: true }) === BARE_HAND_SLOW * WALKING_SLOW, "both together are slowest");
ok(openSlow({ gloves: false, walking: true }) > openSlow({ gloves: false, walking: false }), "walking is slower even with gloves off");

// Opening one pack opens only that pack, stays open, and leaves one wrapper as litter.
const opened = pk.open("dressing", { gloves: true, walking: false });
ok(opened.ok && opened.spent === "wrapper" && opened.slow === 1 && opened.wrapper === "dressing wrapper", "opening a dressing pack makes its wrapper");
ok(pk.isOpen("dressing") && pk.isSealed("tablets"), "opened packs stay open, others stay sealed");
ok(!pk.open("dressing").ok && pk.open("dressing").already === true, "opening the same pack twice is refused");
const slowOpen = pk.open("tourniquet", { gloves: false, walking: true });
ok(slowOpen.ok && slowOpen.slow > 1 && slowOpen.spent === "pouch", "opening while walking with bare hands takes longer");
ok(pk.litter().length === 2 && pk.litter().every((w) => w.kind === "litter"), "each opened pack leaves one piece of litter");
ok(pk.litter().map((w) => w.pack).join(",") === "dressing,tourniquet", "the litter names the opened packs");

// The wrappers are litter the existing last look can pick up, and they keep the scene from being clean.
const lit = pk.litter().map((w) => ({ id: w.id, label: w.label }));
const ll = lastLookSummary(lastLookList({ litter: lit, personal: [] }));
ok(ll.leftLitter.length === 2 && !ll.clean, "wrappers left out keep the last look from being clean");
const bit = ll.items.filter((i) => i.kind === "litter");
ok(bit.length === 2 && bit[0].collect.startsWith("Pick up"), "wrappers are picked up with the existing last-look action");
ok(bit[0].label === "dressing wrapper", "a wrapper label is the pack's own wrapper name");
ok(lastLookSummary(lastLookList({ litter: lit, personal: [] }), new Set(lit.map((w) => w.id))).clean, "picked up wrappers leave the last look clean");
ok(lastLookSummary(lastLookList({ personal: [] })).clean, "no litter and nothing else out is clean");

console.log(`${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
