/**
 * Gameplay UI pieces: top bar, recipe strip, speech bubble, coins. Built with the "toy"
 * construction (shadow → ink outline → lip → gradient face → gloss → outlined label) so the UI
 * reads as one designed object over the painted scene. Painted sprites (coin, flask) come from
 * the Figma-AI art set.
 */
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import type { CSSProperties, ReactNode } from 'react';
import { layerUrl, useArt } from '../content/art';
import type { Equation } from '../game/rules';
import { Icon } from './Icon';
import { WordReveal } from './WordReveal';
import { markTalking, stopTalking } from '../audio/talking';
import { audio } from '../audio/AudioEngine';
import { useGame } from '../game/GameContext';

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
  /** Reveal the line over this many seconds (synced with its voice clip), one sentence at a time. */
  readonly revealSeconds?: number;
  /** Seconds of the voice clip before these words are spoken (e.g. the amount said first). */
  readonly revealLead?: number;
  /**
   * Where the speaker stands (share of the world width), or a selector of the speaker element whose
   * position is read. The bubble then fits itself into the free space beside the jug — tail at the
   * speaker, never over the jug, the board or the screen edge.
   */
  readonly anchor?: number | string;
  readonly amount?: string | null;
  readonly children: ReactNode;
  readonly tone?: 'normal' | 'happy' | 'oops';
  readonly className?: string;
  readonly style?: CSSProperties;
}

/** "Achoo! Quick practice before the monsters get hangry!" → ["Achoo!", "Quick practice …"]. */
export function splitLine(text: string): string[] {
  const parts = text.match(/[^.!?…]+(?:[.!?…]+|$)/g)?.map((p) => p.trim()).filter(Boolean) ?? [text];
  // Keep a tiny leftover with its neighbour ("Hee hee!" stays alone; "Oh." joins the next line).
  const out: string[] = [];
  for (const p of parts) {
    if (out.length && p.split(/\s+/).length < 2 && !/[!?]$/.test(p)) out[out.length - 1] += ` ${p}`;
    else out.push(p);
  }
  return out.length ? out : [text];
}

const TAIL = 0.84; // the painted bubble's tail sits at 84 % of its width (16 % when mirrored)

/** Fit a bubble into the free space beside the jug and board, tail at the speaker. */
function fitBubble(el: HTMLElement, anchor: number) {
  const world = el.closest('.world');
  const frame = el.closest('.world-frame');
  if (!world || !frame) return;
  const wr = world.getBoundingClientRect();
  const fr = frame.getBoundingClientRect();
  const x = wr.left + anchor * wr.width;
  const pad = 14;
  let lo = Math.max(fr.left, wr.left) + pad;
  let hi = Math.min(fr.right, wr.right) - pad;
  for (const sel of ['[data-testid="jugs"]', '.work__recipe .recipe']) {
    const o = world.querySelector(sel)?.getBoundingClientRect();
    if (!o || o.width < 2) continue;
    if (o.right <= x + 4) lo = Math.max(lo, o.right + pad);
    else if (o.left >= x - 4) hi = Math.min(hi, o.left - pad);
  }
  const roomLeftTail = Math.min((hi - x) / TAIL, (x - lo) / (1 - TAIL));
  const roomRightTail = Math.min((x - lo) / TAIL, (hi - x) / (1 - TAIL));
  const side = Math.max(roomLeftTail, roomRightTail);
  if (side >= 200) {
    // Beside the jug, above the speaker's head (vertical position from CSS).
    const tailLeft = roomLeftTail > roomRightTail;
    el.classList.toggle('bubble--tail-left', tailLeft);
    el.style.top = '';
    el.style.bottom = '';
    el.style.left = `${anchor * 100}%`;
    el.style.right = 'auto';
    el.style.maxWidth = `${Math.floor(side)}px`;
    const xShift = `${tailLeft ? -(1 - TAIL) * 100 : -TAIL * 100}%`;
    el.style.translate = `${xShift} 0`;
    el.style.transformOrigin = `${tailLeft ? (1 - TAIL) * 100 : TAIL * 100}% 100%`;
    // Never above the top of the scene or under a top bar: measure the bubble's layout box (not
    // its pop-in scale; the world may be zoomed, e.g. the intro) and push it down if needed.
    const parent = el.offsetParent as HTMLElement | null;
    if (parent && parent.offsetHeight > 0) {
      const pr = parent.getBoundingClientRect();
      const zoom = pr.height / parent.offsetHeight || 1;
      const top = pr.top + el.offsetTop * zoom;
      let minTop = Math.max(fr.top, 0) + 8;
      for (const bar of document.querySelectorAll('.topbar, .intro-ui-topbar, .letterbox.is-on')) {
        const b = bar.getBoundingClientRect();
        if (b.height > 0 && b.top <= minTop) minTop = Math.max(minTop, b.bottom + 8);
      }
      if (top < minTop) el.style.translate = `${xShift} ${Math.ceil((minTop - top) / zoom)}px`;
    }
    return;
  }
  // No room beside the jug (narrow screens): a clear band at the top of the scene, under the HUD
  // and above the jug's board, tail toward the speaker.
  const fullLo = Math.max(fr.left, wr.left) + pad;
  const fullHi = Math.min(fr.right, wr.right) - pad;
  const hud = document.querySelector('.topbar')?.getBoundingClientRect();
  const topY = Math.max(fr.top, wr.top) + Math.max(8, hud ? hud.bottom - Math.max(fr.top, wr.top) + 6 : 8);
  const width = Math.min(fullHi - fullLo, 460);
  const tailLeft = x < (fullLo + fullHi) / 2;
  const tailX = tailLeft ? 1 - TAIL : TAIL;
  const left = Math.min(fullHi - width, Math.max(fullLo, x - tailX * width));
  el.classList.toggle('bubble--tail-left', tailLeft);
  el.style.left = `${left - wr.left}px`;
  el.style.right = 'auto';
  el.style.top = `${topY - wr.top}px`;
  el.style.bottom = 'auto';
  el.style.maxWidth = `${Math.floor(width)}px`;
  el.style.translate = '0 0';
  el.style.transformOrigin = `${tailX * 100}% 100%`;
}

