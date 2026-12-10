/**
 * Extra parts she adds by hand: horns, tails, wings, whips, berets… Every kind is made with one of four
 * generic shapes (tube, flat, cord, disc), so a new kind only needs a name and starting sizes.
 * Sizes start from the doll's height; she can change them. Each part is its own recipe.
 */
import type { Gauge, Msg, Op, Piece, Placement, Row, StitchOp } from '../types';
import type { ExtraAt, ExtraKind, ExtraOutline, ExtraShape, ExtraSpec } from '../spec';
import { clamp, increaseTo } from '../geometry';
import { m, noteAt, rowsFromCounts } from '../build';
import { st, transition } from '../distribute';
import { type Ctx, type RecipeDraft, bodyLayout, draft } from './ctx';
import { armLayout } from './body';

export const EXTRA_SHAPE: Record<ExtraKind, ExtraShape> = {
  horn: 'tube', spike: 'tube', tail: 'tube', ear: 'tube', limb: 'tube', ponytail: 'tube', handle: 'tube', blade: 'tube', mallet: 'tube',
  snout: 'tube', belly: 'tube',
  wing: 'flat', cape: 'flat', dewlap: 'flat', crown: 'flat',
  whip: 'cord', nose_tube: 'cord', strap: 'cord',
  beret: 'disc', shield: 'disc', patch: 'disc',
};
export const EXTRA_KINDS = Object.keys(EXTRA_SHAPE) as ExtraKind[];
export const EXTRA_PLACES: ExtraAt[] = ['head_top', 'head_sides', 'forehead', 'head_back', 'chin', 'nose', 'back', 'tail_spot', 'sides', 'chest', 'shoulders', 'hand', 'loose'];

interface Start {
  /** Shares of the doll's height. */
  l: number;
  w: number;
  tip?: number;
  count: number;
  at: ExtraAt;
  curve?: ExtraSpec['curve'];
  outline?: ExtraOutline;
  edge?: ExtraSpec['edge'];
  layers?: 1 | 2;
}

/** Starting sizes (shares of the doll's height) and where each kind usually goes. */
const START: Record<ExtraKind, Start> = {
  horn: { l: 0.1, w: 0.05, tip: 0, count: 2, at: 'head_top', curve: 'slight' },
  spike: { l: 0.05, w: 0.04, tip: 0, count: 3, at: 'back' },
  tail: { l: 0.3, w: 0.08, tip: 0.03, count: 1, at: 'tail_spot', curve: 'slight' },
  ear: { l: 0.1, w: 0.07, tip: 0, count: 2, at: 'head_top' },
  limb: { l: 0.22, w: 0.06, tip: 0.07, count: 2, at: 'sides' },
  ponytail: { l: 0.3, w: 0.06, tip: 0.1, count: 1, at: 'head_back' },
  handle: { l: 0.3, w: 0.035, count: 1, at: 'hand' },
  blade: { l: 0.45, w: 0.07, tip: 0, count: 1, at: 'loose' },
  mallet: { l: 0.16, w: 0.12, count: 1, at: 'loose' },
  wing: { l: 0.3, w: 0.18, count: 2, at: 'back', outline: 'leaf', layers: 2 },
  cape: { l: 0.45, w: 0.5, count: 1, at: 'shoulders', outline: 'fan', layers: 1 },
  dewlap: { l: 0.1, w: 0.12, count: 1, at: 'chin', outline: 'oval', layers: 1 },
  crown: { l: 0.04, w: 0.25, count: 1, at: 'forehead', outline: 'strip', edge: 'points', layers: 1 },
  whip: { l: 1, w: 0.02, count: 1, at: 'hand' },
  nose_tube: { l: 0.15, w: 0.01, count: 1, at: 'nose' },
  strap: { l: 0.6, w: 0.03, count: 1, at: 'shoulders' },
  beret: { l: 0.6, w: 0, count: 1, at: 'head_top' },
  shield: { l: 0.3, w: 0, count: 1, at: 'hand', layers: 2 },
  patch: { l: 0.1, w: 0, count: 1, at: 'chest', layers: 1 },
  // How far they stick out (seen from the side) and how wide they are: a muzzle on the face, a round belly.
  snout: { l: 0.05, w: 0.12, tip: 0.11, count: 1, at: 'nose' },
  belly: { l: 0.04, w: 0.2, tip: 0.19, count: 1, at: 'chest' },
};

