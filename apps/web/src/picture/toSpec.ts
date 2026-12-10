/** From the picture's analysis to a first character description, which she then checks and edits. */
import type { BodyPlan, CharacterSpec, FreePiece, FreeShape, GarmentSpec, ObjectSpec, PaletteColor, Stripe } from '@pontinho/engine';
import { bodyWidthByColour, colours, dominant, faceEnd, flare, guessRoles, hairBelowNeck, measure, shapeClues, solidPixels, suggestProportions, type Img, type Mask, type Measures, type Role, type Swatch } from './analyze';
import { picturePalette } from './colorNames';
import type { SavedView } from './views';

/** What she keeps of a picture: the scaled-down image, her cut-out and her guide lines. */
export interface SavedPicture {
  /** JPEG data URL of the analysis image (transparent pictures are put on white). */
  dataUrl: string;
  /** Run-length cut-out (see encodeMask). */
  mask: string;
  guides: { neck?: number; legs?: number | null };
  /** More pictures of the same character (side, back, close-up…), each with its own cut-out. */
  views?: SavedView[];
}

/**
 * What may be wrong with the picture, said to her before the recipe:
 * - not_standing_doll: more than three things touch the ground, or it is much wider than tall (an animal on four legs,
 *   a rug, a mug sleeve): the recipe will be a standing doll anyway;
 * - touches_edge: cut off by the picture's edge (feet or head missing);
 * - two_characters: two big separate figures (frame the one she wants);
 * - small: the character fills little of the picture (colours and sizes get rough).
 */
export type PictureWarning = { code: 'not_standing_doll' | 'touches_edge' | 'two_characters' | 'small' };

export interface Analysis {
  measures: Measures;
  swatches: Swatch[];
  /** Colour index per pixel (255 = background), row by row. */
  index: Uint8Array;
  /** The picture's width (the index's row length). */
  width: number;
  roles: Partial<Record<Role, number>>;
  /** Hair below the neck, share of the character's height. */
  hairShare: number;
  flare: number;
  palette: PaletteColor[];
  warnings: PictureWarning[];
}

export function analyse(img: Img, lab: Float32Array, mask: Mask, guides: SavedPicture['guides']): Analysis | null {
  const { width: w, height: h } = img;
  const first = measure(mask, w, h, guides);
  if (!first) return null;
  const { swatches, index } = colours(lab, mask, w, h);
  let m = first;
  let roles = guessRoles(index, w, h, m, swatches);
  // Long hair, wings or raised arms hide the neck in the outline: when the face's colour ends clearly elsewhere, the
  // head ends there.
  if (guides.neck === undefined && roles.skin !== undefined) {
    const chin = faceEnd(index, w, m, roles.skin, roles.hair);
    const H = m.bottom - m.top;
    // Raised a lot (long hair), lowered a little only (wings or raised arms join just below the chin; a big drop means
    // the skin's colour was misread).
    if (chin !== null && (chin < m.neck - 0.03 * H || (chin > m.neck + 0.03 * H && chin <= m.neck + 0.1 * H))) {
      m = measure(mask, w, h, { ...guides, neck: chin }) ?? m;
      m = { ...m, neckFound: true };
      roles = guessRoles(index, w, h, m, swatches);
    }
  }
  // Arms and held things touching the body widen its outline: the width of the top's colour is steadier.
  const byColour = roles.top !== undefined ? bodyWidthByColour(index, w, m, swatches, roles.top) : 0;
  const bodyW = byColour >= 0.25 * m.headW ? Math.min(byColour, m.bodyW) : m.bodyW;
  const measures = { ...m, bodyW, ratio: bodyW / m.headW, proportions: suggestProportions(m.headH / (m.bottom - m.headTop + 1), bodyW / m.headW) };
  // A skirt widens below the waist: the bottom's colour is wider at its hem than higher up (or than the top, when the
  // bottom's colour starts lower). Measured on the colours when it can be: hanging arms and held things widen the
  // outline too; shorts keep their width.
  // Compared with the top, the hips' allowance (shorts are a little wider than a top) is left out. A bottom of the
  // hair's colour is fur, not a skirt.
  const upperW = byColour >= 0.25 * m.headW ? byColour : bodyW;
  const clothBottom = roles.bottom !== undefined && roles.bottom !== roles.hair;
  const lowerW = clothBottom ? bodyWidthByColour(index, w, measures, swatches, roles.bottom!, 0.85, 0.97, true) : 0;
  const midW = clothBottom ? bodyWidthByColour(index, w, measures, swatches, roles.bottom!, 0.5, 0.65, true) : 0;
  const widening = lowerW ? lowerW / (midW >= 0.25 * m.headW ? midW : 1.15 * upperW) : roles.bottom !== undefined && !clothBottom ? 1 : flare(mask, w, measures);
  // Clues from the outline as first found (before the face's colour moved the neck).
  const clues = shapeClues(mask, w, h, first);
  const warnings: PictureWarning[] = [];
  const noNeckOnABase = !first.neckFound && clues.ground >= 0.5;
  if (clues.parts < 2 && (clues.feet > 3 || clues.aspect > 1.15 || noNeckOnABase)) warnings.push({ code: 'not_standing_doll' });
  if (clues.edge) warnings.push({ code: 'touches_edge' });
  if (clues.parts >= 2) warnings.push({ code: 'two_characters' });
  if (clues.small) warnings.push({ code: 'small' });
  return {
    width: w,
    measures,
    swatches,
    index,
    roles,
    hairShare: roles.hair !== undefined ? hairBelowNeck(index, w, measures, roles.hair) : 0,
    flare: widening,
    palette: picturePalette(swatches),
    warnings,
  };
}

