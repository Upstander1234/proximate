// airwayAdjuncts.js: photoreal airway equipment (NPA, OPA, supraglottic airway,
// endotracheal tube, Macintosh laryngoscope, bag-valve mask). Geometry and PBR
// materials only. Spec: src/assets/equipment/airway_adjuncts.md.
//
// Every factory returns a TransformNode in meters:
//   origin = the seating point (nostril rim, or the plane of the incisors/lips),
//   +Z     = out of the patient's face (anterior),
//   +Y     = toward the crown (cephalad),
//   +X     = toward the patient's right.
// The part inside the patient runs along -Z and turns toward -Y.
//
// Parts are merged into one mesh per material class (matte, gloss, frosted,
// clear, metal, lamp, print), with the color stored per vertex.
import {
  Mesh, VertexData, TransformNode, Color3, Vector3, Matrix, Quaternion, VertexBuffer, PBRMaterial,
  RawCubeTexture, DynamicTexture, Constants, Material, Texture, CubeMapToSphericalPolynomialTools,
} from "@babylonjs/core";
import { needsUFlip, textFrame } from "./labelFrame.js";
import { bagGripOffset, bagSeamOffset, collarRidge } from "./bagGrip.js";

export const NPA_SIZES = { 28: { fr: 28, id: 6.0, od: 0.0093, len: 0.13 }, 30: { fr: 30, id: 7.0, od: 0.01, len: 0.14 }, 32: { fr: 32, id: 8.0, od: 0.0107, len: 0.15 } };
export const OPA_SIZES = { 3: { len: 0.09, color: "#E6C229" }, 4: { len: 0.1, color: "#C4281C" }, 5: { len: 0.11, color: "#E8761E" } };
export const SGA_SIZES = { 3: { kg: "30-60", scale: 0.9, color: "#E6C229" }, 4: { kg: "50-90", scale: 1, color: "#129B73" }, 5: { kg: "90+", scale: 1.1, color: "#E8761E" } };
export const ETT_SIZES = { 7: { od: 0.0096, len: 0.31 }, 7.5: { od: 0.0102, len: 0.32 }, 8: { od: 0.0109, len: 0.33 }, 8.5: { od: 0.0115, len: 0.33 } };
export const MAC_SIZES = { 3: { len: 0.13 }, 4: { len: 0.155 } };

// ---- environment and materials ------------------------------------------
/**
 * A small procedural room environment (warm floor, pale walls, bright ceiling,
 * two soft boxes), in linear HDR. Used by the airway materials when the scene
 * has no environmentTexture of its own, so they need no scene lights.
 */
export function airwayEnvironment(scene) {
  if (scene._airwayEnv) return scene._airwayEnv;
  const N = 64;
  const smooth01 = (a, b, x) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
  const radiance = (x, y, z) => {
    const l = Math.hypot(x, y, z); x /= l; y /= l; z /= l;
    const up = smooth01(-0.25, 0.1, y), ceil = smooth01(0.45, 0.95, y);
    const c = [0.14 + up * 0.36 + ceil * 0.5, 0.12 + up * 0.39 + ceil * 0.5, 0.10 + up * 0.43 + ceil * 0.5];
    for (const [dx, dy, dz, power, sharp] of [[0.45, 0.65, 0.6, 5.5, 0.9], [-0.8, 0.2, -0.3, 1.8, 0.86], [0.1, 0.25, -0.95, 1.2, 0.9]]) {
      const k = power * smooth01(sharp, sharp + 0.06, (x * dx + y * dy + z * dz) / Math.hypot(dx, dy, dz));
      c[0] += k; c[1] += k; c[2] += k;
    }
    return c;
  };
  // Faces in +X, -X, +Y, -Y, +Z, -Z order.
  const dirs = [(u, v) => [1, -v, -u], (u, v) => [-1, -v, u], (u, v) => [u, 1, v], (u, v) => [u, -1, -v], (u, v) => [u, -v, 1], (u, v) => [-u, -v, -1]];
  const faces = dirs.map((dir) => {
    const data = new Float32Array(N * N * 4);
    for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
      const c = radiance(...dir((i + 0.5) / N * 2 - 1, (j + 0.5) / N * 2 - 1));
      data.set([c[0], c[1], c[2], 1], (j * N + i) * 4);
    }
    return data;
  });
  const tex = new RawCubeTexture(scene, faces, N, Constants.TEXTUREFORMAT_RGBA, Constants.TEXTURETYPE_FLOAT, true, false, Texture.TRILINEAR_SAMPLINGMODE);
  tex.gammaSpace = false;
  const [right, left, up, down, front, back] = faces;
  tex.sphericalPolynomial = CubeMapToSphericalPolynomialTools.ConvertCubeMapToSphericalPolynomial({
    size: N, right, left, up, down, front, back, format: Constants.TEXTUREFORMAT_RGBA, type: Constants.TEXTURETYPE_FLOAT, gammaSpace: false,
  });
  scene._airwayEnv = tex;
  return tex;
}

// roughness, metallic, clear coat, translucent
const CLASSES = {
  matte: [0.45, 0, 0, false], gloss: [0.24, 0, 0.5, false], frost: [0.22, 0, 0.5, true], clear: [0.06, 0, 1, true],
  steel: [0.24, 1, 0, false], satin: [0.42, 1, 0, false], lamp: [0.2, 0, 0, false],
};

function material(scene, cls, print = null) {
  scene._airwayMats ??= new Map();
  const key = print ? print.name : `airway_${cls}`;
  let m = scene._airwayMats.get(key);
  if (m) return m;
  const [roughness, metallic, coat, translucent] = CLASSES[print ? "matte" : cls];
  m = new PBRMaterial(key, scene);
  m.albedoColor = Color3.White(); // per-vertex color carries the albedo
  m.roughness = roughness;
  m.metallic = metallic;
  if (!scene.environmentTexture) m.reflectionTexture = airwayEnvironment(scene);
  if (coat) { m.clearCoat.isEnabled = true; m.clearCoat.intensity = coat; m.clearCoat.roughness = 0.04; }
  m.backFaceCulling = false;
  m.twoSidedLighting = true;
  if (cls === "lamp") m.emissiveColor = new Color3(1, 0.86, 0.5);
  if (translucent || print) {
    // Thin walls: what is behind shows through by alpha; reflections stay at full strength.
    m.transparencyMode = Material.MATERIAL_ALPHABLEND;
    m.useRadianceOverAlpha = true;
    m.useSpecularOverAlpha = true;
    m.disableDepthWrite = true;
  }
  if (print) {
    m.albedoTexture = print;
    m.useAlphaFromAlbedoTexture = true;
    m.useRadianceOverAlpha = false;
    m.useSpecularOverAlpha = false;
    // Ink lies on a surface: pull it toward the eye so the two never fight.
    m.zOffset = -1;
    m.zOffsetUnits = -4;
  }
  scene._airwayMats.set(key, m);
  return m;
}

// ---- geometry builder ----------------------------------------------------
const V = (x, y, z) => new Vector3(x, y, z);
const rgb = (hex) => { const c = Color3.FromHexString(hex).toLinearSpace(); return [c.r, c.g, c.b]; };
/** Surface spec: color, roughness, alpha, metalness (-1 = lamp). */
const S = (color, r = 0.4, a = 1, m = 0) => ({
  c: rgb(color), a,
  cls: m < 0 ? "lamp" : m > 0 ? (r < 0.33 ? "steel" : "satin") : a < 0.6 ? "clear" : a < 1 ? "frost" : r < 0.36 ? "gloss" : "matte",
});

