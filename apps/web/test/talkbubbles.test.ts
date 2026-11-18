import { describe, expect, it } from 'vitest';
import { TALK } from '@ais/world';
import { placeBubbles, planTalkBubbles, type TalkViewLike } from '../src/ui/talkBubbles';

/**
 * What a screen is allowed to draw of an exchange between two inhabitants.
 *
 * The properties a player can check by looking at the map, and that this test
 * holds the code to: close enough or no words at all, one line after the other
 * instead of a block, never the same line twice, and — the one a photograph found
 * and the tests had not thought of — two people talking never speak in the same
 * place on the screen.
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

describe('two people talking do not speak in the same place on the screen', () => {
  /** A bubble as the layer measures it: 140 × 34, its foot ten pixels over the head. */
  const box = (key: string, x: number, top: number, at: number) => ({ key, left: x, top, w: 140, h: 34, at });

  it('stacks the two lines of an exchange instead of covering one with the other', () => {
    // The two speakers stand a tile apart, so both bubbles want the same patch.
    const placed = placeBubbles([box('a', 300, 300, 0), box('b', 360, 300, 1)], { w: 1440, h: 900 });
    const a = placed.find((p) => p.key === 'a')!;
    const b = placed.find((p) => p.key === 'b')!;
    // The answer keeps its own head; the line it answers is lifted above it,
    // because a stack has to read in the order the words were said.
    expect(b.moved).toBe(false);
    expect(b.top).toBe(300);
    expect(a.moved).toBe(true);
    expect(a.top).toBe(300 - 34 - 6);
    // And they really do not touch: the whole height of a bubble is between them.
    expect(a.top + a.h).toBeLessThanOrEqual(b.top);
  });

  it('leaves alone two bubbles that do not meet', () => {
    const placed = placeBubbles([box('a', 200, 300, 0), box('b', 900, 400, 1)], { w: 1440, h: 900 });
    expect(placed.every((p) => !p.moved)).toBe(true);
    expect(placed.map((p) => p.top).sort()).toEqual([300, 400]);
  });

  it('keeps a bubble on the screen at the edges, and never above the top', () => {
    // Half a bubble over the left border, and a stack that has nowhere left to go.
    const placed = placeBubbles(
      [box('edge', 10, 30, 0), box('under', 40, 30, 1), box('top', 40, 30, 2)],
      { w: 1440, h: 900 },
    );
    const edge = placed.find((p) => p.key === 'edge')!;
    expect(edge.left).toBe(70 + 6);
    for (const spot of placed) expect(spot.top).toBeGreaterThanOrEqual(4);
    // No bubble leaves the viewport to make room for another.
    for (const spot of placed) expect(spot.left - spot.w / 2).toBeGreaterThanOrEqual(0);
  });
});
