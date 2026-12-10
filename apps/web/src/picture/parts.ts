/**
 * Tap a part on the picture (roadmap item 4). The patch of the part's own colour around her tap is traced, measured
 * and placed on the doll, and fills in an extra part's card (the engine's ExtraSpec), which she can still change.
 *
 * 1. Trace: a flood fill from the tap that follows the part's colour. Shading is allowed: a darker or lighter shade of
 *    the same colour keeps the same proportions of red, green and blue, so the fill compares those proportions and lets
 *    the brightness change within limits. Outlines and other colours stop it.
 * 2. Measure: the part's length along its own middle (it may bend), its width from the tip to the base, how much it
 *    bends, and for flat parts the outline that fits best. The base is the end that touches the rest of the character.
 * 3. Place and count: where the base meets the doll (top or sides of the head, chin, body), and how many similar parts
 *    of the same colour the picture shows.
 * Everything is plain arithmetic on the analysis image: it runs offline on her phone.
 */
import { EXTRA_SHAPE, type ExtraAt, type ExtraKind, type ExtraOutline, type ExtraSpec } from '@pontinho/engine';
import { erode, type Img, type Mask, type Measures } from './analyze';

// ─── Colour: proportions of red, green and blue, and brightness ──────────────────────────────────
interface Px {
  /** r, g, b ÷ brightness (softened for dark pixels, where noise would swamp the proportions). */
  c: Float32Array;
  /** Brightness: (r + g + b) ÷ 3. */
  y: Float32Array;
  rgb: Float32Array;
}

function pixels(img: Img): Px {
  const n = img.width * img.height, d = img.data;
  const c = new Float32Array(n * 3), y = new Float32Array(n), rgb = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) {
    const a = d[i * 4 + 3] / 255;
    const r = d[i * 4] * a + 255 * (1 - a), g = d[i * 4 + 1] * a + 255 * (1 - a), b = d[i * 4 + 2] * a + 255 * (1 - a);
    const Y = (r + g + b) / 3;
    rgb[i * 3] = r;
    rgb[i * 3 + 1] = g;
    rgb[i * 3 + 2] = b;
    y[i] = Y;
    const k = 1 / (Y + 6);
    c[i * 3] = r * k;
    c[i * 3 + 1] = g * k;
    c[i * 3 + 2] = b * k;
  }
  return { c, y, rgb };
}

const chromaGap = (c: Float32Array, p: number, q: ArrayLike<number>, j = 0) =>
  Math.abs(c[p * 3] - q[j * 3]) + Math.abs(c[p * 3 + 1] - q[j * 3 + 1]) + Math.abs(c[p * 3 + 2] - q[j * 3 + 2]);

/** Same colour as a neighbour: a shading step at most (a cel shade is about 0.72 of the lit colour). */
const LOCAL = { chroma: 0.2, lo: 0.58 };
/** Same colour as the part as a whole. */
const GLOBAL = { chroma: 0.32, lo: 0.42 };

interface Colour {
  c: [number, number, number];
  y: number;
}

function sameAsPart(px: Px, q: number, col: Colour, s: number): boolean {
  const r = px.y[q] / Math.max(1, col.y);
  return r >= GLOBAL.lo && r <= 1 / GLOBAL.lo && chromaGap(px.c, q, col.c) < GLOBAL.chroma * s;
}
function sameAsNeighbour(px: Px, p: number, q: number, s: number): boolean {
  const r = px.y[q] / Math.max(1, px.y[p]);
  return r >= LOCAL.lo && r <= 1 / LOCAL.lo && chromaGap(px.c, q, px.c, p) < LOCAL.chroma * s;
}

/** Grows the part from `seed`: every pixel joins through a neighbour of the same colour, and stays near the part's colour. */
function grow(px: Px, mask: Mask, w: number, h: number, seed: number, col: Colour, s: number, taken?: Uint8Array): Uint8Array {
  const region = new Uint8Array(w * h);
  const stack = [seed];
  region[seed] = 1;
  while (stack.length) {
    const p = stack.pop()!;
    const x = p % w, y = (p / w) | 0;
    for (const q of [x > 0 ? p - 1 : -1, x < w - 1 ? p + 1 : -1, y > 0 ? p - w : -1, y < h - 1 ? p + w : -1]) {
      if (q < 0 || region[q] || !mask[q] || taken?.[q]) continue;
      if (sameAsNeighbour(px, p, q, s) && sameAsPart(px, q, col, s)) {
        region[q] = 1;
        stack.push(q);
      }
    }
  }
  return region;
}

