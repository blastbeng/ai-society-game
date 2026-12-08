import { describe, expect, it } from 'vitest';
import { FAUNA_SPECIES, type FaunaSpecies } from '@ais/world';
import { BODY_PX_PER_M } from '../src/render/bodysprite';
import {
  ANIMAL_ART,
  animalBounds,
  animalFrame,
  animalGeometry,
  animalView,
  type AnimalLook,
  type AnimalView,
} from '../src/render/faunaart';

/**
 * An animal is drawn from its own body, at its own size, inside its own frame.
 *
 * The three things that decide whether it reads as an animal in the world are
 * pinned here, without a canvas: the drawing is pure geometry (so it can be
 * measured), every polygon of it lies inside the texture the map bakes (so no
 * muzzle, tail, ear or antler is ever clipped), and its feet are on the ground
 * at every frame of the stride (so no animal floats above its tile or sinks into
 * it). The scale is the simulation's: shoulder metres through `BODY_PX_PER_M`.
 */

const SPECIES = Object.keys(FAUNA_SPECIES) as FaunaSpecies[];
const VIEWS: AnimalView[] = ['profile', 'front', 'back'];

function look(species: FaunaSpecies, size = 1): AnimalLook {
  return { species, size, shoulderM: FAUNA_SPECIES[species].shoulderM };
}

function px(l: AnimalLook, scale = 1): number {
  return l.shoulderM * l.size * BODY_PX_PER_M * scale;
}

/** Where the painter puts the animal's origin inside the frame. */
function origin(w: number, h: number, l: AnimalLook, scale = 1): { cx: number; floor: number } {
  return { cx: w / 2, floor: h - Math.max(1, px(l, scale) * 0.02) };
}

describe('an animal is drawn at the size its own metres give it', () => {
  it('is as tall as its shoulder height, never shrunk to fit a frame', () => {
    for (const species of SPECIES) {
      const l = look(species);
      const g = animalGeometry(l, 'profile');
      const bounds = animalBounds(l, 'profile');
      // The withers are the shoulder height: legs + torso + hump. The animal
      // stands a little above it with the neck and the head, and below it only
      // by the tail or the horns — never far.
      expect(bounds.maxY - bounds.minY).toBeGreaterThan(px(l) * 0.8);
      expect(g.ink.length).toBeGreaterThan(3);
    }
  });

  it('puts a bison above a person and a hare below it, because that is what they are', () => {
    const bison = animalFrame(look('bison'), 'profile');
    const hare = animalFrame(look('hare'), 'profile');
    expect(bison.h).toBeGreaterThan(hare.h * 3);
    expect(hare.h).toBeLessThan(30);
  });

  it('lets the size inside the species band make two animals of a herd two animals', () => {
    const small = look('deer', 0.82);
    const big = look('deer', 1.16);
    const a = animalBounds(small, 'profile');
    const b = animalBounds(big, 'profile');
    expect(b.maxY - b.minY).toBeGreaterThan((a.maxY - a.minY) * 1.3);
    expect(animalFrame(big, 'profile').w).toBeGreaterThan(animalFrame(small, 'profile').w);
  });
});

describe('the frame holds the whole animal, muzzle to tail, in every view and frame of the stride', () => {
  it('contains every polygon at 1× and at the follow zoom', () => {
    for (const species of SPECIES) {
      for (const size of [0.82, 1, 1.16]) {
        for (const view of VIEWS) {
          for (const scale of [1, 2]) {
            const l = look(species, size);
            const f = animalFrame(l, view, scale);
            const { cx, floor } = origin(f.w, f.h, l, scale);
            // Every heading the view serves, because a turned head is wider
            // than a square one and it is the frame's job to hold it too.
            const b = animalBounds(l, view, scale);
            // A margin of one ink stroke, so the outline itself is not cut.
            const ink = Math.max(0.7, px(l, scale) * 0.026);
            expect(b.minX + cx, `${species}/${view}/${size}/${scale} left`).toBeGreaterThanOrEqual(ink);
            expect(b.maxX + cx, `${species}/${view}/${size}/${scale} right`).toBeLessThanOrEqual(f.w - ink);
            expect(b.minY + floor, `${species}/${view}/${size}/${scale} top`).toBeGreaterThanOrEqual(ink);
            expect(b.maxY + floor, `${species}/${view}/${size}/${scale} bottom`).toBeLessThanOrEqual(f.h);
          }
        }
      }
    }
  });

  it('does not waste the texture: the animal fills most of the frame it is baked in', () => {
    for (const species of SPECIES) {
      const l = look(species);
      const f = animalFrame(l, 'profile');
      const b = animalBounds(l, 'profile');
      expect(b.maxX - b.minX).toBeGreaterThan(f.w * 0.45);
      expect(b.maxY - b.minY).toBeGreaterThan(f.h * 0.5);
    }
  });
});

