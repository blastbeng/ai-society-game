import { BODY, NORM, PRESS, WORLD } from './params';
import { clamp } from './noise';

/**
 * The relation between two bodies, and the mood of one.
 *
 * This module is where a body learns about *that* person. It is not a social
 * layer and it holds no culture: there is no friend, no enemy, no family, no
 * obligation and no rule anywhere in it. What it holds is five quantities that
 * move only when the world produced a measurable outcome between two bodies, and
 * two quantities of affect that are the body's own state:
 *
 *  - **shared warmth** — this body received heat from that one (kcal), which is
 *    what huddling physically is: the source of trust and attachment;
 *  - **milk** — a store of energy moved from a lactating body to a child, which
 *    is a debt of matter (S1), and — since session 100 — **a meal handed over
 *    between two adults**, an account with two sides that a later meal can pay
 *    (`exchange`);
 *  - **an answered cry** — a body that was in distress and is no longer alone;
 *  - **a blocked way** — a body was pushed off its own heading by another one
 *    standing in it: the only harm one body can do to another at t=0, and the
 *    source of fear and resentment;
 *  - **a known body found dead** — grief, once, and a bond that stops changing.
 *
 * Everything decays. A body that has not met somebody for a month has forgotten
 * most of what it knew about them: forgetting is a mechanism here, not a cap, and
 * it is the reason the number of bonds a body holds follows the people it
 * actually lives with instead of the size of the world.
 *
 * The bond is *directed*: what A feels toward B is not what B feels toward A, and
 * a mother's bond to her child and the child's to its mother are two records
 * that moved for different reasons.
 */

/** What one body has learned about one other, from what happened between them. */
export interface Bond {
  /** The other body. */
  id: string;
  /** 0..1 expectation that being near this one ends well. Grows with heat received. */
  trust: number;
  /** 0..1 expectation of harm: this body avoids that one. Grows when it blocks the way. */
  fear: number;
  /** 0..1 attachment: it seeks that one out. Grows with heat, milk and an answered cry. */
  affection: number;
  /** 0..1 grudge for a way blocked. Eased by heat shared afterwards. */
  resentment: number;
  /**
   * kcal this body owes that one: an account of matter actually received, which
   * a meal handed back cancels before anything becomes a new debt (`exchange`).
   * It is never negative — what is given beyond a debt is the other body's
   * account, not a credit on this one.
   */
  debtKcal: number;
  /** Simulated minute of the last outcome attributed to this pair. */
  lastAt: number;
  /**
   * Simulated minute these two last stood and spoke with each other, or absent
   * if they never have. It is what the prompt means by "they have spoken
   * before": a bond that has only ever been warmed by being carried, or by an
   * hour of shared shade, is not the same thing as having talked.
   */
  spokeAt?: number;
  /**
   * Simulated minute these two last kept the same practised place together. It
   * is the clock of an expectation met: a body that keeps a practice sees the
   * ones it already knows there, and familiarity grows (S4).
   */
  keptAt?: number;
  /**
   * Simulated minute this body last felt that one was expected at a shared
   * practised place and did not come. It is the clock of an expectation missed,
   * and it is what keeps one lapse from being counted a hundred times.
   */
  letDownAt?: number;
  /**
   * Simulated minute this body was last fed by that one (S4): a meal handed
   * over, out of a gatherer's own surplus. It is the clock of an exchange of
   * matter between two adults — the first the world has besides milk — and it
   * is what keeps the chronicle from repeating one meal all day.
   */
  gaveAt?: number;
  /** How many measured outcomes this pair has produced. */
  contacts: number;
  /** That body is dead: the bond is a memory and never moves again. */
  dead: boolean;
}

/** The part of a bond the inhabitant sheet shows. */
export interface BondView {
  id: string;
  trust: number;
  fear: number;
  affection: number;
  resentment: number;
  debtKcal: number;
  dead: boolean;
}

/** The bond this body holds toward `otherId`, created on the first outcome. */
export function bondOf(body: { bonds: Record<string, Bond> }, otherId: string, tick: number): Bond {
  const existing = body.bonds[otherId];
  if (existing) return existing;
  const fresh: Bond = {
    id: otherId,
    trust: 0,
    fear: 0,
    affection: 0,
    resentment: 0,
    debtKcal: 0,
    lastAt: tick,
    contacts: 0,
    dead: false,
  };
  body.bonds[otherId] = fresh;
  return fresh;
}

