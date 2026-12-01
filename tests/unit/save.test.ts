import { describe, expect, it } from 'vitest';
import { gameReducer, safeResumePhase } from '../../src/game/reducer';
import { SAVE_KEY, SAVE_VERSION, loadSave, parseSave, stateFromSave, toSaveData, writeSave } from '../../src/game/save';
import { selectCoins } from '../../src/game/selectors';
import type { GameAction, GameState } from '../../src/game/state';
import { createInitialState } from '../../src/game/state';

/** Minimal in-memory Storage for tests. */
class MemoryStorage implements Storage {
  private data = new Map<string, string>();
  get length() { return this.data.size; }
  clear() { this.data.clear(); }
  getItem(key: string) { return this.data.get(key) ?? null; }
  key(index: number) { return [...this.data.keys()][index] ?? null; }
  removeItem(key: string) { this.data.delete(key); }
  setItem(key: string, value: string) { this.data.set(key, String(value)); }
}

const run = (state: GameState, ...actions: GameAction[]) => actions.reduce(gameReducer, state);
const tick = (state: GameState) => gameReducer(state, { type: 'PHASE_TIMER_DONE', token: state.phaseToken });

function playedToReward(): GameState {
  let state = run(createInitialState(), { type: 'NEW_GAME' }, { type: 'INTRO_FINISHED' }, { type: 'TUTORIAL_FINISHED' });
  state = tick(state);
  state = tick(run(state, { type: 'SELECT_MODE', mode: 'add' }, { type: 'APPLY_PORTION', cardId: 'o1-c4' }));
  state = tick(run(state, { type: 'APPLY_PORTION', cardId: 'o1-c1' }));
  state = tick(tick(run(state, { type: 'SERVE' })));
  expect(state.phase).toBe('reward');
  return state;
}

describe('save round trip', () => {
  it('restores a pending reward after a reload, and it can be claimed exactly once', () => {
    const storage = new MemoryStorage();
    const before = playedToReward();
    expect(writeSave(toSaveData(before), storage)).toBe(true);

    const loaded = loadSave(storage);
    expect(loaded).not.toBeNull();
    let state = stateFromSave(loaded!);
    expect(state.phase).toBe('title');
    expect(safeResumePhase(state)).toBe('reward');
    state = run(state, { type: 'CONTINUE' });
    expect(state.phase).toBe('reward');
    state = run(state, { type: 'CLAIM_REWARD', orderIndex: 0 }, { type: 'CLAIM_REWARD', orderIndex: 0 });
    expect(selectCoins(state)).toBe(3);

    // Saving again after claiming and reloading cannot claim a second time.
    writeSave(toSaveData(state), storage);
    const again = stateFromSave(loadSave(storage)!);
    expect(selectCoins(again)).toBe(3);
    expect(again.orderIndex).toBe(1);
  });

  it('keeps the in-progress attempt (history and mode) and resumes at input', () => {
    let state = run(createInitialState(), { type: 'NEW_GAME' }, { type: 'INTRO_FINISHED' }, { type: 'TUTORIAL_FINISHED' });
    state = tick(state);
    state = tick(run(state, { type: 'SELECT_MODE', mode: 'add' }, { type: 'APPLY_PORTION', cardId: 'o1-c2' }));
    const restored = stateFromSave(parseSave(JSON.parse(JSON.stringify(toSaveData(state))))!);
    expect(restored.history).toEqual(state.history);
    expect(restored.mode).toBe('add');
    expect(safeResumePhase(restored)).toBe('input');
  });

  it('stores a reset attempt while a wrong serve is being shown', () => {
    let state = run(createInitialState(), { type: 'NEW_GAME' }, { type: 'INTRO_FINISHED' }, { type: 'TUTORIAL_FINISHED' });
    state = tick(state);
    state = tick(run(state, { type: 'SELECT_MODE', mode: 'add' }, { type: 'APPLY_PORTION', cardId: 'o1-c4' }));
    state = tick(run(state, { type: 'SERVE' }));
    expect(state.phase).toBe('feedback');
    const save = toSaveData(state);
    expect(save.history).toEqual([]);
    expect(save.missCounts[0]).toBe(1);
  });
});

describe('save validation', () => {
  const valid = () => JSON.parse(JSON.stringify(toSaveData(playedToReward())));

  it('accepts a valid save', () => {
    expect(parseSave(valid())).not.toBeNull();
  });

  it.each([
    ['not an object', () => 'nope'],
    ['newer version', () => ({ ...valid(), version: SAVE_VERSION + 1 })],
    ['order index out of range', () => ({ ...valid(), orderIndex: 9 })],
    ['claimed without completion', () => ({ ...valid(), claimed: [true, false, false, false, false, false, false, false], completed: Array(8).fill(false) })],
    ['skipped order', () => ({ ...valid(), orderIndex: 2 })],
    ['wrong array length', () => ({ ...valid(), missCounts: [0] })],
    ['card from another order', () => ({ ...valid(), completed: Array(8).fill(false), history: [{ cardId: 'o2-c1', op: 'add' }] })],
    ['illegal history (remove below zero)', () => ({ ...valid(), completed: Array(8).fill(false), history: [{ cardId: 'o1-c1', op: 'remove' }] })],
    ['duplicate card use', () => ({ ...valid(), completed: Array(8).fill(false), history: [{ cardId: 'o1-c1', op: 'add' }, { cardId: 'o1-c1', op: 'add' }] })],
  ])('rejects %s', (_label, make) => {
    expect(parseSave(make())).toBeNull();
  });

  it('fills missing or invalid settings with defaults', () => {
    const save = parseSave({ ...valid(), settings: { sound: 'loud', reducedMotion: true } });
    expect(save?.settings.sound).toBe(true);
    expect(save?.settings.reducedMotion).toBe(true);
  });

  it('survives unavailable or corrupt storage', () => {
    expect(loadSave(null)).toBeNull();
    expect(writeSave(toSaveData(createInitialState()), null)).toBe(false);
    const storage = new MemoryStorage();
    storage.setItem(SAVE_KEY, '{broken json');
    expect(loadSave(storage)).toBeNull();
    const throwing = new MemoryStorage();
    throwing.setItem = () => {
      throw new Error('QuotaExceeded');
    };
    expect(writeSave(toSaveData(createInitialState()), throwing)).toBe(false);
  });

  it('does not overwrite a save from a newer build', () => {
    const storage = new MemoryStorage();
    storage.setItem(SAVE_KEY, JSON.stringify({ version: SAVE_VERSION + 1 }));
    expect(writeSave(toSaveData(createInitialState()), storage)).toBe(false);
    expect(JSON.parse(storage.getItem(SAVE_KEY)!).version).toBe(SAVE_VERSION + 1);
  });
});