const ROW = 64, ATLAS_W = 1024, ATLAS_H = 2048;
const BAR = "\u2588";

class Builder {
  constructor(scene, name) {
    this.scene = scene;
    this.name = name;
    this.buckets = new Map();
    this.texts = [];
  }

  bucket(cls) {
    let b = this.buckets.get(cls);
    if (!b) this.buckets.set(cls, (b = { pos: [], nor: [], col: [], uv: [], idx: [] }));
    return b;
  }

  vert(b, p, n, s, u = 0, v = 0) {
    b.pos.push(p.x, p.y, p.z);
    b.nor.push(n.x, n.y, n.z);
    b.col.push(...s.c, s.a);
    b.uv.push(u, v);
    return b.pos.length / 3 - 1;
  }

  /**
   * A rows x cols grid of points; rows advance along the surface, cols go around
   * it counterclockwise, which makes the normals point outward. inward flips them
   * (inner wall). skip(i, j) cuts holes.
   */
  grid(P, spec, { wrap = true, skip = null, flat = false, inward = false } = {}) {
    const rows = P.length, cols = P[0].length, b = this.bucket(spec.cls), sign = inward ? -1 : 1;
    const J = (j) => (wrap ? (j + cols) % cols : Math.max(0, Math.min(cols - 1, j)));
    const I = (i) => Math.max(0, Math.min(rows - 1, i));
    const lastJ = wrap ? cols : cols - 1;
    if (flat) {
      for (let i = 0; i < rows - 1; i++) for (let j = 0; j < lastJ; j++) {
        const q = [P[i][j], P[i + 1][j], P[i + 1][J(j + 1)], P[i][J(j + 1)]];
        const n = Vector3.Cross(q[3].subtract(q[1]), q[2].subtract(q[0])).normalize().scale(sign);
        const k = q.map((p) => this.vert(b, p, n, spec));
        b.idx.push(k[0], k[1], k[2], k[0], k[2], k[3]);
      }
      return;
    }
    const base = b.pos.length / 3;
    for (let i = 0; i < rows; i++) for (let j = 0; j < cols; j++) {
      const du = P[I(i + 1)][j].subtract(P[I(i - 1)][j]);
      const dv = P[i][J(j + 1)].subtract(P[i][J(j - 1)]);
      let n = Vector3.Cross(dv, du);
      // A pole (all points of a ring coincide) takes the direction of the run into it.
      if (n.lengthSquared() < 1e-20) n = i === 0 ? du.scale(-1) : du;
      this.vert(b, P[i][j], n.normalize().scale(sign), spec);
    }
    for (let i = 0; i < rows - 1; i++) for (let j = 0; j < lastJ; j++) {
      if (skip?.(i, j)) continue;
      const a = base + i * cols + j, c = base + i * cols + J(j + 1), d = a + cols, e = c + cols;
      b.idx.push(a, d, c, c, d, e);
    }
  }

  /** Flat ring-shaped face between two loops of equal length (end of a hollow wall). */
  annulus(outer, inner, normal, spec) {
    const b = this.bucket(spec.cls), n = outer.length;
    const base = b.pos.length / 3;
    for (let j = 0; j < n; j++) { this.vert(b, outer[j], normal, spec); this.vert(b, inner[j], normal, spec); }
    for (let j = 0; j < n; j++) {
      const a = base + 2 * j, c = base + 2 * ((j + 1) % n);
      b.idx.push(a, c, a + 1, a + 1, c, c + 1);
    }
  }

  /**
   * Loft a cross-section along a path. shape(t, a) returns [x, y] in the section
   * frame (a = 0 toward the section's side axis, PI/2 toward its up axis). inner
   * makes a hollow wall with both ends closed by annuli; without it the ends are
   * solid caps. bevel slants the t = 0 end. hole(t, a) cuts the wall.
   */
  sweep(path, shape, spec, { inner = null, segs = 48, bevel = 0, hole = null, caps = true, innerSpec = spec, flat = false } = {}) {
    const fr = frames(path);
    const rings = (fn) => fr.map((f, i) => Array.from({ length: segs }, (_, j) => {
      const a = (j / segs) * Math.PI * 2, [x, y] = fn(f.t, a);
      let p = path[i].add(f.side.scale(x)).add(f.up.scale(y));
      if (i === 0 && bevel) p = p.add(f.tan.scale((1 + Math.cos(a)) * bevel * Math.abs(shape(0, 0)[0])));
      return p;
    }));
    const skip = hole ? (i, j) => hole((fr[i].t + fr[i + 1].t) / 2, ((j + 0.5) / segs) * Math.PI * 2) : null;
    const out = rings(shape);
    this.grid(out, spec, { skip, flat });
    const ends = [[0, fr[0].tan.scale(-1)], [path.length - 1, fr.at(-1).tan]];
    if (inner) {
      const ins = rings(inner);
      this.grid(ins, innerSpec, { skip, inward: true });
      if (caps) for (const [i, n] of ends) this.annulus(out[i], ins[i], n, spec);
    } else if (caps) {
      for (const [i, n] of ends) {
        const c = out[i].reduce((s, p) => s.add(p), Vector3.Zero()).scale(1 / segs);
        this.annulus(out[i], out[i].map(() => c), n, spec);
      }
    }
  }

  tube(path, r, spec, opts) { this.sweep(path, round(r), spec, { segs: 20, ...opts }); }

  /**
   * Solid of revolution: profile is [[h, r], ...] along the unit axis from base,
   * going out, up and back in. Corners sharper than 35 degrees stay crisp.
   * ridge(a, h) scales the radius.
   */
  lathe(base, axis, profile, spec, { segs = 64, ridge = null } = {}) {
    const d = axis.normalizeToNew();
    const e1 = Vector3.Cross(d, Math.abs(d.y) < 0.9 ? V(0, 1, 0) : V(1, 0, 0)).normalize(), e2 = Vector3.Cross(d, e1);
    const ring = ([h, r]) => Array.from({ length: segs }, (_, j) => {
      const a = (j / segs) * Math.PI * 2, q = r * (ridge ? ridge(a, h) : 1);
      return base.add(d.scale(h)).add(e1.scale(Math.cos(a) * q)).add(e2.scale(Math.sin(a) * q));
    });
    let run = [ring(profile[0])];
    for (let i = 1; i < profile.length; i++) {
      run.push(ring(profile[i]));
      const n = profile[i + 1];
      let sharp = !n;
      if (n) {
        const [h0, r0] = profile[i - 1], [h1, r1] = profile[i];
        let turn = Math.abs(Math.atan2(n[1] - r1, n[0] - h1) - Math.atan2(r1 - r0, h1 - h0));
        if (turn > Math.PI) turn = 2 * Math.PI - turn;
        sharp = turn > 0.6;
      }
      if (sharp) { this.grid(run, spec); run = [ring(profile[i])]; }
    }
  }

