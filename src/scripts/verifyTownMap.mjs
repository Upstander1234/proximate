// verifyTownMap.mjs - tests for TownMap data structures and logic
// Run: node src/scripts/verifyTownMap.mjs

import { newLife, LOCATIONS, GEO_ALL, visibleLocations, travelBlock, isOpen } from '../campaign/life.js';
import { modesFor } from '../campaign/transport.js';
import { readFileSync } from 'node:fs';
import { W, H, AVE_X, ST_Y, snapToGrid, routeOnGrid, riverYFor } from '../campaign/townPlan.js';

function makeFreshSave() {
  const g = { life: newLife('university'), fatigue: 0, level: 'layperson', money: 500, reputation: 0, fitness: 10, knowledge: 10, confidence: 10, playerFirst: 'Alex', playerLast: 'Morgan', avatar: {} };
  return g;
}

function makeEstablishedSave() {
  const g = { life: newLife('workforce'), fatigue: 20, level: 'emt', money: 1200, reputation: 15, fitness: 15, knowledge: 18, confidence: 14, playerFirst: 'Jordan', playerLast: 'Chen', avatar: {}, life: { ...newLife('workforce'), day: 60, hour: 14, location: 'hospital', jobs: ['edTech'], transport: { car: 'sedan', bike: 'hybridBike', busPassUntil: 90 } } };
  return g;
}

function checkNoUndefinedNaNEmDash(obj, path = '') {
  if (obj === undefined) {
    console.log('FAIL: Found undefined at ' + path);
    return false;
  }
  if (obj !== null && typeof obj === 'object') {
    for (const [k, v] of Object.entries(obj)) {
      if (!checkNoUndefinedNaNEmDash(v, path + '.' + k)) return false;
    }
  } else if (typeof obj === 'number' && isNaN(obj)) {
    console.log('FAIL: Found NaN at ' + path);
    return false;
  } else if (typeof obj === 'string' && obj.includes('\u2014')) {
    console.log('FAIL: Found em dash at ' + path);
    return false;
  }
  return true;
}

function testCategoryMapping() {
  for (const [id, geo] of Object.entries(GEO_ALL)) {
    if (!geo) {
      console.log('FAIL: GEO_ALL[' + id + '] is falsy');
      return false;
    }
    if (typeof geo.x !== 'number' || typeof geo.y !== 'number') {
      console.log('FAIL: GEO_ALL[' + id + '] has invalid coordinates');
      return false;
    }
    if (!geo.district) {
      console.log('FAIL: GEO_ALL[' + id + '] missing district');
      return false;
    }
  }
  console.log('PASS: All GEO_ALL entries have valid coordinates and districts');
  return true;
}

function testVisibleLocations() {
  const g = makeFreshSave();
  const visible = visibleLocations(g);
  if (visible.length === 0) {
    console.log('FAIL: No visible locations for fresh save');
    return false;
  }
  for (const id of visible) {
    if (!LOCATIONS[id]) {
      console.log('FAIL: Visible location ' + id + ' not in LOCATIONS');
      return false;
    }
  }
  console.log('PASS: Fresh save has ' + visible.length + ' visible locations');
  return true;
}

function testTravelTimes() {
  const g = makeFreshSave();
  const visible = visibleLocations(g);
  for (const id of visible) {
    const option = modesFor(g, id).find(e => e.mode === 'walk');
    if (!option) {
      console.log('FAIL: No walk mode for ' + id);
      return false;
    }
    if (typeof option.hours !== 'number' || isNaN(option.hours)) {
      console.log('FAIL: Invalid hours for ' + id + ': ' + option.hours);
      return false;
    }
    if (option.hours < 0) {
      console.log('FAIL: Negative hours for ' + id);
      return false;
    }
  }
  console.log('PASS: All visible locations have valid walk travel times');
  return true;
}

function testTravelBlock() {
  const g = makeFreshSave();
  const visible = visibleLocations(g);
  for (const id of visible) {
    const why = travelBlock(g, id, { mode: 'walk' });
    if (id === g.life.location) {
      if (why !== 'You are already here.') {
        console.log('FAIL: Current location should be blocked with "You are already here."');
        return false;
      }
    } else if (why && typeof why !== 'string') {
      console.log('FAIL: travelBlock returned non-string for ' + id);
      return false;
    }
  }
  console.log('PASS: travelBlock works correctly');
  return true;
}

function testIsOpen() {
  const g = makeFreshSave();
  const visible = visibleLocations(g);
  for (const id of visible) {
    const L = LOCATIONS[id];
    const arrivalHour = g.life.hour + 1;
    const arrivalDay = g.life.day + Math.floor(arrivalHour / 24);
    const open = isOpen(id, arrivalDay, arrivalHour % 24);
    if (typeof open !== 'boolean') {
      console.log('FAIL: isOpen returned non-boolean for ' + id);
      return false;
    }
  }
  console.log('PASS: isOpen returns boolean for all visible locations');
  return true;
}

