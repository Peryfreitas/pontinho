/**
 * The free body (roadmap item 5): pieces she picks, sewn onto one another. Each shape comes out the size she asks for,
 * every round's arithmetic holds, the pieces and extra parts go where she says, and any list of pieces gives valid
 * recipes.
 */
import { describe, expect, it } from 'vitest';
import fc from 'fast-check';
import { FOREST_GIRL, PALETTE, SAMPLE_BASE } from '../src/examples';
import { generate } from '../src/planner';
import { renderOutput, toMarkdown } from '../src/render/text';
import { measure } from '../src/distribute';
import { startCount } from '../src/build';
import { defaultExtra, EXTRA_KINDS } from '../src/parts/extras';
import { FREE_PLACES, FREE_SHAPES, defaultFreePiece, freePieces } from '../src/parts/free';
import { makeGauge } from '../src/gauge';
import type { CharacterSpec, Fit, FreePiece, PartRequest } from '../src/spec';
import type { Piece } from '../src/types';

const g = makeGauge();
const C = ['white', 'red', 'navy', 'gold', 'pink', 'purple', 'tan'];

function recount(p: Piece) {
  let prev = startCount(p.start);
  for (const r of p.rows) {
    const x = measure(r.ops);
    expect(x.use, `${p.id} row ${r.n}`).toBe(prev);
    expect(x.make, `${p.id} row ${r.n}`).toBe(r.count);
    prev = r.count;
  }
}

function make(pieces: FreePiece[] | undefined, o: { fit?: Fit; extras?: CharacterSpec['extras']; selection?: PartRequest[] } = {}) {
  const ch: CharacterSpec = { ...FOREST_GIRL, id: 'f', template: 'free', pieces, extras: o.extras ?? [], notCrochet: [] };
  const out = generate({ character: ch, palette: PALETTE, selection: o.selection ?? [{ kind: 'entire' }], fit: o.fit ?? { mode: 'standalone' } });
  const errors = out.issues.filter((i) => i.level === 'error');
  expect(errors, JSON.stringify(errors.slice(0, 3))).toEqual([]);
  for (const p of out.recipes.flatMap((r) => r.pieces)) recount(p);
  for (const lang of ['pt', 'en'] as const) expect(toMarkdown(renderOutput(out, lang))).not.toMatch(/⟦|undefined|NaN|\[object Object\]|Infinity/);
  return out;
}
const piece = (out: ReturnType<typeof make>, id: string) => out.recipes.flatMap((r) => r.pieces).find((p) => p.id === `free_${id}`)!;
const near = (a: number, b: number, tol = 0.1) => expect(Math.abs(a - b) / b, `${a} vs ${b}`).toBeLessThanOrEqual(tol);
const widest = (p: Piece) => (Math.max(...p.rows.map((r) => r.count)) * g.stitchCm) / Math.PI;
const one = (shape: FreePiece['shape'], o: Partial<FreePiece> = {}): FreePiece => ({ ...defaultFreePiece(shape, 'a', 'tan'), ...o });

describe('shapes', () => {
  it('with no pieces yet: one egg with the eyes', () => {
    const out = make(undefined);
    expect(out.recipes.map((r) => r.id)).toEqual(['free']);
    expect(out.recipes[0].pieces.map((p) => p.id)).toEqual(['free_p1']);
    expect(out.recipes[0].placements[0].what.key).toBe('what_safety_eyes');
  });

  it('each shape is as wide as asked, closed and stuffed, or open to sew on', () => {
    for (const shape of FREE_SHAPES) {
      for (const w of [3, 8, 15]) {
        const p = piece(make([one(shape, { widthCm: w, lengthCm: shape === 'cushion' ? w / 2.5 : w * 1.3 })]), 'a');
        near(widest(p), w, w < 4 ? 0.25 : 0.12);
        expect(p.finish.type).toBe('close');
        expect(p.rows.at(-1)!.count).toBe(6);
      }
      const open = piece(make([one(shape, { open: true })]), 'a');
      expect(open.finish.type).toBe('open');
      expect(open.rows.at(-1)!.count).toBeGreaterThan(6);
    }
  });

  it('tall shapes are as tall as asked; a cylinder has a flat base turned up, and flares to its top', () => {
    const egg = piece(make([one('egg', { widthCm: 6, lengthCm: 12 })]), 'a');
    // Rounds walk the surface: an egg twice as tall as wide is about 1.25 times its height around its side.
    near(egg.rows.length * g.rowCm, 12 * 1.25, 0.15);
    const egg2 = egg.rows.map((r) => r.count);
    expect(egg2.indexOf(Math.max(...egg2))).toBeGreaterThan(egg2.length / 2 - 4);
    const cyl = piece(make([one('cylinder', { widthCm: 6, lengthCm: 5, topCm: 8, open: true })]), 'a');
    const blo = cyl.rows.findIndex((r) => r.loop === 'BLO');
    near((cyl.rows[blo - 1].count * g.stitchCm) / Math.PI, 6, 0.12);
    near((cyl.rows.length - blo) * g.rowCm, 5, 0.1);
    near((cyl.rows.at(-1)!.count * g.stitchCm) / Math.PI, 8, 0.12);
    const closed = piece(make([one('cylinder', { widthCm: 6, lengthCm: 5 })]), 'a');
    expect(closed.rows.filter((r) => r.loop === 'BLO')).toHaveLength(2);
  });
});

