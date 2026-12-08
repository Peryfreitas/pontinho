/** Garments, headwear, accessories and details. Each item is its own recipe. */
import type { Msg, Piece, Placement } from '../types';
import type { AccessorySpec, DetailSpec, GarmentSpec, HeadwearSpec } from '../spec';
import { clamp, footballProfile, increaseTo, latheCounts, round6, roundEven } from '../geometry';
import { m, rowsFromCounts } from '../build';
import { st, transition } from '../distribute';
import { type Ctx, type RecipeDraft, bodyLayout, draft } from './ctx';

const hasSkirt = (c: Ctx) => c.ch.garments.some((g) => g.type === 'skirt');
const even = (x: number) => 2 * Math.round(x / 2);

/**
 * Removable top: rounds from the hem to the armholes (so a number on the back is never split),
 * then the yoke in rows, leaving a slit at the back. It goes on through the feet; a snap closes the slit.
 */
export function topLayout(c: Ctx) {
  const g = c.dims.gauge;
  const gg = c.garmentGauge;
  const L = bodyLayout(c, hasSkirt(c));
  const n = Math.max(12, roundEven((c.dims.body.max * g.stitchCm + 1.0) / gg.stitchCm));
  const toArmhole = Math.max(3, Math.round(((L.armRow - L.waistRow) * g.rowCm) / gg.rowCm));
  const A = Math.max(3, Math.round(((c.dims.arm.sts * g.stitchCm) / 2 + 0.5) / gg.stitchCm));
  const neckN = Math.max(8, roundEven((c.dims.body.neck * g.stitchCm + 1.5) / gg.stitchCm));
  const yoke = Math.max(2, Math.round(((L.topTo - L.armRow) * g.rowCm) / gg.rowCm));
  const a = Math.max(1, Math.round(n / 4 - A / 2));
  const b = n - 2 * a - 2 * A;
  const counts: number[] = Array(toArmhole).fill(n);
  const armholeRow = toArmhole + 1;
  counts.push(n);
  let cur = n;
  for (let i = 1; i <= yoke; i++) {
    const target = Math.round(n - ((n - neckN) * i) / yoke);
    cur = Math.max(Math.ceil(cur / 2), target);
    counts.push(cur);
  }
  /** Top row that sits over a given body round. */
  const rowOver = (bodyRow: number) => clamp(1 + Math.round(((bodyRow - L.topFrom) * g.rowCm) / gg.rowCm), 1, counts.length);
  return { n, A, a, b, counts, armholeRow, rowOver };
}

