/**
 * Picture scorecard. Renders every test scene the way a user would send it (JPEG or PNG), loads it with the app's own
 * loader, runs the app's cut-out and analysis, and scores the result against the scene's known answer (score.ts).
 * Open /bench/?run on the dev server (npm run dev). Results and overlay pictures go to bench/out/ (git-ignored);
 * ?run&save=baseline also stores the scores as bench/baseline.json, which later runs are compared with.
 * ?run&only=id,id runs some scenes; ?preview shows the drawings.
 */
import { defaultExtra } from '@pontinho/engine';
import { autoMask, erode, frameMask, hexToLab, shapeClues, toLab, type Img, type Mask } from '../src/picture/analyze';
import { loadPicture } from '../src/picture/load';
import { measurePart, partPixels, tracePart } from '../src/picture/parts';
import { analyse, specFromAnalysis } from '../src/picture/toSpec';
import { TAPS } from './taps';
import { SCENES as SCENES1, type Part, type Scene, type Style } from './scenes';
import { SCENES2 } from './scenes2';
import { changes, scoreScene, totals, type SceneResult, type SceneScore } from './score';
import { previewViews, runViews, type ViewResult } from './views';
const SCENES = [...SCENES1, ...SCENES2];

const SINK = '/__bench';
const W = 600, H = 800;
const log = (s: string) => ((document.getElementById('log') as HTMLElement).textContent += s + '\n');

// ─── Drawing ───────────────────────────────────────────────────────────────────────────────────────
const darker = (hex: string, k = 0.72) => {
  const n = parseInt(hex.slice(1), 16);
  const c = [(n >> 16) & 255, (n >> 8) & 255, n & 255].map((v) => Math.round(v * k));
  return '#' + c.map((v) => v.toString(16).padStart(2, '0')).join('');
};
const clipSafe = (s: string) => s.replace(/fill-rule="evenodd"/g, 'fill-rule="evenodd" clip-rule="evenodd"');

function partSvg(p: Part, i: number, style: Style, silhouette: boolean): string {
  const stroke = style.outline ? ' stroke-width="5" stroke-linejoin="round"' : '';
  if (silhouette) return `<g fill="#000"${style.outline ? ' stroke="#000"' + stroke : ''}>${p.shapes}</g>`;
  let out = '';
  if (style.shade === 'cel') {
    out += `<clipPath id="c${i}">${clipSafe(p.shapes)}</clipPath><g fill="${darker(p.color)}">${p.shapes}</g>`;
    out += `<g clip-path="url(#c${i})"><g fill="${p.color}" transform="translate(-12,-10)">${p.shapes}</g></g>`;
  } else if (style.shade === 'soft') out += `<g fill="${p.color}">${p.shapes}</g><g fill="url(#soft)">${p.shapes}</g>`;
  else out += `<g fill="${p.color}">${p.shapes}</g>`;
  if (style.outline) out += `<g fill="none" stroke="#232323"${stroke}>${p.shapes}</g>`;
  return out;
}

function rnd(seed: number) {
  return () => ((seed = (seed * 1664525 + 1013904223) >>> 0) / 4294967296);
}

