// _headlessScene.mjs: a Babylon scene with no GPU and no browser, so a plain Node check can drive
// one of the game's own first-person sessions (interact/*Session.js) rather than only the rules
// underneath it. That matters because every tools/browser check in this project is blocked on
// Playwright, and the defects these sessions have had were the shape that slips past a rules-only
// check: the rule can be right while the session hands it the wrong picture.
//
// What it stands in for is small and named: NullEngine has no GL context, so a cube texture is a
// stub; there is no document, so createElement gives back a canvas with no pixels behind it and
// every drawing call is a no-op; and the window's event listeners are collected here so a check can
// fire a real keydown or mousemove at the session's own handlers.
//
// It does NOT stand in for anything the session decides. Nothing here answers a question about the
// patient, the kit or the player's hands.
import { NullEngine, Scene, TransformNode, Vector3 } from "@babylonjs/core";

/** A 2D context that draws nothing. Anything not named answers with a no-op function. */
const ctx2d = (c) => new Proxy({
  canvas: c, measureText: () => ({ width: 8 }),
  createLinearGradient: () => ({ addColorStop() {} }), createRadialGradient: () => ({ addColorStop() {} }),
  createPattern: () => null, getImageData: () => ({ data: new Uint8ClampedArray(4) }),
}, { get: (t, k) => (k in t ? t[k] : () => {}), set: () => true });

/**
 * Put the handful of browser globals a session reaches for on globalThis, build a scene on
 * NullEngine, and hand back the pieces a check needs.
 *
 *   fire(type, ev)   deliver an event to every listener the session registered
 *   head             a TransformNode to hang a patient's joints off
 *   canvas           something with requestPointerLock
 */
export function headlessScene({ headY = 0.2 } = {}) {
  const handlers = new Map();
  globalThis.addEventListener = (type, fn) => { if (!handlers.has(type)) handlers.set(type, []); handlers.get(type).push(fn); };
  globalThis.removeEventListener = () => {};
  globalThis.document = {
    pointerLockElement: null,
    addEventListener() {}, removeEventListener() {},
    createElement: (tag) => {
      const el = { tagName: tag, width: 256, height: 256, style: {}, getContext: () => ctx2d(el),
        toDataURL: () => "data:,", addEventListener() {}, removeEventListener() {} };
      return el;
    },
  };

  const engine = new NullEngine();
  // Nothing is rendered here, so a reflection cube map is a stand-in for the GPU, which is what
  // NullEngine is for.
  engine.createRawCubeTexture = () => ({ isReady: true, isCube: true, _lodTextureHigh: null, dispose() {} });
  const scene = new Scene(engine);
  const head = new TransformNode("Head", scene);
  head.position = new Vector3(0, headY, 0);

  return {
    engine, scene, head, handlers,
    canvas: { requestPointerLock: () => ({ catch: () => {} }) },
    fire: (type, ev = {}) => (handlers.get(type) ?? []).forEach((fn) => fn({
      stopImmediatePropagation() {}, preventDefault() {}, repeat: false, ...ev,
    })),
    dispose() { scene.dispose(); engine.dispose(); },
  };
}