/** How many of a pixel's 8 neighbours have its colour (a tap on an outline or an edge is moved into the part). */
function solidity(px: Px, mask: Mask, w: number, h: number, p: number): number {
  const x = p % w, y = (p / w) | 0;
  let n = 0;
  for (let dy = -1; dy <= 1; dy++)
    for (let dx = -1; dx <= 1; dx++) {
      if (!dx && !dy) continue;
      const qx = x + dx, qy = y + dy;
      if (qx < 0 || qy < 0 || qx >= w || qy >= h) continue;
      const q = qy * w + qx;
      if (mask[q] && sameAsNeighbour(px, p, q, 0.6)) n++;
    }
  return n;
}

export interface Traced {
  /** 1 = the part, one byte per pixel of the analysis image. */
  region: Uint8Array;
  area: number;
  /** The part's colour (its lit side), sRGB hex. */
  hex: string;
  colour: Colour;
}

const hex2 = (v: number) => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, '0');

/**
 * The part's colour: its lit side. A cel shadow can cover most of a thin part, so the brightest pixels set the colour
 * (those within 10 % of the 85th percentile's brightness).
 */
function partColour(px: Px, region: Uint8Array): { colour: Colour; hex: string } {
  const ys: number[] = [];
  for (let p = 0; p < region.length; p++) if (region[p]) ys.push(px.y[p]);
  ys.sort((a, b) => a - b);
  const cut = 0.9 * (ys[Math.floor(ys.length * 0.85)] ?? 0);
  let r = 0, g = 0, b = 0, n = 0;
  const c = [0, 0, 0];
  for (let p = 0; p < region.length; p++)
    if (region[p] && px.y[p] >= cut) {
      r += px.rgb[p * 3];
      g += px.rgb[p * 3 + 1];
      b += px.rgb[p * 3 + 2];
      for (let k = 0; k < 3; k++) c[k] += px.c[p * 3 + k];
      n++;
    }
  n ||= 1;
  return { colour: { c: [c[0] / n, c[1] / n, c[2] / n], y: (r + g + b) / (3 * n) }, hex: `#${hex2(r / n)}${hex2(g / n)}${hex2(b / n)}` };
}

/**
 * The part under her tap, or null when the tap is on the background or no part can be told apart there (the fill
 * spreads over most of the character: a dark cord drawn like the outlines, for instance).
 */
export function tracePart(img: Img, mask: Mask, tapX: number, tapY: number, sensitivity = 1, px: Px = pixels(img)): Traced | null {
  const { width: w, height: h } = img;
  let x = Math.round(tapX), y = Math.round(tapY);
  if (x < 0 || y < 0 || x >= w || y >= h) return null;
  // On the background: the nearest character pixel a few pixels away (a fingertip is not precise).
  if (!mask[y * w + x]) {
    let best = -1, bd = Infinity;
    for (let dy = -6; dy <= 6; dy++)
      for (let dx = -6; dx <= 6; dx++) {
        const qx = x + dx, qy = y + dy;
        if (qx < 0 || qy < 0 || qx >= w || qy >= h || !mask[qy * w + qx]) continue;
        const d = dx * dx + dy * dy;
        if (d < bd) (bd = d), (best = qy * w + qx);
      }
    if (best < 0) return null;
    (x = best % w), (y = (best / w) | 0);
  }
  // On an outline or an edge: the most solid pixel nearby.
  let seed = y * w + x;
  if (solidity(px, mask, w, h, seed) < 6) {
    let bs = -1;
    for (let dy = -3; dy <= 3; dy++)
      for (let dx = -3; dx <= 3; dx++) {
        const qx = x + dx, qy = y + dy;
        if (qx < 0 || qy < 0 || qx >= w || qy >= h || !mask[qy * w + qx]) continue;
        const q = qy * w + qx, s = solidity(px, mask, w, h, q) * 10 - (dx * dx + dy * dy) * 0.5;
        if (s > bs) (bs = s), (seed = q);
      }
  }
  let total = 0;
  for (let p = 0; p < mask.length; p++) total += mask[p];
  for (const s of [sensitivity, sensitivity * 0.6]) {
    const col: Colour = { c: [px.c[seed * 3], px.c[seed * 3 + 1], px.c[seed * 3 + 2]], y: px.y[seed] };
    let region = grow(px, mask, w, h, seed, col, s);
    // Grow again from the part's average colour: a tap on a highlight or in a shadow still gets the whole part.
    const first = partColour(px, region);
    region = grow(px, mask, w, h, seed, { c: first.colour.c, y: (first.colour.y + col.y) / 2 }, s);
    // A dark part can run into the outlines, which are as dark: threads two pixels thin are dropped, unless the part
    // itself is that thin (a cord).
    if (first.colour.y < 70) region = withoutThreads(region, w, h, seed);
    let area = 0;
    for (let p = 0; p < region.length; p++) area += region[p];
    if (area < 8) return null;
    if (area > 0.4 * total) continue; // spread over the character: try stricter, then give up
    const colour = partColour(px, region);
    // The part's real edge is the middle of its outline: one pixel further out.
    const grown = dilate(region, w, h, mask);
    area = 0;
    for (let p = 0; p < grown.length; p++) area += grown[p];
    return { region: grown, area, ...colour };
  }
  return null;
}

