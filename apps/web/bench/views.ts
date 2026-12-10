/**
 * Several pictures of one character (roadmap item 8) on test drawings: the base doll seen from the side and from
 * behind, a bear with a snout, a doll with a belly or a tail, long hair hidden behind the body, character sheets, and a
 * close-up of horns. Each case checks one reading against what the drawing is known to show. Run with the scorecard.
 */
import { autoMask, colours, toLab, type Img, type Mask } from '../src/picture/analyze';
import { loadCrop, loadPicture } from '../src/picture/load';
import { measurePart, partPixels, tracePart } from '../src/picture/parts';
import { analyse, specFromAnalysis, type Analysis } from '../src/picture/toSpec';
import { closeCmPerPx, closeMeasures, defaultHead, figures, readBack, readSide, sheetKinds, type ViewPic } from '../src/picture/views';
import { base, SCENES, type Part } from './scenes';

const HEIGHT = 25;
const C = { hair: '#5a321e', skin: '#f1d2b6', top: '#c8202a', bottom: '#1f2f6b', shoes: '#1d1d1f', fur: '#8a5a2b', muzzle: '#e8cfa6' };

// ─── Drawings (600 × 800 each, like the scorecard's) ─────────────────────────────────────────────
const darker = (hex: string, k = 0.72) => {
  const n = parseInt(hex.slice(1), 16);
  return '#' + [(n >> 16) & 255, (n >> 8) & 255, n & 255].map((v) => Math.round(v * k).toString(16).padStart(2, '0')).join('');
};
let clip = 0;
/** Cartoon style: a darker fill, the colour shifted up-left inside it, and an outline. */
function partSvg(p: Part): string {
  const id = `v${clip++}`;
  return `<clipPath id="${id}">${p.shapes}</clipPath><g fill="${darker(p.color)}">${p.shapes}</g><g clip-path="url(#${id})"><g fill="${p.color}" transform="translate(-12,-10)">${p.shapes}</g></g><g fill="none" stroke="#232323" stroke-width="5" stroke-linejoin="round">${p.shapes}</g>`;
}

/** The base doll from the side, looking right. */
function sideDoll(o: { skin?: string; noHair?: boolean; longHair?: boolean; belly?: boolean; tail?: boolean; snout?: boolean; ear?: boolean } = {}): Part[] {
  const skin = o.skin ?? C.skin;
  const parts: Part[] = [];
  const p = (name: string, color: string, shapes: string): Part => ({ name, kind: 'base', color, shapes });
  if (o.tail) parts.push(p('tail', C.fur, '<path d="M234,528 C180,548 130,520 112,462 L136,454 C150,496 186,510 232,506 Z"/>'));
  if (o.longHair) parts.push(p('long hair', C.hair, '<path d="M150,250 C140,330 170,440 200,495 L262,495 C250,420 245,330 260,280 Z"/>'));
  if (o.ear) parts.push(p('ear', skin, '<circle cx="250" cy="122" r="42"/>'));
  parts.push(
    p('leg', skin, '<rect x="274" y="565" width="52" height="128" rx="12"/>'),
    p('shoe', C.shoes, '<ellipse cx="322" cy="700" rx="50" ry="20"/>'),
    p('shorts', C.bottom, '<path d="M230,505 L370,505 L374,592 L226,592 Z"/>'),
    p('top', C.top, o.belly ? '<path d="M238,345 Q300,335 362,345 L366,420 Q425,470 372,515 L228,515 Z"/>' : '<path d="M238,345 Q300,335 362,345 L372,515 L228,515 Z"/>'),
    p('arm', skin, '<rect x="280" y="372" width="40" height="128" rx="20"/>'),
    p('sleeve', C.top, '<ellipse cx="300" cy="388" rx="28" ry="27"/>'),
    p('head', skin, '<ellipse cx="300" cy="230" rx="150" ry="122"/>'),
  );
  if (!o.noHair) parts.push(p('hair cap', C.hair, '<path d="M150,262 C120,60 470,40 452,205 C420,175 380,168 344,178 C330,215 300,240 268,300 C230,320 172,310 150,262 Z"/>'));
  parts.push(p('eye', '#111111', '<ellipse cx="408" cy="250" rx="10" ry="19"/>'));
  if (o.snout) parts.push(p('snout', C.muzzle, '<ellipse cx="448" cy="288" rx="52" ry="38"/>'), p('nose', '#2a1a12', '<ellipse cx="494" cy="276" rx="10" ry="8"/>'));
  return parts;
}

