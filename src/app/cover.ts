import { useSyncExternalStore } from 'react';

/**
 * True while the opening covers the site. The site is built behind the title so it's ready the
 * moment she enters, but nothing behind the cover should spend GPU time drawing frames nobody sees.
 */
let covered = false;
const subs = new Set<() => void>();

export function setCovered(v: boolean) {
  if (v === covered) return;
  covered = v;
  subs.forEach((f) => f());
}

export function useCovered() {
  return useSyncExternalStore(
    (cb) => (subs.add(cb), () => void subs.delete(cb)),
    () => covered,
  );
}
