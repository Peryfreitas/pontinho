/**
 * Body plans (roadmap item 5). The round body with feet: one closed ball for head and body, short feet and little
 * arms sewn on. Every selection and fit gives valid recipes, the ball is as big as the height asks, its face sits a
 * little above the middle, and whatever the doll sews onto its body lands on the ball.
 */
import { describe, expect, it } from 'vitest';
import fc from 'fast-check';
import { FOOTBALL_PLAYER, FOREST_GIRL, PALETTE, SAMPLE_BASE } from '../src/examples';
import { generate } from '../src/planner';
import { renderOutput, toMarkdown } from '../src/render/text';
import { measure } from '../src/distribute';
import { startCount } from '../src/build';
import { defaultExtra, EXTRA_KINDS, EXTRA_PLACES } from '../src/parts/extras';
import { makeGauge } from '../src/gauge';
import type { CharacterSpec, Fit, PartRequest, Project } from '../src/spec';
import type { Piece } from '../src/types';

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
  }
  return out;
}

const round = (base: CharacterSpec = FOOTBALL_PLAYER, extra: Partial<CharacterSpec> = {}): CharacterSpec => ({ ...base, id: 'r', template: 'round_feet', ...extra });
const whole = (h = 15): Fit => ({ mode: 'whole_character', heightCm: h });
const make = (ch: CharacterSpec, f: Fit = whole(), selection: PartRequest[] = [{ kind: 'entire' }]) => check({ character: ch, palette: PALETTE, selection, fit: f });

describe('round body with feet', () => {
  it('makes a ball, feet and little arms, sewn together; no doll body, head or legs', () => {
    const out = make(round());
    const ids = out.recipes.map((r) => r.id);
    expect(ids).toEqual(expect.arrayContaining(['round_body', 'feet', 'arms', 'assembly']));
    expect(ids).not.toContain('body');
    expect(ids).not.toContain('head');
    expect(ids).not.toContain('legs');
    const ball = out.recipes.find((r) => r.id === 'round_body')!.pieces[0];
    expect(ball.finish.type).toBe('close');
    const asm = out.recipes.find((r) => r.id === 'assembly')!;
    expect(asm.notes.map((n) => n.key)).toEqual(expect.arrayContaining(['asm_round_feet', 'asm_round_arms']));
    expect(asm.notes.map((n) => n.key)).not.toContain('asm_legs_body');
  });

  it('is as wide as the height asks, with the face above the middle', () => {
    const g = makeGauge();
    for (const h of [8, 15, 30]) {
      const out = make(round(), whole(h));
      const ball = out.recipes.find((r) => r.id === 'round_body')!.pieces[0];
      const widest = Math.max(...ball.rows.map((r) => r.count));
      // 88 % of the height is ball; a wide oval ball is 15 % wider than tall.
      const across = (widest * g.stitchCm) / Math.PI;
      const want = 0.88 * h * (FOOTBALL_PLAYER.headShape === 'wide_oval' ? 1.15 : 1);
      expect(Math.abs(across / want - 1)).toBeLessThan(0.12);
      const eyes = out.recipes.find((r) => r.id === 'round_body')!.placements.find((p) => p.what.key === 'what_safety_eyes')!;
      expect(eyes.rows[0] / ball.rows.length).toBeLessThan(0.5);
      expect(eyes.rows[0] / ball.rows.length).toBeGreaterThan(0.3);
    }
  });

  it('turns the top colour below the face, and makes no garment pieces', () => {
    const ch = round(FOOTBALL_PLAYER);
    const top = ch.garments.find((g) => g.type === 'top')!;
    expect(top.color).not.toBe(ch.outfit.skin);
    const out = make(ch);
    const ball = out.recipes.find((r) => r.id === 'round_body')!.pieces[0];
    expect(ball.rows[0].color).toBe(ch.outfit.skin);
    expect(ball.rows[ball.rows.length - 1].color).toBe(top.color);
    expect(out.recipes.some((r) => r.kind === 'garment')).toBe(false);
    // Read from a picture there is no top garment: the outfit's top colour is used.
    const plain = round(FOOTBALL_PLAYER, { garments: [], outfit: { ...FOOTBALL_PLAYER.outfit, top: 'red' } });
    const b2 = make(plain).recipes.find((r) => r.id === 'round_body')!.pieces[0];
    expect(b2.rows[b2.rows.length - 1].color).toBe('red');
  });

  it('puts every extra part, item and detail on pieces that exist, at rows that exist', () => {
    const extras = EXTRA_PLACES.map((at, i) => ({ ...defaultExtra(EXTRA_KINDS[i % EXTRA_KINDS.length], 15, `x${i}`, 'red'), at }));
    for (const base of [FOOTBALL_PLAYER, FOREST_GIRL]) {
      const out = make(round(base, { extras }));
      const pieces = new Set(out.recipes.flatMap((r) => r.pieces.map((p) => p.id)));
      for (const pl of out.recipes.flatMap((r) => r.placements)) expect(['round_body', 'arm', ...pieces]).toContain(pl.onto);
      expect(out.recipes.flatMap((r) => r.placements).some((p) => p.onto === 'body' || p.onto === 'head')).toBe(false);
    }
  });

  it('gives valid recipes for any part she picks, any fit and any head shape', () => {
    const kinds: PartRequest['kind'][] = ['entire', 'head', 'hair', 'arms', 'legs', 'headwear', 'accessory', 'detail', 'extra'];
    fc.assert(
      fc.property(
        fc.constantFrom(FOOTBALL_PLAYER, FOREST_GIRL),
        fc.subarray(kinds, { minLength: 1 }),
        fc.oneof(
          fc.record({ mode: fc.constant('whole_character' as const), heightCm: fc.integer({ min: 6, max: 40 }) }),
          fc.record({ mode: fc.constant('standalone' as const), heightCm: fc.integer({ min: 6, max: 40 }) }),
          fc.constant({ mode: 'my_base' as const, base: SAMPLE_BASE }),
        ),
        fc.constantFrom('round' as const, 'wide_oval' as const),
        (base, sel, f, headShape) => {
          make(round(base, { headShape }), f as Fit, sel.map((kind) => ({ kind }) as PartRequest));
        },
      ),
      { numRuns: 150, seed: 20261210 },
    );
  });

  it('leaves the standing doll exactly as it was', () => {
    const a = generate({ character: FOOTBALL_PLAYER, palette: PALETTE, selection: [{ kind: 'entire' }], fit: whole(25) });
    const b = generate({ character: { ...FOOTBALL_PLAYER, template: 'chibi_standing' }, palette: PALETTE, selection: [{ kind: 'entire' }], fit: whole(25) });
    expect(b).toEqual(a);
    expect(a.recipes.map((r) => r.id)).toContain('body');
  });
});
