import { lazy, Suspense, useEffect, useState } from "react";
import { subscribeAuth, signOutUser } from "./education/auth.js";
import { firebaseConfigured } from "./education/firebase.js";
import AuthScreen from "./education/AuthScreen.jsx";
import LoadingScreen from "./sim3d/ui/LoadingScreen.jsx";
import { LOAD_LABELS } from "./sim3d/ui/loadProgress.js";

// The front door of the site. It loads Babylon, Havok and the world models only when a
// shift or a story starts, so opening the menu downloads none of them. The 2D game
// (App.jsx) and the study platform are lazy too: the menu no longer downloads the
// 2D App chunk before they are opened. Both are kept as separate chunks instead of
// one monolithic entry file.
const StartMenu3d = lazy(() => import("./sim3d/StartMenu3d.jsx"));
const App = lazy(() => import("./App.jsx"));
const EducationApp = lazy(() => import("./education/EducationApp.jsx"));

const Loading = ({ label }) => <LoadingScreen label={label} />;

// ?embed=call: the 2D game's call screens inside a frame over the 3D view (sim3d/overlay/).
const embedRequest = () => {
  const q = new URLSearchParams(location.search);
  return q.get("embed") === "call" && window.parent !== window ? { scen: q.get("scen"), level: q.get("level") || "paramedic" } : null;
};
const EMBED = embedRequest();

export default function RootApp() {
  return EMBED ? (
    <Suspense fallback={<Loading label={LOAD_LABELS.app2d} />}>
      <App call3d={EMBED} />
    </Suspense>
  ) : <Root />;
}

function Root() {
  // ?onscene (a test shortcut, sim3d/call/onScene.js) goes straight to a 3D call. Leaving 3D ends it.
  const [onScene, setOnScene] = useState(() => new URLSearchParams(location.search).has("onscene"));
  const [mode, setMode] = useState("3d"); // "education" | "3d"
  const [user, setUser] = useState(null);
  const [showAuth, setShowAuth] = useState(false);

  useEffect(() => {
    let unsub = () => {};
    subscribeAuth((u) => setUser(u)).then((fn) => (unsub = fn));
    return () => unsub();
  }, []);

  const leave3d = (next) => { setOnScene(false); setMode(next); };
  if (mode === "education") return (
    <Suspense fallback={<Loading label={LOAD_LABELS.study} />}>
      <EducationApp onExit={() => setMode("3d")} />
    </Suspense>
  );
  if (showAuth) return <SignIn onDone={() => setShowAuth(false)} />;
  return (
    <Suspense fallback={<Loading label={LOAD_LABELS.menu} />}>
      <StartMenu3d startShift={onScene}
        account={<AccountBar user={user} onShowAuth={() => setShowAuth(true)} />}
        onStudy={() => leave3d("education")} />
    </Suspense>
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
