/**
 * Pure fraction rules. No React, no randomness, no floating point in any answer.
 *
 * Invariants:
 * - Quantity is always derived: startUnits + Σ(add units) − Σ(remove units) over the history.
 * - A card appears in the history at most once (add OR remove, once per attempt).
 * - The quantity never goes below 0 or above two cups (two one-cup vessels).
 * - Undo removes exactly the last action, which returns its card.
 */
import type {
  Mode,
  OrderDefinition,
  PortionAction,
  PortionCard,
  RejectReason,
  ServeResult,
} from './types';

/** The work counter holds two one-cup vessels; the second fills only after the first is full. */
export const VESSEL_COUNT = 2;

export function maxUnits(order: Pick<OrderDefinition, 'denominator'>): number {
  return order.denominator * VESSEL_COUNT;
}

export function findCard(order: OrderDefinition, cardId: string): PortionCard | undefined {
  return order.cards.find((card) => card.id === cardId);
}

export function isCardUsed(history: readonly PortionAction[], cardId: string): boolean {
  return history.some((action) => action.cardId === cardId);
}

/** Signed change in units for one action. */
function actionDelta(order: OrderDefinition, action: PortionAction): number {
  const card = findCard(order, action.cardId);
  if (!card) return 0; // Unknown cards are rejected before they can enter history.
  return action.op === 'add' ? card.units : -card.units;
}

export function currentUnits(order: OrderDefinition, history: readonly PortionAction[]): number {
  return history.reduce((total, action) => total + actionDelta(order, action), order.startUnits);
}

export type ApplyResult =
  | { readonly ok: true; readonly history: readonly PortionAction[] }
  | { readonly ok: false; readonly reason: RejectReason };

/**
 * Commit one card with the selected mode. Returns a new history or a rejection reason.
 * Rejections leave everything unchanged (the card stays available, no miss is counted).
 */
export function applyPortion(
  order: OrderDefinition,
  history: readonly PortionAction[],
  mode: Mode,
  cardId: string,
): ApplyResult {
  if (mode === null) return { ok: false, reason: 'noMode' };
  const card = findCard(order, cardId);
  if (!card) return { ok: false, reason: 'unknownCard' };
  if (isCardUsed(history, cardId)) return { ok: false, reason: 'cardUsed' };

  const now = currentUnits(order, history);
  const next = mode === 'add' ? now + card.units : now - card.units;
  if (next < 0) return { ok: false, reason: 'belowZero' };
  if (next > maxUnits(order)) return { ok: false, reason: 'overCapacity' };

  return { ok: true, history: [...history, { cardId, op: mode }] };
}

/** Reverse the last committed action (returns its card). No-op on an empty history. */
export function undoLastPortion(history: readonly PortionAction[]): readonly PortionAction[] {
  return history.length === 0 ? history : history.slice(0, -1);
}

/** Judge a Serve. Every sequence that reaches the target is correct — there is no answer list. */
export function evaluateOrder(order: OrderDefinition, history: readonly PortionAction[]): ServeResult {
  const resultUnits = currentUnits(order, history);
  const comparison =
    resultUnits === order.targetUnits
      ? 'exact'
      : resultUnits > order.targetUnits
        ? 'tooMuch'
        : 'tooLittle';
  return { correct: comparison === 'exact', resultUnits, targetUnits: order.targetUnits, comparison };
}

// ---------------------------------------------------------------------------------------------
// Formatting. The shared denominator is always kept (4/8 stays 4/8, never 1/2): the lesson is
// that adding like fractions changes the numerator only.
// ---------------------------------------------------------------------------------------------

/** U+2212 minus sign reads better than a hyphen in equations. */
export const MINUS = '−';

export function formatFraction(units: number, denominator: number): string {
  return `${units}/${denominator}`;
}

/** `5/8 cup`, `4/3 cups`. "cups" only when the amount is more than one cup. */
export function formatAmount(units: number, denominator: number): string {
  return `${formatFraction(units, denominator)} ${units > denominator ? 'cups' : 'cup'}`;
}

/**
 * Mixed-number form for amounts above one cup, keeping the denominator: 10/8 → "1 2/8".
 * Returns null when the amount is at most one cup.
 */
