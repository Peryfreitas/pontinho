/**
 * Body plans other than the standing doll (roadmap item 5). Each reuses the doll's tested pieces where they fit and
 * says how its own pieces go together.
 *
 * Round body with feet: the head's closed ball grows into the whole body (piece "ball"); the doll's legs become short
 * feet and its arms little arms, both sewn on. Whatever the doll would sew onto its body goes onto the ball's lower
 * half instead.
 */
import type { Msg, Piece, Placement } from '../types';
import { classicCounts, clamp, decreaseTo } from '../geometry';
import { m, noteAt, rowsFromCounts } from '../build';
import { type Ctx, type RecipeDraft, bodyLayout, draft } from './ctx';
import { headRecipe } from './head';
import { armsRecipe, legsRecipe } from './body';
import { shapePieces } from './extras';
import { transition } from '../distribute';

/** Last face row of the ball: below it, the ball takes the top's colour (a coat, a dress, feathers…). */
const faceEnd = (c: Ctx) => clamp(c.dims.head.eyeRows[1] + 5, 1, c.dims.head.rows);

/**
 * The coat's trim on the round body (the outfit's collar colour): a band where the coat starts, under the face, and
 * one at its hem, near the bottom. Each is about 0.6 cm.
 */
export function roundTrimRows(c: Ctx): { top: [number, number]; hem: [number, number] } | null {
  const lower = c.ch.garments.find((g) => g.type === 'top')?.color ?? c.ch.outfit.top;
  const trim = c.ch.outfit.neck;
  if (!trim || trim === lower || lower === c.ch.outfit.skin) return null;
  const H = c.dims.head.rows;
  const from = faceEnd(c) + 1;
  const n = Math.max(1, Math.round(0.6 / c.dims.gauge.rowCm));
  if (from + 2 * n + 2 > H - 3) return null;
  const hem = clamp(Math.round(0.8 * H), from + n + 2, H - 2 - n);
  return { top: [from, from + n - 1], hem: [hem, hem + n - 1] };
}

export function ballRecipe(c: Ctx): RecipeDraft {
  const r = headRecipe(c);
  // The top's colour: its garment's, or the outfit's top colour (a character read from a picture has no garment).
  const lower = c.ch.garments.find((g) => g.type === 'top')?.color ?? c.ch.outfit.top;
  const from = faceEnd(c);
  const trim = roundTrimRows(c);
  const inBand = (n: number, b: [number, number]) => n >= b[0] && n <= b[1];
  const colourOf = (n: number) => (trim && (inBand(n, trim.top) || inBand(n, trim.hem)) ? c.ch.outfit.neck! : lower);
  const pieces = r.pieces.map((p) =>
    p.id !== 'head'
      ? p
      : {
          ...p,
          id: 'round_body',
          name: m('piece_round_body'),
          before: [m('round_body_start')],
          after: trim ? [m('round_trim_tip')] : [],
          rows: lower !== c.ch.outfit.skin ? p.rows.map((row) => (row.n > from ? { ...row, color: colourOf(row.n) } : row)) : p.rows,
        },
  );
  const placements = r.placements.map((pl) => (pl.onto === 'head' ? { ...pl, onto: 'round_body' } : pl));
  return { ...r, ...draft('round_body', 'head', m('recipe_round_body'), r.hookMm, { pieces, placements, notes: r.notes, connects: [m('connect_round_body')] }), eyes: r.eyes };
}

export function feetRecipe(c: Ctx): RecipeDraft {
  const r = legsRecipe(c);
  const shoes = c.ch.outfit.shoes;
  const pieces = r.pieces.map((p) => ({
    ...p,
    id: p.id === 'leg' ? 'foot' : p.id,
    name: p.id === 'leg' ? m('piece_foot') : p.name,
    rows: p.rows.map((row) => ({ ...row, color: shoes })),
  }));
  const H = c.dims.head.rows;
  const placements: Placement[] = [{ what: m('what_feet'), onto: 'round_body', rows: [clamp(H - 4, 1, H), clamp(H - 2, 1, H)], how: m('how_feet') }];
  return { ...r, ...draft('feet', 'legs', m('recipe_feet'), r.hookMm, { pieces, placements, connects: [m('connect_feet')] }), extras: r.extras };
}

