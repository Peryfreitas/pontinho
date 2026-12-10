/**
 * Shared dimensions of a project: the key stitch counts every recipe is generated against.
 * They come either from the standing-chibi template at a chosen height, or from her own base doll.
 */
import type { Base, Dims, Gauge } from './types';
import type { BeastSpec } from './spec';
import { makeGauge } from './gauge';
import { clamp, decreaseTo, eyeSizeFor, eyeSizeFromCurve, halfPerimeter, increaseTo, round6, roundEven } from './geometry';
import type { Calibration } from './calibration';

/** Proportions of her standing chibi (from her finished dolls: head ≈ ⅓ of the height, wide oval head). */
export const STANDING_CHIBI = {
  headShare: 0.36,
  torsoShare: 0.25,
  legShare: 0.39,
  wideOvalAspect: 1.22,
  headToBodyCircumference: 1.9,
  neckToBody: 0.38,
  eyeLineFromTop: 0.58,
  eyeGapShare: 0.17,
};

/** Rows of a socket head: increases, plain rounds, decreases to the neck opening. */
function headRows(max: number, neck: number, totalArcRows: number) {
  const incRows = max / 6;
  const decRows = decreaseTo(max, neck).length;
  const plainRows = Math.max(2, totalArcRows - incRows - decRows);
  return { incRows, plainRows, rows: incRows + plainRows + decRows };
}

function eyes(max: number, incRows: number, plainRows: number, rows: number, eyeRows?: [number, number], eyeGap?: number) {
  const e = eyeRows?.[0] ?? clamp(Math.round(rows * STANDING_CHIBI.eyeLineFromTop), incRows + 1, incRows + plainRows - 1);
  return {
    eyeRows: (eyeRows ?? [e, e + 1]) as [number, number],
    eyeGap: eyeGap ?? Math.max(4, Math.round(max * STANDING_CHIBI.eyeGapShare)),
    eyeMm: eyeSizeFor(max, 1),
  };
}

/** Her standing chibi (the default): unchanged since the first version — the web data had too few chibi dolls to beat it. */
export function dimsFromTemplate(heightCm: number, gauge: Gauge, headShape: 'round' | 'wide_oval'): Dims {
  const P = STANDING_CHIBI;
  const g = gauge;
  // Head (front view: width × height); the round's circumference follows the width.
  const hHead = P.headShare * heightCm;
  const wHead = headShape === 'wide_oval' ? P.wideOvalAspect * hHead : hHead;
  const headMax = Math.max(24, round6((Math.PI * wHead) / g.stitchCm));
  // Body
  const bodyMax = Math.max(18, round6(headMax / P.headToBodyCircumference));
  const bodyStart = bodyMax >= 30 ? bodyMax - 6 : bodyMax;
  const bridge = Math.max(2, Math.round(bodyStart * 0.08));
  const legSts = bodyStart / 2 - bridge;
  const neck = Math.max(8, roundEven(bodyMax * P.neckToBody));
  const neckRows = Math.max(2, Math.round(0.9 / g.rowCm));
  const torsoRows = Math.max(8, Math.round((P.torsoShare * heightCm) / g.rowCm));
  const growRows = Math.ceil((bodyMax - bodyStart) / 6);
  const shoulderRows = decreaseTo(bodyMax, neck).length;
  const plainBody = Math.max(3, torsoRows - growRows - shoulderRows - neckRows);
  const bodyRows = growRows + plainBody + shoulderRows + neckRows;
  // Head rows: pole-to-pole arc minus the neck opening.
  const rNeck = (neck * g.stitchCm) / (2 * Math.PI);
  const arcRows = Math.round((halfPerimeter(wHead / 2, hHead / 2) - rNeck) / g.rowCm);
  const hr = headRows(headMax, neck, arcRows);
  // Legs and feet
  const foot = round6(Math.max(legSts * 1.9, legSts + 6));
  const footRows = Math.max(2, Math.round(0.9 / g.rowCm));
  const footHeightCm = (foot / 6 > 0 ? 1 : 0) * g.rowCm * (footRows + 3);
  const legRows = Math.max(6, Math.round((P.legShare * heightCm - footHeightCm) / g.rowCm));
  // Arms
  const armSts = Math.max(6, roundEven(legSts * 0.6));
  const hand = armSts + 2;
  const handRows = Math.max(2, Math.round(0.8 / g.rowCm));
  const armRows = Math.max(6, Math.round((0.85 * P.torsoShare * heightCm) / g.rowCm) - handRows - 2);

  return {
    source: 'template',
    heightCm,
    gauge: g,
    head: { shape: headShape, max: headMax, incRows: hr.incRows, plainRows: hr.plainRows, neck, rows: hr.rows, ...eyes(headMax, hr.incRows, hr.plainRows, hr.rows) },
    body: {
      start: bodyStart,
      max: bodyMax,
      rows: bodyRows,
      neck,
      neckRows,
      waistRow: growRows + Math.max(2, Math.round(plainBody * 0.42)),
      armRow: growRows + plainBody,
    },
    arm: { sts: armSts, rows: armRows, hand, handRows, attach: 'joined' },
    leg: { sts: legSts, rows: legRows, foot, footRows, bridge, join: 'joined', standing: true },
  };
}

