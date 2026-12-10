/**
 * Body plans that are objects, not characters (roadmap item 5): a flat piece (a coaster, a mat, a rug) and a band (a
 * mug sleeve, a cup cozy). Their sizes are the finished piece's own, from ObjectSpec: a character's height doesn't apply.
 *
 * - Round: rounds from a magic ring, 6 increases a round, which keeps single crochet flat.
 * - Oval: rounds around a chain as long as the oval's length minus its width; each end grows like half a circle.
 * - Rectangle: rows on a chain as wide as the piece; optional border round and fringe.
 * - Band: rounds on a chain ring a little tighter than the object (so it hugs it), tapering to the top's size; or, open
 *   for a mug's handle, rows that wrap round it and a tab that buttons across the handle.
 */
import type { Gauge, Msg, Op, Piece, Row, Start } from '../types';
import type { BodyPlan, ObjectSpec, Stripe } from '../spec';
import { clamp, increaseTo } from '../geometry';
import { m, rowsFromCounts } from '../build';
import { st } from '../distribute';
import { type Ctx, type RecipeDraft, draft } from './ctx';

const r1 = (x: number) => Math.round(x * 10) / 10;
/** A band is this much tighter than the object it wraps, so it stays put. */
export const BAND_EASE = 0.95;
/** The gap a mug's handle leaves in a band open for it, in cm. */
export const HANDLE_GAP_CM = 3;

export function defaultObject(plan: BodyPlan, color: string): ObjectSpec {
  if (plan === 'band') return { shape: 'round', widthCm: 8, lengthCm: 8, stripes: [{ color, share: 1 }], opening: 'closed' };
  if (plan === 'container') return { shape: 'round', widthCm: 12, lengthCm: 12, heightCm: 10, stripes: [{ color, share: 1 }], handles: 'none' };
  return { shape: 'round', widthCm: 12, lengthCm: 12, stripes: [{ color, share: 1 }] };
}

export const objectOf = (c: Ctx): ObjectSpec => c.ch.object ?? defaultObject(c.ch.template, c.ch.outfit.top);

/**
 * The colour of each of `n` rows, from the stripes' shares (in order). Every stripe gets at least one row while there
 * are rows for it; stripes beyond `n` are dropped.
 */
export function stripeRows(stripes: Stripe[], n: number, fallback: string): string[] {
  const list = stripes.filter((s) => s.share > 0).slice(0, Math.max(1, n));
  if (!list.length) return Array(n).fill(fallback);
  const total = list.reduce((a, s) => a + s.share, 0);
  const ends: number[] = [];
  let acc = 0;
  let prev = 0;
  list.forEach((s, i) => {
    acc += s.share;
    const e = clamp(Math.round((acc / total) * n), prev + 1, n - (list.length - 1 - i));
    ends.push(e);
    prev = e;
  });
  ends[ends.length - 1] = n;
  const out: string[] = [];
  for (let r = 1, i = 0; r <= n; r++) {
    while (r > ends[i]) i++;
    out.push(list[i].color);
  }
  return out;
}

/** Colours for `n` rounds or rows, with the edge (when given) on the last one and, for a band, the first one too. */
function colours(o: ObjectSpec, n: number, fallback: string, bothRims = false): string[] {
  if (!o.edge || n < 3) return stripeRows(o.stripes, n, fallback);
  const inner = stripeRows(o.stripes, n - (bothRims ? 2 : 1), fallback);
  return bothRims ? [o.edge, ...inner, o.edge] : [...inner, o.edge];
}

const many = (o: ObjectSpec) => o.stripes.filter((s) => s.share > 0).length > 1 || !!o.edge;

// ─── Flat pieces ────────────────────────────────────────────────────────────────────────────────

