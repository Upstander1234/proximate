// bugReport.js: the text the pause menu's "Copy bug report" puts on the clipboard, so a player can
// paste it into a message: the last error (crashReporting.js keeps it), where they were, the device,
// the settings and what just happened. Nothing is sent anywhere.

const RECENT = 30;
const stamp = (s) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, "0")}`;

/** The call's feed lines ({t, text}) and record ({t, kind, id}) as one list in time order. */
export function recentLines(log = [], events = []) {
  return [...log, ...events]
    .filter((e) => e && (e.text || e.kind))
    .sort((a, b) => (a.t ?? 0) - (b.t ?? 0))
    .slice(-RECENT)
    .map((e) => `${stamp(e.t ?? 0)} ${e.kind ? `[${[e.kind, e.id].filter(Boolean).join(" ")}]` : ""}${e.kind && e.text ? " " : ""}${e.text ?? ""}`);
}

/**
 * @param where  what they were doing, one line
 * @param lines  recent happenings, oldest first
 */
export function buildBugReport({ where, lines = [], engine = null, settings = null, win = globalThis, now = new Date() }) {
  const crash = win.__PROX_LAST_CRASH;
  let gpu = null;
  try { gpu = engine?.getGlInfo?.().renderer; } catch { /* a lost context */ }
  const fps = engine?.getFps?.();
  return [
    "Proximate bug report",
    `When: ${now.toISOString()}`,
    `Where: ${where}`,
    `Page: ${win.location?.pathname ?? ""}${win.location?.search ?? ""}`,
    "",
    "What went wrong (type here):",
    "",
    "Device",
    `Browser: ${win.navigator?.userAgent ?? "unknown"}`,
    `Window: ${win.innerWidth}x${win.innerHeight} at ${win.devicePixelRatio ?? 1}x`,
    `Graphics: ${gpu ?? "unknown"}${fps >= 1 ? `, ${Math.round(fps)} frames a second` : ""}`,
    ...(settings ? [`Settings: ${JSON.stringify(settings)}`] : []),
    "",
    "Last error",
    crash ? [`${crash.at ?? ""} ${crash.message}`, ...String(crash.stack ?? "").split("\n").slice(0, 10)].join("\n") : "none recorded",
    "",
    "Recent",
    ...(lines.length ? lines : ["nothing recorded"]),
  ].join("\n");
}