describe('the animal is seen at an angle, never square to the camera', () => {
  it('moves the head off the axis of the barrel when the animal turns', () => {
    for (const species of SPECIES) {
      for (const view of ['front', 'back'] as AnimalView[]) {
        const middle = (turn: number): number => {
          // The head is the highest mass of the drawing: its centre tells which
          // side of the barrel it sits on.
          const g = animalGeometry(look(species), view, 0, 1, turn);
          let best = Infinity;
          let xs = 0;
          let n = 0;
          for (const s of g.ink) {
            for (const p of s.pts) if (p.y < best) best = p.y;
          }
          for (const s of g.ink) {
            for (const p of s.pts) {
              if (p.y <= best + px(look(species)) * 0.35) { xs += p.x; n++; }
            }
          }
          return n === 0 ? 0 : xs / n;
        };
        expect(middle(1), `${species}/${view} right`).toBeGreaterThan(middle(-1) + px(look(species)) * 0.05);
        expect(middle(0), `${species}/${view} middle`).toBeGreaterThan(middle(-1));
        expect(middle(0), `${species}/${view} middle`).toBeLessThan(middle(1));
      }
    }
  });
});

describe('the end views are the same animal as the profile', () => {
  it('holds the head at the profile\'s height whichever way the animal faces', () => {
    for (const species of SPECIES) {
      const l = look(species);
      const p = animalBounds(l, 'profile');
      const tall = p.maxY - p.minY;
      for (const view of ['front', 'back'] as AnimalView[]) {
        const e = animalBounds(l, view);
        // The neck of an animal facing the camera points mostly at the camera:
        // only a foreshortened part of it is drawn. A front view that towers
        // over the side view of the same animal is a llama, and every species
        // becomes a llama.
        expect(e.maxY - e.minY, `${species}/${view} height`).toBeLessThan(tall * 1.12);
        expect(e.maxY - e.minY, `${species}/${view} height`).toBeGreaterThan(tall * 0.7);
        // And it is a chest, not a blanket: the ears, the horns and the turn of
        // the head widen the silhouette, but not into something wider than the
        // animal is tall.
        expect(e.maxX - e.minX, `${species}/${view} width`).toBeLessThan((e.maxY - e.minY) * 1.12);
      }
    }
  });
});

describe('the feet stand on the ground at every frame of the stride', () => {
  it('touches the floor and never sinks through it', () => {
    for (const species of SPECIES) {
      for (const view of VIEWS) {
        const l = look(species);
        const b = animalBounds(l, view);
        // The origin is the ground; a hair of overshoot is the hoof's own edge,
        // a pixel of gap would be an animal hovering over its tile.
        expect(b.maxY, `${species}/${view}`).toBeGreaterThan(-px(l) * 0.01);
        expect(b.maxY, `${species}/${view}`).toBeLessThan(px(l) * 0.02 + 0.01);
      }
    }
  });
});

