/**
 * Speak voice-over lines by id (see src/content/voice.ts). Missing clips are silent; the text on
 * screen always carries the words.
 */
import { assetUrl } from '../content/assets';
import { VOICE_CAST, VOICE_LINES, speakable } from '../content/voice';
import { audio } from './AudioEngine';
import { estimateWordTimes } from './wordTiming';
import type { SpeechSpans } from './wordTiming';

const SPEAKER = new Map(VOICE_LINES.map((line) => [line.id, line.speaker]));
const TEXT = new Map(VOICE_LINES.map((line) => [line.id, line.text]));

const clip = (id: string) => {
  const speaker = SPEAKER.get(id);
  return speaker ? { url: assetUrl(`assets/audio/vo/${id}.m4a`), rate: VOICE_CAST[speaker].rate, speaker } : null;
};

// Clip lengths (seconds) and where the speech is in each clip (between pauses), from the voice
// manifest: for syncing text reveals, word by word, and auto-advance.
const durations = new Map<string, number>();
const speechSpans = new Map<string, SpeechSpans>();
void fetch(assetUrl('assets/audio/vo/manifest.json'))
  .then((r) => (r.ok ? (r.json() as Promise<Record<string, { duration: number; speech?: SpeechSpans }>>) : ({} as Record<string, { duration: number; speech?: SpeechSpans }>)))
  .then((m) =>
    Object.entries(m).forEach(([id, v]) => {
      durations.set(id, v.duration);
      if (v.speech?.length) speechSpans.set(id, v.speech);
    }),
  )
  .catch(() => undefined);

/**
 * How long a line takes to say, in seconds: the clip length at its playback rate when voice-over
 * is on and the clip is known, otherwise a natural reading pace for the text.
 */
export function lineSeconds(id: string, text: string, voiceOn: boolean): number {
  const c = clip(id);
  const clipLength = durations.get(id);
  if (voiceOn && c && clipLength) return clipLength / c.rate;
  const words = text.trim().split(/\s+/).filter(Boolean).length;
  return Math.max(1.2, words * 0.34 + 0.4);
}

/**
 * When each word of `shown` is heard, in seconds after the clip starts (at its playback rate), so
 * the words appear as the voice says them. `shown` may be part of the clip (a request bubble).
 * Null without voice-over or timing data: callers then pace the words evenly.
 */
export function wordTimes(id: string, shown: string, voiceOn: boolean): number[] | null {
  const full = TEXT.get(id);
  const speech = speechSpans.get(id);
  const c = clip(id);
  if (!voiceOn || !full || !speech || !c) return null;
  const times = estimateWordTimes(full, shown, speech, speakable);
  return times ? times.map((t) => t / c.rate) : null;
}

const spokenWords = (text: string) => speakable(text).trim().split(/\s+/).filter(Boolean).length;

/**
 * When a bubble shows only part of what its clip says (a customer's request also says the amount,
 * which the bubble shows as a chip): how far into the clip those words start and how long they
 * take, shared out by spoken words. The whole line: no lead, the full length.
 */
export function partTiming(id: string, shown: string, voiceOn: boolean): { readonly lead: number; readonly seconds: number } {
  const full = TEXT.get(id);
  const at = full ? full.indexOf(shown) : -1;
  if (!voiceOn || !full || at < 0 || full === shown) return { lead: 0, seconds: lineSeconds(id, full === shown ? full : shown, voiceOn) };
  const total = lineSeconds(id, full, voiceOn);
  const all = spokenWords(full);
  return { lead: (total * spokenWords(full.slice(0, at))) / all, seconds: (total * spokenWords(shown)) / all };
}

/** Speak one line now (interrupting any line in progress); `muffled` = heard through a closed door. */
export function sayLine(id: string, muffled = false): void {
  const c = clip(id);
  if (c) void audio.playLine(c.url, c.rate, c.speaker, muffled);
}

/** Speak lines one after another (interrupting any line in progress). */
export function sayLines(ids: readonly string[]): void {
  const items = ids.map(clip).filter((c): c is NonNullable<ReturnType<typeof clip>> => c !== null);
  if (items.length) void audio.playLines(items);
}

/** Warm the cache for upcoming lines. */
export function preloadLines(ids: readonly string[]): void {
  for (const id of ids) {
    const c = clip(id);
    if (c) audio.preloadLine(c.url);
  }
}