/** Does this body hold a bond toward that one at all? A stranger is not a record. */
export function knows(body: { bonds: Record<string, Bond> }, otherId: string): boolean {
  return body.bonds[otherId] !== undefined;
}

/** Mark an occasion: the first outcome in a while counts as a separate one. */
function touch(bond: Bond, tick: number): void {
  // The first outcome is always an occasion; after that, two outcomes a few
  // minutes apart are the same one.
  if (bond.contacts === 0 || tick - bond.lastAt >= BODY.BOND_CONTACT_GAP_MINUTES) bond.contacts += 1;
  bond.lastAt = tick;
}

/** Share of a quantity's remaining distance closed, saturating at 1. */
function close(gap: number, share: number): number {
  return gap + (1 - gap) * clamp(share, 0, 1);
}

/**
 * Heat received from another body.
 *
 * The quantity is the heat the physiology actually gained from the huddle, in
 * kcal, divided among the neighbours whose skin it came from. There is no
 * "affinity" anywhere: being warm next to somebody is the whole of it.
 */
export function sharedWarmth(
  body: { bonds: Record<string, Bond> },
  otherId: string,
  kcal: number,
  tick: number,
): void {
  if (!(kcal > 0)) return;
  const bond = bondOf(body, otherId, tick);
  if (bond.dead) return;
  const share = Math.min(1, kcal / BODY.BOND_WARMTH_REFERENCE_KCAL);
  bond.trust = close(bond.trust, share * BODY.BOND_TRUST_GAIN);
  bond.affection = close(bond.affection, share * BODY.BOND_AFFECTION_GAIN);
  // Warmth with a body is evidence against the grudge: the way it once blocked
  // is not what it is doing now.
  bond.resentment = Math.max(0, bond.resentment * (1 - share * BODY.BOND_RESENTMENT_EASE));
  bond.fear = Math.max(0, bond.fear * (1 - share * 0.5));
  touch(bond, tick);
}

/**
 * Energy given by a lactating body to a child, in kcal.
 *
 * Two records, because two different things happened: the child received matter
 * it could not get for itself (a debt, and attachment to the body that fed it),
 * and the mother spent its own store on it (attachment without a debt).
 * `cried` says whether the child was calling out at the time: a cry that was
 * answered is the other half of what the child learns about that body.
 */
export function nursed(
  child: { bonds: Record<string, Bond> },
  mother: { id: string; bonds: Record<string, Bond> },
  childId: string,
  kcal: number,
  cried: boolean,
  tick: number,
): void {
  if (kcal > 0) {
    const bond = bondOf(child, mother.id, tick);
    if (!bond.dead) {
      bond.debtKcal += kcal;
      bond.trust = close(bond.trust, 0.08);
      bond.affection = close(bond.affection, 0.12);
      bond.fear = Math.max(0, bond.fear * 0.9);
      touch(bond, tick);
    }
    const hers = bondOf(mother, childId, tick);
    if (!hers.dead) {
      hers.affection = close(hers.affection, 0.14);
      hers.trust = close(hers.trust, 0.04);
      touch(hers, tick);
    }
  }
  if (cried) {
    // The cry was heard and answered: the child's fear of being alone falls.
    const bond = bondOf(child, mother.id, tick);
    if (!bond.dead) {
      bond.fear = Math.max(0, bond.fear * 0.6);
      bond.affection = close(bond.affection, 0.06);
      touch(bond, tick);
    }
  }
}

/**
 * A meal received from another body, in kcal (S4).
 *
 * This is the first outcome between two adults that is not heat, milk or a
 * blocked way: matter changed hands, and the body that ate it carries the
 * account — a debt measured in the kcal it actually received, and the trust
 * that being fed is.
 *
 * `owedKcal` is the part of that meal which is still a debt (they are the same
 * number unless the meal was partly cancelling a debt of the giver's: see
 * `exchange`). Eating is eating, so the trust moves on the whole `kcal`
 * whether it was a gift or a payment — a bond moves on what happened *to* that
 * body, and being fed happened to it either way.
 *
 * Returns whether the chronicle should be told: a meal that changes hands
 * between the same two people all afternoon is one line, not fifty
 * (`BODY.SHARE_EVENT_GAP_MINUTES`).
 */