function bgSvg(sc: Scene): string {
  const bg = sc.bg;
  if (bg.type === 'none') return '';
  if (bg.type === 'solid') return `<rect width="${W}" height="${H}" fill="${bg.color}"/>`;
  if (bg.type === 'gradient') return `<linearGradient id="bgg" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${bg.from}"/><stop offset="1" stop-color="${bg.to}"/></linearGradient><rect width="${W}" height="${H}" fill="url(#bgg)"/>`;
  if (bg.type === 'photo')
    return `<radialGradient id="bgp" cx="0.5" cy="0.45" r="0.75"><stop offset="0" stop-color="#ece5da"/><stop offset="1" stop-color="#b3a897"/></radialGradient><rect width="${W}" height="${H}" fill="url(#bgp)"/><rect y="600" width="${W}" height="200" fill="#c9bba6" opacity="0.6"/>`;
  if (bg.type === 'floor') {
    let s = `<rect width="${W}" height="${H}" fill="#a8743f"/>`;
    for (let y = 0; y < H; y += 70) s += `<rect y="${y}" width="${W}" height="3" fill="#7c5228"/><rect x="${(y * 7) % 500}" y="${y}" width="3" height="70" fill="#7c5228"/>`;
    return s;
  }
  // A room: striped wallpaper, a window, a framed picture, a plant and a wooden floor.
  const r = rnd(11);
  let s = `<rect width="${W}" height="${H}" fill="#f2e3c6"/>`;
  for (let x = 0; x < W; x += 44) s += `<rect x="${x}" width="22" height="560" fill="#dccaa6"/>`;
  s += `<rect y="560" width="${W}" height="240" fill="#8b5a3c"/>`;
  for (let y = 600; y < H; y += 48) s += `<rect y="${y}" width="${W}" height="3" fill="#6b4029"/>`;
  s += `<rect x="420" y="60" width="150" height="200" fill="#9fd3ef" stroke="#ffffff" stroke-width="12"/><rect x="40" y="110" width="110" height="140" fill="#e0603a" stroke="#4a2e1f" stroke-width="10"/>`;
  s += `<path d="M60,560 L120,560 L110,640 L70,640 Z" fill="#c8643c"/>`;
  for (let k = 0; k < 7; k++) s += `<ellipse cx="${90 + (r() - 0.5) * 60}" cy="${470 + r() * 80}" rx="14" ry="44" fill="#2f8f46" transform="rotate(${(r() - 0.5) * 80} 90 540)"/>`;
  for (let k = 0; k < 14; k++) s += `<circle cx="${r() * W}" cy="${600 + r() * 200}" r="${6 + r() * 18}" fill="${['#e9c46a', '#2a9d8f', '#e76f51', '#264653'][k % 4]}"/>`;
  return s;
}

const DEFS = `<radialGradient id="soft" cx="0.35" cy="0.3" r="0.85"><stop offset="0" stop-color="#fff" stop-opacity="0.3"/><stop offset="0.45" stop-color="#fff" stop-opacity="0"/><stop offset="0.75" stop-color="#000" stop-opacity="0.06"/><stop offset="1" stop-color="#000" stop-opacity="0.32"/></radialGradient><filter id="blur10"><feGaussianBlur stdDeviation="10"/></filter>`;

/** The scene as SVG; `only` = draw just that part as a black silhouette (for the answer key); -1 = all parts as one. */
function sceneSvg(sc: Scene, only?: number): string {
  const places = sc.place ?? [{ s: 1, tx: 0, ty: 0 }];
  let body = '';
  for (const [k, pl] of places.entries()) {
    let g = '';
    if (only === undefined && sc.bg.type === 'photo') g += `<ellipse cx="300" cy="712" rx="175" ry="30" fill="#000" opacity="0.3" filter="url(#blur10)"/>`;
    sc.parts.forEach((p, i) => {
      if (only === undefined) g += partSvg(p, i + k * 100, sc.style, false);
      else if (only === -1 || only === i) g += partSvg(p, i, sc.style, true);
    });
    body += `<g transform="translate(${pl.tx},${pl.ty}) scale(${pl.s})${pl.rot ? ` rotate(${pl.rot} 300 400)` : ''}">${g}</g>`;
  }
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}"><defs>${DEFS}</defs>${only === undefined ? bgSvg(sc) : ''}${body}</svg>`;
}

async function svgImage(svg: string): Promise<HTMLImageElement> {
  const im = new Image();
  im.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg);
  await im.decode();
  return im;
}

async function alphaMask(svg: string, w: number, h: number): Promise<Uint8Array> {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d', { willReadFrequently: true })!;
  ctx.drawImage(await svgImage(svg), 0, 0, w, h);
  const d = ctx.getImageData(0, 0, w, h).data;
  const m = new Uint8Array(w * h);
  for (let i = 0; i < w * h; i++) m[i] = d[i * 4 + 3] >= 128 ? 1 : 0;
  return m;
}