const r1 = (x: number) => Math.round(x * 10) / 10;

/** What a shape generator returns: the piece, its notes and materials, and how it connects (when not by placement). */
export interface Made {
  pieces: Piece[];
  notes: Msg[];
  extras: Msg[];
  connects?: Msg[];
}

/** A new extra part of this kind with sizes that suit a doll of `heightCm`. */
export function defaultExtra(kind: ExtraKind, heightCm: number, id: string, color: string): ExtraSpec {
  const s = START[kind];
  const x: ExtraSpec = { id, kind, color, count: s.count, lengthCm: r1(Math.max(0.5, s.l * heightCm)), widthCm: r1(Math.max(0.3, s.w * heightCm)), at: s.at };
  if (s.tip !== undefined) x.tipCm = r1(s.tip * heightCm);
  if (s.curve) x.curve = s.curve;
  if (s.outline) x.outline = s.outline;
  if (s.edge) x.edge = s.edge;
  if (s.layers) x.layers = s.layers;
  return x;
}

// ─── Tube: worked in rounds from the tip to the base ───────────────────────────────────────────
interface TubeStyle {
  /** Flat tip (a cylinder end) instead of a point or a rounded tip. */
  flatTip?: boolean;
  /** open: stuffed and sewn on · closed: flat closed base · fold: flattened and closed with sc across. */
  base: 'open' | 'closed' | 'fold';
  stuffing: Piece['stuffing'];
  core?: 'rod' | 'card';
  /** A point that reaches full width within this many widths, then runs straight (a blade). Default: tapers all along. */
  pointWidths?: number;
}
const TUBE: Partial<Record<ExtraKind, TubeStyle>> = {
  horn: { base: 'open', stuffing: 'firm' },
  spike: { base: 'open', stuffing: 'firm' },
  tail: { base: 'open', stuffing: 'light' },
  ear: { base: 'fold', stuffing: 'none' },
  limb: { base: 'open', stuffing: 'firm' },
  ponytail: { base: 'open', stuffing: 'light' },
  handle: { flatTip: true, base: 'closed', stuffing: 'firm', core: 'rod' },
  blade: { base: 'fold', stuffing: 'none', core: 'card', pointWidths: 1.2 },
  mallet: { flatTip: true, base: 'closed', stuffing: 'firm' },
  snout: { base: 'open', stuffing: 'light' },
  belly: { base: 'open', stuffing: 'light' },
};

/**
 * Rounds that follow an outline ([length along the piece, radius] in cm), one per row height, starting from a
 * round of `prev` stitches. Counts change by any amount (small parts need 4, 5, 6…, not multiples of 6); big
 * changes snap to multiples of `unit` so they read as even rounds; counts never drop below `floor`.
 * `skip` rows of the outline are already made (the magic ring).
 */
function follow(pts: [number, number][], g: Gauge, prev: number, o: { unit: number; floor: number; skip?: number }): number[] {
  const s = [0];
  for (let i = 1; i < pts.length; i++) s.push(s[i - 1] + Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]));
  const total = s[s.length - 1];
  const n = Math.max(1, Math.round(total / g.rowCm));
  const step = total / n;
  const rAt = (x: number) => {
    let k = 1;
    while (k < s.length - 1 && s[k] < x) k++;
    const t = s[k] === s[k - 1] ? 0 : clamp((x - s[k - 1]) / (s[k] - s[k - 1]), 0, 1);
    return pts[k - 1][1] + t * (pts[k][1] - pts[k - 1][1]);
  };
  const out: number[] = [];
  let dir = 0;
  let since = 0;
  for (let i = 1 + (o.skip ?? 0); i <= n; i++) {
    const target = Math.max(o.floor, Math.round((2 * Math.PI * rAt(i * step)) / g.stitchCm));
    let d = target - prev;
    if (Math.abs(d) >= 3) d = Math.round(d / o.unit) * o.unit;
    // A one-stitch step back right after a change the other way is rounding noise (18 → 17 → 18): hold instead.
    if (Math.abs(d) === 1 && dir && Math.sign(d) !== dir && since < 3) d = 0;
    d = clamp(d, -Math.floor(prev / 2), Math.min(prev, 6));
    if (d) {
      dir = Math.sign(d);
      since = 0;
    } else since++;
    prev += d;
    out.push(prev);
  }
  return out;
}

