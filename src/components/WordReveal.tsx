/**
 * Comic word-by-word text: each word pops in (rise + squash) as the voice says it — at its
 * measured time (`times`, from the clip's word timing) or, without one, spread evenly over
 * `seconds`. Screen readers get the whole line at once; reduced motion shows it immediately (CSS).
 */
import type { CSSProperties } from 'react';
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
  const words = text.split(/(\s+)/).filter((w) => w.length > 0);
  const count = words.filter((w) => !/^\s+$/.test(w)).length || 1;
  // Even pacing: finish a little before the voice does (people read slightly ahead of speech).
  const step = (Math.max(0.6, seconds) * 0.88) / count;
  let index = 0;
  const parts = words.map((w, i) => {
    if (/^\s+$/.test(w)) return <span key={i}> </span>;
    const at = delay + (times?.[index] ?? index * step);
    index += 1;
    return (
      <span key={i} className="word" style={{ ['--d' as string]: `${at.toFixed(3)}s` } as CSSProperties}>
        <FractionText text={w} />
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
