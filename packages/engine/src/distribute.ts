/**
 * Stitch arithmetic: how many stitches an instruction uses from the previous round and makes for the next,
 * and how to spread increases or decreases evenly ("perfect circle" staggering on alternate rounds).
 */
import type { Op, StitchKind, StitchOp } from './types';

const PER: Record<StitchKind, readonly [use: number, make: number]> = {
  sc: [1, 1], hdc: [1, 1], dc: [1, 1], slst: [1, 1], loop: [1, 1],
  inc: [1, 2], inc3: [1, 3], dec: [2, 1], ch: [0, 1], skip: [1, 0],
};

export function measure(ops: readonly Op[]): { use: number; make: number } {
  let use = 0;
  let make = 0;
  for (const op of ops) {
    if (op.k === 'repeat') {
      const m = measure(op.ops);
      use += m.use * op.times;
      make += m.make * op.times;
    } else {
      use += PER[op.k][0] * op.n;
      make += PER[op.k][1] * op.n;
    }
  }
  return { use, make };
}

export function gcd(a: number, b: number): number {
  a = Math.abs(a);
  b = Math.abs(b);
  while (b) [a, b] = [b, a % b];
  return a;
}

export const st = (k: StitchKind, n: number, tag?: StitchOp['tag']): StitchOp => (tag ? { k, n, tag } : { k, n });

function times(ops: Op[], n: number): Op[] {
  if (n <= 0) return [];
  if (n === 1) return ops;
  if (ops.length === 1 && ops[0].k !== 'repeat') {
    const o = ops[0] as StitchOp;
    return [{ ...o, n: o.n * n }];
  }
  return [{ k: 'repeat', ops, times: n }];
}

/**
 * Ops that turn a round of `prev` stitches into one of `next`, spread as evenly as possible.
 * `stagger` puts each increase/decrease in the middle of its group (used on alternate rounds).
 * Each increase uses 1 stitch, each decrease 2, so a round can at most double or halve.
 */
export function transition(prev: number, next: number, stagger = false): Op[] {
  if (!Number.isInteger(prev) || !Number.isInteger(next) || prev <= 0 || next <= 0) {
    throw new RangeError(`invalid counts ${prev} → ${next}`);
  }
  if (next === prev) return [st('sc', prev)];
  const growing = next > prev;
  const d = Math.abs(next - prev);
  if (growing && d > prev) throw new RangeError(`cannot grow ${prev} → ${next} in one round`);
  if (!growing && 2 * d > prev) throw new RangeError(`cannot shrink ${prev} → ${next} in one round`);
  const kind: StitchKind = growing ? 'inc' : 'dec';
  const per = growing ? 1 : 2;

  const group = (size: number, mid: boolean): Op[] => {
    const plain = size - per;
    if (plain <= 0) return [st(kind, 1)];
    if (mid && plain >= 2) {
      const a = Math.floor(plain / 2);
      return [st('sc', a), st(kind, 1), st('sc', plain - a)];
    }
    return [st('sc', plain), st(kind, 1)];
  };

  const base = Math.floor(prev / d);
  const rem = prev % d;
  if (rem === 0) {
    if (base === per) return [st(kind, d)];
    return times(group(base, stagger), d);
  }
  // Uneven: d equal groups as usual, and the few stitches left over split before and after them,
  // the way patterns write it: "1 pb, (2 pb, aum) x6, 1 pb".
  const before = Math.floor(rem / 2);
  const after = rem - before;
  return [...(before ? [st('sc', before)] : []), ...times(group(base, stagger), d), ...(after ? [st('sc', after)] : [])];
}

/** Flat work: change the count of a row by increasing/decreasing at both ends. */
export function flatTransition(prev: number, next: number): Op[] {
  if (next === prev) return [st('sc', prev)];
  const d = Math.abs(next - prev);
  const left = Math.ceil(d / 2);
  const right = d - left;
  if (next > prev) {
    if (left + right > prev) throw new RangeError(`cannot grow ${prev} → ${next} at the edges`);
    const mid = prev - left - right;
    return [...(left ? [st('inc', left)] : []), ...(mid ? [st('sc', mid)] : []), ...(right ? [st('inc', right)] : [])];
  }
  if (2 * (left + right) > prev) throw new RangeError(`cannot shrink ${prev} → ${next} at the edges`);
  const mid = prev - 2 * (left + right);
  return [...(left ? [st('dec', left)] : []), ...(mid ? [st('sc', mid)] : []), ...(right ? [st('dec', right)] : [])];
}