/** The picture file she would upload. */
async function renderFile(sc: Scene): Promise<Blob> {
  const c = document.createElement('canvas');
  c.width = W;
  c.height = H;
  const ctx = c.getContext('2d', { willReadFrequently: true })!;
  ctx.drawImage(await svgImage(sceneSvg(sc)), 0, 0);
  if (sc.style.knit || sc.style.photo) {
    const im = ctx.getImageData(0, 0, W, H);
    const d = im.data;
    const r = rnd(5);
    const gauss = () => Math.sqrt(-2 * Math.log(r() + 1e-9)) * Math.cos(2 * Math.PI * r());
    const fig = sc.style.knit ? await alphaMask(sceneSvg(sc, -1), W, H) : null;
    for (let y = 0; y < H; y++)
      for (let x = 0; x < W; x++) {
        const i = y * W + x;
        let f = 1;
        // Crochet: rows of small Vs, each stitch a little brighter in its middle, plus yarn fuzz.
        if (fig && fig[i]) f *= 0.84 + 0.16 * (0.5 + 0.5 * Math.sin((2 * Math.PI * x) / 9 + (Math.abs((y % 10) - 5) / 5) * Math.PI)) + 0.04 * gauss();
        if (sc.style.photo) {
          const dx = (x - W / 2) / (W / 2), dy = (y - H / 2) / (H / 2);
          f *= 1 - 0.22 * (dx * dx + dy * dy) / 2;
        }
        for (let k = 0; k < 3; k++) d[i * 4 + k] = Math.max(0, Math.min(255, d[i * 4 + k] * f + (sc.style.photo ? 5 * gauss() : 0)));
      }
    ctx.putImageData(im, 0, 0);
    if (sc.style.photo) {
      const b = document.createElement('canvas');
      b.width = W;
      b.height = H;
      const bctx = b.getContext('2d')!;
      bctx.filter = 'blur(0.8px)';
      bctx.drawImage(c, 0, 0);
      ctx.clearRect(0, 0, W, H);
      ctx.drawImage(b, 0, 0);
    }
  }
  const type = sc.bg.type === 'none' ? 'image/png' : 'image/jpeg';
  return new Promise((ok) => c.toBlob((b) => ok(b!), type, sc.style.photo ? 0.72 : 0.9));
}

// ─── Scoring ───────────────────────────────────────────────────────────────────────────────────────
function iou(a: Mask, b: Uint8Array): number {
  let i = 0, u = 0;
  for (let p = 0; p < a.length; p++) {
    if (a[p] && b[p]) i++;
    if (a[p] || b[p]) u++;
  }
  return u ? i / u : 0;
}
function bbox(m: Uint8Array, w: number, h: number) {
  let x0 = w, y0 = h, x1 = -1, y1 = -1;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (m[y * w + x]) (x0 = Math.min(x0, x)), (x1 = Math.max(x1, x)), (y0 = Math.min(y0, y)), (y1 = Math.max(y1, y));
  return { x0, y0, x1, y1 };
}
const dE = (a: string, b: string) => {
  const A = hexToLab(a), B = hexToLab(b);
  return Math.hypot(A[0] - B[0], A[1] - B[1], A[2] - B[2]);
};

async function overlay(img: Img, pred: Mask, gt: Uint8Array | null, lines: { y: number; color: string }[], name: string) {
  const { width: w, height: h, data } = img;
  const c = document.createElement('canvas');
  c.width = 2 * w + 8;
  c.height = h;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#fff';
  ctx.fillRect(0, 0, c.width, c.height);
  const a = ctx.createImageData(w, h), b = ctx.createImageData(w, h);
  for (let i = 0; i < w * h; i++) {
    const al = data[i * 4 + 3] / 255;
    const px = [0, 1, 2].map((k) => data[i * 4 + k] * al + 255 * (1 - al));
    const g = gt ? gt[i] : pred[i];
    let q: number[];
    if (pred[i] && g) q = px;
    else if (pred[i]) q = px.map((v, k) => v * 0.35 + [0, 110, 255][k] * 0.65); // kept, but not the character
    else if (g) q = px.map((v, k) => v * 0.3 + [235, 30, 30][k] * 0.7); // the character, lost
    else q = px.map((v, k) => [244, 239, 233][k] + (v - [244, 239, 233][k]) * 0.15);
    for (let k = 0; k < 3; k++) (a.data[i * 4 + k] = px[k]), (b.data[i * 4 + k] = q[k]);
    a.data[i * 4 + 3] = b.data[i * 4 + 3] = 255;
  }
  ctx.putImageData(a, 0, 0);
  ctx.putImageData(b, w + 8, 0);
  ctx.lineWidth = 2;
  for (const l of lines) {
    ctx.strokeStyle = l.color;
    ctx.beginPath();
    ctx.moveTo(w + 8, l.y + 0.5);
    ctx.lineTo(2 * w + 8, l.y + 0.5);
    ctx.stroke();
  }
  const blob = await new Promise<Blob>((ok) => c.toBlob((x) => ok(x!), 'image/jpeg', 0.8));
  await fetch(`${SINK}/save/${name}`, { method: 'POST', body: blob });
}

const ROLES = ['hair', 'skin', 'top', 'bottom', 'legs', 'shoes'] as const;

