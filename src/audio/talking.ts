/**
 * Who is talking on screen, and until when. A speech bubble that reveals its words marks its
 * speaker as talking for that long, so the character's mouth moves exactly while the words appear
 * (with voice-over the mouth follows the voice loudness; without it, a syllable rhythm).
 */
const until = new Map<string, number>();

export function markTalking(id: string, seconds: number): void {
  until.set(id, performance.now() + seconds * 1000);
}

export function stopTalking(id: string): void {
  until.delete(id);
}

export function isTalking(id: string): boolean {
  return (until.get(id) ?? 0) > performance.now();
}
