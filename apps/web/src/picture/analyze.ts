/**
 * On-device picture analysis. Everything here is plain arithmetic on pixels: it runs offline on her phone and the
 * picture never leaves the device. Coordinates are those of the analysis image (the picture scaled down, see MAX_SIDE).
 *
 * 1. Cut-out: the background is what can be reached from the picture's edges without crossing a colour edge
 *    (a flood fill from the border in CIELAB), or the picture's own transparency when it has some. Background seen
 *    through a closed gap (between touching feet) is then dropped too.
 * 2. Measures: the character's width, row by row, gives the head (from the top down to where the width drops: the
 *    neck), the legs (rows where the centre is empty between two legs) and the width ratio body ÷ head, which picks
 *    chibi or classic with the calibration study's rule (chibi when body ÷ head ≤ 0.70).
 * 3. Colours: k-means in CIELAB over the character's pixels, then the colour that dominates where each part of a
 *    standing doll usually is (hair at the crown, skin in the middle of the face, the top under the neck…).
 */

/** Longest side of the analysis image, px. Big enough for colours and proportions, small enough for a phone. */
export const MAX_SIDE = 420;

export interface Img {
  width: number;
  height: number;
  /** RGBA, row by row. */
  data: Uint8ClampedArray | Uint8Array;
}
/** 1 = character, 0 = background; one byte per pixel. */
export type Mask = Uint8Array;

// ─── Colour ─────────────────────────────────────────────────────────────────────────────────────
const LIN = Float64Array.from({ length: 256 }, (_, i) => {
  const c = i / 255;
  return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
});
const f = (t: number) => (t > 216 / 24389 ? Math.cbrt(t) : (24389 / 27 * t + 16) / 116);

export function rgbToLab(r: number, g: number, b: number): [number, number, number] {
  const R = LIN[r], G = LIN[g], B = LIN[b];
  const x = (R * 0.4124564 + G * 0.3575761 + B * 0.1804375) / 0.95047;
  const y = R * 0.2126729 + G * 0.7151522 + B * 0.072175;
  const z = (R * 0.0193339 + G * 0.119192 + B * 0.9503041) / 1.08883;
  const fx = f(x), fy = f(y), fz = f(z);
  return [116 * fy - 16, 500 * (fx - fy), 200 * (fy - fz)];
}

export function labToHex(L: number, a: number, b: number): string {
  const fy = (L + 16) / 116;
  const fx = fy + a / 500;
  const fz = fy - b / 200;
  const inv = (t: number) => (t ** 3 > 216 / 24389 ? t ** 3 : (116 * t - 16) / (24389 / 27));
  const x = inv(fx) * 0.95047, y = inv(fy), z = inv(fz) * 1.08883;
  const lin = [
    x * 3.2404542 - y * 1.5371385 - z * 0.4985314,
    -x * 0.969266 + y * 1.8760108 + z * 0.041556,
    x * 0.0556434 - y * 0.2040259 + z * 1.0572252,
  ];
  return (
    '#' +
    lin
      .map((c) => {
        const s = c <= 0.0031308 ? 12.92 * c : 1.055 * Math.max(c, 0) ** (1 / 2.4) - 0.055;
        return Math.round(Math.min(1, Math.max(0, s)) * 255).toString(16).padStart(2, '0');
      })
      .join('')
  );
}

export function hexToLab(hex: string): [number, number, number] {
  const n = parseInt(hex.slice(1), 16);
  return rgbToLab((n >> 16) & 255, (n >> 8) & 255, n & 255);
}

/** Lab of every pixel (3 numbers per pixel). */
export function toLab(img: Img): Float32Array {
  const n = img.width * img.height;
  const out = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) {
    const [L, a, b] = rgbToLab(img.data[i * 4], img.data[i * 4 + 1], img.data[i * 4 + 2]);
    out[i * 3] = L;
    out[i * 3 + 1] = a;
    out[i * 3 + 2] = b;
  }
  return out;
}

function dist(lab: ArrayLike<number>, i: number, c: ArrayLike<number>, j: number): number {
  const dL = lab[i * 3] - c[j * 3], da = lab[i * 3 + 1] - c[j * 3 + 1], db = lab[i * 3 + 2] - c[j * 3 + 2];
  return Math.sqrt(dL * dL + da * da + db * db);
}