describe('the drawing is finite geometry, not a hope', () => {
  it('has no NaN, no empty polygon, and an ink pass worth the name', () => {
    for (const species of SPECIES) {
      for (const view of VIEWS) {
        const g = animalGeometry(look(species), view, 0.7);
        expect(g.ink.length, `${species}/${view} ink`).toBeGreaterThanOrEqual(5);
        for (const shape of [...g.ink, ...g.detail]) {
          expect(shape.pts.length, `${species}/${view} polygon`).toBeGreaterThanOrEqual(3);
          for (const p of shape.pts) {
            expect(Number.isFinite(p.x)).toBe(true);
            expect(Number.isFinite(p.y)).toBe(true);
          }
          expect(shape.fill).toMatch(/^#[0-9a-f]{6}$/i);
        }
      }
    }
  });

  it('is deterministic: the same look draws the same polygons', () => {
    const a = animalGeometry(look('wolf'), 'profile', 0.3);
    const b = animalGeometry(look('wolf'), 'profile', 0.3);
    expect(JSON.stringify(a)).toBe(JSON.stringify(b));
  });

  it('swings the legs with the stride and keeps the head where it is', () => {
    const l = look('deer');
    /** The footprint of the hooves this half of the stride: their span. */
    const hooves = (gait: number): { lo: number; hi: number } => {
      const shapes = animalGeometry(l, 'profile', gait).ink.filter((s) => s.fill === '#2b2118');
      expect(shapes.length).toBe(4);
      const xs = shapes.map((s) => s.pts.reduce((sum, p) => sum + p.x, 0) / s.pts.length);
      return { lo: Math.min(...xs), hi: Math.max(...xs) };
    };
    const top = (gait: number): number => {
      let minY = Infinity;
      for (const s of animalGeometry(l, 'profile', gait).ink) {
        for (const p of s.pts) if (p.y < minY) minY = p.y;
      }
      return minY;
    };
    // The feet travel fore and aft around the standing position: that is a
    // stride, not a set of legs marching in place.
    expect(hooves(1).hi).toBeGreaterThan(hooves(0).hi + px(l) * 0.03);
    expect(hooves(1).lo).toBeLessThan(hooves(0).lo - px(l) * 0.03);
    expect(hooves(-1).hi).toBeGreaterThan(hooves(0).hi + px(l) * 0.03);
    expect(hooves(-1).lo).toBeLessThan(hooves(0).lo - px(l) * 0.03);
    // The body does not: an animal walking does not bob its own head out of its
    // frame, and the frame was sized on the worst phase of the stride.
    expect(top(-1)).toBeCloseTo(top(1), 6);
  });
});

describe('three views, eight directions', () => {
  it('uses the person\'s grammar: east and west are profiles, south is the front', () => {
    expect(animalView(0)).toBe('profile');
    expect(animalView(4)).toBe('profile');
    for (const d of [1, 2, 3]) expect(animalView(d)).toBe('front');
    for (const d of [5, 6, 7]) expect(animalView(d)).toBe('back');
    expect(animalView(8)).toBe('profile');
    expect(animalView(-1)).toBe('back');
    expect(animalView(2.4)).toBe('front');
  });
});

describe('the morphology table is anatomy, not a costume', () => {
  it('builds every animal out of a torso on legs that add up to its stature', () => {
    for (const species of SPECIES) {
      const art = ANIMAL_ART[species];
      const stature = art.leg + art.depth + art.hump;
      expect(stature, species).toBeGreaterThan(0.85);
      expect(stature, species).toBeLessThan(1.45);
      // A head is smaller than the trunk it is carried on, in every species.
      expect(art.head, species).toBeLessThan(art.depth);
      expect(art.legW, species).toBeGreaterThan(0);
      expect(art.legW, species).toBeLessThan(art.depth);
    }
  });

  it('gives every animal the body its biology needs', () => {
    // A hare crouches on folded hind legs; a bison carries a hump; a camel
    // stands on high knees; a wolf's coat has no horns but a heavy tail.
    expect(ANIMAL_ART.hare.thigh).toBeGreaterThan(2);
    expect(ANIMAL_ART.hare.hind).toBeGreaterThan(1.2);
    expect(ANIMAL_ART.bison.hump).toBeGreaterThan(0.25);
    expect(ANIMAL_ART.camel.leg).toBeGreaterThan(0.65);
    expect(ANIMAL_ART.wolf.sweep).toBe('none');
    expect(ANIMAL_ART.wolf.bushy).toBeGreaterThan(0.9);
    expect(ANIMAL_ART.ibex.sweep).toBe('curved');
    expect(ANIMAL_ART.deer.sweep).toBe('antler');
    expect(ANIMAL_ART.lion.ruff).toBe('head');
  });
});
