/**
 * Procedural audio (Web Audio API). Every sound is synthesised at runtime, so there are no audio
 * files to license or download. Gameplay never waits for audio: if the browser blocks or lacks
 * audio, every call becomes a silent no-op.
 *
 * Buses: master → { music (ducked under dialogue), sfx, voice }.
 * Cancellation: `stopAll()` stops every running one-shot (used on Skip/scene change);
 * `pause()`/`resume()` suspend the whole context (used by the pause menu).
 */
import type { Settings } from '../game/state';
import { Sequencer, THEMES } from './music';
import type { MusicTheme, MusicVoices } from './music';

type AudioPrefs = Pick<Settings, 'sound' | 'music' | 'voice'>;

/** Music bus level, and while someone speaks. */
const MUSIC_LEVEL = 0.34;
const MUSIC_DUCKED = 0.07;

export type SfxName =
  | 'tap'
  | 'modeAdd'
  | 'modeRemove'
  | 'pour'
  | 'scoop'
  | 'undo'
  | 'serve'
  | 'success'
  | 'mishap'
  | 'coin'
  | 'reject'
  | 'footstep'
  | 'bellSqueak'
  | 'doorCreak'
  | 'hiccup'
  | 'pop'
  | 'sparkle'
  | 'whoosh'
  | 'gulp'
  | 'batChirp'
  | 'crowCaw'
  | 'owlHoot'
  | 'windGust'
  | 'twinkle'
  | 'tick'
  | 'magicBurst'
  | 'puff'
  | 'pourStream'
  | 'splash'
  | 'slurp'
  | 'doorShut'
  | 'doorRattle';

type Ctx = AudioContext;

class AudioEngine {
  private ctx: Ctx | null = null;
  private unlockedOnce = false;
  private master: GainNode | null = null;
  private musicBus: GainNode | null = null;
  private sfxBus: GainNode | null = null;
  private voiceBus: GainNode | null = null;
  private noise: AudioBuffer | null = null;
  private live = new Set<AudioScheduledSourceNode>();
  private ambience: { stop: () => void } | null = null;
  private settings: AudioPrefs = { sound: true, music: true, voice: true };
  private ducked = false;
  private theme: MusicTheme | null = null;
  private playing: { theme: MusicTheme; seq: Sequencer; gain: GainNode } | null = null;
  private clips = new Map<string, Promise<AudioBuffer | null>>();
  private voiceSource: AudioBufferSourceNode | null = null;
  private voiceToken = 0;
  private voiceDone: (() => void) | null = null;
  private voiceAnalyser: AnalyserNode | null = null;
  private levelBuffer: Uint8Array<ArrayBuffer> | null = null;
  /** Who is speaking right now (character id), for lip-sync. */
  speaker: string | null = null;
  /** True when audio could not be started; the game continues silently. */
  failed = false;

  /** Call from a user gesture (Start/Continue). Safe to call repeatedly. */
  unlock(settings: AudioPrefs): void {
    this.settings = { sound: settings.sound, music: settings.music, voice: settings.voice };
    try {
      if (!this.ctx) {
        const AudioCtor = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
        if (!AudioCtor) throw new Error('Web Audio unavailable');
        const ctx = new AudioCtor();
        this.ctx = ctx;
        this.master = ctx.createGain();
        this.master.connect(ctx.destination);
        this.musicBus = ctx.createGain();
        this.sfxBus = ctx.createGain();
        this.voiceBus = ctx.createGain();
        this.musicBus.connect(this.master);
        this.sfxBus.connect(this.master);
        // Voice sits clearly on top of music and effects: +7 dB, levelled by a gentle compressor
        // (the Kokoro clips are mastered quietly, about −22 dB RMS).
        const voiceComp = ctx.createDynamicsCompressor();
        voiceComp.threshold.value = -20;
        voiceComp.knee.value = 12;
        voiceComp.ratio.value = 3.5;
        voiceComp.attack.value = 0.004;
        voiceComp.release.value = 0.2;
        const voiceGain = ctx.createGain();
        voiceGain.gain.value = 2.2;
        this.voiceBus.connect(voiceComp);
        voiceComp.connect(voiceGain);
        voiceGain.connect(this.master);
        this.voiceAnalyser = ctx.createAnalyser();
        this.voiceAnalyser.fftSize = 512;
        this.voiceBus.connect(this.voiceAnalyser);
        this.levelBuffer = new Uint8Array(new ArrayBuffer(this.voiceAnalyser.fftSize));
        this.noise = this.makeNoise(ctx);
      }
      const firstUnlock = this.ctx.state !== 'running' || !this.unlockedOnce;
      void this.ctx.resume().catch(() => undefined);
      this.applySettings(settings);
      if (firstUnlock) {
        this.unlockedOnce = true;
        window.dispatchEvent(new Event('audio-unlocked'));
      }
    } catch {
      this.failed = true;
      this.ctx = null;
    }
  }

