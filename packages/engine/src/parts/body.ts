/** Body (torso with integrated clothes), arms, legs with standing feet, and the colour plan for her own base. */
import type { Msg, Op, Piece, Placement, Row } from '../types';
import { decreaseTo, increaseTo } from '../geometry';
import { bands, m, noteAt, rowsFromCounts } from '../build';
import { st } from '../distribute';
import { type Ctx, type RecipeDraft, bodyLayout, draft } from './ctx';

const hasSkirt = (c: Ctx) => c.ch.garments.some((g) => g.type === 'skirt');

function bodyColor(c: Ctx, waistRow: number, topTo: number): (n: number) => string {
  const o = c.ch.outfit;
  const top = c.integratedTop ? o.top : o.skin;
  return bands([[1, o.bottom], [waistRow + 1, top], [topTo + 1, o.neck ?? o.skin]]);
}

/** Arm-joining round: the flattened tops of both arms are crocheted in at the sides. */
function armJoinOps(count: number, armFlat: number): Op[] {
  const a = Math.max(0, Math.round(count / 4 - armFlat / 2));
  const b = Math.max(0, count / 2 - armFlat);
  const rest = count - a - 2 * armFlat - b;
  return [
    ...(a ? [st('sc', a)] : []),
    st('sc', armFlat, 'join_arm'),
    ...(b ? [st('sc', b)] : []),
    st('sc', armFlat, 'join_arm2'),
    ...(rest ? [st('sc', rest)] : []),
  ];
}

export function bodyRecipe(c: Ctx): RecipeDraft {
  const L = bodyLayout(c, hasSkirt(c));
  const d = c.dims;
  const color = bodyColor(c, L.waistRow, L.topTo);
  const opsAt: Record<number, Op[]> = {};
  if (c.armsJoined) opsAt[L.armRow] = armJoinOps(L.counts[L.armRow - 1], d.arm.sts / 2);
  const start = c.legsJoined ? ({ type: 'legs_join', legSts: d.leg.sts, bridge: d.leg.bridge } as const) : ({ type: 'magic_ring', n: 6 } as const);
  if (c.legsJoined) {
    opsAt[1] = [st('sc', d.leg.sts, 'around_leg1'), st('sc', d.leg.bridge, 'on_chain'), st('sc', d.leg.sts, 'around_leg2'), st('sc', d.leg.bridge, 'chain_back')];
  }
  const loops: Record<number, 'BLO'> = {};
  if (L.railRow) loops[L.railRow] = 'BLO';
  const rows = rowsFromCounts(start, c.legsJoined ? L.counts : L.counts, { color, loops, opsAt });
  if (L.railRow) noteAt(rows, L.railRow, m('rail_note', { row: L.railRow - 1 }));
  noteAt(rows, L.armRow + 2, m('stuff_as_you_go'));
  const placements: Placement[] = [];
  if (!c.armsJoined) placements.push({ what: m('what_arms'), onto: 'body', rows: [L.armRow - 1, L.armRow], how: m('how_arms_sewn') });
  const pieces: Piece[] = [
    {
      id: 'body',
      name: m('piece_body'),
      quantity: 1,
      start,
      rows,
      finish: { type: 'open' },
      stuffing: 'firm',
      before: c.legsJoined ? [m('legs_join_how', { b: d.leg.bridge })] : [],
      after: [m(c.headSocket ? 'body_neck_socket' : 'body_neck_sewn')],
    },
  ];
  return draft('body', 'body', m('recipe_body'), d.gauge.hookMm, {
    pieces,
    placements,
    connects: [
      c.legsJoined ? m('connect_body_legs', { n: L.counts[0] }) : m('connect_body_closed'),
      c.armsJoined ? m('connect_body_arms', { row: L.armRow }) : m('connect_body_arms_sewn', { row: L.armRow }),
      m('connect_body_neck', { n: d.body.neck }),
    ],
  });
}

/** Counts and colours of one leg: standing foot (flat sole) → shoe top → boot/socks → leg. */
export function legLayout(c: Ctx) {
  const d = c.dims.leg;
  const o = c.ch.outfit;
  const foot = [6, ...increaseTo(6, d.foot)];
  const soleRow = foot.length + 1;
  const wall = Array<number>(1 + d.footRows).fill(d.foot);
  const top = decreaseTo(d.foot, d.sts);
  const shoeEnd = foot.length + wall.length + top.length;
  // A boot can't be taller than the leg it covers (short legs of small classic dolls): keep one leg round above it.
  const bootRows = Math.min(o.boot?.rows ?? 0, Math.max(0, d.rows - 1));
  const sockRows = o.socks ? 2 : 0;
  const tube = Array<number>(d.rows).fill(d.sts);
  const counts = [...foot, ...wall, ...top, ...tube];
  const bootEnd = shoeEnd + bootRows;
  const ranges: [number, string][] = [[1, o.shoes]];
  if (o.shoeStripe) ranges.push([soleRow + 1, o.shoeStripe], [soleRow + 2, o.shoes]);
  if (sockRows) ranges.push([bootEnd + 1, o.socks!]);
  ranges.push([bootEnd + sockRows + 1, o.legs]);
  const cuffRail = o.boot?.cuff ? bootEnd + 1 : null;
  return { counts, soleRow, shoeEnd, bootEnd, cuffRail, color: bands(ranges) };
}

