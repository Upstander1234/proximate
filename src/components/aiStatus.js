export const LOADING_STATUSES = ["downloading", "loading-from-cache", "loading"];
// prev: number|null (0..100). status: string. progress: number|undefined (0..1).
// Returns number|null.
export function monotonicPct(prev, status, progress) {
  if (!LOADING_STATUSES.includes(status)) return null;
  if (!Number.isFinite(progress)) return prev;
  const pct = Math.round(Math.max(0, Math.min(1, progress)) * 100);
  return Math.max(prev ?? 0, pct);
}

// Exported for VNShell and verifyZ3Chrome.mjs
export const VN_MIN_HEIGHT = "calc(100dvh - 44px - 2 * clamp(12px, 2vw, 24px))";
