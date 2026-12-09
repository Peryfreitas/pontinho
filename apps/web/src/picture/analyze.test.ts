import { describe, expect, it } from 'vitest';
import { analyse, specFromAnalysis } from './toSpec';
import {
  autoMask, colours, coverage, decodeMask, encodeMask, flare, frameMask, guessRoles, hairBelowNeck, hexToLab, labToHex, measure,
  paintRegion, rgbToLab, toLab, type Img,
} from './analyze';

const C = {
  bg: [250, 250, 250], skin: [241, 210, 182], hair: [90, 50, 30], top: [200, 32, 42], bottom: [31, 47, 107],
  shoe: [29, 29, 31], line: [20, 20, 20],
} as const;
type RGB = readonly [number, number, number];

/** A front-view chibi on a plain background: wide oval head with a hair cap, red top, navy shorts, bare legs, black shoes. */
function chibi(opts: { skirt?: boolean; longHair?: boolean; transparent?: boolean; busy?: boolean } = {}): Img {
  const w = 200, h = 300;
  const data = new Uint8ClampedArray(w * h * 4);
  const put = (x: number, y: number, c: RGB, a = 255) => {
    const i = (y * w + x) * 4;
    data.set([c[0], c[1], c[2], a], i);
  };
  const blocks: RGB[] = [[60, 140, 60], [230, 200, 60], [120, 120, 200], [90, 160, 170], [200, 130, 200]];
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) put(x, y, opts.busy ? blocks[((x >> 4) * 7 + (y >> 4) * 3) % blocks.length] : C.bg, opts.transparent ? 0 : 255);
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      const head = ((x - 100) / 60) ** 2 + ((y - 70) / 50) ** 2 <= 1;
      if (opts.longHair && x >= 45 && x <= 155 && y >= 70 && y <= 170 && (x < 62 || x > 138)) put(x, y, C.hair);
      if (head) put(x, y, y < 45 ? C.hair : C.skin);
      if (y >= 120 && y < 200 && x >= 70 && x < 130) put(x, y, C.top);
      if (y >= 200 && y < 230) {
        const half = opts.skirt ? 30 + (y - 200) * 0.9 : 30;
        if (Math.abs(x - 100) < half) put(x, y, C.bottom);
      }
      if (y >= 230 && y < 280 && ((x >= 75 && x < 97) || (x >= 103 && x < 125))) put(x, y, C.skin);
      if (y >= 280 && y < 296 && ((x >= 72 && x < 98) || (x >= 102 && x < 128))) put(x, y, C.shoe);
    }
  return { width: w, height: h, data };
}

describe('colour conversions', () => {
  it('round-trips hex through Lab', () => {
    for (const hex of ['#c8202a', '#1f2f6b', '#f1d2b6', '#000000', '#ffffff']) expect(labToHex(...hexToLab(hex))).toBe(hex);
  });
  it('gives white L = 100 and black L = 0', () => {
    expect(rgbToLab(255, 255, 255)[0]).toBeCloseTo(100, 1);
    expect(rgbToLab(0, 0, 0)[0]).toBeCloseTo(0, 5);
  });
});

describe('cut-out', () => {
  it('separates a figure from a plain background', () => {
    const img = chibi();
    const { mask, method } = autoMask(img, toLab(img));
    expect(method).toBe('border');
    expect(mask[0]).toBe(0);
    expect(mask[70 * 200 + 100]).toBe(1); // face
    expect(mask[160 * 200 + 100]).toBe(1); // top
    expect(mask[250 * 200 + 100]).toBe(0); // between the legs
    expect(coverage(mask)).toBeGreaterThan(0.2);
    expect(coverage(mask)).toBeLessThan(0.4);
  });
  it('uses the transparency of a PNG cut-out', () => {
    const img = chibi({ transparent: true });
    const { mask, method } = autoMask(img, toLab(img));
    expect(method).toBe('alpha');
    expect(mask[70 * 200 + 100]).toBe(1);
    expect(mask[5]).toBe(0);
  });
  it('keeps everything when no background can be found', () => {
    const w = 40, h = 40, data = new Uint8ClampedArray(w * h * 4);
    for (let i = 0; i < w * h; i++) data.set([(i * 37) % 256, (i * 91) % 256, (i * 53) % 256, 255], i * 4);
    const img = { width: w, height: h, data };
    expect(autoMask(img, toLab(img)).method).toBe('none');
  });
  it('cuts a figure out of a busy background inside her frame', () => {
    const img = chibi({ busy: true });
    const lab = toLab(img);
    const mask = frameMask(lab, 200, 300, { x0: 30, y0: 10, x1: 170, y1: 299 });
    expect(mask[70 * 200 + 100]).toBe(1); // face
    expect(mask[30 * 200 + 100]).toBe(1); // hair
    expect(mask[160 * 200 + 100]).toBe(1); // top
    expect(mask[288 * 200 + 85]).toBe(1); // shoe
    expect(mask[250 * 200 + 100]).toBe(0); // between the legs
    expect(mask[160 * 200 + 40]).toBe(0); // beside the body, inside the frame
    expect(mask[5 * 200 + 5]).toBe(0); // outside the frame
    const m = measure(mask, 200, 300)!;
    expect(m.proportions).toBe('chibi');
    expect(m.legs).toBeGreaterThanOrEqual(226);
  });
  it('lets a tap erase or restore a patch of one colour', () => {
    const img = chibi();
    const lab = toLab(img);
    const { mask } = autoMask(img, lab);
    const erased = paintRegion(lab, 200, 300, mask, 100, 160, 0);
    expect(erased[160 * 200 + 100]).toBe(0);
    expect(erased[70 * 200 + 100]).toBe(1); // the face is another colour: untouched
    const back = paintRegion(lab, 200, 300, erased, 100, 160, 1);
    expect(back[160 * 200 + 100]).toBe(1);
  });
  it('saves and restores a mask exactly', () => {
    const img = chibi();
    const { mask } = autoMask(img, toLab(img));
    const d = decodeMask(encodeMask(mask, 200, 300));
    expect([d.w, d.h]).toEqual([200, 300]);
    expect(Array.from(d.mask)).toEqual(Array.from(mask));
  });
});

