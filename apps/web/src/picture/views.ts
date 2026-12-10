/**
 * Several pictures of one character (roadmap item 8). The character is read from the main picture; she can add a side,
 * back, front or close-up view of it. Each view is scaled to the main picture: a whole-character view by the
 * character's height, a close-up by its head (she sets two lines, on the top of the head and on the chin).
 *
 * From a side view the app reads how far a snout and a belly stick out and what sticks out behind (a tail, wings);
 * from a back view, how far the hair hangs. A character sheet (front, side and back in one picture) is split into views.
 */
import type { BodyPlan, CharacterSpec, ExtraAt, ExtraKind } from '@pontinho/engine';
import { measure, solidPixels, type Mask, type Measures, type Swatch } from './analyze';
import type { Analysis } from './toSpec';

export type ViewKind = 'front' | 'side' | 'back' | 'close';
/** The kinds of view she can add, in the order they are offered. */
export const VIEW_KINDS: ViewKind[] = ['side', 'back', 'front', 'close'];
/** Views besides the main picture. */
export const MAX_VIEWS = 4;

/** Rows of a close-up: the top of the head and the chin. */
export interface HeadLines {
  top: number;
  chin: number;
}

/** What she keeps of a view (with the main picture's SavedPicture). */
export interface SavedView {
  id: string;
  kind: ViewKind;
  /** JPEG data URL at the analysis size. */
  dataUrl: string;
  /** Run-length cut-out (see encodeMask). */
  mask: string;
  head?: HeadLines;
}

/** A view as the readings need it: its size, cut-out and colours. */
export interface ViewPic {
  width: number;
  height: number;
  mask: Mask;
  index: Uint8Array;
  swatches: Swatch[];
}

const SIDE_MAIN: BodyPlan[] = ['four_legs', 'half_horse'];
/** The main picture shows the front, except for animals on four legs and centaurs, which are read from the side. */
export const mainKind = (plan: BodyPlan): 'front' | 'side' => (SIDE_MAIN.includes(plan) ? 'side' : 'front');

// ─── Scale ───────────────────────────────────────────────────────────────────────────────────────
/** Centimetres per pixel of a whole-character picture: from the top of the head to the feet it is `heightCm` tall. */
export const cmPerPx = (m: Pick<Measures, 'headTop' | 'bottom'>, heightCm: number) => heightCm / Math.max(1, m.bottom - m.headTop + 1);

/** A close-up's centimetres per pixel: its head, from the top to the chin, is as tall as in the main picture. */
export function closeCmPerPx(main: Measures, heightCm: number, head: HeadLines): number {
  return ((main.neck - main.headTop) * cmPerPx(main, heightCm)) / Math.max(1, head.chin - head.top);
}

/** A close-up's outline measures with the head where she set the lines (so a tapped horn or ear is placed on it). */
export function closeMeasures(mask: Mask, w: number, h: number, head: HeadLines): Measures | null {
  const m = measure(mask, w, h, { neck: head.chin });
  return m && { ...m, headTop: head.top, neck: head.chin, headH: head.chin - head.top, neckFound: true };
}

/** Where a close-up's head lines start: the outline's head when it has a neck, else most of the cut-out. */
export function defaultHead(mask: Mask, w: number, h: number): HeadLines {
  const m = measure(mask, w, h);
  if (!m) return { top: Math.round(0.1 * h), chin: Math.round(0.8 * h) };
  return { top: m.headTop, chin: m.neckFound && m.neck < m.bottom - 2 ? m.neck : Math.round(m.headTop + 0.85 * (m.bottom - m.headTop)) };
}

// ─── Helpers ─────────────────────────────────────────────────────────────────────────────────────
const dE = (a: ArrayLike<number>, b: ArrayLike<number>) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);

/** The view's colours close to one of the main picture's (the same yarn seen in another picture). */
function nearColours(swatches: Swatch[], lab: ArrayLike<number> | undefined, max = 14): Set<number> {
  const out = new Set<number>();
  if (!lab) return out;
  swatches.forEach((s, i) => dE(s.lab, lab) < max && out.add(i));
  return out;
}

