/**
 * Constants of the ratio template (`dimsFromRatios`), in one place so they can be fitted to real patterns and compared
 * version against version (calibration study kept outside this repo). Ratios are gauge-free: they are anchored on the head's widest round,
 * the one number that turns a height into stitches. Her chibi template (`dimsFromTemplate`) does not use them.
 */
import type { YarnClass } from './types';

export interface Calibration {
  id: string;
  /** Share of the doll's height taken by the head, and a wide-oval head's width ÷ height. */
  headShare: number;
  wideOvalAspect: number;
  /** Gauge: cm per round, per mm of hook, for each yarn class; stitch width ÷ stitch height. */
  rowCmPerHookMm: Record<YarnClass, number>;
  widthToHeight: number;
  /** Body widest round ÷ head widest round. */
  bodyToHead: number;
  /** Leg tube ÷ body widest round; chain bridge between the legs ÷ body widest round. */
  legToBody: number;
  bridgeToBody: number;
  /** Foot (widest round of the shoe) ÷ leg tube. */
  footToLeg: number;
  /** Arm tube ÷ leg tube, and how many stitches wider the hand is than the arm. */
  armToLeg: number;
  handPlus: number;
  /** Neck ÷ body widest round. */
  neckToBody: number;
  /** Head rounds kept at the widest count, per increase round (round head; the wide oval keeps `wideOvalPlain` of them). */
  headPlainPerInc: number;
  wideOvalPlain: number;
  /** Total rounds of the body, of one leg and of one arm, per stitch of the head's widest round. */
  bodyRowsPerHead: number;
  legRowsPerHead: number;
  armRowsPerHead: number;
  /** Eyes: row as a share of the head's rounds from the crown; gap as a share of the widest round. */
  eyeLineFromTop: number;
  eyeGapShare: number;
  /** Safety-eye size ≈ eyeA · headMax^eyeB mm, then the nearest stock size. */
  eyeA: number;
  eyeB: number;
}

/** Starting point of a fit: v0's gauge and eye placement, rough v0-like proportions. Not used by the app. */
export const V0_LIKE: Calibration = {
  id: 'v0-like',
  headShare: 0.36,
  wideOvalAspect: 1.22,
  rowCmPerHookMm: { fine_cotton: 0.12, amigurumi: 0.15, worsted: 0.137, chenille: 0.21 },
  widthToHeight: 1.05,
  bodyToHead: 1 / 1.9,
  legToBody: 0.35,
  bridgeToBody: 0.07,
  footToLeg: 1.9,
  armToLeg: 0.6,
  handPlus: 2,
  neckToBody: 0.38,
  headPlainPerInc: 1.1,
  wideOvalPlain: 0.8,
  bodyRowsPerHead: 0.42,
  legRowsPerHead: 0.6,
  armRowsPerHead: 0.4,
  eyeLineFromTop: 0.58,
  eyeGapShare: 0.17,
  eyeA: 0.55,
  eyeB: 0.85,
};

/**
 * Classic-doll proportions, fitted on the classic dolls among the training records of a calibration study on free web
 * doll patterns (kept outside this repo) and scored on held-out dolls. Physical gauge and eye placement are v0's.
 */
export const CLASSIC: Calibration = {
  id: 'classic',
  headShare: 0.2308,
  wideOvalAspect: 1.22,
  rowCmPerHookMm: { fine_cotton: 0.12, amigurumi: 0.15, worsted: 0.137, chenille: 0.21 },
  widthToHeight: 1.05,
  bodyToHead: 0.7916,
  legToBody: 0.375,
  bridgeToBody: 0.07,
  footToLeg: 1,
  armToLeg: 0.6667,
  handPlus: 2,
  neckToBody: 0.38,
  headPlainPerInc: 1.14,
  wideOvalPlain: 0.8,
  bodyRowsPerHead: 0.5031,
  legRowsPerHead: 0.42,
  armRowsPerHead: 0.361,
  eyeLineFromTop: 0.58,
  eyeGapShare: 0.17,
  eyeA: 1.2787,
  eyeB: 0.5147,
};