  /**
   * Print on a surface. at(u, v) returns a point for u, v in meters from the
   * text center; out is a rough outward direction. If the surface's U and V
   * axes face the wrong way round, U is flipped so the text reads the right way
   * round and stays upright (V is never flipped). h is the letter height in
   * meters. BAR prints a solid mark.
   */
  print(text, at, out, h, color = "#14181C") {
    let row = this.texts.indexOf(text);
    if (row < 0) { row = this.texts.length; this.texts.push(text); }
    const em = ROW * 0.72, pxPerM = (em * 0.72) / h;
    const wpx = text === BAR ? ROW : Math.min(ATLAS_W, Math.ceil(text.length * em * 0.62 + 8));
    const w = wpx / pxPerM, tall = ROW / pxPerM;
    const p0 = at(0, 0), du = at(h, 0).subtract(p0), dv = at(0, h).subtract(p0);
    const flipU = needsUFlip([du.x, du.y, du.z], [dv.x, dv.y, dv.z], [out.x, out.y, out.z]) ? -1 : 1;
    const s = { c: rgb(color), a: 1 }, b = this.bucket("print");
    const nx = 24, ny = 6, base = b.pos.length / 3;
    const v0 = 1 - ((row + 1) * ROW) / ATLAS_H;
    for (let i = 0; i <= nx; i++) for (let j = 0; j <= ny; j++) {
      const u = (i / nx - 0.5) * w * flipU, v = (j / ny - 0.5) * tall;
      this.vert(b, at(u, v), out.normalizeToNew(), s, (i / nx) * (wpx / ATLAS_W), v0 + (j / ny) * (ROW / ATLAS_H));
    }
    for (let i = 0; i < nx; i++) for (let j = 0; j < ny; j++) {
      const a = base + i * (ny + 1) + j, c = a + ny + 1;
      b.idx.push(a, c, a + 1, a + 1, c, c + 1);
    }
  }

  atlas() {
    const key = `airway_print_${this.texts.join("|")}`;
    this.scene._airwayPrint ??= new Map();
    let tex = this.scene._airwayPrint.get(key);
    if (tex) return tex;
    tex = new DynamicTexture(key, { width: ATLAS_W, height: ATLAS_H }, this.scene, true, Texture.TRILINEAR_SAMPLINGMODE);
    const ctx = tex.getContext();
    ctx.clearRect(0, 0, ATLAS_W, ATLAS_H);
    ctx.fillStyle = "#fff"; // tinted by the vertex color
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    this.texts.forEach((t, i) => {
      if (t === BAR) { ctx.fillRect(0, i * ROW + ROW * 0.1, ROW, ROW * 0.8); return; }
      ctx.font = `bold ${ROW * 0.72}px Arial, sans-serif`;
      const wpx = Math.min(ATLAS_W, Math.ceil(t.length * ROW * 0.72 * 0.62 + 8));
      ctx.fillText(t, wpx / 2, i * ROW + ROW / 2, wpx);
    });
    tex.update();
    tex.hasAlpha = true;
    tex.anisotropicFilteringLevel = 8;
    this.scene._airwayPrint.set(key, tex);
    return tex;
  }

  /** Make one mesh per material class under a new TransformNode. */
  build(meta) {
    const root = new TransformNode(this.name, this.scene);
    root.metadata = { adjunct: this.name, ...meta };
    for (const [cls, b] of this.buckets) {
      // Wind every triangle to agree with its normals, so two-sided lighting is right.
      const P = b.pos, N = b.nor;
      for (let i = 0; i < b.idx.length; i += 3) {
        const [p, q, r] = [b.idx[i] * 3, b.idx[i + 1] * 3, b.idx[i + 2] * 3];
        const ax = P[p] - P[q], ay = P[p + 1] - P[q + 1], az = P[p + 2] - P[q + 2];
        const cx = P[r] - P[q], cy = P[r + 1] - P[q + 1], cz = P[r + 2] - P[q + 2];
        const dot = (ay * cz - az * cy) * (N[p] + N[q] + N[r]) + (az * cx - ax * cz) * (N[p + 1] + N[q + 1] + N[r + 1]) + (ax * cy - ay * cx) * (N[p + 2] + N[q + 2] + N[r + 2]);
        if (dot < 0) [b.idx[i + 1], b.idx[i + 2]] = [b.idx[i + 2], b.idx[i + 1]];
      }
      const mesh = new Mesh(`${this.name}_${cls}`, this.scene);
      Object.assign(new VertexData(), { positions: P, normals: N, colors: b.col, uvs: b.uv, indices: b.idx }).applyToMesh(mesh);
      const m = cls === "print" ? material(this.scene, cls, this.atlas()) : material(this.scene, cls);
      mesh.material = m;
      mesh.useVertexColors = true;
      mesh.hasVertexAlpha = cls === "frost" || cls === "clear";
      mesh.alphaIndex = { frost: 0, print: 1, clear: 2 }[cls] ?? 0;
      mesh.parent = root;
      mesh.isPickable = true;
    }
    return root;
  }
}

/** Parallel-transported frames along a path, starting from +X. */
function frames(path) {
  const n = path.length, lens = [0];
  for (let i = 1; i < n; i++) lens.push(lens[i - 1] + Vector3.Distance(path[i], path[i - 1]));
  let side = null;
  return path.map((p, i) => {
    const tan = path[Math.min(i + 1, n - 1)].subtract(path[Math.max(i - 1, 0)]).normalize();
    const ref = side ?? (Math.abs(tan.x) > 0.9 ? V(0, 0, 1) : V(1, 0, 0));
    side = ref.subtract(tan.scale(Vector3.Dot(ref, tan))).normalize();
    return { tan, side, up: Vector3.Cross(tan, side).normalize(), t: lens[i] / lens[n - 1] };
  });
}

const line = (a, b, n = 2) => Array.from({ length: n }, (_, i) => Vector3.Lerp(a, b, i / (n - 1)));
const pow = (v, e) => Math.sign(v) * Math.abs(v) ** e;
/** Superellipse cross-section: n = 2 is an ellipse, higher is squarer. */
const oval = (rx, ry, n = 2) => (_, a) => [rx * pow(Math.cos(a), 2 / n), ry * pow(Math.sin(a), 2 / n)];
const round = (r) => oval(r, r);
const smooth = (t) => t * t * (3 - 2 * t);
const sinb = (t, p) => Math.pow(Math.max(0, Math.sin(Math.PI * t)), p);

/**
 * Turtle path in the sagittal plane. Starts at z = out (outside the patient),
 * goes straight in along -Z, then follows segments [length, turnRadians] turning
 * caudally. droop sags the outer part. Points run from the deep tip outward.
 */
function sagittal(out, segments, { step = 0.0015, droop = 0 } = {}) {
  let p = V(0, 0, out), h = 0;
  const pts = [p];
  for (const [len, turn] of [[out, 0], ...segments]) {
    if (len <= 0) continue;
    const k = Math.max(1, Math.round(len / step));
    for (let i = 0; i < k; i++) {
      h += turn / k / 2;
      p = p.add(V(0, -Math.sin(h) * (len / k), -Math.cos(h) * (len / k)));
      h += turn / k / 2;
      pts.push(p);
    }
  }
  if (droop) for (const q of pts) if (q.z > 0 && q.y === 0) q.y -= droop * (q.z / out) ** 2;
  pts.reverse();
  const lens = [0];
  for (let i = 1; i < pts.length; i++) lens.push(lens[i - 1] + Vector3.Distance(pts[i], pts[i - 1]));
  const total = lens.at(-1);
  const at = (d) => {
    const c = Math.max(0, Math.min(d, total));
    const i = Math.max(1, lens.findIndex((l) => l >= c));
    const f = (c - lens[i - 1]) / (lens[i] - lens[i - 1]);
    const tan = pts[i].subtract(pts[i - 1]).normalize();
    const side = V(1, 0, 0);
    return { p: Vector3.Lerp(pts[i - 1], pts[i], f), tan, side, up: Vector3.Cross(tan, side).normalize() };
  };
  /** Sub-path between d0 and d1 meters from the tip. */
  const slice = (d0, d1) => [at(d0).p, ...pts.filter((_, i) => lens[i] > d0 + 3e-4 && lens[i] < d1 - 3e-4), at(d1).p];
  /** Point on an elliptical surface around the path: d from the tip, angle a, radii rx, ry. */
  const skin = (d, a, rx, ry = rx) => { const f = at(d); return f.p.add(f.side.scale(Math.cos(a) * rx)).add(f.up.scale(Math.sin(a) * ry)); };
  /** Print reading along the path, centered d from the tip at angle a, top toward the crown. */
  const label = (b, text, d, a, r, h, color, ry = r) => {
    const f = at(d), cx = Math.cos(a), sn = Math.sin(a);
    const out = f.side.scale(cx / r).add(f.up.scale(sn / ry)).normalize();
    const C = f.side.scale(-sn * r).add(f.up.scale(cx * ry));
    const frame = textFrame([out.x, out.y, out.z], [0, 1, 0], [f.tan.x, f.tan.y, f.tan.z]);
    const R = frame.right, U = frame.up, T = f.tan, c2 = C.lengthSquared();
    const atText = (u, v) => {
      const ox = R[0] * u + U[0] * v, oy = R[1] * u + U[1] * v, oz = R[2] * u + U[2] * v;
      const dd = ox * T.x + oy * T.y + oz * T.z;
      const da = (ox * C.x + oy * C.y + oz * C.z) / c2;
      return skin(d + dd, a + da, r + 6e-5, ry + 6e-5);
    };
    b.print(text, atText, out, h, color);
  };
  return { pts, total, at, slice, skin, label, tip: pts[0] };
}

