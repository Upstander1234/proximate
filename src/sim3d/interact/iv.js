// iv.js: placing a peripheral IV with the hands, rules only (no rendering, no DOM), so a plain Node
// check can drive them (src/scripts/verifyVascular3d.mjs). The bands a stick is judged against are
// the 2D game's own (../../access.js ivTarget, judgeIvStick), so a patient who is hard to cannulate
// on one is hard on the other. This file adds what a stick is made of when it is done by hand: a
// needle that goes in and comes back out, a catheter that slides off it, a band that is on or off,
// and what happens when the line is flushed.
import { ivTarget, judgeIvStick, ivSubsiteFor, ivLeaksDistal, veinVisibility, veinPalpability, IV_ARM_SUBSITES, IV_LEG_SUBSITES } from "../../access.js";

const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));

/** Metres off the vein's line that make one unit of the shared rules' "lateral". [A] */
export const LATERAL_M = 0.02;
/** Metres of needle travel that make a full depth of 1. [A] */
export const DEPTH_M = 0.03;
/** Seconds of holding it for the catheter to slide off the needle, and for a flush to go in. [A] */
export const THREAD_S = 1.2, FLUSH_S = 2.5;
/** Where each vein runs across the limb (m, + toward the screen's right). [A] */
export const VEIN_OFF = Object.freeze({ hand: 0.006, forearm: 0.012, ac: -0.006, foot: 0.008, saphenous: -0.014 });
/** How near, along the limb (as a fraction of it), a stick has to be to count as that vein's. */
export const SITE_REACH = 0.14;
/** A catheter's hub color is its gauge (ISO 10555-5). */
export const GAUGE_COLOR = Object.freeze({ 14: ["orange", "#E07B2A"], 16: ["grey", "#8C9096"], 18: ["green", "#2F9E5B"], 20: ["pink", "#E38AA8"], 22: ["blue", "#3A78C8"], 24: ["yellow", "#E6C638"] });

export const subsitesFor = (limb) => (limb.startsWith("arm") ? IV_ARM_SUBSITES : IV_LEG_SUBSITES);

/** The vein under a point `x` (0..1 up the limb), or null where there is none. */
export function veinAt(limb, x, pat) {
  let best = null;
  for (const s of subsitesFor(limb)) if (Math.abs(s.x - x) <= SITE_REACH && (!best || Math.abs(s.x - x) < Math.abs(best.x - x))) best = s;
  return best && ivSubsiteFor(best, pat);
}

/** How clearly a vein shows to the eye and to the finger, 0..1; a band above it brings it up. */
export function veinShows(pat, site, banded) {
  const up = banded ? 1 : 0.4; // [A] an unfilled vein is barely there
  return {
    eye: clamp(veinVisibility(pat) + site.visMod, 0.15, 1) * up,
    finger: clamp(veinPalpability(pat) + site.visMod * 0.4, 0.25, 1) * up,
  };
}

/** One needle, from the first touch of the skin until it is out again. */
export function createStick({ limb, gauge, pat, x, off, angle, banded }) {
  const found = veinAt(limb, x, pat);
  // A flat vein is a narrower one to hit.
  const site = found && (banded ? found : { ...found, widthMod: found.widthMod * 0.6 });
  const veinOff = found ? VEIN_OFF[found.id] : 0;
  const s = { limb, gauge, x, off, angle, banded, site, depth: 0, maxDepth: 0, velocity: 0, t: 0,
    flash: null, latched: null, thread: 0, verdict: null, lateral: (off - veinOff) / LATERAL_M };
  const judge = () => (s.site
    ? judgeIvStick({ angle: s.angle, lateral: s.lateral, depth: s.depth, velocity: s.velocity }, ivTarget(pat, gauge, s.site), s.site, gauge)
    : "lateralMiss");

  return {
    state: s,
    get target() { return s.site ? ivTarget(pat, gauge, s.site) : null; },
    tick(dt) { s.t += dt; },
    /** The needle moves by `d` (fraction of its travel). Negative is pulling it back. */
    move(d) {
      const was = s.depth;
      s.depth = clamp(s.depth + d, 0, 1);
      s.maxDepth = Math.max(s.maxDepth, s.depth);
      if (d <= 0 || s.thread > 0) return;
      s.velocity = s.depth / Math.max(0.15, s.t);
      // Carried on past a torn back wall beside the artery, the needle finds it.
      if (s.latched === "blown" && judge() === "artery") { s.latched = "artery"; s.flash = "artery"; }
      if (!s.site || s.latched) return;
      const t = ivTarget(pat, gauge, s.site);
      if (s.depth < t.veinTop) return;
      const key = judge();
      // Only the moment of meeting the wall can roll a vein; once inside it cannot.
      if (key === "rolled") { if (was < t.veinTop) s.latched = "rolled"; return; }
      if (key === "blown") { s.latched = "blown"; return; }
      if (key === "artery") { s.latched = "artery"; s.flash = "artery"; return; }
      if ((key === "solid" || key === "marginal" || key === "oversize") && !s.flash) s.flash = "vein";
    },
    /** The catheter is pushed off the needle for `dt` seconds. */
    thread(dt) {
      if (s.depth <= 0) return;
      if (s.thread === 0) {
        // Where the tip is as it starts to feed is where it stays: a hair further after the flash
        // gets it properly into the lumen, and stopping at the first spot of blood may not.
        s.verdict = s.latched ?? (s.flash ? judge() : "noFlash");
        // Blood came back and the tip was pulled back out of the vein again.
        if (s.flash === "vein" && s.verdict === "shallow") s.verdict = "noFlash";
      }
      const feeds = ["solid", "marginal", "oversize", "artery"].includes(s.verdict);
      // A catheter too big for the vein tears it half way in and goes no further.
      const stop = !feeds ? 0.15 : s.verdict === "oversize" ? 0.55 : 1;
      s.thread = Math.min(stop, s.thread + dt / THREAD_S);
      if (s.verdict === "oversize" && s.thread >= stop) s.latched = "blown";
    },
    get seated() { return s.thread >= 1; },
    /** What running a flush down this catheter does: "clean", "swelling" or "arterial". */
    flush() {
      if (s.verdict === "artery") return "arterial";
      if (s.verdict === "marginal" || s.verdict === "oversize") return "swelling";
      if (s.site && ivLeaksDistal(pat, limb, s.site.x)) return "swelling";
      return "clean";
    },
    /** Whether this needle left a hole in a vein behind it. */
    get marked() { return s.site && (!!s.latched && s.latched !== "rolled") ? { limb, x: s.site.x } : null; },
  };
}
