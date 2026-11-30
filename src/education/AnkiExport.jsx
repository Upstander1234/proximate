import { useState } from "react";

// Two downloads: the whole question bank as a fresh Anki deck, or the same
// deck carrying this player's own review schedule. The exporter (and its
// SQLite WebAssembly) loads only when a button is clicked.
export default function AnkiExport({ pool, progress }) {
  const [busy, setBusy] = useState(null);
  const [error, setError] = useState(null);
  const seen = Object.values(progress || {}).filter((c) => c && (c.seen || c.answered || c.due)).length;

  async function run(withProgress) {
    setBusy(withProgress ? "progress" : "all");
    setError(null);
    try {
      const { buildApkg, downloadBlob } = await import("./ankiExport.js");
      const blob = await buildApkg(pool, withProgress ? progress : null);
      const date = new Date().toISOString().slice(0, 10);
      downloadBlob(blob, withProgress ? `proximate-nremt-my-progress-${date}.apkg` : `proximate-nremt-${date}.apkg`);
    } catch (e) {
      console.error("Anki export failed", e);
      setError("The export failed. Try again, or use a different browser.");
    } finally {
      setBusy(null);
    }
  }

  return (
    <div className="border-t border-slate-800 pt-6">
      <h2 className="text-lg font-semibold">Export to Anki</h2>
      <p className="mt-1 text-sm text-slate-400">
        Download all {pool.length.toLocaleString()} questions as an Anki deck (.apkg), sorted by level and topic.
        The progress version keeps your review schedule for the {seen.toLocaleString()} questions you have studied,
        so Anki shows them when they are due. Past answers are not included.
      </p>
      <div className="mt-3 flex flex-wrap gap-3">
        <button
          onClick={() => run(false)}
          disabled={!!busy}
          className="px-4 py-2 rounded-lg bg-sky-600 hover:bg-sky-500 disabled:opacity-50 text-sm font-medium"
        >
          {busy === "all" ? "Building deck…" : "Download all questions"}
        </button>
        <button
          onClick={() => run(true)}
          disabled={!!busy || seen === 0}
          className="px-4 py-2 rounded-lg bg-slate-800 hover:bg-slate-700 disabled:opacity-50 text-sm"
          title={seen === 0 ? "Study some questions first" : undefined}
        >
          {busy === "progress" ? "Building deck…" : "Download with my progress"}
        </button>
      </div>
      {error && <p className="mt-2 text-sm text-red-400">{error}</p>}
    </div>
  );
}
