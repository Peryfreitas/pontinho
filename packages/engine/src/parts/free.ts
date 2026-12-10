/**
 * The free body (roadmap item 5), for anything the set bodies don't cover: a cactus in its pot, an octopus, a snowman,
 * a blob monster. She builds it from stuffed pieces in rounds (ball, egg, tube, cone, cushion, cylinder), each with its
 * size and colour bands, sewn onto another piece at a place she picks. The first piece is the one the others build on.
 * Item 3's extra parts go on any piece.
 */
import type { ExtraAt, ExtraSpec, FreeAt, FreePiece, FreeShape, Stripe } from '../spec';
import type { Gauge, Msg, Piece, Placement } from '../types';
import { circleProfile, clamp, decreaseTo, eyeSizeFor, latheCounts } from '../geometry';
import { m, noteAt, rowsFromCounts } from '../build';
import { type Ctx, type RecipeDraft, draft } from './ctx';
import { baseRounds, stripeRows } from './objects';

export const FREE_SHAPES: FreeShape[] = ['ball', 'egg', 'tube', 'cone', 'cushion', 'cylinder'];
export const FREE_PLACES: FreeAt[] = ['top', 'top_sides', 'front', 'back', 'sides', 'bottom_sides', 'bottom'];

/** Starting sizes of a shape, cm. */
const START: Record<FreeShape, [number, number]> = {
  ball: [8, 8], egg: [8, 10], tube: [4, 10], cone: [6, 8], cushion: [10, 4], cylinder: [8, 7],
};

export function defaultFreePiece(shape: FreeShape, id: string, color: string, on?: string): FreePiece {
  const [w, l] = START[shape];
  return { id, shape, widthCm: w, lengthCm: l, stripes: [{ color, share: 1 }], count: 1, ...(on ? { on, at: 'top' as FreeAt } : {}) };
}

/** A new free body: one egg with the eyes, for her to add to. */
export function defaultFree(color: string): FreePiece[] {
  return [{ ...defaultFreePiece('egg', 'p1', color), eyes: true }];
}

/** Its pieces, with the links that can't hold left out: a piece on itself, on a missing piece, or in a loop. */
export function freePieces(pieces: FreePiece[] | undefined, fallback: string): FreePiece[] {
  const seenIds = new Set<string>();
  const list = (pieces?.length ? pieces : defaultFree(fallback)).map((p, i) => {
    const id = seenIds.has(p.id) ? `${p.id}_${i}` : p.id;
    seenIds.add(id);
    return { ...p, id, count: clamp(Math.round(p.count || 1), 1, 12) };
  });
  const out: FreePiece[] = [];
  const onOf = (id: string) => (out.find((q) => q.id === id) ?? list.find((q) => q.id === id))?.on;
  const fix = (p: FreePiece, i: number): FreePiece => {
    if (i === 0) return { ...p, on: undefined };
    if (!p.on || !seenIds.has(p.on) || p.on === p.id) return { ...p, on: list[0].id };
    // Follow the links down to the first piece (the ones before it already fixed): a loop sends it to the first piece.
    const seen = new Set([p.id]);
    for (let at: string | undefined = p.on; at; at = onOf(at)) {
      if (seen.has(at)) return { ...p, on: list[0].id };
      seen.add(at);
    }
    return p;
  };
  list.forEach((p, i) => out.push(fix(p, i)));
  return out;
}

/** The piece id a free piece gets in the project. */
export const freeId = (p: FreePiece) => `free_${p.id}`;

// ─── Shapes ─────────────────────────────────────────────────────────────────────────────────────

/** Egg: narrower at the top, widest below the middle. */
function eggProfile(L: number, W: number, samples = 60): [number, number][] {
  const raw: [number, number][] = [];
  for (let i = 0; i <= samples; i++) {
    const u = (2 * i) / samples - 1;
    raw.push([(L * i) / samples, Math.sqrt(Math.max(0, 1 - u * u)) * (1 + 0.28 * u)]);
  }
  const top = Math.max(...raw.map((p) => p[1]));
  return raw.map(([y, r]) => [y, (r / top) * (W / 2)]);
}

/** Tube with rounded ends (or an open bottom end). */
function tubeProfile(L: number, W: number, open: boolean): [number, number][] {
  const R = Math.min(W / 2, L / 2);
  const out: [number, number][] = [];
  for (let i = 0; i <= 12; i++) {
    const a = (Math.PI / 2) * (i / 12);
    out.push([R * (1 - Math.cos(a)), R * Math.sin(a)]);
  }
  if (open) out.push([L, W / 2]);
  else {
    out.push([L - R, W / 2]);
    for (let i = 1; i <= 12; i++) {
      const a = (Math.PI / 2) * (i / 12);
      out.push([L - R + R * Math.sin(a), R * Math.cos(a)]);
    }
  }
  return out;
}