function mulberry32(seed: number) {
  return () => {
    seed |= 0;
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** k-means on Lab points (k-means++ start with a fixed seed, so the same picture always gives the same colours). */
export function kmeans(pts: Float32Array, k: number, seed = 7, iters = 14): { centers: Float32Array; counts: number[] } {
  const n = pts.length / 3;
  k = Math.max(1, Math.min(k, n));
  const rnd = mulberry32(seed);
  const centers = new Float32Array(k * 3);
  const first = Math.floor(rnd() * n);
  centers.set(pts.subarray(first * 3, first * 3 + 3), 0);
  const d2 = new Float64Array(n).fill(Infinity);
  for (let c = 1; c < k; c++) {
    let sum = 0;
    for (let i = 0; i < n; i++) {
      const d = dist(pts, i, centers, c - 1) ** 2;
      if (d < d2[i]) d2[i] = d;
      sum += d2[i];
    }
    let r = rnd() * sum, pick = n - 1;
    for (let i = 0; i < n; i++) {
      r -= d2[i];
      if (r <= 0) {
        pick = i;
        break;
      }
    }
    centers.set(pts.subarray(pick * 3, pick * 3 + 3), c * 3);
  }
  const assign = new Int32Array(n);
  let counts: number[] = [];
  for (let it = 0; it < iters; it++) {
    const sums = new Float64Array(k * 3);
    counts = new Array<number>(k).fill(0);
    for (let i = 0; i < n; i++) {
      let best = 0, bd = Infinity;
      for (let c = 0; c < k; c++) {
        const d = dist(pts, i, centers, c);
        if (d < bd) {
          bd = d;
          best = c;
        }
      }
      assign[i] = best;
      counts[best]++;
      sums[best * 3] += pts[i * 3];
      sums[best * 3 + 1] += pts[i * 3 + 1];
      sums[best * 3 + 2] += pts[i * 3 + 2];
    }
    for (let c = 0; c < k; c++) if (counts[c]) for (let j = 0; j < 3; j++) centers[c * 3 + j] = sums[c * 3 + j] / counts[c];
  }
  return { centers, counts };
}

// ─── Cut-out ────────────────────────────────────────────────────────────────────────────────────
export type CutMethod = 'alpha' | 'border' | 'none';

/** Keeps the character's parts (components of at least 3 % of the biggest one); drops specks. */
function keepMainParts(mask: Mask, w: number, h: number): Mask {
  const label = new Int32Array(w * h).fill(-1);
  const sizes: number[] = [];
  const stack: number[] = [];
  for (let s = 0; s < w * h; s++) {
    if (!mask[s] || label[s] >= 0) continue;
    const id = sizes.length;
    let size = 0;
    label[s] = id;
    stack.push(s);
    while (stack.length) {
      const p = stack.pop()!;
      size++;
      const x = p % w, y = (p / w) | 0;
      if (x > 0 && mask[p - 1] && label[p - 1] < 0) (label[p - 1] = id), stack.push(p - 1);
      if (x < w - 1 && mask[p + 1] && label[p + 1] < 0) (label[p + 1] = id), stack.push(p + 1);
      if (y > 0 && mask[p - w] && label[p - w] < 0) (label[p - w] = id), stack.push(p - w);
      if (y < h - 1 && mask[p + w] && label[p + w] < 0) (label[p + w] = id), stack.push(p + w);
    }
    sizes.push(size);
  }
  const biggest = Math.max(0, ...sizes);
  const out = new Uint8Array(w * h);
  for (let p = 0; p < w * h; p++) if (label[p] >= 0 && sizes[label[p]] >= 0.03 * biggest) out[p] = 1;
  return out;
}

/**
 * Background seen through a gap the outline closes (between touching feet, between a hanging arm and the body) cannot
 * be reached from the picture's edge, so the cut-out keeps it, and the legs then look joined. A patch of the
 * background's colour inside the character is dropped when it is in the character's lower half (never an eye's white),
 * small (never a white shirt) and narrow (a gap, never a white sock or glove). `bgDist` gives a pixel's colour
 * distance to the background; `t` is the distance under which it counts as background.
 */
export function dropTrappedBackground(mask: Mask, w: number, h: number, bgDist: (p: number) => number, t: number): Mask {
  let top = h, bottom = -1, left = w, right = -1, area = 0;
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++)
      if (mask[y * w + x]) {
        area++;
        if (y < top) top = y;
        if (y > bottom) bottom = y;
        if (x < left) left = x;
        if (x > right) right = x;
      }
  if (!area) return mask;
  const H = bottom - top + 1, W = right - left + 1;
  const out = mask.slice();
  const seen = new Uint8Array(w * h);
  for (let s = 0; s < w * h; s++) {
    if (!mask[s] || seen[s] || bgDist(s) >= t) continue;
    const comp = [s];
    seen[s] = 1;
    const rowMin = new Map<number, number>(), rowMax = new Map<number, number>();
    let sumY = 0;
    for (let k = 0; k < comp.length; k++) {
      const p = comp[k], x = p % w, y = (p / w) | 0;
      sumY += y;
      rowMin.set(y, Math.min(rowMin.get(y) ?? x, x));
      rowMax.set(y, Math.max(rowMax.get(y) ?? x, x));
      for (const q of [x > 0 ? p - 1 : -1, x < w - 1 ? p + 1 : -1, y > 0 ? p - w : -1, y < h - 1 ? p + w : -1])
        if (q >= 0 && mask[q] && !seen[q] && bgDist(q) < t) (seen[q] = 1), comp.push(q);
    }
    const widths = [...rowMin.keys()].map((y) => rowMax.get(y)! - rowMin.get(y)! + 1).sort((a, b) => a - b);
    const lower = sumY / comp.length >= top + 0.45 * H;
    if (comp.length >= 6 && lower && comp.length <= 0.04 * area && widths[widths.length >> 1] <= 0.1 * W) for (const p of comp) out[p] = 0;
  }
  return out;
}

/** Share of pixels that are character. */
export function coverage(mask: Mask): number {
  let n = 0;
  for (let i = 0; i < mask.length; i++) n += mask[i];
  return mask.length ? n / mask.length : 0;
}

/**
 * Automatic cut-out. `sensitivity` (0.5–2) scales the colour thresholds: higher removes more.
 * Returns method 'none' (everything kept) when no background could be told apart.
 */
export function autoMask(img: Img, lab: Float32Array, sensitivity = 1): { mask: Mask; method: CutMethod } {
  const { width: w, height: h, data } = img;
  const n = w * h;
  // Transparent pictures (official art is often a PNG cut-out): use the transparency.
  let clear = 0;
  for (let i = 0; i < n; i++) if (data[i * 4 + 3] < 32) clear++;
  if (clear > 0.01 * n) {
    const m = new Uint8Array(n);
    for (let i = 0; i < n; i++) m[i] = data[i * 4 + 3] >= 128 ? 1 : 0;
    const kept = keepMainParts(m, w, h);
    if (coverage(kept) > 0.01) return { mask: kept, method: 'alpha' };
  }
  // Background colours: the main colours of a 2-pixel band along the edges.
  const border: number[] = [];
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) if (x < 2 || y < 2 || x >= w - 2 || y >= h - 2) border.push(y * w + x);
  const bpts = new Float32Array(border.length * 3);
  border.forEach((p, i) => bpts.set(lab.subarray(p * 3, p * 3 + 3), i * 3));
  const bk = kmeans(bpts, 4, 3, 8);
  const refs: number[] = [];
  bk.counts.forEach((c, i) => c >= 0.1 * border.length && refs.push(i));
  const near = new Float32Array(n);
  for (let p = 0; p < n; p++) {
    let d = Infinity;
    for (const r of refs) d = Math.min(d, dist(lab, p, bk.centers, r));
    near[p] = d;
  }
  const dRef = (p: number) => near[p];
  const tRef = 15 * sensitivity, tLoc = 3.5 * sensitivity;
  // Flood fill from the edges: a pixel is background when it is close to a background colour, or close to its
  // background neighbour while not too far from one (soft shadows and gradients).
  const bg = new Uint8Array(n);
  const queue = new Int32Array(n);
  let head = 0, tail = 0;
  for (const p of border) if (!bg[p] && dRef(p) < tRef) (bg[p] = 1), (queue[tail++] = p);
  while (head < tail) {
    const p = queue[head++];
    const x = p % w, y = (p / w) | 0;
    const nb = [x > 0 ? p - 1 : -1, x < w - 1 ? p + 1 : -1, y > 0 ? p - w : -1, y < h - 1 ? p + w : -1];
    for (const q of nb) {
      if (q < 0 || bg[q]) continue;
      const dr = dRef(q);
      if (dr < tRef || (dist(lab, q, lab, p) < tLoc && dr < 2.5 * tRef)) {
        bg[q] = 1;
        queue[tail++] = q;
      }
    }
  }
  const m = new Uint8Array(n);
  for (let i = 0; i < n; i++) m[i] = bg[i] ? 0 : 1;
  const kept = keepMainParts(m, w, h);
  const cov = coverage(kept);
  if (cov < 0.02 || cov > 0.97) return { mask: new Uint8Array(n).fill(1), method: 'none' };
  return { mask: dropTrappedBackground(kept, w, h, dRef, tRef), method: 'border' };
}

