/**
 * Body plans (roadmap item 5). The round body with feet: one closed ball for head and body, short feet and little
 * arms sewn on. Every selection and fit gives valid recipes, the ball is as big as the height asks, its face sits a
 * little above the middle, and whatever the doll sews onto its body lands on the ball. Four legs: a head, a lying
 * body and four legs. Centaur and mermaid: the doll's head, torso and arms on a horse body or a fish tail.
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

  it('a coat trim: bands in its colour where the coat starts and at its hem', () => {
    const ball = (neck?: string) => make(round(FOOTBALL_PLAYER, { outfit: { ...FOOTBALL_PLAYER.outfit, neck } }), whole(15)).recipes.find((r) => r.id === 'round_body')!.pieces[0];
    const plain = ball(undefined);
    const lower = plain.rows.at(-1)!.color;
    const trim = lower === 'white' ? 'gold' : 'white';
    const b = ball(trim);
    const bands = b.rows.filter((r) => r.color === trim).map((r) => r.n);
    expect(bands.length).toBeGreaterThanOrEqual(2);
    // Two bands: one right under the face, one near the bottom; the coat colour between and below.
    const gaps = bands.slice(1).filter((n, i) => n - bands[i] > 1);
    expect(gaps.length).toBe(1);
    expect(bands[0]).toBe(plain.rows.findIndex((r) => r.color === lower) + 1);
    expect(bands.at(-1)! / b.rows.length).toBeGreaterThan(0.7);
    expect(b.rows.at(-1)!.color).toBe(lower);
    expect(b.after!.map((x) => x.key)).toContain('round_trim_tip');
    // The same colour as the coat: no trim.
    expect(ball(lower).rows.map((r) => r.color)).toEqual(plain.rows.map((r) => r.color));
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

const plan = (template: CharacterSpec['template'], base: CharacterSpec = FOREST_GIRL, extra: Partial<CharacterSpec> = {}): CharacterSpec => ({ ...base, id: template, template, ...extra });
const recipe = (out: ReturnType<typeof make>, id: string) => out.recipes.find((r) => r.id === id)!;
const widest = (p: Piece) => Math.max(...p.rows.map((r) => r.count));
const allExtras = (h: number) => EXTRA_PLACES.map((at, i) => ({ ...defaultExtra(EXTRA_KINDS[i % EXTRA_KINDS.length], h, `x${i}`, 'red'), at }));

describe('four legs', () => {
  it('makes a head, a lying body and four legs, sewn together; no arms or doll body', () => {
    const out = make(plan('four_legs'), whole(20));
    const ids = out.recipes.map((r) => r.id);
    expect(ids).toEqual(expect.arrayContaining(['legs', 'body', 'head', 'assembly']));
    expect(ids).not.toContain('arms');
    const legs = recipe(out, 'legs');
    expect(legs.pieces.every((p) => p.quantity === 4)).toBe(true);
    expect(legs.pieces[0].finish.type).toBe('open');
    const trunk = recipe(out, 'body').pieces[0];
    expect(trunk.id).toBe('trunk');
    expect(trunk.finish.type).toBe('close');
    expect(recipe(out, 'head').pieces[0].finish.type).toBe('close');
    // Front legs near the chest (the last rounds), back legs near the tail end; the head on the front end.
    const front = legs.placements.find((p) => p.what.key === 'what_front_legs')!;
    const back = legs.placements.find((p) => p.what.key === 'what_back_legs')!;
    expect(front.onto).toBe('trunk');
    expect(back.rows[1]).toBeLessThan(front.rows[0]);
    expect(front.rows[1] / trunk.rows.length).toBeGreaterThan(0.6);
    expect(back.rows[0] / trunk.rows.length).toBeLessThan(0.4);
    const head = recipe(out, 'head').placements.find((p) => p.what.key === 'what_head')!;
    expect(head.onto).toBe('trunk');
    expect(head.rows[0]).toBeGreaterThanOrEqual(front.rows[0]);
    expect(recipe(out, 'assembly').notes.map((n) => n.key)).toEqual(expect.arrayContaining(['asm_beast_legs', 'asm_beast_head']));
    expect(toMarkdown(renderOutput(out, 'pt'))).toContain('Pata (faça 4)');
  });

  it('is sized by the height: a big head, a body longer than wide', () => {
    const g = makeGauge();
    for (const h of [10, 20, 35]) {
      for (const headShape of ['round', 'wide_oval'] as const) {
        const out = make(plan('four_legs', FOREST_GIRL, { headShape }), whole(h));
        const trunk = recipe(out, 'body').pieces[0];
        const across = (widest(trunk) * g.stitchCm) / Math.PI;
        expect(Math.abs(across / (0.36 * h) - 1)).toBeLessThan(0.15);
        // Pole to pole along the surface: the length minus the width, plus half the circumference.
        const along = trunk.rows.length * g.rowCm;
        const want = 1.45 * across - across + (Math.PI * across) / 2;
        expect(Math.abs(along / want - 1)).toBeLessThan(0.2);
        const head = recipe(out, 'head').pieces[0];
        const headAcross = (widest(head) * g.stitchCm) / Math.PI;
        expect(Math.abs(headAcross / (0.42 * h * (headShape === 'wide_oval' ? 1.15 : 1)) - 1)).toBeLessThan(0.15);
      }
    }
  });

  it('can have a neck: the head goes on it, and the rest shrinks so the height stays', () => {
    const g = makeGauge();
    const out = make(plan('four_legs', FOREST_GIRL, { beast: { neckCm: 8 } }), whole(25));
    const body = recipe(out, 'body');
    expect(body.pieces.map((p) => p.id)).toEqual(['trunk', 'neck']);
    const neck = body.pieces[1];
    expect(neck.start).toEqual({ type: 'chain_ring', n: neck.rows[0].count });
    expect(neck.finish.type).toBe('open');
    expect(Math.abs((neck.rows.length * g.rowCm) / 8 - 1)).toBeLessThan(0.1);
    // Wider at the body end; a long neck gets a wire, not for babies.
    expect(neck.rows.at(-1)!.count).toBeGreaterThan(neck.rows[0].count);
    expect(neck.after!.map((x) => x.key)).toContain('neck_wire');
    const onTrunk = body.placements.find((p) => p.what.key === 'what_neck')!;
    expect(onTrunk.onto).toBe('trunk');
    expect(onTrunk.rows[0] / body.pieces[0].rows.length).toBeGreaterThan(0.6);
    const head = recipe(out, 'head').placements.find((p) => p.what.key === 'what_head')!;
    expect(head).toMatchObject({ onto: 'neck', rows: [1, 2] });
    expect(recipe(out, 'assembly').notes.map((n) => n.key)).toContain('asm_beast_neck');
    // The head is sized for the height left under it: 25 − 0.7 × 8.
    const headAcross = (widest(recipe(out, 'head').pieces[0]) * g.stitchCm) / Math.PI;
    const oval = FOREST_GIRL.headShape === 'wide_oval' ? 1.15 : 1;
    expect(Math.abs(headAcross / (0.42 * (25 - 0.7 * 8) * oval) - 1)).toBeLessThan(0.15);
    const md = toMarkdown(renderOutput(out, 'pt'));
    expect(md).toContain('Cabeça — Pescoço, carreiras 1–2');
    // For a baby: no wire. Only the head: still placed on the neck.
    const baby = generate({ character: plan('four_legs', FOREST_GIRL, { beast: { neckCm: 8 } }), palette: PALETTE, selection: [{ kind: 'entire' }], fit: whole(25), options: { forBaby: true } });
    expect(baby.recipes.find((r) => r.id === 'body')!.pieces[1].after).toEqual([]);
    const alone = check({ character: plan('four_legs', FOREST_GIRL, { beast: { neckCm: 8 } }), palette: PALETTE, selection: [{ kind: 'head' }], fit: whole(25) });
    expect(alone.recipes[0].placements.at(-1)!.onto).toBe('neck');
  });

  it('a round, long or longer body', () => {
    const rows = (body: 'round' | 'long' | 'longer') => recipe(make(plan('four_legs', FOREST_GIRL, { beast: { body } }), whole(20)), 'body').pieces[0].rows.length;
    expect(rows('round')).toBeLessThan(rows('long'));
    expect(rows('long')).toBeLessThan(rows('longer'));
    expect(rows('long')).toBe(recipe(make(plan('four_legs'), whole(20)), 'body').pieces[0].rows.length);
  });

  it('moves everything the doll sews on its body or holds onto the lying body or a front paw', () => {
    const out = make(plan('four_legs', FOREST_GIRL, { extras: allExtras(20) }), whole(20));
    const placements = out.recipes.filter((r) => r.kind !== 'assembly').flatMap((r) => r.placements);
    expect(placements.some((p) => p.onto === 'body' || p.onto === 'top' || p.onto === 'arm')).toBe(false);
    const tail = placements.find((p) => p.how?.key === 'how_x_tail_spot')!;
    const chest = placements.find((p) => p.how?.key === 'how_x_chest')!;
    expect(tail.onto).toBe('trunk');
    expect(tail.rows[1]).toBeLessThan(chest.rows[0]);
  });
});

describe('half horse (centaur)', () => {
  it('puts the doll’s head, torso and arms on a horse body with four legs', () => {
    const out = make(plan('half_horse', FOREST_GIRL, { extras: allExtras(20) }), whole(20));
    const ids = out.recipes.map((r) => r.id);
    expect(ids).toEqual(expect.arrayContaining(['legs', 'horse_body', 'arms', 'body', 'head', 'assembly']));
    const torso = recipe(out, 'body').pieces[0];
    expect(torso.start.type).toBe('magic_ring');
    const horse = recipe(out, 'horse_body');
    expect(widest(horse.pieces[0])).toBeGreaterThan(widest(torso));
    expect(horse.pieces[0].rows.every((r) => r.color === FOREST_GIRL.outfit.bottom)).toBe(true);
    expect(horse.placements.find((p) => p.what.key === 'what_torso')!.onto).toBe('trunk');
    expect(recipe(out, 'legs').pieces.every((p) => p.quantity === 4)).toBe(true);
    // A tail goes on the horse; wings and the rest stay on the doll's torso.
    const placements = out.recipes.filter((r) => r.kind !== 'assembly').flatMap((r) => r.placements);
    expect(placements.find((p) => p.how?.key === 'how_x_tail_spot')!.onto).toBe('trunk');
    expect(placements.find((p) => p.how?.key === 'how_x_back')!.onto).toBe('body');
    const notes = recipe(out, 'assembly').notes.map((n) => n.key);
    expect(notes).toEqual(expect.arrayContaining(['asm_beast_legs', 'asm_centaur']));
    // The doll's body is her torso here, in the recipe's title, its piece and the positions.
    const pt = toMarkdown(renderOutput(out, 'pt'));
    expect(pt).toContain('# Tronco');
    expect(pt).toContain('Tronco da boneca — Corpo deitado');
    expect(pt).not.toMatch(/— Corpo, carreiras/);
    expect(notes).not.toContain('asm_legs_body');
    expect(notes).not.toContain('asm_standing');
  });
});

describe('half fish (mermaid)', () => {
  it('puts the doll’s head, torso and arms on a tail that fits round the torso’s base, with a fin', () => {
    for (const h of [10, 20, 35]) {
      const out = make(plan('half_fish'), whole(h));
      const ids = out.recipes.map((r) => r.id);
      expect(ids).toEqual(expect.arrayContaining(['tail', 'arms', 'body', 'head', 'assembly']));
      expect(ids).not.toContain('legs');
      const tail = recipe(out, 'tail');
      const tube = tail.pieces.find((p) => p.id === 'fish_tail')!;
      const torso = recipe(out, 'body').pieces[0];
      const base = out.dims.body.start;
      expect(torso.rows.some((r) => r.count === base)).toBe(true);
      expect(tube.rows[tube.rows.length - 1].count).toBe(base);
      expect(tail.pieces.find((p) => p.id === 'fin')!.quantity).toBe(2);
      expect(tail.placements.find((p) => p.what.key === 'what_fish_tail')!.onto).toBe('body');
      expect(recipe(out, 'assembly').notes.map((n) => n.key)).toContain('asm_fish_tail');
      expect(toMarkdown(renderOutput(out, 'en'))).toContain('Tail — Torso, rounds 1–');
    }
  });
});

describe('every body plan', () => {
  it('gives valid recipes for any part she picks, any fit, head shape, proportions and extra part', () => {
    const kinds: PartRequest['kind'][] = ['entire', 'head', 'hair', 'body', 'arms', 'legs', 'headwear', 'accessory', 'detail', 'extra'];
    fc.assert(
      fc.property(
        fc.constantFrom('round_feet' as const, 'four_legs' as const, 'half_horse' as const, 'half_fish' as const),
        fc.constantFrom(FOOTBALL_PLAYER, FOREST_GIRL),
        fc.subarray(kinds, { minLength: 1 }),
        fc.oneof(
          fc.record({ mode: fc.constant('whole_character' as const), heightCm: fc.integer({ min: 6, max: 40 }) }),
          fc.record({ mode: fc.constant('standalone' as const), heightCm: fc.integer({ min: 6, max: 40 }) }),
          fc.constant({ mode: 'my_base' as const, base: SAMPLE_BASE }),
        ),
        fc.constantFrom('round' as const, 'wide_oval' as const),
        fc.constantFrom('chibi' as const, 'classic' as const),
        fc.boolean(),
        fc.record({ body: fc.constantFrom('round' as const, 'long' as const, 'longer' as const), neckCm: fc.integer({ min: 0, max: 30 }) }),
        fc.constantFrom(undefined, 'white', 'gold'),
        (template, base, sel, f, headShape, proportions, baby, beast, trim) => {
          const ch = plan(template, base, { headShape, proportions, extras: allExtras(20), beast, outfit: { ...base.outfit, neck: trim } });
          check({ character: ch, palette: PALETTE, selection: sel.map((kind) => ({ kind }) as PartRequest), fit: f as Fit, options: { forBaby: baby } });
        },
      ),
      { numRuns: 200, seed: 20261211 },
    );
  });
});
