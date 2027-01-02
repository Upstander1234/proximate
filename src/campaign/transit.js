// transit.js: the metro and regional rail lines behind public transport travel.
// Pure coordinates and path lengths, no renderer and no game state, so Node can
// check that a transit trip follows a line and differs from walking or driving.
// Coordinates are the same kilometre grid as GEO in transport.js.

const cumulative = (stations) => {
  const out = [0];
  for (let i = 1; i < stations.length; i++) {
    out.push(out[i - 1] + Math.hypot(stations[i].x - stations[i - 1].x, stations[i].y - stations[i - 1].y));
  }
  return out;
};

const roadSpacing = (x, y, station) => 0.9 * (Math.abs(station.x - x) + Math.abs(station.y - y));

export const METRO_LINE = {
  id: "metro",
  name: "Northwood Metro",
  stations: [
    { id: "riverside", name: "Riverside", x: -0.5, y: 2.2 },
    { id: "campus", name: "Campus", x: 0.3, y: 0.3 },
    { id: "downtown", name: "Downtown", x: 2.1, y: -0.7 },
    { id: "eastside", name: "Eastside", x: 3.6, y: 2.2 },
    { id: "industrial", name: "Crosswind", x: 5.2, y: 0.0 },
  ],
};
METRO_LINE.cumulative = cumulative(METRO_LINE.stations);

export const TRAIN_LINE = {
  id: "train",
  name: "Northwood Regional Rail",
  stations: [
    { id: "riverside", name: "Riverside Station", x: -0.4, y: 2.6 },
    { id: "downtown", name: "Downtown Station", x: 2.4, y: -1.0 },
    { id: "campus", name: "Campus Station", x: 0.7, y: 0.2 },
    { id: "college", name: "College Station", x: 3.8, y: 2.3 },
    { id: "crosswind", name: "Crosswind Station", x: 5.4, y: -0.2 },
  ],
};
TRAIN_LINE.cumulative = cumulative(TRAIN_LINE.stations);

/** Nearest station on a line to a point, with the road distance to reach it. */
export function nearestStation(x, y, line) {
  let best = null;
  for (const station of line.stations) {
    const accessKm = roadSpacing(x, y, station);
    if (!best || accessKm < best.accessKm) best = { station, accessKm };
  }
  return best;
}

/**
 * A transit trip along one line: walk to the nearest station, ride the line
 * between the two stations, walk from the far station to the destination.
 * The ride length is the line's cumulative path distance, not a straight line.
 */
export function lineTrip(from, to, line) {
  const a = nearestStation(from.x, from.y, line);
  const b = nearestStation(to.x, to.y, line);
  const ai = line.stations.indexOf(a.station);
  const bi = line.stations.indexOf(b.station);
  const rideKm = Math.abs(line.cumulative[bi] - line.cumulative[ai]);
  const stops = Math.abs(bi - ai);
  return {
    line: line.id,
    fromStation: a.station,
    toStation: b.station,
    accessKm: a.accessKm + b.accessKm,
    rideKm,
    km: a.accessKm + rideKm + b.accessKm,
    stops,
  };
}