/** The pixel deepest inside a part (farthest from its edge): where a finger would tap it. */
function innermost(part: Uint8Array, w: number, h: number): number {
  const d = new Int32Array(w * h).fill(-1);
  const queue: number[] = [];
  for (let p = 0; p < w * h; p++) if (!part[p]) (d[p] = 0), queue.push(p);
  let best = -1;
  for (let i = 0; i < queue.length; i++) {
    const p = queue[i], x = p % w, y = (p / w) | 0;
    for (const q of [x > 0 ? p - 1 : -1, x < w - 1 ? p + 1 : -1, y > 0 ? p - w : -1, y < h - 1 ? p + w : -1])
      if (q >= 0 && d[q] < 0) (d[q] = d[p] + 1), queue.push(q), (best = q);
  }
  return best;
}

/** The connected piece of `part` that contains `seed` (one horn of a pair). */
function pieceAt(part: Uint8Array, w: number, h: number, seed: number): Uint8Array {
  const out = new Uint8Array(w * h);
  const stack = [seed];
  out[seed] = 1;
  while (stack.length) {
    const p = stack.pop()!, x = p % w, y = (p / w) | 0;
    for (const q of [x > 0 ? p - 1 : -1, x < w - 1 ? p + 1 : -1, y > 0 ? p - w : -1, y < h - 1 ? p + w : -1]) if (q >= 0 && part[q] && !out[q]) (out[q] = 1), stack.push(q);
  }
  return out;
}

/** Where a finger taps a scene's part (its innermost point), and the answer: the one shape tapped, and its inside. */
async function tapAnswer(sc: Scene, label: Int16Array, w: number, h: number, i: number) {
    const truthAll = new Uint8Array(w * h);
    for (let p = 0; p < w * h; p++) truthAll[p] = label[p] === i ? 1 : 0;
    const at = innermost(truthAll, w, h);
    // The answer is the one shape tapped (one horn of a pair, even when the two overlap), where it shows. Parts drawn
    // as a chain of many small shapes (a whip, a tube) are one piece.
    let truth = pieceAt(truthAll, w, h, at);
    const els = sc.parts[i].shapes.match(/<[^>]+\/>/g) ?? [];
    const alone = (shapes: string) => alphaMask(sceneSvg({ ...sc, parts: sc.parts.map((p, k) => (k === i ? { ...p, shapes } : p)) }, i), w, h);
    const few = els.length <= 4 ? els : [];
    for (let j = few.length - 1; j >= 0; j--) {
      const one = await alone(few[j]);
      if (!one[at]) continue;
      // The shapes drawn after it of the same part cover it.
      const above = j < few.length - 1 ? await alone(few.slice(j + 1).join('')) : null;
      truth = truth.map((v, p) => (v && one[p] && !above?.[p] ? 1 : 0));
      break;
    }
    // Its outline belongs to it in the answer key, but a fill stops at the outline (about 2 px here): the inside is
    // what must be found.
    let core = erode(truth, w, h, 2);
    let coreN = 0, truthN = 0;
    for (let p = 0; p < w * h; p++) (coreN += core[p]), (truthN += truth[p]);
    if (coreN < 0.15 * truthN) (core = erode(truth, w, h, 1)), (coreN = core.reduce((s, v) => s + v, 0));
    return { at, truth, core, coreN };
}

