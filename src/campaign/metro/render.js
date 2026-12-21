// Pure SVG render functions for the metro map viewer.
// No React, no side effects. All geometry in tile-local coordinates (0..1 per tile).
// tileSvg(tile, zoomLevel, opts) returns an SVG string for a single tile.

export const ZOOM = {
  REGION: 0,
  CITY: 1,
  DISTRICT: 2,
  BUILDING: 3
};

export const ZOOM_THRESHOLDS = {
  REGION_MAX: 0.5,
  CITY_MAX: 1.5,
  DISTRICT_MAX: 2.5
};

const TILE_SIZE = 512;

export const COLORS = {
  water: '#1a2a3a',
  waterDeep: '#142030',
  park: '#1e3a2e',
  parkLight: '#254a38',
  building: '#2a2f3a',
  buildingClosed: '#3a2a2a',
  street: '#2a2f3a',
  arterial: '#3a3f4a',
  freeway: '#4a3f3a',
  freewayLabel: '#6a5a4a',
  label: '#8a9aa3',
  labelDim: '#5a6a73',
  labelBright: '#c8d3d9',
  here: '#46e39b',
  hereRing: 'rgba(70,227,155,0.3)',
  route: '#4d7cff',
  routeGlow: 'rgba(77,124,255,0.4)',
  closed: '#ff4d5a',
  hover: '#f2a33c',
  transit: '#a78bfa',
  ems: '#46e39b',
  traffic: '#ff4d5a',
  hospital: '#56c5e8',
  grid: 'rgba(255,255,255,0.03)'
};

function esc(str) {
  return String(str).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&apos;');
}

export function formatAddress(addr) {
  if (!addr) return '';
  const parts = [];
  if (addr.number) parts.push(addr.number);
  if (addr.street) parts.push(addr.street);
  if (addr.unit) parts.push('Unit ' + addr.unit);
  if (addr.city) parts.push(addr.city);
  if (addr.region) parts.push(addr.region);
  return parts.join(', ');
}

function isVisible(id, visibleIds) {
  if (!visibleIds || visibleIds.size === 0) return true;
  return visibleIds.has(id);
}

function isClosed(id, closed) {
  if (!closed || closed.size === 0) return false;
  return closed.has(id);
}

function simplifyPolyline(points, tolerance) {
  if (points.length <= 2) return points;
  const sqTol = tolerance * tolerance;
  function sqDist(p1, p2) { const dx = p1[0] - p2[0]; const dy = p1[1] - p2[1]; return dx * dx + dy * dy; }
  function simplifyRecursive(pts, first, last) {
    let maxDist = 0, index = -1;
    for (let i = first + 1; i < last; i++) {
      const dist = perpendicularDistance(pts[i], pts[first], pts[last]);
      if (dist > maxDist) { maxDist = dist; index = i; }
    }
    if (maxDist > sqTol) {
      const left = simplifyRecursive(pts, first, index);
      const right = simplifyRecursive(pts, index, last);
      return left.slice(0, -1).concat(right);
    }
    return [pts[first], pts[last]];
  }
  function perpendicularDistance(pt, lineStart, lineEnd) {
    const x = pt[0], y = pt[1];
    const x1 = lineStart[0], y1 = lineStart[1];
    const x2 = lineEnd[0], y2 = lineEnd[1];
    const dx = x2 - x1, dy = y2 - y1;
    if (dx === 0 && dy === 0) return sqDist(pt, lineStart);
    const t = ((x - x1) * dx + (y - y1) * dy) / (dx * dx + dy * dy);
    if (t < 0) return sqDist(pt, lineStart);
    if (t > 1) return sqDist(pt, lineEnd);
    const projX = x1 + t * dx, projY = y1 + t * dy;
    return sqDist(pt, [projX, projY]);
  }
  return simplifyRecursive(points, 0, points.length - 1);
}

