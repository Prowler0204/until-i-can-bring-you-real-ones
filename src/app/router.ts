import { useSyncExternalStore } from 'react';

/** Tiny hash router — works on GitHub Pages without 404 tricks. */
export interface Route {
  path: string; // e.g. "/studio"
  params: URLSearchParams;
  hash: string; // raw hash after path (used by share links: #/gift/<payload>)
  rest: string;
}

function parse(): Route {
  const raw = window.location.hash.replace(/^#/, '') || '/';
  const [pathPart, query = ''] = raw.split('?');
  const segs = pathPart.split('/').filter(Boolean);
  const path = '/' + (segs[0] ?? '');
  return { path, params: new URLSearchParams(query), hash: raw, rest: segs.slice(1).join('/') };
}

let current = parse();
const listeners = new Set<() => void>();
window.addEventListener('hashchange', () => {
  current = parse();
  listeners.forEach((l) => l());
});

export function useRoute(): Route {
  return useSyncExternalStore(
    (cb) => {
      listeners.add(cb);
      return () => listeners.delete(cb);
    },
    () => current,
  );
}

export function navigate(to: string, replace = false) {
  const h = '#' + to;
  if (replace) {
    history.replaceState(null, '', h);
    current = parse();
    listeners.forEach((l) => l());
  } else window.location.hash = to;
}

export const href = (to: string) => '#' + to;