export function fedBy(
  eater: { bonds: Record<string, Bond> },
  giverId: string,
  kcal: number,
  tick: number,
  owedKcal = kcal,
): boolean {
  if (!(kcal > 0)) return false;
  const bond = bondOf(eater, giverId, tick);
  if (bond.dead) return false;
  bond.debtKcal += Math.max(0, owedKcal);
  const share = Math.min(1, kcal / BODY.SHARE_TRUST_REFERENCE_KCAL);
  bond.trust = close(bond.trust, share * BODY.BOND_SHARE_TRUST);
  bond.affection = close(bond.affection, share * BODY.BOND_SHARE_AFFECTION);
  // A meal is evidence against a grudge: the body that once blocked a way is
  // the body that fed it now.
  bond.fear = Math.max(0, bond.fear * (1 - share * 0.5));
  touch(bond, tick);
  const occasion = bond.gaveAt == null || tick - bond.gaveAt >= BODY.SHARE_EVENT_GAP_MINUTES;
  bond.gaveAt = tick;
  return occasion;
}

/**
 * Matter handed from one body to another, and the account it settles first (S4).
 *
 * Until session 100 a bond held one side of an exchange: the body that ate
 * remembered the kcal it received. A debt that can only grow is not an account,
 * it is a tally — nobody could pay one back and nothing about giving paid the
 * giver. This is the other side, and it is one function because the two halves
 * must be one act: **the matter that moves cancels what the giver owes before it
 * becomes what the eater owes.**
 *
 * The account is therefore *signed per direction*: `giver.bonds[receiver].debtKcal`
 * is what the giver still owes, and `receiver.bonds[giver].debtKcal` is what the
 * receiver owes afterwards. `paid + owed === kcal` always, so nothing is created
 * and nothing is lost; a debt is never negative; and a payment is an outcome on
 * both bonds (the giver's account shrinks, the eater's trust grows on the whole
 * meal — eating is eating).
 *
 * Only an existing bond is touched on the giver's side: looking up an account
 * creates no account, so a body does not "know" whoever it fed once.
 */
export function exchange(
  giver: { id: string; bonds: Record<string, Bond> },
  receiver: { id: string; bonds: Record<string, Bond> },
  kcal: number,
  tick: number,
): { paid: number; owed: number; occasion: boolean } {
  if (!(kcal > 0)) return { paid: 0, owed: 0, occasion: false };
  const account = giver.bonds[receiver.id];
  let paid = 0;
  if (account && !account.dead && account.debtKcal > 0) {
    paid = Math.min(kcal, account.debtKcal);
    account.debtKcal = account.debtKcal - paid <= 1e-9 ? 0 : account.debtKcal - paid;
    touch(account, tick);
  }
  const owed = kcal - paid;
  const occasion = fedBy(receiver, giver.id, kcal, tick, owed);
  return { paid, owed, occasion };
}

/**
 * A body stood in this one's way.
 *
 * The harm is not the touch — a band touches all day — it is the *way blocked*:
 * a body that was walking somewhere and was pushed off its heading. `blocked` is
 * the share of the push that was opposed to the body's own direction, 0..1, so a
 * shove along the way costs nothing and a shove across it is the whole of it.
 */
export function blocked(
  body: { bonds: Record<string, Bond> },
  otherId: string,
  blockedShare: number,
  tick: number,
): void {
  const share = clamp(blockedShare, 0, 1);
  if (share <= 0) return;
  const bond = bondOf(body, otherId, tick);
  if (bond.dead) return;
  bond.fear = close(bond.fear, share * BODY.BOND_BLOCK_FEAR);
  bond.resentment = close(bond.resentment, share * BODY.BOND_BLOCK_RESENTMENT);
  bond.trust = Math.max(0, bond.trust * (1 - share * 0.1));
  touch(bond, tick);
}

/**
 * A body's own place had its ground taken by somebody of another place.
 *
 * The harm is the take itself: the ground the body's own place answers for gave
 * fewer calories because another place's hands were on it. The bond moves as it
 * moves for a blocked way — no fear, resentment the size of the share, trust
 * withdrawn in proportion — and it moves only because the world measured a
 * loss (`PickMark.camp`), never because a mind declared somebody an adversary.
 */
export function wronged(
  body: { bonds: Record<string, Bond> },
  otherId: string,
  share: number,
  tick: number,
): void {
  const s = clamp(share, 0, 1);
  if (s <= 0) return;
  const bond = bondOf(body, otherId, tick);
  if (bond.dead) return;
  bond.resentment = close(bond.resentment, s * PRESS.WRONG_RESENTMENT);
  bond.trust = Math.max(0, bond.trust * (1 - s * PRESS.WRONG_TRUST));
  touch(bond, tick);
}

