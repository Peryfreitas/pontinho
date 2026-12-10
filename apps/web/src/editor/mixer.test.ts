/**
 * A colour of her own: the picker's map and greys give the colour she taps, a colour she already has opens at its
 * place, and a new colour joins the palette with a yarn name of its own.
 */
import { describe, expect, it } from 'vitest';
import { PALETTE, type PaletteColor } from '@pontinho/engine';
import { customColour } from '../picture/colorNames';
import { greyAt, hexOf, hexToHsl, hslToHex, L_BOTTOM, L_TOP, mapAt, mapPlace, mixOf, nudge, S_MIN, START } from './mixer';

describe('the colour picker', () => {
  it('turns colours into hex codes and back', () => {
    expect(hslToHex(0, 1, 0.5)).toBe('#ff0000');
    expect(hslToHex(120, 1, 0.25)).toBe('#008000');
    expect(hslToHex(240, 1, 0.5)).toBe('#0000ff');
    expect(hslToHex(0, 0, 1)).toBe('#ffffff');
    for (const hex of ['#c8202a', '#1f2f6b', '#f6dcc4', '#3aa655', '#7a4a2a']) {
      const [h, s, l] = hexToHsl(hex)!;
      expect(hslToHex(h, s, l)).toBe(hex);
    }
    expect(hexToHsl('#abc')).toEqual(hexToHsl('#aabbcc'));
    expect(hexToHsl('aabbcc')).toEqual(hexToHsl('#aabbcc'));
    expect(hexToHsl('#12')).toBeNull();
    expect(hexToHsl('blue')).toBeNull();
  });

  it('maps a tap to a colour, and a colour back to its place', () => {
    // Left and right ends are red; the top is light, the bottom dark.
    expect(mapAt(0, 0)).toEqual({ h: 0, l: L_TOP });
    expect(mapAt(1, 1).h).toBe(360);
    expect(mapAt(1, 1).l).toBeCloseTo(L_BOTTOM);
    expect(mapAt(1 / 3, 0.5).h).toBeCloseTo(120);
    // Taps outside the map stay on its edge.
    expect(mapAt(-0.2, 1.3).h).toBe(0);
    expect(mapAt(-0.2, 1.3).l).toBeCloseTo(L_BOTTOM);
    const m = { ...START, ...mapAt(0.6, 0.3) };
    const p = mapPlace(m);
    expect(p.u).toBeCloseTo(0.6);
    expect(p.v).toBeCloseTo(0.3);
    // The grey row runs from white to black.
    expect(hexOf({ ...START, grey: true, l: greyAt(0) })).toBe('#ffffff');
    expect(hexOf({ ...START, grey: true, l: greyAt(1) })).toBe('#000000');
  });

  it('opens at the colour she has now', () => {
    const navy = mixOf('#1f2f6b');
    expect(navy.grey).toBe(false);
    expect(hexOf(navy)).toBe('#1f2f6b');
    // A grey opens on the grey row, a colour too soft for the map at the softest it goes.
    expect(mixOf('#8c8c8c')).toMatchObject({ grey: true });
    expect(hexOf(mixOf('#8c8c8c'))).toBe('#8c8c8c');
    expect(mixOf('#7a7468').s).toBeGreaterThanOrEqual(S_MIN);
    expect(mixOf(undefined)).toEqual(START);
    expect(mixOf('not a colour')).toEqual(START);
  });

  it('moves with the arrow keys and stays on the map', () => {
    const m = { ...START, h: 3, l: L_TOP - 0.01 };
    expect(nudge(m, 'ArrowLeft')!.h).toBeCloseTo(357);
    expect(nudge(m, 'ArrowUp')!.l).toBe(L_TOP);
    expect(nudge({ ...m, grey: true }, 'ArrowDown')!.grey).toBe(false);
    expect(nudge(m, 'Enter')).toBeNull();
  });
});

describe('her own colours in the palette', () => {
  const picture: PaletteColor[] = [
    { id: 'img1', hex: '#4a90d9', name: { pt: 'azul', en: 'blue' } },
    { id: 'img2', hex: '#c8202a', name: { pt: 'vermelho', en: 'red' } },
  ];

  it('adds a new colour after the picture’s, named like a yarn', () => {
    const r = customColour('#2BB4C1', [...picture, ...PALETTE]);
    expect(r.id).toBe('custom1');
    const c = r.palette.find((x) => x.id === r.id)!;
    expect(c.hex).toBe('#2bb4c1');
    expect(c.name).toEqual({ pt: 'turquesa', en: 'turquoise' });
    // Near the built-in navy but not the same: a navy of her own, numbered.
    const navy = customColour('#22336e', r.palette);
    expect(navy.palette.find((x) => x.id === navy.id)!.name).toEqual({ pt: 'azul-marinho 2', en: 'navy 2' });
    // Exactly the built-in navy: that one.
    expect(customColour('#1F2F6B', r.palette).id).toBe('navy');
    expect(r.palette.map((x) => x.id).slice(0, 3)).toEqual(['img1', 'img2', 'custom1']);
    expect(r.palette).toHaveLength(picture.length + PALETTE.length + 1);
  });

  it('numbers a name that is taken, and keeps her colours together', () => {
    const one = customColour('#4a8fd8', [...picture, ...PALETTE]);
    expect(one.palette.find((x) => x.id === one.id)!.name).toEqual({ pt: 'azul 2', en: 'blue 2' });
    const two = customColour('#4b91da', one.palette);
    expect(two.id).toBe('custom2');
    expect(two.palette.find((x) => x.id === two.id)!.name).toEqual({ pt: 'azul 3', en: 'blue 3' });
    expect(two.palette.map((x) => x.id).slice(0, 4)).toEqual(['img1', 'img2', 'custom1', 'custom2']);
  });

  it('gives back the colour she already has', () => {
    const r = customColour('#C8202A', picture);
    expect(r.id).toBe('img2');
    expect(r.palette).toBe(picture);
  });
});
