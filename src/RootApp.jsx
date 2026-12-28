import { lazy, Suspense, useEffect, useState } from "react";
import App from "./App.jsx";
import EducationApp from "./education/EducationApp.jsx";
import { subscribeAuth, signOutUser } from "./education/auth.js";
import { firebaseConfigured } from "./education/firebase.js";
import AuthScreen from "./education/AuthScreen.jsx";
import RigRear from "./components/RigRear.jsx";

// The front door of the site. It loads Babylon, Havok and the world models only when a
// shift or a story starts, so opening the menu downloads none of them.
const StartMenu3d = lazy(() => import("./sim3d/StartMenu3d.jsx"));

// ?embed=call: the 2D game's call screens inside a frame over the 3D view (sim3d/overlay/).
const embedRequest = () => {
  const q = new URLSearchParams(location.search);
  return q.get("embed") === "call" && window.parent !== window ? { scen: q.get("scen"), level: q.get("level") || "paramedic" } : null;
};
const EMBED = embedRequest();

// The site is the 3D game. `?2d` on the web address opens the old 2D home page, for what
// 3D does not have yet (WISHLIST.md).
const classicRequest = () => {
  try { return new URLSearchParams(location.search).has("2d"); } catch { return false; }
};
const CLASSIC = classicRequest();

export default function RootApp() {
  return EMBED ? <App call3d={EMBED} /> : <Root />;
}

function Root() {
  // ?onscene (a test shortcut, sim3d/call/onScene.js) goes straight to a 3D call. Leaving 3D ends it.
  const [onScene, setOnScene] = useState(() => new URLSearchParams(location.search).has("onscene"));
  const home = CLASSIC && !onScene ? null : "3d";
  const [mode, setMode] = useState(home); // null (the 2D home page) | "game" | "education" | "3d"
  const [story3d, setStory3d] = useState(null); // a 2D story handed to 3D ("Continue in 3D")
  const [user, setUser] = useState(null);
  const [showAuth, setShowAuth] = useState(false);

  useEffect(() => {
    let unsub = () => {};
    subscribeAuth((u) => setUser(u)).then((fn) => (unsub = fn));
    return () => unsub();
  }, []);

  const leave3d = (next) => { setStory3d(null); setOnScene(false); setMode(next); };
  if (mode === "game") {
    return <App onHome={() => setMode(null)}
      onOpen3d={(story) => { setStory3d(story); setMode("3d"); }} />;
  }
  if (mode === "education") return <EducationApp onExit={() => setMode(CLASSIC ? null : "3d")} />;
  if (mode === "3d") {
    if (showAuth) return <SignIn onDone={() => setShowAuth(false)} />;
    return (
      <Suspense fallback={<div className="px-home min-h-screen p-8"><p className="px-tag">Loading...</p></div>}>
        <StartMenu3d startStory={story3d} startShift={onScene}
          account={<AccountBar user={user} onShowAuth={() => setShowAuth(true)} />}
          onStudy={() => leave3d("education")}
          onExit={CLASSIC ? () => leave3d(null) : null}
          onClassic={CLASSIC ? () => leave3d("game") : null} />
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

function SignIn({ onDone }) {
  return (
    <div className="px-home min-h-screen w-full px-6 sm:px-12 pt-6">
      <div className="px-home-card mt-12 max-w-2xl p-6">
        <button onClick={onDone} className="px-home-link mb-3">
          Back
        </button>
        <AuthScreen onDone={onDone} allowGuest={false} />
      </div>
    </div>
  );
}

function HomePage({ onPick, user, showAuth, onShowAuth, onCloseAuth }) {
  return (
    <div className="px-home min-h-screen w-full">
      <div className="px-6 sm:px-12 pt-6">
        <AccountBar user={user} onShowAuth={onShowAuth} />
      </div>

      {showAuth ? (
        <SignIn onDone={onCloseAuth} />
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
                <button onClick={() => onPick("3d")} className="px-cta">
                  3D game
                </button>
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
