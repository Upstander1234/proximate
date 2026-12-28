// detailMesh.js: turn building pieces (./facades.js) into vertex lists, one list per material,
// ready to become a single mesh each. No Babylon objects here, so it runs in Node too.
//
// A piece is in a building's local frame (x across the width, z across the depth, y up; the
// same frame as ./interiors.js) and is one of:
//   { k, c, b: [x0, x1, y0, y1, z0, z1], r?: { axis: "x" | "z", a, o: [x, y, z] }, cull? }  a box, optionally
//      turned by `a` radians about a line along local `axis` through `o` (a > 0 lifts +x for axis z,
//      +z for axis x), and `cull` the index of one face to leave out (+z, -z, +x, -x, +y, -y);
//   { k, c, cyl: [cx, cz, r, y0, y1], n? }   an upright prism of n sides (8 by default), capped;
//   { k, c, cone: [cx, cz, r, y0, y1], n? }  a cone, base at y0;
//   { k, c, tris: [[x, y, z] x 3, ...], in: [x, y, z], slope? }  flat triangles, faced away from `in`;
//   { k, c, mesh: { p, n, uv, shade, i } }  a ready mesh (./trees.js): flat lists of positions,
//      normals and uvs, a brightness per vertex that multiplies `c`, and triangle indices. Each
//      triangle is faced along its own vertex normals.
// k names the material; c is its color as "#rrggbb" (sRGB), stored per vertex (linear).
// UVs are in meters, as buildWorld's worldUVs makes them (box mapping on the world axes); a `slope`
// piece (a roof) is mapped in its own plane instead, rows along the eaves, so shingles run level.
const BOX = (() => {
  // The unit box, wound as Babylon's CreateBoxVertexData winds it: for every front face
  // cross(b - a, c - a) . n < 0 (checked against Babylon 9).
  const faces = [[0, 0, 1], [0, 0, -1], [1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0]];
  const pos = [], nor = [], ind = [];
  for (const n of faces) {
    const [ax, ay, az] = n;
    // two axes spanning the face
    const u = ax ? [0, 1, 0] : [1, 0, 0], v = [ay * u[2] - az * u[1], az * u[0] - ax * u[2], ax * u[1] - ay * u[0]];
    const base = pos.length / 3;
    for (const [su, sv] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) {
      pos.push(0.5 * (ax + su * u[0] + sv * v[0]), 0.5 * (ay + su * u[1] + sv * v[1]), 0.5 * (az + su * u[2] + sv * v[2]));
      nor.push(ax, ay, az);
    }
    ind.push(...orient([base, base + 1, base + 2], pos, n), ...orient([base, base + 2, base + 3], pos, n));
  }
  return { pos, nor, ind };
})();

/** The triangle's three indices ordered so it faces along n in Babylon's convention. */
function orient([i, j, k], pos, n) {
  const a = [pos[3 * i], pos[3 * i + 1], pos[3 * i + 2]], b = [pos[3 * j], pos[3 * j + 1], pos[3 * j + 2]], c = [pos[3 * k], pos[3 * k + 1], pos[3 * k + 2]];
  const e1 = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], e2 = [c[0] - a[0], c[1] - a[1], c[2] - a[2]];
  const cr = [e1[1] * e2[2] - e1[2] * e2[1], e1[2] * e2[0] - e1[0] * e2[2], e1[0] * e2[1] - e1[1] * e2[0]];
  return cr[0] * n[0] + cr[1] * n[1] + cr[2] * n[2] < 0 ? [i, j, k] : [i, k, j];
}

const lin = (v) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4);
const colorCache = new Map();
/** "#rrggbb" (sRGB) -> [r, g, b] linear, as Color3.FromHexString(h).toLinearSpace() gives. */
export function linearColor(hex) {
  let c = colorCache.get(hex);
  if (!c) colorCache.set(hex, c = [1, 3, 5].map((i) => lin(parseInt(hex.slice(i, i + 2), 16) / 255)));
  return c;
}

