/**
 * More pictures of one character: what a side view and a back view add to the main picture, how a character sheet is
 * split into figures and told apart, and the scale of a close-up. Dolls are drawn as colour maps with known sizes:
 * 1 px = 0.1 cm.
 */
import { describe, expect, it } from 'vitest';
import { defaultExtra, FOREST_GIRL } from '@pontinho/engine';
import type { Measures, Swatch } from './analyze';
import type { Analysis } from './toSpec';
import { closeCmPerPx, cmPerPx, differs, figures, mainKind, readBack, readSide, sheetKinds, viewTip, type ViewPic } from './views';

const W = 200, H = 320;
const HAIR = 0, SKIN = 1, TOP = 2, LEGS = 3, EYE = 4, BG = 255;
const SW: Swatch[] = [
  { lab: [35, 18, 25], hex: '#5a3a22', share: 0.3 },
  { lab: [85, 8, 16], hex: '#f1d2b6', share: 0.2 },
  { lab: [45, 65, 40], hex: '#c8202a', share: 0.2 },
  { lab: [30, 10, -45], hex: '#20307a', share: 0.2 },
  { lab: [12, 0, 0], hex: '#1e1e1e', share: 0.02 },
];

const ellipse = (cx: number, cy: number, rx: number, ry: number) => (x: number, y: number) => ((x - cx) / rx) ** 2 + ((y - cy) / ry) ** 2 <= 1;
const rect = (x0: number, y0: number, x1: number, y1: number) => (x: number, y: number) => x >= x0 && x <= x1 && y >= y0 && y <= y1;

/** A colour map and its cut-out; later shapes paint over earlier ones. */
function canvas(w = W, h = H) {
  const index = new Uint8Array(w * h).fill(BG);
  const paint = (inside: (x: number, y: number) => boolean, c: number) => {
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (inside(x, y)) index[y * w + x] = c;
  };
  const pic = (): ViewPic => ({ width: w, height: h, index, swatches: SW, mask: index.map((c) => (c === BG ? 0 : 1)) });
  return { index, paint, pic };
}

/**
 * A doll: head rows 35–145 (an ellipse 120 wide), body to row 230, legs to row 300, so 26.6 cm tall at 0.1 cm a pixel.
 * `face`: where the face is (front: the middle; right or left: a side view looking that way).
 */
function doll(face: 'front' | 'right' | 'left', o: { snout?: number; tail?: number; longHair?: boolean } = {}) {
  const c = canvas();
  const s = face === 'left' ? -1 : 1;
  const X = (x: number) => (face === 'left' ? W - 1 - x : x);
  const at = (f: (x: number, y: number) => boolean) => (x: number, y: number) => f(X(x), y);
  if (o.longHair) c.paint(at(rect(45, 100, 75, 190)), HAIR);
  c.paint(at(rect(70, 145, 130, 230)), TOP);
  c.paint(at(rect(75, 230, 95, 300)), LEGS);
  c.paint(at(rect(105, 230, 125, 300)), LEGS);
  c.paint(ellipse(100, 90, 60, 55), HAIR);
  if (face === 'front') {
    c.paint(ellipse(100, 100, 45, 40), SKIN);
    c.paint(rect(80, 95, 86, 103), EYE);
    c.paint(rect(114, 95, 120, 103), EYE);
  } else {
    c.paint((x, y) => ellipse(100, 90, 60, 55)(x, y) && s * (x - 100) > 0 && y > 65, SKIN);
    c.paint(at(rect(140, 92, 145, 100)), EYE);
  }
  if (o.snout) c.paint(at(rect(150, 100, 159 + o.snout, 130)), SKIN);
  // A brown tail, the hair's colour, low on the back.
  if (o.tail) c.paint(at(rect(70 - o.tail, 200, 72, 215)), HAIR);
  return c;
}

const HEIGHT = 26.6;
const MAIN: Measures = {
  top: 35, bottom: 300, left: 40, right: 160, cx: 100, neck: 145, headTop: 35, legs: 230, neckFound: true,
  headW: 120, headH: 110, bodyW: 60, headShape: 'wide_oval', ratio: 0.92, proportions: 'chibi',
};
function mainOf(c = doll('front')): Analysis {
  return { measures: MAIN, swatches: SW, index: c.index, width: W, roles: { hair: HAIR, skin: SKIN, top: TOP, legs: LEGS }, hairShare: 0, flare: 0, palette: [], warnings: [] };
}