export interface Rect {
  x0: number;
  y0: number;
  x1: number;
  y1: number;
}

/**
 * Cut-out inside a frame she drew around the character (for busy pictures). Outside the frame is background. Inside,
 * each pixel goes to the closer of two colour models: the background's (colours outside the frame) and the character's
 * (colours in the middle of the frame). Then the result is smoothed, holes are filled, and only the parts touching the
 * middle of the frame are kept.
 */
export function frameMask(lab: Float32Array, w: number, h: number, rect: Rect, sensitivity = 1): Mask {
  const x0 = Math.max(0, Math.round(Math.min(rect.x0, rect.x1))), x1 = Math.min(w - 1, Math.round(Math.max(rect.x0, rect.x1)));
  const y0 = Math.max(0, Math.round(Math.min(rect.y0, rect.y1))), y1 = Math.min(h - 1, Math.round(Math.max(rect.y0, rect.y1)));
  const n = w * h;
  const mask = new Uint8Array(n);
  if (x1 - x0 < 4 || y1 - y0 < 4) return mask;
  const sample = (keep: (x: number, y: number) => boolean) => {
    const idx: number[] = [];
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (keep(x, y)) idx.push(y * w + x);
    const step = Math.max(1, Math.floor(idx.length / 12000));
    const pts: number[] = [];
    for (let j = 0; j < idx.length; j += step) pts.push(lab[idx[j] * 3], lab[idx[j] * 3 + 1], lab[idx[j] * 3 + 2]);
    return new Float32Array(pts);
  };
  const inside = (x: number, y: number) => x >= x0 && x <= x1 && y >= y0 && y <= y1;
  // Background: outside the frame (or, when the frame is the whole picture, a thin band along its edges).
  let bgPts = sample((x, y) => !inside(x, y));
  if (bgPts.length < 300) bgPts = sample((x, y) => x - x0 < 3 || x1 - x < 3 || y - y0 < 3 || y1 - y < 3);
  const mx = (x1 - x0) * 0.22, my = (y1 - y0) * 0.15;
  const fgPts = sample((x, y) => x > x0 + mx && x < x1 - mx && y > y0 + my && y < y1 - my);
  const bg = kmeans(bgPts, 10, 5, 10);
  const fg = kmeans(fgPts, 10, 9, 10);
  const near = (p: number, c: Float32Array, counts: number[]) => {
    let d = Infinity;
    for (let k = 0; k < counts.length; k++) if (counts[k]) d = Math.min(d, dist(lab, p, c, k));
    return d;
  };
  // A pixel is character when it is closer to the character's colours, or unlike any background colour (parts near
  // the frame's edge, such as the hair, are not in the middle sample). Where both are close (dark hair on a dark
  // background), its place decides: towards the middle of the frame the character wins, towards the edges the background.
  const far = 16 * sensitivity, mid = (x0 + x1) / 2, halfW = (x1 - x0) / 2;
  let raw = new Uint8Array(n);
  for (let y = y0; y <= y1; y++)
    for (let x = x0; x <= x1; x++) {
      const p = y * w + x;
      const dB = near(p, bg.centers, bg.counts);
      const bias = (1.3 - 0.6 * (1 - Math.abs(x - mid) / halfW)) / sensitivity;
      raw[p] = dB > far || near(p, fg.centers, fg.counts) * bias < dB ? 1 : 0;
    }
  // Smooth twice with a 3 × 3 majority.
  for (let k = 0; k < 2; k++) {
    const out = new Uint8Array(n);
    for (let y = y0; y <= y1; y++)
      for (let x = x0; x <= x1; x++) {
        let s = 0;
        for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) s += raw[Math.min(h - 1, Math.max(0, y + dy)) * w + Math.min(w - 1, Math.max(0, x + dx))];
        out[y * w + x] = s >= 5 ? 1 : 0;
      }
    raw = out;
  }
  // Fill holes: background not reachable from the frame's edge is inside the character.
  const reach = new Uint8Array(n);
  const stack: number[] = [];
  for (let y = y0; y <= y1; y++)
    for (let x = x0; x <= x1; x++)
      if ((x === x0 || x === x1 || y === y0 || y === y1) && !raw[y * w + x]) (reach[y * w + x] = 1), stack.push(y * w + x);
  while (stack.length) {
    const p = stack.pop()!;
    const x = p % w, y = (p / w) | 0;
    for (const [qx, qy] of [[x - 1, y], [x + 1, y], [x, y - 1], [x, y + 1]]) {
      if (qx < x0 || qx > x1 || qy < y0 || qy > y1) continue;
      const q = qy * w + qx;
      if (!raw[q] && !reach[q]) (reach[q] = 1), stack.push(q);
    }
  }
  for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) mask[y * w + x] = reach[y * w + x] ? 0 : 1;
  // Keep the parts that reach the middle of the frame.
  const cx0 = Math.round(x0 + mx), cx1 = Math.round(x1 - mx), cy0 = Math.round(y0 + my), cy1 = Math.round(y1 - my);
  const keep = new Uint8Array(n);
  for (let y = cy0; y <= cy1; y++) for (let x = cx0; x <= cx1; x++) if (mask[y * w + x] && !keep[y * w + x]) (keep[y * w + x] = 1), stack.push(y * w + x);
  while (stack.length) {
    const p = stack.pop()!;
    const x = p % w, y = (p / w) | 0;
    for (const q of [x > 0 ? p - 1 : -1, x < w - 1 ? p + 1 : -1, y > 0 ? p - w : -1, y < h - 1 ? p + w : -1]) if (q >= 0 && mask[q] && !keep[q]) (keep[q] = 1), stack.push(q);
  }
  return keepMainParts(keep, w, h);
}

