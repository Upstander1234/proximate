import { lazy, Suspense, useEffect, useState } from "react";
import App from "./App.jsx";
import EducationApp from "./education/EducationApp.jsx";
import { subscribeAuth, signOutUser } from "./education/auth.js";
import { firebaseConfigured } from "./education/firebase.js";
import AuthScreen from "./education/AuthScreen.jsx";

// The 3D game's start menu. It is loaded only when the player opens it, and it loads
// Babylon, Havok and the world models only when a shift or a story starts, so the 2D
// game downloads none of it.
const StartMenu3d = lazy(() => import("./sim3d/StartMenu3d.jsx"));

// ?embed=call: the 2D game's call screens inside a frame over the 3D view (sim3d/overlay/).
const embedRequest = () => {
  const q = new URLSearchParams(location.search);
  return q.get("embed") === "call" && window.parent !== window ? { scen: q.get("scen"), level: q.get("level") || "paramedic" } : null;
};
const EMBED = embedRequest();

export default function RootApp() {
  return EMBED ? <App call3d={EMBED} /> : <Root />;
}

function Root() {
  // ?3d&onscene (a test shortcut, sim3d/call/onScene.js) goes straight to a 3D call. Leaving 3D ends it.
  const [onScene, setOnScene] = useState(() => show3d() && new URLSearchParams(location.search).has("onscene"));
  const [mode, setMode] = useState(onScene ? "3d" : null); // null | "game" | "education" | "3d"
  const [story3d, setStory3d] = useState(null); // a 2D story handed to 3D ("Continue in 3D")
  const [user, setUser] = useState(null);
  const [showAuth, setShowAuth] = useState(false);

  useEffect(() => {
    let unsub = () => {};
    subscribeAuth((u) => setUser(u)).then((fn) => (unsub = fn));
    return () => unsub();
  }, []);

  if (mode === "game") {
    return <App onHome={() => setMode(null)}
      onOpen3d={show3d() ? (story) => { setStory3d(story); setMode("3d"); } : undefined} />;
  }
  if (mode === "education") return <EducationApp onExit={() => setMode(null)} />;
  if (mode === "3d") {
    return (
      <Suspense fallback={<div className="px-home min-h-screen p-8"><p className="px-tag">Loading 3D...</p></div>}>
        <StartMenu3d onExit={() => { setStory3d(null); setOnScene(false); setMode(null); }} onClassic={() => { setStory3d(null); setOnScene(false); setMode("game"); }}
          startStory={story3d} startShift={onScene} />
      </Suspense>
    );
  }
  return (
    <HomePage
      onPick={setMode}
      user={user}
      showAuth={showAuth}
      onShowAuth={() => setShowAuth(true)}
      onCloseAuth={() => setShowAuth(false)}
    />
  );
}

// The 3D game is unfinished: it shows up in development, or with ?3d on the URL.
// The home page switches to it at the end of the move to 3D (WISHLIST.md).
const show3d = () => {
  try { return import.meta.env.DEV || new URLSearchParams(location.search).has("3d"); } catch { return false; }
};

function HomePage({ onPick, user, showAuth, onShowAuth, onCloseAuth }) {
  return (
    <div className="px-home min-h-screen w-full">
      <div className="px-6 sm:px-12 pt-6">
        <AccountBar user={user} onShowAuth={onShowAuth} />
      </div>

      {showAuth ? (
        <div className="px-6 sm:px-12">
          <div className="px-home-card mt-12 max-w-2xl p-6">
            <button onClick={onCloseAuth} className="px-home-link mb-3">
              Back
            </button>
            <AuthScreen onDone={onCloseAuth} allowGuest={false} />
          </div>
        </div>
      ) : (
        <>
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
                <button onClick={() => onPick("game")} className="px-cta px-cta-go">
                  Run a call
                </button>
                {show3d() ? (
                  <button onClick={() => onPick("3d")} className="px-cta">
                    3D game (early preview)
                  </button>
                ) : null}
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
              <button onClick={() => onPick("education")} className="px-home-link mt-4">
                Open the question bank
              </button>
            </div>
          </section>
        </>
      )}
    </div>
  );
}

