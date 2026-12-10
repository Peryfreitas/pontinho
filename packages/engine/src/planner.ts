/**
 * Planner: Project (what she asked for) → recipes in working order, validated, with materials and a cover sheet.
 *
 * Order follows the dependency rule from the library: anything crocheted into or trapped by another part
 * comes first (legs → arms → body), the face goes in before closing, hair after the face, then clothes,
 * headwear, accessories and details, and finally assembly.
 */
import type { Dims, Localized, Materials, Msg, PaletteColor, Recipe } from './types';
import { type Fit, type Project, OBJECT_PLANS, SELF_SIZED_PLANS } from './spec';
import { DEFAULT_GAUGE, gaugeForHook, makeGauge } from './gauge';
import { dimsForFourLegs, dimsForHalf, dimsForRound, dimsFromBase, dimsFromRatios, dimsFromTemplate } from './dims';
import { CLASSIC } from './calibration';
import { m } from './build';
import { type Ctx, type RecipeDraft, bodyLayout, draft } from './parts/ctx';
import { headRecipe, hairRecipe } from './parts/head';
import { armLayout, armsRecipe, bodyRecipe, colourPlanRecipe, legLayout, legsRecipe } from './parts/body';
import { accessoryRecipe, detailRecipe, garmentRecipe, headwearRecipe } from './parts/items';
import { extraRecipe } from './parts/extras';
import {
  ballRecipe, beastAssembly, beastHeadRecipe, feetRecipe, fishTailRecipe, fourLegsRecipe, littleArmsRecipe, ontoBall, ontoTrunk,
  neckCounts, roundAssembly, tailOntoHorse, trunkLayout, trunkRecipe,
} from './parts/plans';
import { objectAssembly, objectOf, objectRecipe } from './parts/objects';
import { freeAssembly, freeNames, freePieces, freePlacement, freeRecipe, freeRefCounts } from './parts/free';
import { estimate } from './estimate';
import { type Issue, validateProject } from './validate';
import { clamp, classicCounts } from './geometry';

export interface Cover {
  name: Localized;
  fit: Fit['mode'];
  heightCm: number;
  /** Objects: their size instead of a height (a round piece's width and length are its diameter). */
  object?: { kind: 'flat' | 'band' | 'container'; widthCm: number; lengthCm: number; heightCm?: number };
  /** Free body: how many pieces it is made of. */
  free?: { pieces: number };
  baseName?: string;
  gauge: Dims['gauge'];
  order: { id: string; title: Msg; minutes: number }[];
  totals: Materials;
  minutes: number;
  notCrochet: Localized[];
}

export interface Output {
  dims: Dims;
  recipes: Recipe[];
  cover: Cover;
  issues: Issue[];
  palette: PaletteColor[];
  /** Pieces a body plan calls by another name (the doll's body is a centaur's torso), for the positions' text. */
  pieceNames?: Record<string, Msg>;
}

function resolveDims(p: Project): Dims {
  const f = p.fit;
  const plan = p.character.template;
  // A calibration under study (training scripts) or the classic-doll proportions use the ratio template.
  const cal = p.options?.calibration ?? (p.character.proportions === 'classic' ? CLASSIC : undefined);
  if (plan !== 'chibi_standing') {
    // Her base is a standing doll: the other bodies only take its height and gauge.
    const base = f.mode === 'my_base' ? dimsFromBase(f.base) : null;
    const g = base?.gauge ?? makeGauge((f.mode !== 'my_base' && f.gauge) || DEFAULT_GAUGE, plan === 'half_horse' || plan === 'half_fish' ? cal : undefined);
    const heightCm = base?.heightCm ?? (f.mode === 'whole_character' ? f.heightCm : (f.mode === 'standalone' && f.heightCm) || 20);
    const shape = p.character.headShape;
    // Objects take only the gauge; the doll's sizes are kept for the parts that ask for them (extras' defaults).
    if (SELF_SIZED_PLANS.includes(plan)) return dimsFromTemplate(heightCm, g, shape);
    if (plan === 'round_feet') return dimsForRound(heightCm, g, shape);
    if (plan === 'four_legs') return dimsForFourLegs(heightCm, g, shape, p.character.beast);
    const upper = cal ? dimsFromRatios(heightCm, g, shape, cal) : dimsFromTemplate(heightCm, g, shape);
    return dimsForHalf(upper, plan === 'half_horse' ? 'horse' : 'fish');
  }
  if (f.mode === 'my_base') return dimsFromBase(f.base);
  const g = makeGauge(f.gauge ?? DEFAULT_GAUGE, cal);
  const heightCm = f.mode === 'whole_character' ? f.heightCm : (f.heightCm ?? 20);
  return cal ? dimsFromRatios(heightCm, g, p.character.headShape, cal) : dimsFromTemplate(heightCm, g, p.character.headShape);
}

