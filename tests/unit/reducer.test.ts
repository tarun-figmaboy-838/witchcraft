import { describe, expect, it } from 'vitest';
import { ORDERS, getOrder } from '../../src/content/orders';
import { gameReducer } from '../../src/game/reducer';
import { findSolution, currentUnits } from '../../src/game/rules';
import {
  selectCoins,
  selectCompletedCount,
  selectGhostStep,
  selectInstruction,
} from '../../src/game/selectors';
import type { GameAction, GameState } from '../../src/game/state';
import { createInitialState } from '../../src/game/state';
import { SECOND_MISS_HINTS } from '../../src/content/dialogue';

const run = (state: GameState, ...actions: GameAction[]) => actions.reduce(gameReducer, state);

/** Fire the pending phase timer (what the PhaseDirector does after the delay). */
const tick = (state: GameState) => gameReducer(state, { type: 'PHASE_TIMER_DONE', token: state.phaseToken });

/** New game → skip intro → skip tutorial → first order's input phase. */
function startAtFirstOrder(): GameState {
  let state = run(createInitialState(), { type: 'NEW_GAME' });
  expect(state.phase).toBe('intro');
  state = run(state, { type: 'INTRO_FINISHED' });
  expect(state.phase).toBe('tutorial');
  state = run(state, { type: 'TUTORIAL_FINISHED' });
  expect(state.phase).toBe('orderDialogue');
  state = tick(state);
  expect(state.phase).toBe('input');
  return state;
}

/** Apply one action and let the pour finish. */
function pour(state: GameState, op: 'add' | 'remove', units: number): GameState {
  const order = getOrder(state.orderIndex);
  const card = order.cards.find((c) => c.units === units && !state.history.some((a) => a.cardId === c.id));
  if (!card) throw new Error(`no unused card ${units}`);
  let next = run(state, { type: 'SELECT_MODE', mode: op }, { type: 'APPLY_PORTION', cardId: card.id });
  expect(next.phase).toBe('pouring');
  next = tick(next);
  expect(next.phase).toBe('input');
  return next;
}

function serve(state: GameState): GameState {
  let next = run(state, { type: 'SERVE' });
  expect(next.phase).toBe('serving');
  next = tick(next);
  return next;
}

describe('flow', () => {
  it('starts on the title screen and plays intro → tutorial → first order', () => {
    expect(createInitialState().phase).toBe('title');
    const state = startAtFirstOrder();
    expect(state.orderIndex).toBe(0);
    expect(state.mode).toBeNull();
    expect(state.introSeen && state.tutorialDone).toBe(true);
  });

  it('completes all eight orders through the reducer with exactly 8/8 and 24 coins', () => {
    let state = startAtFirstOrder();
    for (let i = 0; i < ORDERS.length; i += 1) {
      expect(state.orderIndex).toBe(i);
      if (state.phase === 'orderDialogue') state = tick(state);
      const path = findSolution(getOrder(i), [])!;
      for (const step of path) {
        state = run(state, { type: 'SELECT_MODE', mode: step.op }, { type: 'APPLY_PORTION', cardId: step.cardId });
        state = tick(state);
      }
      state = serve(state);
      expect(state.phase).toBe('success');
      state = tick(state);
      expect(state.phase).toBe('reward');
      state = run(state, { type: 'CLAIM_REWARD', orderIndex: i });
    }
    expect(state.phase).toBe('complete');
    expect(selectCompletedCount(state)).toBe(8);
    expect(selectCoins(state)).toBe(24);
  });
});

