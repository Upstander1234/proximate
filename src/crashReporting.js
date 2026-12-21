// Global error logging for failures React's ErrorBoundary never sees (event
// handlers, timers, promises). Log only: never preventDefault, never touch the
// screen.
const installed = new WeakMap(); // target -> uninstall

export function installGlobalErrorHandlers(target = window) {
  const existing = installed.get(target);
  if (existing) return existing;

  function record(err, fallback) {
    try {
      const message = String(err?.message ?? fallback ?? err);
      const stack = err?.stack;
      console.error("[Proximate crash]", message, stack);
      target.__PROX_LAST_CRASH = { message, stack, at: new Date().toISOString() };
    } catch { /* a crash logger must never throw */ }
  }
  const onError = (event) => record(event.error ?? event.message, event.message);
  const onRejection = (event) => record(event.reason);

  target.addEventListener("error", onError);
  target.addEventListener("unhandledrejection", onRejection);

  const uninstall = () => {
    target.removeEventListener("error", onError);
    target.removeEventListener("unhandledrejection", onRejection);
    installed.delete(target);
  };
  installed.set(target, uninstall);
  return uninstall;
}