/** Merge neighbouring plain stitches of the same kind ("2 pb, 3 pb" → "5 pb"). */
function merge(ops: Op[]): Op[] {
  const out: Op[] = [];
  for (const o of ops) {
    const last = out[out.length - 1] as StitchOp | undefined;
    if (o.k === 'sc' && last && last.k === 'sc' && !last.tag && !(o as StitchOp).tag) out[out.length - 1] = st('sc', last.n + o.n);
    else out.push(o);
  }
  return out;
}

/**
 * A round that bends the tube: the increases (plus one) on the first half, one decrease on the second half.
 * The count changes exactly as planned; null when the round is too small to bend.
 */
export function curveOps(prev: number, next: number): Op[] | null {
  const d = next - prev;
  const h = Math.floor(prev / 2);
  const inner = prev - h;
  if (prev < 6 || d < 0 || d + 1 > h || inner < 3) return null;
  const a = Math.floor((inner - 2) / 2);
  const b = inner - 2 - a;
  return merge([...transition(h, h + d + 1), ...(a ? [st('sc', a)] : []), st('dec', 1), ...(b ? [st('sc', b)] : [])]);
}

function tubePiece(c: Ctx, xs: ExtraSpec, name: Msg): Made {
  const g = c.dims.gauge;
  const style = TUBE[xs.kind] ?? { base: 'open', stuffing: 'light' };
  const L = Math.max(0.5, xs.lengthCm);
  const fold = style.base === 'fold';
  // A flattened piece shows half its circumference, so its width is the flat width.
  const radius = (w: number) => (fold ? w / Math.PI : w / 2);
  const Rb = Math.max(0.15, radius(xs.widthCm));
  const tip = style.flatTip ? 'flat' : (xs.tipCm ?? 0) > 0 ? 'round' : 'point';
  const Rt = style.flatTip ? Math.max(0.15, radius(xs.tipCm ?? xs.widthCm)) : Math.max(0, radius(xs.tipCm ?? 0));
  const sts = (r: number) => Math.max(3, Math.round((2 * Math.PI * r) / g.stitchCm));

  const blo: number[] = [];
  let counts: number[];
  let tipRows = 0;
  if (tip === 'flat') {
    // A flat end: a disc as wide as the tip, a back-loop round that turns the edge, then the sides.
    const nTip = Math.max(6, sts(Rt));
    counts = increaseTo(0, nTip);
    tipRows = counts.length;
    counts.push(nTip);
    blo.push(counts.length);
    counts.push(...follow([[0, Rt], [L, Rb]], g, nTip, { unit: 6, floor: 3 }));
  } else {
    const n0 = Math.min(tip === 'point' ? 4 : 6, Math.max(sts(Rb), sts(Rt)));
    const pts: [number, number][] = [];
    if (tip === 'point') {
      const reach = style.pointWidths ? Math.min(L, style.pointWidths * xs.widthCm) : L;
      pts.push([0, 0], [reach, Rb]);
      if (reach < L) pts.push([L, Rb]);
    } else {
      const depth = Math.min(Rt, L / 2);
      for (let i = 0; i <= 12; i++) {
        const t = (Math.PI / 2) * (i / 12);
        pts.push([depth * (1 - Math.cos(t)), Rt * Math.sin(t)]);
      }
      pts.push([L, Rb]);
    }
    counts = [n0, ...follow(pts, g, n0, { unit: n0, floor: n0, skip: 1 })];
  }
  const sideEnd = counts.length;
  if (style.base === 'closed') {
    // A flat closed end: a back-loop round, then decrease to close.
    counts.push(counts[counts.length - 1]);
    blo.push(counts.length);
    while (counts[counts.length - 1] > 6) {
      const last = counts[counts.length - 1];
      counts.push(Math.max(6, last - Math.min(6, Math.floor(last / 2))));
    }
  }
  if (fold && counts[counts.length - 1] % 2) {
    // The flat close needs an even count: add the stitch where the straight part starts, not on the last round.
    const last = counts.length - 1;
    let i = last;
    while (i > 1 && counts[i - 1] === counts[last]) i--;
    const prev = counts[i - 1] ?? counts[i];
    if (i > 0 && counts[i] + 1 - prev <= Math.min(prev, 6)) for (let j = i; j <= last; j++) counts[j]++;
    else counts[last] += counts[last] + 1 <= prev + Math.min(prev, 6) ? 1 : -1;
  }

  // Accent: the tip (horn tip, tail tuft, the end of a handle).
  const accentRows = Math.max(1, tipRows || Math.round(counts.length * 0.25));
  const color = (n: number) => (xs.accent && n <= accentRows ? xs.accent : xs.color);
  const loops: Record<number, 'BLO'> = {};
  for (const i of blo) loops[i] = 'BLO';
  const start = { type: 'magic_ring', n: counts[0] } as const;
  const rows = rowsFromCounts(start, counts, { color, loops });

  // Bend: the middle of the sides, every round (strong) or every other round (slight).
  const curve = xs.curve ?? 'none';
  let bent = 0;
  if (curve !== 'none') {
    const from = Math.max(2, tipRows + 2, Math.ceil(sideEnd * 0.2));
    const to = Math.floor(sideEnd * 0.9);
    for (let i = from; i <= to; i++) {
      const r = rows[i - 1];
      if (r.loop || (curve === 'slight' && (i - from) % 2 === 1)) continue;
      const ops = curveOps(rows[i - 2].count, r.count);
      if (ops) {
        r.ops = ops;
        bent++;
      }
    }
  }

  const before: Msg[] = bent ? [m('x_curve_how')] : [];
  const after: Msg[] = [];
  const extras: Msg[] = [];
  const notes: Msg[] = [];
  if (style.core && !c.forBaby) {
    noteAt(rows, style.base === 'closed' ? sideEnd + 1 : rows.length, m(style.core === 'rod' ? 'x_core_rod_now' : 'x_core_card_now'));
    extras.push(style.core === 'rod' ? m('extra_x_rod', { cm: Math.ceil(L) }) : m('extra_x_card'));
  }
  if (style.core && c.forBaby) notes.push(m('x_baby_no_core'));
  if (xs.kind === 'ear') after.push(m('x_ear_shape'));
  if (xs.kind === 'snout') after.push(m('x_snout_nose'));
  const last = counts[counts.length - 1];
  const finish: Piece['finish'] = style.base === 'closed' ? { type: 'close' } : fold ? { type: 'fold_close', n: Math.floor(last / 2) } : { type: 'open' };
  const piece: Piece = {
    id: `${xs.kind}_${xs.id}`,
    name,
    quantity: xs.count,
    ...(bent && xs.count === 2 ? { mirror: true } : {}),
    start,
    rows,
    finish,
    stuffing: style.stuffing,
    before,
    after,
  };
  const widest = Math.max(...counts);
  notes.unshift(m('x_size_tube', { l: r1((sideEnd - tipRows) * g.rowCm), w: r1((widest * g.stitchCm) / (fold ? 2 : Math.PI)) }));
  return { pieces: [piece], notes, extras };
}

