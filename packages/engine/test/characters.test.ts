/**
 * Any character the editor can build (from a picture or by hand) must give valid recipes: every combination of
 * outfit, hair, face, clothes, headwear, accessories and details, at any size, yarn, stitch and fit.
 */
import { describe, expect, it } from 'vitest';
import fc from 'fast-check';
import { PALETTE, SAMPLE_BASE } from '../src/examples';
import { generate } from '../src/planner';
import { renderOutput, toMarkdown } from '../src/render/text';
import { measure } from '../src/distribute';
import { startCount } from '../src/build';
import type { CharacterSpec, Fit, PartRequest } from '../src/spec';

const COLOR = fc.constantFrom(...PALETTE.map((c) => c.id));
const opt = <T>(a: fc.Arbitrary<T>) => fc.option(a, { nil: undefined });
const uniqueIds = <T extends { id: string }>(xs: T[]) => xs.map((x, i) => ({ ...x, id: `${x.id}${i}` }));

const character: fc.Arbitrary<CharacterSpec> = fc
  .record({
    proportions: fc.constantFrom('chibi' as const, 'classic' as const),
    headShape: fc.constantFrom('round' as const, 'wide_oval' as const),
    outfit: fc.record({
      skin: COLOR, shoes: COLOR, shoeStripe: opt(COLOR), boot: opt(fc.record({ rows: fc.integer({ min: 2, max: 8 }), cuff: fc.boolean() })),
      socks: opt(COLOR), legs: COLOR, bottom: COLOR, top: COLOR, neck: opt(COLOR),
      sleeves: fc.constantFrom('none' as const, 'short' as const, 'long' as const), hands: COLOR, wristband: opt(COLOR),
    }),
    face: fc.record({
      eyes: fc.constantFrom('safety' as const, 'embroidered' as const), eyeColor: COLOR, brows: opt(COLOR), lashes: opt(COLOR),
      nose: opt(COLOR), mouth: opt(COLOR), blush: opt(COLOR), ears: opt(fc.boolean()),
      marks: opt(fc.array(fc.record({ shape: fc.constantFrom('cheek_triangles' as const, 'forehead_mark' as const), color: COLOR }), { maxLength: 2 })),
    }),
    hair: opt(
      fc.record({
        color: COLOR, technique: fc.constantFrom('cap' as const, 'locs' as const, 'loop_fur' as const),
        texture: opt(fc.constantFrom('smooth' as const, 'ridged' as const)), lengthCm: fc.constantFrom(0, 1.5, 3, 6, 12),
        fringe: opt(fc.record({ strands: fc.integer({ min: 0, max: 9 }), lengthCm: fc.constantFrom(1.5, 3, 5) })),
        tie: opt(fc.record({ color: COLOR })),
        facial: opt(fc.record({ color: COLOR, beard: fc.boolean(), moustache: fc.boolean() })),
      }),
    ),
    garments: fc.array(
      fc.oneof(
        fc.record({ id: fc.constant('skirt'), type: fc.constant('skirt' as const), color: COLOR, flare: opt(fc.constantFrom('a_line' as const, 'full' as const)), lengthCm: opt(fc.constantFrom(2, 5, 9)), trim: opt(COLOR) }),
        fc.record({ id: fc.constant('caps'), type: fc.constant('sleeve_caps' as const), color: COLOR, trim: opt(COLOR) }),
        fc.record({ id: fc.constant('roll'), type: fc.constant('neck_roll' as const), color: COLOR }),
        fc.record({ id: fc.constant('cape'), type: fc.constant('fur_cape' as const), color: COLOR, lengthCm: opt(fc.constantFrom(1.5, 3)) }),
        fc.record({ id: fc.constant('top'), type: fc.constant('top' as const), color: COLOR, integrated: fc.boolean() }),
      ),
      { maxLength: 3 },
    ),
    headwear: fc.array(
      fc.record({
        id: fc.constant('hw'), type: fc.constantFrom('headband' as const, 'beanie' as const, 'brim_hat' as const, 'helmet' as const), color: COLOR,
        accent: opt(COLOR), brim: opt(fc.constantFrom('upturned' as const, 'wide' as const, 'ruffled' as const)), bead: opt(fc.boolean()),
      }),
      { maxLength: 2 },
    ),
    accessories: fc.array(
      fc.record({
        id: fc.constant('acc'), type: fc.constantFrom('football' as const, 'ring_earrings' as const, 'fang_necklace' as const, 'mask' as const, 'hair_tie' as const),
        color: COLOR, accent: opt(COLOR), accent2: opt(COLOR), sizeCm: opt(fc.constantFrom(6, 12)), count: opt(fc.integer({ min: 1, max: 9 })),
        heldIn: opt(fc.constantFrom('right_hand' as const, 'left_hand' as const)),
      }),
      { maxLength: 3 },
    ),
    details: fc.array(
      fc.record({ id: fc.constant('num'), type: fc.constant('number' as const), value: fc.constantFrom('1', '8', '23', '99'), color: COLOR, on: fc.constantFrom('front' as const, 'back' as const, 'front_and_back' as const) }),
      { maxLength: 1 },
    ),
  })
  .map((c) => ({
    ...c,
    id: 'random',
    name: { pt: 'Aleatório', en: 'Random' },
    template: 'chibi_standing' as const,
    // One skirt at most: two skirts on one rail is not something the editor offers.
    garments: uniqueIds(c.garments.filter((g, i, a) => a.findIndex((x) => x.type === g.type) === i)),
    headwear: uniqueIds(c.headwear),
    accessories: uniqueIds(c.accessories),
    details: uniqueIds(c.details),
    notCrochet: [],
  }));

