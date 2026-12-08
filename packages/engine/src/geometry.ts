/**
 * Shapes → stitch counts per round.
 *  - classic: the designers' sphere/oval (+6 per round to the max, plain rounds, −6 per round).
 *  - lathe: any outline (a profile of radius by height) walked along the surface, one round per row height.
 */
import type { Gauge } from './types';

export const round6 = (x: number) => Math.max(6, 6 * Math.round(x / 6));
export const roundEven = (x: number) => Math.max(2, 2 * Math.round(x / 2));
export const clamp = (x: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, x));

/** Half the perimeter of an ellipse with semi-axes a, b (Ramanujan): the pole-to-pole arc of a spheroid. */
export function halfPerimeter(a: number, b: number): number {
  return (Math.PI * (3 * (a + b) - Math.sqrt((3 * a + b) * (a + 3 * b)))) / 2;
}

/** Stitches around a circumference of `cm`. */
export const stsAround = (cm: number, g: Gauge) => (Math.PI * cm) / g.stitchCm;

/**
 * Classic round piece: rounds 1..k grow by 6 to `max`, `plain` rounds at max, then decrease by 6 per round
 * down to `end` (6 = closed, or a neck opening).
 */
export function classicCounts(max: number, plain: number, end: number): number[] {
  if (max % 6 !== 0) throw new RangeError(`classic max must be a multiple of 6 (got ${max})`);
  const counts: number[] = [];
  for (let c = 6; c <= max; c += 6) counts.push(c);
  for (let i = 0; i < plain; i++) counts.push(max);
  counts.push(...decreaseTo(max, end));
  return counts;
}

/** Decreasing sequence from `from` to `to` (exclusive of `from`), −6 per round, ending exactly on `to`. */
export function decreaseTo(from: number, to: number, step = 6): number[] {
  const out: number[] = [];
  let c = from;
  while (c - step >= to && c - step > 0) {
    c -= step;
    out.push(c);
  }
  if (c !== to) out.push(to);
  return out;
}

/** Increasing sequence from `from` to `to` (exclusive of `from`), +6 per round, ending exactly on `to`. */
export function increaseTo(from: number, to: number, step = 6): number[] {
  const out: number[] = [];
  let c = from;
  while (c + step <= to) {
    c += step;
    out.push(c);
  }
  if (c !== to) out.push(to);
  return out;
}

/**
 * Outline lathe. `profile` is a list of [yCm, rCm] from the top pole to the bottom pole (r = radius).
 * Returns counts per round, starting with 6 (magic ring) and ending at 6 (close).
 * Counts move in steps of 6 and at most 6 per round: single crochet grows by ≈ 2π·rowCm/stitchCm ≈ 6 per round.
 */
export function latheCounts(profile: [number, number][], g: Gauge, opts: { closeEnd?: boolean } = {}): number[] {
  const closeEnd = opts.closeEnd ?? true;
  const pts: [number, number][] = [[profile[0][0], 0], ...profile];
  if (closeEnd) pts.push([profile[profile.length - 1][0], 0]);
  const s = [0];
  for (let i = 1; i < pts.length; i++) {
    s.push(s[i - 1] + Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]));
  }
  const total = s[s.length - 1];
  const n = Math.max(2, Math.round(total / g.rowCm));
  const counts: number[] = [6];
  for (let i = 2; i <= n; i++) {
    const si = Math.min(total, i * g.rowCm);
    let k = 1;
    while (k < s.length - 1 && s[k] < si) k++;
    const t = s[k] === s[k - 1] ? 0 : (si - s[k - 1]) / (s[k] - s[k - 1]);
    const r = pts[k - 1][1] + t * (pts[k][1] - pts[k - 1][1]);
    const target = round6((2 * Math.PI * r) / g.stitchCm);
    const prev = counts[counts.length - 1];
    counts.push(prev + clamp(target - prev, -6, 6));
  }
  if (!closeEnd) return counts;
  while (counts[counts.length - 1] > 6) counts.push(counts[counts.length - 1] - 6);
  while (counts.length > 2 && counts[counts.length - 1] === 6 && counts[counts.length - 2] === 6) counts.pop();
  return counts;
}

/** A prolate "ball" outline (football / egg-like with pointed ends), length L and width W, cm. */
export function footballProfile(lengthCm: number, widthCm: number, samples = 60): [number, number][] {
  const out: [number, number][] = [];
  for (let i = 0; i <= samples; i++) {
    const y = (lengthCm * i) / samples;
    const u = (2 * y) / lengthCm - 1;
    out.push([y, (widthCm / 2) * Math.pow(Math.max(0, 1 - u * u), 0.85)]);
  }
  return out;
}

/** A circle outline of diameter d (a sphere), cm. */
export function circleProfile(d: number, samples = 90): [number, number][] {
  const out: [number, number][] = [];
  for (let i = 0; i <= samples; i++) {
    const a = (Math.PI * i) / samples;
    out.push([(d / 2) * (1 - Math.cos(a)), (d / 2) * Math.sin(a)]);
  }
  return out;
}

/** Standard safety-eye sizes, mm. */
export const EYE_SIZES = [6, 8, 9, 10, 12, 13.5, 15, 16, 18, 20, 24];

/** Eye size from the head's widest round (library: 8 mm @ 44 · 12 @ 48 · 15–16 @ 60–66 · 16–18 @ 72); `bigger` steps up. */
export function eyeSizeFor(headMax: number, bigger = 0): number {
  const pts: [number, number][] = [[36, 8], [44, 9], [48, 12], [60, 15], [66, 16], [72, 18], [96, 20], [120, 24]];
  let mm = pts[pts.length - 1][1];
  if (headMax <= pts[0][0]) mm = pts[0][1];
  for (let i = 1; i < pts.length; i++) {
    if (headMax <= pts[i][0]) {
      const [x0, y0] = pts[i - 1];
      const [x1, y1] = pts[i];
      mm = y0 + ((headMax - x0) * (y1 - y0)) / (x1 - x0);
      break;
    }
  }
  let idx = 0;
  for (let i = 0; i < EYE_SIZES.length; i++) if (Math.abs(EYE_SIZES[i] - mm) < Math.abs(EYE_SIZES[idx] - mm)) idx = i;
  return EYE_SIZES[clamp(idx + bigger, 0, EYE_SIZES.length - 1)];
}

/** Safety-eye size from a fitted curve mm ≈ a · headMax^b, as the nearest stock size (ratio template). */
export function eyeSizeFromCurve(headMax: number, a: number, b: number): number {
  const mm = a * Math.pow(headMax, b);
  let idx = 0;
  for (let i = 0; i < EYE_SIZES.length; i++) if (Math.abs(EYE_SIZES[i] - mm) < Math.abs(EYE_SIZES[idx] - mm)) idx = i;
  return EYE_SIZES[idx];
}