// The back of a rig parked at night: rear doors with their windows lit from
// inside, warning lamps, and the red and yellow-green chevrons US ambulances
// carry on the rear (NFPA 1917). Drawn here rather than shipped as an image so
// it stays sharp at every size and costs nothing to load.
function RigRear() {
  return (
    <div className="px-rig" aria-hidden="true">
      <svg viewBox="0 0 420 540" preserveAspectRatio="xMidYMax meet">
        <defs>
          <linearGradient id="rr-cab" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor="#FFE3A6" />
            <stop offset="1" stopColor="#D99A4A" />
          </linearGradient>
          <radialGradient id="rr-glow" cx=".5" cy=".35" r=".6">
            <stop offset="0" stopColor="#F2B35A" stopOpacity=".28" />
            <stop offset="1" stopColor="#F2B35A" stopOpacity="0" />
          </radialGradient>
          <radialGradient id="rr-lamp" cx=".5" cy=".5" r=".5">
            <stop offset="0" stopColor="#FF4A3D" stopOpacity=".9" />
            <stop offset="1" stopColor="#FF4A3D" stopOpacity="0" />
          </radialGradient>
          <pattern id="rr-chevL" width="44" height="44" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
            <rect width="22" height="44" fill="#D2232A" />
            <rect x="22" width="22" height="44" fill="#D4EE3C" />
          </pattern>
          <pattern id="rr-chevR" width="44" height="44" patternUnits="userSpaceOnUse" patternTransform="rotate(-45)">
            <rect width="22" height="44" fill="#D2232A" />
            <rect x="22" width="22" height="44" fill="#D4EE3C" />
          </pattern>
        </defs>
        <ellipse cx="210" cy="300" rx="260" ry="260" fill="url(#rr-glow)" />
        <ellipse cx="210" cy="528" rx="200" ry="12" fill="#000" opacity=".55" />
        <rect x="30" y="34" width="360" height="462" rx="10" fill="#E6E3DA" />
        <rect x="30" y="34" width="360" height="26" rx="10" fill="#CFCBC0" />
        <circle cx="58" cy="47" r="30" fill="url(#rr-lamp)" />
        <circle cx="362" cy="47" r="30" fill="url(#rr-lamp)" />
        <rect x="44" y="40" width="30" height="14" rx="3" fill="#E8352B" />
        <rect x="346" y="40" width="30" height="14" rx="3" fill="#E8352B" />
        <rect x="186" y="42" width="48" height="10" rx="3" fill="#F2F0EA" />
        <rect x="52" y="78" width="148" height="390" rx="5" fill="#ECEAE3" stroke="#BDB9AE" strokeWidth="2" />
        <rect x="220" y="78" width="148" height="390" rx="5" fill="#ECEAE3" stroke="#BDB9AE" strokeWidth="2" />
        <rect x="70" y="96" width="112" height="124" rx="4" fill="url(#rr-cab)" />
        <rect x="238" y="96" width="112" height="124" rx="4" fill="url(#rr-cab)" />
        <path d="M70 200 L120 150 L182 182 L182 220 L70 220Z" fill="#B97A3A" opacity=".45" />
        <path d="M238 220 L238 170 L300 138 L350 160 L350 220Z" fill="#B97A3A" opacity=".35" />
        <rect x="52" y="292" width="148" height="176" fill="url(#rr-chevL)" />
        <rect x="220" y="292" width="148" height="176" fill="url(#rr-chevR)" />
        <rect x="52" y="292" width="148" height="176" rx="5" fill="none" stroke="#BDB9AE" strokeWidth="2" />
        <rect x="220" y="292" width="148" height="176" rx="5" fill="none" stroke="#BDB9AE" strokeWidth="2" />
        <rect x="180" y="242" width="10" height="34" rx="3" fill="#8D897F" />
        <rect x="230" y="242" width="10" height="34" rx="3" fill="#8D897F" />
        <rect x="18" y="478" width="384" height="34" rx="4" fill="#2A2D2A" />
        <g stroke="#3D413C" strokeWidth="3">
          <line x1="40" y1="487" x2="380" y2="487" />
          <line x1="40" y1="495" x2="380" y2="495" />
          <line x1="40" y1="503" x2="380" y2="503" />
        </g>
        <rect x="40" y="440" width="22" height="14" rx="2" fill="#B3261E" />
        <rect x="358" y="440" width="22" height="14" rx="2" fill="#B3261E" />
      </svg>
    </div>
  );
}

function AccountBar({ user, onShowAuth }) {
  return (
    <div className="flex items-center justify-end gap-5 text-sm">
      {user && !user.isGuest ? (
        <>
          <span className="text-[#9C9E93]">
            Signed in as <span className="text-[#E8E6DD] font-medium">{user.name}</span>
          </span>
          <button
            onClick={() => signOutUser()}
            className="px-home-link"
          >
            Sign out
          </button>
        </>
      ) : (
        <>
          {user?.isGuest && <span className="text-[#9C9E93]">Playing as guest</span>}
          <button
            onClick={onShowAuth}
            disabled={!firebaseConfigured}
            className="px-home-link disabled:opacity-40 disabled:cursor-not-allowed"
            title={firebaseConfigured ? undefined : "Sign-in isn't configured yet"}
          >
            Sign in
          </button>
        </>
      )}
    </div>
  );
}
