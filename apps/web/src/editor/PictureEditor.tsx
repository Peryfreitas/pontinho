/**
 * Picture → character, on the device: 1. cut-out (automatic, fixed with taps), 2. proportions (two guide lines),
 * 3. colours and parts (suggested from the picture, every field editable). Also edits a character without a picture.
 *
 * More pictures of the same character (roadmap item 8): she can add a side, back, front or close-up view. Each has its
 * own cut-out; the character is read from the main picture, and on any view she can pick a colour or tap a part to
 * measure it. Side and back views add their own readings (a snout, a belly, a tail, the hair's length), and a
 * character sheet can be split into views.
 */
import { useEffect, useMemo, useRef, useState, type ChangeEvent, type PointerEvent } from 'react';
import type { UIKey } from '../i18n';
import type { KindScores } from '../helpers/catalog';
import { embed, kindOf, matte, tapAt } from '../helpers/client';
import { HelperButton } from '../helpers/HelpersPanel';
import { growInto, joinCut, pickGuess } from '../helpers/use';
import { useHelpers } from '../helpers/useHelpers';
import { defaultExtra, PALETTE, type CharacterSpec, type ExtraKind, type ExtraSpec, type Lang, type PaletteColor } from '@pontinho/engine';
import { autoMask, colours, coverage, decodeMask, encodeMask, frameMask, measure, paintRegion, toLab, type CutMethod, type Img, type Mask, type Measures, type Rect, type Swatch } from '../picture/analyze';
import { paletteColourFor } from '../picture/colorNames';
import { loadCrop, loadPicture } from '../picture/load';
import { measurePart, partPixels, tracedFrom, tracePart, type Traced } from '../picture/parts';
import { analyse, specFromAnalysis, type PictureWarning, type SavedPicture } from '../picture/toSpec';
import {
  closeCmPerPx, closeMeasures, cmPerPx, defaultHead, differs, figures, MAX_VIEWS, mainKind, readBack, readSide, sheetKinds, VIEW_KINDS, viewTip,
  type BackReading, type HeadLines, type SideReading, type ViewKind,
} from '../picture/views';
import { CharacterForm, PipetteContext, TracerContext, type T } from './CharacterForm';

export interface EditorResult {
  character: CharacterSpec;
  palette: PaletteColor[];
  picture?: SavedPicture;
}

interface Props {
  lang: Lang;
  t: T;
  itemLabel: (type: string) => string;
  heightCm: number;
  /** A new picture to start from… */
  file?: File;
  /** …or a character to edit (with the picture it came from, if any). */
  initial?: EditorResult;
  onCancel: () => void;
  onDone: (r: EditorResult) => void;
}

interface Pic {
  img: Img;
  lab: Float32Array;
  dataUrl: string;
}

/** One picture of the character: the main one (read into the character) or another view. */
interface View {
  id: string;
  kind: ViewKind | 'main';
  pic: Pic | null;
  mask: Mask | null;
  method: CutMethod;
  /** Her earlier cut-outs, for Undo. */
  history: Mask[];
  frame: Rect | null;
  error: boolean;
  /** A close-up's head lines. */
  head?: HeadLines;
  /** The main picture: what it showed before it became the main one. */
  was?: ViewKind;
  /** What to load: the file she picked, or a saved picture with its cut-out. */
  src?: { from: File | string; mask?: string };
}

const newView = (id: string, kind: View['kind'], src?: View['src']): View => ({ id, kind, pic: null, mask: null, method: 'border', history: [], frame: null, error: false, src });

function initialViews(file?: File, initial?: EditorResult): View[] {
  const p = file ? undefined : initial?.picture;
  const main = newView('main', 'main', file ? { from: file } : p ? { from: p.dataUrl, mask: p.mask } : undefined);
  // A recipe file from elsewhere may carry anything: only well-formed views are kept.
  const saved = (Array.isArray(p?.views) ? p.views : [])
    .filter((v) => v && typeof v.dataUrl === 'string' && v.dataUrl.startsWith('data:image/') && typeof v.mask === 'string' && VIEW_KINDS.includes(v.kind))
    .slice(0, MAX_VIEWS);
  return [
    main,
    ...saved.map((v, i) => ({
      ...newView(`view${i + 2}`, v.kind, { from: v.dataUrl, mask: v.mask }),
      head: v.head && Number.isFinite(v.head.top) && Number.isFinite(v.head.chin) && v.head.chin > v.head.top ? v.head : undefined,
    })),
  ];
}

/** An id no view has. */
const freshId = (taken: { id: string }[]) => {
  let i = 2;
  while (taken.some((v) => v.id === `view${i}`)) i++;
  return `view${i}`;
};

const BG_TINT = [244, 239, 233];
const MARK = [181, 70, 47];
const r1 = (x: number) => Math.round(x * 10) / 10;

