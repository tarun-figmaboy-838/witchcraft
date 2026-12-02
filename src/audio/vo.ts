/**
 * Speak voice-over lines by id (see src/content/voice.ts). Missing clips are silent; the text on
 * screen always carries the words.
 */
import { assetUrl } from '../content/assets';
import { VOICE_CAST, VOICE_LINES } from '../content/voice';
import { audio } from './AudioEngine';

const SPEAKER = new Map(VOICE_LINES.map((line) => [line.id, line.speaker]));

const clip = (id: string) => {
  const speaker = SPEAKER.get(id);
  return speaker ? { url: assetUrl(`assets/audio/vo/${id}.m4a`), rate: VOICE_CAST[speaker].rate, speaker } : null;
};

// Clip lengths (seconds) from the voice manifest, for syncing text reveals and auto-advance.
const durations = new Map<string, number>();
void fetch(assetUrl('assets/audio/vo/manifest.json'))
  .then((r) => (r.ok ? (r.json() as Promise<Record<string, { duration: number }>>) : ({} as Record<string, { duration: number }>)))
  .then((m) => Object.entries(m).forEach(([id, v]) => durations.set(id, v.duration)))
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
