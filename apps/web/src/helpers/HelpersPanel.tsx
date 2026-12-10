/** "On-device helpers": what each does, its size and licence; download or remove it. */
import type { T } from '../editor/CharacterForm';
import { ENGINE_MB, HELPER_IDS, HELPERS, type HelperId } from './catalog';
import { install, remove, useHelpers } from './useHelpers';

export function HelperButton({ h, t, label }: { h: HelperId; t: T; label?: string }) {
  const { state, progress } = useHelpers();
  if (state[h] === 'downloading')
    return (
      <span className="progress">
        <progress value={progress[h]} max={1} /> {t('helperDownloading', { pct: Math.round(progress[h] * 100) })}
      </span>
    );
  return (
    <>
      <button type="button" onClick={() => install(h)}>{label ?? t('helperDownload')} ({HELPERS[h].mb} MB)</button>
      {state[h] === 'error' && <p className="callout warn">{t('helperError')}</p>}
    </>
  );
}

export function HelpersPanel({ t }: { t: T }) {
  const { state } = useHelpers();
  const any = HELPER_IDS.some((h) => state[h] === 'ready');
  return (
    <details className="measure helpers">
      <summary>{t('helpersTitle')}</summary>
      <p className="hint">{t('helpersIntro')}</p>
      {HELPER_IDS.map((h) => (
        <div key={h} className="helper">
          <div>
            <b>{t(`helper_${h}`)}</b> · {HELPERS[h].mb} MB
            <br />
            <span className="hint">{t(`helperHint_${h}`)} {t('helperLicence', { l: HELPERS[h].licence })}</span>
          </div>
          {state[h] === 'ready' ? (
            <span className="helper-ready">
              {t('helperReady')} <button type="button" className="link" onClick={() => remove(h)}>{t('helperRemove')}</button>
            </span>
          ) : (
            <HelperButton h={h} t={t} />
          )}
        </div>
      ))}
      <p className="hint">{t(any ? 'helperEngineHere' : 'helperEngine', { mb: ENGINE_MB })}</p>
    </details>
  );
}