export function littleArmsRecipe(c: Ctx): RecipeDraft {
  const r = armsRecipe(c);
  const e = c.dims.head.eyeRows[1];
  const H = c.dims.head.rows;
  const placements: Placement[] = [{ what: m('what_arms'), onto: 'round_body', rows: [clamp(e + 6, 1, H), clamp(e + 8, 1, H)], how: m('how_round_arms') }];
  return { ...r, placements, connects: [m('connect_round_arms')] };
}

/**
 * The doll's places on its body, moved onto the ball: the body is worked from the bottom up and the ball from the top
 * down, so the body's rows map, in reverse, onto the ball's rows below the face.
 */
export function ontoBall(c: Ctx, pl: Placement): Placement {
  if (pl.onto !== 'body' && pl.onto !== 'top' && pl.onto !== 'head') return pl;
  if (pl.onto === 'head') return { ...pl, onto: 'round_body' };
  const L = bodyLayout(c, false);
  const H = c.dims.head.rows;
  const top = faceEnd(c);
  const map = (r: number) => clamp(Math.round(H - ((r - 1) / Math.max(1, L.rows - 1)) * (H - top)), top, H);
  const a = map(pl.rows[1]), b = map(pl.rows[0]);
  return { ...pl, onto: 'round_body', rows: [Math.min(a, b), Math.max(a, b)] };
}

export function roundAssembly(c: Ctx, recipes: RecipeDraft[], s: { legs: boolean; arms: boolean }): RecipeDraft {
  const notes: Msg[] = [];
  const has = (id: string) => recipes.some((r) => r.id === id);
  if (s.legs) notes.push(m('asm_round_feet'));
  if (s.arms) notes.push(m('asm_round_arms'));
  if (has('hair')) notes.push(m('asm_hair'));
  if (recipes.some((r) => r.kind === 'headwear' || r.kind === 'accessory' || r.kind === 'detail')) notes.push(m('asm_items'));
  if (recipes.some((r) => r.kind === 'extra')) notes.push(m('asm_extras'));
  if (c.ch.notCrochet.length) notes.push(m('asm_not_crochet'));
  const placements = recipes.flatMap((r) => r.placements);
  return draft('assembly', 'assembly', m('recipe_assembly'), c.dims.gauge.hookMm, { notes, placements });
}

// ─── Four legs, and the horse half of a centaur ───────────────────────────────────────────────────

/** Rounds of the lying body, and where along it the legs, the head and the torso go. */
export function trunkLayout(c: Ctx) {
  const t = c.dims.trunk!;
  const counts = classicCounts(t.max, t.plainRows, 6);
  const R = counts.length;
  const decRows = decreaseTo(t.max, 6).length;
  const back = clamp(t.incRows + 2, 2, R - 1);
  const chest = clamp(R - decRows - 2, back + 2, R - 1);
  return { counts, R, back, chest, decRows };
}

/** The neck's rounds, from the head end: it widens by 6 at even steps to its base. */
export function neckCounts(n: { top: number; base: number; rows: number }): number[] {
  const steps = Math.max(0, Math.round((n.base - n.top) / 6));
  return Array.from({ length: n.rows }, (_, i) => n.top + 6 * Math.min(steps, Math.floor((i * (steps + 1)) / n.rows)));
}

