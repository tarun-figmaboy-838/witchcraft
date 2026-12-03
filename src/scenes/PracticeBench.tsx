/**
 * Free practice inside the Help dialog (the guided tutorial uses the same logic in the café
 * scene — see TutorialScene). Local state only; never saved.
 */
import { useEffect, useState } from 'react';
import { CharacterSprite } from '../components/CharacterSprite';
import { RecipeStrip } from '../components/GameUi';
import { Icon } from '../components/Icon';
import { PotionJug } from '../components/PotionJug';
import { DialogueText } from '../components/StackedFraction';
import { PortionLineup } from '../components/PortionLineup';
import { cardColor } from '../game/mix';
import { BOTTLES_SHOW_MS } from '../content/timings';
import { Tray } from '../components/Tray';
import { usePractice } from '../game/usePractice';

export default function PracticeBench({ onDone }: { readonly onDone: () => void }) {
  const p = usePractice(false);
  // The bottles first for a few seconds, then the jug comes in by itself (sooner on Add / Remove).
  const [shown, setShown] = useState(false);
  useEffect(() => {
    const id = window.setTimeout(() => setShown(true), document.documentElement.classList.contains('reduced-motion') ? BOTTLES_SHOW_MS.reduced : BOTTLES_SHOW_MS.normal);
    return () => window.clearTimeout(id);
  }, []);
  const bottlesOn = (!shown && p.history.length === 0 && p.mode === null) || (p.served && Boolean(p.result?.correct));
  return (
    <div className="practice" data-testid="practice">
      <div className="practice__guide">
        <CharacterSprite id="willa" metre="110px" expression={p.result?.correct ? 'happy' : 'talk'} motion="idle" className="practice__guide-sprite" />
        <p key={p.line} className="practice__line" aria-live="polite" data-testid="practice-line">
          <strong>Willa:</strong> <DialogueText text={p.line} />
        </p>
      </div>
      <div className="practice__bench">
        {/* The portion bottles first; then the jug comes in (as in the café). */}
        <div className={`practice__jug${bottlesOn ? ' is-lineup' : ''}`}>
          <PortionLineup portions={p.order.cards.map((card) => ({ id: card.id, color: cardColor(p.order, card.id) }))} on={bottlesOn} jugColor={p.order.liquidColor} sparkle />
          <PotionJug denominator={p.order.denominator} units={p.units} previousUnits={p.previousUnits} liquidColor={p.order.liquidColor} potionName={p.order.potionName} tone={p.tone} layers={p.layers} />
        </div>
        <div className="practice__side">
          <p className="practice__target">
            Target <span className="fraction">1/4 cup</span>
          </p>
          <RecipeStrip equation={p.equation} tone={p.tone} emptyText="The jug is empty." />
          <ul className="practice__facts">
            <li>4 equal parts make 1 cup — the bottom number stays 4.</li>
            <li>Add or remove changes only the top number.</li>
            <li>Each card works once. Undo gives the last card back.</li>
            <li>Keys: A / R choose, 1–4 cards, U undo, S serve, H hint, Esc menu.</li>
          </ul>
        </div>
      </div>
      <Tray
        mode={p.mode}
        cards={p.cards}
        enabled={!p.served}
        canUndo={p.history.length > 0}
        canServe={p.history.length > 0}
        liquidColor={p.order.liquidColor}
        modeNudge={p.nudge}
        shakeCardId={p.shake?.id ?? null}
        shakeSeq={p.shake?.seq ?? 0}
        ghost={null}
        onMode={p.selectMode}
        onCard={p.tapCard}
        onUndo={p.undo}
        onServe={p.serve}
      />
      <div className="practice__actions">
        <button type="button" className="btn btn--quiet" onClick={p.reset} data-testid="practice-reset">
          <Icon name="undo" size={18} /> Reset
        </button>
        <button type="button" className="btn btn--primary" onClick={onDone} data-testid="practice-done">
          Back to the café
        </button>
      </div>
    </div>
  );
}