/** A flattened ball: a rounded puck as thick as `L`. */
function cushionProfile(L: number, W: number, samples = 60): [number, number][] {
  const out: [number, number][] = [];
  for (let i = 0; i <= samples; i++) {
    const u = (2 * i) / samples - 1;
    out.push([(L * i) / samples, (W / 2) * Math.pow(Math.max(0, 1 - Math.pow(Math.abs(u), 2.5)), 1 / 2.5)]);
  }
  return out;
}

/** The outline of a top-down shape, cut at 80 % of its length when it is left open. */
function profileOf(p: FreePiece): [number, number][] {
  const W = Math.max(1, p.widthCm);
  const L = p.shape === 'ball' ? W : Math.max(1, p.lengthCm);
  const prof = p.shape === 'ball' ? circleProfile(W)
    : p.shape === 'egg' ? eggProfile(L, W)
    : p.shape === 'tube' ? tubeProfile(L, W, !!p.open)
    : p.shape === 'cushion' ? cushionProfile(L, W)
    : ([[0, 0], [L, W / 2]] as [number, number][]);
  if (!p.open || p.shape === 'tube' || p.shape === 'cone') return prof;
  const cut = prof.filter(([y]) => y <= 0.8 * L);
  return cut.length >= 2 ? cut : prof;
}

/** Where its places are, as shares of its length from the top. */
const SPOT: Record<FreeAt, [number, number]> = {
  top: [0.04, 0.14], top_sides: [0.2, 0.32], front: [0.4, 0.58], back: [0.4, 0.58], sides: [0.4, 0.58], bottom_sides: [0.72, 0.84], bottom: [0.86, 0.96],
};
/** Where the eyes go, as a share of its length from the top. */
const EYES: Record<FreeShape, number> = { ball: 0.42, egg: 0.4, tube: 0.24, cone: 0.62, cushion: 0.5, cylinder: 0.35 };

interface Built {
  piece: Piece;
  /** Rows from the top down, or from the bottom up (a cylinder). */
  up: boolean;
  /** Its widest round. */
  max: number;
  /** Its size, cm. */
  w: number;
  l: number;
}

/** Rows of a share range of a piece's length (from the top), in its own row numbers. */
function spotRows(b: Pick<Built, 'up'> & { n: number }, at: [number, number]): [number, number] {
  const [a, z] = b.up ? [1 - at[1], 1 - at[0]] : at;
  const lo = clamp(Math.round(a * b.n), 1, b.n);
  return [lo, clamp(Math.round(z * b.n), lo, b.n)];
}

/** Counts of a piece, as built (for other parts that place things on it). */
export function freeCounts(p: FreePiece, g: Gauge): number[] {
  return build(p, g, (_s, n) => Array(n).fill('x'), m('free_ball')).piece.rows.map((r) => r.count);
}

