import { create } from 'zustand';
import { useEffect, type ReactNode } from 'react';

// ── toasts ──
interface Toast {
  id: number;
  text: string;
  kind: 'info' | 'error';
}
export const useToasts = create<{ items: Toast[]; push: (text: string, kind?: 'info' | 'error') => void }>((set, get) => ({
  items: [],
  push: (text, kind = 'info') => {
    const id = Date.now() + Math.random();
    set({ items: [...get().items, { id, text, kind }] });
    setTimeout(() => set({ items: get().items.filter((t) => t.id !== id) }), kind === 'error' ? 7000 : 3200);
  },
}));
export const toast = (text: string, kind: 'info' | 'error' = 'info') => useToasts.getState().push(text, kind);

export function Toasts() {
  const items = useToasts((s) => s.items);
  return (
    <div className="toast-host" role="status" aria-live="polite">
      {items.map((t) => (
        <div key={t.id} className={'toast ' + t.kind}>
          {t.text}
        </div>
      ))}
    </div>
  );
}

// ── modal ──
export function Modal({ title, children, onClose, actions, wide }: { title: string; children: ReactNode; onClose: () => void; actions?: ReactNode; wide?: boolean }) {
  useEffect(() => {
    const k = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', k);
    return () => window.removeEventListener('keydown', k);
  }, [onClose]);
  return (
    <div className="modal-backdrop" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div className="modal" role="dialog" aria-modal="true" aria-label={title} style={wide ? { width: 'min(880px, 100%)' } : undefined}>
        <h2>{title}</h2>
        {children}
        {actions && <div className="modal-actions">{actions}</div>}
      </div>
    </div>
  );
}

