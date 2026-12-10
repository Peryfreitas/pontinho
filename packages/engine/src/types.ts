/**
 * Core data model of the Pontinho engine.
 *
 * A Project (what she asked for) is turned by the planner into Recipes (what to crochet).
 * Every Recipe holds Pieces; every Piece holds Rows of stitch operations with exact counts.
 * Nothing here is language-specific: text is produced later by the renderer (PT-BR / EN-US).
 */

export type Lang = 'pt' | 'en';
export type Localized = Record<Lang, string>;

// ─── Messages (i18n keys with parameters; rendered by render/messages.ts) ───────────────────────
export interface Msg {
  key: string;
  p?: Record<string, string | number | Msg>;
}

// ─── Stitches ───────────────────────────────────────────────────────────────────────────────────
/** sc/hdc/dc/slst/loop: use 1, make 1 · inc: use 1, make 2 · inc3: use 1, make 3 (an oval's ends) · dec: use 2, make 1 · ch: use 0, make 1 · skip: use 1, make 0 */
export type StitchKind = 'sc' | 'inc' | 'inc3' | 'dec' | 'hdc' | 'dc' | 'slst' | 'loop' | 'ch' | 'skip';

/** Optional tag that changes how an operation is phrased (e.g. "sc 4 through the arm"). */
export type OpTag =
  | 'around_leg1' | 'on_chain' | 'around_leg2' | 'chain_back'
  | 'join_arm' | 'join_arm2';

export interface StitchOp { k: StitchKind; n: number; tag?: OpTag }
export interface RepeatOp { k: 'repeat'; ops: Op[]; times: number }
export type Op = StitchOp | RepeatOp;

// ─── Rows and pieces ────────────────────────────────────────────────────────────────────────────
export interface Row {
  /** 1-based number inside the piece. */
  n: number;
  ops: Op[];
  /** Stitches on the hook side after the row: what the next row works into. */
  count: number;
  /** Colour id in use for this row. The renderer announces changes. */
  color: string;
  loop?: 'BLO' | 'FLO';
  /** Flat work: ch 1 and turn at the end of the row. */
  turn?: boolean;
  /** Printed after the row. */
  notes?: Msg[];
}

export type Start =
  | { type: 'magic_ring'; n: number; keepOpen?: boolean }
  | { type: 'chain_ring'; n: number }
  | { type: 'chain_row'; n: number }
  /** An oval: a chain of n (plus 1 to turn), round 1 worked along both sides of it. */
  | { type: 'oval_chain'; n: number }
  | { type: 'legs_join'; legSts: number; bridge: number }
  | { type: 'from_rail'; piece: Msg; row: number; n: number };

export type Finish =
  | { type: 'close' }
  | { type: 'open' }
  | { type: 'fold_close'; n: number }
  | { type: 'continue'; into: Msg }
  | { type: 'fasten_off' };

export interface Piece {
  id: string;
  name: Msg;
  quantity: number;
  /** Make the second one as a mirror image where it matters (e.g. placement of a thumb, a stripe). */
  mirror?: boolean;
  flat?: boolean;
  start: Start;
  rows: Row[];
  finish: Finish;
  stuffing: 'firm' | 'light' | 'none';
  before?: Msg[];
  after?: Msg[];
  /** Extra yarn used outside the rows (strands, embroidery), in cm per colour. */
  extraYarnCm?: Record<string, number>;
}

// ─── Recipes ────────────────────────────────────────────────────────────────────────────────────
export type PartKind =
  | 'head' | 'hair' | 'body' | 'arms' | 'legs' | 'garment' | 'headwear'
  | 'accessory' | 'detail' | 'extra' | 'colour_plan' | 'assembly' | 'cover';

export interface Placement {
  /** What is placed (rendered). */
  what: Msg;
  /** Target piece id (validated against the project's pieces or the base's dimensions). */
  onto: string;
  /** Row range on the target piece. */
  rows: [number, number];
  /** Free text: how / where around the round. */
  how?: Msg;
}