/** First and last character column of each row (−1 for an empty row). */
function extents(mask: Mask, w: number, h: number): { lx: Int32Array; rx: Int32Array } {
  const lx = new Int32Array(h).fill(-1), rx = new Int32Array(h).fill(-1);
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++)
      if (mask[y * w + x]) {
        if (lx[y] < 0) lx[y] = x;
        rx[y] = x;
      }
  return { lx, rx };
}

/** Connected parts of a mask (4-neighbours): a label per pixel (−1 outside) and each part's size. */
function components(mask: Uint8Array, w: number, h: number): { label: Int32Array; sizes: number[] } {
  const label = new Int32Array(w * h).fill(-1);
  const sizes: number[] = [];
  for (let s = 0; s < w * h; s++) {
    if (!mask[s] || label[s] >= 0) continue;
    const id = sizes.length, stack = [s];
    label[s] = id;
    let n = 0;
    while (stack.length) {
      const p = stack.pop()!, x = p % w, y = (p / w) | 0;
      n++;
      if (x > 0 && mask[p - 1] && label[p - 1] < 0) (label[p - 1] = id), stack.push(p - 1);
      if (x < w - 1 && mask[p + 1] && label[p + 1] < 0) (label[p + 1] = id), stack.push(p + 1);
      if (y > 0 && mask[p - w] && label[p - w] < 0) (label[p - w] = id), stack.push(p - w);
      if (y < h - 1 && mask[p + w] && label[p + w] < 0) (label[p + w] = id), stack.push(p + w);
    }
    sizes.push(n);
  }
  return { label, sizes };
}

/** The biggest connected part of a region. */
function biggest(region: Uint8Array, w: number, h: number): Uint8Array {
  const { label, sizes } = components(region, w, h);
  const out = new Uint8Array(w * h);
  if (!sizes.length) return out;
  const k = sizes.indexOf(Math.max(...sizes));
  for (let p = 0; p < w * h; p++) if (label[p] === k) out[p] = 1;
  return out;
}

/** The most common colour of a region, and how many pixels it has. */
function dominantOf(region: Uint8Array, index: Uint8Array, n: number): { i: number; area: number } {
  const counts = new Array<number>(Math.max(1, n)).fill(0);
  let area = 0;
  for (let p = 0; p < region.length; p++)
    if (region[p]) {
      area++;
      if (index[p] !== 255 && index[p] < counts.length) counts[index[p]]++;
    }
  return { i: counts.indexOf(Math.max(...counts)), area };
}

const range = (a: number, b: number) => {
  const out: number[] = [];
  for (let y = Math.round(a); y <= Math.round(b); y++) out.push(y);
  return out;
};

/** How one view lines up with the main picture: its rows for the main's neck and legs, and its scale. */
function lineUp(main: Measures, heightCm: number, v: ViewPic) {
  const vm = measure(v.mask, v.width, v.height);
  if (!vm) return null;
  const MH = main.bottom - main.headTop + 1;
  const H = vm.bottom - vm.headTop + 1;
  const at = (y: number) => Math.round(vm.headTop + ((y - main.headTop) / MH) * H);
  const neck = at(main.neck);
  const legs = at(main.legs ?? main.headTop + 0.8 * MH);
  return { vm, H, neck, legs, headH: Math.max(4, neck - vm.headTop), cm: heightCm / H, mainCm: cmPerPx(main, heightCm) };
}

// ─── Side view ───────────────────────────────────────────────────────────────────────────────────
/** Something that sticks out of the head or the body, as a side view shows it. */
export interface Bump {
  /** How far it sticks out, cm. */
  lengthCm: number;
  /** How tall it is, seen from the side (the piece's width), cm. */
  widthCm: number;
  hex: string;
  /** Its pixels in the view. */
  region: Uint8Array;
}

export interface SideReading {
  /** Which way the character looks in the view: 1 right, −1 left, 0 unknown (then there is no snout or belly). */
  facing: 1 | -1 | 0;
  snout?: Bump;
  belly?: Bump;
  /** Something sticking out behind the body (a tail, wings): its pixels, to measure as the part she says it is. */
  behind?: { region: Uint8Array; lengthCm: number };
}

