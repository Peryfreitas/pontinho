import { describe, expect, it } from 'vitest';
import fc from 'fast-check';
import { DEMO_PROJECTS, FOOTBALL_PLAYER, FOREST_GIRL, PALETTE, SAMPLE_BASE } from '../src/examples';
import { generate } from '../src/planner';
import { renderOutput, toMarkdown } from '../src/render/text';
import { measure } from '../src/distribute';
import { startCount } from '../src/build';
import type { CharacterSpec, Fit, PartRequest, Project } from '../src/spec';
import type { Piece, Recipe } from '../src/types';


/** Every generator at once: a removable top and all kinds of headwear. */
const EVERYTHING: CharacterSpec = {
  ...FOREST_GIRL,
  id: 'everything',
  garments: [...FOREST_GIRL.garments, { id: 'top', type: 'top', color: 'white', integrated: false }, { id: 'caps', type: 'sleeve_caps', color: 'navy', trim: 'white' }, { id: 'roll', type: 'neck_roll', color: 'white' }],
  headwear: [
    ...FOREST_GIRL.headwear,
    { id: 'beanie', type: 'beanie', color: 'red', brim: 'upturned' },
    { id: 'sunhat', type: 'brim_hat', color: 'caramel', brim: 'wide' },
    { id: 'helmet', type: 'helmet', color: 'purple', accent: 'white' },
  ],
  accessories: [...FOREST_GIRL.accessories, { id: 'ball', type: 'football', color: 'ball_brown', accent: 'white', heldIn: 'left_hand' }],
  details: [{ id: 'n', type: 'number', value: '12', color: 'white', on: 'front_and_back' }],
};
const CHARACTERS = [FOOTBALL_PLAYER, FOREST_GIRL, EVERYTHING];

const pieces = (rs: Recipe[]): Piece[] => rs.flatMap((r) => r.pieces);
const find = (rs: Recipe[], id: string) => pieces(rs).find((p) => p.id === id);
const maxCount = (p: Piece) => Math.max(...p.rows.map((r) => r.count));

function check(project: Project) {
  const out = generate(project);
  const errors = out.issues.filter((i) => i.level === 'error');
  expect(errors, JSON.stringify(errors.slice(0, 5))).toEqual([]);
  // Recount every row independently of the validator.
  for (const p of pieces(out.recipes)) {
    let prev = startCount(p.start);
    for (const r of p.rows) {
      const m = measure(r.ops);
      expect(m.use, `${p.id} row ${r.n}`).toBe(prev);
      expect(m.make, `${p.id} row ${r.n}`).toBe(r.count);
      prev = r.count;
    }
  }
  for (const lang of ['pt', 'en'] as const) {
    const md = toMarkdown(renderOutput(out, lang));
    expect(md).not.toMatch(/⟦|undefined|NaN|\[object Object\]|Infinity/);
    if (lang === 'pt') expect(md).not.toMatch(/\d\.\d+ cm/);
  }
  return out;
}

describe('demo projects', () => {
  for (const d of DEMO_PROJECTS) it(`${d.id} generates valid recipes in both languages`, () => check(d.project));
});

describe('parts fit each other', () => {
  const entire = (ch: CharacterSpec, heightCm = 25) =>
    generate({ character: ch, palette: PALETTE, selection: [{ kind: 'entire' }], fit: { mode: 'whole_character', heightCm } });

  it('joins the legs into the body: body round 1 = 2 legs + 2 bridges', () => {
    const out = entire(FOOTBALL_PLAYER);
    const body = find(out.recipes, 'body')!;
    expect(body.start.type).toBe('legs_join');
    if (body.start.type === 'legs_join') expect(body.rows[0].count).toBe(2 * out.dims.leg.sts + 2 * body.start.bridge);
    expect(body.rows[0].count).toBe(2 * out.dims.leg.sts + 2 * out.dims.leg.bridge);
  });

  it('starts the skirt on the body rail with the same count', () => {
    const out = entire(FOREST_GIRL);
    const skirt = find(out.recipes, 'skirt')!;
    const body = find(out.recipes, 'body')!;
    expect(skirt.start.type).toBe('from_rail');
    if (skirt.start.type === 'from_rail') {
      const rail = body.rows[skirt.start.row - 1];
      expect(rail.loop).toBe('BLO');
      expect(skirt.start.n).toBe(body.rows[skirt.start.row - 2].count);
    }
  });

  it('sizes hats over the head (+6) or over a hair cap (+12)', () => {
    const out = entire(EVERYTHING);
    const head = out.dims.head.max;
    for (const id of ['beanie', 'sunhat']) {
      const recipe = out.recipes.find((r) => r.id.endsWith(`_${id}`));
      expect(recipe, id).toBeDefined();
      const crown = recipe!.pieces[0].rows.map((r) => r.count);
      // The crown is where the increases stop (the first repeated count).
      const crownMax = crown.find((c, i) => crown[i + 1] === c)!;
      expect([6, 12]).toContain(crownMax - head);
    }
  });

  it('fits the hair cap to the head', () => {
    const out = entire(FOREST_GIRL);
    expect(maxCount(find(out.recipes, 'hair_cap')!)).toBe(out.dims.head.max);
  });

  it('uses her own base numbers in “my base” mode', () => {
    const out = generate({ character: FOOTBALL_PLAYER, palette: PALETTE, selection: [{ kind: 'hair' }, { kind: 'accessory' }], fit: { mode: 'my_base', base: SAMPLE_BASE } });
    expect(out.dims.head.max).toBe(SAMPLE_BASE.head.max);
    expect(out.issues.filter((i) => i.level === 'error')).toEqual([]);
  });
});