/** The lying body: worked from the back end (where a tail goes) to the chest, closed at both ends. */
export function trunkRecipe(c: Ctx, horse: boolean): RecipeDraft {
  const T = trunkLayout(c);
  const color = horse ? c.ch.outfit.bottom : c.ch.outfit.top;
  const rows = rowsFromCounts({ type: 'magic_ring', n: 6 }, T.counts, { color: () => color });
  noteAt(rows, T.R - T.decRows + 1, m('stuff_as_you_go'));
  const pieces: Piece[] = [
    { id: 'trunk', name: m('piece_trunk'), quantity: 1, start: { type: 'magic_ring', n: 6 }, rows, finish: { type: 'close' }, stuffing: 'firm', before: [m('trunk_start')] },
  ];
  const placements: Placement[] = [];
  if (horse) placements.push({ what: m('what_torso'), onto: 'trunk', rows: [clamp(T.chest - 3, 1, T.R), T.chest], how: m('how_centaur_torso') });
  const nk = horse ? undefined : c.dims.beastNeck;
  if (nk) {
    // An open tube from the head end to the body end; a long one stands with a wire inside (not for babies).
    const start = { type: 'chain_ring' as const, n: nk.top };
    const counts = neckCounts(nk);
    const long = counts.length * c.dims.gauge.rowCm > (2 * nk.base * c.dims.gauge.stitchCm) / Math.PI;
    pieces.push({
      id: 'neck', name: m('piece_neck'), quantity: 1, start, rows: rowsFromCounts(start, counts, { color: () => color }),
      // Stuffed once its wide end is on the body (see its notes), so no "stuff" step here.
      finish: { type: 'open' }, stuffing: 'none', before: [m('neck_start')], after: long && !c.forBaby ? [m('neck_wire')] : [],
    });
    placements.push({ what: m('what_neck'), onto: 'trunk', rows: [clamp(T.chest - 1, 1, T.R), clamp(T.chest + 2, 1, T.R)], how: m('how_beast_neck') });
  }
  return draft(horse ? 'horse_body' : 'body', 'body', m(horse ? 'recipe_horse_body' : 'recipe_trunk'), c.dims.gauge.hookMm, {
    pieces,
    placements,
    connects: [m(horse ? 'connect_horse_body' : nk ? 'connect_trunk_neck' : 'connect_trunk')],
  });
}

/** Four legs that stand: the doll's leg with a flat paw, four of them, sewn under the lying body. */
export function fourLegsRecipe(c: Ctx): RecipeDraft {
  const r = legsRecipe(c);
  const T = trunkLayout(c);
  const gap = Math.max(2, Math.round(c.dims.trunk!.max * 0.06));
  // Every piece of a leg (a boot's cuff too) is made four times; an animal's leg is a "pata".
  const pieces = r.pieces.map((p) => ({ ...p, quantity: 4, name: p.name.key === 'piece_leg' ? m('piece_paw') : p.name }));
  const span = (mid: number): [number, number] => [clamp(mid - 1, 1, T.R), clamp(mid + 1, 1, T.R)];
  const placements: Placement[] = [
    { what: m('what_front_legs'), onto: 'trunk', rows: span(T.chest), how: m('how_beast_legs', { gap }) },
    { what: m('what_back_legs'), onto: 'trunk', rows: span(T.back), how: m('how_beast_legs', { gap }) },
  ];
  return { ...r, ...draft('legs', 'legs', m('recipe_beast_legs'), r.hookMm, { pieces, placements, connects: [m('connect_beast_legs')] }), extras: r.extras };
}

/** A four-legged animal's head: the doll's closed head, sewn on the front end of the lying body. */
export function beastHeadRecipe(c: Ctx): RecipeDraft {
  const r = headRecipe(c);
  const T = trunkLayout(c);
  const on: Placement = c.dims.beastNeck
    ? { what: m('what_head'), onto: 'neck', rows: [1, 2], how: m('how_head_on_neck') }
    : { what: m('what_head'), onto: 'trunk', rows: [clamp(T.R - T.decRows - 1, 1, T.R), T.R], how: m('how_beast_head') };
  const connects = r.connects.map((x) => (x.key === 'connect_head_sewn' ? m(c.dims.beastNeck ? 'connect_head_neck' : 'connect_head_beast') : x));
  return { ...r, placements: [...r.placements, on], connects };
}

/**
 * The doll's places on its body, moved onto the lying body: the doll's body is worked from the hips up and the lying
 * body from the tail end to the chest, so hips (a tail) land at the back end and shoulders at the chest. Things held
 * in the hand go on a front paw.
 */
export function ontoTrunk(c: Ctx, pl: Placement): Placement {
  if (pl.onto === 'arm') return { ...pl, onto: 'leg', rows: [1, Math.min(2, c.dims.leg.rows)] };
  if (pl.onto !== 'body' && pl.onto !== 'top') return pl;
  const L = bodyLayout(c, false);
  const T = trunkLayout(c);
  const a = c.dims.trunk!.incRows;
  const b = T.R - T.decRows;
  const map = (r: number) => clamp(Math.round(a + ((r - 1) / Math.max(1, L.rows - 1)) * (b - a)), 1, T.R);
  const x = map(pl.rows[0]), y = map(pl.rows[1]);
  return { ...pl, onto: 'trunk', rows: [Math.min(x, y), Math.max(x, y)] };
}

