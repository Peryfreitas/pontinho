/**
 * Unusual anatomy: generic stand-ins for characters with something special (a sword on the back, a disc body on four
 * legs, a whip, a round body with a fur-trimmed coat and a mallet, an ape with a beret and a huge ponytail, a nose tube,
 * a dragon, tiny horns on a headband, a centaur). Shapes only: no character's design is copied.
 */
import { base, type Part, type Scene } from './scenes';

const WHITE = { type: 'solid' as const, color: '#ffffff' };
const CARTOON = { outline: true, shade: 'cel' as const };
const mirror = (d: string) => d.replace(/(-?\d+(?:\.\d+)?),(-?\d+(?:\.\d+)?)/g, (_, x, y) => `${600 - Number(x)},${y}`);
const has = (list: { type: string }[], type: string) => list.some((x) => x.type === type);

/** Circles along a polyline: thin cords (a whip, a tube) and bumpy fur edges. */
function chain(pts: [number, number][], r: number, step = r * 1.1): string {
  let out = '';
  for (let i = 0; i + 1 < pts.length; i++) {
    const [x0, y0] = pts[i], [x1, y1] = pts[i + 1];
    const n = Math.max(1, Math.round(Math.hypot(x1 - x0, y1 - y0) / step));
    for (let k = 0; k < n; k++) out += `<circle cx="${(x0 + ((x1 - x0) * k) / n).toFixed(1)}" cy="${(y0 + ((y1 - y0) * k) / n).toFixed(1)}" r="${r}"/>`;
  }
  const [x, y] = pts[pts.length - 1];
  return out + `<circle cx="${x}" cy="${y}" r="${r}"/>`;
}

/** A standing doll with classic proportions (small head, long limbs). */
function classic(c: { hair: string; skin: string; top: string; bottom: string; legs: string; shoes: string }): Part[] {
  return [
    { name: 'legs', kind: 'base', role: 'legs', color: c.legs, shapes: '<rect x="252" y="455" width="40" height="255" rx="14"/><rect x="308" y="455" width="40" height="255" rx="14"/>' },
    { name: 'shoes', kind: 'base', role: 'shoes', color: c.shoes, shapes: '<ellipse cx="270" cy="716" rx="30" ry="16"/><ellipse cx="330" cy="716" rx="30" ry="16"/>' },
    { name: 'shorts', kind: 'base', role: 'bottom', color: c.bottom, shapes: '<path d="M238,420 L362,420 L366,500 L304,500 L300,472 L296,500 L234,500 Z"/>' },
    { name: 'arms', kind: 'base', color: c.skin, shapes: '<rect x="200" y="268" width="34" height="200" rx="17" transform="rotate(8 217 268)"/><rect x="366" y="268" width="34" height="200" rx="17" transform="rotate(-8 383 268)"/>' },
    { name: 'top', kind: 'base', role: 'top', color: c.top, shapes: '<path d="M244,250 Q300,240 356,250 L368,428 L232,428 Z"/>' },
    { name: 'head', kind: 'base', role: 'skin', color: c.skin, shapes: '<ellipse cx="300" cy="170" rx="82" ry="88"/>' },
    { name: 'hair cap', kind: 'hair', role: 'hair', color: c.hair, shapes: '<path d="M216,180 C205,55 395,55 384,180 C372,140 340,122 300,126 C260,122 228,140 216,180 Z"/>' },
    { name: 'eyes', kind: 'eyes', color: '#111111', shapes: '<ellipse cx="272" cy="184" rx="9" ry="11"/><ellipse cx="328" cy="184" rx="9" ry="11"/>' },
  ];
}
const CLASSIC_GT = { neckY: 250, legsY: 470, proportions: 'classic' as const, headShape: 'round' as const, hairBelow: 0 };
const BASE_GT = { neckY: 350, legsY: 560, proportions: 'chibi' as const, headShape: 'wide_oval' as const, hairBelow: 0 };

const SWORD = 'translate(500,160) rotate(36)';
const whipPath: [number, number][] = [[188, 470], [150, 520], [118, 580]];
for (let k = 0; k <= 40; k++) {
  const a = Math.PI * 0.9 + (k / 40) * Math.PI * 3, r = 70 - (k / 40) * 45;
  whipPath.push([110 + r * Math.cos(a), 650 + 0.55 * r * Math.sin(a)]);
}
const trim = (pts: [number, number][]) => chain(pts, 15, 20);

