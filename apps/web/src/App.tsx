import { useEffect, useMemo, useState } from 'react';
import {
  FOOTBALL_PLAYER,
  FOREST_GIRL,
  PALETTE,
  Renderer,
  SAMPLE_BASE,
  generate,
  renderOutput,
  toMarkdown,
  type CharacterSpec,
  type Fit,
  type Lang,
  type Output,
  type PartRequest,
  type YarnClass,
} from '@pontinho/engine';
import { UI, fill, type UIKey } from './i18n';
import { RecipeView, rowKeys } from './RecipeView';

const CHARACTERS: CharacterSpec[] = [FOOTBALL_PLAYER, FOREST_GIRL];
const BODY_PARTS = ['head', 'hair', 'body', 'arms', 'legs'] as const;
const YARNS: YarnClass[] = ['fine_cotton', 'amigurumi', 'worsted', 'chenille'];
const HOOKS = [1.5, 1.75, 2, 2.25, 2.5, 2.75, 3, 3.5, 4, 4.5, 5, 6];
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

function usePersisted<T>(key: string, initial: T) {
  const [value, setValue] = useState<T>(() => {
    try {
      const s = localStorage.getItem(key);
      return s ? (JSON.parse(s) as T) : initial;
    } catch {
      return initial;
    }
  });
  useEffect(() => {
    try {
      localStorage.setItem(key, JSON.stringify(value));
    } catch {
      /* private mode: keep in memory only */
    }
  }, [key, value]);
  return [value, setValue] as const;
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

export default function App() {
  const [lang, setLang] = usePersisted<Lang>('pontinho.lang', 'pt');
  const [charId, setCharId] = usePersisted('pontinho.character', CHARACTERS[0].id);
  const [selection, setSelection] = usePersisted<string[]>('pontinho.selection', ['entire']);
  const [mode, setMode] = usePersisted<FitMode>('pontinho.fit', 'whole_character');
  const [heightCm, setHeight] = usePersisted('pontinho.height', 25);
  const [yarn, setYarn] = usePersisted<YarnClass>('pontinho.yarn', 'amigurumi');
  const [hookMm, setHook] = usePersisted('pontinho.hook', 2);
  const [proportions, setProportions] = usePersisted<'chibi' | 'classic'>('pontinho.proportions', 'chibi');
  const [view, setView] = usePersisted<'one' | 'all'>('pontinho.view', 'one');
  const [active, setActive] = useState(0);
  const [copied, setCopied] = useState(false);

  const t = (k: UIKey, p?: Record<string, string | number>) => (p ? fill(UI[lang][k], p) : UI[lang][k]);
  const r = useMemo(() => new Renderer(lang, PALETTE), [lang]);
  const picked = CHARACTERS.find((c) => c.id === charId) ?? CHARACTERS[0];
  const character = useMemo(() => ({ ...picked, proportions }), [picked, proportions]);

  useEffect(() => {
    document.documentElement.lang = lang === 'pt' ? 'pt-BR' : 'en-US';
  }, [lang]);

  const fit: Fit = useMemo(
    () =>
      mode === 'my_base'
        ? { mode, base: SAMPLE_BASE }
        : mode === 'standalone'
          ? { mode, heightCm, gauge: { yarn, hookMm } }
          : { mode, heightCm, gauge: { yarn, hookMm } },
    [mode, heightCm, yarn, hookMm],
  );

  const result = useMemo((): { out?: Output; error?: string } => {
    if (!selection.length) return {};
    try {
      return { out: generate({ character, palette: PALETTE, selection: requests(selection), fit }) };
    } catch (e) {
      return { error: e instanceof Error ? e.message : String(e) };
    }
  }, [character, selection, fit]);

  const rendered = useMemo(() => (result.out ? renderOutput(result.out, lang) : []), [result, lang]);
  const signature = useMemo(() => hash(JSON.stringify([charId, selection, fit])), [charId, selection, fit]);
  const [doneList, setDoneList] = usePersisted<string[]>(`pontinho.done.${signature}`, []);
  const done = useMemo(() => new Set(doneList), [doneList]);

  useEffect(() => setActive(0), [signature]);
  const current = rendered[Math.min(active, rendered.length - 1)];
  const shown = view === 'all' ? rendered : current ? [current] : [];
  const allKeys = shown.flatMap(rowKeys);
  const ticked = allKeys.filter((k) => done.has(k)).length;

  const toggleDone = (key: string) => setDoneList((l) => (l.includes(key) ? l.filter((x) => x !== key) : [...l, key]));
  const resetDone = () => setDoneList((l) => l.filter((k) => !allKeys.includes(k)));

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

  const itemGroups: { title: UIKey; kind: string; items: { id: string; label: string }[] }[] = [
    { title: 'garments', kind: 'garment', items: character.garments.map((g) => ({ id: g.id, label: g.type === 'top' ? t('top') : r.t({ key: ITEM_TITLE[g.type] }) })) },
    { title: 'headwear', kind: 'headwear', items: character.headwear.map((h) => ({ id: h.id, label: r.t({ key: ITEM_TITLE[h.type] }) })) },
    { title: 'accessories', kind: 'accessory', items: character.accessories.map((a) => ({ id: a.id, label: r.t({ key: ITEM_TITLE[a.type] }) })) },
    { title: 'details', kind: 'detail', items: character.details.map((d) => ({ id: d.id, label: r.t({ key: 'recipe_number', p: { v: d.value } }) })) },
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
        <div className="lang" role="group" aria-label={t('langLabel')}>
          {(['pt', 'en'] as const).map((l) => (
            <button key={l} className={lang === l ? 'on' : ''} aria-pressed={lang === l} onClick={() => setLang(l)}>
              {l === 'pt' ? 'PT-BR' : 'EN-US'}
            </button>
          ))}
        </div>
      </header>

      <main className="layout">
        <aside className="controls no-print">
          <section className="card">
            <h2><span className="step">1</span>{t('step1')}</h2>
            <button className="upload" disabled aria-describedby="upload-soon">
              {t('upload')}
            </button>
            <p id="upload-soon" className="hint">{t('uploadSoon')}</p>
            <div className="chars">
              {CHARACTERS.map((c) => (
                <button key={c.id} className={`char${c.id === character.id ? ' on' : ''}`} aria-pressed={c.id === character.id} onClick={() => setCharId(c.id)}>
                  {c.name[lang]}
                </button>
              ))}
            </div>
          </section>

          <section className="card">
            <h2><span className="step">2</span>{t('step2')}</h2>
            <label className={`check big${entire ? ' on' : ''}`}>
              <input type="checkbox" checked={entire} onChange={() => toggle('entire')} />
              <span>
                <strong>{t('entire')}</strong>
                <small>{t('entireHint')}</small>
              </span>
            </label>
            <div className={`choices${entire ? ' muted' : ''}`}>
              <div className="chips">
                {BODY_PARTS.filter((p) => p !== 'hair' || character.hair).map((p) => (
                  <label key={p} className={`chip${!entire && selection.includes(p) ? ' on' : ''}`}>
                    <input type="checkbox" disabled={entire} checked={!entire && selection.includes(p)} onChange={() => toggle(p)} />
                    {t(p)}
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
            {(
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
            {mode !== 'my_base' && (
              <div className="fields">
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
                      <option key={h} value={h}>{String(h).replace('.', lang === 'pt' ? ',' : '.')} mm</option>
                    ))}
                  </select>
                </label>
              </div>
            )}
          </section>
          {rendered.length > 0 && (
            <button className="jump" onClick={() => document.getElementById('recipes')?.scrollIntoView({ behavior: 'smooth' })}>
              {t('seeRecipes', { n: rendered.length })}
            </button>
          )}
          <p className="footnote">{t('demoNote')}</p>
          <p className="footnote">{t('offline')}</p>
        </aside>

        <section className="output" id="recipes">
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
                <RecipeView key={x.id} recipe={x} done={done} onToggle={toggleDone} />
              ))}
            </>
          )}
        </section>
      </main>
    </div>
  );
}