/**
 * Her correction: a tap paints the connected patch of similar colour around the point as background (0) or character (1).
 * Returns a new mask, or the same one when the tap is outside the picture.
 */
export function paintRegion(lab: Float32Array, w: number, h: number, mask: Mask, x: number, y: number, value: 0 | 1, sensitivity = 1, within?: Rect): Mask {
  x = Math.round(x);
  y = Math.round(y);
  if (x < 0 || y < 0 || x >= w || y >= h) return mask;
  const bx0 = within ? Math.min(within.x0, within.x1) : 0, bx1 = within ? Math.max(within.x0, within.x1) : w - 1;
  const by0 = within ? Math.min(within.y0, within.y1) : 0, by1 = within ? Math.max(within.y0, within.y1) : h - 1;
  if (value === 1 && (x < bx0 || x > bx1 || y < by0 || y > by1)) return mask;
  const out = mask.slice();
  const seed = y * w + x;
  const seen = new Uint8Array(w * h);
  const stack = [seed];
  seen[seed] = 1;
  const t = 14 * sensitivity;
  while (stack.length) {
    const p = stack.pop()!;
    out[p] = value;
    const px = p % w, py = (p / w) | 0;
    const nb = [px > 0 ? p - 1 : -1, px < w - 1 ? p + 1 : -1, py > 0 ? p - w : -1, py < h - 1 ? p + w : -1];
    for (const q of nb) {
      if (q < 0 || seen[q]) continue;
      seen[q] = 1;
      const qx = q % w, qy = (q / w) | 0;
      // Giving back stays inside her frame (dark hair must not pull in a dark background).
      if (value === 1 && (qx < bx0 || qx > bx1 || qy < by0 || qy > by1)) continue;
      if (dist(lab, q, lab, seed) < t) stack.push(q);
    }
  }
  return out;
}

/** Mask shrunk by `r` pixels (drops the blended edge pixels before colours are sampled). */
export function erode(mask: Mask, w: number, h: number, r = 1): Mask {
  let cur = mask;
  for (let k = 0; k < r; k++) {
    const out = new Uint8Array(w * h);
    for (let y = 1; y < h - 1; y++)
      for (let x = 1; x < w - 1; x++) {
        const p = y * w + x;
        out[p] = cur[p] & cur[p - 1] & cur[p + 1] & cur[p - w] & cur[p + w];
      }
    cur = out;
  }
  return cur;
}

/** Run-length code of a mask, for saving: "w,h,run,run,…" starting with a run of 0. */
export function encodeMask(mask: Mask, w: number, h: number): string {
  const runs: number[] = [];
  let v = 0, n = 0;
  for (let i = 0; i < mask.length; i++) {
    if (mask[i] === v) n++;
    else {
      runs.push(n);
      v = mask[i];
      n = 1;
    }
  }
  runs.push(n);
  return [w, h, ...runs].join(',');
}

export function decodeMask(s: string): { mask: Mask; w: number; h: number } {
  const [w, h, ...runs] = s.split(',').map(Number);
  const mask = new Uint8Array(w * h);
  let i = 0, v = 0;
  for (const r of runs) {
    if (v) mask.fill(1, i, i + r);
    i += r;
    v ^= 1;
  }
  return { mask, w, h };
}

// ─── Measures ───────────────────────────────────────────────────────────────────────────────────
export interface Measures {
  top: number;
  bottom: number;
  left: number;
  right: number;
  /** Centre column of the character. */
  cx: number;
  /** First row below the head. */
  neck: number;
  /** First row of the head itself: things narrower than a third of the head above it (horns, ears, a staff's top) left out. */
  headTop: number;
  /** First row of the legs (where the centre is empty between them), when they are apart. */
  legs: number | null;
  neckFound: boolean;
  headW: number;
  headH: number;
  bodyW: number;
  headShape: 'round' | 'wide_oval';
  /** Body width ÷ head width. */
  ratio: number;
  proportions: 'chibi' | 'classic';
}

/** Width of the run of character pixels through the centre column (or the nearest run), per row. */
function coreWidths(mask: Mask, w: number, top: number, bottom: number, cx: number): number[] {
  const out: number[] = [];
  const reach = Math.max(2, Math.round(0.06 * w));
  for (let y = top; y <= bottom; y++) {
    const row = y * w;
    let x0 = -1;
    for (let d = 0; d <= reach && x0 < 0; d++) {
      if (cx - d >= 0 && mask[row + cx - d]) x0 = cx - d;
      else if (cx + d < w && mask[row + cx + d]) x0 = cx + d;
    }
    if (x0 < 0) {
      out.push(0);
      continue;
    }
    let a = x0, b = x0;
    while (a > 0 && mask[row + a - 1]) a--;
    while (b < w - 1 && mask[row + b + 1]) b++;
    out.push(b - a + 1);
  }
  return out;
}

const median = (xs: number[]) => {
  const s = xs.filter((x) => x > 0).sort((a, b) => a - b);
  return s.length ? s[s.length >> 1] : 0;
};

/**
 * Proportions from the cut-out. `guides` are her corrections of the neck and legs rows.
 * Returns null when the cut-out is empty.
 */
