import { describe, expect, it } from 'vitest';
import { extinctionOf, waysOut } from '../src/ui/extinct';

/**
 * When a world has lost everybody.
 *
 * The rule is one function over the body list the server sent, so the window, the
 * header and the test cannot disagree about it. Three states look alike and must
 * not be confused: a world whose band has not arrived (no bodies at all), a world
 * with people (not extinct), and a world whose last body has died.
 */
describe('an empty world is one where everybody died', () => {
  it('is not extinct before anybody has lived in it', () => {
    // No bodies is a world waiting for its band, not a world that lost one: the
    // prompt must never offer people to a world that already has them coming.
    expect(extinctionOf(undefined)).toEqual({ extinct: false, alive: 0, dead: 0 });
    expect(extinctionOf([])).toEqual({ extinct: false, alive: 0, dead: 0 });
  });

  it('is not extinct while a single body breathes', () => {
    const one = extinctionOf([{ alive: true }, { alive: false }, { alive: false }]);
    expect(one.extinct).toBe(false);
    expect(one.alive).toBe(1);
    expect(one.dead).toBe(2);
  });

  it('is extinct when every body lies where it fell, and counts them', () => {
    const all = extinctionOf([{ alive: false }, { alive: false }, { alive: false }]);
    expect(all).toEqual({ extinct: true, alive: 0, dead: 3 });
  });

  it('offers the world\'s reset only to the world\'s own hand', () => {
    // An arrival is a physical act on a world that is here: any account may take
    // it. Beginning another world is the owner's, exactly like the Admin reset.
    expect(waysOut(true, true)).toEqual({ arrive: true, reset: true });
    expect(waysOut(true, false)).toEqual({ arrive: true, reset: false });
    // Neither is offered while the world has people: they are ways out of an
    // empty world, not rewards.
    expect(waysOut(false, true)).toEqual({ arrive: false, reset: false });
    expect(waysOut(false, false)).toEqual({ arrive: false, reset: false });
  });
});
