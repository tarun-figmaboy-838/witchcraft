/**
 * Derived values for the UI. Pure functions of GameState — nothing here is stored.
 */
import { CUSTOMERS } from '../content/characters';
import { INSTRUCTIONS, REQUESTED_HINTS, SECOND_MISS_HINTS } from '../content/dialogue';
import { COINS_PER_ORDER, ORDERS, getOrder } from '../content/orders';
import { buildEquation, currentUnits, findCard, findSolution, formatAmount, formatFraction, isCardUsed, splitIntoVessels } from './rules';
import type { GameState } from './state';
import type { OrderDefinition, PortionAction, PortionCard } from './types';

export const selectOrder = (state: GameState): OrderDefinition => getOrder(state.orderIndex);

/** Coins are derived from claimed rewards, so they can never be double-counted. */
export const selectCoins = (state: GameState): number =>
  state.claimed.filter(Boolean).length * COINS_PER_ORDER;

export const selectCompletedCount = (state: GameState): number => state.completed.filter(Boolean).length;

export const selectUnits = (state: GameState): number => currentUnits(selectOrder(state), state.history);

export const selectVessels = (state: GameState) => splitIntoVessels(selectUnits(state), selectOrder(state).denominator);

export const selectEquation = (state: GameState) => buildEquation(selectOrder(state), state.history);

export const selectCanUndo = (state: GameState) => state.phase === 'input' && state.history.length > 0;

export const selectCanServe = (state: GameState) => state.phase === 'input' && state.history.length > 0;

/** Input controls are live only in the input phase (mode can also change while pouring). */
export const selectInputEnabled = (state: GameState) => state.phase === 'input' && state.overlay === 'none';

export interface CardView {
  readonly card: PortionCard;
  readonly label: string;
  readonly used: boolean;
}

export function selectCardViews(state: GameState): CardView[] {
  const order = selectOrder(state);
  return order.cards.map((card) => ({
    card,
    label: formatFraction(card.units, order.denominator),
    used: isCardUsed(state.history, card.id),
  }));
}

/**
 * Ghost hand: after the third miss, point at the first step of a verified solution from the
 * reset state. It disappears as soon as the player acts.
 */
export function selectGhostStep(state: GameState): PortionAction | null {
  const misses = state.missCounts[state.orderIndex] ?? 0;
  if (misses < 3 || state.phase !== 'input' || state.history.length > 0) return null;
  return findSolution(selectOrder(state), [])?.[0] ?? null;
}

export type InstructionTone = 'info' | 'warn' | 'hint';

export interface Instruction {
  readonly text: string;
  readonly tone: InstructionTone;
}

/** The single instruction line at the top of the play area, by priority. */
export function selectInstruction(state: GameState): Instruction {
  const order = selectOrder(state);
  const misses = state.missCounts[state.orderIndex] ?? 0;

  if (state.phase === 'serving') return { text: INSTRUCTIONS.serving, tone: 'info' };

  if (state.requestedHint) {
    const hint = state.requestedHint;
    if (hint.kind === 'serve') return { text: REQUESTED_HINTS.serve, tone: 'hint' };
    if (hint.kind === 'undo') {
      return { text: REQUESTED_HINTS.undo(formatFraction(order.targetUnits, order.denominator)), tone: 'hint' };
    }
    const card = findCard(order, hint.step.cardId);
    if (card) {
      return { text: REQUESTED_HINTS.step(hint.step.op, formatFraction(card.units, order.denominator)), tone: 'hint' };
    }
  }

  if (state.notice) {
    const text =
      state.notice.kind === 'chooseMode'
        ? INSTRUCTIONS.chooseMode
        : state.notice.kind === 'notEnough'
          ? INSTRUCTIONS.notEnough
          : INSTRUCTIONS.tooFull;
    return { text, tone: 'warn' };
  }

  if (selectGhostStep(state)) return { text: INSTRUCTIONS.ghostHand, tone: 'hint' };
  if (misses >= 2 && (state.phase === 'input' || state.phase === 'pouring')) {
    return { text: SECOND_MISS_HINTS[order.customerId], tone: 'hint' };
  }
  if (state.history.length === 0 && state.mode === null) {
    if (state.orderIndex === 0) return { text: INSTRUCTIONS.firstOrder, tone: 'info' };
    return { text: order.startUnits > 0 ? INSTRUCTIONS.ownJug : INSTRUCTIONS.default, tone: 'info' };
  }
  if (state.history.length === 0 && state.mode !== null) {
    return { text: INSTRUCTIONS.modeChosen(state.mode), tone: 'info' };
  }
  return { text: INSTRUCTIONS.readyToServe, tone: 'info' };
}

/** What the customer at the counter is doing, for animation and captions. */
export type CustomerMood = 'arriving' | 'waiting' | 'drinking' | 'success' | 'mishap' | 'away';

export function selectCustomerMood(state: GameState): CustomerMood {
  switch (state.phase) {
    case 'orderDialogue':
      return 'arriving';
    case 'serving':
      return 'drinking';
    case 'success':
    case 'reward':
      return 'success';
    case 'feedback':
      return 'mishap';
    case 'input':
    case 'pouring':
      return 'waiting';
    default:
      return 'away';
  }
}

export const selectCustomer = (state: GameState) => CUSTOMERS[selectOrder(state).customerId];

/** Target and result in words, for the wrong-serve explanation. */
export function selectServeSummary(state: GameState) {
  const order = selectOrder(state);
  const serve = state.lastServe;
  if (!serve) return null;
  return {
    target: formatAmount(serve.targetUnits, order.denominator),
    result: formatAmount(serve.resultUnits, order.denominator),
    tooMuch: serve.comparison === 'tooMuch',
    correct: serve.correct,
  };
}

/** The customers waiting in the queue behind the current one (up to two). */
export function selectQueue(state: GameState) {
  return ORDERS.slice(state.orderIndex + 1, state.orderIndex + 3).map((order) => order.customerId);
}
