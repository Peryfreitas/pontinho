/**
 * Extra parts she adds by hand (horns, tails, wings, whips, berets…): every kind, size, place and fit must give
 * valid recipes, the sizes must come out as asked, and the shapes must be worked the way crocheters work them.
 */
import { describe, expect, it } from 'vitest';
import fc from 'fast-check';
import { FOOTBALL_PLAYER, FOREST_GIRL, PALETTE, SAMPLE_BASE } from '../src/examples';
import { generate } from '../src/planner';
import { renderOutput, toMarkdown } from '../src/render/text';
import { measure } from '../src/distribute';
import { startCount } from '../src/build';
import { curveOps, defaultExtra, EXTRA_KINDS, EXTRA_PLACES, EXTRA_SHAPE } from '../src/parts/extras';
import { makeGauge } from '../src/gauge';
import type { CharacterSpec, ExtraSpec, Fit, Project } from '../src/spec';
import type { Op, Piece } from '../src/types';

const COLOR = fc.constantFrom(...PALETTE.map((c) => c.id));
const opt = <T>(a: fc.Arbitrary<T>) => fc.option(a, { nil: undefined });

const extra: fc.Arbitrary<ExtraSpec> = fc.record({
  id: fc.constant('x'),
  kind: fc.constantFrom(...EXTRA_KINDS),
  name: opt(fc.constantFrom('Tentáculo', 'Crista', '')),
  color: COLOR,
  accent: opt(COLOR),
  count: fc.integer({ min: 1, max: 6 }),
  lengthCm: fc.double({ min: 0.3, max: 40, noNaN: true }),
  widthCm: fc.double({ min: 0.2, max: 12, noNaN: true }),
  tipCm: opt(fc.double({ min: 0, max: 6, noNaN: true })),
  curve: opt(fc.constantFrom('none' as const, 'slight' as const, 'strong' as const)),
  outline: opt(fc.constantFrom('leaf' as const, 'triangle' as const, 'oval' as const, 'fan' as const, 'strip' as const)),
  edge: opt(fc.constantFrom('plain' as const, 'points' as const)),
  layers: opt(fc.constantFrom(1 as const, 2 as const)),
  at: fc.constantFrom(...EXTRA_PLACES),
});

const fit: fc.Arbitrary<Fit> = fc.oneof(
  fc.record({
    mode: fc.constant('whole_character' as const),
    heightCm: fc.integer({ min: 12, max: 45 }),
    gauge: fc.record({ yarn: fc.constantFrom('fine_cotton' as const, 'amigurumi' as const, 'worsted' as const, 'chenille' as const), hookMm: fc.constantFrom(1.5, 2, 2.5, 3, 4), stitch: fc.constantFrom('v' as const, 'x_false' as const, 'x_true' as const) }),
  }),
  fc.record({ mode: fc.constant('standalone' as const), heightCm: fc.integer({ min: 12, max: 45 }) }),
  fc.constant({ mode: 'my_base' as const, base: SAMPLE_BASE }),
);

function recount(p: Piece) {
  let prev = startCount(p.start);
  for (const r of p.rows) {
    const m = measure(r.ops);
    expect(m.use, `${p.id} row ${r.n}`).toBe(prev);
    expect(m.make, `${p.id} row ${r.n}`).toBe(r.count);
    prev = r.count;
  }
}

function check(project: Project) {
  const out = generate(project);
  const errors = out.issues.filter((i) => i.level === 'error');
  expect(errors, JSON.stringify(errors.slice(0, 3))).toEqual([]);
  for (const p of out.recipes.flatMap((r) => r.pieces)) recount(p);
  for (const lang of ['pt', 'en'] as const) {
    const md = toMarkdown(renderOutput(out, lang));
    expect(md).not.toMatch(/⟦|undefined|NaN|\[object Object\]|Infinity/);
    if (lang === 'pt') expect(md).not.toMatch(/\d\.\d+ cm/);
  }
  return out;
}

const withExtras = (extras: ExtraSpec[], base: CharacterSpec = FOOTBALL_PLAYER): CharacterSpec => ({ ...base, id: 'x', extras });
const whole = (h = 25): Fit => ({ mode: 'whole_character', heightCm: h });
const piecesOf = (extras: ExtraSpec[], f: Fit = whole(), base?: CharacterSpec, forBaby = false) =>
  generate({ character: withExtras(extras, base), palette: PALETTE, selection: [{ kind: 'extra' }], fit: f, options: { forBaby } }).recipes.flatMap((r) => r.pieces);