export function measure(mask: Mask, w: number, h: number, guides: { neck?: number; legs?: number | null } = {}): Measures | null {
  let top = h, bottom = -1, left = w, right = -1;
  let sumX = 0, count = 0;
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++)
      if (mask[y * w + x]) {
        if (y < top) top = y;
        if (y > bottom) bottom = y;
        if (x < left) left = x;
        if (x > right) right = x;
        sumX += x;
        count++;
      }
  if (!count || bottom - top < 8) return null;
  const H = bottom - top + 1;
  // Centre: the middle of the character's widest part in its upper half is steadier than the mean (held items, hair).
  const cx0 = Math.round(sumX / count);
  const raw = coreWidths(mask, w, top, bottom, cx0);
  const core = raw.map((_, i) => median(raw.slice(Math.max(0, i - 2), i + 3)));
  const at = (y: number) => core[Math.min(core.length - 1, Math.max(0, y - top))];

  // The head's width is the width it keeps over several rows: a thin wide thing (a hat's brim, a crown's band) is not
  // the head. Sustained width = a low percentile (the quarter mark) of the widths within ±4 % of the height.
  const k = Math.max(1, Math.round(0.04 * H));
  const sus = core.map((_, i) => {
    const win = core.slice(Math.max(0, i - k), Math.min(core.length, i + k + 1)).sort((a, b) => a - b);
    return win[Math.floor(0.25 * (win.length - 1))];
  });
  const susAt = (y: number) => sus[Math.min(sus.length - 1, Math.max(0, y - top))];
  // Head: widest in the upper half, ending where the width first drops below 80 % of it.
  let headRow = top;
  for (let y = top; y <= top + Math.round(0.5 * H); y++) if (susAt(y) > susAt(headRow)) headRow = y;
  let headW = susAt(headRow);
  let neck = -1;
  for (let y = headRow + 1; y <= top + Math.round(0.7 * H); y++)
    if (at(y) < 0.8 * headW) {
      // The narrowest row just below the drop.
      let best = y;
      for (let z = y; z <= Math.min(bottom, y + Math.round(0.06 * H)); z++) if (at(z) < at(best)) best = z;
      neck = best;
      break;
    }
  const neckFound = neck > 0;
  if (guides.neck !== undefined) neck = guides.neck;
  else if (!neckFound) neck = top + Math.round(0.36 * H);
  neck = Math.min(bottom - 2, Math.max(top + 2, neck));
  headW = 0;
  for (let y = top; y < neck; y++) headW = Math.max(headW, susAt(y));
  // The head's own top: the first row a quarter as wide as the head (ears, horns and a staff's top beside the head are
  // not on the centre line). Under a hat's brim (a row much wider than the head in the head's upper part), the brim.
  let headTop = top;
  while (headTop < neck - 2 && at(headTop) < 0.25 * headW) headTop++;
  for (let y = headTop; y < headTop + 0.4 * (neck - headTop); y++)
    if (at(y) > 1.15 * headW) {
      headTop = y;
      break;
    }
  const headH = neck - headTop;
  const fullH = bottom - headTop + 1;

  // Legs: rows near the bottom where the centre is empty with character on both sides.
  let legs: number | null = null;
  const probe = Math.max(4, Math.round(0.6 * headW));
  const slack = Math.max(1, Math.round(0.12 * headW));
  const splitAt = (y: number, x: number) => {
    const row = y * w;
    if (x < 0 || x >= w || mask[row + x]) return false;
    let l = false, r = false;
    for (let d = 1; d <= probe; d++) {
      if (x - d >= 0 && mask[row + x - d]) l = true;
      if (x + d < w && mask[row + x + d]) r = true;
    }
    return l && r;
  };
  // The gap between the legs, on the centre line or near it (a held whip or bag shifts the centre).
  const split = (y: number) => {
    for (let d = 0; d <= slack; d++) if (splitAt(y, cx0 - d) || splitAt(y, cx0 + d)) return true;
    return false;
  };
  let y = bottom - Math.round(0.03 * H);
  const lowest = bottom - Math.round(0.3 * (bottom - neck));
  while (y > lowest && !split(y)) y--;
  if (y > lowest) {
    let gap = 0;
    let topSplit = y;
    for (let z = y; z > neck + 2 && gap <= 2; z--) {
      if (split(z)) {
        topSplit = z;
        gap = 0;
      } else gap++;
    }
    legs = topSplit;
  }
  if (guides.legs !== undefined) legs = guides.legs;

  const torsoEnd = legs ?? neck + Math.round(0.55 * (bottom - neck));
  const T = Math.max(2, torsoEnd - neck);
  const bodyRows: number[] = [];
  for (let z = neck + Math.round(0.15 * T); z <= neck + Math.round(0.7 * T); z++) bodyRows.push(at(z));
  const bodyW = median(bodyRows) || headW;
  const ratio = headW ? bodyW / headW : 1;
  const aspect = headH ? headW / headH : 1;
  return {
    top, bottom, left, right, cx: cx0, neck, headTop, legs, neckFound, headW, headH, bodyW,
    headShape: aspect >= 1.1 ? 'wide_oval' : 'round',
    ratio,
    proportions: suggestProportions(headH / fullH, ratio),
  };
}

/**
 * Chibi or classic. The head's share of the height decides when it is clear (her chibi ≈ 0.36, the classic dolls of
 * the calibration study ≈ 0.23); in between, the study's width rule (chibi when body ÷ head ≤ 0.70).
 */
export function suggestProportions(headShare: number, ratio: number): 'chibi' | 'classic' {
  if (headShare >= 0.31) return 'chibi';
  if (headShare <= 0.26) return 'classic';
  return ratio <= 0.7 ? 'chibi' : 'classic';
}

/**
 * Where the face ends: going down the middle of the head, the first row after which the face's colours (skin, and hair
 * when given) stop for good, at least 12 % of the character's height (the top or the shirt). Glasses, eyes or a mouth
 * interrupt the face only briefly, so they are passed. Long hair, wings or raised arms hide the neck in the outline;
 * the face's colour does not. Returns null when the face's colour never stops (an animal whose fur goes on, a bare
 * torso).
 */