/** A round body with feet: the ball's share of the height (the feet show below it) and where its face sits. */
export const ROUND_FEET = { ballShare: 0.88, wideOvalAspect: 1.15, eyeLineFromTop: 0.42, footShare: 0.16, armShare: 0.12, armLength: 0.24 };

/**
 * Round body with feet: one closed ball for head and body (its face a little above the middle), two short feet
 * sewn under it and two little arms on its sides. The doll's body numbers are kept for reference only.
 */
export function dimsForRound(heightCm: number, gauge: Gauge, shape: 'round' | 'wide_oval'): Dims {
  const P = ROUND_FEET;
  const g = gauge;
  const doll = dimsFromTemplate(heightCm, g, shape);
  const hBall = P.ballShare * heightCm;
  const wBall = shape === 'wide_oval' ? P.wideOvalAspect * hBall : hBall;
  const max = Math.max(30, round6((Math.PI * wBall) / g.stitchCm));
  const arcRows = Math.round(halfPerimeter(wBall / 2, hBall / 2) / g.rowCm);
  const hr = headRows(max, 6, arcRows);
  const e = clamp(Math.round(hr.rows * P.eyeLineFromTop), hr.incRows + 1, hr.incRows + hr.plainRows - 1);
  // Feet: an oval toe as wide as a sixth of the ball, one round of ankle; little arms a quarter of the ball long.
  const legSts = Math.max(6, roundEven(P.footShare * max * 0.6));
  const foot = round6(Math.max(P.footShare * max, legSts + 6));
  const armSts = Math.max(6, roundEven(P.armShare * max));
  const handRows = Math.max(1, Math.round(0.5 / g.rowCm));
  const armRows = Math.max(3, Math.round((P.armLength * wBall) / g.rowCm) - handRows - 2);
  return {
    source: 'template',
    heightCm,
    gauge: g,
    head: {
      shape, max, incRows: hr.incRows, plainRows: hr.plainRows, neck: 0, rows: hr.rows,
      eyeRows: [e, e + 1], eyeGap: Math.max(4, Math.round(max * 0.15)), eyeMm: eyeSizeFor(max, 0),
    },
    body: doll.body,
    arm: { sts: armSts, rows: armRows, hand: armSts + 2, handRows, attach: 'sewn' },
    leg: { sts: legSts, rows: 1, foot, footRows: Math.max(2, Math.round(0.7 / g.rowCm)), bridge: 0, join: 'sewn', standing: false },
  };
}

/** A closed oval body lying along its length: increases at the back end, plain rounds, decreases at the chest. */
function trunkFor(acrossCm: number, lengthCm: number, g: Gauge): NonNullable<Dims['trunk']> {
  const max = Math.max(24, round6((Math.PI * acrossCm) / g.stitchCm));
  // Pole-to-pole along the surface: the two rounded ends plus the straight middle.
  const arc = Math.max(0, lengthCm - acrossCm) + (Math.PI * acrossCm) / 2;
  const incRows = max / 6;
  const decRows = decreaseTo(max, 6).length;
  const plainRows = Math.max(2, Math.round(arc / g.rowCm) - incRows - decRows);
  return { max, incRows, plainRows, rows: incRows + plainRows + decRows };
}