describe('extra parts', () => {
  it('always give valid, renderable recipes: any kind, size, place, fit and selection', () => {
    fc.assert(
      fc.property(fc.array(extra, { minLength: 1, maxLength: 4 }), fit, fc.boolean(), fc.boolean(), (xs, f, entire, forBaby) => {
        const extras = xs.map((x, i) => ({ ...x, id: `x${i}` }));
        check({ character: withExtras(extras, FOREST_GIRL), palette: PALETTE, selection: entire ? [{ kind: 'entire' }] : [{ kind: 'extra' }], fit: f, options: { forBaby } });
      }),
      { numRuns: 500, seed: 20261210 },
    );
  });

  it('starts every kind at a size that suits the doll, at any height', () => {
    for (const h of [12, 25, 45]) {
      const extras = EXTRA_KINDS.map((k, i) => defaultExtra(k, h, `x${i}`, 'red'));
      const out = check({ character: withExtras(extras), palette: PALETTE, selection: [{ kind: 'entire' }], fit: whole(h) });
      expect(out.recipes.filter((r) => r.kind === 'extra')).toHaveLength(EXTRA_KINDS.length);
    }
  });

  it('comes out the size she asked for', () => {
    const g = makeGauge();
    for (const lengthCm of [2, 5, 12]) {
      for (const widthCm of [1, 2.5]) {
        // Tubes: the base goes round the width she gave, and the length is one round per row height.
        const [horn] = piecesOf([{ id: 'h', kind: 'horn', color: 'red', count: 1, lengthCm, widthCm, tipCm: 0, at: 'head_top' }]);
        const base = horn.rows[horn.rows.length - 1].count;
        expect(Math.abs((base * g.stitchCm) / Math.PI - widthCm)).toBeLessThan(2 * g.stitchCm);
        expect(Math.abs(horn.rows.length * g.rowCm - lengthCm)).toBeLessThan(2 * g.rowCm);
        // Flat pieces: as wide and as tall as asked.
        const [wing] = piecesOf([{ id: 'w', kind: 'wing', color: 'red', count: 1, lengthCm, widthCm: widthCm * 2, outline: 'strip', at: 'back' }]);
        expect(Math.abs(wing.rows[0].count * g.stitchCm - widthCm * 2)).toBeLessThan(2 * g.stitchCm);
        expect(Math.abs(wing.rows.length * g.rowCm - lengthCm)).toBeLessThan(2 * g.rowCm);
      }
      // Discs: the last round goes round the diameter.
      const [patch] = piecesOf([{ id: 'p', kind: 'patch', color: 'red', count: 1, lengthCm, widthCm: 0, at: 'chest' }]);
      expect(Math.abs((patch.rows[patch.rows.length - 1].count * g.stitchCm) / Math.PI - lengthCm)).toBeLessThan(6 * g.stitchCm);
    }
  });

  it('bends a tube without changing its counts: increases on one half, one decrease on the other', () => {
    for (let prev = 6; prev <= 40; prev++) {
      for (const next of [prev, prev + 1, prev + 2]) {
        const ops = curveOps(prev, next);
        if (!ops) continue;
        expect(measure(ops)).toEqual({ use: prev, make: next });
        const flat: Op[] = ops.flatMap((o) => (o.k === 'repeat' ? Array<Op[]>(o.times).fill(o.ops).flat() : [o]));
        const kinds = flat.map((o) => (o.k === 'repeat' ? 'repeat' : o.k));
        expect(kinds.filter((k) => k === 'dec')).toHaveLength(1);
        expect(kinds.lastIndexOf('inc')).toBeLessThan(kinds.indexOf('dec'));
      }
    }
    expect(curveOps(4, 4)).toBeNull();
    // A curved horn says how to keep the curve, and a pair is mirrored.
    const [horn] = piecesOf([{ ...defaultExtra('horn', 25, 'h', 'red'), curve: 'strong' }]);
    expect(horn.rows.some((r) => r.ops.some((o) => o.k === 'dec'))).toBe(true);
    expect(horn.mirror).toBe(true);
  });

  it('works pointed tips from a small ring that never shrinks before it widens', () => {
    for (const k of ['horn', 'spike', 'ear', 'blade'] as const) {
      const [p] = piecesOf([defaultExtra(k, 25, 'x', 'red')]);
      expect(p.start).toEqual({ type: 'magic_ring', n: 4 });
      const counts = p.rows.map((r) => r.count);
      const widest = counts.indexOf(Math.max(...counts));
      for (let i = 1; i <= widest; i++) expect(counts[i], `${k} round ${i + 1}`).toBeGreaterThanOrEqual(counts[i - 1]);
    }
  });

  it('closes flat ends the crocheters’ way: a back-loop round, then decreases', () => {
    for (const k of ['handle', 'mallet'] as const) {
      const [p] = piecesOf([defaultExtra(k, 25, 'x', 'red')]);
      const blo = p.rows.map((r, i) => (r.loop === 'BLO' ? i : -1)).filter((i) => i >= 0);
      expect(blo).toHaveLength(2);
      const end = blo[1];
      expect(p.rows[end].count).toBe(p.rows[end - 1].count);
      for (let i = end + 1; i < p.rows.length; i++) expect(p.rows[i].count).toBeLessThan(p.rows[i - 1].count);
      expect(p.rows[p.rows.length - 1].count).toBeLessThanOrEqual(6);
      expect(p.finish.type).toBe('close');
    }
  });

  it('keeps flat pieces symmetric: both edges change together', () => {
    for (const outline of ['leaf', 'triangle', 'oval', 'fan', 'strip'] as const) {
      const [p] = piecesOf([{ ...defaultExtra('wing', 30, 'w', 'red'), outline }]);
      for (let i = 1; i < p.rows.length; i++) expect(Math.abs(p.rows[i].count - p.rows[i - 1].count) % 2, `${outline} row ${i + 1}`).toBe(0);
    }
  });

  it('fits a beret to the head like a hat: band = head + 6, or + 12 over a crocheted wig', () => {
    for (const [base, extra] of [[FOOTBALL_PLAYER, 6], [{ ...FOOTBALL_PLAYER, hair: { color: 'dark_brown', technique: 'cap' as const, lengthCm: 0 } }, 12]] as const) {
      const out = generate({ character: withExtras([defaultExtra('beret', 25, 'b', 'pink')], base), palette: PALETTE, selection: [{ kind: 'entire' }], fit: whole() });
      const head = Math.max(...out.recipes.flatMap((r) => r.pieces).find((p) => p.id === 'head')!.rows.map((r) => r.count));
      const beret = out.recipes.flatMap((r) => r.pieces).find((p) => p.id.startsWith('beret_'))!;
      expect(beret.rows[beret.rows.length - 1].count).toBe(head + extra);
      expect(Math.max(...beret.rows.map((r) => r.count))).toBeGreaterThanOrEqual(1.25 * (head + extra));
    }
  });

  it('makes a snout and a belly as short domes, as wide and as deep as a side view measured', () => {
    const g = makeGauge();
    for (const [kind, lengthCm, widthCm] of [['snout', 1.5, 3], ['snout', 3, 2.5], ['belly', 1, 6], ['belly', 2, 8]] as const) {
      const [p] = piecesOf([{ ...defaultExtra(kind, 25, 'x', 'red'), lengthCm, widthCm, tipCm: widthCm * 0.9 }]);
      const counts = p.rows.map((r) => r.count);
      // A rounded start (6 stitches), never narrower again, open to sew on all round, lightly stuffed.
      expect(p.start).toEqual({ type: 'magic_ring', n: 6 });
      for (let i = 1; i < counts.length; i++) expect(counts[i]).toBeGreaterThanOrEqual(counts[i - 1]);
      expect(p.finish).toEqual({ type: 'open' });
      expect(p.stuffing).toBe('light');
      expect(Math.abs((counts[counts.length - 1] * g.stitchCm) / Math.PI - widthCm)).toBeLessThan(2 * g.stitchCm);
      // The rounds run over the dome's surface: at least as long as it sticks out, at most a quarter circle more.
      expect(counts.length * g.rowCm).toBeGreaterThan(lengthCm - 2 * g.rowCm);
      expect(counts.length * g.rowCm).toBeLessThan(lengthCm + 0.6 * widthCm);
    }
    // The snout goes on the face below the eyes, and says where its nose goes.
    const out = generate({ character: withExtras([defaultExtra('snout', 25, 's', 'red')]), palette: PALETTE, selection: [{ kind: 'extra' }], fit: whole() });
    const text = toMarkdown(renderOutput(out, 'en'));
    expect(text).toContain('just below the eyes');
    expect(text).toContain('tip of the snout');
  });

  it('leaves out wire, skewers and card for a baby', () => {
    const extras = (['handle', 'blade', 'whip'] as const).map((k, i) => defaultExtra(k, 25, `x${i}`, 'red'));
    const md = (forBaby: boolean) => {
      const out = generate({ character: withExtras(extras), palette: PALETTE, selection: [{ kind: 'extra' }], fit: whole(), options: { forBaby } });
      return toMarkdown(renderOutput(out, 'en'));
    };
    expect(md(false)).toMatch(/skewer/);
    expect(md(false)).toMatch(/Pipe cleaner/);
    expect(md(true)).not.toMatch(/skewer or straw, ~|Pipe cleaner, ~|Craft foam or stiff card for/);
    expect(md(true)).toMatch(/For babies: no skewer, wire or card inside/);
  });

  it('places every part on rounds that exist, in every fit', () => {
    for (const f of [whole(12), whole(45), { mode: 'my_base' as const, base: SAMPLE_BASE }, { mode: 'standalone' as const }]) {
      const extras = EXTRA_PLACES.map((at, i) => ({ ...defaultExtra('spike', 25, `x${i}`, 'red'), at }));
      const out = check({ character: withExtras(extras), palette: PALETTE, selection: [{ kind: 'entire' }], fit: f });
      expect(out.recipes.filter((r) => r.kind === 'extra').flatMap((r) => r.placements)).toHaveLength(EXTRA_PLACES.length - 1);
    }
  });

  it('keeps characters saved before extra parts existed working', () => {
    const old = { ...FOOTBALL_PLAYER } as CharacterSpec;
    delete old.extras;
    const out = check({ character: old, palette: PALETTE, selection: [{ kind: 'entire' }, { kind: 'extra' }], fit: whole() });
    expect(out.recipes.some((r) => r.kind === 'extra')).toBe(false);
  });

  it('builds the unusual features of the test characters from generic parts', () => {
    // One stand-in per feature from the picture check; every one must give a valid recipe in both languages.
    let n = 0;
    const x = (kind: ExtraSpec['kind'], over: Partial<ExtraSpec> = {}) => ({ ...defaultExtra(kind, 25, `${kind}${++n}`, 'grey'), ...over });
    const features: [string, ExtraSpec[]][] = [
      ['sword', [x('blade'), x('handle', { lengthCm: 3 })]],
      ['four limbs and a chin spike', [x('limb', { count: 4 }), x('spike', { count: 1, at: 'chin' })]],
      ['whip', [x('whip'), x('handle', { lengthCm: 3 })]],
      ['mallet', [x('mallet'), x('handle')]],
      ['beret and a big ponytail', [x('beret'), x('ponytail', { lengthCm: 12, widthCm: 2.5, tipCm: 4 })]],
      ['nose tube', [x('nose_tube')]],
      ['dragon parts', [x('dewlap'), x('wing'), x('tail', { lengthCm: 15 }), x('horn'), x('spike', { count: 5 })]],
      ['tiara with two small horns', [x('crown'), x('horn', { lengthCm: 1, widthCm: 0.6, at: 'forehead' })]],
      ['horse tail', [x('tail', { lengthCm: 10, tipCm: 2, curve: 'none' })]],
    ];
    for (const [what, extras] of features) {
      const out = check({ character: withExtras(extras, FOREST_GIRL), palette: PALETTE, selection: [{ kind: 'entire' }], fit: whole() });
      expect(out.recipes.filter((r) => r.kind === 'extra'), what).toHaveLength(extras.length);
    }
    // Every shape is used by at least one kind.
    expect(new Set(Object.values(EXTRA_SHAPE))).toEqual(new Set(['tube', 'flat', 'cord', 'disc']));
  });
});
