/** Head (with face and ears) and hair (with facial hair). */
import type { Msg, Piece, Placement } from '../types';
import { classicCounts, clamp, increaseTo } from '../geometry';
import { gradientOps, m, noteAt, rowsFromCounts } from '../build';
import { st } from '../distribute';
import { type Ctx, type RecipeDraft, draft } from './ctx';

export function headRecipe(c: Ctx): RecipeDraft {
  const d = c.dims.head;
  const f = c.ch.face;
  const skin = c.ch.outfit.skin;
  const end = c.headSocket ? d.neck : 6;
  const counts = classicCounts(d.max, d.plainRows, end);
  const rows = rowsFromCounts({ type: 'magic_ring', n: 6 }, counts, { color: () => skin });
  const [e1, e2] = d.eyeRows;
  const firstDec = d.incRows + d.plainRows + 1;
  const safety = f.eyes === 'safety' && !c.forBaby;
  noteAt(rows, firstDec + 1, safety ? m('eyes_insert_now') : m('embroider_eyes_now'), m('stuff_as_you_go'));

  const pieces: Piece[] = [
    {
      id: 'head',
      name: m('piece_head'),
      quantity: 1,
      start: { type: 'magic_ring', n: 6 },
      rows,
      finish: c.headSocket ? { type: 'open' } : { type: 'close' },
      stuffing: 'firm',
      before: [m('head_round_start')],
      after: c.headSocket ? [m('head_socket_opening', { n: d.neck })] : [],
    },
  ];
  const H = rows.length;
  const r = (x: number) => clamp(x, 1, H);
  const placements: Placement[] = [];
  placements.push({
    what: safety ? m('what_safety_eyes', { mm: d.eyeMm }) : m('what_embroidered_eyes', { color: f.eyeColor }),
    onto: 'head',
    rows: [e1, e2],
    how: m('how_eyes', { gap: d.eyeGap }),
  });
  if (f.brows) placements.push({ what: m('what_brows', { color: f.brows }), onto: 'head', rows: [r(e1 - 2), r(e1 - 2)], how: m('how_brows') });
  if (f.lashes) placements.push({ what: m('what_lashes', { color: f.lashes }), onto: 'head', rows: [e1, e2], how: m('how_lashes') });
  if (f.nose) placements.push({ what: m('what_nose', { color: f.nose }), onto: 'head', rows: [r(e2 + 1), r(e2 + 2)], how: m('how_nose') });
  if (f.mouth) placements.push({ what: m('what_mouth', { color: f.mouth }), onto: 'head', rows: [r(e2 + 4), r(e2 + 4)], how: m('how_mouth', { w: Math.max(2, Math.round(d.eyeGap / 2)) }) });
  if (f.blush) placements.push({ what: m('what_blush', { color: f.blush }), onto: 'head', rows: [r(e2 + 1), r(e2 + 2)], how: m('how_blush') });
  for (const mark of f.marks ?? []) {
    if (mark.shape === 'cheek_triangles')
      placements.push({ what: m('what_cheek_marks', { color: mark.color }), onto: 'head', rows: [r(e2 + 1), r(e2 + 4)], how: m('how_cheek_marks') });
    else {
      // With hair the hairline sits just above the brows, so the mark goes between the brows instead of under the hair.
      const rows: [number, number] = c.ch.hair ? [r(e1 - 2), r(e1 - 1)] : [r(e1 - 6), r(e1 - 3)];
      placements.push({ what: m('what_forehead_mark', { color: mark.color }), onto: 'head', rows, how: m('how_forehead_mark') });
    }
  }
  if (f.ears) {
    pieces.push({
      id: 'ear',
      name: m('piece_ear'),
      quantity: 2,
      start: { type: 'magic_ring', n: 6, keepOpen: true },
      rows: rowsFromCounts({ type: 'magic_ring', n: 6 }, [6], { color: () => skin }),
      finish: { type: 'open' },
      stuffing: 'none',
      after: [m('ear_fold')],
    });
    placements.push({ what: m('what_ears'), onto: 'head', rows: [e1, r(e2 + 2)], how: m('how_ears', { s: Math.round(d.max / 5) }) });
  }
  const notes: Msg[] = [m('face_embroidery_tip')];
  if (c.forBaby) notes.push(m('baby_eyes'));
  else if (safety) notes.push(m('safety_eyes_warning'));
  return {
    ...draft('head', 'head', m('recipe_head'), c.dims.gauge.hookMm, {
      pieces,
      placements,
      notes,
      connects: [c.headSocket ? m('connect_head_socket', { n: d.neck }) : c.make.body || c.fitMode === 'my_base' ? m('connect_head_sewn') : m('connect_standalone')],
    }),
    eyes: safety ? { mm: d.eyeMm, pairs: 1 } : undefined,
  };
}