/** A part found another way (the on-device tracing helper): its area and colour, as a tap's tracing gives them. */
export function tracedFrom(region: Uint8Array, px: Px): Traced | null {
  let area = 0;
  for (let p = 0; p < region.length; p++) area += region[p];
  return area < 8 ? null : { region, area, ...partColour(px, region) };
}

/** One pixel more all round, on the character only. */
function dilate(region: Uint8Array, w: number, h: number, mask: Mask): Uint8Array {
  const out = region.slice();
  for (let p = 0; p < region.length; p++) {
    if (region[p]) continue;
    const x = p % w, y = (p / w) | 0;
    if (mask[p] && ((x > 0 && region[p - 1]) || (x < w - 1 && region[p + 1]) || (y > 0 && region[p - w]) || (y < h - 1 && region[p + w]))) out[p] = 1;
  }
  return out;
}

/** The region without its parts two pixels thin or less (an opening), kept when the bulk around the seed is most of it. */
function withoutThreads(region: Uint8Array, w: number, h: number, seed: number): Uint8Array {
  const n = region.length;
  const shrunk = new Uint8Array(n);
  for (let y = 1; y < h - 1; y++)
    for (let x = 1; x < w - 1; x++) {
      const p = y * w + x;
      let all = 1;
      for (let dy = -1; dy <= 1 && all; dy++) for (let dx = -1; dx <= 1 && all; dx++) if (!region[p + dy * w + dx]) all = 0;
      shrunk[p] = all;
    }
  const opened = new Uint8Array(n);
  for (let p = 0; p < n; p++) {
    if (!shrunk[p]) continue;
    const x = p % w, y = (p / w) | 0;
    for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) if (x + dx >= 0 && x + dx < w && y + dy >= 0 && y + dy < h) opened[p + dy * w + dx] = 1;
  }
  // The opened piece nearest the seed.
  let start = -1, bd = Infinity;
  const sx = seed % w, sy = (seed / w) | 0;
  for (let p = 0; p < n; p++)
    if (opened[p]) {
      const d = Math.hypot((p % w) - sx, ((p / w) | 0) - sy);
      if (d < bd) (bd = d), (start = p);
    }
  if (start < 0 || bd > 3) return region;
  const keep = new Uint8Array(n);
  const stack = [start];
  keep[start] = 1;
  let kept = 0, all = 0;
  while (stack.length) {
    const p = stack.pop()!;
    kept++;
    const x = p % w, y = (p / w) | 0;
    for (const q of [x > 0 ? p - 1 : -1, x < w - 1 ? p + 1 : -1, y > 0 ? p - w : -1, y < h - 1 ? p + w : -1]) if (q >= 0 && opened[q] && !keep[q]) (keep[q] = 1), stack.push(q);
  }
  for (let p = 0; p < n; p++) all += region[p];
  return kept >= 0.5 * all ? keep : region;
}

