/**
 * The scorecard: what each test picture should give, how close the reading came, and the totals compared with a
 * saved baseline. A change to the picture reading should raise some lines and lower none.
 */

/** What one run measured on one scene (written by run.ts). */
export interface SceneResult {
  id: string;
  group: string;
  title: string;
  cut: { method: string; iouAuto: number; iouFrame: number; used: 'auto' | 'frame' };
  extras: { label: string; described: boolean }[];
  /** Tapping each extra part (item 4): traced whole, and counted and placed right. */
  taps?: { part: string; traced: boolean; count: [number, number | null] | null; at: [string, string] | null; size?: { length: [number, number]; width: [number, number] } | null }[];
  structure: { neckErr: number; legs: 'ok' | 'missed' | 'false legs' | number; proportions: [string, string]; headShape: [string, string]; hairCm: [number | null, number] } | null;
  roles: Record<string, { got: string | null; want: string | null; ok: boolean }>;
  skirt: { got: boolean; want: boolean };
  warnings: string[];
}

/** Warnings a correct reading gives (every other warning is a false alarm). */
export const EXPECTED_WARNINGS: Record<string, string[]> = {
  'cat-side': ['not_standing_doll'],
  octopus: ['not_standing_doll'],
  'mug-sleeve': ['not_standing_doll'],
  rug: ['not_standing_doll'],
  coaster: ['not_standing_doll'],
  basket: ['not_standing_doll'],
  cactus: ['not_standing_doll'],
  beanie: ['not_standing_doll'],
  'disc-four-legs': ['not_standing_doll'],
  'round-king': ['not_standing_doll'],
  dragon: ['not_standing_doll'],
  centaur: ['not_standing_doll'],
  'cropped-feet': ['touches_edge'],
  'two-characters': ['two_characters'],
  'small-in-frame': ['small'],
};
export const isDoll = (id: string) => !EXPECTED_WARNINGS[id]?.includes('not_standing_doll');

/** Per scene: each check is true (right), false (wrong) or absent (no known answer). */
export interface SceneScore {
  id: string;
  title: string;
  cutAuto: number;
  cutUsed: number;
  neck?: boolean;
  legs?: boolean;
  proportions?: boolean;
  headShape?: boolean;
  hair?: boolean;
  colours?: [ok: number, of: number];
  skirt?: boolean;
  extras: [described: number, of: number];
  /** Parts traced whole by a tap; parts counted and placed right. */
  taps?: [ok: number, of: number];
  placed?: [ok: number, of: number];
  /** Tapped parts whose card sizes (length, width) match those measured on the answer (within 15 % and 20 %, or 0.15 cm). */
  sized?: [ok: number, of: number];
  warnedRight: [given: number, expected: number];
  falseAlarms: string[];
}

export function scoreScene(r: SceneResult): SceneScore {
  const s: SceneScore = {
    id: r.id,
    title: r.title,
    cutAuto: r.cut.method === 'none' ? 0 : r.cut.iouAuto,
    cutUsed: r.cut.used === 'frame' ? r.cut.iouFrame : r.cut.iouAuto,
    extras: [r.extras.filter((e) => e.described).length, r.extras.length],
    warnedRight: [0, 0],
    falseAlarms: [],
  };
  if (r.taps?.length) {
    s.taps = [r.taps.filter((t) => t.traced).length, r.taps.length];
    const placed = r.taps.map((t) => (t.count && t.count[1] !== null ? t.count[0] === t.count[1] : true) && (t.at ? t.at[0] === t.at[1] : true));
    s.placed = [r.taps.filter((t, i) => t.traced && placed[i]).length, r.taps.length];
    const near = ([got, want]: [number, number], share: number) => Math.abs(got - want) <= Math.max(0.15, share * want) + 1e-9;
    s.sized = [r.taps.filter((t) => t.size && near(t.size.length, 0.15) && near(t.size.width, 0.2)).length, r.taps.length];
  }
  const st = r.structure;
  if (st) {
    s.neck = st.neckErr <= 0.05;
    s.legs = st.legs === 'ok' || (typeof st.legs === 'number' && st.legs <= 0.05);
    s.proportions = st.proportions[0] === st.proportions[1];
    s.headShape = st.headShape[0] === st.headShape[1];
    s.hair = st.hairCm[0] !== null ? Math.abs(st.hairCm[0] - st.hairCm[1]) <= 1 : st.hairCm[1] === 0;
  }
  if (isDoll(r.id)) {
    const known = Object.values(r.roles).filter((x) => x.want !== null);
    if (known.length) s.colours = [known.filter((x) => x.ok).length, known.length];
    s.skirt = r.skirt.got === r.skirt.want;
  }
  const want = EXPECTED_WARNINGS[r.id] ?? [];
  s.warnedRight = [want.filter((w) => r.warnings.includes(w)).length, want.length];
  s.falseAlarms = r.warnings.filter((w) => !want.includes(w));
  return s;
}

