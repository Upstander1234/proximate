// crewReports.js: separate short reports filed apart from the patient care report (W333): a
// vehicle bump report, a lost or broken equipment report and a complaint. Rules and text only, no
// DOM and no physiology, so src/scripts/verifyCrewReports.mjs checks it in Node.
//
// Each report is its own form on the same report screen style as the chart, filed into its own
// list, and shown in the crew review beside the call. It never changes the patient care report.

export const CREW_REPORT_KINDS = Object.freeze(["bump", "equipment", "complaint"]);

const FORMS = Object.freeze({
  bump: Object.freeze({
    id: "bump", title: "Vehicle bump report", action: "File the bump report",
    fields: Object.freeze([
      Object.freeze({ id: "when", label: "When the bump happened", required: true }),
      Object.freeze({ id: "where", label: "Where it happened", required: true }),
      Object.freeze({ id: "what", label: "What the vehicle hit", required: true }),
      Object.freeze({ id: "damage", label: "Damage or injury", required: true }),
      Object.freeze({ id: "witness", label: "Witness", required: false }),
      Object.freeze({ id: "signature", label: "Your signature", required: true }),
    ]),
    summary: (v) => `Vehicle bump: ${v.what || "not described"} at ${v.where || "an unknown place"}.`,
  }),
  equipment: Object.freeze({
    id: "equipment", title: "Lost or broken equipment report", action: "File the equipment report",
    fields: Object.freeze([
      Object.freeze({ id: "when", label: "When it happened", required: true }),
      Object.freeze({ id: "what", label: "What was lost or broken", required: true }),
      Object.freeze({ id: "how", label: "How it happened", required: true }),
      Object.freeze({ id: "lastSeen", label: "Where it was last seen", required: false }),
      Object.freeze({ id: "signature", label: "Your signature", required: true }),
    ]),
    summary: (v) => `Lost or broken equipment: ${v.what || "not named"} (${v.how || "not described"}).`,
  }),
  complaint: Object.freeze({
    id: "complaint", title: "Complaint", action: "File the complaint",
    fields: Object.freeze([
      Object.freeze({ id: "when", label: "When it happened", required: true }),
      Object.freeze({ id: "about", label: "Who the complaint is about", required: true }),
      Object.freeze({ id: "what", label: "What happened", required: true }),
      Object.freeze({ id: "witness", label: "Anyone who saw it", required: false }),
      Object.freeze({ id: "signature", label: "Your signature", required: true }),
    ]),
    summary: (v) => `Complaint about ${v.about || "someone"}: ${v.what || "not described"}.`,
  }),
});

export const crewReportForm = (kind) => FORMS[kind] ?? null;
export const CREW_REPORT_TITLES = Object.freeze(Object.fromEntries(
  Object.values(FORMS).map((f) => [f.id, f.title])));

/** A blank set of values for one report form. */
export function blankCrewReport(kind) {
  const form = crewReportForm(kind);
  if (!form) return null;
  return Object.fromEntries(form.fields.map((f) => [f.id, ""]));
}

/** The form's fields for the existing report screen field builder (ui/formFields.js). */
export function crewReportFields(kind, values = {}) {
  const form = crewReportForm(kind);
  if (!form) return [];
  return form.fields.map((f) => ({ id: f.id, type: f.id === "how" || f.id === "what" ? "area" : "text",
    label: f.label, value: values?.[f.id] ?? "" }));
}

/** Check that the report has what it needs before it is filed. */
export function validateCrewReport(kind, values = {}) {
  const form = crewReportForm(kind);
  if (!form) return { ok: false, why: "That report is not one of the crew reports.", missing: [] };
  const missing = form.fields.filter((f) => f.required && !String(values?.[f.id] ?? "").trim()).map((f) => f.label);
  if (missing.length) return { ok: false, missing, why: `Still needed: ${missing.join(", ")}.` };
  return { ok: true, missing: [] };
}

/** Turn the form into a filed report, kept apart from the patient care report. */
export function buildCrewReport(kind, values = {}, { id = null, at = null, callTitle = "", crew = [] } = {}) {
  const form = crewReportForm(kind);
  const check = validateCrewReport(kind, values);
  if (!form || !check.ok) return { ok: false, why: check.why ?? "That report is not one of the crew reports.", missing: check.missing ?? [] };
  const fields = Object.fromEntries(form.fields.map((f) => [f.id, String(values?.[f.id] ?? "").trim()]));
  const summary = form.summary(fields);
  const lines = [form.title, summary,
    ...form.fields.filter((f) => f.id !== "signature").map((f) => `${f.label}: ${fields[f.id] || "not written"}`),
    `Signed: ${fields.signature}`, `Filed separately from the patient care report${callTitle ? ` for ${callTitle}` : ""}.`];
  const report = { id: id ?? `cr-${kind}`, kind, title: form.title, summary, fields, lines,
    text: lines.join("\n"), at, callTitle, crew: [...crew] };
  return { ok: true, report };
}

/** The filed reports as plain lines for the crew review. */
export function crewReportReviewLines(reports = []) {
  const out = [];
  for (const r of reports) {
    out.push(`${r.title} (filed separately from the patient care report)`, r.summary);
  }
  return out;
}

/** Every filed report as one block of text for the shift panel. */
export function crewReportsText(reports = []) {
  return reports.map((r) => r.lines?.join("\n") ?? `${r.title}\n${r.summary}`).join("\n\n");
}
