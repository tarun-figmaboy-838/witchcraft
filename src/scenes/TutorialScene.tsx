/**
 * Tutorial: Willa's guided practice, inside the café itself — the practice jug stands on the
 * counter, Willa talks in a speech bubble and the normal tray is used, so nothing covers the
 * scene. Skippable at any time; finishing or skipping only sets tutorialDone.
 */
import { useEffect, useRef, useState } from 'react';
import { POUR_MS, PourFx } from '../components/PourFx';
import type { PourTrigger } from '../components/PourFx';
import { lineSeconds, sayLine } from '../audio/vo';
import { INSTRUCTIONS } from '../content/dialogue';
import { PRACTICE_STEPS } from '../content/tutorial';
import { CafeWorld } from './world/CafeWorld';
import { RecipeStrip, SpeechBubble, TopBar } from '../components/GameUi';
import { GhostHand } from '../components/GhostHand';
import { Icon } from '../components/Icon';
import { PortionLineup } from '../components/PortionLineup';
import { PotionJug } from '../components/PotionJug';
import { Tray } from '../components/Tray';
import { useGame } from '../game/GameContext';
import { selectCoins, selectCompletedCount } from '../game/selectors';
import { cardColor, liquidLayers } from '../game/mix';
import { usePractice } from '../game/usePractice';
import { ORDER_COUNT } from '../content/orders';