function build(p: FreePiece, g: Gauge, colorOf: (stripes: Stripe[], n: number) => string[], name: Msg): Built {
  const notes: Record<number, Msg[]> = {};
  if (p.shape === 'cylinder') {
    // A flat base, a back-loop round that turns it up, the sides to the top's width, then a flat top (or open).
    const H = Math.max(1, p.lengthCm);
    const R = Math.max(2, Math.round(H / g.rowCm));
    const base = baseRounds('round', p.widthCm, p.widthCm, g, () => 'x');
    const C0 = base.count;
    const f = clamp((p.topCm ?? p.widthCm) / Math.max(1, p.widthCm), 0.4, 2.5);
    const Ct = Math.max(6, 6 * Math.round((C0 * f) / 6));
    const sides: number[] = [];
    for (let i = 0; i < R; i++) {
      const want = C0 + 6 * Math.round(((Ct - C0) * i) / Math.max(1, R - 1) / 6);
      sides.push(i === 0 ? C0 : clamp(want, sides[i - 1] - 6, sides[i - 1] + 6));
    }
    const top = p.open ? [] : [sides[R - 1], ...decreaseTo(sides[R - 1], 6)];
    const B = base.rows.length;
    const counts = [...base.rows.map((r) => r.count), ...sides, ...top];
    const side = colorOf(p.stripes, R);
    const color = (n: number) => (n <= B ? side[0] : n <= B + R ? side[n - B - 1] : side[R - 1]);
    notes[B + 1] = [m('obj_sides_start')];
    if (top.length) notes[B + R + 1] = [m('free_top_turn')];
    const rows = rowsFromCounts({ type: 'magic_ring', n: 6 }, counts, { color, loops: { [B + 1]: 'BLO', ...(top.length ? { [B + R + 1]: 'BLO' } : {}) }, notes });
    const piece: Piece = {
      id: freeId(p), name, quantity: p.count, start: { type: 'magic_ring', n: 6 }, rows,
      finish: p.open ? { type: 'open' } : { type: 'close' }, stuffing: 'firm', before: [], after: [],
    };
    return { piece, up: true, max: Math.max(...counts), w: (C0 * g.stitchCm) / Math.PI, l: R * g.rowCm };
  }
  const counts = latheCounts(profileOf(p), g, { closeEnd: !p.open });
  const colours = colorOf(p.stripes, counts.length);
  const rows = rowsFromCounts({ type: 'magic_ring', n: 6 }, counts, { color: (n) => colours[n - 1], notes });
  const max = Math.max(...counts);
  const piece: Piece = {
    id: freeId(p), name, quantity: p.count, start: { type: 'magic_ring', n: 6 }, rows,
    finish: p.open ? { type: 'open' } : { type: 'close' }, stuffing: 'firm', before: [], after: [],
  };
  return { piece, up: false, max, w: (max * g.stitchCm) / Math.PI, l: counts.length * g.rowCm };
}

// ─── Names and places ───────────────────────────────────────────────────────────────────────────

/** Its name: hers, or the shape's (numbered when two unnamed pieces share a shape). */
export function freeNames(list: FreePiece[]): Record<string, Msg> {
  const out: Record<string, Msg> = {};
  const unnamed = (s: FreeShape) => list.filter((q) => q.shape === s && !q.name?.trim());
  for (const p of list) {
    const own = p.name?.trim();
    if (own) out[freeId(p)] = m('x_named', { name: own });
    else {
      const same = unnamed(p.shape);
      out[freeId(p)] = same.length > 1 ? m('free_shape_n', { shape: m(`free_${p.shape}`), n: same.indexOf(p) + 1 }) : m(`free_${p.shape}`);
    }
  }
  return out;
}

/** An extra part's place on the free body, from its place on a doll. */
const FROM_AT: Record<Exclude<ExtraAt, 'loose'>, FreeAt> = {
  head_top: 'top', head_sides: 'top_sides', forehead: 'front', head_back: 'back', chin: 'front', nose: 'front',
  back: 'back', tail_spot: 'back', sides: 'sides', chest: 'front', shoulders: 'top_sides', hand: 'sides',
};
const ON_HEAD: ExtraAt[] = ['head_top', 'head_sides', 'forehead', 'head_back', 'chin', 'nose'];

/** Where an extra part goes on the free body (null: made loose). */
export function extraSpot(xs: ExtraSpec): FreeAt | null {
  if (xs.at === 'loose' && !xs.spot) return null;
  return xs.spot ?? FROM_AT[xs.at as Exclude<ExtraAt, 'loose'>] ?? 'sides';
}

/** The piece an extra part goes on: the one she picked, or the eyes' piece for the head's places, or the first. */
export function extraTarget(list: FreePiece[], xs: ExtraSpec): FreePiece {
  const face = list.find((p) => p.eyes) ?? list[0];
  return list.find((p) => p.id === xs.on) ?? (ON_HEAD.includes(xs.at) ? face : list[0]);
}

/** Where an extra part goes on the free body: the piece she picked (or the eyes' piece for the head's places). */
export function freePlacement(c: Ctx, xs: ExtraSpec, what: Msg): { placements: Placement[]; connects: Msg[] } | null {
  const spot = extraSpot(xs);
  if (!spot) return null;
  const list = freePieces(c.ch.pieces, c.ch.outfit.top);
  const target = extraTarget(list, xs);
  const n = freeCounts(target, c.dims.gauge).length;
  const range = SPOT[spot];
  return {
    placements: [{ what, onto: freeId(target), rows: spotRows({ up: target.shape === 'cylinder', n }, range), how: m(`how_free_${spot}`, { n: xs.count }) }],
    connects: [m('connect_x_sewn', { piece: freeNames(list)[freeId(target)] })],
  };
}

// ─── Recipe ─────────────────────────────────────────────────────────────────────────────────────

