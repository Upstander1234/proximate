// cards.js: read-only protocol and drug reference cards built only from the entries the repo
// already holds. Pure data shaping, no Babylon, no DOM, no physiology imports, so Node can build
// a card for every protocol and every drug and check that nothing is missing. Nothing here adds,
// edits or interprets clinical content: the stored text is shown as stored.

const text = (value, fallback) => {
  const s = String(value ?? "").trim();
  return s || fallback;
};

const listText = (value, fallback) => {
  if (Array.isArray(value)) {
    const items = value.map((v) => String(v ?? "").trim()).filter(Boolean);
    return items.length ? items.join(", ") : fallback;
  }
  return text(value, fallback);
};

/** One card for a stored protocol: its rules in the file's own order, nothing added. */
export function protocolCard(protocol, fallbackId = "protocol") {
  const p = protocol && typeof protocol === "object" ? protocol : {};
  const rules = Array.isArray(p.rules) ? p.rules : [];
  const steps = rules.map((r, i) => ({
    id: text(r?.id, `step_${i + 1}`),
    from: text(r?.from, "Not listed"),
    task: text(r?.task, "Not listed"),
    note: text(r?.note, text(r?.id, `Step ${i + 1}`)),
  }));
  const indications = steps.length
    ? steps.map((s) => s.note).join("; ")
    : "No steps listed in the protocol file.";
  return {
    kind: "protocol",
    id: text(p.id, fallbackId),
    name: text(p.name, "Unnamed protocol"),
    route: "Not listed in the protocol file",
    dose: "Not listed in the protocol file",
    indications,
    contraindications: "Not listed in the protocol file",
    steps,
  };
}

/** One card for a stored drug. Dose text, route, note and contraindications come from the entry. */
export function drugCard(id, drug) {
  const d = drug && typeof drug === "object" ? drug : {};
  const key = text(id ?? d.id, "drug");
  const doseParts = [];
  if (Number.isFinite(Number(d.dose)) && d.dose !== null && d.dose !== "") doseParts.push(`${Number(d.dose)} mg`);
  if (Number.isFinite(Number(d.dosePerKg)) && d.dosePerKg !== null && d.dosePerKg !== "") doseParts.push(`${Number(d.dosePerKg)} mg/kg`);
  if (Number.isFinite(Number(d.mlPerKg)) && d.mlPerKg !== null && d.mlPerKg !== "") doseParts.push(`${Number(d.mlPerKg)} mL/kg`);
  const name = text(d.name, key);
  const dose = doseParts.length ? doseParts.join("; ") : name;
  return {
    kind: "drug",
    id: key,
    name,
    route: text(d.route, "Not listed"),
    dose,
    indications: text(d.note, "Not listed"),
    contraindications: listText(d.contraindications, "None listed"),
  };
}

/** Every protocol card from a registry keyed by id, in the registry's own order. */
export function protocolCards(protocols = {}, order = null) {
  const ids = Array.isArray(order) && order.length ? order.filter((id) => protocols?.[id]) : Object.keys(protocols ?? {});
  return ids.map((id) => protocolCard(protocols[id], id));
}

/** Every drug card from a registry keyed by id. */
export function drugCards(drugs = {}) {
  return Object.keys(drugs ?? {}).map((id) => drugCard(id, drugs[id]));
}

/** A plain search across both lists: name, id or stored text. Empty query returns all. */
export function findCards(cards = [], query = "") {
  const q = String(query ?? "").trim().toLowerCase();
  if (!q) return cards;
  return cards.filter((c) => [c.id, c.name, c.route, c.dose, c.indications, c.contraindications]
    .some((v) => String(v ?? "").toLowerCase().includes(q)));
}

/** True when a card carries every display field the panel reads, none of them blank. */
export function cardComplete(card) {
  if (!card || typeof card !== "object") return false;
  const base = ["kind", "id", "name", "route", "dose", "indications", "contraindications"];
  if (!base.every((k) => typeof card[k] === "string" && card[k].trim().length > 0)) return false;
  if (card.kind === "protocol") {
    return Array.isArray(card.steps) && card.steps.length > 0
      && card.steps.every((s) => ["id", "from", "task", "note"].every((k) => typeof s[k] === "string" && s[k].trim().length > 0));
  }
  return true;
}