const half = (x: number) => Math.round(x * 2) / 2;

const solidCache = new WeakMap<Uint8Array, Uint8Array>();

/**
 * The commonest colour (palette index) in a band of rows of the character, leaving some colours out. Like the doll's
 * roles, it counts only solid pixels (inside a patch of their own colour) when the band has enough of them, so outlines
 * around small parts (paws, a fin) don't win.
 */
function solidOf(a: Analysis): Uint8Array {
  let solid = solidCache.get(a.index);
  if (!solid) solidCache.set(a.index, (solid = solidPixels(a.index, a.width, a.index.length / a.width)));
  return solid;
}

function commonest(a: Analysis, from: number, to: number, skip: (number | undefined)[] = []): number | undefined {
  const w = a.width;
  const solid = solidOf(a);
  const tally = (onlySolid: boolean) => {
    const n = new Map<number, number>();
    let total = 0;
    for (let y = Math.max(0, Math.round(from)); y <= Math.round(to); y++)
      for (let x = 0; x < w; x++) {
        const p = y * w + x;
        const i = a.index[p];
        if (i === undefined || i === 255 || skip.includes(i) || (onlySolid && !solid![p])) continue;
        n.set(i, (n.get(i) ?? 0) + 1);
        total++;
      }
    return { n, total };
  };
  let { n, total } = tally(true);
  if (total < 0.25 * tally(false).total) n = tally(false).n;
  let best: number | undefined, most = 0;
  for (const [i, c] of n) if (c > most) (most = c), (best = i);
  return best;
}

/** A run of one colour (palette index) along a line: from `at` to before `end`, `n` of its places read that colour. */
type Run = { i: number; n: number; at: number; end: number };

/** Runs of one colour along a line (undefined = nothing there, skipped). */
function rawRuns(cols: (number | undefined)[]): Run[] {
  const out: Run[] = [];
  cols.forEach((c, k) => {
    if (c === undefined) return;
    const last = out[out.length - 1];
    if (last && last.i === c) (last.n++, (last.end = k + 1));
    else out.push({ i: c, n: 1, at: k, end: k + 1 });
  });
  return out;
}

/**
 * Whether colour `d` is a shaded side of colour `l` (Lab): darker, the same hue, a little less vivid. Greys are never
 * shades (a grey stripe on a white band is a stripe).
 */
export function isShadeOf(d: ArrayLike<number>, l: ArrayLike<number>): boolean {
  const cd = Math.hypot(d[1], d[2]), cl = Math.hypot(l[1], l[2]);
  if (cl < 12 || d[0] > l[0] - 6 || d[0] < l[0] - 40) return false;
  const dh = Math.abs(Math.atan2(d[2], d[1]) - Math.atan2(l[2], l[1]));
  return Math.min(dh, 2 * Math.PI - dh) < 0.26 && cd > 0.4 * cl && cd < 1.15 * cl;
}

/**
 * Slivers (colour fringes and outlines between stripes, a shadow line) join their longer neighbour; at most 8 runs. With
 * the colours' Lab, a thin run in a shade of its neighbour (a stripe's shaded side) joins it first.
 */
function tidy(rs: Run[], labOf?: (i: number) => ArrayLike<number>): Run[] {
  let out = rs.map((r) => ({ ...r }));
  const total = out.reduce((s, r) => s + r.n, 0);
  const join = (k: number, into: number) => {
    const t = out[into], r = out[k];
    out[into] = { ...t, n: t.n + r.n, at: Math.min(t.at, r.at), end: Math.max(t.end, r.end) };
    out.splice(k, 1);
    const merged: Run[] = [];
    for (const x of out) {
      const last = merged[merged.length - 1];
      if (last && last.i === x.i) merged[merged.length - 1] = { ...last, n: last.n + x.n, end: x.end };
      else merged.push({ ...x });
    }
    out = merged;
  };
  if (labOf)
    for (let k = 0; k < out.length; k++) {
      const r = out[k];
      if (r.n > 0.12 * total) continue;
      const nb = [k - 1, k + 1].filter((j) => j >= 0 && j < out.length && out[j].n > r.n && isShadeOf(labOf(r.i), labOf(out[j].i)));
      if (!nb.length) continue;
      join(k, nb.sort((x, y) => out[y].n - out[x].n)[0]);
      k = -1;
    }
  for (;;) {
    let k = -1;
    out.forEach((r, j) => (k < 0 || r.n < out[k].n) && (k = j));
    if (k < 0 || out.length <= 1 || (out[k].n >= Math.max(2, 0.03 * total) && out.length <= 8)) break;
    join(k, k === 0 ? 1 : k === out.length - 1 ? k - 1 : out[k - 1].n >= out[k + 1].n ? k - 1 : k + 1);
  }
  return out;
}

