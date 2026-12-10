/**
 * Synthetic reference pictures with a known answer, for measuring the picture analysis.
 * Every scene is SVG in a 600 × 800 box. Parts are drawn in order of `z` (then list order); each part knows what it is,
 * so the cut-out and the colour guesses can be scored against the truth.
 */
export type Role = 'hair' | 'skin' | 'top' | 'bottom' | 'legs' | 'shoes';
export type Kind = 'base' | 'hair' | 'headwear' | 'held' | 'appendage' | 'garment' | 'accessory' | 'eyes' | 'animal' | 'object';
/** Where the engine could describe the element: null = it has no field for it at all. */
export type Field = 'headwear' | 'accessories' | 'garments' | 'hair' | 'face' | null;

export interface Part {
  name: string;
  kind: Kind;
  color: string;
  /** SVG shapes (no <g>: they are also used as a clip path). */
  shapes: string;
  role?: Role;
  z?: number;
  /** The extra element this scene is about (scored on its own). */
  extra?: { label: string; field: Field; check?: (spec: SpecLike) => boolean };
}

export interface SpecLike {
  proportions?: string;
  hair?: { lengthCm: number };
  garments: { type: string }[];
  headwear: { type: string }[];
  accessories: { type: string }[];
  face: { eyes: string; eyeColor: string };
}

export type Bg =
  | { type: 'solid'; color: string }
  | { type: 'gradient'; from: string; to: string }
  | { type: 'busy' }
  | { type: 'photo' }
  | { type: 'floor' }
  | { type: 'none' };

export interface Style {
  outline: boolean;
  shade: 'cel' | 'soft' | 'flat';
  /** Crochet-like stitch texture on the character (post-processing). */
  knit?: boolean;
  /** Camera noise, blur and a low-quality JPEG (post-processing). */
  photo?: boolean;
}

export interface Scene {
  id: string;
  group: 'control' | 'element' | 'animal' | 'object' | 'picture';
  title: string;
  parts: Part[];
  bg: Bg;
  style: Style;
  /** Scale and offset of the whole character (viewBox units). A second placement draws a second character. */
  place?: { s: number; tx: number; ty: number; rot?: number }[];
  /** Known structure, viewBox units (before `place`). */
  gt?: { neckY: number; legsY: number | null; proportions: 'chibi' | 'classic'; headShape: 'round' | 'wide_oval'; hairBelow: number };
  /** What a correct reading would say in a sentence (for the report). */
  want?: string;
}

const CARTOON: Style = { outline: true, shade: 'cel' };
const WHITE: Bg = { type: 'solid', color: '#ffffff' };

// ─── The base doll: front view, her chibi proportions ──────────────────────────────────────────────
export interface BaseColours {
  hair: string;
  skin: string;
  top: string;
  bottom: string;
  legs?: string;
  shoes: string;
}
const DEFAULT: BaseColours = { hair: '#5a321e', skin: '#f1d2b6', top: '#c8202a', bottom: '#1f2f6b', shoes: '#1d1d1f' };

