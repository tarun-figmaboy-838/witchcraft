/**
 * App shell: picks the screen for the current phase and hosts overlays (pause, help, settings).
 */
import { MagicFx } from '../components/MagicFx';
import { lazy, Suspense, useEffect } from 'react';
import { audio } from '../audio/AudioEngine';
import { preloadCafe, preloadCharacter, useArt } from '../content/art';
import { ENDING_LINES } from '../content/ending';
import { ORDER_COUNT, getOrder } from '../content/orders';
import { PRACTICE_STEPS } from '../content/tutorial';
import { preloadLines } from '../audio/vo';
import { GameProvider, useGame } from '../game/GameContext';
import { CafeScene } from '../scenes/CafeScene';
import { TitleScene } from '../scenes/TitleScene';
// The tutorial is part of the main bundle: the intro hands over to it with no loading frame
// (a lazy screen shows the full-screen fallback for a moment, which flashed).
import TutorialScene from '../scenes/TutorialScene';
import { DEV_MODE, DevJump } from './DevJump';
import { Overlays } from './Overlays';

// The 3D intro is split out so the title screen appears quickly.
const loadIntro = () => import('../scenes/IntroScene');
const IntroScene = lazy(loadIntro);
// The closing cutscene is fetched during the last order (see usePrefetchScenes).
const loadEnding = () => import('../scenes/EndingScene');
const EndingScene = lazy(loadEnding);

/** While the title shows, fetch the intro and tutorial code in the background: Play starts at once. */
function usePrefetchScenes() {
  const { state } = useGame();
  const art = useArt();
  useEffect(() => {
    if (state.phase !== 'title') return undefined;
    const id = window.setTimeout(() => {
      void loadIntro();
    }, 1500);
    return () => window.clearTimeout(id);
  }, [state.phase]);
  // During the last order: the ending's code, Willa's door poses, the tag and its voice lines.
  const lastOrder = state.orderIndex >= ORDER_COUNT - 1 && state.phase !== 'title' && state.phase !== 'complete';
  useEffect(() => {
    if (!lastOrder || !art) return;
    void loadEnding();
    preloadCharacter(art, 'willa-door');
    preloadLines(ENDING_LINES.map((l) => l.id));
  }, [lastOrder, art]);
  // Once, as soon as the art manifest is known (even if Play is pressed right away): the café art
  // (characters, scene, UI) and the first voice clips, gently in the background.
  useEffect(() => {
    if (!art) return undefined;
    const cafe = window.setTimeout(() => {
      preloadCafe(art, [getOrder(0).customerId, getOrder(1).customerId]);
      const first = getOrder(0).customerId;
      preloadLines([...PRACTICE_STEPS.map((_, i) => `tut-${i}`), `${first}-request`, 'ins-firstOrder']);
    }, 1500);
    // Voice clips can only be decoded once sound is unlocked (the Play tap): warm them then too.
    const warmVoice = () => {
      const first = getOrder(0).customerId;
      preloadLines([...PRACTICE_STEPS.map((_, i) => `tut-${i}`), `${first}-request`, 'ins-firstOrder']);
    };
    window.addEventListener('audio-unlocked', warmVoice, { once: true });
    return () => {
      window.clearTimeout(cafe);
      window.removeEventListener('audio-unlocked', warmVoice);
    };
  }, [art]);
}

/** Background music follows the screen; settings apply everywhere. */
function useMusicAndSettings() {
  const { state } = useGame();
  const { phase, settings } = state;
  useEffect(() => {
    // The ending picks its own music (night for the walk-out, the finale with the end card).
    if (phase === 'complete') return;
    audio.setMusic(phase === 'title' || phase === 'intro' ? 'night' : 'cafe');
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
  // While a menu is open the voice is paused, so the words revealing in time with it pause too
  // (see .word in ui.css and SpeechBubble).
  const paused = state.overlay !== 'none';
  useEffect(() => {
    document.documentElement.classList.toggle('game-paused', paused);
  }, [paused]);
  switch (state.phase) {
    case 'title':
      return <TitleScene />;
    case 'intro':
      return <IntroScene />;
    case 'tutorial':
      return <TutorialScene />;
    case 'complete':
      return <EndingScene />;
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
        {DEV_MODE && <DevJump />}
      </div>
    </GameProvider>
  );
}
