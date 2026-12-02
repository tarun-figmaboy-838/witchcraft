import { describe, expect, it } from 'vitest';
import voiceManifest from '../../public/assets/audio/vo/manifest.json';
import { PART_A_EVENTS, PART_B_LINES } from '../../src/content/intro';
import { ORDERS } from '../../src/content/orders';
import { VOICE_CAST, VOICE_LINES, madeVoiceId, tipVoiceId } from '../../src/content/voice';
import { applyPortion, currentUnits } from '../../src/game/rules';
import type { OrderDefinition, PortionAction } from '../../src/game/types';

/**
 * The voice-over says exactly the words on screen: every clip was built from the current text,
 * every line the game can show while speaking has its clip, and timed lines fit their slots.
 */
const manifest = voiceManifest as Record<string, { duration: number; text: string; speaker: string }>;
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