describe('measures', () => {
  const img = chibi();
  const lab = toLab(img);
  const { mask } = autoMask(img, lab);
  const m = measure(mask, 200, 300)!;
  it('finds the head, the neck and the legs', () => {
    expect(m.top).toBe(20);
    expect(m.bottom).toBe(295);
    expect(m.neckFound).toBe(true);
    expect(m.neck).toBeGreaterThanOrEqual(110);
    expect(m.neck).toBeLessThanOrEqual(122);
    expect(m.legs).toBeGreaterThanOrEqual(228);
    expect(m.legs).toBeLessThanOrEqual(232);
    expect(m.headW).toBeGreaterThanOrEqual(118);
  });
  it('calls a big wide head with a narrow body a wide-oval chibi', () => {
    expect(m.headShape).toBe('wide_oval');
    expect(m.ratio).toBeCloseTo(0.5, 1);
    expect(m.proportions).toBe('chibi');
  });
  it('follows her guide lines', () => {
    const g = measure(mask, 200, 300, { neck: 100, legs: null })!;
    expect(g.neck).toBe(100);
    expect(g.legs).toBeNull();
  });
  it('sees no flare on shorts and a flare on a skirt', () => {
    expect(flare(mask, 200, m)).toBeLessThan(1.1);
    const s = chibi({ skirt: true });
    const sm = autoMask(s, toLab(s)).mask;
    expect(flare(sm, 200, measure(sm, 200, 300)!)).toBeGreaterThan(1.2);
  });
});

describe('colours and parts', () => {
  const img = chibi();
  const lab = toLab(img);
  const { mask } = autoMask(img, lab);
  const m = measure(mask, 200, 300)!;
  const { swatches, index } = colours(lab, mask, 200, 300);
  const near = (i: number | undefined, c: RGB) => {
    expect(i).toBeDefined();
    const [L, a, b] = swatches[i!].lab;
    const [L2, a2, b2] = rgbToLab(c[0], c[1], c[2]);
    expect(Math.hypot(L - L2, a - a2, b - b2)).toBeLessThan(6);
  };
  it('finds the five colours, biggest first', () => {
    expect(swatches.length).toBe(5);
    expect(swatches[0].share).toBeGreaterThanOrEqual(swatches[1].share);
  });
  it('tells which colour is which part', () => {
    const r = guessRoles(index, 200, 300, m);
    near(r.hair, C.hair);
    near(r.skin, C.skin);
    near(r.top, C.top);
    near(r.bottom, C.bottom);
    near(r.legs, C.skin);
    near(r.shoes, C.shoe);
  });
  it('measures how far long hair falls below the neck', () => {
    const r = guessRoles(index, 200, 300, m);
    expect(hairBelowNeck(index, 200, m, r.hair!)).toBe(0);
    const long = chibi({ longHair: true });
    const ll = toLab(long);
    const lm = autoMask(long, ll).mask;
    const lme = measure(lm, 200, 300, { neck: 120 })!;
    const lc = colours(ll, lm, 200, 300);
    const lr = guessRoles(lc.index, 200, 300, lme);
    const share = hairBelowNeck(lc.index, 200, lme, lr.hair!);
    expect(share).toBeGreaterThan(0.15);
    expect(share).toBeLessThan(0.22);
  });
});

describe('from a picture to a character', () => {
  it('finds the chin under long hair, and builds a first character in the picture colours', () => {
    const img = chibi({ longHair: true, skirt: true });
    const lab = toLab(img);
    const { mask } = autoMask(img, lab);
    const a = analyse(img, lab, mask, {})!;
    expect(a.measures.neck).toBeGreaterThanOrEqual(112);
    expect(a.measures.neck).toBeLessThanOrEqual(124);
    expect(a.measures.proportions).toBe('chibi');
    const ch = specFromAnalysis(a, 25, { pt: 'Teste', en: 'Test' });
    const hex = (id: string) => a.palette.find((c) => c.id === id)!.hex;
    const near = (id: string, c: RGB) => {
      const [L, A, B] = rgbToLab(c[0], c[1], c[2]);
      const [L2, A2, B2] = rgbToLab(...(hex(id).match(/\w\w/g)!.map((x) => parseInt(x, 16)) as [number, number, number]));
      expect(Math.hypot(L - L2, A - A2, B - B2)).toBeLessThan(6);
    };
    near(ch.outfit.skin, C.skin);
    near(ch.outfit.top, C.top);
    near(ch.hair!.color, C.hair);
    expect(ch.hair!.lengthCm).toBeGreaterThan(3);
    expect(ch.garments.map((g) => g.type)).toEqual(['skirt']);
    expect(ch.headShape).toBe('wide_oval');
    expect(a.palette.every((c) => c.name.pt && c.name.en)).toBe(true);
  });
});