export function freeRecipe(c: Ctx): RecipeDraft {
  const g = c.dims.gauge;
  const list = freePieces(c.ch.pieces, c.ch.outfit.top);
  const names = freeNames(list);
  const safety = c.ch.face.eyes === 'safety' && !c.forBaby;
  const built = new Map<string, Built>();
  for (const p of list) built.set(p.id, build(p, g, (s, n) => stripeRows(s, n, c.ch.outfit.top), names[freeId(p)]));
  const pieces: Piece[] = [];
  const placements: Placement[] = [];
  const notes: Msg[] = [];
  let eyes: RecipeDraft['eyes'];
  for (const p of list) {
    const b = built.get(p.id)!;
    const rows = b.piece.rows;
    const n = rows.length;
    // Eyes: on her eyes' piece, before it closes.
    if (p.eyes && !eyes) {
      const at = spotRows({ up: b.up, n }, [EYES[p.shape], EYES[p.shape] + 0.06]);
      const mm = eyeSizeFor(b.max);
      eyes = safety ? { mm, pairs: p.count } : undefined;
      placements.push({
        what: safety ? m('what_safety_eyes', { mm }) : m('what_embroidered_eyes', { color: c.ch.face.eyeColor }),
        onto: freeId(p), rows: at, how: m('how_eyes', { gap: Math.max(3, Math.round(b.max / 8)) }),
      });
      if (!p.open) {
        const close = rows.findIndex((r, i) => i > (b.up ? at[1] - 1 : at[1]) && r.count < rows[i - 1].count && r.loop !== 'BLO');
        if (close > 0) noteAt(rows, close + 1, safety ? m('free_eyes_now') : m('embroider_eyes_now'));
      }
    }
    // Stuffing: as it closes (an open piece is stuffed before it is sewn on: its finish says so).
    if (p.widthCm < 2.5) b.piece.stuffing = 'light';
    if (!p.open) {
      // Where it starts closing: the first round in its second half with fewer stitches than the one before.
      const k = rows.findIndex((r, i) => i >= Math.ceil(n / 2) && r.count < rows[i - 1].count);
      noteAt(rows, (k > 0 ? k : n - 1) + 1, m('stuff_as_you_go'));
    }
    pieces.push(b.piece);
    const tall = b.up ? b.l : p.shape === 'ball' ? b.w : (p.open && p.shape !== 'tube' && p.shape !== 'cone' ? 0.8 : 1) * p.lengthCm;
    notes.push(m('free_size', { name: names[freeId(p)], w: r1(b.w), l: r1(tall), n: p.count }));
    // Sewn onto its piece.
    if (p.on) {
      const onto = list.find((q) => q.id === p.on)!;
      const ob = built.get(onto.id)!;
      const spot = p.at ?? 'top';
      // Into the opening, when it goes where the other piece is left open.
      const into = onto.open && (ob.up ? spot === 'top' : spot === 'bottom') && p.count === 1;
      placements.push({
        what: p.count > 1 ? m('x_what_n', { what: names[freeId(p)], n: p.count }) : names[freeId(p)],
        onto: freeId(onto),
        rows: into ? (ob.up ? [Math.max(1, ob.piece.rows.length - 1), ob.piece.rows.length] : [ob.piece.rows.length, ob.piece.rows.length]) : spotRows({ up: ob.up, n: ob.piece.rows.length }, SPOT[spot]),
        how: into ? m('how_free_into') : m(`how_free_${spot}`, { n: p.count }),
      });
    }
  }
  return {
    ...draft('free', 'body', m('recipe_free'), g.hookMm, { pieces, placements, notes, connects: [m('connect_free')], approximate: true }),
    ...(eyes ? { eyes } : {}),
  };
}

export function freeAssembly(c: Ctx): RecipeDraft {
  const list = freePieces(c.ch.pieces, c.ch.outfit.top);
  return draft('assembly', 'assembly', m('recipe_assembly'), c.dims.gauge.hookMm, {
    notes: [m('asm_free_order', { first: freeNames(list)[freeId(list[0])] }), ...((c.ch.extras ?? []).length ? [m('asm_free_extras')] : [])],
  });
}

/** Reference counts of each piece (for parts made in another run). */
export function freeRefCounts(c: Ctx): Record<string, number[]> {
  const out: Record<string, number[]> = {};
  for (const p of freePieces(c.ch.pieces, c.ch.outfit.top)) out[freeId(p)] = freeCounts(p, c.dims.gauge);
  return out;
}

const r1 = (x: number) => Math.round(x * 10) / 10;