export function legsRecipe(c: Ctx): RecipeDraft {
  const d = c.dims;
  const L = legLayout(c);
  const loops: Record<number, 'BLO'> = { [L.soleRow]: 'BLO' };
  if (L.cuffRail) loops[L.cuffRail] = 'BLO';
  const rows = rowsFromCounts({ type: 'magic_ring', n: 6 }, L.counts, { color: L.color, loops });
  const soleCm = Math.max(1, (d.leg.foot * d.gauge.stitchCm) / Math.PI - 0.2);
  noteAt(rows, L.soleRow, m('sole_turn'));
  if (d.leg.standing && !c.forBaby) noteAt(rows, L.soleRow + 2, m('sole_insert', { cm: Math.round(soleCm * 10) / 10 }));
  noteAt(rows, L.shoeEnd, m('stuff_foot'));
  if (L.cuffRail) noteAt(rows, L.cuffRail, m('rail_note', { row: L.cuffRail - 1 }));
  const after: Msg[] = [];
  let finish: Piece['finish'] = { type: 'fasten_off' };
  if (c.legsJoined && c.make.body) after.push(m('leg2_continue_body', { b: d.leg.bridge }));
  else if (c.legsJoined) after.push(m('leg2_continue_base', { b: d.leg.bridge }));
  else finish = { type: 'open' };
  const pieces: Piece[] = [
    { id: 'leg', name: m('piece_leg'), quantity: 2, start: { type: 'magic_ring', n: 6 }, rows, finish, stuffing: 'firm', after },
  ];
  if (L.cuffRail) {
    const n = d.leg.sts;
    const flare = Math.min(2 * n, 2 * Math.round((n * 1.33) / 2));
    pieces.push({
      id: 'boot_cuff',
      name: m('piece_boot_cuff'),
      quantity: 2,
      start: { type: 'from_rail', piece: m('piece_leg'), row: L.cuffRail, n },
      rows: rowsFromCounts({ type: 'from_rail', piece: m('piece_leg'), row: L.cuffRail, n }, [flare, flare], { color: () => c.ch.outfit.shoes }),
      finish: { type: 'fasten_off' },
      stuffing: 'none',
    });
  }
  const extras: Msg[] = d.leg.standing && !c.forBaby ? [m('extra_soles', { cm: Math.round(soleCm * 10) / 10 })] : [];
  return {
    ...draft('legs', 'legs', m('recipe_legs'), d.gauge.hookMm, {
      pieces,
      connects: [c.legsJoined ? m('connect_legs_joined', { b: d.leg.bridge, n: 2 * d.leg.sts + 2 * d.leg.bridge }) : m('connect_legs_sewn')],
    }),
    extras,
  };
}

export function armLayout(c: Ctx) {
  const a = c.dims.arm;
  const o = c.ch.outfit;
  const hand = [6, ...increaseTo(6, a.hand)];
  const handPlain = Array<number>(a.handRows).fill(a.hand);
  const toArm = a.hand > a.sts ? decreaseTo(a.hand, a.sts) : [];
  const tube = Array<number>(a.rows).fill(a.sts);
  const counts = [...hand, ...handPlain, ...toArm, ...tube];
  const handEnd = hand.length + handPlain.length + toArm.length;
  const ranges: [number, string][] = [[1, o.hands]];
  let next = handEnd + 1;
  if (o.wristband) {
    ranges.push([next, o.wristband]);
    next += 2;
  }
  ranges.push([next, o.skin]);
  const sleeveTop = c.integratedTop ? o.top : o.skin;
  if (o.sleeves === 'long') ranges.push([next, sleeveTop]);
  if (o.sleeves === 'short') ranges.push([counts.length - Math.max(2, Math.round(a.rows * 0.3)) + 1, sleeveTop]);
  return { counts, handEnd, color: bands(ranges) };
}

export function armsRecipe(c: Ctx): RecipeDraft {
  const d = c.dims;
  const A = armLayout(c);
  const rows: Row[] = rowsFromCounts({ type: 'magic_ring', n: 6 }, A.counts, { color: A.color });
  noteAt(rows, A.handEnd, m('stuff_hand'));
  const flat = d.arm.sts / 2;
  return draft('arms', 'arms', m('recipe_arms'), d.gauge.hookMm, {
    pieces: [
      {
        id: 'arm',
        name: m('piece_arm'),
        quantity: 2,
        start: { type: 'magic_ring', n: 6 },
        rows,
        finish: { type: 'fold_close', n: flat },
        stuffing: 'light',
        after: [c.armsJoined ? m('arm_join_later') : m('arm_sew_later')],
      },
    ],
    connects: [c.armsJoined ? m('connect_arms_joined', { n: flat }) : m('connect_arms_sewn')],
  });
}

/** Fit my base, body not made here: which rounds of HER base get which colour (designers' "colour sequence" lever). */
export function colourPlanRecipe(c: Ctx): RecipeDraft {
  const L = bodyLayout(c, hasSkirt(c));
  const color = bodyColor(c, L.waistRow, L.topTo);
  const legs = legLayout(c);
  const arms = armLayout(c);
  const notes: Msg[] = [m('colour_plan_intro', { base: c.dims.baseName ?? '' })];
  const ranges = (n: number, f: (r: number) => string) => {
    const out: string[] = [];
    let from = 1;
    for (let r = 2; r <= n + 1; r++) {
      if (r === n + 1 || f(r) !== f(from)) {
        out.push(`${from === r - 1 ? from : `${from}–${r - 1}`}: §${f(from)}§`);
        from = r;
      }
    }
    return out.join(' · ');
  };
  notes.push(m('colour_plan_legs', { list: ranges(legs.counts.length, legs.color) }));
  notes.push(m('colour_plan_body', { list: ranges(L.rows, color) }));
  if (L.railRow) notes.push(m('colour_plan_rail', { row: L.railRow }));
  notes.push(m('colour_plan_arms', { list: ranges(arms.counts.length, arms.color) }));
  return draft('colour_plan', 'colour_plan', m('recipe_colour_plan'), c.dims.gauge.hookMm, {
    notes,
    connects: [m('connect_colour_plan')],
  });
}