  applySettings(settings: AudioPrefs): void {
    this.settings = { sound: settings.sound, music: settings.music, voice: settings.voice };
    const ctx = this.ctx;
    if (!ctx || !this.master || !this.musicBus) return;
    const t = ctx.currentTime;
    this.master.gain.setTargetAtTime(settings.sound ? 0.9 : 0, t, 0.05);
    this.musicBus.gain.setTargetAtTime(settings.music ? (this.ducked ? MUSIC_DUCKED : MUSIC_LEVEL) : 0, t, 0.2);
    if (!settings.voice) this.stopVoice();
    if (settings.music && settings.sound) {
      this.startAmbience();
      if (this.theme && this.playing?.theme !== this.theme) this.startTheme(this.theme);
    }
  }

  /** Lower the music while someone is speaking. */
  setDucked(ducked: boolean): void {
    this.ducked = ducked;
    if (this.ctx && this.musicBus && this.settings.music) {
      this.musicBus.gain.setTargetAtTime(ducked ? MUSIC_DUCKED : MUSIC_LEVEL, this.ctx.currentTime, 0.25);
    }
  }

  /** Choose the background tune for the current screen (crossfades; null = silence). */
  setMusic(theme: MusicTheme | null): void {
    this.theme = theme;
    if (!this.ctx) return; // starts on unlock
    if (theme === null) this.fadeOutTheme();
    else if (this.playing?.theme !== theme && this.settings.music && this.settings.sound) this.startTheme(theme);
  }

  private startTheme(theme: MusicTheme) {
    const ctx = this.ctx;
    const bus = this.musicBus;
    if (!ctx || !bus) return;
    this.fadeOutTheme();
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.0001, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(1, ctx.currentTime + 1.2);
    gain.connect(bus);
    const seq = new Sequencer(ctx, THEMES[theme], this.musicVoices(gain));
    seq.start();
    this.playing = { theme, seq, gain };
  }

  private fadeOutTheme() {
    const ctx = this.ctx;
    const old = this.playing;
    if (!ctx || !old) return;
    old.seq.stop();
    old.gain.gain.setTargetAtTime(0.0001, ctx.currentTime, 0.4);
    window.setTimeout(() => old.gain.disconnect(), 2500);
    this.playing = null;
  }

  /** Soft instrument voices for the music, all routed into one theme gain. */
  private musicVoices(out: AudioNode): MusicVoices {
    const ctx = this.ctx!;
    return {
      celesta: (t, hz, beats) => {
        const len = Math.min(2.2, 0.5 + beats * 0.5);
        this.tone(ctx, out, { type: 'sine', from: hz, start: t, dur: len, gain: 0.11, attack: 0.005 });
        this.tone(ctx, out, { type: 'sine', from: hz * 2, start: t, dur: len * 0.5, gain: 0.035, attack: 0.005 });
        this.tone(ctx, out, { type: 'triangle', from: hz * 3, start: t, dur: 0.25, gain: 0.012, attack: 0.003 });
      },
      pluck: (t, hz) => this.tone(ctx, out, { type: 'triangle', from: hz, start: t, dur: 0.32, gain: 0.03, attack: 0.004 }),
      bass: (t, hz, beats) => {
        this.tone(ctx, out, { type: 'sine', from: hz, start: t, dur: 0.35 + beats * 0.25, gain: 0.16, attack: 0.01 });
        this.tone(ctx, out, { type: 'triangle', from: hz, start: t, dur: 0.18, gain: 0.04, attack: 0.005 });
      },
      pad: (t, hzs, seconds) => {
        for (const hz of hzs) this.tone(ctx, out, { type: 'sine', from: hz / 2, start: t, dur: seconds * 1.05, gain: 0.022, attack: 0.4 });
      },
      brush: (t, accent) => this.noiseBurst(ctx, out, { start: t, dur: accent ? 0.12 : 0.07, gain: accent ? 0.03 : 0.018, filter: 'highpass', freq: 6000 }),
    };
  }

