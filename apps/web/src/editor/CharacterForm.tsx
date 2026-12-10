/** The character's description, every field editable: filled from the picture, checked and changed by her. */
import { createContext, useContext, useState, type ReactNode } from 'react';
import {
  BODY_PLANS, defaultExtra, defaultFree, defaultFreePiece, defaultObject, EXTRA_KINDS, EXTRA_PLACES, EXTRA_SHAPE, extraSpot, extraTarget,
  FREE_PLACES, FREE_SHAPES, freePieces, OBJECT_PLANS, type FreePiece, type FreeShape,
  type AccessorySpec, type AccessoryType, type BodyPlan, type CharacterSpec, type DetailSpec, type ExtraKind, type ExtraOutline, type ExtraSpec,
  type FaceSpec, type GarmentSpec, type GarmentType, type HairSpec, type HeadwearSpec, type HeadwearType, type Lang, type ObjectSpec,
  type OutfitSpec, type PaletteColor, type Stripe,
} from '@pontinho/engine';
import type { UIKey } from '../i18n';
import { customColour } from '../picture/colorNames';
import { ColorMixer } from './ColorMixer';

export type T = (k: UIKey, p?: Record<string, string | number>) => string;

/** Set by the picture editor: lets a colour be picked by tapping the picture. */
export const PipetteContext = createContext<{ arm: (pick: (colorId: string) => void) => void; armed: boolean } | null>(null);
/** With a picture: measure an extra part by tapping it there (the part's id; null stops). */
export const TracerContext = createContext<{ trace: (id: string | null) => void; tracing: string | null } | null>(null);

interface ColorPickProps {
  label: string;
  value: string | undefined;
  onChange: (id: string | undefined) => void;
  palette: PaletteColor[];
  lang: Lang;
  t: T;
  allowNone?: boolean;
  /** Adds a colour she picked herself to the palette and gives its id (without it, no custom colours). */
  onAdd?: (hex: string) => string;
}

export function ColorPick({ label, value, onChange, palette, lang, t, allowNone, onAdd }: ColorPickProps) {
  const [open, setOpen] = useState(false);
  const [mixing, setMixing] = useState(false);
  const pipette = useContext(PipetteContext);
  const current = palette.find((c) => c.id === value);
  const fromPicture = palette.filter((c) => c.id.startsWith('img'));
  const mine = palette.filter((c) => c.id.startsWith('custom'));
  const others = palette.filter((c) => !c.id.startsWith('img') && !c.id.startsWith('custom'));
  const swatches = (cs: PaletteColor[]) => (
    <div className="swatches">
      {cs.map((c) => (
        <button
          key={c.id}
          type="button"
          className={`sw${c.id === value ? ' on' : ''}`}
          title={c.name[lang]}
          aria-label={c.name[lang]}
          aria-pressed={c.id === value}
          style={{ background: c.hex }}
          onClick={() => {
            onChange(c.id);
            setOpen(false);
          }}
        />
      ))}
    </div>
  );
  return (
    <div className="cpick">
      <div className="cpick-row">
        <span className="cpick-label">{label}</span>
        <button type="button" className="cpick-btn" aria-expanded={open} onClick={() => (setOpen((o) => !o), setMixing(false))}>
          <span className="swatch" style={{ background: current?.hex ?? 'transparent' }} aria-hidden="true" />
          {current ? current.name[lang] : t('none')}
        </button>
        {pipette && (
          <button type="button" className="icon" title={t('pickFromPicture')} aria-label={t('pickFromPicture')} onClick={() => pipette.arm((id) => onChange(id))}>
            ⌖
          </button>
        )}
      </div>
      {open && (
        <div className="cpick-grid">
          {fromPicture.length > 0 && (
            <>
              <small>{t('fromPicture')}</small>
              {swatches(fromPicture)}
            </>
          )}
          {mine.length > 0 && (
            <>
              <small>{t('yourColors')}</small>
              {swatches(mine)}
            </>
          )}
          {(fromPicture.length > 0 || mine.length > 0) && <small>{t('otherColors')}</small>}
          {swatches(others)}
          {onAdd && !mixing && (
            <button type="button" className="add-color" onClick={() => setMixing(true)}>
              <span className="rainbow" aria-hidden="true" /> {t('customColor')}
            </button>
          )}
          {onAdd && mixing && (
            <ColorMixer
              start={current?.hex}
              lang={lang}
              t={t}
              onCancel={() => setMixing(false)}
              onUse={(hex) => {
                onChange(onAdd(hex));
                setMixing(false);
                setOpen(false);
              }}
            />
          )}
          {allowNone && (
            <button
              type="button"
              className="link"
              onClick={() => {
                onChange(undefined);
                setOpen(false);
              }}
            >
              {t('none')}
            </button>
          )}
        </div>
      )}
    </div>
  );
}

function Seg<V extends string>({ label, value, options, onChange }: { label: string; value: V; options: [V, string][]; onChange: (v: V) => void }) {
  return (
    <div className="frow">
      <span className="cpick-label">{label}</span>
      <div className="seg small" role="group" aria-label={label}>
        {options.map(([v, l]) => (
          <button key={v} type="button" className={v === value ? 'on' : ''} aria-pressed={v === value} onClick={() => onChange(v)}>
            {l}
          </button>
        ))}
      </div>
    </div>
  );
}

function Toggle({ label, checked, onChange }: { label: string; checked: boolean; onChange: (v: boolean) => void }) {
  return (
    <label className="toggle">
      <input type="checkbox" checked={checked} onChange={(e) => onChange(e.target.checked)} />
      {label}
    </label>
  );
}

