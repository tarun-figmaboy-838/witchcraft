/**
 * The cinematic intro (~43 s), driven by data in src/content/intro.ts.
 *
 * One clock (seconds) drives everything:
 *  - Part A: the real-time 3D forest and café exterior (IntroWorld) — top-view zoom through the
 *    clouds, drone dive, tracking shot, crane up, bell gag (zoom in / out), door, push inside.
 *  - Part B: inside the painted café — Willa's welcome and hiccup curse, then she steps aside,
 *    Gloop walks in and the game UI slides into place.
 * Skip is always available and lands in a valid state; pause freezes the clock and audio; if
 * WebGL or a model fails, the intro continues with Part B instead of breaking.
 */
import { Suspense, useCallback, useEffect, useRef, useState } from 'react';
import type { CSSProperties } from 'react';
import { Canvas } from '@react-three/fiber';
import * as THREE from 'three';
import { audio } from '../audio/AudioEngine';
import { lineSeconds, sayLine } from '../audio/vo';
import { CUSTOMERS, WILLA } from '../content/characters';
import { useArt, layerUrl } from '../content/art';
import { cssAssetUrl } from '../content/assets';
import { magicBurst } from '../components/MagicFx';
import { useRenderBudget } from '../components/renderBudget';
import { HOUSE_TOUR, INTRO_END, TOUR_TURN, WALKERS, PART_A_EVENTS, PART_B_BEATS, PART_B_LINES, PART_B_START, TOUR_STEPS } from '../content/intro';
import { getOrder } from '../content/orders';
import { SpeechBubble } from '../components/GameUi';
import { Icon } from '../components/Icon';
import { PotionJug } from '../components/PotionJug';
import { useGame } from '../game/GameContext';
import { IntroWorld } from './intro/IntroWorld';
import type { IntroClock } from './intro/IntroWorld';
import { CafeWorld } from './world/CafeWorld';
import { TourView, preloadTour } from './intro/TourView';
import { SceneBoundary } from './world3d/SceneBoundary';

