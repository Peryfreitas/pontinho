import { describe, expect, it } from 'vitest';
import { HELPER_IDS, HELPERS } from './catalog';
import { scoreKinds } from './kinds';
import { PROMPTS } from './prompts';
import table from './kinds.json';
import { growInto, joinCut, pickGuess } from './use';

const bits = (s: string) => Uint8Array.from(s.replace(/\s/g, ''), (c) => (c === '#' ? 1 : 0));

describe('the helpers’ cut-out, joined with the current one', () => {
  it('keeps what the model is sure of, and what both call the character', () => {
    const matte = Uint8Array.from([255, 250, 200, 40, 10, 0]);
    const current = Uint8Array.from([0, 0, 1, 1, 1, 0]);
    expect([...joinCut(matte, current)]).toEqual([1, 1, 1, 1, 0, 0]);
  });
});

describe('a tap with the tracing helper', () => {
  // A 4 × 3 picture: a red part (columns 0–1), a blue neighbour (column 2–3); colour space c, three values a pixel.
  const red = [200, 30, 30], blue = [30, 30, 200];
  const c = Array.from({ length: 12 }, (_, p) => (p % 4 < 2 ? red : blue)).flat();
  const colour = bits('#... #... ....');
  it('grows the colour tracing into the model’s guess, through the part’s own colour only', () => {
    const model = bits('###. ###. ###.');
    expect([...growInto(colour, model, c)!]).toEqual([...bits('##.. ##.. ##..')]);
  });
  it('takes either one when the other found nothing', () => {
    expect(growInto(null, colour, c)).toBe(colour);
    expect(growInto(colour, null, c)).toBe(colour);
    expect(growInto(null, null, c)).toBeNull();
  });
  it('chooses the likeliest guess that is a part, not the whole character', () => {
    const character = new Uint8Array(100).fill(1);
    const part = new Uint8Array(100).fill(0, 0, 100).fill(1, 0, 20);
    const tiny = new Uint8Array(100).fill(1, 0, 3);
    const guesses = [
      { score: 0.99, mask: character },
      { score: 0.9, mask: part },
      { score: 0.95, mask: tiny },
    ];
    expect(pickGuess(guesses, character)).toEqual(part);
    expect(pickGuess([{ score: 0.9, mask: character }], character)).toBeNull();
  });
});

describe('what is it?', () => {
  it('has a description embedding for every prompt, and scores every body plan once', () => {
    expect(table.n).toBe(PROMPTS.length);
    const image = Array.from({ length: table.dims }, (_, i) => Math.sin(i));
    const s = scoreKinds(image);
    expect(new Set(s.map((x) => x.plan)).size).toBe(new Set(PROMPTS.map(([p]) => p)).size);
    expect(s.reduce((t, x) => t + x.p, 0)).toBeCloseTo(1, 5);
    expect(s[0].p).toBeGreaterThanOrEqual(s[s.length - 1].p);
  });
  it('lists every helper with its files, size and licence', () => {
    for (const h of HELPER_IDS) {
      expect(HELPERS[h].files.some((f) => f.endsWith('.onnx'))).toBe(true);
      expect(HELPERS[h].mb).toBeGreaterThan(0);
      expect(HELPERS[h].licence).toBeTruthy();
    }
  });
});