/**
 * Two bodies kept each other company for a while.
 *
 * This is the outcome of a *conversation* and it is deliberately blind to what
 * was said: nothing in the world reads a line of dialogue back into a decision,
 * so the bond must not move because a model wrote something warm. What moved it
 * is the thing two people physically did — stood within arm's reach of each
 * other, turned to face each other, for a measured number of minutes — and the
 * size of the move is that number, not the words. A conversation is also the
 * first *occasion* between two bodies that had none, so it is how `knows`
 * becomes true of a stranger.
 */
export function keptCompany(
  a: { id: string; bonds: Record<string, Bond> },
  b: { id: string; bonds: Record<string, Bond> },
  minutes: number,
  tick: number,
): void {
  const share = clamp(minutes / BODY.BOND_TALK_REFERENCE_MINUTES, 0, 1) * BODY.BOND_TALK_GAIN;
  if (!(share > 0)) return;
  for (const [body, otherId] of [[a, b.id], [b, a.id]] as Array<[{ bonds: Record<string, Bond> }, string]>) {
    const bond = bondOf(body, otherId, tick);
    if (bond.dead) continue;
    bond.trust = close(bond.trust, share);
    bond.affection = close(bond.affection, share * BODY.BOND_TALK_AFFECTION);
    // A conversation is evidence against a grudge and against fear: the body it
    // was afraid of spent an hour not harming it.
    bond.fear = Math.max(0, bond.fear * (1 - BODY.BOND_TALK_EASE * share));
    bond.resentment = Math.max(0, bond.resentment * (1 - BODY.BOND_TALK_EASE * share));
    bond.spokeAt = tick;
    touch(bond, tick);
  }
}

/**
 * Two bodies kept the same practised place together.
 *
 * This is not the same thing as talking, and it is deliberately not routed
 * through `keptCompany`: nobody said anything. What happened is physical — two
 * people who already know each other went to the place their people go for the
 * same need in the same hour — and the bond moves because of that, not because
 * of a word. It is counted at most once per `NORM.EXPECT_MINUTES`, so a night
 * spent in the same shelter is one night of familiarity, not eight.
 *
 * A stranger is not credited: the bond must exist. An expectation is something
 * two people who know each other can hold; it is not how a stranger becomes one.
 */
export function practiceKept(
  body: { bonds: Record<string, Bond> },
  otherId: string,
  tick: number,
): boolean {
  const bond = body.bonds[otherId];
  if (!bond || bond.dead) return false;
  if (bond.keptAt != null && tick - bond.keptAt < NORM.EXPECT_MINUTES) return false;
  bond.keptAt = tick;
  bond.trust = close(bond.trust, NORM.TOGETHER_TRUST);
  bond.affection = close(bond.affection, NORM.TOGETHER_TRUST * 0.5);
  touch(bond, tick);
  return true;
}

/**
 * A body that shares this one's practice was expected at the place and did not
 * come.
 *
 * The harm is not a punishment: the world takes nothing from the body that
 * stayed away, and it is not told to anybody. What moves is what the body that
 * came *feels* — a little trust withdrawn and a little resentment laid down —
 * because a companion that needs the same thing, stands within reach of the
 * same place, and is not on its way there is a companion that did not come. The
 * same wrong is counted at most once per `NORM.LETDOWN_REFIRE_MINUTES`.
 */
export function practiceMissed(
  body: { bonds: Record<string, Bond> },
  otherId: string,
  tick: number,
): boolean {
  const bond = body.bonds[otherId];
  if (!bond || bond.dead) return false;
  if (bond.letDownAt != null && tick - bond.letDownAt < NORM.LETDOWN_REFIRE_MINUTES) return false;
  bond.letDownAt = tick;
  bond.trust = Math.max(0, bond.trust - NORM.MISS_TRUST);
  bond.resentment = clamp(bond.resentment + NORM.MISS_RESENT, 0, 1);
  touch(bond, tick);
  return true;
}

/**
 * A body this one knew was found dead.
 *
 * The grief is the body's own distress, once — it does not accumulate for a body
 * that stays on the ground where it fell and is seen a hundred times — and the
 * bond becomes a memory: it is kept, it is not renewed, it fades more slowly than
 * a living one, and nothing that happens afterwards moves it.
 */