export function base(c: Partial<BaseColours> = {}, opts: { longHair?: boolean; noHair?: boolean; skirt?: string; eyes?: Part[]; apart?: boolean; armsUp?: boolean } = {}): Part[] {
  const k = { ...DEFAULT, ...c };
  const legs = k.legs ?? k.skin;
  const parts: Part[] = [];
  if (opts.longHair)
    parts.push({ name: 'long hair', kind: 'hair', role: 'hair', color: k.hair, shapes: '<path d="M140,230 L128,485 Q170,505 205,478 L205,300 Z"/><path d="M460,230 L472,485 Q430,505 395,478 L395,300 Z"/>' });
  parts.push(
    opts.apart
      ? { name: 'legs', kind: 'base', role: 'legs', color: legs, shapes: '<rect x="232" y="565" width="46" height="128" rx="12"/><rect x="322" y="565" width="46" height="128" rx="12"/>' }
      : { name: 'legs', kind: 'base', role: 'legs', color: legs, shapes: '<rect x="240" y="565" width="48" height="128" rx="12"/><rect x="312" y="565" width="48" height="128" rx="12"/>' },
    opts.apart
      ? { name: 'shoes', kind: 'base', role: 'shoes', color: k.shoes, shapes: '<ellipse cx="250" cy="700" rx="33" ry="20"/><ellipse cx="350" cy="700" rx="33" ry="20"/>' }
      : { name: 'shoes', kind: 'base', role: 'shoes', color: k.shoes, shapes: '<ellipse cx="262" cy="700" rx="36" ry="20"/><ellipse cx="338" cy="700" rx="36" ry="20"/>' },
  );
  if (opts.skirt) parts.push({ name: 'skirt', kind: 'garment', role: 'bottom', color: opts.skirt, shapes: '<path d="M226,500 L374,500 L452,640 Q300,668 148,640 Z"/>' });
  else parts.push({ name: 'shorts', kind: 'base', role: 'bottom', color: k.bottom, shapes: '<path d="M222,505 L378,505 L383,592 L306,592 L300,560 L294,592 L217,592 Z"/>' });
  parts.push(
    { name: 'arms', kind: 'base', color: k.skin, shapes: opts.armsUp ? '<rect x="178" y="372" width="40" height="128" rx="20" transform="rotate(150 198 380)"/><rect x="382" y="372" width="40" height="128" rx="20" transform="rotate(-150 402 380)"/>' : '<rect x="178" y="372" width="40" height="128" rx="20" transform="rotate(12 198 372)"/><rect x="382" y="372" width="40" height="128" rx="20" transform="rotate(-12 402 372)"/>' },
    { name: 'top', kind: 'base', role: 'top', color: k.top, shapes: '<path d="M240,345 Q300,335 360,345 L382,515 L218,515 Z"/><ellipse cx="207" cy="388" rx="30" ry="27"/><ellipse cx="393" cy="388" rx="30" ry="27"/>' },
    { name: 'head', kind: 'base', role: 'skin', color: k.skin, shapes: '<ellipse cx="300" cy="230" rx="150" ry="122"/>' },
  );
  if (!opts.noHair)
    parts.push({ name: 'hair cap', kind: 'hair', role: 'hair', color: k.hair, shapes: '<path d="M146,250 C128,50 472,50 454,250 C440,190 400,160 340,168 C320,192 280,192 260,168 C200,160 160,190 146,250 Z"/>' });
  parts.push(...(opts.eyes ?? [{ name: 'eyes', kind: 'eyes' as const, color: '#111111', shapes: '<ellipse cx="248" cy="254" rx="15" ry="19"/><ellipse cx="352" cy="254" rx="15" ry="19"/>' }]));
  return parts;
}

const BASE_GT = { neckY: 350, legsY: 560, proportions: 'chibi' as const, headShape: 'wide_oval' as const, hairBelow: 0 };
const LONG_GT = { ...BASE_GT, hairBelow: (495 - 350) / 620 };

const mirror = (d: string) => d.replace(/(-?\d+(?:\.\d+)?),(-?\d+(?:\.\d+)?)/g, (_, x, y) => `${600 - Number(x)},${y}`);
const has = (list: { type: string }[], type: string) => list.some((x) => x.type === type);

/** The base doll with one more element (drawn in front unless z < 0). */
function withExtra(id: string, title: string, extras: Part[], want: string, opts: Parameters<typeof base>[1] = {}, c: Partial<BaseColours> = {}): Scene {
  return { id, group: 'element', title, parts: [...extras.filter((p) => (p.z ?? 0) < 0), ...base(c, opts), ...extras.filter((p) => (p.z ?? 0) >= 0)], bg: WHITE, style: CARTOON, gt: opts.longHair ? LONG_GT : BASE_GT, want };
}

// ─── Extra elements ────────────────────────────────────────────────────────────────────────────────
const SWORD_T = 'translate(165,500) rotate(-20)';
const WING = 'M255,392 C190,300 92,250 30,268 C60,318 52,360 70,402 C96,392 116,402 121,432 C146,422 171,432 176,462 C200,452 226,457 241,472 Z';
const FAIRY = 'M262,380 C200,250 90,170 60,215 C40,265 120,345 250,405 Z M255,420 C170,430 105,500 130,540 C165,575 230,500 262,440 Z';