/**
 * How far things stick out in a side view. A snout: the lower half of the face reaching past the forehead; a belly:
 * the lower half of the body reaching past the chest; behind: anything reaching past the line of the back (not hair).
 * The character's sizes come from the main picture; the view is scaled by the character's height.
 */
export function readSide(main: Analysis, heightCm: number, v: ViewPic): SideReading | null {
  const { width: w, height: h, mask, index, swatches } = v;
  const L = lineUp(main.measures, heightCm, v);
  if (!L) return null;
  const { vm, neck, legs, headH, cm, mainCm } = L;
  const { lx, rx } = extents(mask, w, h);
  const hair = nearColours(swatches, main.roles.hair !== undefined ? main.swatches[main.roles.hair]?.lab : undefined);
  const skin = nearColours(swatches, main.roles.skin !== undefined ? main.swatches[main.roles.skin]?.lab : undefined);
  const headRows = range(vm.headTop, neck - 1).filter((y) => y >= 0 && y < h && lx[y] >= 0);
  if (headRows.length < 4) return null;
  const centre = headRows.reduce((s, y) => s + (lx[y] + rx[y]) / 2, 0) / headRows.length;
  const depth = Math.max(...headRows.map((y) => rx[y] - lx[y] + 1));

  // Facing: the face's skin, else the eyes (small dark patches), lies on the front half of the head.
  const sideOf = (pick: (i: number) => boolean, minShare: number): 1 | -1 | 0 => {
    let n = 0, sx = 0;
    for (const y of headRows) for (let x = lx[y]; x <= rx[y]; x++) if (mask[y * w + x] && pick(index[y * w + x])) (n++, (sx += x));
    if (n < minShare * headRows.length * depth) return 0;
    const off = sx / n - centre;
    return Math.abs(off) < 0.06 * depth ? 0 : off > 0 ? 1 : -1;
  };
  let facing = skin.size ? sideOf((i) => skin.has(i) && !hair.has(i), 0.03) : 0;
  if (!facing) {
    let headPx = 0;
    const counts = new Array<number>(swatches.length).fill(0);
    for (const y of headRows) for (let x = lx[y]; x <= rx[y]; x++) if (mask[y * w + x] && index[y * w + x] < swatches.length) (headPx++, counts[index[y * w + x]]++);
    const eyes = new Set(swatches.map((s, i) => i).filter((i) => swatches[i].lab[0] < 35 && counts[i] > 0 && counts[i] < 0.12 * headPx && !hair.has(i)));
    if (eyes.size) facing = sideOf((i) => eyes.has(i), 0.002);
  }

  /** u: how far forward a column is (larger is further forward) for a facing. */
  const fwd = (f: 1 | -1) => (x: number) => (f > 0 ? x : w - 1 - x);
  const frontEdge = (f: 1 | -1, y: number) => (lx[y] < 0 ? -1 : f > 0 ? rx[y] : w - 1 - lx[y]);
  /** The pixels in rows [a, b] further forward than `line` (but `skip`), their biggest part, and how far it reaches. */
  const past = (f: 1 | -1, a: number, b: number, line: number, skip?: Uint8Array) => {
    const u = fwd(f);
    const reg = new Uint8Array(w * h);
    for (const y of range(Math.max(0, a), Math.min(h - 1, b))) for (let x = 0; x < w; x++) if (mask[y * w + x] && !skip?.[y * w + x] && u(x) > line + 1) reg[y * w + x] = 1;
    const part = biggest(reg, w, h);
    let reach = 0;
    for (let p = 0; p < part.length; p++) if (part[p]) reach = Math.max(reach, u(p % w) - line);
    // How tall it is where it stands out (a quarter of its reach on): clothes just past the line don't count.
    let y0 = h, y1 = -1;
    for (let p = 0; p < part.length; p++)
      if (part[p] && u(p % w) - line >= 0.25 * reach) {
        const y = (p / w) | 0;
        (y0 = Math.min(y0, y)), (y1 = Math.max(y1, y));
      }
    return { part, reach, tall: y1 >= y0 ? y1 - y0 + 1 : 0 };
  };
  /** Hair: the hair's colour, hanging from the head (a brown tail low on the back is not hair). */
  const hairy = (r: ReturnType<typeof past>) => {
    if (!hair.has(dominantOf(r.part, index, swatches.length).i)) return false;
    for (let p = 0; p < r.part.length; p++) if (r.part[p] && ((p / w) | 0) <= neck + 0.1 * headH) return true;
    return false;
  };
  const bump = (r: ReturnType<typeof past>): Bump => ({
    lengthCm: Math.round(r.reach * cm * 10) / 10,
    widthCm: Math.round(r.tall * cm * 10) / 10,
    hex: swatches[dominantOf(r.part, index, swatches.length).i]?.hex ?? '#888888',
    region: r.part,
  });
  const headW = main.measures.headW * mainCm;
  const snoutOf = (f: 1 | -1) => {
    const forehead = Math.max(...range(vm.headTop + 0.2 * headH, vm.headTop + 0.45 * headH).map((y) => frontEdge(f, y)));
    return past(f, vm.headTop + 0.45 * headH, neck + 0.1 * headH, forehead);
  };
  const isSnout = (r: ReturnType<typeof past>) =>
    r.reach * cm >= Math.max(0.5, 0.12 * headW) && r.tall * cm >= 0.2 * headW && !hairy(r);
  // No face found: a snout on one side only shows the way it looks.
  if (!facing) {
    const right = snoutOf(1), left = snoutOf(-1);
    if (isSnout(right) && right.reach > 2 * left.reach) facing = 1;
    else if (isSnout(left) && left.reach > 2 * right.reach) facing = -1;
  }
  const out: SideReading = { facing };

  const T = Math.max(4, legs - neck);
  // The body itself, without hair hanging behind it (and the hair's outline): solid patches not of the hair's colour.
  const solid = solidPixels(index, w, h);
  // Hair is the hair's colour hanging from the head: a patch of that colour lower down (a brown tail) is not.
  const hairPx = new Uint8Array(w * h);
  for (let p = 0; p < w * h; p++) if (mask[p] && hair.has(index[p])) hairPx[p] = 1;
  const hc = components(hairPx, w, h);
  const fromHead = new Set<number>();
  for (let p = 0; p < w * h && p < (neck + 0.1 * headH) * w; p++) if (hc.label[p] >= 0) fromHead.add(hc.label[p]);
  const hairZone = new Uint8Array(w * h);
  const reachOut = Math.max(2, Math.round(0.01 * Math.max(w, h)));
  for (let p = 0; p < w * h; p++)
    if (fromHead.has(hc.label[p])) {
      const x = p % w, y = (p / w) | 0;
      for (let dy = -reachOut; dy <= reachOut; dy++)
        for (let dx = -reachOut; dx <= reachOut; dx++) {
          const xx = x + dx, yy = y + dy;
          if (xx >= 0 && xx < w && yy >= 0 && yy < h) hairZone[yy * w + xx] = 1;
        }
    }
  const bodyL = new Int32Array(h).fill(-1), bodyR = new Int32Array(h).fill(-1);
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++)
      if (solid[y * w + x] && !hairZone[y * w + x]) {
        if (bodyL[y] < 0) bodyL[y] = x;
        bodyR[y] = x;
      }
  const torsoRows = range(neck + 0.1 * T, legs).filter((y) => y >= 0 && y < h && bodyL[y] >= 0);
  const torsoDepth = torsoRows.length ? torsoRows.map((y) => bodyR[y] - bodyL[y] + 1).sort((a, b) => a - b)[torsoRows.length >> 1] : 0;
  if (facing) {
    const f = facing;
    const s = snoutOf(f);
    if (isSnout(s)) out.snout = bump(s);
    const chest = Math.max(...range(neck + 0.05 * T, neck + 0.3 * T).map((y) => frontEdge(f, y)));
    const b = past(f, neck + 0.3 * T, legs, chest);
    const bodyW = main.measures.bodyW * mainCm;
    if (b.reach * cm >= Math.max(0.6, 0.12 * bodyW) && b.tall >= 0.2 * T && !hairy(b)) out.belly = bump(b);
  }

  // Behind: past the line of the body's back (its narrow end, so wings on the shoulders don't move it), from just above
  // the neck down. Hair hanging down the back is neither the back nor a tail.
  if (torsoRows.length > 3) {
    const tryBack = (f: 1 | -1) => {
      // Rows where hair lies over the back don't show where the back is.
      const bare = torsoRows.filter((y) => {
        const x = f > 0 ? bodyL[y] - 1 : bodyR[y] + 1;
        return x < 0 || x >= w || !hairZone[y * w + x];
      });
      const backs = (bare.length >= 3 ? bare : torsoRows).map((y) => (f > 0 ? w - 1 - bodyL[y] : bodyR[y])).sort((a, b) => a - b);
      const line = backs[Math.floor(backs.length * 0.25)];
      return past((-f) as 1 | -1, neck - 0.1 * headH, vm.bottom, line + Math.max(1, 0.06 * torsoDepth), hairZone);
    };
    const sides: (1 | -1)[] = facing ? [facing] : [1, -1];
    let best: ReturnType<typeof past> | null = null;
    for (const f of sides) {
      const r = tryBack(f);
      if (!best || r.reach > best.reach) best = r;
    }
    let area = 0;
    for (let p = 0; p < mask.length; p++) area += mask[p];
    if (best && best.reach >= 0.15 * torsoDepth && best.part.reduce((a, b) => a + b, 0) >= 0.01 * area && !hairy(best))
      out.behind = { region: best.part, lengthCm: Math.round(best.reach * cm * 10) / 10 };
  }
  return out;
}