// ─── Garments ──────────────────────────────────────────────────────────────────────────────────
export function garmentRecipe(c: Ctx, gs: GarmentSpec): RecipeDraft | null {
  const g = c.dims.gauge;
  const gg = c.garmentGauge;
  const L = bodyLayout(c, hasSkirt(c));
  const id = `garment_${gs.id}`;
  switch (gs.type) {
    case 'skirt': {
      if (!L.railRow) return null;
      const n = L.counts[L.railRow - 2];
      const R = Math.max(3, Math.round((gs.lengthCm ?? 0.2 * c.dims.heightCm) / g.rowCm));
      const counts: number[] = [];
      let cur = gs.flare === 'full' ? even(n * 1.5) : n + 6;
      counts.push(cur);
      for (let i = 2; i <= R; i++) {
        if (i % 2 === 1) cur += 6;
        counts.push(cur);
      }
      const color = (r: number) => (gs.trim && r === R ? gs.trim : gs.color);
      const start = { type: 'from_rail', piece: m('piece_body'), row: L.railRow, n } as const;
      return draft(id, 'garment', m('recipe_skirt'), g.hookMm, {
        pieces: [{ id: 'skirt', name: m('piece_skirt'), quantity: 1, start, rows: rowsFromCounts(start, counts, { color }), finish: { type: 'fasten_off' }, stuffing: 'none' }],
        connects: [m('connect_skirt', { row: L.railRow, prev: L.railRow - 1, n })],
      });
    }
    case 'sleeve_caps': {
      const cap = Math.max(12, round6(c.dims.arm.sts * 1.8));
      const counts = [...increaseTo(0, cap), cap, cap];
      const color = (r: number) => (gs.trim && r === counts.length ? gs.trim : gs.color);
      return draft(id, 'garment', m('recipe_sleeve_caps'), g.hookMm, {
        pieces: [{ id: 'sleeve_cap', name: m('piece_sleeve_cap'), quantity: 2, start: { type: 'magic_ring', n: 6 }, rows: rowsFromCounts({ type: 'magic_ring', n: 6 }, counts, { color }), finish: { type: 'open' }, stuffing: 'none' }],
        placements: [{ what: m('what_sleeve_caps'), onto: 'body', rows: [Math.max(1, L.armRow - 1), Math.min(L.rows, L.armRow + 2)], how: m('how_sleeve_caps') }],
        connects: [m('connect_sleeve_caps')],
      });
    }
    case 'neck_roll': {
      const n = c.dims.body.neck + 4;
      const R = Math.max(2, Math.round((gs.lengthCm ?? 1.2) / g.rowCm));
      const start = { type: 'chain_ring', n } as const;
      return draft(id, 'garment', m('recipe_neck_roll'), g.hookMm, {
        pieces: [{ id: 'neck_roll', name: m('piece_neck_roll'), quantity: 1, start, rows: rowsFromCounts(start, Array(R).fill(n), { color: () => gs.color }), finish: { type: 'fasten_off' }, stuffing: 'none' }],
        placements: [{ what: m('what_neck_roll'), onto: 'body', rows: [L.topTo + 1, L.rows], how: m('how_neck_roll') }],
        connects: [m('connect_neck_roll')],
      });
    }
    case 'fur_cape': {
      const n = roundEven(c.dims.body.max * 0.7 * (g.stitchCm / gg.stitchCm));
      const R = Math.max(4, Math.round((gs.lengthCm ?? 1.8) / gg.rowCm));
      const counts: number[] = [];
      let cur = n;
      for (let r = 1; r <= R; r++) {
        if (r > 1 && r % 2 === 1) cur += 2;
        counts.push(cur);
      }
      const start = { type: 'chain_row', n } as const;
      const rows = rowsFromCounts(start, counts, { color: () => gs.color, flat: true, stitchAt: (r) => (r % 2 === 0 ? 'loop' : 'sc') });
      return draft(id, 'garment', m('recipe_fur_cape'), gg.hookMm, {
        pieces: [{ id: 'fur_cape', name: m('piece_fur_cape'), quantity: 1, flat: true, start, rows, finish: { type: 'fasten_off' }, stuffing: 'none', before: [m('loop_stitch_how')] }],
        placements: [{ what: m('what_fur_cape'), onto: 'body', rows: [Math.max(1, L.topTo - 3), L.topTo], how: m('how_fur_cape') }],
        connects: [m('connect_fur_cape')],
      });
    }
    case 'top': {
      if (c.integratedTop) return null; // worked into the body as colour bands
      const T = topLayout(c);
      const start = { type: 'chain_ring', n: T.n } as const;
      const rows = rowsFromCounts(start, T.counts, {
        color: (r) => (gs.trim && (r === 1 || r === T.counts.length) ? gs.trim : gs.color),
        opsAt: { [T.armholeRow]: [st('sc', T.a), st('ch', T.A), st('skip', T.A), st('sc', T.b), st('ch', T.A), st('skip', T.A), st('sc', T.a)] },
        notes: { [T.armholeRow]: [m('top_armholes', { a: T.A })], [T.armholeRow + 1]: [m('top_slit')] },
      });
      // Yoke: rows, turning each time, which leaves a slit at the back; decreases spread across the row.
      for (let i = T.armholeRow + 1; i <= T.counts.length; i++) {
        rows[i - 1].ops = transition(T.counts[i - 2], T.counts[i - 1]);
        rows[i - 1].turn = true;
      }
      return draft(id, 'garment', m('recipe_top_removable'), gg.hookMm, {
        pieces: [{ id: 'top', name: m('piece_top'), quantity: 1, start, rows, finish: { type: 'fasten_off' }, stuffing: 'none', before: [m('top_how')], after: [m('top_close')] }],
        connects: [m('connect_top_removable')],
      });
    }
  }
}

