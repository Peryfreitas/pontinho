/**
 * Objects (roadmap item 5): flat pieces (round, oval, rectangle) and bands. Their sizes are the ones she gives, in
 * the colours she gives, every round's arithmetic holds, and any object, fit and extra part gives valid recipes.
 */
import { describe, expect, it } from 'vitest';
import fc from 'fast-check';
import { FOREST_GIRL, PALETTE, SAMPLE_BASE } from '../src/examples';
import { generate } from '../src/planner';
import { renderOutput, toMarkdown } from '../src/render/text';
import { measure } from '../src/distribute';
import { startCount } from '../src/build';
import { defaultExtra, EXTRA_KINDS } from '../src/parts/extras';
import { BAND_EASE, HANDLE_GAP_CM, stripeRows } from '../src/parts/objects';
import { makeGauge } from '../src/gauge';
import type { CharacterSpec, Fit, ObjectSpec, PartRequest } from '../src/spec';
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

function make(template: 'flat_piece' | 'band' | 'container', object: ObjectSpec, o: { fit?: Fit; extras?: CharacterSpec['extras']; selection?: PartRequest[] } = {}) {
  const ch: CharacterSpec = { ...FOREST_GIRL, id: 'o', template, object, extras: o.extras ?? [] };
  const out = generate({ character: ch, palette: PALETTE, selection: o.selection ?? [{ kind: 'entire' }], fit: o.fit ?? { mode: 'whole_character', heightCm: 25 } });
  const errors = out.issues.filter((i) => i.level === 'error');
  expect(errors, JSON.stringify(errors.slice(0, 3))).toEqual([]);
  for (const p of out.recipes.flatMap((r) => r.pieces)) recount(p);
  for (const lang of ['pt', 'en'] as const) expect(toMarkdown(renderOutput(out, lang))).not.toMatch(/⟦|undefined|NaN|\[object Object\]|Infinity/);
  return out;
}
const piece = (out: ReturnType<typeof make>, id = 'object') => out.recipes.flatMap((r) => r.pieces).find((p) => p.id === id)!;
const near = (got: number, want: number, tol = 0.1) => expect(Math.abs(got / want - 1), `${got} vs ${want}`).toBeLessThan(tol);
const flat = (o: Partial<ObjectSpec>): ObjectSpec => ({ shape: 'round', widthCm: 10, lengthCm: 10, stripes: [{ color: 'red', share: 1 }], ...o });

describe('stripes', () => {
  it('give each colour rows in proportion, in order, at least one each', () => {
    expect(stripeRows([{ color: 'a', share: 1 }, { color: 'b', share: 1 }, { color: 'c', share: 2 }], 8, 'x')).toEqual(['a', 'a', 'b', 'b', 'c', 'c', 'c', 'c']);
    expect(stripeRows([{ color: 'a', share: 10 }, { color: 'b', share: 0.1 }], 5, 'x')).toEqual(['a', 'a', 'a', 'a', 'b']);
    expect(stripeRows([{ color: 'a', share: 1 }, { color: 'b', share: 1 }, { color: 'c', share: 1 }], 2, 'x')).toEqual(['a', 'b']);
    expect(stripeRows([], 3, 'x')).toEqual(['x', 'x', 'x']);
  });
});

