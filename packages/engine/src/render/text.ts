/**
 * Renderer: recipes → language-specific blocks (for the app) or Markdown (for files).
 * Typography follows the library: `N. instrução (contagem)`, ranges `10-20.`, colour banners.
 */
import type { Lang, Materials, Msg, Op, PaletteColor, Piece, Recipe, Row, StitchOp, StitchStyle } from '../types';
import type { Cover, Output } from '../planner';
import { MESSAGES } from './messages';

export type Block =
  | { t: 'title'; text: string }
  | { t: 'subtitle'; text: string }
  | { t: 'h'; text: string }
  | { t: 'p'; text: string; tone?: 'note' | 'warn' }
  /** from/to: the first and last round when identical rounds are written as one ("Rnds 4-6"). */
  | { t: 'row'; label: string; text: string; count: string; from?: number; to?: number }
  | { t: 'color'; text: string; hex?: string }
  | { t: 'list'; title?: string; items: string[]; ordered?: boolean };

export interface RenderedRecipe {
  id: string;
  kind: string;
  title: string;
  blocks: Block[];
}

const num = (lang: Lang, x: number) => (Number.isInteger(x) ? String(x) : lang === 'pt' ? String(x).replace('.', ',') : String(x));

export class Renderer {
  /** Her single crochet: named in the abbreviations when known. */
  stitch?: StitchStyle;
  /** Pieces the body plan calls by another name (see Output.pieceNames). */
  pieceNames?: Record<string, Msg>;

  constructor(readonly lang: Lang, readonly palette: PaletteColor[]) {}

  colorName(id: string): string {
    return this.palette.find((c) => c.id === id)?.name[this.lang] ?? id;
  }
  colorHex(id: string): string | undefined {
    return this.palette.find((c) => c.id === id)?.hex;
  }

  /** Render a message; `color` params are palette ids, nested messages are rendered first. */
  t(msg: Msg): string {
    const entry = MESSAGES[msg.key];
    if (!entry) return `⟦${msg.key}⟧`;
    const p: Record<string, string> = {};
    for (const [k, v] of Object.entries(msg.p ?? {})) {
      if (typeof v === 'object') p[k] = this.t(v);
      else if (k === 'color') p[k] = this.colorName(String(v));
      else p[k] = typeof v === 'number' ? num(this.lang, v) : String(v);
    }
    return entry[this.lang](p).replace(/§([^§]+)§/g, (_, id: string) => this.colorName(id));
  }

  op(o: Op, inGroup: boolean, last: boolean): string {
    const pt = this.lang === 'pt';
    if (o.k === 'repeat') {
      const inner = o.ops.map((x, i) => this.op(x, true, i === o.ops.length - 1)).join(', ');
      const nested = o.ops.some((x) => x.k === 'repeat');
      return nested ? `[${inner}] x${o.times}` : `(${inner}) x${o.times}`;
    }
    const n = o.n;
    const s = o as StitchOp;
    if (s.tag) {
      const T: Record<string, [string, string]> = {
        around_leg1: [`${n} pb ao redor da perna 1`, `sc ${n} around leg 1`],
        on_chain: [`${n} pb nas correntinhas`, `sc ${n} along the chain`],
        around_leg2: [`${n} pb ao redor da perna 2`, `sc ${n} around leg 2`],
        chain_back: [`${n} pb do outro lado das correntinhas`, `sc ${n} on the other side of the chain`],
        join_arm: [`${n} pb pegando as duas camadas do braço junto com o corpo`, `sc ${n} through both layers of the arm and the body`],
        join_arm2: [`${n} pb pegando o outro braço da mesma forma`, `sc ${n} joining the other arm the same way`],
      };
      return T[s.tag][pt ? 0 : 1];
    }
    switch (o.k) {
      case 'sc': return pt ? `${n} pb` : `sc ${n}`;
      case 'inc': return inGroup && n === 1 ? (pt ? 'aum' : 'inc') : pt ? `${n} aum` : n === 1 ? 'inc' : `inc x${n}`;
      case 'inc3': return n === 1 ? (pt ? '3 pb no mesmo ponto' : '3 sc in the same st') : pt ? `3 pb em cada um dos próximos ${n} pontos` : `3 sc in each of the next ${n} sts`;
      case 'dec': return inGroup && n === 1 ? (pt ? 'dim' : 'dec') : pt ? `${n} dim` : n === 1 ? 'dec' : `dec x${n}`;
      case 'hdc': return pt ? `${n} mpa` : `hdc ${n}`;
      case 'dc': return pt ? `${n} pa` : `dc ${n}`;
      case 'slst': return pt ? `${n} pbx` : `sl st ${n}`;
      case 'loop': return pt ? `${n} pontos argola` : `loop st ${n}`;
      case 'ch': return pt ? `${n} corr` : `ch ${n}`;
      case 'skip':
        if (last && !inGroup) return pt ? `deixe os ${n} pontos restantes sem trabalhar` : `leave the remaining ${n} sts unworked`;
        return pt ? `pule ${n} pts` : `skip ${n}`;
    }
  }