/**
 * A flat piece or a band from the picture: its outline and its colour bands. Sizes can't be read from a picture: a
 * flat piece starts 12 cm across (round) or 30 cm on its longer side, a band on an object 8 cm across, with the
 * picture's proportions; she sets them in the editor.
 * - Fringe: rows (or columns) at two ends broken into many strands, around a rectangle; left out of the shape.
 * - A mug's handle: columns on one side that the object fills only partly; the band is then open for it.
 * - Colours: rings from the centre out (round, oval), bands along the rows (rectangle) or from the bottom up (band); on
 *   a band, the object's own colour above and below it is left out, and matching thin rims are its edge.
 * - A container, seen from the side: its rim 12 cm across, its base and height in proportion; loops that stand out of
 *   its sides below the rim are side handles, a thin arch over the rim a handle over the top; colours from the bottom
 *   up, a thin last one its rim.
 */
export function objectFromAnalysis(a: Analysis, plan: 'flat_piece' | 'band' | 'container'): ObjectSpec {
  const w = a.width;
  const h = a.index.length / w;
  const { top: T, bottom: B, left: L, right: R } = a.measures;
  const solid = solidOf(a);
  const on = (x: number, y: number) => a.index[y * w + x] !== 255;
  const colourOf = (x0: number, x1: number, y0: number, y1: number) => dominant(a.index, w, h, x0, x1, y0, y1, [], solid)?.i;
  const id = (i: number) => a.palette[i].id;
  const fillRow = (y: number, x0: number, x1: number) => {
    let n = 0;
    for (let x = x0; x <= x1; x++) n += on(x, y) ? 1 : 0;
    return n / (x1 - x0 + 1);
  };
  const fillCol = (x: number, y0: number, y1: number) => {
    let n = 0;
    for (let y = y0; y <= y1; y++) n += on(x, y) ? 1 : 0;
    return n / (y1 - y0 + 1);
  };
  /** Pieces of the outline a row (or column) crosses. */
  const pieces = (n: number, at: (k: number) => boolean) => {
    let c = 0;
    for (let k = 0, prev = false; k < n; k++) {
      const v = at(k);
      if (v && !prev) c++;
      prev = v;
    }
    return c;
  };
  const half = (x: number) => Math.max(1, Math.round(x * 2) / 2);
  const clampTo = (x: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, x));
  const toStripes = (rs: { i: number; n: number }[]): Stripe[] => rs.map((r) => ({ color: id(r.i), share: r.n }));
  const labOf = (i: number) => a.swatches[i].lab;
  const runs = (cols: (number | undefined)[]) => tidy(rawRuns(cols), labOf);

  if (plan === 'container') return containerFrom();

  function containerFrom(): ObjectSpec {
    // Its body: the rows down the middle column (the fullest in the middle third) without a break; above it, a handle.
    let mid = Math.round((L + R) / 2), most = -1;
    for (let x = Math.round(L + (R - L) / 3); x <= Math.round(R - (R - L) / 3); x++) {
      const f = fillCol(x, T, B);
      if (f > most) (most = f), (mid = x);
    }
    let top = T, bottom = T, best = 0;
    for (let y = T; y <= B; ) {
      if (!on(mid, y)) { y++; continue; }
      let e = y;
      while (e < B && on(mid, e + 1)) e++;
      if (e - y + 1 > best) (best = e - y + 1), (top = y), (bottom = e);
      y = e + 1;
    }
    // A handle's arch closes a pocket of background over the rim, which the cut-out keeps: down the middle column, a
    // colour found nowhere in the lower half of the body, under something else (the arch), narrowing to the top.
    const at = (x: number, y: number) => a.index[y * w + x];
    const lower = new Set<number>();
    for (let y = Math.round((top + bottom) / 2); y <= bottom; y++) lower.add(at(mid, y));
    let pocket: number | undefined;
    const down = rawRuns(Array.from({ length: Math.round(0.6 * (bottom - top + 1)) }, (_, k) => at(mid, top + k)));
    for (const r of down.slice(1, 4)) {
      if (lower.has(r.i) || r.n < 0.1 * (bottom - top + 1)) continue;
      const across = (y: number) => {
        let x0 = mid, x1 = mid;
        while (x0 > L && at(x0 - 1, y) === r.i) x0--;
        while (x1 < R && at(x1 + 1, y) === r.i) x1++;
        return x1 - x0 + 1;
      };
      const k = Math.max(1, Math.round(0.15 * r.n));
      if (across(top + r.at + k) < 0.7 * across(top + r.end - 1 - k)) {
        pocket = r.i;
        top += r.end;
        break;
      }
    }
    const H = bottom - top + 1;
    // Its sides, row by row (the outermost pixels), and a straight line fitted to each side's lower part, below any
    // handles and above a rounded bottom.
    const left: number[] = [], right: number[] = [];
    for (let y = top; y <= bottom; y++) {
      let x0 = L, x1 = R;
      while (x0 < R && !on(x0, y)) x0++;
      while (x1 > L && !on(x1, y)) x1--;
      left.push(x0), right.push(x1);
    }
    const fit = (xs: number[]) => {
      const k0 = Math.round(0.45 * H), k1 = Math.max(k0 + 1, Math.round(0.9 * H));
      let n = 0, sk = 0, sx = 0, skk = 0, skx = 0;
      for (let k = k0; k < k1; k++) (n++, (sk += k), (sx += xs[k]), (skk += k * k), (skx += k * xs[k]));
      const slope = n > 1 && n * skk - sk * sk ? (n * skx - sk * sx) / (n * skk - sk * sk) : 0;
      const at0 = (sx - slope * sk) / Math.max(1, n);
      return (k: number) => at0 + slope * k;
    };
    const fl = fit(left), fr = fit(right);
    // How far each side stands out of its line: a handle stands out below the rim, not at it (a bowl widens to it).
    const rim = Math.max(2, Math.round(0.03 * H));
    const median = (v: number[]) => [...v].sort((p, q) => p - q)[Math.floor(v.length / 2)];
    const topW = median(Array.from({ length: rim }, (_, k) => right[k + 1] - left[k + 1] + 1));
    const out = (side: number[], line: (k: number) => number, sign: number) => {
      const ex = side.slice(0, Math.round(0.45 * H)).map((x, k) => sign * (line(k) - x));
      const big = Math.max(0, ...ex);
      const atRim = Math.max(0, ...ex.slice(0, rim));
      return { big, wide: ex.filter((e) => e >= 0.5 * big).length, atRim };
    };
    const sides = [out(left, fl, 1), out(right, fr, -1)].some((o) => o.big >= 0.08 * topW && o.wide >= 0.05 * H && o.atRim < 0.5 * o.big);
    // Over the rim: a thin arch (contents would fill more).
    let above = 0, fillAbove = 0;
    for (let y = T; y < top; y++) {
      let n = 0;
      for (let x = L; x <= R; x++) n += on(x, y) && at(x, y) !== pocket ? 1 : 0;
      if (n > 0) (above++, (fillAbove += n / (R - L + 1)));
    }
    const arch = above >= 0.06 * H && fillAbove / Math.max(1, above) <= 0.35;
    const bottomW = fr(H - 1) - fl(H - 1) + 1;
    // Colours from the bottom up, across the middle of each row (clear of its outline and handles).
    const rows: (number | undefined)[] = [];
    for (let k = H - 1; k >= 0; k--) {
      const x0 = Math.max(left[k], fl(k)), x1 = Math.min(right[k], fr(k));
      const inset = 0.1 * (x1 - x0);
      rows.push(x1 - x0 > 4 ? colourOf(Math.round(x0 + inset), Math.round(x1 - inset), top + k, top + k) : undefined);
    }
    let rs = runs(rows);
    let edge: string | undefined;
    const last = rs[rs.length - 1];
    if (rs.length >= 2 && last.n <= 0.08 * H && last.i !== rs[rs.length - 2].i) {
      edge = id(last.i);
      rs = rs.slice(0, -1);
    }
    const D = 12;
    const ratio = topW / Math.max(1, bottomW);
    const base = clampTo(half(D / ratio), 3, 40);
    return {
      shape: 'round',
      widthCm: base,
      lengthCm: base,
      heightCm: clampTo(half((D * H) / Math.max(1, topW)), 1, 40),
      ...(Math.abs(ratio - 1) > 0.06 ? { topCm: D } : {}),
      stripes: toStripes(rs),
      ...(edge ? { edge } : {}),
      handles: sides ? 'sides' : arch ? 'top' : 'none',
    };
  }

  if (plan === 'band') {
    // The object's columns: those it fills nearly top to bottom (a handle's loop fills a part).
    const colFill = Array.from({ length: R - L + 1 }, (_, k) => fillCol(L + k, T, B));
    const full = Math.max(...colFill);
    let x0 = L, x1 = R;
    while (x0 < x1 && colFill[x0 - L] < 0.7 * full) x0++;
    while (x1 > x0 && colFill[x1 - L] < 0.7 * full) x1--;
    const handle = Math.max(x0 - L, R - x1) >= 0.08 * (R - L + 1);
    // Colours from the bottom up, across the object's columns.
    const rows: (number | undefined)[] = [];
    for (let y = B; y >= T; y--) rows.push(fillRow(y, x0, x1) > 0.3 ? colourOf(x0, x1, y, y) : undefined);
    let raw = rawRuns(rows);
    // The object's own colour above and below the band (a mug's white) is left out: the first large run from each end,
    // when both are the same colour and it isn't in the band; or else the handle's colour, at either end. Whatever is
    // beyond it (the coffee, a shadow line) goes too.
    const total = raw.reduce((s2, r) => s2 + r.n, 0);
    const big = (r: Run) => r.n >= 0.1 * total;
    const lo0 = raw.findIndex(big);
    const hi0 = raw.length - 1 - [...raw].reverse().findIndex(big);
    let cut: [number, number] | null = null;
    if (lo0 >= 0 && hi0 > lo0 + 1 && raw[lo0].i === raw[hi0].i && !raw.slice(lo0 + 1, hi0).some((r) => r.i === raw[lo0].i)) cut = [lo0, hi0];
    else if (handle) {
      const mug = colourOf(R - x1 > x0 - L ? x1 + 1 : L, R - x1 > x0 - L ? R : x0 - 1, T, B);
      const outer = (r: Run) => r.i === mug && r.n >= 0.05 * total;
      const a0 = raw.findIndex((r) => outer(r) && r.end <= 0.4 * rows.length);
      const b0 = raw.length - 1 - [...raw].reverse().findIndex((r) => outer(r) && r.at >= 0.6 * rows.length);
      if (mug !== undefined && (a0 >= 0 || b0 < raw.length)) cut = [a0, b0 < raw.length ? b0 : raw.length];
    }
    if (cut) raw = raw.slice(cut[0] + 1, cut[1]);
    let rs = tidy(raw, labOf);
    if (!rs.length) rs = runs(rows);
    const from = rs[0].at;
    const bandRows = rs[rs.length - 1].end - from;
    let edge: string | undefined;
    if (rs.length >= 3 && rs[0].i === rs[rs.length - 1].i && Math.max(rs[0].n, rs[rs.length - 1].n) <= 0.15 * bandRows) {
      edge = id(rs[0].i);
      rs = rs.slice(1, -1);
    }
    // Its width where the band starts and ends: a cup that widens to the top.
    const widthAt = (k: number) => {
      const y = B - from - k;
      let n = 0;
      for (let x = x0; x <= x1; x++) n += on(x, y) ? 1 : 0;
      return n;
    };
    const avg = (ks: number[]) => ks.reduce((s, k) => s + widthAt(k), 0) / ks.length;
    const lo = avg([1, 2, 3].map((k) => Math.min(bandRows - 1, k)));
    const hi = avg([4, 3, 2].map((k) => Math.max(0, bandRows - k)));
    const D = 8;
    const ratio = lo > 0 ? hi / lo : 1;
    return {
      shape: 'round',
      widthCm: D,
      lengthCm: Math.min(25, half((D * bandRows) / Math.max(1, lo))),
      ...(Math.abs(ratio - 1) > 0.06 ? { topCm: half(D * ratio) } : {}),
      stripes: toStripes(rs),
      ...(edge ? { edge } : {}),
      opening: handle ? 'handle' : 'closed',
    };
  }

  // Fringe: strands at two opposite ends (only around a rectangle).
  let [y0, y1, x0, x1] = [T, B, L, R];
  const strandsRow = (y: number) => pieces(R - L + 1, (k) => on(L + k, y)) >= 4;
  const strandsCol = (x: number) => pieces(B - T + 1, (k) => on(x, T + k)) >= 4;
  while (y0 < y1 && strandsRow(y0)) y0++;
  while (y1 > y0 && strandsRow(y1)) y1--;
  while (x0 < x1 && strandsCol(x0)) x0++;
  while (x1 > x0 && strandsCol(x1)) x1--;
  const area = (y1 - y0 + 1) * (x1 - x0 + 1);
  let filled = 0;
  for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) filled += on(x, y) ? 1 : 0;
  const rect = filled / area >= 0.9;
  const fringeRows = y0 - T + B - y1;
  const fringeCols = x0 - L + R - x1;
  const fringeAcrossRows = fringeRows >= 0.03 * (B - T + 1) && fringeRows >= fringeCols;
  const fringed = rect && (fringeAcrossRows || fringeCols >= 0.03 * (R - L + 1));
  if (!rect || !fringed) [y0, y1, x0, x1] = rect ? [y0, y1, x0, x1] : [T, B, L, R];
  const W = x1 - x0 + 1, H = y1 - y0 + 1;
  const long = Math.max(W, H);
  const cm = (px: number) => half((30 * px) / long);

  if (rect) {
    // Stripes along the rows: the way the colours change most (from fringe to fringe, when there is fringe).
    const down = runs(Array.from({ length: H }, (_, k) => colourOf(x0, x1, y0 + k, y0 + k)));
    const across = runs(Array.from({ length: W }, (_, k) => colourOf(x0 + k, x0 + k, y0, y1)));
    const rowsGoDown = fringed ? fringeAcrossRows : down.length >= across.length;
    const rs = rowsGoDown ? down : across;
    const fringe = fringed
      ? {
          color: id(rowsGoDown ? (colourOf(L, R, T, y0 - 1) ?? colourOf(L, R, y1 + 1, B) ?? rs[0].i) : (colourOf(L, x0 - 1, T, B) ?? colourOf(x1 + 1, R, T, B) ?? rs[0].i)),
          lengthCm: cm(Math.max(rowsGoDown ? Math.max(y0 - T, B - y1) : Math.max(x0 - L, R - x1), 1)),
        }
      : undefined;
    return {
      shape: 'rect',
      widthCm: cm(rowsGoDown ? W : H),
      lengthCm: cm(rowsGoDown ? H : W),
      stripes: toStripes(rs),
      ...(fringe ? { fringe } : {}),
    };
  }

  // Round or oval: rings by distance from the centre, measured on the outline's ellipse.
  const round = Math.max(W, H) / Math.min(W, H) < 1.15;
  const cx = (x0 + x1) / 2, cy = (y0 + y1) / 2;
  const BINS = 24;
  const tally: Map<number, number>[] = Array.from({ length: BINS }, () => new Map());
  const tallyAll: Map<number, number>[] = Array.from({ length: BINS }, () => new Map());
  for (let y = y0; y <= y1; y++)
    for (let x = x0; x <= x1; x++) {
      const p = y * w + x;
      const i = a.index[p];
      if (i === 255) continue;
      const rr = Math.hypot((x - cx) / (W / 2), (y - cy) / (H / 2));
      const b = Math.min(BINS - 1, Math.floor(rr * BINS));
      tallyAll[b].set(i, (tallyAll[b].get(i) ?? 0) + 1);
      if (solid[p]) tally[b].set(i, (tally[b].get(i) ?? 0) + 1);
    }
  const best = (m: Map<number, number>) => {
    let bi: number | undefined, most = 0;
    for (const [i, c] of m) if (c > most) (most = c), (bi = i);
    return bi;
  };
  const rings = tally.map((m, b) => {
    const solidN = [...m.values()].reduce((s, c) => s + c, 0);
    const allN = [...tallyAll[b].values()].reduce((s, c) => s + c, 0);
    return best(solidN >= 0.25 * allN ? m : tallyAll[b]);
  });
  return {
    shape: round ? 'round' : 'oval',
    widthCm: round ? 12 : cm(Math.min(W, H)),
    lengthCm: round ? 12 : cm(Math.max(W, H)),
    stripes: toStripes(runs(rings)),
  };
}