function roundPiece(c: Ctx, o: ObjectSpec): { piece: Piece; size: Msg } {
  const g = c.dims.gauge;
  const K = Math.max(2, Math.round(Math.max(1, o.widthCm) / (2 * g.rowCm)));
  const counts = increaseTo(0, 6 * K);
  const col = colours(o, counts.length, c.ch.outfit.top);
  const start = { type: 'magic_ring', n: 6 } as const;
  const piece: Piece = {
    id: 'object', name: m('piece_object'), quantity: 1, start,
    rows: rowsFromCounts(start, counts, { color: (n) => col[n - 1] }),
    finish: { type: 'fasten_off' }, stuffing: 'none',
    before: many(o) ? [m('obj_joined')] : [],
    after: [m('obj_keep_flat')],
  };
  return { piece, size: m('obj_size_round', { d: r1((6 * K * g.stitchCm) / Math.PI) }) };
}

/** Ops of one oval round: k = 1 along both sides of the chain, then the ends grow by 3 stitches each round. */
function ovalOps(k: number, S: number): Op[] {
  if (k === 1) return [st('inc3', 1), st('sc', S), st('inc3', 1), st('sc', S, 'chain_back')];
  const end: Op[] = k === 2 ? [st('inc', 3)] : [{ k: 'repeat', ops: [st('inc', 1), st('sc', k - 2)], times: 3 }];
  return [...end, st('sc', S), ...end, st('sc', S)];
}

function ovalPiece(c: Ctx, o: ObjectSpec): { piece: Piece; size: Msg } | null {
  const g = c.dims.gauge;
  const W = Math.max(1, Math.min(o.widthCm, o.lengthCm));
  const L = Math.max(o.widthCm, o.lengthCm);
  const K = Math.max(2, Math.round(W / (2 * g.rowCm)));
  const S = Math.round((L - W) / g.stitchCm);
  if (S < 2) return null;
  const col = colours(o, K, c.ch.outfit.top);
  const rows: Row[] = [];
  for (let k = 1; k <= K; k++) rows.push({ n: k, ops: ovalOps(k, S), count: 2 * S + 6 * k, color: col[k - 1] });
  const piece: Piece = {
    id: 'object', name: m('piece_object'), quantity: 1, start: { type: 'oval_chain', n: S + 2 }, rows,
    finish: { type: 'fasten_off' }, stuffing: 'none',
    before: many(o) ? [m('obj_joined')] : [],
    after: [m('obj_keep_flat')],
  };
  const w = 2 * K * g.rowCm;
  return { piece, size: m('obj_size_flat', { w: r1(w), l: r1(S * g.stitchCm + w) }) };
}

function rectPiece(c: Ctx, o: ObjectSpec): { piece: Piece; size: Msg; notes: Msg[] } {
  const g = c.dims.gauge;
  const n = Math.max(2, Math.round(Math.max(1, o.widthCm) / g.stitchCm));
  const R = Math.max(2, Math.round(Math.max(1, o.lengthCm) / g.rowCm));
  const col = stripeRows(o.stripes, R, c.ch.outfit.top);
  const start = { type: 'chain_row', n } as const;
  const after: Msg[] = [];
  const extraYarnCm: Record<string, number> = {};
  if (o.edge) {
    after.push(m('obj_border', { color: o.edge }));
    extraYarnCm[o.edge] = (2 * n + 2 * R + 8) * 3 * g.stitchCm;
  }
  if (o.fringe) {
    // Two strands folded in every other stitch of both ends.
    const knots = 2 * Math.ceil(n / 2);
    const cut = Math.round(2 * o.fringe.lengthCm + 2);
    after.push(m('obj_fringe', { n: 2 * knots, cm: cut, color: o.fringe.color }));
    extraYarnCm[o.fringe.color] = (extraYarnCm[o.fringe.color] ?? 0) + 2 * knots * cut;
  }
  const piece: Piece = {
    id: 'object', name: m('piece_object'), quantity: 1, flat: true, start,
    rows: rowsFromCounts(start, Array(R).fill(n), { color: (r) => col[r - 1], flat: true }),
    finish: { type: 'fasten_off' }, stuffing: 'none', after,
    ...(Object.keys(extraYarnCm).length ? { extraYarnCm } : {}),
  };
  return { piece, size: m('obj_size_flat', { w: r1(n * g.stitchCm), l: r1(R * g.rowCm) }), notes: [] };
}

