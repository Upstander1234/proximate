// Browser harness for the avatar tools: exposes the classic and sprite renderers on window (the procedural engine was
// removed 2026-11-30 with three.js).
import { avatarSvg } from '../../../src/avatar/index.js';
import { DEFAULT_APPEARANCE } from '../../../src/avatar/model';
const w = window as unknown as Record<string, unknown>;
w.DEFAULT_APPEARANCE = DEFAULT_APPEARANCE;
w.svgRender = (a: never, o: never) => avatarSvg(a, o);
w.harnessReady = true;
