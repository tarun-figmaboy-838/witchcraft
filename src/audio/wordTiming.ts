/**
 * When each word of a voiced line is spoken, from the clip's measured speech (`speech`: its loud
 * stretches between pauses, design/audio/voice-timing.mjs). Words are placed along the speech by
 * their spoken length; a word that starts a new sentence or phrase snaps to the moment the voice
 * starts again after a pause. Pure — no audio, no DOM — so it can be tested.
 */

export type SpeechSpans = readonly (readonly [number, number])[];

/** Ends a phrase: the voice usually pauses after it. */
const BREAK = /[.!?…,;:—]["”’)]*$/;
/** How early a word shows before it is heard (people read slightly ahead of speech). */
const READ_AHEAD = 0.06;

/**
 * Start times (seconds into the clip, at 1× speed) for each word of `shown`, a part of the clip's
 * full text `full` (a request bubble shows its words but not the amount the clip also says).
 * `spoken` turns on-screen words into what is said ("5/8" → "five eighths"). Null if `shown` is
 * not part of `full` or there is no speech data.
 */
export function estimateWordTimes(full: string, shown: string, speech: SpeechSpans, spoken: (text: string) => string): number[] | null {
  const at = full.indexOf(shown);
  if (at < 0 || speech.length === 0) return null;
  const words = (s: string) => s.trim().split(/\s+/).filter(Boolean);
  const before = words(full.slice(0, at));
  const mine = words(shown);
  const after = words(full.slice(at + shown.length));
  const all = [...before, ...mine, ...after];
  if (mine.length === 0) return [];

  // Spoken weight of each word: its letters as said, plus a little for every word.
  const weight = all.map((w) => spoken(w).replace(/[^\p{L}\p{N}]/gu, '').length + 1.2);
  const totalWeight = weight.reduce((a, b) => a + b, 0);
  const speechTime = speech.reduce((s, [a, b]) => s + (b - a), 0);
  // Map a share of the speech (0…1) to clip time, skipping the pauses.
  const clipTime = (share: number) => {
    let left = share * speechTime;
    for (const [a, b] of speech) {
      if (left <= b - a) return a + left;
      left -= b - a;
    }
    return speech[speech.length - 1]![1];
  };
  let cum = 0;
  const start = weight.map((w) => {
    const t = clipTime(cum / totalWeight);
    cum += w;
    return t;
  });

  // Anchors: the first word at the first speech; each later stretch of speech starts the word
  // after a phrase break nearest to it (within 0.7 s); the end of the speech closes the last word.
  const anchors: { i: number; t: number }[] = [{ i: 0, t: speech[0]![0] }];
  for (const [a] of speech.slice(1)) {
    let best = -1;
    for (let i = 1; i < all.length; i += 1) {
      if (!BREAK.test(all[i - 1]!) || anchors.some((x) => x.i >= i)) continue;
      if (Math.abs(start[i]! - a) <= 0.7 && (best < 0 || Math.abs(start[i]! - a) < Math.abs(start[best]! - a))) best = i;
    }
    if (best > 0) anchors.push({ i: best, t: a });
  }
  anchors.push({ i: all.length, t: speech[speech.length - 1]![1] });
  // Between anchors, share the time out by spoken weight.
  const times = new Array<number>(all.length);
  for (let k = 0; k < anchors.length - 1; k += 1) {
    const from = anchors[k]!;
    const to = anchors[k + 1]!;
    const span = weight.slice(from.i, to.i).reduce((a, b) => a + b, 0) || 1;
    let w = 0;
    for (let i = from.i; i < to.i; i += 1) {
      times[i] = from.t + ((to.t - from.t) * w) / span;
      w += weight[i]!;
    }
  }
  return times.slice(before.length, before.length + mine.length).map((t) => Math.max(0, t - READ_AHEAD));
}
