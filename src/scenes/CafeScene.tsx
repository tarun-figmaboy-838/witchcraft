/**
 * The gameplay screen: the layered café world, the jug on the counter, a slim top bar and the
 * control tray. Reads game state and dispatches commands; never decides answers itself.
 */
import { useEffect, useMemo, useRef, useState } from 'react';
import { audio } from '../audio/AudioEngine';
import { useGameAudio } from '../audio/useGameAudio';
import { lineSeconds, partTiming } from '../audio/vo';
import { CUSTOMERS } from '../content/characters';
import { FEEDBACK, INSTRUCTIONS, ORDER_REQUESTS, REWARD } from '../content/dialogue';
import { BOTTLES_SHOW_MS, CUSTOMER_SWAP_MS, arrivalDelayMs } from '../content/timings';
import type { CustomerId } from '../game/types';
import { whenSpriteReady } from '../game/spriteReady';
import { preloadCharacter, useArt } from '../content/art';
import { ORDER_COUNT, ORDERS } from '../content/orders';
import type { Expression, Motion } from '../components/CharacterSprite';
import { CoinGroup, RecipeStrip, SpeechBubble, TopBar } from '../components/GameUi';
import { GhostHand } from '../components/GhostHand';
import { magicBurst, smokePuff, sparkleBurst } from '../components/MagicFx';
import { PourFx } from '../components/PourFx';
import type { PourTrigger } from '../components/PourFx';
import { PortionLineup } from '../components/PortionLineup';
import { PotionJug } from '../components/PotionJug';
import { Tray } from '../components/Tray';
import { useGame } from '../game/GameContext';
import { currentUnits } from '../game/rules';
import { blendLayers, cardColor, liquidLayers } from '../game/mix';
import {
  selectCanServe,
  selectCanUndo,
  selectCardViews,
  selectCoins,
  selectCompletedCount,
  selectCustomerMood,
  selectEquation,
  selectGhostStep,
  selectInputEnabled,
  selectInstruction,
  selectOrder,
  selectQueue,
  selectServeSummary,
  selectUnits,
} from '../game/selectors';
import type { CustomerMood } from '../game/selectors';
import { CafeWorld } from './world/CafeWorld';

const EXPRESSION: Record<CustomerMood, Expression> = {
  arriving: 'idle', // walks up quietly; the mouth moves with the voice once they speak
  waiting: 'idle',
  drinking: 'idle',
  success: 'happy',
  mishap: 'oops',
  away: 'idle',
};
const MOTION: Record<CustomerMood, Motion> = {
  arriving: 'walk',
  waiting: 'idle',
  drinking: 'still',
  success: 'bounce',
  mishap: 'shake',
  away: 'idle',
};