export function SpeechBubble({ speaker, speakerId, amount, children, tone = 'normal', className, style, revealSeconds, revealLead = 0, anchor }: BubbleProps) {
  const ref = useRef<HTMLDivElement>(null);
  const text = typeof children === 'string' ? children : null;
  // Long lines are shown one sentence at a time, each for its share of the voice line.
  const chunks = useMemo(() => (text && revealSeconds ? splitLine(text) : null), [text, revealSeconds]);
  // A voiced line's bubble waits (hidden) until that character's voice actually starts, then pops
  // in with its words in time (fallback after 1.6 s, e.g. voice off or a missing clip).
  const { state: gameState } = useGame();
  const waitForVoice = Boolean(speakerId && revealSeconds && gameState.settings.voice && gameState.settings.sound);
  const [started, setStarted] = useState(!waitForVoice);
  useEffect(() => {
    if (started) return undefined;
    const t0 = performance.now();
    let raf = 0;
    const check = () => {
      if (audio.speaker === speakerId || performance.now() - t0 > 1600) setStarted(true);
      else raf = requestAnimationFrame(check);
    };
    raf = requestAnimationFrame(check);
    return () => cancelAnimationFrame(raf);
  }, [started, speakerId]);
  const [chunk, setChunk] = useState(0);
  // The next sentence comes after its share of the voice line; time stands still while paused
  // (the voice is paused too).
  const paused = gameState.overlay !== 'none';
  const pausedRef = useRef(paused);
  pausedRef.current = paused;
  useEffect(() => {
    setChunk(0);
    if (!started || !chunks || chunks.length < 2 || !revealSeconds) return undefined;
    const words = chunks.map((c) => c.split(/\s+/).length);
    const total = words.reduce((s, n) => s + n, 0);
    const switchAt: number[] = [];
    let at = revealLead;
    for (let i = 0; i < chunks.length - 1; i += 1) {
      at += Math.max(1.3, (revealSeconds * words[i]!) / total) + 0.25;
      switchAt.push(at);
    }
    let elapsed = 0;
    let last = performance.now();
    let raf = 0;
    const tick = (now: number) => {
      if (!pausedRef.current) elapsed += (now - last) / 1000;
      last = now;
      const next = switchAt.filter((s) => elapsed >= s).length;
      setChunk(next);
      if (next < switchAt.length) raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [chunks, revealSeconds, revealLead, started]);
  useEffect(() => {
    if (!started || !speakerId || !revealSeconds) return undefined;
    markTalking(speakerId, revealLead + revealSeconds + (chunks ? (chunks.length - 1) * 0.25 : 0));
    return () => stopTalking(speakerId);
  }, [speakerId, revealSeconds, revealLead, chunks, started]);
  // Fit beside the jug on every layout change (resize, chunk change, jug appearing).
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el || anchor === undefined) return undefined;
    const run = () => {
      let a = typeof anchor === 'number' ? anchor : 0.5;
      if (typeof anchor === 'string') {
        const world = el.closest('.world') as HTMLElement | null;
        const who = world?.querySelector(anchor) as HTMLElement | null;
        if (world && who) a = who.offsetLeft / world.clientWidth;
      }
      fitBubble(el, a);
    };
    run();
    const ro = new ResizeObserver(run);
    const world = el.closest('.world');
    if (world) ro.observe(world);
    window.addEventListener('resize', run);
    const late = window.setTimeout(run, 400);
    const settle = window.setTimeout(run, 1200);
    return () => {
      ro.disconnect();
      window.removeEventListener('resize', run);
      window.clearTimeout(late);
      window.clearTimeout(settle);
    };
  }, [anchor, chunk, text, amount]);

  const shown = chunks ? chunks[Math.min(chunk, chunks.length - 1)]! : null;
  const words = shown ? shown.split(/\s+/).length : 0;
  const total = chunks ? chunks.reduce((s, c) => s + c.split(/\s+/).length, 0) : 0;
  const seconds = revealSeconds && total ? Math.max(0.8, (revealSeconds * words) / total) : 0;
  return (
    <div ref={ref} className={`bubble bubble--${tone}${className ? ` ${className}` : ''}${started ? '' : ' is-waiting'}`} style={style} data-testid="speech-bubble">
      <span className="visually-hidden">
        {speaker} says: {text}
      </span>
      {amount && <span className="bubble__amount fraction">{amount}</span>}
      {children !== null && children !== undefined && (
        <span className="bubble__text" aria-hidden={shown ? true : undefined}>
          {shown && started ? <WordReveal key={chunk} text={shown} seconds={seconds} delay={chunk === 0 ? revealLead : 0} /> : children}
        </span>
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