describe('flat pieces', () => {
  it('a round piece: 6 increases a round from a magic ring, as wide as asked, its rounds in the stripes’ colours', () => {
    for (const d of [5, 10, 20, 45]) {
      const out = make('flat_piece', flat({ widthCm: d, lengthCm: d, stripes: [{ color: 'gold', share: 1 }, { color: 'red', share: 1 }, { color: 'navy', share: 2 }] }));
      expect(out.recipes.map((r) => r.id)).toEqual(['object']);
      const p = piece(out);
      expect(p.start.type).toBe('magic_ring');
      p.rows.forEach((r, i) => expect(r.count).toBe(6 * (i + 1)));
      near((p.rows.at(-1)!.count * g.stitchCm) / Math.PI, d);
      const cols = p.rows.map((r) => r.color);
      expect([...new Set(cols)]).toEqual(['gold', 'red', 'navy']);
      expect(cols.filter((c) => c === 'navy').length).toBeGreaterThanOrEqual(cols.filter((c) => c === 'red').length);
    }
  });

  it('an oval: rounds around a chain, as wide and as long as asked, the edge colour last', () => {
    for (const [w, l] of [[6, 10], [8, 14], [30, 50]]) {
      const out = make('flat_piece', flat({ shape: 'oval', widthCm: w, lengthCm: l, edge: 'white' }));
      const p = piece(out);
      expect(p.start.type).toBe('oval_chain');
      const K = p.rows.length;
      const S = (p.rows[0].count - 6) / 2;
      near(2 * K * g.rowCm, w);
      near(S * g.stitchCm + 2 * K * g.rowCm, l);
      p.rows.forEach((r, i) => expect(r.count).toBe(2 * S + 6 * (i + 1)));
      expect(p.rows.at(-1)!.color).toBe('white');
      expect(p.rows.slice(0, -1).every((r) => r.color === 'red')).toBe(true);
    }
    // Almost round: made round, with a note.
    const out = make('flat_piece', flat({ shape: 'oval', widthCm: 10, lengthCm: 10.3 }));
    expect(piece(out).start.type).toBe('magic_ring');
    expect(out.recipes[0].notes.map((n) => n.key)).toContain('obj_oval_round');
  });

  it('a rectangle: rows on a chain, its stripes along the rows, with a border and fringe when asked', () => {
    const out = make('flat_piece', flat({ shape: 'rect', widthCm: 12, lengthCm: 18, stripes: [{ color: 'white', share: 2 }, { color: 'red', share: 1 }, { color: 'white', share: 2 }], edge: 'red', fringe: { color: 'white', lengthCm: 3 } }));
    const p = piece(out);
    expect(p.flat).toBe(true);
    near(p.rows[0].count * g.stitchCm, 12);
    near(p.rows.length * g.rowCm, 18);
    const reds = p.rows.filter((r) => r.color === 'red').length;
    near(reds / p.rows.length, 0.2, 0.15);
    expect(p.rows[0].color).toBe('white');
    expect(p.after!.map((a) => a.key)).toEqual(['obj_border', 'obj_fringe']);
    expect(p.extraYarnCm!.red).toBeGreaterThan(0);
    expect(p.extraYarnCm!.white).toBeGreaterThan(0);
    expect(out.recipes[0].title.key).toBe('recipe_flat_rect');
  });
});

describe('bands', () => {
  it('closed: rounds on a chain ring a little tighter than the object, widening to a wider top, the edge on both rims', () => {
    const out = make('band', { shape: 'round', widthCm: 8, lengthCm: 7, topCm: 9.5, stripes: [{ color: 'navy', share: 1 }], edge: 'gold' });
    const p = piece(out);
    expect(p.start.type).toBe('chain_ring');
    near(p.rows[0].count * g.stitchCm, Math.PI * 8 * BAND_EASE, 0.03);
    near(p.rows.at(-1)!.count * g.stitchCm, Math.PI * 9.5 * BAND_EASE, 0.03);
    near(p.rows.length * g.rowCm, 7);
    expect(p.rows[0].color).toBe('gold');
    expect(p.rows.at(-1)!.color).toBe('gold');
    expect(p.rows.slice(1, -1).every((r) => r.color === 'navy')).toBe(true);
    expect(p.before!.map((b) => b.key)).toContain('obj_joined');
    expect(out.recipes[0].connects[0].key).toBe('connect_band');
  });

  it('open for a handle: straight rows that leave a gap for it, a tab and a button', () => {
    const out = make('band', { shape: 'round', widthCm: 8, lengthCm: 7, stripes: [{ color: 'navy', share: 1 }], opening: 'handle' });
    const p = piece(out);
    expect(p.flat).toBe(true);
    near(p.rows[0].count * g.stitchCm, Math.PI * 8 * BAND_EASE - HANDLE_GAP_CM, 0.03);
    const tab = piece(out, 'object_tab');
    expect(tab.rows[0].count * g.stitchCm).toBeGreaterThan(HANDLE_GAP_CM);
    expect(out.recipes[0].materials.extras.map((x) => x.key)).toContain('obj_extra_button');
  });
});

