import { describe, expect, it } from 'vitest';
import {
  BODY, BodyWorld, CLAIM, PRESS, bondOf, claimAt, claimAtPoint, claimCovers, claimId, claimOfCamp,
  closeClaim, findSpawn, newConflict, normalizeClaim, normalizeConflict, openClaims, openConflictBetween,
  overlapOf, wronged,
} from '../src/index';
import type { Conflict, ConflictOverlap } from '../src/index';

/**
 * Claims and grievances between places (S6, issue #12).
 *
 * What these tests pin:
 *
 * 1. a claim is the disc a held place answers for, with a lifetime — laid with
 *    the place, closed when the place is left, never a border or a law;
 * 2. the overlap of two claims is measured on the same ground the bodies read
 *    (`local`, `pickedHere`), so the world's account of how spent it is and a
 *    body's own feet cannot disagree;
 * 3. a grievance is a record of a take with a measured cause: its id is what it
 *    is, its resolution is the world's own reason (`quiet`, `exhausted`,
 *    `yielded`), and it round-trips through a snapshot;
 * 4. a wronged body resents the taker by the measured share and nothing else.
 */

const SEED = 1234;
const spawn = findSpawn(SEED);
const at = { x: Math.round(spawn.x), y: Math.round(spawn.y) };

/** A claim centred on a point: the helper the world uses, with its own radius. */
function claim(campId: string, x: number, y: number, since = 0) {
  return claimAt({ id: campId, x, y }, since);
}

/** A good pair of overlapping claims on the real spawn ground: workable overlap found. */
function overlapping(): { a: ReturnType<typeof claim>; b: ReturnType<typeof claim>; world: BodyWorld; overlap: ConflictOverlap } {
  const world = new BodyWorld(SEED);
  const a = claim('a', at.x, at.y, 0);
  // Try offsets around the first claim until the lens has a point a body could
  // actually gather on: the spawn is green, but a lake or a cliff may cut it.
  for (let dx = 8; dx <= 16; dx += 2) {
    for (const dy of [0, 4, -4, 8, -8]) {
      const b = claim('b', at.x + dx, at.y + dy, 0);
      const overlap = overlapOf(world, a, b);
      if (overlap.tiles > 0 && overlap.workable) return { a, b, world, overlap };
    }
  }
  throw new Error('no workable overlap near the spawn');
}

describe('a claim is the ground a held place answers for', () => {
  it('is laid around the place with the camp\'s own radius and a stable id', () => {
    const c = claim('k10:20:30', 10.4, 20.6, 900);
    expect(c.id).toBe(claimId('k10:20:30'));
    expect(c.id).toBe('claim:k10:20:30');
    expect(c.campId).toBe('k10:20:30');
    expect(c.x).toBe(10);
    expect(c.y).toBe(21);
    expect(c.radius).toBe(CLAIM.RADIUS_TILES);
    expect(c.since).toBe(900);
    expect(c.until).toBeNull();
  });

  it('covers the disc and nothing outside it', () => {
    const c = claim('a', 0, 0);
    expect(claimCovers(c, 0, 0)).toBe(true);
    expect(claimCovers(c, c.radius, 0)).toBe(true);
    expect(claimCovers(c, 0, -c.radius)).toBe(true);
    expect(claimCovers(c, c.radius + 1, 0)).toBe(false);
    expect(claimCovers(c, c.radius, c.radius)).toBe(false);
  });

  it('finds the nearest other claim covering a tile, ties to the smaller id, and skips its own', () => {
    const a = claim('a', 0, 0);
    const b = claim('b', 10, 0);
    const list = [a, b];
    // Nearer a: a wins.
    expect(claimAtPoint(list, 4, 0)?.campId).toBe('a');
    // Nearer b: b wins.
    expect(claimAtPoint(list, 7, 0)?.campId).toBe('b');
    // Exact tie: the smaller id.
    expect(claimAtPoint(list, 5, 0)?.campId).toBe('a');
    // The asker's own place is never the answer: on a shared tile the other one is.
    expect(claimAtPoint(list, 4, 0, 'a')?.campId).toBe('b');
    // Outside both: nothing.
    expect(claimAtPoint(list, 100, 100)).toBeNull();
  });

  it('is closed once, and a closed claim covers nothing', () => {
    const list = [claim('a', 0, 0)];
    const closed = closeClaim(list, 'a', 500);
    expect(closed?.until).toBe(500);
    expect(openClaims(list)).toHaveLength(0);
    expect(claimOfCamp(list, 'a')).toBeNull();
    expect(claimAtPoint(list, 0, 0)).toBeNull();
    expect(closeClaim(list, 'a', 600)).toBeNull();
    expect(list[0]!.until).toBe(500);
  });

  it('round-trips through a snapshot and drops a bad record instead of inventing one', () => {
    const c = claim('a', 3, 4, 50);
    expect(normalizeClaim(JSON.parse(JSON.stringify(c)))).toEqual(c);
    expect(normalizeClaim({ id: 'claim:x', campId: 'x', x: 1, y: 2, since: 3 })?.radius).toBe(CLAIM.RADIUS_TILES);
    expect(normalizeClaim(null)).toBeNull();
    expect(normalizeClaim({ id: 'claim:x', campId: 'x', x: 'no', y: 2, since: 3 })).toBeNull();
    expect(normalizeClaim({ id: 'claim:x', campId: 'x', x: Number.NaN, y: 2, since: 3 })).toBeNull();
    expect(normalizeClaim({ campId: 'x', x: 1, y: 2, since: 3 })).toBeNull();
    expect(normalizeClaim({ id: 'claim:x', x: 1, y: 2, since: 3 })).toBeNull();
  });
});

