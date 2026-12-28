// StartMenu3d: the front door of the 3D game.
// It does for 3D what the 2D title, disclaimer, saves and Story Mode screens do in App.jsx:
// the liability notice, a Medical Education shift, Zero-To-Hero from a save slot, settings,
// how it works, scope of practice and credits. It is light on purpose: the heavy 3D modules
// (Babylon, Havok, the world) are behind the lazy imports below, so opening the menu
// downloads none of them.
import { lazy, Suspense, useEffect, useMemo, useRef, useState } from "react";
import CreditsScreen from "../components/CreditsScreen.jsx";
import PartnerPick from "./menu/PartnerPick.jsx";
import RigRear from "../components/RigRear.jsx";
import { deleteSave, exportSave } from "../saves.js";
import { importSaveFile } from "./menu/saveFiles.js";
import { PATHS } from "../campaign/life.js";
import { DISCLAIMER_KEY, seenDisclaimer, storySlots } from "./menu/frontDoor.js";
import { DIFFICULTIES } from "../campaign/content/difficulty.js";
import { LEVELS } from "../scope.js";
import { PROCS } from "../data/procedures.js";
import { DRUGS } from "../data/drugs.js";
import { getScope, effectiveLvl } from "../scopes/index.js";
import { createSettings, settingsRows, applyPageSettings } from "./ui/settings.js";
import { readSetup, writeSetup } from "./shift/shiftSetup.js";
import { ensureLook } from "./ui/look.js";
import { startPadMenus } from "./ui/gamepad.js";
import { achievementRows } from "./shift/achievements3d.js";

const Sim3dMode = lazy(() => import("./Sim3dMode.jsx"));
const StoryMode3d = lazy(() => import("./StoryMode3d.jsx"));
const MedEd3d = lazy(() => import("./MedEd3d.jsx"));
const DispatchCenter = lazy(() => import("../dispatch/ui/DispatchCenter.jsx"));
const CoopMode = lazy(() => import("./coop/CoopMode.jsx"));

/** What each certification level adds, under the Northwood scope (the 2D "Scope of practice" page). */
function scopeTable(scope = getScope("northwood")) {
  const at = (n) => ({
    procs: Object.entries(PROCS).filter(([id, p]) => effectiveLvl(id, p.lvl, scope) === n).map(([, p]) => p.name),
    drugs: Object.entries(DRUGS).filter(([id, d]) => effectiveLvl(id, d.lvl, scope) === n).map(([, d]) => d.name),
  });
  return Object.values(LEVELS).sort((a, b) => a.n - b.n).map((lv) => ({ ...lv, ...at(lv.n) }));
}

const HOW = [
  ["The clock never stops", "You have one pair of hands. While they are busy, the illness keeps going. The patient's clock starts when you reach them, not at the tones."],
  ["Nothing is on screen that you did not go and get", "Vitals start blank and go stale. A pressure from four minutes ago is not a pressure. Look, listen, touch and measure."],
  ["Everything is in the world", "Your kit is in the bag, the monitor is on its strap, the cot is in the back of the rig. Hold Q on a thing (on a touch screen, tap Use) to see what your hands can do with it, and Tab for yourself."],
  ["Talk to people", "Type or speak to the patient, the family and your partner. People answer what you ask, not what you meant to ask."],
  ["You are graded on reasoning, not on guessing", "Commit with no evidence and survive anyway, and the debrief will say you got lucky. Which is worse than being wrong."],
];

function Page({ children, onBack, title }) {
  return (
    <div className="px-home min-h-screen w-full px-6 sm:px-12 py-8">
      <div className="max-w-3xl">
        {onBack ? <button onClick={onBack} className="px-home-link mb-6">Back</button> : null}
        {title ? <h1 className="px-study-head mb-4">{title}</h1> : null}
        {children}
      </div>
    </div>
  );
}

function Disclaimer({ onDone }) {
  return (
    <Page title="Proximate">
      <p className="mb-6 text-[17px] leading-relaxed text-[#D2D0C6]">
        A fictional EMS game set in the city of Northwood. Run calls in 3D, or study with NREMT-style
        practice questions. Free, in your web browser.
      </p>
      <h2 className="px-study-head mb-3">Before you start</h2>
      <div className="px-home-card p-5 text-[16px] leading-relaxed text-[#D2D0C6]">
        This is a training simulation, not medical direction. It does not replace certified EMS education,
        your local protocols, or your medical director's authority. Nothing here is a substitute for
        hands-on skills verification, licensure, or supervised clinical time.
        <br /><br />
        By continuing, you understand this is a game built to teach the shape of prehospital reasoning, and that
        this is not a protocol reference and not medical advice.
      </div>
      <button className="px-cta px-cta-go mt-6" autoFocus onClick={() => {
        try { localStorage.setItem(DISCLAIMER_KEY, "1"); } catch { /* storage unavailable */ }
        onDone();
      }}>I understand, continue</button>
    </Page>
  );
}