export function flatRecipe(c: Ctx): RecipeDraft {
  const o = objectOf(c);
  let shape = o.shape;
  let made: { piece: Piece; size: Msg } | null = null;
  const notes: Msg[] = [];
  if (shape === 'oval') {
    made = ovalPiece(c, o);
    // Almost as wide as long: an oval's chain would be too short, so it is made round.
    if (!made) {
      shape = 'round';
      notes.push(m('obj_oval_round'));
    }
  }
  if (!made) made = shape === 'rect' ? rectPiece(c, o) : roundPiece(c, { ...o, widthCm: shape === 'round' && o.shape === 'oval' ? Math.max(o.widthCm, o.lengthCm) : o.widthCm });
  return draft('object', 'body', m(`recipe_flat_${shape}`), c.dims.gauge.hookMm, { pieces: [made.piece], notes: [made.size, ...notes] });
}

// ─── Band ───────────────────────────────────────────────────────────────────────────────────────

export function bandRecipe(c: Ctx): RecipeDraft {
  const o = objectOf(c);
  const g = c.dims.gauge;
  const D = Math.max(2, o.widthCm);
  const Dt = Math.max(2, o.topCm ?? D);
  const R = Math.max(2, Math.round(Math.max(1, o.lengthCm) / g.rowCm));
  const col = colours(o, R, c.ch.outfit.top, true);
  const color = (n: number) => col[n - 1];
  const sts = (d: number) => Math.max(12, Math.round((Math.PI * d * BAND_EASE) / g.stitchCm));
  const notes: Msg[] = [];
  if (o.opening === 'handle') {
    // Open for the handle: straight rows that wrap round the object, at its middle size.
    const mid = (D + Dt) / 2;
    const n = Math.max(6, Math.round((Math.PI * mid * BAND_EASE - HANDLE_GAP_CM) / g.stitchCm));
    if (Math.abs(Dt - D) > 0.1 * D) notes.push(m('obj_taper_flat'));
    const start = { type: 'chain_row', n } as const;
    const band: Piece = {
      id: 'object', name: m('piece_band'), quantity: 1, flat: true, start,
      rows: rowsFromCounts(start, Array(R).fill(n), { color, flat: true }),
      finish: { type: 'fasten_off' }, stuffing: 'none', after: [m('obj_handle_band')],
    };
    // The tab: long enough to cross the handle's gap with room to button, about 1.5 cm wide.
    const t = Math.max(4, Math.round((HANDLE_GAP_CM + 3) / g.stitchCm));
    const tr = Math.max(2, Math.round(1.5 / g.rowCm));
    const tabStart = { type: 'chain_row', n: t } as const;
    const tab: Piece = {
      id: 'object_tab', name: m('piece_tab'), quantity: 1, flat: true, start: tabStart,
      rows: rowsFromCounts(tabStart, Array(tr).fill(t), { color: () => o.edge ?? col[0], flat: true }),
      finish: { type: 'fasten_off' }, stuffing: 'none', after: [m('obj_tab_loop'), m('obj_tab_how')],
    };
    return {
      ...draft('object', 'body', m('recipe_band'), g.hookMm, {
        pieces: [band, tab],
        notes: [m('obj_size_band_open', { c: r1(n * g.stitchCm), h: r1(R * g.rowCm), d: r1(mid) }), ...notes],
        connects: [m('connect_band_open')],
      }),
      extras: [m('obj_extra_button')],
    };
  }
  const n0 = sts(D);
  const nt = sts(Dt);
  // A straight line from the bottom's count to the top's, at most halving or doubling in a round (a very steep cone
  // stops short of the top's size).
  const counts: number[] = [];
  for (let i = 0; i < R; i++) {
    const want = Math.round(n0 + ((nt - n0) * i) / Math.max(1, R - 1));
    counts.push(i === 0 ? n0 : clamp(want, Math.ceil(counts[i - 1] / 2), 2 * counts[i - 1]));
  }
  const nTop = counts[R - 1];
  const start = { type: 'chain_ring', n: n0 } as const;
  const band: Piece = {
    id: 'object', name: m('piece_band'), quantity: 1, start,
    rows: rowsFromCounts(start, counts, { color, stagger: false }),
    finish: { type: 'fasten_off' }, stuffing: 'none',
    before: many(o) ? [m('obj_joined')] : [],
  };
  return draft('object', 'body', m('recipe_band'), g.hookMm, {
    pieces: [band],
    notes: [m('obj_size_band', { c: r1(n0 * g.stitchCm), h: r1(R * g.rowCm), d: r1(D) }), ...(nTop !== n0 ? [m('obj_size_band_top', { c: r1(nTop * g.stitchCm), d: r1((nTop * g.stitchCm) / (Math.PI * BAND_EASE)) })] : [])],
    connects: [m('connect_band')],
  });
}