export function tileSvg(tile, zoomLevel, opts = {}) {
  const { visibleIds = new Set(), here = null, route = null, closed = new Set(), hoverId = null, layers = {} } = opts;
  const scale = TILE_SIZE;
  const parts = [];
  parts.push('<rect x="0" y="0" width="' + scale + '" height="' + scale + '" fill="' + COLORS.water + '"/>');
  if (tile.parcels) {
    for (const parcel of tile.parcels) {
      if (!isVisible(parcel.id, visibleIds)) continue;
      const fill = parcel.type === 'park' ? COLORS.park : COLORS.building;
      const path = parcel.points.map((p, i) => (i === 0 ? 'M' : 'L') + ' ' + p[0] * scale + ' ' + p[1] * scale).join(' ') + ' Z';
      parts.push('<path d="' + esc(path) + '" fill="' + esc(fill) + '" data-id="' + esc(parcel.id) + '"/>');
    }
  }
  if (zoomLevel <= ZOOM_THRESHOLDS.REGION_MAX) renderRegion(tile, scale, parts, visibleIds);
  else if (zoomLevel <= ZOOM_THRESHOLDS.CITY_MAX) renderCity(tile, scale, parts, visibleIds, closed);
  else if (zoomLevel <= ZOOM_THRESHOLDS.DISTRICT_MAX) renderDistrict(tile, scale, parts, visibleIds, closed, layers);
  else renderBuilding(tile, scale, parts, visibleIds, closed, layers);
  if (route && route.length > 1) renderRoute(route, scale, parts);
  if (here) {
    const hx = here.x * scale, hy = here.y * scale;
    parts.push('<circle cx="' + hx + '" cy="' + hy + '" r="8" fill="' + COLORS.hereRing + '"/>');
    parts.push('<circle cx="' + hx + '" cy="' + hy + '" r="4" fill="' + COLORS.here + '"/>');
    parts.push('<circle cx="' + hx + '" cy="' + hy + '" r="12" stroke="' + COLORS.here + '" stroke-width="1.5" fill="none" stroke-dasharray="4,4"/>');
  }
  if (hoverId) parts.push('<style>.hover-' + esc(hoverId) + ' { stroke: ' + COLORS.hover + '; stroke-width: 2; filter: drop-shadow(0 0 4px ' + COLORS.hover + '); }</style>');
  return '<svg xmlns="http://www.w3.org/2000/svg" width="' + scale + '" height="' + scale + '" viewBox="0 0 ' + scale + ' ' + scale + '" shape-rendering="geometricPrecision" text-rendering="optimizeLegibility">' + parts.join('') + '</svg>';
}

function renderRegion(tile, scale, parts, visibleIds) {
  if (tile.parcels) for (const parcel of tile.parcels) { if (!isVisible(parcel.id, visibleIds)) continue; if (parcel.type === 'water' || parcel.water) { const path = parcel.points.map((p, i) => (i === 0 ? 'M' : 'L') + ' ' + p[0] * scale + ' ' + p[1] * scale).join(' ') + ' Z'; parts.push('<path d="' + esc(path) + '" fill="' + COLORS.waterDeep + '" data-id="' + esc(parcel.id) + '"/>'); } }
  if (tile.streets) for (const street of tile.streets) { if (!isVisible(street.id, visibleIds)) continue; if (street.class === 'freeway') { const pts = simplifyPolyline(street.pts, 4); const path = pts.map((p, i) => (i === 0 ? 'M' : 'L') + ' ' + p[0] * scale + ' ' + p[1] * scale).join(' '); parts.push('<path d="' + esc(path) + '" stroke="' + COLORS.freeway + '" stroke-width="' + (3 * scale / 512) + '" fill="none" stroke-linecap="round" stroke-linejoin="round" data-id="' + esc(street.id) + '"/>'); if (pts.length >= 2 && street.name) { const mid = pts[Math.floor(pts.length / 2)]; parts.push('<text x="' + mid[0] * scale + '" y="' + (mid[1] * scale - 6) + '" text-anchor="middle" font-family="IBM Plex Sans, system-ui, sans-serif" font-size="' + (10 * scale / 512) + '" fill="' + COLORS.freewayLabel + '" font-weight="600">' + esc(street.name) + '</text>'); } } }
  if (tile.parcels) for (const parcel of tile.parcels) { if (!isVisible(parcel.id, visibleIds)) continue; if (parcel.regionName && parcel.points.length >= 3) { let cx = 0, cy = 0, area = 0; const pts = parcel.points; for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) { const cross = pts[i][0] * pts[j][1] - pts[j][0] * pts[i][1]; area += cross; cx += (pts[i][0] + pts[j][0]) * cross; cy += (pts[i][1] + pts[j][1]) * cross; } area *= 0.5; if (Math.abs(area) > 0.001) { cx /= (6 * area); cy /= (6 * area); parts.push('<text x="' + cx * scale + '" y="' + cy * scale + '" text-anchor="middle" dominant-baseline="middle" font-family="IBM Plex Sans, system-ui, sans-serif" font-size="' + (14 * scale / 512) + '" fill="' + COLORS.label + '" font-weight="500" opacity="0.8">' + esc(parcel.regionName) + '</text>'); } } }
}

