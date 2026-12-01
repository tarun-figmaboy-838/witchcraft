/**
 * Image preloading with progress, so a screen appears complete instead of piece by piece.
 * Each URL is fetched and decoded once (shared cache); failures count as done so a missing file
 * never blocks the game.
 */
import { useEffect, useState } from 'react';

const cache = new Map<string, Promise<void>>();

export function preloadImage(url: string): Promise<void> {
  let p = cache.get(url);
  if (!p) {
    p = new Promise<void>((resolve) => {
      const img = new Image();
      img.decoding = 'async';
      img.onload = () => {
        void img.decode().catch(() => undefined).then(() => resolve());
      };
      img.onerror = () => resolve();
      img.src = url;
    });
    cache.set(url, p);
  }
  return p;
}

/** Load every URL (plus web fonts); returns progress 0…1 and done. Times out after `maxMs`. */
export function usePreload(urls: readonly string[], maxMs = 12000): { progress: number; done: boolean } {
  const key = urls.join('|');
  const [state, setState] = useState({ loaded: 0, total: urls.length, done: urls.length === 0 });
  useEffect(() => {
    if (!urls.length) return undefined;
    let alive = true;
    let loaded = 0;
    setState({ loaded: 0, total: urls.length, done: false });
    const all = urls.map((u) =>
      preloadImage(u).then(() => {
        loaded += 1;
        if (alive) setState((s) => ({ ...s, loaded }));
      }),
    );
    const fonts = (document as Document & { fonts?: FontFaceSet }).fonts?.ready ?? Promise.resolve();
    const timeout = new Promise<void>((r) => window.setTimeout(r, maxMs));
    void Promise.race([Promise.all([...all, fonts]), timeout]).then(() => alive && setState((s) => ({ ...s, done: true })));
    return () => {
      alive = false;
    };
    // `key` captures the URL list.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, maxMs]);
  return { progress: state.total ? state.loaded / state.total : 1, done: state.done };
}