export function CafeScene() {
  const { state, dispatch } = useGame();
  const art = useArt();
  const order = selectOrder(state);
  const customer = CUSTOMERS[order.customerId];
  const mood = selectCustomerMood(state);
  const units = selectUnits(state);
  const lastAction = state.history[state.history.length - 1] ?? null;
  const previousUnits = state.history.length > 0 ? currentUnits(order, state.history.slice(0, -1)) : null;
  const instruction = selectInstruction(state);
  const inputEnabled = selectInputEnabled(state);
  const misses = state.missCounts[state.orderIndex] ?? 0;
  const request = ORDER_REQUESTS[order.customerId];
  const summary = selectServeSummary(state);
  const tone = state.phase === 'feedback' ? 'wrong' : state.phase === 'success' || state.phase === 'reward' ? 'right' : 'normal';
  const paused = state.overlay !== 'none';

  useGameAudio(state);

  // Preload the next customer's frames while this one is served.
  useEffect(() => {
    const next = ORDERS[state.orderIndex + 1];
    if (next) preloadCharacter(art, next.customerId);
  }, [art, state.orderIndex]);

  // Keyboard shortcuts mirror the on-screen buttons (which stay fully keyboard accessible).
  const orderRef = useRef(order);
  orderRef.current = order;
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.metaKey || event.ctrlKey || event.altKey) return;
      if (event.key === 'Escape') {
        dispatch(paused ? { type: 'CLOSE_OVERLAY' } : { type: 'OPEN_OVERLAY', overlay: 'pause' });
        return;
      }
      if (paused || (event.target instanceof HTMLElement && event.target.closest('[role="dialog"]'))) return;
      const key = event.key.toLowerCase();
      if (key === 'a') dispatch({ type: 'SELECT_MODE', mode: 'add' });
      else if (key === 'r') dispatch({ type: 'SELECT_MODE', mode: 'remove' });
      else if (key === 'u' || key === 'backspace') dispatch({ type: 'UNDO' });
      else if (key === 's') dispatch({ type: 'SERVE' });
      else if (key === 'h') dispatch({ type: 'REQUEST_HINT' });
      else if (/^[1-9]$/.test(key)) {
        const card = orderRef.current.cards[Number(key) - 1];
        if (card) dispatch({ type: 'APPLY_PORTION', cardId: card.id });
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [dispatch, paused]);

  // A pour that spills into the second jug is narrated ("The first jug is full…", said 1.3 s in by
  // useGameAudio): its words stay in the instruction bar until the narration has finished.
  const [secondJugNote, setSecondJugNote] = useState(false);
  useEffect(() => {
    if (state.phase !== 'pouring' || previousUnits === null) return undefined;
    if (!(previousUnits <= order.denominator && units > order.denominator)) return undefined;
    setSecondJugNote(true);
    const id = window.setTimeout(() => setSecondJugNote(false), (1.3 + lineSeconds('ins-secondJug', INSTRUCTIONS.secondJug, state.settings.voice)) * 1000);
    return () => window.clearTimeout(id);
    // Once per committed pour.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [state.phaseToken]);

  // One instruction line: narrator feedback replaces it while a result is shown.
  let barText: string = instruction.text;
  let barTone: 'info' | 'warn' | 'hint' | 'good' | 'bad' = instruction.tone;
  if (secondJugNote && (state.phase === 'pouring' || state.phase === 'input') && !state.notice && !state.requestedHint) {
    barText = INSTRUCTIONS.secondJug;
    barTone = 'info';
  }
  if (state.phase === 'feedback' && summary) {
    barText = FEEDBACK.wrong(customer.name, summary.target, summary.result, summary.tooMuch);
    barTone = 'bad';
  } else if (state.phase === 'success') {
    barText = FEEDBACK.right;
    barTone = 'good';
  } else if (state.phase === 'reward') {
    barText = state.orderIndex === 0 ? REWARD.firstOrder(customer.name) : REWARD.later;
    barTone = 'good';
  }

  // The comic request is shown while the customer arrives and for a few seconds after; then the
  // bubble shrinks to just the amount so the jug and controls keep the player's focus.
  // Character first, then words: a new customer walks up and only then does their bubble appear.
  // The previous customer walks back out through the door before the next one comes in.
  const prevOrder = useRef<{ id: string; customerId: CustomerId } | null>(null);
  const [leaver, setLeaver] = useState<{ key: string; id: CustomerId } | null>(null);
  useEffect(() => {
    const prev = prevOrder.current;
    prevOrder.current = { id: order.id, customerId: order.customerId };
    if (!prev || prev.id === order.id || state.settings.reducedMotion) return undefined;
    setLeaver({ key: `${prev.id}-leaving`, id: prev.customerId });
    const id = window.setTimeout(() => setLeaver(null), CUSTOMER_SWAP_MS);
    return () => window.clearTimeout(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [order.id]);
  const [arrivedOrder, setArrivedOrder] = useState<string | null>(null);
  useEffect(() => {
    // The walk-up starts once the customer is actually drawn (their art may still be loading).
    let id = 0;
    const cancel = whenSpriteReady(order.id, () => {
      id = window.setTimeout(() => setArrivedOrder(order.id), arrivalDelayMs(state.orderIndex, state.settings.reducedMotion));
    });
    return () => {
      cancel();
      window.clearTimeout(id);
    };
    // Only a new order restarts the arrival (retries keep the customer at the counter).
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [order.id]);
  const arrived = arrivedOrder === order.id;
  // The customer stops walking the moment their walk-in to the counter ends (the CSS animation on
  // .customer.is-arriving) — not when the order's arrival timer fires, which can be a second or
  // more later (it also waits for their art), so they stood at the counter still stepping.
  const [walkedIn, setWalkedIn] = useState<string | null>(null);
  useEffect(() => {
    const onEnd = (event: AnimationEvent) => {
      const el = event.target as Element | null;
      if (el?.classList?.contains('customer') && !el.classList.contains('is-leaving')) setWalkedIn(order.id);
    };
    document.addEventListener('animationend', onEnd);
    return () => document.removeEventListener('animationend', onEnd);
  }, [order.id]);
  const atCounter = arrived || walkedIn === order.id;
  const [requestShown, setRequestShown] = useState(true);
  const requestKey = `${order.id}-${misses}-${arrived}`;
  // The full request stays up for 6 s of play; a pause (menu open) stops the clock, so the words
  // are never shrunk away while the player is in the menu.
  const requestLeft = useRef(6000);
  useEffect(() => {
    requestLeft.current = 6000;
    setRequestShown(true);
  }, [requestKey]);
  useEffect(() => {
    if (paused || !requestShown) return undefined;
    const started = performance.now();
    const id = window.setTimeout(() => setRequestShown(false), Math.max(0, requestLeft.current));
    return () => {
      window.clearTimeout(id);
      requestLeft.current -= performance.now() - started;
    };
  }, [requestKey, paused, requestShown]);
  const compact = mood === 'waiting' && (!requestShown || state.history.length > 0);
  const bubbleText =
    mood === 'success'
      ? customer.successLine
      : mood === 'mishap'
        ? customer.mishapLine
        : mood === 'drinking'
          ? 'Glug… glug…'
          : compact
            ? null
            : misses > 0
              ? request.retryText
              : request.text;
  const showAmount = mood === 'arriving' || mood === 'waiting';
  // When a customer has come in (first try), the counter shows the portions this order can use
  // instead of the jug for a few seconds; then the jug comes in by itself (sooner if the player
  // chooses Add or Remove). The wait stops while a menu is open.
  const [bottlesSeen, setBottlesSeen] = useState<string | null>(null);
  const bottlesLeft = useRef(0);
  useEffect(() => {
    bottlesLeft.current = state.settings.reducedMotion ? BOTTLES_SHOW_MS.reduced : BOTTLES_SHOW_MS.normal;
  }, [order.id, state.settings.reducedMotion]);
  useEffect(() => {
    if (!arrived || paused || bottlesSeen === order.id) return undefined;
    const started = performance.now();
    const id = window.setTimeout(() => setBottlesSeen(order.id), Math.max(0, bottlesLeft.current));
    return () => {
      window.clearTimeout(id);
      bottlesLeft.current -= performance.now() - started;
    };
  }, [arrived, paused, bottlesSeen, order.id]);
  const lineup = arrived && bottlesSeen !== order.id && (mood === 'arriving' || mood === 'waiting') && misses === 0 && state.history.length === 0 && state.mode === null;
  // Serving: the jug goes and all the bottles stand on the counter again while the customer drinks,
  // through a right answer's celebration and coins. A wrong answer brings the jug back: its target
  // line and gap show what went wrong.
  const servingDisplay = state.phase === 'serving' || state.phase === 'success' || state.phase === 'reward';
  const bottlesOn = lineup || servingDisplay;
  // While serving, the bottles that were poured into the jug stand there empty.
  const pouredIn = new Set(state.history.filter((a) => a.op === 'add').map((a) => a.cardId));
  // Try again on a customer's own jug: they drank it, so Willa magics it back to how they brought
  // it — sparkles in the potion's colour as the level returns (a fresh order just starts empty).
  const phaseWas = useRef(state.phase);
  useEffect(() => {
    const was = phaseWas.current;
    phaseWas.current = state.phase;
    if (was !== 'feedback' || state.phase !== 'input' || order.startUnits === 0) return undefined;
    const id = window.setTimeout(() => {
      const jug = document.querySelector('[data-testid="jugs"]')?.getBoundingClientRect();
      if (!jug || jug.width === 0) return;
      audio.play('sparkle');
      sparkleBurst(jug.left + jug.width / 2, jug.top + jug.height * 0.6, order.liquidColor, 18);
    }, 120);
    return () => window.clearTimeout(id);
  }, [state.phase, order.startUnits, order.liquidColor]);
  // Big magic moments: a correct potion bursts with stars from the jug; a mishap puffs smoke.
  useEffect(() => {
    if (state.phase !== 'success' && state.phase !== 'feedback') return;
    const jug = document.querySelector('[data-testid="jugs"]')?.getBoundingClientRect();
    const who = document.querySelector('.customer')?.getBoundingClientRect();
    if (state.phase === 'success' && jug) magicBurst(jug.left + jug.width / 2, jug.top + jug.height * 0.45, blend);
    if (state.phase === 'feedback' && who) smokePuff(who.left + who.width / 2, who.top + who.height * 0.35);
    // The potion works its magic on the monster who drank it: a sparkle shower in the potion's
    // colour bursts from them, then a second one higher up (with the aura + glow-up in CSS).
    if (state.phase === 'success' && who) {
      magicBurst(who.left + who.width / 2, who.top + who.height * 0.45, blend);
      const id = window.setTimeout(() => magicBurst(who.left + who.width / 2, who.top + who.height * 0.18, blend), 650);
      return () => window.clearTimeout(id);
    }
    return undefined;
    // Fire once per phase entry.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [state.phase, state.phaseToken]);

  // Paying: when the reward starts the customer leans in and tosses the coins onto the counter.
  const [paying, setPaying] = useState(false);
  useEffect(() => {
    if (state.phase !== 'reward') return undefined;
    setPaying(true);
    const id = window.setTimeout(() => setPaying(false), 1700);
    const clink = window.setTimeout(() => audio.play('coin'), 1050);
    return () => {
      window.clearTimeout(id);
      window.clearTimeout(clink);
    };
  }, [state.phase, state.phaseToken]);
  // Many-coloured magic potion: one layer per pour, swirled into one colour on a correct serve.
  const layers = liquidLayers(order, state.history);
  const blend = blendLayers(layers, order.liquidColor);
  // The clip that says this bubble's words (the reveal runs in time with it).
  const bubbleVoiceId =
    mood === 'success' ? `${order.customerId}-success` : mood === 'mishap' ? `${order.customerId}-mishap` : misses > 0 ? `${order.customerId}-retry` : `${order.customerId}-request`;
  // The bubble's words in time with their clip (a request's clip also says the amount, first or last).
  const bubbleTiming = bubbleText ? partTiming(bubbleVoiceId, bubbleText, state.settings.voice) : null;
  // Orders past one cup show both one-cup vessels from the start (the layout makes room).
  const twoVessels = order.targetUnits > order.denominator || order.startUnits > order.denominator || units > order.denominator;
  const ghost = selectGhostStep(state);

  // Pour effect: fires once per committed portion (not on Undo, which only animates the level).
  const historyLength = useRef(state.history.length);
  const pourTrigger = useMemo<PourTrigger | null>(() => {
    const grew = state.history.length > historyLength.current;
    historyLength.current = state.history.length;
    if (state.phase !== 'pouring' || !grew || !lastAction) return null;
    const card = order.cards.find((c) => c.id === lastAction.cardId);
    return card
      ? { seq: state.phaseToken, op: lastAction.op, cardTestId: `card-${card.units}/${order.denominator}`, fromUnits: previousUnits ?? order.startUnits, toUnits: units, denominator: order.denominator, color: lastAction.op === 'add' ? cardColor(order, card.id) : (liquidLayers(order, state.history.slice(0, -1)).at(-1)?.color ?? order.liquidColor) }
      : null;
    // phaseToken identifies the pour; the rest is read at that moment.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [state.phaseToken]);

  // Ghost-hand hint targets: a requested hint, or the third-miss guide.
  const hintStep = state.requestedHint?.kind === 'step' ? state.requestedHint.step : ghost;
  const cardLabel = (cardId: string) => {
    const card = order.cards.find((c) => c.id === cardId);
    return card ? `card-${card.units}/${order.denominator}` : '';
  };
  const ghostTargets: string[] =
    state.phase === 'reward' && state.orderIndex === 0
      ? ['collect-stack']
      : state.requestedHint?.kind === 'undo'
      ? ['undo']
      : state.requestedHint?.kind === 'serve'
        ? ['serve']
        : hintStep
          ? [...(state.mode !== hintStep.op ? [`mode-${hintStep.op}`] : []), cardLabel(hintStep.cardId)]
          : [];

  return (
    <div className={`cafe${paused ? ' is-paused' : ''}`} data-phase={state.phase} data-testid="cafe">
      <TopBar
        instruction={barText}
        tone={barTone}
        coins={selectCoins(state)}
        completed={selectCompletedCount(state)}
        total={ORDER_COUNT}
        hintEnabled={inputEnabled}
        onHint={() => dispatch({ type: 'REQUEST_HINT' })}
        onMenu={() => dispatch({ type: 'OPEN_OVERLAY', overlay: 'pause' })}
      />

      <main className="stage" aria-label="Café counter">
        <CafeWorld
          customer={order.customerId}
          customerKey={order.id}
          customerExpression={EXPRESSION[mood]}
          // The first customer is already at the counter (from the intro/tutorial): no second walk-in.
          customerMotion={paying && state.phase === 'reward' ? 'pay' : mood === 'arriving' && (state.orderIndex === 0 || atCounter) ? 'idle' : MOTION[mood]}
          customerArriving={mood === 'arriving' && state.orderIndex > 0}
          leavingCustomer={leaver}
          customerEnchanted={mood === 'success'}
          customerLabel={`${customer.description}${mood === 'mishap' ? `. ${customer.mishapCaption}` : mood === 'success' ? `. ${customer.successCaption}` : ''}`}
          willaExpression={mood === 'mishap' ? 'oops' : mood === 'success' ? 'happy' : 'idle'}
          // She turns to the customer while they order, drink and react; to the player while the
          // player works and collects the coins.
          willaFacing={mood === 'arriving' || mood === 'drinking' || mood === 'success' || mood === 'mishap' || (mood === 'waiting' && !compact) ? 'customer' : 'viewer'}
          queue={selectQueue(state)}
          doorOpen={mood === 'arriving' && state.orderIndex > 0}
          doorSign="OPEN"
          potionColor={blend}
        >
          {arrived && (
            <SpeechBubble
              key={`${order.id}-${mood === 'waiting' ? 'arriving' : mood}-${misses}`}
              speaker={customer.name}
              speakerId={order.customerId}
              revealSeconds={bubbleTiming?.seconds}
              revealLead={bubbleTiming?.lead}
              voiceId={bubbleVoiceId}
              amount={showAmount ? request.amount : null}
              tone={mood === 'success' ? 'happy' : mood === 'mishap' ? 'oops' : 'normal'}
              anchor=".customer"
              className={`bubble--${order.customerId}${compact ? ' bubble--compact' : ''}`}
            >
              {bubbleText}
            </SpeechBubble>
          )}

          {/* The work area: equation above the jug(s), coins on the counter in front of them. */}
          {/* A new customer's jug (and any potion already in it) appears only once they have walked
              in with it — never before (it used to show the next order's potion during the swap). */}
          <div className={`work${twoVessels ? ' work--two' : ''}${!arrived ? ' is-awaiting' : ''}${bottlesOn ? ' is-lineup' : ''}${servingDisplay ? ' is-serving' : ''}`}>
            <PortionLineup portions={order.cards.map((card) => ({ id: card.id, color: cardColor(order, card.id), empty: servingDisplay && pouredIn.has(card.id) }))} on={bottlesOn} jugColor={order.liquidColor} sparkle={arrived} />
            <div className="work__recipe">
              <RecipeStrip equation={selectEquation(state)} tone={tone} emptyText="The jug is empty." />
            </div>
            <PotionJug
              denominator={order.denominator}
              units={units}
              previousUnits={previousUnits}
              liquidColor={order.liquidColor}
              potionName={order.potionName}
              tone={tone}
              showSecondVessel={twoVessels}
              targetUnits={state.phase === 'feedback' ? order.targetUnits : null}
              // Only a real pour (a portion added or removed) makes the jug wait for the stream;
              // Undo also passes through the pouring phase but changes the level right away.
              pouring={pourTrigger !== null}
              layers={layers}
              blend={blend}
            />
            {state.phase === 'reward' && (
              <div className="work__coins">
                <CoinGroup
                  teaching={state.orderIndex === 0}
                  label={`Collect 3 coins from ${customer.name}`}
                  onCollect={() => dispatch({ type: 'CLAIM_REWARD', orderIndex: state.orderIndex })}
                />
              </div>
            )}
          </div>
        </CafeWorld>
        <Tray
          mode={state.mode}
          cards={selectCardViews(state).map((view) => ({ id: view.card.id, label: view.label, used: view.used, units: view.card.units, denominator: order.denominator, color: cardColor(order, view.card.id) }))}
          enabled={inputEnabled}
          canUndo={selectCanUndo(state)}
          canServe={selectCanServe(state)}
          liquidColor={blend}
          modeNudge={state.notice?.kind === 'chooseMode' ? state.notice.seq : 0}
          shakeCardId={state.notice && state.notice.kind !== 'chooseMode' ? state.notice.cardId : null}
          shakeSeq={state.notice?.seq ?? 0}
          ghost={ghost}
          onMode={(mode) => dispatch({ type: 'SELECT_MODE', mode })}
          onCard={(cardId) => dispatch({ type: 'APPLY_PORTION', cardId })}
          onUndo={() => dispatch({ type: 'UNDO' })}
          onServe={() => dispatch({ type: 'SERVE' })}
          onRetry={state.phase === 'feedback' && !paused ? () => dispatch({ type: 'RETRY' }) : null}
          retryLabel={FEEDBACK.tryAgain}
        />
      </main>
      <PourFx trigger={pourTrigger} color={order.liquidColor} />
      <GhostHand targets={ghostTargets} active={(state.phase === 'input' || state.phase === 'reward') && !paused && ghostTargets.length > 0} />
    </div>
  );
}
