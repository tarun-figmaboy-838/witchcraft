/**
 * The authoritative game reducer. Every gameplay change goes through here.
 *
 * Guards live here (not in the UI), so rapid taps, stale timers, repeated reward clicks and
 * animation callbacks for an old order cannot change the outcome.
 */
import { ORDER_COUNT, getOrder } from '../content/orders';
import { applyPortion, currentUnits, evaluateOrder, findSolution, undoLastPortion } from './rules';
import type { GameAction, GameState, NoticeKind, Phase } from './state';
import { createInitialState } from './state';
import type { RejectReason } from './types';

/** Move to a phase, bumping the token so timers for the previous phase become stale. */
function enterPhase(state: GameState, phase: Phase): GameState {
  return { ...state, phase, phaseToken: state.phaseToken + 1 };
}

/** A fresh attempt at the current order: original fill, all cards back, no mode. */
function resetAttempt(state: GameState): GameState {
  return { ...state, history: [], mode: null, lastServe: null, notice: null, requestedHint: null };
}

function replaceAt<T>(list: readonly T[], index: number, value: T): T[] {
  return list.map((item, i) => (i === index ? value : item));
}

/** Where gameplay continues from saved/paused data, skipping intro and tutorial. */
export function gameplayResumePhase(state: GameState): Phase {
  if (state.claimed.every(Boolean)) return 'complete';
  const i = state.orderIndex;
  if (state.completed[i] && !state.claimed[i]) return 'reward';
  return state.history.length > 0 ? 'input' : 'orderDialogue';
}

/** A safe resting phase to return to (after replaying the intro): never a transient phase like pouring or serving. */
export function safeResumePhase(state: GameState): Phase {
  if (!state.introSeen) return 'intro';
  if (!state.tutorialDone) return 'tutorial';
  return gameplayResumePhase(state);
}

const REJECT_TO_NOTICE: Partial<Record<RejectReason, NoticeKind>> = {
  noMode: 'chooseMode',
  belowZero: 'notEnough',
  overCapacity: 'tooFull',
};

function withNotice(state: GameState, kind: NoticeKind, cardId: string | null): GameState {
  const seq = state.noticeSeq + 1;
  return { ...state, noticeSeq: seq, notice: { kind, cardId, seq }, requestedHint: null };
}

/** True while a menu/help overlay is open: gameplay commands are ignored. */
const isPaused = (state: GameState) => state.overlay !== 'none';

