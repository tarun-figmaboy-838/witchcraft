/**
 * Developer screen jump, only with `?dev=1` in the URL (e.g. https://…/?dev=1): a small "Dev" tab
 * that jumps straight to the title, the intro, the tutorial, any café order or the ending. It
 * dispatches DEV_JUMP, so the reducer sets up a consistent game at that point (earlier orders
 * served, coins derived from them). Players never see it.
 */
import { useState } from 'react';
import { CUSTOMERS } from '../content/characters';
import { ORDER_COUNT, getOrder } from '../content/orders';
import { useGame } from '../game/GameContext';
import type { DevJumpTarget } from '../game/state';

/** Read once at start-up: `?dev=1` turns the screen jump on for this visit. */
export const DEV_MODE = typeof window !== 'undefined' && new URLSearchParams(window.location.search).get('dev') === '1';

export function DevJump() {
  const { dispatch } = useGame();
  const [open, setOpen] = useState(false);
  const jump = (target: DevJumpTarget) => {
    dispatch({ type: 'DEV_JUMP', target });
    setOpen(false);
  };
  return (
    <nav className="devjump" aria-label="Developer screen jump">
      <button type="button" className="devjump__toggle" aria-expanded={open} onClick={() => setOpen((o) => !o)} data-testid="dev-jump">
        Dev
      </button>
      {open && (
        <div className="devjump__menu">
          <button type="button" onClick={() => jump({ screen: 'title' })}>
            Title
          </button>
          <button type="button" onClick={() => jump({ screen: 'intro' })}>
            Intro
          </button>
          <button type="button" onClick={() => jump({ screen: 'tutorial' })}>
            Tutorial
          </button>
          {Array.from({ length: ORDER_COUNT }, (_, i) => (
            <button key={i} type="button" onClick={() => jump({ screen: 'order', index: i })} data-testid={`dev-order-${i + 1}`}>
              {`${i + 1} · ${CUSTOMERS[getOrder(i).customerId].name}`}
            </button>
          ))}
          <button type="button" className="devjump__ending" onClick={() => jump({ screen: 'ending' })} data-testid="dev-ending">
            Ending
          </button>
        </div>
      )}
    </nav>
  );
}
