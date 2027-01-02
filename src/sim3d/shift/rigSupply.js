// rigSupply.js: the stretcher linen and the truck's stock count (W327).
// Pure rules: no Babylon, no DOM, no physiology. The state lives on the shift setup
// (shift/shiftSetup.js localStorage save), so it survives a shift reload; without a setup
// object (a dev or story call) the same rules keep it in memory for the call only.

export const SUPPLY_ITEMS = Object.freeze([
  { id: "dressings", name: "Dressings", capacity: 10 },
  { id: "saline", name: "Saline", capacity: 6 },
  { id: "masks", name: "Masks", capacity: 8 },
  { id: "gloves", name: "Gloves", capacity: 12 },
  { id: "blankets", name: "Blankets", capacity: 4 },
]);
const BY_ID = new Map(SUPPLY_ITEMS.map((s) => [s.id, s]));
export const SUPPLY_IDS = Object.freeze(SUPPLY_ITEMS.map((s) => s.id));
export const LINEN_STATES = Object.freeze(["clean", "used", "stripped"]);
export const LINEN_LABELS = Object.freeze({
  clean: "Fresh linen on the cot",
  used: "Used linen still on the cot",
  stripped: "Cot stripped, no linen",
});
// [G] A stock that is at or below a quarter of what the truck carries is low.
export const LOW_FRACTION = 0.25;

export const fullStock = () => Object.fromEntries(SUPPLY_ITEMS.map((s) => [s.id, s.capacity]));
export const defaultSupply = () => ({ linen: "clean", stock: fullStock() });

const clampCount = (v, max) => Math.max(0, Math.min(max, Number.isFinite(Number(v)) ? Math.round(Number(v)) : max));

/** A stored or half-filled supply made whole and legal. */
export function normalizeSupply(raw) {
  const linen = LINEN_STATES.includes(raw?.linen) ? raw.linen : "clean";
  const stock = {};
  for (const s of SUPPLY_ITEMS) stock[s.id] = clampCount(raw?.stock?.[s.id], s.capacity);
  return { linen, stock };
}

export function stockOf(supply, id) { return normalizeSupply(supply).stock[id] ?? 0; }
export function lowLimit(id) {
  const item = BY_ID.get(id);
  return item ? Math.floor(item.capacity * LOW_FRACTION) : 0;
}
export function isLow(supply, id) { return stockOf(supply, id) <= lowLimit(id); }
export function lowItems(supply) {
  const s = normalizeSupply(supply);
  return SUPPLY_IDS.filter((id) => s.stock[id] <= lowLimit(id));
}
export function supplyName(id) { return BY_ID.get(id)?.name ?? id; }

/** Short station action: strip the used linen off the cot. */
export function stripLinen(supply) {
  const s = normalizeSupply(supply);
  if (s.linen === "stripped") return { ok: false, reason: "The cot is already stripped.", supply: s };
  if (s.linen === "clean") return { ok: false, reason: "The linen on the cot is still clean.", supply: s };
  const next = { ...s, linen: "stripped" };
  return { ok: true, supply: next, text: "You strip the used linen off the cot and bag it." };
}

/** Short station action: put fresh linen on the stripped cot. */
export function replaceLinen(supply) {
  const s = normalizeSupply(supply);
  if (s.linen === "clean") return { ok: false, reason: "The cot already has fresh linen.", supply: s };
  if (s.linen === "used") return { ok: false, reason: "Strip the used linen off the cot first.", supply: s };
  const next = { ...s, linen: "clean" };
  return { ok: true, supply: next, text: "You put fresh linen on the cot." };
}

/** Short station action: restock one item from the cupboard. */
export function restockItem(supply, id) {
  const s = normalizeSupply(supply);
  const item = BY_ID.get(id);
  if (!item) return { ok: false, reason: "That is not a truck stock item.", supply: s };
  if (s.stock[id] >= item.capacity) return { ok: false, reason: `${item.name} are already full.`, supply: s };
  const next = { ...s, stock: { ...s.stock, [id]: item.capacity } };
  return { ok: true, supply: next, id, text: `You restock the ${item.name.toLowerCase()} from the station cupboard.` };
}