// ─── Headwear ──────────────────────────────────────────────────────────────────────────────────
export function headwearRecipe(c: Ctx, hs: HeadwearSpec): RecipeDraft {
  const d = c.dims.head;
  const g = c.dims.gauge;
  const id = `headwear_${hs.id}`;
  const hairline = Math.max(d.incRows, d.eyeRows[0] - 3);
  const crownMax = d.max + 6 + (c.hasHairCap ? 6 : 0);
  const kc = crownMax / 6;
  switch (hs.type) {
    case 'headband': {
      const n = Math.round((d.max * g.stitchCm + (c.hasHairCap ? 1.2 : 0.6)) / g.stitchCm);
      const start = { type: 'chain_row', n } as const;
      const extras: Msg[] = hs.bead ? [m('extra_bead')] : [];
      return {
        ...draft(id, 'headwear', m('recipe_headband'), g.hookMm, {
          pieces: [{ id: 'headband', name: m('piece_headband'), quantity: 1, flat: true, start, rows: rowsFromCounts(start, [n, n], { color: () => hs.color, flat: true }), finish: { type: 'open' }, stuffing: 'none' }],
          placements: [
            { what: m('what_headband'), onto: 'head', rows: [Math.max(1, hairline - 1), hairline], how: m('how_headband') },
            ...(hs.bead ? [{ what: m('what_bead'), onto: 'head', rows: [Math.max(1, hairline - 1), hairline] as [number, number], how: m('how_bead') }] : []),
          ],
          connects: [m('connect_headband')],
        }),
        extras,
      };
    }
    case 'beanie':
    case 'brim_hat': {
      const depth = Math.max(2, d.eyeRows[0] - 2 - kc);
      const counts = [...increaseTo(0, crownMax), ...Array(depth).fill(crownMax)];
      const loops: Record<number, 'BLO' | 'FLO'> = {};
      if (hs.type === 'brim_hat') {
        const ratio = hs.brim === 'ruffled' ? 2 : hs.brim === 'wide' ? 1.55 : 1.33;
        const brimRows = hs.brim === 'ruffled' ? 1 : hs.brim === 'wide' ? 3 : 2;
        counts.push(crownMax);
        loops[counts.length] = 'BLO';
        for (let i = 1; i <= brimRows; i++) counts.push(Math.min(2 * counts[counts.length - 1], even(crownMax * Math.pow(ratio, i / brimRows))));
        loops[counts.length - brimRows + 1] = 'FLO';
      }
      const color = (r: number) => (hs.accent && r === kc + depth ? hs.accent : hs.color);
      return draft(id, 'headwear', hs.type === 'beanie' ? m('recipe_beanie') : m('recipe_brim_hat'), g.hookMm, {
        pieces: [{ id: 'hat', name: m('piece_hat'), quantity: 1, start: { type: 'magic_ring', n: 6 }, rows: rowsFromCounts({ type: 'magic_ring', n: 6 }, counts, { color, loops }), finish: { type: 'fasten_off' }, stuffing: 'none', after: hs.type === 'brim_hat' ? [m('brim_note')] : [] }],
        connects: [m('connect_hat', { crown: crownMax, head: d.max })],
      });
    }
    case 'helmet': {
      const earRows = Math.max(2, d.eyeRows[1] + 1 - kc);
      const counts = [...increaseTo(0, crownMax), ...Array(earRows).fill(crownMax)];
      const rows = rowsFromCounts({ type: 'magic_ring', n: 6 }, counts, { color: () => hs.color });
      const back = Math.max(6, even(crownMax * 0.65));
      const jawRows = Math.max(2, d.incRows + d.plainRows - (d.eyeRows[1] + 1));
      const first = rows.length + 1;
      rows.push({ n: first, ops: [st('sc', back), st('skip', crownMax - back)], count: back, color: hs.color, turn: true, notes: [m('helmet_face_opening', { n: back })] });
      for (let i = 1; i < jawRows; i++) rows.push({ n: first + i, ops: [st('sc', back)], count: back, color: hs.color, turn: true });
      const notes: Msg[] = [m('helmet_mask', { color: hs.accent ?? hs.color, n: Math.round(d.eyeGap * 2.2) })];
      if (hs.accent) notes.push(m('helmet_stripe', { color: hs.accent }));
      return draft(id, 'headwear', m('recipe_helmet'), g.hookMm, {
        pieces: [{ id: 'hat', name: m('piece_helmet'), quantity: 1, start: { type: 'magic_ring', n: 6 }, rows, finish: { type: 'fasten_off' }, stuffing: 'none' }],
        notes,
        connects: [m('connect_hat', { crown: crownMax, head: d.max })],
      });
    }
  }
}