/**
 * Lists of vertices by bucket (material and map tile). `bucketOf(key, worldX, worldZ)` names the
 * bucket; `tint(key, rgb)` may change a color on its way in (a textured surface's palette blend).
 */
export function makeBatch(bucketOf = (k) => k, tint = null) {
  const lists = new Map();
  const list = (k, wx, wz) => {
    const b = bucketOf(k, wx, wz);
    let l = lists.get(b);
    if (!l) lists.set(b, l = { key: k, positions: [], normals: [], colors: [], uvs: [], indices: [] });
    return l;
  };
  /** Add pieces of one building: pos {x, y} on the map, rotY as buildWorld turns the building. */
  function add(pieces, pos, rotY) {
    const cs = Math.cos(rotY), sn = Math.sin(rotY);
    const X = (x, z) => pos.x + x * cs + z * sn, Z = (x, z) => pos.y - x * sn + z * cs;
    for (const p of pieces) {
      const l = list(p.k, pos.x, pos.y);
      let rgb = linearColor(p.c ?? "#FFFFFF");
      if (tint) rgb = tint(p.k, rgb);
      const put = (lx, ly, lz, nx, ny, nz) => {
        const wx = X(lx, lz), wz = Z(lx, lz), mx = nx * cs + nz * sn, mz = -nx * sn + nz * cs;
        l.positions.push(wx, ly, wz);
        l.normals.push(mx, ny, mz);
        l.colors.push(rgb[0], rgb[1], rgb[2], 1);
        const ax = Math.abs(mx), ay = Math.abs(ny), az = Math.abs(mz);
        if (p.slope) {
          // Along the eave (level, across the slope) and up the slope.
          const L = Math.hypot(mx, mz) || 1, tx = -mz / L, tz = mx / L;
          const bx = ny * tz, by = mz * tx - mx * tz, bz = -ny * tx;
          l.uvs.push(wx * tx + wz * tz, wx * bx + ly * by + wz * bz);
        } else if (ay >= ax && ay >= az) l.uvs.push(wx, wz);
        else if (ax >= az) l.uvs.push(wz, ly);
        else l.uvs.push(wx, ly);
      };
      if (p.b) {
        const [x0, x1, y0, y1, z0, z1] = p.b, cx = (x0 + x1) / 2, cy = (y0 + y1) / 2, cz = (z0 + z1) / 2, w = x1 - x0, h = y1 - y0, d = z1 - z0;
        const base = l.positions.length / 3;
        const r = p.r, ca = r ? Math.cos(r.a) : 1, sa = r ? Math.sin(r.a) : 0;
        const skip = p.cull ?? -1; // one face that cannot be seen (against a wall)
        for (let i = 0; i < BOX.pos.length; i += 3) {
          if (Math.floor(i / 12) === skip) continue;
          let x = cx + BOX.pos[i] * w, y = cy + BOX.pos[i + 1] * h, z = cz + BOX.pos[i + 2] * d;
          let nx = BOX.nor[i], ny = BOX.nor[i + 1], nz = BOX.nor[i + 2];
          if (r) {
            if (r.axis === "z") {
              const u = x - r.o[0], v = y - r.o[1];
              x = r.o[0] + u * ca - v * sa; y = r.o[1] + u * sa + v * ca;
              [nx, ny] = [nx * ca - ny * sa, nx * sa + ny * ca];
            } else {
              const u = z - r.o[2], v = y - r.o[1];
              z = r.o[2] + u * ca - v * sa; y = r.o[1] + u * sa + v * ca;
              [nz, ny] = [nz * ca - ny * sa, nz * sa + ny * ca];
            }
          }
          put(x, y, z, nx, ny, nz);
        }
        for (let f = 0; f < 6; f++) {
          if (f === skip) continue;
          const shift = skip >= 0 && f > skip ? 4 : 0; // vertices after the skipped face moved up
          for (let t = 0; t < 6; t++) l.indices.push(base + BOX.ind[f * 6 + t] - shift);
        }
      } else if (p.cyl || p.cone) {
        const [cx, cz, rad, y0, y1] = p.cyl ?? p.cone, n = p.n ?? 8, cone = !!p.cone;
        const ring = (k) => [cx + rad * Math.cos((2 * Math.PI * k) / n), cz + rad * Math.sin((2 * Math.PI * k) / n)];
        const tri = (a, b, c, nn) => {
          const base = l.positions.length / 3, tmp = [...a, ...b, ...c];
          for (const q of [a, b, c]) put(q[0], q[1], q[2], ...nn);
          for (const i of orient([0, 1, 2], tmp, nn)) l.indices.push(base + i);
        };
        const slope = cone ? rad / (y1 - y0) : 0;
        for (let k = 0; k < n; k++) {
          const [ax, az] = ring(k), [bx, bz] = ring(k + 1), mid = (Math.PI * (2 * k + 1)) / n;
          const nn = norm([Math.cos(mid), slope, Math.sin(mid)]);
          if (cone) tri([ax, y0, az], [bx, y0, bz], [cx, y1, cz], nn);
          else { tri([ax, y0, az], [bx, y0, bz], [bx, y1, bz], nn); tri([ax, y0, az], [bx, y1, bz], [ax, y1, az], nn); }
          tri([ax, y0, az], [cx, y0, cz], [bx, y0, bz], [0, -1, 0]);
          if (!cone) tri([ax, y1, az], [bx, y1, bz], [cx, y1, cz], [0, 1, 0]);
        }
      } else if (p.mesh) {
        const g = p.mesh, base = l.positions.length / 3;
        for (let v = 0; v < g.shade.length; v++) {
          const lx = g.p[3 * v], lz = g.p[3 * v + 2], nx = g.n[3 * v], nz = g.n[3 * v + 2], k = g.shade[v];
          l.positions.push(X(lx, lz), g.p[3 * v + 1], Z(lx, lz));
          l.normals.push(nx * cs + nz * sn, g.n[3 * v + 1], -nx * sn + nz * cs);
          l.colors.push(rgb[0] * k, rgb[1] * k, rgb[2] * k, 1);
          l.uvs.push(g.uv[2 * v], g.uv[2 * v + 1]);
        }
        for (let t = 0; t < g.i.length; t += 3) {
          const tri = [g.i[t], g.i[t + 1], g.i[t + 2]];
          const nn = [0, 1, 2].map((a) => tri.reduce((s, v) => s + g.n[3 * v + a], 0));
          const pts = tri.flatMap((v) => [g.p[3 * v], g.p[3 * v + 1], g.p[3 * v + 2]]);
          for (const i of orient([0, 1, 2], pts, nn)) l.indices.push(base + tri[i]);
        }
      } else if (p.tris) {
        const inside = p.in;
        for (let t = 0; t < p.tris.length; t += 3) {
          const a = p.tris[t], b = p.tris[t + 1], c = p.tris[t + 2];
          const e1 = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], e2 = [c[0] - a[0], c[1] - a[1], c[2] - a[2]];
          let nn = norm([e1[1] * e2[2] - e1[2] * e2[1], e1[2] * e2[0] - e1[0] * e2[2], e1[0] * e2[1] - e1[1] * e2[0]]);
          const g = [(a[0] + b[0] + c[0]) / 3 - inside[0], (a[1] + b[1] + c[1]) / 3 - inside[1], (a[2] + b[2] + c[2]) / 3 - inside[2]];
          if (nn[0] * g[0] + nn[1] * g[1] + nn[2] * g[2] < 0) nn = nn.map((v) => -v);
          const base = l.positions.length / 3, tmp = [...a, ...b, ...c];
          for (const q of [a, b, c]) put(q[0], q[1], q[2], ...nn);
          for (const i of orient([0, 1, 2], tmp, nn)) l.indices.push(base + i);
        }
      }
    }
  }
  return { add, lists, get vertices() { let n = 0; for (const l of lists.values()) n += l.positions.length / 3; return n; } };
}

function norm(v) { const L = Math.hypot(v[0], v[1], v[2]) || 1; return [v[0] / L, v[1] / L, v[2] / L]; }
