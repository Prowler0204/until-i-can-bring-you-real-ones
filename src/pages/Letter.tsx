import { useEffect } from 'react';

/** A letter on stationery, opened from its envelope. Text is rendered as plain text (never HTML). */
export default function Letter({ title, body, signoff, from, date, onClose, placeholder }: { title: string; body: string; signoff?: string; from?: string; date?: string; onClose: () => void; placeholder?: boolean }) {
  useEffect(() => {
    const k = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', k);
    return () => window.removeEventListener('keydown', k);
  }, [onClose]);
  return (
    <div className="letter-backdrop" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <article className="letter" role="dialog" aria-modal="true" aria-label={title}>
        {placeholder && <p className="letter-flag">This is a placeholder. The real letter arrives in a private gift pack.</p>}
        {date && <p className="letter-date">{date}</p>}
        <h2 className="letter-title">{title}</h2>
        <div className="letter-body">
          {body.split(/\n{2,}/).map((p, i) => (
            <p key={i}>
              {p.split('\n').map((line, j, arr) => (
                <span key={j}>
                  {line}
                  {j < arr.length - 1 && <br />}
                </span>
              ))}
            </p>
          ))}
        </div>
        {(signoff || from) && (
          <p className="letter-sign">
            {signoff && <span className="serif">{signoff}</span>}
            {from && <span className="script">{from}</span>}
          </p>
        )}
        <button className="btn small letter-close" onClick={onClose}>
          Fold it away
        </button>
      </article>
    </div>
  );
}