/** Legs that stand: a paw a little wider than the leg (flat sole), then the leg, open at the top to be sewn on. */
function standingLegs(acrossCm: number, visibleCm: number, tuckCm: number, g: Gauge): Dims['leg'] {
  const sts = Math.max(6, roundEven((Math.PI * acrossCm) / g.stitchCm));
  const foot = round6(Math.max(sts * 1.35, sts + 6));
  const footRows = Math.max(2, Math.round(0.6 / g.rowCm));
  const footHeightCm = g.rowCm * (footRows + 3);
  const rows = Math.max(3, Math.round((visibleCm + tuckCm - footHeightCm) / g.rowCm));
  return { sts, rows, foot, footRows, bridge: 0, join: 'sewn', standing: false };
}

/** A four-legged animal, chibi style: a big head on a lying body, four short legs. Heights are to the top of the head. */
export const FOUR_LEGS = {
  headShare: 0.42, wideOvalAspect: 1.15, eyeLineFromTop: 0.55, trunkShare: 0.36, trunkLength: 1.45, legShare: 0.24, legToTrunk: 0.4,
  /** The body's length over its width, per choice. */
  bodyLength: { round: 1, long: 1.45, longer: 2 },
  /** A neck rises at about 45°: this share of its length adds to the height. */
  neckRise: 0.7,
  /** The neck's base as a share of the body's round, and its top as a share of its base. */
  neckBase: 0.42, neckTop: 0.8,
};

export function dimsForFourLegs(heightCm: number, gauge: Gauge, shape: 'round' | 'wide_oval', beast?: BeastSpec): Dims {
  const P = FOUR_LEGS;
  const g = gauge;
  // The height is to the top of the head: a neck lifts the head, so the rest is sized for the height left.
  const neckCm = clamp(beast?.neckCm ?? 0, 0, 0.8 * heightCm);
  const H = Math.max(0.5 * heightCm, heightCm - P.neckRise * neckCm);
  const d = fourLegsAt(H, g, shape, P.bodyLength[beast?.body ?? 'long']);
  if (neckCm < g.rowCm * 2) return { ...d, heightCm };
  const base = Math.max(12, round6(P.neckBase * d.trunk!.max));
  const top = Math.max(12, round6(P.neckTop * base));
  return { ...d, heightCm, beastNeck: { top, base, rows: Math.max(3, Math.round(neckCm / g.rowCm)) } };
}

function fourLegsAt(heightCm: number, g: Gauge, shape: 'round' | 'wide_oval', trunkLength: number): Dims {
  const P = FOUR_LEGS;
  const doll = dimsFromTemplate(heightCm, g, shape);
  const hHead = P.headShare * heightCm;
  const wHead = shape === 'wide_oval' ? P.wideOvalAspect * hHead : hHead;
  const max = Math.max(24, round6((Math.PI * wHead) / g.stitchCm));
  const hr = headRows(max, 6, Math.round(halfPerimeter(wHead / 2, hHead / 2) / g.rowCm));
  const e = clamp(Math.round(hr.rows * P.eyeLineFromTop), hr.incRows + 1, hr.incRows + hr.plainRows - 1);
  const across = P.trunkShare * heightCm;
  return {
    source: 'template',
    heightCm,
    gauge: g,
    head: {
      shape, max, incRows: hr.incRows, plainRows: hr.plainRows, neck: 0, rows: hr.rows,
      eyeRows: [e, e + 1], eyeGap: Math.max(4, Math.round(max * STANDING_CHIBI.eyeGapShare)), eyeMm: eyeSizeFor(max, 0),
    },
    body: doll.body,
    arm: { ...doll.arm, attach: 'sewn' },
    leg: standingLegs(P.legToTrunk * across, P.legShare * heightCm, 0.12 * across, g),
    trunk: trunkFor(across, trunkLength * across, g),
  };
}

