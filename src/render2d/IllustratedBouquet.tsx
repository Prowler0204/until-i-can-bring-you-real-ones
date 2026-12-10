import { useMemo } from 'react';
import type { BouquetDoc } from '../bouquet/schema';
import type { IllustrationStyle } from '../app/settings';
import { illustrate } from './illustrate';
import { downloadBlob, safeFileName } from '../render3d/exporter';

export default function IllustratedBouquet({ doc, style, selected, onSelect, exportable = true }: { doc: BouquetDoc; style: IllustrationStyle; selected?: string | null; onSelect?: (id: string | null) => void; exportable?: boolean }) {
  const res = useMemo(() => illustrate(doc, style, selected), [doc, style, selected]);
  return (
    <div className={'illustrated ill-' + style}>
      <div
        className="ill-svg"
        role="img"
        aria-label={`Illustrated bouquet, ${style} style`}
        onClick={(e) => {
          const g = (e.target as Element).closest('[data-uid]');
          onSelect?.(g ? g.getAttribute('data-uid') : null);
        }}
        // svg is generated entirely by our code; user text is escaped in illustrate()
        dangerouslySetInnerHTML={{ __html: res.svg }}
      />
      {exportable && doc.stems.length > 0 && (
        <button className="btn small ill-export" onClick={() => downloadBlob(new Blob([res.svg], { type: 'image/svg+xml' }), `${safeFileName(doc.name)}-${style}.svg`)}>
          Download SVG
        </button>
      )}
    </div>
  );
}
