/**
 * Voice-over catalogue: every scripted line that is spoken, by id, with its speaker.
 * The on-screen text stays the source of truth (dialogue.ts, intro.ts, tutorial.ts…); this file
 * only lists which lines are voiced and how each speaker sounds.
 *
 * Audio files: public/assets/audio/vo/<id>.m4a, built by `npm run assets:voice`
 * (design/audio/build-voice.mjs) with Kokoro-82M (Apache-2.0 open-weight TTS, run locally).
 * Replace any file with a recording of the same id to upgrade it (see docs/ASSETS.md).
 */
import { VESSEL_COUNT, formatFraction } from '../game/rules';
import type { RequestedHint } from '../game/state';
import type { CustomerId, OrderDefinition } from '../game/types';
import { CUSTOMERS } from './characters';
import { FEEDBACK, INSTRUCTIONS, ORDER_REQUESTS, REQUESTED_HINTS, REWARD, SECOND_MISS_HINTS } from './dialogue';
import { ENDING_LINES } from './ending';
import { PART_A_EVENTS, PART_B_LINES } from './intro';
import { ORDERS } from './orders';
import { PRACTICE_STEPS } from './tutorial';

export type Speaker = 'narrator' | 'willa' | CustomerId;

export interface VoiceCast {
  /** Kokoro-82M voice id used to build the clip (design/audio/build-voice.mjs). */
  readonly voice: string;
  /** Kokoro speaking speed (1 = natural). */
  readonly speed: number;
  /** Playback rate at runtime (character pitch: >1 smaller/higher, <1 bigger/lower). */
  readonly rate: number;
}

export const VOICE_CAST: Readonly<Record<Speaker, VoiceCast>> = {
  narrator: { voice: 'bm_george', speed: 0.92, rate: 1 },
  willa: { voice: 'af_heart', speed: 1.0, rate: 1 },
  nibbles: { voice: 'am_puck', speed: 1.05, rate: 1.12 },
  bolt: { voice: 'am_michael', speed: 0.95, rate: 0.92 },
  tutu: { voice: 'af_sky', speed: 1.05, rate: 1.12 },
  howlie: { voice: 'am_echo', speed: 1.05, rate: 1.1 },
  bonnie: { voice: 'af_bella', speed: 1.05, rate: 1.1 },
  zuzu: { voice: 'am_eric', speed: 0.88, rate: 1.0 },
  snaggle: { voice: 'bm_fable', speed: 1.1, rate: 1.14 },
  hissa: { voice: 'bf_isabella', speed: 1.0, rate: 1.06 },
};

export interface VoiceLine {
  readonly id: string;
  readonly speaker: Speaker;
  /** The words as shown on screen. */
  readonly text: string;
}