export function formatMixed(units: number, denominator: number): string | null {
  if (units <= denominator) return null;
  const whole = Math.floor(units / denominator);
  const rest = units % denominator;
  return rest === 0 ? `${whole}` : `${whole} ${formatFraction(rest, denominator)}`;
}

/** "4/3 cups = 1 1/3 cups" for amounts above one cup, otherwise "5/8 cup". */
export function formatAmountWithMixed(units: number, denominator: number): string {
  const mixed = formatMixed(units, denominator);
  if (mixed === null) return formatAmount(units, denominator);
  return `${formatAmount(units, denominator)} = ${mixed} cups`;
}

export interface EquationTerm {
  /** Operator before the term, or null for the first term. */
  readonly sign: '+' | typeof MINUS | null;
  readonly text: string;
  /** Card that produced the term, or null for the starting amount. */
  readonly cardId: string | null;
}

export interface Equation {
  readonly terms: readonly EquationTerm[];
  /** The result, shown once there is something to combine (two or more terms). */
  readonly result: string | null;
}

/** The live recipe strip: starting amount, each action in order, then "= result". */
export function buildEquation(order: OrderDefinition, history: readonly PortionAction[]): Equation {
  const d = order.denominator;
  const terms: EquationTerm[] = [];
  if (order.startUnits > 0) {
    terms.push({ sign: null, text: formatFraction(order.startUnits, d), cardId: null });
  }
  for (const action of history) {
    const card = findCard(order, action.cardId);
    if (!card) continue;
    const isFirst = terms.length === 0;
    terms.push({
      // A first add from an empty jug is written without a leading "+" (e.g. "4/8").
      sign: isFirst && action.op === 'add' ? null : action.op === 'add' ? '+' : MINUS,
      text: formatFraction(card.units, d),
      cardId: card.id,
    });
  }
  const result = terms.length >= 2 ? formatFraction(currentUnits(order, history), d) : null;
  return { terms, result };
}

export function equationToString(equation: Equation): string {
  const body = equation.terms
    .map((term, index) => (term.sign === null ? term.text : `${index === 0 ? '' : ' '}${term.sign} ${term.text}`))
    .join('');
  return equation.result === null ? body : `${body} = ${equation.result}`;
}

/** Units in each one-cup vessel: the first fills before the second. */
export function splitIntoVessels(units: number, denominator: number): [number, number] {
  const first = Math.min(units, denominator);
  return [first, Math.max(0, units - denominator)];
}

// ---------------------------------------------------------------------------------------------
// Solver: used for hints and the ghost hand. Breadth-first, so it returns a shortest legal
// sequence from the current state using only unused cards.
// ---------------------------------------------------------------------------------------------

/**
 * Find a shortest sequence of legal actions that reaches the target from the current state,
 * or null when the remaining cards cannot reach it (the player should Undo).
 * Expansion order is deterministic: adds before removes, larger cards first.
 */
export function findSolution(
  order: OrderDefinition,
  history: readonly PortionAction[],
): readonly PortionAction[] | null {
  const start = currentUnits(order, history);
  if (start === order.targetUnits) return [];

  const max = maxUnits(order);
  const unused = order.cards
    .filter((card) => !isCardUsed(history, card.id))
    .slice()
    .sort((a, b) => b.units - a.units);

  interface Node {
    readonly units: number;
    readonly usedMask: number;
    readonly path: readonly PortionAction[];
  }
  const queue: Node[] = [{ units: start, usedMask: 0, path: [] }];
  const seen = new Set<string>([`${start}:0`]);

  // Nodes are generated in order of depth, so the first child that hits the target is shortest.
  for (let head = 0; head < queue.length; head += 1) {
    const node = queue[head]!;
    for (const op of ['add', 'remove'] as const) {
      for (let index = 0; index < unused.length; index += 1) {
        const card = unused[index]!;
        const bit = 1 << index;
        if (node.usedMask & bit) continue;
        const units = op === 'add' ? node.units + card.units : node.units - card.units;
        if (units < 0 || units > max) continue;
        const path = [...node.path, { cardId: card.id, op }];
        if (units === order.targetUnits) return path;
        const key = `${units}:${node.usedMask | bit}`;
        if (seen.has(key)) continue;
        seen.add(key);
        queue.push({ units, usedMask: node.usedMask | bit, path });
      }
    }
  }
  return null;
}