interface Selection {
  head: boolean; hair: boolean; body: boolean; arms: boolean; legs: boolean;
  garments: Set<string>; headwear: Set<string>; accessories: Set<string>; details: Set<string>; extras: Set<string>;
  entire: boolean;
}

function expand(p: Project): Selection {
  const ch = p.character;
  const s: Selection = { head: false, hair: false, body: false, arms: false, legs: false, garments: new Set(), headwear: new Set(), accessories: new Set(), details: new Set(), extras: new Set(), entire: false };
  const all = <T extends { id: string }>(xs: T[], set: Set<string>, id?: string) => xs.forEach((x) => (!id || x.id === id) && set.add(x.id));
  for (const r of p.selection) {
    switch (r.kind) {
      case 'entire':
        if (SELF_SIZED_PLANS.includes(ch.template)) {
          // An object is its one piece, plus any extra parts sewn on it; the free body, its pieces and extra parts.
          s.entire = s.body = true;
          all(ch.extras ?? [], s.extras);
          break;
        }
        s.entire = s.head = s.body = s.arms = s.legs = true;
        if (ch.template === 'round_feet') s.body = false; // the ball is head and body
        if (ch.template === 'four_legs') s.arms = false;
        s.hair = !!ch.hair;
        all(ch.garments, s.garments);
        all(ch.headwear, s.headwear);
        all(ch.accessories, s.accessories);
        all(ch.details, s.details);
        all(ch.extras ?? [], s.extras);
        break;
      case 'head': case 'hair': case 'body': case 'arms': case 'legs':
        s[r.kind] = r.kind === 'hair' ? !!ch.hair : true;
        break;
      case 'garment': all(ch.garments, s.garments, r.id); break;
      case 'headwear': all(ch.headwear, s.headwear, r.id); break;
      case 'accessory': all(ch.accessories, s.accessories, r.id); break;
      case 'detail': all(ch.details, s.details, r.id); break;
      case 'extra': all(ch.extras ?? [], s.extras, r.id); break;
    }
  }
  return s;
}

function assemblyRecipe(c: Ctx, s: Selection, recipes: RecipeDraft[]): RecipeDraft {
  const notes: Msg[] = [];
  const has = (id: string) => recipes.some((r) => r.id === id);
  if (s.legs && s.body && c.legsJoined) notes.push(m('asm_legs_body'));
  if (s.legs && !c.legsJoined) notes.push(m('asm_legs_sew'));
  if (s.arms) notes.push(c.armsJoined && s.body ? m('asm_arms_joined') : m('asm_arms_sew'));
  if (recipes.some((r) => r.pieces.some((p) => p.id === 'neck_roll'))) notes.push(m('asm_neck_roll_first'));
  if (s.head && (s.body || c.fitMode === 'my_base')) notes.push(c.headSocket ? m('asm_head_socket') : m('asm_head_sew'));
  if (has('hair')) notes.push(m('asm_hair'));
  if (recipes.some((r) => r.kind === 'garment' || r.kind === 'headwear' || r.kind === 'accessory' || r.kind === 'detail')) notes.push(m('asm_items'));
  if (recipes.some((r) => r.kind === 'extra')) notes.push(m('asm_extras'));
  if (c.dims.leg.standing && !c.forBaby && (s.legs || c.fitMode === 'my_base')) notes.push(m('asm_standing'));
  if (c.ch.notCrochet.length) notes.push(m('asm_not_crochet'));
  const placements = recipes.flatMap((r) => r.placements);
  return draft('assembly', 'assembly', m('recipe_assembly'), c.dims.gauge.hookMm, { notes, placements });
}

/** An object's size for the cover: a round piece or base by its diameter. */
function coverObject(c: Ctx): NonNullable<Cover['object']> {
  const o = objectOf(c);
  const plan = c.ch.template;
  const kind = plan === 'band' ? 'band' : plan === 'container' ? 'container' : 'flat';
  const lengthCm = o.shape === 'round' && kind !== 'band' ? o.widthCm : o.lengthCm;
  return { kind, widthCm: o.widthCm, lengthCm, ...(kind === 'container' ? { heightCm: o.heightCm ?? 10 } : {}) };
}

