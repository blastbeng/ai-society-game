/**
 * Where the living are, as places the camera can go.
 *
 * The world has one spawn — the green place the generator chose — and it is a
 * fact of the generation, not of the population: the people are free to walk
 * away from it, and the first band does. A Home button that always returns to
 * the spawn therefore returns to an empty meadow the moment the band moves, and
 * the player is left looking at a place nobody lives in. This module answers the
 * other question: *where are the people now*.
 *
 * The answer is a handful of **anchors**, computed from the same positions the
 * server sends every tick, so it follows a migration the moment it happens and
 * needs no second source of truth, no stored "main camp" and no authored place.
 *
 * Grouping is done on a grid of `PEOPLE_CLUSTER_TILES` cells united by their
 * neighbour cells (8-way), not by "everyone within R of everyone": a chain of
 * people walking single file across a continent would then collapse into one
 * group. Two neighbouring cells can still hold people up to ~2R apart, which is
 * roughly a huddle around a fire or a small camp; two bands a day's walk apart
 * stay two groups, which is exactly what the secondary button cycles.
 */

/**
 * Tiles across one grouping cell. A person within this distance of another's
 * cell belongs to the same group; two groups closer than this read as one camp.
 * Documented in README §4.
 */
export const PEOPLE_CLUSTER_TILES = 24;

/** What the grouping reads of a body: where it stands, and whether it breathes. */
export interface PersonAt {
  x: number;
  y: number;
  /** A corpse is still a body in the world, but it is not where the living are. */
  alive?: boolean;
}

/** A place the people are, and how many of them are there. */
export interface PeopleAnchor {
  /**
   * Where the camera should land: the body of the group nearest the group's
   * centroid, in whole world tiles. The centroid of a dispersed group can fall
   * on empty ground — the middle of a ring of huts, the far side of a river — and
   * a camera that lands there would still be looking at nobody.
   */
  x: number;
  y: number;
  /** Living bodies in this group; the sort key, so the first anchor is the crowd. */
  count: number;
}

/**
 * The living, grouped into anchors, most populated first.
 *
 * Pure and total: no state, no clock, no I/O. The order is total (population
 * desc, then x, then y) so the first anchor of two equal groups does not depend
 * on the order the server happened to send them in, and the same bodies always
 * produce the same list.
 */
export function peopleAnchors(
  people: readonly PersonAt[],
  radiusTiles: number = PEOPLE_CLUSTER_TILES,
): PeopleAnchor[] {
  const r = Number.isFinite(radiusTiles) && radiusTiles > 0 ? radiusTiles : PEOPLE_CLUSTER_TILES;

  // The index of every living body that has a real position, and the cell it
  // falls in. Cells are keys of a Map, so the number of cells is bounded by the
  // number of bodies, never by the extent of the map.
  const xs: number[] = [];
  const ys: number[] = [];
  const cells = new Map<string, number[]>();
  for (const p of people) {
    if (p.alive === false) continue;
    if (!Number.isFinite(p.x) || !Number.isFinite(p.y)) continue;
    const at = xs.length;
    xs.push(p.x);
    ys.push(p.y);
    const key = `${Math.floor(p.x / r)},${Math.floor(p.y / r)}`;
    const list = cells.get(key);
    if (list) list.push(at);
    else cells.set(key, [at]);
  }
  if (xs.length === 0) return [];

  // Union-find over the occupied cells only.
  const parent = new Map<string, string>();
  const find = (key: string): string => {
    let p = parent.get(key);
    if (p === undefined) {
      parent.set(key, key);
      return key;
    }
    if (p === key) return key;
    const root = find(p);
    parent.set(key, root);
    return root;
  };
  const union = (a: string, b: string): void => {
    const ra = find(a);
    const rb = find(b);
    if (ra !== rb) parent.set(ra, rb);
  };
  for (const key of cells.keys()) {
    const comma = key.indexOf(',');
    const cx = Number(key.slice(0, comma));
    const cy = Number(key.slice(comma + 1));
    for (let dx = -1; dx <= 1; dx++) {
      for (let dy = -1; dy <= 1; dy++) {
        if (dx === 0 && dy === 0) continue;
        const neighbour = `${cx + dx},${cy + dy}`;
        if (cells.has(neighbour)) union(key, neighbour);
      }
    }
  }

  // One member list per root.
  const groups = new Map<string, number[]>();
  for (const key of cells.keys()) {
    const root = find(key);
    const list = groups.get(root);
    const members = cells.get(key)!;
    if (list) list.push(...members);
    else groups.set(root, [...members]);
  }

  const anchors: PeopleAnchor[] = [];
  for (const members of groups.values()) {
    let sx = 0;
    let sy = 0;
    for (const i of members) {
      sx += xs[i];
      sy += ys[i];
    }
    const mx = sx / members.length;
    const my = sy / members.length;
    // The body nearest the centroid, with a total tie-break so the choice does
    // not depend on the order the bodies arrived in.
    let best = members[0];
    let bx = xs[best];
    let by = ys[best];
    let bd = (bx - mx) ** 2 + (by - my) ** 2;
    for (const i of members) {
      const d = (xs[i] - mx) ** 2 + (ys[i] - my) ** 2;
      const tie = d === bd && (xs[i] < bx || (xs[i] === bx && ys[i] < by));
      if (d < bd || tie) {
        best = i;
        bx = xs[i];
        by = ys[i];
        bd = d;
      }
    }
    anchors.push({ x: bx, y: by, count: members.length });
  }

  anchors.sort((a, b) => b.count - a.count || a.x - b.x || a.y - b.y);
  return anchors;
}