// ─── Flat: rows along an outline ───────────────────────────────────────────────────────────────
const OUTLINE: Record<ExtraOutline, (t: number) => number> = {
  leaf: (t) => Math.pow(Math.sin(Math.PI * t), 0.75),
  triangle: (t) => 1 - t,
  oval: (t) => Math.sqrt(Math.max(0, 1 - t * t)),
  fan: (t) => 0.45 + 0.55 * t,
  strip: () => 1,
};

/** Last row with points: sl st, sc, hdc, dc, hdc, sc — the taller stitches draw each point. */
function pointsOps(n: number): Op[] {
  const k = Math.floor(n / 6);
  if (k < 1) return [st('sc', n)];
  const rem = n - 6 * k;
  const a = Math.floor(rem / 2);
  const point: Op[] = [st('slst', 1), st('sc', 1), st('hdc', 1), st('dc', 1), st('hdc', 1), st('sc', 1)];
  const ops: Op[] = a ? [st('sc', a)] : [];
  if (k === 1) ops.push(...point);
  else ops.push({ k: 'repeat', ops: point, times: k });
  if (rem - a) ops.push(st('sc', rem - a));
  return ops;
}

function flatPiece(c: Ctx, xs: ExtraSpec, name: Msg, g: Gauge): Made {
  const f = OUTLINE[xs.outline ?? 'leaf'];
  const R = Math.max(2, Math.round(Math.max(0.5, xs.lengthCm) / g.rowCm));
  const W = Math.max(0.5, xs.widthCm);
  const counts: number[] = [];
  for (let i = 0; i < R; i++) {
    const target = Math.max(2, Math.round((W * f((i + 0.5) / R)) / g.stitchCm));
    const prev = counts[i - 1];
    if (prev === undefined) {
      counts.push(target);
      continue;
    }
    // Change by an even number, so both edges grow or shrink together and the piece stays symmetric.
    const d = clamp(2 * Math.round((target - prev) / 2), -2 * Math.floor(prev / 4), 2 * Math.floor(prev / 2));
    counts.push(prev + d);
  }
  const start = { type: 'chain_row', n: counts[0] } as const;
  const last = counts.length;
  const color = (n: number) => (xs.accent && n === last ? xs.accent : xs.color);
  const opsAt = xs.edge === 'points' && counts[last - 1] >= 6 && counts[last - 1] === counts[last - 2] ? { [last]: pointsOps(counts[last - 1]) } : undefined;
  const rows = rowsFromCounts(start, counts, { color, flat: true, opsAt });
  const layers = xs.layers ?? 1;
  const piece: Piece = {
    id: `${xs.kind}_${xs.id}`,
    name,
    quantity: xs.count * layers,
    flat: true,
    start,
    rows,
    finish: { type: 'fasten_off' },
    stuffing: 'none',
    after: layers === 2 ? [m('x_two_layers')] : [],
  };
  const notes = [m('x_size_flat', { l: r1(R * g.rowCm), w: r1(Math.max(...counts) * g.stitchCm) })];
  if (xs.edge === 'points' && !opsAt) notes.push(m('x_points_too_small'));
  return { pieces: [piece], notes, extras: [] };
}

