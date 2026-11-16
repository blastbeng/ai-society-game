/**
 * The world can lose everybody.
 *
 * A band that dies out is not a game over: the world goes on — the weather, the
 * water, the ground and the chronicle do not need anybody watching them — and the
 * two ways out are acts, not screens. What this module owns is the *rule* that
 * says the world is empty, and which of the two acts it may be answered with.
 *
 * It is a pure function over the state the server sent, so it is testable without
 * a browser, a map or a band, and so that the window cannot disagree with the
 * header: both read `alive` out of the same body list.
 */

/** As much of a body as this rule needs. */
export interface BodyLife {
  alive: boolean;
}

export interface Extinction {
  /** True only when there were bodies and none of them is breathing. */
  extinct: boolean;
  /** Bodies still breathing. */
  alive: number;
  /** Bodies lying where they fell. */
  dead: number;
}

/**
 * Whether a world has lost its last body.
 *
 * A world that has *never* had bodies is not extinct — it is a world whose band
 * has not arrived yet — so an empty list answers false. This is the difference
 * between "everybody died" and "nothing has been born", and a prompt that
 * confused the two would offer a band to a world that already has one waiting.
 */
export function extinctionOf(bodies: readonly BodyLife[] | undefined): Extinction {
  if (!bodies || bodies.length === 0) return { extinct: false, alive: 0, dead: 0 };
  let alive = 0;
  for (const b of bodies) if (b.alive) alive++;
  const dead = bodies.length - alive;
  return { extinct: alive === 0, alive, dead };
}

/**
 * The two ways out of an empty world, in the order a person would weigh them.
 *
 * `arrive` keeps the world: the seed, the ground, the water, the weather, the
 * records and the chronicle are untouched, and a band walks in on the day the
 * world has reached — a physical act any account with access may take.
 * `reset` throws the world away and begins another under the same name; it is the
 * owner's and the site administrator's, exactly like the reset in the Admin
 * drawer, and a viewer is told so instead of being offered a button that will be
 * refused.
 */
export type WayOut = 'arrive' | 'reset';

export interface WaysOut {
  arrive: boolean;
  reset: boolean;
}

export function waysOut(extinct: boolean, canReset: boolean): WaysOut {
  return { arrive: extinct, reset: extinct && canReset };
}