export function hairRecipe(c: Ctx): RecipeDraft | null {
  const hair = c.ch.hair;
  if (!hair) return null;
  const d = c.dims.head;
  const g = c.dims.gauge;
  const [e1, e2] = d.eyeRows;
  const pieces: Piece[] = [];
  const placements: Placement[] = [];
  const notes: Msg[] = [];
  const extraYarnCm: Record<string, number> = {};
  const hairline = Math.max(d.incRows, e1 - 3);
  const nape = d.incRows + d.plainRows;

  if (hair.technique === 'cap' || hair.technique === 'loop_fur') {
    const counts = [...increaseTo(0, d.max)];
    const plain = Math.max(1, hairline - d.incRows);
    for (let i = 0; i < plain; i++) counts.push(d.max);
    const loops: Record<number, 'BLO'> = {};
    if (hair.texture === 'ridged') for (let n = 3; n <= counts.length; n++) loops[n] = 'BLO';
    const rows = rowsFromCounts({ type: 'magic_ring', n: 6 }, counts, {
      color: () => hair.color,
      loops,
      stitchAt: hair.technique === 'loop_fur' ? (n) => (n > 2 && n % 2 === 0 ? 'loop' : 'sc') : undefined,
    });
    // Back flap: rows over the back of the head down to the nape and beyond for longer hair.
    const flapRows = Math.max(0, nape - hairline) + Math.round(hair.lengthCm / g.rowCm);
    if (flapRows > 0) {
      const back = Math.max(6, 2 * Math.round((0.6 * d.max) / 2));
      const first = rows.length + 1;
      rows.push({ n: first, ops: [st('sc', back), st('skip', d.max - back)], count: back, color: hair.color, turn: true, notes: [m('flap_start', { n: back })] });
      for (let i = 1; i < flapRows; i++) rows.push({ n: first + i, ops: [st('sc', back)], count: back, color: hair.color, turn: true });
    }
    pieces.push({
      id: 'hair_cap',
      name: m('piece_hair_cap'),
      quantity: 1,
      start: { type: 'magic_ring', n: 6 },
      rows,
      finish: { type: 'open' },
      stuffing: 'none',
      before: hair.texture === 'ridged' ? [m('ridged_texture')] : hair.technique === 'loop_fur' ? [m('loop_fur_cap')] : [],
    });
    placements.push({ what: m('what_hair_cap'), onto: 'head', rows: [1, hairline], how: m('how_hair_cap') });
  }

  if (hair.technique === 'locs') {
    // Strand map: every other stitch on every other round, leaving the face free near the hairline.
    const headCounts = classicCounts(d.max, d.plainRows, c.headSocket ? d.neck : 6);
    let strands = 0;
    const lines: string[] = [];
    for (let r = 2; r <= hairline; r += 2) {
      const cnt = headCounts[r - 1];
      const nearFace = r >= hairline - 3;
      const n = Math.floor((nearFace ? cnt * 0.65 : cnt) / 2);
      strands += n;
      lines.push(`${r}:${n}`);
    }
    const cut = Math.round(2 * (hair.lengthCm + 2));
    extraYarnCm[hair.color] = (extraYarnCm[hair.color] ?? 0) + strands * cut;
    notes.push(m('locs_cut', { s: strands, cm: cut }));
    notes.push(m('locs_attach', { map: lines.join(' · ') }));
    notes.push(m('locs_face_free'));
    placements.push({ what: m('what_locs', { s: strands }), onto: 'head', rows: [2, hairline], how: m('how_locs') });
  }

  if (hair.fringe && hair.fringe.strands > 0) {
    const n = Math.max(4, Math.round(hair.fringe.lengthCm / g.stitchCm));
    pieces.push({
      id: 'fringe',
      name: m('piece_fringe_lock'),
      quantity: hair.fringe.strands,
      flat: true,
      start: { type: 'chain_row', n },
      rows: [{ n: 1, ops: gradientOps(n), count: n, color: hair.color }],
      finish: { type: 'open' },
      stuffing: 'none',
      after: [m('fringe_curl')],
    });
    placements.push({ what: m('what_fringe', { n: hair.fringe.strands }), onto: 'head', rows: [Math.max(1, hairline - 1), hairline], how: m('how_fringe') });
  }

  if (hair.facial?.moustache) {
    const n = Math.max(6, Math.round(d.eyeGap * 0.8));
    pieces.push({
      id: 'moustache',
      name: m('piece_moustache'),
      quantity: 1,
      flat: true,
      start: { type: 'chain_row', n },
      rows: [{ n: 1, ops: [st('slst', 1), st('sc', 1), st('hdc', n - 4), st('sc', 1), st('slst', 1)], count: n, color: hair.facial.color }],
      finish: { type: 'open' },
      stuffing: 'none',
    });
    placements.push({ what: m('what_moustache'), onto: 'head', rows: [Math.min(e2 + 3, d.rows), Math.min(e2 + 3, d.rows)], how: m('how_moustache') });
  }
  if (hair.facial?.beard) {
    // On a round body (one ball) the jaw is just under the mouth, not at the bottom of the ball.
    const jaw = Math.min(d.rows - 1, c.ch.template === 'round_feet' ? e2 + 6 : nape);
    notes.push(m('beard_lines', { a: jaw, b: jaw + 1, color: hair.facial.color }));
    placements.push({ what: m('what_beard'), onto: 'head', rows: [jaw, jaw + 1], how: m('how_beard') });
    extraYarnCm[hair.facial.color] = (extraYarnCm[hair.facial.color] ?? 0) + Math.round(d.max * g.stitchCm * 2.5);
  }
  if (hair.tie) notes.push(m('locs_tie'));

  return {
    ...draft('hair', 'hair', hair.facial?.beard || hair.facial?.moustache ? m('recipe_hair_beard') : m('recipe_hair'), g.hookMm, {
      pieces,
      placements,
      notes,
      connects: [hair.technique === 'locs' ? m('connect_hair_locs', { a: 2, b: hairline }) : m('connect_hair', { a: 1, b: hairline })],
    }),
    extraYarnCm,
  };
}
