import { describe, expect, it } from 'vitest';
import { analyse, isShadeOf, specFromAnalysis } from './toSpec';
import {
  autoMask, colours, coverage, decodeMask, encodeMask, flare, frameMask, guessRoles, hairBelowNeck, hexToLab, labToHex, measure,
  paintRegion, rgbToLab, toLab, type Img,
} from './analyze';

const C = {
  bg: [250, 250, 250], skin: [241, 210, 182], hair: [90, 50, 30], top: [200, 32, 42], bottom: [31, 47, 107],
  shoe: [29, 29, 31], line: [20, 20, 20],
} as const;
type RGB = readonly [number, number, number];

/**
 * A front-view chibi on a plain background: wide oval head with a hair cap, red top, navy shorts, bare legs, black shoes.
 * Options add the traps found by the picture scorecard: touching feet (background trapped between the legs), white eyes
 * (background-coloured but part of the face), a brim hat, glasses.
 */
function chibi(opts: { skirt?: boolean; longHair?: boolean; transparent?: boolean; busy?: boolean; feetTogether?: boolean; eyeWhites?: boolean; brim?: boolean; glasses?: boolean } = {}): Img {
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
      if (y >= 280 && y < 296 && ((x >= 72 && x < 98) || (x >= 102 && x < 128) || (opts.feetTogether && x >= 72 && x < 128))) put(x, y, C.shoe);
      if (opts.eyeWhites && (((x - 80) / 8) ** 2 + ((y - 75) / 6) ** 2 <= 1 || ((x - 120) / 8) ** 2 + ((y - 75) / 6) ** 2 <= 1)) put(x, y, Math.abs(x - 80) <= 2 || Math.abs(x - 120) <= 2 ? C.line : C.bg);
      if (opts.brim && ((y >= 38 && y < 45 && x >= 25 && x < 175) || (y >= 10 && y < 38 && x >= 62 && x < 138))) put(x, y, [200, 180, 110]);
      if (opts.glasses && y >= 66 && y < 72 && x >= 50 && x < 150) put(x, y, C.line);
    }
  return { width: w, height: h, data };
}

/** A bigger picture with copies of another placed in it (two characters; a character small in the picture). */
function place(src: Img, w: number, h: number, at: [number, number][]): Img {
  const data = new Uint8ClampedArray(w * h * 4);
  for (let i = 0; i < w * h; i++) data.set([C.bg[0], C.bg[1], C.bg[2], 255], i * 4);
  for (const [ox, oy] of at)
    for (let y = 0; y < src.height; y++)
      for (let x = 0; x < src.width; x++) {
        const i = (y * src.width + x) * 4;
        if (src.data[i] === C.bg[0] && src.data[i + 1] === C.bg[1] && src.data[i + 2] === C.bg[2]) continue;
        data.set(src.data.subarray(i, i + 4), ((oy + y) * w + ox + x) * 4);
      }
  return { width: w, height: h, data };
}

