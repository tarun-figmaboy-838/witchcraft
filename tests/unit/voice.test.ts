import { describe, expect, it } from 'vitest';
import voiceManifest from '../../public/assets/audio/vo/manifest.json';
import { PART_A_EVENTS, PART_B_LINES } from '../../src/content/intro';
import { ORDERS } from '../../src/content/orders';
import { VOICE_CAST, VOICE_LINES, madeVoiceId, speakable, tipVoiceId } from '../../src/content/voice';
import { estimateWordTimes } from '../../src/audio/wordTiming';
import type { SpeechSpans } from '../../src/audio/wordTiming';
import { ORDER_REQUESTS } from '../../src/content/dialogue';
import { applyPortion, currentUnits } from '../../src/game/rules';
import type { OrderDefinition, PortionAction } from '../../src/game/types';

/**
 * The voice-over says exactly the words on screen: every clip was built from the current text,
 * every line the game can show while speaking has its clip, and timed lines fit their slots.
 */
// JSON imports type the speech spans as number[][]; they are [start, end] pairs.
const manifest = voiceManifest as unknown as Record<string, { duration: number; text: string; speaker: string; speech?: SpeechSpans }>;
const ids = new Set(VOICE_LINES.map((l) => l.id));
const clipSeconds = (id: string) => manifest[id]!.duration / VOICE_CAST[manifest[id]!.speaker as keyof typeof VOICE_CAST].rate;

/** Every amount reachable by legal play (each card once, add or remove, any order). */
function reachable(order: OrderDefinition): Set<number> {
  const found = new Set<number>();
  const visit = (history: readonly PortionAction[]) => {
    if (history.length > 0) found.add(currentUnits(order, history));
    for (const card of order.cards) {
      for (const op of ['add', 'remove'] as const) {
        const res = applyPortion(order, history, op, card.id);
        if (res.ok) visit(res.history);
      }
    }
  };
  visit([]);
  return found;
}

describe('voice-over matches the text', () => {
  it('every voiced line has a clip built from exactly its on-screen words', () => {
    for (const line of VOICE_LINES) {
      expect(manifest[line.id], `${line.id} has no clip`).toBeDefined();
      expect(manifest[line.id]!.text, line.id).toBe(line.text);
    }
  });

  it('there are no clips for lines that no longer exist', () => {
    expect(Object.keys(manifest).filter((id) => !ids.has(id))).toEqual([]);
  });

  it('the intro gives every line time to finish (a new line would cut it off)', () => {
    PART_B_LINES.forEach((line, i) => expect(clipSeconds(`intro-${i}`), `intro-${i}`).toBeLessThanOrEqual(line.for + 0.02));
    let n = 0;
    for (const e of PART_A_EVENTS) {
      if (!e.caption || e.caption.startsWith('[')) continue;
      expect(clipSeconds(`nar-${n}`), `nar-${n}`).toBeLessThanOrEqual(e.captionFor ?? 2);
      n += 1;
    }
  });

  it('every wrong serve and every hint the bar can show has its clip', () => {
    ORDERS.forEach((order, i) => {
      expect(ids.has(`want-${order.customerId}`)).toBe(true);
      for (const units of reachable(order)) {
        if (units !== order.targetUnits) expect(ids.has(madeVoiceId(units, order.denominator)), `${order.id} made ${units}`).toBe(true);
      }
      for (const card of order.cards) {
        for (const op of ['add', 'remove'] as const) {
          const tip = tipVoiceId({ kind: 'step', step: { cardId: card.id, op } }, order, i);
          expect(tip && ids.has(tip), `${order.id} ${op} ${card.id}`).toBe(true);
        }
      }
      expect(ids.has(tipVoiceId({ kind: 'undo' }, order, i)!)).toBe(true);
    });
    expect(ids.has(tipVoiceId({ kind: 'serve' }, ORDERS[0]!, 0)!)).toBe(true);
  });
});

describe('words appear when the voice says them', () => {
  it('every voiced line has measured speech, and its words come in order inside the clip', () => {
    for (const line of VOICE_LINES) {
      const clip = manifest[line.id]!;
      expect(clip.speech?.length, `${line.id} has no speech timing`).toBeGreaterThan(0);
      const times = estimateWordTimes(line.text, line.text, clip.speech!, speakable)!;
      expect(times.length).toBe(line.text.trim().split(/\s+/).length);
      times.forEach((t, i) => {
        expect(t).toBeGreaterThanOrEqual(0);
        expect(t).toBeLessThan(clip.duration);
        if (i > 0) expect(t).toBeGreaterThanOrEqual(times[i - 1]!);
      });
    }
  });

  it('a new sentence starts when the voice starts it again after a pause', () => {
    // "Achoo! Quick practice…": the voice pauses after "Achoo!" and resumes for "Quick".
    const clip = manifest['tut-0']!;
    const times = estimateWordTimes(clip.text, clip.text, clip.speech!, speakable)!;
    expect(clip.speech!.length).toBeGreaterThan(1);
    expect(times[1]).toBeCloseTo(clip.speech![1]![0] - 0.06, 2);
    expect(times[1]).toBeLessThan(1.2); // the old even pacing showed it at 1.55 s
  });

  it('a request bubble’s words wait for the amount the voice says first', () => {
    const clip = manifest['nibbles-request']!;
    const shown = ORDER_REQUESTS.nibbles.text; // "of Bat-Flap Potion, please? …" (the amount is a chip)
    const times = estimateWordTimes(clip.text, shown, clip.speech!, speakable)!;
    expect(times[0]).toBeGreaterThan(0.7); // after "five eighths of a cup"
    expect(times[times.length - 1]).toBeLessThan(clip.duration);
  });
});

