// ScopePage.jsx: the scope of practice table on the start menu. It lives in its own lazy
// chunk so the front door does not download the drug and procedure lists just to draw its title.
import { useMemo } from "react";
import { LEVELS } from "../../scope.js";
import { PROCS } from "../../data/procedures.js";
import { DRUGS } from "../../data/drugs.js";
import { getScope, effectiveLvl } from "../../scopes/index.js";
import MenuPage from "./MenuPage.jsx";

/** What each certification level adds, under the Northwood scope (the 2D "Scope of practice" page). */
function scopeTable(scope = getScope("northwood")) {
  const at = (n) => ({
    procs: Object.entries(PROCS).filter(([id, p]) => effectiveLvl(id, p.lvl, scope) === n).map(([, p]) => p.name),
    drugs: Object.entries(DRUGS).filter(([id, d]) => effectiveLvl(id, d.lvl, scope) === n).map(([, d]) => d.name),
  });
  return Object.values(LEVELS).sort((a, b) => a.n - b.n).map((lv) => ({ ...lv, ...at(lv.n) }));
}

export default function ScopePage({ onBack }) {
  const rows = useMemo(() => scopeTable(), []);
  return (
    <MenuPage title="Scope of practice" onBack={onBack}>
      <p className="text-[15px] leading-relaxed text-[#A9AB9F] mb-4">
        Northwood EMS. Scope is cumulative: each level can do everything below it, plus what is new here.
        Not every procedure is in the game yet.
      </p>
      <div className="flex flex-col gap-3">
        {rows.map((lv) => (
          <div key={lv.n} className="px-home-card p-4">
            <div className="font-semibold text-[#E8E6DD]">{lv.name}</div>
            <div className="text-[14px] text-[#9C9E93] mt-1">{lv.note}</div>
            <div className="text-[13px] mt-3 text-[#D2D0C6]"><span className="text-[#9C9E93]">New procedures: </span>{lv.procs.length ? lv.procs.join(", ") : "none"}</div>
            <div className="text-[13px] mt-1 text-[#D2D0C6]"><span className="text-[#9C9E93]">New medications: </span>{lv.drugs.length ? lv.drugs.join(", ") : "none"}</div>
          </div>
        ))}
      </div>
    </MenuPage>
  );
}
