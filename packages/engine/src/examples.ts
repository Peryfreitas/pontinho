/**
 * Example characters, described the way the review screen will confirm them.
 * Both are modelled on pieces she has made (a football player #8 and a forest girl with a mask),
 * so generated recipes can be compared with what she actually did.
 */
import type { Base, PaletteColor } from './types';
import type { CharacterSpec, Project } from './spec';

export const PALETTE: PaletteColor[] = [
  { id: 'skin_brown', name: { pt: 'marrom (pele)', en: 'brown (skin)' }, hex: '#8a5a44' },
  { id: 'skin_light', name: { pt: 'bege (pele)', en: 'beige (skin)' }, hex: '#f1d2b6' },
  { id: 'black', name: { pt: 'preto', en: 'black' }, hex: '#1d1d1f' },
  { id: 'white', name: { pt: 'branco', en: 'white' }, hex: '#f4f4f0' },
  { id: 'purple', name: { pt: 'roxo', en: 'purple' }, hex: '#5b3a9b' },
  { id: 'ball_brown', name: { pt: 'marrom (bola)', en: 'brown (ball)' }, hex: '#7a4a2a' },
  { id: 'caramel', name: { pt: 'caramelo', en: 'caramel' }, hex: '#a0522d' },
  { id: 'navy', name: { pt: 'azul-marinho', en: 'navy' }, hex: '#1f2f6b' },
  { id: 'tan', name: { pt: 'bege escuro', en: 'tan' }, hex: '#c8a45c' },
  { id: 'red', name: { pt: 'vermelho', en: 'red' }, hex: '#c8202a' },
  { id: 'gold', name: { pt: 'amarelo-ouro', en: 'golden yellow' }, hex: '#f2a81d' },
  { id: 'pink', name: { pt: 'rosa-claro', en: 'light pink' }, hex: '#e9a8a0' },
  { id: 'dark_brown', name: { pt: 'marrom-escuro', en: 'dark brown' }, hex: '#4a2e1f' },
];

export const FOOTBALL_PLAYER: CharacterSpec = {
  id: 'football-player',
  name: { pt: 'Jogador de futebol americano #8', en: 'Football player #8' },
  template: 'chibi_standing',
  headShape: 'wide_oval',
  outfit: {
    skin: 'skin_brown', shoes: 'black', shoeStripe: 'purple', socks: 'white', legs: 'black', bottom: 'black',
    top: 'purple', sleeves: 'short', hands: 'skin_brown', wristband: 'black',
  },
  face: { eyes: 'safety', eyeColor: 'black', brows: 'black', nose: 'skin_brown', mouth: 'black' },
  hair: { color: 'black', technique: 'locs', lengthCm: 6, tie: { color: 'purple' }, facial: { color: 'black', beard: true, moustache: true } },
  garments: [
    { id: 'jersey', type: 'top', color: 'purple', integrated: true },
    { id: 'shoulders', type: 'sleeve_caps', color: 'purple', trim: 'white' },
    { id: 'collar', type: 'neck_roll', color: 'white' },
  ],
  headwear: [],
  accessories: [
    { id: 'ball', type: 'football', color: 'ball_brown', accent: 'white', heldIn: 'right_hand' },
    { id: 'tie', type: 'hair_tie', color: 'purple' },
  ],
  details: [{ id: 'number', type: 'number', value: '8', color: 'white', on: 'front_and_back' }],
  notCrochet: [
    { pt: 'Base de exposição com gramado impresso', en: 'Display base with a printed field' },
    { pt: 'Troféu em miniatura', en: 'Miniature trophy' },
  ],
};

export const FOREST_GIRL: CharacterSpec = {
  id: 'forest-girl',
  name: { pt: 'Menina da floresta com máscara', en: 'Forest girl with a mask' },
  template: 'chibi_standing',
  headShape: 'wide_oval',
  outfit: {
    skin: 'skin_light', shoes: 'tan', boot: { rows: 4, cuff: true }, legs: 'skin_light', bottom: 'navy', top: 'white',
    sleeves: 'none', hands: 'skin_light',
  },
  face: {
    eyes: 'safety', eyeColor: 'black', brows: 'caramel', lashes: 'black', nose: 'pink',
    marks: [{ shape: 'cheek_triangles', color: 'red' }, { shape: 'forehead_mark', color: 'red' }],
  },
  hair: { color: 'caramel', technique: 'cap', texture: 'ridged', lengthCm: 1.5, fringe: { strands: 5, lengthCm: 3 } },
  garments: [
    { id: 'dress', type: 'skirt', color: 'navy', flare: 'a_line', lengthCm: 5 },
    { id: 'cape', type: 'fur_cape', color: 'white', lengthCm: 1.8 },
  ],
  headwear: [{ id: 'band', type: 'headband', color: 'black', bead: true }],
  accessories: [
    { id: 'earrings', type: 'ring_earrings', color: 'white' },
    { id: 'necklace', type: 'fang_necklace', color: 'white', accent: 'dark_brown', count: 5 },
    { id: 'mask', type: 'mask', color: 'red', accent: 'gold', accent2: 'white', sizeCm: 12 },
  ],
  details: [],
  notCrochet: [
    { pt: 'Cogumelos de biscuit', en: 'Clay mushrooms' },
    { pt: 'Espírito da floresta (biscuit)', en: 'Forest spirit figure (clay)' },
    { pt: 'Base de madeira com musgo', en: 'Wooden base with moss' },
  ],
};

/** A sample "My base": a 25 cm standing chibi with a wide oval head (to be replaced by her real numbers). */
export const SAMPLE_BASE: Base = {
  name: 'Chibi 25 cm',
  heightCm: 25,
  yarn: 'amigurumi',
  hookMm: 2.0,
  head: { shape: 'wide_oval', max: 84, rows: 36, neck: 16 },
  body: { start: 36, max: 42, rows: 26, neck: 16 },
  arm: { sts: 10, rows: 20, attach: 'joined' },
  leg: { sts: 15, rows: 22, foot: 30, bridge: 3, join: 'joined', standing: true },
};

export const DEMO_PROJECTS: { id: string; label: { pt: string; en: string }; project: Project }[] = [
  {
    id: 'football-entire',
    label: { pt: 'Jogador #8 — personagem inteiro, 25 cm', en: 'Player #8 — entire character, 25 cm' },
    project: { character: FOOTBALL_PLAYER, palette: PALETTE, selection: [{ kind: 'entire' }], fit: { mode: 'whole_character', heightCm: 25 } },
  },
  {
    id: 'football-base-subset',
    label: { pt: 'Jogador #8 — cabelo, número e bola, na sua base', en: 'Player #8 — hair, number and ball, on your base' },
    project: {
      character: FOOTBALL_PLAYER,
      palette: PALETTE,
      selection: [{ kind: 'hair' }, { kind: 'detail', id: 'number' }, { kind: 'accessory', id: 'ball' }],
      fit: { mode: 'my_base', base: SAMPLE_BASE },
    },
  },
  {
    id: 'forest-entire',
    label: { pt: 'Menina da floresta — personagem inteiro, 25 cm', en: 'Forest girl — entire character, 25 cm' },
    project: { character: FOREST_GIRL, palette: PALETTE, selection: [{ kind: 'entire' }], fit: { mode: 'whole_character', heightCm: 25 } },
  },
  {
    id: 'forest-mask',
    label: { pt: 'Menina da floresta — só a máscara', en: 'Forest girl — the mask only' },
    project: { character: FOREST_GIRL, palette: PALETTE, selection: [{ kind: 'accessory', id: 'mask' }], fit: { mode: 'standalone', heightCm: 25 } },
  },
];