  // ---- voice-over clips ----------------------------------------------------------------------

  private loadClip(url: string): Promise<AudioBuffer | null> {
    const ctx = this.ctx;
    if (!ctx) return Promise.resolve(null);
    let clip = this.clips.get(url);
    if (!clip) {
      clip = fetch(url)
        .then((r) => (r.ok ? r.arrayBuffer() : Promise.reject(new Error(String(r.status)))))
        .then((data) => ctx.decodeAudioData(data))
        .catch(() => null);
      this.clips.set(url, clip);
    }
    return clip;
  }

  /** Warm the cache so a line starts without delay. */
  preloadLine(url: string): void {
    void this.loadClip(url);
  }

  /**
   * Speak one recorded line (interrupting any line still playing) and duck the music under it.
   * A missing or blocked file is silent — the speech bubble always shows the words.
   */
  /** Loudness of the current voice line, 0–1 (drives mouth shapes). */
  voiceLevel(): number {
    const a = this.voiceAnalyser;
    const buf = this.levelBuffer;
    if (!a || !buf || !this.voiceSource) return 0;
    a.getByteTimeDomainData(buf);
    let sum = 0;
    for (let i = 0; i < buf.length; i += 1) {
      const v = (buf[i]! - 128) / 128;
      sum += v * v;
    }
    return Math.min(1, Math.sqrt(sum / buf.length) * 3.2);
  }

  /**
   * `muffled`: the line is heard through a closed door (low-passed and a little quieter), e.g.
   * Willa inside the café at the end.
   */
  async playLine(url: string, rate = 1, speaker: string | null = null, muffled = false): Promise<boolean> {
    const ctx = this.ctx;
    const out = this.voiceBus;
    if (!ctx || !out || !this.settings.sound || !this.settings.voice) return false;
    this.stopVoice();
    const token = ++this.voiceToken;
    const buffer = await this.loadClip(url);
    if (!buffer || token !== this.voiceToken || ctx.state === 'closed') return false;
    const src = ctx.createBufferSource();
    src.buffer = buffer;
    src.playbackRate.value = rate;
    if (muffled) {
      const lowpass = ctx.createBiquadFilter();
      lowpass.type = 'lowpass';
      lowpass.frequency.value = 1100;
      lowpass.Q.value = 0.6;
      const level = ctx.createGain();
      level.gain.value = 0.85;
      src.connect(lowpass).connect(level).connect(out);
    } else {
      src.connect(out);
    }
    src.start();
    this.voiceSource = src;
    this.speaker = speaker;
    this.setDucked(true);
    // Resolves when the line ends or is interrupted, so lines can be chained.
    await new Promise<void>((resolve) => {
      this.voiceDone = resolve;
      src.onended = () => {
        if (this.voiceSource === src) {
          this.voiceSource = null;
          this.speaker = null;
          this.setDucked(false);
        }
        resolve();
      };
    });
    return token === this.voiceToken;
  }

  /** Play lines one after another; a new line or stopVoice() cancels the rest. */
  async playLines(items: ReadonlyArray<{ url: string; rate: number; speaker?: string | null }>): Promise<void> {
    for (const item of items) {
      const finished = await this.playLine(item.url, item.rate, item.speaker ?? null);
      if (!finished) return;
      await new Promise((r) => window.setTimeout(r, 180));
    }
  }

  stopVoice(): void {
    this.voiceToken += 1;
    const done = this.voiceDone;
    this.voiceDone = null;
    done?.();
    if (this.voiceSource) {
      try {
        this.voiceSource.stop();
      } catch {
        /* already stopped */
      }
      this.voiceSource = null;
      this.speaker = null;
      this.setDucked(false);
    }
  }

  pause(): void {
    void this.ctx?.suspend().catch(() => undefined);
  }

  resume(): void {
    void this.ctx?.resume().catch(() => undefined);
  }

  /** Stop all one-shot sounds and any voice line (Skip, scene change). Music keeps playing. */
  stopAll(): void {
    this.stopVoice();
    for (const node of this.live) {
      try {
        node.stop();
      } catch {
        /* already stopped */
      }
    }
    this.live.clear();
  }