/** ISO 5356-1 connector: 15 mm male on a 25 mm grip flange, hollow, pointing +Z from base. */
function connector15(b, base, spec) {
  const Z = V(0, 0, 1);
  b.lathe(base, Z, [[0, 0.0046], [0, 0.0064], [0.0006, 0.0068], [0.007, 0.0068], [0.0075, 0.0072], [0.008, 0.0072]], spec);
  b.lathe(base, Z, [[0.008, 0.0072], [0.008, 0.0122], [0.0086, 0.0128], [0.0112, 0.0128], [0.0118, 0.0122], [0.0118, 0.0086], [0.0135, 0.0086], [0.0135, 0.00765],
    [0.0292, 0.00745], [0.03, 0.0069], [0.03, 0.0061], [0.0292, 0.0058], [0.001, 0.0048], [0, 0.0046]], spec);
  return { position: base.add(V(0, 0, 0.03)), direction: V(0, 0, 1) };
}

// ---- nasopharyngeal airway ----------------------------------------------
export function createNpa(scene, { size = 30 } = {}) {
  const s = NPA_SIZES[size], r = s.od / 2, ri = s.id / 2000;
  const b = new Builder(scene, "npa");
  const rubber = S("#0F9C77", 0.3), inner = S("#0A5E49", 0.5);
  // Nasal floor runs straight back about 6 cm, then the pharynx turns down.
  const path = sagittal(0.004, [[0.06, 0], [s.len - 0.064, 1.45]]);
  b.sweep(path.pts, round(r), rubber, { inner: round(ri), bevel: 1.1, innerSpec: inner });
  // Trumpet flange flaring to a pointed-oval rim with a rounded edge.
  const Z0 = 0.0035, Z1 = 0.0082;
  const rim = (z, a) => {
    const c = Math.cos(a), sn = Math.sin(a);
    const k = z < 0.62 ? Math.pow(z / 0.62, 2.6) : 1;
    const edge = z > 0.82 ? 1 - 0.06 * ((z - 0.82) / 0.18) ** 2 : 1;
    const x = 0.0122 * c, y = 0.0092 * sn * (1 - 0.28 * c * c);
    return [(r * c * (1 - k) + x * k) * edge, (r * sn * (1 - k) + y * k) * edge];
  };
  b.sweep(line(V(0, 0, Z0), V(0, 0, Z1), 28), rim, rubber, { inner: round(ri), segs: 64, innerSpec: inner });
  // Raised hub around the lumen.
  b.lathe(V(0, 0, Z1), V(0, 0, 1), [[0, r * 0.92], [0.0008, r * 0.9], [0.0011, r * 0.82], [0.0011, ri], [0, ri]], rubber);
  for (const a of [0, Math.PI]) path.label(b, `${s.fr} Fr  ID ${s.id.toFixed(1)}`, path.total - 0.028, a, r, 0.0028, "#EAF5F1");
  return b.build({ size: `${s.fr} Fr (ID ${s.id} mm)`, length: s.len, tip: path.tip });
}

// ---- oropharyngeal airway (Guedel pattern) -------------------------------
export function createOpa(scene, { size = 4 } = {}) {
  const s = OPA_SIZES[size], k = s.len / 0.1;
  const b = new Builder(scene, "opa");
  const body = S("#DFE5DC", 0.24, 0.8), flange = S("#E2E6DF", 0.3), band = S(s.color, 0.3);
  const path = sagittal(0.002, [[0.022, 0], [s.len * 0.45, 1.0], [s.len * 0.55 - 0.022, 0.75]]);
  const L = path.total;
  // Guedel section: flattened tube, waisted along both sides, open down the middle.
  const waist = (rx, ry, depth) => (t, a) => {
    const [x, y] = oval(rx, ry, 3.2)(t, a);
    return [x * (1 - depth * Math.exp(-((Math.sin(a) / 0.34) ** 2))), y];
  };
  const flare = (fn) => (t, a) => { const [x, y] = fn(t, a), g = 1 + 0.14 * (1 - smooth(Math.min(1, t * 3))); return [x * g, y]; };
  b.sweep(path.slice(0, L - 0.022), flare(waist(0.0087 * k, 0.0047 * k, 0.13)), body, { inner: flare(oval(0.0058 * k, 0.0029 * k, 3)), segs: 64 });
  b.sweep(path.slice(L - 0.022, L - 0.0008), oval(0.0097 * k, 0.0066 * k, 3.4), band, { inner: oval(0.0056 * k, 0.003 * k, 3), segs: 64 });
  // Flange: an oval plate with rounded rim, open in the middle.
  const rx = 0.0175 * k, ry = 0.0128 * k;
  const plate = (t, a) => {
    const g = 1 - 0.0009 * (1 - Math.sqrt(Math.max(0, 1 - (2 * t - 1) ** 2))) / ry;
    const [x, y] = oval(rx, ry, 2.2)(t, a);
    return [x * g, y * g];
  };
  b.sweep(line(V(0, 0, 0.0012), V(0, 0, 0.0048), 14), plate, flange, { inner: oval(0.0092 * k, 0.0062 * k, 3), segs: 64 });
  // Colored insert collar showing through the flange.
  b.sweep(line(V(0, 0, 0.0004), V(0, 0, 0.0058), 3), oval(0.0093 * k, 0.0063 * k, 3), band, { inner: oval(0.0056 * k, 0.003 * k, 3), segs: 64 });
  const face = (dy) => (u, v) => V(-u, dy + v, 0.00488);
  b.print(`${size}`, face(0.0095 * k), V(0, 0, 1), 0.0032);
  b.print(`${s.len * 1000} mm`, face(-0.0095 * k), V(0, 0, 1), 0.0026);
  return b.build({ size: `size ${size} (${s.len * 1000} mm)`, length: s.len, tip: path.tip });
}