describe('input rules in the reducer', () => {
  it('a portion tapped before choosing a mode only shows a prompt', () => {
    const state = startAtFirstOrder();
    const next = run(state, { type: 'APPLY_PORTION', cardId: 'o1-c1' });
    expect(next.history).toEqual([]);
    expect(next.phase).toBe('input');
    expect(next.notice?.kind).toBe('chooseMode');
    expect(selectInstruction(next).tone).toBe('warn');
  });

  it('the mode persists across portions until changed', () => {
    let state = startAtFirstOrder();
    state = pour(state, 'add', 4);
    expect(state.mode).toBe('add');
    state = tick(run(state, { type: 'APPLY_PORTION', cardId: 'o1-c1' }));
    expect(currentUnits(getOrder(0), state.history)).toBe(5);
  });

  it('rapid repeated taps cannot apply a card twice or apply two cards in one pour', () => {
    let state = startAtFirstOrder();
    state = run(
      state,
      { type: 'SELECT_MODE', mode: 'add' },
      { type: 'APPLY_PORTION', cardId: 'o1-c4' },
      { type: 'APPLY_PORTION', cardId: 'o1-c4' },
      { type: 'APPLY_PORTION', cardId: 'o1-c1' },
      { type: 'SERVE' },
      { type: 'UNDO' },
    );
    expect(state.history).toHaveLength(1);
    expect(state.phase).toBe('pouring');
    state = tick(state);
    state = run(state, { type: 'APPLY_PORTION', cardId: 'o1-c4' });
    expect(state.history).toHaveLength(1); // used card ignored
  });

  it('invalid removal is rejected without consuming the card or counting a miss', () => {
    let state = startAtFirstOrder();
    state = pour(state, 'add', 1);
    const before = state;
    state = run(state, { type: 'SELECT_MODE', mode: 'remove' }, { type: 'APPLY_PORTION', cardId: 'o1-c3' });
    expect(state.history).toEqual(before.history);
    expect(state.notice?.kind).toBe('notEnough');
    expect(state.missCounts[0]).toBe(0);
    expect(state.phase).toBe('input');
  });

  it('Undo returns the last card and keeps the mode', () => {
    let state = startAtFirstOrder();
    state = pour(state, 'add', 4);
    state = tick(run(state, { type: 'UNDO' }));
    expect(state.history).toEqual([]);
    expect(state.mode).toBe('add');
  });

  it('Serve is disabled until an action, then allowed for any amount', () => {
    let state = startAtFirstOrder();
    expect(run(state, { type: 'SERVE' }).phase).toBe('input');
    state = pour(state, 'add', 1);
    expect(run(state, { type: 'SERVE' }).phase).toBe('serving');
  });
});

describe('wrong serves, resets and escalating help', () => {
  it('resets an own-jug order to its starting fill and keeps the miss count', () => {
    let state = startAtFirstOrder();
    state = { ...state, orderIndex: 1, completed: [true, ...state.completed.slice(1)], claimed: [true, ...state.claimed.slice(1)] };
    state = pour(state, 'remove', 5);
    state = serve(state);
    expect(state.phase).toBe('feedback');
    expect(state.lastServe).toMatchObject({ correct: false, resultUnits: 2, targetUnits: 3, comparison: 'tooLittle' });
    // The equation (history) is preserved during feedback.
    expect(state.history).toHaveLength(1);
    state = run(state, { type: 'RETRY' });
    expect(state.phase).toBe('input');
    expect(state.history).toEqual([]);
    expect(state.mode).toBeNull();
    expect(currentUnits(getOrder(1), state.history)).toBe(7);
    expect(state.missCounts[1]).toBe(1);
    expect(selectCoins(state)).toBe(3); // never deducted
  });

  it('shows the targeted hint after two misses and the ghost hand after three', () => {
    let state = startAtFirstOrder();
    const miss = (s: GameState) => run(serve(pour(s, 'add', 4)), { type: 'RETRY' });
    state = miss(state);
    expect(selectGhostStep(state)).toBeNull();
    state = miss(state);
    expect(selectInstruction(state).text).toBe(SECOND_MISS_HINTS.nibbles);
    state = miss(state);
    const ghost = selectGhostStep(state);
    expect(ghost).toEqual(findSolution(getOrder(0), [])![0]);
    // The ghost hand disappears once the player acts; the learner stays in control.
    state = pour(state, ghost!.op, getOrder(0).cards.find((c) => c.id === ghost!.cardId)!.units);
    expect(selectGhostStep(state)).toBeNull();
  });

  it('a requested hint accounts for the current jug and suggests Undo at a dead end', () => {
    let state = startAtFirstOrder();
    state = { ...state, orderIndex: 7 };
    state = pour(state, 'add', 4);
    state = pour(state, 'add', 2);
    state = run(state, { type: 'REQUEST_HINT' });
    expect(state.requestedHint).toEqual({ kind: 'undo' });
    // One Undo (5/7 left with 2/7 and 5/7 unused) is still a dead end; two Undos reopen a path.
    state = tick(run(state, { type: 'UNDO' }));
    state = run(state, { type: 'REQUEST_HINT' });
    expect(state.requestedHint).toEqual({ kind: 'undo' });
    state = tick(run(state, { type: 'UNDO' }));
    state = run(state, { type: 'REQUEST_HINT' });
    expect(state.requestedHint?.kind).toBe('step');
  });
});

