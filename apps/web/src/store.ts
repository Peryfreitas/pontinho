/**
 * Saved recipes, on the device only (IndexedDB), plus a file format to move them between devices or keep a backup.
 *
 * File format: a `.pontinho.json` file, UTF-8 JSON:
 *   { format: "pontinho-recipe", version: 1, savedAt, app, name, project, picture?, snapshot, progress }
 * - `project` holds what she chose (character, colours, parts, size, yarn, hook, stitch…), so the recipe can be
 *   made again and edited;
 * - `snapshot` is the recipe exactly as it was when saved (language-neutral), so a newer app version never changes
 *   numbers under her needle: the app shows the saved one and says when the new version would differ;
 * - `progress` holds the rounds she ticked; `picture` the scaled-down picture and her cut-out.
 */
import type { CharacterSpec, Output, PaletteColor, PartRequest, StitchStyle, YarnClass } from '@pontinho/engine';
import type { SavedPicture } from './picture/toSpec';

export interface Settings {
  mode: 'whole_character' | 'my_base' | 'standalone';
  heightCm: number;
  yarn: YarnClass;
  hookMm: number;
  stitch: StitchStyle;
  proportions: 'chibi' | 'classic';
  /** Her own measured gauge for this stitch, yarn and hook, when she measured a sample. */
  rowCm?: number;
  stitchCm?: number;
}

export interface ProjectInput {
  character: CharacterSpec;
  palette: PaletteColor[];
  selection: PartRequest[];
  settings: Settings;
}

export interface SavedRecipe {
  format: 'pontinho-recipe';
  version: 1;
  id: string;
  name: string;
  savedAt: string;
  app: string;
  project: ProjectInput;
  picture?: SavedPicture;
  snapshot: Output;
  progress: string[];
}

export const APP_VERSION = '0.2.0';
const DB = 'pontinho';
const RECIPES = 'recipes';
const KV = 'kv';

let dbp: Promise<IDBDatabase> | undefined;
function db(): Promise<IDBDatabase> {
  dbp ??= new Promise((resolve, reject) => {
    const req = indexedDB.open(DB, 1);
    req.onupgradeneeded = () => {
      const d = req.result;
      if (!d.objectStoreNames.contains(RECIPES)) d.createObjectStore(RECIPES, { keyPath: 'id' });
      if (!d.objectStoreNames.contains(KV)) d.createObjectStore(KV);
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
  return dbp;
}

async function run<T>(store: string, mode: IDBTransactionMode, f: (s: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  const d = await db();
  return new Promise((resolve, reject) => {
    const tx = d.transaction(store, mode);
    const req = f(tx.objectStore(store));
    tx.oncomplete = () => resolve(req.result);
    tx.onerror = () => reject(tx.error ?? req.error);
    tx.onabort = () => reject(tx.error ?? new Error('aborted'));
  });
}

export async function listRecipes(): Promise<SavedRecipe[]> {
  const all = await run<SavedRecipe[]>(RECIPES, 'readonly', (s) => s.getAll());
  return all.sort((a, b) => b.savedAt.localeCompare(a.savedAt));
}
export const putRecipe = (r: SavedRecipe) => run(RECIPES, 'readwrite', (s) => s.put(r));
export const deleteRecipe = (id: string) => run(RECIPES, 'readwrite', (s) => s.delete(id));
/** Keeps a saved recipe's ticked rounds up to date as she crochets (nothing else in it changes). */
export async function saveProgress(id: string, progress: string[]): Promise<void> {
  const d = await db();
  await new Promise<void>((resolve, reject) => {
    const tx = d.transaction(RECIPES, 'readwrite');
    const s = tx.objectStore(RECIPES);
    const req = s.get(id);
    req.onsuccess = () => {
      const r = req.result as SavedRecipe | undefined;
      if (r && JSON.stringify(r.progress) !== JSON.stringify(progress)) s.put({ ...r, progress });
    };
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

/** Small key–value store for the picture she is working on (too big for localStorage on some phones). */
export const kvGet = <T>(key: string) => run<T | undefined>(KV, 'readonly', (s) => s.get(key) as IDBRequest<T | undefined>);
export const kvSet = (key: string, value: unknown) => run(KV, 'readwrite', (s) => s.put(value, key));
export const kvDelete = (key: string) => run(KV, 'readwrite', (s) => s.delete(key));

export function newId(): string {
  return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
}

/** File name for an exported recipe. */
export function fileName(r: SavedRecipe): string {
  const slug = r.name
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '');
  return `${slug || 'receita'}.pontinho.json`;
}

export function exportRecipe(r: SavedRecipe) {
  const blob = new Blob([JSON.stringify(r, null, 1)], { type: 'application/json' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = fileName(r);
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}

/** Reads a file she picked. Throws a short reason when it is not a Pontinho recipe. */
export function parseRecipe(text: string): SavedRecipe {
  let r: unknown;
  try {
    r = JSON.parse(text);
  } catch {
    throw new Error('not_json');
  }
  const x = r as Partial<SavedRecipe>;
  if (!x || x.format !== 'pontinho-recipe') throw new Error('not_pontinho');
  if (x.version !== 1) throw new Error('newer_version');
  if (!x.project?.character || !x.project.palette || !x.project.selection || !x.project.settings || !x.snapshot) throw new Error('incomplete');
  return { ...(x as SavedRecipe), progress: Array.isArray(x.progress) ? x.progress : [] };
}