describe('containers', () => {
  const box = (o: Partial<ObjectSpec>): ObjectSpec => ({ shape: 'round', widthCm: 10, lengthCm: 10, heightCm: 8, stripes: [{ color: 'tan', share: 1 }], ...o });

  it('a round base turned up into sides through the back loops, as wide and tall as asked, flaring to the rim', () => {
    const out = make('container', box({ widthCm: 9, lengthCm: 9, topCm: 12, heightCm: 8, stripes: [{ color: 'tan', share: 3 }, { color: 'red', share: 1 }], edge: 'navy' }));
    const p = piece(out);
    const first = p.rows.findIndex((r) => r.loop === 'BLO');
    expect(first).toBeGreaterThan(1);
    const base = p.rows[first - 1].count;
    near((base * g.stitchCm) / Math.PI, 9);
    const sides = p.rows.slice(first);
    near(sides.length * g.rowCm, 8);
    near((sides.at(-1)!.count * g.stitchCm) / Math.PI, 12);
    // The flare grows by 6 at a time, never by a stitch here and there.
    for (let i = 1; i < sides.length; i++) expect([0, 6]).toContain(sides[i].count - sides[i - 1].count);
    expect(sides.at(-1)!.color).toBe('navy');
    expect(p.rows.slice(0, first).every((r) => r.color === 'tan')).toBe(true);
    expect(out.recipes[0].title.key).toBe('recipe_container');
  });

  it('a rectangle’s base grows at its four corners, 8 a round, to the size asked', () => {
    const p = piece(make('container', box({ shape: 'rect', widthCm: 8, lengthCm: 12 })));
    const first = p.rows.findIndex((r) => r.loop === 'BLO');
    const base = p.rows.slice(0, first);
    for (let i = 1; i < base.length; i++) expect(base[i].count - base[i - 1].count).toBe(8);
    const corners = base.at(-1)!.ops.filter((op) => op.k === 'inc3').length;
    expect(corners).toBe(4);
    near(base.at(-1)!.count * g.stitchCm, 2 * (8 + 12), 0.12);
  });

  it('side handles: two openings near the rim, closed by the round above; too low for them, a note', () => {
    const out = make('container', box({ shape: 'oval', widthCm: 8, lengthCm: 14, heightCm: 6, handles: 'sides' }));
    const p = piece(out);
    const i = p.rows.findIndex((r) => r.ops.some((op) => op.k === 'skip'));
    expect(i).toBeGreaterThan(0);
    const row = p.rows[i];
    expect(row.ops.filter((op) => op.k === 'ch')).toHaveLength(2);
    expect(row.count).toBe(p.rows[i - 1].count);
    expect(p.rows[i + 1]).toBeDefined();
    expect(p.rows.length - i).toBeLessThanOrEqual(3);
    const gap = (row.ops.find((op) => op.k === 'ch') as { n: number }).n;
    near(gap * g.stitchCm, 4, 0.2);
    const low = make('container', box({ heightCm: 0.5, handles: 'sides' }));
    expect(low.recipes[0].notes.map((n) => n.key)).toContain('obj_handle_too_low');
  });

  it('a handle over the top and a lid that fits over the rim', () => {
    // With an extra part there are two recipes, so the cover is printed too.
    const out = make('container', box({ handles: 'top', lid: true, topCm: 11 }), { extras: [defaultExtra('patch', 20, 'p1', 'gold')] });
    const ids = out.recipes[0].pieces.map((p) => p.id);
    expect(ids).toEqual(['object', 'object_handle', 'object_lid']);
    const rim = piece(out).rows.at(-1)!.count;
    const lid = piece(out, 'object_lid');
    const lip = lid.rows.findIndex((r) => r.loop === 'BLO');
    expect(lid.rows[lip - 1].count).toBe(rim + 6);
    expect(lid.rows.slice(lip).every((r) => r.count === rim + 6)).toBe(true);
    expect(out.recipes[0].connects[0].key).toBe('connect_container_lid');
    expect(toMarkdown(renderOutput(out, 'pt'))).toContain('Recipiente com base de ~10 cm de diâmetro e ~8 cm de altura');
  });
});