/**
 * The free body from the picture: its outline cut into pieces stacked from the bottom up, where the colour changes
 * (a cactus in its pot) or the outline narrows to a waist (a snowman's two balls); each piece's shape from its widths
 * down the middle (side parts such as arms are left for her to tap). The whole is 15 cm tall; she sets the sizes.
 * - narrowing to a point at the top: a cone; straight ends: a cylinder at the bottom (open when a piece sits in it), a
 *   tube above; rounded ends: a cushion, a ball or an egg, by how tall it is for its width.
 */
export function freeFromAnalysis(a: Analysis): FreePiece[] {
  const w = a.width;
  const { top: T, bottom: B, left: L, right: R } = a.measures;
  const H = B - T + 1;
  const solid = solidOf(a);
  const on = (x: number, y: number) => a.index[y * w + x] !== 255;
  let mid = Math.round((L + R) / 2), most = -1;
  for (let x = Math.round(L + (R - L) / 3); x <= Math.round(R - (R - L) / 3); x++) {
    let n = 0;
    for (let y = T; y <= B; y++) n += on(x, y) ? 1 : 0;
    if (n > most) (most = n), (mid = x);
  }
  // Each row: the run through the middle column, its width and its colour (across its middle).
  const width: number[] = [];
  const colour: (number | undefined)[] = [];
  for (let y = T; y <= B; y++) {
    if (!on(mid, y)) {
      width.push(0);
      colour.push(undefined);
      continue;
    }
    let x0 = mid, x1 = mid;
    while (x0 > L && on(x0 - 1, y)) x0--;
    while (x1 < R && on(x1 + 1, y)) x1++;
    width.push(x1 - x0 + 1);
    const inset = Math.round(0.15 * (x1 - x0));
    colour.push(dominant(a.index, w, a.index.length / w, x0 + inset, x1 - inset, y, y, [], solid)?.i);
  }
  // Colour bands. A colour change is a new piece only where the outline also steps in or out (a cactus in a wider
  // pot); where it carries on, it is a colour band of the same piece (a beanie's cuff, a shaded side). Small pieces
  // join a neighbour.
  type Band = { at: number; end: number; runs: Run[] };
  const median = (v: number[]) => [...v].sort((p, q) => p - q)[Math.floor(v.length / 2)] ?? 0;
  const around = (from: number, to: number) => median(width.slice(Math.max(0, from), Math.max(from + 1, to)).filter((x) => x > 0));
  const runsAll = tidy(rawRuns(colour), (i) => a.swatches[i].lab);
  let bands: Band[] = [];
  // Widths a little away from the change on each side: a piece in front of another (a plant over its pot's rim) moves
  // the colour change off the step in the outline.
  const k = Math.max(3, Math.round(0.03 * H));
  for (const r of runsAll) {
    const last = bands[bands.length - 1];
    const before = last ? around(Math.max(last.at, r.at - 4 * k), Math.max(last.at + 1, r.at - k)) : 0;
    const after = around(Math.min(r.at + k, r.end - 1), Math.min(r.at + 4 * k, r.end));
    if (last && Math.abs(after - before) < 0.15 * Math.max(before, after)) bands[bands.length - 1] = { ...last, end: r.end, runs: [...last.runs, r] };
    else bands.push({ at: r.at, end: r.end, runs: [r] });
  }
  // A small piece joins the bigger neighbour it touches; one that touches neither (a sliver across a gap) is dropped.
  const rowsOn = (b: Band) => width.slice(b.at, b.end).filter((x) => x > 0).length;
  const small = (b: Band) => rowsOn(b) < 0.12 * H;
  const touch = (x: Band, y: Band) => Math.min(Math.abs(y.at - x.end), Math.abs(x.at - y.end)) < 3;
  const joinSmall = () => {
    while (bands.length > 1 && bands.some(small)) {
      const k = bands.findIndex(small);
      const near = [k - 1, k + 1].filter((j) => j >= 0 && j < bands.length && touch(bands[k], bands[j]));
      if (!near.length) {
        bands.splice(k, 1);
        continue;
      }
      const into = near.sort((x, y) => rowsOn(bands[y]) - rowsOn(bands[x]))[0];
      const [lo, hi] = [Math.min(k, into), Math.max(k, into)];
      bands.splice(lo, 2, { at: bands[lo].at, end: bands[hi].end, runs: [...bands[lo].runs, ...bands[hi].runs] });
    }
  };
  joinSmall();
  // Waists: a piece splits where its outline narrows to under 60 % of its usual width above and below (median, so an
  // arm out of the side doesn't count).
  const split = (b: Band): Band[] => {
    let best = -1, narrow = Infinity;
    for (let k = b.at + Math.ceil(0.12 * H); k < b.end - Math.ceil(0.12 * H); k++) {
      if (width[k] < 0.6 * Math.min(around(b.at, k), around(k, b.end)) && width[k] < narrow) (narrow = width[k]), (best = k);
    }
    if (best < 0) return [b];
    const cut = (r: Run, lo: number, hi: number): Run | null => {
      const at = Math.max(r.at, lo), end = Math.min(r.end, hi);
      return end > at ? { ...r, at, end, n: Math.round((r.n * (end - at)) / Math.max(1, r.end - r.at)) } : null;
    };
    const part = (lo: number, hi: number): Band => ({ at: lo, end: hi, runs: b.runs.map((r) => cut(r, lo, hi)).filter((r): r is Run => !!r && r.n > 0) });
    return [...split(part(b.at, best)), ...split(part(best, b.end))];
  };
  bands = bands.flatMap(split);
  joinSmall();
  bands = bands.slice(0, 4);
  const cm = (px: number) => Math.max(1, Math.round((15 * px) / H * 2) / 2);
  /** A piece's colour bands: one colour each, slivers (under 6 % of it) joined to the bigger neighbour. */
  const bandsOf = (rs: Run[]): Stripe[] => {
    let out = rs.map((r) => ({ i: r.i, n: r.n }));
    const total = out.reduce((t, r) => t + r.n, 0);
    for (;;) {
      out = out.reduce<{ i: number; n: number }[]>((acc, r) => (acc.length && acc[acc.length - 1].i === r.i ? (acc[acc.length - 1].n += r.n, acc) : [...acc, { ...r }]), []);
      const k = out.findIndex((r) => r.n < 0.06 * total);
      if (k < 0 || out.length === 1) break;
      const into = k === 0 ? 1 : k === out.length - 1 ? k - 1 : out[k - 1].n >= out[k + 1].n ? k - 1 : k + 1;
      out[into].n += out[k].n;
      out.splice(k, 1);
    }
    return out.map((r) => ({ color: a.palette[r.i].id, share: r.n }));
  };
  const pieces = bands.map((b, k) => {
    const ws = width.slice(b.at, b.end).filter((x) => x > 0);
    const n = ws.length;
    const edge = Math.max(1, Math.round(0.15 * n));
    // Its widest, leaving out the few rows widened by a part on its side (an arm, a handle).
    const wTop = median(ws.slice(0, edge)), wBot = median(ws.slice(n - edge)), wMid = median(ws), wMax = [...ws].sort((p, q) => p - q)[Math.floor(0.85 * (n - 1))];
    const h = n;
    const last = k === bands.length - 1;
    let shape: FreeShape;
    if (wTop < 0.45 * wBot && wMid < 0.8 * wBot) shape = 'cone';
    else if (Math.min(wTop, wBot) >= 0.8 * wMid) shape = last ? 'cylinder' : 'tube';
    else shape = h < 0.6 * wMax ? 'cushion' : h <= 1.2 * wMax ? 'ball' : 'egg';
    const widthCm = cm(shape === 'cylinder' ? wBot : shape === 'cone' ? wBot : wMax);
    const top = shape === 'cylinder' && Math.abs(wTop / Math.max(1, wBot) - 1) > 0.1 ? { topCm: cm(wTop) } : {};
    return {
      id: `p${bands.length - k}`,
      shape,
      widthCm,
      lengthCm: shape === 'ball' ? widthCm : cm(h),
      ...top,
      // Its colour bands from the top down; a cylinder's from the bottom up.
      stripes: bandsOf(shape === 'cylinder' ? [...b.runs].reverse() : b.runs),
      count: 1,
      ...(shape === 'cylinder' && bands.length > 1 ? { open: true } : {}),
    } as FreePiece;
  });
  // Stacked from the bottom up: each piece on the one below it; the eyes on the top one.
  const up = pieces.reverse();
  return up.map((p, k) => ({ ...p, ...(k > 0 ? { on: up[k - 1].id, at: 'top' as const } : {}), ...(k === up.length - 1 ? { eyes: true } : {}) }));
}