// ─── Back view ───────────────────────────────────────────────────────────────────────────────────
export interface BackReading {
  /** Hair below the head, cm (the engine's hair length). */
  hairCm: number;
}

/** How far the hair hangs below the head, from a back view: rows wide in the main picture's hair colour. */
export function readBack(main: Analysis, heightCm: number, v: ViewPic): BackReading | null {
  const { width: w, height: h, mask, index, swatches } = v;
  if (main.roles.hair === undefined) return null;
  const hair = nearColours(swatches, main.swatches[main.roles.hair]?.lab);
  if (!hair.size) return null;
  const L = lineUp(main.measures, heightCm, v);
  if (!L) return null;
  const { vm, neck, H, cm } = L;
  let last = neck - 1, gap = 0;
  for (let y = Math.max(0, neck); y <= vm.bottom && y < h; y++) {
    let run = 0;
    for (let x = 0; x < w; x++) if (mask[y * w + x] && hair.has(index[y * w + x])) run++;
    if (run >= 0.15 * vm.headW) (last = y), (gap = 0);
    else if (++gap > 0.02 * H) break;
  }
  return { hairCm: Math.round(Math.max(0, last - neck + 1) * cm * 10) / 10 };
}

/** Two readings of one size disagree enough for her to choose: by a centimetre and a quarter. */
export const differs = (a: number, b: number) => Math.abs(a - b) >= Math.max(1, 0.25 * Math.max(a, b));