// ─── Container ──────────────────────────────────────────────────────────────────────────────────

/** A flat base in rounds, ready to turn up into sides. */
export interface Base {
  start: Start;
  rows: Row[];
  /** Stitches in its last round. */
  count: number;
  /** Where the middles of its two ends are in its last round, as shares of it (a round base: opposite points). */
  ends: [number, number];
  /** Its size, cm (a round base: w = l = its diameter). */
  w: number;
  l: number;
}

/** Rectangle in rounds: round 1 along both sides of a chain of S + 2, then 3 sc in each of the 4 corners (+8 a round). */
function rectOps(k: number, S: number): Op[] {
  if (k === 1) return ovalOps(1, S);
  const a = S + 2 * (k - 2), b = 1 + 2 * (k - 2);
  return [st('inc3', 1), st('sc', b), st('inc3', 1), st('sc', a), st('inc3', 1), st('sc', b), st('inc3', 1), st('sc', a)];
}

/** A base in rounds of the given shape and size (cm), every round in `color`; `extra` rounds more grow it on. */
export function baseRounds(shape: ObjectSpec['shape'], widthCm: number, lengthCm: number, g: Gauge, color: (n: number) => string, extra = 0): Base {
  const W = Math.max(1, Math.min(widthCm, lengthCm));
  const L = Math.max(widthCm, lengthCm, 1);
  const round = (d: number): Base => {
    const K = Math.max(2, Math.round(d / (2 * g.rowCm))) + extra;
    const start = { type: 'magic_ring', n: 6 } as const;
    const rows = rowsFromCounts(start, increaseTo(0, 6 * K), { color });
    const dd = (6 * K * g.stitchCm) / Math.PI;
    return { start, rows, count: 6 * K, ends: [0.25, 0.75], w: dd, l: dd };
  };
  if (shape === 'oval') {
    const K = Math.max(2, Math.round(W / (2 * g.rowCm))) + extra;
    const S = Math.round((L - W) / g.stitchCm);
    if (S < 2) return round(L);
    const rows: Row[] = [];
    for (let k = 1; k <= K; k++) rows.push({ n: k, ops: ovalOps(k, S), count: 2 * S + 6 * k, color: color(k) });
    const C = 2 * S + 6 * K;
    return { start: { type: 'oval_chain', n: S + 2 }, rows, count: C, ends: [(1.5 * K) / C, (4.5 * K + S) / C], w: 2 * K * g.rowCm, l: S * g.stitchCm + 2 * K * g.rowCm };
  }
  if (shape === 'rect') {
    const K0 = Math.max(1, Math.round((W / g.stitchCm - 1) / 2));
    const S = Math.max(1, Math.round(L / g.stitchCm) - 2 * K0);
    const K = K0 + extra;
    const rows: Row[] = [];
    for (let k = 1; k <= K; k++) rows.push({ n: k, ops: rectOps(k, S), count: 2 * S + 6 + 8 * (k - 1), color: color(k) });
    const C = 2 * S + 6 + 8 * (K - 1);
    const b = 2 * K - 1;
    return { start: { type: 'oval_chain', n: S + 2 }, rows, count: C, ends: [(1 + b / 2) / C, (C / 2 + 1 + b / 2) / C], w: (2 * K + 1) * g.stitchCm, l: (S + 2 * K) * g.stitchCm };
  }
  return round(W);
}