export function faceEnd(index: Uint8Array, w: number, m: Measures, skin: number, hair?: number): number | null {
  const half = Math.max(2, Math.round(0.15 * m.headW));
  const H = m.bottom - m.headTop + 1;
  const share = (y: number) => {
    let c = 0, n = 0;
    for (let x = m.cx - half; x <= m.cx + half; x++) {
      const v = index[y * w + x];
      if (v === 255) continue;
      n++;
      if (v === skin || v === hair) c++;
    }
    return n ? c / n : 0;
  };
  // The face starts where the middle is mostly skin.
  let y = m.headTop;
  const last = m.top + Math.round(0.7 * (m.bottom - m.top));
  while (y < last) {
    let c = 0, n = 0;
    for (let x = m.cx - half; x <= m.cx + half; x++) {
      const v = index[y * w + x];
      if (v !== 255) (n++, v === skin && c++);
    }
    if (n && c / n >= 0.5) break;
    y++;
  }
  const L = Math.round(0.12 * H);
  for (; y < last; y++) {
    if (share(y) >= 0.3) continue;
    let back = false;
    for (let z = y + 1; z <= Math.min(m.bottom, y + L) && !back; z++) back = share(z) >= 0.5 && share(Math.min(m.bottom, z + 1)) >= 0.5;
    if (!back) return y >= m.headTop + 0.12 * H ? y : null;
  }
  return null;
}

/**
 * Width of one colour (and colours close to it) through the centre, median over a stretch of the torso (from and to are
 * shares of it, from the neck): the top's colour gives the body's width without the arms; the bottom's, a skirt's.
 * `count`: the number of the colour's pixels in the run instead of its span (a held thing's outline next to the
 * shorts does not widen them).
 */
export function bodyWidthByColour(index: Uint8Array, w: number, m: Measures, swatches: Swatch[], top: number, from = 0.15, to = 0.6, count = false): number {
  const ok = new Set<number>();
  swatches.forEach((s, i) => {
    const t = swatches[top].lab;
    if (Math.hypot(s.lab[0] - t[0], s.lab[1] - t[1], s.lab[2] - t[2]) < 14) ok.add(i);
  });
  const end = m.legs ?? m.neck + Math.round(0.55 * (m.bottom - m.neck));
  const T = end - m.neck;
  const widths: number[] = [];
  for (let y = m.neck + Math.round(from * T); y <= m.neck + Math.round(to * T); y++) {
    const row = y * w;
    let x0 = -1;
    for (let d = 0; d <= Math.round(0.1 * m.headW) && x0 < 0; d++) {
      if (ok.has(index[row + m.cx - d])) x0 = m.cx - d;
      else if (ok.has(index[row + m.cx + d])) x0 = m.cx + d;
    }
    if (x0 < 0) continue;
    // Allow small gaps (texture, a printed number) of another colour inside the run.
    const maxGap = Math.max(3, Math.round(0.12 * m.headW));
    let n = 1;
    const run = (dir: -1 | 1) => {
      let x = x0, gap = 0, last = x0;
      while (x + dir >= 0 && x + dir < w && gap <= maxGap) {
        x += dir;
        if (ok.has(index[row + x])) {
          last = x;
          gap = 0;
          n++;
        } else gap++;
      }
      return last;
    };
    const span = run(1) - run(-1) + 1;
    widths.push(count ? n : span);
  }
  return median(widths);
}

// ─── Colours of the character ───────────────────────────────────────────────────────────────────
export interface Swatch {
  lab: [number, number, number];
  hex: string;
  /** Share of the character's pixels. */
  share: number;
}

/**
 * The character's main colours (at most `k`), biggest first, and for every character pixel the index of its colour
 * (255 for background).
 */
export function colours(lab: Float32Array, mask: Mask, w: number, h: number, k = 8): { swatches: Swatch[]; index: Uint8Array } {
  const inner = erode(mask, w, h, 1);
  const use = coverage(inner) > 0.002 ? inner : mask;
  const idx: number[] = [];
  for (let i = 0; i < use.length; i++) if (use[i]) idx.push(i);
  const step = Math.max(1, Math.floor(idx.length / 15000));
  const pts = new Float32Array(Math.ceil(idx.length / step) * 3);
  let n = 0;
  for (let j = 0; j < idx.length; j += step) pts.set(lab.subarray(idx[j] * 3, idx[j] * 3 + 3), 3 * n++);
  const index = new Uint8Array(w * h).fill(255);
  if (!n) return { swatches: [], index };
  const km = kmeans(pts.subarray(0, n * 3), k);
  // Merge near-identical colours, drop the tiny ones (blended edges, highlights).
  let groups = km.counts.map((c, i) => ({ c, L: km.centers[i * 3], a: km.centers[i * 3 + 1], b: km.centers[i * 3 + 2] })).filter((g) => g.c > 0);
  let merged = true;
  while (merged) {
    merged = false;
    outer: for (let i = 0; i < groups.length; i++)
      for (let j = i + 1; j < groups.length; j++) {
        const A = groups[i], B = groups[j];
        if (Math.hypot(A.L - B.L, A.a - B.a, A.b - B.b) < 9) {
          const c = A.c + B.c;
          groups[i] = { c, L: (A.L * A.c + B.L * B.c) / c, a: (A.a * A.c + B.a * B.c) / c, b: (A.b * A.c + B.b * B.c) / c };
          groups.splice(j, 1);
          merged = true;
          break outer;
        }
      }
  }
  groups = groups.filter((g) => g.c >= 0.008 * n).sort((x, y) => y.c - x.c);
  const centers = new Float32Array(groups.length * 3);
  groups.forEach((g, i) => centers.set([g.L, g.a, g.b], i * 3));
  const counts = new Array<number>(groups.length).fill(0);
  for (let p = 0; p < w * h; p++) {
    if (!mask[p]) continue;
    let best = 0, bd = Infinity;
    for (let c = 0; c < groups.length; c++) {
      const d = dist(lab, p, centers, c);
      if (d < bd) {
        bd = d;
        best = c;
      }
    }
    index[p] = best;
    counts[best]++;
  }
  const total = counts.reduce((a, b) => a + b, 0) || 1;
  const swatches = groups.map((g, i) => ({ lab: [g.L, g.a, g.b] as [number, number, number], hex: labToHex(g.L, g.a, g.b), share: counts[i] / total }));
  return { swatches, index };
}

