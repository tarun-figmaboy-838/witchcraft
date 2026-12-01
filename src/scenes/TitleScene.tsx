/**
 * Title screen: a living night scene built from separate painted layers — drifting clouds, a
 * glowing moon, swaying trees, rolling fog, fireflies, wisps, bats/crows/owls flying past, a cat
 * on the roof, glowing pumpkins and a stone path to the café. One big Play button
 * (continues if there is a save); the first press unlocks audio.
 */
import { useRef } from 'react';
import { layerUrl, useArt } from '../content/art';
import { CharacterSprite } from '../components/CharacterSprite';
import { NightLife } from '../components/NightLife';
import { useGame } from '../game/GameContext';
import { audio } from '../audio/AudioEngine';

const BAND = [6, 34] as const;
const EVERY = [5, 11] as const;

export function TitleScene() {
  const { state, dispatch } = useGame();
  const art = useArt();
  // Play always starts a fresh game from the intro (no continue / start-over choice).
  const play = useRef<HTMLButtonElement>(null);

  const start = () => {
    audio.unlock(state.settings);
    audio.play('sparkle');
    dispatch({ type: 'NEW_GAME' });
  };
  const sign = layerUrl(art, 'ui/title-sign');
  const img = (name: string, className: string) => {
    const src = layerUrl(art, name);
    return src ? <img className={className} src={src} alt="" draggable={false} /> : null;
  };

  return (
    <div className="title-screen" data-testid="title-screen">
      <div className="title-world" aria-hidden="true">
        <div className="sky" />
        <div className="stars" />
        <span className="shooting-star" />
        {img('sky/moon', 'title-moon')}
        {img('sky/cloud-a', 'title-cloud title-cloud--a')}
        {img('sky/cloud-b', 'title-cloud title-cloud--b')}
        <NightLife band={BAND} every={EVERY} paused={state.overlay !== 'none'} />
        {img('forest/far', 'title-far')}
        {img('forest/pine-a', 'title-tree title-tree--1')}
        {img('forest/dead-a', 'title-tree title-tree--2')}
        {img('forest/twisted-a', 'title-tree title-tree--3')}
        {img('forest/pine-b', 'title-tree title-tree--4')}
        <div className="title-cafe-wrap">
          <span className="title-door-light" />
          {img('forest/cafe-exterior', 'title-cafe')}
        </div>
        {img('forest/lantern-post', 'title-lantern')}
        {img('forest/ground-front', 'title-groundfront')}
        {img('fx/pumpkin', 'title-pumpkin title-pumpkin--1')}
        {img('fx/pumpkin', 'title-pumpkin title-pumpkin--2')}
        {img('fx/fog-a', 'title-fog title-fog--1 fx-light')}
        {img('fx/fog-d', 'title-fog title-fog--2 fx-light')}
        <div className="fireflies">
          {Array.from({ length: 9 }, (_, i) => (
            <span key={i} className={`firefly firefly--${i}`} />
          ))}
        </div>
        <span className="wisp" style={{ left: '22%', top: '58%' }} />
        <span className="wisp" style={{ left: '78%', top: '62%', animationDelay: '-4s' }} />
        <span className="wisp" style={{ left: '58%', top: '70%', animationDelay: '-7s' }} />
      </div>

      {/* The title hangs from a painted signpost beside the path; the name is real text (crisp). */}
      <div className="title-post">
        {img('ui/title-signpost', 'title-post__art')}
        {img('fx/owl-perch', 'title-post__owl')}
        {img('fx/cat', 'title-post__cat')}
        <div className="title-sign">
          {sign && <img className="title-sign__board" src={sign} alt="" draggable={false} />}
          <h1 className="title-sign__text">
            <span className="title-sign__line">Potions &amp;</span>
            <span className="title-sign__line">Portions</span>
          </h1>
        </div>
      </div>
      <div className="title-card">
        <div className="title-card__actions">
          <button ref={play} type="button" className="play-btn" onClick={start} aria-label="Play" data-testid="start" />
        </div>
      </div>
      <CharacterSprite id="willa" metre="21vh" expression="happy" motion="idle" className="title-willa" label="Willa Wisteria waves hello" />
    </div>
  );
}