// ---- supraglottic airway (i-gel style) -----------------------------------
export function createSupraglottic(scene, { size = 4 } = {}) {
  const s = SGA_SIZES[size], k = s.scale;
  const b = new Builder(scene, "supraglottic");
  const tube = S("#E6E9E4", 0.3, 0.72), ring = S(s.color, 0.3), white = S("#E4E7E3", 0.3);
  const gel = S("#BCDBD6", 0.16, 0.7), lumen = S("#46605E", 0.4);
  const path = sagittal(0.012, [[0.04 * k, 0], [0.1 * k, 1.55]]);
  const L = path.total, cuffLen = 0.074 * k;
  const stemO = oval(0.0094 * k, 0.0074 * k, 2.6), stemI = oval(0.0064 * k, 0.0047 * k, 2.4);
  b.sweep(path.slice(cuffLen * 0.93, L - 0.0402), stemO, tube, { inner: stemI });
  // Integral bite block: the colored, stiffer section at the teeth.
  b.sweep(path.slice(L - 0.04, L - 0.012), oval(0.0104 * k, 0.0082 * k, 2.8), ring, { inner: stemI });
  b.sweep(path.slice(L - 0.0118, L), stemO, tube, { inner: stemI });
  // Gastric channel running beside the airway lumen.
  const beside = path.slice(cuffLen * 0.93, L - 0.008).map((p) => p.add(V(0.0079 * k, 0, 0)));
  b.tube(beside, 0.0016, S("#AFC6C3", 0.3, 0.8), { inner: round(0.0012) });
  // Non-inflating gel cuff: teardrop, rounded tip, a recessed bowl on its anterior face.
  const rx = (t) => (0.0022 + 0.0192 * sinb(0.04 + 0.92 * t, 0.62) * (t > 0.8 ? 1 - smooth((t - 0.8) / 0.2) * 0.58 : 1)) * k;
  const ry = (t) => (0.0016 + 0.0114 * sinb(0.03 + 0.93 * t, 0.55) * (t > 0.85 ? 1 - smooth((t - 0.85) / 0.15) * 0.42 : 1)) * k;
  const bowlAt = (t, a) => {
    if (Math.sin(a) > -0.05 || t < 0.13 || t > 0.83) return 0;
    return sinb((t - 0.13) / 0.7, 0.5) * Math.exp(-((Math.cos(a) / 0.72) ** 6));
  };
  const cuff = (t, a) => [rx(t) * pow(Math.cos(a), 0.9), ry(t) * pow(Math.sin(a), 0.9) * (1 - 1.25 * bowlAt(t, a))];
  const vent = (t, a) => Math.sin(a) < 0 && ((t - 0.47) / 0.24) ** 2 + (Math.cos(a) / 0.3) ** 2 < 1;
  b.sweep(path.slice(0, cuffLen), cuff, gel, { segs: 96, hole: vent });
  // Airway lumen seen through the bowl vent, and the rim around the vent.
  b.sweep(path.slice(cuffLen * 0.2, cuffLen * 0.95), oval(0.0062 * k, 0.0032 * k), lumen, { inner: oval(0.0052 * k, 0.0024 * k) });
  const onCuff = (t, a) => {
    const f = path.at(cuffLen * t), [x, y] = cuff(t, a);
    return f.p.add(f.side.scale(x)).add(f.up.scale(y));
  };
  const loop = Array.from({ length: 97 }, (_, i) => {
    const q = (i / 96) * Math.PI * 2;
    return onCuff(0.47 + 0.24 * Math.cos(q), Math.PI * 1.5 + Math.asin(0.3 * Math.sin(q)));
  });
  b.tube(loop, 0.0009 * k, gel);
  // Bowl rim and the epiglottic rest ridge at its upper end.
  const rimA = (side) => Array.from({ length: 48 }, (_, i) => onCuff(0.15 + 0.66 * i / 47, Math.PI * 1.5 + side * Math.asin(0.78)));
  b.tube(rimA(1), 0.0013 * k, gel);
  b.tube(rimA(-1), 0.0013 * k, gel);
  b.tube(Array.from({ length: 24 }, (_, i) => onCuff(0.84, Math.PI * 1.5 + (i / 23 - 0.5) * 2)), 0.0016 * k, gel);
  // Gastric outlet at the tip.
  b.lathe(path.at(0.0005).p, path.at(0.001).tan.scale(-1), [[-0.003, 0.0013], [-0.003, 0.0024], [0.0012, 0.0022], [0.0012, 0.0013], [-0.003, 0.0013]], S("#8FB5B1", 0.3));
  // Almond-shaped tab at the teeth.
  const tab = (t, a) => {
    const c = Math.cos(a), g = t === 0 || t === 1 ? 0.95 : 1;
    return [0.0215 * k * c * g, 0.0122 * k * Math.sin(a) * (1 - 0.22 * c * c) * g];
  };
  b.sweep([V(0, 0, 0), V(0, 0, 0.0005), V(0, 0, 0.0036), V(0, 0, 0.0041)], tab, ring, { inner: stemO, segs: 64 });
  b.lathe(V(0, 0, 0.012), V(0, 0, 1), [[0, 0.0075], [0, 0.0098], [0.002, 0.0098], [0.01, 0.0078], [0.0102, 0.0072]], white);
  const connector = connector15(b, V(0, 0, 0.022), white);
  b.tube(line(V(0.0079 * k, 0, 0.004), V(0.0128 * k, 0, 0.028), 8), 0.0029, ring, { inner: round(0.0019) });
  for (const a of [Math.PI / 2, 0]) path.label(b, `${size}   ${s.kg} kg`, L - 0.026, a, 0.0104 * k, 0.0038, "#F4FAF8", 0.0082 * k);
  // Position guide line on the stem.
  b.print(BAR, (u, v) => path.skin(L - 0.046 + v * 0.15, Math.PI / 2 + u / (0.009 * k), 0.00948 * k, 0.00748 * k), V(0, 1, 0), 0.007);
  return b.build({ size: `size ${size} (${s.kg} kg)`, connector, tip: path.tip });
}

