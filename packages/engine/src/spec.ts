/**
 * What she asks for: the confirmed description of the character (filled from the reference image
 * in Phase 3, edited by hand until then), which parts she wants, and how they should fit.
 * Colours are palette ids.
 */
import type { Base, Localized, PaletteColor, StitchStyle, YarnClass } from './types';
import type { Calibration } from './calibration';

export interface OutfitSpec {
  skin: string;
  /** Feet: shoe colour, optional stripe on the shoe, boot height and cuff. */
  shoes: string;
  shoeStripe?: string;
  boot?: { rows: number; cuff: boolean };
  socks?: string;
  /** Colour of the leg tube: trousers or skin. */
  legs: string;
  /** Colour of the lower body (trousers, shorts, the dress under its skirt). */
  bottom: string;
  /** Colour of the upper body (shirt, jersey, top). */
  top: string;
  neck?: string;
  sleeves: 'none' | 'short' | 'long';
  hands: string;
  wristband?: string;
}

export interface FaceSpec {
  eyes: 'safety' | 'embroidered';
  eyeColor: string;
  brows?: string;
  lashes?: string;
  nose?: string;
  mouth?: string;
  blush?: string;
  marks?: { shape: 'cheek_triangles' | 'forehead_mark'; color: string }[];
  ears?: boolean;
}

export interface HairSpec {
  color: string;
  technique: 'cap' | 'locs' | 'loop_fur';
  texture?: 'smooth' | 'ridged';
  /** Hair below the head, in cm (0 = only the cap). */
  lengthCm: number;
  fringe?: { strands: number; lengthCm: number };
  tie?: { color: string };
  facial?: { color: string; beard: boolean; moustache: boolean };
}

export type GarmentType = 'skirt' | 'sleeve_caps' | 'neck_roll' | 'fur_cape' | 'top';
export interface GarmentSpec {
  id: string;
  type: GarmentType;
  color: string;
  trim?: string;
  flare?: 'a_line' | 'full';
  lengthCm?: number;
  /** For 'top': worked into the body as colour bands (when the body is made here) or removable. */
  integrated?: boolean;
}

export type HeadwearType = 'headband' | 'beanie' | 'brim_hat' | 'helmet';
export interface HeadwearSpec {
  id: string;
  type: HeadwearType;
  color: string;
  accent?: string;
  brim?: 'upturned' | 'wide' | 'ruffled';
  bead?: boolean;
}

export type AccessoryType = 'football' | 'ring_earrings' | 'fang_necklace' | 'mask' | 'hair_tie';
export interface AccessorySpec {
  id: string;
  type: AccessoryType;
  color: string;
  accent?: string;
  accent2?: string;
  sizeCm?: number;
  count?: number;
  heldIn?: 'right_hand' | 'left_hand';
}

export interface DetailSpec {
  id: string;
  type: 'number';
  value: string;
  color: string;
  on: 'front' | 'back' | 'front_and_back';
}

export interface CharacterSpec {
  id: string;
  name: Localized;
  template: 'chibi_standing';
  /** Chibi (big head, her style; default) or classic doll proportions (fitted to free patterns). */
  proportions?: 'chibi' | 'classic';
  headShape: 'round' | 'wide_oval';
  outfit: OutfitSpec;
  face: FaceSpec;
  hair?: HairSpec;
  garments: GarmentSpec[];
  headwear: HeadwearSpec[];
  accessories: AccessorySpec[];
  details: DetailSpec[];
  /** Parts she makes another way (clay, beads, wood…): listed, never crocheted. */
  notCrochet: Localized[];
}

export type BodyPartKind = 'head' | 'hair' | 'body' | 'arms' | 'legs';
export type ItemKind = 'garment' | 'headwear' | 'accessory' | 'detail';
export type PartRequest =
  | { kind: 'entire' }
  | { kind: BodyPartKind }
  | { kind: ItemKind; id?: string };

export interface GaugeInput {
  yarn: YarnClass;
  hookMm: number;
  /** Her single crochet; changes the size unless she gave a measured rowCm / stitchCm. */
  stitch?: StitchStyle;
  rowCm?: number;
  stitchCm?: number;
}

export type Fit =
  | { mode: 'whole_character'; heightCm: number; gauge?: GaugeInput }
  | { mode: 'my_base'; base: Base }
  | { mode: 'standalone'; heightCm?: number; gauge?: GaugeInput };

export interface Project {
  character: CharacterSpec;
  palette: PaletteColor[];
  selection: PartRequest[];
  fit: Fit;
  /** `calibration` swaps the template's constants (used to compare engine versions). */
  options?: { forBaby?: boolean; calibration?: Calibration };
}