// ─── Cord: a chain, a thin tube or a narrow band ───────────────────────────────────────────────
function cordPiece(c: Ctx, xs: ExtraSpec, name: Msg): Made {
  const g = c.dims.gauge;
  const L = Math.max(1, xs.lengthCm);
  const id = `${xs.kind}_${xs.id}`;
  const color = () => xs.color;
  if (xs.kind === 'whip') {
    const n = clamp(Math.round((Math.PI * xs.widthCm) / g.stitchCm), 3, 6);
    const R = Math.max(2, Math.round(L / g.rowCm));
    const start = { type: 'magic_ring', n } as const;
    const piece: Piece = { id, name, quantity: xs.count, start, rows: rowsFromCounts(start, Array(R).fill(n), { color }), finish: { type: 'fasten_off' }, stuffing: 'none', before: c.forBaby ? [] : [m('x_whip_wire')] };
    return { pieces: [piece], notes: [m('x_size_cord', { l: r1(R * g.rowCm) }), ...(c.forBaby ? [m('x_baby_no_core')] : [])], extras: c.forBaby ? [] : [m('extra_x_pipe', { cm: Math.ceil(L) })] };
  }
  if (xs.kind === 'strap') {
    const n = Math.max(4, Math.round(L / g.stitchCm));
    const R = Math.max(1, Math.round(xs.widthCm / g.rowCm));
    const start = { type: 'chain_row', n } as const;
    const piece: Piece = { id, name, quantity: xs.count, flat: true, start, rows: rowsFromCounts(start, Array(R).fill(n), { color, flat: true }), finish: { type: 'fasten_off' }, stuffing: 'none', after: [m('x_strap_how')] };
    return { pieces: [piece], notes: [m('x_size_cord', { l: r1(n * g.stitchCm) })], extras: [] };
  }
  // A chain with slip stitches back along it (nose tube, thin cords).
  const n = Math.max(3, Math.round(L / g.stitchCm));
  const start = { type: 'chain_row', n } as const;
  const rows: Row[] = [{ n: 1, ops: [st('slst', n)], count: n, color: xs.color }];
  const piece: Piece = { id, name, quantity: xs.count, flat: true, start, rows, finish: { type: 'open' }, stuffing: 'none' };
  return { pieces: [piece], notes: [m('x_size_cord', { l: r1(n * g.stitchCm) })], extras: [] };
}