// ---- endotracheal tube ---------------------------------------------------
/** depthAtTeeth: cm mark at the incisors (origin). cuffInflated changes cuff and pilot balloon. */
export function createEtTube(scene, { size = 7.5, depthAtTeeth = 22, cuffInflated = true } = {}) {
  const s = ETT_SIZES[size], r = s.od / 2, ri = size / 2000;
  const b = new Builder(scene, "etTube");
  const pvc = S("#D8EDF2", 0.09, 0.34), blue = S("#1F63C4", 0.25), line0 = S("#2C57A8", 0.35);
  const ins = depthAtTeeth / 100, out = s.len - ins;
  const path = sagittal(out, [[0.04, 0], [0.085, 1.6], [ins - 0.125, 0.15]], { droop: 0.012 });
  const L = path.total;
  const EYE = 0.012;
  const murphy = (d, a) => ((d - EYE) / 0.0045) ** 2 + (Math.atan2(Math.sin(a), Math.cos(a)) / 0.55) ** 2 < 1;
  b.sweep(path.slice(0, 0.022), round(r), pvc, { inner: round(ri), bevel: 1.5, hole: (t, a) => murphy(t * 0.022, a), segs: 64 });
  b.sweep(path.slice(0.022, L - 0.002), round(r), pvc, { inner: round(ri), caps: false });
  b.tube(Array.from({ length: 65 }, (_, i) => {
    const q = (i / 64) * Math.PI * 2;
    return path.skin(EYE + 0.0045 * Math.cos(q), 0.55 * Math.sin(q), (r + ri) / 2);
  }), (r - ri) * 0.55, S("#D8EDF2", 0.09, 0.55));
  // Radiopaque line down the whole wall, and the cuff inflation channel.
  b.tube(path.pts.filter((_, i) => i > 8).map((p) => p.add(V(-(r + ri) / 2, 0, 0))), 0.00052, line0);
  b.tube(path.slice(0.04, L - out * 0.62).map((p) => p.add(V((r + ri) / 2, 0, 0))), 0.00045, S("#BFD4DA", 0.2, 0.7));
  // High-volume low-pressure cuff, about 2.6 cm across when inflated: clear film with soft creases.
  const cuffR = cuffInflated ? 0.0128 : r + 0.0006;
  b.sweep(path.slice(0.022, 0.056), (t, a) => {
    const g = sinb(t, 0.42), crease = 1 + (cuffInflated ? 0.012 : 0.05) * Math.sin(11 * a + 2 * Math.sin(9 * t)) * sinb(t, 1);
    const q = (r + 0.0001 + (cuffR - r) * g) * crease;
    return [q * Math.cos(a), q * Math.sin(a)];
  }, S("#CFE6EF", 0.07, 0.2), { segs: 88, caps: false });
  for (const d of [0.022, 0.0545]) b.tube(Array.from({ length: 49 }, (_, i) => path.skin(d, (i / 48) * Math.PI * 2, r + 0.00015)), 0.00025, S("#D5E8EE", 0.15, 0.7));
  // Printed depth scale (cm from the tip), on the cephalad and left faces.
  for (let cm = 16; cm <= Math.min(28, Math.floor(L * 100) - 2); cm++) {
    const d = cm / 100, even = cm % 2 === 0;
    b.print(BAR, (u, v) => path.skin(d + u * 0.09, Math.PI / 2 + v / r, r + 6e-5), path.at(d).up, even ? 0.0085 : 0.0055);
    if (even) for (const a of [Math.PI / 2, Math.PI]) path.label(b, `${cm}`, d - 0.0042, a, r, 0.0031);
  }
  path.label(b, `ID ${size.toFixed(1)}  OD ${(s.od * 1000).toFixed(1)}`, 0.083, Math.PI / 2, r, 0.0027);
  path.label(b, `${size.toFixed(1)}  CUFFED`, 0.135, Math.PI, r, 0.0027);
  // 15 mm connector, spigot pushed into the tube.
  const end = path.pts.at(-1);
  const connector = connector15(b, end.add(V(0, 0, -0.004)), blue);
  b.lathe(end.add(V(0, 0, -0.016)), V(0, 0, 1), [[0, ri - 0.0007], [0, ri - 0.0001], [0.012, ri - 0.0001], [0.012, ri - 0.0007], [0, ri - 0.0007]], blue);
  // Pilot line leaves the wall outside the mouth and hangs to the balloon and valve.
  const a = path.at(L - out * 0.62).p.add(V(r, 0, 0));
  const p1 = a.add(V(0.02, -0.006, 0.012)), p2 = V(0.038, -0.04, out * 0.55), d = V(0.04, -0.064, out * 0.55);
  const pilot = Array.from({ length: 41 }, (_, i) => {
    const t = i / 40, u = 1 - t;
    return a.scale(u * u * u).add(p1.scale(3 * u * u * t)).add(p2.scale(3 * u * t * t)).add(d.scale(t * t * t));
  });
  b.tube(pilot, 0.0008, S("#DCEDF2", 0.1, 0.7), { inner: round(0.0004) });
  const fat = cuffInflated ? 1 : 0.35;
  const bal = (t) => [0.001 + 0.0058 * sinb(t, 0.5), 0.0006 + 0.0036 * sinb(t, 0.8) * fat];
  b.sweep(line(d, d.add(V(0, -0.023, 0)), 30), (t, q) => { const [w, h] = bal(t); return [w * Math.cos(q), h * Math.sin(q)]; }, S("#D7E9F0", 0.08, 0.45), { segs: 48 });
  b.print(`${size.toFixed(1)}`, (u, v) => {
    const t = 0.5 - v / 0.023, [w, h] = bal(t), q = Math.PI / 2 - u / w;
    return d.add(V(w * Math.cos(q), -0.023 * t, (h + 8e-5) * Math.sin(q)));
  }, V(0, 0, 1), 0.0034);
  b.lathe(d.add(V(0, -0.022, 0)), V(0, -1, 0), [[0, 0.0016], [0.001, 0.003], [0.007, 0.003], [0.0072, 0.0042], [0.0088, 0.0042], [0.009, 0.0031], [0.0135, 0.0029], [0.0135, 0.0019], [0.003, 0.0017]], blue);
  return b.build({ size: `ID ${size.toFixed(1)} mm`, length: s.len, depthAtTeeth, connector, tip: path.tip });
}

// ---- Macintosh laryngoscope ----------------------------------------------
/**
 * Origin at the hinge; +Y up the handle, blade runs toward -Z and curves toward
 * -Y (handle and blade about 90 degrees, as locked open). Seating in the mouth is
 * a posed action, so this one is a hand-held tool, not a seated adjunct.
 */
export function createLaryngoscope(scene, { size = 3 } = {}) {
  const s = MAC_SIZES[size];
  const b = new Builder(scene, "laryngoscope");
  const steel = S("#C3C8CD", 0.24, 1, 1), satin = S("#B4BAC0", 0.42, 1, 1), black = S("#23272C", 0.45), lamp = S("#FFF4C8", 0.2, 1, -1);
  const R = 0.0142, Y = V(0, 1, 0);
  b.lathe(V(0, 0, 0), Y, [[0.011, 0], [0.011, 0.0128], [0.0125, R], [0.028, R]], satin);
  // Diamond knurling: crossed grooves cut into the grip, faceted.
  const tri = (x) => Math.abs(x - Math.floor(x) - 0.5) * 2;
  const knurl = Array.from({ length: 165 }, (_, i) => {
    const y = 0.028 + i * 0.0005;
    return Array.from({ length: 112 }, (_, j) => {
      const a = (j / 112) * Math.PI * 2;
      const cut = Math.min(tri((j / 112) * 28 + y / 0.0028), tri((j / 112) * 28 - y / 0.0028));
      const q = R + 0.00012 - 0.0006 * (1 - Math.min(1, cut * 1.8));
      return V(Math.cos(a) * q, y, -Math.sin(a) * q);
    });
  });
  b.grid(knurl, satin, { flat: true });
  b.lathe(V(0, 0, 0), Y, [[0.11, R], [0.138, R], [0.1385, 0.0128], [0.14, 0.0128], [0.1405, R], [0.1455, 0.0157], [0.156, 0.0157], [0.158, 0.0145], [0.1585, 0]], steel);
  // Hinge block and pin.
  b.sweep(line(V(0, 0.013, 0), V(0, 0.001, 0)), oval(0.0098, 0.011, 4), steel);
  b.lathe(V(-0.0118, 0.0005, 0), V(1, 0, 0), [[0, 0], [0, 0.0034], [0.0012, 0.0042], [0.0012, 0.0062], [0.0224, 0.0062], [0.0224, 0.0042], [0.0236, 0.0034], [0.0236, 0]], steel);
  b.sweep(line(V(0, 0.0015, -0.002), V(0, -0.0015, -0.017), 2), oval(0.0088, 0.0048, 4), steel);
  const path = sagittal(0, [[s.len, 0.62]]);
  const L = s.len;
  // Z-section: broad spatula, a tall web on the patient-left edge, a lip flange on top.
  const half = (t) => 0.006 + 0.0042 * smooth(Math.min(1, t * 1.6));
  b.sweep(path.slice(0.002, L - 0.012), (t, a) => oval(half(t), 0.0011, 3.5)(t, a), satin);
  b.lathe(V(-0.0062, path.tip.y, path.tip.z), V(1, 0, 0), [[0, 0], [0.0006, 0.0022], [0.0118, 0.0022], [0.0124, 0]], steel);
  const tall = (d) => 0.0035 + 0.0185 * smooth(Math.min(1, Math.max(0, (d - L * 0.14) / (L * 0.72))));
  const webPath = path.slice(L * 0.14, L - 0.014);
  const along = (t) => L * 0.14 + t * (L - 0.014 - L * 0.14);
  const offset = (x, fy) => webPath.map((p, i) => {
    const d = along(i / (webPath.length - 1)), f = path.at(d);
    return p.add(V(x, 0, 0)).add(f.up.scale(fy(d)));
  });
  b.sweep(offset(-0.0092, (d) => tall(d) / 2), (t, a) => oval(0.0009, tall(along(t)) / 2, 5)(t, a), satin);
  b.sweep(offset(-0.0068, (d) => tall(d)), (t, a) => oval(0.0033 * sinb(0.05 + 0.9 * t, 0.3), 0.00085, 4)(t, a), satin, { segs: 32 });
  // Light: fiber bundle from the heel to a lit lens on the distal third.
  const fiber = path.slice(L * 0.32, L - 0.006).map((p, i, all) => p.add(V(-0.0068, 0.0026 + 0.001 * (i / all.length), 0)));
  b.tube(fiber, 0.0015, steel);
  const lp = fiber[0], fwd = fiber[0].subtract(fiber[2]).normalize();
  b.lathe(lp, fwd, [[-0.001, 0.0024], [0.0022, 0.0022], [0.0024, 0.0016]], steel);
  b.lathe(lp, fwd, [[0.0018, 0.0016], [0.0032, 0.0012], [0.0038, 0]], lamp);
  b.sweep(line(V(0, 0.0045, 0.0092), V(0, -0.0045, 0.0092)), oval(0.0045, 0.0024, 4), black);
  // Size stamped on the web, readable from either side.
  for (const sx of [-1, 1]) {
    const d = L - 0.036;
    b.print(`MAC ${size}`, (u, v) => {
      const f = path.at(d - sx * u);
      return f.p.add(V(-0.0092 + sx * 0.00098, 0, 0)).add(f.up.scale(tall(d - sx * u) * 0.45 + v));
    }, V(sx, 0, 0), 0.0046, "#2A2F35");
  }
  return b.build({ size: `Macintosh ${size}`, length: s.len, tip: path.tip });
}