export interface Line {
  key: string;
  label: string;
  /** Higher is better, unless `lowerIsBetter`. */
  value: number;
  of?: number;
  lowerIsBetter?: boolean;
}

/** The totals. */
export function totals(scores: SceneScore[]): Line[] {
  const count = (f: (s: SceneScore) => boolean | undefined) => {
    const known = scores.filter((s) => f(s) !== undefined);
    return { value: known.filter((s) => f(s)).length, of: known.length };
  };
  const sum = (f: (s: SceneScore) => [number, number] | undefined) =>
    scores.reduce((a, s) => {
      const v = f(s);
      return v ? { value: a.value + v[0], of: a.of + v[1] } : a;
    }, { value: 0, of: 0 });
  return [
    { key: 'cut95', label: 'Automatic cut-out overlap ≥ 0.95', ...count((s) => s.cutAuto >= 0.95) },
    { key: 'cut90', label: 'Cut-out used (automatic or frame) ≥ 0.90', ...count((s) => s.cutUsed >= 0.9) },
    { key: 'neck', label: 'Head line within 5 % of the height', ...count((s) => s.neck) },
    { key: 'legs', label: 'Legs line within 5 % (or rightly none)', ...count((s) => s.legs) },
    { key: 'proportions', label: 'Chibi or classic right', ...count((s) => s.proportions) },
    { key: 'headShape', label: 'Head shape right', ...count((s) => s.headShape) },
    { key: 'hair', label: 'Hair length within 1 cm (at 20 cm)', ...count((s) => s.hair) },
    { key: 'colours', label: 'Colours right (six parts per doll)', ...sum((s) => s.colours) },
    { key: 'allColours', label: 'Dolls with every colour right', ...count((s) => (s.colours ? s.colours[0] === s.colours[1] : undefined)) },
    { key: 'skirt', label: 'Skirt right (given only when there is one)', ...count((s) => s.skirt) },
    { key: 'extras', label: 'Extra elements described', ...sum((s) => s.extras) },
    { key: 'warned', label: 'Problems flagged (not a doll, cut off, two, small)', ...sum((s) => (s.warnedRight[1] ? s.warnedRight : undefined)) },
    { key: 'falseAlarms', label: 'False alarms', value: scores.reduce((a, s) => a + s.falseAlarms.length, 0), lowerIsBetter: true },
    { key: 'taps', label: 'Parts traced whole by a tap', ...sum((s) => s.taps) },
    { key: 'placed', label: 'Tapped parts also counted and placed right', ...sum((s) => s.placed) },
    { key: 'sized', label: 'Tapped parts measured right (length, width)', ...sum((s) => s.sized) },
  ];
}

/** Which checks changed on one scene between two runs. */
export function changes(before: SceneScore, after: SceneScore): { better: string[]; worse: string[] } {
  const better: string[] = [], worse: string[] = [];
  const flag = (name: string, a: boolean | undefined, b: boolean | undefined) => {
    if (a === false && b === true) better.push(name);
    if (a === true && b === false) worse.push(name);
  };
  for (const k of ['neck', 'legs', 'proportions', 'headShape', 'hair', 'skirt'] as const) flag(k, before[k], after[k]);
  const pair = (name: string, a: [number, number] | undefined, b: [number, number] | undefined) => {
    if (!a || !b) return;
    if (b[0] > a[0]) better.push(`${name} ${a[0]}→${b[0]}/${b[1]}`);
    if (b[0] < a[0]) worse.push(`${name} ${a[0]}→${b[0]}/${b[1]}`);
  };
  pair('colours', before.colours, after.colours);
  pair('extras', before.extras, after.extras);
  pair('taps', before.taps, after.taps);
  pair('placed', before.placed, after.placed);
  pair('sized', before.sized, after.sized);
  pair('warnings', before.warnedRight, after.warnedRight);
  const cut = after.cutUsed - before.cutUsed;
  if (cut >= 0.02) better.push(`cut-out ${before.cutUsed.toFixed(2)}→${after.cutUsed.toFixed(2)}`);
  if (cut <= -0.02) worse.push(`cut-out ${before.cutUsed.toFixed(2)}→${after.cutUsed.toFixed(2)}`);
  for (const w of after.falseAlarms) if (!before.falseAlarms.includes(w)) worse.push(`false alarm: ${w}`);
  for (const w of before.falseAlarms) if (!after.falseAlarms.includes(w)) better.push(`no more false alarm: ${w}`);
  return { better, worse };
}