// ─── Disc: a flat circle, or a beret that fits the head ────────────────────────────────────────
function discPiece(c: Ctx, xs: ExtraSpec, name: Msg): Made {
  const g = c.dims.gauge;
  const id = `${xs.kind}_${xs.id}`;
  const k = Math.max(1, Math.round((Math.PI * Math.max(0.5, xs.lengthCm)) / (6 * g.stitchCm)));
  if (xs.kind === 'beret') {
    const d = c.dims.head;
    const band = d.max + 6 + (c.hasHairCap ? 6 : 0);
    const top = Math.max(6 * k, 6 * Math.ceil((band * 1.25) / 6));
    const counts = [...increaseTo(0, top), top, top];
    for (let cur = top; cur - 6 > band; ) counts.push((cur -= 6));
    counts.push(band, band, band);
    const loops = { [counts.length - 1]: 'BLO' as const };
    const color = (n: number) => (xs.accent && n >= counts.length - 1 ? xs.accent : xs.color);
    const start = { type: 'magic_ring', n: 6 } as const;
    const piece: Piece = { id, name, quantity: xs.count, start, rows: rowsFromCounts(start, counts, { color, loops }), finish: { type: 'fasten_off' }, stuffing: 'none', after: [m('x_beret_wear')] };
    return { pieces: [piece], notes: [m('x_size_disc', { d: r1((top * g.stitchCm) / Math.PI) })], extras: [], connects: [m('connect_beret', { band, head: d.max })] };
  }
  const counts = increaseTo(0, 6 * k);
  const color = (n: number) => (xs.accent && k > 1 && n === counts.length ? xs.accent : xs.color);
  const layers = xs.layers ?? 1;
  const start = { type: 'magic_ring', n: 6 } as const;
  const piece: Piece = {
    id,
    name,
    quantity: xs.count * layers,
    start,
    rows: rowsFromCounts(start, counts, { color }),
    finish: { type: 'fasten_off' },
    stuffing: 'none',
    after: layers === 2 ? [m('x_two_layers')] : [m('x_keep_flat')],
  };
  return { pieces: [piece], notes: [m('x_size_disc', { d: r1((6 * k * g.stitchCm) / Math.PI) })], extras: [] };
}

// ─── Where it goes ─────────────────────────────────────────────────────────────────────────────
/** Kinds whose Portuguese name is feminine (the placement sentences agree with it). */
const FEMININE_PT: ExtraKind[] = ['tail', 'ear', 'blade', 'mallet', 'wing', 'cape', 'dewlap', 'crown', 'strap', 'beret', 'belly'];

/** Pieces that hold a blade or a mallet head: sewn onto the end of a handle made as another extra part. */
const ON_HANDLE: ExtraKind[] = ['blade', 'mallet'];