// ─── Shape ───────────────────────────────────────────────────────────────────────────────────────
/** Steps of the distance inside the part: 8 neighbours and the 8 knight's moves (lengths within 2 % of straight lines). */
const STEPS: [number, number, number][] = [
  [1, 0, 1], [-1, 0, 1], [0, 1, 1], [0, -1, 1],
  [1, 1, Math.SQRT2], [1, -1, Math.SQRT2], [-1, 1, Math.SQRT2], [-1, -1, Math.SQRT2],
  [2, 1, Math.sqrt(5)], [2, -1, Math.sqrt(5)], [-2, 1, Math.sqrt(5)], [-2, -1, Math.sqrt(5)],
  [1, 2, Math.sqrt(5)], [1, -2, Math.sqrt(5)], [-1, 2, Math.sqrt(5)], [-1, -2, Math.sqrt(5)],
];

/** Distance from `from` to every pixel of the region, travelling inside it (Infinity elsewhere). */
function inside(region: Uint8Array, w: number, h: number, from: number): Float32Array {
  const d = new Float32Array(region.length).fill(Infinity);
  // Binary heap of pixel indices ordered by distance.
  const heap: number[] = [];
  const push = (p: number) => {
    heap.push(p);
    let i = heap.length - 1;
    while (i > 0) {
      const j = (i - 1) >> 1;
      if (d[heap[j]] <= d[heap[i]]) break;
      [heap[i], heap[j]] = [heap[j], heap[i]];
      i = j;
    }
  };
  const pop = () => {
    const top = heap[0], last = heap.pop()!;
    if (heap.length) {
      heap[0] = last;
      let i = 0;
      for (;;) {
        const l = 2 * i + 1, r = l + 1;
        let m = i;
        if (l < heap.length && d[heap[l]] < d[heap[m]]) m = l;
        if (r < heap.length && d[heap[r]] < d[heap[m]]) m = r;
        if (m === i) break;
        [heap[i], heap[m]] = [heap[m], heap[i]];
        i = m;
      }
    }
    return top;
  };
  const done = new Uint8Array(region.length);
  d[from] = 0;
  push(from);
  while (heap.length) {
    const p = pop();
    if (done[p]) continue;
    done[p] = 1;
    const x = p % w, y = (p / w) | 0;
    for (const [dx, dy, len] of STEPS) {
      const qx = x + dx, qy = y + dy;
      if (qx < 0 || qy < 0 || qx >= w || qy >= h) continue;
      const q = qy * w + qx;
      if (!region[q] || done[q]) continue;
      // A knight's move must not jump a gap: one of the two pixels it passes must be in the part.
      if (Math.abs(dx) + Math.abs(dy) === 3) {
        const ox = Math.sign(dx), oy = Math.sign(dy);
        const side = Math.abs(dx) === 2 ? y * w + x + ox : (y + oy) * w + x;
        if (!region[side] && !region[(y + oy) * w + x + ox]) continue;
      }
      const nd = d[p] + len;
      if (nd < d[q]) {
        d[q] = nd;
        push(q);
      }
    }
  }
  return d;
}

const farthest = (d: Float32Array, region: Uint8Array) => {
  let best = -1, bd = -1;
  for (let p = 0; p < region.length; p++) if (region[p] && d[p] > bd && d[p] < Infinity) (bd = d[p]), (best = p);
  return best;
};

/** Main direction and spread (principal axes) of the part's pixels. */
function axes(region: Uint8Array, w: number) {
  let n = 0, sx = 0, sy = 0;
  for (let p = 0; p < region.length; p++) if (region[p]) (n++, (sx += p % w), (sy += (p / w) | 0));
  const mx = sx / n, my = sy / n;
  let xx = 0, yy = 0, xy = 0;
  for (let p = 0; p < region.length; p++)
    if (region[p]) {
      const dx = (p % w) - mx, dy = ((p / w) | 0) - my;
      xx += dx * dx;
      yy += dy * dy;
      xy += dx * dy;
    }
  const angle = 0.5 * Math.atan2(2 * xy, xx - yy);
  const ux = Math.cos(angle), uy = Math.sin(angle);
  let a0 = Infinity, a1 = -Infinity, b0 = Infinity, b1 = -Infinity;
  for (let p = 0; p < region.length; p++)
    if (region[p]) {
      const dx = (p % w) - mx, dy = ((p / w) | 0) - my;
      const a = dx * ux + dy * uy, b = -dx * uy + dy * ux;
      if (a < a0) a0 = a;
      if (a > a1) a1 = a;
      if (b < b0) b0 = b;
      if (b > b1) b1 = b;
    }
  const major = a1 - a0 + 1, minor = b1 - b0 + 1;
  return { cx: mx, cy: my, angle, major, minor, elong: major / Math.max(1, minor) };
}