describe('a side view', () => {
  it('finds nothing on a plain doll, and which way it looks', () => {
    const right = readSide(mainOf(), HEIGHT, doll('right').pic());
    expect(right?.facing).toBe(1);
    expect(right?.snout).toBeUndefined();
    expect(right?.belly).toBeUndefined();
    expect(right?.behind).toBeUndefined();
    expect(readSide(mainOf(), HEIGHT, doll('left').pic())?.facing).toBe(-1);
  });

  it('measures a snout from the forehead, looking either way', () => {
    for (const face of ['right', 'left'] as const) {
      const r = readSide(mainOf(), HEIGHT, doll(face, { snout: 25 }).pic());
      expect(r?.facing).toBe(face === 'right' ? 1 : -1);
      // 25 px past the forehead's line, rows 100–130.
      expect(r?.snout?.lengthCm).toBeCloseTo(2.5, 0);
      expect(r?.snout?.widthCm).toBeCloseTo(3.1, 0);
      expect(r?.snout?.hex).toBe(SW[SKIN].hex);
    }
  });

  it('finds a tail the colour of the hair, with or without long hair down the back', () => {
    const plain = readSide(mainOf(), HEIGHT, doll('right', { tail: 30 }).pic());
    const hair = readSide(mainOf(), HEIGHT, doll('right', { tail: 30, longHair: true }).pic());
    // 30 px behind the back, less the margin past the back's line.
    expect(plain?.behind?.lengthCm).toBeGreaterThan(2.3);
    expect(plain?.behind?.lengthCm).toBeLessThan(3.2);
    expect(hair?.behind?.lengthCm).toBeCloseTo(plain!.behind!.lengthCm, 1);
  });

  it('does not take long hair down the back for a tail', () => {
    expect(readSide(mainOf(), HEIGHT, doll('right', { longHair: true }).pic())?.behind).toBeUndefined();
  });
});

describe('a back view', () => {
  it('reads how far the hair hangs below the head', () => {
    const c = doll('front');
    c.paint(ellipse(100, 90, 60, 55), HAIR);
    c.paint(rect(50, 140, 150, 205), HAIR);
    // From row 145 (the neck) to 205.
    expect(readBack(mainOf(), HEIGHT, c.pic())?.hairCm).toBeCloseTo(6.1, 0);
    expect(readBack(mainOf(), HEIGHT, doll('front').pic())?.hairCm).toBe(0);
  });

  it('needs the hair colour of the main picture', () => {
    const main = mainOf();
    expect(readBack({ ...main, roles: {} }, HEIGHT, doll('front').pic())).toBeNull();
  });
});

describe('a character sheet', () => {
  /** Front, side and back side by side, 210 px apart. */
  function sheet(order: ('front' | 'side' | 'back')[]) {
    const w = 210 * order.length;
    const c = canvas(w, H);
    order.forEach((k, i) => {
      const one = k === 'side' ? doll('right') : doll('front');
      if (k === 'back') one.paint(ellipse(100, 90, 60, 55), HAIR);
      for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) if (one.index[y * W + x] !== BG) c.index[y * w + x + 210 * i] = one.index[y * W + x];
    });
    // A speck of dirt is not a figure.
    c.paint(rect(5, 5, 8, 8), TOP);
    return { ...c.pic(), w };
  }

  it('finds each figure, left to right, and tells front, side and back apart', () => {
    for (const order of [['front', 'side', 'back'], ['side', 'front', 'back'], ['back', 'front', 'side']] as ('front' | 'side' | 'back')[][]) {
      const s = sheet(order);
      const figs = figures(s.mask, s.w, H);
      expect(figs.map((f) => Math.round(f.x0 / 210))).toEqual(order.map((_, i) => i));
      expect(sheetKinds(figs, s.index, s.w)).toEqual(order);
    }
  });

  it('with two figures, a plain head is the back', () => {
    const s = sheet(['front', 'back']);
    expect(sheetKinds(figures(s.mask, s.w, H), s.index, s.w)).toEqual(['front', 'back']);
  });

  it('is one figure when there is one character', () => {
    const c = doll('front').pic();
    expect(figures(c.mask, W, H)).toHaveLength(1);
  });
});

describe('scales and suggestions', () => {
  it('scales a close-up by the head', () => {
    // The main picture: 0.1 cm a pixel, the head 110 px; on the close-up the head is 220 px.
    expect(cmPerPx(MAIN, HEIGHT)).toBeCloseTo(0.1, 5);
    expect(closeCmPerPx(MAIN, HEIGHT, { top: 50, chin: 270 })).toBeCloseTo(0.05, 5);
  });

  it('asks her to choose only when two sizes really disagree', () => {
    expect(differs(3, 3.5)).toBe(false);
    expect(differs(3, 4.2)).toBe(true);
    expect(differs(8, 9.5)).toBe(false);
    expect(differs(8, 11)).toBe(true);
  });

  it('suggests the view that would help', () => {
    const ch = { ...FOREST_GIRL, extras: [] };
    const hair = { ...ch, hair: { ...(ch.hair ?? { color: 'dark_brown', technique: 'cap' as const }), lengthCm: 6 } };
    expect(viewTip(hair, [])).toBe('tipBackHair');
    expect(viewTip(hair, ['back'])).toBeNull();
    const tail = { ...ch, hair: undefined, extras: [defaultExtra('tail', 25, 'tail1', 'x')] };
    expect(viewTip(tail, [])).toBe('tipBackParts');
    expect(viewTip(tail, ['back'])).toBe('tipSideParts');
    expect(viewTip({ ...ch, template: 'four_legs' }, [])).toBe('tipFrontFace');
    expect(mainKind('four_legs')).toBe('side');
    expect(mainKind('chibi_standing')).toBe('front');
  });
});
