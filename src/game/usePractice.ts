/**
 * Practice-jug logic shared by the in-café tutorial (guided) and the Help practice (free).
 * Target 1/4 cup with a 3/4 card and a 2/4 card. Uses the real rules; state is local and is
 * never written to the game state or the save file.
 */
import { cardColor, liquidLayers } from './mix';
import { useMemo, useState } from 'react';
import { audio } from '../audio/AudioEngine';
import { INSTRUCTIONS } from '../content/dialogue';
import { PRACTICE_ORDER } from '../content/orders';
import { PRACTICE_STEPS } from '../content/tutorial';
import type { PracticeStep } from '../content/tutorial';
import { applyPortion, buildEquation, currentUnits, evaluateOrder, formatFraction, isCardUsed, undoLastPortion } from './rules';
import type { Mode, Operation, PortionAction } from './types';

export const practiceOrder = PRACTICE_ORDER;

function stepComplete(step: PracticeStep, history: readonly PortionAction[], mode: Mode, served: boolean, undoCount: number): boolean {
  switch (step.waitFor.kind) {
    case 'next':
      return false;
    case 'mode':
      return mode === step.waitFor.mode;
    case 'history':
      return JSON.stringify(history) === JSON.stringify(step.waitFor.history);
    case 'undo':
      return undoCount >= step.waitFor.count;
    case 'serve':
      return served;
  }
}

export function usePractice(guided: boolean) {
  const order = practiceOrder;
  const [history, setHistory] = useState<readonly PortionAction[]>([]);
  const [mode, setMode] = useState<Mode>(null);
  const [served, setServed] = useState(false);
  const [undoCount, setUndoCount] = useState(0);
  const [stepIndex, setStepIndex] = useState(0);
  const [nudge, setNudge] = useState(0);
  const [shake, setShake] = useState<{ id: string; seq: number } | null>(null);
  const [message, setMessage] = useState<string | null>(null);

  const step = guided ? PRACTICE_STEPS[Math.min(stepIndex, PRACTICE_STEPS.length - 1)]! : null;
  const result = served ? evaluateOrder(order, history) : null;
  const finished = guided && stepIndex >= PRACTICE_STEPS.length - 1 && served;

  const advanceIfDone = (h: readonly PortionAction[], m: Mode, s: boolean, u: number) => {
    if (step && stepComplete(step, h, m, s, u)) setStepIndex((i) => i + 1);
  };
  // Guided mode: only the spotlit control responds, so the script can't be derailed.
  const allowed = (target: string) => !guided || step?.spotlight === target;

  const selectMode = (op: Operation) => {
    if (served || !allowed(op)) return;
    setMode(op);
    setMessage(null);
    audio.play(op === 'add' ? 'modeAdd' : 'modeRemove');
    advanceIfDone(history, op, served, undoCount);
  };

  const tapCard = (cardId: string) => {
    if (served || !allowed(cardId)) return;
    const res = applyPortion(order, history, mode, cardId);
    if (!res.ok) {
      if (res.reason === 'noMode') setNudge((n) => n + 1);
      else setShake((prev) => ({ id: cardId, seq: (prev?.seq ?? 0) + 1 }));
      // The same words as the café (and as their voice clips).
      setMessage(res.reason === 'noMode' ? INSTRUCTIONS.chooseMode : res.reason === 'belowZero' ? INSTRUCTIONS.notEnough : null);
      audio.play('reject');
      return;
    }
    setMessage(null);
    setHistory(res.history);
    if (!guided) audio.play(mode === 'remove' ? 'scoop' : 'pour'); // the tutorial's PourFx plays its own
    advanceIfDone(res.history, mode, served, undoCount);
  };

  const undo = () => {
    if (served || history.length === 0 || !allowed('undo')) return;
    const next = undoLastPortion(history);
    setHistory(next);
    setUndoCount((c) => c + 1);
    audio.play('undo');
    advanceIfDone(next, mode, served, undoCount + 1);
  };

  const serve = () => {
    if (history.length === 0 || !allowed('serve')) return;
    setServed(true);
    audio.play(evaluateOrder(order, history).correct ? 'success' : 'mishap');
    advanceIfDone(history, mode, true, undoCount);
  };

  const next = () => setStepIndex((i) => i + 1);

  const reset = () => {
    setHistory([]);
    setMode(null);
    setServed(false);
    setMessage(null);
  };

  const cards = useMemo(
    () =>
      order.cards.map((card) => ({
        id: card.id,
        label: formatFraction(card.units, order.denominator),
        used: isCardUsed(history, card.id),
        units: card.units,
        denominator: order.denominator,
        color: cardColor(order, card.id),
      })),
    [history, order],
  );

  const line = guided
    ? message ?? step!.text
    : result
      ? result.correct
        ? 'Exactly 1/4 cup! Same bottom number — only the top number changed. Lovely pouring.'
        : `That’s ${formatFraction(result.resultUnits, order.denominator)} cup, not 1/4. Tap Reset and try another way.`
      : message ?? 'Make exactly 1/4 cup. Choose + Add or − Remove, then tap a card. Each card works once.';

  return {
    order,
    history,
    mode,
    served,
    result,
    finished,
    step,
    line,
    cards,
    nudge,
    shake,
    units: currentUnits(order, history),
    previousUnits: history.length > 0 ? currentUnits(order, history.slice(0, -1)) : null,
    equation: buildEquation(order, history),
    layers: liquidLayers(order, history),
    tone: (result ? (result.correct ? 'right' : 'wrong') : 'normal') as 'normal' | 'right' | 'wrong',
    waitingForNext: guided && step?.waitFor.kind === 'next' && !finished,
    selectMode,
    tapCard,
    undo,
    serve,
    next,
    reset,
  };
}
