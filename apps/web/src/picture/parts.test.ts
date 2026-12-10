/**
 * Tapping a part on the picture: the part is traced whole (shading included, outlines and other colours left out),
 * measured to its real size, bend and outline, counted and placed. Shapes are drawn with known sizes.
 */
import { describe, expect, it } from 'vitest';
import type { Img, Measures } from './analyze';
import { measurePart, outlineOf, placeOf, shapeOf, tracePart } from './parts';

type RGB = [number, number, number];
const LINE: RGB = [30, 30, 30];
const SKIN: RGB = [241, 210, 182];
const IVORY: RGB = [236, 226, 196];
const RED: RGB = [200, 32, 42];
const shade = (c: RGB, k = 0.72): RGB => [c[0] * k, c[1] * k, c[2] * k];

/** A white picture to draw shapes on, each with a dark outline like a cartoon. */
function picture(w = 240, h = 320) {
  const data = new Uint8ClampedArray(w * h * 4).fill(255);
  const put = (x: number, y: number, c: RGB) => data.set([c[0], c[1], c[2], 255], (y * w + x) * 4);
  /**
   * Fills `inside` with `colour` (or its shade where `inShade`), outlined unless `outline` is false. Returns the shape's
   * pixels, outline included: the part's real edge is the middle of its outline, so a traced part reaches into it.
   */
  const draw = (inside: (x: number, y: number) => boolean, colour: RGB, o: { outline?: boolean; inShade?: (x: number, y: number) => boolean } = {}) => {
    let n = 0;
    for (let y = 0; y < h; y++)
      for (let x = 0; x < w; x++) {
        if (!inside(x, y)) continue;
        const edge = o.outline !== false && (!inside(x - 1, y) || !inside(x + 1, y) || !inside(x, y - 1) || !inside(x, y + 1));
        put(x, y, edge ? LINE : o.inShade?.(x, y) ? shade(colour) : colour);
        n++;
      }
    return n;
  };
  const img: Img = { width: w, height: h, data };
  const mask = () => {
    const m = new Uint8Array(w * h);
    for (let p = 0; p < w * h; p++) m[p] = data[p * 4] < 250 || data[p * 4 + 1] < 250 || data[p * 4 + 2] < 250 ? 1 : 0;
    return m;
  };
  return { img, draw, mask, w, h };
}

const tri = (ax: number, ay: number, bx: number, by: number, cx: number, cy: number) => (x: number, y: number) => {
  const s = (px: number, py: number, qx: number, qy: number) => (x - qx) * (py - qy) - (px - qx) * (y - qy);
  const d1 = s(ax, ay, bx, by), d2 = s(bx, by, cx, cy), d3 = s(cx, cy, ax, ay);
  return !((d1 < 0 || d2 < 0 || d3 < 0) && (d1 > 0 || d2 > 0 || d3 > 0));
};
const ellipse = (cx: number, cy: number, rx: number, ry: number) => (x: number, y: number) => ((x - cx) / rx) ** 2 + ((y - cy) / ry) ** 2 <= 1;
const rect = (x0: number, y0: number, x1: number, y1: number) => (x: number, y: number) => x >= x0 && x <= x1 && y >= y0 && y <= y1;

/** A chibi doll's measures: head from row 40 to 140, 1 px = 0.1 cm when the doll is 25 cm tall. */
const M: Measures = {
  top: 10, bottom: 289, left: 50, right: 190, cx: 120, neck: 140, headTop: 40, legs: 230, neckFound: true,
  headW: 140, headH: 100, bodyW: 70, headShape: 'wide_oval', ratio: 0.5, proportions: 'chibi',
};
const HEIGHT = 25; // cm: 250 px from the head's top to the feet

function doll() {
  const p = picture();
  p.draw(rect(85, 140, 155, 230), RED); // body
  p.draw(rect(95, 230, 145, 289), SKIN); // legs
  p.draw(ellipse(120, 90, 70, 50), SKIN); // head
  return p;
}

