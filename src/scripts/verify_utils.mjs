/* verify_utils.mjs — shared utilities for pack verification. */

export function deepEqual(a, b) {
  if (a === b) return true;
  if (a == null || b == null) return a == b;
  if (typeof a !== "object" || typeof b !== "object") return false;
  const ka = Object.keys(a), kb = Object.keys(b);
  if (ka.length !== kb.length) return false;
  for (const k of ka) {
    if (!kb.hasOwnProperty(k)) return false;
    if (deepEqual(a[k], b[k])) continue;
    return false;
  }
  return true;
}

export function hasDash(s) {
  if (typeof s !== "string") return false;
  return /[\u2013\u2014]/.test(s);
}

export function safeClone(obj) {
  try { return JSON.parse(JSON.stringify(obj)); } catch { return JSON.parse(JSON.stringify({ ...obj })); }
}
