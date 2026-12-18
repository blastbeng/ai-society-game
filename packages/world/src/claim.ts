/**
 * The claim: the ground a held place answers for (S6, issue #12).
 *
 * A place is geography plus people; a claim adds the one thing a take by
 * somebody else can be compared against — the disc the place feeds from. The
 * record is deliberately thin: who holds it, where its centre is, how wide it
 * reaches, when it was laid and when it was given up. There is no border, no
 * owner people, no law and no name here: a claim is a fact the world keeps so
 * that a take on the ground can be attributed to the place that took it.
 *
 * The claim lives as long as the place does: a claim is laid when a camp is
 * taken and closed when the camp closes, and it is state (snapshot + digest),
 * never a cache, so a reload stands every place on the same ground.
 */
import { CLAIM } from './params';

/** The ground one held place answers for. */
export interface Claim {
  /** Stable id derived from the camp: one place, one claim. */
  id: string;
  /** The place that holds it (`Camp.id`). */
  campId: string;
  /** Centre of the claim, in tiles. */
  x: number;
  y: number;
  /** Radius of the disc, in tiles. */
  radius: number;
  /** The simulated minute the claim was laid. */
  since: number;
  /** The minute it was given up, or null while it is held. */
  until: number | null;
}

/** The claim id of a place: one place answers for one ground. */
export function claimId(campId: string): string {
  return `claim:${campId}`;
}

/** A claim laid around the ground a place holds, as of now. */
export function claimAt(camp: { id: string; x: number; y: number }, tick: number): Claim {
  return {
    id: claimId(camp.id),
    campId: camp.id,
    x: Math.round(camp.x),
    y: Math.round(camp.y),
    radius: CLAIM.RADIUS_TILES,
    since: tick,
    until: null,
  };
}

/** Does this claim cover the tile at `x, y`? */
export function claimCovers(claim: Claim, x: number, y: number): boolean {
  const dx = Math.round(x) - claim.x;
  const dy = Math.round(y) - claim.y;
  return dx * dx + dy * dy <= claim.radius * claim.radius;
}

/** The claims still held, in the order they were laid. */
export function openClaims(claims: readonly Claim[]): Claim[] {
  return claims.filter((claim) => claim.until === null);
}

/** The open claim of one place, or null when it never held one. */
export function claimOfCamp(claims: readonly Claim[], campId: string): Claim | null {
  for (const claim of claims) if (claim.campId === campId && claim.until === null) return claim;
  return null;
}

/**
 * The open claim covering a tile, other than the asker's own place.
 *
 * A tile can stand in the claims of two places at once — that is what an
 * overlap is — so the nearest centre wins, ties to the smaller id: the same
 * tile answers the same question twice.
 */
export function claimAtPoint(
  claims: readonly Claim[],
  x: number,
  y: number,
  exceptCampId?: string | null,
): Claim | null {
  let best: Claim | null = null;
  let bestD2 = Infinity;
  for (const claim of claims) {
    if (claim.until !== null) continue;
    if (exceptCampId && claim.campId === exceptCampId) continue;
    if (!claimCovers(claim, x, y)) continue;
    const dx = Math.round(x) - claim.x;
    const dy = Math.round(y) - claim.y;
    const d2 = dx * dx + dy * dy;
    if (d2 < bestD2 || (d2 === bestD2 && best !== null && claim.id < best.id)) {
      best = claim;
      bestD2 = d2;
    }
  }
  return best;
}

/** Give up the open claim of a place; returns it, or null when there was none. */
export function closeClaim(claims: Claim[], campId: string, tick: number): Claim | null {
  for (const claim of claims) {
    if (claim.campId === campId && claim.until === null) {
      claim.until = tick;
      return claim;
    }
  }
  return null;
}

/** A claim read back from a snapshot: the past is not invented, bad records are dropped. */
export function normalizeClaim(raw: unknown): Claim | null {
  if (!raw || typeof raw !== 'object') return null;
  const r = raw as Record<string, unknown>;
  if (typeof r.id !== 'string' || typeof r.campId !== 'string') return null;
  if (typeof r.x !== 'number' || typeof r.y !== 'number' || typeof r.since !== 'number') return null;
  if (!Number.isFinite(r.x) || !Number.isFinite(r.y) || !Number.isFinite(r.since)) return null;
  const radius = typeof r.radius === 'number' && Number.isFinite(r.radius) && r.radius > 0
    ? r.radius
    : CLAIM.RADIUS_TILES;
  return {
    id: r.id,
    campId: r.campId,
    x: Math.round(r.x),
    y: Math.round(r.y),
    radius,
    since: r.since,
    until: typeof r.until === 'number' && Number.isFinite(r.until) ? r.until : null,
  };
}
