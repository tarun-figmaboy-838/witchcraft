/**
 * Comic word-by-word text: each word pops in (rise + squash) in turn, spread across `seconds`
 * so it lands with the voice-over. Screen readers get the whole line at once; reduced motion shows
 * it immediately (CSS).
 */
import type { CSSProperties } from 'react';

export function WordReveal({ text, seconds, className, delay = 0 }: { readonly text: string; readonly seconds: number; readonly className?: string; readonly delay?: number }) {
  const words = text.split(/(\s+)/).filter((w) => w.length > 0);
  const count = words.filter((w) => !/^\s+$/.test(w)).length || 1;
  // Finish a little before the voice does (people read slightly ahead of speech).
  const step = (Math.max(0.6, seconds) * 0.88) / count;
  let index = 0;
  return (
    <span className={`words${className ? ` ${className}` : ''}`}>
      <span className="visually-hidden">{text}</span>
      <span aria-hidden="true">
        {words.map((w, i) =>
          /^\s+$/.test(w) ? (
            <span key={i}> </span>
          ) : (
            <span key={i} className="word" style={{ ['--d' as string]: `${(delay + index++ * step).toFixed(3)}s` } as CSSProperties}>
              {w}
            </span>
          ),
        )}
      </span>
    </span>
  );
}
