/**
 * Picture → character, on the device: 1. cut-out (automatic, fixed with taps), 2. proportions (two guide lines),
 * 3. colours and parts (suggested from the picture, every field editable). Also edits a character without a picture.
 */
import { useEffect, useMemo, useRef, useState, type PointerEvent } from 'react';
import type { UIKey } from '../i18n';
import type { KindScores } from '../helpers/catalog';
import { embed, kindOf, matte, tapAt } from '../helpers/client';
import { HelperButton } from '../helpers/HelpersPanel';
import { growInto, joinCut, pickGuess } from '../helpers/use';
import { useHelpers } from '../helpers/useHelpers';
import { PALETTE, type CharacterSpec, type Lang, type PaletteColor } from '@pontinho/engine';
import { autoMask, decodeMask, encodeMask, frameMask, measure, paintRegion, toLab, type CutMethod, type Img, type Mask, type Rect } from '../picture/analyze';
import { paletteColourFor } from '../picture/colorNames';
import { loadPicture } from '../picture/load';
import { measurePart, partPixels, tracedFrom, tracePart, type Traced } from '../picture/parts';
import { analyse, specFromAnalysis, type PictureWarning, type SavedPicture } from '../picture/toSpec';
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

const BG_TINT = [244, 239, 233];
const MARK = [181, 70, 47];

