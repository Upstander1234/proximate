// The one material shader every part uses. The whole character is ONE merged mesh drawn in ONE call: per-part material
// data travels as vertex attributes, and triangle order is painter's order (depth test off). Material kinds share the
// same lighting model (form normal from the 2D mesh, N.L, crisp cel core shadow, far-side occlusion, highlight) and
// add their own detail, so skin, hair and cloth respond to light identically: the "one artist" rule.
// Kind -1 is an outline pass (the mesh grown along `edge`, flat line colour).
export const VERT = /* glsl */ `
attribute vec2 nxy; attribute vec2 edge;
attribute vec4 aBase; attribute vec3 aShade; attribute vec3 aDeep; attribute vec3 aHi;
attribute vec4 aParams; attribute vec4 aClip; attribute vec2 aCtr;
varying vec4 v0; varying vec4 v1; varying vec4 vBase; varying vec3 vShade; varying vec3 vDeep; varying vec3 vHi; varying vec4 vParams; varying vec4 vClip;
void main() {
  float grow = aParams.x < -0.5 ? aParams.w : 0.0;
  vec3 p = position + vec3(edge.x * grow, -edge.y * grow, 0.0);
  v0 = vec4(nxy, uv); v1 = vec4(position.x, -position.y, aCtr);
  vBase = aBase; vShade = aShade; vDeep = aDeep; vHi = aHi; vParams = aParams; vClip = aClip;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0);
}`;

export const FRAG = /* glsl */ `
precision highp float;
uniform vec3 L; uniform float celEdge; uniform float celSoft; uniform float occ;
uniform float strands; uniform vec2 gloss; uniform float strandDark; uniform float folds; uniform float foldDepth;
uniform vec3 tint; uniform float tintAmt;
varying vec4 v0; varying vec4 v1; varying vec4 vBase; varying vec3 vShade; varying vec3 vDeep; varying vec3 vHi; varying vec4 vParams; varying vec4 vClip;
float seed;
// precision-safe hash: small arguments only (large sin() arguments lose precision on GPUs and band visibly)
float h1(float x) { vec2 p = fract(vec2(x * 0.1031, fract(seed * 0.0973) + x * 0.0517)); p += dot(p, p.yx + 33.33); return fract((p.x + p.y) * p.x); }
float n1(float x) { float i = floor(x), f = fract(x); return mix(h1(i), h1(i + 1.0), f * f * (3.0 - 2.0 * f)); }
void main() {
  vec2 vN = v0.xy, vUv = v0.zw, vP = v1.xy; float kind = floor(vParams.x + 0.5); float a = vParams.y; seed = vParams.z; float hiAmt = vParams.w;
  vec3 base = vBase.rgb, shade = vShade, deep = vDeep, hi = vHi;
  if (vClip.z > 0.0) { vec2 q = (vP - vClip.xy) / vClip.zw; if (dot(q, q) > 1.0) discard; }
  if (kind < -0.5) { gl_FragColor = vec4(mix(base, base * tint, tintAmt), a); return; }
  vec3 n = vec3(vN, sqrt(max(0.0, 1.0 - dot(vN, vN))));
  float d = dot(normalize(n), normalize(L));
  float lit = smoothstep(celEdge - celSoft, celEdge + celSoft, d);
  vec3 c = mix(shade, base, lit);
  c = mix(c, deep, (1.0 - smoothstep(-0.8, -0.1, d)) * occ);
  c *= 0.95 + 0.07 * smoothstep(-0.3, 1.0, d);
  if (kind == 1.0) {
    // hair: straight strands along the clump, each with its own value; thin dark separations; broken gloss band
    float f = vUv.x * strands + 0.18 * n1(vUv.y * 2.0);
    float s = smoothstep(0.8, 1.0, abs(fract(f) - 0.5) * 2.0);
    c *= 0.95 + 0.08 * n1(vUv.x * strands * 1.7 + 3.0); // per-strand value, continuous across the clump
    c = mix(c, deep, s * strandDark * (0.35 + 0.65 * vUv.y) * (1.0 - 0.35 * lit));
    float f2 = vUv.x * strands * 2.7 + 0.25 * n1(vUv.y * 3.0 + 9.0);
    c = mix(c, shade, smoothstep(0.9, 1.0, abs(fract(f2) - 0.5) * 2.0) * 0.25);
    float band = smoothstep(gloss.x, gloss.x + 0.05, vUv.y) * (1.0 - smoothstep(gloss.y - 0.08, gloss.y, vUv.y + 0.08 * n1(vUv.x * 9.0)));
    float jag = smoothstep(0.35, 0.6, n1(vUv.x * strands * 2.3 + 3.0));
    c = mix(c, hi, band * jag * (0.35 + 0.65 * lit) * hiAmt);
  } else if (kind == 2.0) {
    // cloth: soft fold shadows that follow the panel, stronger in the shade
    float fl = n1(vUv.x * folds + vUv.y * 1.3) * n1(vUv.y * 2.0 + 7.0);
    c = mix(c, shade, smoothstep(0.45, 0.85, fl) * foldDepth);
    c = mix(c, hi, smoothstep(0.93, 0.99, d) * hiAmt);
  } else if (kind == 3.0) {
    c = base;
  } else if (kind == 4.0) {
    // iris: dark top under the lid, lighter lower half, darker rim
    float r = vBase.w; float ry = (vP.y - v1.w) / r; float rr = length(vP - v1.zw) / r;
    c = mix(deep, base, smoothstep(-0.85, 0.55, ry));
    c = mix(c, hi, smoothstep(0.1, 0.8, ry) * 0.45 * (1.0 - smoothstep(0.55, 0.9, rr)));
    c = mix(c, deep, smoothstep(0.78, 1.0, rr) * 0.8);
  } else if (kind == 5.0) {
    a *= pow(max(0.0, 1.0 - vUv.y), 1.6); c = base;
  } else if (kind == 6.0) {
    if (fract(vUv.y * 60.0) < 0.45) discard; c = base;
  } else if (kind == 7.0) {
    float ry = vClip.z > 0.0 ? (vP.y - vClip.y) / vClip.w : 0.0;
    c = mix(shade, base, smoothstep(-0.7, 0.1, ry));
  } else {
    c = mix(c, hi, smoothstep(0.9, 0.99, d) * hiAmt);
  }
  c = mix(c, c * tint, tintAmt);
  gl_FragColor = vec4(c, a);
}`;