function Settings({ onBack }) {
  const host = useRef(null), reset = useRef(null);
  useEffect(() => {
    ensureLook();
    const store = createSettings();
    const draw = () => host.current?.replaceChildren(...settingsRows(store));
    draw();
    reset.current = () => { store.reset(); draw(); };
    return store.subscribe(applyPageSettings);
  }, []);
  return (
    <Page title="Settings" onBack={onBack}>
      <div ref={host} className="px-home-card p-5 flex flex-col gap-3" />
      <button className="px-home-link mt-4" onClick={() => reset.current?.()}>Reset to defaults</button>
      <p className="px-tag mt-4">Render distance and the voice and AI talk options are in the pause menu during play.</p>
    </Page>
  );
}

function How({ onBack }) {
  return (
    <Page title="How it works" onBack={onBack}>
      <div className="flex flex-col gap-3">
        {HOW.map(([h, b]) => (
          <div key={h} className="px-home-card p-4">
            <div className="font-semibold text-[#E8E6DD]">{h}</div>
            <div className="mt-1 text-[15px] leading-relaxed text-[#A9AB9F]">{b}</div>
          </div>
        ))}
      </div>
    </Page>
  );
}

function Achievements({ onBack }) {
  const rows = useMemo(() => achievementRows(), []);
  return (
    <Page title="Achievements" onBack={onBack}>
      <p className="text-[15px] leading-relaxed text-[#A9AB9F] mb-4">
        {rows.filter((a) => a.on).length} of {rows.length} earned on this browser. The rest stay hidden until you earn them.
      </p>
      <div className="flex flex-col gap-2">
        {rows.map((a) => (
          <div key={a.id} className="px-home-card p-3">
            <div className={a.on ? "font-semibold text-[#D4EE3C]" : "font-semibold text-[#5E6259]"}>{a.on ? a.name : "???"}</div>
            {a.on ? <div className="text-[14px] text-[#A9AB9F] mt-1">{a.desc}</div> : null}
          </div>
        ))}
      </div>
    </Page>
  );
}

function ScopePage({ onBack }) {
  const rows = useMemo(() => scopeTable(), []);
  return (
    <Page title="Scope of practice" onBack={onBack}>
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
    </Page>
  );
}

