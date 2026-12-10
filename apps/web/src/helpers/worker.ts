/**
 * Runs the on-device helpers off the page's thread (a model takes seconds on a phone). Messages: install a helper
 * (download it, with progress), cut out a picture, embed a picture then trace taps on it, and suggest a body plan.
 */
/// <reference lib="webworker" />
import { AutoModel, AutoProcessor, CLIPVisionModelWithProjection, env, RawImage, SamModel, Tensor } from '@huggingface/transformers';
import ortMjs from 'onnxruntime-web/ort-wasm-simd-threaded.mjs?url';
import ortWasm from 'onnxruntime-web/ort-wasm-simd-threaded.wasm?url';
import { CACHE_NAME, HELPERS, type HelperId } from './catalog';
import { scoreKinds } from './kinds';

env.allowLocalModels = false;
env.useBrowserCache = true;
env.cacheKey = CACHE_NAME;
// The engine comes with the app (no third-party CDN), on one thread: GitHub Pages can't enable shared memory.
const onnx = env.backends.onnx as { wasm?: { wasmPaths?: unknown; numThreads?: number; proxy?: boolean } };
if (onnx.wasm) {
  onnx.wasm.wasmPaths = { mjs: new URL(ortMjs, self.location.href).href, wasm: new URL(ortWasm, self.location.href).href };
  onnx.wasm.numThreads = 1;
}

type Img = { width: number; height: number; data: Uint8Array | Uint8ClampedArray };
type In =
  | { id: number; op: 'install'; helper: HelperId }
  | { id: number; op: 'cutout'; img: Img }
  | { id: number; op: 'embed'; img: Img }
  | { id: number; op: 'tap'; x: number; y: number }
  | { id: number; op: 'kind'; img: Img };

const OPTS = { dtype: 'q8' as const, device: 'wasm' as const };
const loaded: Partial<Record<HelperId, Promise<unknown>>> = {};

function progressFor(id: number, helper: HelperId) {
  const files: Record<string, { loaded: number; total: number }> = {};
  return (e: { status: string; file?: string; loaded?: number; total?: number }) => {
    if (e.status !== 'progress' || !e.file) return;
    files[e.file] = { loaded: e.loaded ?? 0, total: e.total ?? 0 };
    const all = Object.values(files);
    const total = Math.max(HELPERS[helper].mb * 1e6, all.reduce((s, f) => s + f.total, 0));
    (self as unknown as Worker).postMessage({ id, progress: all.reduce((s, f) => s + f.loaded, 0) / total });
  };
}

function load(helper: HelperId, id = 0) {
  const repo = HELPERS[helper].repo;
  const progress_callback = progressFor(id, helper);
  loaded[helper] ??= (async () => {
    // RMBG-1.4 is a custom model: loaded as in its model card, its 1024 × 1024 matte resized back afterwards.
    if (helper === 'cutout')
      return { model: await AutoModel.from_pretrained(repo, { ...OPTS, progress_callback, config: { model_type: 'custom' } as never }), processor: await AutoProcessor.from_pretrained(repo, {}) };
    if (helper === 'trace') return { model: await SamModel.from_pretrained(repo, { ...OPTS, progress_callback }), processor: await AutoProcessor.from_pretrained(repo, {}) };
    return { model: await CLIPVisionModelWithProjection.from_pretrained(repo, { ...OPTS, progress_callback }), processor: await AutoProcessor.from_pretrained(repo, {}) };
  })().catch((err) => {
    delete loaded[helper];
    throw err;
  });
  return loaded[helper]!;
}

const raw = (img: Img) => new RawImage(new Uint8ClampedArray(img.data), img.width, img.height, 4).rgb();

// The picture being traced: its embeddings, computed once, and the sizes the processor scaled it by.
let traced: { emb: Record<string, Tensor>; inputs: { original_sizes: number[][]; reshaped_input_sizes: number[][] } } | null = null;

async function handle(msg: In): Promise<{ result?: unknown; transfer?: Transferable[] }> {
  if (msg.op === 'install') {
    await load(msg.helper, msg.id);
    return {};
  }
  if (msg.op === 'cutout') {
    const { model, processor } = (await load('cutout')) as { model: (i: Record<string, Tensor>) => Promise<{ output: Tensor }>; processor: (i: RawImage) => Promise<{ pixel_values: Tensor }> };
    const { pixel_values } = await processor(raw(msg.img));
    const { output } = await model({ input: pixel_values });
    const matte = await RawImage.fromTensor((output as unknown as Record<number, Tensor>)[0].mul(255).to('uint8')).resize(msg.img.width, msg.img.height);
    // The matte, 0–255: how sure the model is that each pixel is the character.
    const out = new Uint8Array(msg.img.width * msg.img.height);
    for (let p = 0; p < out.length; p++) out[p] = matte.data[p * matte.channels];
    return { result: out, transfer: [out.buffer] };
  }
  if (msg.op === 'embed') {
    const { model, processor } = (await load('trace')) as { model: SamModel; processor: (i: RawImage) => Promise<Record<string, unknown>> };
    const inputs = (await processor(raw(msg.img))) as typeof traced extends null ? never : Record<string, unknown> & { original_sizes: number[][]; reshaped_input_sizes: number[][] };
    traced = { emb: (await model.get_image_embeddings(inputs as never)) as Record<string, Tensor>, inputs };
    return {};
  }
  if (msg.op === 'tap') {
    if (!traced) throw new Error('no picture');
    const { model, processor } = (await load('trace')) as { model: SamModel; processor: { post_process_masks: (...a: unknown[]) => Promise<Tensor[]> } };
    const [h, w] = traced.inputs.reshaped_input_sizes[0];
    const [oh, ow] = traced.inputs.original_sizes[0];
    const input_points = new Tensor('float32', [(msg.x / ow) * w, (msg.y / oh) * h], [1, 1, 1, 2]);
    const input_labels = new Tensor('int64', [1n], [1, 1, 1]);
    const out = (await model({ ...traced.emb, input_points, input_labels } as never)) as { pred_masks: Tensor; iou_scores: Tensor };
    const masks = await processor.post_process_masks(out.pred_masks, traced.inputs.original_sizes, traced.inputs.reshaped_input_sizes);
    // Three guesses (a small part, a bigger one, the whole); each with its expected overlap.
    const scores = Array.from(out.iou_scores.data as Float32Array);
    const all = masks[0].data as Uint8Array | boolean[];
    const n = ow * oh;
    const guesses = scores.map((s, k) => {
      const m = new Uint8Array(n);
      for (let p = 0; p < n; p++) m[p] = all[k * n + p] ? 1 : 0;
      return { score: s, mask: m };
    });
    return { result: guesses, transfer: guesses.map((g) => g.mask.buffer) };
  }
  const { model, processor } = (await load('kind')) as { model: CLIPVisionModelWithProjection; processor: (i: RawImage) => Promise<Record<string, unknown>> };
  const { image_embeds } = (await model(await processor(raw(msg.img)))) as { image_embeds: Tensor };
  return { result: scoreKinds(Array.from(image_embeds.data as Float32Array)) };
}

self.onmessage = async (e: MessageEvent<In>) => {
  const msg = e.data;
  try {
    const { result, transfer } = await handle(msg);
    (self as unknown as Worker).postMessage({ id: msg.id, ok: true, result }, transfer ?? []);
  } catch (err) {
    (self as unknown as Worker).postMessage({ id: msg.id, ok: false, error: String((err as Error)?.message ?? err) });
  }
};
