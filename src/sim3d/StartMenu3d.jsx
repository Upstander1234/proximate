// StartMenu3d: the front door of the 3D game.
// It does for 3D what the 2D title, disclaimer, saves and Story Mode screens do in App.jsx:
// the liability notice, a Medical Education shift, Zero-To-Hero from a save slot, settings,
// how it works, scope of practice and credits. It is light on purpose: the heavy 3D modules
// (Babylon, Havok, the world) are behind the lazy imports below, so opening the menu
// downloads none of them. The Story Mode saves page and the scope page are lazy too, so the
// front door does not download the campaign paths or the drug and procedure lists to draw.
import { lazy, Suspense, useEffect, useMemo, useRef, useState } from "react";
import CreditsScreen from "../components/CreditsScreen.jsx";
import PartnerPick from "./menu/PartnerPick.jsx";
import RigRear from "../components/RigRear.jsx";
import MenuPage from "./menu/MenuPage.jsx";
import { DISCLAIMER_KEY, seenDisclaimer } from "./menu/frontDoor.js";
import { createSettings, settingsRows, applyPageSettings } from "./ui/settings.js";
import LoadingScreen from "./ui/LoadingScreen.jsx";
import { LOAD_LABELS } from "./ui/loadProgress.js";
import { readSetup, writeSetup } from "./shift/shiftSetup.js";
import { ensureLook } from "./ui/look.js";
import { startPadMenus } from "./ui/gamepad.js";
import { achievementRows } from "./shift/achievements3d.js";
import { FIRST_CALL_LABEL, FIRST_CALL_BADGE, WIP_LABEL } from "./menu/firstCall.js";

const Sim3dMode = lazy(() => import("./Sim3dMode.jsx"));
const StoryMode3d = lazy(() => import("./StoryMode3d.jsx"));
const MedEd3d = lazy(() => import("./MedEd3d.jsx"));
const DispatchCenter = lazy(() => import("../dispatch/ui/DispatchCenter.jsx"));
const CoopMode = lazy(() => import("./coop/CoopMode.jsx"));
const StoryPick = lazy(() => import("./menu/StoryPick.jsx"));
const ScopePage = lazy(() => import("./menu/ScopePage.jsx"));
const ScopeEditor3d = lazy(() => import("./menu/ScopeEditor3d.jsx"));
const CareerScreen = lazy(() => import("./menu/CareerScreen.jsx"));
const SkillsRoom3d = lazy(() => import("./SkillsRoom3d.jsx"));
const PhysicalAbility3d = lazy(() => import("./fitness/PhysicalAbility3d.jsx"));

const HOW = [
  ["The clock never stops", "You have one pair of hands. While they are busy, the illness keeps going. The patient's clock starts when you reach them, not at the tones."],
  ["Nothing is on screen that you did not go and get", "Vitals start blank and go stale. A pressure from four minutes ago is not a pressure. Look, listen, touch and measure."],
  ["Everything is in the world", "Your kit is in the bag, the monitor is on its strap, the cot is in the back of the rig. Hold Q on a thing (on a touch screen, tap Use) to see what your hands can do with it, and Tab for yourself."],
  ["Talk to people", "Type or speak to the patient, the family and your partner. People answer what you ask, not what you meant to ask."],
  ["You are graded on reasoning, not on guessing", "Commit with no evidence and survive anyway, and the debrief will say you got lucky. Which is worse than being wrong."],
];

function Disclaimer({ onDone }) {
  return (
    <MenuPage title="Proximate">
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
    </MenuPage>
  );
}

function Settings({ onBack, onScope }) {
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
    <MenuPage title="Settings" onBack={onBack}>
      <div ref={host} className="px-home-card p-5 flex flex-col gap-3" />
      <button className="px-home-link mt-4 mr-5" onClick={onScope}>Scope editor</button>
      <button className="px-home-link mt-4" onClick={() => reset.current?.()}>Reset to defaults</button>
      <p className="px-tag mt-4">Scope editor: choose the scope of practice a 3D call uses, and which drugs or procedures it will never show.</p>
      <p className="px-tag mt-4">Render distance and the voice and AI talk options are in the pause menu during play.</p>
    </MenuPage>
  );
}

function How({ onBack }) {
  return (
    <MenuPage title="How it works" onBack={onBack}>
      <div className="flex flex-col gap-3">
        {HOW.map(([h, b]) => (
          <div key={h} className="px-home-card p-4">
            <div className="font-semibold text-[#E8E6DD]">{h}</div>
            <div className="mt-1 text-[15px] leading-relaxed text-[#A9AB9F]">{b}</div>
          </div>
        ))}
      </div>
    </MenuPage>
  );
}

function Achievements({ onBack }) {
  const rows = useMemo(() => achievementRows(), []);
  return (
    <MenuPage title="Achievements" onBack={onBack}>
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
    </MenuPage>
  );
}