  ops(ops: Op[]): string {
    return ops.map((o, i) => this.op(o, false, i === ops.length - 1)).join(', ');
  }

  /** Rows of a piece, merging identical consecutive plain rows into ranges. */
  rows(p: Piece): Block[] {
    const pt = this.lang === 'pt';
    const out: Block[] = [];
    let color: string | null = null;
    const same = (a: Row, b: Row) =>
      a.count === b.count && a.color === b.color && a.loop === b.loop && !!a.turn === !!b.turn && !a.notes?.length &&
      a.ops.length === 1 && JSON.stringify(a.ops) === JSON.stringify(b.ops);
    for (let i = 0; i < p.rows.length; i++) {
      const r = p.rows[i];
      if (r.color !== color) {
        out.push({ t: 'color', text: this.t({ key: color === null ? 'color_start' : 'color_change', p: { name: this.colorName(r.color) } }), hex: this.colorHex(r.color) });
        color = r.color;
      }
      let j = i;
      // A turned row run stops before the last row, which has no "ch 1, turn".
      const lastMergeable = r.turn ? p.rows.length - 2 : p.rows.length - 1;
      // Row 1 of a magic ring or a chain row carries its own wording, so it never merges.
      const ownFirst = p.start.type === 'magic_ring' || p.start.type === 'chain_row' || p.start.type === 'oval_chain';
      while ((i > 0 || !ownFirst) && j + 1 <= lastMergeable && same(p.rows[j], p.rows[j + 1])) j++;
      const a = r.n;
      const b = p.rows[j].n;
      const flat = !!r.turn || !!p.flat;
      const label = pt ? (a === b ? `${a}.` : `${a}-${b}.`) : flat ? (a === b ? `Row ${a}:` : `Rows ${a}-${b}:`) : a === b ? `Rnd ${a}:` : `Rnds ${a}-${b}:`;
      let text: string;
      if (i === 0 && p.start.type === 'magic_ring' && r.ops.length === 1 && r.ops[0].k === 'sc') text = this.t({ key: 'row1_mr', p: { n: r.count } });
      else text = (i === 0 && (p.start.type === 'chain_row' || p.start.type === 'oval_chain') ? this.t({ key: 'row1_from_2nd' }) : '') + this.ops(r.ops);
      if (r.loop === 'BLO') text = (pt ? 'Pela alça de trás: ' : '(BLO) ') + text;
      if (r.loop === 'FLO') text = (pt ? 'Pela alça da frente: ' : '(FLO) ') + text;
      if (flat && j < p.rows.length - 1) text += pt ? ' — 1 corr, vire' : ' — ch 1, turn';
      out.push({ t: 'row', label, text, count: `(${p.rows[j].count})`, ...(a !== b ? { from: a, to: b } : {}) });
      for (const n of p.rows[j].notes ?? []) out.push({ t: 'p', text: this.t(n), tone: 'note' });
      i = j;
    }
    return out;
  }