/** An animal on four legs, side view. */
function fourLegs(): Img {
  const w = 300, h = 200, data = new Uint8ClampedArray(w * h * 4);
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      const body = ((x - 150) / 90) ** 2 + ((y - 90) / 45) ** 2 <= 1;
      const head = (x - 60) ** 2 + (y - 60) ** 2 <= 900;
      const leg = y >= 110 && y < 180 && [80, 110, 180, 210].some((l) => x >= l && x < l + 16);
      data.set(body || head || leg ? [150, 100, 60, 255] : [C.bg[0], C.bg[1], C.bg[2], 255], (y * w + x) * 4);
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

describe('reading traps found by the picture scorecard', () => {
  const read = (img: Img) => {
    const lab = toLab(img);
    const { mask } = autoMask(img, lab);
    return { mask, a: analyse(img, lab, mask, {})! };
  };
  it('drops the background trapped between touching feet, so the legs are found', () => {
    const { mask, a } = read(chibi({ feetTogether: true }));
    expect(mask[250 * 200 + 100]).toBe(0); // between the legs, closed in by the shoes
    expect(mask[288 * 200 + 100]).toBe(1); // the shoes themselves
    expect(a.measures.legs).toBeGreaterThanOrEqual(228);
    expect(a.measures.legs).toBeLessThanOrEqual(232);
    const near = (i: number | undefined, c: RGB) => {
      const [L, A, B] = a.swatches[i!].lab, [L2, A2, B2] = rgbToLab(c[0], c[1], c[2]);
      expect(Math.hypot(L - L2, A - A2, B - B2)).toBeLessThan(6);
    };
    near(a.roles.bottom, C.bottom);
    near(a.roles.legs, C.skin);
  });
  it('keeps white eyes, though they are the background colour', () => {
    const { mask } = read(chibi({ eyeWhites: true, feetTogether: true }));
    expect(mask[75 * 200 + 76]).toBe(1);
    expect(mask[75 * 200 + 124]).toBe(1);
  });
  it('does not take a hat brim for the head', () => {
    const { a } = read(chibi({ brim: true }));
    expect(a.measures.neck).toBeGreaterThanOrEqual(110);
    expect(a.measures.neck).toBeLessThanOrEqual(124);
    expect(a.measures.headShape).toBe('wide_oval');
    expect(a.measures.proportions).toBe('chibi');
  });
  it('does not end the head at glasses', () => {
    const { a } = read(chibi({ glasses: true }));
    expect(a.measures.neck).toBeGreaterThanOrEqual(110);
    expect(a.measures.neck).toBeLessThanOrEqual(124);
  });
  it('gives no skirt to shorts, and no warning to a plain doll', () => {
    const { a } = read(chibi({ feetTogether: true }));
    expect(specFromAnalysis(a, 25, { pt: 'T', en: 'T' }).garments).toEqual([]);
    expect(a.warnings).toEqual([]);
  });
  it('warns when it is not a standing doll, two characters, cut off or small', () => {
    const codes = (img: Img) => read(img).a.warnings.map((x) => x.code);
    expect(codes(fourLegs())).toContain('not_standing_doll');
    expect(codes(place(chibi(), 420, 300, [[0, 0], [210, 0]]))).toEqual(['two_characters']);
    const c = chibi();
    expect(codes({ width: 200, height: 265, data: c.data.slice(0, 200 * 265 * 4) })).toContain('touches_edge');
    expect(codes(place(chibi(), 700, 1000, [[250, 350]]))).toContain('small');
  });
});

describe('reading a picture for the other body plans', () => {
  const near = (a: ReturnType<typeof analyse>, id: string, c: RGB) => {
    const hex = a!.palette.find((x) => x.id === id)?.hex;
    expect(hex, id).toBeDefined();
    const [L, A, B] = rgbToLab(c[0], c[1], c[2]);
    const [L2, A2, B2] = rgbToLab(...(hex!.match(/\w\w/g)!.map((x) => parseInt(x, 16)) as [number, number, number]));
    expect(Math.hypot(L - L2, A - A2, B - B2)).toBeLessThan(6);
  };
  const draw = (w: number, h: number, paint: (x: number, y: number) => RGB | null): Img => {
    const data = new Uint8ClampedArray(w * h * 4);
    for (let y = 0; y < h; y++)
      for (let x = 0; x < w; x++) data.set([...(paint(x, y) ?? C.bg), 255], (y * w + x) * 4);
    return { width: w, height: h, data };
  };

  it('reads a four-legged animal from the side: head, body, legs and paws', () => {
    const K = { head: [230, 140, 40], body: [120, 70, 40], legs: [210, 180, 130], paws: [70, 70, 75] } as const;
    const img = draw(300, 210, (x, y) => {
      if (((x - 80) / 45) ** 2 + ((y - 52) / 42) ** 2 <= 1) return K.head;
      if (((x - 170) / 100) ** 2 + ((y - 112) / 38) ** 2 <= 1) return K.body;
      const leg = [95, 125, 200, 230].some((x0) => x >= x0 && x < x0 + 20);
      if (leg && y >= 140 && y < 186) return K.legs;
      if (leg && y >= 186 && y < 198) return K.paws;
      return null;
    });
    const lab = toLab(img);
    const a = analyse(img, lab, autoMask(img, lab).mask, {})!;
    const ch = specFromAnalysis(a, 20, { pt: 'T', en: 'T' }, 'four_legs');
    expect(ch.template).toBe('four_legs');
    near(a, ch.outfit.skin, K.head);
    near(a, ch.outfit.top, K.body);
    near(a, ch.outfit.legs, K.legs);
    near(a, ch.outfit.shoes, K.paws);
    expect(ch.hair).toBeUndefined();
    expect(ch.garments).toEqual([]);
  });

  it('reads a mermaid: the doll’s head and torso, then the tail and the fin', () => {
    const K = { tail: [40, 160, 150], fin: [230, 120, 170] } as const;
    const doll = chibi();
    const img = draw(200, 300, (x, y) => {
      if (y < 200) {
        const i = (y * 200 + x) * 4;
        const c: RGB = [doll.data[i], doll.data[i + 1], doll.data[i + 2]];
        return c[0] === C.bg[0] && c[1] === C.bg[1] && c[2] === C.bg[2] ? null : c;
      }
      if (y < 276 && Math.abs(x - 100) < 30 - (y - 200) * 0.25) return K.tail;
      if (y >= 276 && y < 296 && Math.abs(x - 100) < 12 + (y - 276) * 1.5) return K.fin;
      return null;
    });
    const lab = toLab(img);
    const a = analyse(img, lab, autoMask(img, lab).mask, {})!;
    const ch = specFromAnalysis(a, 25, { pt: 'T', en: 'T' }, 'half_fish');
    near(a, ch.outfit.skin, C.skin);
    near(a, ch.outfit.top, C.top);
    near(a, ch.outfit.bottom, K.tail);
    near(a, ch.outfit.shoes, K.fin);
    near(a, ch.hair!.color, C.hair);
  });
  const read = (img: Img, plan: 'flat_piece' | 'band' | 'container') => {
    const lab = toLab(img);
    const a = analyse(img, lab, autoMask(img, lab).mask, {})!;
    return { a, o: specFromAnalysis(a, 25, { pt: 'T', en: 'T' }, plan).object! };
  };

  it('reads a round coaster: rings from the centre out, petals and all', () => {
    const K = { mid: [235, 190, 40], ring: [230, 120, 40], petals: [40, 150, 150] } as const;
    const img = draw(300, 300, (x, y) => {
      const r = Math.hypot(x - 150, y - 150);
      const t = Math.atan2(y - 150, x - 150);
      if (r <= 40) return K.mid;
      if (r <= 85) return K.ring;
      if (r <= 110 + 25 * Math.cos(8 * t)) return K.petals;
      return null;
    });
    const { a, o } = read(img, 'flat_piece');
    expect(o.shape).toBe('round');
    expect(o.stripes).toHaveLength(3);
    near(a, o.stripes[0].color, K.mid);
    near(a, o.stripes[1].color, K.ring);
    near(a, o.stripes[2].color, K.petals);
    expect(o.stripes[2].share).toBeGreaterThan(o.stripes[0].share);
  });

  it('reads an oval mat with an edge in another colour', () => {
    const K = { mat: [120, 90, 170], edge: [245, 225, 120] } as const;
    const img = draw(320, 220, (x, y) => {
      const r = Math.hypot((x - 160) / 140, (y - 110) / 85);
      return r <= 0.88 ? K.mat : r <= 1 ? K.edge : null;
    });
    const { a, o } = read(img, 'flat_piece');
    expect(o.shape).toBe('oval');
    expect(o.lengthCm).toBe(30);
    expect(Math.abs(o.widthCm - 18.2)).toBeLessThanOrEqual(0.5);
    expect(o.stripes.map((s) => s.color)).toHaveLength(2);
    near(a, o.stripes[1].color, K.edge);
  });

  it('reads a striped rug with fringe: a rectangle, its stripes along the rows, the fringe left out of its size', () => {
    const K = { rug: [235, 220, 190], stripe: [190, 40, 50] } as const;
    const img = draw(260, 320, (x, y) => {
      if (x < 30 || x >= 230) return null;
      if (y >= 30 && y < 290) return (y >= 90 && y < 110) || (y >= 210 && y < 230) ? K.stripe : K.rug;
      if ((y >= 10 && y < 30) || (y >= 290 && y < 310)) return (x - 30) % 8 < 3 ? K.rug : null;
      return null;
    });
    const { a, o } = read(img, 'flat_piece');
    expect(o.shape).toBe('rect');
    expect(o.lengthCm).toBe(30);
    expect(o.widthCm).toBeCloseTo(23, 0);
    expect(o.fringe).toBeDefined();
    expect(o.fringe!.lengthCm).toBeGreaterThanOrEqual(2);
    expect(o.stripes).toHaveLength(5);
    near(a, o.stripes[0].color, K.rug);
    near(a, o.stripes[1].color, K.stripe);
  });

  it('reads a basket from the side: its taper, two side handles, its stripes from the bottom up', () => {
    const K = { basket: [217, 193, 154], band: [31, 107, 58] } as const;
    // Rim 160 px wide at y 40, base 120 px wide at y 200; two stripes; C-shaped loops out of the sides below the rim.
    const img = draw(300, 240, (x, y) => {
      if (y >= 40 && y < 200) {
        const half = 80 - (y - 40) * 0.125;
        if (Math.abs(x - 150) < half) return (y >= 60 && y < 75) || (y >= 120 && y < 135) ? K.band : K.basket;
      }
      for (const cx of [70, 230]) {
        const r = Math.hypot((x - cx) / 28, (y - 85) / 25);
        if (r <= 1 && r >= 0.55 && Math.abs(x - 150) >= 70) return K.basket;
      }
      return null;
    });
    const { a, o } = read(img, 'container');
    expect(o.handles).toBe('sides');
    expect(o.topCm).toBe(12);
    // 160 px across the rim, 120 px across the base, 160 px tall.
    expect(o.widthCm).toBe(9);
    expect(o.heightCm).toBe(12);
    expect(o.stripes.map((s) => s.color)).toHaveLength(5);
    near(a, o.stripes[0].color, K.basket);
    near(a, o.stripes[1].color, K.band);
    expect(o.edge).toBeUndefined();
  });

  it('reads a pot with a handle over the top and a rim in another colour; a bowl is not taken for handles', () => {
    const K = { pot: [200, 100, 60], rim: [40, 60, 120] } as const;
    const img = draw(260, 260, (x, y) => {
      if (y >= 90 && y < 240 && Math.abs(x - 130) < 70) return y < 99 ? K.rim : K.pot;
      const r = Math.hypot((x - 130) / 70, (y - 90) / 70);
      if (y < 90 && r <= 1 && r >= 0.86) return K.rim;
      return null;
    });
    const { a, o } = read(img, 'container');
    expect(o.handles).toBe('top');
    expect(o.topCm).toBeUndefined();
    expect(o.stripes).toHaveLength(1);
    near(a, o.stripes[0].color, K.pot);
    near(a, o.edge!, K.rim);
    const bowl = draw(260, 200, (x, y) => (y >= 40 && y < 180 && Math.abs(x - 130) < 50 + ((180 - y) / 140) ** 2 * 70 ? K.pot : null));
    expect(read(bowl, 'container').o.handles).toBe('none');
  });

  it('builds a free body from pieces: a cactus in its pot, a snowman’s two balls, one blob', () => {
    const K = { cactus: [58, 166, 85], pot: [200, 100, 60], snow: [245, 245, 245], blob: [150, 90, 200] } as const;
    const bg: RGB = [190, 215, 235];
    const free = (img: Img) => {
      const lab = toLab(img);
      const a = analyse(img, lab, autoMask(img, lab).mask, {})!;
      return { a, ch: specFromAnalysis(a, 25, { pt: 'T', en: 'T' }, 'free') };
    };
    // A rounded green column in a terracotta pot that widens to the top; an arm out of the side.
    const cactus = draw(240, 320, (x, y) => {
      if (y >= 210 && y < 300 && Math.abs(x - 120) < 45 + (300 - y) * 0.15) return K.pot;
      const col = Math.abs(x - 120) < 30 && y >= 40 && y < 210 && (y >= 70 || Math.hypot(x - 120, y - 70) <= 30);
      if (col || (y >= 110 && y < 125 && x >= 150 && x < 180) || (x >= 170 && x < 185 && y >= 80 && y < 125)) return K.cactus;
      return bg;
    });
    const c = free(cactus);
    expect(c.ch.template).toBe('free');
    const [pot, plant] = c.ch.pieces!;
    expect(c.ch.pieces).toHaveLength(2);
    expect(pot.shape).toBe('cylinder');
    expect(pot.open).toBe(true);
    expect(pot.topCm).toBeGreaterThan(pot.widthCm);
    near(c.a, pot.stripes[0].color, K.pot);
    expect(plant.shape).toBe('tube');
    expect(plant.on).toBe(pot.id);
    expect(plant.eyes).toBe(true);
    near(c.a, plant.stripes[0].color, K.cactus);
    // Two balls of one colour, split at the neck.
    const snow = free(draw(240, 320, (x, y) => (Math.hypot(x - 120, y - 220) <= 80 || Math.hypot(x - 120, y - 90) <= 52 ? K.snow : bg)));
    expect(snow.ch.pieces!.map((p) => p.shape)).toEqual(['ball', 'ball']);
    expect(snow.ch.pieces![0].widthCm).toBeGreaterThan(snow.ch.pieces![1].widthCm);
    const blob = free(draw(240, 320, (x, y) => (Math.hypot((x - 120) / 70, (y - 170) / 110) <= 1 ? K.blob : bg)));
    expect(blob.ch.pieces!.map((p) => p.shape)).toEqual(['egg']);
    expect(blob.ch.pieces![0].eyes).toBe(true);
  });

  it('takes a stripe’s shaded side for the same colour, but not a grey on white or a different colour', () => {
    expect(isShadeOf([60, 2, 38], [80, 2, 48])).toBe(true); // tan under yellow
    expect(isShadeOf([42, -25, -1], [58, -35, -1])).toBe(true); // dark teal under teal
    expect(isShadeOf([71, 0, 0], [96, 0, 0])).toBe(false); // grey on white
    expect(isShadeOf([45, 53, 39], [91, -1, 11])).toBe(false); // red on cream
    expect(isShadeOf([80, 2, 48], [60, 2, 38])).toBe(false); // lighter, not a shade
  });

  it('reads a mug sleeve: open for the handle, the mug’s own colour left out, matching rims as its edge', () => {
    const K = { mug: [250, 250, 250], sleeve: [40, 140, 150], rim: [235, 190, 40] } as const;
    const bg: RGB = [180, 150, 120];
    const img = draw(300, 260, (x, y) => {
      const body = x >= 60 && x < 220 && y >= 20 && y < 240;
      if (body) return y >= 80 && y < 200 ? (y < 92 || y >= 188 ? K.rim : K.sleeve) : K.mug;
      const handle = Math.hypot((x - 220) / 45, (y - 130) / 60);
      if (x >= 220 && handle <= 1 && handle >= 0.6) return K.mug;
      return bg;
    });
    const { a, o } = read(img, 'band');
    expect(o.opening).toBe('handle');
    expect(o.stripes).toHaveLength(1);
    near(a, o.stripes[0].color, K.sleeve);
    near(a, o.edge!, K.rim);
    // 120 px of band on a 160 px wide mug: 8 cm across, 6 cm tall.
    expect(o.lengthCm).toBe(6);
    expect(o.topCm).toBeUndefined();
  });
});
