// Computes the text embeddings of the "What is it?" prompts (src/helpers/prompts.ts) with CLIP's text half, once, on
// the developer's machine, so the phone downloads only the image half. Run: node apps/web/scripts/kind-prompts.mjs
import { AutoTokenizer, CLIPTextModelWithProjection, env } from '@huggingface/transformers';
import { readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

// A short cache path: deep project folders pass Windows' path limit.
env.cacheDir = process.env.HF_CACHE ?? join(tmpdir(), 'pontinho-hf');

const here = new URL('../src/helpers/', import.meta.url);
const src = readFileSync(new URL('prompts.ts', here), 'utf8');
const prompts = [...src.matchAll(/\['\w+', '([^']+)'\]/g)].map((m) => m[1]);
const repo = 'Xenova/clip-vit-base-patch32';
const tokenizer = await AutoTokenizer.from_pretrained(repo);
const model = await CLIPTextModelWithProjection.from_pretrained(repo, { dtype: 'fp32' });
const { text_embeds } = await model(tokenizer(prompts, { padding: true, truncation: true }));
const [n, dims] = text_embeds.dims;
const v = new Int16Array(n * dims);
for (let k = 0; k < n; k++) {
  const row = text_embeds.data.slice(k * dims, (k + 1) * dims);
  const len = Math.hypot(...row);
  for (let i = 0; i < dims; i++) v[k * dims + i] = Math.round((row[i] / len) * 32767);
}
writeFileSync(new URL('kinds.json', here), JSON.stringify({ model: repo, dims, n, data: Buffer.from(v.buffer).toString('base64') }) + '\n');
console.log(`${n} prompts, ${dims} dims`);