function Num({ label, value, min, max, step, unit, onChange }: { label: string; value: number; min: number; max: number; step: number; unit?: string; onChange: (v: number) => void }) {
  return (
    <label className="frow num">
      <span className="cpick-label">
        {label}: <output>{value}{unit ? ` ${unit}` : ''}</output>
      </span>
      <input type="range" min={min} max={max} step={step} value={value} onChange={(e) => onChange(Number(e.target.value))} />
    </label>
  );
}

function Pick<V extends string>({ label, value, options, onChange }: { label: string; value: V; options: [V, string][]; onChange: (v: V) => void }) {
  return (
    <label className="frow">
      <span className="cpick-label">{label}</span>
      <select value={value} onChange={(e) => onChange(e.target.value as V)}>
        {options.map(([v, l]) => (
          <option key={v} value={v}>{l}</option>
        ))}
      </select>
    </label>
  );
}

function Section({ title, children, open = false }: { title: string; children: ReactNode; open?: boolean }) {
  return (
    <details className="fsec" open={open}>
      <summary>{title}</summary>
      <div className="fsec-body">{children}</div>
    </details>
  );
}

const GARMENTS: GarmentType[] = ['skirt', 'sleeve_caps', 'neck_roll', 'fur_cape'];
const HEADWEAR: HeadwearType[] = ['headband', 'beanie', 'brim_hat', 'helmet'];
const ACCESSORIES: AccessoryType[] = ['football', 'ring_earrings', 'fang_necklace', 'mask', 'hair_tie'];
/** Tubes that can bend (a handle, a blade or a mallet head stays straight). */
const CURVES: ExtraKind[] = ['horn', 'spike', 'tail', 'ear', 'limb', 'ponytail'];
const OUTLINES: ExtraOutline[] = ['leaf', 'triangle', 'oval', 'fan', 'strip'];
const OUTLINE_LABEL = { leaf: 'outlineLeaf', triangle: 'outlineTriangle', oval: 'outlineOval', fan: 'outlineFan', strip: 'outlineStrip' } as const;

interface FormProps {
  character: CharacterSpec;
  palette: PaletteColor[];
  onChange: (c: CharacterSpec) => void;
  /** Her own colours go into the palette through this (without it, the pickers offer none). */
  onPalette?: (p: PaletteColor[]) => void;
  lang: Lang;
  t: T;
  /** Name of an item type, in her language (from the engine's recipe titles). */
  itemLabel: (type: string) => string;
  /** The doll's height: extra parts start at sizes that suit it. */
  heightCm?: number;
  /** "What is it?" (an on-device helper): its likeliest body plan, or 'busy' while it looks. */
  planHint?: { plan: BodyPlan; p: number } | 'busy' | null;
}

type OutfitRow = 'skin' | 'hands' | 'topColor' | 'sleeves' | 'bottomColor' | 'legsColor' | 'socks' | 'shoes' | 'shoeStripe' | 'boot' | 'collar' | 'wristband';
/** Per body plan: rows renamed (a key) or left out (null); rows not listed keep the standing doll's name. */
const OUTFIT_ROWS: Partial<Record<BodyPlan, Partial<Record<OutfitRow, UIKey | null>>>> = {
  round_feet: { topColor: 'lbl_round_top', bottomColor: null, legsColor: null, socks: null, shoes: 'feet', shoeStripe: null, boot: null, collar: 'lbl_round_trim' },
  four_legs: { skin: 'lbl_four_skin', hands: null, topColor: 'lbl_four_top', sleeves: null, bottomColor: null, legsColor: 'lbl_four_legs', socks: null, shoes: 'lbl_four_shoes', shoeStripe: null, boot: null, collar: null, wristband: null },
  half_horse: { topColor: 'lbl_half_top', bottomColor: 'lbl_horse_bottom', legsColor: 'lbl_horse_legs', socks: null, shoes: 'lbl_horse_shoes', shoeStripe: null, boot: null },
  half_fish: { topColor: 'lbl_half_top', bottomColor: 'lbl_fish_bottom', legsColor: null, socks: null, shoes: 'lbl_fish_shoes', shoeStripe: null, boot: null },
};

