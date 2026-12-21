// The link between Proximate and the embedded Spaced Lab flashcard app
// (public/spacedlab/, loaded in an iframe on the same origin).
//
// The iframe's proximate-bridge.js reads `window.parent.__SL_BRIDGE` before
// Spaced Lab starts and exposes it to the app as `window.api`, the same
// interface the desktop app gets from Electron. Through it:
//   - each Proximate account (or the guest) gets its own browser database;
//   - signed-in players' cards and review history are also kept in their
//     Firestore space (spacedLabCloud.js), so they follow the account;
//   - the EMS question bank is merged in as preset decks on every load;
//   - "Report a problem with this question" opens Proximate's report form.

import { cloudEnabled, loadCloudState, saveCloudState, putCloudMedia, getCloudMedia } from "./spacedLabCloud.js";
import { applyPresets } from "./spacedLabPresets.js";

const SAVE_DELAY = 20_000; // ms after the last change before writing to the cloud

export function createSpacedLabBridge({ user, onStatus = () => {}, onReport = () => {} }) {
  const cloud = cloudEnabled(user);
  let pending = null; // latest JSON waiting to be written
  let timer = null;
  let running = null; // promise of the write in progress
  let closed = false;

  async function writeNow() {
    clearTimeout(timer);
    timer = null;
    if (running) {
      await running;
      if (!pending) return;
    }
    if (!pending) return;
    const json = pending;
    pending = null;
    onStatus({ kind: "saving" });
    running = (async () => {
      try {
        const r = await saveCloudState(user, JSON.parse(json));
        onStatus({ kind: "saved", at: Date.now(), ...r });
      } catch (e) {
        console.error("spacedLab cloud save", e);
        if (!pending) pending = json; // try again with the next change
        onStatus({ kind: "error", message: e?.message || String(e) });
      }
    })();
    await running;
    running = null;
  }

  const flush = () => (pending ? writeNow() : running || Promise.resolve());
  const onHide = () => {
    if (document.visibilityState === "hidden") flush();
  };
  if (cloud) document.addEventListener("visibilitychange", onHide);

  const bridge = {
    dbName: `spacedlab-proximate-${user?.uid || "guest"}`,
    cloud,
    async load() {
      if (!cloud) return null;
      onStatus({ kind: "loading" });
      try {
        const s = await loadCloudState(user);
        onStatus(s ? { kind: "saved", at: s.updated } : { kind: "idle" });
        return s ? JSON.stringify(s) : null;
      } catch (e) {
        console.error("spacedLab cloud load", e);
        onStatus({ kind: "error", message: "Could not load your cards from your account. Using this device's copy." });
        return null;
      }
    },
    save(json) {
      if (!cloud || closed) return;
      pending = json;
      clearTimeout(timer);
      timer = setTimeout(writeNow, SAVE_DELAY);
      onStatus({ kind: "dirty" });
    },
    async putMedia(name, data) {
      if (!cloud) return;
      try {
        await putCloudMedia(user, name, data);
      } catch (e) {
        console.warn("spacedLab media upload", name, e);
      }
    },
    async getMedia(name) {
      if (!cloud) return null;
      return getCloudMedia(user, name);
    },
    afterLoad(state) {
      return applyPresets(state);
    },
    reportCard(card) {
      onReport(card);
    },
    flush,
    close() {
      closed = true;
      document.removeEventListener("visibilitychange", onHide);
      return flush();
    },
  };
  return bridge;
}