// ---- bag-valve mask ------------------------------------------------------
/** Teardrop face outline: narrow over the nasal bridge (+Y), broad at the chin. */
function maskOutline(a, scale) {
  const c = Math.cos(a), sn = Math.sin(a);
  const narrow = 1 - 0.42 * Math.max(0, sn) ** 1.5;
  return [c * 0.043 * narrow * scale, (sn > 0 ? sn * 0.064 : sn * 0.048) * scale];
}

/**
 * Adult bag-valve mask. Origin at the center of the mask's face seal (or, with
 * mask: false, at the patient connector, for attaching to a tube). side: +1 puts
 * the bag toward the patient's right, -1 to the left.
 */
export function createBvm(scene, { mask = true, side = 1 } = {}) {
  const b = new Builder(scene, "bvm");
  const white = S("#E6E8E5", 0.3), blue = S("#2B6CB0", 0.3), bagS = S("#4F8CC6", 0.46), dark = S("#1C2024", 0.5);
  const clear = S("#D6ECF2", 0.05, 0.16), film = S("#D9EEF4", 0.08, 0.55), o2s = S("#24A36E", 0.18, 0.66), Z = V(0, 0, 1);
  const TAU = Math.PI * 2;
  const ringAt = (scale, z, n = 96) => Array.from({ length: n }, (_, i) => { const [x, y] = maskOutline((i / n) * TAU, scale); return V(x, y, z); });
  let z = 0;
  if (mask) {
    // Air-filled cushion: a soft tube of section about 11 x 17 mm following the face outline.
    b.grid(Array.from({ length: 41 }, (_, i) => {
      const q = (i / 40) * TAU;
      return ringAt(0.93 + 0.115 * Math.cos(q), 0.0085 + 0.0085 * Math.sin(q));
    }), S("#3B7DC0", 0.22, 0.75));
    // Clear dome rising from the cushion to the 22 mm port.
    const dome = (t, q) => {
      const k = Math.cos(t * 1.32), g = smooth(t), [x, y] = maskOutline(q, 0.87 * k);
      return V(x * (1 - g) + Math.cos(q) * 0.012 * g, y * (1 - g) + Math.sin(q) * 0.012 * g, 0.015 + 0.038 * Math.sin(t * Math.PI / 2));
    };
    b.grid(Array.from({ length: 28 }, (_, i) => Array.from({ length: 96 }, (_, j) => dome(i / 27, (j / 96) * TAU))), S("#D9EEF4", 0.04, 0.2));
    b.tube([...ringAt(0.87, 0.0165), ringAt(0.87, 0.0165)[0]], 0.0016, film);
    // Cushion inflation valve at the chin, and the colored hook ring for a head strap.
    b.lathe(V(0, -0.047, 0.012), V(0, -0.8, 0.6), [[0, 0.0042], [0.006, 0.0036], [0.0065, 0.005], [0.009, 0.005], [0.0095, 0]], white);
    b.lathe(V(0, 0, 0.0505), Z, [[0, 0.0128], [0, 0.019], [0.003, 0.019], [0.0035, 0.0128]], blue);
    for (const q of [0.25, 0.75, 1.25, 1.75].map((v) => v * Math.PI)) {
      const at = (r, h) => V(Math.cos(q) * r, Math.sin(q) * r, h);
      b.tube([at(0.0185, 0.052), at(0.0225, 0.0522), at(0.0248, 0.0535), at(0.0262, 0.056), at(0.0262, 0.059), at(0.0252, 0.0612)], 0.0019, blue);
    }
    b.lathe(V(0, 0, 0.05), Z, [[0, 0.0105], [0, 0.0128], [0.013, 0.0126], [0.0135, 0.0105], [0, 0.0105]], S("#E6F2F5", 0.05, 0.4));
    b.print("5", (u, v) => dome(0.36 + v / 0.06, Math.PI * 1.5 + u / 0.033).add(V(0, -0.0002, 0.0002)), V(0, -0.6, 0.8), 0.006, "#1D4E86");
    z = 0.062;
  }
  // Swivel collar with grip ribs, clear valve housing with its leaflet inside, expiratory port.
  b.lathe(V(0, 0, z), Z, [[0, 0.0122], [0, 0.0152], [0.001, 0.0158], [0.011, 0.0158], [0.012, 0.0152], [0.012, 0.012]], blue, { segs: 120, ridge: collarRidge });
  b.lathe(V(0, 0, z), Z, [[0.012, 0.016], [0.012, 0.0215], [0.015, 0.0228], [0.04, 0.0228], [0.043, 0.0215], [0.043, 0.012]], S("#DCEFF4", 0.04, 0.22));
  b.lathe(V(0, 0, z), Z, [[0.013, 0.012], [0.015, 0.019], [0.017, 0.019], [0.018, 0.012]], white);
  b.lathe(V(0, 0, z), Z, [[0.018, 0.0135], [0.024, 0.0115], [0.034, 0.004], [0.0355, 0.0006]], S("#E4573D", 0.35, 0.85));
  b.lathe(V(0, 0, z), Z, [[0.043, 0.0118], [0.045, 0.0136], [0.052, 0.0136], [0.053, 0.0118], [0.053, 0.0095], [0.047, 0.0095], [0.047, 0]], white);
  for (let i = 0; i < 3; i++) b.sweep(line(V(-0.009, -0.004 + i * 0.004, z + 0.0485), V(0.009, -0.004 + i * 0.004, z + 0.0485)), round(0.0007), dark, { segs: 8 });
  const dir = side, cz = z + 0.029;
  const X = V(dir, 0, 0), along = (d) => V(dir * d, 0, cz);
  b.lathe(along(0), X, [[0.02, 0.015], [0.025, 0.0165], [0.04, 0.0165], [0.042, 0.019], [0.048, 0.019], [0.05, 0.0165]], white);
  // Self-inflating bag, about 12.5 cm across and 21 cm long: ribbed grip around the middle, seams along it.
  const b0 = 0.05, b1 = 0.265;
  const bagR = (t, a) => 0.022 + 0.041 * sinb(t, 0.55) + bagGripOffset(t, a) - bagSeamOffset(t, a);
  b.sweep(line(along(b0), along(b1), 200), (t, a) => { const q = bagR(t, a); return [q * Math.cos(a), q * Math.sin(a)]; }, bagS, { segs: 96 });
  for (const [d0, d1] of [[b0 - 0.004, b0 + 0.012], [b1 - 0.012, b1 + 0.012]]) {
    b.lathe(along(d0), X, [[0, 0.022], [0, 0.027], [0.0015, 0.0285], [d1 - d0 - 0.0015, 0.0285], [d1 - d0, 0.027], [d1 - d0, 0.022]], white);
  }
  b.lathe(along(b1 + 0.012), X, [[0, 0.02], [0.016, 0.019], [0.018, 0.021], [0.022, 0.021], [0.022, 0.0125], [0.032, 0.0125]], blue);
  b.print("ADULT  1500 mL", (u, v) => {
    const d = b0 + (b1 - b0) * 0.13 + u + 0.014, t = (d - b0) / (b1 - b0);
    const R0 = 0.022 + 0.041 * sinb(t, 0.55), q = 0.6 + v / R0;
    return along(d).add(V(0, R0 * Math.sin(q) + 0.00015 * Math.sin(q), (R0 + 0.00015) * Math.cos(q)));
  }, V(0, 0.55, 0.83), 0.0065, "#F2F7FA");
  // Oxygen reservoir: a thin clear pillow with welded seams and creases.
  const r0 = b1 + 0.044, r1 = b1 + 0.21;
  const wide = (t) => 0.012 + 0.047 * smooth(Math.min(1, t / 0.14)) * (t > 0.93 ? 1 - 0.18 * ((t - 0.93) / 0.07) : 1);
  const deep = (t) => 0.0006 + 0.024 * sinb(0.02 + 0.98 * t, 0.7);
  b.sweep(line(along(r0), along(r1), 80), (t, a) => {
    const c = Math.cos(a), sn = Math.sin(a);
    const crease = 1 + 0.07 * Math.sin(23 * t + 5 * a) * Math.sin(7 * a + 9 * t) * Math.abs(sn);
    // Side axis is +Z and up axis is -Y for this path: the pillow is flat front to back.
    return [deep(t) * pow(c, 1.1) * crease, wide(t) * pow(sn, 0.7)];
  }, clear, { segs: 72, caps: false });
  for (const s of [-1, 1]) b.tube(line(along(r0), along(r1), 60).map((p, i) => p.add(V(0, s * wide(i / 59), 0))), 0.0012, film);
  b.tube([along(r1).add(V(0, -wide(1), 0)), along(r1).add(V(0, wide(1), 0))], 0.0016, film);
  b.lathe(along(b1 + 0.034), X, [[0, 0.0125], [0.012, 0.014]], white);
  // Oxygen nipple and star-lumen supply tubing with its connectors.
  const nip = along(b1 + 0.02).add(V(0, -0.02, 0));
  b.lathe(nip.add(V(0, 0.004, 0)), V(0, -1, 0), [[0, 0.0048], [0.008, 0.0042], [0.009, 0.0033], [0.014, 0.0028], [0.0145, 0]], white);
  const o2 = Array.from({ length: 60 }, (_, i) => {
    const t = i / 59;
    return nip.add(V(dir * 0.12 * t * t, -0.012 - 0.09 * Math.sin(t * Math.PI / 2), -0.025 * t));
  });
  b.sweep(o2, (_, a) => { const q = 0.0036 * (1 + 0.07 * Math.sign(Math.cos(7 * a))); return [q * Math.cos(a), q * Math.sin(a)]; }, o2s, { inner: round(0.0022), segs: 56 });
  for (const [p, n] of [[o2[0], o2[0].subtract(o2[2])], [o2.at(-1), o2.at(-1).subtract(o2.at(-3))]]) b.lathe(p, n, [[-0.012, 0.0022], [-0.012, 0.0042], [0.001, 0.0048], [0.003, 0.003], [0.003, 0.0022]], o2s);
  return b.build({ size: mask ? "adult, mask 5, bag 1500 mL" : "adult, bag 1500 mL, no mask", bagVolumeMl: 1500, connector: { position: V(0, 0, z), direction: V(0, 0, -1) } });
}

