/**
 * The custom colour picker's maths: a colour map (hue across, light to dark down), a "soft ↔ vivid" amount, and a row
 * of greys. Colours are kept as hue, saturation and lightness, and turned into a hex code only for the palette.
 */

/** Where she is on the picker: a colour of the map, or a grey. Hue 0–360, saturation and lightness 0–1. */
export interface Mix {
  h: number;
  s: number;
  l: number;
  grey: boolean;
}

/** The map's lightness, top to bottom, and the softest the slider goes (so the map never turns all grey). */
export const L_TOP = 0.94, L_BOTTOM = 0.1, S_MIN = 0.15;
export const START: Mix = { h: 210, s: 0.7, l: 0.55, grey: false };

const clamp = (x: number, a: number, b: number) => Math.min(b, Math.max(a, x));

export function hslToRgb(h: number, s: number, l: number): [number, number, number] {
  const k = (n: number) => (n + h / 30) % 12;
  const a = s * Math.min(l, 1 - l);
  const f = (n: number) => l - a * Math.max(-1, Math.min(k(n) - 3, Math.min(9 - k(n), 1)));
  return [Math.round(f(0) * 255), Math.round(f(8) * 255), Math.round(f(4) * 255)];
}

export function hslToHex(h: number, s: number, l: number): string {
  return `#${hslToRgb(h, s, l).map((v) => v.toString(16).padStart(2, '0')).join('')}`;
}

/** A hex code (#rgb or #rrggbb, with or without #) as hue, saturation and lightness; null when it is not one. */
export function hexToHsl(hex: string): [number, number, number] | null {
  let x = hex.trim().replace(/^#/, '');
  if (/^[0-9a-f]{3}$/i.test(x)) x = x.split('').map((c) => c + c).join('');
  if (!/^[0-9a-f]{6}$/i.test(x)) return null;
  const [r, g, b] = [0, 2, 4].map((i) => parseInt(x.slice(i, i + 2), 16) / 255);
  const max = Math.max(r, g, b), min = Math.min(r, g, b), l = (max + min) / 2, d = max - min;
  if (d === 0) return [0, 0, l];
  const s = d / (1 - Math.abs(2 * l - 1));
  const h = max === r ? ((g - b) / d + (g < b ? 6 : 0)) * 60 : max === g ? ((b - r) / d + 2) * 60 : ((r - g) / d + 4) * 60;
  return [h, s, l];
}

/** The picker's place for a colour: a grey when it has almost no colour, else its place on the map. */
export function mixOf(hex: string | undefined): Mix {
  const hsl = hex ? hexToHsl(hex) : null;
  if (!hsl) return START;
  const [h, s, l] = hsl;
  if (s < 0.1 || l > 0.97 || l < 0.04) return { h: START.h, s: START.s, l: clamp(l, 0, 1), grey: true };
  return { h, s: clamp(s, S_MIN, 1), l: clamp(l, L_BOTTOM, L_TOP), grey: false };
}

export const hexOf = (m: Mix) => (m.grey ? hslToHex(0, 0, m.l) : hslToHex(m.h, m.s, m.l));

/** The map's colour at (u, v), each 0–1 across and down. */
export const mapAt = (u: number, v: number) => ({ h: clamp(u, 0, 1) * 360, l: L_TOP - clamp(v, 0, 1) * (L_TOP - L_BOTTOM) });
/** Where a colour sits on the map. */
export const mapPlace = (m: Mix) => ({ u: (m.h % 360) / 360, v: (L_TOP - m.l) / (L_TOP - L_BOTTOM) });
/** The grey row: white on the left, black on the right. */
export const greyAt = (u: number) => 1 - clamp(u, 0, 1);

/** Arrow keys on the map: hue across, lightness down. */
export function nudge(m: Mix, key: string): Mix | null {
  const step = { ArrowLeft: [-6, 0], ArrowRight: [6, 0], ArrowUp: [0, 0.03], ArrowDown: [0, -0.03] }[key];
  if (!step) return null;
  return { ...m, grey: false, h: (m.h + step[0] + 360) % 360, l: clamp(m.l + step[1], L_BOTTOM, L_TOP) };
}
