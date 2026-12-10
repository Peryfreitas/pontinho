/** Scores the body plans for a picture's CLIP embedding (see prompts.ts). */
import type { BodyPlan } from '@pontinho/engine';
import { PROMPTS } from './prompts';
import type { KindScores } from './catalog';
import table from './kinds.json';

/** The prompts' text embeddings, unit length, as 16-bit integers (×32767), base64. */
const T = table as { dims: number; n: number; data: string };
let vectors: Float32Array[] | null = null;
function decode(): Float32Array[] {
  const bin = atob(T.data);
  const v = new Int16Array(T.dims * T.n);
  for (let i = 0; i < v.length; i++) v[i] = (bin.charCodeAt(2 * i) | (bin.charCodeAt(2 * i + 1) << 8)) << 16 >> 16;
  return Array.from({ length: T.n }, (_, k) => Float32Array.from(v.subarray(k * T.dims, (k + 1) * T.dims), (x) => x / 32767));
}

/** CLIP's own temperature (logit scale 100): a softmax over each plan's best prompt. */
export function scoreKinds(image: number[]): KindScores {
  vectors ??= decode();
  const len = Math.hypot(...image) || 1;
  const best = new Map<BodyPlan, number>();
  PROMPTS.forEach(([plan], k) => {
    let dot = 0;
    for (let i = 0; i < image.length; i++) dot += (image[i] / len) * vectors![k][i];
    best.set(plan, Math.max(best.get(plan) ?? -1, dot));
  });
  const logits = [...best].map(([plan, s]) => ({ plan, l: 100 * s }));
  const top = Math.max(...logits.map((x) => x.l));
  const sum = logits.reduce((s, x) => s + Math.exp(x.l - top), 0);
  return logits.map(({ plan, l }) => ({ plan, p: Math.exp(l - top) / sum })).sort((a, b) => b.p - a.p);
}