export type Role = 'hair' | 'skin' | 'top' | 'bottom' | 'legs' | 'shoes';

/**
 * Pixels inside a patch of their own colour (the same colour two pixels away up, down, left and right). Outlines and
 * thin lines are left out, so they cannot pass for the hair's or the clothes' colour.
 */
export function solidPixels(index: Uint8Array, w: number, h: number): Uint8Array {
  const out = new Uint8Array(w * h);
  for (let y = 2; y < h - 2; y++)
    for (let x = 2; x < w - 2; x++) {
      const p = y * w + x, v = index[p];
      if (v !== 255 && index[p - 2] === v && index[p + 2] === v && index[p - 2 * w] === v && index[p + 2 * w] === v) out[p] = 1;
    }
  return out;
}

/**
 * Most common colour index inside a box (character pixels only), optionally skipping some colours. Counts solid pixels
 * when the box has enough of them (see solidPixels); share is of the pixels counted.
 */
export function dominant(index: Uint8Array, w: number, h: number, x0: number, x1: number, y0: number, y1: number, skip: number[] = [], solid?: Uint8Array): { i: number; share: number } | undefined {
  const tally = (onlySolid: boolean) => {
    const t = new Map<number, number>();
    let total = 0;
    for (let y = Math.max(0, Math.round(y0)); y <= Math.min(h - 1, Math.round(y1)); y++)
      for (let x = Math.max(0, Math.round(x0)); x <= Math.min(w - 1, Math.round(x1)); x++) {
        const p = y * w + x, v = index[p];
        if (v === 255 || (onlySolid && !solid![p])) continue;
        total++;
        if (!skip.includes(v)) t.set(v, (t.get(v) ?? 0) + 1);
      }
    return { t, total };
  };
  let { t, total } = solid ? tally(true) : tally(false);
  if (solid && total < 0.25 * tally(false).total) ({ t, total } = tally(false));
  let best: { i: number; share: number } | undefined;
  for (const [i, c] of t) if (!best || c > best.share * total) best = { i, share: c / total };
  return best;
}

/**
 * First guess of which colour is which part. A missing role means "not seen" (e.g. no hair). With the swatches, shades
 * of the top's colour (shading on a 3D render) count as the top when looking for the waist.
 */
export function guessRoles(index: Uint8Array, w: number, h: number, m: Measures, swatches?: Swatch[]): Partial<Record<Role, number>> {
  const out: Partial<Record<Role, number>> = {};
  const { cx, top, neck, bottom, headW, headH, bodyW, headTop } = m;
  const T = Math.max(2, (m.legs ?? neck + 0.55 * (bottom - neck)) - neck);
  const solid = solidPixels(index, w, h);
  // The head's height for placing the face: a head is about as tall as it is wide, so when the outline's head runs on
  // (long hair down the sides, a blurred photo), its width keeps the face's box on the face.
  const hh = Math.min(headH, 0.9 * headW);
  // Skin: the middle of the face.
  const skin = dominant(index, w, h, cx - 0.18 * headW, cx + 0.18 * headW, headTop + 0.5 * hh, headTop + 0.85 * hh, [], solid);
  if (skin) out.skin = skin.i;
  // Hair: the main colour other than the skin on the crown (wings or a staff beside the head are not on it); else the
  // whole head's.
  const notSkin = skin ? [skin.i] : [];
  const crown = dominant(index, w, h, cx - 0.3 * headW, cx + 0.3 * headW, headTop, headTop + 0.35 * hh, notSkin, solid);
  const hair = crown && crown.share >= 0.2 ? crown : dominant(index, w, h, cx - headW / 2, cx + headW / 2, headTop, headTop + hh, notSkin, solid);
  if (hair && hair.share >= 0.15) out.hair = hair.i;
  const top_ = dominant(index, w, h, cx - 0.25 * bodyW, cx + 0.25 * bodyW, neck + 0.08 * T, neck + 0.4 * T, [], solid);
  if (top_) out.top = top_.i;
  // Bottom: just below the waist, where the top's colour stops going down the middle (a skirt, shorts, trousers). When
  // it never stops (a dress, a long top), just above where the legs start.
  let waist = -1;
  if (top_) {
    const t = swatches?.[top_.i]?.lab;
    const shade = new Set([top_.i]);
    if (t) swatches!.forEach((s, i) => Math.hypot(s.lab[0] - t[0], s.lab[1] - t[1], s.lab[2] - t[2]) < 18 && shade.add(i));
    const half = Math.max(2, Math.round(0.15 * bodyW));
    let run = 0;
    for (let y = Math.round(neck + 0.4 * T); y < Math.min(bottom, neck + 1.1 * T) && waist < 0; y++) {
      let c = 0, n = 0;
      for (let x = Math.round(cx - half); x <= Math.round(cx + half); x++) {
        const v = index[y * w + x];
        if (v !== 255) (n++, shade.has(v) && c++);
      }
      if (n && c / n < 0.4) {
        if (++run >= 3) waist = y - 2;
      } else run = 0;
    }
  }
  const [b0, b1] = waist > 0 ? [waist, Math.min(waist + 0.3 * T, m.legs ?? Infinity)] : [neck + 0.75 * T, neck + 0.97 * T];
  const bottom_ = dominant(index, w, h, cx - 0.25 * bodyW, cx + 0.25 * bodyW, b0, Math.max(b0 + 2, b1), [], solid);
  if (bottom_) out.bottom = bottom_.i;
  const legTop = m.legs ?? neck + T;
  const shoeH = Math.max(2, 0.06 * (bottom - top));
  // Legs: below the legs line, stopping above the shoes (short legs under a skirt would otherwise read as shoes).
  const legEnd = Math.max(legTop + 2, Math.min(legTop + 0.6 * (bottom - legTop), bottom - 1.5 * shoeH));
  const legs = dominant(index, w, h, cx - 0.4 * bodyW, cx + 0.4 * bodyW, legTop, legEnd, [], solid);
  if (legs) out.legs = legs.i;
  const shoes = dominant(index, w, h, cx - 0.6 * bodyW, cx + 0.6 * bodyW, bottom - 1.2 * shoeH, bottom - 0.25 * shoeH, [], solid);
  if (shoes) out.shoes = shoes.i;
  return out;
}

