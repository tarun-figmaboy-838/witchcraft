/**
 * Friendly-spooky night life: bats, crows and owls fly across now and then, each with a real
 * two-frame wing flap (Figma AI sprites) and a soft matching call. Scheduled with random gaps so
 * it never feels looped; pauses with the game. Purely decorative.
 */
import { useEffect, useRef, useState } from 'react';
import { layerUrl, useArt } from '../content/art';
import { audio } from '../audio/AudioEngine';
import type { SfxName } from '../audio/AudioEngine';

type Kind = 'bat' | 'crow' | 'owl';

interface Flyer {
  readonly id: number;
  readonly kind: Kind;
  readonly top: number; // % of the container
  readonly ltr: boolean;
  readonly duration: number; // s
  readonly scale: number;
}

const SOUND: Record<Kind, SfxName> = { bat: 'batChirp', crow: 'crowCaw', owl: 'owlHoot' };
const FRAMES: Record<Kind, readonly [string, string]> = {
  bat: ['fx/bat-up', 'fx/bat-down'],
  crow: ['fx/crow-up', 'fx/crow-down'],
  owl: ['fx/owl-fly', 'fx/owl-fly'],
};

interface Props {
  /** Vertical band (percent of the container) where flyers cross. */
  readonly band: readonly [number, number];
  /** Seconds between flyovers (random within the range). */
  readonly every: readonly [number, number];
  readonly paused?: boolean;
  /** Play sounds (off when the layer is only glimpsed through windows, to keep it quiet). */
  readonly sound?: boolean;
  readonly size?: string;
}

export function NightLife({ band, every, paused = false, sound = true, size = 'clamp(48px, 6vw, 96px)' }: Props) {
  const art = useArt();
  const [flyers, setFlyers] = useState<Flyer[]>([]);
  const nextId = useRef(0);

  useEffect(() => {
    if (paused) return undefined;
    let timer = 0;
    const schedule = (first = false) => {
      const wait = first ? 1.5 + Math.random() * 2 : every[0] + Math.random() * (every[1] - every[0]);
      timer = window.setTimeout(() => {
        const roll = Math.random();
        const kind: Kind = roll < 0.55 ? 'bat' : roll < 0.85 ? 'crow' : 'owl';
        const flyer: Flyer = {
          id: (nextId.current += 1),
          kind,
          top: band[0] + Math.random() * (band[1] - band[0]),
          ltr: Math.random() < 0.6,
          duration: kind === 'bat' ? 7 + Math.random() * 3 : kind === 'crow' ? 10 + Math.random() * 3 : 13,
          scale: kind === 'owl' ? 1.1 : kind === 'crow' ? 0.95 : 0.7 + Math.random() * 0.25,
        };
        setFlyers((list) => [...list.slice(-4), flyer]);
        if (sound) window.setTimeout(() => audio.play(SOUND[kind]), 900);
        schedule();
      }, wait * 1000);
    };
    schedule(true);
    return () => window.clearTimeout(timer);
  }, [paused, band, every, sound]);

  const remove = (id: number) => setFlyers((list) => list.filter((f) => f.id !== id));

  return (
    <div className="nightlife" aria-hidden="true">
      {flyers.map((f) => {
        const [a, b] = FRAMES[f.kind].map((key) => layerUrl(art, key));
        if (!a || !b) return null;
        return (
          <div
            key={f.id}
            className={`flyer flyer--${f.kind} ${f.ltr ? 'flyer--ltr' : 'flyer--rtl'}`}
            style={{ top: `${f.top}%`, animationDuration: `${f.duration}s`, ['--flyer-size' as string]: size, ['--flyer-scale' as string]: f.scale }}
            onAnimationEnd={(event) => event.target === event.currentTarget && remove(f.id)}
          >
            <div className="flyer__bob">
              <img className="flyer__frame flyer__frame--a" src={a} alt="" draggable={false} />
              <img className="flyer__frame flyer__frame--b" src={b} alt="" draggable={false} />
            </div>
          </div>
        );
      })}
    </div>
  );
}
