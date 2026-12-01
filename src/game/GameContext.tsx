/**
 * React wiring for the game: one reducer, one context, plus two side effects that belong to
 * the state itself — the phase director (timed phases) and saving.
 */
import { createContext, useContext, useEffect, useMemo, useReducer, useRef, useState } from 'react';
import type { Dispatch, ReactNode } from 'react';
import { phaseDuration } from '../content/timings';
import { gameReducer } from './reducer';
import { getStorage, loadSave, stateFromSave, toSaveData, writeSave } from './save';
import type { GameAction, GameState } from './state';
import { createInitialState } from './state';

interface GameContextValue {
  readonly state: GameState;
  readonly dispatch: Dispatch<GameAction>;
  /** True when a save with progress existed at startup (shows Continue on the title). */
  readonly hadSaveAtStart: boolean;
  /** False when localStorage is blocked; the game still plays, it just cannot resume. */
  readonly storageAvailable: boolean;
}

const GameContext = createContext<GameContextValue | null>(null);

/**
 * A game in progress resumes straight away after a reload (at a safe phase); the title — where
 * Play always starts a new game from the intro — shows on first launch or from the menu.
 */
function initState(): { state: GameState; hadSave: boolean } {
  const save = loadSave();
  if (!save) return { state: createInitialState(), hadSave: false };
  const saved = stateFromSave(save);
  const inProgress = saved.introSeen && !saved.completed.every(Boolean);
  return { state: inProgress ? gameReducer(saved, { type: 'CONTINUE' }) : saved, hadSave: true };
}

/**
 * Runs timed phases. A timer always carries the phase token it was started for, so the reducer
 * ignores it if the phase has moved on (skip, undo, reload). Overlays pause the countdown and
 * resume it with the remaining time.
 */
function usePhaseDirector(state: GameState, dispatch: Dispatch<GameAction>) {
  const remaining = useRef<{ token: number; ms: number }>({ token: -1, ms: 0 });
  const { phase, phaseToken, overlay } = state;
  const reduced = state.settings.reducedMotion;

  useEffect(() => {
    const duration = phaseDuration(phase, reduced);
    if (duration === null) return undefined;
    if (remaining.current.token !== phaseToken) remaining.current = { token: phaseToken, ms: duration };
    if (overlay !== 'none') return undefined; // paused: keep the remaining time
    const startedAt = performance.now();
    const id = window.setTimeout(
      () => dispatch({ type: 'PHASE_TIMER_DONE', token: phaseToken }),
      remaining.current.ms,
    );
    return () => {
      window.clearTimeout(id);
      if (remaining.current.token === phaseToken) {
        remaining.current.ms = Math.max(0, remaining.current.ms - (performance.now() - startedAt));
      }
    };
  }, [phase, phaseToken, overlay, reduced, dispatch]);
}

/** Saves whenever persistent data changes (never on every frame; JSON is tiny). */
function useAutosave(state: GameState, enabled: boolean) {
  const { orderIndex, history, mode, missCounts, completed, claimed, introSeen, tutorialDone, settings, phase } = state;
  useEffect(() => {
    if (!enabled || phase === 'title') return;
    writeSave(toSaveData(state));
    // `state` is read only for serialisation; the listed fields decide when to save.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [enabled, orderIndex, history, mode, missCounts, completed, claimed, introSeen, tutorialDone, settings, phase]);
}

export function GameProvider({ children }: { readonly children: ReactNode }) {
  const [boot] = useState(initState);
  const [state, dispatch] = useReducer(gameReducer, boot.state);
  const storageAvailable = useMemo(() => getStorage() !== null, []);

  usePhaseDirector(state, dispatch);
  useAutosave(state, storageAvailable);

  // Reflect the reduced-motion setting on <html> so CSS tokens can respond.
  useEffect(() => {
    document.documentElement.classList.toggle('reduced-motion', state.settings.reducedMotion);
  }, [state.settings.reducedMotion]);

  const value = useMemo(
    () => ({ state, dispatch, hadSaveAtStart: boot.hadSave, storageAvailable }),
    [state, boot.hadSave, storageAvailable],
  );
  return <GameContext.Provider value={value}>{children}</GameContext.Provider>;
}

export function useGame(): GameContextValue {
  const value = useContext(GameContext);
  if (!value) throw new Error('useGame must be used inside <GameProvider>');
  return value;
}
