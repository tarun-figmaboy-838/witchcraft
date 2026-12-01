/**
 * Background music, composed as data and played live by a small lookahead sequencer
 * (no audio files, no licences). Three themes:
 *  - night:  a mysterious, playful D-minor waltz (title and intro)
 *  - cafe:   a light, bouncy F-major café tune (practice and orders)
 *  - finale: a bright celebratory loop (ending)
 * To change a tune, edit its THEMES entry: chords, bass and melody are plain MIDI numbers.
 */

export type MusicTheme = 'night' | 'cafe' | 'finale';

interface Bar {
  /** Chord tones (MIDI) for the pad and accompaniment. */
  readonly chord: readonly number[];
  readonly bass: number;
  /** Melody notes: [beat offset in the bar, MIDI note, length in beats]. */
  readonly melody: ReadonlyArray<readonly [number, number, number]>;
}

interface Theme {
  readonly bpm: number;
  readonly beatsPerBar: number;
  /** Accompaniment beats (pluck chords) within a bar. */
  readonly comp: readonly number[];
  readonly brush: boolean;
  readonly bars: readonly Bar[];
}

// MIDI helpers: D4 = 62, F4 = 65, A4 = 69, C5 = 72.
const Dm = [62, 65, 69];
const Bb = [58, 62, 65];
const A7 = [57, 61, 64, 67];
const Gm = [55, 58, 62];
const F = [60, 65, 69];
const C = [60, 64, 67];
const C7 = [58, 64, 67, 72];
const Dm7 = [62, 65, 69, 72];
const Bbm = [58, 61, 65];
const Fmaj = [65, 69, 72];

export const THEMES: Readonly<Record<MusicTheme, Theme>> = {
  night: {
    bpm: 96,
    beatsPerBar: 3,
    comp: [1, 2],
    brush: false,
    bars: [
      { chord: Dm, bass: 38, melody: [[0, 74, 1], [1, 77, 1], [2, 76, 1]] },
      { chord: Dm, bass: 38, melody: [[0, 74, 2], [2, 69, 1]] },
      { chord: Bb, bass: 34, melody: [[0, 70, 1], [1, 74, 1], [2, 77, 1]] },
      { chord: A7, bass: 33, melody: [[0, 76, 2.5]] },
      { chord: Gm, bass: 31, melody: [[0, 79, 1], [1, 77, 1], [2, 74, 1]] },
      { chord: Dm, bass: 38, melody: [[0, 77, 1], [1, 76, 1], [2, 74, 1]] },
      { chord: Gm, bass: 31, melody: [[0, 70, 1], [1, 74, 1], [2, 73, 1]] },
      { chord: A7, bass: 33, melody: [[0, 69, 2.5]] },
      { chord: Dm, bass: 38, melody: [[0, 81, 1], [1, 77, 1], [2, 74, 1]] },
      { chord: F, bass: 41, melody: [[0, 72, 1], [1, 77, 1], [2, 81, 1]] },
      { chord: C, bass: 36, melody: [[0, 79, 2], [2, 76, 1]] },
      { chord: Bb, bass: 34, melody: [[0, 77, 1], [1, 74, 1], [2, 70, 1]] },
      { chord: Gm, bass: 31, melody: [[0, 74, 1], [1, 70, 1], [2, 67, 1]] },
      { chord: Dm, bass: 38, melody: [[0, 69, 1], [1, 74, 1], [2, 77, 1]] },
      { chord: A7, bass: 33, melody: [[0, 76, 1], [1, 73, 1], [2, 69, 1]] },
      { chord: Dm, bass: 38, melody: [[0, 74, 2.5]] },
    ],
  },
  cafe: {
    bpm: 112,
    beatsPerBar: 4,
    comp: [1, 3],
    brush: true,
    bars: [
      { chord: F, bass: 41, melody: [[0, 72, 0.5], [0.5, 74, 0.5], [1, 77, 1], [2.5, 76, 0.5], [3, 74, 1]] },
      { chord: Dm7, bass: 38, melody: [[0, 72, 1.5], [2, 69, 0.5], [2.5, 72, 0.5], [3, 74, 1]] },
      { chord: Gm, bass: 43, melody: [[0, 70, 0.5], [0.5, 72, 0.5], [1, 74, 1], [2, 79, 1], [3, 77, 1]] },
      { chord: C7, bass: 36, melody: [[0, 76, 2], [2.5, 72, 0.5], [3, 76, 1]] },
      { chord: F, bass: 41, melody: [[0, 77, 0.5], [0.5, 76, 0.5], [1, 77, 1], [2, 81, 1.5]] },
      { chord: Bb, bass: 46, melody: [[0, 82, 1], [1, 81, 0.5], [1.5, 79, 0.5], [2, 77, 1], [3, 74, 1]] },
      { chord: Bbm, bass: 46, melody: [[0, 77, 1], [1, 73, 1], [2, 70, 2]] },
      { chord: C7, bass: 36, melody: [[0, 72, 1], [1, 76, 1], [2, 79, 1], [3, 76, 1]] },
    ],
  },
  finale: {
    bpm: 120,
    beatsPerBar: 4,
    comp: [1, 2, 3],
    brush: true,
    bars: [
      { chord: Fmaj, bass: 41, melody: [[0, 77, 0.5], [0.5, 81, 0.5], [1, 84, 1], [2, 81, 0.5], [2.5, 84, 1.5]] },
      { chord: Bb, bass: 46, melody: [[0, 82, 1], [1, 81, 1], [2, 79, 1], [3, 77, 1]] },
      { chord: C, bass: 36, melody: [[0, 79, 0.5], [0.5, 81, 0.5], [1, 79, 1], [2, 76, 1], [3, 72, 1]] },
      { chord: F, bass: 41, melody: [[0, 77, 3]] },
    ],
  },
};