describe('her base', () => {
  it('keeps her own round numbers: every piece ends on the round her pattern ends on', () => {
    const out = generate({
      character: FOOTBALL_PLAYER,
      palette: PALETTE,
      selection: [{ kind: 'head' }, { kind: 'body' }, { kind: 'arms' }, { kind: 'legs' }],
      fit: { mode: 'my_base', base: SAMPLE_BASE },
    });
    expect(find(out.recipes, 'head')!.rows).toHaveLength(SAMPLE_BASE.head.rows);
    expect(find(out.recipes, 'body')!.rows).toHaveLength(SAMPLE_BASE.body.rows);
    expect(find(out.recipes, 'arm')!.rows).toHaveLength(SAMPLE_BASE.arm.rows);
    expect(find(out.recipes, 'leg')!.rows).toHaveLength(SAMPLE_BASE.leg.rows);
  });

  it('writes a colour plan that stays inside her pieces', () => {
    const out = generate({ character: FOOTBALL_PLAYER, palette: PALETTE, selection: [{ kind: 'detail' }], fit: { mode: 'my_base', base: SAMPLE_BASE } });
    const plan = toMarkdown(renderOutput(out, 'en'));
    const line = (label: string) => plan.split(/\r?\n/).map((l) => l.replace(/^- /, '')).find((l) => l.startsWith(label)) ?? '';
    // "Legs (from the foot’s magic ring): 1–6: black · 7: purple · …": the number before each ": " ends a range.
    const last = (label: string) => Math.max(...[...line(label).matchAll(/(\d+)(?=: )/g)].map((m) => Number(m[1])));
    expect(line('Legs')).not.toBe('');
    expect(last('Legs')).toBeLessThanOrEqual(SAMPLE_BASE.leg.rows);
    expect(last('Body')).toBeLessThanOrEqual(SAMPLE_BASE.body.rows);
    expect(last('Arms')).toBeLessThanOrEqual(SAMPLE_BASE.arm.rows);
  });
});

describe('any size, yarn and selection', () => {
  const ALL: PartRequest[] = [
    { kind: 'entire' }, { kind: 'head' }, { kind: 'hair' }, { kind: 'body' }, { kind: 'arms' }, { kind: 'legs' },
    { kind: 'garment' }, { kind: 'headwear' }, { kind: 'accessory' }, { kind: 'detail' },
  ];
  const fit: fc.Arbitrary<Fit> = fc.oneof(
    fc.record({
      mode: fc.constant('whole_character' as const),
      heightCm: fc.integer({ min: 12, max: 45 }),
      gauge: fc.record({ yarn: fc.constantFrom('fine_cotton', 'amigurumi', 'worsted', 'chenille' as const), hookMm: fc.constantFrom(1.5, 1.75, 2, 2.25, 2.5, 3, 3.5, 4, 4.5, 5) }),
    }),
    fc.record({ mode: fc.constant('standalone' as const), heightCm: fc.integer({ min: 12, max: 45 }) }),
    fc.constant({ mode: 'my_base' as const, base: SAMPLE_BASE }),
  );

  it('always produces valid, renderable recipes', () => {
    fc.assert(
      fc.property(fc.constantFrom(...CHARACTERS), fc.constantFrom('chibi' as const, 'classic' as const), fc.subarray(ALL, { minLength: 1 }), fit, (character, proportions, selection, f) => {
        check({ character: { ...character, proportions }, palette: PALETTE, selection, fit: f });
      }),
      { numRuns: 300 },
    );
  });
});

describe('proportions', () => {
  const dims = (ch: CharacterSpec, heightCm: number, gauge?: Fit extends infer F ? F extends { gauge?: infer G } ? G : never : never) =>
    generate({ character: ch, palette: PALETTE, selection: [{ kind: 'entire' }], fit: { mode: 'whole_character', heightCm, gauge } }).dims;

  it('keeps her chibi template unless classic is asked for', () => {
    for (const ch of CHARACTERS)
      for (const h of [12, 20, 25, 35, 45]) expect(dims({ ...ch, proportions: 'chibi' }, h)).toEqual(dims(ch, h));
  });

  it('gives classic dolls a body almost as wide as the head, and the chibi a much narrower one', () => {
    for (const h of [18, 25, 32, 40]) {
      const chibi = dims(FOOTBALL_PLAYER, h);
      const classic = dims({ ...FOOTBALL_PLAYER, proportions: 'classic', headShape: 'round' }, h);
      expect(chibi.body.max / chibi.head.max).toBeLessThan(0.65);
      expect(classic.body.max / classic.head.max).toBeGreaterThan(0.7); // the study's classic boundary (body ÷ head > 0.70)
      expect(classic.arm.sts).toBeLessThanOrEqual(classic.leg.sts);
    }
  });

  it('grows a classic doll with its height', () => {
    const at = (h: number) => dims({ ...FOREST_GIRL, proportions: 'classic' }, h, { yarn: 'amigurumi', hookMm: 2.5 });
    const a = at(20);
    const b = at(35);
    expect(b.head.max).toBeGreaterThan(a.head.max);
    expect(b.leg.rows).toBeGreaterThan(a.leg.rows);
    expect(b.body.rows).toBeGreaterThan(a.body.rows);
  });

  it('generates valid classic demo projects in both languages', () => {
    for (const d of DEMO_PROJECTS) check({ ...d.project, character: { ...d.project.character, proportions: 'classic' } });
  });
});
