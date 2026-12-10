/**
 * Validator: recounts every round independently of the generators, and checks that parts fit each other.
 * Human patterns routinely ship wrong counts (analysis §11); generated ones must never.
 */
import type { Op, Piece, Placement } from './types';
import { measure } from './distribute';
import { startCount } from './build';

export interface Issue {
  level: 'error' | 'warning';
  where: string;
  message: string;
}

/** Rows and counts of pieces that are not generated in this run (her base, or parts made earlier). */
export interface Reference {
  counts: Record<string, number[]>;
}

function opsOk(ops: readonly Op[]): boolean {
  return ops.every((o) => (o.k === 'repeat' ? Number.isInteger(o.times) && o.times > 0 && opsOk(o.ops) : Number.isInteger(o.n) && o.n > 0));
}

export function validatePiece(p: Piece, where = p.id): Issue[] {
  const issues: Issue[] = [];
  const err = (message: string) => issues.push({ level: 'error', where, message });
  if (!p.rows.length) {
    err('piece has no rows');
    return issues;
  }
  if (p.quantity < 1) err('quantity must be at least 1');
  if (p.start.type === 'magic_ring' && p.rows[0].count !== p.start.n) err(`round 1 must have the ${p.start.n} stitches of the ring`);
  let prev = startCount(p.start);
  p.rows.forEach((r, i) => {
    if (r.n !== i + 1) err(`row ${i + 1} is numbered ${r.n}`);
    if (!opsOk(r.ops)) err(`row ${r.n}: every instruction needs a positive whole number`);
    const { use, make } = measure(r.ops);
    if (use !== prev) err(`row ${r.n}: uses ${use} stitches but the previous row has ${prev}`);
    if (make !== r.count) err(`row ${r.n}: makes ${make} stitches but says (${r.count})`);
    if (r.count <= 0) err(`row ${r.n}: no stitches left`);
    if (!r.color) err(`row ${r.n}: no colour`);
    prev = r.count;
  });
  const last = p.rows[p.rows.length - 1].count;
  if (p.finish.type === 'fold_close' && p.finish.n !== Math.floor(last / 2)) err(`fold-close uses ${p.finish.n} sc but the opening has ${last} stitches`);
  if (p.finish.type === 'close' && last > 12) issues.push({ level: 'warning', where, message: `closing a round of ${last} stitches` });
  return issues;
}

const maxCount = (p: Piece) => Math.max(...p.rows.map((r) => r.count));

export function validateProject(pieces: Piece[], placements: Placement[], ref: Reference): Issue[] {
  const issues: Issue[] = [];
  for (const p of pieces) issues.push(...validatePiece(p));
  const byId = new Map(pieces.map((p) => [p.id, p]));
  const countsOf = (id: string): number[] | undefined => byId.get(id)?.rows.map((r) => r.count) ?? ref.counts[id];
  const err = (where: string, message: string) => issues.push({ level: 'error', where, message });

  // Placements must land on rows that exist.
  for (const pl of placements) {
    const counts = countsOf(pl.onto);
    if (!counts) continue;
    const [a, b] = pl.rows;
    if (!(a >= 1 && b >= a && b <= counts.length)) err(`placement on ${pl.onto}`, `rows ${a}–${b} are outside 1–${counts.length}`);
  }

  const head = countsOf('head') ?? countsOf('round_body');
  const headMax = head ? Math.max(...head) : undefined;

  // Wig cap = the head's widest round.
  const cap = byId.get('hair_cap');
  if (cap && headMax !== undefined && maxCount(cap) !== headMax) err('hair_cap', `cap is ${maxCount(cap)} stitches around, head is ${headMax}`);

  // Hat crown = head + 6 (+ 6 more over a crocheted wig).
  const hat = byId.get('hat');
  if (hat && headMax !== undefined) {
    const firstBlo = hat.rows.findIndex((r) => r.loop === 'BLO');
    const crownRows = (firstBlo >= 0 ? hat.rows.slice(0, firstBlo) : hat.rows).filter((r) => !r.turn);
    const crown = Math.max(...crownRows.map((r) => r.count));
    if (crown - headMax !== 6 && crown - headMax !== 12) err('hat', `crown ${crown} does not fit a head of ${headMax} (+6, or +12 over hair)`);
  }

  // A beret's band sits on the head like a hat's crown: head + 6 (+ 6 more over a crocheted wig).
  for (const p of pieces) {
    if (!p.id.startsWith('beret_') || headMax === undefined) continue;
    const band = p.rows[p.rows.length - 1].count;
    if (band - headMax !== 6 && band - headMax !== 12) err(p.id, `band ${band} does not fit a head of ${headMax} (+6, or +12 over hair)`);
  }

  // Pieces worked into the free loops of a BLO round.
  for (const p of pieces) {
    if (p.start.type !== 'from_rail') continue;
    const target = p.id === 'skirt' ? 'body' : p.id === 'boot_cuff' ? 'leg' : undefined;
    if (!target) continue;
    const t = byId.get(target);
    const counts = countsOf(target);
    const R = p.start.row;
    if (!counts || R < 2 || R > counts.length) {
      err(p.id, `rail round ${R} does not exist on ${target}`);
      continue;
    }
    if (t && t.rows[R - 1].loop !== 'BLO') err(p.id, `${target} round ${R} is not worked in the back loop`);
    if (counts[R - 2] !== p.start.n) err(p.id, `starts with ${p.start.n} stitches but ${target} round ${R - 1} has ${counts[R - 2]}`);
  }

  // Body worked from the joined legs: 2 × leg + 2 × bridge.
  const body = byId.get('body');
  const leg = countsOf('leg');
  if (body && body.start.type === 'legs_join' && leg) {
    if (leg[leg.length - 1] !== body.start.legSts) err('body', `joins legs of ${body.start.legSts} but the legs end with ${leg[leg.length - 1]}`);
  }

  // Socket head: the neck goes into the head's opening.
  const headPiece = byId.get('head');
  const bodyCounts = countsOf('body');
  if (headPiece && headPiece.finish.type === 'open' && bodyCounts) {
    const opening = headPiece.rows[headPiece.rows.length - 1].count;
    const neck = bodyCounts[bodyCounts.length - 1];
    if (opening !== neck) err('head', `opening of ${opening} stitches for a neck of ${neck}`);
  }

  // Arms crocheted into the body: the flattened arm top = the stitches joined in that round.
  const arm = byId.get('arm');
  if (body && arm && arm.finish.type === 'fold_close') {
    const joins = body.rows.flatMap((r) => r.ops).filter((o) => o.k !== 'repeat' && (o.tag === 'join_arm' || o.tag === 'join_arm2'));
    for (const j of joins) if (j.k !== 'repeat' && j.n !== arm.finish.n) err('body', `arm joined with ${j.n} stitches but the arm closes with ${arm.finish.n}`);
  }
  return issues;
}
