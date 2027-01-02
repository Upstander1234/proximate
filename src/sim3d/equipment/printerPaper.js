// printerPaper.js: the monitor printer's paper roll, as a pure count so Node can check it.
// Each printed tracing uses one sheet. Low paper warns; an empty roll prints nothing until it is
// restocked from the supply room. No Babylon, no DOM.

export const PAPER_CAPACITY = 12;
export const PAPER_START = 10;
export const PAPER_LOW = 3;
export const PAPER_RESTOCK = PAPER_CAPACITY;
export const EMPTY_REASON = "The printer is out of paper. Restock the paper roll from the supply room.";

export function createPrinterPaper({ sheets = PAPER_START, capacity = PAPER_CAPACITY, lowAt = PAPER_LOW } = {}) {
  const max = Math.max(1, Math.floor(Number(capacity) || PAPER_CAPACITY));
  const low = Math.max(1, Math.min(max - 1, Math.floor(Number(lowAt) || PAPER_LOW)));
  let count = Math.max(0, Math.min(max, Math.floor(Number(sheets) || 0)));
  const state = { sheets: count, capacity: max, lowAt: low };

  const refresh = () => { state.sheets = count; };
  const status = () => {
    refresh();
    return {
      ...state,
      low: count > 0 && count <= low,
      empty: count <= 0,
      text: count <= 0 ? "Printer paper empty" : count <= low ? `Printer paper low: ${count} ${count === 1 ? "sheet" : "sheets"} left` : `Printer paper: ${count} sheets`,
    };
  };

  function canPrint() { return count > 0; }

  function print() {
    if (count <= 0) {
      refresh();
      return { ok: false, reason: EMPTY_REASON, sheets: 0, low: false, empty: true, warning: null, status: status() };
    }
    count -= 1;
    refresh();
    const isLow = count > 0 && count <= low;
    const warning = count <= 0
      ? "The printer is out of paper."
      : isLow ? `Printer paper is low: ${count} ${count === 1 ? "sheet" : "sheets"} left.` : null;
    return { ok: true, reason: null, sheets: count, low: isLow, empty: count <= 0, warning, status: status() };
  }

  function restock(n = PAPER_RESTOCK) {
    const add = Math.floor(Number(n));
    count = Math.max(0, Math.min(max, count + (Number.isFinite(add) ? add : max)));
    refresh();
    return status();
  }

  function restockFull() { return restock(max); }

  return { state, print, use: print, restock, restockFull, canPrint, status,
    get sheets() { return count; }, get low() { return count > 0 && count <= low; }, get empty() { return count <= 0; } };
}