export function grieved(
  body: { bonds: Record<string, Bond>; distress: number },
  otherId: string,
  tick: number,
): boolean {
  const bond = body.bonds[otherId];
  if (!bond || bond.dead) return false;
  bond.dead = true;
  bond.lastAt = tick;
  body.distress = clamp(body.distress + BODY.BOND_GRIEF_DISTRESS * (0.35 + 0.65 * bond.affection), 0, 1);
  return true;
}

/**
 * Forgetting.
 *
 * One step of decay, applied to every bond this body holds. The time constant is
 * the same for all of them and it is short on purpose: a month without a body is
 * a month of not knowing it. A bond is dropped when nothing about it is left and
 * it carries no debt, which is what keeps the record of a body proportional to
 * the people it actually lives with — a forgetting, not a cap on the world.
 *
 * Returns true when the bond was forgotten in this step, so the caller can count
 * it (the metric the world reports, never a silent eviction).
 */
export function decayBonds(body: { bonds: Record<string, Bond> }, tick: number, dtMinutes: number): number {
  if (dtMinutes <= 0) return 0;
  const days = dtMinutes / WORLD.MINUTES_PER_DAY;
  let forgotten = 0;
  for (const id of Object.keys(body.bonds)) {
    const bond = body.bonds[id];
    const through = bond.dead ? BODY.BOND_DEAD_TAU_MULT : 1;
    const keep = Math.exp(-days / (BODY.BOND_TAU_DAYS * through));
    bond.trust *= keep;
    bond.fear *= keep;
    bond.affection *= keep;
    bond.resentment *= keep;
    bond.debtKcal *= keep;
    const gone = bond.trust < BODY.BOND_FORGET_BELOW
      && bond.fear < BODY.BOND_FORGET_BELOW
      && bond.affection < BODY.BOND_FORGET_BELOW
      && bond.resentment < BODY.BOND_FORGET_BELOW
      && Math.abs(bond.debtKcal) < BODY.BOND_FORGET_DEBT_KCAL;
    if (gone) {
      delete body.bonds[id];
      forgotten += 1;
    }
  }
  return forgotten;
}

/**
 * What a bond is worth when a body chooses whom to be close to: positive for a
 * body it trusts or is attached to, negative for one it fears or resents. It is
 * a number in −2..1 and it is used only as a small displacement of a distance.
 */
export function warmthPreference(body: { bonds: Record<string, Bond> }, otherId: string): number {
  const bond = body.bonds[otherId];
  if (!bond || bond.dead) return 0;
  return (bond.trust + bond.affection) / 2 - bond.resentment - bond.fear;
}

/** How much extra room this body keeps from `otherId`, as a share of a body's width. */
export function fearOf(body: { bonds: Record<string, Bond> }, otherId: string): number {
  const bond = body.bonds[otherId];
  if (!bond) return 0;
  return bond.fear;
}

/**
 * The room two bodies keep from each other, in tiles.
 *
 * A body's width is fixed; a body that has learned to fear another gives it
 * more. This is the one effect of a grudge that is visible on the map — a
 * distance, not a label — and it is symmetric because the push is: the two move
 * apart, so whichever of them is afraid, the gap is the same.
 */
export function roomBetween(
  a: { bonds: Record<string, Bond> },
  bId: string,
  b: { bonds: Record<string, Bond> },
  aId: string,
): number {
  return BODY.PERSONAL_SPACE_TILES * (1 + BODY.BOND_FEAR_SPACE * Math.max(fearOf(a, bId), fearOf(b, aId)));
}

/**
 * The affect of a body at the end of a step.
 *
 * Distress is the worst of what the body's own physiology is failing at — thirst,
 * hunger, cold, heat, a wound, a sickness — smoothed over `DISTRESS_TAU_HOURS`, so
 * it is the hour the body has had and not only the instant it is in. Fear decays
 * towards nothing unless the world pushes it up again (a blocked way, a body
 * found dead). Both are state: they are in the snapshot and in the hash.
 */