// ─── A character sheet ───────────────────────────────────────────────────────────────────────────
export interface Figure {
  x0: number;
  y0: number;
  x1: number;
  y1: number;
  area: number;
  /** Its pixels in the picture. */
  region: Uint8Array;
}

/**
 * The figures of a character sheet: big separate parts of the cut-out (a third of the biggest at least) about as tall
 * as the tallest, left to right. One figure means it is not a sheet.
 */
export function figures(mask: Mask, w: number, h: number): Figure[] {
  const { label, sizes } = components(mask, w, h);
  const top = Math.max(0, ...sizes);
  const box = sizes.map(() => ({ x0: w, y0: h, x1: -1, y1: -1 }));
  for (let p = 0; p < w * h; p++) {
    const k = label[p];
    if (k < 0 || sizes[k] < top / 3) continue;
    const b = box[k], x = p % w, y = (p / w) | 0;
    (b.x0 = Math.min(b.x0, x)), (b.y0 = Math.min(b.y0, y)), (b.x1 = Math.max(b.x1, x)), (b.y1 = Math.max(b.y1, y));
  }
  const big = sizes.map((n, k) => k).filter((k) => sizes[k] >= top / 3);
  const tallest = Math.max(0, ...big.map((k) => box[k].y1 - box[k].y0 + 1));
  return big
    .filter((k) => box[k].y1 - box[k].y0 + 1 >= 0.6 * tallest)
    .map((k) => {
      const region = new Uint8Array(w * h);
      for (let p = 0; p < w * h; p++) if (label[p] === k) region[p] = 1;
      return { ...box[k], area: sizes[k], region };
    })
    .sort((a, b) => a.x0 - b.x0);
}

