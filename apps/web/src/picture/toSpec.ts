/** From the picture's analysis to a first character description, which she then checks and edits. */
import type { BodyPlan, CharacterSpec, GarmentSpec, PaletteColor } from '@pontinho/engine';
import { bodyWidthByColour, colours, faceEnd, flare, guessRoles, hairBelowNeck, measure, shapeClues, solidPixels, suggestProportions, type Img, type Mask, type Measures, type Role, type Swatch } from './analyze';
import { picturePalette } from './colorNames';

/** What she keeps of a picture: the scaled-down image, her cut-out and her guide lines. */
export interface SavedPicture {
  /** JPEG data URL of the analysis image (transparent pictures are put on white). */
  dataUrl: string;
  /** Run-length cut-out (see encodeMask). */
  mask: string;
  guides: { neck?: number; legs?: number | null };
}

/**
 * What may be wrong with the picture, said to her before the recipe:
 * - not_standing_doll: more than three things touch the ground, or it is much wider than tall (an animal on four legs,
 *   a rug, a mug sleeve): the recipe will be a standing doll anyway;
 * - touches_edge: cut off by the picture's edge (feet or head missing);
 * - two_characters: two big separate figures (frame the one she wants);
 * - small: the character fills little of the picture (colours and sizes get rough).
 */
export type PictureWarning = { code: 'not_standing_doll' | 'touches_edge' | 'two_characters' | 'small' };

export interface Analysis {
  measures: Measures;
  swatches: Swatch[];
  /** Colour index per pixel (255 = background), row by row. */
  index: Uint8Array;
  /** The picture's width (the index's row length). */
  width: number;
  roles: Partial<Record<Role, number>>;
  /** Hair below the neck, share of the character's height. */
  hairShare: number;
  flare: number;
  palette: PaletteColor[];
  warnings: PictureWarning[];
}

export function analyse(img: Img, lab: Float32Array, mask: Mask, guides: SavedPicture['guides']): Analysis | null {
  const { width: w, height: h } = img;
  const first = measure(mask, w, h, guides);
  if (!first) return null;
  const { swatches, index } = colours(lab, mask, w, h);
  let m = first;
  let roles = guessRoles(index, w, h, m, swatches);
  // Long hair, wings or raised arms hide the neck in the outline: when the face's colour ends clearly elsewhere, the
  // head ends there.
  if (guides.neck === undefined && roles.skin !== undefined) {
    const chin = faceEnd(index, w, m, roles.skin, roles.hair);
    const H = m.bottom - m.top;
    // Raised a lot (long hair), lowered a little only (wings or raised arms join just below the chin; a big drop means
    // the skin's colour was misread).
    if (chin !== null && (chin < m.neck - 0.03 * H || (chin > m.neck + 0.03 * H && chin <= m.neck + 0.1 * H))) {
      m = measure(mask, w, h, { ...guides, neck: chin }) ?? m;
      m = { ...m, neckFound: true };
      roles = guessRoles(index, w, h, m, swatches);
    }
  }
  // Arms and held things touching the body widen its outline: the width of the top's colour is steadier.
  const byColour = roles.top !== undefined ? bodyWidthByColour(index, w, m, swatches, roles.top) : 0;
  const bodyW = byColour >= 0.25 * m.headW ? Math.min(byColour, m.bodyW) : m.bodyW;
  const measures = { ...m, bodyW, ratio: bodyW / m.headW, proportions: suggestProportions(m.headH / (m.bottom - m.headTop + 1), bodyW / m.headW) };
  // A skirt widens below the waist: the bottom's colour is wider at its hem than higher up (or than the top, when the
  // bottom's colour starts lower). Measured on the colours when it can be: hanging arms and held things widen the
  // outline too; shorts keep their width.
  // Compared with the top, the hips' allowance (shorts are a little wider than a top) is left out. A bottom of the
  // hair's colour is fur, not a skirt.
  const upperW = byColour >= 0.25 * m.headW ? byColour : bodyW;
  const clothBottom = roles.bottom !== undefined && roles.bottom !== roles.hair;
  const lowerW = clothBottom ? bodyWidthByColour(index, w, measures, swatches, roles.bottom!, 0.85, 0.97, true) : 0;
  const midW = clothBottom ? bodyWidthByColour(index, w, measures, swatches, roles.bottom!, 0.5, 0.65, true) : 0;
  const widening = lowerW ? lowerW / (midW >= 0.25 * m.headW ? midW : 1.15 * upperW) : roles.bottom !== undefined && !clothBottom ? 1 : flare(mask, w, measures);
  // Clues from the outline as first found (before the face's colour moved the neck).
  const clues = shapeClues(mask, w, h, first);
  const warnings: PictureWarning[] = [];
  const noNeckOnABase = !first.neckFound && clues.ground >= 0.5;
  if (clues.parts < 2 && (clues.feet > 3 || clues.aspect > 1.15 || noNeckOnABase)) warnings.push({ code: 'not_standing_doll' });
  if (clues.edge) warnings.push({ code: 'touches_edge' });
  if (clues.parts >= 2) warnings.push({ code: 'two_characters' });
  if (clues.small) warnings.push({ code: 'small' });
  return {
    width: w,
    measures,
    swatches,
    index,
    roles,
    hairShare: roles.hair !== undefined ? hairBelowNeck(index, w, measures, roles.hair) : 0,
    flare: widening,
    palette: picturePalette(swatches),
    warnings,
  };
}

