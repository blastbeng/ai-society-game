import { describe, expect, it } from 'vitest';
import { ASH_ALPHA, SCAR, ashDepth, ashRgb, charGround, faceTint, groundChar, groundTint, scarDecals, type ScarTileInput } from '../src/render/scar';

/**
 * The scar is paint, and paint has been wrong here twice: s86 declared that the
 * burn read as a quilt of quads with a cut-out edge, and the first attempt at
 * this session's replacement — a seamless slab — read as the shadow of a cloud,
 * because a slab of one flat colour is not ground. What replaced it is a carpet
 * of one ash texture at sub-tile positions. These tests pin the properties that
 * make that a *ground* rather than a lattice, and each of them can be pointed at
 * in a screenshot:
 *
 * - the tint is a *ramp* over a field of the ground, so the carpet cannot become
 *   a chequerboard of tile-sized palette steps (s90);
 * - a decal is wider than a tile, so neighbours overlap and no tile edge is in
 *   the picture;
 * - a front ends in grains, so the rim is not a stair-step;
 * - every tile the simulation calls burnt is still marked, so the picture never
 *   contradicts the state (green ground whose food is gone would be a lie).
 */
const W = 64;
const H = 32;

const tile = (over: Partial<ScarTileInput> = {}): ScarTileInput => ({
  x: 0,
  y: 0,
  sx: 0,
  sy: 0,
  seed: 0.123,
  q: 0.2,
  burnt: 1,
  ...over,
});

/** The decals of the carpet, as opposed to the grains of the rim. */
const carpet = (q = 0.2): ReturnType<typeof scarDecals> =>
  scarDecals([tile({ q })], W, H).filter((d) => d.w >= W);