export interface Shape {
  /** Along the part's middle, from the tip to the base, px. */
  length: number;
  /** Widest across near the base, px (the diameter seen from the front). */
  baseWidth: number;
  /** Across near the free end, px. */
  tipWidth: number;
  /** Widest anywhere, px. */
  maxWidth: number;
  /** Along and across its main direction, px (straight parts and discs). */
  major: number;
  minor: number;
  /** Length along the centre line ÷ straight distance between its ends. */
  bend: number;
  /** Width from the base (t = 0) to the free end (t = 1), as shares of the widest. */
  profile: number[];
  base: { x: number; y: number };
  tip: { x: number; y: number };
  centre: { x: number; y: number };
  angle: number;
  elong: number;
}

/**
 * The part's length, widths and bend. The base is the end that touches the rest of the character. `zoom`: how much
 * bigger than in the main picture this picture shows the character (a close-up's outlines are thicker in pixels).
 */
export function shapeOf(region: Uint8Array, mask: Mask, w: number, h: number, centre?: { x: number; y: number }, zoom = 1): Shape {
  const ax = axes(region, w);
  let any = -1;
  for (let p = 0; p < region.length && any < 0; p++) if (region[p]) any = p;
  const A = farthest(inside(region, w, h, any), region);
  const dA = inside(region, w, h, A);
  const B = farthest(dA, region);
  const dB = inside(region, w, h, B);
  const L = dA[B];
  // Which end touches the rest of the character more? Its contact's middle is the base: a horn's or an ear's base is
  // a whole edge, and its far corner would make the part look longer and bent.
  // An edge touches the rest of the character when no background is near: past a free edge there is only the outline,
  // then the background.
  const inner = erode(mask, w, h, Math.max(2, Math.round(5 * zoom)));
  const touching = new Uint8Array(region.length);
  let touchA = 0, touchB = 0;
  for (let p = 0; p < region.length; p++) {
    if (!region[p]) continue;
    const x = p % w, y = (p / w) | 0;
    for (const q of [x > 0 ? p - 1 : -1, x < w - 1 ? p + 1 : -1, y > 0 ? p - w : -1, y < h - 1 ? p + w : -1]) if (q >= 0 && !region[q] && mask[q] && inner[p]) touching[p] = 1;
    if (!touching[p]) continue;
    if (dA[p] < 0.3 * L) touchA++;
    if (dB[p] < 0.3 * L) touchB++;
  }
  const at = (p: number) => ({ x: p % w, y: (p / w) | 0 });
  let baseIsA = touchA > touchB;
  if (touchA === touchB && centre) {
    const a = at(A), b = at(B);
    baseIsA = Math.hypot(a.x - centre.x, a.y - centre.y) < Math.hypot(b.x - centre.x, b.y - centre.y);
  }
  const fromTip = baseIsA ? dB : dA;
  let baseEnd = baseIsA ? A : B;
  // The base's middle: where the far part of the piece (from 60 % of its length on) touches the character.
  const far = fromTip[baseIsA ? A : B];
  let bx = 0, by = 0, bn = 0;
  for (let p = 0; p < region.length; p++) if (touching[p] && fromTip[p] >= 0.6 * far) (bx += p % w), (by += (p / w) | 0), bn++;
  if (bn) {
    let bd = Infinity;
    for (let p = 0; p < region.length; p++)
      if (region[p] && fromTip[p] < Infinity) {
        const d = Math.hypot((p % w) - bx / bn, ((p / w) | 0) - by / bn);
        if (d < bd) (bd = d), (baseEnd = p);
      }
  }
  const reach = Math.max(1, fromTip[baseEnd]);
  // Slices across the part: the pixels between two distances from the tip. Their count per unit of distance is the
  // width there, and their middles trace the part's centre line. Pixels past the base's middle (the corners of a
  // slanted base, or the rest of a wing behind the body) are left out.
  const K = Math.max(4, Math.min(24, Math.round(reach / 2)));
  const bin = reach / K;
  const counts = new Array<number>(K).fill(0), sx = new Array<number>(K).fill(0), sy = new Array<number>(K).fill(0);
  for (let p = 0; p < region.length; p++)
    if (region[p] && fromTip[p] <= reach) {
      const k = Math.min(K - 1, Math.floor(fromTip[p] / bin));
      counts[k]++;
      sx[k] += p % w;
      sy[k] += (p / w) | 0;
    }
  const mids = counts.flatMap((c, k) => (c ? [{ x: sx[k] / c, y: sy[k] / c }] : []));
  const along = (pts: { x: number; y: number }[]) => pts.slice(1).reduce((s, q, i) => s + Math.hypot(q.x - pts[i].x, q.y - pts[i].y), 0);
  const widths = counts.map((c) => c / bin);
  const t = (k: number) => (k + 0.5) / K; // from the tip
  const pick = (lo: number, hi: number) => widths.filter((_, k) => t(k) >= lo && t(k) <= hi);
  const maxWidth = Math.max(...widths);
  const baseWidth = Math.max(...pick(0.5, 0.94));
  const near = pick(0, 0.2);
  const tipWidth = near.reduce((a, b) => a + b, 0) / Math.max(1, near.length);
  const a = at(baseEnd);
  let b = at(baseIsA ? B : A);
  // Length: from the tip along the centre line to the base's middle.
  let length = mids.length ? along([b, ...mids, a]) : L;
  // A sharp tip thinner than its outline is lost in it: where the widths near the tip fall in a straight line, the tip
  // is where that line reaches zero.
  const apex = sharpTip(widths, bin, tipWidth < 0.3 * baseWidth);
  if (apex > 0 && mids.length) {
    const ext = Math.min(apex, 0.6 * length);
    const dx = b.x - mids[0].x, dy = b.y - mids[0].y, d = Math.hypot(dx, dy) || 1;
    b = { x: b.x + (dx / d) * ext, y: b.y + (dy / d) * ext };
    length += ext;
  }
  const chord = mids.length > 1 ? Math.hypot(mids[0].x - mids[mids.length - 1].x, mids[0].y - mids[mids.length - 1].y) : 0;
  return {
    length: Math.max(1, length),
    baseWidth,
    tipWidth,
    maxWidth,
    major: ax.major,
    minor: ax.minor,
    bend: chord > 0 ? along(mids) / chord : 1,
    profile: [...widths].reverse().map((v) => v / Math.max(1e-6, maxWidth)),
    base: a,
    tip: b,
    centre: { x: ax.cx, y: ax.cy },
    angle: ax.angle,
    elong: ax.elong,
  };
}

