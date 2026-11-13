import { describe, expect, it } from 'vitest';
import { TREE_SIZES, TREE_VARIANTS, type TreeSpecies } from '@ais/world';
import {
  PIXELS_PER_METRE, TREE_DRAWN_PX, TREE_SCALE_RANGE, TREE_SPECIMENS, VEGETATION_DRAWN_SCALE, WIDE_SPECIES,
  bandMetres, bandPx, seedAt, treeDrawnPx, treeDrawnWidth, treeFrame, treeScale, treeSpecimen, undergrowthCount,
} from '../src/render/flora';
import { HUMAN_HEIGHT_PX } from '../src/render/iso';

/**
 * The forest is a population, not a row of clones.
 *
 * These tests pin the two halves of the contract: every species is drawn from
 * art of its own size (eight bands, geometrically spaced), and the band a tree
 * belongs to is corrected by a small scale — never a sapling inflated into a
 * giant.
 */

const SPECIES = Object.keys(TREE_SIZES) as TreeSpecies[];

describe('vegetation is drawn at its own size', () => {
  it('spaces the eight silhouettes geometrically across the species range', () => {
    for (const species of SPECIES) {
      const heights = Array.from({ length: TREE_VARIANTS }, (_, b) => treeFrame(species, b).h);
      for (let i = 1; i < heights.length; i++) {
        expect(heights[i]).toBeGreaterThan(heights[i - 1]);
        // Every band is the same relative step of growth: the ratio between two
        // neighbours never varies by more than a rounding pixel.
        const ratio = heights[i] / heights[i - 1];
        const ideal = Math.pow(TREE_DRAWN_PX[species][1] / TREE_DRAWN_PX[species][0], 1 / (TREE_VARIANTS - 1));
        expect(Math.abs(ratio - ideal)).toBeLessThan(0.09);
      }
      expect(heights[0]).toBe(TREE_DRAWN_PX[species][0]);
      expect(heights[heights.length - 1]).toBe(TREE_DRAWN_PX[species][1]);
    }
  });

  it('maps stature to a drawn height that grows with the tree and never leaves the frame', () => {
    for (const species of SPECIES) {
      const [lo, hi] = TREE_SIZES[species];
      let previous = 0;
      for (let i = 0; i <= 10; i++) {
        const metres = lo + ((hi - lo) * i) / 10;
        const px = treeDrawnPx(species, metres);
        expect(px).toBeGreaterThanOrEqual(TREE_DRAWN_PX[species][0]);
        expect(px).toBeLessThanOrEqual(TREE_DRAWN_PX[species][1]);
        if (i > 0) expect(px).toBeGreaterThanOrEqual(previous);
        previous = px;
      }
      expect(treeDrawnPx(species, lo)).toBeLessThan(treeDrawnPx(species, hi));
    }
  });

  it('corrects inside a band, and only by a little', () => {
    const [min, max] = TREE_SCALE_RANGE;
    for (const species of SPECIES) {
      const [lo, hi] = TREE_SIZES[species];
      for (let band = 0; band < TREE_VARIANTS; band++) {
        const centre = bandMetres(species, band);
        for (const metres of [lo, centre * 0.9, centre, centre * 1.1, hi]) {
          const scale = treeScale(species, band, Math.max(lo, Math.min(hi, metres)));
          expect(scale).toBeGreaterThanOrEqual(min);
          expect(scale).toBeLessThanOrEqual(max);
          // The art fills its band: the correction is never a small tree blown up.
          if (Math.abs(metres - centre) / centre < 0.12) expect(scale).toBeGreaterThan(0.75);
        }
      }
    }
  });

  it('keeps the documented band heights in the atlas', () => {
    for (const species of SPECIES) {
      for (let band = 0; band < TREE_VARIANTS; band++) {
        const frame = treeFrame(species, band);
        expect(frame.h).toBe(Math.round(bandPx(species, band)));
        // A tree is taller than it is wide, a bush wider than it is tall — after
        // the painter's fit, which is the silhouette the player actually sees
        // (the frame itself is wider so that no crown is cut by its own edge).
        const aspect = treeDrawnWidth(species, band) / frame.h;
        // The low life forms lie wider than tall — a rosette, an umbrella, a
        // bush — and everything that stands up is taller than wide (see
        // `WIDE_SPECIES`).
        if (WIDE_SPECIES[species]) expect(aspect).toBeGreaterThan(1);
        else expect(aspect).toBeLessThan(1);
      }
    }
  });

  it('makes a wood of saplings, adults and giants, and a person standing in it', () => {
    const [lo, hi] = TREE_SIZES.pine;
    const sapling = treeDrawnPx('pine', lo);
    const giant = treeDrawnPx('pine', hi);
    // The shortest pine is below a person, the tallest is several people: this is
    // the range the complaint "all the trees are the same height" was about.
    expect(sapling).toBeLessThan(HUMAN_HEIGHT_PX);
    expect(giant).toBeGreaterThan(HUMAN_HEIGHT_PX * 3);
    // The foreshortening is the documented one, not an accident.
    expect(TREE_DRAWN_PX.pine[1]).toBeCloseTo(hi * PIXELS_PER_METRE * VEGETATION_DRAWN_SCALE, -1);
  });
});


describe('a wood is a population of individuals, not one tree stamped out', () => {
  it('picks a shape specimen deterministically from the tile seed', () => {
    expect(treeSpecimen(0.314)).toBe(treeSpecimen(0.314));
    expect(treeSpecimen(0.314)).not.toBe(TREE_SPECIMENS); // in range
    const seen = new Set<number>();
    for (let i = 0; i < 400; i++) {
      const s = treeSpecimen(i / 400);
      expect(s).toBeGreaterThanOrEqual(0);
      expect(s).toBeLessThan(TREE_SPECIMENS);
      seen.add(s);
    }
    // A whole wood draws from every specimen — never clustered on one shape.
    expect(seen.size).toBe(TREE_SPECIMENS);
  });

  it('gives neighbouring tiles different art decisions, and one tile one decision', () => {
    for (const seed of [0.13, 0.5, 0.77]) {
      expect(seedAt(seed, 1)).toBe(seedAt(seed, 1));
      expect(seedAt(seed, 1)).not.toBe(seedAt(seed, 2));
    }
    // Two arbitrary neighbours of a shared world decide differently somewhere.
    let differ = false;
    for (let i = 0; i < 50 && !differ; i++) differ = seedAt(i / 50, 4) !== seedAt((i + 1) / 50, 4);
    expect(differ).toBe(true);
  });

  it('lets some forest floors carry undergrowth and leaves others bare', () => {
    let planted = 0;
    for (let i = 0; i < 200; i++) {
      const c = undergrowthCount(i / 200);
      expect(c).toBeGreaterThanOrEqual(0);
      expect(c).toBeLessThanOrEqual(2);
      if (c > 0) planted++;
    }
    // Enough to read as a floor of a stand, sparse enough to read as chance.
    expect(planted).toBeGreaterThan(60);
    expect(planted).toBeLessThan(150);
  });
});