  piece(p: Piece): Block[] {
    const out: Block[] = [{ t: 'h', text: `${this.t(p.name)}${p.quantity > 1 ? ` ${this.t({ key: 'qty', p: { n: p.quantity } })}` : ''}` }];
    if (p.mirror) out.push({ t: 'p', text: this.t({ key: 'mirror' }), tone: 'note' });
    for (const b of p.before ?? []) out.push({ t: 'p', text: this.t(b) });
    const s = p.start;
    if (s.type === 'magic_ring' && s.keepOpen) out.push({ t: 'p', text: this.t({ key: 'start_mr_open' }) });
    if (s.type === 'chain_row') out.push({ t: 'p', text: this.t({ key: 'start_chain_row', p: { n: s.n + 1 } }) });
    if (s.type === 'chain_ring') out.push({ t: 'p', text: this.t({ key: 'start_chain_ring', p: { n: s.n } }) });
    if (s.type === 'oval_chain') out.push({ t: 'p', text: this.t({ key: 'start_oval_chain', p: { n: s.n + 1 } }) });
    if (s.type === 'from_rail') out.push({ t: 'p', text: this.t({ key: 'start_from_rail', p: { row: s.row, prev: s.row - 1, piece: s.piece } }) });
    out.push(...this.rows(p));
    const f = p.finish;
    if (p.stuffing !== 'none') out.push({ t: 'p', text: this.t({ key: p.stuffing === 'light' ? 'stuff_light' : f.type === 'close' ? 'stuff_firm_close' : 'stuff_firm' }) });
    const fin: Msg =
      f.type === 'close' ? { key: 'finish_close' }
      : f.type === 'open' ? { key: 'finish_open' }
      : f.type === 'fold_close' ? { key: 'finish_fold', p: { n: f.n } }
      : f.type === 'continue' ? { key: 'finish_continue', p: { into: f.into } }
      : { key: 'finish_fasten' };
    if (!(p.after?.length && f.type === 'fasten_off' && p.after.some((a) => a.key.startsWith('leg2_')))) out.push({ t: 'p', text: this.t(fin) });
    for (const a of p.after ?? []) out.push({ t: 'p', text: this.t(a) });
    return out;
  }

  materials(mt: Materials): string[] {
    const items = [this.t({ key: 'mat_hook', p: { mm: mt.hookMm } })];
    for (const [c, g] of Object.entries(mt.yarn)) items.push(this.t({ key: 'mat_yarn', p: { name: this.colorName(c), g } }));
    if (mt.eyesMm) items.push(this.t({ key: 'mat_eyes', p: { n: mt.eyesPairs ?? 1, mm: mt.eyesMm } }));
    if (mt.stuffingG) items.push(this.t({ key: 'mat_stuffing', p: { g: mt.stuffingG } }));
    for (const x of mt.extras) items.push(this.t(x));
    items.push(this.t({ key: 'mat_needle' }));
    return items;
  }

  duration(min: number): string {
    return min >= 90 ? this.t({ key: 'hours', p: { h: num(this.lang, Math.round(min / 30) / 2) } }) : this.t({ key: 'minutes', p: { m: min } });
  }