  play(name: SfxName): void {
    const ctx = this.ctx;
    const out = this.sfxBus;
    if (!ctx || !out || !this.settings.sound || ctx.state !== 'running') return;
    try {
      SFX[name](this, ctx, out, ctx.currentTime + 0.01);
    } catch {
      /* a failed sound must never break play */
    }
  }

  /** A short voiced "blip" pattern so speech has character without recorded voice files. */
  voice(pitch: number, wave: OscillatorType, syllables = 3): void {
    const ctx = this.ctx;
    const out = this.voiceBus;
    if (!ctx || !out || !this.settings.sound || ctx.state !== 'running') return;
    let t = ctx.currentTime + 0.01;
    for (let i = 0; i < syllables; i += 1) {
      const f = pitch * (1 + (Math.sin(i * 2.3) * 0.18));
      this.tone(ctx, out, { type: wave, from: f, to: f * 0.92, start: t, dur: 0.09, gain: 0.07, attack: 0.01 });
      t += 0.11 + (i % 2) * 0.03;
    }
  }

  // ---- building blocks -----------------------------------------------------------------------

  track<T extends AudioScheduledSourceNode>(node: T): T {
    this.live.add(node);
    node.onended = () => this.live.delete(node);
    return node;
  }

  tone(
    ctx: Ctx,
    out: AudioNode,
    o: { type: OscillatorType; from: number; to?: number; start: number; dur: number; gain: number; attack?: number },
  ): void {
    const osc = this.track(ctx.createOscillator());
    const g = ctx.createGain();
    osc.type = o.type;
    osc.frequency.setValueAtTime(o.from, o.start);
    if (o.to) osc.frequency.exponentialRampToValueAtTime(Math.max(20, o.to), o.start + o.dur);
    g.gain.setValueAtTime(0.0001, o.start);
    g.gain.exponentialRampToValueAtTime(o.gain, o.start + (o.attack ?? 0.01));
    g.gain.exponentialRampToValueAtTime(0.0001, o.start + o.dur);
    osc.connect(g).connect(out);
    osc.start(o.start);
    osc.stop(o.start + o.dur + 0.05);
  }

  noiseBurst(
    ctx: Ctx,
    out: AudioNode,
    o: { start: number; dur: number; gain: number; filter: BiquadFilterType; freq: number; freqTo?: number; q?: number },
  ): void {
    if (!this.noise) return;
    const src = this.track(ctx.createBufferSource());
    src.buffer = this.noise;
    src.loop = true;
    const f = ctx.createBiquadFilter();
    f.type = o.filter;
    f.frequency.setValueAtTime(o.freq, o.start);
    if (o.freqTo) f.frequency.exponentialRampToValueAtTime(o.freqTo, o.start + o.dur);
    f.Q.value = o.q ?? 1;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, o.start);
    g.gain.exponentialRampToValueAtTime(o.gain, o.start + 0.02);
    g.gain.exponentialRampToValueAtTime(0.0001, o.start + o.dur);
    src.connect(f).connect(g).connect(out);
    src.start(o.start, Math.random());
    src.stop(o.start + o.dur + 0.05);
  }

  private makeNoise(ctx: Ctx): AudioBuffer {
    const buffer = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < data.length; i += 1) data[i] = Math.random() * 2 - 1;
    return buffer;
  }

  /** Quiet night ambience under the music: a soft looping wind. */
  private startAmbience(): void {
    const ctx = this.ctx;
    const bus = this.musicBus;
    if (!ctx || !bus || this.ambience || !this.noise) return;
    const wind = ctx.createBufferSource();
    wind.buffer = this.noise;
    wind.loop = true;
    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = 500;
    filter.Q.value = 0.6;
    const gain = ctx.createGain();
    gain.gain.value = 0.06;
    const lfo = ctx.createOscillator();
    const lfoGain = ctx.createGain();
    lfo.frequency.value = 0.07;
    lfoGain.gain.value = 0.035;
    lfo.connect(lfoGain).connect(gain.gain);
    wind.connect(filter).connect(gain).connect(bus);
    wind.start();
    lfo.start();
    this.ambience = {
      stop: () => {
        wind.stop();
        lfo.stop();
      },
    };
  }
}

