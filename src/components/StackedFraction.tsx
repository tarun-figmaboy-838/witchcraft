/**
 * Fractions in dialogue drawn like the portion cards: the top number over a bar over the bottom
 * number — never "3/5" on one line. Numbers are never simplified (4/8 stays 4/8). Screen readers
 * get the plain "3/5".
 */
import { Fragment } from 'react';
import { segmentLine } from './emphasis';

export function StackedFraction({ num, den }: { readonly num: string; readonly den: string }) {
  return (
    <span className="sfrac">
      <span className="visually-hidden">{`${num}/${den}`}</span>
      <span className="sfrac__stack" aria-hidden="true">
        <span className="sfrac__num">{num}</span>
        <span className="sfrac__bar" />
        <span className="sfrac__den">{den}</span>
      </span>
    </span>
  );
}

/** Text with every "a/b" in it drawn as a stacked fraction. */
export function FractionText({ text }: { readonly text: string }) {
  const parts = text.split(/(\d+\/\d+)/);
  if (parts.length === 1) return <>{text}</>;
  return (
    <>
      {parts.map((part, i) => {
        const m = /^(\d+)\/(\d+)$/.exec(part);
        return m ? <StackedFraction key={i} num={m[1]!} den={m[2]!} /> : <Fragment key={i}>{part}</Fragment>;
      })}
    </>
  );
}

/** A dialogue line shown at once: fractions stacked, focus words marked (as in WordReveal). */
export function DialogueText({ text }: { readonly text: string }) {
  return (
    <>
      {segmentLine(text).map((piece, i) =>
        piece.kind ? (
          <span key={i} className={`kw kw--${piece.kind}`}>
            <FractionText text={piece.text} />
          </span>
        ) : (
          <FractionText key={i} text={piece.text} />
        ),
      )}
    </>
  );
}