describe('the overlap of two claims is measured on the ground the bodies read', () => {
  it('finds tiles both claims cover and a point a body could work', () => {
    const { a, b, overlap } = overlapping();
    expect(overlap.tiles).toBeGreaterThan(0);
    expect(overlap.workable).not.toBeNull();
    // The measured centre sits on the sampled tiles inside both discs.
    expect(claimCovers(a, overlap.x, overlap.y)).toBe(true);
    expect(claimCovers(b, overlap.x, overlap.y)).toBe(true);
    // And the workable point is a point the body's own rule accepts.
    const p = overlap.workable!;
    expect(claimCovers(a, p.x, p.y)).toBe(true);
    expect(claimCovers(b, p.x, p.y)).toBe(true);
    expect(overlap.picked).toBe(0);
  });

  it('reads the same picks a body\'s feet read', () => {
    const { a, b, world, overlap } = overlapping();
    const p = overlap.workable!;
    world.now = 10;
    world.takeFrom(p.x, p.y, 10, 'b');
    expect(world.pickedHere(p.x, p.y)).toBeGreaterThan(0);
    expect(overlapOf(world, a, b).picked).toBeGreaterThan(0);
  });

  it('reports no overlap for two places whose ground is apart', () => {
    const world = new BodyWorld(SEED);
    const a = claim('a', at.x, at.y);
    const far = claim('b', at.x + 100, at.y + 100);
    const overlap = overlapOf(world, a, far);
    expect(overlap.tiles).toBe(0);
    expect(overlap.workable).toBeNull();
  });

  it('reads whether a tile stands in another place\'s claim through the body layer', () => {
    const { a, b, world, overlap } = overlapping();
    world.setClaims([a, b]);
    const p = overlap.workable!;
    // The place whose own claim is nearer is told the other claim covers the tile.
    const own = (claimAtPoint([a, b], p.x, p.y, null)?.campId) ?? 'a';
    const other = own === 'a' ? 'b' : 'a';
    expect(world.claimOfOther(own, p.x, p.y)?.campId).toBe(other);
    // Without any claim handed in, no tile belongs to anybody.
    world.setClaims([]);
    expect(world.claimOfOther(own, p.x, p.y)).toBeNull();
  });
});

