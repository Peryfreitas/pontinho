/** "My recipes": the recipes saved on this device, and the save dialog. */
import { useEffect, useRef, useState } from 'react';
import type { Lang } from '@pontinho/engine';
import { deleteRecipe, exportRecipe, listRecipes, parseRecipe, putRecipe, type SavedRecipe } from './store';
import type { T } from './editor/CharacterForm';

const date = (iso: string, lang: Lang) =>
  new Date(iso).toLocaleString(lang === 'pt' ? 'pt-BR' : 'en-US', { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' });

function Thumb({ r }: { r: SavedRecipe }) {
  if (r.picture) return <img className="thumb" src={r.picture.dataUrl} alt="" />;
  const o = r.project.character.outfit;
  const hex = (id: string) => r.project.palette.find((c) => c.id === id)?.hex ?? '#ddd';
  return (
    <span className="thumb stripes" aria-hidden="true">
      {[r.project.character.hair?.color ?? o.skin, o.skin, o.top, o.bottom, o.shoes].map((c, i) => (
        <span key={i} style={{ background: hex(c) }} />
      ))}
    </span>
  );
}

interface ListProps {
  lang: Lang;
  t: T;
  onClose: () => void;
  onOpen: (r: SavedRecipe) => void;
}

export function SavedRecipes({ lang, t, onClose, onOpen }: ListProps) {
  const [items, setItems] = useState<SavedRecipe[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const file = useRef<HTMLInputElement>(null);
  const reload = () =>
    listRecipes()
      .then(setItems)
      .catch(() => {
        setItems([]);
        setError(t('storageError'));
      });
  useEffect(() => {
    reload();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const importFile = async (f: File) => {
    setError(null);
    try {
      const r = parseRecipe(await f.text());
      try {
        await putRecipe(r);
      } catch {
        /* not stored on this device, but she can still open it */
      }
      onOpen(r);
    } catch (e) {
      setError(t(e instanceof Error && e.message === 'newer_version' ? 'importNewer' : 'importError'));
    }
  };

  return (
    <div className="overlay" role="dialog" aria-modal="true" aria-label={t('myRecipes')} onClick={(e) => e.target === e.currentTarget && onClose()}>
      <div className="dialog saved">
        <header className="dialog-head">
          <h2>{t('myRecipes')}</h2>
        </header>
        <div className="dialog-body">
          {error && <p className="callout warn">{error}</p>}
          {items && items.length === 0 && <p className="hint">{t('noRecipes')}</p>}
          <ul className="saved-list">
            {items?.map((r) => (
              <li key={r.id}>
                <Thumb r={r} />
                <div className="saved-info">
                  <strong>{r.name}</strong>
                  <small>{t('savedOn', { date: date(r.savedAt, lang) })}{r.progress.length ? ` · ${t('roundsTicked', { n: r.progress.length })}` : ''}</small>
                  <div className="actions">
                    <button type="button" className="primary" onClick={() => onOpen(r)}>{t('open')}</button>
                    <button type="button" onClick={() => exportRecipe(r)}>{t('exportFile')}</button>
                    <button
                      type="button"
                      className="link danger"
                      onClick={async () => {
                        if (!window.confirm(t('confirmDelete', { name: r.name }))) return;
                        await deleteRecipe(r.id).catch(() => undefined);
                        reload();
                      }}
                    >
                      {t('deleteRecipe')}
                    </button>
                  </div>
                </div>
              </li>
            ))}
          </ul>
          <p className="hint">{t('storageNote')}</p>
        </div>
        <footer className="dialog-foot">
          <input
            ref={file}
            type="file"
            // No type filter: phones often do not know .json files and would grey them out. Wrong files get a message.
            hidden
            onChange={(e) => {
              const f = e.target.files?.[0];
              e.target.value = '';
              if (f) importFile(f);
            }}
          />
          <button type="button" onClick={() => file.current?.click()}>{t('importFile')}</button>
          <span className="spacer" />
          <button type="button" onClick={onClose}>{t('close')}</button>
        </footer>
      </div>
    </div>
  );
}

interface SaveProps {
  t: T;
  defaultName: string;
  /** The saved recipe this one was opened from, if any. */
  existing?: { id: string; name: string };
  onCancel: () => void;
  onSave: (name: string, asNew: boolean) => void | Promise<void>;
}

export function SaveDialog({ t, defaultName, existing, onCancel, onSave }: SaveProps) {
  const [name, setName] = useState(existing?.name ?? defaultName);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(false);
  const save = async (asNew: boolean) => {
    setBusy(true);
    setError(false);
    try {
      await onSave(name.trim() || defaultName, asNew);
    } catch {
      setError(true);
      setBusy(false);
    }
  };
  return (
    <div className="overlay" role="dialog" aria-modal="true" aria-label={t('saveRecipe')} onClick={(e) => e.target === e.currentTarget && onCancel()}>
      <div className="dialog small">
        <header className="dialog-head">
          <h2>{t('saveRecipe')}</h2>
        </header>
        <div className="dialog-body">
          <label className="frow name">
            <span className="cpick-label">{t('recipeName')}</span>
            <input type="text" value={name} autoFocus onChange={(e) => setName(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && save(!existing)} />
          </label>
          {error && <p className="callout warn">{t('storageError')}</p>}
        </div>
        <footer className="dialog-foot">
          <button type="button" onClick={onCancel}>{t('cancel')}</button>
          <span className="spacer" />
          {existing ? (
            <>
              <button type="button" disabled={busy} onClick={() => save(true)}>{t('saveAsNew')}</button>
              <button type="button" className="primary" disabled={busy} onClick={() => save(false)}>{t('updateExisting', { name: existing.name })}</button>
            </>
          ) : (
            <button type="button" className="primary" disabled={busy} onClick={() => save(true)}>{t('saveRecipe')}</button>
          )}
        </footer>
      </div>
    </div>
  );
}