describe('tracing a tapped part', () => {
  it('traces a horn whole, leaves the head out, and measures its length and base', () => {
    const p = doll();
    const n = p.draw(tri(84, 52, 104, 46, 86, 12), IVORY);
    p.draw(tri(156, 52, 136, 46, 154, 12), IVORY);
    const mask = p.mask();
    const t = tracePart(p.img, mask, 92, 38)!;
    expect(t).not.toBeNull();
    expect(t.area).toBeGreaterThan(0.9 * n);
    expect(t.area).toBeLessThan(1.1 * n);
    const r = measurePart('horn', p.img, mask, t, M, HEIGHT, { at: 'head_top', count: 2 });
    // From the tip (86, 12) to the middle of the base (94, 49): 38 px; the base is 21 px across.
    expect(r.patch.lengthCm).toBeGreaterThan(3.2);
    expect(r.patch.lengthCm).toBeLessThan(4.4);
    expect(r.patch.widthCm).toBeGreaterThan(1.3);
    expect(r.patch.widthCm).toBeLessThan(2.4);
    expect(r.patch.tipCm).toBe(0);
    expect(r.patch.count).toBe(2);
    expect(r.patch.at).toBe('head_top');
  });

  it('keeps a shaded part whole: the cel shadow is the same colour, darker', () => {
    const p = doll();
    const n = p.draw(rect(170, 60, 182, 200), [123, 82, 48], { inShade: (x) => x > 177 });
    const mask = p.mask();
    const t = tracePart(p.img, mask, 173, 120)!;
    expect(t.area).toBeGreaterThan(0.95 * n);
    expect(t.area).toBeLessThan(1.05 * n);
    // The colour is the lit side's.
    expect(t.hex).toBe('#7b5230');
    const r = measurePart('handle', p.img, mask, t, M, HEIGHT, { at: 'hand', count: 1 });
    expect(r.patch.lengthCm).toBeCloseTo(13.9, 0);
    expect(r.patch.widthCm).toBeCloseTo(1.1, 0);
  });

  it('stops at an outline between two patches of the same colour', () => {
    const p = doll();
    const n = p.draw(rect(160, 150, 190, 180), RED);
    p.draw(rect(190, 150, 220, 180), RED);
    const t = tracePart(p.img, p.mask(), 175, 165)!;
    expect(t.area / n).toBeGreaterThan(0.98);
    expect(t.area / n).toBeLessThanOrEqual(1);
  });

  it('finds the part from a tap just off it, or on its outline', () => {
    const p = doll();
    const n = p.draw(ellipse(200, 60, 18, 18), [42, 93, 176]);
    const mask = p.mask();
    expect(tracePart(p.img, mask, 220, 60)!.area / n).toBeGreaterThan(0.98); // 2 px outside
    expect(tracePart(p.img, mask, 218, 60)!.area / n).toBeGreaterThan(0.98); // on the outline
    expect(tracePart(p.img, mask, 5, 5)).toBeNull(); // the background, far from anything
  });

  it('gives up when the fill would cover most of the character', () => {
    const p = picture();
    p.draw(ellipse(120, 160, 90, 140), RED);
    p.draw(rect(110, 150, 130, 170), [250, 220, 0]);
    expect(tracePart(p.img, p.mask(), 120, 60)).toBeNull();
  });
});