function renderCity(tile, scale, parts, visibleIds, closed) {
  if (tile.parcels) for (const parcel of tile.parcels) { if (!isVisible(parcel.id, visibleIds)) continue; if (parcel.type === 'water' || parcel.water) { const path = parcel.points.map((p, i) => (i === 0 ? 'M' : 'L') + ' ' + p[0] * scale + ' ' + p[1] * scale).join(' ') + ' Z'; parts.push('<path d="' + esc(path) + '" fill="' + COLORS.waterDeep + '" data-id="' + esc(parcel.id) + '"/>'); } }
  if (tile.parcels) for (const parcel of tile.parcels) { if (!isVisible(parcel.id, visibleIds)) continue; if (parcel.type === 'park') { const path = parcel.points.map((p, i) => (i === 0 ? 'M' : 'L') + ' ' + p[0] * scale + ' ' + p[1] * scale).join(' ') + ' Z'; parts.push('<path d="' + esc(path) + '" fill="' + COLORS.park + '" data-id="' + esc(parcel.id) + '"/>'); if (parcel.name) { let cx = 0, cy = 0, area = 0; const pts = parcel.points; for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) { const cross = pts[i][0] * pts[j][1] - pts[j][0] * pts[i][1]; area += cross; cx += (pts[i][0] + pts[j][0]) * cross; cy += (pts[i][1] + pts[j][1]) * cross; } area *= 0.5; if (Math.abs(area) > 0.001) { cx /= (6 * area); cy /= (6 * area); parts.push('<text x="' + cx * scale + '" y="' + cy * scale + '" text-anchor="middle" dominant-baseline="middle" font-family="IBM Plex Sans, system-ui, sans-serif" font-size="' + (11 * scale / 512) + '" fill="' + COLORS.labelDim + '" font-style="italic">' + esc(parcel.name) + '</text>'); } } } }
  if (tile.streets) for (const street of tile.streets) { if (!isVisible(street.id, visibleIds)) continue; if (street.class === 'arterial' || street.class === 'freeway') { const pts = simplifyPolyline(street.pts, 2); const width = street.class === 'freeway' ? 3 : 2; const color = street.class === 'freeway' ? COLORS.freeway : COLORS.arterial; const path = pts.map((p, i) => (i === 0 ? 'M' : 'L') + ' ' + p[0] * scale + ' ' + p[1] * scale).join(' '); parts.push('<path d="' + esc(path) + '" stroke="' + color + '" stroke-width="' + (width * scale / 512) + '" fill="none" stroke-linecap="round" stroke-linejoin="round" data-id="' + esc(street.id) + '"/>'); } }
  if (tile.buildings) for (const bldg of tile.buildings) { if (!isVisible(bldg.id, visibleIds)) continue; if (['hospital', 'government', 'landmark', 'ems', 'transit'].includes(bldg.type)) { const x = bldg.x * scale, y = bldg.y * scale, w = bldg.w * scale, h = bldg.h * scale; const fill = isClosed(bldg.id, closed) ? COLORS.buildingClosed : COLORS.building; parts.push('<rect x="' + x + '" y="' + y + '" width="' + w + '" height="' + h + '" fill="' + fill + '" rx="1" data-id="' + esc(bldg.id) + '"/>'); if (bldg.name) parts.push('<text x="' + (x + w / 2) + '" y="' + (y - 4) + '" text-anchor="middle" font-family="IBM Plex Sans, system-ui, sans-serif" font-size="' + (9 * scale / 512) + '" fill="' + COLORS.label + '" font-weight="500">' + esc(bldg.name) + '</text>'); } }
  if (tile.parcels) for (const parcel of tile.parcels) { if (!isVisible(parcel.id, visibleIds)) continue; if (parcel.municipality && parcel.points.length >= 3) { let cx = 0, cy = 0, area = 0; const pts = parcel.points; for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) { const cross = pts[i][0] * pts[j][1] - pts[j][0] * pts[i][1]; area += cross; cx += (pts[i][0] + pts[j][0]) * cross; cy += (pts[i][1] + pts[j][1]) * cross; } area *= 0.5; if (Math.abs(area) > 0.001) { cx /= (6 * area); cy /= (6 * area); parts.push('<text x="' + cx * scale + '" y="' + cy * scale + '" text-anchor="middle" dominant-baseline="middle" font-family="IBM Plex Sans, system-ui, sans-serif" font-size="' + (12 * scale / 512) + '" fill="' + COLORS.label + '" font-weight="600">' + esc(parcel.municipality) + '</text>'); } } }
}