  abbreviations(r: Recipe): string[] {
    const kinds = new Set<string>();
    const walk = (ops: Op[]) => ops.forEach((o) => (o.k === 'repeat' ? walk(o.ops) : kinds.add(o.k)));
    let blo = false;
    let flo = false;
    let mr = false;
    for (const p of r.pieces) {
      if (p.start.type === 'magic_ring') mr = true;
      if (p.start.type === 'chain_row' || p.start.type === 'chain_ring' || p.start.type === 'oval_chain') kinds.add('ch');
      for (const row of p.rows) {
        walk(row.ops);
        if (row.loop === 'BLO') blo = true;
        if (row.loop === 'FLO') flo = true;
      }
    }
    const pt = this.lang === 'pt';
    const D: Record<string, [string, string]> = {
      mr: ['AM = anel mágico', 'MR = magic ring'],
      sc: this.stitch ? [this.t({ key: `abbr_sc_${this.stitch}` }), this.t({ key: `abbr_sc_${this.stitch}` })] : ['pb = ponto baixo', 'sc = single crochet'],
      inc: ['aum = aumento (2 pb no mesmo ponto)', 'inc = increase (2 sc in the same stitch)'],
      dec: ['dim = diminuição (2 pontos juntos, de preferência invisível)', 'dec = decrease (2 sts together, invisible dec recommended)'],
      hdc: ['mpa = meio ponto alto', 'hdc = half double crochet'],
      dc: ['pa = ponto alto', 'dc = double crochet'],
      slst: ['pbx = ponto baixíssimo', 'sl st = slip stitch'],
      loop: ['ponto argola = pb com laçada (pelo)', 'loop st = loop stitch (fur)'],
      ch: ['corr = correntinha', 'ch = chain'],
      blo: ['alça de trás = só a alça de trás do ponto', 'BLO = back loop only'],
      flo: ['alça da frente = só a alça da frente do ponto', 'FLO = front loop only'],
    };
    const out: string[] = [];
    if (mr) out.push(D.mr[pt ? 0 : 1]);
    for (const k of ['sc', 'inc', 'dec', 'hdc', 'dc', 'slst', 'loop', 'ch']) if (kinds.has(k)) out.push(D[k][pt ? 0 : 1]);
    if (blo) out.push(D.blo[pt ? 0 : 1]);
    if (flo) out.push(D.flo[pt ? 0 : 1]);
    return out;
  }

  placement(r: Recipe, pieceName: (id: string) => string): string[] {
    return r.placements.map((pl) =>
      this.t({ key: 'place_on', p: { what: pl.what, piece: pieceName(pl.onto), rows: { key: 'place_rows', p: { a: pl.rows[0], b: pl.rows[1] } }, how: pl.how ?? '' } }),
    );
  }

  recipe(r: Recipe): RenderedRecipe {
    const blocks: Block[] = [{ t: 'title', text: this.t(r.title) }];
    if (r.minutes > 0) blocks.push({ t: 'subtitle', text: this.t({ key: 'time', p: { t: this.duration(r.minutes) } }) });
    if (r.approximate) blocks.push({ t: 'p', text: this.t({ key: 'approximate' }), tone: 'warn' });
    if (r.connects.length) blocks.push({ t: 'list', title: this.t({ key: 'sec_connects' }), items: r.connects.map((c) => this.t(c)) });
    if (r.kind !== 'assembly' && r.kind !== 'colour_plan') blocks.push({ t: 'list', title: this.t({ key: 'sec_materials' }), items: this.materials(r.materials) });
    const ab = this.abbreviations(r);
    if (ab.length) blocks.push({ t: 'list', title: this.t({ key: 'sec_abbrev' }), items: ab });
    for (const p of r.pieces) blocks.push(...this.piece(p));
    const pieceName = (id: string) => this.t(this.pieceNames?.[id] ?? { key: id === 'leg' ? 'piece_leg' : id === 'arm' ? 'piece_arm' : `piece_${id}` });
    const stepsOnly = r.kind === 'assembly' || r.kind === 'colour_plan';
    if (r.notes.length) blocks.push({ t: 'list', title: stepsOnly ? undefined : this.t({ key: 'sec_notes' }), items: r.notes.map((n) => this.t(n)) });
    if (r.placements.length) blocks.push({ t: 'list', title: this.t({ key: 'sec_placements' }), items: this.placement(r, pieceName) });
    return { id: r.id, kind: r.kind, title: this.t(r.title), blocks };
  }

