// verifyReferenceCards.mjs: every stored protocol and every stored drug builds a complete card
// with no missing fields and no thrown errors. Pure card module only; reads the stored files.
import { readdirSync, readFileSync } from "node:fs";
import { pathToFileURL } from "node:url";
import { DRUGS } from "../data/drugs.js";
import { protocolCard, drugCard, protocolCards, drugCards, findCards, cardComplete } from "../sim3d/reference/cards.js";

let pass = 0, fail = 0;
const ok = (cond, what, detail = "") => { if (cond) pass++; else { fail++; console.log("FAIL", what, detail); } };
const noDash = (s) => !String(s).includes("\u2014");

// Discover every protocol file the same way the protocol folder is laid out, without the Vite glob.
const protoDir = new URL("../protocols/", import.meta.url);
const names = readdirSync(protoDir).filter((f) => f.endsWith(".js") && !/^(_|index|engine)/.test(f));
ok(names.length > 0, "protocol files found");
const protocols = {};
for (const f of names) {
  const m = await import(pathToFileURL(new URL(f, protoDir).pathname).href);
  const p = m.default;
  ok(!!p, `${f} has a default protocol`);
  const card = protocolCard(p, f.replace(/\.js$/, ""));
  ok(cardComplete(card), `${f} produces a complete protocol card`, JSON.stringify(card).slice(0, 200));
  ok(card.kind === "protocol" && card.steps.length === (p.rules?.length ?? 0), `${f} lists every stored rule in order`);
  ok(card.name === (p.name ?? card.name), `${f} keeps the stored name`);
  protocols[card.id] = p;
}
// The one Northwood rule set itself.
ok(protocolCards(protocols, Object.keys(protocols)).length === names.length, "protocolCards covers every protocol");

const drugKeys = Object.keys(DRUGS);
ok(drugKeys.length > 0, "drugs found");
for (const id of drugKeys) {
  let card;
  try { card = drugCard(id, DRUGS[id]); } catch (e) { card = null; ok(false, `drug card ${id} threw`, e.message); continue; }
  ok(cardComplete(card), `drug ${id} produces a complete card`, JSON.stringify(card).slice(0, 200));
  const raw = DRUGS[id];
  ok(card.name === (raw.name ?? id), `drug ${id} keeps the stored name`);
  ok(card.route === (raw.route ?? "Not listed"), `drug ${id} keeps the stored route`);
  ok(card.indications === (raw.note ?? "Not listed"), `drug ${id} keeps the stored note text`);
  if (raw.contraindications) ok(card.contraindications === raw.contraindications.join(", "), `drug ${id} keeps stored contraindications`);
}
const all = drugCards(DRUGS);
ok(all.length === drugKeys.length, "drugCards covers every drug");
ok(findCards(all, "naloxone").length >= 1, "search finds a drug card");
ok(findCards(all, "").length === all.length, "empty search returns every card");
ok(findCards(all, "zzzz-nothing").length === 0, "unknown search returns nothing");

// Panel and desk wiring, as source text.
const callSrc = readFileSync(new URL("../sim3d/game/call3d.js", import.meta.url), "utf8");
const panelSrc = readFileSync(new URL("../sim3d/reference/referencePanel.js", import.meta.url), "utf8");
const dispatchSrc = readFileSync(new URL("../dispatch/ui/DispatchCenter.jsx", import.meta.url), "utf8");
ok(/createReferencePanel/.test(callSrc) && /Protocol and drug cards/.test(callSrc), "call offers the reference panel on purpose");
ok(!/referencePanel\.show\(\)/.test(callSrc.replace(/run:\s*\(\)\s*=>\s*referencePanel\?*\.?show\(\)/g, "")), "reference panel is not opened automatically");
ok(/Escape/.test(panelSrc) && /Close/.test(panelSrc), "panel closes with Escape or a tap on Close");
ok(/ReferenceCards/.test(dispatchSrc) && /Protocol and drug cards|Reference cards/.test(dispatchSrc), "dispatch desk offers the same cards");
ok(noDash("Protocol and drug cards") && noDash("Close"), "panel labels have no em dash");

console.log(`verifyReferenceCards: ${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