export const SCENES2: Scene[] = [
  {
    id: 'back-sword', group: 'element', title: 'Sword worn on the back', bg: WHITE, style: CARTOON, gt: BASE_GT,
    want: 'A sword in a sheath on the back, only the hilt showing above the shoulder; lavender hair, blue jacket.',
    parts: [
      { name: 'sheath', kind: 'held', color: '#7a3b2a', z: -1, shapes: `<rect transform="${SWORD}" x="-13" y="72" width="26" height="470" rx="8"/>` },
      { name: 'guard', kind: 'held', color: '#c9a227', z: -1, shapes: `<rect transform="${SWORD}" x="-34" y="58" width="68" height="14" rx="5"/>` },
      { name: 'grip', kind: 'held', color: '#3b2f6b', z: -1, shapes: `<rect transform="${SWORD}" x="-9" y="0" width="18" height="60" rx="5"/>`, extra: { label: 'Sword on the back', field: null } },
      ...base({ hair: '#b49bd6', top: '#24408e', bottom: '#2c2c33', legs: '#2c2c33', shoes: '#d9a521' }),
    ],
  },
  {
    id: 'disc-four-legs', group: 'animal', title: 'Disc body on four thick legs', bg: WHITE, style: CARTOON,
    want: 'A heavy disc body with four thick legs, an X across the face, red eyes and a spike under the chin.',
    parts: [
      { name: 'back legs', kind: 'animal', color: '#4f86c6', shapes: `<path d="M222,350 L82,420 L58,650 L118,660 L136,470 L240,420 Z"/><path d="${mirror('M222,350 L82,420 L58,650 L118,660 L136,470 L240,420 Z')}"/>` },
      { name: 'front legs', kind: 'animal', color: '#4f86c6', shapes: `<path d="M238,420 L170,664 L238,672 L290,450 Z"/><path d="${mirror('M238,420 L170,664 L238,672 L290,450 Z')}"/>`, extra: { label: 'Four legs from a disc body', field: null } },
      { name: 'body', kind: 'animal', color: '#5a8fc6', shapes: '<ellipse cx="300" cy="330" rx="190" ry="130"/>' },
      { name: 'x mark', kind: 'animal', color: '#c8ccd4', shapes: '<rect x="180" y="317" width="240" height="26" rx="8" transform="rotate(28 300 330)"/><rect x="180" y="317" width="240" height="26" rx="8" transform="rotate(-28 300 330)"/>' },
      { name: 'chin spike', kind: 'appendage', color: '#c8ccd4', shapes: '<path d="M268,452 L332,452 L300,515 Z"/>', extra: { label: 'Chin spike', field: null } },
      { name: 'eyes', kind: 'eyes', color: '#d22b2b', shapes: '<ellipse cx="252" cy="380" rx="16" ry="11"/><ellipse cx="348" cy="380" rx="16" ry="11"/>' },
    ],
  },
  {
    id: 'whip', group: 'element', title: 'Whip in hand', bg: WHITE, style: CARTOON, gt: CLASSIC_GT,
    want: 'A long coiled whip held in one hand; classic proportions, a red headband.',
    parts: [
      ...classic({ hair: '#6b3e23', skin: '#e9be98', top: '#8a5a2b', bottom: '#3d3a4a', legs: '#3d3a4a', shoes: '#5b3a22' }),
      { name: 'headband', kind: 'headwear', color: '#b3202a', shapes: '<path d="M219,138 C260,118 340,118 381,138 L384,156 C340,138 260,138 216,156 Z"/>' },
      { name: 'whip', kind: 'held', color: '#4a2e1f', shapes: chain(whipPath, 5), extra: { label: 'Whip', field: null } },
      { name: 'whip handle', kind: 'held', color: '#7a5230', shapes: '<rect x="178" y="452" width="20" height="44" rx="6" transform="rotate(30 188 470)"/>' },
    ],
  },
  {
    id: 'round-king', group: 'animal', title: 'Round body, fur-trimmed coat, big mallet', bg: WHITE, style: CARTOON,
    want: 'A round body with no neck, a fur-trimmed coat, a pompom hat and a wooden mallet larger than his head.',
    parts: [
      { name: 'mallet handle', kind: 'held', color: '#9a6b3a', shapes: '<rect x="476" y="160" width="26" height="560" rx="9"/>' },
      { name: 'mallet head', kind: 'held', color: '#b07a45', shapes: '<rect x="394" y="70" width="190" height="122" rx="30"/>', extra: { label: 'Mallet', field: null } },
      { name: 'mallet bands', kind: 'held', color: '#5b3a22', shapes: '<rect x="420" y="70" width="18" height="122"/><rect x="540" y="70" width="18" height="122"/>' },
      { name: 'feet', kind: 'base', role: 'shoes', color: '#f2a81d', shapes: '<ellipse cx="230" cy="700" rx="72" ry="34"/><ellipse cx="370" cy="700" rx="72" ry="34"/>' },
      { name: 'body', kind: 'animal', role: 'skin', color: '#3d6fd6', shapes: '<ellipse cx="300" cy="450" rx="190" ry="230"/>', extra: { label: 'Round body, no neck', field: null } },
      { name: 'coat', kind: 'garment', role: 'top', color: '#c0233a', shapes: `<path d="M112,430 Q104,610 170,664 L235,676 L240,290 Q150,320 112,430 Z"/><path d="${mirror('M112,430 Q104,610 170,664 L235,676 L240,290 Q150,320 112,430 Z')}"/>` },
      { name: 'fur trim', kind: 'garment', color: '#f4f4f0', shapes: trim([[240, 290], [240, 676], [170, 664]]) + trim([[360, 290], [360, 676], [430, 664]]), extra: { label: 'Fur-trimmed coat', field: null } },
      { name: 'face', kind: 'animal', color: '#f2d3b0', shapes: '<ellipse cx="300" cy="320" rx="112" ry="72"/>' },
      { name: 'beak', kind: 'animal', color: '#f2a81d', shapes: '<path d="M262,335 L338,335 L300,372 Z"/>' },
      { name: 'eyes', kind: 'eyes', color: '#111111', shapes: '<ellipse cx="262" cy="305" rx="11" ry="16"/><ellipse cx="338" cy="305" rx="11" ry="16"/>' },
      { name: 'hat', kind: 'headwear', color: '#c0233a', shapes: '<path d="M176,248 Q300,40 424,248 Z"/>' },
      { name: 'hat fur', kind: 'headwear', color: '#f4f4f0', shapes: trim([[176, 248], [424, 248]]) + '<circle cx="300" cy="112" r="26"/>', extra: { label: 'Pompom hat', field: null } },
    ],
  },
  {
    id: 'ape-beret-ponytail', group: 'animal', title: 'Ape with a beret and a huge ponytail', bg: WHITE, style: CARTOON,
    want: 'A young ape: pink beret, a blonde ponytail as big as her body tied with a pink band, pink top.',
    parts: [
      { name: 'ponytail', kind: 'hair', role: 'hair', color: '#f2c84b', z: -1, shapes: '<path d="M330,150 C420,40 560,60 572,200 C578,300 522,380 470,420 C500,330 500,240 440,200 C410,185 370,190 330,190 Z"/>', extra: { label: 'Huge ponytail', field: null } },
      { name: 'ears', kind: 'appendage', color: '#8a5a3a', z: -1, shapes: '<circle cx="160" cy="250" r="34"/><circle cx="440" cy="250" r="34"/>' },
      ...base({ skin: '#8a5a3a', top: '#e8508a', bottom: '#8a5a3a', legs: '#8a5a3a', shoes: '#8a5a3a' }, { noHair: true }),
      { name: 'face', kind: 'animal', color: '#e8c9a0', shapes: '<ellipse cx="300" cy="262" rx="108" ry="84"/>', extra: { label: 'Ape face and muzzle', field: null } },
      { name: 'muzzle', kind: 'animal', color: '#f1dcbc', shapes: '<ellipse cx="300" cy="300" rx="70" ry="44"/>' },
      { name: 'eyes', kind: 'eyes', color: '#111111', shapes: '<ellipse cx="262" cy="248" rx="13" ry="17"/><ellipse cx="338" cy="248" rx="13" ry="17"/>' },
      { name: 'tie', kind: 'accessory', color: '#e8508a', shapes: '<ellipse cx="352" cy="166" rx="20" ry="28" transform="rotate(30 352 166)"/>' },
      { name: 'beret', kind: 'headwear', color: '#e8508a', shapes: '<ellipse cx="280" cy="122" rx="152" ry="46" transform="rotate(-10 280 122)"/><circle cx="276" cy="76" r="11"/>', extra: { label: 'Beret', field: null } },
    ],
  },
  {
    id: 'nose-tube', group: 'element', title: 'Tube from the nose to the ear', bg: WHITE, style: CARTOON, gt: CLASSIC_GT,
    want: 'A thin dark tube from one nostril to behind the ear; dark hair, grey suit, classic proportions.',
    parts: [
      ...classic({ hair: '#2a1d16', skin: '#ecc5a2', top: '#5d6066', bottom: '#5d6066', legs: '#5d6066', shoes: '#3a3a3e' }),
      { name: 'nose tube', kind: 'accessory', color: '#2b2b2b', shapes: chain([[294, 212], [270, 214], [246, 206], [226, 192]], 3.5), extra: { label: 'Nose tube', field: null } },
    ],
  },
  {
    id: 'dragon', group: 'animal', title: 'Dragon, side view', bg: WHITE, style: CARTOON,
    want: 'A dragon on four legs: huge wings, long neck and tail, horns, a dewlap under the jaw.',
    parts: [
      { name: 'far wing', kind: 'appendage', color: '#3f4a3c', shapes: '<path d="M330,380 L420,120 L560,60 L540,150 L580,200 L520,240 L560,300 L470,320 L440,400 Z"/>' },
      { name: 'tail', kind: 'appendage', color: '#5d6b55', shapes: '<path d="M440,450 C540,460 590,520 585,600 C583,630 570,650 556,662 C565,610 560,560 520,530 C490,510 460,505 430,500 Z"/>' },
      { name: 'legs', kind: 'animal', color: '#5d6b55', shapes: '<rect x="232" y="505" width="36" height="190" rx="14"/><rect x="282" y="515" width="36" height="180" rx="14"/><rect x="392" y="505" width="36" height="190" rx="14"/><rect x="442" y="505" width="36" height="190" rx="14"/>', extra: { label: 'Four-legged body', field: null } },
      { name: 'body', kind: 'animal', color: '#5d6b55', shapes: '<ellipse cx="335" cy="470" rx="155" ry="90"/>' },
      { name: 'neck', kind: 'animal', color: '#5d6b55', shapes: '<path d="M262,420 C205,405 165,345 145,292 L198,272 C210,320 238,362 280,384 Z"/>' },
      { name: 'dewlap', kind: 'appendage', color: '#9c8a6a', shapes: '<path d="M112,282 C118,334 152,356 180,336 C164,316 156,300 156,284 Z"/>', extra: { label: 'Dewlap', field: null } },
      { name: 'head', kind: 'animal', color: '#5d6b55', shapes: '<ellipse cx="132" cy="258" rx="74" ry="40" transform="rotate(-12 132 258)"/>' },
      { name: 'horns', kind: 'appendage', color: '#d8cfb4', shapes: '<path d="M168,232 L246,186 L196,254 Z"/><path d="M150,226 L206,168 L176,240 Z"/>', extra: { label: 'Horns', field: null } },
      { name: 'eye', kind: 'eyes', color: '#e3b52a', shapes: '<ellipse cx="110" cy="248" rx="9" ry="6"/>' },
      { name: 'near wing', kind: 'appendage', color: '#4a5745', shapes: '<path d="M250,420 L270,120 L360,40 L380,130 L440,110 L430,200 L490,210 L440,290 L470,330 L360,380 L300,430 Z"/>', extra: { label: 'Wings', field: null } },
    ],
  },
  {
    id: 'horned-headband', group: 'element', title: 'Tiny horns on a headband', bg: WHITE, style: CARTOON, gt: { ...BASE_GT, hairBelow: (495 - 350) / 620 },
    want: 'Two tiny red horns on a white headband; long pink hair; teal eyes.',
    parts: [
      ...base({ hair: '#f08cb0', top: '#b81f2d', bottom: '#b81f2d', legs: '#1d1d1f', shoes: '#b81f2d' }, {
        longHair: true,
        eyes: [
          { name: 'eye white', kind: 'eyes', color: '#ffffff', shapes: '<ellipse cx="248" cy="256" rx="22" ry="27"/><ellipse cx="352" cy="256" rx="22" ry="27"/>' },
          { name: 'iris', kind: 'eyes', color: '#2bb3a8', shapes: '<ellipse cx="250" cy="260" rx="16" ry="21"/><ellipse cx="350" cy="260" rx="16" ry="21"/>', extra: { label: 'Teal eyes', field: 'face', check: (s) => s.face.eyeColor !== 'black' } },
        ],
      }),
      { name: 'headband', kind: 'headwear', color: '#f4f4f0', shapes: '<path d="M160,175 C200,95 400,95 440,175 L428,184 C395,114 205,114 172,184 Z"/>', extra: { label: 'Headband', field: 'headwear', check: (s) => has(s.headwear, 'headband') } },
      { name: 'tiny horns', kind: 'appendage', color: '#d6283b', shapes: `<path d="M228,122 L240,88 L256,116 Z"/><path d="${mirror('M228,122 L240,88 L256,116 Z')}"/>`, extra: { label: 'Tiny horns', field: null } },
    ],
  },
  {
    id: 'centaur', group: 'animal', title: 'Centaur, bald with long hair and a goatee', bg: WHITE, style: CARTOON,
    want: 'A centaur: bald head with long hair at the back and a goatee, human torso and arms, horse body with four legs and a tail.',
    parts: [
      { name: 'tail', kind: 'appendage', color: '#2a2a2a', shapes: '<path d="M480,430 C560,450 582,560 560,642 C540,600 520,540 470,470 Z"/>' },
      { name: 'hooves', kind: 'animal', color: '#2a2a2a', shapes: '<rect x="226" y="690" width="40" height="22" rx="5"/><rect x="281" y="690" width="40" height="22" rx="5"/><rect x="416" y="690" width="40" height="22" rx="5"/><rect x="461" y="690" width="40" height="22" rx="5"/>' },
      { name: 'horse legs', kind: 'animal', color: '#7a5233', shapes: '<rect x="230" y="510" width="32" height="186" rx="12"/><rect x="285" y="520" width="32" height="176" rx="12"/><rect x="420" y="510" width="32" height="186" rx="12"/><rect x="465" y="510" width="32" height="186" rx="12"/>' },
      { name: 'horse body', kind: 'animal', color: '#7a5233', shapes: '<ellipse cx="360" cy="470" rx="162" ry="86"/>', extra: { label: 'Horse body below the waist', field: null } },
      { name: 'long hair', kind: 'hair', color: '#1f1a1a', shapes: '<path d="M282,150 C325,190 336,300 312,338 L280,326 C292,282 286,232 266,206 Z"/>', extra: { label: 'Bald crown with long hair at the back', field: null } },
      { name: 'torso', kind: 'base', color: '#c98f65', shapes: '<path d="M182,452 L200,262 Q250,240 300,262 L312,430 Z"/>' },
      { name: 'arm', kind: 'base', color: '#c98f65', shapes: '<rect x="176" y="280" width="32" height="172" rx="16" transform="rotate(10 192 280)"/>' },
      { name: 'head', kind: 'base', color: '#c98f65', shapes: '<ellipse cx="248" cy="190" rx="58" ry="64"/>' },
      { name: 'goatee', kind: 'hair', color: '#1f1a1a', shapes: '<path d="M210,238 L246,242 L230,280 Z"/>', extra: { label: 'Goatee', field: 'hair', check: (s) => !!(s.hair as { facial?: unknown } | undefined)?.facial } },
      { name: 'eye', kind: 'eyes', color: '#111111', shapes: '<ellipse cx="218" cy="182" rx="7" ry="9"/>' },
    ],
  },
];