/**
 * How far past the traced tip the part's sharp tip lies: a straight line fitted to the widths of the slices next to
 * the tip (the first being partial, it is left out) and followed to zero. 0 when the part is not pointed or the widths
 * do not fall in a straight line (a rounded or leaf-shaped end).
 */
function sharpTip(widths: number[], bin: number, pointed: boolean): number {
  const K = widths.length;
  const n = Math.max(3, Math.floor(0.4 * K));
  if (!pointed || n + 1 > K) return 0;
  const xs: number[] = [], ys: number[] = [];
  for (let k = 1; k <= n; k++) xs.push((k + 0.5) * bin), ys.push(widths[k]);
  const mx = xs.reduce((s, v) => s + v, 0) / n, my = ys.reduce((s, v) => s + v, 0) / n;
  let sxy = 0, sxx = 0, syy = 0;
  for (let i = 0; i < n; i++) (sxy += (xs[i] - mx) * (ys[i] - my)), (sxx += (xs[i] - mx) ** 2), (syy += (ys[i] - my) ** 2);
  if (sxx <= 0 || syy <= 0) return 0;
  const slope = sxy / sxx;
  if (slope <= 0.05 || (sxy * sxy) / (sxx * syy) < 0.95) return 0;
  const zero = mx - my / slope; // the distance from the traced tip where the width line reaches zero
  return zero < 0 ? -zero : 0;
}

