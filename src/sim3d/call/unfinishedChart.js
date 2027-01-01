// unfinishedChart.js: a patient care report that was left unfinished follows the player to the
// next call. Pure data and browser storage helpers, no DOM, no renderer and no physiology. The
// draft keeps the narrative, the report fields and the record it will be audited against, so a
// chart typed before a reload can still be filed and audited later. A filed chart removes its draft.

export const CHART_DRAFT_KEY = "proximate.unfinishedChart.v1";
export const CHART_DRAFT_VERSION = 1;
export const MAX_CHART_DRAFTS = 8;

const defaultStorage = () => { try { return globalThis.localStorage ?? null; } catch { return null; } };
export const chartStorage = defaultStorage;

const copy = (value) => {
  if (value == null) return {};
  try { return JSON.parse(JSON.stringify(value)); } catch { return {}; }
};

const cleanFields = (fields = {}) => ({
  contact: String(fields.contact ?? ""),
  crew: String(fields.crew ?? ""),
  signature: String(fields.signature ?? ""),
  received: !!fields.received,
});

/** A new draft id that stays unique on one device. */
export function newDraftId(now = Date.now()) {
  return `chart-${now}-${Math.random().toString(36).slice(2, 8)}`;
}

/** A plain, serializable unfinished chart. */
export function makeChartDraft({
  id = "", savedAt = Date.now(), scen = "", title = "", narrative = "", fields = {}, record = {},
  cad = {}, startHour = 12, transported = false, truth = {},
} = {}) {
  const hour = Number.isFinite(Number(startHour)) ? Number(startHour) : 12;
  return {
    version: CHART_DRAFT_VERSION,
    id: String(id || newDraftId(savedAt)),
    savedAt: Number.isFinite(Number(savedAt)) ? Number(savedAt) : Date.now(),
    scen: String(scen ?? ""),
    title: String(title ?? ""),
    narrative: String(narrative ?? ""),
    fields: cleanFields(fields),
    record: copy(record),
    cad: copy(cad),
    startHour: hour,
    transported: !!transported,
    truth: {
      contact: truth.contact ?? null,
      partner: truth.partner ?? null,
      transported: !!transported,
      startHour: hour,
    },
  };
}

/** Every readable draft saved on this device, oldest first. */
export function loadDrafts(storage = defaultStorage()) {
  if (!storage?.getItem) return [];
  try {
    const parsed = JSON.parse(storage.getItem(CHART_DRAFT_KEY) ?? "[]");
    if (!Array.isArray(parsed)) return [];
    return parsed.filter((d) => d && typeof d === "object" && d.version === CHART_DRAFT_VERSION
      && typeof d.id === "string" && d.id.length > 0)
      .map((d) => makeChartDraft({ ...d, savedAt: d.savedAt }));
  } catch { return []; }
}

/** Save one draft by id, keeping the newest few. Returns false if storage would not hold it. */
export function saveDraft(storage, draft) {
  if (!storage?.setItem || !draft) return false;
  const keep = makeChartDraft(draft);
  const drafts = loadDrafts(storage).filter((d) => d.id !== keep.id);
  drafts.push(keep);
  drafts.sort((a, b) => (a.savedAt ?? 0) - (b.savedAt ?? 0));
  try { storage.setItem(CHART_DRAFT_KEY, JSON.stringify(drafts.slice(-MAX_CHART_DRAFTS))); return true; } catch { return false; }
}

/** A finished chart is no longer open. */
export function dropDraft(storage, id) {
  if (!storage || !id) return false;
  const drafts = loadDrafts(storage).filter((d) => d.id !== id);
  try {
    if (!drafts.length) storage.removeItem?.(CHART_DRAFT_KEY);
    else storage.setItem?.(CHART_DRAFT_KEY, JSON.stringify(drafts));
    return true;
  } catch { return false; }
}

/** The newest unfinished chart, or null. */
export function latestDraft(storage = defaultStorage()) {
  const drafts = loadDrafts(storage);
  return drafts.length ? drafts[drafts.length - 1] : null;
}

/** Plain notice for the next call and the report panel. */
export function draftNotice(drafts) {
  const list = (Array.isArray(drafts) ? drafts : drafts ? [drafts] : []).filter(Boolean);
  if (!list.length) return "";
  const newest = [...list].sort((a, b) => (b.savedAt ?? 0) - (a.savedAt ?? 0))[0];
  const title = String(newest.title || newest.scen || "an earlier call").trim() || "an earlier call";
  if (list.length === 1) return `A chart from ${title} is still open.`;
  const more = list.length === 2 ? "One other chart is also open." : `${list.length - 1} other charts are also open.`;
  return `A chart from ${title} is still open. ${more}`;
}
