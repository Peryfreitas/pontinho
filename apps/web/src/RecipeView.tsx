import type { RenderedRecipe } from '@pontinho/engine';

interface Props {
  recipe: RenderedRecipe;
  done: ReadonlySet<string>;
  onToggle: (key: string) => void;
}

/** Key of a row: recipe and position. Both languages render the same blocks, so ticks survive a language switch. */
const rowKey = (recipe: RenderedRecipe, i: number) => `${recipe.id}|${i}`;

export function rowKeys(recipe: RenderedRecipe): string[] {
  return recipe.blocks.flatMap((b, i) => (b.t === 'row' ? [rowKey(recipe, i)] : []));
}

export function RecipeView({ recipe, done, onToggle }: Props) {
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
            const checked = done.has(key);
            return (
              <label key={i} className={`row${checked ? ' done' : ''}`}>
                <input type="checkbox" checked={checked} onChange={() => onToggle(key)} />
                <span className="row-label">{b.label}</span>
                <span className="row-text">{b.text}</span>
                <span className="row-count">{b.count}</span>
              </label>
            );
          }
        }
      })}
    </article>
  );
}
