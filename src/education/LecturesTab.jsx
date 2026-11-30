// Lectures in the study tab: the same lectures the Zero-To-Hero courses teach (lectures.js), grouped by course,
// each playable with its quiz (and patient interview for lab sessions) through LecturePlayer.
import { useState } from "react";
import { LECTURES } from "./lectures.js";
import LecturePlayer from "./LecturePlayer.jsx";

const COURSE_NAME = { firstaid: "First Aid and CPR", emr: "EMR", emt: "EMT", aemt: "AEMT", paramedic: "Paramedic" };

export default function LecturesTab({ onOpenPractice }) {
  const [open, setOpen] = useState(null);
  const [seed, setSeed] = useState(0);
  const [last, setLast] = useState({});
  if (open) {
    const l = LECTURES.find((x) => x.id === open);
    return (
      <div className="space-y-4">
        <button onClick={() => setOpen(null)} className="text-sm text-slate-400 hover:text-slate-200">◂ All lectures</button>
        <LecturePlayer lectures={[l]} caseSeed={seed} onClose={() => setOpen(null)}
          onDone={(r) => { setLast({ ...last, [l.id]: r.score }); setOpen(null); }} />
      </div>
    );
  }
  const groups = Object.keys(COURSE_NAME).map((c) => [c, LECTURES.filter((l) => l.course === c)]).filter(([, ls]) => ls.length);
  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-3xl font-bold">Lectures</h1>
        <p className="text-slate-400 mt-2">
          Short lessons on one topic each, with a quick check at the end. Lab sessions put you in a patient interview.
          Scope follows the National EMS Education Standards. More are on the way.
        </p>
      </div>
      {groups.map(([c, ls]) => (
        <div key={c}>
          <div className="text-sm text-slate-400 mb-2">{COURSE_NAME[c]}</div>
          <div className="grid sm:grid-cols-2 gap-3">
            {ls.map((l) => (
              <button key={l.id} onClick={() => { setSeed(Math.floor(Math.random() * 6)); setOpen(l.id); }} className="text-left rounded-xl border border-slate-800 bg-slate-900 p-4 hover:border-slate-600">
                <div className="font-semibold">{l.title}</div>
                <div className="text-xs text-slate-500 mt-1">
                  {l.category} · {l.kind === "roleplay" ? "patient interview" : `${l.slides.length} slides, ${l.quiz.length} questions`}
                  {last[l.id] != null ? ` · last score ${Math.round(last[l.id] * 100)}%` : ""}
                </div>
              </button>
            ))}
          </div>
        </div>
      ))}
      <button onClick={onOpenPractice} className="px-5 py-2.5 rounded-lg bg-sky-600 hover:bg-sky-500 font-medium">Practice questions</button>
    </div>
  );
}