/** Sound recipes. Each schedules short, quiet sounds starting at `t`. */
const SFX: Record<SfxName, (a: AudioEngine, ctx: Ctx, out: AudioNode, t: number) => void> = {
  tap: (a, ctx, out, t) => a.tone(ctx, out, { type: 'triangle', from: 660, to: 520, start: t, dur: 0.07, gain: 0.12 }),
  modeAdd: (a, ctx, out, t) => {
    a.tone(ctx, out, { type: 'triangle', from: 520, start: t, dur: 0.08, gain: 0.12 });
    a.tone(ctx, out, { type: 'triangle', from: 780, start: t + 0.06, dur: 0.1, gain: 0.1 });
  },
  modeRemove: (a, ctx, out, t) => {
    a.tone(ctx, out, { type: 'triangle', from: 780, start: t, dur: 0.08, gain: 0.12 });
    a.tone(ctx, out, { type: 'triangle', from: 520, start: t + 0.06, dur: 0.1, gain: 0.1 });
  },
  pour: (a, ctx, out, t) => {
    a.noiseBurst(ctx, out, { start: t, dur: 0.45, gain: 0.16, filter: 'bandpass', freq: 700, freqTo: 1400, q: 2 });
    for (let i = 0; i < 4; i += 1) a.tone(ctx, out, { type: 'sine', from: 300 + i * 70, to: 600 + i * 60, start: t + i * 0.09, dur: 0.07, gain: 0.07 });
  },
  scoop: (a, ctx, out, t) => {
    a.noiseBurst(ctx, out, { start: t, dur: 0.35, gain: 0.12, filter: 'bandpass', freq: 1500, freqTo: 600, q: 2 });
    a.tone(ctx, out, { type: 'sine', from: 700, to: 300, start: t, dur: 0.25, gain: 0.08 });
  },
  undo: (a, ctx, out, t) => a.tone(ctx, out, { type: 'sine', from: 500, to: 340, start: t, dur: 0.16, gain: 0.1 }),
  serve: (a, ctx, out, t) => a.noiseBurst(ctx, out, { start: t, dur: 0.3, gain: 0.1, filter: 'highpass', freq: 1800 }),
  gulp: (a, ctx, out, t) => {
    for (let i = 0; i < 3; i += 1) a.tone(ctx, out, { type: 'sine', from: 180, to: 90, start: t + i * 0.28, dur: 0.12, gain: 0.14 });
  },
  success: (a, ctx, out, t) => {
    [523.25, 659.25, 783.99, 1046.5].forEach((f, i) => a.tone(ctx, out, { type: 'triangle', from: f, start: t + i * 0.08, dur: 0.35, gain: 0.1 }));
  },
  mishap: (a, ctx, out, t) => {
    a.tone(ctx, out, { type: 'sine', from: 320, to: 140, start: t, dur: 0.35, gain: 0.14 });
    a.tone(ctx, out, { type: 'square', from: 160, to: 220, start: t + 0.25, dur: 0.18, gain: 0.04 });
  },
  coin: (a, ctx, out, t) => {
    [0, 0.09, 0.18].forEach((d) => {
      a.tone(ctx, out, { type: 'square', from: 988, start: t + d, dur: 0.06, gain: 0.05 });
      a.tone(ctx, out, { type: 'square', from: 1319, start: t + d + 0.05, dur: 0.12, gain: 0.05 });
    });
  },
  reject: (a, ctx, out, t) => a.tone(ctx, out, { type: 'square', from: 180, to: 150, start: t, dur: 0.12, gain: 0.05 }),
  footstep: (a, ctx, out, t) => a.noiseBurst(ctx, out, { start: t, dur: 0.09, gain: 0.08, filter: 'lowpass', freq: 380 }),
  // The joke: a big brass shop bell that makes only a tiny "ting-a-ling". A real bell timbre:
  // inharmonic partials (1, 2.76, 5.40, 8.93 × f) with fast attack and a short ring.
  // A clear little brass shop bell: three quick strikes that ring out (inharmonic partials
  // 1 · 2.76 · 5.40 · 8.93 with a gentle shimmer), loud enough to hear over the music.
  bellSqueak: (a, ctx, out, t) => {
    [0, 0.16, 0.3].forEach((delay, strike) => {
      const f = 1760 * (1 - strike * 0.012);
      const level = 0.16 * (1 - strike * 0.22);
      [[1, 1, 1.1], [2.76, 0.5, 0.7], [5.4, 0.28, 0.4], [8.93, 0.12, 0.22]].forEach(([ratio, gain, dur]) =>
        a.tone(ctx, out, { type: 'sine', from: f * ratio!, start: t + delay, dur: dur!, gain: level * gain!, attack: 0.002 }),
      );
      a.noiseBurst(ctx, out, { start: t + delay, dur: 0.03, gain: 0.05, filter: 'highpass', freq: 5000, freqTo: 6000, q: 0.7 });
    });
  },
  doorCreak: (a, ctx, out, t) => {
    const osc = a.track(ctx.createOscillator());
    osc.type = 'sawtooth';
    const lfo = a.track(ctx.createOscillator());
    const lfoGain = ctx.createGain();
    lfo.frequency.setValueAtTime(18, t);
    lfo.frequency.linearRampToValueAtTime(7, t + 2);
    lfoGain.gain.value = 40;
    lfo.connect(lfoGain).connect(osc.frequency);
    osc.frequency.setValueAtTime(240, t);
    osc.frequency.linearRampToValueAtTime(150, t + 1.1);
    osc.frequency.linearRampToValueAtTime(200, t + 2);
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.value = 900;
    bp.Q.value = 4;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(0.06, t + 0.2);
    g.gain.setValueAtTime(0.06, t + 1.7);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 2.1);
    osc.connect(bp).connect(g).connect(out);
    osc.start(t);
    lfo.start(t);
    osc.stop(t + 2.2);
    lfo.stop(t + 2.2);
  },
  hiccup: (a, ctx, out, t) => {
    a.tone(ctx, out, { type: 'sine', from: 500, to: 1100, start: t, dur: 0.1, gain: 0.14 });
    a.noiseBurst(ctx, out, { start: t + 0.05, dur: 0.25, gain: 0.08, filter: 'lowpass', freq: 900 });
  },
  pop: (a, ctx, out, t) => {
    a.tone(ctx, out, { type: 'sine', from: 900, to: 120, start: t, dur: 0.12, gain: 0.16 });
    a.tone(ctx, out, { type: 'triangle', from: 300, to: 600, start: t + 0.1, dur: 0.35, gain: 0.06 });
  },
  sparkle: (a, ctx, out, t) => {
    [1568, 2093, 2637, 3136].forEach((f, i) => a.tone(ctx, out, { type: 'sine', from: f, start: t + i * 0.06, dur: 0.25, gain: 0.04 }));
  },
  // Pouring (synced to PourFx): a 1.2 s liquid stream with glugs, a splash as it lands, a slurp
  // when a portion is drawn back out.
  pourStream: (a, ctx, out, t) => {
    a.noiseBurst(ctx, out, { start: t, dur: 1.2, gain: 0.07, filter: 'bandpass', freq: 1300, freqTo: 900, q: 1.2 });
    for (let i = 0; i < 8; i += 1) {
      const s = t + 0.05 + i * 0.145 + (i % 2) * 0.02;
      a.noiseBurst(ctx, out, { start: s, dur: 0.11, gain: 0.11, filter: 'bandpass', freq: 520 + (i % 3) * 90, freqTo: 380, q: 3 });
      a.tone(ctx, out, { type: 'sine', from: 260 + (i % 3) * 30, to: 170, start: s, dur: 0.09, gain: 0.07 });
    }
  },
  splash: (a, ctx, out, t) => {
    a.noiseBurst(ctx, out, { start: t, dur: 0.28, gain: 0.12, filter: 'highpass', freq: 1800, freqTo: 900, q: 0.8 });
    [880, 1320, 1760].forEach((f, i) => a.tone(ctx, out, { type: 'sine', from: f, to: f * 0.6, start: t + 0.03 + i * 0.05, dur: 0.12, gain: 0.04 }));
  },
  slurp: (a, ctx, out, t) => {
    a.noiseBurst(ctx, out, { start: t, dur: 0.9, gain: 0.1, filter: 'bandpass', freq: 400, freqTo: 1800, q: 2.5 });
    a.tone(ctx, out, { type: 'sine', from: 220, to: 660, start: t + 0.1, dur: 0.6, gain: 0.06 });
  },
  // Magic UI feedback: a soft two-note twinkle on taps, a tiny hover tick, a rising shimmer for a
  // correct potion, and a comic smoke puff for a mishap.
  twinkle: (a, ctx, out, t) => {
    const base = 1760 + Math.random() * 400;
    [1, 1.5].forEach((m, i) => a.tone(ctx, out, { type: 'sine', from: base * m, start: t + i * 0.05, dur: 0.18, gain: 0.03, attack: 0.002 }));
  },
  tick: (a, ctx, out, t) => a.tone(ctx, out, { type: 'sine', from: 2400, to: 2200, start: t, dur: 0.03, gain: 0.012, attack: 0.001 }),
  magicBurst: (a, ctx, out, t) => {
    [784, 988, 1175, 1568, 1976, 2349, 3136].forEach((f, i) => a.tone(ctx, out, { type: 'sine', from: f, start: t + i * 0.045, dur: 0.5, gain: 0.035 }));
    a.noiseBurst(ctx, out, { start: t, dur: 0.7, gain: 0.04, filter: 'highpass', freq: 3000, freqTo: 7000, q: 0.7 });
  },
  // A heavy wooden door shutting: a low thump and the latch clicking.
  doorShut: (a, ctx, out, t) => {
    a.tone(ctx, out, { type: 'sine', from: 120, to: 48, start: t, dur: 0.28, gain: 0.22, attack: 0.004 });
    a.noiseBurst(ctx, out, { start: t, dur: 0.14, gain: 0.12, filter: 'lowpass', freq: 520, freqTo: 160, q: 0.7 });
    a.noiseBurst(ctx, out, { start: t + 0.07, dur: 0.03, gain: 0.05, filter: 'highpass', freq: 2600, q: 0.8 });
  },
  // The shut door banging in its frame after the sneeze: wooden knocks, fading (in step with the
  // door's rattle in ending/acting.ts: it hits the frame every 0.25 s).
  doorRattle: (a, ctx, out, t) => {
    [0.16, 0.1, 0.06, 0.035].forEach((g, i) => {
      const s = t + i * 0.25;
      a.tone(ctx, out, { type: 'sine', from: 140 - i * 8, to: 62, start: s, dur: 0.12, gain: g, attack: 0.003 });
      a.noiseBurst(ctx, out, { start: s, dur: 0.08, gain: g * 0.7, filter: 'lowpass', freq: 900, freqTo: 220, q: 0.9 });
    });
  },
  puff: (a, ctx, out, t) => a.noiseBurst(ctx, out, { start: t, dur: 0.35, gain: 0.09, filter: 'lowpass', freq: 900, freqTo: 200, q: 0.8 }),
  whoosh: (a, ctx, out, t) => a.noiseBurst(ctx, out, { start: t, dur: 0.6, gain: 0.08, filter: 'bandpass', freq: 300, freqTo: 1600, q: 1.5 }),
  // Night life: quiet, distant and friendly (never a jump scare).
  batChirp: (a, ctx, out, t) => {
    [0, 0.11, 0.2].forEach((d, i) => a.tone(ctx, out, { type: 'sine', from: 5200 - i * 300, to: 3800, start: t + d, dur: 0.045, gain: 0.025 }));
  },
  crowCaw: (a, ctx, out, t) => {
    [0, 0.42].forEach((d) => {
      a.tone(ctx, out, { type: 'sawtooth', from: 520, to: 430, start: t + d, dur: 0.26, gain: 0.018, attack: 0.03 });
      a.noiseBurst(ctx, out, { start: t + d, dur: 0.24, gain: 0.02, filter: 'bandpass', freq: 1300, q: 3 });
    });
  },
  owlHoot: (a, ctx, out, t) => {
    a.tone(ctx, out, { type: 'sine', from: 392, to: 370, start: t, dur: 0.32, gain: 0.05, attack: 0.08 });
    a.tone(ctx, out, { type: 'sine', from: 392, to: 349, start: t + 0.45, dur: 0.55, gain: 0.05, attack: 0.1 });
  },
  windGust: (a, ctx, out, t) => a.noiseBurst(ctx, out, { start: t, dur: 2.4, gain: 0.035, filter: 'bandpass', freq: 380, freqTo: 900, q: 0.7 }),
};

/** One engine for the whole app. */
export const audio = new AudioEngine();