/** Short station action: restock every item from the cupboard. */
export function restockAll(supply) {
  const s = normalizeSupply(supply);
  const next = { ...s, stock: fullStock() };
  return { ok: true, supply: next, text: "You restock the truck from the station cupboard." };
}

/** What is wrong at the start of a call: used or missing linen, and a low stock. */
export function startFaults(supply) {
  const s = normalizeSupply(supply);
  const low = lowItems(s);
  const linenFault = s.linen !== "clean";
  const texts = [];
  if (s.linen === "used") texts.push("The cot still has used linen on it.");
  else if (s.linen === "stripped") texts.push("The cot has no clean linen on it.");
  for (const id of low) texts.push(`The truck is low on ${supplyName(id).toLowerCase()} (${s.stock[id]} left).`);
  const gaps = [];
  if (linenFault) gaps.push("started the call with used linen on the cot");
  for (const id of low) gaps.push(`started the call low on ${supplyName(id).toLowerCase()}`);
  return { linen: linenFault, low, texts, gaps, clean: !linenFault && !low.length };
}

/** Mark the cot linen used once a patient has been on it. */
export function markLinenUsed(supply) {
  const s = normalizeSupply(supply);
  if (s.linen !== "clean") return { ok: false, supply: s };
  return { ok: true, supply: { ...s, linen: "used" }, text: "The linen on the cot is used now." };
}

/** Count the truck stock this call's own record used. */
export function usesFromEvents(events = []) {
  const out = Object.fromEntries(SUPPLY_IDS.map((id) => [id, 0]));
  const dressingProcs = new Set(["pack", "chestSeal", "splint", "cCollar", "tq", "directPressure"]);
  for (const e of events ?? []) {
    if (!e || typeof e !== "object") continue;
    if (e.kind === "procedure" && dressingProcs.has(e.id)) out.dressings += 1;
    else if (e.kind === "fluids" && e.action === "spike") out.saline += 1;
    else if (e.kind === "attach" && (e.id === "o2mask" || e.id === "o2nrb")) out.masks += 1;
    else if (e.kind === "ppe" && e.on === true) out.gloves += 1;
    else if (e.kind === "patientComfort" && e.phase === "handled" && e.need === "cover") out.blankets += 1;
  }
  return out;
}

/** Take what the call used off the truck stock. Never below zero. */
export function spendStock(supply, uses = {}) {
  const s = normalizeSupply(supply);
  const stock = { ...s.stock };
  const used = {};
  for (const id of SUPPLY_IDS) {
    const n = Math.max(0, Math.round(Number(uses?.[id]) || 0));
    if (!n) continue;
    const take = Math.min(stock[id], n);
    if (take) { stock[id] -= take; used[id] = take; }
  }
  return { supply: { ...s, stock }, used };
}

/** The station panel lines: linen state and every stock count. */
export function supplyLines(supply) {
  const s = normalizeSupply(supply);
  const lines = [`Cot linen: ${LINEN_LABELS[s.linen]}.`];
  for (const item of SUPPLY_ITEMS) lines.push(`${item.name}: ${s.stock[item.id]} of ${item.capacity}${s.stock[item.id] <= lowLimit(item.id) ? " (low)" : ""}.`);
  return lines;
}

/**
 * createRigSupply({ setup }): the live controller. With a shift setup (shift/shiftSetup.js) every
 * action and spend is written to its localStorage save; without one the state stays in memory.
 */
export function createRigSupply({ setup = null } = {}) {
  let memory = defaultSupply();
  const read = () => normalizeSupply(setup ? setup.get()?.rigSupply : memory);
  const write = (next) => {
    const s = normalizeSupply(next);
    memory = s;
    if (setup) setup.set({ rigSupply: s });
    return s;
  };
  const run = (fn) => { const r = fn(read()); if (r.ok) write(r.supply); return r; };
  return {
    get: read,
    strip: () => run(stripLinen),
    replace: () => run(replaceLinen),
    restock: (id) => run((s) => restockItem(s, id)),
    restockAll: () => run(restockAll),
    startFaults: () => startFaults(read()),
    markUsed: () => { const r = markLinenUsed(read()); if (r.ok) write(r.supply); return r; },
    spend: (uses) => { const r = spendStock(read(), uses); write(r.supply); return r; },
    lines: () => supplyLines(read()),
    get persisted() { return !!setup; },
  };
}
