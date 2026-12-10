/**
 * A colour of her own, picked by eye: she taps (or drags on) a map of colours, softens it if she wants, or taps a grey.
 * The preview shows the colour with its yarn name. A hex code is shown, and she may type one, but never has to.
 */
import { useEffect, useRef, useState, type KeyboardEvent, type PointerEvent } from 'react';
import type { Lang } from '@pontinho/engine';
import { nameColor } from '../picture/colorNames';
import type { T } from './CharacterForm';
import { greyAt, hexOf, hexToHsl, hslToRgb, mapAt, mapPlace, mixOf, nudge, S_MIN, type Mix } from './mixer';

const MAP_W = 360, MAP_H = 150, GREY_H = 28;

interface Props {
  /** The colour to start from (the one chosen now), if any. */
  start?: string;
  lang: Lang;
  t: T;
  onUse: (hex: string) => void;
  onCancel: () => void;
}

export function ColorMixer({ start, lang, t, onUse, onCancel }: Props) {
  const [mix, setMix] = useState<Mix>(() => mixOf(start));
  const [code, setCode] = useState<string | null>(null);
  const map = useRef<HTMLCanvasElement>(null);
  const greys = useRef<HTMLCanvasElement>(null);
  const hex = hexOf(mix);

  // The map, drawn at the chosen softness so it shows what she gets.
  useEffect(() => {
    const c = map.current;
    if (!c) return;
    const ctx = c.getContext('2d')!;
    const img = ctx.createImageData(MAP_W, MAP_H);
    for (let y = 0; y < MAP_H; y++)
      for (let x = 0; x < MAP_W; x++) {
        const { h, l } = mapAt(x / (MAP_W - 1), y / (MAP_H - 1));
        const [r, g, b] = hslToRgb(h, mix.s, l);
        img.data.set([r, g, b, 255], (y * MAP_W + x) * 4);
      }
    ctx.putImageData(img, 0, 0);
    if (!mix.grey) {
      const { u, v } = mapPlace(mix);
      ring(ctx, u * (MAP_W - 1), v * (MAP_H - 1), mix.l);
    }
  }, [mix]);

  useEffect(() => {
    const c = greys.current;
    if (!c) return;
    const ctx = c.getContext('2d')!;
    for (let x = 0; x < MAP_W; x++) {
      const v = Math.round(greyAt(x / (MAP_W - 1)) * 255);
      ctx.fillStyle = `rgb(${v},${v},${v})`;
      ctx.fillRect(x, 0, 1, GREY_H);
    }
    if (mix.grey) ring(ctx, (1 - mix.l) * (MAP_W - 1), GREY_H / 2, mix.l);
  }, [mix]);

  const spot = (e: PointerEvent<HTMLCanvasElement>) => {
    const r = e.currentTarget.getBoundingClientRect();
    return { u: (e.clientX - r.left) / r.width, v: (e.clientY - r.top) / r.height };
  };
  const onMap = (e: PointerEvent<HTMLCanvasElement>) => {
    const at = mapAt(spot(e).u, spot(e).v);
    setMix((m) => ({ ...m, ...at, grey: false }));
    setCode(null);
  };
  const onGrey = (e: PointerEvent<HTMLCanvasElement>) => {
    // Read the tap now: the event is gone by the time React applies the change.
    const l = greyAt(spot(e).u);
    setMix((m) => ({ ...m, l, grey: true }));
    setCode(null);
  };
  /** Tap, or press and drag: the pointer stays with the map (or the greys) while she drags. */
  const dragging = useRef<HTMLCanvasElement | null>(null);
  const drag = (pick: (e: PointerEvent<HTMLCanvasElement>) => void) => ({
    onPointerDown: (e: PointerEvent<HTMLCanvasElement>) => {
      pick(e);
      dragging.current = e.currentTarget;
      try {
        e.currentTarget.setPointerCapture(e.pointerId);
      } catch {
        /* the drag still follows while the pointer is over it */
      }
    },
    onPointerMove: (e: PointerEvent<HTMLCanvasElement>) => {
      if (dragging.current === e.currentTarget) pick(e);
    },
    onPointerUp: () => (dragging.current = null),
    onPointerCancel: () => (dragging.current = null),
  });
  const keys = (e: KeyboardEvent<HTMLCanvasElement>) => {
    const next = nudge(mix, e.key);
    if (!next) return;
    e.preventDefault();
    setMix(next);
    setCode(null);
  };
  const typed = (v: string) => {
    setCode(v);
    const hsl = hexToHsl(v);
    if (hsl) setMix(mixOf(v));
  };

  const name = nameColor(hex)[lang];
  return (
    <div className="mixer" role="group" aria-label={t('customColor')}>
      <p className="hint">{t('mixerHint')}</p>
      <canvas
        ref={map}
        className="mixer-map"
        width={MAP_W}
        height={MAP_H}
        tabIndex={0}
        aria-label={t('mixerMap')}
        onKeyDown={keys}
        {...drag(onMap)}
      />
      <span className="cpick-label">{t('mixerSoft')}</span>
      <label className="mixer-soft">
        <span className="mixer-ends">{t('mixerSoftLow')}</span>
        <input
          type="range"
          min={S_MIN}
          max={1}
          step={0.01}
          value={mix.s}
          disabled={mix.grey}
          style={{ background: `linear-gradient(to right, ${hexOf({ ...mix, s: S_MIN, grey: false })}, ${hexOf({ ...mix, s: 1, grey: false })})` }}
          aria-label={t('mixerSoft')}
          onChange={(e) => {
            const s = Number(e.target.value);
            setMix((m) => ({ ...m, s }));
          }}
        />
        <span className="mixer-ends">{t('mixerSoftHigh')}</span>
      </label>
      <span className="cpick-label">{t('mixerGreys')}</span>
      <canvas ref={greys} className="mixer-greys" width={MAP_W} height={GREY_H} aria-label={t('mixerGreys')} {...drag(onGrey)} />
      <div className="mixer-out">
        <span className="mixer-swatch" style={{ background: hex }} aria-hidden="true" />
        <span>
          <b>{t('mixerLooks', { name })}</b>
          <label className="mixer-code">
            {t('mixerCode')}{' '}
            <input type="text" inputMode="text" spellCheck={false} maxLength={7} size={8} value={code ?? hex} onChange={(e) => typed(e.target.value)} />
          </label>
        </span>
      </div>
      <div className="actions">
        <button type="button" onClick={onCancel}>{t('cancel')}</button>
        <button type="button" className="primary" onClick={() => onUse(hex)}>{t('mixerUse')}</button>
      </div>
    </div>
  );
}

/** The marker: a ring in black on light colours and in white on dark ones. */
function ring(ctx: CanvasRenderingContext2D, x: number, y: number, l: number) {
  ctx.lineWidth = 3;
  ctx.strokeStyle = l > 0.6 ? '#1d1d1f' : '#ffffff';
  ctx.beginPath();
  ctx.arc(x, y, 8, 0, Math.PI * 2);
  ctx.stroke();
}