export function PictureEditor({ lang, t, itemLabel, heightCm, file, initial, onCancel, onDone }: Props) {
  const [pic, setPic] = useState<Pic | null>(null);
  const [error, setError] = useState(false);
  const [mask, setMask] = useState<Mask | null>(null);
  const [method, setMethod] = useState<CutMethod>('border');
  const [history, setHistory] = useState<Mask[]>([]);
  const [tool, setTool] = useState<'frame' | 'erase' | 'restore'>('erase');
  const [frame, setFrame] = useState<Rect | null>(null);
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
  const [shown, setShown] = useState<Uint8Array | null>(null);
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
  const canvas = useRef<HTMLCanvasElement>(null);
  const box = useRef<HTMLDivElement>(null);
  const [size, setSize] = useState({ w: 0, h: 0 });

  // Load the new picture, or the saved one.
  useEffect(() => {
    let live = true;
    const src = file ?? initial?.picture?.dataUrl;
    if (!src) return;
    loadPicture(src)
      .then(({ img, dataUrl }) => {
        if (!live) return;
        const lab = toLab(img);
        setPic({ img, lab, dataUrl: file ? dataUrl : initial!.picture!.dataUrl });
        const saved = !file && initial?.picture ? decodeMask(initial.picture.mask) : null;
        if (saved && saved.w === img.width && saved.h === img.height) setMask(saved.mask);
        else {
          const a = autoMask(img, lab);
          setMask(a.mask);
          setMethod(a.method);
          if (a.method === 'none') setTool('frame');
        }
      })
      .catch(() => live && setError(true));
    return () => {
      live = false;
    };
  }, [file, initial]);

  const outline = useMemo(() => (pic && mask ? measure(mask, pic.img.width, pic.img.height, guides) : null), [pic, mask, guides]);
  const analysis = useMemo(() => (pic && mask ? analyse(pic.img, pic.lab, mask, guides) : null), [pic, mask, guides]);
  const px = useMemo(() => (pic ? partPixels(pic.img) : null), [pic]);
  const measures = analysis?.measures ?? outline;
  const warned = (code: PictureWarning['code']) => !!analysis?.warnings.some((x) => x.code === code);
  const name = draft?.character.name ?? { pt: t('defaultName'), en: t('defaultName') };

  useEffect(() => {
    if (!follow || !analysis) return;
    const character = specFromAnalysis(analysis, heightCm, name, draft?.character.template);
    setDraft({ character: { ...character, id: draft?.character.id ?? character.id }, palette: [...analysis.palette, ...PALETTE] });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [analysis, follow, heightCm]);

  // Fit the canvas in the dialog.
  useEffect(() => {
    if (!pic) return;
    const fit = () => {
      const maxW = box.current?.clientWidth ?? 320;
      // On the colours step the picture is kept small, except while she taps a part to measure (small parts need room).
      const maxH = step === 2 && !tracing ? Math.max(150, window.innerHeight * 0.22) : Math.max(200, window.innerHeight * 0.5);
      const s = Math.min(maxW / pic.img.width, maxH / pic.img.height);
      setSize({ w: Math.round(pic.img.width * s), h: Math.round(pic.img.height * s) });
    };
    fit();
    window.addEventListener('resize', fit);
    return () => window.removeEventListener('resize', fit);
  }, [pic, step, tracing]);

  // Draw: the picture with the background faded, and the guide lines on the proportions step.
  useEffect(() => {
    const c = canvas.current;
    if (!c || !pic || !mask) return;
    const { width: w, height: h, data } = pic.img;
    c.width = w;
    c.height = h;
    const ctx = c.getContext('2d')!;
    const out = ctx.createImageData(w, h);
    for (let i = 0; i < w * h; i++) {
      const a = data[i * 4 + 3] / 255;
      for (let k = 0; k < 3; k++) {
        const v = data[i * 4 + k] * a + 255 * (1 - a);
        out.data[i * 4 + k] = mask[i] ? (step === 2 && shown?.[i] ? v + (MARK[k] - v) * 0.55 : v) : BG_TINT[k] + (v - BG_TINT[k]) * 0.18;
      }
      out.data[i * 4 + 3] = 255;
    }
    ctx.putImageData(out, 0, 0);
    const box = drag ?? (step === 0 ? frame : null);
    if (box) {
      ctx.strokeStyle = '#b9472f';
      ctx.lineWidth = Math.max(2, w / 160);
      ctx.setLineDash([8, 6]);
      ctx.strokeRect(Math.min(box.x0, box.x1), Math.min(box.y0, box.y1), Math.abs(box.x1 - box.x0), Math.abs(box.y1 - box.y0));
      ctx.setLineDash([]);
    }
    if (step === 1 && measures) {
      const line = (y: number, color: string, dash: number[] = []) => {
        ctx.strokeStyle = color;
        ctx.lineWidth = Math.max(2, w / 160);
        ctx.setLineDash(dash);
        ctx.beginPath();
        ctx.moveTo(0, y + 0.5);
        ctx.lineTo(w, y + 0.5);
        ctx.stroke();
      };
      line(measures.top, '#9a8a80', [6, 6]);
      line(measures.bottom, '#9a8a80', [6, 6]);
      line(measures.neck, '#e0662c');
      if (measures.legs !== null) line(measures.legs, '#2f6fd1');
      ctx.setLineDash([]);
      ctx.strokeStyle = '#e0662c';
      ctx.beginPath();
      const y = measures.headTop + measures.headH / 2;
      ctx.moveTo(measures.cx - measures.headW / 2, y);
      ctx.lineTo(measures.cx + measures.headW / 2, y);
      ctx.stroke();
    }
  }, [pic, mask, step, measures, drag, frame, shown]);

  const at = (e: PointerEvent<HTMLCanvasElement>) => {
    const r = e.currentTarget.getBoundingClientRect();
    return { x: ((e.clientX - r.left) / r.width) * pic!.img.width, y: ((e.clientY - r.top) / r.height) * pic!.img.height };
  };
  const cutWith = (next: Mask) => {
    setHistory((hs) => (mask ? [...hs.slice(-19), mask] : hs));
    setMask(next);
    setFollow(true);
  };
  /** The tracing helper's embedding of this picture: computed once, when she first taps a part to measure. */
  const prepareTrace = () => {
    if (!pic || helpers.state.trace !== 'ready') return null;
    if (embedded.current.pic !== pic) {
      setTraceBusy(true);
      embedded.current = { pic, ready: embed(pic.img).finally(() => setTraceBusy(false)) };
    }
    return embedded.current.ready;
  };
  useEffect(() => {
    if (tracing) prepareTrace()?.catch(() => undefined);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tracing, pic, helpers.state.trace]);

  // "What is it?": looks at the picture once, on the colours and parts step.
  useEffect(() => {
    if (step !== 2 || !pic || helpers.state.kind !== 'ready' || kindTried.current === pic) return;
    kindTried.current = pic;
    kindOf(pic.img)
      .then((scores) => setKind({ pic, scores }))
      .catch(() => setKind({ pic, scores: [] }));
  }, [step, pic, helpers.state.kind]);
  const planHint = helpers.state.kind !== 'ready' || !pic ? null : kind?.pic === pic ? (kind.scores[0] ?? null) : 'busy';

  const cutWithHelper = async () => {
    if (!pic || !mask) return;
    setCutBusy(true);
    setCutNote(null);
    try {
      cutWith(joinCut(await matte(pic.img), mask));
      setCutNote('cutHelperDone');
    } catch {
      setCutNote('cutHelperFailed');
    }
    setCutBusy(false);
  };

  /** Measures the extra part she tapped, and fills in its card: by the tracing helper's shape when it is here. */
  const measureTap = async (id: string, x: number, y: number) => {
    if (!pic || !mask || !analysis || !px || !draft) return;
    const x0 = draft.character.extras?.find((q) => q.id === id);
    if (!x0) return setTracing(null);
    let found: Traced | null = tracePart(pic.img, mask, x, y, 1, px);
    const ready = prepareTrace();
    if (ready) {
      try {
        await ready;
        const region = growInto(found?.region ?? null, pickGuess(await tapAt(x, y), mask), px.c);
        found = (region && tracedFrom(region, px)) ?? found;
      } catch {
        /* the colour tracing stands */
      }
    }
    if (!found) return setMiss(true);
    const r = measurePart(x0.kind, pic.img, mask, found, analysis.measures, heightCm, { at: x0.at, count: x0.count }, 1, px);
    setDraft((d) => {
      if (!d) return d;
      const c = paletteColourFor(r.hex, d.palette);
      const extras = (d.character.extras ?? []).map((q) => (q.id === id ? { ...q, ...r.patch, color: c.id } : q));
      return { palette: c.palette, character: { ...d.character, extras } };
    });
    setFollow(false);
    setShown(found.region);
    setMiss(false);
    setTracing(null);
  };

  const tap = (e: PointerEvent<HTMLCanvasElement>) => {
    if (!pic || !mask) return;
    const { x, y } = at(e);
    if (step === 0 && tool === 'frame') {
      e.currentTarget.setPointerCapture(e.pointerId);
      setDrag({ x0: x, y0: y, x1: x, y1: y });
    } else if (step === 0) {
      cutWith(paintRegion(pic.lab, pic.img.width, pic.img.height, mask, x, y, tool === 'erase' ? 0 : 1, sens, frame ?? undefined));
    } else if (step === 1) {
      // A tap moves the nearer guide line.
      if (!measures) return;
      const toNeck = Math.abs(y - measures.neck), toLegs = measures.legs === null ? Infinity : Math.abs(y - measures.legs);
      setGuides((g) => (toNeck <= toLegs ? { ...g, neck: Math.round(y) } : { ...g, legs: Math.round(y) }));
    } else if (tracing && analysis && px && draft) {
      void measureTap(tracing, x, y);
    } else if (armed && analysis) {
      const i = analysis.index[Math.floor(y) * pic.img.width + Math.floor(x)];
      if (i !== undefined && i !== 255) {
        armed(analysis.palette[i].id);
        setArmed(null);
      }
    }
  };

  const move = (e: PointerEvent<HTMLCanvasElement>) => {
    if (!drag || !pic) return;
    const { x, y } = at(e);
    setDrag({ ...drag, x1: x, y1: y });
  };
  const release = () => {
    if (!drag || !pic) return;
    setDrag(null);
    if (Math.abs(drag.x1 - drag.x0) < 8 || Math.abs(drag.y1 - drag.y0) < 8) return;
    setFrame(drag);
    cutWith(frameMask(pic.lab, pic.img.width, pic.img.height, drag, sens));
  };

  const finish = () => {
    if (!draft) return;
    const picture = pic && mask ? { dataUrl: pic.dataUrl, mask: encodeMask(mask, pic.img.width, pic.img.height), guides } : undefined;
    // Keep only the picture colours the character uses, plus the standard yarns.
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
  // Over the picture while she taps it; above the form otherwise (the picture is small then, and the note would hide
  // the part just measured).
  const note = tracing ? (miss ? 'tapMiss' : 'tapPart') : armed ? 'pickArmed' : null;
  const hasPicture = !!(file || initial?.picture);
  const steps = hasPicture ? (['stepCut', 'stepMeasure', 'stepParts'] as const) : (['stepParts'] as const);
  const m = measures;

  return (
    <div className="overlay" role="dialog" aria-modal="true" aria-label={t('editTitle')}>
      <div className="dialog editor">
        <header className="dialog-head">
          <h2>{t('editTitle')}</h2>
          {hasPicture && (
            <ol className="stepper">
              {steps.map((s, i) => (
                <li key={s} className={i === step ? 'on' : i < step ? 'done' : ''}>
                  <button type="button" disabled={!pic || (i > 0 && !mask)} onClick={() => setStep(i)}>{i + 1}. {t(s)}</button>
                </li>
              ))}
            </ol>
          )}
        </header>

        <div className="dialog-body">
          {hasPicture && (
            // On the colours step the picture stays in view while she scrolls the form, so the pipette can reach it.
            <div className={`canvas-box${step === 2 ? ' pinned' : ''}${armed || tracing ? ' armed' : ''}`} ref={box}>
              {error && <p className="callout warn">{t('pictureError')}</p>}
              {!pic && !error && <p className="hint">{t('loadingPicture')}</p>}
              {pic && (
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

          {step === 0 && pic && (
            <div className="tools">
              <p className={method === 'none' && !frame ? 'callout warn' : 'hint'}>
                {t(tool === 'frame' ? (method === 'none' && !frame ? 'cutNone' : 'frameHint') : method === 'alpha' ? 'cutAlpha' : 'cutHint')}
              </p>
              {warned('two_characters') && <p className="callout warn">{t('warnTwo')}</p>}
              {warned('touches_edge') && <p className="callout warn">{t('warnEdge')}</p>}
              {warned('small') && <p className="callout warn">{t('warnSmall')}</p>}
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
                <button type="button" disabled={!history.length} onClick={() => {
                  setMask(history[history.length - 1]);
                  setHistory((hs) => hs.slice(0, -1));
                }}>{t('undo')}</button>
                <button type="button" onClick={() => {
                  if (frame) return cutWith(frameMask(pic.lab, pic.img.width, pic.img.height, frame, sens));
                  const a = autoMask(pic.img, pic.lab, sens);
                  setMethod(a.method);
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

          {step === 1 && pic && m && draft && (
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
              {hasPicture && <p className={armed || tracing || shown ? 'callout note' : 'hint'}>{t(note ?? (shown ? 'traced' : 'partsHint'))}</p>}
              {tracing && traceBusy && <p className="hint">{t('traceHelperBusy')}</p>}
              <CharacterForm
                character={draft.character}
                palette={draft.palette}
                lang={lang}
                t={t}
                itemLabel={itemLabel}
                heightCm={heightCm}
                planHint={planHint}
                onChange={(character) => {
                  // A new body plan reads the picture again (until she has changed anything else).
                  if (character.template !== draft.character.template && follow && analysis) {
                    const read = specFromAnalysis(analysis, heightCm, name, character.template);
                    return setDraft({ ...draft, character: { ...read, id: draft.character.id } });
                  }
                  setFollow(false);
                  setDraft({ ...draft, character });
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
            <button type="button" className="primary" disabled={!pic || !mask || !draft} onClick={() => setStep(step + 1)}>{t('next')}</button>
          ) : (
            <button type="button" className="primary" disabled={!draft} onClick={finish}>{t('useCharacter')}</button>
          )}
        </footer>
      </div>
    </div>
  );
}