export function CharacterForm({ character: ch, palette, onChange, onPalette, lang, t, itemLabel, heightCm = 25, planHint }: FormProps) {
  /** A colour she picked herself: added to the palette (unless she has it already), and its id. */
  const addColor = onPalette
    ? (hex: string) => {
        const r = customColour(hex, palette);
        if (r.palette !== palette) onPalette(r.palette);
        return r.id;
      }
    : undefined;
  const tracer = useContext(TracerContext);
  const up = (p: Partial<CharacterSpec>) => onChange({ ...ch, ...p });
  const outfit = (p: Partial<OutfitSpec>) => up({ outfit: { ...ch.outfit, ...p } });
  const face = (p: Partial<FaceSpec>) => up({ face: { ...ch.face, ...p } });
  const hair = (p: Partial<HairSpec>) => ch.hair && up({ hair: { ...ch.hair, ...p } });
  const C = (label: UIKey, value: string | undefined, set: (v: string | undefined) => void, allowNone = false) => (
    <ColorPick label={t(label)} value={value} onChange={set} palette={palette} onAdd={addColor} lang={lang} t={t} allowNone={allowNone} />
  );
  const req = (set: (v: string) => void) => (v: string | undefined) => v && set(v);
  /** The body rows this body plan uses, under its own names (null: the row does nothing for this body). */
  const row = (key: OutfitRow): UIKey | null => {
    const r = OUTFIT_ROWS[ch.template]?.[key];
    return r === undefined ? key : r;
  };
  const firstColor = ch.outfit.top;
  const uid = (prefix: string, xs: { id: string }[]) => {
    let i = xs.length + 1;
    while (xs.some((x) => x.id === `${prefix}${i}`)) i++;
    return `${prefix}${i}`;
  };

  const replace = <X extends { id: string }>(xs: X[], x: X) => xs.map((y) => (y.id === x.id ? x : y));
  const garment = (g: GarmentSpec) => up({ garments: replace(ch.garments, g) });
  const headwear = (h: HeadwearSpec) => up({ headwear: replace(ch.headwear, h) });
  const accessory = (a: AccessorySpec) => up({ accessories: replace(ch.accessories, a) });
  const detail = (d: DetailSpec) => up({ details: replace(ch.details, d) });
  const extras = ch.extras ?? [];
  const extra = (x: ExtraSpec) => up({ extras: replace(extras, x) });
  /** Starting colour: skin for body parts, the hair colour for a ponytail, the top's colour for the rest. */
  const extraColor = (k: ExtraKind) =>
    k === 'ponytail' ? (ch.hair?.color ?? firstColor) : ['horn', 'spike', 'tail', 'ear', 'limb', 'dewlap'].includes(k) ? ch.outfit.skin : firstColor;
  const H = heightCm;
  const cm = (label: UIKey, value: number, min: number, max: number, set: (v: number) => void) => (
    <Num label={t(label)} value={value} min={min} max={Math.max(max, value)} step={max > 10 ? 0.5 : 0.1} unit="cm" onChange={set} />
  );

  const hairTech: 'none' | 'cap' | 'cap_ridged' | 'locs' | 'loop_fur' = !ch.hair
    ? 'none'
    : ch.hair.technique === 'cap'
      ? ch.hair.texture === 'ridged' ? 'cap_ridged' : 'cap'
      : ch.hair.technique;
  const setHairTech = (v: typeof hairTech) => {
    if (v === 'none') return up({ hair: undefined });
    const base: HairSpec = ch.hair ?? { color: 'dark_brown', technique: 'cap', lengthCm: 0 };
    up({ hair: { ...base, technique: v === 'cap_ridged' ? 'cap' : v, texture: v === 'cap_ridged' ? 'ridged' : v === 'cap' ? 'smooth' : base.texture } });
  };

  const isObject = OBJECT_PLANS.includes(ch.template);
  const isBand = ch.template === 'band';
  const isBox = ch.template === 'container';
  const obj: ObjectSpec = ch.object ?? defaultObject(ch.template, firstColor);
  const object = (p: Partial<ObjectSpec>) => up({ object: { ...obj, ...p } });
  const isFree = ch.template === 'free';
  /** Objects and the free body: no clothes, headwear, accessories or numbers. */
  const bare = isObject || isFree;
  const pieces = isFree ? freePieces(ch.pieces, firstColor) : [];
  const setPieces = (ps: FreePiece[]) => up({ pieces: ps });
  const piece = (p: FreePiece) => setPieces(pieces.map((q) => (q.id === p.id ? p : q)));
  // As the recipe calls it: her name, or the shape's, numbered when two unnamed pieces share a shape.
  const pieceName = (p: FreePiece) => {
    if (p.name?.trim()) return p.name.trim();
    const same = pieces.filter((q) => q.shape === p.shape && !q.name?.trim());
    return same.length > 1 ? `${t(`short_${p.shape}`)} ${same.indexOf(p) + 1}` : t(`short_${p.shape}`);
  };
  const newPieceId = () => {
    let i = pieces.length + 1;
    while (pieces.some((p) => p.id === `p${i}`)) i++;
    return `p${i}`;
  };
  const setShape = (p: FreePiece, shape: FreeShape) => {
    const d = defaultFreePiece(shape, p.id, firstColor);
    piece({ ...p, shape, widthCm: d.widthCm, lengthCm: d.lengthCm, topCm: undefined });
  };
  const setPlan = (v: BodyPlan) => {
    if (v === 'free') return up({ template: v, pieces: ch.pieces?.length ? ch.pieces : defaultFree(firstColor) });
    if (!OBJECT_PLANS.includes(v)) return up({ template: v });
    // A new object keeps the colours she already chose; its sizes start at the plan's own.
    const keep = ch.object && OBJECT_PLANS.includes(ch.template) ? { stripes: ch.object.stripes, ...(ch.object.edge ? { edge: ch.object.edge } : {}) } : {};
    up({ template: v, object: ch.object && ch.template === v ? ch.object : { ...defaultObject(v, firstColor), ...keep } });
  };
  const hintKey: UIKey = isBox ? 'objStripesHint_container' : isBand ? 'objStripesHint_band' : obj.shape === 'rect' ? 'objStripesHint_rect' : 'objStripesHint_round';

  const card = (key: string, title: string, onRemove: (() => void) | null, body: ReactNode) => (
    <div className="icard" key={key}>
      <div className="icard-head">
        <strong>{title}</strong>
        {onRemove && <button type="button" className="link" onClick={onRemove}>{t('remove')}</button>}
      </div>
      {body}
    </div>
  );
  /** Colour bands: a colour and its share of the rows each, and a button to add one. */
  const stripesUI = (list: Stripe[], set: (l: Stripe[]) => void) => {
    const total = list.reduce((a, s) => a + s.share, 0) || 1;
    const one = (i: number, s: Stripe | null) => set(s ? list.map((x, j) => (j === i ? s : x)) : list.filter((_, j) => j !== i));
    return (
      <>
        {list.map((s, i) => (
          <div className="icard" key={i}>
            <div className="icard-head">
              <strong>{t('stripeN', { n: i + 1 })}</strong>
              {list.length > 1 && <button type="button" className="link" onClick={() => one(i, null)}>{t('remove')}</button>}
            </div>
            <ColorPick label={t('color')} value={s.color} onChange={(v) => v && one(i, { ...s, color: v })} palette={palette} onAdd={addColor} lang={lang} t={t} />
            {list.length > 1 && (
              <label className="frow num">
                <span className="cpick-label">
                  {t('stripeShare')}: <output>{Math.round((s.share / total) * 100)}%</output>
                </span>
                <input type="range" min={1} max={100} step={1} value={Math.min(100, Math.max(1, Math.round(s.share)))} onChange={(e) => one(i, { ...s, share: Number(e.target.value) })} />
              </label>
            )}
          </div>
        ))}
        {list.length < 8 && (
          <button
            type="button"
            className="link"
            onClick={() => set([...list.map((s) => ({ ...s, share: Math.max(1, Math.round((s.share / total) * 100)) })), { color: list.at(-1)?.color ?? firstColor, share: Math.max(1, Math.round(100 / Math.max(1, list.length))) }])}
          >
            + {t('addStripe')}
          </button>
        )}
      </>
    );
  };

  return (
    <div className="cform">
      <label className="frow name">
        <span className="cpick-label">{t('name')}</span>
        <input type="text" value={ch.name[lang]} onChange={(e) => up({ name: { pt: e.target.value, en: e.target.value } })} />
      </label>
      <Pick label={t('plan')} value={ch.template} onChange={setPlan} options={BODY_PLANS.map((p) => [p, t(`plan_${p}`)])} />
      <p className="hint">{t(`planHint_${ch.template}`)}</p>
      {planHint === 'busy' && <p className="hint">{t('kindBusy')}</p>}
      {planHint && planHint !== 'busy' && planHint.plan === ch.template && <p className="hint">{t('kindAgrees', { plan: t(`plan_${planHint.plan}`) })}</p>}
      {planHint && planHint !== 'busy' && planHint.plan !== ch.template && (
        <p className="callout note">
          {t('kindSuggest', { plan: t(`plan_${planHint.plan}`), pct: Math.round(planHint.p * 100) })}{' '}
          <button type="button" className="link" onClick={() => setPlan(planHint.plan)}>{t('kindUse')}</button>
        </p>
      )}

      {isObject && (
        <Section title={t('secObject')} open>
          {!isBand && (
            <Seg
              label={t('objShape')}
              value={obj.shape}
              onChange={(v) => object({ shape: v, ...(v === 'round' ? { lengthCm: obj.widthCm } : obj.shape === 'round' ? { lengthCm: Math.round(obj.widthCm * 1.6) } : {}) })}
              options={[['round', t('shapeRound')], ['oval', t('shapeOval')], ['rect', t('shapeRect')]]}
            />
          )}
          {isBox && (
            <>
              {obj.shape === 'round'
                ? cm('objBaseDiameter', obj.widthCm, 3, 40, (v) => object({ widthCm: v, lengthCm: v }))
                : (
                  <>
                    {cm('objBaseWidth', obj.widthCm, 3, 40, (v) => object({ widthCm: v }))}
                    {cm('objBaseLength', obj.lengthCm, 3, 60, (v) => object({ lengthCm: v }))}
                  </>
                )}
              {cm('objHeight', obj.heightCm ?? 10, 1, 40, (v) => object({ heightCm: v }))}
              {cm(obj.shape === 'round' ? 'objTopDiameter' : 'objTopWidth', obj.topCm ?? obj.widthCm, 3, 60, (v) => object({ topCm: v === obj.widthCm ? undefined : v }))}
              <Seg label={t('objHandles')} value={obj.handles ?? 'none'} onChange={(v) => object({ handles: v })} options={[['none', t('handlesNone')], ['sides', t('handlesSides')], ['top', t('handlesTop')]]} />
              <Toggle label={t('objLid')} checked={!!obj.lid} onChange={(v) => object({ lid: v || undefined })} />
            </>
          )}
          {!isBand && !isBox && obj.shape === 'round' && cm('objDiameter', obj.widthCm, 3, 60, (v) => object({ widthCm: v, lengthCm: v }))}
          {!isBand && !isBox && obj.shape !== 'round' && (
            <>
              {cm(obj.shape === 'rect' ? 'objWidthRect' : 'objWidth', obj.widthCm, 3, 100, (v) => object({ widthCm: v }))}
              {cm(obj.shape === 'rect' ? 'objLengthRect' : 'objLength', obj.lengthCm, 3, 150, (v) => object({ lengthCm: v }))}
            </>
          )}
          {isBand && (
            <>
              {cm('bandDiameter', obj.widthCm, 3, 20, (v) => object({ widthCm: v }))}
              {cm('bandTop', obj.topCm ?? obj.widthCm, 3, 20, (v) => object({ topCm: v === obj.widthCm ? undefined : v }))}
              {cm('bandHeight', obj.lengthCm, 2, 25, (v) => object({ lengthCm: v }))}
              <Seg label={t('objOpening')} value={obj.opening ?? 'closed'} onChange={(v) => object({ opening: v })} options={[['closed', t('openClosed')], ['handle', t('openHandle')]]} />
            </>
          )}
          <p className="hint"><b>{t('objStripes')}:</b> {t(hintKey)}</p>
          {stripesUI(obj.stripes, (stripes) => object({ stripes }))}
          <ColorPick label={t('objEdge')} value={obj.edge} onChange={(v) => object({ edge: v })} palette={palette} onAdd={addColor} lang={lang} t={t} allowNone />
          {!isBand && !isBox && obj.shape === 'rect' && (
            <>
              <Toggle label={t('objFringe')} checked={!!obj.fringe} onChange={(v) => object({ fringe: v ? { color: obj.stripes[0]?.color ?? firstColor, lengthCm: 4 } : undefined })} />
              {obj.fringe && (
                <>
                  <ColorPick label={t('fringeColor')} value={obj.fringe.color} onChange={(v) => v && object({ fringe: { ...obj.fringe!, color: v } })} palette={palette} onAdd={addColor} lang={lang} t={t} />
                  {cm('fringeLength', obj.fringe.lengthCm, 1, 15, (v) => object({ fringe: { ...obj.fringe!, lengthCm: v } }))}
                </>
              )}
            </>
          )}
        </Section>
      )}

      {isFree && (
        <Section title={t('secFree')} open>
          <p className="hint">{t('freeHint')}</p>
          {pieces.map((p, i) => card(p.id, pieceName(p), pieces.length > 1 ? () => setPieces(pieces.filter((q) => q.id !== p.id)) : null, (
            <>
              <label className="frow">
                <span className="cpick-label">{t('extraName')}</span>
                <input type="text" value={p.name ?? ''} placeholder={t(`short_${p.shape}`)} onChange={(e) => piece({ ...p, name: e.target.value || undefined })} />
              </label>
              <Pick label={t('freeShape')} value={p.shape} onChange={(v) => setShape(p, v)} options={FREE_SHAPES.map((s) => [s, t(`shape_${s}`)])} />
              {p.shape === 'ball' && cm('freeDiameter', p.widthCm, 1, 40, (v) => piece({ ...p, widthCm: v, lengthCm: v }))}
              {p.shape === 'cushion' && (
                <>
                  {cm('freeDiameter', p.widthCm, 1, 40, (v) => piece({ ...p, widthCm: v }))}
                  {cm('freeThickness', p.lengthCm, 0.5, 20, (v) => piece({ ...p, lengthCm: v }))}
                </>
              )}
              {(p.shape === 'egg' || p.shape === 'tube' || p.shape === 'cone') && (
                <>
                  {cm('freeWidth', p.widthCm, 0.5, 40, (v) => piece({ ...p, widthCm: v }))}
                  {cm('freeLength', p.lengthCm, 0.5, 60, (v) => piece({ ...p, lengthCm: v }))}
                </>
              )}
              {p.shape === 'cylinder' && (
                <>
                  {cm('objBaseDiameter', p.widthCm, 1, 40, (v) => piece({ ...p, widthCm: v }))}
                  {cm('objHeight', p.lengthCm, 0.5, 40, (v) => piece({ ...p, lengthCm: v }))}
                  {cm('objTopDiameter', p.topCm ?? p.widthCm, 1, 60, (v) => piece({ ...p, topCm: v === p.widthCm ? undefined : v }))}
                </>
              )}
              <Num label={t('count')} value={p.count} min={1} max={12} step={1} onChange={(v) => piece({ ...p, count: v })} />
              {i > 0 && (
                <>
                  <Pick label={t('freeOn')} value={p.on ?? pieces[0].id} onChange={(v) => piece({ ...p, on: v })} options={pieces.filter((q) => q.id !== p.id).map((q) => [q.id, pieceName(q)])} />
                  <Pick label={t('where')} value={p.at ?? 'top'} onChange={(v) => piece({ ...p, at: v })} options={FREE_PLACES.map((a) => [a, t(`spot_${a}`)])} />
                </>
              )}
              <Toggle label={t(p.shape === 'cylinder' ? 'freeOpenTop' : 'freeOpen')} checked={!!p.open} onChange={(v) => piece({ ...p, open: v || undefined })} />
              <Toggle label={t('freeEyes')} checked={!!p.eyes} onChange={(v) => setPieces(pieces.map((q) => ({ ...q, eyes: q.id === p.id ? v || undefined : v ? undefined : q.eyes })))} />
              <p className="hint"><b>{t('objStripes')}:</b> {t(p.shape === 'cylinder' ? 'freeStripesHintUp' : 'freeStripesHint')}</p>
              {stripesUI(p.stripes, (stripes) => piece({ ...p, stripes }))}
            </>
          )))}
          <button type="button" className="link" onClick={() => setPieces([...pieces, { ...defaultFreePiece('ball', newPieceId(), firstColor, pieces[0].id), widthCm: 4, lengthCm: 4 }])}>
            + {t('addPiece')}
          </button>
          {pieces.some((p) => p.eyes) && (
            <>
              <Seg label={t('eyes')} value={ch.face.eyes} onChange={(v) => face({ eyes: v })} options={[['safety', t('eyesSafety')], ['embroidered', t('eyesEmbroidered')]]} />
              {C('eyeColor', ch.face.eyeColor, req((v) => face({ eyeColor: v })))}
            </>
          )}
        </Section>
      )}

      {!isObject && !isFree && (<>
      <Section title={t('secBody')} open>
        {row('skin') && C(row('skin')!, ch.outfit.skin, req((v) => outfit({ skin: v, hands: ch.outfit.hands === ch.outfit.skin ? v : ch.outfit.hands })))}
        {row('hands') && C(row('hands')!, ch.outfit.hands, req((v) => outfit({ hands: v })))}
        {row('topColor') && C(row('topColor')!, ch.outfit.top, req((v) => outfit({ top: v })))}
        {row('sleeves') && <Seg label={t('sleeves')} value={ch.outfit.sleeves} onChange={(v) => outfit({ sleeves: v })} options={[['none', t('sleevesNone')], ['short', t('sleevesShort')], ['long', t('sleevesLong')]]} />}
        {row('bottomColor') && C(row('bottomColor')!, ch.outfit.bottom, req((v) => outfit({ bottom: v })))}
        {row('legsColor') && C(row('legsColor')!, ch.outfit.legs, req((v) => outfit({ legs: v })))}
        {row('socks') && C(row('socks')!, ch.outfit.socks, (v) => outfit({ socks: v }), true)}
        {row('shoes') && C(row('shoes')!, ch.outfit.shoes, req((v) => outfit({ shoes: v })))}
        {row('shoeStripe') && C(row('shoeStripe')!, ch.outfit.shoeStripe, (v) => outfit({ shoeStripe: v }), true)}
        {row('boot') && <Toggle label={t('boot')} checked={!!ch.outfit.boot} onChange={(v) => outfit({ boot: v ? { rows: 4, cuff: true } : undefined })} />}
        {row('collar') && C(row('collar')!, ch.outfit.neck, (v) => outfit({ neck: v }), true)}
        {row('wristband') && C(row('wristband')!, ch.outfit.wristband, (v) => outfit({ wristband: v }), true)}
        {ch.template === 'round_feet' && <p className="hint">{t('roundTrimHint')}</p>}
        {ch.template === 'four_legs' && (
          <>
            <Seg label={t('beastBody')} value={ch.beast?.body ?? 'long'} onChange={(v) => up({ beast: { ...ch.beast, body: v === 'long' ? undefined : v } })}
              options={[['round', t('beastBody_round')], ['long', t('beastBody_long')], ['longer', t('beastBody_longer')]]} />
            {cm('beastNeck', ch.beast?.neckCm ?? 0, 0, 30, (v) => up({ beast: { ...ch.beast, neckCm: v || undefined } }))}
            <p className="hint">{t('beastNeckHint')}</p>
          </>
        )}
      </Section>

      <Section title={t('secFace')}>
        <Seg label={t('eyes')} value={ch.face.eyes} onChange={(v) => face({ eyes: v })} options={[['safety', t('eyesSafety')], ['embroidered', t('eyesEmbroidered')]]} />
        {C('eyeColor', ch.face.eyeColor, req((v) => face({ eyeColor: v })))}
        {C('brows', ch.face.brows, (v) => face({ brows: v }), true)}
        {C('lashes', ch.face.lashes, (v) => face({ lashes: v }), true)}
        {C('nose', ch.face.nose, (v) => face({ nose: v }), true)}
        {C('mouth', ch.face.mouth, (v) => face({ mouth: v }), true)}
        {C('blush', ch.face.blush, (v) => face({ blush: v }), true)}
        <Toggle label={t('ears')} checked={!!ch.face.ears} onChange={(v) => face({ ears: v || undefined })} />
      </Section>

      <Section title={t('secHair')}>
        <Seg
          label={t('hairTechnique')}
          value={hairTech}
          onChange={setHairTech}
          options={[['none', t('none')], ['cap', t('hairCap')], ['cap_ridged', t('hairCapRidged')], ['locs', t('hairLocs')], ['loop_fur', t('hairFur')]]}
        />
        {ch.hair && (
          <>
            {C('hairColor', ch.hair.color, req((v) => hair({ color: v, facial: ch.hair?.facial && { ...ch.hair.facial, color: v } })))}
            <Num label={t('hairLength')} value={ch.hair.lengthCm} min={0} max={20} step={0.5} unit="cm" onChange={(v) => hair({ lengthCm: v })} />
            <Toggle label={t('fringe')} checked={!!ch.hair.fringe?.strands} onChange={(v) => hair({ fringe: v ? { strands: 5, lengthCm: 3 } : undefined })} />
            {!!ch.hair.fringe?.strands && (
              <>
                <Num label={t('fringeStrands')} value={ch.hair.fringe.strands} min={1} max={12} step={1} onChange={(v) => hair({ fringe: { ...ch.hair!.fringe!, strands: v } })} />
                <Num label={t('lengthCm')} value={ch.hair.fringe.lengthCm} min={1} max={8} step={0.5} unit="cm" onChange={(v) => hair({ fringe: { ...ch.hair!.fringe!, lengthCm: v } })} />
              </>
            )}
            <Toggle label={t('beard')} checked={!!ch.hair.facial?.beard} onChange={(v) => hair({ facial: { color: ch.hair!.color, moustache: !!ch.hair!.facial?.moustache, beard: v } })} />
            <Toggle label={t('moustache')} checked={!!ch.hair.facial?.moustache} onChange={(v) => hair({ facial: { color: ch.hair!.color, beard: !!ch.hair!.facial?.beard, moustache: v } })} />
          </>
        )}
      </Section>
      </>)}

      <Section title={t('secItems')} open={(bare ? 0 : ch.garments.length + ch.headwear.length + ch.accessories.length + ch.details.length) + extras.length > 0}>
        {/* An object takes only extra parts: its earlier clothes and accessories are kept but not shown or made. */}
        {!bare && ch.garments.map((g) =>
          card(g.id, g.type === 'top' ? t('top') : itemLabel(g.type), () => up({ garments: ch.garments.filter((x) => x.id !== g.id) }), (
            <>
              {C('color', g.color, req((v) => garment({ ...g, color: v })))}
              {(g.type === 'skirt' || g.type === 'sleeve_caps') && C('trim', g.trim, (v) => garment({ ...g, trim: v }), true)}
              {g.type === 'skirt' && (
                <>
                  <Seg label={t('flare')} value={g.flare ?? 'a_line'} onChange={(v) => garment({ ...g, flare: v })} options={[['a_line', t('flareALine')], ['full', t('flareFull')]]} />
                  <Num label={t('lengthCm')} value={g.lengthCm ?? 5} min={2} max={15} step={0.5} unit="cm" onChange={(v) => garment({ ...g, lengthCm: v })} />
                </>
              )}
              {g.type === 'fur_cape' && <Num label={t('lengthCm')} value={g.lengthCm ?? 1.8} min={1} max={5} step={0.1} unit="cm" onChange={(v) => garment({ ...g, lengthCm: v })} />}
            </>
          )),
        )}
        {!bare && ch.headwear.map((h) =>
          card(h.id, itemLabel(h.type), () => up({ headwear: ch.headwear.filter((x) => x.id !== h.id) }), (
            <>
              {C('color', h.color, req((v) => headwear({ ...h, color: v })))}
              {h.type !== 'headband' && C('accent', h.accent, (v) => headwear({ ...h, accent: v }), true)}
              {h.type === 'headband' && <Toggle label={t('bead')} checked={!!h.bead} onChange={(v) => headwear({ ...h, bead: v })} />}
              {h.type === 'beanie' && <Seg label={t('brim')} value={h.brim === 'upturned' ? 'upturned' : 'none'} onChange={(v) => headwear({ ...h, brim: v === 'none' ? undefined : v })} options={[['none', t('brimNone')], ['upturned', t('brimUpturned')]]} />}
              {h.type === 'brim_hat' && <Seg label={t('brim')} value={h.brim ?? 'wide'} onChange={(v) => headwear({ ...h, brim: v })} options={[['wide', t('brimWide')], ['upturned', t('brimUpturned')], ['ruffled', t('brimRuffled')]]} />}
            </>
          )),
        )}
        {!bare && ch.accessories.map((a) =>
          card(a.id, itemLabel(a.type), () => up({ accessories: ch.accessories.filter((x) => x.id !== a.id) }), (
            <>
              {C('color', a.color, req((v) => accessory({ ...a, color: v })))}
              {(a.type === 'football' || a.type === 'fang_necklace' || a.type === 'mask') && C('accent', a.accent, (v) => accessory({ ...a, accent: v }), true)}
              {a.type === 'mask' && C('accent2', a.accent2, (v) => accessory({ ...a, accent2: v }), true)}
              {a.type === 'mask' && <Num label={t('sizeCm')} value={a.sizeCm ?? 12} min={4} max={20} step={1} unit="cm" onChange={(v) => accessory({ ...a, sizeCm: v })} />}
              {a.type === 'fang_necklace' && <Num label={t('count')} value={a.count ?? 5} min={1} max={9} step={1} onChange={(v) => accessory({ ...a, count: v })} />}
              {a.type === 'football' && <Seg label={t('heldIn')} value={a.heldIn ?? 'right_hand'} onChange={(v) => accessory({ ...a, heldIn: v })} options={[['right_hand', t('rightHand')], ['left_hand', t('leftHand')]]} />}
            </>
          )),
        )}
        {!bare && ch.details.map((d) =>
          card(d.id, t('numberDetail'), () => up({ details: ch.details.filter((x) => x.id !== d.id) }), (
            <>
              <label className="frow">
                <span className="cpick-label">{t('numberValue')}</span>
                <input type="text" inputMode="numeric" maxLength={2} value={d.value} onChange={(e) => detail({ ...d, value: e.target.value.replace(/\D/g, '').slice(0, 2) || '0' })} />
              </label>
              {C('color', d.color, req((v) => detail({ ...d, color: v })))}
              <Seg label={t('where')} value={d.on} onChange={(v) => detail({ ...d, on: v })} options={[['front', t('front')], ['back', t('backSide')], ['front_and_back', t('frontBack')]]} />
            </>
          )),
        )}
        {extras.map((x) => {
          const shape = EXTRA_SHAPE[x.kind];
          const kindName = itemLabel(`x_${x.kind}`);
          return card(x.id, x.name?.trim() || kindName, () => up({ extras: extras.filter((y) => y.id !== x.id) }), (
            <>
              {tracer && (
                <button type="button" className={`trace${tracer.tracing === x.id ? ' on' : ''}`} aria-pressed={tracer.tracing === x.id} onClick={() => tracer.trace(tracer.tracing === x.id ? null : x.id)}>
                  {t(tracer.tracing === x.id ? 'traceCancel' : 'traceOnPicture')}
                </button>
              )}
              <label className="frow">
                <span className="cpick-label">{t('extraName')}</span>
                <input type="text" value={x.name ?? ''} placeholder={kindName} onChange={(e) => extra({ ...x, name: e.target.value || undefined })} />
              </label>
              {C('color', x.color, req((v) => extra({ ...x, color: v })))}
              {C('accent', x.accent, (v) => extra({ ...x, accent: v }), true)}
              <Num label={t('count')} value={x.count} min={1} max={8} step={1} onChange={(v) => extra({ ...x, count: v })} />
              {x.kind !== 'beret' && !isFree && <Pick label={t('where')} value={x.at} onChange={(v) => extra({ ...x, at: v })} options={EXTRA_PLACES.map((p) => [p, t(`at_${p}`)])} />}
              {isFree && (() => {
                const spot = extraSpot(x);
                return (
                  <>
                    <Pick
                      label={t('freeOn')}
                      value={spot ? extraTarget(pieces, x).id : 'loose'}
                      onChange={(v) => extra(v === 'loose' ? { ...x, at: 'loose', on: undefined, spot: undefined } : { ...x, on: v, spot: spot ?? 'sides', at: x.at === 'loose' ? 'sides' : x.at })}
                      options={[...pieces.map((q): [string, string] => [q.id, pieceName(q)]), ['loose', t('freeLoose')]]}
                    />
                    {spot && <Pick label={t('where')} value={spot} onChange={(v) => extra({ ...x, spot: v })} options={FREE_PLACES.map((a) => [a, t(`spot_${a}`)])} />}
                  </>
                );
              })()}
              {shape === 'tube' && (
                <>
                  {cm('lengthCm', x.lengthCm, 0.5, H, (v) => extra({ ...x, lengthCm: v }))}
                  {cm('widthCm', x.widthCm, 0.3, 0.4 * H, (v) => extra({ ...x, widthCm: v }))}
                  {x.kind !== 'handle' && x.kind !== 'mallet' && cm('tipCm', x.tipCm ?? 0, 0, 0.4 * H, (v) => extra({ ...x, tipCm: v }))}
                  {CURVES.includes(x.kind) && <Seg label={t('curve')} value={x.curve ?? 'none'} onChange={(v) => extra({ ...x, curve: v })} options={[['none', t('curveNone')], ['slight', t('curveSlight')], ['strong', t('curveStrong')]]} />}
                </>
              )}
              {shape === 'flat' && (
                <>
                  {cm('lengthCm', x.lengthCm, 0.5, H, (v) => extra({ ...x, lengthCm: v }))}
                  {cm('widthCm', x.widthCm, 0.5, H, (v) => extra({ ...x, widthCm: v }))}
                  <Pick label={t('outline')} value={x.outline ?? 'leaf'} onChange={(v) => extra({ ...x, outline: v })} options={OUTLINES.map((o) => [o, t(OUTLINE_LABEL[o])])} />
                  <Seg label={t('edge')} value={x.edge ?? 'plain'} onChange={(v) => extra({ ...x, edge: v })} options={[['plain', t('edgePlain')], ['points', t('edgePoints')]]} />
                </>
              )}
              {shape === 'cord' && (
                <>
                  {cm('lengthCm', x.lengthCm, 1, 2 * H, (v) => extra({ ...x, lengthCm: v }))}
                  {x.kind !== 'nose_tube' && cm('thicknessCm', x.widthCm, 0.2, 3, (v) => extra({ ...x, widthCm: v }))}
                </>
              )}
              {shape === 'disc' && cm('diameterCm', x.lengthCm, 1, x.kind === 'beret' ? 1.2 * H : H, (v) => extra({ ...x, lengthCm: v }))}
              {(shape === 'flat' || x.kind === 'shield' || x.kind === 'patch') && (
                <Seg label={t('layers')} value={String(x.layers ?? 1) as '1' | '2'} onChange={(v) => extra({ ...x, layers: v === '2' ? 2 : 1 })} options={[['1', t('layersOne')], ['2', t('layersTwo')]]} />
              )}
            </>
          ));
        })}
        <p className="hint">{t('extrasHint')}</p>
        <select
          className="add"
          value=""
          aria-label={t('add')}
          onChange={(e) => {
            const [kind, type] = e.target.value.split(':');
            if (kind === 'g') up({ garments: [...ch.garments, { id: uid(type, ch.garments), type: type as GarmentType, color: firstColor, ...(type === 'skirt' ? { flare: 'a_line' as const, lengthCm: 5 } : {}) }] });
            if (kind === 'h') up({ headwear: [...ch.headwear, { id: uid(type, ch.headwear), type: type as HeadwearType, color: firstColor, ...(type === 'brim_hat' ? { brim: 'wide' as const } : {}) }] });
            if (kind === 'a') up({ accessories: [...ch.accessories, { id: uid(type, ch.accessories), type: type as AccessoryType, color: firstColor, ...(type === 'football' ? { accent: 'white', heldIn: 'right_hand' as const } : {}) }] });
            if (kind === 'd') up({ details: [...ch.details, { id: uid('number', ch.details), type: 'number', value: '1', color: 'white', on: 'front_and_back' }] });
            if (kind === 'x') {
              // With a picture, she then taps the part on it to measure it.
              const x = defaultExtra(type as ExtraKind, H, uid(type, extras), extraColor(type as ExtraKind));
              up({ extras: [...extras, x] });
              tracer?.trace(x.id);
            }
          }}
        >
          <option value="">{t('add')}</option>
          {!bare && (<>
          <optgroup label={t('garments')}>
            {GARMENTS.filter((g) => ch.template === 'chibi_standing' && (g !== 'skirt' || !ch.garments.some((x) => x.type === 'skirt'))).map((g) => (
              <option key={g} value={`g:${g}`}>{itemLabel(g)}</option>
            ))}
          </optgroup>
          <optgroup label={t('headwear')}>
            {HEADWEAR.map((h) => (
              <option key={h} value={`h:${h}`}>{itemLabel(h)}</option>
            ))}
          </optgroup>
          <optgroup label={t('accessories')}>
            {ACCESSORIES.map((a) => (
              <option key={a} value={`a:${a}`}>{itemLabel(a)}</option>
            ))}
          </optgroup>
          <optgroup label={t('details')}>
            <option value="d:number">{t('numberDetail')}</option>
          </optgroup>
          </>)}
          <optgroup label={t('extras')}>
            {EXTRA_KINDS.map((k) => (
              <option key={k} value={`x:${k}`}>{itemLabel(`x_${k}`)}</option>
            ))}
          </optgroup>
        </select>
      </Section>

      <Section title={t('secNotCrochet')} open={ch.notCrochet.length > 0}>
        {[...ch.notCrochet, { pt: '', en: '' }].map((x, i) => (
          <input
            key={i}
            type="text"
            className="nc"
            placeholder={t('notCrochetPlaceholder')}
            value={x[lang]}
            onChange={(e) => {
              const v = e.target.value;
              const list = [...ch.notCrochet];
              if (i === list.length) list.push({ pt: v, en: v });
              else list[i] = { pt: v, en: v };
              up({ notCrochet: list.filter((y) => y.pt.trim() || y.en.trim()) });
            }}
          />
        ))}
      </Section>
    </div>
  );
}