export default function IntroScene() {
  const { state, dispatch } = useGame();
  const art = useArt();
  const clock = useRef<IntroClock>({ t: 0 });
  const [ready, setReady] = useState(false);
  const [threeFailed, setThreeFailed] = useState(false);
  const [, setFrame] = useState(0); // DOM refresh ~10×/s (the 3D reads the clock every frame)
  const finished = useRef(false);
  const fired = useRef(new Set<number>());
  const spokenLine = useRef(-1);
  const firedBeats = useRef(new Set<string>());
  const paused = state.overlay !== 'none';
  const { reducedMotion, captions } = state.settings;
  const budget = useRenderBudget();

  const finish = useCallback(() => {
    if (finished.current) return;
    finished.current = true;
    audio.stopAll();
    dispatch({ type: 'INTRO_FINISHED' });
  }, [dispatch]);

  const onThreeError = useCallback(() => {
    setThreeFailed(true);
    clock.current.t = Math.max(clock.current.t, PART_B_START);
  }, []);

  // The clock: advances only when ready and not paused.
  useEffect(() => {
    let raf = 0;
    let last = performance.now();
    let lastBucket = -1;
    const loop = (now: number) => {
      // Real time down to ~4 fps, so the story stays in sync with the voice-over on slow devices.
      const dt = Math.min(0.25, (now - last) / 1000);
      last = now;
      const canRun = (ready || threeFailed || clock.current.t >= PART_B_START) && !paused;
      if (canRun) clock.current.t += dt;
      const t = clock.current.t;
      // One-shot sound cues and narration for Part A.
      let narration = 0;
      PART_A_EVENTS.forEach((e, i) => {
        const narrated = Boolean(e.caption && !e.caption.startsWith('['));
        const narrationId = narrated ? `nar-${narration++}` : null;
        if (t >= e.t && !fired.current.has(i) && t < PART_B_START + 1) {
          fired.current.add(i);
          if (e.sfx) audio.play(e.sfx);
          if (narrationId) sayLine(narrationId);
        }
      });
      // Part B beats.
      const b = t - PART_B_START;
      const beat = (name: string, at: number, sfx: Parameters<typeof audio.play>[0]) => {
        if (b >= at && !firedBeats.current.has(name)) {
          firedBeats.current.add(name);
          audio.play(sfx);
        }
      };
      // House tour: the walk-through camera and footsteps.
      TOUR_STEPS.forEach((at, i) => {
        if (at < HOUSE_TOUR - 1.6) beat(`step${i}`, at, 'footstep');
      });
      beat('rise', PART_B_BEATS.scoopRise, 'sparkle');
      beat('hiccup', PART_B_BEATS.hiccup, 'hiccup');
      beat('pop', PART_B_BEATS.scoopPop, 'pop');
      beat('settle', PART_B_BEATS.settle, 'doorCreak');
      if (t >= INTRO_END) finish();
      const bucket = Math.floor(t * 10);
      if (bucket !== lastBucket) {
        lastBucket = bucket;
        setFrame(bucket);
      }
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
  }, [ready, threeFailed, paused, finish]);

  // Pause freezes audio too; leaving the intro stops everything it started.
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
  const inPartB = t >= PART_B_START || threeFailed;
  const b = Math.max(0, t - PART_B_START);
  const lineIndex = PART_B_LINES.findIndex((l) => b >= l.at && b < l.at + l.for);
  const line = lineIndex >= 0 ? PART_B_LINES[lineIndex]! : null;
  const caption = PART_A_EVENTS.find((e) => e.caption && t >= e.t && t < e.t + (e.captionFor ?? 2));
  const settled = b >= PART_B_BEATS.settle;
  const hiccuping = b >= PART_B_BEATS.hiccup && b < PART_B_BEATS.hiccup + 1.4;
  const popped = b >= PART_B_BEATS.scoopPop;
  const scoopUp = b >= PART_B_BEATS.scoopRise;
  const willaPose = hiccuping ? 'oops' : settled ? 'idle' : line?.pose ?? 'idle';
  const touring = inPartB && b < HOUSE_TOUR && !threeFailed;
  // Willa materialises with magic as the house tour fades out (she is hidden behind the tour).
  const willaHidden = touring && b < HOUSE_TOUR - 0.15;
  const willaRevealing = inPartB && !threeFailed && b >= HOUSE_TOUR - 0.15 && b < HOUSE_TOUR + 3.4;
  // Willa's magic entrance (CSS, in three beats): glitter gathers at her spot → it forms her exact
  // shape (masked by her own painting) → the glitter bursts and she pops in. The chime starts it;
  // the sparkle burst (with its sound) comes as she pops in.
  useEffect(() => {
    if (!willaRevealing) return undefined;
    audio.play('sparkle');
    const id = window.setTimeout(() => {
      const w = document.querySelector('.intro__stage .willa')?.getBoundingClientRect();
      if (w && w.width > 0) magicBurst(w.left + w.width / 2, w.top + w.height * 0.45, '#e2ccff');
    }, 1380);
    return () => window.clearTimeout(id);
  }, [willaRevealing]);
  const willaIdle = art?.characters.willa?.frames.idle;
  const willaMask = willaIdle ? cssAssetUrl(willaIdle) : undefined;

  // Willa's voice-over for each line (the speech bubble always shows the words too).
  useEffect(() => {
    if (!line || lineIndex === spokenLine.current || paused) return;
    spokenLine.current = lineIndex;
    sayLine(`intro-${lineIndex}`);
  }, [line, lineIndex, paused]);

  // The forest gets the connection first. Once its 3D is ready (or it cannot run), the house-tour
  // panorama loads, and the app starts fetching the café ('intro-ready', see App).
  useEffect(() => {
    if (!art || !(ready || threeFailed)) return;
    preloadTour(art);
    window.dispatchEvent(new Event('intro-ready'));
  }, [art, ready, threeFailed]);

  // Download progress of the 3D world (textures), shown on the loading line; on a slow
  // connection a hint that Skip goes straight to the café.
  const [loadPct, setLoadPct] = useState(0);
  const [slowLoad, setSlowLoad] = useState(false);
  useEffect(() => {
    const manager = THREE.DefaultLoadingManager;
    const before = manager.onProgress;
    manager.onProgress = (_url, loaded, total) => setLoadPct(total ? Math.round((100 * loaded) / total) : 0);
    const id = window.setTimeout(() => setSlowLoad(true), 9000);
    return () => {
      manager.onProgress = before;
      window.clearTimeout(id);
    };
  }, []);

  const firstOrder = getOrder(0);
  const effects = budget.effects3d && !reducedMotion;

  return (
    <div className={`intro${inPartB ? ' intro--inside' : ''}${settled ? ' intro--settled' : ''}`} data-testid="intro">
      {/* Part A: 3D forest */}
      {/* Its own loading boundary: while the 3D world loads, the intro (Skip, loader) stays up. */}
      {!inPartB && art && !threeFailed && (
        <Suspense fallback={null}>
          <SceneBoundary onError={onThreeError}>
            <Canvas
              className="intro__canvas"
              dpr={[1, budget.dpr3d]}
              camera={{ fov: 50, near: 0.1, far: 700, position: [0, 78, 40] }}
              gl={{ antialias: true, powerPreference: 'high-performance' }}
              onCreated={({ gl }) => {
                gl.toneMapping = THREE.ACESFilmicToneMapping;
                gl.toneMappingExposure = 1.15;
              }}
            >
              <Suspense fallback={null}>
                <IntroWorld clock={clock} art={art} effects={effects} reducedMotion={reducedMotion} onReady={() => setReady(true)} />
              </Suspense>
            </Canvas>
          </SceneBoundary>
        </Suspense>
      )}
      {!inPartB && !ready && !threeFailed && (
        <div className="intro__loading" role="status">
          <span>Into the Mistwood…{loadPct > 0 && loadPct < 100 ? ` ${loadPct}%` : ''}</span>
          {slowLoad && <span className="intro__loading-hint">Slow connection? Skip goes straight to the café.</span>}
        </div>
      )}
      {!inPartB && <div className={`letterbox${ready ? ' is-on' : ''}`} aria-hidden="true" />}
      {!inPartB && captions && caption && (
        <p key={caption.t} className="intro__caption" aria-live="polite">
          {caption.caption}
        </p>
      )}

      {/* Part B: inside the café */}
      {inPartB && (
        <div className="intro__inside">
          <div className="intro__flash" aria-hidden="true" />
          {touring && art && (
            <Suspense fallback={null}>
              <TourView art={art} clock={clock} leaving={b > HOUSE_TOUR - TOUR_TURN} />
            </Suspense>
          )}
          <main
            className={`stage intro__stage${b < HOUSE_TOUR + 0.6 ? ' is-arriving' : ''}${willaHidden ? ' is-touring' : ''}${willaRevealing ? ' is-revealing' : ''}`}
            style={willaMask ? ({ ['--willa-mask' as string]: willaMask } as CSSProperties) : undefined}
          >
            <CafeWorld
              customer={settled ? firstOrder.customerId : null}
              customerKey="intro-first-customer"
              customerExpression="idle"
              customerMotion="walk"
              customerLabel={`${CUSTOMERS[firstOrder.customerId].name} walks in`}
              customerArriving={settled}
              willaExpression={willaPose === 'talk' ? 'idle' : willaPose}
              willaSpot={settled ? 'side' : 'center'}
              queue={WALKERS.map((w) => w.id).filter((id) => id !== firstOrder.customerId).slice(0, 2)}
              doorOpen={settled && b < PART_B_BEATS.settle + 2.2}
              doorSign="OPEN"
            >
              {scoopUp && !settled && (
                <img
                  className={`intro-scoop${popped ? ' is-popped' : ''}`}
                  src={layerUrl(art, popped ? 'props/scoop-popped' : 'props/scoop') ?? ''}
                  alt={popped ? 'The scoop pops into a useless pretzel shape' : 'A big brass measuring scoop floats up'}
                />
              )}
              {line && (
                <SpeechBubble
                  key={lineIndex}
                  speaker={WILLA.name}
                  speakerId="willa"
                  anchor=".willa"
                  tone={line.pose === 'oops' ? 'oops' : 'normal'}
                  className="bubble--willa-intro"
                  revealSeconds={lineSeconds(`intro-${lineIndex}`, line.text, state.settings.voice)}
                  voiceId={`intro-${lineIndex}`}
                >
                  {line.text}
                </SpeechBubble>
              )}
              {settled && (
                <div className="work intro-ui-jug">
                  <PotionJug denominator={firstOrder.denominator} units={0} previousUnits={null} liquidColor={firstOrder.liquidColor} potionName={firstOrder.potionName} />
                </div>
              )}
            </CafeWorld>
          </main>
          {settled && <div className="intro-ui-tray" aria-hidden="true" />}
          {settled && <div className="intro-ui-topbar" aria-hidden="true" />}
        </div>
      )}

      <button type="button" className="btn btn--quiet skip-btn" onClick={finish} data-testid="skip-intro">
        Skip <Icon name="skip" size={18} />
      </button>
    </div>
  );
}
