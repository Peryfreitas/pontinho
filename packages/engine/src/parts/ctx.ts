/** What every part generator needs to know about the project. */
import type { Dims, Gauge, Msg, Piece, Placement, Recipe } from '../types';
import type { CharacterSpec, Fit } from '../spec';
import { decreaseTo, increaseTo } from '../geometry';

export interface Ctx {
  dims: Dims;
  ch: CharacterSpec;
  fitMode: Fit['mode'];
  /** Which body parts are generated in this project run. */
  make: { head: boolean; hair: boolean; body: boolean; arms: boolean; legs: boolean };
  /** Variants decided by the selection (analysis: "variants follow the selection"). */
  legsJoined: boolean;
  armsJoined: boolean;
  headSocket: boolean;
  integratedTop: boolean;
  hasHairCap: boolean;
  forBaby: boolean;
  /** Gauge for removable garments (doll hook + 0.75 mm). */
  garmentGauge: Gauge;
}

/** A recipe before materials and time are estimated. */
export type RecipeDraft = Omit<Recipe, 'materials' | 'minutes'> & {
  eyes?: { mm: number; pairs: number };
  extras?: Msg[];
  extraYarnCm?: Record<string, number>;
};

export function draft(
  id: string,
  kind: Recipe['kind'],
  title: Msg,
  hookMm: number,
  parts: { pieces?: Piece[]; connects?: Msg[]; placements?: Placement[]; notes?: Msg[]; approximate?: boolean },
): RecipeDraft {
  return {
    id,
    kind,
    title,
    hookMm,
    pieces: parts.pieces ?? [],
    connects: parts.connects ?? [],
    placements: parts.placements ?? [],
    notes: parts.notes ?? [],
    approximate: parts.approximate,
  };
}

/**
 * Row layout of the body piece (generated here, or her base's body when fitting a base):
 * where the waist, the skirt rail, the arm round and the top/neck bands are.
 */
export interface BodyLayout {
  counts: number[];
  /** Rows before the body reaches its starting count (1 when it starts from the joined legs). */
  pre: number;
  waistRow: number;
  railRow: number | null;
  armRow: number;
  topFrom: number;
  topTo: number;
  rows: number;
}

export function bodyLayout(c: Ctx, withRail: boolean): BodyLayout {
  const b = c.dims.body;
  const bottom = c.legsJoined ? [b.start] : [6, ...increaseTo(6, b.start)];
  const pre = bottom.length;
  const grow = b.max > b.start ? increaseTo(b.start, b.max) : [];
  const plain = Math.max(2, b.armRow - grow.length);
  const shoulders = decreaseTo(b.max, b.neck);
  const counts = [...bottom, ...grow, ...Array<number>(plain).fill(b.max), ...shoulders, ...Array<number>(b.neckRows).fill(b.neck)];
  const armRow = pre + grow.length + plain;
  const waistRow = Math.min(armRow - 2, pre + b.waistRow);
  const railRow = withRail && waistRow + 1 < armRow ? waistRow + 1 : null;
  return { counts, pre, waistRow, railRow, armRow, topFrom: waistRow + 1, topTo: counts.length - b.neckRows, rows: counts.length };
}