/** A centaur's tail goes on the horse, at its back end; everything else stays on the doll's torso. */
export function tailOntoHorse(c: Ctx, pl: Placement): Placement {
  if (pl.how?.key !== 'how_x_tail_spot') return pl;
  const t = c.dims.trunk!;
  return { ...pl, onto: 'trunk', rows: [clamp(t.incRows - 1, 1, t.rows), clamp(t.incRows + 1, 1, t.rows)] };
}

export function beastAssembly(c: Ctx, recipes: RecipeDraft[], s: { legs: boolean; head: boolean; body: boolean }): RecipeDraft {
  const notes: Msg[] = [];
  const has = (id: string) => recipes.some((r) => r.id === id);
  if (s.legs) notes.push(m('asm_beast_legs'));
  if (s.head && s.body) notes.push(m(c.dims.beastNeck ? 'asm_beast_neck' : 'asm_beast_head'));
  if (has('hair')) notes.push(m('asm_hair'));
  if (recipes.some((r) => r.kind === 'headwear' || r.kind === 'accessory' || r.kind === 'detail')) notes.push(m('asm_items'));
  if (recipes.some((r) => r.kind === 'extra')) notes.push(m('asm_extras'));
  if (c.ch.notCrochet.length) notes.push(m('asm_not_crochet'));
  return draft('assembly', 'assembly', m('recipe_assembly'), c.dims.gauge.hookMm, { notes, placements: recipes.flatMap((r) => r.placements) });
}

// ─── Half fish: a mermaid's tail ───────────────────────────────────────────────────────────────────

/** The tail, from the fin end up to an open end that goes round the torso's closed base, and a two-layer fin. */
export function fishTailRecipe(c: Ctx): RecipeDraft {
  const t = c.dims.tail!;
  const o = c.ch.outfit;
  const tube = shapePieces(c, { id: 'fish', kind: 'tail', color: o.bottom, count: 1, lengthCm: t.lengthCm, widthCm: t.baseCm, tipCm: t.tipCm, curve: 'slight', at: 'loose' }, m('piece_fish_tail'));
  const fin = shapePieces(c, { id: 'fin', kind: 'wing', color: o.shoes, count: 1, lengthCm: t.finLengthCm, widthCm: t.finWidthCm, outline: 'fan', edge: 'plain', layers: 2, at: 'loose' }, m('piece_fin'));
  // The open end must match the torso's base round exactly: one last round evens it out.
  const want = c.dims.body.start;
  const last = tube.pieces[0].rows[tube.pieces[0].rows.length - 1];
  const rows = last.count === want || Math.abs(want - last.count) > last.count ? tube.pieces[0].rows
    : [...tube.pieces[0].rows, { n: last.n + 1, ops: transition(last.count, want), count: want, color: o.bottom }];
  const tail = { ...tube.pieces[0], id: 'fish_tail', name: m('piece_fish_tail'), rows };
  const finPieces = fin.pieces.map((p, i) => (i === 0 ? { ...p, id: 'fin', name: m('piece_fin') } : p));
  const L = bodyLayout(c, false);
  const placements: Placement[] = [];
  if (c.make.body) placements.push({ what: m('what_fish_tail'), onto: 'body', rows: [1, clamp(L.pre, 1, L.rows)], how: m('how_fish_tail') });
  placements.push({ what: m('what_fin'), onto: 'fish_tail', rows: [1, Math.min(2, tail.rows.length)], how: m('how_fin') });
  return {
    ...draft('tail', 'legs', m('recipe_fish_tail'), c.dims.gauge.hookMm, {
      pieces: [tail, ...tube.pieces.slice(1), ...finPieces],
      placements,
      // Two size tips: say which piece each is for.
      notes: [...tube.notes.map((n) => (n.key === 'x_size_tube' ? { ...n, key: 'size_fish_tail' } : n)), ...fin.notes.map((n) => (n.key === 'x_size_flat' ? { ...n, key: 'size_fin' } : n))],
      connects: [m('connect_fish_tail')],
    }),
    extras: [...tube.extras, ...fin.extras],
  };
}