  cover(c: Cover, out: Output): RenderedRecipe {
    const blocks: Block[] = [{ t: 'title', text: c.name[this.lang] }];
    const sub: Msg = c.free ? { key: 'cover_free', p: { n: c.free.pieces } } : c.object ? { key: `cover_${c.object.kind === 'flat' ? 'object' : c.object.kind}`, p: { w: c.object.widthCm, l: c.object.lengthCm, h: c.object.heightCm ?? 0 } } : c.fit === 'whole_character' ? { key: 'cover_whole', p: { h: Math.round(c.heightCm) } } : c.fit === 'my_base' ? { key: 'cover_base', p: { base: c.baseName ?? '' } } : { key: 'cover_standalone' };
    blocks.push({ t: 'subtitle', text: this.t(sub) });
    const g = c.gauge;
    const gp = { yarn: { key: `yarn_${g.yarn}` }, mm: g.hookMm, row: g.rowCm, st: g.stitchCm };
    const size = [this.t(g.stitch ? { key: 'cover_gauge_stitch', p: { ...gp, stitch: { key: `stitch_${g.stitch}` } } } : { key: 'cover_gauge', p: gp })];
    if (g.stitch === 'x_true') size.push(this.t({ key: 'cover_x_true' }));
    blocks.push({ t: 'list', title: this.t({ key: 'sec_size' }), items: size });
    blocks.push({ t: 'list', title: this.t({ key: 'sec_order' }), items: c.order.map((o) => (o.minutes > 0 ? `${this.t(o.title)} — ${this.duration(o.minutes)}` : this.t(o.title))), ordered: true });
    blocks.push({ t: 'p', text: this.t({ key: 'cover_total_time', p: { t: this.duration(c.minutes) } }) });
    blocks.push({ t: 'list', title: this.t({ key: 'sec_materials' }), items: this.materials(c.totals) });
    if (c.notCrochet.length) blocks.push({ t: 'list', title: this.t({ key: 'sec_not_crochet' }), items: c.notCrochet.map((x) => x[this.lang]) });
    if (out.issues.length) blocks.push({ t: 'list', title: this.t({ key: 'sec_issues' }), items: out.issues.map((i) => `${i.level}: ${i.where}: ${i.message}`) });
    return { id: 'cover', kind: 'cover', title: c.name[this.lang], blocks };
  }
}

export function renderOutput(out: Output, lang: Lang): RenderedRecipe[] {
  const r = new Renderer(lang, out.palette);
  r.stitch = out.dims.gauge.stitch;
  r.pieceNames = out.pieceNames;
  const showCover = out.recipes.length > 1;
  return [...(showCover ? [r.cover(out.cover, out)] : []), ...out.recipes.map((x) => r.recipe(x))];
}

export function toMarkdown(rs: RenderedRecipe[]): string {
  const lines: string[] = [];
  for (const r of rs) {
    for (const b of r.blocks) {
      switch (b.t) {
        case 'title': lines.push(`\n# ${b.text}\n`); break;
        case 'subtitle': lines.push(`*${b.text}*\n`); break;
        case 'h': lines.push(`\n### ${b.text}\n`); break;
        case 'p': lines.push(`${b.tone === 'warn' ? '> ⚠ ' : b.tone === 'note' ? '> ' : ''}${b.text}\n`); break;
        case 'color': lines.push(`**${b.text}**\n`); break;
        case 'row': lines.push(`${b.label} ${b.text} ${b.count}  `); break;
        case 'list': lines.push(`${b.title ? `\n**${b.title}**\n` : ''}${b.items.map((x, i) => (b.ordered ? `${i + 1}. ${x}` : `- ${x}`)).join('\n')}\n`); break;
      }
    }
    lines.push('\n---');
  }
  return lines.join('\n').replace(/\n{3,}/g, '\n\n');
}
