/**
 * Which words of a dialogue line stand out (EMPHASIS in content/dialogue.ts): amounts, the Add /
 * Remove actions (with their + / − sign), Undo and Serve, key ideas ("too much", "top number") and
 * potion names. Pure: one entry per word, null for an ordinary word.
 */
import { EMPHASIS } from '../content/dialogue';

export type Emphasis = 'frac' | 'add' | 'remove' | 'action' | 'idea' | 'potion';

const bare = (word: string) => word.toLowerCase().replace(/[^\p{L}\p{N}+−]/gu, '');

export function emphasize(words: readonly string[]): (Emphasis | null)[] {
  const kinds: (Emphasis | null)[] = words.map(() => null);
  const plain = words.map(bare);
  words.forEach((word, i) => {
    const b = plain[i]!;
    if (/\d+\/\d+/.test(word)) kinds[i] = 'frac';
    else if ((EMPHASIS.add as readonly string[]).includes(b)) kinds[i] = 'add';
    else if ((EMPHASIS.remove as readonly string[]).includes(b)) kinds[i] = 'remove';
    else if ((EMPHASIS.action as readonly string[]).includes(b)) kinds[i] = 'action';
    else if (b === 'potion') {
      kinds[i] = 'potion';
      if (i > 0 && /^\p{Lu}/u.test(words[i - 1]!)) kinds[i - 1] = 'potion';
    }
    // The sign before Add / Remove goes with it.
    if (b === '+' && (EMPHASIS.add as readonly string[]).includes(plain[i + 1] ?? '')) kinds[i] = 'add';
    if (b === '−' && (EMPHASIS.remove as readonly string[]).includes(plain[i + 1] ?? '')) kinds[i] = 'remove';
  });
  for (const [a, b] of EMPHASIS.ideas) {
    plain.forEach((w, i) => {
      if (w === a && plain[i + 1] === b && !kinds[i] && !kinds[i + 1]) kinds[i] = kinds[i + 1] = 'idea';
    });
  }
  return kinds;
}

/** A line cut into pieces: single words, spaces, and focus phrases kept whole ("too much"). */
export interface Segment {
  readonly text: string;
  readonly kind: Emphasis | null;
  /** Index of the piece's first word in the line (for the voice's word times). */
  readonly first: number;
  /** How many words the piece holds (0 for a space). */
  readonly words: number;
}

export function segmentLine(text: string): Segment[] {
  const tokens = text.split(/(\s+)/).filter((t) => t.length > 0);
  const kinds = emphasize(tokens.filter((t) => !/^\s+$/.test(t)));
  const out: Segment[] = [];
  let index = 0;
  for (const token of tokens) {
    if (/^\s+$/.test(token)) {
      out.push({ text: token, kind: null, first: index, words: 0 });
      continue;
    }
    const kind = kinds[index]!;
    const space = out[out.length - 1];
    const before = out[out.length - 2];
    // Two focus words of the same kind with a space between are one piece (one highlight).
    if (kind && space?.words === 0 && before && before.kind === kind && kinds[index - 1] === kind) {
      out.splice(out.length - 2, 2, { ...before, text: `${before.text}${space.text}${token}`, words: before.words + 1 });
    } else {
      out.push({ text: token, kind, first: index, words: 1 });
    }
    index += 1;
  }
  return out;
}
