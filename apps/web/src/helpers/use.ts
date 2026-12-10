/**
 * How the editor uses the helpers' answers. Pure functions, tuned on the picture scorecard (bench/): see the notes on
 * each rule.
 */

/**
 * The helper's cut-out, joined with the current one. On the 55 test pictures (10 Dec): 51 at ≥ 0.95 overlap with the
 * true outline, against 48 for the colour cut-out alone; a photo 0.37 → 0.98, white on white 0.70 → 0.96; one worse,
 * a mug sleeve, 1.00 → 0.95. The model is sure of the character's middle but, on clean
 * drawings, spills onto the background near it; the colour cut-out has crisp edges but fails on photos and hard
 * backgrounds. So: what the model is sure of (≥ `sure`), plus what both the current cut-out and the model, loosely
 * (≥ `loose`), call the character.
 */
export function joinCut(matte: Uint8Array, current: Uint8Array, sure = 250, loose = 16): Uint8Array {
  const out = new Uint8Array(matte.length);
  for (let p = 0; p < matte.length; p++) out[p] = matte[p] >= sure || (current[p] && matte[p] >= loose) ? 1 : 0;
  return out;
}

/**
 * A tap with the tracing helper: the colour tracing's part, grown into the model's guess through pixels of the part's
 * own colour (within `k` times the part's own spread, its 90th percentile, in the tracer's colour space `c`, three
 * values per pixel). The model finds a part's whole shape, and the colour keeps it from spilling onto a neighbour (the
 * arm holding a shield). On the 27 test taps (10 Dec): 26 traced right, against 25 by colour alone and 23 by the model
 * alone; both horn taps fixed, a nose tube over-grown. Either one alone when the other finds nothing.
 */
export function growInto(colour: Uint8Array | null, model: Uint8Array | null, c: ArrayLike<number>, k = 1.5): Uint8Array | null {
  if (!colour || !model) return colour ?? model;
  const m = [0, 0, 0];
  let n = 0;
  for (let p = 0; p < colour.length; p++) if (colour[p]) (m[0] += c[p * 3]), (m[1] += c[p * 3 + 1]), (m[2] += c[p * 3 + 2]), n++;
  if (!n) return model;
  for (let j = 0; j < 3; j++) m[j] /= n;
  const d = (p: number) => Math.hypot(c[p * 3] - m[0], c[p * 3 + 1] - m[1], c[p * 3 + 2] - m[2]);
  const ds: number[] = [];
  for (let p = 0; p < colour.length; p++) if (colour[p]) ds.push(d(p));
  ds.sort((a, b) => a - b);
  const lim = k * (ds[Math.floor(ds.length * 0.9)] || 1);
  return colour.map((v, p) => (v || (model[p] && d(p) <= lim) ? 1 : 0));
}

/**
 * Which of the tracing model's three guesses (a small part, a bigger one, the whole) is the part she tapped: on the
 * character only, not most of it (that is the whole character, not a part), the likeliest of the rest.
 */
export function pickGuess(guesses: { score: number; mask: Uint8Array }[], character: Uint8Array): Uint8Array | null {
  let total = 0;
  for (let p = 0; p < character.length; p++) total += character[p];
  let best: Uint8Array | null = null, bs = -Infinity;
  for (const g of guesses) {
    const region = g.mask.map((v, p) => (v && character[p] ? 1 : 0));
    let area = 0;
    for (let p = 0; p < region.length; p++) area += region[p];
    if (area < 8 || area > 0.4 * total) continue;
    if (g.score > bs) (bs = g.score), (best = region);
  }
  return best;
}