export const midiToHz = (midi: number) => 440 * 2 ** ((midi - 69) / 12);

/** Synth voices used by the music (kept soft so dialogue stays clear). */
export interface MusicVoices {
  celesta(t: number, hz: number, beats: number): void;
  pluck(t: number, hz: number): void;
  bass(t: number, hz: number, beats: number): void;
  pad(t: number, hz: readonly number[], seconds: number): void;
  brush(t: number, accent: boolean): void;
}

/**
 * Lookahead sequencer: every 50 ms it schedules any notes that start within the next 0.25 s on
 * the audio clock, so timing stays tight even when the main thread is busy. Stopping cancels the
 * timer; already-scheduled notes finish naturally (they are short).
 */
export class Sequencer {
  private timer = 0;
  private nextBarTime = 0;
  private barIndex = 0;

  constructor(
    private readonly ctx: AudioContext,
    private readonly theme: Theme,
    private readonly voices: MusicVoices,
  ) {}

  start() {
    this.nextBarTime = this.ctx.currentTime + 0.1;
    this.barIndex = 0;
    const tick = () => {
      // Suspended context (pause): time does not advance, nothing new is scheduled.
      while (this.nextBarTime < this.ctx.currentTime + 0.25) this.scheduleBar();
    };
    tick();
    this.timer = window.setInterval(tick, 50);
  }

  stop() {
    window.clearInterval(this.timer);
  }

  private scheduleBar() {
    const { theme, voices } = this;
    const beat = 60 / theme.bpm;
    const bar = theme.bars[this.barIndex % theme.bars.length]!;
    const t0 = this.nextBarTime;
    voices.pad(t0, bar.chord.map(midiToHz), beat * theme.beatsPerBar);
    voices.bass(t0, midiToHz(bar.bass), theme.beatsPerBar === 3 ? 1 : 2);
    if (theme.beatsPerBar === 4) voices.bass(t0 + beat * 2, midiToHz(bar.bass + 7), 1.5);
    for (const b of theme.comp) for (const note of bar.chord) voices.pluck(t0 + b * beat, midiToHz(note));
    for (const [at, note, len] of bar.melody) voices.celesta(t0 + at * beat, midiToHz(note), len);
    if (theme.brush) for (let b = 0; b < theme.beatsPerBar; b += 1) voices.brush(t0 + b * beat, b === 0);
    this.nextBarTime += beat * theme.beatsPerBar;
    this.barIndex += 1;
  }
}
