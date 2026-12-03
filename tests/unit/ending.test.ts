import { describe, expect, it } from 'vitest';
import voiceManifest from '../../public/assets/audio/vo/manifest.json';
import { BEATS, DOZER, ENDING_CUES, ENDING_LINES, MONSTER_SPOTS, SHOTS, TURN_STAGGER, WILLA_GONE, WILLA_STANDS } from '../../src/content/ending';
import type { CustomerId } from '../../src/game/types';
import { doorOpen, leaving, monsterAct, tagShows, willaAct } from '../../src/scenes/ending/acting';
import { irisLayout } from '../../src/scenes/ending/irisLayout';
import { VOICE_CAST, speakable } from '../../src/content/voice';
import { estimateWordTimes } from '../../src/audio/wordTiming';
import type { SpeechSpans } from '../../src/audio/wordTiming';

/**
 * The closing cutscene's story, checked on the pure acting functions (no renderer): every moment
 * is a function of time, so a Skip or a pause can never leave the door, the tag or the cast in a
 * wrong state.
 */
const IDS = Object.keys(MONSTER_SPOTS) as CustomerId[];

describe('ending: the door tag gag', () => {
  it('reads OPEN while the café is open, turns to CLOSED once and stays CLOSED (the sneeze only shakes it)', () => {
    expect(tagShows(0)).toBe('OPEN');
    expect(tagShows(BEATS.doorShut[1])).toBe('OPEN');
    for (let t = BEATS.tagClosed + 0.6; t < BEATS.endCard + 5; t += 0.05) expect(tagShows(t)).toBe('CLOSED');
    expect(tagShows(BEATS.endCard + 600)).toBe('CLOSED');
  });

  it('the door opens for Willa and is shut (at rest) for the tag close-up and the end card', () => {
    expect(doorOpen(0)).toBe(0);
    expect(doorOpen(BEATS.doorOpen[1] + 1)).toBeCloseTo(1);
    expect(doorOpen(BEATS.doorShut[1] + 0.5)).toBe(0);
    expect(doorOpen(BEATS.endCard)).toBe(0);
  });
});

describe('ending: Willa', () => {
  it('steps out onto the doorstep, says goodbye there, and is inside before the door shuts', () => {
    expect(willaAct(1).visible).toBe(false);
    const goodbye = willaAct(20);
    expect(goodbye.visible).toBe(true);
    expect([goodbye.x, goodbye.y, goodbye.z]).toEqual([...WILLA_STANDS]);
    expect(goodbye.faceZ).toBe(1); // facing the customers (and the player in the front shots)
    expect(willaAct(32.5).faceZ).toBe(-1); // walking back in: her back view
    expect(willaAct(WILLA_GONE + 0.01).visible).toBe(false);
    expect(WILLA_GONE).toBeLessThanOrEqual(BEATS.doorShut[0]);
  });

  it('waves goodbye while the customers leave', () => {
    expect(willaAct(24).pose).toBe('wave');
  });
});

describe('ending: the customers', () => {
  it('face Willa while she talks, then walk home down the path', () => {
    for (const id of IDS) {
      const before = monsterAct(id, 10);
      const [sx, sz] = MONSTER_SPOTS[id];
      const toWilla = [WILLA_STANDS[0] - sx, WILLA_STANDS[2] - sz];
      expect(before.faceX * toWilla[0]! + before.faceZ * toWilla[1]!).toBeGreaterThan(0);
      const after = monsterAct(id, leaving(id).at + 4);
      expect(after.motion).toBe('walk');
      expect(after.faceZ).toBe(1);
      expect(after.z).toBeGreaterThan(sz + 2);
    }
  });

  it('every customer has left before the bedtime shot; the dozer wakes and turns last, in step', () => {
    const bedtime = SHOTS.find((s) => s.name === 'front-bedtime')!.from;
    for (const id of IDS) expect(leaving(id).at).toBeLessThan(bedtime);
    const others = Math.max(...IDS.filter((id) => id !== DOZER).map((id) => leaving(id).at));
    // He turns on the next beat of the group's turning — not seconds later.
    expect(leaving(DOZER).at - others).toBeGreaterThan(0);
    expect(leaving(DOZER).at - others).toBeLessThanOrEqual(TURN_STAGGER + 0.05);
    expect(BEATS.zuzuWakes).toBeLessThan(leaving(DOZER).at);
    expect(monsterAct(DOZER, BEATS.zuzuDozes + 1).pose).toBe('oops');
    // His happy painting is a sideways dash: never used for a standing cheer or the wake-up.
    for (let t = 0; t < bedtime; t += 0.05) expect(monsterAct(DOZER, t).pose).not.toBe('happy');
  });
});

