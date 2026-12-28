// irisTint.js: recolors the iris in the player model's eye texture. The glTF has one eye material whose
// texture is a green iris on a white sclera, so the albedo cannot be tinted (it would color the white of
// the eye too). The iris pixels are the saturated ones; they are re-colored toward the chosen color and
// keep their own light and dark, so the fibers and the limbal ring survive. The sclera and pupil are not
// saturated and are left alone. tintRgba is pure (no DOM) so node can check it; tintEyes does the canvas work.

/** A pixel counts as iris when its channel spread is at least this fraction of its brightest channel. [no anchor: the green iris texture reads about 0.35 to 0.8, the sclera under 0.1] */
export const IRIS_SAT = 0.2;

const hex = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));

/** Recolor `data` (RGBA bytes, in place) toward `target` (#rrggbb). Returns how many pixels were iris. */
export function tintRgba(data, target) {
  const [tr, tg, tb] = hex(target);
  // brightness the iris has on average, so a pixel keeps its light and dark relative to the rest
  let n = 0, sum = 0;
  for (let i = 0; i < data.length; i += 4) {
    const mx = Math.max(data[i], data[i + 1], data[i + 2]), mn = Math.min(data[i], data[i + 1], data[i + 2]);
    if (data[i + 3] > 0 && mx > 0 && (mx - mn) / mx >= IRIS_SAT) { n++; sum += 0.299 * data[i] + 0.587 * data[i + 1] + 0.114 * data[i + 2]; }
  }
  if (!n) return 0;
  const mean = sum / n;
  for (let i = 0; i < data.length; i += 4) {
    const mx = Math.max(data[i], data[i + 1], data[i + 2]), mn = Math.min(data[i], data[i + 1], data[i + 2]);
    if (!(data[i + 3] > 0 && mx > 0 && (mx - mn) / mx >= IRIS_SAT)) continue;
    const k = (0.299 * data[i] + 0.587 * data[i + 1] + 0.114 * data[i + 2]) / mean;
    data[i] = Math.min(255, tr * k); data[i + 1] = Math.min(255, tg * k); data[i + 2] = Math.min(255, tb * k);
  }
  return n;
}

const cache = new WeakMap();
/**
 * Give an eye material the iris color `target`; null puts the model's own iris back. The first call keeps the model's own texture; each
 * call draws it fresh and re-colors it, so choosing again does not stack tints.
 */
export function tintEyes(material, target, { DynamicTexture } = {}) {
  const tex = material?.albedoTexture;
  if (!tex || !DynamicTexture) return;
  const orig = cache.get(material) ?? (cache.set(material, tex), tex);
  if (!target) { material.albedoTexture = orig; return; }
  const { width, height } = orig.getSize();
  // The glTF loader hands the texture over as bytes on the GPU with no usable url, so read the pixels back.
  Promise.resolve(orig.readPixels()).then((raw) => {
    if (!raw) return;
    const px = new ImageData(new Uint8ClampedArray(raw.buffer ? raw.buffer.slice(raw.byteOffset, raw.byteOffset + raw.byteLength) : raw), width, height);
    tintRgba(px.data, target);
    const dt = new DynamicTexture("irisTint", { width, height }, material.getScene(), true);
    dt.hasAlpha = true;
    dt.getContext().putImageData(px, 0, 0); dt.update(false);
    material.albedoTexture = dt;
  });
}
