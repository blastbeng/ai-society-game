import { clamp } from './noise';
import { STORE, WORLD } from './params';

/**
 * What the air takes back from what a body has kept (S6, issue #11).
 *
 * A store beside a body is matter, and matter in the open is never held: the
 * warmth of the air lets mould, insects and the plant itself eat what a person
 * laid down. This module is the **one** formula of that loss — the spoilage the
 * step charges, the column the sheet prints and the metric a measurement reads
 * all come from here, because three formulas would be three different worlds: a
 * sheet saying a bundle is sound while the step rots it under the body.
 *
 * The law is the same shape as every other biological rate in the world: at the
 * reference temperature the air takes `STORE.SPOIL_PER_DAY` of what is kept in a
 * day, and that share doubles every `STORE.SPOIL_Q10` degrees. It is not a
 * catalogue of foods — there are no foods, only the handful the ground gave —
 * and it is not a script: it is read from the same air the body already feels
 * (`BodyEnvironment.airC`), so a store kept through a frost lasts and a store
 * kept through a heat wave does not. Freezing nearly stops it (the Q10 law runs
 * the other way as the air falls), and no temperature makes it negative or
 * total: the share is clamped into [0,1].
 *
 * It is a pure function of the air: no wall clock, no seed, no state. The state
 * a loss produces is written by the caller (`Body.storeSpoiledKcal`), which is
 * what makes the cost measurable and the replay identical.
 */

/** The share of a kept bundle the air takes in one day at this air temperature, 0..1. */
export function spoilFractionPerDay(airC: number): number {
  if (!Number.isFinite(airC)) return clamp(STORE.SPOIL_PER_DAY, 0, 1);
  const rise = Math.pow(2, (airC - STORE.SPOIL_REF_C) / STORE.SPOIL_Q10);
  return clamp(STORE.SPOIL_PER_DAY * rise, 0, 1);
}

/**
 * What the air takes from `kcal` kept over `minutes` of air at `airC`.
 *
 * Compounded over the interval rather than taken as a straight share, so a span
 * of several days does not eat more than all of it and a step of two minutes
 * costs two minutes' worth: `1 − (1 − f)^(minutes/1440)`. Zero or a negative
 * span costs nothing, and a bundle already empty stays empty.
 */
export function spoilKcal(kcal: number, airC: number, minutes: number): number {
  const kept = Math.max(0, kcal);
  if (!(kept > 0) || !(minutes > 0)) return 0;
  const day = spoilFractionPerDay(airC);
  if (day <= 0) return 0;
  const lost = kept * (1 - Math.pow(1 - day, minutes / WORLD.MINUTES_PER_DAY));
  return clamp(lost, 0, kept);
}