describe('ending: timeline', () => {
  it('voice lines never overlap and all finish before the iris', () => {
    const lines = [...ENDING_LINES].sort((a, b) => a.at - b.at);
    lines.forEach((line, i) => {
      const next = lines[i + 1];
      if (next) expect(line.at + line.for).toBeLessThanOrEqual(next.at);
      expect(line.at + line.for).toBeLessThan(BEATS.iris);
    });
  });

  it('every line has a voice clip, and its slot fits the clip', () => {
    const manifest = voiceManifest as Record<string, { duration: number }>;
    for (const line of ENDING_LINES) {
      const clip = manifest[line.id];
      expect(clip, line.id).toBeDefined();
      expect(clip!.duration / VOICE_CAST[line.speaker].rate).toBeLessThanOrEqual(line.for + 0.15);
    }
  });

  it('the sneeze hits on the "achoo" the voice says, and the door only rattles, never opens', () => {
    const line = ENDING_LINES.find((l) => l.id === 'end-sneeze')!;
    const clip = (voiceManifest as unknown as Record<string, { text: string; speech: SpeechSpans }>)[line.id]!;
    const words = estimateWordTimes(clip.text, clip.text, clip.speech, speakable)!;
    const achoo = line.at + words[words.length - 1]!;
    // On its "choo" — not after the voice has finished (it used to hit 0.6 s after the word).
    expect(BEATS.sneeze).toBeGreaterThanOrEqual(achoo);
    expect(BEATS.sneeze).toBeLessThanOrEqual(achoo + 0.4);
    for (let t = BEATS.sneeze; t < BEATS.sneeze + 2; t += 0.01) {
      expect(doorOpen(t)).toBeGreaterThanOrEqual(0);
      expect(doorOpen(t)).toBeLessThan(0.08);
    }
  });

  it('shots and cues run in order inside the cutscene', () => {
    SHOTS.forEach((shot, i) => {
      if (i > 0) expect(shot.from).toBeGreaterThan(SHOTS[i - 1]!.from);
      shot.keys.forEach((key, k) => k > 0 && expect(key.t).toBeGreaterThan(shot.keys[k - 1]!.t));
    });
    for (const cue of ENDING_CUES) expect(cue.t).toBeLessThan(BEATS.endCard);
    expect(BEATS.iris).toBeLessThan(BEATS.endCard);
  });
});

describe('ending: iris layout', () => {
  it('keeps the circle on screen and clear of the card', () => {
    for (const [w, h] of [[1440, 900], [1280, 720], [1024, 768], [768, 1024], [390, 844], [844, 390]] as const) {
      const iris = irisLayout(w, h);
      const r = iris.d / 2;
      expect(iris.x * w - r).toBeGreaterThanOrEqual(0);
      expect(iris.x * w + r).toBeLessThanOrEqual(w);
      expect(iris.y * h - r).toBeGreaterThanOrEqual(0);
      // Stacked layouts leave the bottom ~third for the card; side layouts the right half.
      if (iris.side) expect(iris.x * w + r).toBeLessThanOrEqual(w * 0.55);
      else expect(iris.y * h + r).toBeLessThanOrEqual(h * 0.66);
    }
  });
});
