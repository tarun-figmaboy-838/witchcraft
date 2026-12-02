/**
 * Maps game-state changes to sounds. Audio only reacts to committed state; it never changes it.
 */
import { useEffect, useRef } from 'react';
import { CUSTOMERS } from '../content/characters';
import { currentUnits } from '../game/rules';
import { getOrder } from '../content/orders';
import { arrivalDelayMs } from '../content/timings';
import { whenSpriteReady } from '../game/spriteReady';
import type { GameState } from '../game/state';
import { audio } from './AudioEngine';
import { madeVoiceId, tipVoiceId } from '../content/voice';
import { preloadLines, sayLine, sayLines } from './vo';

export function useGameAudio(state: GameState) {
  const prev = useRef<GameState | null>(null);

  // Warm the current customer's voice lines.
  const customerId = getOrder(state.orderIndex).customerId;
  useEffect(() => {
    preloadLines([`${customerId}-request`, `${customerId}-retry`, `${customerId}-success`, `${customerId}-mishap`, `hint-${customerId}`, `want-${customerId}`]);
  }, [customerId]);

  // Pause freezes all audio; closing the overlay resumes it.
  useEffect(() => {
    if (state.overlay === 'none') audio.resume();
    else audio.pause();
  }, [state.overlay]);

  // Sound only starts after the first tap/key. If the game resumed straight into an order (reload),
  // the customer's request was said before that — say it once sound is allowed.
  const latest = useRef(state);
  latest.current = state;
  useEffect(() => {
    const onUnlock = () => {
      const s = latest.current;
      if ((s.phase === 'input' || s.phase === 'orderDialogue') && s.history.length === 0 && s.settings.voice) {
        sayLine(`${getOrder(s.orderIndex).customerId}-request`);
      }
    };
    window.addEventListener('audio-unlocked', onUnlock);
    return () => window.removeEventListener('audio-unlocked', onUnlock);
  }, []);

  useEffect(() => {
    let before = prev.current;
    prev.current = state;
    // The café can open straight into a customer's turn (e.g. right after the tutorial): treat it
    // as the customer just arriving, so their request is spoken.
    if (!before) {
      if (state.phase !== 'orderDialogue') return;
      before = { ...state, phase: 'tutorial', phaseToken: state.phaseToken - 1 };
    }
    const order = getOrder(state.orderIndex);
    const id = order.customerId;
    const customer = CUSTOMERS[id];
    const voice = state.settings.voice;
    const misses = state.missCounts[state.orderIndex] ?? 0;

    if (state.mode !== before.mode && state.mode) audio.play(state.mode === 'add' ? 'modeAdd' : 'modeRemove');
    if (state.notice && state.notice.seq !== before.notice?.seq) {
      audio.play('reject');
      sayLine(state.notice.kind === 'chooseMode' ? 'ins-chooseMode' : state.notice.kind === 'notEnough' ? 'ins-notEnough' : 'ins-tooFull');
    }
    // The hint button: say the hint the bar shows (there is no ghost hand for it).
    if (state.requestedHint && state.requestedHint !== before.requestedHint) {
      const tip = tipVoiceId(state.requestedHint, order, state.orderIndex);
      if (tip) sayLine(tip);
    }
    // Back to pouring after a wrong serve: the customer asks again; hints escalate.
    if (before.phase === 'feedback' && state.phase === 'input') {
      sayLines([`${id}-retry`, ...(misses === 2 ? [`hint-${id}`] : misses >= 3 ? ['ins-ghostHand'] : [])]);
    }

    if (state.phaseToken === before.phaseToken) return;
    switch (state.phase) {
      case 'pouring': {
        const grew = state.history.length > before.history.length;
        // Pour/scoop sounds are played by PourFx in time with the animation.
        if (!grew) audio.play('undo');
        // The sheet's narration when a pour spills over into the second jug.
        if (grew && currentUnits(order, before.history) <= order.denominator && currentUnits(order, state.history) > order.denominator) {
          window.setTimeout(() => sayLine('ins-secondJug'), 1300);
        }
        break;
      }
      case 'orderDialogue':
        if (state.orderIndex > 0) audio.play('doorCreak');
        {
          // The customer speaks once they have walked up (same delay as their speech bubble).
          const lines = [`${id}-request`, ...(state.orderIndex === 0 && misses === 0 ? ['ins-firstOrder'] : [])];
          const delay = arrivalDelayMs(state.orderIndex, state.settings.reducedMotion);
          // Only once the customer is on screen (same signal as their bubble), then the walk-up.
          whenSpriteReady(getOrder(state.orderIndex).id, () => {
            window.setTimeout(() => (voice ? sayLines(lines) : audio.voice(customer.voice.pitch, customer.voice.wave, 4)), delay);
          });
        }
        break;
      case 'serving':
        audio.play('serve');
        audio.play('gulp');
        // While they drink, fetch the result sentence the narrator will read if it is wrong.
        if (state.lastServe && !state.lastServe.correct) {
          preloadLines([madeVoiceId(state.lastServe.resultUnits, order.denominator), state.lastServe.comparison === 'tooMuch' ? 'ins-tooMuch' : 'ins-tooLittle']);
        }
        break;
      case 'success':
        audio.play('success');
        // (The first order's "left you coins" is said when its words show, in the reward phase.)
        if (voice) sayLine(`${id}-success`);
        else audio.voice(customer.voice.pitch * 1.15, customer.voice.wave, 3);
        break;
      case 'feedback':
        audio.play('mishap');
        // The mishap, then the narrator reads the instruction bar: "<Name> wanted 5/8. You made 6/8.
        // That is too much. Try again." (three clips, the same three sentences as the bar).
        if (voice) {
          sayLines([
            `${id}-mishap`,
            `want-${id}`,
            ...(state.lastServe ? [madeVoiceId(state.lastServe.resultUnits, order.denominator)] : []),
            state.lastServe?.comparison === 'tooMuch' ? 'ins-tooMuch' : 'ins-tooLittle',
          ]);
        }
        else audio.voice(customer.voice.pitch * 0.9, customer.voice.wave, 3);
        break;
      case 'reward':
        audio.play('sparkle');
        if (voice && state.orderIndex === 0) sayLine('ins-coinsFirst');
        break;
      default:
        break;
    }
    if (before.phase === 'reward' && state.claimed.filter(Boolean).length > before.claimed.filter(Boolean).length) {
      audio.play('coin');
    }
  }, [state]);
}