function renderDistrict(tile, scale, parts, visibleIds, closed, layers) {
  if (tile.parcels) for (const parcel of tile.parcels) { if (!isVisible(parcel.id, visibleIds)) continue; if (parcel.type === 'water' || parcel.water) { const path = parcel.points.map((p, i) => (i === 0 ? 'M' : 'L') + ' ' + p[0] * scale + ' ' + p[1] * scale).join(' ') + ' Z'; parts.push('<path d="' + esc(path) + '" fill="' + COLORS.waterDeep + '" data-id="' + esc(parcel.id) + '"/>'); } }
  if (tile.parcels) for (const parcel of tile.parcels) { if (!isVisible(parcel.id, visibleIds)) continue; if (parcel.type === 'park') { const path = parcel.points.map((p, i) => (i === 0 ? 'M' : 'L') + ' ' + p[0] * scale + ' ' + p[1] * scale).join(' ') + ' Z'; parts.push('<path d="' + esc(path) + '" fill="' + COLORS.park + '" data-id="' + esc(parcel.id) + '"/>'); if (parcel.name) { let cx = 0, cy = 0, area = 0; const pts = parcel.points; for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) { const cross = pts[i][0] * pts[j][1] - pts[j][0] * pts[i][1]; area += cross; cx += (pts[i][0] + pts[j][0]) * cross; cy += (pts[i][1] + pts[j][1]) * cross; } area *= 0.5; if (Math.abs(area) > 0.001) { cx /= (6 * area); cy /= (6 * area); parts.push('<text x="' + cx * scale + '" y="' + cy * scale + '" text-anchor="middle" dominant-baseline="middle" font-family="IBM Plex Sans, system-ui, sans-serif" font-size="' + (10 * scale / 512) + '" fill="' + COLORS.labelDim + '" font-style="italic">' + esc(parcel.name) + '</text>'); } } } }
  if (tile.streets) for (const street of tile.streets) { if (!isVisible(street.id, visibleIds)) continue; const pts = simplifyPolyline(street.pts, 1); let width, color; if (street.class === 'freeway') { width = 3; color = COLORS.freeway; } else if (street.class === 'arterial') { width = 2; color = COLORS.arterial; } else { width = 1; color = COLORS.street; } const path = pts.map((p, i) => (i === 0 ? 'M' : 'L') + ' ' + p[0] * scale + ' ' + p[1] * scale).join(' '); parts.push('<path d="' + esc(path) + '" stroke="' + color + '" stroke-width="' + (width * scale / 512) + '" fill="none" stroke-linecap="round" stroke-linejoin="round" data-id="' + esc(street.id) + '"/>'); if (street.name && (street.class === 'arterial' || street.class === 'collector')) { const mid = pts[Math.floor(pts.length / 2)]; parts.push('<text x="' + mid[0] * scale + '" y="' + (mid[1] * scale - 4) + '" text-anchor="middle" font-family="IBM Plex Sans, system-ui, sans-serif" font-size="' + (8 * scale / 512) + '" fill="' + COLORS.labelDim + '">' + esc(street.name) + '</text>'); } }
  if (tile.buildings) for (const bldg of tile.buildings) { if (!isVisible(bldg.id, visibleIds)) continue; const x = bldg.x * scale, y = bldg.y * scale, w = bldg.w * scale, h = bldg.h * scale; const fill = isClosed(bldg.id, closed) ? COLORS.buildingClosed : COLORS.building; parts.push('<rect x="' + x + '" y="' + y + '" width="' + w + '" height="' + h + '" fill="' + fill + '" rx="1" data-id="' + esc(bldg.id) + '"/>'); if (bldg.name) parts.push('<text x="' + (x + w / 2) + '" y="' + (y - 3) + '" text-anchor="middle" font-family="IBM Plex Sans, system-ui, sans-serif" font-size="' + (8 * scale / 512) + '" fill="' + COLORS.label + '">' + esc(bldg.name) + '</text>'); if (['hospital', 'ems', 'transit', 'government'].includes(bldg.type)) { const icon = bldg.type === 'hospital' ? 'H' : bldg.type === 'ems' ? 'E' : bldg.type === 'transit' ? 'T' : 'G'; const iconColor = COLORS[bldg.type === 'hospital' ? 'hospital' : bldg.type === 'ems' ? 'ems' : bldg.type === 'transit' ? 'transit' : 'label']; parts.push('<text x="' + (x + 4) + '" y="' + (y + 10) + '" font-family="IBM Plex Mono, monospace" font-size="' + (7 * scale / 512) + '" fill="' + iconColor + '" font-weight="600">' + icon + '</text>'); } }
  if (layers.transit && tile.transitStops) for (const stop of tile.transitStops) { if (!isVisible(stop.id, visibleIds)) continue; const x = stop.x * scale, y = stop.y * scale; parts.push('<circle cx="' + x + '" cy="' + y + '" r="' + (4 * scale / 512) + '" fill="' + COLORS.transit + '" data-id="' + esc(stop.id) + '"/>'); }
  if (layers.ems && tile.emsPosts) for (const post of tile.emsPosts) { if (!isVisible(post.id, visibleIds)) continue; const x = post.x * scale, y = post.y * scale; parts.push('<rect x="' + (x - 3) + '" y="' + (y - 3) + '" width="6" height="6" fill="' + COLORS.ems + '" transform="rotate(45 ' + x + ' ' + y + ')" data-id="' + esc(post.id) + '"/>'); }
  if (layers.hospitals && tile.buildings) for (const bldg of tile.buildings) { if (!isVisible(bldg.id, visibleIds)) continue; if (bldg.type === 'hospital') { const x = (bldg.x + bldg.w / 2) * scale, y = (bldg.y + bldg.h / 2) * scale; parts.push('<circle cx="' + x + '" cy="' + y + '" r="' + (10 * scale / 512) + '" stroke="' + COLORS.hospital + '" stroke-width="2" fill="none" data-id="' + esc(bldg.id) + '"/>'); } }
}