async function runScene(sc: Scene) {
  const file = await renderFile(sc);
  const { img } = await loadPicture(file);
  const { width: w, height: h } = img;
  // The answer key, at the analysis size: which part each pixel belongs to.
  const label = new Int16Array(w * h).fill(-1);
  for (let i = 0; i < sc.parts.length; i++) {
    const m = await alphaMask(sceneSvg(sc, i), w, h);
    for (let p = 0; p < w * h; p++) if (m[p]) label[p] = i;
  }
  const gt = new Uint8Array(w * h);
  for (let p = 0; p < w * h; p++) gt[p] = label[p] >= 0 ? 1 : 0;
  const gb = bbox(gt, w, h);

  const t0 = performance.now();
  const lab = toLab(img);
  const auto = autoMask(img, lab);
  const t1 = performance.now();
  const pad = Math.round(0.04 * Math.max(w, h));
  const fr = { x0: Math.max(0, gb.x0 - pad), y0: Math.max(0, gb.y0 - pad), x1: Math.min(w - 1, gb.x1 + pad), y1: Math.min(h - 1, gb.y1 + pad) };
  const fm = frameMask(lab, w, h, fr);
  const t2 = performance.now();
  const iouAuto = auto.method === 'none' ? 0 : iou(auto.mask, gt);
  const iouFrame = iou(fm, gt);
  const useFrame = auto.method === 'none' || iouFrame > iouAuto + 0.02;
  const mask = useFrame ? fm : auto.mask;
  const a = analyse(img, lab, mask, {});
  const t3 = performance.now();
  const spec = a ? specFromAnalysis(a, 20, { pt: sc.title, en: sc.title }) : null;

  // Parts: how much of each was kept by the cut-out.
  const parts = sc.parts.map((p, i) => {
    let n = 0, kept = 0;
    for (let q = 0; q < w * h; q++) if (label[q] === i) (n++, mask[q] && kept++);
    return { name: p.name, kind: p.kind, visible: n, kept: n ? kept / n : null };
  });
  const extras = sc.parts.flatMap((p, i) => (p.extra ? [{ label: p.extra.label, field: p.extra.field, kept: parts[i].kept, described: spec && p.extra.check ? p.extra.check(spec) : false }] : []));

  // Structure against the known answer.
  const place = sc.place?.length === 1 ? sc.place[0] : { s: 1, tx: 0, ty: 0 };
  const toImg = (y: number) => ((place.ty + place.s * y) * h) / H;
  const charH = gb.y1 - gb.y0 + 1;
  let structure: Record<string, unknown> | null = null;
  if (a && sc.gt && (sc.place?.length ?? 1) === 1) {
    const m = a.measures;
    structure = {
      neckErr: Math.abs(m.neck - toImg(sc.gt.neckY)) / charH,
      legs: sc.gt.legsY === null ? (m.legs === null ? 'ok' : 'false legs') : m.legs === null ? 'missed' : Math.abs(m.legs - toImg(sc.gt.legsY)) / charH,
      proportions: [m.proportions, sc.gt.proportions],
      headShape: [m.headShape, sc.gt.headShape],
      hairCm: [spec?.hair?.lengthCm ?? null, Math.round(sc.gt.hairBelow * 20 * 2) / 2],
      ratio: m.ratio,
    };
  }
  // Colours: each role's guess against the part that really has that role.
  const roles: Record<string, { got: string | null; want: string | null; dE: number | null; ok: boolean }> = {};
  if (a)
    for (const r of ROLES) {
      const want = sc.parts.find((p) => p.role === r)?.color ?? null;
      const gi = a.roles[r];
      const got = gi !== undefined ? a.swatches[gi].hex : null;
      const d = want && got ? dE(want, got) : null;
      roles[r] = { got, want, dE: d, ok: want === null ? got === null : d !== null && d < 15 };
    }
  // Tapping the scene's extra parts (item 4): the tap goes in the middle of the part, as a finger would.
  const px = partPixels(img);
  const taps = [];
  for (const t of TAPS[sc.id] ?? []) taps.push(...(await (async () => {
    const i = sc.parts.findIndex((p) => p.name === t.part);
    if (i < 0 || !a) return [];
    const { at, truth, core, coreN } = await tapAnswer(sc, label, w, h, i);
    const tr = tracePart(img, mask, at % w, (at / w) | 0, 1, px);
    let recall = 0, precision = 0;
    if (tr) {
      let hitCore = 0, hit = 0;
      for (let p = 0; p < w * h; p++) if (tr.region[p]) (truth[p] && hit++, core[p] && hitCore++);
      recall = coreN ? hitCore / coreN : 0;
      precision = hit / tr.area;
    }
    // A missed part's map, for looking at it: # both, c the inside the tap missed, o its outline missed, r traced
    // outside it, . the rest of the character.
    let map: string[] | null = null;
    if (!(tr && recall >= 0.85 && precision >= 0.85)) {
      let x0 = w, y0 = h, x1 = 0, y1 = 0;
      for (let p = 0; p < w * h; p++) if (truth[p] || tr?.region[p]) (x0 = Math.min(x0, p % w)), (x1 = Math.max(x1, p % w)), (y0 = Math.min(y0, (p / w) | 0)), (y1 = Math.max(y1, (p / w) | 0));
      map = [];
      for (let y = Math.max(0, y0 - 1); y <= Math.min(h - 1, y1 + 1); y++) {
        let row = '';
        for (let x = Math.max(0, x0 - 1); x <= Math.min(w - 1, x1 + 1); x++) {
          const p = y * w + x, r = tr?.region[p];
          row += p === at ? '*' : r && truth[p] ? '#' : core[p] ? 'c' : truth[p] ? 'o' : r ? 'r' : mask[p] ? '.' : ' ';
        }
        map.push(row);
      }
    }
    const current = defaultExtra(t.kind, 20, 'x', 'white');
    const r = tr ? measurePart(t.kind, img, mask, tr, a.measures, 20, current, 1, px) : null;
    // The same measures taken on the answer without the outer half of its outline (the shape as drawn): the length
    // and widest width the tap should give.
    const m = a.measures;
    const drawn = (sc.style.outline ? erode(truth, w, h, 1) : truth).map((v, p) => (v || core[p] ? 1 : 0));
    const ideal = tr ? measurePart(t.kind, img, mask, { ...tr, region: drawn, area: drawn.reduce((n, v) => n + v, 0) }, m, 20, current, 1, px).patch : null;
    const size = r && ideal ? { length: [r.patch.lengthCm, ideal.lengthCm], width: [r.patch.widthCm, ideal.widthCm] } : null;
    return [{
      part: t.part, kind: t.kind, traced: !!tr && recall >= 0.85 && precision >= 0.85, recall, precision, size,
      count: r ? [r.patch.count, t.count ?? null] : null,
      at: r && t.at ? [r.patch.at, t.at] : null,
      patch: r?.patch ?? null, hex: r?.hex ?? null, want: sc.parts[i].color, map,
    }];
  })()));
  const lines = a ? [{ y: a.measures.neck, color: '#16a34a' }, ...(a.measures.legs !== null ? [{ y: a.measures.legs, color: '#f59e0b' }] : [])] : [];
  await overlay(img, mask, gt, lines, `${sc.id}.jpg`);
  if (useFrame) await overlay(img, auto.mask, gt, [], `${sc.id}-auto.jpg`);
  const result = {
    id: sc.id, group: sc.group, title: sc.title, want: sc.want ?? null,
    cut: { method: auto.method, iouAuto, iouFrame, used: useFrame ? 'frame' : 'auto' },
    ms: { cut: t1 - t0, frame: t2 - t1, analyse: t3 - t2 },
    parts, extras, structure, roles, taps,
    skirt: { got: !!spec?.garments.some((g) => g.type === 'skirt'), want: sc.parts.some((p) => p.name === 'skirt') },
    warnings: a?.warnings?.map((x) => x.code) ?? [],
    clues: a ? { ...shapeClues(mask, w, h, a.measures), neckFound: a.measures.neckFound } : null,
    spec: spec && {
      template: spec.template, proportions: spec.proportions, headShape: spec.headShape,
      hair: spec.hair ? { color: a!.palette.find((x) => x.id === spec.hair!.color)?.hex ?? spec.hair.color, lengthCm: spec.hair.lengthCm } : null,
      garments: spec.garments.map((g) => g.type), headwear: spec.headwear.map((g) => g.type), accessories: spec.accessories.map((g) => g.type), face: spec.face,
      swatches: a!.swatches.map((s) => [s.hex, Math.round(s.share * 100)]),
    },
  };
  return result;
}

