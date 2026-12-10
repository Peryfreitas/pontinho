/** Which on-device helpers are here, and their downloads in progress: one store for the whole page. */
import { useSyncExternalStore } from 'react';
import { HELPER_IDS, type HelperId } from './catalog';
import { install as installHelper, installed, remove as removeHelper, warm } from './client';

export type HelperState = 'absent' | 'downloading' | 'ready' | 'error';
type Snap = { state: Record<HelperId, HelperState>; progress: Record<HelperId, number> };

let snap: Snap = { state: { cutout: 'absent', trace: 'absent', kind: 'absent' }, progress: { cutout: 0, trace: 0, kind: 0 } };
const subs = new Set<() => void>();
const set = (f: (s: Snap) => Snap) => {
  snap = f(snap);
  subs.forEach((s) => s());
};

let checked = false;
function check() {
  if (checked) return;
  checked = true;
  installed()
    .then((have) => {
      if (HELPER_IDS.some((h) => have[h])) warm();
      set((s) => ({ ...s, state: Object.fromEntries(HELPER_IDS.map((h) => [h, have[h] ? 'ready' : s.state[h]])) as Snap['state'] }));
    })
    .catch(() => undefined);
}

export async function install(h: HelperId) {
  set((s) => ({ state: { ...s.state, [h]: 'downloading' }, progress: { ...s.progress, [h]: 0 } }));
  try {
    await installHelper(h, (f) => set((s) => ({ ...s, progress: { ...s.progress, [h]: f } })));
    set((s) => ({ ...s, state: { ...s.state, [h]: 'ready' } }));
  } catch {
    set((s) => ({ ...s, state: { ...s.state, [h]: 'error' } }));
  }
}

export async function remove(h: HelperId) {
  await removeHelper(h);
  set((s) => ({ ...s, state: { ...s.state, [h]: 'absent' }, progress: { ...s.progress, [h]: 0 } }));
}

export function useHelpers(): Snap {
  return useSyncExternalStore(
    (f) => {
      check();
      subs.add(f);
      return () => subs.delete(f);
    },
    () => snap,
  );
}
