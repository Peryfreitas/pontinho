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
import type { Msg, Op, Piece, Row } from '../types';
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
  return plan === 'band'
    ? { shape: 'round', widthCm: 8, lengthCm: 8, stripes: [{ color, share: 1 }], opening: 'closed' }
    : { shape: 'round', widthCm: 12, lengthCm: 12, stripes: [{ color, share: 1 }] };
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

export function objectRecipe(c: Ctx): RecipeDraft {
  return c.ch.template === 'band' ? bandRecipe(c) : flatRecipe(c);
}

/** The extras on an object: sewn on where she likes. */
export function objectAssembly(c: Ctx): RecipeDraft {
  return draft('assembly', 'assembly', m('recipe_assembly'), c.dims.gauge.hookMm, { notes: [m('asm_object_extras')] });
}
