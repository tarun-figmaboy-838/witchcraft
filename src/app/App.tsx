/**
 * App shell: picks the screen for the current phase and hosts overlays (pause, help, settings).
 */
import { MagicFx } from '../components/MagicFx';
import { lazy, Suspense, useEffect } from 'react';
import { audio } from '../audio/AudioEngine';
import { preloadCafe, useArt } from '../content/art';
import { getOrder } from '../content/orders';
import { PRACTICE_STEPS } from '../content/tutorial';
import { preloadLines } from '../audio/vo';
import { GameProvider, useGame } from '../game/GameContext';
import { CafeScene } from '../scenes/CafeScene';
import { TitleScene } from '../scenes/TitleScene';
import { Overlays } from './Overlays';

// The 3D intro and tutorial are split out so the title screen appears quickly.
const loadIntro = () => import('../scenes/IntroScene');
const loadTutorial = () => import('../scenes/TutorialScene');
const IntroScene = lazy(loadIntro);
const TutorialScene = lazy(loadTutorial);
const ResultsScene = lazy(() => import('../scenes/ResultsScene'));

/** While the title shows, fetch the intro and tutorial code in the background: Play starts at once. */
function usePrefetchScenes() {
  const { state } = useGame();
  const art = useArt();
  useEffect(() => {
    if (state.phase !== 'title') return undefined;
    const id = window.setTimeout(() => {
      void loadIntro();
      void loadTutorial();
    }, 1500);
    // Then the café art (characters, scene, UI), so the café never pops in piece by piece.
    const cafe = window.setTimeout(() => {
      preloadCafe(art, [getOrder(0).customerId, getOrder(1).customerId]);
      // Voice clips for the tutorial and the first customer: they start the moment their bubble shows.
      const first = getOrder(0).customerId;
      preloadLines([...PRACTICE_STEPS.map((_, i) => `tut-${i}`), `${first}-request`, 'ins-firstOrder']);
    }, 3500);
    return () => {
      window.clearTimeout(id);
      window.clearTimeout(cafe);
    };
  }, [state.phase, art]);
}

/** Background music follows the screen; settings apply everywhere. */
function useMusicAndSettings() {
  const { state } = useGame();
  const { phase, settings } = state;
  useEffect(() => {
    audio.setMusic(phase === 'complete' ? 'finale' : phase === 'title' || phase === 'intro' ? 'night' : 'cafe');
  }, [phase]);
  useEffect(() => {
    audio.applySettings(settings);
  }, [settings]);
  // Browsers only allow sound after a user gesture: the first click/tap/key anywhere unlocks it.
  useEffect(() => {
    const unlock = () => audio.unlock(settings);
    window.addEventListener('pointerdown', unlock, { once: true });
    window.addEventListener('keydown', unlock, { once: true });
    return () => {
      window.removeEventListener('pointerdown', unlock);
      window.removeEventListener('keydown', unlock);
    };
  }, [settings]);
}

function Screen() {
  const { state } = useGame();
  useMusicAndSettings();
  usePrefetchScenes();
  switch (state.phase) {
    case 'title':
      return <TitleScene />;
    case 'intro':
      return <IntroScene />;
    case 'tutorial':
      return <TutorialScene />;
    case 'complete':
      return <ResultsScene />;
    default:
      return <CafeScene />;
  }
}

export function App() {
  return (
    <GameProvider>
      <div className="app">
        <Suspense fallback={<div className="loading" role="status">Brewing…</div>}>
          <Screen />
        </Suspense>
        <Overlays />
        <MagicFx />
      </div>
    </GameProvider>
  );
}
