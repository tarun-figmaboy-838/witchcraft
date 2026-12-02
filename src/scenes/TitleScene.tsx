/**
 * Title banner (bright storybook style, Figma AI art): one painted scene — the witch-hat potion
 * café under a big moon, lanterns, a cobblestone path, potions on books, a chalkboard and a barrel —
 * a wide scene for landscape screens and a tall one for phones. On top: the two-tier logo plate
 * (wood plank + purple ribbon) carrying the game's name as real text on the plate's curves, Willa
 * on the path, and the round Play button.
 *
 * Entrance, the same magic as Willa's entrance in the intro: glitter gathers, forms the logo's
 * shape and bursts as the logo pops in; then the same for Willa; then Play pops in.
 * Everything is preloaded behind a short "Brewing…" screen. Play always starts a new game.
 * Layout: src/styles/screens.css ("title banner v5").
 */
import { useEffect, useMemo, useState } from 'react';
import type { CSSProperties } from 'react';
import { layerUrl, useArt } from '../content/art';
import type { ArtManifest } from '../content/art';
import { assetUrl, cssAssetUrl } from '../content/assets';
import { usePreload } from '../content/preload';
import { GAME_TITLE, GAME_TITLE_LINES } from '../content/dialogue';
import { useGame } from '../game/GameContext';
import { audio } from '../audio/AudioEngine';

/** Tall (phone) art below this width / height ratio. */
const TALL_BELOW = 0.85;
const isTall = () => typeof window !== 'undefined' && window.innerWidth / Math.max(1, window.innerHeight) < TALL_BELOW;

function useTall(): boolean {
  const [tall, setTall] = useState(isTall);
  useEffect(() => {
    const on = () => setTall(isTall());
    window.addEventListener('resize', on);
    return () => window.removeEventListener('resize', on);
  }, []);
  return tall;
}

/**
 * The title's big paintings come in two sizes (`<key>-s`, make-small-variants.mjs): the small copy
 * when it is sharp enough for this screen (or the connection is slow, or Data Saver is on) — it
 * loads 2–4× faster — and the large one for big, sharp screens. `cssWidth`: how wide it is drawn.
 */
function titleArtSrc(art: ArtManifest | null | undefined, key: string, cssWidth: number): string | null {
  const small = art?.layers[`${key}-s`];
  const big = art?.layers[key];
  const need = cssWidth * Math.min(2, window.devicePixelRatio || 1);
  const conn = (navigator as Navigator & { connection?: { saveData?: boolean; effectiveType?: string } }).connection;
  const slow = Boolean(conn?.saveData) || /2g|3g/.test(conn?.effectiveType ?? '');
  const pick = small && (slow || small.width >= need * 0.9) ? small : big;
  return pick ? pick.src : null;
}

/* The logo plate's text lines follow its curves (plate art: 2153 × 1025; measured from the art). */
const PLATE = { w: 2153, h: 1025 };
const PLANK_ARC = 'M258,660 Q1076,484 1895,660';
const RIBBON_ARC = 'M301,931 Q1076,707 1852,931';