describe('measuring a traced part', () => {
  /** A band along a circle's arc: radius r, thickness th, from angle a0 to a1 (radians). */
  const arc = (cx: number, cy: number, r: number, th: number, a0: number, a1: number) => (x: number, y: number) => {
    const d = Math.hypot(x - cx, y - cy);
    let a = Math.atan2(y - cy, x - cx);
    if (a < a0) a += 2 * Math.PI;
    return Math.abs(d - r) <= th / 2 && a >= a0 && a <= a1;
  };

  it('measures the length along a bent part, and how much it bends', () => {
    for (const [span, want] of [[0, 'none'], [(100 * Math.PI) / 180, 'slight'], [Math.PI, 'strong']] as const) {
      const p = picture(320, 320);
      const n = span
        ? p.draw(arc(160, 160, 60, 12, 0, span), RED, { outline: false })
        : p.draw(rect(100, 154, 220, 166), RED, { outline: false });
      const mask = p.mask();
      const s = shapeOf(mask, mask, 320, 320);
      const length = span ? 60 * span : 120;
      expect(s.length / length, `span ${span}`).toBeGreaterThan(0.9);
      expect(s.length / length, `span ${span}`).toBeLessThan(1.12);
      expect(s.bend >= 1.2 ? 'strong' : s.bend >= 1.06 ? 'slight' : 'none', `span ${span}`).toBe(want);
      expect(n).toBeGreaterThan(0);
    }
  });

  it('measures a disc across, and a straight piece along and across', () => {
    const p = picture();
    p.draw(ellipse(120, 160, 30, 30), RED, { outline: false });
    const disc = shapeOf(p.mask(), p.mask(), p.w, p.h);
    expect(disc.major).toBeGreaterThanOrEqual(60);
    expect(disc.major).toBeLessThanOrEqual(62);
    const q = picture();
    q.draw((x, y) => rect(-50, -6, 50, 6)((x - 120) * Math.cos(0.5) + (y - 160) * Math.sin(0.5), -(x - 120) * Math.sin(0.5) + (y - 160) * Math.cos(0.5)), RED, { outline: false });
    const rod = shapeOf(q.mask(), q.mask(), q.w, q.h);
    expect(rod.major).toBeGreaterThan(98);
    expect(rod.major).toBeLessThan(104);
    expect(rod.minor).toBeGreaterThan(11);
    expect(rod.minor).toBeLessThan(15);
  });

  it('picks the flat outline that fits', () => {
    const at = (f: (t: number) => number) => Array.from({ length: 12 }, (_, k) => f((k + 0.5) / 12));
    expect(outlineOf(at((t) => 1 - t))).toBe('triangle');
    expect(outlineOf(at(() => 1))).toBe('strip');
    expect(outlineOf(at((t) => 0.45 + 0.55 * t))).toBe('fan');
    expect(outlineOf(at((t) => Math.sin(Math.PI * t)))).toBe('leaf');
    expect(outlineOf(at((t) => Math.sqrt(1 - t * t)))).toBe('oval');
    // A drawn dewlap: wide where it hangs from the chin, narrowing to a point.
    const p = doll();
    p.draw(tri(100, 142, 140, 142, 120, 200), [156, 138, 106]);
    const mask = p.mask();
    const t = tracePart(p.img, mask, 120, 160)!;
    const r = measurePart('dewlap', p.img, mask, t, M, HEIGHT, { at: 'chin', count: 1 });
    expect(r.patch.outline).toBe('triangle');
  });

  it('counts the parts like the tapped one, mirrored ones included, and not the doll’s own arms', () => {
    const p = doll();
    p.draw(rect(70, 145, 84, 215), SKIN); // the doll's arms hang down
    p.draw(rect(156, 145, 170, 215), SKIN);
    p.draw(rect(20, 170, 84, 182), SKIN); // an extra pair held out
    p.draw(rect(156, 170, 220, 182), SKIN);
    const mask = p.mask();
    const t = tracePart(p.img, mask, 40, 176)!;
    const r = measurePart('limb', p.img, mask, t, M, HEIGHT, { at: 'sides', count: 2 });
    expect(r.patch.count).toBe(2);
    expect(r.patch.at).toBe('sides');
    expect(r.patch.lengthCm).toBeGreaterThan(5.6);
    expect(r.patch.lengthCm).toBeLessThan(7);
  });

  it('places horns, ears and spikes by where their base meets the doll', () => {
    expect(placeOf('horn', { x: 100, y: 45 }, M, 'head_top')).toBe('head_top');
    expect(placeOf('ear', { x: 52, y: 95 }, M, 'head_top')).toBe('head_sides');
    expect(placeOf('horn', { x: 120, y: 80 }, M, 'head_top')).toBe('forehead');
    expect(placeOf('spike', { x: 120, y: 142 }, M, 'back')).toBe('chin');
    expect(placeOf('spike', { x: 120, y: 190 }, M, 'back')).toBe('back');
    expect(placeOf('tail', { x: 120, y: 40 }, M, 'tail_spot')).toBe('tail_spot');
  });
});