function renderBuilding(tile, scale, parts, visibleIds, closed, layers) {
  if (tile.parcels) for (const parcel of tile.parcels) { if (!isVisible(parcel.id, visibleIds)) continue; if (parcel.type === 'water' || parcel.water) { const path = parcel.points.map((p, i) => (i === 0 ? 'M' : 'L') + ' ' + p[0] * scale + ' ' + p[1] * scale).join(' ') + ' Z'; parts.push('<path d="' + esc(path) + '" fill="' + COLORS.waterDeep + '" data-id="' + esc(parcel.id) + '"/>'); } }
  if (tile.parcels) for (const parcel of tile.parcels) { if (!isVisible(parcel.id, visibleIds)) continue; if (parcel.type === 'park') { const path = parcel.points.map((p, i) => (i === 0 ? 'M' : 'L') + ' ' + p[0] * scale + ' ' + p[1] * scale).join(' ') + ' Z'; parts.push('<path d="' + esc(path) + '" fill="' + COLORS.parkLight + '" data-id="' + esc(parcel.id) + '"/>'); if (parcel.name) { let cx = 0, cy = 0, area = 0; const pts = parcel.points; for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) { const cross = pts[i][0] * pts[j][1] - pts[j][0] * pts[i][1]; area += cross; cx += (pts[i][0] + pts[j][0]) * cross; cy += (pts[i][1] + pts[j][1]) * cross; } area *= 0.5; if (Math.abs(area) > 0.001) { cx /= (6 * area); cy /= (6 * area); parts.push('<text x="' + cx * scale + '" y="' + cy * scale + '" text-anchor="middle" dominant-baseline="middle" font-family="IBM Plex Sans, system-ui, sans-serif" font-size="' + (10 * scale / 512) + '" fill="' + COLORS.labelDim + '" font-style="italic">' + esc(parcel.name) + '</text>'); } } } }
  if (tile.streets) for (const street of tile.streets) { if (!isVisible(street.id, visibleIds)) continue; const pts = street.pts; let width, color; if (street.class === 'freeway') { width = 3; color = COLORS.freeway; } else if (street.class === 'arterial') { width = 2; color = COLORS.arterial; } else { width = 1; color = COLORS.street; } const path = pts.map((p, i) => (i === 0 ? 'M' : 'L') + ' ' + p[0] * scale + ' ' + p[1] * scale).join(' '); parts.push('<path d="' + esc(path) + '" stroke="' + color + '" stroke-width="' + (width * scale / 512) + '" fill="none" stroke-linecap="round" stroke-linejoin="round" data-id="' + esc(street.id) + '"/>'); if (street.name) { const mid = pts[Math.floor(pts.length / 2)]; parts.push('<text x="' + mid[0] * scale + '" y="' + (mid[1] * scale - 3) + '" text-anchor="middle" font-family="IBM Plex Sans, system-ui, sans-serif" font-size="' + (7 * scale / 512) + '" fill="' + COLORS.labelDim + '">' + esc(street.name) + '</text>'); } }
  if (tile.buildings) for (const bldg of tile.buildings) { if (!isVisible(bldg.id, visibleIds)) continue; const x = bldg.x * scale, y = bldg.y * scale, w = bldg.w * scale, h = bldg.h * scale; const fill = isClosed(bldg.id, closed) ? COLORS.buildingClosed : COLORS.building; const stroke = isClosed(bldg.id, closed) ? COLORS.closed : 'none'; parts.push('<rect x="' + x + '" y="' + y + '" width="' + w + '" height="' + h + '" fill="' + fill + '" rx="1" stroke="' + stroke + '" stroke-width="1.5" data-id="' + esc(bldg.id) + '"/>'); if (bldg.name) parts.push('<text x="' + (x + w / 2) + '" y="' + (y - 4) + '" text-anchor="middle" font-family="IBM Plex Sans, system-ui, sans-serif" font-size="' + (9 * scale / 512) + '" fill="' + COLORS.labelBright + '" font-weight="500">' + esc(bldg.name) + '</text>'); if (bldg.address) { const addr = formatAddress(bldg.address); parts.push('<text x="' + (x + w / 2) + '" y="' + (y + h + 14) + '" text-anchor="middle" font-family="IBM Plex Mono, monospace" font-size="' + (7 * scale / 512) + '" fill="' + COLORS.labelDim + '">' + esc(addr) + '</text>'); } if (['hospital', 'ems', 'transit', 'government', 'commercial', 'residential'].includes(bldg.type)) { const badgeColor = COLORS[bldg.type] || COLORS.labelDim; const badgeText = bldg.type.slice(0, 3).toUpperCase(); parts.push('<rect x="' + (x + 2) + '" y="' + (y + 2) + '" width="' + (24 * scale / 512) + '" height="' + (12 * scale / 512) + '" fill="' + badgeColor + '" rx="2" opacity="0.9"/>'); parts.push('<text x="' + (x + 14 * scale / 512) + '" y="' + (y + 10 * scale / 512) + '" text-anchor="middle" dominant-baseline="middle" font-family="IBM Plex Mono, monospace" font-size="' + (6 * scale / 512) + '" fill="#0b0f12" font-weight="600">' + esc(badgeText) + '</text>'); } if (bldg.entrances) for (const entrance of bldg.entrances) { const ex = (bldg.x + entrance.x) * scale, ey = (bldg.y + entrance.y) * scale; parts.push('<circle cx="' + ex + '" cy="' + ey + '" r="' + (3 * scale / 512) + '" fill="' + COLORS.here + '" data-id="' + esc(bldg.id) + '-entrance"/>'); } if (bldg.hours) { const openNow = bldg.openNow !== false; parts.push('<circle cx="' + (x + w - 6) + '" cy="' + (y + 6) + '" r="' + (4 * scale / 512) + '" fill="' + (openNow ? COLORS.ems : COLORS.closed) + '" data-id="' + esc(bldg.id) + '-open"/>'); } }
  if (layers.transit && tile.transitStops) for (const stop of tile.transitStops) { if (!isVisible(stop.id, visibleIds)) continue; const x = stop.x * scale, y = stop.y * scale; parts.push('<circle cx="' + x + '" cy="' + y + '" r="' + (5 * scale / 512) + '" fill="' + COLORS.transit + '" data-id="' + esc(stop.id) + '"/>'); if (stop.name) parts.push('<text x="' + x + '" y="' + (y - 8) + '" text-anchor="middle" font-family="IBM Plex Sans, system-ui, sans-serif" font-size="' + (7 * scale / 512) + '" fill="' + COLORS.transit + '">' + esc(stop.name) + '</text>'); }
  if (layers.ems && tile.emsPosts) for (const post of tile.emsPosts) { if (!isVisible(post.id, visibleIds)) continue; const x = post.x * scale, y = post.y * scale; parts.push('<rect x="' + (x - 4) + '" y="' + (y - 4) + '" width="8" height="8" fill="' + COLORS.ems + '" transform="rotate(45 ' + x + ' ' + y + ')" data-id="' + esc(post.id) + '"/>'); if (post.name) parts.push('<text x="' + x + '" y="' + (y - 10) + '" text-anchor="middle" font-family="IBM Plex Sans, system-ui, sans-serif" font-size="' + (7 * scale / 512) + '" fill="' + COLORS.ems + '">' + esc(post.name) + '</text>'); }
  if (layers.traffic && tile.trafficSegments) for (const seg of tile.trafficSegments) { if (!isVisible(seg.id, visibleIds)) continue; const pts = seg.pts; const path = pts.map((p, i) => (i === 0 ? 'M' : 'L') + ' ' + p[0] * scale + ' ' + p[1] * scale).join(' '); const severity = seg.severity || 1; const color = severity >= 3 ? COLORS.traffic : severity >= 2 ? COLORS.amber : COLORS.hr; parts.push('<path d="' + esc(path) + '" stroke="' + color + '" stroke-width="' + ((2 + severity) * scale / 512) + '" fill="none" stroke-linecap="round" opacity="0.7" data-id="' + esc(seg.id) + '"/>'); }
  if (layers.hospitals && tile.buildings) for (const bldg of tile.buildings) { if (!isVisible(bldg.id, visibleIds)) continue; if (bldg.type === 'hospital') { const x = (bldg.x + bldg.w / 2) * scale, y = (bldg.y + bldg.h / 2) * scale; parts.push('<circle cx="' + x + '" cy="' + y + '" r="' + (12 * scale / 512) + '" stroke="' + COLORS.hospital + '" stroke-width="2" fill="none" data-id="' + esc(bldg.id) + '"/>'); parts.push('<text x="' + x + '" y="' + (y + 16 * scale / 512) + '" text-anchor="middle" font-family="IBM Plex Mono, monospace" font-size="' + (7 * scale / 512) + '" fill="' + COLORS.hospital + '">ER</text>'); } }
}

