// offThreadImages.js: decodes the models' pictures off the main thread.
// Babylon makes each one into a picture element, which the browser only decodes as it is uploaded to
// the GPU, on the main thread. The built game's are WebP (tools/compressModels.mjs), which is slow to
// decode, and that froze a loading call. A bitmap is decoded on another thread before the upload.
// Only pictures that come out of a model (handed over as bytes, never flipped) go this way.

export function decodeModelImagesOffThread(engine) {
  if (typeof createImageBitmap !== "function") return;
  const create = engine.createTexture;
  engine.createTexture = function (...args) {
    const invertY = args[2], bytes = args[7];
    if (!bytes || invertY) return create.apply(this, args);
    const was = this._features.forceBitmapOverHTMLImageElement;
    this._features.forceBitmapOverHTMLImageElement = true;
    try {
      return create.apply(this, args);
    } finally {
      this._features.forceBitmapOverHTMLImageElement = was;
    }
  };
}