/** Rows that continue a piece from `prev` stitches, numbered from `first`. */
function continueRows(prev: number, counts: number[], first: number, o: { color: (n: number) => string; loops?: Record<number, 'BLO' | 'FLO'> }): Row[] {
  return rowsFromCounts({ type: 'chain_ring', n: prev }, counts, { color: (i) => o.color(first + i - 1), loops: o.loops }).map((r) => ({ ...r, n: first + r.n - 1 }));
}

/** Two openings for handles in a round of N stitches, centred at the shares `at`. */
function handleGaps(N: number, at: [number, number], k: number): Op[] {
  const p1 = clamp(Math.round(at[0] * N - k / 2), 0, N - 2 * k);
  const p2 = clamp(Math.round(at[1] * N - k / 2), p1 + k + 1, N - k);
  const ops: Op[] = [];
  const sc = (n: number) => n > 0 && ops.push(st('sc', n));
  sc(p1);
  ops.push(st('ch', k), st('skip', k));
  sc(p2 - p1 - k);
  ops.push(st('ch', k), st('skip', k));
  sc(N - p2 - k);
  return ops;
}

export function containerRecipe(c: Ctx): RecipeDraft {
  const o = objectOf(c);
  const g = c.dims.gauge;
  const H = Math.max(1, o.heightCm ?? 10);
  const R = Math.max(2, Math.round(H / g.rowCm));
  const side = colours(o, R, c.ch.outfit.top);
  const base = baseRounds(o.shape, o.widthCm, o.lengthCm, g, () => side[0]);
  const B = base.rows.length;
  const f = clamp((o.topCm ?? o.widthCm) / Math.max(1, o.widthCm), 0.5, 2);
  const C0 = base.count;
  const Ct = Math.max(6, Math.round(C0 * f));
  // The sides: a first round through the back loops (the base folds up there), then a straight line to the rim's count
  // in steps of 6 stitches (4 on a rectangle) spread over the rounds, so the increases don't stack into lines.
  const step = o.shape === 'rect' ? 4 : 6;
  const counts: number[] = [];
  for (let i = 0; i < R; i++) {
    const want = C0 + step * Math.round(((Ct - C0) * i) / Math.max(1, R - 1) / step);
    counts.push(i === 0 ? C0 : Math.max(6, clamp(want, counts[i - 1] - 6, counts[i - 1] + 6)));
  }
  // Side handles: two openings a couple of rounds below the rim, in a round that neither grows nor shrinks.
  const sideHandles = o.handles === 'sides' && R >= 6;
  const h = Math.max(2, R - 2);
  if (sideHandles) counts[h - 1] = counts[h] = counts[h - 2];
  for (let i = h + 1; i < R; i++) counts[i] = clamp(counts[i], counts[i - 1] - 6, counts[i - 1] + 6);
  const sideRows = continueRows(C0, counts, B + 1, { color: (n) => side[n - B - 1], loops: { 1: 'BLO' } });
  sideRows[0].notes = [m('obj_sides_start')];
  sideRows[R - 1].notes = [...(sideRows[R - 1].notes ?? []), m('obj_rim_slst')];
  let gap = 0;
  if (sideHandles) {
    const N = counts[h - 1];
    gap = clamp(Math.round(4 / g.stitchCm), 3, Math.floor(N / 5));
    sideRows[h - 1] = { ...sideRows[h - 1], ops: handleGaps(N, base.ends, gap), notes: [m('obj_handle_gaps')] };
    sideRows[h] = { ...sideRows[h], notes: [m('obj_handle_next')] };
  }
  const rimColor = side[R - 1];
  const body: Piece = {
    id: 'object', name: m('piece_container'), quantity: 1, start: base.start, rows: [...base.rows, ...sideRows],
    finish: { type: 'fasten_off' }, stuffing: 'none',
    before: many(o) ? [m('obj_joined')] : [],
  };
  const pieces: Piece[] = [body];
  const tw = base.w * f, tl = base.l * f;
  if (o.handles === 'top') {
    const n = Math.max(8, Math.round((1.4 * tw) / g.stitchCm));
    const rows = Math.max(3, Math.round(1.8 / g.rowCm));
    const start = { type: 'chain_row', n } as const;
    pieces.push({
      id: 'object_handle', name: m('piece_handle'), quantity: 1, flat: true, start,
      rows: rowsFromCounts(start, Array(rows).fill(n), { color: () => rimColor, flat: true }),
      finish: { type: 'fasten_off' }, stuffing: 'none', after: [m('obj_top_handle_how')],
    });
  }
  if (o.lid) {
    // One round more than the rim, so it fits over it; then the lip turns down. Straight sides: the base's own next
    // round. Flared: the rim's size, reached in rounds of at most 6 more or fewer.
    const fit = counts[R - 1] + step + (o.shape === 'rect' ? 4 : 0);
    const lid = Ct === C0 && counts[R - 1] === C0 ? baseRounds(o.shape, o.widthCm, o.lengthCm, g, () => rimColor, 1) : baseRounds(o.shape, o.widthCm * f, o.lengthCm * f, g, () => rimColor);
    const toFit: number[] = [];
    for (let n = lid.count; n !== fit; ) toFit.push((n = n + clamp(fit - n, -6, 6)));
    const K = lid.rows.length;
    const T = toFit.length ? fit : lid.count;
    const lip = continueRows(lid.count, [...toFit, T, T], K + 1, { color: () => o.edge ?? rimColor, loops: { [toFit.length + 1]: 'BLO' } });
    lip[toFit.length].notes = [m('obj_lid_lip')];
    pieces.push({
      id: 'object_lid', name: m('piece_lid'), quantity: 1, start: lid.start, rows: [...lid.rows, ...lip],
      finish: { type: 'fasten_off' }, stuffing: 'none', after: [m('obj_lid_how')],
    });
  }
  const height = R * g.rowCm;
  const size = o.shape === 'round' && base.w === base.l
    ? m('obj_size_container_round', { d: r1(base.w), h: r1(height), t: r1(tw) })
    : m('obj_size_container_flat', { w: r1(Math.min(base.w, base.l)), l: r1(Math.max(base.w, base.l)), h: r1(height), tw: r1(Math.min(tw, tl)), tl: r1(Math.max(tw, tl)) });
  return draft('object', 'body', m('recipe_container'), g.hookMm, {
    pieces,
    notes: [size, ...(sideHandles ? [m('obj_handle_size', { cm: r1(gap * g.stitchCm) })] : []), ...(o.handles === 'sides' && !sideHandles ? [m('obj_handle_too_low')] : []), m('obj_container_firm')],
    connects: [m(o.lid ? 'connect_container_lid' : 'connect_container')],
  });
}

export function objectRecipe(c: Ctx): RecipeDraft {
  if (c.ch.template === 'container') return containerRecipe(c);
  return c.ch.template === 'band' ? bandRecipe(c) : flatRecipe(c);
}

/** The extras on an object: sewn on where she likes. */
export function objectAssembly(c: Ctx): RecipeDraft {
  return draft('assembly', 'assembly', m('recipe_assembly'), c.dims.gauge.hookMm, { notes: [m('asm_object_extras')] });
}
