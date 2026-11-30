// art2 backdrops: simple painted-vector rooms/streets by scene kind, same cel-flat look as the dolls. Deterministic.
import { mixHex } from '../model';

const sky = (t: string) => (t === 'night' ? ['#1d2144', '#3a3f78'] : t === 'dusk' ? ['#e8a07a', '#8a6aa8'] : ['#bfe3f4', '#eaf6fb']);
const rect = (x: number, y: number, w: number, h: number, c: string, o = 1) => `<rect x="${x}" y="${y}" width="${w}" height="${h}" fill="${c}" opacity="${o}"/>`;
const win = (x: number, y: number, w: number, h: number, c: string) => rect(x, y, w, h, c) + `<path d="M${x + w / 2} ${y}v${h}M${x} ${y + h / 2}h${w}" stroke="#fff" stroke-width="4" opacity=".7"/>` + `<rect x="${x}" y="${y}" width="${w}" height="${h}" fill="none" stroke="#6a5a6a" stroke-width="5"/>`;

/** kind: "<scene>" or "<scene>:<day|dusk|night>". Scenes: room, cafe, street, school, office, park, bar, bedroom, default. */
export function renderBackdrop(spec: string): string {
  const [kind = 'default', time = 'day'] = spec.split(':'); const [s0 = '#bfe3f4', s1 = '#eaf6fb'] = sky(time); const night = time === 'night';
  const floor = night ? '#3a3040' : '#b89a7a'; const wall = night ? '#4a4260' : '#e8dccb';
  const gid = 'bd' + kind.length + time.length;
  const g = `<defs><linearGradient id="${gid}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${s0}"/><stop offset="1" stop-color="${s1}"/></linearGradient></defs>`;
  let b = '';
  switch (kind) {
    case 'street': case 'park': {
      b = rect(0, 0, 600, 1100, `url(#${gid})`) + rect(0, 760, 600, 340, kind === 'park' ? '#7fae6a' : '#7a7888') + rect(0, 740, 600, 26, kind === 'park' ? '#98c27e' : '#a9a7b4');
      if (kind === 'street') for (let i = 0; i < 4; i++) { const x = -30 + i * 170, h = 360 + (i % 2) * 120; b += rect(x, 740 - h, 150, h, mixHex('#8a86a8', '#c8bcd0', i / 4)); for (let r = 0; r < 5; r++) for (let c = 0; c < 3; c++) b += rect(x + 18 + c * 42, 740 - h + 30 + r * 60, 26, 36, night ? '#f4d878' : '#d8ecf8'); }
      else for (let i = 0; i < 3; i++) { const x = 70 + i * 220; b += rect(x - 10, 560, 20, 200, '#7a5a40') + `<circle cx="${x}" cy="520" r="${80 + (i % 2) * 20}" fill="${night ? '#2f5a48' : '#5f9a58'}"/>`; }
      break;
    }
    case 'cafe': case 'bar': b = rect(0, 0, 600, 1100, night || kind === 'bar' ? '#4a3040' : '#e9d2b8') + win(60, 150, 200, 260, night ? '#26305a' : s0) + win(340, 150, 200, 260, night ? '#26305a' : s0) + rect(0, 560, 600, 540, '#8a5a3c') + rect(0, 540, 600, 30, '#b07a52') + rect(40, 470, 80, 70, '#d8c8b0') + rect(480, 460, 90, 80, '#d8c8b0'); break;
    case 'school': b = rect(0, 0, 600, 1100, '#e6ecdc') + rect(0, 120, 600, 380, '#2f5a48') + rect(0, 495, 600, 14, '#b89a6a') + rect(0, 700, 600, 400, '#c8aa80') + win(430, 540, 140, 130, s0); break;
    case 'office': b = rect(0, 0, 600, 1100, '#dfe3ea') + win(40, 100, 520, 330, night ? '#262c50' : s0) + rect(0, 760, 600, 340, '#7a7a88') + rect(0, 745, 600, 16, '#a0a0b0'); break;
    case 'bedroom': b = rect(0, 0, 600, 1100, night ? '#3a3256' : '#f0dce6') + win(380, 140, 170, 230, night ? '#262c50' : s0) + rect(0, 780, 600, 320, '#a8805c') + rect(20, 600, 260, 190, '#c8a0c8') + rect(20, 560, 260, 60, '#e8d0e8'); break;
    default: b = rect(0, 0, 600, 1100, wall) + rect(0, 0, 600, 90, mixHex(wall, '#ffffff', 0.4)) + rect(0, 780, 600, 320, floor) + rect(0, 770, 600, 14, mixHex(floor, '#000000', 0.2)) + win(60, 160, 160, 240, night ? '#262c50' : s0) + rect(400, 200, 110, 150, '#d8b0b8') + rect(412, 212, 86, 126, '#f6e8ec');
  }
  return g + b;
}
export const BACKDROP_KINDS = ['default', 'bedroom', 'cafe', 'bar', 'school', 'office', 'street', 'park'] as const;
