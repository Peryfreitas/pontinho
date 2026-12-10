import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  FOOTBALL_PLAYER,
  FOREST_GIRL,
  SELF_SIZED_PLANS,
  PALETTE,
  Renderer,
  SAMPLE_BASE,
  generate,
  gaugeFromDisc,
  renderOutput,
  toMarkdown,
  type BodyPlan,
  type CharacterSpec,
  type Fit,
  type Lang,
  type Output,
  type PaletteColor,
  type PartRequest,
  type StitchStyle,
  type YarnClass,
} from '@pontinho/engine';
import { UI, fill, type UIKey } from './i18n';
import { RecipeView, roundsDone, rowKeys, tickKeys } from './RecipeView';
import { PictureEditor, type EditorResult } from './editor/PictureEditor';
import { HelpersPanel } from './helpers/HelpersPanel';
import { SaveDialog, SavedRecipes } from './SavedRecipes';
import { APP_VERSION, kvGet, kvSet, newId, putRecipe, saveProgress, type ProjectInput, type SavedRecipe, type Settings } from './store';
import type { SavedPicture } from './picture/toSpec';

const CHARACTERS: CharacterSpec[] = [FOOTBALL_PLAYER, FOREST_GIRL];
const BODY_PARTS = ['head', 'hair', 'body', 'arms', 'legs'] as const;
const YARNS: YarnClass[] = ['fine_cotton', 'amigurumi', 'worsted', 'chenille'];
const HOOKS = [1.5, 1.75, 2, 2.25, 2.5, 2.75, 3, 3.5, 4, 4.5, 5, 6];
const STITCHES: StitchStyle[] = ['x_false', 'v', 'x_true'];
type FitMode = Fit['mode'];

/** Message key for the menu label of each item type (reuses the engine's recipe titles). */
const ITEM_TITLE: Record<string, string> = {
  skirt: 'recipe_skirt',
  sleeve_caps: 'recipe_sleeve_caps',
  neck_roll: 'recipe_neck_roll',
  fur_cape: 'recipe_fur_cape',
  headband: 'recipe_headband',
  beanie: 'recipe_beanie',
  brim_hat: 'recipe_brim_hat',
  helmet: 'recipe_helmet',
  football: 'recipe_football',
  ring_earrings: 'recipe_earrings',
  fang_necklace: 'recipe_fang_necklace',
  mask: 'recipe_mask',
  hair_tie: 'recipe_hair_tie',
};

function load<T>(key: string, initial: T): T {
  try {
    const s = localStorage.getItem(key);
    return s ? (JSON.parse(s) as T) : initial;
  } catch {
    return initial;
  }
}