export function gameReducer(state: GameState, action: GameAction): GameState {
  switch (action.type) {
    // ---- Flow ------------------------------------------------------------------------------
    case 'NEW_GAME': {
      return { ...createInitialState(state.settings), phase: 'intro', phaseToken: state.phaseToken + 1 };
    }
    case 'REPLAY_INTRO': {
      const resume = state.introSeen ? safeResumePhase(state) : null;
      return enterPhase({ ...state, overlay: 'none', resumePhase: resume }, 'intro');
    }
    case 'INTRO_FINISHED': {
      if (state.phase !== 'intro') return state;
      const next = { ...state, introSeen: true, resumePhase: null };
      const phase = state.resumePhase ?? (state.tutorialDone ? gameplayResumePhase(next) : 'tutorial');
      return enterPhase(next, phase);
    }
    case 'TUTORIAL_FINISHED': {
      if (state.phase !== 'tutorial') return state;
      const next = { ...state, tutorialDone: true };
      return enterPhase(next, gameplayResumePhase(next));
    }
    case 'GO_TO_TITLE': {
      return enterPhase({ ...state, overlay: 'none', resumePhase: null }, 'title');
    }
    case 'DEV_JUMP': {
      // A consistent game at that point: every earlier order served and its coins collected (coins
      // stay derived from claims). The token keeps counting so older timers stay stale.
      const fresh: GameState = { ...createInitialState(state.settings), phaseToken: state.phaseToken };
      const target = action.target;
      if (target.screen === 'title' || target.screen === 'intro') return enterPhase(fresh, target.screen);
      if (target.screen === 'tutorial') return enterPhase({ ...fresh, introSeen: true }, 'tutorial');
      const upTo = target.screen === 'ending' ? ORDER_COUNT : Math.min(ORDER_COUNT - 1, Math.max(0, Math.floor(target.index)));
      const served = Array.from({ length: ORDER_COUNT }, (_, k) => k < upTo);
      return enterPhase(
        { ...fresh, introSeen: true, tutorialDone: true, orderIndex: Math.min(upTo, ORDER_COUNT - 1), completed: served, claimed: served },
        target.screen === 'ending' ? 'complete' : 'orderDialogue',
      );
    }

    // ---- Timed phases ----------------------------------------------------------------------
    case 'PHASE_TIMER_DONE': {
      // Ignore timers from an older phase or order (e.g. after Skip, Undo or a reload).
      if (action.token !== state.phaseToken) return state;
      switch (state.phase) {
        case 'orderDialogue':
        case 'pouring':
          return enterPhase(state, 'input');
        case 'serving':
          return enterPhase(state, state.lastServe?.correct ? 'success' : 'feedback');
        case 'success':
          return enterPhase(state, 'reward');
        default:
          return state;
      }
    }

    // ---- Player commands -------------------------------------------------------------------
    case 'SELECT_MODE': {
      if (isPaused(state) || (state.phase !== 'input' && state.phase !== 'pouring')) return state;
      if (state.mode === action.mode) return state;
      return { ...state, mode: action.mode, notice: null };
    }
    case 'APPLY_PORTION': {
      // One tap = one committed portion. Taps during the pour are dropped, not queued.
      if (isPaused(state) || state.phase !== 'input') return state;
      const order = getOrder(state.orderIndex);
      const result = applyPortion(order, state.history, state.mode, action.cardId);
      if (!result.ok) {
        const kind = REJECT_TO_NOTICE[result.reason];
        return kind ? withNotice(state, kind, action.cardId) : state;
      }
      return enterPhase({ ...state, history: result.history, notice: null, requestedHint: null }, 'pouring');
    }
    case 'UNDO': {
      if (isPaused(state) || state.phase !== 'input' || state.history.length === 0) return state;
      return enterPhase(
        { ...state, history: undoLastPortion(state.history), notice: null, requestedHint: null },
        'pouring',
      );
    }
    case 'SERVE': {
      // Serve is allowed for any amount once something has been done; only Serve judges.
      if (isPaused(state) || state.phase !== 'input' || state.history.length === 0) return state;
      const i = state.orderIndex;
      const result = evaluateOrder(getOrder(i), state.history);
      const next: GameState = {
        ...state,
        lastServe: result,
        notice: null,
        requestedHint: null,
        // Completed is recorded once, at the moment of the correct serve.
        completed: result.correct ? replaceAt(state.completed, i, true) : state.completed,
        missCounts: result.correct
          ? state.missCounts
          : replaceAt(state.missCounts, i, (state.missCounts[i] ?? 0) + 1),
      };
      return enterPhase(next, 'serving');
    }
    case 'RETRY': {
      if (isPaused(state) || state.phase !== 'feedback') return state;
      return enterPhase(resetAttempt(state), 'input');
    }
    case 'CLAIM_REWARD': {
      const i = state.orderIndex;
      // Idempotent: only the current order's pending, unclaimed reward can be collected.
      if (isPaused(state) || state.phase !== 'reward' || action.orderIndex !== i) return state;
      if (!state.completed[i] || state.claimed[i]) return state;
      const claimed = replaceAt(state.claimed, i, true);
      if (i >= ORDER_COUNT - 1 || claimed.every(Boolean)) {
        return enterPhase({ ...state, claimed }, 'complete');
      }
      return enterPhase(resetAttempt({ ...state, claimed, orderIndex: i + 1 }), 'orderDialogue');
    }
    case 'REQUEST_HINT': {
      if (isPaused(state) || state.phase !== 'input') return state;
      const order = getOrder(state.orderIndex);
      if (currentUnits(order, state.history) === order.targetUnits && state.history.length > 0) {
        return { ...state, requestedHint: { kind: 'serve' }, notice: null };
      }
      const path = findSolution(order, state.history);
      const first = path?.[0];
      return {
        ...state,
        notice: null,
        requestedHint: first ? { kind: 'step', step: first } : { kind: 'undo' },
      };
    }
    case 'DISMISS_NOTICE': {
      return state.notice ? { ...state, notice: null } : state;
    }

    // ---- Overlays and settings -------------------------------------------------------------
    case 'OPEN_OVERLAY': {
      return { ...state, overlay: action.overlay };
    }
    case 'CLOSE_OVERLAY': {
      return state.overlay === 'none' ? state : { ...state, overlay: 'none' };
    }
    case 'UPDATE_SETTINGS': {
      return { ...state, settings: { ...state.settings, ...action.settings } };
    }
  }
}