const fit: fc.Arbitrary<Fit> = fc.oneof(
  fc.record({
    mode: fc.constant('whole_character' as const),
    heightCm: fc.integer({ min: 12, max: 45 }),
    gauge: fc.record({ yarn: fc.constantFrom('fine_cotton' as const, 'amigurumi' as const, 'worsted' as const, 'chenille' as const), hookMm: fc.constantFrom(1.5, 2, 2.5, 3, 4), stitch: fc.constantFrom('v' as const, 'x_false' as const, 'x_true' as const) }),
  }),
  fc.record({ mode: fc.constant('standalone' as const), heightCm: fc.integer({ min: 12, max: 45 }) }),
  fc.constant({ mode: 'my_base' as const, base: SAMPLE_BASE }),
);

describe('characters built in the editor', () => {
  it('always give valid, renderable recipes', () => {
    fc.assert(
      fc.property(character, fit, fc.boolean(), (ch, f, entire) => {
        const selection: PartRequest[] = entire
          ? [{ kind: 'entire' }]
          : [{ kind: 'head' }, { kind: 'hair' }, { kind: 'garment' }, { kind: 'headwear' }, { kind: 'accessory' }, { kind: 'detail' }];
        const out = generate({ character: ch, palette: PALETTE, selection, fit: f });
        const errors = out.issues.filter((i) => i.level === 'error');
        expect(errors, JSON.stringify(errors.slice(0, 3))).toEqual([]);
        for (const p of out.recipes.flatMap((r) => r.pieces)) {
          let prev = startCount(p.start);
          for (const r of p.rows) {
            const m = measure(r.ops);
            expect(m.use, `${p.id} row ${r.n}`).toBe(prev);
            expect(m.make, `${p.id} row ${r.n}`).toBe(r.count);
            prev = r.count;
          }
        }
        for (const lang of ['pt', 'en'] as const) expect(toMarkdown(renderOutput(out, lang))).not.toMatch(/⟦|undefined|NaN|\[object Object\]|Infinity/);
      }),
      { numRuns: 400, seed: 20261209 },
    );
  });
});
