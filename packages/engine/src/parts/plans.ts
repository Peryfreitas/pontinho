/**
 * Body plans other than the standing doll (roadmap item 5). Each reuses the doll's tested pieces where they fit and
 * says how its own pieces go together.
 *
 * Round body with feet: the head's closed ball grows into the whole body (piece "ball"); the doll's legs become short
 * feet and its arms little arms, both sewn on. Whatever the doll would sew onto its body goes onto the ball's lower
 * half instead.
 */
import type { Msg, Placement } from '../types';
import { clamp } from '../geometry';
import { m } from '../build';
import { type Ctx, type RecipeDraft, bodyLayout, draft } from './ctx';
import { headRecipe } from './head';
import { armsRecipe, legsRecipe } from './body';

/** Last face row of the ball: below it, the ball takes the top's colour (a coat, a dress, feathers…). */
const faceEnd = (c: Ctx) => clamp(c.dims.head.eyeRows[1] + 5, 1, c.dims.head.rows);

export function ballRecipe(c: Ctx): RecipeDraft {
  const r = headRecipe(c);
  // The top's colour: its garment's, or the outfit's top colour (a character read from a picture has no garment).
  const lower = c.ch.garments.find((g) => g.type === 'top')?.color ?? c.ch.outfit.top;
  const from = faceEnd(c);
  const pieces = r.pieces.map((p) =>
    p.id !== 'head'
      ? p
      : {
          ...p,
          id: 'round_body',
          name: m('piece_round_body'),
          before: [m('round_body_start')],
          after: [],
          rows: lower !== c.ch.outfit.skin ? p.rows.map((row) => (row.n > from ? { ...row, color: lower } : row)) : p.rows,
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