function testPinCoordinatesInViewBox() {
  for (const [id, geo] of Object.entries(GEO_ALL)) {
    if (!isFinite(geo.x) || !isFinite(geo.y)) {
      console.log('FAIL: GEO_ALL[' + id + '] has non-finite coordinates');
      return false;
    }
    if (Math.abs(geo.x) > 100 || Math.abs(geo.y) > 100) {
      console.log('FAIL: GEO_ALL[' + id + '] coordinates too large: ' + geo.x + ', ' + geo.y);
      return false;
    }
  }
  console.log('PASS: All GEO_ALL coordinates are finite and reasonable');
  return true;
}

function testLifeHubNoSceneStyle() {
  const lifeHubPath = new URL('../campaign/LifeHub.jsx', import.meta.url);
  const content = readFileSync(lifeHubPath, 'utf8');
  // Extract the Town function (from "function Town(" to the matching closing brace)
  const townStart = content.indexOf('function Town(');
  if (townStart === -1) {
    console.log('FAIL: Town function not found in LifeHub.jsx');
    return false;
  }
  // Find the matching closing brace for the Town function
  let braceCount = 0;
  let townEnd = -1;
  let inString = false;
  let stringChar = '';
  for (let i = townStart; i < content.length; i++) {
    const ch = content[i];
    if (!inString && (ch === '"' || ch === "'" || ch === '`')) {
      inString = true;
      stringChar = ch;
    } else if (inString && ch === stringChar && content[i - 1] !== '\\') {
      inString = false;
    } else if (!inString) {
      if (ch === '{') braceCount++;
      else if (ch === '}') {
        braceCount--;
        if (braceCount === 0) {
          townEnd = i + 1;
          break;
        }
      }
    }
  }
  if (townEnd === -1) {
    console.log('FAIL: Could not find end of Town function');
    return false;
  }
  const townFunction = content.slice(townStart, townEnd);
  if (townFunction.includes('sceneStyle')) {
    console.log('FAIL: Town function still references sceneStyle');
    return false;
  }
  console.log('PASS: Town function no longer references sceneStyle');
  return true;
}


function testStreetPlan() {
  // Every visible place lands on its own street intersection, inside the frame, off the river.
  const g = makeEstablishedSave();
  const ids = visibleLocations(g).filter((id) => GEO_ALL[id]);
  const raw = ids.map((id) => ({ id, svgX: 100 + (GEO_ALL[id].x * 37) % 600, svgY: 80 + (GEO_ALL[id].y * 53) % 440, here: false }));
  const riverBase = 470;
  const placed = snapToGrid(raw, riverBase);
  const seen = new Set();
  for (const p of placed) {
    if (!p.node) { console.log('FAIL: no node for ' + p.id); return false; }
    const key = p.node.join(',');
    if (seen.has(key)) { console.log('FAIL: two places share intersection ' + key); return false; }
    seen.add(key);
    if (p.svgX < 0 || p.svgX > W || p.svgY < 0 || p.svgY > H) { console.log('FAIL: off frame ' + p.id); return false; }
    if (Math.abs(p.svgY - riverYFor(riverBase, p.svgX)) < 30) { console.log('FAIL: ' + p.id + ' sits in the river'); return false; }
  }
  // Negative side: a place pinned beside the river is moved off it, not left in the water.
  const wet = snapToGrid([{ id: 'x', svgX: 300, svgY: riverYFor(riverBase, 300), here: false }], riverBase)[0];
  if (Math.abs(wet.svgY - riverYFor(riverBase, wet.svgX)) < 30) { console.log('FAIL: river pin not moved'); return false; }
  console.log('PASS: street plan'); return true;
}

function testRouteOnGrid() {
  const a = [0, 0], b = [4, 3];
  const path = routeOnGrid(a, b);
  if (path.length < 2 || path[0].join() !== a.join() || path[path.length - 1].join() !== b.join()) { console.log('FAIL: route endpoints'); return false; }
  for (let k = 1; k < path.length; k++) {
    const d = Math.abs(path[k][0] - path[k - 1][0]) + Math.abs(path[k][1] - path[k - 1][1]);
    if (d !== 1) { console.log('FAIL: route jumps off the streets'); return false; }
  }
  if (path.length - 1 < 7) { console.log('FAIL: route shorter than the Manhattan distance'); return false; }
  if (routeOnGrid(a, a).length !== 1) { console.log('FAIL: same-node route'); return false; }
  if (routeOnGrid(null, b).length !== 0) { console.log('FAIL: missing start should give no route'); return false; }
  if (AVE_X.length < 6 || ST_Y.length < 6) { console.log('FAIL: grid too small'); return false; }
  console.log('PASS: route on grid'); return true;
}

function runTests() {
  let passed = 0;
  let failed = 0;

  if (testCategoryMapping()) passed++; else failed++;
  if (testVisibleLocations()) passed++; else failed++;
  if (testTravelTimes()) passed++; else failed++;
  if (testTravelBlock()) passed++; else failed++;
  if (testIsOpen()) passed++; else failed++;
  if (testPinCoordinatesInViewBox()) passed++; else failed++;
  if (testLifeHubNoSceneStyle()) passed++; else failed++;
  if (testStreetPlan()) passed++; else failed++;
  if (testRouteOnGrid()) passed++; else failed++;

  console.log('\nResults: ' + passed + ' passed, ' + failed + ' failed');
  process.exit(failed > 0 ? 1 : 0);
}

runTests();