describe('rewards are idempotent', () => {
  function atReward(): GameState {
    let state = startAtFirstOrder();
    state = pour(state, 'add', 4);
    state = pour(state, 'add', 1);
    state = serve(state);
    state = tick(state);
    expect(state.phase).toBe('reward');
    return state;
  }

  it('counts the order once at the correct serve', () => {
    const state = atReward();
    expect(selectCompletedCount(state)).toBe(1);
    expect(selectCoins(state)).toBe(0);
  });

  it('adds exactly three coins once, however many times claim fires', () => {
    let state = atReward();
    state = run(state, { type: 'CLAIM_REWARD', orderIndex: 0 }, { type: 'CLAIM_REWARD', orderIndex: 0 });
    expect(selectCoins(state)).toBe(3);
    expect(state.orderIndex).toBe(1);
    expect(state.phase).toBe('orderDialogue');
    // A stale claim for the previous order does nothing.
    expect(run(state, { type: 'CLAIM_REWARD', orderIndex: 0 })).toBe(state);
  });

  it('ignores claims before the reward phase and stale timers', () => {
    let state = startAtFirstOrder();
    state = pour(state, 'add', 4);
    state = pour(state, 'add', 1);
    state = run(state, { type: 'SERVE' });
    const staleToken = state.phaseToken - 1;
    expect(run(state, { type: 'CLAIM_REWARD', orderIndex: 0 })).toBe(state);
    expect(run(state, { type: 'PHASE_TIMER_DONE', token: staleToken })).toBe(state);
  });
});

describe('pause and help preserve the exact game state', () => {
  it('ignores gameplay commands while an overlay is open and restores on close', () => {
    let state = startAtFirstOrder();
    state = pour(state, 'add', 4);
    state = run(state, { type: 'SELECT_MODE', mode: 'remove' });
    const before = state;
    state = run(state, { type: 'OPEN_OVERLAY', overlay: 'help' });
    state = run(
      state,
      { type: 'APPLY_PORTION', cardId: 'o1-c1' },
      { type: 'UNDO' },
      { type: 'SERVE' },
      { type: 'SELECT_MODE', mode: 'add' },
      { type: 'REQUEST_HINT' },
    );
    state = run(state, { type: 'CLOSE_OVERLAY' });
    expect(state).toEqual({ ...before });
  });

  it('keeps a pending reward through pause', () => {
    let state = startAtFirstOrder();
    state = serve(pour(pour(state, 'add', 4), 'add', 1));
    state = tick(state);
    state = run(state, { type: 'OPEN_OVERLAY', overlay: 'pause' }, { type: 'CLAIM_REWARD', orderIndex: 0 });
    expect(selectCoins(state)).toBe(0);
    state = run(state, { type: 'CLOSE_OVERLAY' }, { type: 'CLAIM_REWARD', orderIndex: 0 });
    expect(selectCoins(state)).toBe(3);
  });
});

describe('replaying the intro', () => {
  it('returns to the same order afterwards without losing progress', () => {
    let state = startAtFirstOrder();
    state = pour(state, 'add', 4);
    state = run(state, { type: 'REPLAY_INTRO' });
    expect(state.phase).toBe('intro');
    state = run(state, { type: 'INTRO_FINISHED' });
    expect(state.phase).toBe('input');
    expect(state.history).toHaveLength(1);
  });
});

describe('developer screen jump (?dev=1)', () => {
  it('jumps to an order with every earlier order served and paid', () => {
    const state = run(createInitialState(), { type: 'DEV_JUMP', target: { screen: 'order', index: 4 } });
    expect(state.phase).toBe('orderDialogue');
    expect(state.orderIndex).toBe(4);
    expect(selectCompletedCount(state)).toBe(4);
    expect(selectCoins(state)).toBe(12);
    expect(state.history).toEqual([]);
  });

  it('jumps to the ending at 8/8 and 24 coins', () => {
    const state = run(createInitialState(), { type: 'DEV_JUMP', target: { screen: 'ending' } });
    expect(state.phase).toBe('complete');
    expect(selectCompletedCount(state)).toBe(8);
    expect(selectCoins(state)).toBe(24);
  });

  it('starts fresh, keeps settings, and leaves older timers stale', () => {
    let state = startAtFirstOrder();
    state = run(state, { type: 'UPDATE_SETTINGS', settings: { music: false } });
    const oldToken = state.phaseToken;
    state = run(state, { type: 'DEV_JUMP', target: { screen: 'tutorial' } });
    expect(state.phase).toBe('tutorial');
    expect(state.settings.music).toBe(false);
    expect(selectCoins(state)).toBe(0);
    expect(gameReducer(state, { type: 'PHASE_TIMER_DONE', token: oldToken })).toBe(state);
    // Out-of-range orders clamp to the last one.
    expect(run(state, { type: 'DEV_JUMP', target: { screen: 'order', index: 99 } }).orderIndex).toBe(ORDERS.length - 1);
  });
});
