/**
 * Ending: the shop is saved and Willa's magic works again. Shows the final tally.
 */
import { useEffect, useState } from 'react';
import { ENDING } from '../content/dialogue';
import { ORDER_COUNT } from '../content/orders';
import { CharacterSprite } from '../components/CharacterSprite';
import { useGame } from '../game/GameContext';
import { selectCoins, selectCompletedCount } from '../game/selectors';
import { CafeWorld } from './world/CafeWorld';
import { audio } from '../audio/AudioEngine';
import { sayLine } from '../audio/vo';

export default function ResultsScene() {
  const { state, dispatch } = useGame();
  const [line, setLine] = useState(0);
  const done = line >= ENDING.lines.length;

  useEffect(() => {
    audio.play(line === 1 ? 'sparkle' : 'success');
    if (done) return undefined;
    sayLine(`end-${line}`);
    // Long enough to hear each line.
    const id = window.setTimeout(() => setLine((l) => l + 1), state.settings.reducedMotion ? 2600 : 6800);
    return () => window.clearTimeout(id);
  }, [line, done, state.settings.reducedMotion]);

  const current = ENDING.lines[Math.min(line, ENDING.lines.length - 1)]!;
  return (
    <div className="results" data-testid="results">
      <div className="results__backdrop" aria-hidden="true">
        <CafeWorld
          customer={null}
          customerKey="none"
          customerExpression="idle"
          customerMotion="idle"
          customerLabel=""
          customerArriving={false}
          willaExpression="happy"
          queue={[]}
          doorOpen={false}
          doorSign="CLOSED"
        />
      </div>
      <div className="results__willa">
        <CharacterSprite id="willa" metre="34vh" expression={line === 1 ? 'happy' : done ? 'happy' : 'talk'} motion="bounce" label="Willa celebrates; her wand sparkles properly again" />
      </div>
      <div className="results__card">
        <p className="results__line" aria-live="polite">
          <strong>Willa:</strong> {current.text}
        </p>
        {done && (
          <div className="results__summary">
            <h1>{ENDING.title}</h1>
            <p className="results__stats" data-testid="final-stats">
              {ENDING.summary(selectCompletedCount(state), selectCoins(state))}
            </p>
            <div className="results__actions">
              <button type="button" className="btn btn--primary btn--large" onClick={() => dispatch({ type: 'NEW_GAME' })} data-testid="play-again">
                Play again
              </button>
              <button type="button" className="btn btn--secondary" onClick={() => dispatch({ type: 'GO_TO_TITLE' })}>
                Title screen
              </button>
            </div>
          </div>
        )}
        {!done && (
          <button type="button" className="btn btn--quiet" onClick={() => setLine((l) => l + 1)} data-testid="ending-next">
            Next
          </button>
        )}
      </div>
      <span className="visually-hidden">{`${selectCompletedCount(state)} of ${ORDER_COUNT} orders served`}</span>
    </div>
  );
}