const NUMBER = ['zero', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten', 'eleven', 'twelve'];
const ORDINAL: Record<number, string> = {
  2: 'half', 3: 'third', 4: 'fourth', 5: 'fifth', 6: 'sixth', 7: 'seventh', 8: 'eighth', 9: 'ninth', 10: 'tenth', 12: 'twelfth',
};

/** Turn a fraction into words: 5/8 → "five eighths", 1/5 → "one fifth". */
export function fractionWords(num: number, den: number): string {
  const n = NUMBER[num] ?? String(num);
  const o = ORDINAL[den] ?? `${den}th`;
  return num === 1 ? `${n} ${o}` : `${n} ${o === 'half' ? 'halves' : `${o}s`}`;
}

/**
 * The spoken form of an on-screen line: fractions in words, symbols removed. Used by the voice
 * build (design/audio/build-voice.mjs), not by the game.
 */
export function speakable(text: string): string {
  return text
    .replace(/(\d+)\/(\d+)\s+cups?\b/g, (_m, a: string, b: string) => `${fractionWords(Number(a), Number(b))} of a cup`)
    .replace(/(\d+)\/(\d+)/g, (_m, a: string, b: string) => fractionWords(Number(a), Number(b)))
    .replace(/\b1 cup\b/g, 'one cup')
    .replace(/\+\s*Add/g, 'Add')
    .replace(/[−-]\s*Remove/g, 'Remove')
    .replace(/\s[−]\s/g, ' minus ')
    .replace(/\s\+\s/g, ' plus ')
    .replace(/\s=\s/g, ' equals ')
    .replace(/…/g, '...')
    .replace(/—/g, ', ');
}

const customerIds = Object.keys(CUSTOMERS) as CustomerId[];

/** Every amount a wrong serve of this order can end at (any mix of its cards, in the two jugs). */
function wrongResults(order: OrderDefinition): number[] {
  let sums = new Set([order.startUnits]);
  for (const card of order.cards) {
    const next = new Set<number>();
    for (const s of sums) [s, s + card.units, s - card.units].forEach((v) => next.add(v));
    sums = next;
  }
  const cap = order.denominator * VESSEL_COUNT;
  return [...sums].filter((v) => v >= 0 && v <= cap && v !== order.targetUnits).sort((a, b) => a - b);
}

/** The clip for "You made 6/8." */
export const madeVoiceId = (units: number, denominator: number) => `made-${units}-${denominator}`;

/** The clip that says the hint the hint button shows (REQUESTED_HINTS), or null. */
export function tipVoiceId(hint: RequestedHint, order: OrderDefinition, orderIndex: number): string | null {
  if (hint.kind === 'serve') return 'tip-serve';
  if (hint.kind === 'undo') return `tip-undo-${orderIndex}`;
  const card = order.cards.find((c) => c.id === hint.step.cardId);
  return card ? `tip-${hint.step.op}-${card.units}-${order.denominator}` : null;
}

/** The voiced lines that follow the play: hint-button tips and the three wrong-serve sentences. */
function playLines(): VoiceLine[] {
  const lines = new Map<string, VoiceLine>();
  const add = (line: VoiceLine) => lines.set(line.id, line);
  add({ id: 'tip-serve', speaker: 'willa', text: REQUESTED_HINTS.serve });
  ORDERS.forEach((order, i) => {
    const d = order.denominator;
    for (const card of order.cards) {
      for (const op of ['add', 'remove'] as const) {
        add({ id: `tip-${op}-${card.units}-${d}`, speaker: 'willa', text: REQUESTED_HINTS.step(op, formatFraction(card.units, d)) });
      }
    }
    add({ id: `tip-undo-${i}`, speaker: 'willa', text: REQUESTED_HINTS.undo(formatFraction(order.targetUnits, d)) });
    add({ id: `want-${order.customerId}`, speaker: 'narrator', text: FEEDBACK.wanted(CUSTOMERS[order.customerId].name, formatFraction(order.targetUnits, d)) });
    for (const units of wrongResults(order)) add({ id: madeVoiceId(units, d), speaker: 'narrator', text: FEEDBACK.made(formatFraction(units, d)) });
  });
  return [...lines.values()];
}

/** Every voiced line in the game. */
export const VOICE_LINES: readonly VoiceLine[] = [
  ...PART_A_EVENTS.filter((e) => e.caption && !e.caption.startsWith('[')).map((e, i) => ({ id: `nar-${i}`, speaker: 'narrator' as const, text: e.caption! })),
  ...PART_B_LINES.map((l, i) => ({ id: `intro-${i}`, speaker: 'willa' as const, text: l.text })),
  ...PRACTICE_STEPS.map((s, i) => ({ id: `tut-${i}`, speaker: 'willa' as const, text: s.text })),
  ...ENDING_LINES.map((l) => ({ id: l.id, speaker: l.speaker, text: l.text })),
  ...customerIds.flatMap((id) => {
    const req = ORDER_REQUESTS[id];
    const retryHasAmount = /\d+\/\d+/.test(req.retryText);
    // Own-jug customers describe their jug first, then ask for the target amount.
    const ownJug = ORDERS.find((o) => o.customerId === id)?.requestKind !== 'fresh';
    return [
      { id: `${id}-request`, speaker: id, text: ownJug ? `${req.text} I need ${req.amount}.` : `${req.amount} ${req.text}` },
      { id: `${id}-retry`, speaker: id, text: retryHasAmount ? req.retryText : `${req.amount} ${req.retryText}` },
      { id: `${id}-success`, speaker: id, text: CUSTOMERS[id].successLine },
      { id: `${id}-mishap`, speaker: id, text: CUSTOMERS[id].mishapLine },
      { id: `hint-${id}`, speaker: 'willa' as const, text: SECOND_MISS_HINTS[id] },
    ];
  }),
  { id: 'ins-firstOrder', speaker: 'willa', text: INSTRUCTIONS.firstOrder },
  { id: 'ins-ownJug', speaker: 'willa', text: INSTRUCTIONS.ownJug },
  { id: 'ins-chooseMode', speaker: 'willa', text: INSTRUCTIONS.chooseMode },
  { id: 'ins-notEnough', speaker: 'willa', text: INSTRUCTIONS.notEnough },
  { id: 'ins-tooFull', speaker: 'willa', text: INSTRUCTIONS.tooFull },
  { id: 'ins-ghostHand', speaker: 'willa', text: INSTRUCTIONS.ghostHand },
  { id: 'ins-secondJug', speaker: 'narrator', text: INSTRUCTIONS.secondJug },
  { id: 'ins-right', speaker: 'willa', text: FEEDBACK.right },
  { id: 'ins-tooMuch', speaker: 'narrator', text: FEEDBACK.verdict(true) },
  { id: 'ins-tooLittle', speaker: 'narrator', text: FEEDBACK.verdict(false) },
  { id: 'ins-coinsFirst', speaker: 'willa', text: REWARD.firstOrder(CUSTOMERS[ORDERS[0]!.customerId].name) },
  { id: 'ins-coins', speaker: 'willa', text: REWARD.later },
  ...playLines(),
];