/** Half and half: the doll's head, torso and arms (sized as her doll of this height) on a horse's body or a fish tail. */
export const HALF = { horseShare: 0.32, horseLength: 1.6, horseLegShare: 0.18, horseLegToTrunk: 0.36, tailShare: 0.42, tailTip: 0.3, finLength: 0.12, finWidth: 0.3 };

export function dimsForHalf(upper: Dims, lower: 'horse' | 'fish'): Dims {
  const P = HALF;
  const g = upper.gauge;
  const H = upper.heightCm;
  if (lower === 'horse') {
    const across = P.horseShare * H;
    return { ...upper, leg: standingLegs(P.horseLegToTrunk * across, P.horseLegShare * H, 0.12 * across, g), trunk: trunkFor(across, P.horseLength * across, g) };
  }
  // The tail's open end fits round the torso's closed base.
  const baseCm = (upper.body.start * g.stitchCm) / Math.PI;
  return {
    ...upper,
    leg: { ...upper.leg, join: 'sewn', standing: false },
    tail: { lengthCm: P.tailShare * H, baseCm, tipCm: P.tailTip * baseCm, finLengthCm: P.finLength * H, finWidthCm: P.finWidth * H },
  };
}

function ratioEyes(cal: Calibration, max: number, incRows: number, plainRows: number, rows: number) {
  const e = clamp(Math.round(rows * cal.eyeLineFromTop), incRows + 1, incRows + plainRows - 1);
  return { eyeRows: [e, e + 1] as [number, number], eyeGap: Math.max(4, Math.round(max * cal.eyeGapShare)), eyeMm: eyeSizeFromCurve(max, cal.eyeA, cal.eyeB) };
}

/**
 * Ratio template ("classic doll" proportions, fitted to free patterns in a calibration study kept outside this repo). The height only sets
 * the head's widest round (through the head's share of the height and the gauge); every other count follows from the
 * head with the calibration's ratios, so a doll keeps the proportions designers use whatever yarn she picks.
 */
export function dimsFromRatios(heightCm: number, gauge: Gauge, headShape: 'round' | 'wide_oval', cal: Calibration): Dims {
  const g = gauge;
  const oval = headShape === 'wide_oval';
  // Head (front view: width × height); the round's circumference follows the width.
  const hHead = cal.headShare * heightCm;
  const wHead = oval ? cal.wideOvalAspect * hHead : hHead;
  const headMax = Math.max(24, round6((Math.PI * wHead) / g.stitchCm));
  // Body, neck and legs from the head.
  const bodyMax = Math.max(18, round6(headMax * cal.bodyToHead));
  const bridge = Math.max(2, Math.round(bodyMax * cal.bridgeToBody));
  const legSts = clamp(Math.round(bodyMax * cal.legToBody), 6, bodyMax / 2 - bridge);
  const bodyStart = 2 * (legSts + bridge);
  const neck = Math.max(8, roundEven(bodyMax * cal.neckToBody));
  const neckRows = Math.max(2, Math.round(0.9 / g.rowCm));
  const growRows = bodyMax > bodyStart ? increaseTo(bodyStart, bodyMax).length : 0;
  const shoulderRows = decreaseTo(bodyMax, neck).length;
  // Total body rounds include the joining round.
  const plainBody = Math.max(3, Math.round(headMax * cal.bodyRowsPerHead) - 1 - growRows - shoulderRows - neckRows);
  // Head rounds.
  const incRows = headMax / 6;
  const plainRows = Math.max(2, Math.round(cal.headPlainPerInc * incRows * (oval ? cal.wideOvalPlain : 1)));
  const headRows = incRows + plainRows + decreaseTo(headMax, neck).length;
  // Legs and feet: total rounds per leg include the shoe.
  const foot = round6(Math.max(legSts * cal.footToLeg, legSts + 6));
  const footRows = Math.max(2, Math.round(0.9 / g.rowCm));
  const legPre = 1 + increaseTo(6, foot).length + 1 + footRows + decreaseTo(foot, legSts).length;
  const legRows = Math.max(3, Math.round(headMax * cal.legRowsPerHead) - legPre);
  // Arms: total rounds per arm include the hand.
  const armSts = Math.max(6, roundEven(legSts * cal.armToLeg));
  const hand = armSts + Math.max(0, 2 * Math.round(cal.handPlus / 2));
  const handRows = Math.max(2, Math.round(0.8 / g.rowCm));
  const armPre = 1 + increaseTo(6, hand).length + handRows + (hand > armSts ? decreaseTo(hand, armSts).length : 0);
  const armRows = Math.max(3, Math.round(headMax * cal.armRowsPerHead) - armPre);

  return {
    source: 'template',
    heightCm,
    gauge: g,
    head: { shape: headShape, max: headMax, incRows, plainRows, neck, rows: headRows, ...ratioEyes(cal, headMax, incRows, plainRows, headRows) },
    body: {
      start: bodyStart,
      max: bodyMax,
      rows: growRows + plainBody + shoulderRows + neckRows,
      neck,
      neckRows,
      waistRow: growRows + Math.max(2, Math.round(plainBody * 0.42)),
      armRow: growRows + plainBody,
    },
    arm: { sts: armSts, rows: armRows, hand, handRows, attach: 'joined' },
    leg: { sts: legSts, rows: legRows, foot, footRows, bridge, join: 'joined', standing: true },
  };
}

