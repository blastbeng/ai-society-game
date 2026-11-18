import { describe, expect, it } from 'vitest';
import { TALK } from '@ais/world';
import { planTalkBubbles, type TalkViewLike } from '../src/ui/talkBubbles';

/**
 * What a screen is allowed to draw of an exchange between two inhabitants.
 *
 * The three properties a player can check by looking at the map, and that this
 * test holds the code to: close enough or no words at all, one line after the
 * other instead of a block, and never the same line twice.
 */

const GAP = 2_400;

function talk(over: Partial<TalkViewLike> = {}): TalkViewLike {
  return {
    id: 'talk:a~b~500',
    a: 'a',
    b: 'b',
    x: 100,
    y: 100,
    via: 'network',
    lines: [
      { who: 'a', text: 'Hai ancora acqua?' },
      { who: 'b', text: 'Poca, andiamo al fiume.' },
    ],
    ...over,
  };
}

describe('a conversation is heard only from close by', () => {
  it('draws the words of an exchange the camera is inside', () => {
    const seen = new Set<string>();
    const planned = planTalkBubbles(talk(), { x: 100, y: 100 }, seen, GAP);
    expect(planned).toHaveLength(2);
    expect(planned[0]).toMatchObject({ bodyId: 'a', text: 'Hai ancora acqua?', delayMs: 0 });
    expect(planned[1]).toMatchObject({ bodyId: 'b', delayMs: GAP });
  });

  it('draws nothing beyond the radius of a voice, and keeps the exchange unseen', () => {
    const seen = new Set<string>();
    const far = { x: 100 + TALK.READ_TILES + 1, y: 100 };
    expect(planTalkBubbles(talk(), far, seen, GAP)).toEqual([]);
    // Not marked as said: a player who walks toward it while it still holds does
    // hear it.
    expect(seen.has('talk:a~b~500')).toBe(false);
    expect(planTalkBubbles(talk(), { x: 100 + TALK.READ_TILES, y: 100 }, seen, GAP)).toHaveLength(2);
  });

  it('draws nothing when there is no camera yet', () => {
    const seen = new Set<string>();
    expect(planTalkBubbles(talk(), null, seen, GAP)).toEqual([]);
    expect(seen.size).toBe(0);
  });
});

describe('the lines are released one at a time', () => {
  it('staggers the turns, each from the body that says it', () => {
    const planned = planTalkBubbles(talk({
      lines: [
        { who: 'a', text: 'one' },
        { who: 'b', text: 'two' },
        { who: 'a', text: 'three' },
      ],
    }), { x: 100, y: 100 }, new Set(), GAP);
    expect(planned.map((line) => line.delayMs)).toEqual([0, GAP, 2 * GAP]);
    expect(planned.map((line) => line.bodyId)).toEqual(['a', 'b', 'a']);
  });

  it('says an exchange once, however many times it is handed over', () => {
    const seen = new Set<string>();
    expect(planTalkBubbles(talk(), { x: 100, y: 100 }, seen, GAP)).toHaveLength(2);
    // The same conversation travels with every tick while it holds.
    expect(planTalkBubbles(talk(), { x: 100, y: 100 }, seen, GAP)).toEqual([]);
  });

  it('says nothing when the words have not arrived or the lines are empty', () => {
    const seen = new Set<string>();
    expect(planTalkBubbles(talk({ lines: [] }), { x: 100, y: 100 }, seen, GAP)).toEqual([]);
    expect(planTalkBubbles(talk({ lines: [{ who: 'a', text: '' }] }), { x: 100, y: 100 }, seen, GAP)).toEqual([]);
  });
});
