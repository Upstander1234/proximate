import createSimClock from '../call/simClock.js';

function ok(name, cond) {
  const status = cond ? 'PASS' : 'FAIL';
  console.log(`${status} ${name}`);
  if (!cond) failedCount++;
}

let failedCount = 0;

// Assertion 1: 60 calls of advance(1/60) give exactly 10 steps in total and simTime 1.0
{
  const clock = createSimClock();
  let totalSteps = 0;
  for (let i = 0; i < 60; i++) {
    const n = clock.advance(1/60);
    totalSteps += n;
  }
  ok('60x advance(1/60) = 10 steps and simTime 1.0', totalSteps === 10 && clock.simTime === 1.0);
}

// Assertion 2: 15 calls of advance(1/15) give 10 steps and simTime 1.0
{
  const clock = createSimClock();
  let totalSteps = 0;
  for (let i = 0; i < 15; i++) {
    const n = clock.advance(1/15);
    totalSteps += n;
  }
  ok('15x advance(1/15) = 10 steps and simTime 1.0', totalSteps === 10 && clock.simTime === 1.0);
}

// Assertion 3: mixed frames repeated until 2.0 s of real input: 20 steps, simTime 2.0
{
  const clock = createSimClock();
  const frames = [0.016, 0.033, 0.25, 0.001];
  let input = 0, steps = 0, i = 0;
  while (input < 2.0 - 1e-12) {
    const dt = Math.min(frames[i % 4], 2.0 - input);
    steps += clock.advance(dt); input += dt; i++;
  }
  ok('mixed frames over 2.0 s of input = 20 steps and simTime 2.0', steps === 20 && clock.simTime === 2.0);
}

// Assertion 4: One call advance(5) with maxCatchUp 1.0 returns 10, and droppedSeconds is 4
{
  const clock = createSimClock({maxCatchUp: 1.0});
  const n = clock.advance(5);
  ok('advance(5) with maxCatchUp 1.0 returns 10', n === 10);
  ok('droppedSeconds is 4', clock.droppedSeconds === 4);
}

// Assertion 5: While paused, advance(1) returns 0 and simTime does not change; after resume(), advance(0.1) returns 1
{
  const clock = createSimClock();
  clock.pause();
  const beforeSimTime = clock.simTime;
  const r1 = clock.advance(1);
  ok('paused advance(1) returns 0', r1 === 0);
  ok('paused simTime unchanged', clock.simTime === beforeSimTime);
  clock.resume();
  const r2 = clock.advance(0.1);
  ok('after resume advance(0.1) returns 1', r2 === 1);
}

// Assertion 6: advance(-1), advance(NaN), advance(Infinity) each return 0 and leave simTime unchanged
{
  // -1
  {
    const clock = createSimClock();
    const beforeSt = clock.simTime;
    ok('advance(-1) returns 0 and simTime unchanged', clock.advance(-1) === 0 && clock.simTime === beforeSt);
  }
  // NaN
  {
    const clock = createSimClock();
    const beforeSt = clock.simTime;
    ok('advance(NaN) returns 0 and simTime unchanged', isNaN(clock.advance(NaN)) === false && clock.advance(NaN) === 0 && clock.simTime === beforeSt);
    // Actually advance(NaN) should return 0 per spec, and simTime unchanged
  }
  // Infinity
  {
    const clock = createSimClock();
    const beforeSt = clock.simTime;
    ok('advance(Infinity) returns 0 and simTime unchanged', clock.advance(Infinity) === 0 && clock.simTime === beforeSt);
  }
}

// Assertion 7: After advance(0.05), alpha is 0.5 (within 1e-9) and the call returned 0
{
  const clock = createSimClock();
  const r = clock.advance(0.05);
  ok('advance(0.05) returns 0', r === 0);
  ok('alpha is 0.5 within 1e-9', Math.abs(clock.alpha - 0.5) < 1e-9);
}

// Assertion 8: Custom step: createSimClock({ step: 1/60 }), one advance(0.5) returns 30
{
  const clock = createSimClock({ step: 1/60 });
  const n = clock.advance(0.5);
  ok('step=1/60, advance(0.5) returns 30', n === 30);
}

// Summary
console.log(`\n${failedCount} failed`);
if (failedCount > 0) process.exit(1);