describe('the ash is a field of the ground, not a dice of the tile', () => {
  it('gives one tile the same tint and coat whatever its own seed is', () => {
    // The seed decides where the patch falls and how big it is — that variety is
    // what ash looks like. It does not decide *what colour* the ground is: that
    // is read from where the tile stands, and it is what keeps the carpet from
    // becoming a chequerboard of tiles.
    const a = carpet().find((d) => d.tint !== SCAR.soot.tint && d.tint !== SCAR.light.tint)!;
    const b = scarDecals([tile({ seed: 0.9 })], W, H).find((d) => d.w >= W)!;
    expect(b.tint).toBe(a.tint);
    expect(b.alpha).toBeCloseTo(a.alpha, 10);
  });

  it('cannot quilt: no tile is a whole palette step from the tile beside it', () => {
    // The carpet is one quad per tile, so the *only* defence against a mosaic of
    // tile-sized greys is that the colour is a ramp: two neighbours may differ,
    // but never by a step the eye reads as a boundary (s90 — the owner's "burnt
    // territory looks strange" was a patchwork of palette steps over a field
    // that is smooth).
    const tiles = Array.from({ length: 60 }, (_, i) => tile({ x: i, y: 0 }));
    const tints = scarDecals(tiles, W, H)
      .filter((d) => d.w >= W)
      .map((d) => d.tint);
    expect(tints.length).toBe(60);
    // A whole palette step, per channel: the distance the eye reads as a
    // boundary. Neighbours may move by less, never by that much.
    const step = Math.min(
      ...SCAR.tints.slice(1).map((t, i) => Math.abs(((t >> 8) & 255) - ((SCAR.tints[i] >> 8) & 255))),
    );
    let moved = 0;
    for (let i = 1; i < tints.length; i++) {
      const a = tints[i - 1];
      const b = tints[i];
      for (const shift of [16, 8, 0]) {
        const d = Math.abs(((b >> shift) & 255) - ((a >> shift) & 255));
        expect(d).toBeLessThan(step);
        moved += d;
      }
    }
    // …and the ramp still varies over a run, or "no step" would be a flat colour.
    expect(moved).toBeGreaterThan(0);
  });

  it('keeps the palette’s range in the ramp, from the darkest ash to the lightest', () => {
    const dark = ashRgb(1);
    const light = ashRgb(0);
    const first = SCAR.tints[0];
    const last = SCAR.tints[SCAR.tints.length - 1];
    expect(Math.round(light[0])).toBe((first >> 16) & 255);
    expect(Math.round(dark[0])).toBe((last >> 16) & 255);
    for (const t of [0.25, 0.5, 0.75]) {
      const [r, g, b] = ashRgb(t);
      expect(r).toBeLessThanOrEqual(light[0]);
      expect(r).toBeGreaterThanOrEqual(dark[0]);
      expect(g).toBeLessThanOrEqual(light[1]);
      expect(b).toBeGreaterThanOrEqual(dark[2]);
    }
  });

  it('keeps the depth a value of the position, continuous with its neighbours', () => {
    for (let x = 0; x < 80; x++) {
      for (let y = 0; y < 3; y++) {
        const d = ashDepth(x, y);
        expect(d).toBeGreaterThanOrEqual(0);
        expect(d).toBeLessThan(SCAR.tints.length);
        expect(Math.abs(ashDepth(x + 1, y) - d)).toBeLessThanOrEqual(1);
      }
    }
  });

  it('covers a whole tile at every point of it, so no tile edge can show', () => {
    // A decal is wider than the tile it belongs to: the tile next door reaches
    // into this one and this one into the next, which is what makes the carpet
    // continuous. Its centre is inside the tile, so the coverage is on the
    // ground the world says burnt and not on its neighbour's.
    for (let i = 0; i < 40; i++) {
      const t = tile({ q: 0.3, seed: i / 40 });
      const d = scarDecals([t], W, H).find((k) => k.w >= W)!;
      expect(d.w).toBeGreaterThan(W);
      expect(d.h).toBeGreaterThan(H);
      expect(Math.abs(d.x - t.sx)).toBeLessThanOrEqual(W / 2);
      expect(d.y).toBeGreaterThanOrEqual(t.sy);
      expect(d.y).toBeLessThanOrEqual(t.sy + H);
    }
  });

  it('never paints more ash than the ash itself', () => {
    const tiles = Array.from({ length: 120 }, (_, i) => tile({ x: i % 20, y: Math.floor(i / 20), seed: i / 120 }));
    for (const d of scarDecals(tiles, W, H)) {
      expect(d.alpha).toBeGreaterThan(0);
      expect(d.alpha).toBeLessThanOrEqual(1);
    }
  });
});

describe('a front ends in grains, not in whole tiles', () => {
  it('paints no full patch at the rim', () => {
    const rim = scarDecals([tile({ q: 0.97 })], W, H);
    expect(rim.length).toBeGreaterThan(0);
    for (const d of rim) expect(d.w).toBeLessThan(W);
  });

  it('still marks the last tile the world says burnt', () => {
    // The picture must not contradict the state: the food is gone from this
    // ground even if only a few grains of ash are left on it.
    for (const seed of [0.01, 0.4, 0.77, 0.99]) {
      expect(scarDecals([tile({ q: 0.999, seed })], W, H).length).toBeGreaterThan(0);
    }
  });

  it('thins and shrinks the grains towards the rim', () => {
    const total = (q: number): number => scarDecals([tile({ q })], W, H).reduce((s, d) => s + d.w * d.h, 0);
    expect(total(SCAR.grainFrom + 0.01)).toBeGreaterThan(total(0.95));
    expect(total(0.95)).toBeGreaterThan(total(0.999));
  });

  it('keeps every grain on its own tile', () => {
    for (let i = 0; i < 40; i++) {
      const t = tile({ q: 0.9, seed: i / 40 });
      for (const d of scarDecals([t], W, H)) {
        expect(d.x - d.w / 2).toBeGreaterThanOrEqual(t.sx - W / 2 - 0.01);
        expect(d.x + d.w / 2).toBeLessThanOrEqual(t.sx + W / 2 + 0.01);
      }
    }
  });
});

