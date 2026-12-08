import { describe, expect, it } from 'vitest';
import fc from 'fast-check';
import { circleProfile, classicCounts, eyeSizeFor, footballProfile, latheCounts } from '../src/geometry';
import { makeGauge } from '../src/gauge';

const g = makeGauge({ yarn: 'amigurumi', hookMm: 2 });
const steps = (c: number[]) => c.slice(1).map((x, i) => x - c[i]);

describe('classic sphere', () => {
  it('grows and shrinks by 6 per round', () => {
    const c = classicCounts(54, 7, 6);
    expect(c[0]).toBe(6);
    expect(c.at(-1)).toBe(6);
    expect(Math.max(...c)).toBe(54);
    expect(c).toHaveLength(9 + 7 + 8);
    for (const d of steps(c)) expect([-6, 0, 6]).toContain(d);
  });
  it('can end open for a neck', () => {
    expect(classicCounts(48, 6, 18).at(-1)).toBe(18);
  });
});

describe('outline lathe', () => {
  it('turns a circle into a ball of the right size', () => {
    fc.assert(
      fc.property(fc.double({ min: 2, max: 15, noNaN: true }), (d) => {
        const c = latheCounts(circleProfile(d), g);
        const expected = (Math.PI * d) / g.stitchCm;
        expect(c[0]).toBe(6);
        expect(c.at(-1)).toBe(6);
        expect(Math.abs(Math.max(...c) - expected)).toBeLessThanOrEqual(9);
        for (const s of steps(c)) expect(Math.abs(s)).toBeLessThanOrEqual(6);
        // Pole to pole along the surface is half the circumference.
        expect(Math.abs(c.length - (Math.PI * d) / 2 / g.rowCm)).toBeLessThanOrEqual(3);
      }),
      { numRuns: 200 },
    );
  });
  it('makes a football longer than it is wide', () => {
    const c = latheCounts(footballProfile(4.5, 3), g);
    expect(Math.max(...c)).toBeLessThanOrEqual(36);
    expect(c.length).toBeGreaterThan(14);
  });
});

describe('eye size', () => {
  it('follows the library table and grows with the head', () => {
    expect(eyeSizeFor(44)).toBe(9);
    expect(eyeSizeFor(48)).toBe(12);
    expect(eyeSizeFor(72)).toBe(18);
    let last = 0;
    for (let n = 24; n <= 150; n += 6) {
      const mm = eyeSizeFor(n);
      expect(mm).toBeGreaterThanOrEqual(last);
      last = mm;
    }
  });
});