export function PictureEditor({ lang, t, itemLabel, heightCm, file, initial, onCancel, onDone }: Props) {
  const [views, setViews] = useState<View[]>(() => initialViews(file, initial));
  const [active, setActive] = useState(0);
  const [tool, setTool] = useState<'frame' | 'erase' | 'restore'>('erase');
  const [drag, setDrag] = useState<Rect | null>(null);
  const [sens, setSens] = useState(1);
  const [guides, setGuides] = useState<SavedPicture['guides']>(initial?.picture?.guides ?? {});
  const [step, setStep] = useState(file ? 0 : 2);
  const [draft, setDraft] = useState<{ character: CharacterSpec; palette: PaletteColor[] } | null>(
    initial ? { character: initial.character, palette: initial.palette } : null,
  );
  const [armed, setArmed] = useState<((id: string) => void) | null>(null);
  // Measuring an extra part by tapping it: its id, whether the last tap found nothing, and the part found (shown).
  const [tracing, setTracing] = useState<string | null>(null);
  const [miss, setMiss] = useState(false);
  const [shown, setShown] = useState<{ view: string; region: Uint8Array } | null>(null);
  // The draft follows the picture's analysis until she edits the colours and parts.
  const [follow, setFollow] = useState(!!file);
  // The on-device helpers (optional): a cut-out, tracing by shape, and "What is it?".
  const helpers = useHelpers();
  const [cutBusy, setCutBusy] = useState(false);
  const [cutNote, setCutNote] = useState<UIKey | null>(null);
  const [kind, setKind] = useState<{ pic: Pic; scores: KindScores } | null>(null);
  const kindTried = useRef<Pic | null>(null);
  const embedded = useRef<{ pic: Pic | null; ready: Promise<void> | null }>({ pic: null, ready: null });
  const [traceBusy, setTraceBusy] = useState(false);
  // More views: the readings she set aside, and a note after splitting a sheet.
  const [ignored, setIgnored] = useState<string[]>([]);
  const [viewNote, setViewNote] = useState<string | null>(null);
  const [splitting, setSplitting] = useState(false);
  // Pictures being loaded, by what is loaded (an id may come back after she removes a picture and adds another).
  const loading = useRef(new WeakSet<object>());
  const colourCache = useRef(new Map<string, { mask: Mask; c: { swatches: Swatch[]; index: Uint8Array } }>());
  const canvas = useRef<HTMLCanvasElement>(null);
  const box = useRef<HTMLDivElement>(null);
  const addInput = useRef<HTMLInputElement>(null);
  const [size, setSize] = useState({ w: 0, h: 0 });

  const ai = Math.min(active, views.length - 1);
  const cur = views[ai];
  const main = views[0];
  // The main picture: the character is read from it.
  const pic = main.pic;
  const mask = main.mask;
  const patchView = (id: string, p: Partial<View> | ((v: View) => Partial<View>)) =>
    setViews((vs) => vs.map((v) => (v.id === id ? { ...v, ...(typeof p === 'function' ? p(v) : p) } : v)));

  // Load each picture once: the new one, the saved ones, and each view she adds.
  useEffect(() => {
    for (const v of views) {
      if (!v.src || v.pic || v.error || loading.current.has(v.src)) continue;
      loading.current.add(v.src);
      const { from, mask: saved } = v.src;
      loadPicture(from)
        .then(({ img, dataUrl }) => {
          const lab = toLab(img);
          const s = saved ? decodeMask(saved) : null;
          let m: Mask, method: CutMethod = 'border';
          if (s && s.w === img.width && s.h === img.height) m = s.mask;
          else {
            const a = autoMask(img, lab);
            m = a.mask;
            method = a.method;
          }
          patchView(v.id, (x) => ({
            pic: { img, lab, dataUrl: typeof from === 'string' ? from : dataUrl },
            mask: m,
            method,
            head: x.kind === 'close' ? (x.head ?? defaultHead(m, img.width, img.height)) : x.head,
          }));
          if (method === 'none') setTool('frame');
        })
        .catch(() => patchView(v.id, { error: true }));
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [views]);

  const outline = useMemo(() => (pic && mask ? measure(mask, pic.img.width, pic.img.height, guides) : null), [pic, mask, guides]);
  const analysis = useMemo(() => (pic && mask ? analyse(pic.img, pic.lab, mask, guides) : null), [pic, mask, guides]);
  const px = useMemo(() => (pic ? partPixels(pic.img) : null), [pic]);
  const measures = analysis?.measures ?? outline;
  const warned = (code: PictureWarning['code']) => !!analysis?.warnings.some((x) => x.code === code);
  const name = draft?.character.name ?? { pt: t('defaultName'), en: t('defaultName') };
  const plan = draft?.character.template ?? 'chibi_standing';
  const num = (x: number) => (lang === 'pt' ? String(r1(x)).replace('.', ',') : String(r1(x)));

  useEffect(() => {
    if (!follow || !analysis) return;
    const character = specFromAnalysis(analysis, heightCm, name, draft?.character.template);
    // Her own colours stay in the palette when the picture is read again.
    const mine = draft?.palette.filter((c) => c.id.startsWith('custom')) ?? [];
    setDraft({ character: { ...character, id: draft?.character.id ?? character.id }, palette: [...analysis.palette, ...mine, ...PALETTE] });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [analysis, follow, heightCm]);

  // ─── Views ─────────────────────────────────────────────────────────────────────────────────
  /** A view's colours, kept while its cut-out stays the same. */
  const coloursOf = (v: View) => {
    const hit = colourCache.current.get(v.id);
    if (hit && hit.mask === v.mask) return hit.c;
    const c = colours(v.pic!.lab, v.mask!, v.pic!.img.width, v.pic!.img.height);
    colourCache.current.set(v.id, { mask: v.mask!, c });
    return c;
  };
  /** The current view's colours (for the pipette) and outline (for a tapped part's size and place). */
  const curInfo = useMemo(() => {
    if (ai === 0 || !cur.pic || !cur.mask) return null;
    const { width: w, height: h } = cur.pic.img;
    const m: Measures | null = cur.kind === 'close' && cur.head ? closeMeasures(cur.mask, w, h, cur.head) : measure(cur.mask, w, h);
    return { ...coloursOf(cur), measures: m };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ai, cur.pic, cur.mask, cur.kind, cur.head]);
  const curPx = useMemo(() => (ai === 0 ? px : cur.pic ? partPixels(cur.pic.img) : null), [ai, px, cur.pic]);
  /** A view's scale against the main picture. */
  const scaleOf = (v: View, m: Measures) => {
    if (!analysis) return {};
    const per = v.kind === 'close' && v.head ? closeCmPerPx(analysis.measures, heightCm, v.head) : cmPerPx(m, heightCm);
    return { cmPerPx: per, zoom: cmPerPx(analysis.measures, heightCm) / per, kind: v.kind === 'main' ? undefined : v.kind };
  };

  // What the side and back views show that the main picture doesn't.
  const readings = useMemo(() => {
    const out: { view: View; side?: SideReading; back?: BackReading }[] = [];
    if (!analysis || mainKind(plan) !== 'front' || ['flat_piece', 'band', 'container', 'free'].includes(plan)) return out;
    for (const v of views.slice(1)) {
      if (!v.pic || !v.mask || (v.kind !== 'side' && v.kind !== 'back')) continue;
      const vp = { width: v.pic.img.width, height: v.pic.img.height, mask: v.mask, ...coloursOf(v) };
      if (v.kind === 'side') {
        const side = readSide(analysis, heightCm, vp);
        if (side) out.push({ view: v, side });
      } else {
        const back = readBack(analysis, heightCm, vp);
        if (back) out.push({ view: v, back });
      }
    }
    return out;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [views, analysis, heightCm, plan]);

  const switchView = (i: number) => {
    setActive(i);
    setDrag(null);
    setCutNote(null);
  };

  const addView = (e: ChangeEvent<HTMLInputElement>) => {
    const f = e.target.files?.[0];
    e.target.value = '';
    if (!f || views.length > MAX_VIEWS) return;
    const have = views.slice(1).map((v) => v.kind);
    const kind = VIEW_KINDS.filter((k) => k !== mainKind(plan)).find((k) => !have.includes(k)) ?? 'close';
    setViews((vs) => [...vs, newView(freshId(vs), kind, { from: f })]);
    setActive(views.length);
    setStep(0);
    setViewNote(null);
  };

  const removeView = (i: number) => {
    if (i === 0 || !confirm(t('viewRemoveAsk'))) return;
    const id = views[i].id;
    setViews((vs) => vs.filter((v) => v.id !== id));
    colourCache.current.delete(id);
    if (shown?.view === id) setShown(null);
    setActive(0);
  };

  const setViewKind = (k: ViewKind) =>
    patchView(cur.id, (v) => ({ kind: k, head: k === 'close' && v.mask && v.pic ? (v.head ?? defaultHead(v.mask, v.pic.img.width, v.pic.img.height)) : v.head }));

  /** This view becomes the main picture; the main one takes its place, as what it showed (else the plan's own view). */
  const makeMain = (i: number) => {
    if (i === 0 || (!follow && !confirm(t('viewMakeMainAsk')))) return;
    setViews((vs) => {
      const a = vs[0], b = vs[i];
      const kindOfA = a.was ?? mainKind(plan);
      return vs.map((v, k) =>
        k === 0
          ? { ...b, id: 'main', kind: 'main', head: undefined, was: b.kind === 'main' ? undefined : b.kind }
          : k === i
            ? { ...a, id: b.id, kind: kindOfA, was: undefined }
            : v,
      );
    });
    colourCache.current.clear();
    setGuides({});
    setFollow(true);
    setShown(null);
    setActive(0);
  };

  /** A character sheet: each figure becomes a view, cut from the full picture; the main one is the plan's own view. */
  const splitSheet = async () => {
    if (!pic || !mask || !analysis) return;
    const { width: w, height: h } = pic.img;
    const figs = figures(mask, w, h).slice(0, MAX_VIEWS + 1);
    if (figs.length < 2) return;
    setSplitting(true);
    try {
      const kinds = sheetKinds(figs, analysis.index, w);
      const at = Math.max(0, kinds.indexOf(mainKind(plan)));
      const src = file ?? pic.dataUrl;
      const pad = 0.03;
      const made = await Promise.all(
        figs.map(async (f) => {
          const b = { x0: Math.max(0, f.x0 / w - pad), y0: Math.max(0, f.y0 / h - pad), x1: Math.min(1, (f.x1 + 1) / w + pad), y1: Math.min(1, (f.y1 + 1) / h + pad) };
          const { img, dataUrl } = await loadCrop(src, b);
          const lab = toLab(img);
          // Its own cut-out, kept to its figure (a neighbour's arm reaching into the crop is left out).
          const own = new Uint8Array(img.width * img.height);
          for (let y = 0; y < img.height; y++)
            for (let x = 0; x < img.width; x++) {
              const sx = Math.min(w - 1, Math.floor(b.x0 * w + ((x + 0.5) / img.width) * (b.x1 - b.x0) * w));
              const sy = Math.min(h - 1, Math.floor(b.y0 * h + ((y + 0.5) / img.height) * (b.y1 - b.y0) * h));
              let near = 0;
              for (let dy = -1; dy <= 1 && !near; dy++) for (let dx = -1; dx <= 1 && !near; dx++) near = f.region[Math.min(h - 1, Math.max(0, sy + dy)) * w + Math.min(w - 1, Math.max(0, sx + dx))];
              own[y * img.width + x] = near;
            }
          const a = autoMask(img, lab);
          const cut = a.mask.map((v, p) => v & own[p]);
          return { pic: { img, lab, dataUrl }, mask: coverage(cut) >= 0.5 * coverage(own) ? cut : own, method: a.method };
        }),
      );
      const order = [at, ...made.map((_, k) => k).filter((k) => k !== at)];
      setViews((vs) => {
        const taken: { id: string }[] = [...vs.slice(1)];
        const next: View[] = order.map((k, n) => ({
          ...newView(n === 0 ? 'main' : (taken.push({ id: freshId(taken) }), taken[taken.length - 1].id), n === 0 ? 'main' : kinds[k]),
          was: n === 0 ? kinds[k] : undefined,
          pic: made[k].pic,
          mask: made[k].mask,
          method: made[k].method,
        }));
        return [...next, ...vs.slice(1)].slice(0, MAX_VIEWS + 1);
      });
      colourCache.current.clear();
      setGuides({});
      setFollow(true);
      setActive(0);
      setViewNote(t('splitDone', { n: figs.length }));
    } finally {
      setSplitting(false);
    }
  };

  // Fit the canvas in the dialog.
  useEffect(() => {
    if (!cur.pic) return;
    const im = cur.pic.img;
    const fit = () => {
      const maxW = box.current?.clientWidth ?? 320;
      // On the colours step the picture is kept small, except while she taps a part to measure (small parts need room).
      const maxH = step === 2 && !tracing ? Math.max(150, window.innerHeight * 0.22) : Math.max(200, window.innerHeight * 0.5);
      const s = Math.min(maxW / im.width, maxH / im.height);
      setSize({ w: Math.round(im.width * s), h: Math.round(im.height * s) });
    };
    fit();
    window.addEventListener('resize', fit);
    return () => window.removeEventListener('resize', fit);
  }, [cur.pic, step, tracing]);

  // Draw: the picture with the background faded, and the guide lines on the proportions step.
  useEffect(() => {
    const c = canvas.current;
    if (!c || !cur.pic || !cur.mask) return;
    const vmask = cur.mask;
    const { width: w, height: h, data } = cur.pic.img;
    const mark = shown?.view === cur.id ? shown.region : null;
    c.width = w;
    c.height = h;
    const ctx = c.getContext('2d')!;
    const out = ctx.createImageData(w, h);
    for (let i = 0; i < w * h; i++) {
      const a = data[i * 4 + 3] / 255;
      for (let k = 0; k < 3; k++) {
        const v = data[i * 4 + k] * a + 255 * (1 - a);
        out.data[i * 4 + k] = vmask[i] ? (step === 2 && mark?.[i] ? v + (MARK[k] - v) * 0.55 : v) : BG_TINT[k] + (v - BG_TINT[k]) * 0.18;
      }
      out.data[i * 4 + 3] = 255;
    }
    ctx.putImageData(out, 0, 0);
    const frameBox = drag ?? (step === 0 ? cur.frame : null);
    if (frameBox) {
      ctx.strokeStyle = '#b9472f';
      ctx.lineWidth = Math.max(2, w / 160);
      ctx.setLineDash([8, 6]);
      ctx.strokeRect(Math.min(frameBox.x0, frameBox.x1), Math.min(frameBox.y0, frameBox.y1), Math.abs(frameBox.x1 - frameBox.x0), Math.abs(frameBox.y1 - frameBox.y0));
      ctx.setLineDash([]);
    }
    const line = (y: number, color: string, dash: number[] = []) => {
      ctx.strokeStyle = color;
      ctx.lineWidth = Math.max(2, w / 160);
      ctx.setLineDash(dash);
      ctx.beginPath();
      ctx.moveTo(0, y + 0.5);
      ctx.lineTo(w, y + 0.5);
      ctx.stroke();
      ctx.setLineDash([]);
    };
    if (step === 1 && ai === 0 && measures) {
      line(measures.top, '#9a8a80', [6, 6]);
      line(measures.bottom, '#9a8a80', [6, 6]);
      line(measures.neck, '#e0662c');
      if (measures.legs !== null) line(measures.legs, '#2f6fd1');
      ctx.strokeStyle = '#e0662c';
      ctx.beginPath();
      const y = measures.headTop + measures.headH / 2;
      ctx.moveTo(measures.cx - measures.headW / 2, y);
      ctx.lineTo(measures.cx + measures.headW / 2, y);
      ctx.stroke();
    } else if (step === 1 && cur.kind === 'close' && cur.head) {
      line(cur.head.top, '#e0662c');
      line(cur.head.chin, '#e0662c');
    } else if (step === 1 && ai > 0 && curInfo?.measures && measures) {
      // A whole-character view: its height, and where the main picture's neck falls on it.
      const vm = curInfo.measures;
      line(vm.headTop, '#9a8a80', [6, 6]);
      line(vm.bottom, '#9a8a80', [6, 6]);
      line(vm.headTop + ((measures.neck - measures.headTop) / (measures.bottom - measures.headTop + 1)) * (vm.bottom - vm.headTop + 1), '#e0662c', [3, 4]);
    }
  }, [cur, ai, step, measures, drag, shown, curInfo]);

  const at = (e: PointerEvent<HTMLCanvasElement>) => {
    const r = e.currentTarget.getBoundingClientRect();
    return { x: ((e.clientX - r.left) / r.width) * cur.pic!.img.width, y: ((e.clientY - r.top) / r.height) * cur.pic!.img.height };
  };
  const cutWith = (next: Mask) => {
    patchView(cur.id, (v) => ({ history: v.mask ? [...v.history.slice(-19), v.mask] : v.history, mask: next }));
    if (ai === 0) setFollow(true);
  };
  /** The tracing helper's embedding of the current picture: computed once, when she first taps a part to measure. */
  const prepareTrace = () => {
    const p = cur.pic;
    if (!p || helpers.state.trace !== 'ready') return null;
    if (embedded.current.pic !== p) {
      setTraceBusy(true);
      embedded.current = { pic: p, ready: embed(p.img).finally(() => setTraceBusy(false)) };
    }
    return embedded.current.ready;
  };
  useEffect(() => {
    if (tracing) prepareTrace()?.catch(() => undefined);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tracing, cur.pic, helpers.state.trace]);

  // "What is it?": looks at the main picture once, on the colours and parts step.
  useEffect(() => {
    if (step !== 2 || !pic || helpers.state.kind !== 'ready' || kindTried.current === pic) return;
    kindTried.current = pic;
    kindOf(pic.img)
      .then((scores) => setKind({ pic, scores }))
      .catch(() => setKind({ pic, scores: [] }));
  }, [step, pic, helpers.state.kind]);
  const planHint = helpers.state.kind !== 'ready' || !pic ? null : kind?.pic === pic ? (kind.scores[0] ?? null) : 'busy';

  const cutWithHelper = async () => {
    if (!cur.pic || !cur.mask) return;
    setCutBusy(true);
    setCutNote(null);
    try {
      cutWith(joinCut(await matte(cur.pic.img), cur.mask));
      setCutNote('cutHelperDone');
    } catch {
      setCutNote('cutHelperFailed');
    }
    setCutBusy(false);
  };

  /** Measures the extra part she tapped on the current picture, and fills in its card (by the helper's shape when here). */
  const measureTap = async (id: string, x: number, y: number) => {
    const v = cur;
    if (!v.pic || !v.mask || !analysis || !curPx || !draft) return;
    const x0 = draft.character.extras?.find((q) => q.id === id);
    if (!x0) return setTracing(null);
    const m = ai === 0 ? analysis.measures : curInfo?.measures;
    if (!m) return setMiss(true);
    let found: Traced | null = tracePart(v.pic.img, v.mask, x, y, 1, curPx);
    const ready = prepareTrace();
    if (ready) {
      try {
        await ready;
        const region = growInto(found?.region ?? null, pickGuess(await tapAt(x, y), v.mask), curPx.c);
        found = (region && tracedFrom(region, curPx)) ?? found;
      } catch {
        /* the colour tracing stands */
      }
    }
    if (!found) return setMiss(true);
    const r = measurePart(x0.kind, v.pic.img, v.mask, found, m, heightCm, { at: x0.at, count: x0.count }, 1, curPx, ai === 0 ? {} : scaleOf(v, m));
    setDraft((d) => {
      if (!d) return d;
      const c = paletteColourFor(r.hex, d.palette);
      const extras = (d.character.extras ?? []).map((q) => (q.id === id ? { ...q, ...r.patch, color: c.id } : q));
      return { palette: c.palette, character: { ...d.character, extras } };
    });
    setFollow(false);
    setShown({ view: v.id, region: found.region });
    setMiss(false);
    setTracing(null);
  };

  const tap = (e: PointerEvent<HTMLCanvasElement>) => {
    if (!cur.pic || !cur.mask) return;
    const { x, y } = at(e);
    const { width: w, height: h } = cur.pic.img;
    if (step === 0 && tool === 'frame') {
      e.currentTarget.setPointerCapture(e.pointerId);
      setDrag({ x0: x, y0: y, x1: x, y1: y });
    } else if (step === 0) {
      cutWith(paintRegion(cur.pic.lab, w, h, cur.mask, x, y, tool === 'erase' ? 0 : 1, sens, cur.frame ?? undefined));
    } else if (step === 1 && ai === 0) {
      // A tap moves the nearer guide line.
      if (!measures) return;
      const toNeck = Math.abs(y - measures.neck), toLegs = measures.legs === null ? Infinity : Math.abs(y - measures.legs);
      setGuides((g) => (toNeck <= toLegs ? { ...g, neck: Math.round(y) } : { ...g, legs: Math.round(y) }));
    } else if (step === 1 && cur.kind === 'close' && cur.head) {
      const hd = cur.head;
      patchView(cur.id, { head: Math.abs(y - hd.top) <= Math.abs(y - hd.chin) ? { ...hd, top: Math.min(Math.round(y), hd.chin - 4) } : { ...hd, chin: Math.max(Math.round(y), hd.top + 4) } });
    } else if (step === 2 && tracing && analysis && curPx && draft) {
      void measureTap(tracing, x, y);
    } else if (step === 2 && armed && ai === 0 && analysis) {
      const i = analysis.index[Math.floor(y) * w + Math.floor(x)];
      if (i !== undefined && i !== 255) {
        armed(analysis.palette[i].id);
        setArmed(null);
      }
    } else if (step === 2 && armed && curInfo) {
      // Another view's colour: the same yarn as one of hers if it is close, else a new picture colour.
      const i = curInfo.index[Math.floor(y) * w + Math.floor(x)];
      const s = i !== undefined && i !== 255 ? curInfo.swatches[i] : undefined;
      if (s && draft) {
        const c = paletteColourFor(s.hex, draft.palette);
        setDraft((d) => d && { ...d, palette: c.palette });
        armed(c.id);
        setArmed(null);
      }
    }
  };

  const move = (e: PointerEvent<HTMLCanvasElement>) => {
    if (!drag || !cur.pic) return;
    const { x, y } = at(e);
    setDrag({ ...drag, x1: x, y1: y });
  };
  const release = () => {
    if (!drag || !cur.pic) return;
    setDrag(null);
    if (Math.abs(drag.x1 - drag.x0) < 8 || Math.abs(drag.y1 - drag.y0) < 8) return;
    patchView(cur.id, { frame: drag });
    cutWith(frameMask(cur.pic.lab, cur.pic.img.width, cur.pic.img.height, drag, sens));
  };

  const finish = () => {
    if (!draft) return;
    const enc = (v: View) => encodeMask(v.mask!, v.pic!.img.width, v.pic!.img.height);
    const more = views.slice(1).filter((v) => v.pic && v.mask);
    const picture: SavedPicture | undefined =
      pic && mask
        ? {
            dataUrl: pic.dataUrl,
            mask: enc(main),
            guides,
            ...(more.length ? { views: more.map((v) => ({ id: v.id, kind: v.kind as ViewKind, dataUrl: v.pic!.dataUrl, mask: enc(v), ...(v.head ? { head: v.head } : {}) })) } : {}),
          }
        : undefined;
    onDone({ character: draft.character, palette: draft.palette, picture });
  };

  const pipette = useMemo(
    () => (pic && analysis ? { arm: (pick: (id: string) => void) => (setArmed(() => pick), setTracing(null), setShown(null)), armed: !!armed } : null),
    [pic, analysis, armed],
  );
  const tracer = useMemo(
    () => (pic && analysis ? { trace: (id: string | null) => (setTracing(id), setArmed(null), setMiss(false), id && setShown(null)), tracing } : null),
    [pic, analysis, tracing],
  );

  // ─── What the other views say, for her to use or set aside ─────────────────────────────────
  const uid = (prefix: string, xs: { id: string }[]) => {
    let i = xs.length + 1;
    while (xs.some((x) => x.id === `${prefix}${i}`)) i++;
    return `${prefix}${i}`;
  };
  const applyExtra = (kind: ExtraKind, patch: Partial<ExtraSpec>, hex: string, existing?: ExtraSpec) => {
    setDraft((d) => {
      if (!d) return d;
      const c = paletteColourFor(hex, d.palette);
      const extras = d.character.extras ?? [];
      const next = existing
        ? extras.map((x) => (x.id === existing.id ? { ...x, ...patch } : x))
        : [...extras, { ...defaultExtra(kind, heightCm, uid(kind, extras), c.id), ...patch }];
      return { palette: existing ? d.palette : c.palette, character: { ...d.character, extras: next } };
    });
    setFollow(false);
  };
  type Suggestion = { key: string; text: string; actions: { label: string; run: () => void }[] };
  const suggestions: Suggestion[] = [];
  if (draft && step === 2) {
    const ch = draft.character;
    const extras = ch.extras ?? [];
    for (const { view, side, back } of readings) {
      for (const [what, b] of [['snout', side?.snout], ['belly', side?.belly]] as const) {
        if (!b) continue;
        const have = extras.find((x) => x.kind === what);
        const patch = { lengthCm: b.lengthCm, widthCm: b.widthCm, tipCm: r1(0.9 * b.widthCm) };
        if (!have)
          suggestions.push({ key: `${view.id}:${what}`, text: t(what === 'snout' ? 'readSnout' : 'readBelly', { l: num(b.lengthCm), w: num(b.widthCm) }), actions: [{ label: t('readAdd'), run: () => applyExtra(what, patch, b.hex) }] });
        else if (differs(b.lengthCm, have.lengthCm) || differs(b.widthCm, have.widthCm))
          suggestions.push({
            key: `${view.id}:${what}:${have.lengthCm}:${have.widthCm}`,
            text: t(what === 'snout' ? 'readSnoutNow' : 'readBellyNow', { l: num(b.lengthCm), w: num(b.widthCm), l0: num(have.lengthCm), w0: num(have.widthCm) }),
            actions: [{ label: t('readUse'), run: () => applyExtra(what, patch, b.hex, have) }],
          });
      }
      const behind = side?.behind;
      if (behind && !extras.some((x) => x.kind === 'tail' || x.kind === 'wing') && view.pic && view.mask) {
        const add = (k: 'tail' | 'wing') => {
          const vpx = partPixels(view.pic!.img);
          const found = tracedFrom(behind.region, vpx);
          const m = measure(view.mask!, view.pic!.img.width, view.pic!.img.height);
          if (!found || !m) return;
          const d = defaultExtra(k, heightCm, 'x', 'x');
          const r = measurePart(k, view.pic!.img, view.mask!, found, m, heightCm, { at: d.at, count: d.count }, 1, vpx, scaleOf(view, m));
          applyExtra(k, r.patch, r.hex);
          setShown({ view: view.id, region: found.region });
        };
        suggestions.push({
          key: `${view.id}:behind`,
          text: t('readBehind', { l: num(behind.lengthCm) }),
          actions: [
            { label: itemLabel('x_tail'), run: () => add('tail') },
            { label: itemLabel('x_wing'), run: () => add('wing') },
          ],
        });
      }
      if (back && ch.hair && differs(back.hairCm, ch.hair.lengthCm)) {
        const hair = ch.hair;
        const cm = Math.round(back.hairCm * 2) / 2;
        suggestions.push({
          key: `${view.id}:hair:${hair.lengthCm}`,
          text: t('readHair', { cm: num(cm), now: num(hair.lengthCm) }),
          actions: [{ label: t('readUse'), run: () => (setDraft((d) => d && { ...d, character: { ...d.character, hair: { ...hair, lengthCm: cm } } }), setFollow(false)) }],
        });
      }
    }
  }
  const shownSuggestions = suggestions.filter((s) => !ignored.includes(s.key));

  // Over the picture while she taps it; above the form otherwise (the picture is small then, and the note would hide
  // the part just measured).
  const note = tracing ? (miss ? 'tapMiss' : 'tapPart') : armed ? 'pickArmed' : null;
  const hasPicture = !!(file || initial?.picture);
  const steps = hasPicture ? (['stepCut', 'stepMeasure', 'stepParts'] as const) : (['stepParts'] as const);
  const m = measures;
  const sheet = step === 0 && ai === 0 && warned('two_characters') && pic && mask ? figures(mask, pic.img.width, pic.img.height).length : 0;
  const tip = draft ? viewTip(draft.character, views.slice(1).map((v) => v.kind as ViewKind)) : null;
  const shownRegion = shown?.view === cur.id;

  return (
    <div className="overlay" role="dialog" aria-modal="true" aria-label={t('editTitle')}>
      <div className="dialog editor">
        <header className="dialog-head">
          <h2>{t('editTitle')}</h2>
          {hasPicture && (
            <ol className="stepper">
              {steps.map((s, i) => (
                <li key={s} className={i === step ? 'on' : i < step ? 'done' : ''}>
                  <button type="button" disabled={!cur.pic || (i > 0 && !cur.mask)} onClick={() => setStep(i)}>{i + 1}. {t(s)}</button>
                </li>
              ))}
            </ol>
          )}
        </header>

        <div className="dialog-body">
          {hasPicture && (
            <div className="views">
              <div className="view-chips" role="group" aria-label={t('viewsTitle')}>
                {views.map((v, i) => (
                  <button key={v.id} type="button" className={i === ai ? 'on' : ''} aria-pressed={i === ai} onClick={() => switchView(i)}>
                    {i === 0 ? t('viewMain') : t(`view_${v.kind}` as UIKey)}
                    {v.error ? ' ⚠' : ''}
                  </button>
                ))}
                {views.length <= MAX_VIEWS && (
                  <button type="button" className="add-view" onClick={() => addInput.current?.click()}>{t('viewAdd')}</button>
                )}
                <input ref={addInput} type="file" accept="image/*" hidden onChange={addView} />
              </div>
              {views.length === 1 && step !== 1 && <p className="hint">{t(tip ?? 'viewHint')}</p>}
              {views.length > 1 && tip && step === 2 && <p className="hint">{t(tip)}</p>}
              {viewNote && <p className="callout note">{viewNote}</p>}
            </div>
          )}

          {hasPicture && (
            // On the colours step the picture stays in view while she scrolls the form, so the pipette can reach it.
            <div className={`canvas-box${step === 2 ? ' pinned' : ''}${armed || tracing ? ' armed' : ''}`} ref={box}>
              {cur.error && <p className="callout warn">{t('pictureError')}</p>}
              {!cur.pic && !cur.error && <p className="hint">{t('loadingPicture')}</p>}
              {cur.pic && (
                <canvas
                  ref={canvas}
                  className={`${armed || tracing || step < 2 ? 'tappable' : ''}${step === 0 && tool === 'frame' ? ' framing' : ''}`}
                  style={{ width: size.w, height: size.h }}
                  onPointerDown={tap}
                  onPointerMove={move}
                  onPointerUp={release}
                  onPointerCancel={() => setDrag(null)}
                  aria-label={t(step === 0 ? 'cutHint' : step === 1 ? 'measureHint' : tracing ? 'tapPart' : 'pickArmed')}
                />
              )}
              {step === 2 && note && <p className="pin-note">{t(note)}</p>}
            </div>
          )}

          {ai > 0 && step < 2 && cur.pic && (
            <div className="tools view-tools">
              <div className="frow">
                <span className="cpick-label">{t('viewKindQ')}</span>
                <div className="seg small" role="group">
                  {VIEW_KINDS.map((k) => (
                    <button key={k} type="button" className={cur.kind === k ? 'on' : ''} aria-pressed={cur.kind === k} onClick={() => setViewKind(k)}>{t(`view_${k}` as UIKey)}</button>
                  ))}
                </div>
              </div>
              <div className="actions">
                {cur.kind !== 'close' && <button type="button" onClick={() => makeMain(ai)}>{t('viewMakeMain')}</button>}
                <button type="button" onClick={() => removeView(ai)}>{t('viewRemove')}</button>
              </div>
            </div>
          )}

          {step === 0 && cur.pic && (
            <div className="tools">
              <p className={cur.method === 'none' && !cur.frame ? 'callout warn' : 'hint'}>
                {t(tool === 'frame' ? (cur.method === 'none' && !cur.frame ? 'cutNone' : 'frameHint') : cur.method === 'alpha' ? 'cutAlpha' : 'cutHint')}
              </p>
              {ai === 0 && warned('two_characters') && <p className="callout warn">{t('warnTwo')}</p>}
              {sheet >= 2 && (
                <p className="hint">
                  {t('splitHint')}{' '}
                  <button type="button" disabled={splitting} onClick={() => void splitSheet()}>{t('splitSheet')}</button>
                </p>
              )}
              {ai === 0 && warned('touches_edge') && <p className="callout warn">{t('warnEdge')}</p>}
              {ai === 0 && warned('small') && <p className="callout warn">{t('warnSmall')}</p>}
              <div className="seg small" role="group">
                {(
                  [
                    ['frame', 'frameMode'],
                    ['erase', 'eraseMode'],
                    ['restore', 'restoreMode'],
                  ] as const
                ).map(([v, k]) => (
                  <button key={v} type="button" className={tool === v ? 'on' : ''} aria-pressed={tool === v} onClick={() => setTool(v)}>{t(k)}</button>
                ))}
              </div>
              <label className="frow num">
                <span className="cpick-label">{t('sensitivity')}</span>
                <input type="range" min={0.5} max={2.5} step={0.1} value={sens} onChange={(e) => setSens(Number(e.target.value))} />
              </label>
              <div className="actions">
                <button type="button" disabled={!cur.history.length} onClick={() => {
                  patchView(cur.id, (v) => ({ mask: v.history[v.history.length - 1], history: v.history.slice(0, -1) }));
                  if (ai === 0) setFollow(true);
                }}>{t('undo')}</button>
                <button type="button" onClick={() => {
                  const p = cur.pic!;
                  if (cur.frame) return cutWith(frameMask(p.lab, p.img.width, p.img.height, cur.frame, sens));
                  const a = autoMask(p.img, p.lab, sens);
                  patchView(cur.id, { method: a.method });
                  cutWith(a.mask);
                }}>{t('autoCut')}</button>
                {helpers.state.cutout === 'ready' && <button type="button" disabled={cutBusy} onClick={cutWithHelper}>{t('cutHelper')}</button>}
              </div>
              {cutBusy && <p className="progress"><progress /> {t('cutHelperBusy')}</p>}
              {cutNote && !cutBusy && <p className={cutNote === 'cutHelperFailed' ? 'callout warn' : 'hint'}>{t(cutNote)}</p>}
              {helpers.state.cutout !== 'ready' && (
                <p className="hint">
                  {t('cutHelperOffer')} <HelperButton h="cutout" t={t} />
                </p>
              )}
            </div>
          )}

          {step === 1 && ai > 0 && cur.pic && (
            <div className="tools">
              {cur.kind === 'close' && cur.head ? (
                <>
                  <p className="hint">{t('viewHeadHint')}</p>
                  {(['top', 'chin'] as const).map((k) => (
                    <label key={k} className="frow num">
                      <span className="cpick-label">{t(k === 'top' ? 'headTopLine' : 'chinLine')}</span>
                      <input type="range" min={0} max={cur.pic!.img.height - 1} value={cur.head![k]} onChange={(e) => {
                        const v = Number(e.target.value), hd = cur.head!;
                        patchView(cur.id, { head: k === 'top' ? { ...hd, top: Math.min(v, hd.chin - 4) } : { ...hd, chin: Math.max(v, hd.top + 4) } });
                      }} />
                    </label>
                  ))}
                </>
              ) : (
                <p className="hint">{t('viewScaleHint')}</p>
              )}
            </div>
          )}

          {step === 1 && ai === 0 && pic && m && draft && (
            <div className="tools">
              <p className="hint">{t('measureHint')}</p>
              {warned('not_standing_doll') && draft.character.template === 'chibi_standing' && <p className="callout warn">{t('warnNotDoll')}</p>}
              {!m.neckFound && guides.neck === undefined && <p className="callout warn">{t('neckGuess')}</p>}
              <label className="frow num">
                <span className="cpick-label">{t('headEnd')}</span>
                <input type="range" min={m.top + 2} max={m.bottom - 2} value={m.neck} onChange={(e) => {
                  setGuides((g) => ({ ...g, neck: Number(e.target.value) }));
                  setFollow(true);
                }} />
              </label>
              <label className="frow num">
                <span className="cpick-label">{t('legsStart')}</span>
                <input type="range" min={m.neck + 2} max={m.bottom - 2} disabled={m.legs === null} value={m.legs ?? m.bottom - 2} onChange={(e) => {
                  setGuides((g) => ({ ...g, legs: Number(e.target.value) }));
                  setFollow(true);
                }} />
              </label>
              <label className="toggle">
                <input type="checkbox" checked={m.legs === null} onChange={(e) => {
                  setGuides((g) => ({ ...g, legs: e.target.checked ? null : Math.round(m.neck + 0.55 * (m.bottom - m.neck)) }));
                  setFollow(true);
                }} />
                {t('legsHidden')}
              </label>
              <p className="hint">{t('ratioNote', { r: m.ratio.toFixed(2).replace('.', lang === 'pt' ? ',' : '.'), share: Math.round((100 * m.headH) / (m.bottom - m.headTop + 1)) })}</p>
              <div className="frow">
                <span className="cpick-label">{t('proportions')}</span>
                <div className="seg small" role="group">
                  {(['chibi', 'classic'] as const).map((v) => (
                    <button key={v} type="button" className={draft.character.proportions === v ? 'on' : ''} aria-pressed={draft.character.proportions === v}
                      onClick={() => setDraft({ ...draft, character: { ...draft.character, proportions: v } })}>
                      {t(v === 'chibi' ? 'propChibi' : 'propClassic')}{m.proportions === v ? ` (${t('suggested')})` : ''}
                    </button>
                  ))}
                </div>
              </div>
              <div className="frow">
                <span className="cpick-label">{t('headShape')}</span>
                <div className="seg small" role="group">
                  {(['wide_oval', 'round'] as const).map((v) => (
                    <button key={v} type="button" className={draft.character.headShape === v ? 'on' : ''} aria-pressed={draft.character.headShape === v}
                      onClick={() => setDraft({ ...draft, character: { ...draft.character, headShape: v } })}>
                      {t(v === 'round' ? 'headRound' : 'headWideOval')}{m.headShape === v ? ` (${t('suggested')})` : ''}
                    </button>
                  ))}
                </div>
              </div>
            </div>
          )}

          {step === 2 && draft && (
            <PipetteContext.Provider value={pipette}>
            <TracerContext.Provider value={tracer}>
              {hasPicture && <p className={armed || tracing || shownRegion ? 'callout note' : 'hint'}>{t(note ?? (shownRegion ? 'traced' : 'partsHint'))}</p>}
              {tracing && traceBusy && <p className="hint">{t('traceHelperBusy')}</p>}
              {tracing && views.length > 1 && <p className="hint">{t('tapAnyView')}</p>}
              {shownSuggestions.length > 0 && (
                <div className="callout note readings">
                  <b>{t('readTitle')}</b>
                  <ul>
                    {shownSuggestions.map((s) => (
                      <li key={s.key}>
                        {s.text}{' '}
                        {s.actions.map((a) => (
                          <button key={a.label} type="button" className="link" onClick={a.run}>{a.label}</button>
                        ))}{' '}
                        <button type="button" className="link quiet" onClick={() => setIgnored((xs) => [...xs, s.key])}>{t('readIgnore')}</button>
                      </li>
                    ))}
                  </ul>
                </div>
              )}
              <CharacterForm
                character={draft.character}
                palette={draft.palette}
                onPalette={(palette) => setDraft((d) => d && { ...d, palette })}
                lang={lang}
                t={t}
                itemLabel={itemLabel}
                heightCm={heightCm}
                planHint={planHint}
                onChange={(character) => {
                  // A new body plan reads the picture again (until she has changed anything else).
                  if (character.template !== draft.character.template && follow && analysis) {
                    const read = specFromAnalysis(analysis, heightCm, name, character.template);
                    return setDraft((d) => d && { ...d, character: { ...read, id: d.character.id } });
                  }
                  setFollow(false);
                  setDraft((d) => d && { ...d, character });
                }}
              />
            </TracerContext.Provider>
            </PipetteContext.Provider>
          )}
        </div>

        <footer className="dialog-foot">
          <button type="button" onClick={onCancel}>{t('cancel')}</button>
          <span className="spacer" />
          {step > 0 && hasPicture && <button type="button" onClick={() => setStep(step - 1)}>{t('back')}</button>}
          {step < 2 ? (
            <button type="button" className="primary" disabled={!cur.pic || !cur.mask || !draft} onClick={() => setStep(step + 1)}>{t('next')}</button>
          ) : (
            <button type="button" className="primary" disabled={!draft} onClick={finish}>{t('useCharacter')}</button>
          )}
        </footer>
      </div>
    </div>
  );
}
