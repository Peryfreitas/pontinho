/** Yarn per colour, stuffing and time for a recipe. Rough on purpose: rounded up, with a safety margin. */
import type { Gauge, Materials, Msg, Op, Piece, StitchKind } from './types';
import { gaugeForHook, yarnPerStitchCm } from './gauge';
import type { RecipeDraft } from './parts/ctx';
import { startCount } from './build';

/** Fibre fill packed into amigurumi, grams per cm³ (firm vs. light). */
const FILL = { firm: 0.05, light: 0.025 } as const;

/** Volume of a piece worked in rounds, as a solid of revolution: each round is a ring whose radius follows its count. */
export function pieceVolumeCm3(p: Piece, g: Gauge): number {
  if (p.flat) return 0;
  const radius = (n: number) => (n * g.stitchCm) / (2 * Math.PI);
  let prev = radius(startCount(p.start));
  let v = 0;
  for (const r of p.rows) {
    const cur = radius(r.count);
    const dz = Math.sqrt(Math.max(0, g.rowCm ** 2 - (cur - prev) ** 2));
    const mid = (cur + prev) / 2;
    v += Math.PI * mid * mid * dz;
    prev = cur;
  }
  return v;
}

/** Yarn used by each kind of stitch, relative to one single crochet. */
const WEIGHT: Record<StitchKind, number> = { sc: 1, inc: 2, inc3: 3, dec: 1.2, hdc: 1.3, dc: 1.6, slst: 0.6, loop: 1.8, ch: 0.4, skip: 0 };
/** Single crochets per minute for an experienced amigurumi maker. */
const PACE = 12;
const MARGIN = 1.15;

function worked(ops: readonly Op[]): number {
  let s = 0;
  for (const o of ops) s += o.k === 'repeat' ? worked(o.ops) * o.times : WEIGHT[o.k] * o.n;
  return s;
}

export function estimate(d: RecipeDraft, dollGauge: Gauge): { materials: Materials; minutes: number } {
  const g = d.hookMm === dollGauge.hookMm ? dollGauge : gaugeForHook(dollGauge, d.hookMm);
  const perSt = yarnPerStitchCm(g);
  const cm: Record<string, number> = {};
  const add = (color: string, x: number) => (cm[color] = (cm[color] ?? 0) + x);
  let stitches = 0;
  let stuffingG = 0;
  let minutes = 0;
  for (const p of d.pieces) {
    let pieceSts = 0;
    if (p.start.type === 'chain_row' || p.start.type === 'chain_ring' || p.start.type === 'oval_chain') {
      pieceSts += p.start.n * WEIGHT.ch;
      add(p.rows[0].color, p.start.n * WEIGHT.ch * perSt * p.quantity);
    }
    for (const r of p.rows) {
      const w = worked(r.ops);
      pieceSts += w;
      add(r.color, w * perSt * p.quantity);
    }
    for (const [c, x] of Object.entries(p.extraYarnCm ?? {})) add(c, x * p.quantity);
    stitches += pieceSts * p.quantity;
    if (p.stuffing === 'firm' || p.stuffing === 'light') stuffingG += pieceVolumeCm3(p, g) * FILL[p.stuffing] * p.quantity;
    minutes += 4 * p.quantity;
  }
  let extraCm = 0;
  for (const [c, x] of Object.entries(d.extraYarnCm ?? {})) {
    add(c, x);
    extraCm += x;
  }
  minutes += stitches / PACE + extraCm / 40 + d.placements.length * 3;
  const yarn: Record<string, number> = {};
  for (const [c, x] of Object.entries(cm)) yarn[c] = Math.max(1, Math.ceil(((x / 100) * MARGIN) / g.metersPerGram));
  const extras: Msg[] = [...(d.extras ?? [])];
  return {
    materials: {
      hookMm: d.hookMm,
      yarn,
      eyesMm: d.eyes?.mm,
      eyesPairs: d.eyes?.pairs,
      stuffingG: Math.ceil(stuffingG * MARGIN),
      extras,
    },
    minutes: Math.round(minutes / 5) * 5,
  };
}