export interface Materials {
  hookMm: number;
  /** grams per colour id */
  yarn: Record<string, number>;
  eyesMm?: number;
  eyesPairs?: number;
  stuffingG: number;
  extras: Msg[];
}

export interface Recipe {
  id: string;
  kind: PartKind;
  title: Msg;
  /** Shown in the "connects to" box. */
  connects: Msg[];
  pieces: Piece[];
  placements: Placement[];
  notes: Msg[];
  materials: Materials;
  minutes: number;
  approximate?: boolean;
  /** Garments and accessories that use a bigger hook than the doll. */
  hookMm: number;
}

// ─── Yarn and gauge ─────────────────────────────────────────────────────────────────────────────
export type YarnClass = 'fine_cotton' | 'amigurumi' | 'worsted' | 'chenille';

/**
 * How she makes her single crochet (Brazilian names):
 * - 'v': ponto V, the standard sc: yarn over to pull up the loop and yarn over to close;
 * - 'x_false': X falso: yarn under to pull up the loop, yarn over to close;
 * - 'x_true': X verdadeiro: yarn under both times.
 */
export type StitchStyle = 'v' | 'x_false' | 'x_true';

export interface Gauge {
  yarn: YarnClass;
  hookMm: number;
  /** Height of one round of sc, cm. */
  rowCm: number;
  /** Width of one sc, cm. */
  stitchCm: number;
  metersPerGram: number;
  /** Her single crochet, when known (only printed: the size is already in rowCm and stitchCm). */
  stitch?: StitchStyle;
}

export interface PaletteColor {
  id: string;
  name: Localized;
  hex: string;
}

// ─── Shared dimensions: every recipe of a project is generated against one set ────────────────
export interface Dims {
  source: 'template' | 'base';
  baseName?: string;
  heightCm: number;
  gauge: Gauge;
  head: {
    shape: 'round' | 'wide_oval';
    max: number;
    incRows: number;
    plainRows: number;
    /** Neck opening of the socket head (0 when the head is closed). */
    neck: number;
    rows: number;
    /** Eyes go between these two rows (counted from the top). */
    eyeRows: [number, number];
    eyeGap: number;
    eyeMm: number;
  };
  body: {
    start: number;
    max: number;
    rows: number;
    neck: number;
    neckRows: number;
    waistRow: number;
    armRow: number;
  };
  arm: { sts: number; rows: number; hand: number; handRows: number; attach: 'joined' | 'sewn' };
  leg: {
    sts: number;
    rows: number;
    foot: number;
    footRows: number;
    bridge: number;
    join: 'joined' | 'sewn';
    standing: boolean;
  };
  /**
   * Four legs and half horse: the lying body, a closed oval worked from the back end to the chest.
   * Half fish: `tail` is the mermaid's tail (a tube from the fin to the torso) and its fin.
   */
  trunk?: { max: number; incRows: number; plainRows: number; rows: number };
  /** Four legs: a neck, an open tube worked from the head end (top) to the body end (base). */
  beastNeck?: { top: number; base: number; rows: number };
  tail?: { lengthCm: number; baseCm: number; tipCm: number; finLengthCm: number; finWidthCm: number };
}

/** "My bases": the doll she already makes. Only the key numbers; the rest is derived. */
export interface Base {
  name: string;
  heightCm: number;
  yarn: YarnClass;
  hookMm: number;
  stitch?: StitchStyle;
  /** Measured gauge, if she did the calibration disc. */
  rowCm?: number;
  stitchCm?: number;
  /** Every `rows` below is the piece's total: the number of its last round in her own pattern. */
  head: { shape: 'round' | 'wide_oval'; max: number; rows: number; neck: number; eyeRows?: [number, number]; eyeGap?: number };
  body: { start: number; max: number; rows: number; neck: number };
  arm: { sts: number; rows: number; attach: 'joined' | 'sewn' };
  leg: { sts: number; rows: number; foot: number; bridge: number; join: 'joined' | 'sewn'; standing: boolean };
}
