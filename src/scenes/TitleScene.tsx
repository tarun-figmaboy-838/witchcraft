/**
 * Title screen. The hero is the witch-house café (Figma AI painting): its own signboard carries the
 * game's name (real text, always crisp), the door stands open on the warm café inside, a black cat
 * sits on the dormer roof and an owl on the hat-brim. Willa stands on the path beside it, turned
 * toward the house, and the Play button waits in the open grass on the right. Around it: moon,
 * drifting clouds, trees, fog, fireflies and night flyers.
 *
 * Everything is preloaded behind a short "Brewing…" screen so the scene appears complete instead
 * of popping in piece by piece. Play always starts a new game from the intro.
 * Layout: src/styles/screens.css ("title v4").
 */
import { useLayoutEffect, useMemo, useRef } from 'react';
import { layerUrl, useArt } from '../content/art';
import { usePreload } from '../content/preload';
import { GAME_TITLE, GAME_TITLE_LINES } from '../content/dialogue';
import { NightLife } from '../components/NightLife';
import { StarField } from '../components/StarField';
import { useGame } from '../game/GameContext';
import { audio } from '../audio/AudioEngine';

const BAND = [6, 30] as const;
const EVERY = [6, 12] as const;
const LAYERS = [
  'sky/moon',
  'sky/cloud-a',
  'sky/cloud-b',
  'forest/far',
  'forest/pine-a',
  'forest/dead-a',
  'forest/twisted-a',
  'forest/pine-b',
  'forest/cafe-house',
  'tour/interior',
  'forest/ground-front',
  'characters/willa-title',
  'fx/cat',
  'fx/owl-perch',
  'fx/fog-a',
  'fx/fog-d',
  'ui/play-button',
] as const;

export function TitleScene() {
  const { state, dispatch } = useGame();
  const art = useArt();
  const urls = useMemo(() => (art ? LAYERS.map((k) => layerUrl(art, k)).filter((u): u is string => Boolean(u)) : []), [art]);
  const { progress, done } = usePreload(urls);
  const ready = art !== undefined && done;

  // Fit the name to the signboard: the widest line fills ≤ 90 % of the panel, both lines ≤ 96 % of
  // its height, centred — measured, so it fits whatever the font metrics or screen size.
  const nameRef = useRef<HTMLHeadingElement>(null);
  useLayoutEffect(() => {
    const el = nameRef.current;
    if (!el) return undefined;
    const fit = () => {
      el.style.fontSize = '100px';
      const lines = [...el.children] as HTMLElement[];
      const widest = Math.max(...lines.map((l) => l.scrollWidth), 1);
      const tall = lines.reduce((s, l) => s + l.offsetHeight, 0) || 1;
      const size = Math.min((el.clientWidth * 0.9 * 100) / widest, (el.clientHeight * 0.96 * 100) / tall);
      el.style.fontSize = `${Math.max(8, Math.floor(size * 10) / 10)}px`;
    };
    fit();
    const ro = new ResizeObserver(fit);
    ro.observe(el);
    void document.fonts?.ready.then(fit);
    return () => ro.disconnect();
  }, [ready]);

  const start = () => {
    audio.unlock(state.settings);
    audio.play('sparkle');
    dispatch({ type: 'NEW_GAME' });
  };
  const img = (name: string, className: string) => {
    const src = layerUrl(art, name);
    return src ? <img className={className} src={src} alt="" draggable={false} /> : null;
  };

  return (
    <div className={`title-screen${ready ? ' is-ready' : ''}`} data-testid="title-screen">
      <div className="title-world" aria-hidden="true">
        <div className="sky" />
        <StarField height={62} />
        <span className="shooting-star" />
        {img('sky/moon', 'title-moon')}
        {img('sky/cloud-a', 'title-cloud title-cloud--a')}
        {img('sky/cloud-b', 'title-cloud title-cloud--b')}
        <NightLife band={BAND} every={EVERY} paused={state.overlay !== 'none' || !ready} />
        {img('forest/far', 'title-far')}
        {img('forest/pine-a', 'title-tree title-tree--1')}
        {img('forest/dead-a', 'title-tree title-tree--2')}
        {img('forest/twisted-a', 'title-tree title-tree--3')}
        {img('forest/pine-b', 'title-tree title-tree--4')}
        {img('forest/ground-front', 'title-ground')}
        {img('fx/fog-a', 'title-fog title-fog--1 fx-light')}
      </div>

      {/* The café: the open doorway shows the painted café inside; the sign carries the title. */}
      <div className="title-house">
        {art && (
          <span className="title-house__inside" style={{ backgroundImage: `url("${layerUrl(art, 'tour/interior') ?? ''}")` }} aria-hidden="true" />
        )}
        {img('forest/cafe-house', 'title-house__art')}
        <h1 ref={nameRef} className="title-house__name" aria-label={GAME_TITLE}>
          {GAME_TITLE_LINES.map((line) => (
            <span key={line} aria-hidden="true">
              {line}
            </span>
          ))}
        </h1>
        {img('fx/cat', 'title-house__cat')}
        {img('fx/owl-perch', 'title-house__owl')}
      </div>

      <div className="title-front" aria-hidden="true">
        {img('fx/fog-d', 'title-fog title-fog--2 fx-light')}
        <div className="fireflies">
          {Array.from({ length: 9 }, (_, i) => (
            <span key={i} className={`firefly firefly--${i}`} />
          ))}
        </div>
      </div>

      {art && (
        <img
          className="title-willa"
          src={layerUrl(art, 'characters/willa-title') ?? ''}
          alt="Willa Wisteria waves hello"
          draggable={false}
        />
      )}

      <button type="button" className="play-btn" onClick={start} aria-label="Play" data-testid="start" disabled={!ready} />

      {!ready && (
        <div className="title-loading" role="status" aria-live="polite">
          <span className="title-loading__cauldron" aria-hidden="true" />
          <span className="title-loading__text">Brewing the café…</span>
          <span className="title-loading__bar" aria-hidden="true">
            <span style={{ width: `${Math.round(progress * 100)}%` }} />
          </span>
        </div>
      )}
    </div>
  );
}
