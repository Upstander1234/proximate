// look.js: one visual language for every panel drawn over the 3D world.
//
// The idea is the inside of a rig at night: warm charcoal like a cab with the
// dome light off, off-white text, and the fluorescent yellow-green of a
// reflective vest for the one thing that matters on screen. Labels are set in
// Barlow Condensed, a typeface drawn from California highway signs, because the
// player spends half the call reading the road. Like a guide sign it is set in
// mixed case, never letter-spaced capitals. Prose is Barlow; readings stay in IBM
// Plex Mono like the monitor. Corners are nearly square, edges are thin rules and
// nothing carries a colored stripe, so panels read as equipment, not app cards.
//
// The DOM overlays (pause menu, ring, talk box, handoff) are built in plain JS, so
// the classes they share live in one stylesheet injected once.

export const INK = {
  bg: "#0E100E",
  panel: "#151815",
  raised: "#1E221E",
  rule: "#30352F",
  ruleHi: "#4C5349",
  text: "#E8E6DD",
  dim: "#9C9E93",
  faint: "#5E6259",
  vis: "#D4EE3C",       // high-visibility yellow-green
  visInk: "#11130F",    // text set on it
  red: "#E2452F",
  amber: "#EFA22B",
};

export const FONT = {
  label: "'Barlow Condensed', 'Arial Narrow', sans-serif",
  body: "'Barlow', system-ui, sans-serif",
  mono: "'IBM Plex Mono', ui-monospace, Menlo, monospace",
};

const SHEET = `
.px-scrim{position:fixed;inset:0;display:none;align-items:center;justify-content:center;z-index:100;
  background:radial-gradient(ellipse at center,#0e100eb0 0%,#0e100ef0 70%);font:15px/1.45 ${FONT.body};color:${INK.text}}
.px-panel{background:${INK.panel};border:1px solid ${INK.rule};border-radius:3px;
  box-shadow:0 18px 50px #0009;color:${INK.text};font:15px/1.45 ${FONT.body}}
.px-glass{background:#121512e8;border:1px solid ${INK.rule};border-radius:3px;color:${INK.text};font:14px/1.45 ${FONT.body};
  backdrop-filter:blur(6px);-webkit-backdrop-filter:blur(6px)}
.px-head{font:700 30px/1 ${FONT.label};color:${INK.text};margin:0 0 8px}
.px-label{font:600 13px/1.3 ${FONT.body};color:${INK.dim}}
.px-rule{height:1px;background:${INK.rule};margin:6px 0;border:0}
.px-btn{display:flex;align-items:center;justify-content:space-between;gap:12px;width:100%;box-sizing:border-box;
  padding:9px 14px;border:1px solid ${INK.rule};border-radius:3px;background:${INK.raised};color:${INK.text};
  font:600 18px/1.1 ${FONT.label};text-align:left;cursor:pointer}
.px-btn:hover{border-color:${INK.ruleHi};background:#262b26}
.px-btn:focus-visible,.px-field:focus-visible{outline:2px solid ${INK.vis};outline-offset:2px}
.px-btn[data-on="1"]{border-color:${INK.vis};color:${INK.vis}}
.px-btn.px-go{background:${INK.vis};border-color:${INK.vis};color:${INK.visInk}}
.px-btn.px-go:hover{background:#e2f86a}
.px-btn.px-quiet{background:transparent}
.px-btn kbd{font:500 11px ${FONT.mono};letter-spacing:0;color:${INK.dim};border:1px solid ${INK.rule};border-radius:2px;padding:1px 5px}
.px-field{background:${INK.bg};color:${INK.text};border:1px solid ${INK.rule};border-radius:3px;padding:7px 9px;font:14px/1.4 ${FONT.body};box-sizing:border-box}
.px-row{display:flex;align-items:center;justify-content:space-between;gap:14px;font:15px ${FONT.body};color:${INK.text}}
.px-row input[type=range]{accent-color:${INK.vis};flex:1;max-width:180px}
.px-row input[type=checkbox]{accent-color:${INK.vis};width:16px;height:16px}
.px-note{font:12.5px/1.45 ${FONT.body};color:${INK.dim};max-width:420px}
.px-num{font:500 13px ${FONT.mono};color:${INK.dim};min-width:4em;text-align:right}
.px-pill{position:absolute;transform:translate(-50%,-50%);pointer-events:auto;white-space:nowrap;padding:6px 12px 5px;
  border-radius:3px;background:#121512ee;border:1px solid ${INK.ruleHi};cursor:pointer;
  font:600 17px/1 ${FONT.label};color:${INK.text}}
.px-pill[data-on="1"]{background:${INK.vis};border-color:${INK.vis};color:${INK.visInk}}
.px-pill[data-off="1"]{opacity:.5;cursor:default}
.px-pill[data-branch="1"]::after{content:"";display:inline-block;margin-left:8px;border:4px solid transparent;border-left:5px solid currentColor;border-right:0;vertical-align:1px}
/* A body part on the patient (ui/interact.js): a dot, named while the mouse or the mark is on it. */
.px-dot{position:absolute;width:26px;height:26px;margin:0;padding:0;transform:translate(-50%,-50%);pointer-events:auto;cursor:pointer;
  border:0;border-radius:50%;background:transparent;z-index:1}
.px-dot::before{content:"";position:absolute;left:5px;top:5px;width:16px;height:16px;box-sizing:border-box;border-radius:50%;
  background:#121512b0;border:2px solid ${INK.text};box-shadow:0 0 0 1px #000a}
.px-dot span{position:absolute;left:50%;bottom:100%;transform:translateX(-50%);white-space:nowrap;padding:3px 8px 2px;border-radius:3px;
  background:#121512ee;font:600 15px/1.1 ${FONT.label};color:${INK.text};visibility:hidden;pointer-events:none}
.px-dot[data-on="1"]{z-index:2}
.px-dot[data-on="1"]::before{background:${INK.vis};border-color:${INK.vis}}
.px-dot[data-on="1"] span{visibility:visible}
.px-contrast .px-dot::before{background:#000;border-color:#fff}
.px-contrast .px-dot[data-on="1"]::before{background:${INK.vis}}
/* High contrast (ui/settings.js): solid black, white text and edges, over the world and in the menus. */
.px-contrast .px-panel,.px-contrast .px-glass,.px-contrast .px-field,.px-contrast .px-home-card,
.px-contrast .px-btn:not(.px-go),.px-contrast .px-pill:not([data-on="1"]),
.px-contrast [data-call-hud],.px-contrast [data-scene-feed]:not(:empty),.px-contrast [data-life-hud],.px-contrast [data-captions]>div{
  background:#000!important;border-color:#fff!important;color:#fff!important}
.px-contrast .px-label,.px-contrast .px-note,.px-contrast .px-num{color:#fff}
`;

let injected = null;
/** Add the shared stylesheet to the page once. Safe to call from every overlay. */
export function ensureLook(doc = globalThis.document) {
  if (!doc?.head) return;
  if (injected && injected.isConnected) return;
  injected = doc.querySelector("style[data-px-look]");
  if (injected) return;
  injected = doc.createElement("style");
  injected.dataset.pxLook = "1";
  injected.textContent = SHEET;
  doc.head.append(injected);
}
