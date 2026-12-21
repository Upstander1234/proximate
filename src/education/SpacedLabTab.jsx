import { useEffect, useMemo, useRef, useState } from "react";
import { createSpacedLabBridge } from "./spacedLabBridge.js";
import { QUESTIONS } from "./questions.js";
import { REPORT_REASONS, reportingEnabled, submitReport } from "./reports.js";

// Education Mode's flashcard tab: the Spaced Lab app (public/spacedlab/),
// embedded and wired to the player's Proximate account.
export default function SpacedLabTab({ user, onAuth }) {
  const [status, setStatus] = useState({ kind: "idle" });
  const [reportCard, setReportCard] = useState(null);
  const host = useRef(null);
  const key = user?.uid || "guest";

  // The bridge has to exist before the frame's scripts run, so the frame is
  // created here, after the bridge, rather than in JSX.
  useEffect(() => {
    const bridge = createSpacedLabBridge({ user, onStatus: setStatus, onReport: setReportCard });
    window.__SL_BRIDGE = bridge;
    const frame = document.createElement("iframe");
    frame.title = "Flashcards";
    frame.src = `${import.meta.env.BASE_URL}spacedlab/index.html`;
    frame.className = "w-full rounded-xl border border-slate-800 bg-white";
    frame.style.height = "calc(100vh - 220px)";
    frame.style.minHeight = "520px";
    host.current?.append(frame);
    return () => {
      frame.remove();
      bridge.close();
      if (window.__SL_BRIDGE === bridge) delete window.__SL_BRIDGE;
    };
    // One bridge per account; `user` only changes with the account.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);

  return (
    <div className="flex flex-col gap-2">
      <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-400">
        <span>{statusText(status, user)}</span>
        {user?.isGuest && onAuth && (
          <button onClick={onAuth} className="text-sky-400 hover:text-sky-300 underline">
            Sign in to keep your cards on every device
          </button>
        )}
      </div>
      <div ref={host} />
      {reportCard && <ReportModal user={user} card={reportCard} onClose={() => setReportCard(null)} />}
    </div>
  );
}

function statusText(s, user) {
  if (!user || user.isGuest) return "Guest: cards are saved in this browser only.";
  switch (s.kind) {
    case "loading":
      return "Loading your cards from your account...";
    case "dirty":
      return "Changes will be saved to your account shortly.";
    case "saving":
      return "Saving to your account...";
    case "saved":
      return s.at ? `Saved to your account at ${new Date(s.at).toLocaleTimeString()}.` : "Saved to your account.";
    case "error":
      return `Not saved to your account: ${s.message}`;
    default:
      return reportingEnabled ? "Cards are saved to your account." : "Cards are saved in this browser.";
  }
}

function ReportModal({ user, card, onClose }) {
  const question = useMemo(() => QUESTIONS.find((q) => q.id === card.srcId), [card.srcId]);
  const [reason, setReason] = useState(REPORT_REASONS[0]);
  const [details, setDetails] = useState("");
  const [state, setState] = useState({ kind: "idle" });

  const blocked = !reportingEnabled
    ? "Reporting is not available on this copy of Proximate."
    : !user || user.isGuest
      ? "Sign in to report a question."
      : !question
        ? "This card is not from Proximate's question bank."
        : null;

  const send = async () => {
    setState({ kind: "sending" });
    try {
      await submitReport(user, question, reason, details);
      setState({ kind: "sent" });
    } catch (e) {
      setState({ kind: "error", message: e?.message || String(e) });
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4" onClick={onClose}>
      <div
        className="w-full max-w-lg rounded-xl border border-slate-700 bg-slate-900 p-5 text-slate-200"
        onClick={(e) => e.stopPropagation()}
      >
        <h2 className="text-lg font-semibold mb-2">Report a problem with this question</h2>
        <p className="text-sm text-slate-400 mb-4 line-clamp-3">{question?.question || card.qtext}</p>
        {blocked ? (
          <p className="text-sm text-amber-300 mb-4">{blocked}</p>
        ) : state.kind === "sent" ? (
          <p className="text-sm text-emerald-300 mb-4">Thanks. A reviewer will look at it.</p>
        ) : (
          <>
            <label className="block text-sm mb-1">What is wrong?</label>
            <select
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              className="w-full mb-3 rounded bg-slate-800 border border-slate-700 px-2 py-1.5 text-sm"
            >
              {REPORT_REASONS.map((r) => (
                <option key={r}>{r}</option>
              ))}
            </select>
            <label className="block text-sm mb-1">Details (optional)</label>
            <textarea
              value={details}
              onChange={(e) => setDetails(e.target.value)}
              rows={4}
              maxLength={2000}
              className="w-full mb-3 rounded bg-slate-800 border border-slate-700 px-2 py-1.5 text-sm"
            />
            {state.kind === "error" && <p className="text-sm text-rose-300 mb-3">{state.message}</p>}
          </>
        )}
        <div className="flex justify-end gap-2">
          <button onClick={onClose} className="px-3 py-1.5 rounded-lg text-sm text-slate-300 hover:bg-slate-800">
            {state.kind === "sent" || blocked ? "Close" : "Cancel"}
          </button>
          {!blocked && state.kind !== "sent" && (
            <button
              onClick={send}
              disabled={state.kind === "sending"}
              className="px-3 py-1.5 rounded-lg text-sm font-medium bg-sky-600 text-white hover:bg-sky-500 disabled:opacity-50"
            >
              {state.kind === "sending" ? "Sending..." : "Send report"}
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