/** State kept in localStorage. When the key changes, the value of the new key is read (not carried over). */
function usePersisted<T>(key: string, initial: T) {
  const [s, setS] = useState(() => ({ key, value: load(key, initial) }));
  const value = s.key === key ? s.value : load(key, initial);
  if (s.key !== key) setS({ key, value });
  const set = useCallback(
    (v: T | ((prev: T) => T)) =>
      setS((prev) => {
        const cur = prev.key === key ? prev.value : load(key, initial);
        const next = typeof v === 'function' ? (v as (p: T) => T)(cur) : v;
        try {
          localStorage.setItem(key, JSON.stringify(next));
        } catch {
          /* private mode or full: keep in memory only */
        }
        return { key, value: next };
      }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [key],
  );
  return [value, set] as const;
}

function requests(sel: string[]): PartRequest[] {
  if (sel.includes('entire')) return [{ kind: 'entire' }];
  return sel.map((k) => {
    const [kind, id] = k.split(':');
    return (id ? { kind, id } : { kind }) as PartRequest;
  });
}

function hash(s: string): string {
  let h = 0;
  for (let i = 0; i < s.length; i++) h = (Math.imul(31, h) + s.charCodeAt(i)) | 0;
  return (h >>> 0).toString(36);
}

interface Custom {
  character: CharacterSpec;
  palette: PaletteColor[];
  /** False while the character only exists here (not in any saved recipe yet). */
  saved: boolean;
}
interface Opened {
  id: string;
  name: string;
  /** Inputs the saved snapshot belongs to. */
  sig: string;
}
type Measured = Record<string, { rowCm: number; stitchCm: number }>;

/** What each body plan calls the base parts, where it differs from the standing doll. */
const PART_NAMES: Partial<Record<BodyPlan, Partial<Record<(typeof BODY_PARTS)[number], UIKey>>>> = {
  round_feet: { head: 'roundBody', legs: 'feet' },
  four_legs: { legs: 'paws' },
  half_horse: { body: 'torso', legs: 'horseHalf' },
  half_fish: { body: 'torso', legs: 'fishTail' },
  flat_piece: { body: 'objectPiece' },
  band: { body: 'objectBand' },
  container: { body: 'objectContainer' },
  free: { body: 'freePiecesChip' },
};

export default function App() {
  const [lang, setLang] = usePersisted<Lang>('pontinho.lang', 'pt');
  const [charId, setCharId] = usePersisted('pontinho.character', CHARACTERS[0].id);
  const [custom, setCustom] = usePersisted<Custom | null>('pontinho.custom', null);
  const [picture, setPicture] = useState<SavedPicture | undefined>();
  const [selection, setSelection] = usePersisted<string[]>('pontinho.selection', ['entire']);
  const [mode, setMode] = usePersisted<FitMode>('pontinho.fit', 'whole_character');
  const [heightCm, setHeight] = usePersisted('pontinho.height', 25);
  const [yarn, setYarn] = usePersisted<YarnClass>('pontinho.yarn', 'amigurumi');
  const [hookMm, setHook] = usePersisted('pontinho.hook', 2);
  const [stitch, setStitch] = usePersisted<StitchStyle>('pontinho.stitch', 'x_false');
  const [measured, setMeasured] = usePersisted<Measured>('pontinho.measured', {});
  const [proportions, setProportions] = usePersisted<'chibi' | 'classic'>('pontinho.proportions', 'chibi');
  const [view, setView] = usePersisted<'one' | 'all'>('pontinho.view', 'one');
  const [opened, setOpened] = usePersisted<Opened | null>('pontinho.opened', null);
  const [saved, setSaved] = useState<{ id: string; out: Output } | null>(null);
  const [useNew, setUseNew] = useState(false);
  const [editor, setEditor] = useState<{ file?: File; initial?: EditorResult } | null>(null);
  const [savedOpen, setSavedOpen] = useState(false);
  const [saveOpen, setSaveOpen] = useState(false);
  const [justSaved, setJustSaved] = useState(false);
  const [active, setActive] = useState(0);
  const [copied, setCopied] = useState(false);
  const [disc, setDisc] = useState({ rounds: 8, diameter: '' });
  const upload = useRef<HTMLInputElement>(null);

  const t = (k: UIKey, p?: Record<string, string | number>) => (p ? fill(UI[lang][k], p) : UI[lang][k]);
  const n = (x: number) => String(x).replace('.', lang === 'pt' ? ',' : '.');

  // The picture of her current character, and the snapshot of the saved recipe she opened.
  useEffect(() => {
    kvGet<SavedPicture>('picture').then((p) => p && setPicture(p)).catch(() => undefined);
  }, []);
  useEffect(() => {
    if (!opened || saved?.id === opened.id) return;
    kvGet<Output>(`snapshot.${opened.id}`)
      .then((o) => o && setSaved({ id: opened.id, out: o }))
      .catch(() => undefined);
  }, [opened, saved]);
  const snapshot = opened && saved?.id === opened.id ? saved.out : null;

  const isCustom = !!custom && charId === custom.character.id;
  const picked = isCustom ? custom!.character : (CHARACTERS.find((c) => c.id === charId) ?? CHARACTERS[0]);
  const palette = isCustom ? custom!.palette : PALETTE;
  const character = useMemo(() => ({ ...picked, proportions }), [picked, proportions]);
  const r = useMemo(() => new Renderer(lang, palette), [lang, palette]);
  // Extra parts pass their message key (x_horn…) directly.
  const itemLabel = (type: string) => (type === 'top' ? t('top') : r.t({ key: ITEM_TITLE[type] ?? type }));

  useEffect(() => {
    document.documentElement.lang = lang === 'pt' ? 'pt-BR' : 'en-US';
  }, [lang]);

  const sampleKey = `${stitch}|${yarn}|${hookMm}`;
  const mine = measured[sampleKey];
  const settings: Settings = useMemo(
    () => ({ mode, heightCm, yarn, hookMm, stitch, proportions, ...(mine ?? {}) }),
    [mode, heightCm, yarn, hookMm, stitch, proportions, mine],
  );
  // Objects and the free body are sized by their own pieces: only the yarn, hook and stitch are asked here.
  const isObject = SELF_SIZED_PLANS.includes(character.template);
  const isFree = character.template === 'free';
  const fit: Fit = useMemo(() => {
    const gauge = { yarn, hookMm, stitch, rowCm: mine?.rowCm, stitchCm: mine?.stitchCm };
    // An object has its own measurements: only the yarn, hook and stitch apply.
    if (isObject) return { mode: 'standalone', gauge };
    return mode === 'my_base' ? { mode, base: { ...SAMPLE_BASE, stitch } } : { mode, heightCm, gauge };
  }, [mode, heightCm, yarn, hookMm, stitch, mine, isObject]);

  const input: ProjectInput = useMemo(() => ({ character, palette, selection: requests(selection), settings }), [character, palette, selection, settings]);
  const sig = useMemo(() => hash(JSON.stringify(input)), [input]);

  const generated = useMemo((): { out?: Output; error?: string } => {
    if (!selection.length) return {};
    try {
      return { out: generate({ character, palette, selection: requests(selection), fit }) };
    } catch (e) {
      return { error: e instanceof Error ? e.message : String(e) };
    }
  }, [character, palette, selection, fit]);

  // A saved recipe is shown exactly as saved while nothing has changed since it was opened.
  const onSaved = !!opened && opened.sig === sig && !!snapshot;
  const differs = useMemo(
    () => onSaved && !!generated.out && JSON.stringify(generated.out.recipes) !== JSON.stringify(snapshot!.recipes),
    [onSaved, generated, snapshot],
  );
  const result = onSaved && !useNew ? { out: snapshot! } : generated;

  const rendered = useMemo(() => (result.out ? renderOutput(result.out, lang) : []), [result, lang]);
  const [doneList, setDoneList] = usePersisted<string[]>(`pontinho.done.${sig}`, []);
  const done = useMemo(() => new Set(doneList), [doneList]);
  // The saved recipe she has open keeps her ticked rounds.
  const openedId = opened && opened.sig === sig ? opened.id : null;
  useEffect(() => {
    if (openedId) saveProgress(openedId, doneList).catch(() => undefined);
  }, [openedId, doneList]);

  useEffect(() => setActive(0), [sig]);
  const current = rendered[Math.min(active, rendered.length - 1)];
  const shown = view === 'all' ? rendered : current ? [current] : [];
  const allKeys = shown.flatMap(rowKeys);
  const ticked = shown.reduce((n, x) => n + roundsDone(x, done), 0);

  const changeDone = (add: string[], remove: string[]) =>
    setDoneList((l) => [...l.filter((k) => !remove.includes(k)), ...add.filter((k) => !l.includes(k))]);
  const resetDone = () => {
    const all = new Set(shown.flatMap(tickKeys));
    setDoneList((l) => l.filter((k) => !all.has(k)));
  };

  const toggle = (key: string) =>
    setSelection((sel) => {
      if (key === 'entire') return sel.includes('entire') ? [] : ['entire'];
      const rest = sel.filter((k) => k !== 'entire');
      return rest.includes(key) ? rest.filter((k) => k !== key) : [...rest, key];
    });
  const entire = selection.includes('entire');

  const download = () => {
    const blob = new Blob([toMarkdown(rendered)], { type: 'text/markdown;charset=utf-8' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `${character.id}-${lang === 'pt' ? 'pt-BR' : 'en-US'}.md`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  };
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(toMarkdown(shown));
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    } catch {
      /* clipboard blocked: nothing to do */
    }
  };

  /** Her unsaved picture character would be replaced: ask first. */
  const mayReplace = () => !custom || custom.saved || window.confirm(t('replaceCustom'));

  /** Makes a character from the editor (or a saved recipe) her current one. Examples get a copy with an id of its own. */
  const adoptCharacter = (res: EditorResult, isSaved: boolean): CharacterSpec => {
    const own = res.character.id.startsWith('picture-') || res.character.id.startsWith('custom-');
    const character = own ? res.character : { ...res.character, id: `custom-${Date.now().toString(36)}` };
    setCustom({ character, palette: res.palette, saved: isSaved });
    setCharId(character.id);
    if (character.proportions) setProportions(character.proportions);
    setPicture(res.picture);
    kvSet('picture', res.picture ?? null).catch(() => undefined);
    return character;
  };

  const openRecipe = (rec: SavedRecipe) => {
    if (!(custom && custom.character.id === rec.project.character.id) && !mayReplace()) return;
    const s = rec.project.settings;
    // Always the saved character and colours (not today's example), so the saved snapshot still matches.
    const ch = adoptCharacter({ character: rec.project.character, palette: rec.project.palette, picture: rec.picture }, true);
    const project = { ...rec.project, character: ch };
    setSelection(rec.project.selection.some((x) => x.kind === 'entire') ? ['entire'] : rec.project.selection.map((x) => ('id' in x && x.id ? `${x.kind}:${x.id}` : x.kind)));
    setMode(s.mode);
    setHeight(s.heightCm);
    setYarn(s.yarn);
    setHook(s.hookMm);
    setStitch(s.stitch ?? 'v');
    setProportions(s.proportions);
    if (s.rowCm && s.stitchCm) setMeasured((m) => ({ ...m, [`${s.stitch}|${s.yarn}|${s.hookMm}`]: { rowCm: s.rowCm!, stitchCm: s.stitchCm! } }));
    const recSig = hash(JSON.stringify(project));
    if (recSig === sig) setDoneList(rec.progress);
    else
      try {
        localStorage.setItem(`pontinho.done.${recSig}`, JSON.stringify(rec.progress));
      } catch {
        /* ignore */
      }
    kvSet(`snapshot.${rec.id}`, rec.snapshot).catch(() => undefined);
    setSaved({ id: rec.id, out: rec.snapshot });
    setUseNew(false);
    setOpened({ id: rec.id, name: rec.name, sig: recSig });
    setSavedOpen(false);
  };

  /**
   * Saves under the name she typed. Her own character takes that name too (it heads the recipe), so the save waits one
   * render for the recipe with the new name; her ticked rounds move with it.
   */
  const saveRecipe = (name: string, asNew: boolean) => {
    if (isCustom && custom!.character.name[lang] !== name) {
      const renamed = { ...custom!.character, name: { pt: name, en: name } };
      try {
        const next = hash(JSON.stringify({ ...input, character: { ...renamed, proportions } }));
        localStorage.setItem(`pontinho.done.${next}`, JSON.stringify(doneList));
      } catch {
        /* ignore */
      }
      setCustom({ ...custom!, character: renamed });
      setPendingSave({ name, asNew });
      return;
    }
    void storeRecipe(name, asNew);
  };
  const [pendingSave, setPendingSave] = useState<{ name: string; asNew: boolean } | null>(null);
  useEffect(() => {
    if (!pendingSave || character.name[lang] !== pendingSave.name) return;
    setPendingSave(null);
    void storeRecipe(pendingSave.name, pendingSave.asNew);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pendingSave, character]);

  const storeRecipe = async (name: string, asNew: boolean) => {
    if (!result.out) return;
    const id = !asNew && opened ? opened.id : newId();
    const rec: SavedRecipe = {
      format: 'pontinho-recipe',
      version: 1,
      id,
      name,
      savedAt: new Date().toISOString(),
      app: APP_VERSION,
      project: input,
      picture: isCustom ? picture : undefined,
      snapshot: result.out,
      progress: doneList,
    };
    await putRecipe(rec);
    await kvSet(`snapshot.${id}`, rec.snapshot).catch(() => undefined);
    setSaved({ id, out: rec.snapshot });
    setUseNew(false);
    setOpened({ id, name, sig });
    if (isCustom) setCustom({ ...custom!, saved: true });
    setSaveOpen(false);
    setJustSaved(true);
    setTimeout(() => setJustSaved(false), 1800);
  };

  const discRows = Math.round(disc.rounds);
  const discD = Number(disc.diameter.replace(',', '.'));
  const discGauge = discD > 0 ? gaugeFromDisc(yarn, hookMm, discRows, 6 * discRows, discD, stitch) : null;
  const discOdd = !!discGauge && (discGauge.rowCm < 0.1 || discGauge.rowCm > 1.5 || discGauge.stitchCm / discGauge.rowCm < 0.6 || discGauge.stitchCm / discGauge.rowCm > 1.7);

  const itemGroups: { title: UIKey; kind: string; items: { id: string; label: string }[] }[] = [
    // A round body has no garment pieces (its top is a colour of the ball).
    // An object has no clothes, headwear, accessories or details: only extra parts.
    { title: 'garments', kind: 'garment', items: character.template === 'chibi_standing' ? character.garments.map((g) => ({ id: g.id, label: itemLabel(g.type) })) : [] },
    { title: 'headwear', kind: 'headwear', items: isObject ? [] : character.headwear.map((h) => ({ id: h.id, label: itemLabel(h.type) })) },
    { title: 'accessories', kind: 'accessory', items: isObject ? [] : character.accessories.map((a) => ({ id: a.id, label: itemLabel(a.type) })) },
    { title: 'details', kind: 'detail', items: isObject ? [] : character.details.map((d) => ({ id: d.id, label: r.t({ key: 'recipe_number', p: { v: d.value } }) })) },
    { title: 'extras', kind: 'extra', items: (character.extras ?? []).map((x) => ({ id: x.id, label: x.name?.trim() || itemLabel(`x_${x.kind}`) })) },
  ];

  return (
    <div className="app">
      <header className="topbar no-print">
        <div className="brand">
          <img src="./icon.svg" alt="" width={36} height={36} />
          <div>
            <h1>Pontinho</h1>
            <p>{t('tagline')}</p>
          </div>
        </div>
        <div className="top-actions">
          <button type="button" onClick={() => setSavedOpen(true)}>{t('myRecipes')}</button>
          <div className="lang" role="group" aria-label={t('langLabel')}>
            {(['pt', 'en'] as const).map((l) => (
              <button key={l} className={lang === l ? 'on' : ''} aria-pressed={lang === l} onClick={() => setLang(l)}>
                {l === 'pt' ? 'PT-BR' : 'EN-US'}
              </button>
            ))}
          </div>
        </div>
      </header>

      <main className="layout">
        <aside className="controls no-print">
          <section className="card">
            <h2><span className="step">1</span>{t('step1')}</h2>
            <input
              ref={upload}
              type="file"
              accept="image/*"
              hidden
              onChange={(e) => {
                const f = e.target.files?.[0];
                e.target.value = '';
                if (f && mayReplace()) setEditor({ file: f });
              }}
            />
            <button className="upload" onClick={() => upload.current?.click()}>{t('upload')}</button>
            <p className="hint">{t('uploadHint')}</p>
            <div className="chars">
              {custom && (
                <button className={`char custom${isCustom ? ' on' : ''}`} aria-pressed={isCustom} onClick={() => setCharId(custom.character.id)}>
                  {picture && <img src={picture.dataUrl} alt="" />}
                  <span>
                    {custom.character.name[lang]}
                    <small>{picture ? t('fromPicture') : t('editTitle')}</small>
                  </span>
                </button>
              )}
              <h3>{t('examples')}</h3>
              {CHARACTERS.map((c) => (
                <button key={c.id} className={`char${c.id === character.id ? ' on' : ''}`} aria-pressed={c.id === character.id} onClick={() => setCharId(c.id)}>
                  {c.name[lang]}
                </button>
              ))}
            </div>
            <button
              type="button"
              className="link edit-char"
              onClick={() => {
                if (!isCustom && !mayReplace()) return;
                setEditor({ initial: { character, palette, picture: isCustom ? picture : undefined } });
              }}
            >
              {t('editCharacter')}
            </button>
          </section>

          <section className="card">
            <h2><span className="step">2</span>{t('step2')}</h2>
            <label className={`check big${entire ? ' on' : ''}`}>
              <input type="checkbox" checked={entire} onChange={() => toggle('entire')} />
              <span>
                <strong>{t(isObject && !isFree ? 'entireObject' : 'entire')}</strong>
                <small>{t(isObject && !isFree ? 'entireObjectHint' : 'entireHint')}</small>
              </span>
            </label>
            <div className={`choices${entire ? ' muted' : ''}`}>
              <div className="chips">
                {BODY_PARTS.filter((p) => (isObject ? p === 'body' : (p !== 'hair' || character.hair) && (p !== 'body' || character.template !== 'round_feet') && (p !== 'arms' || character.template !== 'four_legs'))).map((p) => (
                  <label key={p} className={`chip${!entire && selection.includes(p) ? ' on' : ''}`}>
                    <input type="checkbox" disabled={entire} checked={!entire && selection.includes(p)} onChange={() => toggle(p)} />
                    {/* Each body plan names its parts: a round body's head is the whole ball, a mermaid's legs are a tail… */}
                    {t(PART_NAMES[character.template]?.[p] ?? p)}
                  </label>
                ))}
              </div>
              {itemGroups
                .filter((g) => g.items.length)
                .map((g) => (
                  <div key={g.kind}>
                    <h3>{t(g.title)}</h3>
                    <div className="chips">
                      {g.items.map((it) => {
                        const key = `${g.kind}:${it.id}`;
                        const on = !entire && selection.includes(key);
                        return (
                          <label key={key} className={`chip${on ? ' on' : ''}`}>
                            <input type="checkbox" disabled={entire} checked={on} onChange={() => toggle(key)} />
                            {it.label}
                          </label>
                        );
                      })}
                    </div>
                  </div>
                ))}
            </div>
          </section>

          <section className="card">
            <h2><span className="step">3</span>{t('step3')}</h2>
            {isObject && <p className="hint">{t(isFree ? 'sizeInEditorFree' : 'sizeInEditor')}</p>}
            {!isObject && (
              [
                ['whole_character', 'fitWhole', 'fitWholeHint'],
                ['my_base', 'fitBase', 'fitBaseHint'],
                ['standalone', 'fitStandalone', 'fitStandaloneHint'],
              ] as const
            ).map(([m, label, hint]) => (
              <label key={m} className={`check${mode === m ? ' on' : ''}`}>
                <input type="radio" name="fit" checked={mode === m} onChange={() => setMode(m)} />
                <span>
                  <strong>{t(label)}</strong>
                  <small>{t(hint, { base: SAMPLE_BASE.name })}</small>
                </span>
              </label>
            ))}
            <div className="fields">
              {(mode !== 'my_base' || isObject) && (
                <>
                  {!isObject && (<>
                  <div className="field">
                    <span id="prop-label">{t('proportions')}</span>
                    <div className="seg" role="group" aria-labelledby="prop-label">
                      {(['chibi', 'classic'] as const).map((v) => (
                        <button key={v} type="button" className={proportions === v ? 'on' : ''} aria-pressed={proportions === v} onClick={() => setProportions(v)}>
                          {t(v === 'chibi' ? 'propChibi' : 'propClassic')}
                        </button>
                      ))}
                    </div>
                    <small>{t(proportions === 'chibi' ? 'propChibiHint' : 'propClassicHint')}</small>
                  </div>
                  <label>
                    <span>{t('height')}: <output>{heightCm} cm</output></span>
                    <input type="range" min={12} max={45} step={1} value={heightCm} onChange={(e) => setHeight(Number(e.target.value))} />
                  </label>
                  </>)}
                  <label>
                    <span>{t('yarn')}</span>
                    <select value={yarn} onChange={(e) => setYarn(e.target.value as YarnClass)}>
                      {YARNS.map((y) => (
                        <option key={y} value={y}>{r.t({ key: `yarn_${y}` })}</option>
                      ))}
                    </select>
                  </label>
                  <label>
                    <span>{t('hook')}</span>
                    <select value={hookMm} onChange={(e) => setHook(Number(e.target.value))}>
                      {HOOKS.map((h) => (
                        <option key={h} value={h}>{n(h)} mm</option>
                      ))}
                    </select>
                  </label>
                </>
              )}
              <label>
                <span>{t('stitch')}</span>
                <select value={stitch} onChange={(e) => setStitch(e.target.value as StitchStyle)}>
                  {STITCHES.map((s) => (
                    <option key={s} value={s}>{t(`stitch_${s}`)}</option>
                  ))}
                </select>
                <small className="hint">{t(`stitchHint_${stitch}`)}</small>
              </label>
              {(mode !== 'my_base' || isObject) && (
                <details className="measure" open={!!mine}>
                  <summary>{t('measureSample')}</summary>
                  {mine ? (
                    <>
                      <p className="callout note">{t('measureActive', { row: n(mine.rowCm), st: n(mine.stitchCm) })}</p>
                      <button type="button" onClick={() => setMeasured(({ [sampleKey]: _, ...rest }) => rest)}>{t('measureReset')}</button>
                    </>
                  ) : (
                    <>
                      <p className="hint">{t('measureHow', { n: discRows, sts: 6 * discRows })}</p>
                      <label>
                        <span>{t('measureRounds')}: <output>{discRows}</output></span>
                        <input type="range" min={6} max={12} step={1} value={disc.rounds} onChange={(e) => setDisc({ ...disc, rounds: Number(e.target.value) })} />
                      </label>
                      <label>
                        <span>{t('measureDiameter')}</span>
                        <input type="text" inputMode="decimal" value={disc.diameter} placeholder={n(5.2)} onChange={(e) => setDisc({ ...disc, diameter: e.target.value })} />
                      </label>
                      {discOdd && <p className="callout warn">{t('measureOdd')}</p>}
                      <button
                        type="button"
                        className="primary"
                        disabled={!discGauge || discOdd}
                        onClick={() => discGauge && setMeasured((m) => ({ ...m, [sampleKey]: { rowCm: discGauge.rowCm, stitchCm: discGauge.stitchCm } }))}
                      >
                        {t('measureUse')}
                      </button>
                    </>
                  )}
                </details>
              )}
            </div>
          </section>
          {rendered.length > 0 && (
            <button className="jump" onClick={() => document.getElementById('recipes')?.scrollIntoView({ behavior: 'smooth' })}>
              {t('seeRecipes', { n: rendered.length })}
            </button>
          )}
          <HelpersPanel t={t} />
          <p className="footnote">{t('demoNote')}</p>
          <p className="footnote">{t('offline')}</p>
        </aside>

        <section className="output" id="recipes">
          {onSaved && (
            <div className={`callout ${differs && !useNew ? 'warn' : 'note'} no-print`}>
              {t('openedBanner', { name: opened!.name })}
              {differs && !useNew && (
                <>
                  {' '}{t('snapshotDiffers')}{' '}
                  <button type="button" className="link" onClick={() => setUseNew(true)}>{t('useNewVersion')}</button>
                </>
              )}
            </div>
          )}
          {!selection.length && <p className="empty">{t('nothing')}</p>}
          {result.error && <p className="callout warn">{t('error')} ({result.error})</p>}
          {result.out && result.out.issues.length > 0 && (
            <div className="callout warn">
              <strong>{t('issues')}</strong>
              <ul>
                {result.out.issues.map((i, k) => (
                  <li key={k}>{i.where}: {i.message}</li>
                ))}
              </ul>
            </div>
          )}
          {rendered.length > 0 && (
            <>
              <div className="toolbar no-print">
                <div className="tabs" role="tablist" aria-label={t('recipes')}>
                  {rendered.map((x, i) => (
                    <button
                      key={x.id}
                      role="tab"
                      aria-selected={view === 'one' && i === active}
                      className={view === 'one' && i === active ? 'on' : ''}
                      onClick={() => {
                        setView('one');
                        setActive(i);
                      }}
                    >
                      {x.title}
                    </button>
                  ))}
                </div>
                <div className="actions">
                  <div className="seg" role="group">
                    <button className={view === 'one' ? 'on' : ''} onClick={() => setView('one')}>{t('oneAtATime')}</button>
                    <button className={view === 'all' ? 'on' : ''} onClick={() => setView('all')}>{t('all')}</button>
                  </div>
                  <button className="primary" onClick={() => setSaveOpen(true)}>{justSaved ? t('saved') : t('saveRecipe')}</button>
                  <button onClick={() => window.print()}>{t('print')}</button>
                  <button onClick={copy}>{copied ? t('copied') : t('copy')}</button>
                  <button onClick={download}>{t('download')}</button>
                </div>
                {allKeys.length > 0 && (
                  <div className="progress">
                    <progress max={allKeys.length} value={ticked} />
                    <span>{t('rowsDone', { done: ticked, total: allKeys.length })}</span>
                    {ticked > 0 && <button className="link" onClick={resetDone}>{t('resetRows')}</button>}
                  </div>
                )}
              </div>
              {shown.map((x) => (
                <RecipeView key={x.id} recipe={x} done={done} onChange={changeDone} />
              ))}
            </>
          )}
        </section>
      </main>

      {editor && (
        <PictureEditor
          lang={lang}
          t={t}
          itemLabel={itemLabel}
          heightCm={heightCm}
          file={editor.file}
          initial={editor.initial}
          onCancel={() => setEditor(null)}
          onDone={(res) => {
            adoptCharacter(res, false);
            if (editor.file) setSelection(['entire']);
            setEditor(null);
          }}
        />
      )}
      {savedOpen && <SavedRecipes lang={lang} t={t} onClose={() => setSavedOpen(false)} onOpen={openRecipe} />}
      {saveOpen && (
        <SaveDialog
          t={t}
          defaultName={character.name[lang]}
          existing={opened ?? undefined}
          onCancel={() => setSaveOpen(false)}
          onSave={saveRecipe}
        />
      )}
    </div>
  );
}