function renderRoute(route, scale, parts) {
  if (!route || route.length < 2) return;
  const pts = route.map(p => [(p.tx * 1 + p.x) * scale, (p.ty * 1 + p.y) * scale]);
  const path = pts.map((p, i) => (i === 0 ? 'M' : 'L') + ' ' + p[0] + ' ' + p[1]).join(' ');
  parts.push('<path d="' + esc(path) + '" stroke="' + COLORS.route + '" stroke-width="' + (3 * scale / 512) + '" fill="none" stroke-linecap="round" stroke-linejoin="round" stroke-dasharray="8,4" filter="drop-shadow(0 0 6px ' + COLORS.routeGlow + ')" data-layer="route"/>');
  if (pts.length > 0) { parts.push('<circle cx="' + pts[0][0] + '" cy="' + pts[0][1] + '" r="' + (6 * scale / 512) + '" fill="' + COLORS.route + '" stroke="#0b0f12" stroke-width="2"/>'); parts.push('<text x="' + pts[0][0] + '" y="' + (pts[0][1] - 10) + '" text-anchor="middle" font-family="IBM Plex Mono, monospace" font-size="' + (8 * scale / 512) + '" fill="' + COLORS.route + '">Start</text>'); }
  if (pts.length > 1) { const end = pts[pts.length - 1]; parts.push('<circle cx="' + end[0] + '" cy="' + end[1] + '" r="' + (6 * scale / 512) + '" fill="' + COLORS.route + '" stroke="#0b0f12" stroke-width="2"/>'); parts.push('<text x="' + end[0] + '" y="' + (end[1] - 10) + '" text-anchor="middle" font-family="IBM Plex Mono, monospace" font-size="' + (8 * scale / 512) + '" fill="' + COLORS.route + '">End</text>'); }
}

