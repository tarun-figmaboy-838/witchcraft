/**
 * Closing time (~47 s, skippable), after the last order: outside the café at night, Willa thanks
 * the player and the customers, says goodbye from the door (front view, then over her shoulder),
 * goes inside and turns the door sign to CLOSED; a big sneeze inside rattles the door and leaves the
 * sign crooked; an iris closes on the CLOSED sign — then the end card with the
 * final tally. Timeline and words: src/content/ending.ts; the 3D world: ending/EndingWorld.tsx.
 *
 * One clock drives everything; pause freezes it and the audio. Skip lands on the end card. If
 * WebGL or the art fails, the end card shows at once. Presentation only: the buttons dispatch
 * NEW_GAME / GO_TO_TITLE, nothing here changes progress or coins.
 */
import { Suspense, useCallback, useEffect, useRef, useState } from 'react';
import type { CSSProperties } from 'react';
import { Canvas } from '@react-three/fiber';
import * as THREE from 'three';
import { audio } from '../audio/AudioEngine';
import { markTalking } from '../audio/talking';
import { preloadLines, sayLine, wordTimes } from '../audio/vo';
import { CUSTOMERS, WILLA } from '../content/characters';
import { useArt } from '../content/art';
import { BEATS, ENDING_CARD, ENDING_CUES, ENDING_LINES } from '../content/ending';
import { ORDER_COUNT } from '../content/orders';
import { magicBurst } from '../components/MagicFx';
import { useRenderBudget } from '../components/renderBudget';
import { Icon } from '../components/Icon';
import { WordReveal } from '../components/WordReveal';
import { useGame } from '../game/GameContext';
import { selectCoins, selectCompletedCount } from '../game/selectors';
import { EndingWorld } from './ending/EndingWorld';
import { irisLayout } from './ending/irisLayout';
import type { SceneClock } from './world3d/paint';
import { SceneBoundary } from './world3d/SceneBoundary';

/** Sparkle bursts on the tag (DOM magic, at the tag's place on screen). */
const BURSTS: readonly { readonly t: number; readonly color: string }[] = [
  { t: BEATS.tagClosed, color: '#ffd66b' },
  { t: BEATS.sneeze, color: '#e2ccff' },
];

const speakerName = (id: (typeof ENDING_LINES)[number]['speaker']) => (id === 'willa' ? WILLA.name : CUSTOMERS[id].name);

