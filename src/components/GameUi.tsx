/**
 * Gameplay UI pieces: top bar, recipe strip, speech bubble, coins. Built with the "toy"
 * construction (shadow → ink outline → lip → gradient face → gloss → outlined label) so the UI
 * reads as one designed object over the painted scene. Painted sprites (coin, flask) come from
 * the Figma-AI art set.
 */
import { useEffect, useRef } from 'react';
import type { CSSProperties, ReactNode } from 'react';
import { layerUrl, useArt } from '../content/art';
import type { Equation } from '../game/rules';
import { Icon } from './Icon';
import { WordReveal } from './WordReveal';
import { markTalking, stopTalking } from '../audio/talking';

// ---- HUD: hint, coins and menu float over the scene (top right) ---------------------------------
// The instruction line is spoken (voice-over) and kept for screen readers only: the ghost hand,
// the jug and the customer show what to do, so no text banner covers the scene.

interface TopBarProps {
  readonly instruction: string;
  readonly tone: 'info' | 'warn' | 'hint' | 'good' | 'bad';
  readonly coins: number;
  readonly completed: number;
  readonly total: number;
  readonly hintEnabled: boolean;
  readonly onHint: () => void;
  readonly onMenu: () => void;
  /** Optional extra control at the end (e.g. Skip in the tutorial). */
  readonly extra?: ReactNode;
}

export function TopBar(props: TopBarProps) {
  const art = useArt();
  const coin = layerUrl(art, 'ui/coin');
  return (
    <header className="topbar">
      <p key={props.instruction} className="visually-hidden" data-testid="instruction" aria-live="polite">
        {props.instruction}
      </p>
      <div className="topbar__right">
        <button type="button" className="round-btn round-btn--hint" onClick={props.onHint} disabled={!props.hintEnabled} aria-label="Hint" data-testid="hint-button">
          <Icon name="hint" size={20} />
        </button>
        <span className="counter-chip" data-testid="coins" aria-label={`${props.coins} coins`} id="coin-counter">
          {coin ? <img src={coin} alt="" className="counter-chip__coin" /> : <span className="counter-chip__coin counter-chip__coin--css" />}
          <span key={props.coins} className="counter-chip__value is-bumped" aria-hidden="true">
            {props.coins}
          </span>
        </span>
        {/* Progress is not shown as a chip (keeps the bar clean); announced for screen readers. */}
        <span className="visually-hidden" data-testid="orders">
          Orders {props.completed} of {props.total}
        </span>
        {props.extra}
        <button type="button" className="round-btn" onClick={props.onMenu} aria-label="Menu (pause, help, sound)" data-testid="pause-button">
          <Icon name="pause" size={20} />
        </button>
      </div>
    </header>
  );
}

// ---- Recipe strip ------------------------------------------------------------------------------

export function RecipeStrip({ equation, tone, emptyText }: { readonly equation: Equation; readonly tone: 'normal' | 'wrong' | 'right'; readonly emptyText: string }) {
  const empty = equation.terms.length === 0;
  // Nothing to show until the first portion: an empty jug speaks for itself.
  if (empty) {
    return (
      <div className="visually-hidden" data-testid="recipe" aria-live="polite">
        {emptyText}
      </div>
    );
  }
  return (
    <div className={`recipe recipe--${tone}`} data-testid="recipe" aria-live="polite">
      <span className="visually-hidden">Recipe:</span>
      <span className="recipe__body">
        <span className="fraction recipe__eq">
          {equation.terms.map((term, index) => (
            <span key={`${term.cardId ?? 'start'}-${index}`} className="recipe__term">
              {term.sign && <span className={`recipe__sign${term.sign === '+' ? ' is-plus' : ' is-minus'}`}>{term.sign}</span>}
              <Fraction text={term.text} />
            </span>
          ))}
          {equation.result !== null && (
            <span className="recipe__term recipe__term--result">
              <span className="recipe__sign">=</span>
              <strong>
                <Fraction text={equation.result} />
              </strong>
            </span>
          )}
        </span>
        {/* Right: no ✓ mark — the board glows green and the potion swirls. */}
        {tone === 'right' && <span className="visually-hidden">correct</span>}
        {/* Wrong: no ✕ mark — the board glows red and the jug shows the gap. */}
        {tone === 'wrong' && <span className="visually-hidden">not quite</span>}
      </span>
    </div>
  );
}