const OUTLINES: Record<ExtraOutline, (t: number) => number> = {
  leaf: (t) => Math.pow(Math.sin(Math.PI * t), 0.75),
  triangle: (t) => 1 - t,
  oval: (t) => Math.sqrt(Math.max(0, 1 - t * t)),
  fan: (t) => 0.45 + 0.55 * t,
  strip: () => 1,
};

/** The flat outline (the engine's) closest to the measured widths, from the base to the free end. */
export function outlineOf(profile: number[]): ExtraOutline {
  let best: ExtraOutline = 'leaf', be = Infinity;
  for (const [name, f] of Object.entries(OUTLINES) as [ExtraOutline, (t: number) => number][]) {
    let e = 0;
    profile.forEach((v, k) => (e += (v - f((k + 0.5) / profile.length)) ** 2));
    if (e < be) (be = e), (best = name);
  }
  return best;
}

// ─── Place and count ─────────────────────────────────────────────────────────────────────────────
/** Kinds whose place the picture decides; the others go where that kind always goes (a tail at the tail's spot). */
const BY_POSITION: ExtraKind[] = ['horn', 'ear', 'spike'];

/** Where a horn, an ear or a spike sits, from the point where its base meets the doll. */
export function placeOf(kind: ExtraKind, base: { x: number; y: number }, m: Measures, fallback: ExtraAt): ExtraAt {
  if (!BY_POSITION.includes(kind)) return fallback;
  const headH = m.neck - m.headTop, off = Math.abs(base.x - m.cx);
  if (base.y < m.headTop + 0.3 * headH) return 'head_top';
  if (base.y < m.neck - 0.12 * headH) return off > 0.38 * m.headW ? 'head_sides' : 'forehead';
  if (base.y < m.neck + 0.12 * headH && off < 0.3 * m.headW) return 'chin';
  if (kind === 'spike') return 'back';
  return fallback;
}

/** Kinds that come in pairs: one seen from the side (or hidden behind the other) still means two. */
const PAIRS: ExtraKind[] = ['horn', 'ear', 'wing', 'limb'];
/** Kinds the picture counts; the others keep the card's count (one tail, one cape, one beret…). */
const COUNTED: ExtraKind[] = ['horn', 'ear', 'spike', 'wing', 'limb', 'ponytail', 'patch'];

/**
 * How many parts like the traced one the picture shows: patches of the same colour (their own lit side within a
 * shade of the part's), about the same size and the same shape (the same direction, or mirrored).
 */
export function countLike(img: Img, mask: Mask, traced: Traced, shape: Shape, sensitivity = 1, px: Px = pixels(img)): number {
  const { width: w, height: h } = img;
  const taken = traced.region.slice();
  let n = 1;
  const mirrored = (a: number, b: number) => {
    const diff = (u: number, v: number) => {
      const d = Math.abs(u - v) % Math.PI;
      return Math.min(d, Math.PI - d);
    };
    return Math.min(diff(a, b), diff(a, Math.PI - b));
  };
  for (let p = 0; p < mask.length && n < 12; p++) {
    if (!mask[p] || taken[p] || !sameAsPart(px, p, traced.colour, sensitivity)) continue;
    const other = grow(px, mask, w, h, p, traced.colour, sensitivity, taken);
    let area = 0;
    for (let q = 0; q < other.length; q++) if (other[q]) (area++, (taken[q] = 1));
    if (area < 0.55 * traced.area || area > 1.8 * traced.area) continue;
    const own = partColour(px, other).colour;
    const ratio = own.y / Math.max(1, traced.colour.y);
    if (ratio < 0.8 || ratio > 1.25 || chromaGap(Float32Array.from(own.c), 0, traced.colour.c) > 0.1) continue;
    const ax = axes(other, w);
    const e = ax.elong / Math.max(1e-6, shape.elong);
    if (e < 0.65 || e > 1.5) continue;
    if (shape.elong > 1.6 && ax.elong > 1.6 && mirrored(ax.angle, shape.angle) > Math.PI / 6) continue;
    n++;
  }
  return n;
}

// ─── The card ────────────────────────────────────────────────────────────────────────────────────
const r1 = (x: number) => Math.round(x * 10) / 10;

export interface Measured {
  /** The fields of the extra part the picture gives (sizes in cm). */
  patch: Pick<ExtraSpec, 'count' | 'lengthCm' | 'widthCm' | 'at'> & Partial<Pick<ExtraSpec, 'tipCm' | 'curve' | 'outline'>>;
  hex: string;
  shape: Shape;
}

