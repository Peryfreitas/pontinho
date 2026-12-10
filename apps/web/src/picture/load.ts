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
  return draw(bmp, 0, 0, bmp.width, bmp.height);
}

/**
 * A part of a picture as its own analysis image (a figure of a character sheet): `box` in shares of the picture's
 * width and height. Read from the full picture, so a small figure keeps all the detail the file has.
 */
export async function loadCrop(src: Blob | string, box: { x0: number; y0: number; x1: number; y1: number }): Promise<{ img: Img; dataUrl: string }> {
  const bmp = await decode(src);
  const sx = Math.max(0, Math.floor(box.x0 * bmp.width)), sy = Math.max(0, Math.floor(box.y0 * bmp.height));
  const sw = Math.max(1, Math.min(bmp.width, Math.ceil(box.x1 * bmp.width)) - sx), sh = Math.max(1, Math.min(bmp.height, Math.ceil(box.y1 * bmp.height)) - sy);
  return draw(bmp, sx, sy, sw, sh);
}

function draw(bmp: CanvasImageSource & { width: number; height: number }, sx: number, sy: number, sw: number, sh: number): { img: Img; dataUrl: string } {
  const s = Math.min(1, MAX_SIDE / Math.max(sw, sh));
  const w = Math.max(1, Math.round(sw * s));
  const h = Math.max(1, Math.round(sh * s));
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d', { willReadFrequently: true })!;
  ctx.drawImage(bmp, sx, sy, sw, sh, 0, 0, w, h);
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