export const SCENES: Scene[] = [
  { id: 'control', group: 'control', title: 'Base doll (control)', parts: base(), bg: WHITE, style: CARTOON, gt: BASE_GT, want: 'Chibi doll: brown hair cap, red top, navy shorts, bare legs, black shoes.' },
  { id: 'long-hair', group: 'control', title: 'Long hair (supported element)', parts: base({}, { longHair: true }), bg: WHITE, style: CARTOON, gt: LONG_GT, want: 'Hair about 4.5 cm below the head (at 20 cm).' },
  // The legs part below the hem (the middle of its curve), so that is where the legs line belongs.
  { id: 'skirt', group: 'control', title: 'Skirt (supported element)', parts: base({}, { skirt: '#e46fa6' }), bg: WHITE, style: CARTOON, gt: { ...BASE_GT, legsY: 656 }, want: 'A pink A-line or full skirt.' },

  withExtra('hat', 'Brim hat', [
    { name: 'hat crown', kind: 'headwear', color: '#d8b26e', shapes: '<path d="M215,128 L226,40 Q300,18 374,40 L385,128 Z"/>', extra: { label: 'Brim hat', field: 'headwear', check: (s) => has(s.headwear, 'brim_hat') } },
    { name: 'hat band', kind: 'headwear', color: '#7a1f2b', shapes: '<rect x="219" y="96" width="162" height="22"/>' },
    { name: 'hat brim', kind: 'headwear', color: '#d8b26e', shapes: '<ellipse cx="300" cy="128" rx="196" ry="30"/>' },
  ], 'A straw brim hat with a burgundy band.'),
  withExtra('crown', 'Crown', [
    { name: 'crown', kind: 'headwear', color: '#e3b52a', shapes: '<path d="M222,118 L218,38 L252,80 L280,24 L300,70 L320,24 L348,80 L382,38 L378,118 Z"/>', extra: { label: 'Crown', field: null } },
  ], 'A gold crown (the engine has no crown; nearest is a helmet).'),
  withExtra('bow', 'Hair bow', [
    { name: 'bow', kind: 'headwear', color: '#d6283b', shapes: '<path d="M300,112 L236,72 L240,152 Z"/><path d="M300,112 L364,72 L360,152 Z"/><circle cx="300" cy="112" r="17"/>', extra: { label: 'Hair bow', field: null } },
  ], 'A red bow on top of the head.'),
  withExtra('cat-ears-tail', 'Cat ears and tail', [
    { name: 'tail', kind: 'appendage', color: '#e0893b', z: -1, shapes: '<path d="M368,560 C450,585 525,560 533,480 C540,420 512,380 490,368 C502,400 507,440 497,480 C482,530 432,545 372,528 Z"/>', extra: { label: 'Tail', field: null } },
    { name: 'ears', kind: 'appendage', color: '#e0893b', shapes: '<path d="M172,170 L188,48 L266,122 Z"/><path d="M428,170 L412,48 L334,122 Z"/>', extra: { label: 'Animal ears', field: null } },
  ], 'Orange cat ears and a curled tail.'),
  withExtra('horns', 'Horns', [
    { name: 'horns', kind: 'appendage', color: '#efe4c8', shapes: '<path d="M218,138 C190,92 196,50 222,28 C224,70 236,100 254,122 Z"/>' + `<path d="${mirror('M218,138 C190,92 196,50 222,28 C224,70 236,100 254,122 Z')}"/>`, extra: { label: 'Horns', field: null } },
  ], 'Two small ivory horns.'),
  withExtra('bat-wings', 'Bat wings', [
    { name: 'wings', kind: 'appendage', color: '#4b3a63', z: -1, shapes: `<path d="${WING}"/><path d="${mirror(WING)}"/>`, extra: { label: 'Wings', field: null } },
  ], 'Dark purple bat wings, wider than the head.'),
  withExtra('fairy-wings', 'Pale fairy wings', [
    { name: 'wings', kind: 'appendage', color: '#cfe8f7', z: -1, shapes: `<path d="${FAIRY}"/><path d="${mirror(FAIRY)}"/>`, extra: { label: 'Wings', field: null } },
  ], 'Pale blue fairy wings (low contrast on white).'),
  withExtra('four-arms', 'Extra pair of arms', [
    { name: 'extra arms', kind: 'appendage', color: '#f1d2b6', shapes: '<rect x="92" y="438" width="140" height="38" rx="19"/><rect x="368" y="438" width="140" height="38" rx="19"/>', extra: { label: 'Extra arms', field: null } },
  ], 'Four arms: an extra pair held out at the waist.'),
  withExtra('sword', 'Sword in hand', [
    { name: 'blade', kind: 'held', color: '#c9ccd3', shapes: `<path transform="${SWORD_T}" d="M-12,-40 L-12,-300 L0,-342 L12,-300 L12,-40 Z"/>`, extra: { label: 'Sword', field: null } },
    { name: 'guard', kind: 'held', color: '#c9a227', shapes: `<rect transform="${SWORD_T}" x="-46" y="-50" width="92" height="16" rx="6"/>` },
    { name: 'grip', kind: 'held', color: '#5b3a22', shapes: `<rect transform="${SWORD_T}" x="-9" y="-36" width="18" height="52" rx="4"/>` },
  ], 'A sword held in the right hand.'),
  withExtra('shield', 'Round shield', [
    { name: 'shield', kind: 'held', color: '#2a5db0', shapes: '<circle cx="420" cy="470" r="78"/>', extra: { label: 'Shield', field: null } },
    { name: 'emblem', kind: 'held', color: '#e3b52a', shapes: '<path d="M420,420 L433,458 L472,458 L440,481 L452,519 L420,496 L388,519 L400,481 L368,458 L407,458 Z"/>' },
  ], 'A blue round shield with a gold star.'),
  withExtra('staff', 'Staff taller than the doll', [
    { name: 'staff', kind: 'held', color: '#7b5230', shapes: '<rect x="452" y="70" width="16" height="650" rx="6"/>', extra: { label: 'Staff', field: null } },
    { name: 'orb', kind: 'held', color: '#8e44ad', shapes: '<circle cx="460" cy="62" r="36"/>' },
  ], 'A wooden staff with a purple orb.'),
  withExtra('football', 'Football held (engine knows this one)', [
    { name: 'football', kind: 'accessory', color: '#8b4a26', shapes: '<ellipse cx="432" cy="480" rx="58" ry="35" transform="rotate(-30 432 480)"/>', extra: { label: 'Football', field: 'accessories', check: (s) => has(s.accessories, 'football') } },
  ], 'An American football in the left hand.'),
  withExtra('handbag', 'Handbag', [
    { name: 'bag', kind: 'held', color: '#8a4b2a', shapes: '<rect x="412" y="500" width="84" height="66" rx="10"/><path d="M422,502 Q454,430 486,502 L476,502 Q454,448 432,502 Z"/>', extra: { label: 'Handbag', field: null } },
  ], 'A brown handbag in the left hand.'),
  withExtra('cape', 'Cape and crown', [
    { name: 'cape', kind: 'garment', color: '#a3172b', z: -1, shapes: '<path d="M236,350 L364,350 L470,690 Q300,722 130,690 Z"/>', extra: { label: 'Cape', field: null } },
    { name: 'crown', kind: 'headwear', color: '#e3b52a', shapes: '<path d="M222,118 L218,38 L252,80 L280,24 L300,70 L320,24 L348,80 L382,38 L378,118 Z"/>' },
  ], 'A long red cape behind the body (no skirt).'),
  withExtra('scarf', 'Scarf', [
    { name: 'scarf', kind: 'garment', color: '#2e8b57', shapes: '<path d="M230,333 Q300,365 370,333 L374,372 Q300,404 226,372 Z"/><path d="M328,372 L360,372 L372,472 L338,472 Z"/>', extra: { label: 'Scarf', field: null } },
  ], 'A green scarf with a hanging end.'),
  withExtra('glasses', 'Glasses', [
    { name: 'glasses', kind: 'accessory', color: '#222222', shapes: '<path fill-rule="evenodd" d="M212,254 a36,36 0 1,0 72,0 a36,36 0 1,0 -72,0 Z M219,254 a29,29 0 1,0 58,0 a29,29 0 1,0 -58,0 Z"/><path fill-rule="evenodd" d="M316,254 a36,36 0 1,0 72,0 a36,36 0 1,0 -72,0 Z M323,254 a29,29 0 1,0 58,0 a29,29 0 1,0 -58,0 Z"/><rect x="282" y="248" width="36" height="7"/>', extra: { label: 'Glasses', field: null } },
  ], 'Round black glasses.'),
  withExtra('anime-eyes', 'Big anime eyes', [], 'Big blue embroidered or felt eyes with white highlights.', {
    eyes: [
      { name: 'eye white', kind: 'eyes', color: '#ffffff', shapes: '<ellipse cx="245" cy="258" rx="36" ry="46"/><ellipse cx="355" cy="258" rx="36" ry="46"/>' },
      { name: 'iris', kind: 'eyes', color: '#2e86de', shapes: '<ellipse cx="248" cy="264" rx="28" ry="38"/><ellipse cx="352" cy="264" rx="28" ry="38"/>', extra: { label: 'Blue anime eyes', field: 'face', check: (s) => s.face.eyes === 'embroidered' || s.face.eyeColor !== 'black' } },
      { name: 'pupil', kind: 'eyes', color: '#10243e', shapes: '<ellipse cx="248" cy="270" rx="14" ry="20"/><ellipse cx="352" cy="270" rx="14" ry="20"/>' },
      { name: 'highlight', kind: 'eyes', color: '#ffffff', shapes: '<circle cx="236" cy="246" r="9"/><circle cx="340" cy="246" r="9"/>' },
    ],
  }),
  withExtra('cyclops', 'One big eye', [], 'A single large eye in the middle of the face.', {
    eyes: [
      { name: 'eye white', kind: 'eyes', color: '#ffffff', shapes: '<ellipse cx="300" cy="258" rx="58" ry="52"/>' },
      { name: 'iris', kind: 'eyes', color: '#3aa655', shapes: '<circle cx="300" cy="262" r="32"/>', extra: { label: 'Single eye', field: null } },
      { name: 'pupil', kind: 'eyes', color: '#111111', shapes: '<circle cx="300" cy="262" r="15"/>' },
    ],
  }),

  // ─── Animals and creatures ───────────────────────────────────────────────────────────────────────
  {
    id: 'bear', group: 'animal', title: 'Standing teddy bear (no clothes)', bg: WHITE, style: CARTOON, gt: { ...BASE_GT, proportions: 'chibi', hairBelow: 0 },
    want: 'Brown bear: round ears, cream muzzle and belly, no hair, no clothes.',
    parts: [
      { name: 'ears', kind: 'appendage', color: '#a0703c', shapes: '<circle cx="178" cy="132" r="46"/><circle cx="422" cy="132" r="46"/>', extra: { label: 'Round bear ears', field: null } },
      ...base({ skin: '#a0703c', top: '#a0703c', bottom: '#a0703c', shoes: '#7d5328' }, { noHair: true }),
      { name: 'muzzle', kind: 'animal', color: '#e9d3ad', shapes: '<ellipse cx="300" cy="295" rx="60" ry="42"/>', extra: { label: 'Muzzle', field: null } },
      { name: 'nose', kind: 'animal', color: '#2a1a10', shapes: '<ellipse cx="300" cy="280" rx="18" ry="12"/>' },
      { name: 'belly', kind: 'animal', color: '#e9d3ad', shapes: '<ellipse cx="300" cy="445" rx="55" ry="62"/>', extra: { label: 'Belly patch', field: null } },
    ],
  },
  {
    id: 'cat-side', group: 'animal', title: 'Cat on four legs, side view', bg: WHITE, style: CARTOON,
    want: 'A grey cat on four legs: body, head, ears, tail, white chest. Needs a different body plan from the standing doll.',
    parts: [
      { name: 'tail', kind: 'appendage', color: '#8d8d95', shapes: '<path d="M470,470 C560,450 575,340 540,300 C530,330 540,400 470,430 Z"/>' },
      { name: 'legs', kind: 'animal', color: '#8d8d95', shapes: '<rect x="200" y="500" width="40" height="190" rx="18"/><rect x="250" y="500" width="40" height="190" rx="18"/><rect x="390" y="500" width="40" height="190" rx="18"/><rect x="440" y="500" width="40" height="190" rx="18"/>' },
      { name: 'body', kind: 'animal', color: '#8d8d95', shapes: '<ellipse cx="340" cy="470" rx="170" ry="85"/>', extra: { label: 'Four-legged body plan', field: null } },
      { name: 'chest', kind: 'animal', color: '#f2f2f2', shapes: '<ellipse cx="215" cy="470" rx="45" ry="60"/>' },
      { name: 'ears', kind: 'appendage', color: '#8d8d95', shapes: '<path d="M90,300 L95,205 L160,270 Z"/><path d="M175,268 L215,190 L235,290 Z"/>' },
      { name: 'head', kind: 'animal', color: '#8d8d95', shapes: '<circle cx="160" cy="355" r="88"/>' },
      { name: 'eyes', kind: 'eyes', color: '#111111', shapes: '<ellipse cx="128" cy="345" rx="11" ry="15"/><ellipse cx="190" cy="345" rx="11" ry="15"/>' },
    ],
  },
  {
    id: 'octopus', group: 'animal', title: 'Octopus', bg: WHITE, style: CARTOON,
    want: 'A pink octopus: round head and eight curled tentacles.',
    parts: [
      { name: 'tentacles', kind: 'appendage', color: '#ef7aa0', shapes: [0, 1, 2, 3, 4, 5, 6, 7].map((i) => { const x = 150 + i * 43; const dir = i < 4 ? -1 : 1; return `<path d="M${x - 16},400 L${x + 16},400 C${x + 20},520 ${x + dir * 50},600 ${x + dir * 30},660 C${x + dir * 10},680 ${x - 14},640 ${x - 6},600 C${x},540 ${x - 20},480 ${x - 16},400 Z"/>`; }).join(''), extra: { label: 'Eight tentacles', field: null } },
      { name: 'head', kind: 'animal', color: '#ef7aa0', shapes: '<ellipse cx="300" cy="300" rx="170" ry="150"/>' },
      { name: 'eyes', kind: 'eyes', color: '#111111', shapes: '<ellipse cx="250" cy="320" rx="16" ry="20"/><ellipse cx="350" cy="320" rx="16" ry="20"/>' },
    ],
  },

  // ─── Things that are not characters ──────────────────────────────────────────────────────────────
  {
    id: 'mug-sleeve', group: 'object', title: 'Mug sleeve (cozy) on a mug', bg: WHITE, style: CARTOON,
    want: 'A flat striped band that wraps a mug: width, height, stripes, a button tab.',
    parts: [
      { name: 'handle', kind: 'object', color: '#f4f4f4', shapes: '<path fill-rule="evenodd" d="M400,330 C520,320 520,560 400,550 L400,505 C470,510 470,370 400,375 Z"/>' },
      { name: 'mug', kind: 'object', color: '#f4f4f4', shapes: '<rect x="170" y="250" width="240" height="400" rx="22"/>' },
      { name: 'coffee', kind: 'object', color: '#5a3a24', shapes: '<ellipse cx="290" cy="262" rx="112" ry="16"/>' },
      { name: 'sleeve', kind: 'object', color: '#2a9d8f', shapes: '<rect x="166" y="345" width="248" height="210" rx="8"/>', extra: { label: 'Mug sleeve (a flat band)', field: null } },
      { name: 'stripes', kind: 'object', color: '#e9c46a', shapes: '<rect x="166" y="395" width="248" height="24"/><rect x="166" y="480" width="248" height="24"/>' },
      { name: 'button', kind: 'object', color: '#7a4a2a', shapes: '<circle cx="380" cy="450" r="16"/>' },
    ],
  },
  {
    id: 'rug', group: 'object', title: 'Small striped rug, seen from above', bg: { type: 'floor' }, style: { outline: false, shade: 'flat' },
    want: 'A flat rectangle about 3 : 2 with stripes and fringe.',
    parts: [
      { name: 'fringe', kind: 'object', color: '#efe6d2', shapes: Array.from({ length: 16 }, (_, i) => `<rect x="${118 + i * 24}" y="170" width="8" height="40"/><rect x="${118 + i * 24}" y="610" width="8" height="40"/>`).join('') },
      { name: 'rug', kind: 'object', color: '#efe6d2', shapes: '<rect x="100" y="200" width="400" height="420"/>', extra: { label: 'Flat rectangular rug', field: null } },
      { name: 'stripes', kind: 'object', color: '#c0392b', shapes: '<rect x="100" y="260" width="400" height="40"/><rect x="100" y="390" width="400" height="40"/><rect x="100" y="520" width="400" height="40"/>' },
    ],
  },
  {
    id: 'coaster', group: 'object', title: 'Round mandala coaster', bg: WHITE, style: { outline: false, shade: 'flat' },
    want: 'A flat disc in coloured rounds: yellow centre, orange, then teal petals.',
    parts: [
      { name: 'petals', kind: 'object', color: '#2a9d8f', shapes: Array.from({ length: 12 }, (_, i) => `<ellipse cx="300" cy="215" rx="34" ry="70" transform="rotate(${i * 30} 300 400)"/>`).join(''), extra: { label: 'Flat round mandala', field: null } },
      { name: 'ring', kind: 'object', color: '#ef7d16', shapes: '<circle cx="300" cy="400" r="150"/>' },
      { name: 'centre', kind: 'object', color: '#f6d21f', shapes: '<circle cx="300" cy="400" r="70"/>' },
    ],
  },
  {
    id: 'basket', group: 'object', title: 'Basket with handles', bg: WHITE, style: CARTOON,
    want: 'An open basket: flat round base, straight sides, two handles.',
    parts: [
      { name: 'handles', kind: 'object', color: '#d9c19a', shapes: '<path fill-rule="evenodd" d="M140,330 C80,330 80,420 150,420 L150,395 C112,395 112,355 150,355 Z"/>' + `<path fill-rule="evenodd" d="${mirror('M140,330 C80,330 80,420 150,420 L150,395 C112,395 112,355 150,355 Z')}"/>` },
      { name: 'basket', kind: 'object', color: '#d9c19a', shapes: '<path d="M140,300 L460,300 L420,620 Q300,640 180,620 Z"/>', extra: { label: 'Basket (open container)', field: null } },
      { name: 'bands', kind: 'object', color: '#1f6b3a', shapes: '<path d="M146,350 L454,350 L450,380 L150,380 Z"/><path d="M160,470 L440,470 L436,500 L164,500 Z"/>' },
    ],
  },
  {
    id: 'cactus', group: 'object', title: 'Cactus in a pot', bg: WHITE, style: CARTOON,
    want: 'A green cactus (body and two arms), a terracotta pot and a pink flower.',
    parts: [
      { name: 'arms', kind: 'object', color: '#3aa655', shapes: '<path d="M240,420 L180,420 Q150,420 150,390 L150,300 Q150,270 180,272 Q205,275 205,300 L205,370 L240,370 Z"/>' + `<path d="${mirror('M240,380 L180,380 Q150,380 150,350 L150,250 Q150,220 180,222 Q205,225 205,250 L205,330 L240,330 Z')}"/>` },
      { name: 'cactus', kind: 'object', color: '#3aa655', shapes: '<rect x="230" y="170" width="140" height="390" rx="70"/>', extra: { label: 'Cactus and pot', field: null } },
      { name: 'flower', kind: 'object', color: '#f07aa8', shapes: '<circle cx="300" cy="165" r="30"/>' },
      { name: 'pot', kind: 'object', color: '#c8643c', shapes: '<path d="M180,540 L420,540 L395,720 L205,720 Z"/><rect x="170" y="530" width="260" height="40" rx="8"/>' },
    ],
  },
  {
    id: 'beanie', group: 'object', title: 'Beanie on its own', bg: WHITE, style: CARTOON,
    want: 'A beanie with a cuff and a pompom (the engine knows beanies, but only on a doll).',
    parts: [
      { name: 'pompom', kind: 'object', color: '#f4f4f0', shapes: '<circle cx="300" cy="215" r="58"/>' },
      { name: 'beanie', kind: 'object', color: '#c8202a', shapes: '<path d="M130,560 C120,300 480,300 470,560 Z"/>', extra: { label: 'Beanie, on its own', field: null } },
      { name: 'cuff', kind: 'object', color: '#f4f4f0', shapes: '<rect x="118" y="520" width="364" height="90" rx="20"/>' },
    ],
  },

  // ─── The base doll in harder pictures ────────────────────────────────────────────────────────────
  { id: 'flat-no-lines', group: 'picture', title: 'No outlines, flat colours', parts: base(), bg: WHITE, style: { outline: false, shade: 'flat' }, gt: BASE_GT },
  { id: 'soft-shading', group: 'picture', title: 'Soft 3D-style shading', parts: base(), bg: WHITE, style: { outline: false, shade: 'soft' }, gt: BASE_GT },
  { id: 'solid-colour-bg', group: 'picture', title: 'Plain coloured background', parts: base(), bg: { type: 'solid', color: '#bfe0f0' }, style: CARTOON, gt: BASE_GT },
  { id: 'gradient-bg', group: 'picture', title: 'Gradient background', parts: base(), bg: { type: 'gradient', from: '#bfe0f0', to: '#f6d2b8' }, style: CARTOON, gt: BASE_GT },
  { id: 'transparent', group: 'picture', title: 'Transparent PNG', parts: base(), bg: { type: 'none' }, style: CARTOON, gt: BASE_GT },
  { id: 'busy-bg', group: 'picture', title: 'Busy background (a room)', parts: base(), bg: { type: 'busy' }, style: CARTOON, gt: BASE_GT },
  { id: 'white-on-white', group: 'picture', title: 'White top on a white background', parts: base({ top: '#f7f7f5' }), bg: WHITE, style: { outline: false, shade: 'soft' }, gt: BASE_GT },
  { id: 'dark-on-dark', group: 'picture', title: 'Black hair on a dark background', parts: base({ hair: '#141416' }, { longHair: true }), bg: { type: 'solid', color: '#1b1b20' }, style: { outline: false, shade: 'flat' }, gt: LONG_GT },
  { id: 'crochet-photo', group: 'picture', title: 'Photo of a crochet doll (texture, shadow, noise, JPEG)', parts: base(), bg: { type: 'photo' }, style: { outline: false, shade: 'soft', knit: true, photo: true }, gt: BASE_GT },
  { id: 'small-in-frame', group: 'picture', title: 'Doll small in the picture', parts: base(), bg: { type: 'busy' }, style: CARTOON, place: [{ s: 0.38, tx: 300, ty: 420 }], gt: BASE_GT },
  { id: 'cropped-feet', group: 'picture', title: 'Feet cut off by the frame', parts: base(), bg: WHITE, style: CARTOON, place: [{ s: 1.15, tx: -45, ty: -10 }], gt: BASE_GT },
  { id: 'two-characters', group: 'picture', title: 'Two characters side by side', parts: base(), bg: WHITE, style: CARTOON, place: [{ s: 0.5, tx: 0, ty: 200 }, { s: 0.5, tx: 300, ty: 200 }] },
  { id: 'feet-apart', group: 'picture', title: 'Feet apart (diagnostic for the gap between the legs)', parts: base({}, { apart: true }), bg: WHITE, style: CARTOON, gt: BASE_GT },
  { id: 'tilted', group: 'picture', title: 'Picture tilted 10°', parts: base(), bg: WHITE, style: CARTOON, place: [{ s: 0.92, tx: 24, ty: 30, rot: 10 }], gt: BASE_GT },
  { id: 'arms-up', group: 'picture', title: 'Arms raised (waving pose)', parts: base({}, { armsUp: true }), bg: WHITE, style: CARTOON, gt: BASE_GT },
  {
    id: 'classic-doll', group: 'picture', title: 'Classic proportions (small head, long limbs)', bg: WHITE, style: CARTOON,
    gt: { neckY: 250, legsY: 470, proportions: 'classic', headShape: 'round', hairBelow: 0 },
    parts: [
      { name: 'legs', kind: 'base', role: 'legs', color: '#f1d2b6', shapes: '<rect x="252" y="455" width="40" height="255" rx="14"/><rect x="308" y="455" width="40" height="255" rx="14"/>' },
      { name: 'shoes', kind: 'base', role: 'shoes', color: '#1d1d1f', shapes: '<ellipse cx="270" cy="716" rx="30" ry="16"/><ellipse cx="330" cy="716" rx="30" ry="16"/>' },
      { name: 'shorts', kind: 'base', role: 'bottom', color: '#1f2f6b', shapes: '<path d="M238,420 L362,420 L366,500 L304,500 L300,472 L296,500 L234,500 Z"/>' },
      { name: 'arms', kind: 'base', color: '#f1d2b6', shapes: '<rect x="200" y="268" width="34" height="200" rx="17" transform="rotate(8 217 268)"/><rect x="366" y="268" width="34" height="200" rx="17" transform="rotate(-8 383 268)"/>' },
      { name: 'top', kind: 'base', role: 'top', color: '#c8202a', shapes: '<path d="M244,250 Q300,240 356,250 L368,428 L232,428 Z"/>' },
      { name: 'head', kind: 'base', role: 'skin', color: '#f1d2b6', shapes: '<ellipse cx="300" cy="170" rx="82" ry="88"/>' },
      { name: 'hair cap', kind: 'hair', role: 'hair', color: '#5a321e', shapes: '<path d="M216,180 C205,55 395,55 384,180 C372,140 340,122 300,126 C260,122 228,140 216,180 Z"/>' },
      { name: 'eyes', kind: 'eyes', color: '#111111', shapes: '<ellipse cx="272" cy="184" rx="9" ry="11"/><ellipse cx="328" cy="184" rx="9" ry="11"/>' },
    ],
  },
];