/** Real photos from a private folder (bench/local.json); nothing about them is stored in the repository. */
async function runPhoto(name: string, frames: Record<string, [number, number, number, number]>) {
  const blob = await (await fetch(`${SINK}/photo/${name}`)).blob();
  const { img } = await loadPicture(blob);
  const lab = toLab(img);
  const t0 = performance.now();
  const auto = autoMask(img, lab);
  const f = frames[name] ?? [0.05, 0.05, 0.95, 0.95];
  const fm = frameMask(lab, img.width, img.height, { x0: f[0] * img.width, y0: f[1] * img.height, x1: f[2] * img.width, y1: f[3] * img.height });
  const a = analyse(img, lab, fm, {});
  const ms = performance.now() - t0;
  const spec = a ? specFromAnalysis(a, 20, { pt: name, en: name }) : null;
  await overlay(img, auto.mask, null, [], `photo-auto-${name}`);
  await overlay(img, fm, null, a ? [{ y: a.measures.neck, color: '#16a34a' }] : [], `photo-frame-${name}`);
  let cov = 0;
  for (const v of fm) cov += v;
  return {
    name, size: [img.width, img.height], method: auto.method, coverage: cov / auto.mask.length, ms,
    warnings: a?.warnings?.map((x) => x.code) ?? [],
    roles: a ? Object.fromEntries(Object.entries(a.roles).map(([k, v]) => [k, a.swatches[v!].hex])) : null,
    spec: spec && { proportions: spec.proportions, headShape: spec.headShape, hair: spec.hair?.lengthCm ?? null, garments: spec.garments.map((g) => g.type) },
    swatches: a?.swatches.map((s) => [s.hex, Math.round(s.share * 100)]),
  };
}

