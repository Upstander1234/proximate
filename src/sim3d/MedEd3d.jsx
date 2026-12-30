// MedEd3d: Medical Education Mode in 3D, the front of it: the same "run any written case" choice the
// 2D game's case screen gives, plus the scored shift of random calls. Light on purpose (the scenario
// text and no 3D), so it opens without downloading the 3D game.
import { useMemo, useState } from "react";
import { SCEN } from "../data/scenarios.js";
import { bodySystemOf, BODY_SYSTEMS } from "../data/bodySystems.js";
import { CASES } from "./call/scenario3d.js";
import { caseSearchText, caseMatches } from "./call/caseSearch.js";
import { LEVELS } from "../scope.js";

export default function MedEd3d({ onBack, onShift, onCase, level, onLevel }) {
  const [find, setFind] = useState("");
  const [open, setOpen] = useState(null);
  // Each case is indexed once by its title, id, condition, body system and key, so a search for
  // "overdose" finds the overdose cases whose titles never say that word (call/caseSearch.js).
  const groups = useMemo(() => BODY_SYSTEMS
    .map((sys) => [sys, CASES.filter((k) => bodySystemOf(k) === sys).map((k) => ({
      key: k,
      text: caseSearchText({ key: k, title: SCEN[k].title, id: SCEN[k].id, condition: SCEN[k].condition, system: sys }),
    }))])
    .filter(([, list]) => list.length), []);
  const q = find.trim();
  const shownIn = (list) => (q ? list.filter((c) => caseMatches(q, c.text)) : list);
  const anyShown = groups.some(([, list]) => shownIn(list).length > 0);
  const random = (keys) => onCase(keys[Math.floor(Math.random() * keys.length)]);
  return (
    <div className="px-home min-h-screen w-full px-6 sm:px-12 py-8">
      <div className="max-w-3xl">
        <button onClick={onBack} className="px-home-link mb-6">Back</button>
        <h1 className="px-study-head mb-4">Medical Education Mode</h1>
        <div className="flex flex-wrap gap-3">
          <button className="px-cta px-cta-go" onClick={onShift}>Go on shift</button>
          <button className="px-cta" onClick={() => random(CASES)}>Random case</button>
        </div>
        <p className="mt-3 text-[14px] text-[#9C9E93]">
          Go on shift runs calls one after another and scores the shift. Or pick one case below.
        </p>
        <label className="mt-6 flex items-center gap-3 text-[14px] text-[#9C9E93]">Your certification
          <select value={level} onChange={(e) => onLevel(e.target.value)} className="px-home-card p-2 text-[16px] text-[#E8E6DD] bg-[#16181a]">
            {Object.entries(LEVELS).filter(([k]) => k !== "layperson").map(([k, v]) => <option key={k} value={k}>{v.name}</option>)}
          </select>
        </label>
        <input value={find} onChange={(e) => setFind(e.target.value)} placeholder="Search cases" aria-label="Search cases"
          className="px-home-card mt-3 w-full p-3 text-[16px] text-[#E8E6DD] bg-transparent" />
        {q && !anyShown ? (
          <p role="status" className="mt-4 text-[15px] text-[#A9AB9F]">
            No case matches that search. Try a symptom, a condition or a body system.
          </p>
        ) : null}
        <div className="mt-4 flex flex-col gap-3">
          {groups.map(([sys, list]) => {
            const shown = shownIn(list);
            if (!shown.length) return null;
            const unfolded = q || open === sys;
            return (
              <div key={sys} className="px-home-card p-4">
                <div className="flex items-center justify-between gap-3">
                  <button className="flex-1 text-left font-semibold text-[#E8E6DD]" aria-expanded={!!unfolded}
                    onClick={() => setOpen(open === sys ? null : sys)}>{sys} ({shown.length})</button>
                  <button className="px-home-link text-[14px]" onClick={() => random(list.map((c) => c.key))}>Random</button>
                </div>
                {unfolded ? (
                  <div className="mt-3 flex flex-col gap-2">
                    {shown.map((c) => (
                      <button key={c.key} className="px-home-card p-3 text-left text-[15px] text-[#D2D0C6]" onClick={() => onCase(c.key)}>
                        {SCEN[c.key].title}
                      </button>
                    ))}
                  </div>
                ) : null}
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