// ─── Accessories ───────────────────────────────────────────────────────────────────────────────
export function accessoryRecipe(c: Ctx, as: AccessorySpec): RecipeDraft {
  const g = c.dims.gauge;
  const H = c.dims.heightCm;
  const id = `accessory_${as.id}`;
  const e = c.dims.head.eyeRows;
  switch (as.type) {
    case 'football': {
      const len = as.sizeCm ?? Math.max(3, 0.18 * H);
      const counts = latheCounts(footballProfile(len, 0.62 * len), g);
      const placements: Placement[] = as.heldIn ? [{ what: m('what_ball'), onto: 'arm', rows: [1, Math.min(4, c.dims.arm.handRows + 2)], how: m(as.heldIn === 'right_hand' ? 'how_held_right' : 'how_held_left') }] : [];
      return draft(id, 'accessory', m('recipe_football'), g.hookMm, {
        pieces: [{ id: 'ball', name: m('piece_ball'), quantity: 1, start: { type: 'magic_ring', n: 6 }, rows: rowsFromCounts({ type: 'magic_ring', n: 6 }, counts, { color: () => as.color }), finish: { type: 'close' }, stuffing: 'firm', after: as.accent ? [m('ball_laces', { color: as.accent })] : [] }],
        placements,
        notes: [m('lathe_made', { cm: Math.round(len * 10) / 10 })],
        connects: [as.heldIn ? m('connect_held') : m('connect_standalone')],
      });
    }
    case 'ring_earrings': {
      const dcm = as.sizeCm ?? Math.max(1.2, 0.08 * H);
      const k = Math.max(2, Math.round(dcm / 2 / g.rowCm));
      const counts = increaseTo(0, 6 * k);
      return draft(id, 'accessory', m('recipe_earrings'), g.hookMm, {
        pieces: [{ id: 'earring', name: m('piece_earring'), quantity: 2, start: { type: 'magic_ring', n: 6, keepOpen: true }, rows: rowsFromCounts({ type: 'magic_ring', n: 6 }, counts, { color: () => as.color }), finish: { type: 'open' }, stuffing: 'none', after: [m('earring_flat')] }],
        placements: [{ what: m('what_earrings'), onto: 'head', rows: [e[0], Math.min(c.dims.head.rows, e[1] + 2)], how: m('how_earrings') }],
        connects: [m('connect_sewn_on')],
      });
    }
    case 'fang_necklace': {
      const R = Math.max(3, Math.round((as.sizeCm ?? 0.9) / g.rowCm));
      const counts = [4];
      for (let i = 1; i < R; i++) counts.push(Math.min(8, counts[i - 1] + (i % 2 === 1 ? 1 : 0)));
      const cord = Math.round(c.dims.body.neck * 1.3);
      const cordStart = { type: 'chain_row', n: cord } as const;
      const fangs = as.count ?? 5;
      return draft(id, 'accessory', m('recipe_fang_necklace'), g.hookMm, {
        pieces: [
          { id: 'fang', name: m('piece_fang'), quantity: fangs, start: { type: 'magic_ring', n: 4 }, rows: rowsFromCounts({ type: 'magic_ring', n: 4 }, counts, { color: () => as.color }), finish: { type: 'open' }, stuffing: 'none' },
          { id: 'cord', name: m('piece_cord'), quantity: 1, flat: true, start: cordStart, rows: [{ n: 1, ops: [st('slst', cord)], count: cord, color: as.accent ?? as.color }], finish: { type: 'open' }, stuffing: 'none' },
        ],
        placements: [{ what: m('what_necklace', { n: fangs }), onto: 'body', rows: [Math.max(1, bodyLayout(c, hasSkirt(c)).topTo - 1), bodyLayout(c, hasSkirt(c)).topTo], how: m('how_necklace') }],
        connects: [m('connect_necklace')],
      });
    }
    case 'hair_tie': {
      const start = { type: 'chain_ring', n: 10 } as const;
      return draft(id, 'accessory', m('recipe_hair_tie'), g.hookMm, {
        pieces: [{ id: 'tie', name: m('piece_tie'), quantity: 1, start, rows: rowsFromCounts(start, [10, 10], { color: () => as.color }), finish: { type: 'fasten_off' }, stuffing: 'none' }],
        placements: [{ what: m('what_tie'), onto: 'head', rows: [1, 3], how: m('how_tie') }],
        connects: [m('connect_tie')],
      });
    }
    case 'mask': {
      const W = as.sizeCm ?? 0.5 * H;
      const depth = 0.3 * W;
      // Shallow dome: a spherical cap of width W and depth `depth`, left open at the rim.
      const R = (W * W) / (8 * depth) + depth / 2;
      const profile: [number, number][] = [];
      for (let i = 0; i <= 40; i++) {
        const y = (depth * i) / 40;
        profile.push([y, Math.sqrt(Math.max(0, R * R - (R - y) * (R - y)))]);
      }
      const dome = latheCounts(profile, g, { closeEnd: false });
      const ear = [4, 6, 8, 10, 12, 12, 12];
      const eyeK = Math.max(2, Math.round((0.11 * W) / g.rowCm));
      const furN = Math.round((Math.PI * W) / 2 / g.stitchCm);
      const furStart = { type: 'chain_row', n: furN } as const;
      const pieces: Piece[] = [
        { id: 'mask', name: m('piece_mask'), quantity: 1, start: { type: 'magic_ring', n: 6 }, rows: rowsFromCounts({ type: 'magic_ring', n: 6 }, dome, { color: () => as.color }), finish: { type: 'fasten_off' }, stuffing: 'none', after: [m('mask_shape')] },
        { id: 'mask_ear', name: m('piece_mask_ear'), quantity: 2, start: { type: 'magic_ring', n: 4 }, rows: rowsFromCounts({ type: 'magic_ring', n: 4 }, ear, { color: () => as.color }), finish: { type: 'fold_close', n: 6 }, stuffing: 'none' },
        { id: 'mask_eye', name: m('piece_mask_eye'), quantity: 2, start: { type: 'magic_ring', n: 6, keepOpen: true }, rows: rowsFromCounts({ type: 'magic_ring', n: 6 }, increaseTo(0, 6 * eyeK), { color: () => as.accent ?? as.color }), finish: { type: 'open' }, stuffing: 'none' },
        { id: 'mask_fur', name: m('piece_mask_fur'), quantity: 1, flat: true, start: furStart, rows: rowsFromCounts(furStart, [furN, furN, furN, furN], { color: () => as.accent2 ?? 'white', flat: true, stitchAt: (r) => (r % 2 === 0 ? 'loop' : 'sc') }), finish: { type: 'open' }, stuffing: 'none', before: [m('loop_stitch_how')] },
      ];
      return draft(id, 'accessory', m('recipe_mask'), g.hookMm, {
        pieces,
        notes: [m('mask_assembly'), m('mask_lines', { color: as.accent2 ?? as.color })],
        connects: [m('connect_standalone')],
        approximate: true,
      });
    }
  }
}