export function viewportSvg(tiles, zoomLevel, opts = {}) {
  const tileSize = TILE_SIZE;
  const cols = Math.max(...tiles.map(t => t.tx)) + 1;
  const rows = Math.max(...tiles.map(t => t.ty)) + 1;
  const minTx = Math.min(...tiles.map(t => t.tx));
  const minTy = Math.min(...tiles.map(t => t.ty));
  const width = (cols - minTx) * tileSize;
  const height = (rows - minTy) * tileSize;
  const parts = [];
  parts.push('<svg xmlns="http://www.w3.org/2000/svg" width="' + width + '" height="' + height + '" viewBox="0 0 ' + width + ' ' + height + '">');
  for (let tx = minTx; tx < cols; tx++) for (let ty = minTy; ty < rows; ty++) { const x = (tx - minTx) * tileSize, y = (ty - minTy) * tileSize; parts.push('<rect x="' + x + '" y="' + y + '" width="' + tileSize + '" height="' + tileSize + '" fill="none" stroke="' + COLORS.grid + '" stroke-width="0.5"/>'); }
  for (const { tx, ty, tileData } of tiles) { const x = (tx - minTx) * tileSize, y = (ty - minTy) * tileSize; const tileSvgStr = tileSvg(tileData, zoomLevel, opts); const inner = tileSvgStr.replace(/^<svg[^>]*>/, '').replace(/<\/svg>$/, ''); parts.push('<g transform="translate(' + x + ', ' + y + ')">' + inner + '</g>'); }
  parts.push('</svg>');
  return parts.join('');
}

