import { lazy, Suspense, useEffect, useState } from "react";
import App from "./App.jsx";
import EducationApp from "./education/EducationApp.jsx";
import { subscribeAuth, signOutUser } from "./education/auth.js";
import { firebaseConfigured } from "./education/firebase.js";
import AuthScreen from "./education/AuthScreen.jsx";

// The 3D call brings in Babylon, Havok and the world models. It is loaded only
// when the player opens it, so the 2D game downloads none of it.
const Sim3dMode = lazy(() => import("./sim3d/Sim3dMode.jsx"));

export default function RootApp() {
  const [mode, setMode] = useState(null); // null | "game" | "education" | "3d"
  const [user, setUser] = useState(null);
  const [showAuth, setShowAuth] = useState(false);

  useEffect(() => {
    let unsub = () => {};
    subscribeAuth((u) => setUser(u)).then((fn) => (unsub = fn));
    return () => unsub();
  }, []);

  if (mode === "game") return <App onHome={() => setMode(null)} />;
  if (mode === "education") return <EducationApp onExit={() => setMode(null)} />;
  if (mode === "3d") {
    return (
      <Suspense fallback={<div className="min-h-screen bg-slate-950 text-slate-300 p-8">Loading 3D...</div>}>
        <Sim3dMode onExit={() => setMode(null)} />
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

// The 3D call is unfinished: it shows up in development, or with ?3d on the URL.
const show3d = () => {
  try { return import.meta.env.DEV || new URLSearchParams(location.search).has("3d"); } catch { return false; }
};

function HomePage({ onPick, user, showAuth, onShowAuth, onCloseAuth }) {
  return (
    <div className="min-h-screen w-full bg-slate-950 text-slate-100 px-6 py-8 sm:px-12">
      <div className="max-w-2xl">
        <AccountBar user={user} onShowAuth={onShowAuth} />

        {showAuth ? (
          <div className="mt-12 rounded-md border border-slate-800 bg-slate-900 p-6">
            <button
              onClick={onCloseAuth}
              className="text-sm text-slate-400 hover:text-white underline underline-offset-4 mb-2"
            >
              ← Back
            </button>
            <AuthScreen onDone={onCloseAuth} allowGuest={false} />
          </div>
        ) : (
          <>
            <h1 className="mt-24 text-4xl font-semibold">Proximate</h1>
            <p className="mt-4 text-lg text-slate-300 leading-relaxed">
              An EMS call simulator. Your patient runs on a physiology model, so
              their vitals change because of what you do. Ventilate too slowly and
              their CO2 climbs. Skip the fluids and their pressure falls.
            </p>
            <p className="mt-2 text-sm text-slate-500">Early build. Expect rough edges.</p>

            <button
              onClick={() => onPick("game")}
              className="mt-8 px-6 py-3 rounded-md bg-sky-600 hover:bg-sky-500 font-medium"
            >
              Run a call
            </button>
            {show3d() ? (
              <button
                onClick={() => onPick("3d")}
                className="mt-3 ml-3 px-6 py-3 rounded-md bg-slate-700 hover:bg-slate-600 font-medium"
              >
                3D call (early preview)
              </button>
            ) : null}

            <div className="mt-16 border-t border-slate-800 pt-6">
              <h2 className="text-base font-medium">Studying for the NREMT?</h2>
              <p className="mt-1 text-sm text-slate-400">
                Practice questions that come back when you are about to forget them,
                plus a practice exam that adjusts to how you answer. Free. Sign in to
                keep your progress.
              </p>
              <button
                onClick={() => onPick("education")}
                className="mt-3 text-sm text-sky-400 hover:text-sky-300 underline underline-offset-4"
              >
                Open the question bank
              </button>
            </div>
          </>
        )}
      </div>
    </div>
  );
}

function AccountBar({ user, onShowAuth }) {
  return (
    <div className="flex items-center gap-4 text-sm">
      {user && !user.isGuest ? (
        <>
          <span className="text-slate-400">
            Signed in as <span className="text-slate-200 font-medium">{user.name}</span>
          </span>
          <button
            onClick={() => signOutUser()}
            className="text-slate-300 hover:text-white underline underline-offset-4"
          >
            Sign out
          </button>
        </>
      ) : (
        <>
          {user?.isGuest && <span className="text-slate-500">Playing as guest</span>}
          <button
            onClick={onShowAuth}
            disabled={!firebaseConfigured}
            className="text-slate-300 hover:text-white underline underline-offset-4 disabled:opacity-40 disabled:cursor-not-allowed"
            title={firebaseConfigured ? undefined : "Sign-in isn't configured yet"}
          >
            Sign in
          </button>
        </>
      )}
    </div>
  );
}