// ─── Details ───────────────────────────────────────────────────────────────────────────────────
export function detailRecipe(c: Ctx, ds: DetailSpec): RecipeDraft {
  const g = c.dims.gauge;
  const L = bodyLayout(c, hasSkirt(c));
  const span = L.topTo - L.topFrom + 1;
  const dr = clamp(Math.round(span * 0.55), 3, 14);
  const a = L.topFrom + Math.floor((span - dr) / 2);
  const b = a + dr - 1;
  const widthSts = Math.max(2, Math.round(((dr * g.rowCm) / g.stitchCm) * 0.6)) * ds.value.length;
  const onto = c.integratedTop ? 'body' : 'top';
  let rows: [number, number] = [a, b];
  let front = Math.round(L.counts[a - 1] / 2);
  let heightCm = dr * g.rowCm;
  if (!c.integratedTop) {
    // On the removable top: its own rows, kept below the armholes where it is worked in rounds.
    const T = topLayout(c);
    const tb = Math.min(T.rowOver(b), T.armholeRow);
    const ta = Math.max(1, Math.min(T.rowOver(a), tb - 1));
    rows = [ta, tb];
    front = Math.round(T.n / 2);
    heightCm = (tb - ta + 1) * c.garmentGauge.rowCm;
  }
  const sides: Msg[] = ds.on === 'front' ? [m('side_front')] : ds.on === 'back' ? [m('side_back')] : [m('side_front'), m('side_back')];
  return draft(`detail_${ds.id}`, 'detail', m('recipe_number', { v: ds.value }), g.hookMm, {
    placements: sides.map((s) => ({ what: m('what_number', { v: ds.value, color: ds.color, side: s }), onto, rows, how: m('how_number', { w: widthSts, front }) })),
    notes: [m('number_embroidery', { h: Math.round(heightCm * 10) / 10 }), m('number_template_soon')],
    connects: [m('connect_detail', { a: rows[0], b: rows[1], piece: onto === 'body' ? m('piece_body') : m('piece_top') })],
  });
}
