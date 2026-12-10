/**
 * Tapping a part (roadmap item 4) on the test pictures: which part she taps in each scene, what kind of extra part she
 * picks for it, and what a right reading gives (how many there are; where it goes, when the picture decides that).
 * Places are only checked on standing dolls: on other bodies the doll's head and body lines mean nothing yet.
 */
import type { ExtraAt, ExtraKind } from '@pontinho/engine';

export interface TapSpec {
  part: string;
  kind: ExtraKind;
  count?: number;
  at?: ExtraAt;
}

export const TAPS: Record<string, TapSpec[]> = {
  'cat-ears-tail': [{ part: 'ears', kind: 'ear', count: 2, at: 'head_top' }, { part: 'tail', kind: 'tail', count: 1 }],
  horns: [{ part: 'horns', kind: 'horn', count: 2, at: 'head_top' }],
  'bat-wings': [{ part: 'wings', kind: 'wing', count: 2 }],
  'fairy-wings': [{ part: 'wings', kind: 'wing', count: 2 }],
  'four-arms': [{ part: 'extra arms', kind: 'limb', count: 2 }],
  sword: [{ part: 'blade', kind: 'blade', count: 1 }, { part: 'grip', kind: 'handle', count: 1 }],
  shield: [{ part: 'shield', kind: 'shield', count: 1 }],
  staff: [{ part: 'staff', kind: 'handle', count: 1 }],
  cape: [{ part: 'cape', kind: 'cape', count: 1 }],
  crown: [{ part: 'crown', kind: 'crown', count: 1 }],
  'back-sword': [{ part: 'grip', kind: 'handle', count: 1 }],
  'disc-four-legs': [{ part: 'chin spike', kind: 'spike', count: 1 }],
  whip: [{ part: 'whip', kind: 'whip', count: 1 }, { part: 'whip handle', kind: 'handle', count: 1 }],
  'round-king': [{ part: 'mallet head', kind: 'mallet', count: 1 }, { part: 'mallet handle', kind: 'handle', count: 1 }],
  'ape-beret-ponytail': [{ part: 'ponytail', kind: 'ponytail', count: 1 }, { part: 'beret', kind: 'beret', count: 1 }],
  'nose-tube': [{ part: 'nose tube', kind: 'nose_tube', count: 1 }],
  dragon: [
    { part: 'dewlap', kind: 'dewlap', count: 1 },
    { part: 'horns', kind: 'horn', count: 2 },
    { part: 'near wing', kind: 'wing', count: 2 },
    { part: 'tail', kind: 'tail', count: 1 },
  ],
  'horned-headband': [{ part: 'tiny horns', kind: 'horn', count: 2, at: 'head_top' }],
  centaur: [{ part: 'tail', kind: 'tail', count: 1 }],
};
