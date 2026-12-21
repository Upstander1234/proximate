// Dev-only drive pad: the 3D call on a bare page, with its query string as the
// options and the dev bridge (window.__proximate3d) switched on for the automated
// checks in tools/browser/. Everything it does lives in ../game/call3d.js, which
// the app mounts the same way.
//   /sim3d-pad.html?world=lot&type=II&cars=0&dispatch=5&timescale=10
import { startCall3d } from "../game/call3d.js";
import { openCustomizer, savedLook } from "../ui/customize.js";

// First play: the player makes their character. Automated checks skip it unless they ask (?customize).
if (new URLSearchParams(location.search).has("customize") || (!savedLook() && !navigator.webdriver)) await openCustomizer();

await startCall3d({
  canvas: document.getElementById("c"),
  hud: document.getElementById("hud"),
  params: Object.fromEntries(new URLSearchParams(location.search)),
  devBridge: true,
});
