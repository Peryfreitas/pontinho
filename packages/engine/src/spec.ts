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

/**
 * Extra parts: anatomy and props the fixed lists above don't have. Each kind is made with one of four
 * generic shapes, so a new kind is a name and starting sizes, not a new generator:
 * - tube: worked in rounds from the tip (point, rounded or flat) to the base, open to sew on or closed;
 * - flat: worked in rows along an outline;
 * - cord: a chain, a thin tube or a narrow band;
 * - disc: a flat circle, or a beret that fits the head.
 */
export type ExtraKind =
  | 'horn' | 'spike' | 'tail' | 'ear' | 'limb' | 'ponytail' | 'handle' | 'blade' | 'mallet'
  | 'wing' | 'cape' | 'dewlap' | 'crown'
  | 'whip' | 'nose_tube' | 'strap'
  | 'beret' | 'shield' | 'patch'
  | 'snout' | 'belly';
export type ExtraShape = 'tube' | 'flat' | 'cord' | 'disc';
/** Where it goes: a place on the head or body, in the hand, or kept loose (made apart). */
export type ExtraAt =
  | 'head_top' | 'head_sides' | 'forehead' | 'head_back' | 'chin' | 'nose'
  | 'back' | 'tail_spot' | 'sides' | 'chest' | 'shoulders'
  | 'hand' | 'loose';
export type ExtraOutline = 'leaf' | 'triangle' | 'oval' | 'fan' | 'strip';

export interface ExtraSpec {
  id: string;
  kind: ExtraKind;
  /** Her own name for it (a tentacle made as a tail); the kind's name otherwise. */
  name?: string;
  color: string;
  /** Tip of a tube, last row of a flat piece, rim of a disc. */
  accent?: string;
  count: number;
  /** Tube and cord: length · flat: how far it reaches from the edge it is sewn by · disc: diameter. */
  lengthCm: number;
  /** Tube: width at the base · flat: widest point · cord: thickness · disc: not used. */
  widthCm: number;
  /** Tube: width near the tip (0 = pointed). */
  tipCm?: number;
  curve?: 'none' | 'slight' | 'strong';
  outline?: ExtraOutline;
  /** Flat pieces: plain edge, or points along the last row (crown, scalloped wing). */
  edge?: 'plain' | 'points';
  /** Flat pieces, shields and patches: 2 = make each one twice and sew the two layers together. */
  layers?: 1 | 2;
  at: ExtraAt;
  /** Free body: the piece it goes on (a FreePiece id; the one with the eyes for places on the head, else the first). */
  on?: string;
  /** Free body: where on that piece (else taken from `at`). */
  spot?: FreeAt;
}

/**
 * The free body's pieces (roadmap item 5), for anything the set bodies don't cover: stuffed pieces in rounds, each
 * sewn onto another.
 * - ball, egg (narrower at the top), tube (rounded ends), cone (a point, a flat base), cushion (a flattened ball):
 *   worked from the top down;
 * - cylinder: a flat base and straight or flaring sides, worked from the bottom up (a pot, a can, a hat), open or
 *   closed at the top.
 */
export type FreeShape = 'ball' | 'egg' | 'tube' | 'cone' | 'cushion' | 'cylinder';
/** Where a piece goes on another one. */
export type FreeAt = 'top' | 'top_sides' | 'front' | 'back' | 'sides' | 'bottom_sides' | 'bottom';

export interface FreePiece {
  id: string;
  /** Her name for it (head, pot, tentacle); the shape's name otherwise. */
  name?: string;
  shape: FreeShape;
  /** Its widest point, cm (a cylinder: its base). */
  widthCm: number;
  /** Its length from top to bottom, cm (a ball: not used; a cushion: its thickness). */
  lengthCm: number;
  /** A cylinder's width at the top, when it flares or narrows. */
  topCm?: number;
  /** Colour bands from the top down (a cylinder: from the bottom up). */
  stripes: Stripe[];
  count: number;
  /** The piece it is sewn onto; none for the first piece, which the others build on. */
  on?: string;
  at?: FreeAt;
  /** Left open at the end (a cylinder: at the top) to sew on by its opening, after stuffing. */
  open?: boolean;
  /** The face's eyes go on this piece. */
  eyes?: boolean;
}