// ── icons (single-weight line icons, original) ──
const P = { fill: 'none', stroke: 'currentColor', strokeWidth: 1.5, strokeLinecap: 'round' as const, strokeLinejoin: 'round' as const };
export const Icon = {
  sun: () => (
    <svg viewBox="0 0 24 24" width="18" height="18" {...P}>
      <circle cx="12" cy="12" r="4" />
      <path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4" />
    </svg>
  ),
  moon: () => (
    <svg viewBox="0 0 24 24" width="18" height="18" {...P}>
      <path d="M20 14.5A8 8 0 0 1 9.5 4a8 8 0 1 0 10.5 10.5z" />
    </svg>
  ),
  dusk: () => (
    <svg viewBox="0 0 24 24" width="18" height="18" {...P}>
      <path d="M3 17h18M6 13a6 6 0 0 1 12 0M12 3v3M5 7l1.5 1.5M19 7l-1.5 1.5" />
    </svg>
  ),
  sound: () => (
    <svg viewBox="0 0 24 24" width="18" height="18" {...P}>
      <path d="M4 10v4h3l5 4V6L7 10H4zM16 9a4 4 0 0 1 0 6M18.5 6.5a8 8 0 0 1 0 11" />
    </svg>
  ),
  mute: () => (
    <svg viewBox="0 0 24 24" width="18" height="18" {...P}>
      <path d="M4 10v4h3l5 4V6L7 10H4zM17 10l4 4M21 10l-4 4" />
    </svg>
  ),
  home: () => (
    <svg viewBox="0 0 24 24" {...P}>
      <path d="M12 3c2.5 2.6 2.5 6.4 0 9-2.5-2.6-2.5-6.4 0-9zM12 12v9M12 16c-2-2-5-2-7 0 2 2 5 2 7 0zM12 18c2-2 5-2 7 0-2 2-5 2-7 0z" />
    </svg>
  ),
  library: () => (
    <svg viewBox="0 0 24 24" {...P}>
      <rect x="4" y="3" width="16" height="18" rx="1.5" />
      <path d="M8 3v18M12 8c1.5 0 3 1 3 2.5S13.5 13 12 13s-3-1-3-2.5" />
    </svg>
  ),
  studio: () => (
    <svg viewBox="0 0 24 24" {...P}>
      <circle cx="9" cy="7" r="2.5" />
      <circle cx="15" cy="6" r="2.5" />
      <circle cx="12" cy="11" r="2.5" />
      <path d="M12 13.5v4M9 9.5l2 8M15 8.5l-2 9M7 15l5 6 5-6" />
    </svg>
  ),
  collection: () => (
    <svg viewBox="0 0 24 24" {...P}>
      <path d="M12 3l1.8 4.1 4.5.4-3.4 3 1 4.4L12 12.6 8.1 14.9l1-4.4-3.4-3 4.5-.4z" />
      <path d="M5 19l2-1M19 19l-2-1M12 21v-2" />
    </svg>
  ),
  letter: () => (
    <svg viewBox="0 0 24 24" {...P}>
      <rect x="3" y="5" width="18" height="14" rx="1.5" />
      <path d="M3 7l9 6 9-6" />
    </svg>
  ),
  settings: () => (
    <svg viewBox="0 0 24 24" width="18" height="18" {...P}>
      <path d="M4 7h10M18 7h2M4 17h4M12 17h8" />
      <circle cx="16" cy="7" r="2" />
      <circle cx="10" cy="17" r="2" />
    </svg>
  ),
  undo: () => (
    <svg viewBox="0 0 24 24" width="18" height="18" {...P}>
      <path d="M9 14L4 9l5-5M4 9h10a6 6 0 0 1 0 12h-3" />
    </svg>
  ),
  redo: () => (
    <svg viewBox="0 0 24 24" width="18" height="18" {...P}>
      <path d="M15 14l5-5-5-5M20 9H10a6 6 0 0 0 0 12h3" />
    </svg>
  ),
  plus: () => (
    <svg viewBox="0 0 24 24" width="16" height="16" {...P}>
      <path d="M12 5v14M5 12h14" />
    </svg>
  ),
  close: () => (
    <svg viewBox="0 0 24 24" width="18" height="18" {...P}>
      <path d="M6 6l12 12M18 6L6 18" />
    </svg>
  ),
  heart: ({ filled }: { filled?: boolean }) => (
    <svg viewBox="0 0 24 24" width="16" height="16" {...P} fill={filled ? 'currentColor' : 'none'}>
      <path d="M12 20s-7-4.4-7-10a4 4 0 0 1 7-2.6A4 4 0 0 1 19 10c0 5.6-7 10-7 10z" />
    </svg>
  ),
  camera: () => (
    <svg viewBox="0 0 24 24" width="18" height="18" {...P}>
      <path d="M4 8h3l2-3h6l2 3h3v11H4z" />
      <circle cx="12" cy="13" r="3.5" />
    </svg>
  ),
  sparkle: () => (
    <svg viewBox="0 0 24 24" width="16" height="16" {...P}>
      <path d="M12 3l1.6 5.4L19 10l-5.4 1.6L12 17l-1.6-5.4L5 10l5.4-1.6zM19 16l.7 2.3L22 19l-2.3.7L19 22l-.7-2.3L16 19l2.3-.7z" />
    </svg>
  ),
  gift: () => (
    <svg viewBox="0 0 24 24" width="18" height="18" {...P}>
      <rect x="3" y="9" width="18" height="12" rx="1" />
      <path d="M3 13h18M12 9v12M12 9c-1-3-5-4-5-1.5S10 9 12 9zM12 9c1-3 5-4 5-1.5S14 9 12 9z" />
    </svg>
  ),
  trash: () => (
    <svg viewBox="0 0 24 24" width="16" height="16" {...P}>
      <path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13" />
    </svg>
  ),
  copy: () => (
    <svg viewBox="0 0 24 24" width="16" height="16" {...P}>
      <rect x="8" y="8" width="12" height="12" rx="1.5" />
      <path d="M16 8V4H4v12h4" />
    </svg>
  ),
  search: () => (
    <svg viewBox="0 0 24 24" width="16" height="16" {...P}>
      <circle cx="11" cy="11" r="6" />
      <path d="M20 20l-4.5-4.5" />
    </svg>
  ),
};

/** Brand mark — a sunflower drawn as a star chart. */
export function BrandMark({ size = 26 }: { size?: number }) {
  return (
    <svg className="brand-mark" viewBox="0 0 32 32" width={size} height={size} aria-hidden="true">
      {Array.from({ length: 13 }, (_, i) => {
        const a = (i / 13) * Math.PI * 2;
        return <ellipse key={i} cx={16 + Math.cos(a) * 9} cy={16 + Math.sin(a) * 9} rx="4.6" ry="1.7" transform={`rotate(${(a * 180) / Math.PI} ${16 + Math.cos(a) * 9} ${16 + Math.sin(a) * 9})`} fill="var(--accent-bright)" />;
      })}
      <circle cx="16" cy="16" r="5.6" fill="#3a2414" />
      <circle cx="16" cy="16" r="5.6" fill="none" stroke="var(--accent-bright)" strokeOpacity=".5" strokeDasharray="1 1.6" />
    </svg>
  );
}
