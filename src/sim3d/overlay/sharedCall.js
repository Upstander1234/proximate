// sharedCall.js: one patient for the 3D call and the 2D controls over it. The 2D game in the frame
// (App.jsx's `call3d`) owns the call's state and steps the physiology; the 3D call reads that same
// state and writes what the player's hands do into it (call/patientRuntime.js, `host`).
import { createOverlayHost, embedUrl } from "./overlayHost.js";

/** Open the 2D call for `scen` behind the 3D view. Resolves once its patient exists. */
export function openSharedCall({ scen, level = "paramedic", onDone, onClose, timeoutMs = 30000 }) {
  const host = createOverlayHost({
    url: embedUrl({ embed: "call", scen, level }), label: "Full controls", onClose,
    onMessage: (m) => {
      if (m?.proximate === "call3d-debrief") host.open(); // the call is over: its debrief is in the controls
      if (m?.proximate === "call3d-done") onDone?.();
    },
  });
  return new Promise((resolve, reject) => {
    const t0 = Date.now();
    const poll = setInterval(() => {
      const bridge = host.frame.contentWindow?.__proximateCall;
      if (bridge?.ready()) { clearInterval(poll); resolve({ bridge, dispose: () => host.dispose(), open: host.open }); }
      else if (Date.now() - t0 > timeoutMs || !host.frame.isConnected) { clearInterval(poll); host.dispose(); reject(new Error("the full controls did not load")); }
    }, 100);
  });
}
