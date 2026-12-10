/**
 * Yarn-colour names for colours taken from a picture, so recipes say "fio vermelho" and not "#c8202a".
 * The nearest name in CIELAB wins; two picture colours with the same name get "claro / escuro" or a number.
 */
import type { Localized, PaletteColor } from '@pontinho/engine';
import { hexToLab, type Swatch } from './analyze';

const NAMES: [hex: string, pt: string, en: string][] = [
  ['#1d1d1f', 'preto', 'black'],
  ['#f4f4f0', 'branco', 'white'],
  ['#efe6d2', 'cru', 'off-white'],
  ['#c9c9c9', 'cinza-claro', 'light grey'],
  ['#8c8c8c', 'cinza', 'grey'],
  ['#4a4a4a', 'cinza-escuro', 'dark grey'],
  ['#f6dcc4', 'pele clara', 'light skin'],
  ['#e0b48f', 'pele média', 'medium skin'],
  ['#b07c55', 'pele morena', 'tan skin'],
  ['#7a4e33', 'pele escura', 'deep skin'],
  ['#d9c19a', 'bege', 'beige'],
  ['#c8a45c', 'bege escuro', 'tan'],
  ['#a0522d', 'caramelo', 'caramel'],
  ['#7a4a2a', 'marrom', 'brown'],
  ['#4a2e1f', 'marrom-escuro', 'dark brown'],
  ['#c8202a', 'vermelho', 'red'],
  ['#7b1e2b', 'vinho', 'burgundy'],
  ['#e9a8a0', 'rosa-claro', 'light pink'],
  ['#f07aa8', 'rosa', 'pink'],
  ['#d6246e', 'pink', 'hot pink'],
  ['#f08a70', 'salmão', 'salmon'],
  ['#f36b3b', 'coral', 'coral'],
  ['#ef7d16', 'laranja', 'orange'],
  ['#f7e27a', 'amarelo-claro', 'light yellow'],
  ['#f6d21f', 'amarelo', 'yellow'],
  ['#f2a81d', 'amarelo-ouro', 'golden yellow'],
  ['#c99a2e', 'mostarda', 'mustard'],
  ['#b9e28c', 'verde-claro', 'light green'],
  ['#3aa655', 'verde', 'green'],
  ['#1f6b3a', 'verde-escuro', 'dark green'],
  ['#6b7a35', 'verde-oliva', 'olive green'],
  ['#7fd1c1', 'verde-água', 'mint'],
  ['#2bb3c0', 'turquesa', 'turquoise'],
  ['#a9d4f2', 'azul-bebê', 'baby blue'],
  ['#4a90d9', 'azul', 'blue'],
  ['#2546b8', 'azul-royal', 'royal blue'],
  ['#1f2f6b', 'azul-marinho', 'navy'],
  ['#c7a6e0', 'lilás', 'lilac'],
  ['#5b3a9b', 'roxo', 'purple'],
  ['#4b1f4f', 'berinjela', 'plum'],
];
const LABS = NAMES.map(([hex]) => hexToLab(hex));

export function nameColor(hex: string): Localized {
  const [L, a, b] = hexToLab(hex);
  let best = 0, bd = Infinity;
  LABS.forEach(([L2, a2, b2], i) => {
    const d = Math.hypot(L - L2, a - a2, b - b2);
    if (d < bd) {
      bd = d;
      best = i;
    }
  });
  return { pt: NAMES[best][1], en: NAMES[best][2] };
}

/** Palette entries for the picture's colours (ids img1, img2…), with unique names. */
export function picturePalette(swatches: Swatch[]): PaletteColor[] {
  const out = swatches.map((s, i) => ({ id: `img${i + 1}`, hex: s.hex, name: nameColor(s.hex), L: s.lab[0] }));
  const groups = new Map<string, typeof out>();
  for (const c of out) groups.set(c.name.pt, [...(groups.get(c.name.pt) ?? []), c]);
  for (const g of groups.values()) {
    if (g.length < 2) continue;
    if (g.length === 2) {
      const [dark, light] = [...g].sort((x, y) => x.L - y.L);
      dark.name = { pt: `${dark.name.pt} (mais escuro)`, en: `${dark.name.en} (darker)` };
      light.name = { pt: `${light.name.pt} (mais claro)`, en: `${light.name.en} (lighter)` };
    } else g.forEach((c, i) => (c.name = { pt: `${c.name.pt} ${i + 1}`, en: `${c.name.en} ${i + 1}` }));
  }
  return out.map(({ id, hex, name }) => ({ id, hex, name }));
}

/** The palette colour for a colour measured on the picture: the nearest one if it is close, else a new picture colour. */
export function paletteColourFor(hex: string, palette: PaletteColor[]): { id: string; palette: PaletteColor[] } {
  const lab = hexToLab(hex);
  let best: PaletteColor | null = null, bd = Infinity;
  for (const c of palette) {
    const l = hexToLab(c.hex);
    const d = Math.hypot(l[0] - lab[0], l[1] - lab[1], l[2] - lab[2]);
    if (d < bd) (bd = d), (best = c);
  }
  if (best && bd < 10) return { id: best.id, palette };
  let n = 1;
  while (palette.some((c) => c.id === `img${n}`)) n++;
  const c: PaletteColor = { id: `img${n}`, hex, name: nameColor(hex) };
  const fromPicture = palette.filter((p) => p.id.startsWith('img'));
  return { id: c.id, palette: [...fromPicture, c, ...palette.filter((p) => !p.id.startsWith('img'))] };
}

/**
 * A colour she picked herself: the one she already has if it is the same colour, else a new one (ids custom1,
 * custom2…), named like a yarn and numbered when that name is taken. Her colours sit after the picture's.
 */
export function customColour(hex: string, palette: PaletteColor[]): { id: string; palette: PaletteColor[] } {
  const h = hex.toLowerCase();
  const same = palette.find((c) => c.hex.toLowerCase() === h);
  if (same) return { id: same.id, palette };
  let n = 1;
  while (palette.some((c) => c.id === `custom${n}`)) n++;
  const base = nameColor(h);
  let name = base;
  for (let k = 2; palette.some((c) => c.name.pt === name.pt || c.name.en === name.en); k++) name = { pt: `${base.pt} ${k}`, en: `${base.en} ${k}` };
  const c: PaletteColor = { id: `custom${n}`, hex: h, name };
  const group = (p: PaletteColor) => (p.id.startsWith('img') ? 0 : p.id.startsWith('custom') ? 1 : 2);
  const sorted = [...palette, c].map((p, i) => ({ p, i })).sort((a, b) => group(a.p) - group(b.p) || a.i - b.i);
  return { id: c.id, palette: sorted.map((x) => x.p) };
}