/** Her base doll's numbers → the same shared dimensions. Missing details are derived like the template's. */
export function dimsFromBase(base: Base): Dims {
  const g = makeGauge({ yarn: base.yarn, hookMm: base.hookMm, rowCm: base.rowCm, stitchCm: base.stitchCm, stitch: base.stitch });
  const h = base.head;
  if (h.max % 6 !== 0) throw new RangeError('the base head’s widest round must be a multiple of 6');
  const incRows = h.max / 6;
  const decRows = decreaseTo(h.max, h.neck).length;
  const plainRows = Math.max(1, h.rows - incRows - decRows);
  const neckRows = Math.max(2, Math.round(0.9 / g.rowCm));
  // Her numbers are totals (the last round of each piece), so subtract the parts the layouts build themselves.
  const growRows = Math.ceil(Math.max(0, base.body.max - base.body.start) / 6);
  const shoulderRows = decreaseTo(base.body.max, base.body.neck).length;
  const bodyPre = base.leg.join === 'joined' ? 1 : 1 + increaseTo(6, base.body.start).length;
  const plainBody = Math.max(2, base.body.rows - bodyPre - growRows - shoulderRows - neckRows);
  const footRows = Math.max(2, Math.round(0.9 / g.rowCm));
  const legPre = 1 + increaseTo(6, base.leg.foot).length + 1 + footRows + decreaseTo(base.leg.foot, base.leg.sts).length;
  const hand = base.arm.sts + 2;
  const handRows = Math.max(2, Math.round(0.8 / g.rowCm));
  const armPre = 1 + increaseTo(6, hand).length + handRows + (hand > base.arm.sts ? decreaseTo(hand, base.arm.sts).length : 0);
  return {
    source: 'base',
    baseName: base.name,
    heightCm: base.heightCm,
    gauge: g,
    head: { shape: h.shape, max: h.max, incRows, plainRows, neck: h.neck, rows: incRows + plainRows + decRows, ...eyes(h.max, incRows, plainRows, h.rows, h.eyeRows, h.eyeGap) },
    body: {
      start: base.body.start,
      max: base.body.max,
      rows: growRows + plainBody + shoulderRows + neckRows,
      neck: base.body.neck,
      neckRows,
      waistRow: growRows + Math.max(2, Math.round(plainBody * 0.42)),
      armRow: growRows + plainBody,
    },
    arm: { sts: base.arm.sts, rows: Math.max(2, base.arm.rows - armPre), hand, handRows, attach: base.arm.attach },
    leg: {
      sts: base.leg.sts,
      rows: Math.max(2, base.leg.rows - legPre),
      foot: base.leg.foot,
      footRows,
      bridge: base.leg.bridge,
      join: base.leg.join,
      standing: base.leg.standing,
    },
  };
}