/** The base doll from behind: no face, the hair over the whole head (and hanging down the back). */
function backDoll(o: { longHair?: boolean } = {}): Part[] {
  const front = base().filter((x) => x.kind !== 'eyes' && x.name !== 'hair cap');
  const p = (name: string, color: string, shapes: string): Part => ({ name, kind: 'hair', color, shapes });
  front.push(p('hair back', C.hair, '<path d="M148,250 C130,50 470,50 452,250 C450,300 420,330 300,336 C180,330 150,300 148,250 Z"/>'));
  if (o.longHair) front.push(p('long hair', C.hair, '<path d="M150,250 L146,495 Q300,522 454,495 L450,250 Z"/>'));
  return front;
}

/** A bear in clothes, from the front: brown fur, round ears, a light muzzle. */
function bearFront(): Part[] {
  const parts = base({ skin: C.fur }, { noHair: true });
  return [
    { name: 'ears', kind: 'base', color: C.fur, shapes: '<circle cx="180" cy="128" r="42"/><circle cx="420" cy="128" r="42"/>' },
    ...parts,
    { name: 'muzzle', kind: 'base', color: C.muzzle, shapes: '<ellipse cx="300" cy="300" rx="58" ry="40"/>' },
    { name: 'nose', kind: 'base', color: '#2a1a12', shapes: '<ellipse cx="300" cy="284" rx="14" ry="10"/>' },
  ];
}

