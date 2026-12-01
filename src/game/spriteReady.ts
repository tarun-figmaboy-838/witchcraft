/**
 * "This character is on screen" signal. A CharacterSprite with a readyKey marks it once its
 * painted frames have loaded and drawn; the café waits for it before the customer speaks, so the
 * character always arrives before their speech bubble and voice (even on a slow connection).
 */
const ready = new Set<string>();
const waiting = new Map<string, Set<() => void>>();

export function markSpriteReady(key: string): void {
  ready.add(key);
  const cbs = waiting.get(key);
  waiting.delete(key);
  cbs?.forEach((cb) => cb());
}

export function clearSpriteReady(key: string): void {
  ready.delete(key);
}

/** Calls `cb` once the sprite is ready, or after `maxWaitMs` if the art never loads. Returns a cancel. */
export function whenSpriteReady(key: string, cb: () => void, maxWaitMs = 6000): () => void {
  let done = false;
  const fire = () => {
    if (done) return;
    done = true;
    window.clearTimeout(timer);
    waiting.get(key)?.delete(fire);
    cb();
  };
  const timer = window.setTimeout(fire, maxWaitMs);
  if (ready.has(key)) {
    fire();
  } else {
    if (!waiting.has(key)) waiting.set(key, new Set());
    waiting.get(key)!.add(fire);
  }
  return () => {
    done = true;
    window.clearTimeout(timer);
    waiting.get(key)?.delete(fire);
  };
}