async function main() {
  const q = new URLSearchParams(location.search);
  const only = q.get('only');
  const results: SceneResult[] = [];
  for (const sc of SCENES) {
    if (only && !only.split(',').includes(sc.id)) continue;
    try {
      results.push((await runScene(sc)) as SceneResult);
      log(`ok ${sc.id}`);
    } catch (e) {
      log(`FAIL ${sc.id}: ${(e as Error).stack}`);
    }
  }
  const photos = [];
  if (!only) {
    const frames = await (await fetch(`${SINK}/frames`)).json();
    for (const name of await (await fetch(`${SINK}/photos`)).json()) {
      try {
        photos.push(await runPhoto(name, frames));
        log(`ok photo ${name}`);
      } catch (e) {
        log(`FAIL photo ${name}: ${(e as Error).message}`);
      }
    }
  }
  let views: ViewResult[] = [];
  if (!only || only.split(',').includes('views'))
    views = await runViews(log).catch((e) => {
      log(`FAIL views: ${(e as Error).stack}`);
      return [];
    });
  const scores = results.map(scoreScene);
  const ua = navigator.userAgent;
  await fetch(`${SINK}/save/results${only ? '-partial' : ''}.json`, { method: 'POST', body: JSON.stringify({ when: new Date().toISOString(), ua, scores, results, photos, views }, null, 1) });
  if (q.get('save') === 'baseline' && !only) await fetch(`${SINK}/baseline`, { method: 'POST', body: JSON.stringify({ when: new Date().toISOString(), scores }, null, 1) });
  const base = await fetch('./baseline.json').then((x) => (x.ok ? x.json() : null)).catch(() => null);
  showScorecard(scores, base?.scores ?? null, base?.when ?? null);
  if (views.length) showViews(views);
  log('DONE');
  (window as unknown as { benchDone: boolean }).benchDone = true;
}

/** The totals against the baseline, then the scenes that got better or worse, then the overlays. */
function showScorecard(scores: SceneScore[], baseline: SceneScore[] | null, when: string | null) {
  const el = document.getElementById('card')!;
  const ids = new Set(scores.map((s) => s.id));
  const before = baseline?.filter((s) => ids.has(s.id)) ?? null;
  const now = totals(scores);
  const was = before ? totals(before) : null;
  const fmt = (l: { value: number; of?: number }) => (l.of !== undefined ? `${l.value} / ${l.of}` : String(l.value));
  let html = `<h2>Scorecard (${scores.length} pictures)</h2><table><tr><th>Check</th><th>Baseline${when ? ' (' + when.slice(0, 10) + ')' : ''}</th><th>Now</th></tr>`;
  now.forEach((l, i) => {
    const b = was?.[i];
    const d = b ? (l.lowerIsBetter ? b.value - l.value : l.value - b.value) : 0;
    html += `<tr><td>${l.label}</td><td>${b ? fmt(b) : '—'}</td><td class="${d > 0 ? 'up' : d < 0 ? 'down' : ''}">${fmt(l)}</td></tr>`;
  });
  html += '</table>';
  if (before) {
    const better: string[] = [], worse: string[] = [];
    for (const s of scores) {
      const b = before.find((x) => x.id === s.id);
      if (!b) continue;
      const c = changes(b, s);
      if (c.better.length) better.push(`<li><b>${s.id}</b>: ${c.better.join(', ')}</li>`);
      if (c.worse.length) worse.push(`<li><b>${s.id}</b>: ${c.worse.join(', ')}</li>`);
    }
    html += `<h3>Worse (${worse.length})</h3><ul>${worse.join('') || '<li>none</li>'}</ul><h3>Better (${better.length})</h3><ul>${better.join('') || '<li>none</li>'}</ul>`;
  }
  html += '<h3>Overlays</h3><p>Red: part of the character lost. Blue: background kept. Green line: head end. Orange line: legs.</p>';
  el.innerHTML = html;
  const grid = document.getElementById('grid')!;
  for (const s of scores) {
    const fig = document.createElement('figure');
    fig.innerHTML = `<img src="./out/${s.id}.jpg?${Date.now()}" width="300"><figcaption>${s.id}</figcaption>`;
    grid.append(fig);
  }
}