describe('a grievance is an occasion with a measured cause', () => {
  it('is named by what it is and begins on the minute of the first take', () => {
    const { a, b, overlap } = overlapping();
    const c = newConflict('a', 'b', a, b, overlap, 100);
    expect(c.id).toBe('g:a>b:100');
    expect(c.a).toBe('a');
    expect(c.b).toBe('b');
    expect(c.claimA).toBe(a.id);
    expect(c.claimB).toBe(b.id);
    expect(c.since).toBe(100);
    expect(c.until).toBeNull();
    expect(c.pressesA).toBe(0);
    expect(c.pressesB).toBe(0);
    expect(c.lossA).toBe(0);
    expect(c.lossB).toBe(0);
    expect(c.involved).toEqual([]);
    expect(c.resolved).toBeNull();
    // A new grievance sends a worker on its first regard, not after a cadence.
    expect(c.sentAt).toBe(100 - PRESS.SEND_EVERY_MINUTES);
  });

  it('is found in either role while open, and never after it ended', () => {
    const { a, b, overlap } = overlapping();
    const c = newConflict('a', 'b', a, b, overlap, 100);
    const list: Conflict[] = [c];
    expect(openConflictBetween(list, 'a', 'b')).toBe(c);
    expect(openConflictBetween(list, 'b', 'a')).toBe(c);
    expect(openConflictBetween(list, 'a', 'c')).toBeNull();
    c.until = 500;
    expect(openConflictBetween(list, 'a', 'b')).toBeNull();
  });

  it('round-trips through a snapshot, with its ending, and drops a bad record', () => {
    const { a, b, overlap } = overlapping();
    const c = newConflict('a', 'b', a, b, overlap, 100);
    c.pressesB = 2;
    c.lossA = 420;
    c.involved.push('body-1');
    expect(normalizeConflict(JSON.parse(JSON.stringify(c)))).toEqual(c);
    c.until = 900;
    c.resolved = { kind: 'exhausted', at: 900, by: null };
    expect(normalizeConflict(JSON.parse(JSON.stringify(c)))).toEqual(c);
    expect(normalizeConflict(null)).toBeNull();
    expect(normalizeConflict({ id: 'g', a: 'a' })).toBeNull();
    expect(normalizeConflict({ id: 'g', a: 'a', b: 'b', since: 'no' })).toBeNull();
  });
});

describe('a body wronged by a measured take resents the taker by that share', () => {
  it('moves resentment and trust, and nothing else', () => {
    const actor = { bonds: {} as Record<string, ReturnType<typeof bondOf>> };
    const bond = bondOf(actor, 'taker', 0);
    bond.trust = 0.8;
    bond.fear = 0.3;
    bond.affection = 0.6;
    wronged(actor, 'taker', 0.5, 10);
    expect(bond.resentment).toBeCloseTo(PRESS.WRONG_RESENTMENT * 0.5, 6);
    expect(bond.trust).toBeCloseTo(0.8 * (1 - 0.5 * PRESS.WRONG_TRUST), 6);
    expect(bond.fear).toBe(0.3);
    expect(bond.affection).toBe(0.6);
    expect(bond.lastAt).toBe(10);
  });

  it('clamps the share, and a zero share is no wrong at all', () => {
    const a = { bonds: {} as Record<string, ReturnType<typeof bondOf>> };
    const half = bondOf(a, 'x', 0);
    wronged(a, 'x', 0, 5);
    expect(half.resentment).toBe(0);
    wronged(a, 'x', 2, 5);
    expect(half.resentment).toBeCloseTo(PRESS.WRONG_RESENTMENT, 6);
    // A dead bond is not reopened by a living wrong.
    const b = { bonds: {} as Record<string, ReturnType<typeof bondOf>> };
    const dead = bondOf(b, 'gone', 0);
    dead.dead = true;
    wronged(b, 'gone', 1, 5);
    expect(dead.resentment).toBe(0);
  });

  it('uses the body layer\'s own thresholds, never a cultural number', () => {
    expect(PRESS.WRONG_RESENTMENT).toBeGreaterThan(0);
    expect(PRESS.WRONG_RESENTMENT).toBeLessThanOrEqual(BODY.BOND_BLOCK_RESENTMENT);
    expect(PRESS.WRONG_TRUST).toBeGreaterThan(0);
    expect(PRESS.WRONG_TRUST).toBeLessThanOrEqual(1);
    expect(PRESS.SPENT_PICKED).toBeGreaterThan(0);
    expect(PRESS.QUIET_MINUTES).toBeGreaterThan(PRESS.REGARD_MINUTES);
  });
});
