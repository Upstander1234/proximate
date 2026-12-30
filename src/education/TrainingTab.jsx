import { useState } from "react";
import { TRAINING_CASES, TRAINING_NOTE, scoreTraining, trainingCase } from "../scenarios/training.js";

// Training Cases: guided walkthroughs of the game's own written scenarios. Each case shows its
// learning objectives, then tutorial prompts one at a time (what to notice, what the scenario
// teaches, and where that comes from), then a short self-check with immediate feedback and the
// prompts to reread. All content lives in src/scenarios/training.js; this file only draws it.
export default function TrainingTab() {
  const [caseId, setCaseId] = useState(null);
  const [step, setStep] = useState(0);
  const [answers, setAnswers] = useState({});
  const [result, setResult] = useState(null);

  const openCase = (id) => { setCaseId(id); setStep(0); setAnswers({}); setResult(null); };
  const backToList = () => { setCaseId(null); setStep(0); setAnswers({}); setResult(null); };

  if (!caseId) {
    return (
      <div>
        <p className="text-sm text-slate-400 mb-4">{TRAINING_NOTE}</p>
        <div className="space-y-3">
          {TRAINING_CASES.map((c) => (
            <div key={c.id} className="rounded-xl bg-slate-900 border border-slate-800 p-4">
              <div className="flex items-start justify-between gap-4">
                <div>
                  <div className="font-medium text-slate-100">{c.title}</div>
                  <div className="text-xs text-slate-500 mt-0.5">
                    {c.level} practice, about {c.minutes} minutes, {c.prompts.length} prompts, {c.check.length} self-check questions
                  </div>
                </div>
                <button onClick={() => openCase(c.id)} className="shrink-0 px-4 py-2 rounded-lg bg-sky-600 hover:bg-sky-500 text-sm font-medium">
                  Open case
                </button>
              </div>
              <p className="text-sm text-slate-300 mt-3">{c.summary}</p>
            </div>
          ))}
        </div>
      </div>
    );
  }

  const c = trainingCase(caseId);
  const totalSteps = c.prompts.length + 2; // briefing, prompts, self-check, results
  const prompt = step >= 1 && step <= c.prompts.length ? c.prompts[step - 1] : null;
  const inCheck = step === c.prompts.length + 1;
  const inResults = step === totalSteps;
  const answeredAll = c.check.every((_, i) => Number.isInteger(answers[i]));

  const finish = () => setResult(scoreTraining(caseId, c.check.map((_, i) => answers[i] ?? -1)));

  return (
    <div className="rounded-xl bg-slate-900 border border-slate-800 p-5">
      <div className="flex items-center justify-between gap-3 mb-1">
        <div className="text-lg font-medium text-slate-100">{c.title}</div>
        <button onClick={backToList} className="text-sm text-slate-400 hover:text-white underline underline-offset-4 shrink-0">
          All training cases
        </button>
      </div>
      <p className="text-sm text-slate-300">{c.summary}</p>
      <div className="text-xs text-slate-500 mt-2 mb-4">
        {c.level} practice, about {c.minutes} minutes. Step {Math.min(step + 1, totalSteps)} of {totalSteps}.
      </div>

      {step === 0 && (
        <div>
          <div className="text-sm font-medium text-sky-300 mb-2">Learning objectives for this case</div>
          <ul className="space-y-2 mb-5">
            {c.objectives.map((o) => (
              <li key={o.id} className="text-sm text-slate-300">
                <span className="text-slate-100">{o.title}</span>
                <span className="text-xs text-slate-500"> ({o.kind})</span>
                <div className="text-xs text-slate-400 mt-0.5">{o.learning}</div>
              </li>
            ))}
          </ul>
          <button onClick={() => setStep(1)} className="px-4 py-2 rounded-lg bg-sky-600 hover:bg-sky-500 text-sm font-medium">
            Start the prompts
          </button>
        </div>
      )}

      {prompt && (
        <div>
          <div className="text-xs uppercase tracking-wide text-sky-400 mb-1">Prompt {step} of {c.prompts.length}</div>
          <div className="text-base font-medium text-slate-100 mb-2">{prompt.title}</div>
          <p className="text-sm text-slate-200 leading-relaxed">{prompt.prompt}</p>
          <div className="text-xs text-slate-400 mt-3 border-l-2 border-slate-700 pl-3">
            <span className="text-slate-300">Where this comes from: </span>{prompt.why}
          </div>
          <div className="flex gap-2 mt-5">
            <button onClick={() => setStep(step - 1)} className="px-4 py-2 rounded-lg bg-slate-800 hover:bg-slate-700 text-sm">
              Back
            </button>
            <button onClick={() => setStep(step + 1)} className="px-4 py-2 rounded-lg bg-sky-600 hover:bg-sky-500 text-sm font-medium">
              {step === c.prompts.length ? "Go to the self-check" : "Next prompt"}
            </button>
          </div>
        </div>
      )}

      {inCheck && (
        <div>
          <div className="text-sm font-medium text-sky-300 mb-3">Self-check</div>
          <div className="space-y-4">
            {c.check.map((q, qi) => {
              const picked = answers[qi];
              const answered = Number.isInteger(picked);
              return (
                <div key={q.id} className="rounded-lg bg-slate-950/60 border border-slate-800 p-3">
                  <div className="text-sm text-slate-100 mb-2">{qi + 1}. {q.q}</div>
                  <div className="grid gap-1.5">
                    {q.choices.map((choice, ci) => {
                      const isPicked = picked === ci;
                      const style = !answered ? "bg-slate-800 hover:bg-slate-700 text-slate-200"
                        : ci === q.answer ? "bg-emerald-900/50 border border-emerald-700 text-emerald-200"
                          : isPicked ? "bg-rose-900/50 border border-rose-700 text-rose-200"
                            : "bg-slate-900 text-slate-500";
                      return (
                        <button key={ci} disabled={answered} onClick={() => setAnswers({ ...answers, [qi]: ci })}
                          className={`text-left text-sm px-3 py-1.5 rounded-lg ${style}`}>
                          {choice}
                        </button>
                      );
                    })}
                  </div>
                  {answered && (
                    <div className={`text-xs mt-2 ${picked === q.answer ? "text-emerald-300" : "text-rose-300"}`}>
                      {picked === q.answer ? "Correct. " : `Not quite. The answer is "${q.choices[q.answer]}". `}
                      <span className="text-slate-400">{q.why}</span>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
          <div className="flex gap-2 mt-5">
            <button onClick={() => setStep(step - 1)} className="px-4 py-2 rounded-lg bg-slate-800 hover:bg-slate-700 text-sm">
              Back to the prompts
            </button>
            <button onClick={finish} disabled={!answeredAll}
              className={`px-4 py-2 rounded-lg text-sm font-medium ${answeredAll ? "bg-sky-600 hover:bg-sky-500" : "bg-slate-800 text-slate-500 cursor-not-allowed"}`}>
              See results
            </button>
          </div>
        </div>
      )}

      {inResults && result && (
        <div>
          <div className="text-base font-medium text-slate-100 mb-1">
            You answered {result.correct} of {result.total} correctly.
          </div>
          {result.review.length === 0 ? (
            <p className="text-sm text-slate-300 mt-2">
              Every answer was right. Reread the prompts once more before you run this case, and watch for the same moments in the call.
            </p>
          ) : (
            <div className="mt-3">
              <div className="text-sm font-medium text-sky-300 mb-2">Reread these</div>
              <ul className="space-y-2">
                {result.review.map((r) => (
                  <li key={r.id} className="text-sm text-slate-300">
                    <span className="text-slate-100">{r.answer}.</span> <span className="text-slate-400">{r.why}</span>
                  </li>
                ))}
              </ul>
            </div>
          )}
          <div className="flex gap-2 mt-5">
            <button onClick={() => { setAnswers({}); setResult(null); setStep(0); }} className="px-4 py-2 rounded-lg bg-slate-800 hover:bg-slate-700 text-sm">
              Start this case again
            </button>
            <button onClick={backToList} className="px-4 py-2 rounded-lg bg-sky-600 hover:bg-sky-500 text-sm font-medium">
              All training cases
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
