/**
 * Gauge model: how big one single-crochet stitch is for a yarn × hook.
 * Seeded from the library's calibration (analysis §8):
 *   ≈0.21 cm/round at 1.75 mm fine cotton · 0.26 at 2 mm cotton · 0.29–0.40 at 2–2.5 mm amigurumi yarn ·
 *   0.41 at 3 mm worsted · 0.8–0.9 at 4 mm chenille; stitch width ≈ height (≈ 0.40 × 0.40 cm in one of her patterns).
 * Her own calibration disc replaces these numbers.
 */
import type { Gauge, StitchStyle, YarnClass } from './types';
import type { GaugeInput } from './spec';
import type { Calibration } from './calibration';

const ROW_CM_PER_HOOK_MM: Record<YarnClass, number> = {
  fine_cotton: 0.12,
  amigurumi: 0.15,
  worsted: 0.137,
  chenille: 0.21,
};

/** Typical metres per gram for each yarn class. */
const METERS_PER_GRAM: Record<YarnClass, number> = {
  fine_cotton: 3.4,
  amigurumi: 2.0,
  worsted: 1.8,
  chenille: 1.1,
};

/** Stitch width ÷ stitch height for tight amigurumi single crochet. */
const WIDTH_TO_HEIGHT = 1.05;

export const DEFAULT_GAUGE: GaugeInput = { yarn: 'amigurumi', hookMm: 2.0 };

/**
 * Size of one stitch of each style, relative to the standard sc (ponto V), width × height.
 * Evidence (searched 2026-12-09) is thin: one controlled comparison (the same 12-round ball, yarn and hook, measured to
 * ¼ inch, cbfiberworks.com 2024) found X falso the same size as ponto V within that resolution, and X verdadeiro
 * about 20 % narrower and 17 % shorter. Other sources only say yarn-under stitches are "slightly smaller".
 * Her measured sample (calibration disc) replaces these factors.
 */
export const STITCH_SIZE: Readonly<Record<StitchStyle, { width: number; height: number }>> = {
  v: { width: 1, height: 1 },
  x_false: { width: 1, height: 1 },
  x_true: { width: 0.8, height: 0.83 },
};


const r3 = (x: number) => Math.round(x * 1000) / 1000;

/** The physical gauge (v0's constants), unless a calibration under study brings its own. */
export const V0_ROW_CM_PER_HOOK_MM: Readonly<Record<YarnClass, number>> = ROW_CM_PER_HOOK_MM;

export function makeGauge(input: GaugeInput = DEFAULT_GAUGE, cal?: Pick<Calibration, 'rowCmPerHookMm' | 'widthToHeight'>): Gauge {
  const f = STITCH_SIZE[input.stitch ?? 'v'];
  const row = (cal?.rowCmPerHookMm ?? ROW_CM_PER_HOOK_MM)[input.yarn] * input.hookMm;
  const rowCm = input.rowCm ?? r3(row * f.height);
  const stitchCm = input.stitchCm ?? r3(row * (cal?.widthToHeight ?? WIDTH_TO_HEIGHT) * f.width);
  if (!(rowCm > 0 && stitchCm > 0)) throw new RangeError('gauge must be positive');
  const g: Gauge = { yarn: input.yarn, hookMm: input.hookMm, rowCm, stitchCm, metersPerGram: METERS_PER_GRAM[input.yarn] };
  return input.stitch ? { ...g, stitch: input.stitch } : g;
}

/** Same yarn with another hook (garments use the doll's hook + 0.75 mm). */
export function gaugeForHook(g: Gauge, hookMm: number): Gauge {
  const f = hookMm / g.hookMm;
  return { ...g, hookMm, rowCm: r3(g.rowCm * f), stitchCm: r3(g.stitchCm * f) };
}

/**
 * Calibration disc: she crochets a flat disc (MR 6, +6 per round) of `rounds` rounds,
 * ending with `lastCount` stitches, and measures its diameter.
 * Each round adds one row height to the radius; the last round's length is lastCount stitches.
 */
export function gaugeFromDisc(yarn: YarnClass, hookMm: number, rounds: number, lastCount: number, diameterCm: number, stitch?: StitchStyle): Gauge {
  const rowCm = diameterCm / 2 / rounds;
  const stitchCm = (Math.PI * diameterCm) / lastCount;
  return makeGauge({ yarn, hookMm, rowCm: r3(rowCm), stitchCm: r3(stitchCm), stitch });
}

/** Yarn used by one single crochet, cm (≈ 9 × stitch height for tight amigurumi work). */
export function yarnPerStitchCm(g: Gauge): number {
  return 9 * g.rowCm;
}