/** Shows one scene full size (for checking the drawings). */
async function preview(id: string) {
  const sc = SCENES.find((s) => s.id === id)!;
  const url = URL.createObjectURL(await renderFile(sc));
  const im = new Image();
  im.src = url;
  im.style.width = '300px';
  im.style.border = '1px solid #ccc';
  im.title = id;
  document.getElementById('grid')!.append(im);
}

/** Several pictures of one character (item 8): one line per check. */
function showViews(views: ViewResult[]) {
  const el = document.createElement('section');
  el.innerHTML = `<h2>Several pictures (item 8): ${views.filter((v) => v.ok).length} / ${views.length}</h2><table>${views
    .map((v) => `<tr><td>${v.ok ? '✓' : '✗'}</td><td>${v.title}</td><td><small>${v.got}</small></td></tr>`)
    .join('')}</table>`;
  document.getElementById('log')!.before(el);
}

const q = new URLSearchParams(location.search);
if (q.has('views')) (async () => { for (const b of await previewViews()) { const im = new Image(); im.src = URL.createObjectURL(b); im.style.height = '300px'; im.style.border = '1px solid #ccc'; document.getElementById('grid')!.append(im); } log('DONE'); })();
else if (q.has('preview')) (async () => { for (const id of (q.get('preview') || SCENES.map((s) => s.id).join(',')).split(',')) await preview(id); log('DONE'); })();
else if (q.has('run')) main();

// For checking one scene from the browser console: await bench.load('id') gives the picture as the app reads it.
(window as unknown as { bench: unknown }).bench = {
  scenes: SCENES,
  /** The several-pictures checks alone (item 8). */
  views: () => runViews(console.log),
  load: async (id: string) => loadPicture(await renderFile(SCENES.find((s) => s.id === id)!)),
  /** The scene as the file a user would send (for trying the app's upload). */
  file: (id: string) => renderFile(SCENES.find((s) => s.id === id)!),
  /** The scene's true outline at the analysis size (for trying other cut-outs). */
  truth: async (id: string) => {
    const sc = SCENES.find((s) => s.id === id)!;
    const { img } = await loadPicture(await renderFile(sc));
    const gt = new Uint8Array(img.width * img.height);
    for (let i = 0; i < sc.parts.length; i++) {
      const m = await alphaMask(sceneSvg(sc, i), img.width, img.height);
      for (let p = 0; p < gt.length; p++) if (m[p]) gt[p] = 1;
    }
    return { img, gt };
  },
  /** The scene's test taps: the picture, the auto cut-out, and each tap's point and answer (for trying other tracers). */
  taps: async (id: string) => {
    const sc = SCENES.find((s) => s.id === id)!;
    const { img } = await loadPicture(await renderFile(sc));
    const { width: w, height: h } = img;
    const label = new Int16Array(w * h).fill(-1);
    for (let i = 0; i < sc.parts.length; i++) {
      const m = await alphaMask(sceneSvg(sc, i), w, h);
      for (let p = 0; p < w * h; p++) if (m[p]) label[p] = i;
    }
    const out = [];
    for (const t of TAPS[sc.id] ?? []) {
      const i = sc.parts.findIndex((p) => p.name === t.part);
      if (i >= 0) out.push({ part: t.part, ...(await tapAnswer(sc, label, w, h, i)) });
    }
    return { img, taps: out };
  },
  /** The frame cut-out the scorecard uses: the true outline's box, padded by 4 %. */
  frame: async (id: string) => {
    const sc = SCENES.find((s) => s.id === id)!;
    const { img } = await loadPicture(await renderFile(sc));
    const { width: w, height: h } = img;
    const gt = new Uint8Array(w * h);
    for (let i = 0; i < sc.parts.length; i++) {
      const m = await alphaMask(sceneSvg(sc, i), w, h);
      for (let p = 0; p < w * h; p++) if (m[p]) gt[p] = 1;
    }
    const gb = bbox(gt, w, h), pad = Math.round(0.04 * Math.max(w, h));
    const lab = toLab(img);
    return { img, lab, mask: frameMask(lab, w, h, { x0: Math.max(0, gb.x0 - pad), y0: Math.max(0, gb.y0 - pad), x1: Math.min(w - 1, gb.x1 + pad), y1: Math.min(h - 1, gb.y1 + pad) }) };
  },
};