describe('every object', () => {
  it('has no head, hair, limbs or clothes; extra parts are made apart and sewn on, with an assembly', () => {
    const extras = [defaultExtra('patch', 20, 'p1', 'gold'), defaultExtra('ear', 20, 'e1', 'pink')];
    const out = make('flat_piece', flat({}), { extras });
    expect(out.recipes.map((r) => r.id)).toEqual(['object', 'extra_p1', 'extra_e1', 'assembly']);
    expect(out.recipes.flatMap((r) => r.placements)).toEqual([]);
    expect(out.recipes.at(-1)!.notes.map((n) => n.key)).toEqual(['asm_object_extras']);
    expect(toMarkdown(renderOutput(out, 'pt'))).toContain('Peça inteira, ~10 cm de diâmetro');
    // Asking for a head or legs gives nothing for an object.
    expect(make('band', { ...flat({}), lengthCm: 6 }, { selection: [{ kind: 'head' }, { kind: 'legs' }] }).recipes).toEqual([]);
  });

  it('gives valid recipes for any shape, size, stripes, edge, fringe, opening, handles, lid, fit and extra part', () => {
    const stripe = fc.record({ color: fc.constantFrom(...C), share: fc.oneof(fc.constant(0), fc.double({ min: 0.05, max: 5, noNaN: true })) });
    const object = fc.record({
      shape: fc.constantFrom('round' as const, 'oval' as const, 'rect' as const),
      widthCm: fc.double({ min: 2, max: 80, noNaN: true }),
      lengthCm: fc.double({ min: 2, max: 120, noNaN: true }),
      topCm: fc.option(fc.double({ min: 2, max: 20, noNaN: true }), { nil: undefined }),
      stripes: fc.array(stripe, { maxLength: 7 }),
      edge: fc.option(fc.constantFrom(...C), { nil: undefined }),
      fringe: fc.option(fc.record({ color: fc.constantFrom(...C), lengthCm: fc.double({ min: 1, max: 12, noNaN: true }) }), { nil: undefined }),
      opening: fc.option(fc.constantFrom('closed' as const, 'handle' as const), { nil: undefined }),
      heightCm: fc.option(fc.double({ min: 0.5, max: 40, noNaN: true }), { nil: undefined }),
      handles: fc.option(fc.constantFrom('none' as const, 'sides' as const, 'top' as const), { nil: undefined }),
      lid: fc.option(fc.boolean(), { nil: undefined }),
    });
    const fit = fc.oneof(
      fc.record({ mode: fc.constant('whole_character' as const), heightCm: fc.integer({ min: 6, max: 40 }) }),
      fc.constant({ mode: 'standalone' as const }),
      fc.constant({ mode: 'my_base' as const, base: SAMPLE_BASE }),
    );
    fc.assert(
      fc.property(fc.constantFrom('flat_piece' as const, 'band' as const, 'container' as const), object, fit, fc.subarray(EXTRA_KINDS, { maxLength: 3 }), (plan, o, f, kinds) => {
        const extras = kinds.map((k, i) => defaultExtra(k, 20, `x${i}`, 'red'));
        const out = make(plan, o, { fit: f as Fit, extras });
        expect(out.recipes[0].id).toBe('object');
        expect(out.recipes[0].pieces[0].rows.length).toBeGreaterThan(0);
      }),
      { numRuns: 300, seed: 20261212 },
    );
  });
});
