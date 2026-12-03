import { describe, expect, it } from 'vitest';
import { PEOPLE_CLUSTER_TILES, peopleAnchors } from '../src/render/people';

describe('where the people are', () => {
  it('has no anchor when nobody is alive', () => {
    expect(peopleAnchors([])).toEqual([]);
    expect(peopleAnchors([{ x: 3, y: 4, alive: false }])).toEqual([]);
    // A body without a position is not a place.
    expect(peopleAnchors([{ x: Number.NaN, y: 4 }])).toEqual([]);
  });

  it('groups the living and lands the camera on one of them, not on empty ground', () => {
    const anchors = peopleAnchors([
      { x: 100, y: 100 },
      { x: 104, y: 98 },
      { x: 98, y: 103 },
    ]);
    expect(anchors).toHaveLength(1);
    expect(anchors[0].count).toBe(3);
    // The centroid is (100.7, 100.3); the anchor must be a body that stood there.
    expect(
      [
        { x: 100, y: 100 },
        { x: 104, y: 98 },
        { x: 98, y: 103 },
      ],
    ).toContainEqual({ x: anchors[0].x, y: anchors[0].y });
  });

  it('keeps two bands a long walk apart as two groups, most populated first', () => {
    const anchors = peopleAnchors([
      { x: 0, y: 0 },
      { x: 2, y: 1 },
      { x: 1000, y: 1000 },
      { x: 1002, y: 1003 },
      { x: 1005, y: 998 },
      { x: 1001, y: 1001 },
    ]);
    expect(anchors).toHaveLength(2);
    expect(anchors[0].count).toBe(4);
    expect(anchors[0].x).toBeGreaterThan(999);
    expect(anchors[1].count).toBe(2);
    expect(anchors[1].x).toBeLessThan(3);
  });

  it('does not turn a chain of people into one group across the map', () => {
    // Cells 0, 1 and 3 at R = 24: 0 and 1 touch, 3 does not touch 1 (cell 2 is
    // empty), so the walker at 80 is a group of their own instead of extending
    // the first one to the horizon.
    const anchors = peopleAnchors([
      { x: 0, y: 0 },
      { x: 40, y: 0 },
      { x: 80, y: 0 },
    ]);
    expect(anchors.map((a) => a.count)).toEqual([2, 1]);
    expect(anchors[1]).toEqual({ x: 80, y: 0, count: 1 });
  });

  it('is total and deterministic: equal groups are ordered by place', () => {
    const a = peopleAnchors([
      { x: 300, y: 300 },
      { x: 302, y: 300 },
      { x: 10, y: 10 },
      { x: 12, y: 10 },
    ]);
    expect(a.map((x) => x.count)).toEqual([2, 2]);
    expect(a[0].x).toBeLessThan(a[1].x);
    // The same bodies in another order give the same anchors.
    const b = peopleAnchors([
      { x: 12, y: 10 },
      { x: 10, y: 10 },
      { x: 302, y: 300 },
      { x: 300, y: 300 },
    ]);
    expect(b).toEqual(a);
  });

  it('reads the cluster radius from its argument, and falls back to the documented one', () => {
    const spread = [
      { x: 0, y: 0 },
      { x: 80, y: 0 },
    ];
    expect(PEOPLE_CLUSTER_TILES).toBe(24);
    expect(peopleAnchors(spread)).toHaveLength(2);
    expect(peopleAnchors(spread, 100)).toHaveLength(1);
    // A broken radius is the documented default, never a crash or a single group.
    expect(peopleAnchors(spread, 0)).toHaveLength(2);
    expect(peopleAnchors(spread, Number.NaN)).toHaveLength(2);
  });

  it('counts the living only, and a corpse does not pull the anchor', () => {
    const anchors = peopleAnchors([
      { x: 0, y: 0 },
      { x: 1, y: 0 },
      { x: 60, y: 60, alive: false },
    ]);
    expect(anchors).toHaveLength(1);
    expect(anchors[0].count).toBe(2);
  });
});
