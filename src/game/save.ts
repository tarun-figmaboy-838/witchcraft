/**
 * Versioned, validated local save.
 *
 * Format (version 1) — see docs/IMPLEMENTATION_HANDOFF.md "Save format":
 *   { version, savedAt, orderIndex, history, mode, missCounts, completed, claimed,
 *     introSeen, tutorialDone, settings }
 *
 * Rules:
 * - Anything that fails validation is ignored (play starts fresh) rather than crashing.
 * - A newer version than this build understands is ignored, never overwritten blindly.
 * - When the format changes, bump SAVE_VERSION and add a migration in `migrate`.
 * - Transient state (phase, timers, notices, overlays, tutorial/help practice) is never saved;
 *   Continue resumes at a safe phase computed from the saved data.
 * - Storage may be unavailable (private mode, blocked cookies): every access is guarded.
 */
import { ORDER_COUNT, getOrder } from '../content/orders';
import { applyPortion } from './rules';
import type { GameState, Quality, Settings } from './state';
import { DEFAULT_SETTINGS, createInitialState } from './state';
import type { Mode, PortionAction } from './types';

export const SAVE_KEY = 'potions-and-portions/save';
export const SAVE_VERSION = 1;

export interface SaveData {
  readonly version: typeof SAVE_VERSION;
  readonly savedAt: string;
  readonly orderIndex: number;
  readonly history: readonly PortionAction[];
  readonly mode: Mode;
  readonly missCounts: readonly number[];
  readonly completed: readonly boolean[];
  readonly claimed: readonly boolean[];
  readonly introSeen: boolean;
  readonly tutorialDone: boolean;
  readonly settings: Settings;
}

export function toSaveData(state: GameState, now: Date = new Date()): SaveData {
  // A wrong serve resets the jug, so a save taken mid-feedback stores the reset attempt.
  const pendingReset =
    (state.phase === 'serving' || state.phase === 'feedback') && state.lastServe?.correct === false;
  return {
    version: SAVE_VERSION,
    savedAt: now.toISOString(),
    orderIndex: state.orderIndex,
    history: pendingReset ? [] : state.history,
    mode: pendingReset ? null : state.mode,
    missCounts: state.missCounts,
    completed: state.completed,
    claimed: state.claimed,
    introSeen: state.introSeen,
    tutorialDone: state.tutorialDone,
    settings: state.settings,
  };
}

// ---- Validation --------------------------------------------------------------------------------

type Json = Record<string, unknown>;
const isObject = (value: unknown): value is Json => typeof value === 'object' && value !== null;
const isBoolArray = (value: unknown): value is boolean[] =>
  Array.isArray(value) && value.length === ORDER_COUNT && value.every((v) => typeof v === 'boolean');
const isCountArray = (value: unknown): value is number[] =>
  Array.isArray(value) &&
  value.length === ORDER_COUNT &&
  value.every((v) => Number.isInteger(v) && (v as number) >= 0 && (v as number) < 10_000);

function parseSettings(value: unknown): Settings {
  const raw = isObject(value) ? value : {};
  const bool = (key: keyof Settings, fallback: boolean) =>
    typeof raw[key] === 'boolean' ? (raw[key] as boolean) : fallback;
  const quality: Quality =
    raw.quality === 'high' || raw.quality === 'low' || raw.quality === 'auto' ? raw.quality : DEFAULT_SETTINGS.quality;
  return {
    sound: bool('sound', DEFAULT_SETTINGS.sound),
    music: bool('music', DEFAULT_SETTINGS.music),
    captions: bool('captions', DEFAULT_SETTINGS.captions),
    voice: bool('voice', DEFAULT_SETTINGS.voice),
    reducedMotion: bool('reducedMotion', DEFAULT_SETTINGS.reducedMotion),
    quality,
  };
}

/** Replays the saved history through the real rules; any illegal step invalidates it. */
function parseHistory(value: unknown, orderIndex: number): PortionAction[] | null {
  if (!Array.isArray(value)) return null;
  const order = getOrder(orderIndex);
  let history: readonly PortionAction[] = [];
  for (const item of value) {
    if (!isObject(item) || typeof item.cardId !== 'string' || (item.op !== 'add' && item.op !== 'remove')) return null;
    const result = applyPortion(order, history, item.op, item.cardId);
    if (!result.ok) return null;
    history = result.history;
  }
  return [...history];
}

