// GPU renderer (three.js, already a project dependency; this module is only loaded on demand).
// Every Part (and its outline) is merged into ONE BufferGeometry with per-vertex material attributes and drawn with ONE
// ShaderMaterial in a single draw call; index order is painter's order. A supersampled render is downsampled into the
// output canvas for antialiasing. The renderer, material and geometry are reused between renders (the geometry's
// buffers are replaced), so a warm render is one upload, one draw and one copy.
import * as THREE from 'three';
import type { Part } from './parts';
import { VERT, FRAG } from './shader';
import { ENGINE_STYLE as S } from './style';

let renderer: THREE.WebGLRenderer | null = null; let material: THREE.ShaderMaterial | null = null; let mesh: THREE.Mesh | null = null;
const scene = new THREE.Scene(); const cam = new THREE.OrthographicCamera(0, S.width, 0, -S.height, -10, 10);
function setup(w: number, h: number) {
  if (!renderer) {
    const canvas = document.createElement('canvas');
    renderer = new THREE.WebGLRenderer({ canvas, alpha: true, antialias: true, premultipliedAlpha: false, preserveDrawingBuffer: true });
    renderer.setClearColor(0x000000, 0); renderer.outputColorSpace = THREE.LinearSRGBColorSpace; // colours are authored in display space
    material = new THREE.ShaderMaterial({ vertexShader: VERT, fragmentShader: FRAG, transparent: true, depthTest: false, depthWrite: false, side: THREE.DoubleSide,
      uniforms: { L: { value: new THREE.Vector3(...S.light).normalize() }, celEdge: { value: S.celEdge }, celSoft: { value: S.celSoft }, occ: { value: S.occlusion },
        strands: { value: S.hair.strands }, gloss: { value: new THREE.Vector2(...S.hair.gloss) }, strandDark: { value: S.hair.strandDark }, folds: { value: S.cloth.folds }, foldDepth: { value: S.cloth.foldDepth },
        tint: { value: new THREE.Vector3(1, 1, 1) }, tintAmt: { value: 0 } } });
    mesh = new THREE.Mesh(new THREE.BufferGeometry(), material); mesh.frustumCulled = false; scene.add(mesh);
  }
  renderer.setPixelRatio(1); renderer.setSize(w, h, false);
  return renderer;
}
export const webglAvailable = () => { try { const c = document.createElement('canvas'); return !!(c.getContext('webgl2') || c.getContext('webgl')); } catch { return false; } };

/** Merge parts (outline pass then fill, per part) into flat attribute arrays. */
function merge(parts: Part[]) {
  let nv = 0; for (const p of parts) nv += (p.geo.pos.length / 2) * (p.line && p.line > 0 ? 2 : 1);
  const A = { position: new Float32Array(nv * 3), nxy: new Float32Array(nv * 2), uv: new Float32Array(nv * 2), edge: new Float32Array(nv * 2), aBase: new Float32Array(nv * 4), aShade: new Float32Array(nv * 3), aDeep: new Float32Array(nv * 3), aHi: new Float32Array(nv * 3), aParams: new Float32Array(nv * 4), aClip: new Float32Array(nv * 4), aCtr: new Float32Array(nv * 2) };
  const idx: number[] = []; let v = 0;
  const emit = (p: Part, outline: boolean) => {
    const g = p.geo, m = p.mat, rp = m.ramp, n = g.pos.length / 2; const col = outline ? (p.lineColor ?? rp.line) : rp.base; const ctr = m.ctr ?? [0, 0, 1]; const clip = m.clip ?? [0, 0, 0, 0];
    for (let i = 0; i < n; i++) {
      const k = v + i; A.position[k * 3] = g.pos[i * 2]!; A.position[k * 3 + 1] = -g.pos[i * 2 + 1]!;
      A.nxy.set([g.nxy[i * 2]!, g.nxy[i * 2 + 1]!], k * 2); A.uv.set([g.uv[i * 2]!, g.uv[i * 2 + 1]!], k * 2); A.edge.set([g.edge[i * 2]!, g.edge[i * 2 + 1]!], k * 2);
      A.aBase.set([col[0], col[1], col[2], ctr[2]], k * 4); A.aShade.set(rp.shade, k * 3); A.aDeep.set(rp.deep, k * 3); A.aHi.set(rp.hi, k * 3);
      A.aParams.set(outline ? [-1, m.alpha ?? 1, 0, p.line!] : [m.kind, m.alpha ?? 1, m.seed ?? 0, m.hiAmt ?? 0], k * 4);
      A.aClip.set(outline ? [0, 0, 0, 0] : clip, k * 4); A.aCtr.set([ctr[0], ctr[1]], k * 2);
    }
    for (const i of g.idx) idx.push(v + i); v += n;
  };
  for (const p of parts) { if (p.line && p.line > 0) emit(p, true); emit(p, false); }
  return { A, idx };
}

export interface PaintOpts { tint?: [number, number, number]; tintAmt?: number }
export function renderParts(parts: Part[], outW = S.width, outH = S.height, o: PaintOpts = {}): HTMLCanvasElement {
  // supersample: at least 2x, more for small outputs so thin lines stay smooth (capped at 4x)
  const ss = Math.min(4, Math.max(S.supersample, Math.round((S.width * S.supersample) / outW)));
  const rw = Math.round(outW * ss), rh = Math.round(outH * ss); const gl = setup(rw, rh);
  const { A, idx } = merge(parts);
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(A.position, 3)); geo.setAttribute('nxy', new THREE.BufferAttribute(A.nxy, 2)); geo.setAttribute('uv', new THREE.BufferAttribute(A.uv, 2)); geo.setAttribute('edge', new THREE.BufferAttribute(A.edge, 2));
  geo.setAttribute('aBase', new THREE.BufferAttribute(A.aBase, 4)); geo.setAttribute('aShade', new THREE.BufferAttribute(A.aShade, 3)); geo.setAttribute('aDeep', new THREE.BufferAttribute(A.aDeep, 3)); geo.setAttribute('aHi', new THREE.BufferAttribute(A.aHi, 3));
  geo.setAttribute('aParams', new THREE.BufferAttribute(A.aParams, 4)); geo.setAttribute('aClip', new THREE.BufferAttribute(A.aClip, 4)); geo.setAttribute('aCtr', new THREE.BufferAttribute(A.aCtr, 2));
  geo.setIndex(new THREE.BufferAttribute(A.position.length / 3 > 65535 ? new Uint32Array(idx) : new Uint16Array(idx), 1));
  mesh!.geometry.dispose(); mesh!.geometry = geo;
  material!.uniforms.tint!.value.set(...(o.tint ?? [1, 1, 1])); material!.uniforms.tintAmt!.value = o.tintAmt ?? 0;
  gl.render(scene, cam);
  const out = document.createElement('canvas'); out.width = outW; out.height = outH;
  const ctx = out.getContext('2d')!; ctx.imageSmoothingEnabled = true; ctx.imageSmoothingQuality = 'high'; ctx.drawImage(gl.domElement, 0, 0, outW, outH);
  return out;
}