/**
 * What she is making (roadmap item 5): the body plan sets which base pieces there are and how they go together.
 * - chibi_standing: her standing doll (head, body, arms, legs);
 * - round_feet: one ball for head and body, with feet and little arms (a round king, a chick, a blob monster);
 * - four_legs: a head on a lying body with four legs (a cat, a horse, a dragon);
 * - half_horse: the doll's head, torso and arms on a horse's body with four legs (a centaur);
 * - half_fish: the doll's head, torso and arms on a fish tail with a fin (a mermaid);
 * - flat_piece: not a character: a flat round, oval or rectangular piece (a coaster, a mat, a rug);
 * - band: not a character: a band that wraps an object (a mug sleeve, a cup cozy);
 * - container: not a character: a basket or pot, a flat base turned up into sides, with handles or a lid;
 * - free: built from pieces she picks (FreePiece), for anything else (a cactus in a pot, an octopus, a snowman).
 */
export type BodyPlan = 'chibi_standing' | 'round_feet' | 'four_legs' | 'half_horse' | 'half_fish' | 'flat_piece' | 'band' | 'container' | 'free';
export const BODY_PLANS: BodyPlan[] = ['chibi_standing', 'round_feet', 'four_legs', 'half_horse', 'half_fish', 'flat_piece', 'band', 'container', 'free'];
/** The body plans that are objects, not characters: sized by their own measurements, with no face, hair or clothes. */
export const OBJECT_PLANS: BodyPlan[] = ['flat_piece', 'band', 'container'];
/** Plans sized by their own pieces' measurements, not by a height: the objects and the free body. */
export const SELF_SIZED_PLANS: BodyPlan[] = [...OBJECT_PLANS, 'free'];

/** Four legs: the lying body's length, and a neck between it and the head. */
export interface BeastSpec {
  /** As long as it is wide (round: a pig, a beetle), a little longer (long, the default) or much longer (a lizard, a dachshund). */
  body?: 'round' | 'long' | 'longer';
  /** A neck between the body and the head, in cm along the neck (none or 0: the head sits on the body). */
  neckCm?: number;
}

/** One colour band of an object, with its width relative to the others. */
export interface Stripe {
  color: string;
  share: number;
}

/** What a flat piece or a band is like. Sizes are the finished piece's, in cm. */
export interface ObjectSpec {
  /**
   * Flat piece: round (rounds from the centre), oval (rounds around a chain) or rectangle (rows) · container: its base,
   * all in rounds (a rectangle's with square corners) · band: not used.
   */
  shape: 'round' | 'oval' | 'rect';
  /**
   * Flat piece: width (a round piece's diameter; a rectangle's starting chain) · band: the object's diameter at the
   * bottom · container: the base's width (a round base's diameter).
   */
  widthCm: number;
  /** Flat piece: length (an oval's long side; a rectangle's rows) · band: its height · container: the base's length. */
  lengthCm: number;
  /** Band: the object's diameter at the top, when it widens or narrows (a paper cup) · container: the rim's width. */
  topCm?: number;
  /** Container: the height of its sides. */
  heightCm?: number;
  /** Colour bands: from the centre out (round, oval), along the rows (rectangle), from the bottom up (band, container's sides). */
  stripes: Stripe[];
  /** A last round in another colour; around a rectangle, a round all along its edges; on a band, both rims; a container's rim. */
  edge?: string;
  /** Container: two handles cut into the sides near the rim, or one handle over the top. */
  handles?: 'none' | 'sides' | 'top';
  /** Container: a lid that fits over the rim. */
  lid?: boolean;
  /** Rectangle: fringe at both ends, knotted into the stitches. */
  fringe?: { color: string; lengthCm: number };
  /** Band: a closed ring, or open where a mug's handle passes and closed with a buttoned tab. */
  opening?: 'closed' | 'handle';
}

export interface CharacterSpec {
  id: string;
  name: Localized;
  template: BodyPlan;
  /** Chibi (big head, her style; default) or classic doll proportions (fitted to free patterns). */
  proportions?: 'chibi' | 'classic';
  /** Four legs: the body's length and a neck. */
  beast?: BeastSpec;
  headShape: 'round' | 'wide_oval';
  outfit: OutfitSpec;
  face: FaceSpec;
  hair?: HairSpec;
  garments: GarmentSpec[];
  headwear: HeadwearSpec[];
  accessories: AccessorySpec[];
  details: DetailSpec[];
  /** Added later: characters saved before have none. */
  extras?: ExtraSpec[];
  /** Parts she makes another way (clay, beads, wood…): listed, never crocheted. */
  notCrochet: Localized[];
  /** Free body: its pieces, the first one at the bottom of the build. */
  pieces?: FreePiece[];
  /** Flat pieces and bands: their shape, size and colours. */
  object?: ObjectSpec;
}

export type BodyPartKind = 'head' | 'hair' | 'body' | 'arms' | 'legs';
export type ItemKind = 'garment' | 'headwear' | 'accessory' | 'detail' | 'extra';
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
