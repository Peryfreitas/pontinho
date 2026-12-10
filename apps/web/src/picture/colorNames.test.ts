import { describe, expect, it } from 'vitest';
import { PALETTE, type PaletteColor } from '@pontinho/engine';
import { paletteColourFor } from './colorNames';

describe('the colour of a part measured on the picture', () => {
  const fromPicture: PaletteColor[] = [
    { id: 'img1', hex: '#3f7fbf', name: { pt: 'azul', en: 'blue' } },
    { id: 'img2', hex: '#f1d2b6', name: { pt: 'pele clara', en: 'light skin' } },
  ];
  const palette = [...fromPicture, ...PALETTE];

  it('uses a colour already there when it is close', () => {
    const r = paletteColourFor('#f0d0b4', palette);
    expect(r.id).toBe('img2');
    expect(r.palette).toBe(palette);
  });

  it('adds a new picture colour, named, before the standard yarns', () => {
    const r = paletteColourFor('#c0603a', palette);
    expect(r.id).toBe('img3');
    expect(r.palette).toHaveLength(palette.length + 1);
    const added = r.palette[2];
    expect(added).toMatchObject({ id: 'img3', hex: '#c0603a' });
    expect(added.name.pt.length).toBeGreaterThan(0);
    expect(r.palette.slice(3)).toEqual(PALETTE);
  });
});
