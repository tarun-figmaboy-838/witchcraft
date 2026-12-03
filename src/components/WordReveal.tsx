/**
 * Comic word-by-word text: each word pops in (rise + squash) as the voice says it — at its
 * measured time (`times`, from the clip's word timing) or, without one, spread evenly over
 * `seconds`. Screen readers get the whole line at once; reduced motion shows it immediately (CSS).
 */
import type { CSSProperties } from 'react';
import { segmentLine } from './emphasis';
import { FractionText } from './StackedFraction';

interface Props {
  readonly text: string;
  readonly seconds: number;
  readonly className?: string;
  /** Seconds before the first word (added to every word). */
  readonly delay?: number;
  /** When each word is heard, in seconds (one per word of `text`). */
  readonly times?: readonly number[] | null;
}

export function WordReveal({ text, seconds, className, delay = 0, times }: Props) {
  // Words, spaces, and focus phrases kept whole (amounts, + Add, "too much": CSS .kw in bubbles).
  const pieces = segmentLine(text);
  const count = pieces.reduce((n, p) => n + p.words, 0) || 1;
  // Even pacing: finish a little before the voice does (people read slightly ahead of speech).
  const step = (Math.max(0.6, seconds) * 0.88) / count;
  const parts = pieces.map((piece, i) => {
    if (piece.words === 0) return <span key={i}> </span>;
    // A phrase pops in when its first word is said.
    const at = delay + (times?.[piece.first] ?? piece.first * step);
    return (
      <span key={i} className={`word${piece.kind ? ` kw kw--${piece.kind}` : ''}`} style={{ ['--d' as string]: `${at.toFixed(3)}s` } as CSSProperties}>
        <FractionText text={piece.text} />
      </span>
    );
  });
  return (
    <span className={`words${className ? ` ${className}` : ''}`}>
      <span className="visually-hidden">{text}</span>
      <span aria-hidden="true">{parts}</span>
    </span>
  );
}