const half = (x: number) => Math.round(x * 2) / 2;

const solidCache = new WeakMap<Uint8Array, Uint8Array>();

/**
 * The commonest colour (palette index) in a band of rows of the character, leaving some colours out. Like the doll's
 * roles, it counts only solid pixels (inside a patch of their own colour) when the band has enough of them, so outlines
 * around small parts (paws, a fin) don't win.
 */
function commonest(a: Analysis, from: number, to: number, skip: (number | undefined)[] = []): number | undefined {
  const w = a.width;
  let solid = solidCache.get(a.index);
  if (!solid) solidCache.set(a.index, (solid = solidPixels(a.index, w, a.index.length / w)));
  const tally = (onlySolid: boolean) => {
    const n = new Map<number, number>();
    let total = 0;
    for (let y = Math.max(0, Math.round(from)); y <= Math.round(to); y++)
      for (let x = 0; x < w; x++) {
        const p = y * w + x;
        const i = a.index[p];
        if (i === undefined || i === 255 || skip.includes(i) || (onlySolid && !solid![p])) continue;
        n.set(i, (n.get(i) ?? 0) + 1);
        total++;
      }
    return { n, total };
  };
  let { n, total } = tally(true);
  if (total < 0.25 * tally(false).total) n = tally(false).n;
  let best: number | undefined, most = 0;
  for (const [i, c] of n) if (c > most) (most = c), (best = i);
  return best;
}

/**
 * First draft of the character: the parts the picture shows, in its colours; everything else plain. The body plan
 * says how to read it, in bands of the character's height (shares from the top):
 * - round body: the face is its top, its coat the lower half of the ball and its feet the bottom;
 * - four legs (often drawn from the side): the head on top, then the body, the legs and the paws;
 * - centaur and mermaid: the doll's head and torso, then the horse's body or the tail, then hooves or the fin.
 */