describe('putting it together', () => {
  const pot = (o: Partial<FreePiece> = {}): FreePiece => ({ ...defaultFreePiece('cylinder', 'pot', 'red'), name: 'Vaso', open: true, ...o });
  const plant = (o: Partial<FreePiece> = {}): FreePiece => ({ ...defaultFreePiece('tube', 'c', 'green', 'pot'), name: 'Cacto', eyes: true, ...o });

  it('each piece is placed on its piece, at its place; one in an opening goes inside it', () => {
    const out = make([pot(), plant(), { ...defaultFreePiece('ball', 'f', 'pink', 'c'), widthCm: 2, count: 3, at: 'top_sides' }]);
    const pl = out.recipes[0].placements;
    expect(pl.map((x) => x.onto)).toEqual(['free_c', 'free_pot', 'free_c']);
    expect(pl[0].what.key).toBe('what_safety_eyes');
    expect(pl[1].how!.key).toBe('how_free_into');
    // The opening is at the pot's top: its last rows.
    expect(pl[1].rows[1]).toBe(piece(out, 'pot').rows.length);
    expect(pl[2].how!.key).toBe('how_free_top_sides');
    expect(out.recipes.at(-1)!.id).toBe('assembly');
    expect(toMarkdown(renderOutput(out, 'pt'))).toContain('Montado com 5 peças');
  });

  it('a disc on four legs: a cushion with four tubes underneath', () => {
    const disc: FreePiece = { ...defaultFreePiece('cushion', 'd', 'navy'), widthCm: 12, lengthCm: 4, eyes: true };
    const legs: FreePiece = { ...defaultFreePiece('tube', 'l', 'navy', 'd'), widthCm: 2.5, lengthCm: 5, count: 4, at: 'bottom_sides', open: true };
    const out = make([disc, legs]);
    const pl = out.recipes[0].placements.find((x) => x.onto === 'free_d' && x.how?.key === 'how_free_bottom_sides')!;
    expect(pl.rows[0] / piece(out, 'd').rows.length).toBeGreaterThan(0.6);
    near(widest(piece(out, 'd')), 12);
    const md = toMarkdown(renderOutput(out, 'pt'));
    expect(md).toContain('Tubo (faça 4)');
    expect(md).toContain('Montado com 5 peças');
  });

  it('pieces with no name are named after their shape, numbered when two share it', () => {
    const md = toMarkdown(renderOutput(make([one('ball', { id: 'a' }), one('ball', { id: 'b', on: 'a', at: 'top' }), one('cone', { id: 'k', on: 'b', at: 'front' })]), 'pt'));
    expect(md).toContain('### Bola 1');
    expect(md).toContain('### Bola 2');
    expect(md).toContain('Bola 2 — Bola 1, carreiras');
    expect(md).toContain('Cone — Bola 2');
  });

  it('a piece on itself, on a missing piece or in a loop goes on the first piece', () => {
    const fixed = freePieces([one('ball', { id: 'a' }), one('ball', { id: 'b', on: 'c' }), one('ball', { id: 'c', on: 'b' }), one('egg', { id: 'd', on: 'd' }), one('egg', { id: 'e', on: 'zz' })], 'tan');
    expect(fixed.map((p) => p.on)).toEqual([undefined, 'a', 'b', 'a', 'a']);
    make(fixed);
  });

  it('extra parts go on the piece she picks; the head’s places go on the eyes’ piece; loose ones stay loose', () => {
    const extras = [
      { ...defaultExtra('limb', 15, 'arm', 'green'), count: 2, on: 'c', spot: 'sides' as const },
      defaultExtra('horn', 15, 'h', 'white'),
      { ...defaultExtra('patch', 15, 'l', 'gold'), at: 'loose' as const },
    ];
    const out = make([pot(), plant()], { extras });
    const arm = out.recipes.find((r) => r.id === 'extra_arm')!;
    expect(arm.placements[0].onto).toBe('free_c');
    expect(arm.placements[0].how!.key).toBe('how_free_sides');
    expect(out.recipes.find((r) => r.id === 'extra_h')!.placements[0].onto).toBe('free_c');
    expect(out.recipes.find((r) => r.id === 'extra_l')!.placements).toEqual([]);
    // An extra part made on its own still names its piece.
    const alone = make([pot(), plant()], { extras, selection: [{ kind: 'extra', id: 'arm' }] });
    expect(alone.recipes.map((r) => r.id)).toEqual(['extra_arm']);
  });

  it('gives valid recipes for any pieces, places, sizes, fit and extra part', () => {
    const stripe = fc.record({ color: fc.constantFrom(...C), share: fc.oneof(fc.constant(0), fc.double({ min: 0.05, max: 5, noNaN: true })) });
    const pieceArb = (i: number) => fc.record({
      id: fc.constant(`p${i}`),
      name: fc.option(fc.constantFrom('Cabeça', 'Vaso', '  '), { nil: undefined }),
      shape: fc.constantFrom(...FREE_SHAPES),
      widthCm: fc.double({ min: 0.5, max: 40, noNaN: true }),
      lengthCm: fc.double({ min: 0.5, max: 50, noNaN: true }),
      topCm: fc.option(fc.double({ min: 0.5, max: 40, noNaN: true }), { nil: undefined }),
      stripes: fc.array(stripe, { maxLength: 5 }),
      count: fc.integer({ min: 0, max: 14 }),
      on: fc.option(fc.constantFrom('p0', 'p1', 'p2', 'p3', 'nope'), { nil: undefined }),
      at: fc.option(fc.constantFrom(...FREE_PLACES), { nil: undefined }),
      open: fc.option(fc.boolean(), { nil: undefined }),
      eyes: fc.option(fc.boolean(), { nil: undefined }),
    });
    const list = fc.integer({ min: 1, max: 4 }).chain((n) => fc.tuple(...Array.from({ length: n }, (_, i) => pieceArb(i))));
    const fit = fc.oneof(fc.record({ mode: fc.constant('whole_character' as const), heightCm: fc.integer({ min: 6, max: 40 }) }), fc.constant({ mode: 'standalone' as const }), fc.constant({ mode: 'my_base' as const, base: SAMPLE_BASE }));
    const extra = fc.record({
      kind: fc.constantFrom(...EXTRA_KINDS),
      on: fc.option(fc.constantFrom('p0', 'p1', 'p3', 'nope'), { nil: undefined }),
      spot: fc.option(fc.constantFrom(...FREE_PLACES), { nil: undefined }),
      at: fc.constantFrom('head_top' as const, 'back' as const, 'hand' as const, 'loose' as const, 'chin' as const),
    });
    fc.assert(
      fc.property(list, fit, fc.array(extra, { maxLength: 3 }), (pieces, f, xs) => {
        const extras = xs.map((x, i) => ({ ...defaultExtra(x.kind, 20, `x${i}`, 'red'), at: x.at, ...(x.on ? { on: x.on } : {}), ...(x.spot ? { spot: x.spot } : {}) }));
        const out = make(pieces as FreePiece[], { fit: f as Fit, extras });
        expect(out.recipes[0].id).toBe('free');
        expect(out.recipes[0].pieces).toHaveLength(pieces.length);
      }),
      { numRuns: 300, seed: 20261210 },
    );
  });
});