interface Fig {
  parts: Part[];
  tx?: number;
  ty?: number;
  s?: number;
  /** Mirrored: looking left. */
  flip?: boolean;
}
function svgOf(figs: Fig[], w = 600, h = 800, viewBox = `0 0 ${w} ${h}`): string {
  let body = '';
  for (const f of figs) body += `<g transform="translate(${f.tx ?? 0},${f.ty ?? 0}) scale(${f.s ?? 1})${f.flip ? ' translate(600,0) scale(-1,1)' : ''}">${f.parts.map(partSvg).join('')}</g>`;
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="${viewBox}"><rect x="-2000" y="-2000" width="6000" height="6000" fill="#ffffff"/>${body}</svg>`;
}

async function fileOf(svg: string, w: number, h: number): Promise<Blob> {
  const im = new Image();
  im.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg);
  await im.decode();
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  c.getContext('2d')!.drawImage(im, 0, 0, w, h);
  return new Promise((ok) => c.toBlob((b) => ok(b!), 'image/jpeg', 0.9));
}

// ─── The app's steps ─────────────────────────────────────────────────────────────────────────────
interface Read {
  img: Img;
  lab: Float32Array;
  mask: Mask;
}
async function read(src: Blob | { blob: Blob; box: { x0: number; y0: number; x1: number; y1: number } }): Promise<Read> {
  const { img } = src instanceof Blob ? await loadPicture(src) : await loadCrop(src.blob, src.box);
  const lab = toLab(img);
  return { img, lab, mask: autoMask(img, lab).mask };
}
function mainOf(r: Read): Analysis {
  const a = analyse(r.img, r.lab, r.mask, {});
  if (!a) throw new Error('no analysis');
  return a;
}
const viewOf = (r: Read): ViewPic => ({ width: r.img.width, height: r.img.height, mask: r.mask, ...colours(r.lab, r.mask, r.img.width, r.img.height) });
const near = (got: number, want: number, share: number) => Math.abs(got - want) <= share * want;
const cmOf = (px: number) => (px / (720 - 108)) * HEIGHT;

export interface ViewResult {
  id: string;
  title: string;
  ok: boolean;
  got: string;
}

async function sideCase(id: string, title: string, front: Part[], side: Part[], check: (r: ReturnType<typeof readSide>) => [boolean, string], flip = false): Promise<ViewResult> {
  const main = mainOf(await read(await fileOf(svgOf([{ parts: front }]), 600, 800)));
  const r = readSide(main, HEIGHT, viewOf(await read(await fileOf(svgOf([{ parts: side, flip }]), 600, 800))));
  const [ok, got] = check(r);
  return { id, title, ok, got };
}
const f1 = (x: number | undefined) => (x === undefined ? '–' : x.toFixed(1));
const sayBumps = (r: ReturnType<typeof readSide>) =>
  r ? `facing ${r.facing}; snout ${r.snout ? `${f1(r.snout.lengthCm)}×${f1(r.snout.widthCm)}` : 'none'}; belly ${r.belly ? `${f1(r.belly.lengthCm)}×${f1(r.belly.widthCm)}` : 'none'}; behind ${r.behind ? f1(r.behind.lengthCm) : 'none'}` : 'no reading';

export async function runViews(log: (s: string) => void): Promise<ViewResult[]> {
  const out: ViewResult[] = [];
  const add = (r: ViewResult) => {
    out.push(r);
    log(`${r.ok ? 'ok  ' : 'MISS'} views/${r.id}: ${r.got}`);
  };

  add(await sideCase('side-plain', 'Side view of the base doll: nothing sticks out', base(), sideDoll(), (r) => [!!r && r.facing === 1 && !r.snout && !r.belly && !r.behind, sayBumps(r)]));
  add(await sideCase('side-long-hair', 'Side view with long hair down the back: hair is not a tail', base({}, { longHair: true }), sideDoll({ longHair: true }), (r) => [!!r && !r.behind && !r.snout, sayBumps(r)]));
  // The bear's muzzle reaches 48 px past its forehead and is 76 px tall, at 612 px for 25 cm.
  add(await sideCase('side-snout', 'Bear from the side: a snout ~2.0 × 3.1 cm', bearFront(), sideDoll({ skin: C.fur, noHair: true, snout: true, ear: true }), (r) => [
    !!r?.snout && r.facing === 1 && near(r.snout.lengthCm, cmOf(48), 0.3) && near(r.snout.widthCm, cmOf(76), 0.3) && !r.belly,
    sayBumps(r),
  ]));
  // The belly reaches ~30 px past the chest, over ~95 px of the body's height.
  add(await sideCase('side-belly', 'Side view with a round belly: ~1.2 × 3.9 cm', base(), sideDoll({ belly: true }), (r) => [
    !!r?.belly && near(r.belly.lengthCm, cmOf(30), 0.4) && near(r.belly.widthCm, cmOf(95), 0.3) && !r.snout,
    sayBumps(r),
  ]));
  // The tail reaches from the back (x 228) to x 112.
  add(await sideCase('side-tail', 'Side view with a tail: ~4.7 cm behind the back', base(), sideDoll({ tail: true }), (r) => [!!r?.behind && near(r.behind.lengthCm, cmOf(116), 0.3) && !r.snout && !r.belly, sayBumps(r)]));

  // Long hair down the back doesn't move the back's line: the tail still reaches as far.
  add(await sideCase('side-tail-hair', 'Tail under long hair: ~4.7 cm', base({}, { longHair: true }), sideDoll({ tail: true, longHair: true }), (r) => [!!r?.behind && near(r.behind.lengthCm, cmOf(116), 0.3), sayBumps(r)]));
  // The same, looking left.
  add(await sideCase('side-snout-left', 'Bear looking left: the same snout', bearFront(), sideDoll({ skin: C.fur, noHair: true, snout: true, ear: true }), (r) => [
    !!r?.snout && r.facing === -1 && near(r.snout.lengthCm, cmOf(48), 0.3) && near(r.snout.widthCm, cmOf(76), 0.3) && !r.belly,
    sayBumps(r),
  ], true));
  add(await sideCase('side-tail-left', 'Tail, looking left', base(), sideDoll({ tail: true }), (r) => [!!r?.behind && r.facing === -1 && near(r.behind.lengthCm, cmOf(116), 0.3) && !r.snout && !r.belly, sayBumps(r)], true));

  // Back views: hair the front hides, and a short cap.
  for (const [id, title, longHair, want] of [
    ['back-hidden-hair', 'Back view: long hair hidden from the front, ~6 cm', true, cmOf(150)],
    ['back-short-hair', 'Back view: a short cap, no hair below the head', false, 0],
  ] as const) {
    const front = await read(await fileOf(svgOf([{ parts: base() }]), 600, 800));
    const main = mainOf(front);
    const spec = specFromAnalysis(main, HEIGHT, { pt: 'x', en: 'x' });
    const r = readBack(main, HEIGHT, viewOf(await read(await fileOf(svgOf([{ parts: backDoll({ longHair }) }]), 600, 800))));
    const ok = !!r && (want ? Math.abs(r.hairCm - want) <= 1.2 : r.hairCm <= 0.8);
    add({ id, title, ok, got: `front ${f1(spec.hair?.lengthCm)} cm; back ${f1(r?.hairCm)} cm (want ${f1(want)})` });
  }

  // Character sheets: three and two figures in one picture, split into views with the right kinds; the side figure,
  // cut out from its own crop, reads like a side view.
  for (const [id, title, figs, want] of [
    ['sheet-3', 'Sheet: front, side, back', [base(), sideDoll(), backDoll()], ['front', 'side', 'back']],
    ['sheet-2', 'Sheet: front and back', [base(), backDoll({ longHair: true })], ['front', 'back']],
    ['sheet-side-first', 'Sheet: side, front, back', [sideDoll(), base(), backDoll()], ['side', 'front', 'back']],
  ] as const) {
    const W = 40 + 500 * figs.length;
    const blob = await fileOf(svgOf(figs.map((parts, k) => ({ parts: [...parts], tx: 20 + 500 * k, ty: 80, s: 0.8 })), W, 800), W, 800);
    const sheet = await read(blob);
    const { width: w, height: h } = sheet.img;
    const figsFound = figures(sheet.mask, w, h);
    const a = mainOf(sheet);
    const kinds = sheetKinds(figsFound, a.index, w);
    let ok = figsFound.length === want.length && kinds.join() === want.join();
    let got = `${figsFound.length} figures: ${kinds.join(', ')}`;
    if (ok) {
      // Crop each figure from the full picture, as the app does, and read the side view against the front.
      const pad = 0.03;
      const crops = await Promise.all(
        figsFound.map((f) => read({ blob, box: { x0: Math.max(0, f.x0 / w - pad), y0: Math.max(0, f.y0 / h - pad), x1: Math.min(1, (f.x1 + 1) / w + pad), y1: Math.min(1, (f.y1 + 1) / h + pad) } })),
      );
      const parts = crops.map((c) => figures(c.mask, c.img.width, c.img.height).length);
      const fi = kinds.indexOf('front'), si = kinds.indexOf('side');
      ok = parts.every((n) => n === 1);
      got += `; crops ${crops.map((c) => `${c.img.width}×${c.img.height}`).join(' ')}, one figure each: ${ok}`;
      if (si >= 0) {
        const r = readSide(mainOf(crops[fi]), HEIGHT, viewOf(crops[si]));
        ok &&= !!r && r.facing === 1 && !r.snout && !r.belly && !r.behind;
        got += `; side crop: ${sayBumps(r)}`;
      }
    }
    add({ id, title, ok, got });
  }

  // A close-up of the horns: measured by the head's size, a horn comes out as long as on the whole picture.
  {
    const horns = SCENES.find((s) => s.id === 'horns')!;
    const mainR = await read(await fileOf(svgOf([{ parts: horns.parts }]), 600, 800));
    const main = mainOf(mainR);
    const s = mainR.img.width / 600;
    const tm = tracePart(mainR.img, mainR.mask, 215 * s, 95 * s);
    const closeR = await read(await fileOf(svgOf([{ parts: horns.parts }], 600, 800, '150 0 300 400'), 600, 800));
    const head = defaultHead(closeR.mask, closeR.img.width, closeR.img.height);
    const cs = closeR.img.width / 300;
    const tc = tracePart(closeR.img, closeR.mask, (215 - 150) * cs, 95 * cs);
    let ok = false, got = 'not traced';
    if (tm && tc) {
      const cur = { at: 'head_top' as const, count: 2 };
      const a = measurePart('horn', mainR.img, mainR.mask, tm, main.measures, HEIGHT, cur, 1, partPixels(mainR.img));
      const cm = closeMeasures(closeR.mask, closeR.img.width, closeR.img.height, head)!;
      const b = measurePart('horn', closeR.img, closeR.mask, tc, cm, HEIGHT, cur, 1, partPixels(closeR.img), { cmPerPx: closeCmPerPx(main.measures, HEIGHT, head), zoom: (HEIGHT / (main.measures.bottom - main.measures.headTop + 1)) / closeCmPerPx(main.measures, HEIGHT, head), kind: 'close' });
      ok = near(b.patch.lengthCm, a.patch.lengthCm, 0.2) && b.patch.count === 2 && b.patch.at === 'head_top';
      got = `whole picture ${f1(a.patch.lengthCm)} cm; close-up ${f1(b.patch.lengthCm)} cm, ${b.patch.count}, ${b.patch.at} (head lines ${head.top}–${head.chin})`;
    }
    add({ id: 'close-horns', title: 'Close-up of the horns, scaled by the head', ok, got });
  }
  return out;
}

/** The drawings, for looking at them (?views on the bench page). */
export async function previewViews(): Promise<Blob[]> {
  return Promise.all([
    fileOf(svgOf([{ parts: sideDoll() }]), 600, 800),
    fileOf(svgOf([{ parts: sideDoll({ skin: C.fur, noHair: true, snout: true, ear: true }) }]), 600, 800),
    fileOf(svgOf([{ parts: bearFront() }]), 600, 800),
    fileOf(svgOf([{ parts: sideDoll({ belly: true, tail: true, longHair: true }) }]), 600, 800),
    fileOf(svgOf([{ parts: backDoll({ longHair: true }) }]), 600, 800),
    fileOf(svgOf([base(), sideDoll(), backDoll()].map((parts, k) => ({ parts, tx: 20 + 500 * k, ty: 80, s: 0.8 })), 1540, 800), 1540, 800),
    fileOf(svgOf([{ parts: SCENES.find((s) => s.id === 'horns')!.parts }], 600, 800, '150 0 300 400'), 600, 800),
    fileOf(svgOf([{ parts: base() }]), 600, 800),
    fileOf(svgOf([{ parts: SCENES.find((s) => s.id === 'horns')!.parts }]), 600, 800),
  ]);
}
