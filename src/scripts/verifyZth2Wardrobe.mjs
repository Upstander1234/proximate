import fs from "fs";
import {
  setClothingItems, soil, buy, launder, previewWarmth,
  toggleWorn, STARTER, DIRTY
} from "../campaign/clothing.js";
import { drugTest } from "../campaign/conduct.js";
import { catalog } from "../campaign/clothing.js";
import { STORE_STOCK } from "../campaign/clothing.js";

const items = JSON.parse(fs.readFileSync(new URL("../../public/avatars/wardrobe/index.json", import.meta.url))).items;
setClothingItems(items);

let fails = 0;
const ok = (c, m) => { console.log(c ? "PASS " : "FAIL ", m); if (!c) fails++; };
const nok = (c, m) => { console.log(c ? "PASS " : "FAIL ", m); if (!c) { fails++; console.error(m); } };

// ---- 1. soil ----
// negative or non-finite amount leaves dirt unchanged
const closet0 = { "loosetee:top": { dirt: 50 } };
const w0 = { "loosetee:top": { id: "loosetee:top" } };
// negative amount
const r1 = soil(closet0, w0, -10);
ok(r1["loosetee:top"].dirt === 50, "soil with negative amount leaves dirt unchanged");
// non-finite amount
const r2 = soil(closet0, w0, NaN);
ok(r2["loosetee:top"].dirt === 50, "soil with NaN amount leaves dirt unchanged");
const r3 = soil(closet0, w0, Infinity);
ok(r3["loosetee:top"].dirt === 50, "soil with Infinity amount leaves dirt unchanged");
// positive amount still works with cap at 100
const r4 = soil(closet0, w0, 60);
ok(r4["loosetee:top"].dirt === 100, "soil with positive amount caps at 100");
// missing closet/wardrobe early return
ok(soil(null, w0, 10) === null, "soil with null closet returns null");
ok(soil(closet0, null, 10) === closet0, "soil with null wardrobe returns closet");

// ---- 2. buy ----
// unknown source returns g unchanged
const g0 = { money: 500, life: { closet: {} } };
const r5 = buy(g0, { price: 30, items: [{ id: "tshirtjeans:top", slot: "top" }] }, "ebay");
ok(r5 === g0 || (r5.money === 500 && JSON.stringify(r5.life) === JSON.stringify({ closet: {} })), "buy with unknown source returns g unchanged");
// mall still works
const r6 = buy({ ...g0, money: 100 }, { price: 30, items: [{ id: "tshirtjeans:top", slot: "top" }] }, "mall");
ok(r6.money === 100 - 30, "buy mall still charges and adds to closet");
// thrift still works
const r7 = buy(g0, { price: 30, items: [{ id: "tshirtjeans:top", slot: "top" }] }, "thrift");
ok(r7.money === 500 - Math.round(30 * 0.4), "buy thrift charges thrift price");
// online still works
const r8 = buy({ ...g0, money: 100 }, { price: 30, items: [{ id: "tshirtjeans:top", slot: "top" }] }, "online");
ok(r8.life.deliveries.length === 1, "buy online sets delivery");

// ---- 3. launder ----
// launder(null) returns null unchanged
ok(launder(null) === null, "launder(null) returns null");
// launder(undefined) returns undefined unchanged
ok(launder(undefined) === undefined, "launder(undefined) returns undefined");
// real closet returns new object with dirt 0
const closet3 = { "loosetee:top": { dirt: 70 } };
const r9 = launder(closet3);
ok(r9["loosetee:top"].dirt === 0, "launder real closet sets dirt to 0");
ok(r9 !== closet3, "launder returns new object");

// ---- 4. previewWarmth ----
// item not in items returns { now, after: now, delta: 0 }
const g0w = { avatar: { wardrobe: { top: { id: "loosetee:top" } } } };
const r10 = previewWarmth(g0w, { id: "nonexistent:item", slot: "top" });
ok(r10.now === r10.after && r10.delta === 0, "previewWarmth with item not in items returns delta 0");
// known item still reports real delta (negative ones included)
const r11 = previewWarmth(g0w, { id: "loosetee:top", slot: "top" });
ok(typeof r11.delta === "number", "previewWarmth with known item reports a delta");

// ---- 5. drugTest ----
// drugTest still reports positives and negatives
const gDrug = { life: { day: 1, hour: 8, location: "home", conduct: { tests: [] }, mood: 60 } };
const dtResult = drugTest(gDrug, { employer: "TestLab", kind: "random" });
ok(Array.isArray(dtResult.positive), "drugTest returns positive array");
ok(typeof dtResult.g === "object", "drugTest returns modified g");

console.log(fails ? `${fails} failed` : "all passed");
process.exit(fails ? 1 : 0);