/** From the picture's analysis to a first character description, which she then checks and edits. */
import type { CharacterSpec, GarmentSpec, PaletteColor } from '@pontinho/engine';
import { bodyWidthByColour, colours, faceEnd, flare, guessRoles, hairBelowNeck, measure, suggestProportions, type Img, type Mask, type Measures, type Role, type Swatch } from './analyze';
import { picturePalette } from './colorNames';

/** What she keeps of a picture: the scaled-down image, her cut-out and her guide lines. */
export interface SavedPicture {
  /** JPEG data URL of the analysis image (transparent pictures are put on white). */
  dataUrl: string;
  /** Run-length cut-out (see encodeMask). */
  mask: string;
  guides: { neck?: number; legs?: number | null };
}

export interface Analysis {
  measures: Measures;
  swatches: Swatch[];
  /** Colour index per pixel (255 = background). */
  index: Uint8Array;
  roles: Partial<Record<Role, number>>;
  /** Hair below the neck, share of the character's height. */
  hairShare: number;
  flare: number;
  palette: PaletteColor[];
}

export function analyse(img: Img, lab: Float32Array, mask: Mask, guides: SavedPicture['guides']): Analysis | null {
  const { width: w, height: h } = img;
  const first = measure(mask, w, h, guides);
  if (!first) return null;
  const { swatches, index } = colours(lab, mask, w, h);
  let m = first;
  let roles = guessRoles(index, w, h, m);
  // Long hair hides the neck in the outline: when the face's colour ends higher up, the head ends there.
  if (guides.neck === undefined && roles.skin !== undefined) {
    const chin = faceEnd(index, w, m, roles.skin);
    if (chin !== null && chin < m.neck - 0.03 * (m.bottom - m.top)) {
      m = measure(mask, w, h, { ...guides, neck: chin }) ?? m;
      m = { ...m, neckFound: true };
      roles = guessRoles(index, w, h, m);
    }
  }
  // Arms and held things touching the body widen its outline: the width of the top's colour is steadier.
  const byColour = roles.top !== undefined ? bodyWidthByColour(index, w, m, swatches, roles.top) : 0;
  const bodyW = byColour >= 0.25 * m.headW ? Math.min(byColour, m.bodyW) : m.bodyW;
  const measures = { ...m, bodyW, ratio: bodyW / m.headW, proportions: suggestProportions(m.headH / (m.bottom - m.top + 1), bodyW / m.headW) };
  // A skirt widens below the waist. Measured on the colours when it can be: hanging arms widen the outline too.
  const lowerW = roles.bottom !== undefined && bodyW !== m.bodyW ? bodyWidthByColour(index, w, measures, swatches, roles.bottom, 0.75, 0.97) : 0;
  const widening = lowerW ? lowerW / bodyW : flare(mask, w, measures);
  return {
    measures,
    swatches,
    index,
    roles,
    hairShare: roles.hair !== undefined ? hairBelowNeck(index, w, measures, roles.hair) : 0,
    flare: widening,
    palette: picturePalette(swatches),
  };
}

const half = (x: number) => Math.round(x * 2) / 2;

/** First draft of the character: the parts the picture shows, in its colours; everything else plain. */
export function specFromAnalysis(a: Analysis, heightCm: number, name: { pt: string; en: string }): CharacterSpec {
  const id = (role: Role) => (a.roles[role] !== undefined ? a.palette[a.roles[role]!].id : undefined);
  const skin = id('skin') ?? 'skin_light';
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
