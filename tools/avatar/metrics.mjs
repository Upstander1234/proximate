// Shared image metrics for the avatar comparison tools. Inputs are RGBA byte arrays of equal size.
//   iou: silhouette overlap (alpha > 0.5); dE: mean CIELAB delta E where both cover; ssim: grayscale SSIM, 8x8 windows,
//   composited on light grey; edgeF: F1 of Sobel edge maps (structure of lines, tolerant of colour differences).
const lab = (r, g, b) => { const f = (c) => { c /= 255; return c > 0.04045 ? ((c + 0.055) / 1.055) ** 2.4 : c / 12.92; }; const R = f(r), G = f(g), B = f(b); let X = (R * 0.4124 + G * 0.3576 + B * 0.1805) / 0.95047, Y = R * 0.2126 + G * 0.7152 + B * 0.0722, Z = (R * 0.0193 + G * 0.1192 + B * 0.9505) / 1.08883; const t = (v) => (v > 0.008856 ? Math.cbrt(v) : 7.787 * v + 16 / 116); X = t(X); Y = t(Y); Z = t(Z); return [116 * Y - 16, 500 * (X - Y), 200 * (Y - Z)]; };
export function metrics(A, B, W, H, box = [0, 0, W, H]) {
  const [x0, y0, x1, y1] = box; let inter = 0, uni = 0, dE = 0, nE = 0; const gA = new Float32Array(W * H), gB = new Float32Array(W * H);
  for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) { const i = y * W + x;
    const a = A[i * 4 + 3] > 127, b = B[i * 4 + 3] > 127; if (a && b) inter++; if (a || b) uni++;
    const ca = A[i * 4 + 3] / 255, cb = B[i * 4 + 3] / 255;
    gA[i] = (0.299 * A[i * 4] + 0.587 * A[i * 4 + 1] + 0.114 * A[i * 4 + 2]) * ca + 236 * (1 - ca);
    gB[i] = (0.299 * B[i * 4] + 0.587 * B[i * 4 + 1] + 0.114 * B[i * 4 + 2]) * cb + 236 * (1 - cb);
    if (a && b) { const p = lab(A[i * 4], A[i * 4 + 1], A[i * 4 + 2]), q = lab(B[i * 4], B[i * 4 + 1], B[i * 4 + 2]); dE += Math.hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2]); nE++; } }
  let ssim = 0, nw = 0; const C1 = 6.5, C2 = 58.5;
  for (let y = y0; y + 8 <= y1; y += 8) for (let x = x0; x + 8 <= x1; x += 8) { let ma = 0, mb = 0; for (let j = 0; j < 8; j++) for (let k = 0; k < 8; k++) { ma += gA[(y + j) * W + x + k]; mb += gB[(y + j) * W + x + k]; } ma /= 64; mb /= 64;
    let va = 0, vb = 0, cv = 0; for (let j = 0; j < 8; j++) for (let k = 0; k < 8; k++) { const da = gA[(y + j) * W + x + k] - ma, db = gB[(y + j) * W + x + k] - mb; va += da * da; vb += db * db; cv += da * db; } va /= 63; vb /= 63; cv /= 63;
    ssim += ((2 * ma * mb + C1) * (2 * cv + C2)) / ((ma * ma + mb * mb + C1) * (va + vb + C2)); nw++; }
  const edges = (g) => { const e = new Uint8Array(W * H); for (let y = Math.max(1, y0); y < Math.min(H - 1, y1); y++) for (let x = Math.max(1, x0); x < Math.min(W - 1, x1); x++) { const i = y * W + x; const gx = g[i + 1 - W] + 2 * g[i + 1] + g[i + 1 + W] - g[i - 1 - W] - 2 * g[i - 1] - g[i - 1 + W]; const gy = g[i + W - 1] + 2 * g[i + W] + g[i + W + 1] - g[i - W - 1] - 2 * g[i - W] - g[i - W + 1]; e[i] = Math.hypot(gx, gy) > 120 ? 1 : 0; } return e; };
  const eA = edges(gA), eB = edges(gB); let tp = 0, nA = 0, nB = 0;
  const near = (e, i) => { for (let j = -2; j <= 2; j++) for (let k = -2; k <= 2; k++) if (e[i + j * W + k]) return true; return false; };
  for (let y = y0 + 2; y < y1 - 2; y++) for (let x = x0 + 2; x < x1 - 2; x++) { const i = y * W + x; if (eA[i]) { nA++; if (near(eB, i)) tp++; } if (eB[i]) nB++; }
  let tpB = 0; for (let y = y0 + 2; y < y1 - 2; y++) for (let x = x0 + 2; x < x1 - 2; x++) { const i = y * W + x; if (eB[i] && near(eA, i)) tpB++; }
  const rec = nA ? tp / nA : 0, prec = nB ? tpB / nB : 0;
  return { iou: +(inter / Math.max(1, uni)).toFixed(4), dE: +(dE / Math.max(1, nE)).toFixed(2), ssim: +(ssim / Math.max(1, nw)).toFixed(4), edgeF: +(rec + prec ? (2 * rec * prec) / (rec + prec) : 0).toFixed(4) };
}