/**
 * How far the hair falls below the neck, as a share of the character's height (0 = only on the head): the hair-coloured
 * pixels connected to the hair on the head, never crossing the body (trousers or shoes may share the colour), down to
 * the end of the torso at most.
 */
export function hairBelowNeck(index: Uint8Array, w: number, m: Measures, hair: number): number {
  const H = m.bottom - m.top + 1;
  const side = m.bodyW / 2 + Math.max(1, Math.round(0.03 * m.headW));
  const end = m.legs ?? m.neck + Math.round(0.55 * (m.bottom - m.neck));
  const ok = (x: number, y: number) =>
    x >= m.left && x <= m.right && y >= m.top && y <= end && index[y * w + x] === hair && (y < m.neck || Math.abs(x - m.cx) > side);
  const seen = new Uint8Array(index.length);
  const stack: number[] = [];
  for (let y = m.top; y < m.neck; y++) for (let x = m.left; x <= m.right; x++) if (ok(x, y)) (seen[y * w + x] = 1), stack.push(y * w + x);
  const perRow = new Map<number, number>();
  while (stack.length) {
    const p = stack.pop()!;
    const x = p % w, y = (p / w) | 0;
    perRow.set(y, (perRow.get(y) ?? 0) + 1);
    for (const [qx, qy] of [[x - 1, y], [x + 1, y], [x, y - 1], [x, y + 1]])
      if (ok(qx, qy) && !seen[qy * w + qx]) (seen[qy * w + qx] = 1), stack.push(qy * w + qx);
  }
  // Hair ends where it gets thinner than a fourteenth of the head for three rows: a staff or a strap of the same colour
  // beside the body is not hair.
  const minW = Math.max(2, 0.07 * m.headW);
  let low = m.neck, thin = 0;
  for (let y = m.neck; y <= end; y++) {
    if ((perRow.get(y) ?? 0) >= minW) (low = y), (thin = 0);
    else if (++thin >= 3) break;
  }
  return (low - m.neck) / H;
}

/** Widening below the waist (a skirt or a dress): lower torso width ÷ upper torso width, both through the centre. */
export function flare(mask: Mask, w: number, m: Measures): number {
  const end = m.legs ?? m.neck + Math.round(0.55 * (m.bottom - m.neck));
  const T = end - m.neck;
  if (T < 6) return 1;
  const core = coreWidths(mask, w, m.neck, end, m.cx);
  const upper = median(core.slice(Math.round(0.1 * T), Math.round(0.45 * T)));
  const lower = median(core.slice(Math.round(0.7 * T)));
  return upper ? lower / upper : 1;
}

/**
 * Clues that the picture is not of one standing doll: how many separate things touch the ground (a doll stands on two
 * feet, or one when they touch; four legs or tentacles give more), how wide it is for its height, and how many big
 * separate parts there are (two characters side by side).
 */
export function shapeClues(mask: Mask, w: number, h: number, m: Measures): { feet: number; ground: number; aspect: number; parts: number; edge: boolean; small: boolean } {
  const H = m.bottom - m.top + 1, W = m.right - m.left + 1;
  // Ground contacts: runs of character pixels along a row just above the lowest point, the most over a few rows; and
  // how wide the base is (a mug, a pot or a basket stands on a wide flat base; a doll on its feet).
  let feet = 0, ground = 0;
  for (const share of [0.02, 0.04, 0.06]) {
    const y = m.bottom - Math.round(share * H);
    let runs = 0, inRun = false, gap = 0, n = 0;
    for (let x = m.left; x <= m.right; x++) {
      if (mask[y * w + x]) {
        if (!inRun && (runs === 0 || gap >= 2)) runs++;
        inRun = true;
        gap = 0;
        n++;
      } else {
        inRun = false;
        gap++;
      }
    }
    feet = Math.max(feet, runs);
    ground = Math.max(ground, n / W);
  }
  // Big separate parts: connected parts of at least a third of the biggest, side by side.
  const label = new Int32Array(w * h).fill(-1);
  const sizes: number[] = [];
  for (let s = 0; s < w * h; s++) {
    if (!mask[s] || label[s] >= 0) continue;
    const id = sizes.length, stack = [s];
    label[s] = id;
    let n = 0;
    while (stack.length) {
      const p = stack.pop()!, x = p % w, y = (p / w) | 0;
      n++;
      for (const q of [x > 0 ? p - 1 : -1, x < w - 1 ? p + 1 : -1, y > 0 ? p - w : -1, y < h - 1 ? p + w : -1]) if (q >= 0 && mask[q] && label[q] < 0) (label[q] = id), stack.push(q);
    }
    sizes.push(n);
  }
  const biggest = Math.max(0, ...sizes);
  const parts = sizes.filter((n) => n >= biggest / 3).length;
  // Cut off by the picture's edge: a wide stretch of character along an edge (a tightly cropped picture only grazes
  // its edges). Not judged when the cut-out is the whole picture.
  let topN = 0, bottomN = 0, leftN = 0, rightN = 0;
  for (let x = 0; x < w; x++) (topN += mask[x]), (bottomN += mask[(h - 1) * w + x]);
  for (let y = 0; y < h; y++) (leftN += mask[y * w]), (rightN += mask[y * w + w - 1]);
  const edge = coverage(mask) < 0.85 && (bottomN >= 0.15 * W || topN >= 0.25 * W || leftN >= 0.15 * H || rightN >= 0.15 * H);
  return { feet, ground, aspect: W / H, parts, edge, small: H < 0.35 * h && W < 0.35 * w };
}
