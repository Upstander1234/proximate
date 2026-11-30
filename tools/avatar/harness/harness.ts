// Browser harness for the avatar tools: exposes the engine and the classic renderers on window.
import { renderCharacter } from '../../../src/avatar/engine/index';
import { avatarSvg } from '../../../src/avatar/index.js';
import { DEFAULT_APPEARANCE } from '../../../src/avatar/model';
const w = window as unknown as Record<string, unknown>;
w.DEFAULT_APPEARANCE = DEFAULT_APPEARANCE;
w.engineRender = (a: never, o: never) => { const r = renderCharacter(a, o); return { url: r.dataUrl(), ms: r.ms, landmarks: r.landmarks }; };
w.svgRender = (a: never, o: never) => avatarSvg(a, o);
w.harnessReady = true;
