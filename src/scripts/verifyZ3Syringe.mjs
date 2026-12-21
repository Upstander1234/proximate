// Test: syringe drag rules and component source checks
// Exit 1 on failure, 0 on pass

import * as Rules from '../syringeDragRules.js';
import fs from 'fs';
const { snap, plungerValue, plungerX, needleAngle, flowValue, pushSpeed, pushViolated } = Rules;
let passed = 0;
let failed = 0;

const ok = (cond, msg) => { if (cond) { passed++; } else { failed++; console.error(`FAIL: ${msg}`); } };

// 1. snap function - use tolerance for float noise (JavaScript 0.30000000000000004 issue)
const s1 = snap(0.30000000000000004, 0.1, 0, 1);
ok(Math.abs(s1 - 0.3) < 1e-10, `snap eliminates float noise: got ${s1}`);
const s2 = snap(0.35, 0.1, 0, 1);
ok(Math.abs(s2 - 0.4) < 1e-10, `snap rounds correctly: got ${s2}`);
const s3 = snap(0.99, 0.2, 0, 1);
ok(Math.abs(s3 - 1.0) < 1e-10, `snap clamps to max: got ${s3}`);
const s4 = snap(-0.1, 0.1, 0, 1);
ok(Math.abs(s4 - 0) < 1e-10, `snap clamps to min: got ${s4}`);

// 2. plungerValue and plungerX round-trip
const sizes = [1, 3, 5, 10, 20, 60];
for (const max of sizes) {
  for (const step of [max / 200, max / 400]) {
    for (const x of [0, step * 5, step * 10, max]) {
      const v = plungerValue(x, 0, max, max, step);
      const x2 = plungerX(v, 0, max, max);
      ok(Math.abs(x2 - x) < 1, `plungerValue/X round trip max=${max} step=${step} x=${x}`);
    }
  }
}

// 3. needleAngle clamp
ok(needleAngle({ x: 100, y: 76 }) >= 20 && needleAngle({ x: 100, y: 76 }) <= 110, 'needleAngle at hub center is in range [20,110]');
ok(needleAngle({ x: 0, y: 76 }) >= 20 && needleAngle({ x: 0, y: 76 }) <= 110, 'needleAngle left clamp');
ok(needleAngle({ x: 200, y: 76 }) >= 20 && needleAngle({ x: 200, y: 76 }) <= 110, 'needleAngle right clamp');

// 4. flowValue
ok(flowValue(0, 0, 15) === 0, 'flowValue at bottom is 0');
ok(flowValue(15, 0, 15) === 15, 'flowValue at top is 15');
ok(flowValue(7.5, 0, 15) === 8, 'flowValue midpoint');

// 5. pushSpeed: speed = dFraction / (0.02 * dtMs / 1000)
ok(pushSpeed(0.5, 100) === 250, 'pushSpeed: 0.5 travel in 100ms = 250 speed units');
ok(pushSpeed(1, 100) === 500, 'pushSpeed: 1 travel in 100ms = 500 speed units');
ok(pushSpeed(0, 100) === 0, 'pushSpeed: 0 travel = 0 speed');

// 6. pushViolated
ok(pushViolated([{ d: 0.5, speed: 6 }, { d: 0.5, speed: 4 }], 5, false) === true, 'pushViolated: fast push detected');
ok(pushViolated([{ d: 0.5, speed: 4 }, { d: 0.5, speed: 6 }], 5, true) === true, 'pushViolated: slow push detected (invert)');
ok(pushViolated([{ d: 0, speed: 5 }, { d: 0, speed: 5 }], 5, false) === false, 'pushViolated: pauses never count');
ok(pushViolated([], 5, false) === false, 'pushViolated: empty samples');

// 7. Source check: no type="range" in component files
const drawUp = fs.readFileSync('src/components/DrawUpMinigame.jsx', 'utf8');
const giveMed = fs.readFileSync('src/components/GiveMedMinigame.jsx', 'utf8');
ok(!drawUp.includes('type="range"'), 'DrawUpMinigame has no type="range"');
ok(!giveMed.includes('type="range"'), 'GiveMedMinigame has no type="range"');

console.log(`All verifyZ3Syringe tests passed: ${passed} passed, ${failed} failed`);
process.exit(failed > 0 ? 1 : 0);
