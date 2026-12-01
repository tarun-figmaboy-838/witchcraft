/**
 * Pause, settings and help overlays. Opening any of them pauses play without touching gameplay
 * state; closing restores it exactly. Help hosts the practice jug, whose state is local and
 * never saved.
 */
import { lazy, Suspense, useEffect, useRef } from 'react';
import type { ReactNode } from 'react';
import { Icon } from '../components/Icon';
import { useGame } from '../game/GameContext';
import type { Settings } from '../game/state';

const PracticeBench = lazy(() => import('../scenes/PracticeBench'));

function Dialog({ title, onClose, children, wide = false }: { title: string; onClose: () => void; children: ReactNode; wide?: boolean }) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const previous = document.activeElement as HTMLElement | null;
    ref.current?.querySelector<HTMLElement>('button, [href], input')?.focus();
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.stopPropagation();
        onClose();
      }
    };
    window.addEventListener('keydown', onKey, true);
    return () => {
      window.removeEventListener('keydown', onKey, true);
      previous?.focus?.();
    };
  }, [onClose]);
  return (
    <div className="overlay" role="presentation" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div ref={ref} className={`dialog${wide ? ' dialog--wide' : ''}`} role="dialog" aria-modal="true" aria-label={title} data-testid="dialog">
        <header className="dialog__head">
          <h2 className="dialog__title">{title}</h2>
          <button type="button" className="round-btn" onClick={onClose} aria-label="Close" data-testid="dialog-close">
            <Icon name="close" size={20} />
          </button>
        </header>
        <div className="dialog__body">{children}</div>
      </div>
    </div>
  );
}

function SettingsList() {
  const { state, dispatch } = useGame();
  const toggles: Array<[keyof Settings, string]> = [
    ['sound', 'Sound'],
    ['music', 'Music'],
    ['captions', 'Captions'],
    ['voice', 'Voice-over'],
    ['reducedMotion', 'Reduce motion'],
  ];
  return (
    <div className="settings">
      {toggles.map(([key, label]) => (
        <label key={key} className="toggle">
          <span>{label}</span>
          <input
            type="checkbox"
            checked={Boolean(state.settings[key])}
            onChange={(event) => dispatch({ type: 'UPDATE_SETTINGS', settings: { [key]: event.target.checked } })}
          />
          <span className="toggle__track" aria-hidden="true">
            <span className="toggle__knob" />
          </span>
        </label>
      ))}
    </div>
  );
}

export function Overlays() {
  const { state, dispatch } = useGame();
  const close = () => dispatch({ type: 'CLOSE_OVERLAY' });

  if (state.overlay === 'none') return null;

  if (state.overlay === 'help') {
    return (
      <Dialog title="How to pour" onClose={close} wide>
        <Suspense fallback={<p>Loading practice…</p>}>
          <PracticeBench onDone={close} />
        </Suspense>
      </Dialog>
    );
  }

  if (state.overlay === 'settings') {
    return (
      <Dialog title="Settings" onClose={close}>
        <SettingsList />
      </Dialog>
    );
  }

  return (
    <Dialog title="Paused" onClose={close}>
      <div className="pause-menu">
        <button type="button" className="btn btn--primary btn--large" onClick={close} data-testid="resume">
          <Icon name="play" filled /> Resume
        </button>
        <button type="button" className="btn btn--secondary" onClick={() => dispatch({ type: 'OPEN_OVERLAY', overlay: 'help' })}>
          <Icon name="help" /> How to pour
        </button>
        <button type="button" className="btn btn--secondary" onClick={() => dispatch({ type: 'REPLAY_INTRO' })} data-testid="pause-replay-intro">
          Replay intro
        </button>
        <SettingsList />
        <button type="button" className="btn btn--quiet" onClick={() => dispatch({ type: 'GO_TO_TITLE' })} data-testid="to-title">
          Back to title
        </button>
      </div>
    </Dialog>
  );
}
