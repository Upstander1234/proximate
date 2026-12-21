// Verification script for metro render functions
import {
  tileSvg,
  viewportSvg,
  estimateSvgSize,
  checkLabelOverlap,
  formatAddress,
  ZOOM,
  ZOOM_THRESHOLDS,
  isVisible,
  isClosed
} from '../campaign/metro/render.js';

// Test tile data generator
function makeTestTile() {
  return {
    buildings: [
      { id: 'b1', x: 0.1, y: 0.1, w: 0.1, h: 0.1, type: 'hospital', name: 'General Hospital', address: { number: '100', street: 'Main St', city: 'Northwood', region: 'Metro' }, entrances: [{ x: 0.05, y: 0.05 }], hours: '24/7', openNow: true },
      { id: 'b2', x: 0.3, y: 0.2, w: 0.08, h: 0.08, type: 'residential', name: 'Apartments', address: { number: '200', street: 'Oak Ave', city: 'Northwood', region: 'Metro' }, entrances: [], hours: '8am-6pm', openNow: false },
      { id: 'b3', x: 0.6, y: 0.4, w: 0.12, h: 0.1, type: 'commercial', name: 'Office Tower', address: { number: '300', street: 'Pine Rd', city: 'Northwood', region: 'Metro' }, entrances: [{ x: 0.5, y: 0 }], hours: '9am-5pm', openNow: true }
    ],
    streets: [
      { id: 's1', name: 'Main St', class: 'arterial', pts: [[0, 0.5], [0.5, 0.5], [1, 0.5]] },
      { id: 's2', name: 'Oak Ave', class: 'collector', pts: [[0.5, 0], [0.5, 0.5], [0.5, 1]] },
      { id: 's3', name: 'Freeway 1', class: 'freeway', pts: [[0, 0.2], [1, 0.2]] }
    ],
    parcels: [
      { id: 'p1', type: 'water', points: [[0, 0], [0.3, 0], [0.3, 0.3], [0, 0.3]], water: true },
      { id: 'p2', type: 'park', points: [[0.7, 0.7], [1, 0.7], [1, 1], [0.7, 1]], name: 'Central Park' },
      { id: 'p3', type: 'block', points: [[0.3, 0.3], [0.7, 0.3], [0.7, 0.7], [0.3, 0.7]], municipality: 'Downtown', regionName: 'City Center' }
    ],
    transitStops: [
      { id: 't1', x: 0.2, y: 0.2, name: 'Main Station' },
      { id: 't2', x: 0.8, y: 0.8, name: 'Park Stop' }
    ],
    emsPosts: [
      { id: 'e1', x: 0.15, y: 0.15, name: 'Station 1' }
    ],
    trafficSegments: [
      { id: 'tr1', pts: [[0.2, 0.5], [0.8, 0.5]], severity: 2 }
    ]
  };
}