/** Older versions would be upgraded here. Version 1 is the first format. */
function migrate(raw: Json): Json | null {
  if (raw.version === SAVE_VERSION) return raw;
  return null; // unknown (e.g. newer) version: ignore rather than guess
}

export function parseSave(input: unknown): SaveData | null {
  if (!isObject(input)) return null;
  const raw = migrate(input);
  if (!raw) return null;

  const orderIndex = raw.orderIndex;
  if (!Number.isInteger(orderIndex) || (orderIndex as number) < 0 || (orderIndex as number) >= ORDER_COUNT) return null;
  const index = orderIndex as number;
  if (!isBoolArray(raw.completed) || !isBoolArray(raw.claimed) || !isCountArray(raw.missCounts)) return null;

  // Orders are played in sequence: everything before the current order is completed and
  // claimed; nothing after it is. A claim always needs a completion.
  for (let i = 0; i < ORDER_COUNT; i += 1) {
    const done = raw.completed[i]!;
    const paid = raw.claimed[i]!;
    if (paid && !done) return null;
    if (i < index && !(done && paid)) return null;
    if (i > index && (done || paid)) return null;
  }

  const history = parseHistory(raw.history, index);
  if (history === null) return null;
  const mode: Mode = raw.mode === 'add' || raw.mode === 'remove' ? raw.mode : null;

  return {
    version: SAVE_VERSION,
    savedAt: typeof raw.savedAt === 'string' ? raw.savedAt : new Date(0).toISOString(),
    orderIndex: index,
    // A completed order has nothing left to pour.
    history: raw.completed[index] ? [] : history,
    mode,
    missCounts: raw.missCounts,
    completed: raw.completed,
    claimed: raw.claimed,
    introSeen: raw.introSeen === true,
    tutorialDone: raw.tutorialDone === true,
    settings: parseSettings(raw.settings),
  };
}

/** Rebuild state from a save. The app starts on the title screen; Continue picks the phase. */
export function stateFromSave(save: SaveData): GameState {
  return {
    ...createInitialState(save.settings),
    orderIndex: save.orderIndex,
    history: save.history,
    mode: save.mode,
    missCounts: save.missCounts,
    completed: save.completed,
    claimed: save.claimed,
    introSeen: save.introSeen,
    tutorialDone: save.tutorialDone,
  };
}

/** True when a save holds progress worth continuing. */
export function hasProgress(save: SaveData | null): boolean {
  if (!save) return false;
  return save.introSeen || save.orderIndex > 0 || save.history.length > 0 || save.completed.some(Boolean);
}

// ---- Storage access ----------------------------------------------------------------------------

export function getStorage(): Storage | null {
  try {
    if (typeof window === 'undefined') return null;
    const storage = window.localStorage;
    const probe = '__pp_probe__';
    storage.setItem(probe, '1');
    storage.removeItem(probe);
    return storage;
  } catch {
    return null;
  }
}

export function loadSave(storage: Storage | null = getStorage()): SaveData | null {
  if (!storage) return null;
  try {
    const text = storage.getItem(SAVE_KEY);
    return text ? parseSave(JSON.parse(text)) : null;
  } catch {
    return null;
  }
}

export function writeSave(data: SaveData, storage: Storage | null = getStorage()): boolean {
  if (!storage) return false;
  try {
    // Never overwrite a save from a newer build.
    const existing = storage.getItem(SAVE_KEY);
    if (existing) {
      const parsed: unknown = JSON.parse(existing);
      if (isObject(parsed) && typeof parsed.version === 'number' && parsed.version > SAVE_VERSION) return false;
    }
    storage.setItem(SAVE_KEY, JSON.stringify(data));
    return true;
  } catch {
    return false;
  }
}

export function clearSave(storage: Storage | null = getStorage()): void {
  try {
    storage?.removeItem(SAVE_KEY);
  } catch {
    /* storage unavailable: nothing to clear */
  }
}