export function updateAffect(
  body: {
    distress: number;
    fear: number;
    coreC: number;
    injury: number;
    health: number;
  },
  /** Fractions of capacity, computed by the caller from the body's own stores. */
  water: number,
  energy: number,
  dtMinutes: number,
): void {
  if (dtMinutes <= 0) return;
  const thirst = clamp((BODY.THIRST_BELOW - water) / Math.max(1e-6, BODY.THIRST_BELOW), 0, 1);
  const hunger = clamp((BODY.DISTRESS_HUNGER_BELOW - energy) / BODY.DISTRESS_HUNGER_BELOW, 0, 1);
  const cold = clamp((BODY.TARGET_CORE_C - body.coreC) / BODY.DISTRESS_COLD_SPAN_K, 0, 1);
  const heat = clamp((body.coreC - BODY.TARGET_CORE_C) / BODY.DISTRESS_COLD_SPAN_K, 0, 1);
  const hurt = clamp(body.injury / BODY.DISTRESS_INJURY_SPAN, 0, 1);
  const sick = clamp((1 - body.health) / BODY.DISTRESS_SICK_SPAN, 0, 1);
  const target = Math.max(thirst, hunger, cold, heat, hurt, sick);
  const towards = 1 - Math.exp(-dtMinutes / (BODY.DISTRESS_TAU_HOURS * 60));
  body.distress = clamp(body.distress + (target - body.distress) * towards, 0, 1);
  body.fear = clamp(body.fear * Math.exp(-dtMinutes / (BODY.FEAR_TAU_HOURS * 60)), 0, 1);
}

/** The bonds the sheet shows: the ones that still mean something, strongest first. */
export function bondViews(body: { bonds: Record<string, Bond> }): BondView[] {
  return Object.values(body.bonds)
    .map((bond) => ({ bond, salience: bond.trust + bond.affection + bond.fear + bond.resentment + Math.min(1, Math.abs(bond.debtKcal) / 500) }))
    .sort((a, b) => b.salience - a.salience)
    .slice(0, BODY.BOND_VIEW_MAX)
    .map(({ bond }) => ({
      id: bond.id,
      trust: round(bond.trust),
      fear: round(bond.fear),
      affection: round(bond.affection),
      resentment: round(bond.resentment),
      debtKcal: Math.round(bond.debtKcal),
      dead: bond.dead,
    }));
}

/**
 * Bring a bond written by an older build up to the current record.
 *
 * **The record keeps the order of the keys the file has.** A bond is not a bag
 * of values whose order is free: the state is hashed as the JSON a save writes,
 * so a reload that rebuilt the record in another order would produce another
 * digest over the same world — and the digest is the contract that says a
 * replay is the same run (session 101: the clocks were appended by the runtime
 * at the end of the record and rebuilt here in the middle of it, and two suites
 * that compare a state with its own snapshot went red).
 *
 * The rule that follows is one line: spread what the file holds, overwrite the
 * fields that must be sanitised in place (an existing key keeps its position),
 * and only then append the fields the record is missing. A clock is absent, never
 * invented: a bond from a world before people spoke carries no memory of a
 * conversation, and the first one it has is the first it has. The clocks of an
 * expectation (kept, let down) and of a meal (fed) are carried for the same
 * reason they exist: a reload that dropped them would count yesterday's let-down
 * again and tell the chronicle one meal twice. They were dropped until session
 * 100 — this function rebuilt the record from the five quantities and the two
 * clocks of session 99 fell out of it.
 */
export function normalizeBond(id: string, raw: Partial<Bond>, tick: number): Bond {
  const n = (v: unknown): number => (typeof v === 'number' && Number.isFinite(v) ? v : 0);
  const out = {
    ...raw,
    id,
    trust: clamp(n(raw.trust), 0, 1),
    fear: clamp(n(raw.fear), 0, 1),
    affection: clamp(n(raw.affection), 0, 1),
    resentment: clamp(n(raw.resentment), 0, 1),
    // A debt is what this body owes: a record that says otherwise is clamped,
    // because the credit of a payment lives on the other body's bond.
    debtKcal: Math.max(0, n(raw.debtKcal)),
    lastAt: n(raw.lastAt) || tick,
    contacts: Math.max(0, Math.round(n(raw.contacts))),
    dead: raw.dead === true,
  } as Bond;
  for (const clock of ['spokeAt', 'keptAt', 'letDownAt', 'gaveAt'] as const) {
    const value = raw[clock];
    if (typeof value === 'number' && Number.isFinite(value)) out[clock] = value;
    else delete out[clock];
  }
  return out;
}

function round(v: number): number {
  return Math.round(clamp(v, 0, 1) * 100) / 100;
}