describe('the ground that burnt is the ground that is painted', () => {
  it('fades with the regrowth the world reports, and leaves none when nothing burnt', () => {
    const fresh = carpet()[0];
    const old = scarDecals([tile({ burnt: 0.4 })], W, H).find((d) => d.w >= W)!;
    expect(old.alpha).toBeLessThan(fresh.alpha);
    expect(scarDecals([tile({ burnt: 0 })], W, H)).toEqual([]);
  });

  it('scatters soot and light ash through the carpet, not on every tile', () => {
    const tiles = Array.from({ length: 300 }, (_, i) => tile({ x: i % 30, y: Math.floor(i / 30), seed: (i * 0.137) % 1 }));
    const decals = scarDecals(tiles, W, H);
    const soot = decals.filter((d) => d.tint === SCAR.soot.tint);
    const light = decals.filter((d) => d.tint === SCAR.light.tint);
    expect(soot.length).toBeGreaterThan(0);
    expect(light.length).toBeGreaterThan(0);
    expect(soot.length).toBeLessThan(tiles.length);
    expect(light.length).toBeLessThan(tiles.length);
  });

  it('paints the same ground the same way twice', () => {
    const tiles = Array.from({ length: 25 }, (_, i) => tile({ x: i, y: i * 3, seed: i / 25 }));
    expect(scarDecals(tiles, W, H)).toEqual(scarDecals(tiles, W, H));
  });

  it('fades the ground over a wider band than it fades the ash', () => {
    // The colour of the ground is one tint per tile, so its edge is a staircase:
    // the ground must therefore start fading *before* the ash does, over several
    // tiles, or the scar ends on a line of diamonds (s88, mobile frame).
    expect(SCAR.rimFrom).toBeLessThan(SCAR.grainFrom);
    // Narrow enough not to fog the rim, wide enough that two neighbouring tiles
    // never step together: about two tiles of the front's own coordinate.
    expect(SCAR.grainFrom - SCAR.rimFrom).toBeGreaterThan(0.12);
  });

  it('leaves the ground untouched where nothing burnt', () => {
    expect(groundChar(0)).toBe(1);
    expect(
      groundTint(200, false, groundChar(0)),
    ).toBe(groundTint(200, false, 1));
  });

  it('darkens the ground it burnt, more the fresher the burn', () => {
    // The ash has holes in it, so the ground under a scar is in the picture:
    // left at full colour it showed a green lawn speckled with bright tufts and
    // the whole scar read as moss (s88's frames).
    expect(groundChar(1)).toBeCloseTo(1 - SCAR.charDark, 6);
    expect(groundChar(1)).toBeLessThan(groundChar(0.5));
    expect(groundChar(0.5)).toBeLessThan(groundChar(0));
    // The lighting pass scales the grey by `kept` before tinting it, so the
    // pixel a fresh burn produces is darker than a half-regrown one.
    const lit = (burnt: number): number => {
      const kept = groundChar(burnt);
      return (groundTint(Math.round(160 * kept), false, kept) >> 8) & 0xff;
    };
    expect(lit(1)).toBeLessThan(lit(0.5));
    expect(lit(0.5)).toBeLessThan(lit(0));
  });

  it('warms burnt ground, because ash is not lawn', () => {
    const green = groundTint(200, false, 1);
    const burnt = groundTint(Math.round(200 * groundChar(1)), false, groundChar(1));
    const r = (tint: number): number => (tint >> 16) & 0xff;
    const b = (tint: number): number => tint & 0xff;
    expect(r(burnt) / b(burnt)).toBeGreaterThan(r(green) / b(green));
    expect(r(burnt)).toBeGreaterThan(0);
    expect(b(burnt)).toBeGreaterThanOrEqual(0);
  });

  it('reads the scar as one rule: charred ground under a carpet that thins at the rim', () => {
    // The band darkens the ground and lays the carpet; the strategic map mixes
    // the same two numbers into its texels. One rule, or the two bands show two
    // different scars for one fire (s90).
    const core = charGround(1, 0);
    expect(core.keep).toBeCloseTo(groundChar(1), 5);
    expect(core.ash).toBeCloseTo(ASH_ALPHA, 5);
    const grain = charGround(1, (SCAR.grainFrom + 1) / 2);
    const edge = charGround(1, 1);
    // The carpet turns to grains, and the grains thin out; neither exceeds the
    // carpet itself.
    expect(grain.ash).toBeLessThan(core.ash);
    expect(grain.ash).toBeGreaterThan(0);
    expect(edge.ash).toBeLessThan(grain.ash);
    // The ground comes back as the front's own coordinate reaches its rim.
    expect(edge.keep).toBeGreaterThan(grain.keep);
    expect(edge.keep).toBeGreaterThan(core.keep);
    // Nothing burnt is nothing changed.
    expect(charGround(0, 0.3)).toEqual({ keep: 1, ash: 0 });
  });

  it('warms dry ground by a fraction, so a field can be a third dry', () => {
    // The bake used to switch 14 % straw on at a variant boundary — a hard edge
    // across the field. The warmth is a continuous multiplier now (`Tile.dry`),
    // so two neighbours can differ by one per cent of it and no edge appears
    // (session 104).
    const r = (tint: number): number => (tint >> 16) & 0xff;
    const b = (tint: number): number => tint & 0xff;
    const wet = groundTint(200, false, 1, 0);
    const half = groundTint(200, false, 1, 0.5);
    const dry = groundTint(200, false, 1, 1);
    expect(r(half)).toBeGreaterThan(r(wet));
    expect(r(dry)).toBeGreaterThan(r(half));
    expect(b(half)).toBeLessThan(b(wet));
    expect(b(dry)).toBeLessThan(b(half));
    // One hundredth of the way is less than a byte: continuous at the level the
    // eye is served.
    expect(Math.abs(groundTint(200, false, 1, 0.01) - wet)).toBeLessThan(0x000200);
    // Nonsense is not a colour.
    expect(groundTint(200, false, 1, Number.NaN)).toBe(wet);
    expect(groundTint(200, false, 1, -3)).toBe(wet);
  });

  it('keeps every channel inside a byte at the brightest ground', () => {
    for (const kept of [1, 0.7, groundChar(1)]) {
      for (const wet of [false, true]) {
        for (const dry of [0, 0.5, 1]) {
          const tint = groundTint(255, wet, kept, dry);
          expect(tint).toBeGreaterThanOrEqual(0);
          expect(tint).toBeLessThanOrEqual(0xffffff);
        }
      }
    }
  });

  it('chars the bank under a burnt meadow, so the scar has no green cliffs in it', () => {
    // The risers of a terrace are drawn in the colour they were born with — a
    // bank in its cover's green, a body of material in its own — and no pass
    // rewrote them, so every scarp inside a scar stayed grass-green and cut the
    // ash with a bright stripe (s90, the 1x frame). A face is ground: it takes
    // what is left of the ground above it.
    const grass = 0x6f9a45;
    expect(faceTint(grass, 1)).toBe(grass);
    const r = (t: number): number => (t >> 16) & 0xff;
    const g = (t: number): number => (t >> 8) & 0xff;
    const kept = groundChar(1);
    const burnt = faceTint(grass, kept);
    // As dark as the ground above it, to within the rounding of a byte.
    expect(g(burnt)).toBe(Math.round(g(grass) * kept));
    expect(r(burnt)).toBeLessThan(r(grass));
    // Warm instead of green: the ash is not a shadowed lawn.
    expect(g(burnt)).toBeLessThan(g(grass) * 0.5);
    expect(r(burnt) / Math.max(1, g(burnt))).toBeGreaterThan(r(grass) / g(grass));
    // Darker the fresher the burn, and never out of a byte.
    expect(g(faceTint(grass, groundChar(1)))).toBeLessThan(g(faceTint(grass, groundChar(0.5))));
    for (const k of [1, 0.7, 0.3, 0]) {
      const tint = faceTint(0xffffff, k);
      expect(tint).toBeGreaterThanOrEqual(0);
      expect(tint).toBeLessThanOrEqual(0xffffff);
    }
  });
});