/** How alike a figure's two halves are, colour for colour (front and back views are; a side view is not). */
function symmetry(f: Figure, index: Uint8Array, w: number): number {
  const cx = f.x0 + f.x1;
  let same = 0, n = 0;
  for (let y = f.y0; y <= f.y1; y++)
    for (let x = f.x0; x <= f.x1; x++) {
      const p = y * w + x;
      if (!f.region[p]) continue;
      n++;
      const mx = cx - x;
      if (mx >= f.x0 && mx <= f.x1 && f.region[y * w + mx] && index[y * w + mx] === index[p]) same++;
    }
  return n ? same / n : 0;
}

/** How mixed the colours of a figure's head are (a face has skin, eyes and hair; the back of a head, mostly hair). */
function headMix(f: Figure, index: Uint8Array, w: number): number {
  const counts = new Map<number, number>();
  let n = 0;
  for (let y = f.y0; y <= f.y0 + 0.3 * (f.y1 - f.y0); y++)
    for (let x = f.x0; x <= f.x1; x++) {
      const p = y * w + x;
      if (!f.region[p] || index[p] === 255) continue;
      counts.set(index[p], (counts.get(index[p]) ?? 0) + 1);
      n++;
    }
  return n ? 1 - Math.max(...counts.values()) / n : 0;
}

/**
 * What each figure of a sheet shows: the least symmetric is the side (when clearly less symmetric than the others);
 * of the rest, the most mixed head is the front and a plainer one the back. She can change them.
 */
export function sheetKinds(figs: Figure[], index: Uint8Array, w: number): ('front' | 'side' | 'back')[] {
  const sym = figs.map((f) => symmetry(f, index, w));
  const mix = figs.map((f) => headMix(f, index, w));
  const kinds: ('front' | 'side' | 'back' | undefined)[] = figs.map(() => undefined);
  const bySym = figs.map((_, i) => i).sort((a, b) => sym[a] - sym[b]);
  const s = bySym[0];
  if (figs.length > 1 && sym[s] < 0.8 && sym[s] < sym[bySym[1]] - 0.05) kinds[s] = 'side';
  const rest = figs.map((_, i) => i).filter((i) => !kinds[i]).sort((a, b) => mix[b] - mix[a]);
  rest.forEach((i, k) => {
    if (k === 0) kinds[i] = 'front';
    else if (k === rest.length - 1 && mix[i] < mix[rest[0]] - 0.05) kinds[i] = 'back';
    else kinds[i] = kinds.includes('side') ? 'back' : 'side';
  });
  return kinds as ('front' | 'side' | 'back')[];
}

// ─── Tips ────────────────────────────────────────────────────────────────────────────────────────
export type ViewTip = 'tipBackHair' | 'tipBackParts' | 'tipSideParts' | 'tipFrontFace';
const BACK_PLACES: ExtraAt[] = ['back', 'shoulders', 'head_back', 'tail_spot'];
const SIDE_KINDS: ExtraKind[] = ['tail', 'snout', 'belly'];

/** A view that would show her more, from what the character has: long hair or a cape behind, a tail or a snout… */
export function viewTip(ch: CharacterSpec, have: ViewKind[]): ViewTip | null {
  const main = mainKind(ch.template);
  const extras = ch.extras ?? [];
  if (main === 'side') return have.includes('front') ? null : 'tipFrontFace';
  if (!have.includes('back') && ch.hair && ch.hair.lengthCm > 0) return 'tipBackHair';
  if (!have.includes('back') && extras.some((x) => BACK_PLACES.includes(x.at) || x.kind === 'cape' || x.kind === 'wing')) return 'tipBackParts';
  if (!have.includes('side') && extras.some((x) => SIDE_KINDS.includes(x.kind))) return 'tipSideParts';
  return null;
}
