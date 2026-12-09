import { describe, expect, it } from 'vitest';
import { FOOTBALL_PLAYER, PALETTE } from '../src/examples';
import { gaugeFromDisc, makeGauge } from '../src/gauge';
import { generate } from '../src/planner';
import { renderOutput, toMarkdown } from '../src/render/text';
import type { StitchStyle } from '../src/types';

const doll = (stitch?: StitchStyle, measured?: { rowCm: number; stitchCm: number }) =>
  generate({
    character: FOOTBALL_PLAYER,
    palette: PALETTE,
    selection: [{ kind: 'entire' }],
    fit: { mode: 'whole_character', heightCm: 25, gauge: { yarn: 'amigurumi', hookMm: 2, stitch, ...measured } },
  });

describe('stitch styles', () => {
  it('keeps X falso the size of ponto V (the one controlled comparison found no difference)', () => {
    expect(makeGauge({ yarn: 'amigurumi', hookMm: 2, stitch: 'x_false' })).toMatchObject({ rowCm: 0.3, stitchCm: 0.315, stitch: 'x_false' });
    expect(doll('x_false').dims.head.max).toBe(doll('v').dims.head.max);
    expect(doll(undefined).dims.head.max).toBe(doll('v').dims.head.max);
  });
  it('makes X verdadeiro stitches smaller, so the same doll needs more stitches and rounds', () => {
    const v = doll('v').dims, x = doll('x_true').dims;
    expect(x.gauge.stitchCm).toBeCloseTo(0.8 * v.gauge.stitchCm, 2);
    expect(x.gauge.rowCm).toBeCloseTo(0.83 * v.gauge.rowCm, 2);
    expect(x.head.max / v.head.max).toBeGreaterThan(1.15);
    expect(x.head.max / v.head.max).toBeLessThan(1.35);
    expect(x.body.rows).toBeGreaterThan(v.body.rows);
  });
  it('uses her measured sample instead of any factor', () => {
    const g = gaugeFromDisc('amigurumi', 2, 8, 48, 5.2, 'x_true');
    expect(g).toMatchObject({ rowCm: 0.325, stitchCm: 0.34, stitch: 'x_true' });
    expect(doll('x_true', { rowCm: 0.3, stitchCm: 0.315 }).dims.head.max).toBe(doll('v').dims.head.max);
  });
  it('names her stitch on the cover and in the abbreviations, in both languages', () => {
    const pt = toMarkdown(renderOutput(doll('x_false'), 'pt'));
    expect(pt).toContain('agulha 2 mm, ponto X falso');
    expect(pt).toContain('pb = ponto baixo, em X falso');
    const en = toMarkdown(renderOutput(doll('x_true'), 'en'));
    expect(en).toContain('true-X sc');
    expect(en).toContain('sc = single crochet, true-X style');
    expect(toMarkdown(renderOutput(doll(undefined), 'pt'))).toContain('pb = ponto baixo\n');
  });
});