export default function TutorialScene() {
  const { state, dispatch } = useGame();
  const p = usePractice(true);
  const finish = () => dispatch({ type: 'TUTORIAL_FINISHED' });

  // Willa's voice-over for each practice step.
  const stepIndex = p.step ? PRACTICE_STEPS.indexOf(p.step) : -1;
  useEffect(() => {
    if (stepIndex >= 0) sayLine(`tut-${stepIndex}`);
  }, [stepIndex]);

  // How long the current line takes to say (its clip, or reading time with voice off); the words
  // reveal over this time and talk-only steps move on by themselves after it (+ a breath).
  const lineId = p.line === p.step?.text && stepIndex >= 0 ? `tut-${stepIndex}` : '';
  const lineSeconds_ = lineSeconds(lineId, p.line, state.settings.voice);
  const paused = state.overlay !== 'none';
  useEffect(() => {
    if ((!p.waitingForNext && !p.finished) || paused) return undefined;
    const id = window.setTimeout(() => (p.finished ? finish() : p.next()), (lineSeconds_ + (p.finished ? 1.6 : 1.0)) * 1000);
    return () => window.clearTimeout(id);
    // finish / next are stable enough for this timer; re-run only when the line or pause changes.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [p.waitingForNext, p.finished, p.line, lineSeconds_, paused]);
  // Pour effect for each committed practice portion (not for Undo).
  const [pour, setPour] = useState<PourTrigger | null>(null);
  const [pouring, setPouring] = useState(false);
  // Known history length: a portion just committed shows as "pouring" in the SAME render, so the
  // jug waits for the stream instead of starting to fill before the bottle arrives.
  const [seenLen, setSeenLen] = useState(p.history.length);
  const justPoured = p.history.length > seenLen;
  const seen = useRef(p.history.length);
  useEffect(() => {
    const grew = p.history.length > seen.current;
    seen.current = p.history.length;
    setSeenLen(p.history.length);
    const last = p.history[p.history.length - 1];
    const card = last ? p.cards.find((c) => c.id === last.cardId) : undefined;
    // Undo (the history shrank): no bottle pours, so the jug changes right away.
    if (!grew) setPouring(false);
    if (grew && last && card) {
      // Pouring in: the card's ingredient colour. Scooping out: the potion being taken (the top).
      const scooped = liquidLayers(p.order, p.history.slice(0, -1));
      const color = last.op === 'add' ? card.color : (scooped[scooped.length - 1]?.color ?? p.order.liquidColor);
      setPour({ seq: Date.now(), op: last.op, cardTestId: `card-${card.label}`, fromUnits: p.previousUnits ?? 0, toUnits: p.units, denominator: p.order.denominator, color });
      setPouring(true);
      const id = window.setTimeout(() => setPouring(false), POUR_MS);
      return () => window.clearTimeout(id);
    }
    return undefined;
  }, [p.history, p.cards, p.previousUnits, p.units, p.order]);
  const warning = p.line !== p.step?.text ? p.line : null;
  // Bottles first, during Willa's first line; the jug comes in by itself as she starts explaining
  // it (sooner on Add / Remove). Again after a right serve, as in the café.
  const servedRight = p.served && Boolean(p.result?.correct);
  const bottlesOn = (stepIndex <= 0 && p.history.length === 0 && p.mode === null) || servedRight;
  useEffect(() => {
    if (warning === INSTRUCTIONS.chooseMode) sayLine('ins-chooseMode');
    else if (warning === INSTRUCTIONS.notEnough) sayLine('ins-notEnough');
  }, [warning]);

  // The ghost hand demonstrates each practice step on the real controls.
  const spot = p.step?.spotlight ?? null;
  const spotCard = p.cards.find((c) => c.id === spot);
  const ghostTargets = p.finished || p.waitingForNext
    ? []
    : spot === 'add' || spot === 'remove'
        ? [`mode-${spot}`]
        : spotCard
          ? [`card-${spotCard.label}`]
          : spot
            ? [spot]
            : [];

  return (
    <div className="cafe cafe--tutorial" data-testid="tutorial">
      <TopBar
        instruction="Practice: make 1/4 cup"
        tone="info"
        coins={selectCoins(state)}
        completed={selectCompletedCount(state)}
        total={ORDER_COUNT}
        hintEnabled={false}
        onHint={() => undefined}
        onMenu={() => dispatch({ type: 'OPEN_OVERLAY', overlay: 'pause' })}
        extra={
          <button type="button" className="chip-btn chip-btn--skip" onClick={finish} data-testid="skip-tutorial">
            <span>Skip practice</span> <Icon name="skip" size={16} />
          </button>
        }
      />
      <main className="stage" aria-label="Practice at the counter">
        <CafeWorld
          customer="nibbles"
          customerKey="order-1-nibbles"
          customerExpression="idle"
          customerMotion="idle"
          customerLabel="Count Nibbles waits at the counter while you practise"
          customerArriving={false}
          willaExpression={p.result?.correct ? 'happy' : 'idle'}
          queue={['bolt', 'tutu']}
          doorOpen={false}
          doorSign="OPEN"
        >
          {/* No Next button: the words appear in time with Willa's voice and the step moves on by itself. */}
          <SpeechBubble key={p.line} speaker="Willa" speakerId="willa" revealSeconds={lineSeconds_} voiceId={lineId} anchor=".willa" tone={p.result?.correct ? 'happy' : 'normal'} className="bubble--willa">
            {p.line}
          </SpeechBubble>
          {/* Same work area as the game: the portion bottles stand on the counter until the player taps
              a button (then the jug comes in) and again after a right serve; equation above the jug. */}
          <div className={`work${bottlesOn ? ' is-lineup' : ''}${servedRight ? ' is-serving' : ''}`}>
            <PortionLineup portions={p.order.cards.map((card) => ({ id: card.id, color: cardColor(p.order, card.id) }))} on={bottlesOn} jugColor={p.order.liquidColor} sparkle />
            <div className="work__recipe">
              <RecipeStrip equation={p.equation} tone={p.tone} emptyText="The practice jug is empty." />
            </div>
            <PotionJug
              pouring={pouring || justPoured}
              denominator={p.order.denominator}
              units={p.units}
              previousUnits={p.previousUnits}
              liquidColor={p.order.liquidColor}
              potionName={p.order.potionName}
              tone={p.tone}
              layers={p.layers}
            />
          </div>
        </CafeWorld>
        <Tray
          mode={p.mode}
          cards={p.cards}
          // Like the café: no taps while a bottle is pouring (no Undo mid-pour).
          enabled={!p.served && !pouring && !justPoured}
          canUndo={p.history.length > 0}
          canServe={p.history.length > 0}
          liquidColor={p.order.liquidColor}
          modeNudge={p.nudge}
          shakeCardId={p.shake?.id ?? null}
          shakeSeq={p.shake?.seq ?? 0}
          ghost={null}
          spotlight={p.step?.spotlight ?? null}
          onMode={p.selectMode}
          onCard={p.tapCard}
          onUndo={p.undo}
          onServe={p.serve}
        />
      </main>
      <PourFx trigger={pour} color={p.order.liquidColor} />
      <GhostHand targets={ghostTargets} active={state.overlay === 'none' && ghostTargets.length > 0} />
    </div>
  );
}