/** Numerator emphasised (it changes); denominator muted (it stays the same). */
function Fraction({ text }: { readonly text: string }) {
  const [num, den] = text.split('/');
  return (
    <span className="frac">
      <span className="frac__num">{num}</span>
      <span className="frac__bar">/</span>
      <span className="frac__den">{den}</span>
    </span>
  );
}

// ---- Speech bubble -----------------------------------------------------------------------------

interface BubbleProps {
  readonly speaker: string;
  /** The character saying it: their mouth moves while the words appear. */
  readonly speakerId?: string;
  /** Reveal a text line word by word over this many seconds (synced with its voice clip). */
  readonly revealSeconds?: number;
  readonly amount?: string | null;
  readonly children: ReactNode;
  readonly tone?: 'normal' | 'happy' | 'oops';
  readonly className?: string;
  readonly style?: CSSProperties;
}

export function SpeechBubble({ speaker, speakerId, amount, children, tone = 'normal', className, style, revealSeconds }: BubbleProps) {
  useEffect(() => {
    if (!speakerId || !revealSeconds) return undefined;
    markTalking(speakerId, revealSeconds);
    return () => stopTalking(speakerId);
  }, [speakerId, revealSeconds]);
  return (
    <div className={`bubble bubble--${tone}${className ? ` ${className}` : ''}`} style={style} data-testid="speech-bubble">
      <span className="visually-hidden">{speaker} says:</span>
      {amount && <span className="bubble__amount fraction">{amount}</span>}
      {children !== null && children !== undefined && (
        <span className="bubble__text">{typeof children === 'string' && revealSeconds ? <WordReveal text={children} seconds={revealSeconds} /> : children}</span>
      )}
    </div>
  );
}

// ---- Coins on the counter (one reward group) ---------------------------------------------------

/**
 * Three painted coins on the counter, collected as one group. The fly-to-counter animation is
 * cosmetic: the reducer has already decided the reward and ignores repeat claims.
 */
export function CoinGroup({ onCollect, label, teaching }: { readonly onCollect: () => void; readonly label: string; readonly teaching: boolean }) {
  const art = useArt();
  const coin = layerUrl(art, 'ui/coin');
  const ref = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    ref.current?.focus({ preventScroll: true });
  }, []);
  const collect = () => {
    if (ref.current && coin) flyCoins(ref.current, coin);
    onCollect();
  };
  return (
    <button ref={ref} type="button" className={`coins${teaching ? ' coins--teaching' : ''}`} onClick={collect} data-testid="collect-coins" aria-label={label}>
      <span className="coins__stack" aria-hidden="true" data-testid="collect-stack">
        {[0, 1, 2].map((i) => (coin ? <img key={i} src={coin} alt="" className={`coins__coin coins__coin--${i}`} /> : <span key={i} className={`coins__coin coins__coin--css coins__coin--${i}`} />))}
      </span>
      <span className="coins__label">Collect</span>
      {teaching && <span className="coins__pointer" aria-hidden="true" />}
    </button>
  );
}

/** Cosmetic: three coin clones arc from the counter to the coin counter in the top bar. */
function flyCoins(from: HTMLElement, src: string) {
  const target = document.getElementById('coin-counter');
  if (!target || document.documentElement.classList.contains('reduced-motion')) return;
  if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return;
  const a = from.getBoundingClientRect();
  const b = target.getBoundingClientRect();
  for (let i = 0; i < 3; i += 1) {
    const img = document.createElement('img');
    img.src = src;
    img.className = 'flying-coin';
    img.alt = '';
    const startX = a.left + a.width * (0.25 + i * 0.25);
    const startY = a.top + a.height * 0.35;
    img.style.left = `${startX}px`;
    img.style.top = `${startY}px`;
    document.body.appendChild(img);
    const dx = b.left + b.width * 0.25 - startX;
    const dy = b.top + b.height * 0.5 - startY;
    const anim = img.animate(
      [
        { transform: 'translate(-50%, -50%) scale(1)', opacity: 1 },
        { transform: `translate(calc(-50% + ${dx * 0.35}px), calc(-50% + ${dy * 0.35 - 90}px)) scale(1.25)`, opacity: 1, offset: 0.4 },
        { transform: `translate(calc(-50% + ${dx}px), calc(-50% + ${dy}px)) scale(0.55)`, opacity: 0.9 },
      ],
      { duration: 720 + i * 90, delay: i * 70, easing: 'cubic-bezier(.45,.05,.35,1)', fill: 'forwards' },
    );
    anim.onfinish = () => img.remove();
    anim.oncancel = () => img.remove();
  }
}
