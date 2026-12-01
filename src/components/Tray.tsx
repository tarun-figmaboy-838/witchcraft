/**
 * The control tray below the work area: Add/Remove switch, portion cards, Undo and Serve.
 * Pure presentation: it receives state and calls back with commands. The same tray is used by
 * the real orders and by the practice jug (tutorial / Help).
 */
import type React from 'react';

import type { Mode, Operation, PortionAction } from '../game/types';
import { Icon } from './Icon';
import { PotionBottle } from './PotionBottle';

export interface TrayCard {
  readonly id: string;
  readonly label: string;
  readonly used: boolean;
  /** Numerator and denominator, drawn as an equal-parts bar on the card. */
  readonly units: number;
  readonly denominator: number;
  /** Which of the two potions this card pours (its bottle shows that colour). */
  readonly color?: string;
}

interface TrayProps {
  readonly mode: Mode;
  readonly cards: readonly TrayCard[];
  readonly enabled: boolean;
  readonly canUndo: boolean;
  readonly canServe: boolean;
  readonly liquidColor: string;
  /** Re-triggers the switch wiggle (portion tapped before choosing a mode). */
  readonly modeNudge: number;
  /** Card to shake (e.g. tried to remove more than the jug holds) and its trigger. */
  readonly shakeCardId: string | null;
  readonly shakeSeq: number;
  /** Ghost-hand target, highlighted for the learner (never pressed for them). */
  readonly ghost: PortionAction | null;
  /** Tutorial spotlight on one control. */
  readonly spotlight?: 'add' | 'remove' | 'undo' | 'serve' | string | null;
  readonly onMode: (mode: Operation) => void;
  readonly onCard: (cardId: string) => void;
  readonly onUndo: () => void;
  readonly onServe: () => void;
  /** After a wrong serve: replaces Serve with "Try again" (no overlay over the scene). */
  readonly onRetry?: (() => void) | null;
  readonly retryLabel?: string;
}

/** Pointer-follow 3D tilt (written to CSS variables; no React state per move). */
function tiltCard(event: React.PointerEvent<HTMLButtonElement>) {
  const el = event.currentTarget;
  const r = el.getBoundingClientRect();
  el.style.setProperty('--tilt-x', `${(((event.clientY - r.top) / r.height) * 2 - 1) * -10}deg`);
  el.style.setProperty('--tilt-y', `${(((event.clientX - r.left) / r.width) * 2 - 1) * 12}deg`);
}
function untiltCard(event: React.PointerEvent<HTMLButtonElement>) {
  event.currentTarget.style.setProperty('--tilt-x', '0deg');
  event.currentTarget.style.setProperty('--tilt-y', '0deg');
}

/** A little vial filled to the card's amount, one tick per equal part: see the fraction. */
export function Tray(props: TrayProps) {
  const { mode, cards, enabled, canUndo, canServe, liquidColor, modeNudge, shakeCardId, shakeSeq, ghost, spotlight } = props;
  const ghostMode = ghost && mode !== ghost.op ? ghost.op : null;
  const ghostCard = ghost && mode === ghost.op ? ghost.cardId : null;

  return (
    <section className="tray" aria-label="Potion controls">
      <div
        key={`switch-${modeNudge}`}
        className={`mode-switch${modeNudge > 0 ? ' is-nudged' : ''}`}
        role="group"
        aria-label="Choose add or remove"
      >
        {(['add', 'remove'] as const).map((op) => (
          <button
            key={op}
            type="button"
            className={`mode-switch__btn mode-switch__btn--${op}${mode === op ? ' is-selected' : ''}${ghostMode === op || spotlight === op ? ' is-spotlit' : ''}`}
            aria-pressed={mode === op}
            disabled={!enabled}
            onClick={() => props.onMode(op)}
            data-testid={`mode-${op}`}
          >
            <Icon name={op === 'add' ? 'plus' : 'minus'} size={20} />
            <span>{op === 'add' ? 'Add' : 'Remove'}</span>
            <kbd className="kbd" aria-hidden="true">{op === 'add' ? 'A' : 'R'}</kbd>
          </button>
        ))}
      </div>

      <div className="tray__divider" aria-hidden="true" />

      <div className="portions" role="group" aria-labelledby="portions-title">
        <p className="visually-hidden" id="portions-title">
          Portions of 1 cup
        </p>
        <div className="portions__list">
          {cards.map((card, index) => (
            <button
              key={card.id + (shakeCardId === card.id ? `-${shakeSeq}` : '')}
              type="button"
              className={`portion pcard${card.used ? ' is-used' : ''}${shakeCardId === card.id ? ' is-shaking' : ''}${ghostCard === card.id || spotlight === card.id ? ' is-spotlit' : ''}`}
              disabled={!enabled || card.used}
              onClick={() => props.onCard(card.id)}
              onPointerMove={tiltCard}
              onPointerLeave={untiltCard}
              aria-label={`${card.label} cup portion${card.used ? ', used' : ''}`}
              data-testid={`card-${card.label}`}
              style={{ ['--i' as string]: index, ['--liquid' as string]: card.color ?? liquidColor }}
            >
              <span className="pcard__float">
                <span className="pcard__inner">
                  <span className="pcard__face pcard__front">
                    <PotionBottle color={card.color ?? liquidColor} className="pcard__bottle" />
                    <span className="pcard__frac" aria-hidden="true">
                      <span className="pcard__num">{card.units}</span>
                      <span className="pcard__bar" />
                      <span className="pcard__den">{card.denominator}</span>
                    </span>
                  </span>
                  <span className="pcard__face pcard__back" aria-hidden="true" />
                </span>
              </span>
              <kbd className="kbd" aria-hidden="true">{index + 1}</kbd>
            </button>
          ))}
        </div>
      </div>

      <div className="tray__divider" aria-hidden="true" />

      <div className="tray__actions">
        <button
          type="button"
          className={`btn btn--quiet undo${spotlight === 'undo' ? ' is-spotlit' : ''}`}
          disabled={!enabled || !canUndo}
          onClick={props.onUndo}
          data-testid="undo"
        >
          <Icon name="undo" size={20} />
          <span>Undo</span>
        </button>
        {props.onRetry ? (
          <button type="button" className="btn serve serve--retry is-ready" onClick={props.onRetry} data-testid="try-again" autoFocus>
            <Icon name="undo" size={22} />
            <span>{props.retryLabel ?? 'Try again'}</span>
          </button>
        ) : (
          <button
            type="button"
            className={`btn serve${canServe && enabled ? ' is-ready' : ''}${spotlight === 'serve' ? ' is-spotlit' : ''}`}
            disabled={!enabled || !canServe}
            onClick={props.onServe}
            data-testid="serve"
          >
            <PotionBottle color={liquidColor} className="serve__flask" />
            <span>Serve</span>
          </button>
        )}
      </div>
    </section>
  );
}