function runTests() {
  let passed = 0;
  let failed = 0;

  function assert(condition, message) {
    if (condition) {
      console.log('  PASS:', message);
      passed++;
    } else {
      console.log('  FAIL:', message);
      failed++;
    }
  }

  function assertEqual(actual, expected, message) {
    if (actual === expected) {
      console.log('  PASS:', message);
      passed++;
    } else {
      console.log('  FAIL:', message, '(expected:', expected, 'got:', actual, ')');
      failed++;
    }
  }

  console.log('\n=== Testing metro render functions ===\n');

  // Test formatAddress
  console.log('Testing formatAddress...');
  assertEqual(formatAddress({ number: '100', street: 'Main St', city: 'Northwood', region: 'Metro' }), '100, Main St, Northwood, Metro', 'Full address');
  assertEqual(formatAddress({ number: '100', street: 'Main St' }), '100, Main St', 'Partial address');
// Test tileSvg at different zoom levels
console.log('\nTesting tileSvg at different zoom levels...');
const tile = makeTestTile();

for (const [name, level] of Object.entries(ZOOM)) {
  const svg = tileSvg(tile, level, { layers: { transit: true, ems: true, hospitals: true } });

  assert(svg.startsWith('<svg'), name + ': SVG starts with <svg tag');
  assert(svg.endsWith('</svg>'), name + ': SVG ends with </svg>');
  assert(svg.includes('xmlns="http://www.w3.org/2000/svg"'), name + ': Has xmlns');
  assert(svg.includes('viewBox'), name + ': Has viewBox');

  const openTags = (svg.match(/<[^\/][^>]*>/g) || []).length;
  const closeTags = (svg.match(/<\/[^>]+>/g) || []).length;
  assert(openTags > 0, name + ': Has opening tags');
  assert(closeTags > 0, name + ': Has closing tags');

  const size = estimateSvgSize(svg);
  assert(size < 300000, name + ': Size under 300KB (' + size + ' bytes)');

  const filteredSvg = tileSvg(tile, level, { visibleIds: new Set(['b1']), layers: { transit: true, ems: true, hospitals: true } });
  assert(!filteredSvg.includes('b2'), name + ': Hidden building b2 not in output');
  assert(!filteredSvg.includes('b3'), name + ': Hidden building b3 not in output');
  // Buildings only render at CITY level and above
  if (level >= ZOOM.CITY) {
    assert(filteredSvg.includes('b1'), name + ': Visible building b1 in output');
  } else {
    assert(!filteredSvg.includes('b1'), name + ': Building b1 not rendered at ' + name + ' level');
  }

  console.log('  ' + name + ': ' + size + ' bytes, zoom level ' + level);
}
  assertEqual(formatAddress({ street: 'Main St', city: 'Northwood' }), 'Main St, Northwood', 'No number');
  assertEqual(formatAddress(null), '', 'Null address');
  assertEqual(formatAddress({}), '', 'Empty address');
  assertEqual(formatAddress({ unit: '5B' }), 'Unit 5B', 'Unit only');

  // Test isVisible / isClosed
// Test route rendering
console.log('\nTesting route rendering...');
const route = [
  { tx: 0, ty: 0, x: 0.1, y: 0.1 },
  { tx: 0, ty: 0, x: 0.5, y: 0.5 },
  { tx: 0, ty: 0, x: 0.9, y: 0.9 }
];
const routeSvg = tileSvg(tile, ZOOM.BUILDING, { route, layers: {} });
assert(routeSvg.includes('data-layer="route"'), 'Route path has data-layer');
assert(routeSvg.includes('stroke="#4d7cff"'), 'Route uses correct color');
assert(routeSvg.includes('Start'), 'Route has start marker');
assert(routeSvg.includes('End'), 'Route has end marker');

// Test player position marker
console.log('\nTesting player position marker...');
const hereSvg = tileSvg(tile, ZOOM.BUILDING, { here: { tx: 0, ty: 0, x: 0.5, y: 0.5 }, layers: {} });
assert(hereSvg.includes('fill="#46e39b"'), 'Player marker uses correct color');
assert(hereSvg.includes('stroke="#46e39b"'), 'Player ring uses correct color');

// Test closed building rendering
console.log('\nTesting closed building rendering...');
const closedSvg = tileSvg(tile, ZOOM.BUILDING, { closed: new Set(['b1']), layers: {} });
assert(closedSvg.includes('fill="#3a2a2a"'), 'Closed building uses closed color');
assert(closedSvg.includes('stroke="#ff4d5a"'), 'Closed building has red stroke');

// Test label overlap check
console.log('\nTesting label overlap detection...');
const testSvg = '<svg><text x="10" y="10" font-size="10">Label1</text><text x="12" y="12" font-size="10">Label2</text><text x="100" y="100" font-size="10">Far</text></svg>';
const overlapResult = checkLabelOverlap(testSvg, 5);
assert(overlapResult.overlaps >= 1, 'Detects overlapping labels');
// Test viewportSvg
console.log('\nTesting viewportSvg...');
const tiles = [
  { tx: 0, ty: 0, tileData: makeTestTile() },
  { tx: 1, ty: 0, tileData: makeTestTile() },
  { tx: 0, ty: 1, tileData: makeTestTile() },
  { tx: 1, ty: 1, tileData: makeTestTile() }
];
const viewport = viewportSvg(tiles, ZOOM.CITY, { layers: { transit: true } });
assert(viewport.startsWith('<svg'), 'Viewport starts with <svg');
assert(viewport.includes('transform="translate('), 'Viewport has tile transforms');
const viewportSize = estimateSvgSize(viewport);
assert(viewportSize < 500000, 'Viewport size reasonable (' + viewportSize + ' bytes)');

// Test LOD switching thresholds
console.log('\nTesting LOD thresholds...');
assert(ZOOM_THRESHOLDS.REGION_MAX === 0.5, 'Region max threshold');
assert(ZOOM_THRESHOLDS.CITY_MAX === 1.5, 'City max threshold');
assert(ZOOM_THRESHOLDS.DISTRICT_MAX === 2.5, 'District max threshold');

// Test ZOOM constants
assert(ZOOM.REGION === 0, 'ZOOM.REGION');
assert(ZOOM.CITY === 1, 'ZOOM.CITY');
assert(ZOOM.DISTRICT === 2, 'ZOOM.DISTRICT');
assert(ZOOM.BUILDING === 3, 'ZOOM.BUILDING');

// Test no em/en dashes in output
console.log('\nTesting no em/en dashes in generated SVG...');
const allSvgs = [
  tileSvg(tile, ZOOM.REGION, { layers: {} }),
  tileSvg(tile, ZOOM.CITY, { layers: {} }),
  tileSvg(tile, ZOOM.DISTRICT, { layers: {} }),
  tileSvg(tile, ZOOM.BUILDING, { layers: {} })
];
for (let i = 0; i < allSvgs.length; i++) {
  assert(!allSvgs[i].includes('\u2014'), 'Zoom level ' + i + ': No em dashes');
  assert(!allSvgs[i].includes('\u2013'), 'Zoom level ' + i + ': No en dashes');
}

// Test building detail at BUILDING zoom
console.log('\nTesting BUILDING zoom details...');
const buildingSvg = tileSvg(tile, ZOOM.BUILDING, { layers: { transit: true, ems: true, traffic: true, hospitals: true } });
assert(buildingSvg.includes('General Hospital'), 'Building name rendered');
assert(buildingSvg.includes('100, Main St, Northwood, Metro'), 'Address rendered');
assert(buildingSvg.includes('HOS') || buildingSvg.includes('HOSP') || buildingSvg.includes('HOS'), 'Hospital badge');
assert(buildingSvg.includes('ER'), 'Hospital ER marker');
assert(buildingSvg.match(/data-id="b1-entrance"/), 'Entrance marker');

// Test transit layer
assert(buildingSvg.includes('Main Station'), 'Transit stop name');
assert(buildingSvg.includes('fill="#a78bfa"'), 'Transit color');

// Test EMS layer
assert(buildingSvg.includes('Station 1'), 'EMS post name');
assert(buildingSvg.includes('fill="#46e39b"'), 'EMS color');

// Test traffic layer
assert(buildingSvg.includes('data-id="tr1"'), 'Traffic segment');

console.log('\n=== Results: ' + passed + ' passed, ' + failed + ' failed ===');

if (failed > 0) {
  process.exit(1);
}
}

runTests();