export function generate(p: Project): Output {
  const dims = resolveDims(p);
  const s = expand(p);
  const ch = p.character;
  const plan = ch.template;
  const round = plan === 'round_feet';
  const four = plan === 'four_legs';
  const horse = plan === 'half_horse';
  const fish = plan === 'half_fish';
  const half = horse || fish;
  const obj = OBJECT_PLANS.includes(plan);
  const free = plan === 'free';
  const other = plan !== 'chibi_standing';
  // An object or a free body has no head, hair, limbs, clothes or accessories: only its pieces and extra parts.
  if (obj || free) {
    s.head = s.hair = s.arms = s.legs = false;
    for (const set of [s.garments, s.headwear, s.accessories, s.details]) set.clear();
  }
  if (round) s.body = false;
  if (four) s.arms = false;
  // The other bodies are never fitted to her doll base: their pieces are all made here and sewn together.
  const mode = other && p.fit.mode === 'my_base' ? 'whole_character' : p.fit.mode;
  const topSpec = ch.garments.find((g) => g.type === 'top');
  const c: Ctx = {
    dims,
    ch,
    fitMode: mode,
    make: { head: s.head, hair: s.hair, body: s.body, arms: s.arms, legs: s.legs },
    legsJoined: mode === 'my_base' ? dims.leg.join === 'joined' : mode === 'whole_character' && s.body && s.legs,
    armsJoined: mode === 'my_base' ? dims.arm.attach === 'joined' : mode === 'whole_character' && s.body && s.arms,
    headSocket: mode === 'my_base' ? dims.head.neck > 0 : mode === 'whole_character' && s.head && s.body,
    integratedTop: round ? !!topSpec : topSpec?.integrated !== false && (s.body || mode === 'my_base'),
    hasHairCap: ch.hair?.technique === 'cap' || ch.hair?.technique === 'loop_fur',
    forBaby: !!p.options?.forBaby,
    garmentGauge: gaugeForHook(dims.gauge, dims.gauge.hookMm + 0.75),
  };

  if (round || four) c.legsJoined = c.armsJoined = c.headSocket = false;
  // Half and half: the doll's torso has a closed base, sewn onto the horse or into the tail.
  if (half) c.legsJoined = false;

  const drafts: RecipeDraft[] = [];
  if (obj) {
    if (s.body) drafts.push(objectRecipe(c));
  } else if (free) {
    if (s.body) drafts.push(freeRecipe(c));
  } else if (round) {
    if (s.legs) drafts.push(feetRecipe(c));
    if (s.arms) drafts.push(littleArmsRecipe(c));
    if (s.head) drafts.push(ballRecipe(c));
  } else if (four) {
    if (s.legs) drafts.push(fourLegsRecipe(c));
    if (s.body) drafts.push(trunkRecipe(c, false));
    if (s.head) drafts.push(beastHeadRecipe(c));
  } else if (half) {
    if (s.legs) drafts.push(...(horse ? [fourLegsRecipe(c), trunkRecipe(c, true)] : [fishTailRecipe(c)]));
    if (s.arms) drafts.push(armsRecipe(c));
    // The doll's body is only her torso here: call it that, next to the horse's body or the tail.
    if (s.body) {
      const r = bodyRecipe(c);
      drafts.push({ ...r, title: m('recipe_torso'), pieces: r.pieces.map((p) => (p.id === 'body' ? { ...p, name: m('piece_torso') } : p)) });
    }
    if (s.head) drafts.push(headRecipe(c));
  } else {
    if (s.legs) drafts.push(legsRecipe(c));
    if (s.arms) drafts.push(armsRecipe(c));
    if (s.body) drafts.push(bodyRecipe(c));
    if (mode === 'my_base' && !s.body && (s.entire || s.garments.size > 0 || s.details.size > 0)) drafts.push(colourPlanRecipe(c));
    if (s.head) drafts.push(headRecipe(c));
  }
  if (s.hair) {
    const h = hairRecipe(c);
    if (h) drafts.push(h);
  }
  // The other bodies have no garment pieces yet: their top is a colour of the body.
  for (const gs of other ? [] : ch.garments) if (s.garments.has(gs.id)) {
    const r = garmentRecipe(c, gs);
    if (r) drafts.push(r);
  }
  for (const hs of ch.headwear) if (s.headwear.has(hs.id)) drafts.push(headwearRecipe(c, hs));
  for (const as of ch.accessories) if (s.accessories.has(as.id)) drafts.push(accessoryRecipe(c, as));
  // On an object, extra parts are made apart and sewn on where she likes.
  for (const xs of ch.extras ?? [])
    if (s.extras.has(xs.id)) {
      const d = extraRecipe(c, obj ? { ...xs, at: 'loose' } : free ? { ...xs, at: xs.at === 'loose' && xs.spot ? 'sides' : xs.at } : xs);
      // On the free body, it goes on the piece she picked.
      const placed = free ? freePlacement(c, xs, xs.count > 1 ? m('x_what_n', { what: d.title, n: clamp(Math.round(xs.count), 1, 12) }) : d.title) : null;
      if (placed) Object.assign(d, placed);
      drafts.push(d);
    }
  for (const ds of ch.details) if (s.details.has(ds.id)) drafts.push(detailRecipe(c, ds));
  if (round)
    for (const d of drafts) {
      d.placements = d.placements.map((pl) => ontoBall(c, pl));
      d.connects = d.connects.map((x) => (['piece_head', 'piece_body', 'piece_top'].includes((x.p?.piece as { key?: string } | undefined)?.key ?? '') ? { ...x, p: { ...x.p, piece: m('piece_round_body') } } : x));
    }
  if (four) for (const d of drafts) d.placements = d.placements.map((pl) => ontoTrunk(c, pl));
  if (horse) for (const d of drafts) d.placements = d.placements.map((pl) => tailOntoHorse(c, pl));
  const crocheted = drafts.filter((d) => d.kind !== 'colour_plan');
  if (obj) {
    if (crocheted.length > 1) drafts.push(objectAssembly(c));
  } else if (free) {
    if (crocheted.length > 1 || (s.body && freePieces(ch.pieces, ch.outfit.top).length > 1)) drafts.push(freeAssembly(c));
  } else if (s.entire || crocheted.length > 1) {
    if (round) drafts.push(roundAssembly(c, drafts, s));
    else if (four) drafts.push(beastAssembly(c, drafts, s));
    else if (half) {
      // The doll's own notes for the upper half (no legs of its own), then how the lower half goes on.
      const asm = assemblyRecipe(c, { ...s, legs: false }, drafts);
      if (s.legs) asm.notes.unshift(...(horse ? [m('asm_beast_legs'), m('asm_centaur')] : [m('asm_fish_tail')]));
      drafts.push(asm);
    } else drafts.push(assemblyRecipe(c, s, drafts));
  }

  // Reference rows for parts not generated in this run (her base, or parts of the project made separately).
  const L = bodyLayout(c, ch.garments.some((g) => g.type === 'skirt'));
  const ref = {
    counts: {
      head: classicCounts(dims.head.max, dims.head.plainRows, c.headSocket ? dims.head.neck : 6),
      body: L.counts,
      leg: legLayout(c).counts,
      arm: armLayout(c).counts,
      ...(round ? { round_body: classicCounts(dims.head.max, dims.head.plainRows, 6), foot: legLayout(c).counts } : {}),
      ...(dims.trunk ? { trunk: trunkLayout(c).counts } : {}),
      ...(dims.beastNeck ? { neck: neckCounts(dims.beastNeck) } : {}),
      ...(free ? freeRefCounts(c) : {}),
    },
  };
  const pieces = drafts.flatMap((d) => d.pieces);
  const placements = drafts.filter((d) => d.kind !== 'assembly').flatMap((d) => d.placements);
  const issues = validateProject(pieces, placements, ref);

  const recipes: Recipe[] = drafts.map((d) => {
    const { eyes: _e, extras: _x, extraYarnCm: _y, ...rest } = d;
    return { ...rest, ...estimate(d, dims.gauge) };
  });

  const totals: Materials = { hookMm: dims.gauge.hookMm, yarn: {}, stuffingG: 0, extras: [] };
  const seen = new Set<string>();
  for (const r of recipes) {
    for (const [col, g] of Object.entries(r.materials.yarn)) totals.yarn[col] = (totals.yarn[col] ?? 0) + g;
    totals.stuffingG += r.materials.stuffingG;
    if (r.materials.eyesMm) {
      totals.eyesMm = r.materials.eyesMm;
      totals.eyesPairs = (totals.eyesPairs ?? 0) + (r.materials.eyesPairs ?? 0);
    }
    for (const x of r.materials.extras) {
      const k = JSON.stringify(x);
      if (!seen.has(k)) totals.extras.push(x);
      seen.add(k);
    }
  }
  const hooks = [...new Set(recipes.map((r) => r.hookMm))];
  if (hooks.length > 1) totals.extras.unshift(m('extra_second_hook', { mm: Math.max(...hooks) }));

  return {
    dims,
    recipes,
    issues,
    palette: p.palette,
    ...(half ? { pieceNames: { body: m('piece_torso') } } : four ? { pieceNames: { leg: m('piece_paw') } } : free ? { pieceNames: freeNames(freePieces(ch.pieces, ch.outfit.top)) } : {}),
    cover: {
      name: ch.name,
      fit: mode,
      heightCm: dims.heightCm,
      ...(obj ? { object: coverObject(c) } : {}),
      ...(free ? { free: { pieces: freePieces(ch.pieces, ch.outfit.top).reduce((a, p) => a + p.count, 0) } } : {}),
      baseName: dims.baseName,
      gauge: dims.gauge,
      order: recipes.filter((r) => r.kind !== 'assembly').map((r) => ({ id: r.id, title: r.title, minutes: r.minutes })),
      totals,
      minutes: recipes.reduce((a, r) => a + r.minutes, 0),
      notCrochet: ch.notCrochet,
    },
  };
}