export default function StartMenu3d({ account = null, onStudy, startShift = false }) {
  // ?ecc on the web address goes straight to the dispatch center.
  const first = () => (startShift ? "shift" : new URLSearchParams(location.search).has("ecc") ? "dispatch" : "title");
  const [screen, setScreen] = useState(() => (!seenDisclaimer() ? "disclaimer" : first()));
  const [story, setStory] = useState(null);
  const title = () => setScreen("title");
  const [scen, setScen] = useState(null);   // the one case picked in Medical Education Mode
  // The certification is the one signed on with at the station's lockers (shift/shiftSetup.js).
  const [level, setLevel] = useState(() => readSetup().level);
  const meded = () => { setLevel(readSetup().level); setScreen("meded"); };
  const firstCall = () => { setLevel(readSetup().level); setScen(null); setScreen("shift"); };
  const pickLevel = (k) => setLevel(writeSetup({ level: k }).level);
  useEffect(() => startPadMenus(), []); // a controller on these screens (ui/gamepad.js)

  if (screen === "disclaimer") return <Disclaimer onDone={() => setScreen(first())} />;
  if (screen === "dispatch") return <Suspense fallback={<LoadingScreen label={LOAD_LABELS.dispatch} />}><DispatchCenter onExit={title} /></Suspense>;
  if (screen === "credits") return <CreditsScreen onDone={title} />;
  if (screen === "settings") return <Settings onBack={title} onScope={() => setScreen("scopeEditor")} />;
  if (screen === "scopeEditor") return <Suspense fallback={<LoadingScreen label={LOAD_LABELS.scopeEditor} />}><ScopeEditor3d onBack={() => setScreen("settings")} /></Suspense>;
  if (screen === "how") return <How onBack={title} />;
  if (screen === "scope") return <Suspense fallback={<LoadingScreen label={LOAD_LABELS.scope} />}><ScopePage onBack={title} /></Suspense>;
  if (screen === "achievements") return <Achievements onBack={title} />;
  if (screen === "career") return <Suspense fallback={<LoadingScreen label={LOAD_LABELS.career} />}><CareerScreen onBack={title} /></Suspense>;
  if (screen === "storyPick") return <Suspense fallback={<LoadingScreen label={LOAD_LABELS.storyPick} />}><StoryPick onBack={title} onPlay={(s) => { setStory(s); setScreen("story"); }} /></Suspense>;
  if (screen === "meded") return <Suspense fallback={<LoadingScreen label={LOAD_LABELS.meded} />}><MedEd3d level={level} onLevel={pickLevel} onBack={title} onShift={() => { setScen(null); setScreen("shift"); }} onCase={(k) => { setScen(k); setScreen("shift"); }} /></Suspense>;
  if (screen === "shift") return <Suspense fallback={<LoadingScreen label={LOAD_LABELS.shift} />}><Sim3dMode scen={scen} level={level} onExit={meded} /></Suspense>;
  if (screen === "daily") return <Suspense fallback={<LoadingScreen label={LOAD_LABELS.shift} />}><Sim3dMode daily onExit={title} /></Suspense>;
  if (screen === "skills") return <Suspense fallback={<LoadingScreen label={LOAD_LABELS.scene} />}><SkillsRoom3d onExit={title} /></Suspense>;
  if (screen === "fitness") return <Suspense fallback={<LoadingScreen label={LOAD_LABELS.scene} />}><PhysicalAbility3d onExit={title} /></Suspense>;
  if (screen === "coop") return <Suspense fallback={<LoadingScreen label={LOAD_LABELS.coop} />}><CoopMode onBack={title} /></Suspense>;
  if (screen === "story" && story) return <Suspense fallback={<LoadingScreen label={LOAD_LABELS.story} />}><StoryMode3d {...story} onExit={() => { setStory(null); setScreen("storyPick"); }} /></Suspense>;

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
            <button className="px-cta px-cta-go" onClick={firstCall}>{FIRST_CALL_LABEL}<span className="px-cta-badge">{FIRST_CALL_BADGE}</span></button>
            <button className="px-cta" onClick={meded}>Medical Education Mode<span className="px-cta-badge">{WIP_LABEL}</span></button>
            <button className="px-cta" onClick={() => setScreen("storyPick")}>Story Mode: Zero-To-Hero<span className="px-cta-badge">{WIP_LABEL}</span></button>
            <button className="px-cta" onClick={() => setScreen("dispatch")}>Dispatch Center<span className="px-cta-badge">{WIP_LABEL}</span></button>
            <button className="px-cta" onClick={() => setScreen("coop")}>Co-op: two players<span className="px-cta-badge">{WIP_LABEL}</span></button>
            <button className="px-cta" onClick={() => setScreen("daily")}>Daily call</button>
            <button className="px-cta" onClick={() => setScreen("skills")}>Skills room</button>
            <button className="px-cta" onClick={() => setScreen("fitness")}>Physical ability test</button>
          </div>
          <p className="mt-3 text-[14px] text-[#9C9E93] max-w-xl">
            Medical Education Mode: pick any written case, or go on shift for calls one after another with a score at the end.
          </p>
          <p className="mt-2 text-[14px] text-[#9C9E93] max-w-xl">
            Daily call: one call a day, the same for everyone, with a grade and key times to send a friend. Skills room: practise one hands-on procedure in a quiet room.
          </p>
          <PartnerPick />
          <div className="mt-10 flex flex-wrap gap-6">
            <button className="px-home-link" onClick={() => setScreen("how")}>How it works</button>
            <button className="px-home-link" onClick={() => setScreen("scope")}>Scope of practice</button>
            <button className="px-home-link" onClick={() => setScreen("achievements")}>Achievements</button>
            <button className="px-home-link" onClick={() => setScreen("career")}>Career and roster</button>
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