/**
 * The extra part's sizes, curve, outline, count and place from the traced patch. `heightCm` is the doll's height: the
 * doll in the picture (from the top of the head, horns left out, to the feet) is that tall. Another view of the
 * character (item 8) gives its own scale (`cmPerPx`) and says what it shows: seen from the side, one horn or ear
 * hides the other and the head's front and back are left and right; seen from behind, the face's places are the back
 * of the head.
 */
export function measurePart(
  kind: ExtraKind, img: Img, mask: Mask, traced: Traced, m: Measures, heightCm: number, current: Pick<ExtraSpec, 'at' | 'count'>,
  sensitivity = 1, px: Px = pixels(img), view: { cmPerPx?: number; zoom?: number; kind?: 'front' | 'side' | 'back' | 'close' } = {},
): Measured {
  const { width: w, height: h } = img;
  const cm = view.cmPerPx ?? heightCm / Math.max(1, m.bottom - m.headTop + 1);
  const shape = shapeOf(traced.region, mask, w, h, { x: m.cx, y: (m.neck + (m.legs ?? m.bottom)) / 2 }, view.zoom);
  const found = COUNTED.includes(kind) ? countLike(img, mask, traced, shape, sensitivity, px) : current.count;
  const offCentre = Math.abs(shape.centre.x - m.cx) > 0.12 * m.headW;
  // One horn in the middle of the head is a unicorn's; one wing, ear or extra limb means the other is hidden.
  const count = found === 1 && PAIRS.includes(kind) && (kind !== 'horn' || offCentre) ? 2 : found === 1 && view.kind === 'side' ? current.count : found;
  let at = placeOf(kind, shape.base, m, current.at);
  if (view.kind === 'side' && at !== 'head_top' && BY_POSITION.includes(kind)) at = current.at;
  if (view.kind === 'back' && (at === 'forehead' || at === 'chin')) at = 'head_back';
  const kindShape = EXTRA_SHAPE[kind];
  const size = (v: number, min: number) => Math.max(min, r1(v * cm));
  const patch: Measured['patch'] = { count, at, lengthCm: 0, widthCm: 0 };
  if (kindShape === 'disc') {
    patch.lengthCm = size(shape.major, 1);
    patch.widthCm = 0;
  } else if (kind === 'handle' || kind === 'blade' || kind === 'mallet') {
    // Straight parts: along and across their direction.
    patch.lengthCm = size(shape.major, 0.5);
    patch.widthCm = size(kind === 'blade' ? shape.maxWidth : shape.minor, 0.3);
    if (kind === 'blade') patch.tipCm = 0;
  } else if (kindShape === 'cord') {
    patch.lengthCm = size(shape.length, 1);
    patch.widthCm = size(traced.area / shape.length, 0.2);
  } else if (kind === 'cape' || kind === 'crown') {
    // Seen from the front: a cape hangs down from the shoulders, a tiara runs across the head.
    let x0 = w, x1 = -1, y0 = h, y1 = -1;
    for (let p = 0; p < traced.region.length; p++)
      if (traced.region[p]) {
        const x = p % w, y = (p / w) | 0;
        (x0 = Math.min(x0, x)), (x1 = Math.max(x1, x)), (y0 = Math.min(y0, y)), (y1 = Math.max(y1, y));
      }
    patch.lengthCm = size(y1 - y0 + 1, 0.5);
    patch.widthCm = size(x1 - x0 + 1, 0.5);
  } else if (kindShape === 'flat') {
    patch.lengthCm = size(shape.length, 0.5);
    patch.widthCm = size(shape.maxWidth, 0.5);
    patch.outline = outlineOf(shape.profile);
  } else {
    patch.lengthCm = size(shape.length, 0.5);
    patch.widthCm = size(shape.baseWidth, 0.3);
    patch.tipCm = shape.tipWidth < 0.3 * shape.baseWidth ? 0 : r1(shape.tipWidth * cm);
    patch.curve = shape.bend >= 1.2 ? 'strong' : shape.bend >= 1.06 ? 'slight' : 'none';
  }
  return { patch, hex: traced.hex, shape };
}

export { pixels as partPixels };
export type { Px as PartPixels };