function placement(c: Ctx, xs: ExtraSpec, what: Msg): { placements: Placement[]; connects: Msg[] } {
  if (xs.at === 'loose') return { placements: [], connects: [ON_HANDLE.includes(xs.kind) ? m('connect_x_on_handle') : m('connect_standalone')] };
  const d = c.dims.head;
  const H = d.rows;
  const L = bodyLayout(c, c.ch.garments.some((g) => g.type === 'skirt'));
  const A = armLayout(c).counts.length;
  const e = d.eyeRows;
  const inc = d.incRows;
  const span = (a: number, b: number, n: number): [number, number] => {
    const lo = clamp(a, 1, n);
    return [lo, clamp(b, lo, n)];
  };
  const P: Record<Exclude<ExtraAt, 'loose'>, [string, [number, number]]> = {
    head_top: ['head', span(inc - 2, inc, H)],
    head_sides: ['head', span(e[0] - 1, e[1] + 1, H)],
    forehead: ['head', span(e[0] - 4, e[0] - 2, H)],
    head_back: ['head', span(inc - 2, inc + 3, H)],
    chin: ['head', c.ch.template === 'round_feet' ? span(e[1] + 5, e[1] + 7, H) : span(H - 2, H, H)],
    nose: ['head', span(e[1] + 1, e[1] + 3, H)],
    back: ['body', span(L.waistRow + 1, L.armRow, L.rows)],
    tail_spot: ['body', span(L.pre + 1, L.pre + 3, L.rows)],
    sides: ['body', span(L.waistRow, L.armRow - 1, L.rows)],
    chest: ['body', span(L.waistRow + 1, L.topTo, L.rows)],
    shoulders: ['body', span(L.topTo - 2, L.topTo, L.rows)],
    hand: ['arm', span(1, c.dims.arm.handRows, A)],
  };
  const [onto, rows] = P[xs.at];
  return {
    // A snout sits on the face where a nose tube starts, but it is sewn on all round.
    placements: [{ what, onto, rows, how: m(xs.kind === 'snout' && xs.at === 'nose' ? 'how_x_snout' : `how_x_${xs.at}`, { n: xs.count, gap: d.eyeGap, g: FEMININE_PT.includes(xs.kind) ? 'f' : 'm' }) }],
    connects: [xs.at === 'hand' ? m('connect_x_held') : m('connect_x_sewn', { piece: m(`piece_${onto}`) })],
  };
}

/** The pieces of a part, made with its kind's shape (also used by body plans for their own tapered or flat pieces). */
export function shapePieces(c: Ctx, xs: ExtraSpec, name: Msg): Made {
  const shape = EXTRA_SHAPE[xs.kind] ?? 'tube';
  const gauge = xs.kind === 'cape' ? c.garmentGauge : c.dims.gauge;
  return shape === 'flat' ? flatPiece(c, xs, name, gauge)
    : shape === 'cord' ? cordPiece(c, xs, name)
    : shape === 'disc' ? discPiece(c, xs, name)
    : tubePiece(c, xs, name);
}

export function extraRecipe(c: Ctx, raw: ExtraSpec): RecipeDraft {
  const xs: ExtraSpec = { ...raw, count: clamp(Math.round(raw.count || 1), 1, 12) };
  const custom = xs.name?.trim();
  const name = custom ? m('x_named', { name: custom }) : m(`x_${xs.kind}`);
  const gauge = xs.kind === 'cape' ? c.garmentGauge : c.dims.gauge;
  const made = shapePieces(c, xs, name);
  const what = xs.count > 1 ? m('x_what_n', { what: name, n: xs.count }) : name;
  const placed = xs.kind === 'beret' ? { placements: [], connects: [] as Msg[] } : placement(c, xs, what);
  const connects = made.connects ?? placed.connects;
  return {
    ...draft(`extra_${xs.id}`, 'extra', name, gauge.hookMm, {
      pieces: made.pieces,
      placements: placed.placements,
      notes: made.notes,
      connects,
      approximate: true,
    }),
    extras: made.extras,
  };
}