export function specFromAnalysis(a: Analysis, heightCm: number, name: { pt: string; en: string }, plan: BodyPlan = 'chibi_standing'): CharacterSpec {
  const id = (role: Role) => (a.roles[role] !== undefined ? a.palette[a.roles[role]!].id : undefined);
  const skin = id('skin') ?? 'skin_light';
  if (plan === 'round_feet') {
    const { top: y0, bottom: y1 } = a.measures;
    const H = y1 - y0 + 1;
    const skinAt = a.roles.skin, hairAt = a.roles.hair;
    const coat = commonest(a, y0 + 0.55 * H, y1 - 0.14 * H, [skinAt, hairAt]);
    const feet = commonest(a, y1 - 0.06 * H, y1, [skinAt]);
    const top = coat !== undefined ? a.palette[coat].id : skin;
    const shoes = feet !== undefined ? a.palette[feet].id : top;
    const hair = id('hair');
    return {
      id: `picture-${Date.now().toString(36)}`,
      name,
      template: plan,
      headShape: a.measures.headShape,
      outfit: { skin, hands: skin, top, bottom: top, legs: shoes, shoes, sleeves: 'none' },
      face: { eyes: 'safety', eyeColor: 'black' },
      hair: hair ? { color: hair, technique: 'cap', texture: 'smooth', lengthCm: 0 } : undefined,
      garments: [],
      headwear: [],
      accessories: [],
      details: [],
      notCrochet: [],
    };
  }
  if (plan !== 'chibi_standing') {
    const { top: y0, bottom: y1 } = a.measures;
    const H = y1 - y0 + 1;
    const hairAt = a.roles.hair;
    const band = (from: number, to: number, fallback: string, skip: (number | undefined)[] = []) => {
      const i = commonest(a, y0 + from * H, y0 + to * H, skip);
      return i !== undefined ? a.palette[i].id : fallback;
    };
    const base = (outfit: CharacterSpec['outfit'], hair: CharacterSpec['hair']): CharacterSpec => ({
      id: `picture-${Date.now().toString(36)}`,
      name,
      template: plan,
      proportions: a.measures.proportions,
      headShape: a.measures.headShape,
      outfit,
      face: { eyes: 'safety', eyeColor: 'black' },
      hair,
      garments: [],
      headwear: [],
      accessories: [],
      details: [],
      notCrochet: [],
    });
    if (plan === 'four_legs') {
      // An animal's head and body are its fur: the doll's skin and hair roles don't apply.
      const head = band(0, 0.3, skin);
      const body = band(0.5, 0.72, head);
      const legs = band(0.8, 0.94, body);
      const paws = band(0.95, 1, legs);
      return base({ skin: head, hands: head, top: body, bottom: body, legs, shoes: paws, sleeves: 'none' }, undefined);
    }
    const hair = id('hair');
    const hairSpec: CharacterSpec['hair'] = hair ? { color: hair, technique: 'cap', texture: 'smooth', lengthCm: Math.min(20, half(a.hairShare * heightCm)) } : undefined;
    // The torso may be bare (skin) or dressed; the hair hanging over it is left out.
    const torso = band(0.38, 0.48, skin, [hairAt]);
    if (plan === 'half_horse') {
      const horse = band(0.6, 0.75, torso, [hairAt]);
      const legs = band(0.86, 0.95, horse);
      const hooves = band(0.96, 1, legs);
      return base({ skin, hands: skin, top: torso, bottom: horse, legs, shoes: hooves, sleeves: torso === skin ? 'none' : 'short' }, hairSpec);
    }
    const tail = band(0.6, 0.85, torso, [hairAt]);
    const fin = band(0.92, 1, tail, [hairAt]);
    return base({ skin, hands: skin, top: torso, bottom: tail, legs: tail, shoes: fin, sleeves: torso === skin ? 'none' : 'short' }, hairSpec);
  }
  const top = id('top') ?? 'white';
  const bottom = id('bottom') ?? top;
  const legs = id('legs') ?? bottom;
  const shoes = id('shoes') ?? legs;
  const hair = id('hair');
  const garments: GarmentSpec[] = [];
  // A clear widening below the waist reads as a skirt or a dress.
  if (a.flare >= 1.2) garments.push({ id: 'skirt', type: 'skirt', color: bottom, flare: a.flare >= 1.6 ? 'full' : 'a_line', lengthCm: half(Math.max(2, 0.2 * heightCm)) });
  return {
    id: `picture-${Date.now().toString(36)}`,
    name,
    template: 'chibi_standing',
    proportions: a.measures.proportions,
    headShape: a.measures.headShape,
    outfit: { skin, hands: skin, top, bottom, legs, shoes, sleeves: 'short' },
    face: { eyes: 'safety', eyeColor: 'black' },
    hair: hair ? { color: hair, technique: 'cap', texture: 'smooth', lengthCm: Math.min(20, half(a.hairShare * heightCm)) } : undefined,
    garments,
    headwear: [],
    accessories: [],
    details: [],
    notCrochet: [],
  };
}