/**
 * First draft of the character: the parts the picture shows, in its colours; everything else plain. The body plan
 * says how to read it, in bands of the character's height (shares from the top):
 * - round body: the face is its top, its coat the lower half of the ball and its feet the bottom;
 * - four legs (often drawn from the side): the head on top, then the body, the legs and the paws;
 * - centaur and mermaid: the doll's head and torso, then the horse's body or the tail, then hooves or the fin.
 */
export function specFromAnalysis(a: Analysis, heightCm: number, name: { pt: string; en: string }, plan: BodyPlan = 'chibi_standing'): CharacterSpec {
  const id = (role: Role) => (a.roles[role] !== undefined ? a.palette[a.roles[role]!].id : undefined);
  const skin = id('skin') ?? 'skin_light';
  if (plan === 'flat_piece' || plan === 'band' || plan === 'container' || plan === 'free') {
    const object = plan === 'free' ? undefined : objectFromAnalysis(a, plan);
    const pieces = plan === 'free' ? freeFromAnalysis(a) : undefined;
    const first = (object ? object.stripes[0]?.color : pieces?.[0]?.stripes[0]?.color) ?? skin;
    return {
      id: `picture-${Date.now().toString(36)}`,
      name,
      template: plan,
      headShape: 'round',
      // Only the object is made; the doll's colours are kept in its colours for anything added later.
      outfit: { skin: first, hands: first, top: first, bottom: first, legs: first, shoes: first, sleeves: 'none' },
      face: { eyes: 'safety', eyeColor: 'black' },
      garments: [],
      headwear: [],
      accessories: [],
      details: [],
      notCrochet: [],
      ...(object ? { object } : {}),
      ...(pieces ? { pieces } : {}),
    };
  }
  if (plan === 'round_feet') {
    const { top: y0, bottom: y1 } = a.measures;
    const H = y1 - y0 + 1;
    const skinAt = a.roles.skin, hairAt = a.roles.hair;
    const coat = commonest(a, y0 + 0.55 * H, y1 - 0.14 * H, [skinAt, hairAt]);
    const feet = commonest(a, y1 - 0.06 * H, y1, [skinAt]);
    const top = coat !== undefined ? a.palette[coat].id : skin;
    const shoes = feet !== undefined ? a.palette[feet].id : top;
    const hair = id('hair');
    return {
      id: `picture-${Date.now().toString(36)}`,
      name,
      template: plan,
      headShape: a.measures.headShape,
      outfit: { skin, hands: skin, top, bottom: top, legs: shoes, shoes, sleeves: 'none' },
      face: { eyes: 'safety', eyeColor: 'black' },
      hair: hair ? { color: hair, technique: 'cap', texture: 'smooth', lengthCm: 0 } : undefined,
      garments: [],
      headwear: [],
      accessories: [],
      details: [],
      notCrochet: [],
    };
  }
  if (plan !== 'chibi_standing') {
    const { top: y0, bottom: y1 } = a.measures;
    const H = y1 - y0 + 1;
    const hairAt = a.roles.hair;
    const band = (from: number, to: number, fallback: string, skip: (number | undefined)[] = []) => {
      const i = commonest(a, y0 + from * H, y0 + to * H, skip);
      return i !== undefined ? a.palette[i].id : fallback;
    };
    const base = (outfit: CharacterSpec['outfit'], hair: CharacterSpec['hair']): CharacterSpec => ({
      id: `picture-${Date.now().toString(36)}`,
      name,
      template: plan,
      proportions: a.measures.proportions,
      headShape: a.measures.headShape,
      outfit,
      face: { eyes: 'safety', eyeColor: 'black' },
      hair,
      garments: [],
      headwear: [],
      accessories: [],
      details: [],
      notCrochet: [],
    });
    if (plan === 'four_legs') {
      // An animal's head and body are its fur: the doll's skin and hair roles don't apply.
      const head = band(0, 0.3, skin);
      const body = band(0.5, 0.72, head);
      const legs = band(0.8, 0.94, body);
      const paws = band(0.95, 1, legs);
      return base({ skin: head, hands: head, top: body, bottom: body, legs, shoes: paws, sleeves: 'none' }, undefined);
    }
    const hair = id('hair');
    const hairSpec: CharacterSpec['hair'] = hair ? { color: hair, technique: 'cap', texture: 'smooth', lengthCm: Math.min(20, half(a.hairShare * heightCm)) } : undefined;
    // The torso may be bare (skin) or dressed; the hair hanging over it is left out.
    const torso = band(0.38, 0.48, skin, [hairAt]);
    if (plan === 'half_horse') {
      const horse = band(0.6, 0.75, torso, [hairAt]);
      const legs = band(0.86, 0.95, horse);
      const hooves = band(0.96, 1, legs);
      return base({ skin, hands: skin, top: torso, bottom: horse, legs, shoes: hooves, sleeves: torso === skin ? 'none' : 'short' }, hairSpec);
    }
    const tail = band(0.6, 0.85, torso, [hairAt]);
    const fin = band(0.92, 1, tail, [hairAt]);
    return base({ skin, hands: skin, top: torso, bottom: tail, legs: tail, shoes: fin, sleeves: torso === skin ? 'none' : 'short' }, hairSpec);
  }
  const top = id('top') ?? 'white';
  const bottom = id('bottom') ?? top;
  const legs = id('legs') ?? bottom;
  const shoes = id('shoes') ?? legs;
  const hair = id('hair');
  const garments: GarmentSpec[] = [];
  // A clear widening below the waist reads as a skirt or a dress.
  if (a.flare >= 1.2) garments.push({ id: 'skirt', type: 'skirt', color: bottom, flare: a.flare >= 1.6 ? 'full' : 'a_line', lengthCm: half(Math.max(2, 0.2 * heightCm)) });
  return {
    id: `picture-${Date.now().toString(36)}`,
    name,
    template: 'chibi_standing',
    proportions: a.measures.proportions,
    headShape: a.measures.headShape,
    outfit: { skin, hands: skin, top, bottom, legs, shoes, sleeves: 'short' },
    face: { eyes: 'safety', eyeColor: 'black' },
    hair: hair ? { color: hair, technique: 'cap', texture: 'smooth', lengthCm: Math.min(20, half(a.hairShare * heightCm)) } : undefined,
    garments,
    headwear: [],
    accessories: [],
    details: [],
    notCrochet: [],
  };
}