export function estimateSvgSize(svg) { return new TextEncoder().encode(svg).length; }

export function checkLabelOverlap(svg, tolerance = 2) {
  const textMatches = svg.match(/<text[^>]*x="([^"]*)"[^>]*y="([^"]*)"[^>]*>([^<]*)<\/text>/g);
  if (!textMatches) return { overlaps: 0, total: 0 };
  const boxes = [];
  for (const match of textMatches) { const xMatch = match.match(/x="([^"]*)"/); const yMatch = match.match(/y="([^"]*)"/); const contentMatch = match.match(/>([^<]*)<\//); if (xMatch && yMatch && contentMatch) { const x = parseFloat(xMatch[1]); const y = parseFloat(yMatch[1]); const text = contentMatch[1]; const fontSizeMatch = match.match(/font-size="([^"]*)"/); const fontSize = fontSizeMatch ? parseFloat(fontSizeMatch[1]) : 10; const width = text.length * fontSize * 0.6; const height = fontSize * 1.2; boxes.push({ x, y, width, height, text }); } }
  let overlaps = 0;
  for (let i = 0; i < boxes.length; i++) for (let j = i + 1; j < boxes.length; j++) { const a = boxes[i], b = boxes[j]; const dx = Math.abs(a.x - b.x) - (a.width + b.width) / 2; const dy = Math.abs(a.y - b.y) - (a.height + b.height) / 2; if (dx < tolerance && dy < tolerance) overlaps++; }
  return { overlaps, total: boxes.length };
}

export { isVisible, isClosed };