export const AIRWAY_FACTORIES = { npa: createNpa, opa: createOpa, supraglottic: createSupraglottic, etTube: createEtTube, laryngoscope: createLaryngoscope, bvm: createBvm };

// ---- seating on a person ------------------------------------------------
// Offsets from the person rig's Head joint (tools/blender/person.py): the nose
// sits 34 mm above it and 99 mm forward, the mouth 2 mm above and 95 mm forward,
// on the 1.75 m build (build b scales by 1.65/1.75). The right nostril is 7 mm off
// center. The mouth is shallow on this rig, so seats sit a few mm proud of it.
export const HEAD_ANCHORS = { nostrilR: [0.007, 0.0285, 0.104], mouth: [0, 0.002, 0.098], mask: [0, 0.012, 0.1] };

/**
 * Seat a node made above on a spawned person and parent it to the Head joint, so
 * it follows the head. anchor: a key of HEAD_ANCHORS. scale: 1 (build a) or
 * 1.65/1.75 (build b). The glTF root is mirrored, so this goes through world
 * space (setParent) to keep the adjunct itself unmirrored.
 */
export function seatAdjunct(adjunct, headJoint, anchor, { scale = 1 } = {}) {
  headJoint.computeWorldMatrix(true);
  const wm = headJoint.getWorldMatrix();
  // Which way the face looks in head space: toward the mouth mesh.
  const mouth = headJoint.getChildMeshes(false).find((m) => /P_Mouth/.test(m.material?.name ?? ""));
  let fz = 1;
  if (mouth) {
    mouth.computeWorldMatrix(true);
    const to = mouth.getWorldMatrix().multiply(Matrix.Invert(wm)), pos = mouth.getVerticesData(VertexBuffer.PositionKind);
    let sum = 0;
    for (let i = 0; i < pos.length; i += 3) sum += Vector3.TransformCoordinatesFromFloatsToRef(pos[i], pos[i + 1], pos[i + 2], to, new Vector3()).z;
    fz = Math.sign(sum) || 1;
  }
  const fwd = Vector3.TransformNormal(V(0, 0, fz), wm).normalize();
  const up = Vector3.TransformNormal(V(0, 1, 0), wm).normalize();
  const right = Vector3.Cross(up, fwd); // +X of the adjunct frame
  const [ax, ay, az] = HEAD_ANCHORS[anchor];
  const origin = Vector3.TransformCoordinates(Vector3.Zero(), wm);
  adjunct.parent = null;
  adjunct.position = origin.add(right.scale(ax * scale)).add(up.scale(ay * scale)).add(fwd.scale(az * scale));
  adjunct.rotationQuaternion = Quaternion.RotationQuaternionFromAxis(right.clone(), up.clone(), fwd.clone());
  adjunct.setParent(headJoint);
  return adjunct;
}
