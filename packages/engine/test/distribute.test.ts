import { describe, expect, it } from 'vitest';
import fc from 'fast-check';
import { flatTransition, measure, transition } from '../src/distribute';
import type { Op } from '../src/types';

const depth = (ops: readonly Op[]): number => Math.max(0, ...ops.map((o) => (o.k === 'repeat' ? 1 + depth(o.ops) : 0)));
const positive = (ops: readonly Op[]): boolean => ops.every((o) => (o.k === 'repeat' ? o.times > 0 && positive(o.ops) : o.n > 0));

/** A round of `prev` stitches and a reachable next count (at most double, at least half). */
const roundPair = fc.integer({ min: 1, max: 400 }).chain((prev) =>
  fc.tuple(fc.constant(prev), fc.integer({ min: Math.ceil(prev / 2), max: 2 * prev }), fc.boolean()),
);

describe('transition', () => {
  it('uses exactly the previous round and makes exactly the next one', () => {
    fc.assert(
      fc.property(roundPair, ([prev, next, stagger]) => {
        const ops = transition(prev, next, stagger);
        expect(measure(ops)).toEqual({ use: prev, make: next });
        expect(positive(ops)).toBe(true);
      }),
      { numRuns: 3000 },
    );
  });

  it('never nests repeats (patterns stay readable)', () => {
    fc.assert(fc.property(roundPair, ([prev, next, stagger]) => depth(transition(prev, next, stagger)) <= 1));
  });

  it('writes the classic rounds the way designers do', () => {
    expect(transition(6, 12)).toEqual([{ k: 'inc', n: 6 }]);
    expect(transition(12, 18)).toEqual([{ k: 'repeat', times: 6, ops: [{ k: 'sc', n: 1 }, { k: 'inc', n: 1 }] }]);
    expect(transition(24, 30, true)).toEqual([
      { k: 'repeat', times: 6, ops: [{ k: 'sc', n: 1 }, { k: 'inc', n: 1 }, { k: 'sc', n: 2 }] },
    ]);
    expect(transition(12, 6)).toEqual([{ k: 'dec', n: 6 }]);
    // Uneven: equal groups plus the leftover split around them.
    expect(transition(20, 26)).toEqual([
      { k: 'sc', n: 1 },
      { k: 'repeat', times: 6, ops: [{ k: 'sc', n: 2 }, { k: 'inc', n: 1 }] },
      { k: 'sc', n: 1 },
    ]);
  });

  it('refuses impossible rounds', () => {
    expect(() => transition(6, 13)).toThrow(RangeError);
    expect(() => transition(12, 5)).toThrow(RangeError);
    expect(() => transition(0, 6)).toThrow(RangeError);
  });
});

describe('flatTransition', () => {
  it('changes a flat row at the edges and keeps the arithmetic exact', () => {
    fc.assert(
      fc.property(
        fc.integer({ min: 4, max: 200 }).chain((prev) => fc.tuple(fc.constant(prev), fc.integer({ min: Math.ceil(prev / 2), max: prev + 2 }))),
        ([prev, next]) => {
          expect(measure(flatTransition(prev, next))).toEqual({ use: prev, make: next });
        },
      ),
    );
  });
});