export function TitleScene() {
  const { state, dispatch } = useGame();
  const art = useArt();
  const tall = useTall();
  // The banner covers the screen; the logo plate is at most the screen's width.
  const sceneKey = tall ? 'title/banner-tall' : 'title/banner-wide';
  const sceneLayer = art?.layers[sceneKey];
  const coverWidth = sceneLayer ? Math.max(window.innerWidth, (window.innerHeight * sceneLayer.width) / sceneLayer.height) : window.innerWidth;
  const sceneSrc = titleArtSrc(art, sceneKey, coverWidth);
  const plateSrc = titleArtSrc(art, 'title/logo', window.innerWidth);
  const scene = sceneSrc ? assetUrl(sceneSrc) : null;
  const plate = plateSrc ? assetUrl(plateSrc) : null;
  const willa = layerUrl(art, 'characters/willa-title');
  const stand = layerUrl(art, 'title/platform');
  const urls = useMemo(() => [scene, plate, willa, stand, layerUrl(art, 'ui/play-button')].filter((u): u is string => Boolean(u)), [scene, plate, willa, stand, art]);
  // Wait for the paintings (with the progress bar) rather than showing a half-drawn title: on a
  // slow connection that can take a while; only a stalled download gives up (after 90 s).
  const { progress, done } = usePreload(urls, 90000);
  const ready = art !== undefined && done;
  const [top, bottom] = GAME_TITLE_LINES.map((l) => l.toUpperCase()) as [string, string];

  const start = () => {
    audio.unlock(state.settings);
    audio.play('sparkle');
    dispatch({ type: 'NEW_GAME' });
  };
  // The glitter shapes are masked by the art itself, so they match the logo and Willa exactly.
  const masks = {
    ['--plate-mask' as string]: plateSrc ? cssAssetUrl(plateSrc) : 'none',
    ['--willa-mask' as string]: willa ? cssAssetUrl(art!.layers['characters/willa-title']!.src) : 'none',
  } as CSSProperties;

  return (
    <div className={`title-screen banner${tall ? ' banner--tall' : ' banner--wide'}${ready ? ' is-ready' : ''}`} data-testid="title-screen" style={masks}>
      {scene && <img className="banner__scene" src={scene} alt="" draggable={false} aria-hidden="true" />}
      <span className="shooting-star" aria-hidden="true" />
      <div className="fireflies" aria-hidden="true">
        {Array.from({ length: 9 }, (_, i) => (
          <span key={i} className={`firefly firefly--${i}`} />
        ))}
      </div>

      <h1 className="banner__logo magic-appear magic-appear--plate" aria-label={GAME_TITLE}>
        {plate && <img className="banner__plate magic-appear__body" src={plate} alt="" draggable={false} aria-hidden="true" />}
        <svg className="banner__name magic-appear__body" viewBox={`0 0 ${PLATE.w} ${PLATE.h}`} aria-hidden="true">
          <defs>
            <linearGradient id="name-cream" x1="0" x2="0" y1="0" y2="1">
              <stop offset="0" stopColor="#fffdf4" />
              <stop offset="0.55" stopColor="#fbe9c4" />
              <stop offset="1" stopColor="#e8c48a" />
            </linearGradient>
            <linearGradient id="name-gold" x1="0" x2="0" y1="0" y2="1">
              <stop offset="0" stopColor="#fff6b8" />
              <stop offset="0.5" stopColor="#ffd247" />
              <stop offset="1" stopColor="#f09a1e" />
            </linearGradient>
            <path id="plank-arc" d={PLANK_ARC} />
            <path id="ribbon-arc" d={RIBBON_ARC} />
          </defs>
          {/* drop shadow, then the outlined letters */}
          <text className="banner__line banner__line--top banner__line--shadow" dy="14">
            <textPath href="#plank-arc" startOffset="50%">{top}</textPath>
          </text>
          <text className="banner__line banner__line--top" fill="url(#name-cream)">
            <textPath href="#plank-arc" startOffset="50%">{top}</textPath>
          </text>
          <text className="banner__line banner__line--bottom banner__line--shadow" dy="10">
            <textPath href="#ribbon-arc" startOffset="50%">{bottom}</textPath>
          </text>
          <text className="banner__line banner__line--bottom" fill="url(#name-gold)">
            <textPath href="#ribbon-arc" startOffset="50%">{bottom}</textPath>
          </text>
        </svg>
      </h1>

      {willa && (
        <div className="banner__willa magic-appear magic-appear--willa">
          {/* The little cobblestone platform she stands on (there from the start; she appears on it). */}
          {stand && (
            <span className="banner__stand" aria-hidden="true">
              <img src={stand} alt="" draggable={false} />
            </span>
          )}
          <img className="magic-appear__body" src={willa} alt="Willa Wisteria waves hello" draggable={false} />
          <span className="banner__wand" aria-hidden="true">
            {[1, 2, 3, 4, 5].map((i) => (
              <span key={i} className={`banner__spark banner__spark--${i}`} />
            ))}
          </span>
        </div>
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