export default function EndingScene() {
  const { state, dispatch } = useGame();
  const art = useArt();
  const clock = useRef<SceneClock>({ t: 0 });
  const tagScreen = useRef({ x: window.innerWidth / 2, y: window.innerHeight * 0.4 });
  const fired = useRef(new Set<string>());
  const playAgain = useRef<HTMLButtonElement>(null);
  const [ready, setReady] = useState(false);
  const [threeFailed, setThreeFailed] = useState(false);
  const [, setFrame] = useState(0); // DOM refresh ~10×/s (the 3D reads the clock every frame)
  const [screen, setScreen] = useState(() => ({ w: window.innerWidth, h: window.innerHeight }));
  useEffect(() => {
    const onResize = () => setScreen({ w: window.innerWidth, h: window.innerHeight });
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, []);
  const iris = irisLayout(screen.w, screen.h);
  const paused = state.overlay !== 'none';
  const { reducedMotion, captions } = state.settings;
  const budget = useRenderBudget();
  // No 3D (WebGL failed or the art manifest is missing): straight to the end card.
  const noScene = threeFailed || art === null;

  /** Jump to the end card; every cue before it counts as played (nothing fires late). */
  const skip = useCallback(() => {
    for (const l of ENDING_LINES) fired.current.add(l.id);
    ENDING_CUES.forEach((_, i) => fired.current.add(`cue-${i}`));
    BURSTS.forEach((_, i) => fired.current.add(`burst-${i}`));
    clock.current.t = Math.max(clock.current.t, BEATS.endCard);
    audio.stopVoice();
    setFrame((f) => f + 1);
  }, []);

  useEffect(() => {
    if (noScene) skip();
  }, [noScene, skip]);

  // Night music for the walk-out; the bright finale with the end card. All the voice clips load
  // now (the first line is 5 s in), so every line starts with its words — also when the ending
  // is reached directly (?dev=1) instead of after the last order.
  useEffect(() => {
    audio.setMusic('night');
    preloadLines(ENDING_LINES.map((l) => l.id));
  }, []);

  // The clock: runs once the world is ready (or without one), stops while paused.
  useEffect(() => {
    let raf = 0;
    let last = performance.now();
    let lastBucket = -1;
    const loop = (now: number) => {
      const dt = Math.min(0.25, (now - last) / 1000);
      last = now;
      if ((ready || noScene) && !paused) clock.current.t += dt;
      const t = clock.current.t;
      // A cue only plays near its time (after a Skip they are all marked as played).
      const fresh = (at: number) => t >= at && t < at + 0.6;
      for (const l of ENDING_LINES) {
        if (t >= l.at && !fired.current.has(l.id)) {
          fired.current.add(l.id);
          if (fresh(l.at)) {
            sayLine(l.id, l.inside);
            markTalking(l.speaker, l.for);
          }
        }
      }
      ENDING_CUES.forEach((c, i) => {
        if (t >= c.t && !fired.current.has(`cue-${i}`)) {
          fired.current.add(`cue-${i}`);
          if (fresh(c.t)) audio.play(c.sfx);
        }
      });
      BURSTS.forEach((b, i) => {
        if (t >= b.t && !fired.current.has(`burst-${i}`)) {
          fired.current.add(`burst-${i}`);
          if (fresh(b.t) && !reducedMotion) magicBurst(tagScreen.current.x, tagScreen.current.y, b.color);
        }
      });
      if (t >= BEATS.endCard && !fired.current.has('finale')) {
        fired.current.add('finale');
        audio.setMusic('finale');
        audio.play('success');
      }
      const bucket = Math.floor(t * 10);
      if (bucket !== lastBucket) {
        lastBucket = bucket;
        setFrame(bucket);
      }
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
  }, [ready, noScene, paused, reducedMotion]);

  // Pause freezes audio too; leaving the ending stops everything it started.
  useEffect(() => {
    if (paused) audio.pause();
    else audio.resume();
  }, [paused]);
  useEffect(() => () => audio.stopAll(), []);

  // Esc opens the pause menu (Skip stays one tap away).
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && state.overlay === 'none') dispatch({ type: 'OPEN_OVERLAY', overlay: 'pause' });
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [dispatch, state.overlay]);

  const t = clock.current.t;
  const irisOn = t >= BEATS.iris;
  const cardOn = t >= BEATS.endCard;
  // Keyboard and screen-reader users land on the end card's first button.
  useEffect(() => {
    if (cardOn) playAgain.current?.focus({ preventScroll: true });
  }, [cardOn]);

  const line = cardOn ? undefined : ENDING_LINES.find((l) => t >= l.at && t < l.at + l.for + 0.7);
  const cue = captions && !cardOn ? [...ENDING_CUES].reverse().find((c) => c.caption && t >= c.t && t < c.t + 2.2) : undefined;
  const effects = budget.effects3d && !reducedMotion;
  const orders = selectCompletedCount(state);

  return (
    <div
      className={`ending${irisOn ? ' is-iris' : ''}${cardOn ? ' is-card' : ''}${iris.side ? ' is-side' : ''}`}
      style={{ ['--iris-x' as string]: iris.x, ['--iris-y' as string]: iris.y, ['--iris-d' as string]: `${iris.d}px` } as CSSProperties}
      data-testid="results"
    >
      {art && !threeFailed && (
        <Suspense fallback={null}>
          <SceneBoundary onError={() => setThreeFailed(true)}>
            <Canvas
              className="ending__canvas"
              dpr={[1, budget.dpr3d]}
              camera={{ fov: 44, near: 0.05, far: 700, position: [2.6, 4, 12.5] }}
              gl={{ antialias: true, powerPreference: 'high-performance' }}
              onCreated={({ gl }) => {
                gl.toneMapping = THREE.ACESFilmicToneMapping;
                gl.toneMappingExposure = 1.15;
              }}
            >
              <Suspense fallback={null}>
                <EndingWorld clock={clock} art={art} effects={effects} reducedMotion={reducedMotion} crowdFps={budget.crowdFps} lightMode={budget.spriteDpr < 2} tagScreen={tagScreen} onReady={() => setReady(true)} />
              </Suspense>
            </Canvas>
          </SceneBoundary>
        </Suspense>
      )}
      {!ready && !noScene && !cardOn && (
        <div className="intro__loading" role="status">
          Closing up…
        </div>
      )}
      <div className={`letterbox${ready && !irisOn ? ' is-on' : ''}`} aria-hidden="true" />

      {line && (
        <p key={line.id} className={`ending__line${line.inside ? ' is-inside' : ''}`} aria-live="polite">
          <span className="ending__speaker">
            {speakerName(line.speaker)}
            {line.inside ? ' (inside)' : ''}
          </span>
          <WordReveal text={line.text} seconds={line.for} times={wordTimes(line.id, line.text, state.settings.voice && state.settings.sound)} />
        </p>
      )}
      {cue && (
        <p key={cue.t} className="ending__sfx">
          {cue.caption}
        </p>
      )}

      {irisOn && <div className="ending__iris" aria-hidden="true" />}

      {cardOn && (
        <section className="ending__card" aria-labelledby="ending-title">
          <h1 id="ending-title">{ENDING_CARD.title}</h1>
          <p className="ending__stats" data-testid="final-stats">
            {ENDING_CARD.summary(orders, selectCoins(state))}
          </p>
          <div className="ending__actions">
            <button ref={playAgain} type="button" className="btn btn--primary btn--large" onClick={() => dispatch({ type: 'NEW_GAME' })} data-testid="play-again">
              Play again
            </button>
            <button type="button" className="btn btn--secondary" onClick={() => dispatch({ type: 'GO_TO_TITLE' })}>
              Title screen
            </button>
          </div>
        </section>
      )}

      {!cardOn && (
        <button type="button" className="btn btn--quiet skip-btn" onClick={skip} data-testid="skip-ending">
          Skip <Icon name="skip" size={18} />
        </button>
      )}
      <span className="visually-hidden">{`${orders} of ${ORDER_COUNT} orders served`}</span>
    </div>
  );
}
