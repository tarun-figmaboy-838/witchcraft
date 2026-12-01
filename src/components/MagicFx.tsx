/**
 * The game's interactive magic layer (DOM particles over everything; transform/opacity only):
 *  - every tap on a button or card bursts sparkles (in the card's potion colour) + a soft twinkle;
 *  - buttons give a tiny tick on hover;
 *  - a faint stardust trail follows the pointer;
 *  - `magicBurst(x, y)` / `smokePuff(x, y)` for big moments (correct potion, mishap).
 * Disabled with reduced motion. Never blocks input (pointer-events: none).
 */
import { useEffect } from 'react';
import { audio } from '../audio/AudioEngine';

const STAR = 'M12 0l2.6 8.6L24 12l-9.4 3.4L12 24l-2.6-8.6L0 12l9.4-3.4z';
const reduced = () =>
  document.documentElement.classList.contains('reduced-motion') || window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

let layer: HTMLDivElement | null = null;
function fxLayer(): HTMLDivElement {
  if (!layer || !layer.isConnected) {
    layer = document.createElement('div');
    layer.className = 'magicfx';
    layer.setAttribute('aria-hidden', 'true');
    document.body.appendChild(layer);
  }
  return layer;
}

function particle(x: number, y: number, color: string, size: number, shape: 'star' | 'dot' | 'smoke'): HTMLElement {
  const el = document.createElement('span');
  el.className = `magicfx__p magicfx__p--${shape}`;
  el.style.left = `${x}px`;
  el.style.top = `${y}px`;
  el.style.width = `${size}px`;
  el.style.height = `${size}px`;
  el.style.setProperty('--c', color);
  if (shape === 'star') el.innerHTML = `<svg viewBox="0 0 24 24"><path d="${STAR}"/></svg>`;
  fxLayer().appendChild(el);
  return el;
}

function fly(el: HTMLElement, dx: number, dy: number, ms: number, spin: number, grow = 1) {
  const anim = el.animate(
    [
      { transform: 'translate(-50%, -50%) scale(0.2) rotate(0deg)', opacity: 1 },
      { transform: `translate(calc(-50% + ${dx * 0.7}px), calc(-50% + ${dy * 0.7}px)) scale(${grow}) rotate(${spin * 0.7}deg)`, opacity: 1, offset: 0.55 },
      { transform: `translate(calc(-50% + ${dx}px), calc(-50% + ${dy + 18}px)) scale(${grow * 0.3}) rotate(${spin}deg)`, opacity: 0 },
    ],
    { duration: ms, easing: 'cubic-bezier(.2,.7,.3,1)', fill: 'forwards' },
  );
  anim.onfinish = () => el.remove();
}

const GOLD = ['#ffe27a', '#fff3c4', '#ffd166', '#c9b6ff'];

/** A small sparkle burst (taps). */
export function sparkleBurst(x: number, y: number, color?: string, count = 9) {
  if (reduced()) return;
  for (let i = 0; i < count; i += 1) {
    const a = (Math.PI * 2 * i) / count + Math.random() * 0.5;
    const r = 26 + Math.random() * 30;
    const c = color && i % 2 === 0 ? color : GOLD[i % GOLD.length]!;
    fly(particle(x, y, c, 8 + Math.random() * 9, i % 3 === 0 ? 'dot' : 'star'), Math.cos(a) * r, Math.sin(a) * r - 10, 520 + Math.random() * 200, (Math.random() - 0.5) * 360);
  }
}

/** A big celebration burst (correct potion). */
export function magicBurst(x: number, y: number, color?: string) {
  audio.play('magicBurst');
  if (reduced()) return;
  for (let i = 0; i < 34; i += 1) {
    const a = Math.random() * Math.PI * 2;
    const r = 60 + Math.random() * 150;
    const c = color && i % 3 === 0 ? color : GOLD[i % GOLD.length]!;
    fly(particle(x, y, c, 10 + Math.random() * 16, i % 4 === 0 ? 'dot' : 'star'), Math.cos(a) * r, Math.sin(a) * r - 40, 900 + Math.random() * 500, (Math.random() - 0.5) * 540, 1.2);
  }
  const ring = particle(x, y, color ?? '#ffe27a', 40, 'dot');
  ring.classList.add('magicfx__ring');
  const anim = ring.animate([{ transform: 'translate(-50%, -50%) scale(0.3)', opacity: 0.9 }, { transform: 'translate(-50%, -50%) scale(7)', opacity: 0 }], { duration: 800, easing: 'ease-out', fill: 'forwards' });
  anim.onfinish = () => ring.remove();
}

/** A comic smoke puff (mishap). */
export function smokePuff(x: number, y: number) {
  audio.play('puff');
  if (reduced()) return;
  for (let i = 0; i < 10; i += 1) {
    const a = -Math.PI / 2 + (Math.random() - 0.5) * 2.2;
    const r = 30 + Math.random() * 60;
    fly(particle(x, y, i % 2 ? '#cfc6e6' : '#a99bc9', 26 + Math.random() * 26, 'smoke'), Math.cos(a) * r, Math.sin(a) * r, 900 + Math.random() * 400, 0, 1.6);
  }
}

/** Global listeners: tap bursts, hover ticks, stardust trail. Mount once (App). */
export function MagicFx() {
  useEffect(() => {
    let lastTrail = 0;
    let lastHover: Element | null = null;
    const onDown = (e: PointerEvent) => {
      const target = (e.target as Element | null)?.closest?.('button, [role="button"]');
      if (!target || (target as HTMLButtonElement).disabled) return;
      const color = getComputedStyle(target).getPropertyValue('--liquid').trim() || undefined;
      sparkleBurst(e.clientX, e.clientY, color);
      audio.play('twinkle');
    };
    const onOver = (e: PointerEvent) => {
      const target = (e.target as Element | null)?.closest?.('button');
      if (target && target !== lastHover && !(target as HTMLButtonElement).disabled && e.pointerType === 'mouse') audio.play('tick');
      lastHover = target ?? null;
    };
    const onMove = (e: PointerEvent) => {
      if (e.pointerType !== 'mouse' || reduced()) return;
      const now = performance.now();
      if (now - lastTrail < 45) return;
      lastTrail = now;
      const el = particle(e.clientX, e.clientY, GOLD[Math.floor(Math.random() * GOLD.length)]!, 5 + Math.random() * 5, 'star');
      el.classList.add('magicfx__p--trail');
      fly(el, (Math.random() - 0.5) * 14, 10 + Math.random() * 14, 650, (Math.random() - 0.5) * 180, 0.9);
    };
    window.addEventListener('pointerdown', onDown, { passive: true });
    window.addEventListener('pointerover', onOver, { passive: true });
    window.addEventListener('pointermove', onMove, { passive: true });
    return () => {
      window.removeEventListener('pointerdown', onDown);
      window.removeEventListener('pointerover', onOver);
      window.removeEventListener('pointermove', onMove);
    };
  }, []);
  return null;
}
