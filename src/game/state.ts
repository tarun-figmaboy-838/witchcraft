/**
 * Game state shape, actions and the initial state.
 *
 * The reducer (reducer.ts) is the only place this state changes. UI components dispatch
 * commands; scenes, animation and audio read state but never decide answers or award coins.
 */
import { ORDER_COUNT } from '../content/orders';
import type { Mode, Operation, PortionAction, ServeResult } from './types';

/**
 * Explicit phases. Timed phases (orderDialogue, pouring, serving, success) end via
 * PHASE_TIMER_DONE carrying the phase token; the rest wait for the player.
 */
export type Phase =
  | 'title'
  | 'intro'
  | 'tutorial'
  | 'orderDialogue'
  | 'input'
  | 'pouring'
  | 'serving'
  | 'feedback'
  | 'success'
  | 'reward'
  | 'complete';

/** Overlays pause the game without touching gameplay state. */
export type Overlay = 'none' | 'pause' | 'help' | 'settings';

export type Quality = 'auto' | 'high' | 'low';

export interface Settings {
  readonly sound: boolean;
  readonly music: boolean;
  readonly captions: boolean;
  /** Play recorded voice-over for dialogue, instructions and hints. */
  readonly voice: boolean;
  readonly reducedMotion: boolean;
  readonly quality: Quality;
}

export type NoticeKind = 'chooseMode' | 'notEnough' | 'tooFull';

/** Short-lived message after a rejected tap. `seq` re-triggers the wiggle/shake animation. */
export interface Notice {
  readonly kind: NoticeKind;
  readonly cardId: string | null;
  readonly seq: number;
}

/** A hint the player asked for, computed from the current jug and the unused cards. */
export type RequestedHint =
  | { readonly kind: 'step'; readonly step: PortionAction }
  | { readonly kind: 'serve' }
  | { readonly kind: 'undo' };

export interface GameState {
  readonly phase: Phase;
  /** Increments on every phase change. Timer callbacks for an older token are ignored. */
  readonly phaseToken: number;
  readonly overlay: Overlay;
  /** Index into ORDERS of the current customer. */
  readonly orderIndex: number;
  /** Committed actions of the current attempt. Quantity and used cards derive from this. */
  readonly history: readonly PortionAction[];
  readonly mode: Mode;
  /** Wrong serves per order (kept across resets of the same order). */
  readonly missCounts: readonly number[];
  /** Order served correctly (counts toward Orders x/8). */
  readonly completed: readonly boolean[];
  /** Coins for the order collected. Coins = 3 × claimed count, so a claim can never double. */
  readonly claimed: readonly boolean[];
  readonly lastServe: ServeResult | null;
  readonly notice: Notice | null;
  readonly requestedHint: RequestedHint | null;
  readonly introSeen: boolean;
  readonly tutorialDone: boolean;
  /** Where play continues after a replayed intro (null for a first viewing). */
  readonly resumePhase: Phase | null;
  readonly settings: Settings;
  /** Monotonic counter feeding Notice.seq. */
  readonly noticeSeq: number;
}

/** Where the developer screen jump (`?dev=1`) can go. `order` is 0-based. */
export type DevJumpTarget =
  | { readonly screen: 'title' }
  | { readonly screen: 'intro' }
  | { readonly screen: 'tutorial' }
  | { readonly screen: 'order'; readonly index: number }
  | { readonly screen: 'ending' };

export type GameAction =
  | { readonly type: 'NEW_GAME' }
  | { readonly type: 'REPLAY_INTRO' }
  | { readonly type: 'INTRO_FINISHED' }
  | { readonly type: 'TUTORIAL_FINISHED' }
  | { readonly type: 'SELECT_MODE'; readonly mode: Operation }
  | { readonly type: 'APPLY_PORTION'; readonly cardId: string }
  | { readonly type: 'UNDO' }
  | { readonly type: 'SERVE' }
  | { readonly type: 'RETRY' }
  | { readonly type: 'CLAIM_REWARD'; readonly orderIndex: number }
  | { readonly type: 'REQUEST_HINT' }
  | { readonly type: 'PHASE_TIMER_DONE'; readonly token: number }
  | { readonly type: 'OPEN_OVERLAY'; readonly overlay: Exclude<Overlay, 'none'> }
  | { readonly type: 'CLOSE_OVERLAY' }
  | { readonly type: 'UPDATE_SETTINGS'; readonly settings: Partial<Settings> }
  | { readonly type: 'GO_TO_TITLE' }
  | { readonly type: 'DISMISS_NOTICE' }
  /** Developer screen jump (only offered with `?dev=1`): fresh progress up to that screen. */
  | { readonly type: 'DEV_JUMP'; readonly target: DevJumpTarget };

export const DEFAULT_SETTINGS: Settings = {
  sound: true,
  music: true,
  captions: true,
  voice: true,
  reducedMotion: false,
  quality: 'auto',
};

const filled = <T,>(value: T): T[] => Array.from({ length: ORDER_COUNT }, () => value);

/** Fresh progress. Settings are passed in so a new game keeps the player's preferences. */
export function createInitialState(settings: Settings = DEFAULT_SETTINGS): GameState {
  return {
    phase: 'title',
    phaseToken: 0,
    overlay: 'none',
    orderIndex: 0,
    history: [],
    mode: null,
    missCounts: filled(0),
    completed: filled(false),
    claimed: filled(false),
    lastServe: null,
    notice: null,
    requestedHint: null,
    introSeen: false,
    tutorialDone: false,
    resumePhase: null,
    settings,
    noticeSeq: 0,
  };
}
