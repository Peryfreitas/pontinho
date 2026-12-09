/** Reading a picture on the device: decode, scale down to the analysis size, keep a small JPEG to save. */
import { MAX_SIDE, type Img } from './analyze';

async function decode(src: Blob | string): Promise<CanvasImageSource & { width: number; height: number }> {
  if (src instanceof Blob && 'createImageBitmap' in window) {
    try {
      return await createImageBitmap(src); // honours the photo's rotation (EXIF)
    } catch {
      /* fall back to an <img> below */
    }
  }
  const url = typeof src === 'string' ? src : URL.createObjectURL(src);
  try {
    const el = new Image();
    el.decoding = 'async';
    el.src = url;
    await el.decode();
    return Object.assign(el, { width: el.naturalWidth, height: el.naturalHeight });
  } finally {
    if (typeof src !== 'string') URL.revokeObjectURL(url);
  }
}

/** The analysis image (with its transparency) and a JPEG of it on white, for saving. */
export async function loadPicture(src: Blob | string): Promise<{ img: Img; dataUrl: string }> {
  const bmp = await decode(src);
  const s = Math.min(1, MAX_SIDE / Math.max(bmp.width, bmp.height));
  const w = Math.max(1, Math.round(bmp.width * s));
  const h = Math.max(1, Math.round(bmp.height * s));
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d', { willReadFrequently: true })!;
  ctx.drawImage(bmp, 0, 0, w, h);
  const data = ctx.getImageData(0, 0, w, h).data;
  // The saved copy: on white, so a transparent PNG keeps a clean look as a JPEG.
  const flat = document.createElement('canvas');
  flat.width = w;
  flat.height = h;
  const fctx = flat.getContext('2d')!;
  fctx.fillStyle = '#ffffff';
  fctx.fillRect(0, 0, w, h);
  fctx.drawImage(canvas, 0, 0);
  if ('close' in bmp && typeof bmp.close === 'function') bmp.close();
  return { img: { width: w, height: h, data }, dataUrl: flat.toDataURL('image/jpeg', 0.88) };
}
