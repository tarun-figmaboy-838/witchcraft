/**
 * Guided practice script (tutorial). Each step shows Swiftee's line, spotlights one control and
 * waits for a goal. The practice jug is separate from the eight orders and is never saved.
 * Card ids: p-c1 = 3/4, p-c2 = 2/4 (see PRACTICE_ORDER in orders.ts).
 */
import type { Operation, PortionAction } from '../game/types';

export type PracticeGoal =
  | { readonly kind: 'next' }
  | { readonly kind: 'mode'; readonly mode: Operation }
  | { readonly kind: 'history'; readonly history: readonly PortionAction[] }
  | { readonly kind: 'undo'; readonly count: number }
  | { readonly kind: 'serve' };

export interface PracticeStep {
  readonly text: string;
  /** Control to spotlight: 'add' | 'remove' | 'undo' | 'serve' | a card id. */
  readonly spotlight: string | null;
  readonly waitFor: PracticeGoal;
}

const ADD_3 = { cardId: 'p-c1', op: 'add' } as const;
const REMOVE_2 = { cardId: 'p-c2', op: 'remove' } as const;

export const PRACTICE_STEPS: readonly PracticeStep[] = [
  {
    text: 'Achoo! Quick practice before the monsters get hangry!',
    spotlight: null,
    waitFor: { kind: 'next' },
  },
  // The portion bottles stand on the counter during the first line; the jug comes in by itself as
  // Willa starts explaining it.
  {
    text: 'This jug is 1 cup in 4 equal parts. Each part is 1/4.',
    spotlight: null,
    waitFor: { kind: 'next' },
  },
  { text: 'Make 1/4 cup. First choose + Add.', spotlight: 'add', waitFor: { kind: 'mode', mode: 'add' } },
  { text: 'Tap 3/4 to pour it in.', spotlight: 'p-c1', waitFor: { kind: 'history', history: [ADD_3] } },
  { text: 'Oops, 2 parts too many! Choose − Remove.', spotlight: 'remove', waitFor: { kind: 'mode', mode: 'remove' } },
  { text: 'Tap 2/4 to take it away.', spotlight: 'p-c2', waitFor: { kind: 'history', history: [ADD_3, REMOVE_2] } },
  {
    text: '3/4 − 2/4 = 1/4. Only the top number changed! Now try Undo.',
    spotlight: 'undo',
    waitFor: { kind: 'undo', count: 1 },
  },
  {
    text: 'Undo gives the portion back. Remove 2/4 again.',
    spotlight: 'p-c2',
    waitFor: { kind: 'history', history: [ADD_3, REMOVE_2] },
  },
  { text: 'Exactly 1/4. Tap Serve!', spotlight: 'serve', waitFor: { kind: 'serve' } },
  { text: 'Perfect! Same bottom number, new top number. Let’s open!', spotlight: null, waitFor: { kind: 'next' } },
];
