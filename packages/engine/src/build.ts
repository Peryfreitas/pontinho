/** Small helpers shared by the part generators. */
import type { Msg, Op, Row, Start } from './types';
import { flatTransition, st, transition } from './distribute';

export const m = (key: string, p?: Msg['p']): Msg => (p ? { key, p } : { key });

export function startCount(s: Start): number {
  switch (s.type) {
    case 'magic_ring':
    case 'chain_ring':
    case 'chain_row':
    case 'from_rail':
      return s.n;
    case 'oval_chain':
      // Both sides of the chain, its two end chains worked once each.
      return 2 * s.n - 2;
    case 'legs_join':
      return 2 * s.legSts + 2 * s.bridge;
  }
}

export interface RowOptions {
  /** Colour of row n (1-based). */
  color: (n: number) => string;
  loops?: Record<number, 'BLO' | 'FLO'>;
  /** Stitch used for plain rows (e.g. 'loop' for fur rows). */
  stitchAt?: (n: number) => 'sc' | 'loop' | 'hdc';
  flat?: boolean;
  notes?: Record<number, Msg[]>;
  /** Override the ops of specific rows (must keep the same counts). */
  opsAt?: Record<number, Op[]>;
  stagger?: boolean;
}

/** Spiral rounds (or flat rows) that follow a list of counts; each row's ops are computed from the previous count. */
export function rowsFromCounts(start: Start, counts: number[], o: RowOptions): Row[] {
  let prev = startCount(start);
  const rows: Row[] = [];
  counts.forEach((count, i) => {
    const n = i + 1;
    let ops: Op[];
    if (o.opsAt?.[n]) ops = o.opsAt[n];
    else if (o.flat) ops = flatTransition(prev, count);
    else ops = transition(prev, count, (o.stagger ?? true) && n % 2 === 0);
    const kind = o.stitchAt?.(n);
    if (kind && kind !== 'sc' && ops.length === 1 && ops[0].k === 'sc') ops = [st(kind, (ops[0] as { n: number }).n)];
    const row: Row = { n, ops, count, color: o.color(n) };
    if (o.loops?.[n]) row.loop = o.loops[n];
    if (o.flat) row.turn = true;
    if (o.notes?.[n]) row.notes = o.notes[n];
    rows.push(row);
    prev = count;
  });
  return rows;
}

/** Append notes to a row (1-based), creating the list if needed. */
export function noteAt(rows: Row[], n: number, ...msgs: Msg[]) {
  const r = rows[Math.min(rows.length, Math.max(1, n)) - 1];
  r.notes = [...(r.notes ?? []), ...msgs];
}

/**
 * Stitch-height gradient strip (fringe locks, moustaches, flames): one row along a chain whose stitch heights
 * draw the silhouette. Returns the ops for `n` chains: sl st, sc, hdc…, dc, (sc at the tip).
 */
export function gradientOps(n: number): Op[] {
  if (n <= 2) return [st('slst', n)];
  if (n === 3) return [st('slst', 1), st('sc', 1), st('hdc', 1)];
  const hdc = Math.max(1, Math.floor((n - 2) / 2));
  const dc = n - 2 - hdc;
  return [st('slst', 1), st('sc', 1), st('hdc', hdc), ...(dc ? [st('dc', dc)] : [])];
}

/** Colour by ranges: [[fromRow, colour], …] sorted by fromRow; the last range continues to the end. */
export function bands(ranges: [number, string][]): (n: number) => string {
  return (n) => {
    let c = ranges[0][1];
    for (const [from, color] of ranges) if (n >= from) c = color;
    return c;
  };
}
