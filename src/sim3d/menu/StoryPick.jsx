// StoryPick.jsx: the Story Mode: Zero-To-Hero save screen on the start menu. Lazy-loaded from
// StartMenu3d so the front door does not download the campaign paths until Story Mode is opened.
import { useState } from "react";
import { deleteSave, exportSave } from "../../saves.js";
import { importSaveFile } from "./saveFiles.js";
import { PATHS } from "../../campaign/life.js";
import { DIFFICULTIES } from "../../campaign/content/difficulty.js";
import { storySlots } from "./frontDoor.js";
import MenuPage from "./MenuPage.jsx";

export default function StoryPick({ onBack, onPlay }) {
  const [slots, setSlots] = useState(() => storySlots());
  const [path, setPath] = useState(null);
  const [note, setNote] = useState("");
  const importFile = async (e) => {
    const input = e.target, file = input.files?.[0];
    if (!file) return;
    const text = await file.text().catch(() => "");
    input.value = ""; // the same file can be picked again
    const said = importSaveFile(text, (q) => confirm(q));
    if (said) { setNote(said); setSlots(storySlots()); }
  };
  const exportButton = (s) => (
    <button className="px-home-link text-[15px]" onClick={() => { if (!exportSave(s.id)) setNote("That save could not be read."); }}>Export</button>
  );
  if (path) {
    return (
      <MenuPage title="How hard is the world on you?" onBack={() => setPath(null)}>
        <p className="px-tag mb-4">This cannot be changed once the first day passes.</p>
        <div className="flex flex-col gap-3">
          {Object.values(DIFFICULTIES).map((d) => (
            <button key={d.id} className="px-home-card p-4 text-left hover:border-[#9C9E93]" onClick={() => onPlay({ path, difficulty: d.id })}>
              <div className="font-semibold text-[#E8E6DD]">{d.name}</div>
              <div className="text-[14px] text-[#A9AB9F] mt-1">{d.desc}</div>
            </button>
          ))}
        </div>
      </MenuPage>
    );
  }
  return (
    <MenuPage title="Story Mode: Zero-To-Hero" onBack={onBack}>
      {slots.lives.length ? (
        <>
          <h2 className="text-[13px] font-semibold text-[#9C9E93] mb-2">Continue</h2>
          <div className="flex flex-col gap-2 mb-8">
            {slots.lives.map((s) => (
              <div key={s.id} className="px-home-card p-3 flex items-center justify-between gap-3">
                <button className="text-left flex-1" onClick={() => onPlay({ saveId: s.id })}>
                  <div className="font-semibold text-[#E8E6DD]">{s.name}</div>
                  <div className="text-[13px] text-[#9C9E93]">Day {s.day}{PATHS[s.path] ? `, ${PATHS[s.path].short}` : ""}</div>
                </button>
                {exportButton(s)}
                <button className="px-home-link text-[15px]" onClick={() => {
                  if (!confirm(`Delete "${s.name}"? This cannot be undone.`)) return;
                  deleteSave(s.id); setSlots(storySlots());
                }}>Delete</button>
              </div>
            ))}
          </div>
        </>
      ) : null}
      {slots.chapters.length ? (
        <>
          <h2 className="text-[13px] font-semibold text-[#9C9E93] mb-2">Still in the opening chapters</h2>
          <div className="flex flex-col gap-2 mb-8">
            {slots.chapters.map((s) => (
              <div key={s.id} className="px-home-card p-3 flex items-center justify-between gap-3">
                <button className="text-left flex-1 font-semibold text-[#E8E6DD]" onClick={() => onPlay({ saveId: s.id })}>{s.name}</button>
                {exportButton(s)}
              </div>
            ))}
          </div>
        </>
      ) : null}
      <div className="mb-8">
        <label className="px-home-link cursor-pointer">
          Import a save file
          <input type="file" accept="application/json,.json" onChange={importFile} className="sr-only" />
        </label>
        <p className="text-[13px] text-[#9C9E93] mt-2">
          Saves live in this browser. Export one to keep a copy, or to move it to another computer.
        </p>
        {note ? <p role="status" className="text-[14px] text-[#D4EE3C] mt-2">{note}</p> : null}
      </div>
      <h2 className="text-[13px] font-semibold text-[#9C9E93] mb-2">New story</h2>
      <button className="px-home-card p-4 text-left w-full mb-8 hover:border-[#9C9E93]" onClick={() => onPlay({ opening: true })}>
        <div className="font-semibold text-[#E8E6DD]">From the beginning</div>
        <div className="text-[14px] text-[#A9AB9F] mt-1">The opening chapters, then your week in the city.</div>
      </button>
      <h2 className="text-[13px] font-semibold text-[#9C9E93] mb-2">Or skip the opening: where do you start?</h2>
      <div className="flex flex-col gap-3">
        {Object.entries(PATHS).map(([id, p]) => (
          <button key={id} className="px-home-card p-4 text-left hover:border-[#9C9E93]" onClick={() => setPath(id)}>
            <div className="font-semibold text-[#E8E6DD]">{p.name}</div>
            <ul className="mt-2 text-[14px] text-[#A9AB9F] list-disc pl-5">
              {p.pros.map((t) => <li key={t}>{t}</li>)}
              {p.cons.map((t) => <li key={t} className="text-[#9C9E93]">{t}</li>)}
            </ul>
          </button>
        ))}
      </div>
    </MenuPage>
  );
}
