import { useState } from 'react';
import type { RenderedRecipe } from '@pontinho/engine';

interface Props {
  recipe: RenderedRecipe;
  done: ReadonlySet<string>;
  /** Ticks to add and to remove, in one change. */
  onChange: (add: string[], remove: string[]) => void;
}

type RowBlock = Extract<RenderedRecipe['blocks'][number], { t: 'row' }>;

/** Key of a row: recipe and position. Both languages render the same blocks, so ticks survive a language switch. */
const rowKey = (recipe: RenderedRecipe, i: number) => `${recipe.id}|${i}`;
/** Key of one round inside a run of identical rounds ("Rnds 4-6"). */
const roundKey = (recipe: RenderedRecipe, i: number, n: number) => `${recipe.id}|${i}|${n}`;

/** The rounds of a run of identical rounds (empty for a single round). */
function runRounds(b: RowBlock): number[] {
  if (b.from === undefined || b.to === undefined || b.to <= b.from) return [];
  return Array.from({ length: b.to - b.from + 1 }, (_, k) => b.from! + k);
}

/** One key per round, so a run of identical rounds counts each of its rounds. */
export function rowKeys(recipe: RenderedRecipe): string[] {
  return recipe.blocks.flatMap((b, i) => {
    if (b.t !== 'row') return [];
    const ns = runRounds(b);
    return ns.length ? ns.map((n) => roundKey(recipe, i, n)) : [rowKey(recipe, i)];
  });
}

/** Every key a tick of this recipe may be stored under (a whole run ticked at once has the row's key). */
export function tickKeys(recipe: RenderedRecipe): string[] {
  return recipe.blocks.flatMap((b, i) => (b.t === 'row' ? [rowKey(recipe, i), ...runRounds(b).map((n) => roundKey(recipe, i, n))] : []));
}

/** How many of the recipe's rounds are ticked. */
export function roundsDone(recipe: RenderedRecipe, done: ReadonlySet<string>): number {
  let c = 0;
  recipe.blocks.forEach((b, i) => {
    if (b.t !== 'row') return;
    const ns = runRounds(b);
    const whole = done.has(rowKey(recipe, i));
    if (!ns.length) c += whole ? 1 : 0;
    else c += whole ? ns.length : ns.filter((n) => done.has(roundKey(recipe, i, n))).length;
  });
  return c;
}

export function RecipeView({ recipe, done, onChange }: Props) {
  // Which runs of identical rounds she opened or closed; a run she is partway through starts open.
  const [open, setOpen] = useState<Record<string, boolean>>({});
  return (
    <article className="recipe" aria-label={recipe.title}>
      {recipe.blocks.map((b, i) => {
        switch (b.t) {
          case 'title':
            return <h2 key={i} className="recipe-title">{b.text}</h2>;
          case 'subtitle':
            return <p key={i} className="recipe-subtitle">{b.text}</p>;
          case 'h':
            return <h3 key={i} className="piece-title">{b.text}</h3>;
          case 'p':
            return (
              <p key={i} className={b.tone === 'warn' ? 'callout warn' : b.tone === 'note' ? 'callout note' : 'para'}>
                {b.text}
              </p>
            );
          case 'color':
            return (
              <p key={i} className="color-change">
                <span className="swatch" style={{ background: b.hex ?? 'transparent' }} aria-hidden="true" />
                {b.text}
              </p>
            );
          case 'list':
            return (
              <section key={i} className="block-list">
                {b.title && <h4>{b.title}</h4>}
                {b.ordered ? (
                  <ol>
                    {b.items.map((x, j) => (
                      <li key={j}>{x}</li>
                    ))}
                  </ol>
                ) : (
                  <ul>
                    {b.items.map((x, j) => (
                      <li key={j}>{x}</li>
                    ))}
                  </ul>
                )}
              </section>
            );
          case 'row': {
            const key = rowKey(recipe, i);
            const ns = runRounds(b);
            if (!ns.length) {
              const checked = done.has(key);
              return (
                <label key={i} className={`row${checked ? ' done' : ''}`}>
                  <input type="checkbox" checked={checked} onChange={() => (checked ? onChange([], [key]) : onChange([key], []))} />
                  <span className="row-label">{b.label}</span>
                  <span className="row-text">{b.text}</span>
                  <span className="row-count">{b.count}</span>
                </label>
              );
            }
            // A run of identical rounds: its box ticks them all; the row opens one box per round.
            const whole = done.has(key);
            const rounds = ns.map((n) => ({ n, key: roundKey(recipe, i, n), on: whole || done.has(roundKey(recipe, i, n)) }));
            const count = rounds.filter((r) => r.on).length;
            const all = count === rounds.length;
            const some = count > 0 && !all;
            const isOpen = open[key] ?? some;
            const toggleAll = () => (all ? onChange([], [key, ...rounds.map((r) => r.key)]) : onChange(rounds.map((r) => r.key), [key]));
            const toggleRound = (r: (typeof rounds)[number]) => {
              if (whole) onChange(rounds.filter((x) => x.key !== r.key).map((x) => x.key), [key]);
              else if (r.on) onChange([], [r.key]);
              else onChange([r.key], []);
            };
            return (
              <div key={i} className={`row-run${isOpen ? ' open' : ''}`}>
                <div
                  className={`row run${all ? ' done' : ''}`}
                  onClick={(e) => {
                    if ((e.target as HTMLElement).tagName !== 'INPUT') setOpen((o) => ({ ...o, [key]: !isOpen }));
                  }}
                >
                  <input
                    type="checkbox"
                    checked={all}
                    ref={(el) => {
                      if (el) el.indeterminate = some;
                    }}
                    onChange={toggleAll}
                    aria-label={b.label}
                  />
                  <span className="row-label">{b.label}</span>
                  <span className="row-text">{b.text}</span>
                  <span className="row-count">{b.count}</span>
                  <button type="button" className="run-toggle" aria-expanded={isOpen}>
                    {count}/{rounds.length} <span className="chev" aria-hidden="true">▾</span>
                  </button>
                </div>
                {isOpen && (
                  <div className="run-rounds" role="group" aria-label={b.label}>
                    {rounds.map((r) => (
                      <label key={r.n} className={`run-round${r.on ? ' done' : ''}`}>
                        <input type="checkbox" checked={r.on} onChange={() => toggleRound(r)} />
                        {r.n}
                      </label>
                    ))}
                  </div>
                )}
              </div>
            );
          }
        }
      })}
    </article>
  );
}