function StoryPick({ onBack, onPlay }) {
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
      <Page title="How hard is the world on you?" onBack={() => setPath(null)}>
        <p className="px-tag mb-4">This cannot be changed once the first day passes.</p>
        <div className="flex flex-col gap-3">
          {Object.values(DIFFICULTIES).map((d) => (
            <button key={d.id} className="px-home-card p-4 text-left hover:border-[#9C9E93]" onClick={() => onPlay({ path, difficulty: d.id })}>
              <div className="font-semibold text-[#E8E6DD]">{d.name}</div>
              <div className="text-[14px] text-[#A9AB9F] mt-1">{d.desc}</div>
            </button>
          ))}
        </div>
      </Page>
    );
  }
  return (
    <Page title="Story Mode: Zero-To-Hero" onBack={onBack}>
      {slots.lives.length ? (
        <>
          <h2 className="text-[13px] font-semibold text-[#9C9E93] mb-2">Continue</h2>
          <div className="flex flex-col gap-2 mb-8">
            {slots.lives.map((s) => (
              <div key={s.id} className="px-home-card p-3 flex items-center justify-between gap-3">
                <button className="text-left flex-1" onClick={() => onPlay({ saveId: s.id })}>
                  <div className="font-semibold text-[#E8E6DD]">{s.name}</div>
                  <div className="text-[13px] text-[#9C9E93]">Day {s.day}{PATHS[s.path] ? `, ${PATHS[s.path].short}` : ""}{s.mode === "2d" ? ", last played in 2D" : ""}</div>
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
    </Page>
  );
}

const Loading = () => <div className="px-home min-h-screen p-8"><p className="px-tag">Loading 3D...</p></div>;

export default function StartMenu3d({ account = null, onStudy, startStory = null, startShift = false }) {
  // startStory: a story the 2D game handed over ("Continue in 3D"), opened straight away.
  // ?ecc on the web address goes straight to the dispatch center.
  const first = () => (startStory ? "story" : startShift ? "shift" : new URLSearchParams(location.search).has("ecc") ? "dispatch" : "title");
  const [screen, setScreen] = useState(() => (!seenDisclaimer() ? "disclaimer" : first()));
  const [story, setStory] = useState(startStory);
  const title = () => setScreen("title");
  const [scen, setScen] = useState(null);   // the one case picked in Medical Education Mode
  // The certification is the one signed on with at the station's lockers (shift/shiftSetup.js).
  const [level, setLevel] = useState(() => readSetup().level);
  const meded = () => { setLevel(readSetup().level); setScreen("meded"); };
  const pickLevel = (k) => setLevel(writeSetup({ level: k }).level);
  useEffect(() => startPadMenus(), []); // a controller on these screens (ui/gamepad.js)

  if (screen === "disclaimer") return <Disclaimer onDone={() => setScreen(first())} />;
  if (screen === "dispatch") return <Suspense fallback={<Loading />}><DispatchCenter onExit={title} /></Suspense>;
  if (screen === "credits") return <CreditsScreen onDone={title} />;
  if (screen === "settings") return <Settings onBack={title} />;
  if (screen === "how") return <How onBack={title} />;
  if (screen === "scope") return <ScopePage onBack={title} />;
  if (screen === "achievements") return <Achievements onBack={title} />;
  if (screen === "storyPick") return <StoryPick onBack={title} onPlay={(s) => { setStory(s); setScreen("story"); }} />;
  if (screen === "meded") return <Suspense fallback={<Loading />}><MedEd3d level={level} onLevel={pickLevel} onBack={title} onShift={() => { setScen(null); setScreen("shift"); }} onCase={(k) => { setScen(k); setScreen("shift"); }} /></Suspense>;
  if (screen === "shift") return <Suspense fallback={<Loading />}><Sim3dMode scen={scen} level={level} onExit={meded} /></Suspense>;
  if (screen === "coop") return <Suspense fallback={<Loading />}><CoopMode onBack={title} /></Suspense>;
  if (screen === "story" && story) return <Suspense fallback={<Loading />}><StoryMode3d {...story} onExit={() => { setStory(null); setScreen("storyPick"); }} /></Suspense>;

  return (
    <div className="px-home min-h-screen w-full">
      <div className="px-6 sm:px-12 pt-6">{account}</div>
      <main className="px-hero px-6 sm:px-12">
        <section className="px-hero-text">
          <h1 className="px-wordmark">Proximate</h1>
          <p className="mt-6 max-w-[33rem] text-[19px] leading-[1.55] text-[#D2D0C6]">
            An EMS call simulator. Your patient runs on a physiology model, so
            their vitals change because of what you do. Ventilate too slowly and
            their CO2 climbs. Skip the fluids and their pressure falls.
          </p>
          <p className="px-tag mt-4">Early build. Expect rough edges.</p>
          <div className="mt-9 flex flex-wrap items-stretch gap-3">
            <button className="px-cta px-cta-go" onClick={meded}>Medical Education Mode</button>
            <button className="px-cta" onClick={() => setScreen("storyPick")}>Story Mode: Zero-To-Hero</button>
            <button className="px-cta" onClick={() => setScreen("dispatch")}>Dispatch Center</button>
            <button className="px-cta" onClick={() => setScreen("coop")}>Co-op: two players</button>
          </div>
          <p className="mt-3 text-[14px] text-[#9C9E93] max-w-xl">
            Medical Education Mode: pick any written case, or go on shift for calls one after another with a score at the end.
          </p>
          <PartnerPick />
          <div className="mt-10 flex flex-wrap gap-6">
            <button className="px-home-link" onClick={() => setScreen("how")}>How it works</button>
            <button className="px-home-link" onClick={() => setScreen("scope")}>Scope of practice</button>
            <button className="px-home-link" onClick={() => setScreen("achievements")}>Achievements</button>
            <button className="px-home-link" onClick={() => setScreen("settings")}>Settings</button>
            <button className="px-home-link" onClick={() => setScreen("credits")}>Credits</button>
          </div>
        </section>
        <RigRear />
      </main>
      <section className="px-study px-6 sm:px-12 pb-16">
        <div className="max-w-2xl pt-7">
          <h2 className="px-study-head">Studying for the NREMT?</h2>
          <p className="mt-2 text-[16px] leading-relaxed text-[#A9AB9F]">
            Practice questions that come back when you are about to forget them,
            plus a practice exam that adjusts to how you answer. Free. Sign in to
            keep your progress.
          </p>
          <button onClick={onStudy} className="px-home-link mt-4">
            Open the question bank
          </button>
        </div>
      </section>
    </div>
  );
}
