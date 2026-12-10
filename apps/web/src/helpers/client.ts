/**
 * The page's side of the on-device helpers: which are on this device, installing and removing them, and running
 * them in their worker. Nothing here is loaded until she uses a helper.
 */
import ortMjs from 'onnxruntime-web/ort-wasm-simd-threaded.mjs?url';
import ortWasm from 'onnxruntime-web/ort-wasm-simd-threaded.wasm?url';
import workerUrl from './worker.ts?worker&url';
import { CACHE_NAME, fileUrl, HELPER_IDS, HELPERS, type HelperId, type KindScores } from './catalog';

/** The engine's two files, as the worker asks for them (and the helpers' cache keeps them). */
const ENGINE = [ortMjs, ortWasm].map((u) => new URL(u, location.href).href);

type Img = { width: number; height: number; data: Uint8Array | Uint8ClampedArray };
type Pending = { resolve: (v: unknown) => void; reject: (e: Error) => void; progress?: (f: number) => void };

let worker: Worker | null = null;
let seq = 0;
const pending = new Map<number, Pending>();

function getWorker(): Worker {
  if (worker) return worker;
  worker = new Worker(workerUrl, { type: 'module' });
  worker.onmessage = (e: MessageEvent<{ id: number; ok?: boolean; result?: unknown; error?: string; progress?: number }>) => {
    const p = pending.get(e.data.id);
    if (!p) return;
    if (e.data.progress !== undefined) return p.progress?.(Math.min(1, e.data.progress));
    pending.delete(e.data.id);
    if (e.data.ok) p.resolve(e.data.result);
    else p.reject(new Error(e.data.error));
  };
  worker.onerror = (e) => {
    for (const p of pending.values()) p.reject(new Error(e.message || 'worker'));
    pending.clear();
    worker = null;
  };
  return worker;
}

function call<T>(msg: Record<string, unknown>, progress?: (f: number) => void): Promise<T> {
  const id = ++seq;
  return new Promise<T>((resolve, reject) => {
    pending.set(id, { resolve: resolve as (v: unknown) => void, reject, progress });
    getWorker().postMessage({ ...msg, id });
  });
}

/** Which helpers are on this device: all their files are kept, and this version's engine. */
export async function installed(): Promise<Record<HelperId, boolean>> {
  const out = { cutout: false, trace: false, kind: false };
  if (typeof caches === 'undefined' || !(await caches.has(CACHE_NAME))) return out;
  const cache = await caches.open(CACHE_NAME);
  // An engine from an older version of the app (its files' names changed): not needed any more.
  for (const k of await cache.keys()) if (new URL(k.url).origin === location.origin && !ENGINE.includes(k.url)) await cache.delete(k);
  const engine = (await Promise.all(ENGINE.map((u) => cache.match(u)))).every(Boolean);
  for (const h of HELPER_IDS) out[h] = engine && (await Promise.all(HELPERS[h].files.map((f) => cache.match(fileUrl(HELPERS[h].repo, f))))).every(Boolean);
  return out;
}

/**
 * With a helper on the device, fetches this version's helper script, so the app's offline copy has it (a new version
 * of the app has a new script; she may use a helper offline before she uses one online).
 */
export function warm(): void {
  fetch(workerUrl).catch(() => undefined);
}

/** Downloads a helper (and the engine, with the first one); `progress` goes from 0 to 1. */
export async function install(h: HelperId, progress?: (f: number) => void): Promise<void> {
  // Ask the browser to keep the download when space runs low.
  await navigator.storage?.persist?.().catch(() => false);
  await call({ op: 'install', helper: h }, progress);
}

/** Removes a helper; with the last one, the engine too. */
export async function remove(h: HelperId): Promise<void> {
  worker?.terminate();
  worker = null;
  const cache = await caches.open(CACHE_NAME);
  for (const f of HELPERS[h].files) await cache.delete(fileUrl(HELPERS[h].repo, f));
  const left = await installed();
  if (!HELPER_IDS.some((x) => left[x])) await caches.delete(CACHE_NAME);
}

const plain = (img: Img): Img => ({ width: img.width, height: img.height, data: img.data });

/** The model's matte: 0–255 per pixel, how sure it is that the pixel is the character. */
export const matte = (img: Img) => call<Uint8Array>({ op: 'cutout', img: plain(img) });
/** The character's outline: 1 = the character, one byte per pixel. */
export async function cutout(img: Img, threshold = 128): Promise<Uint8Array> {
  const m = await matte(img);
  for (let p = 0; p < m.length; p++) m[p] = m[p] >= threshold ? 1 : 0;
  return m;
}
/** Prepares a picture for taps (the slow part, once per picture). */
export const embed = (img: Img) => call<void>({ op: 'embed', img: plain(img) });
/** The part under a tap on the embedded picture: three guesses, small to whole, each with its expected overlap. */
export const tapAt = (x: number, y: number) => call<{ score: number; mask: Uint8Array }[]>({ op: 'tap', x, y });
/** The body plans, likeliest first. */
export const kindOf = (img: Img) => call<KindScores>({ op: 'kind', img: plain(img) });
