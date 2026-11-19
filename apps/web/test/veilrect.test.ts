import { describe, expect, it } from 'vitest';
import { ZOOM_LEVELS } from '../src/render/iso';
import { VEIL_MARGIN_PX, veilRect } from '../src/render/veilrect';

/**
 * The graded rectangle covers the screen, at every zoom and every camera.
 *
 * The night and the storm are painted inside the scene, so their rectangle is
 * the viewport in world units (`veilrect.ts`). Get it wrong and the darkness is
 * a rectangle of the old size: an operator saw exactly that — "a dark rectangle
 * when I zoom out at night" — because the rectangle was recomputed by
 * `applyCamera` alone, which a zoom and a drag never call.
 *
 * These tests hold the geometry: whatever the camera does, the graded rectangle
 * projected back to the screen must contain it. The engine's part of the
 * contract — that it recomputes on every path — is what `placeVeils` does now.
 */

/** The rect as the player sees it: world units scaled and placed by the layer. */
function onScreen(rect: { x: number; y: number; w: number; h: number }, zoom: number, layerX: number, layerY: number) {
  return {
    left: layerX + rect.x * zoom,
    top: layerY + rect.y * zoom,
    right: layerX + (rect.x + rect.w) * zoom,
    bottom: layerY + (rect.y + rect.h) * zoom,
  };
}

function expectCovers(screenW: number, screenH: number, zoom: number, layerX: number, layerY: number): void {
  const box = onScreen(veilRect(screenW, screenH, zoom, layerX, layerY), zoom, layerX, layerY);
  expect(box.left).toBeLessThanOrEqual(0);
  expect(box.top).toBeLessThanOrEqual(0);
  expect(box.right).toBeGreaterThanOrEqual(screenW);
  expect(box.bottom).toBeGreaterThanOrEqual(screenH);
}

describe('the veil rectangle', () => {
  it('covers the screen at every shipped zoom level, from any camera position', () => {
    const cameras = [
      { x: 0, y: 0 },
      { x: -1837, y: 421 },
      { x: 900, y: -2200 },
      { x: 12345, y: 6789 },
    ];
    for (const zoom of ZOOM_LEVELS) {
      for (const cam of cameras) {
        for (const [w, h] of [[1600, 1000], [390, 844], [2560, 1440]]) {
          expectCovers(w, h, zoom, cam.x, cam.y);
        }
      }
    }
  });

  it('still covers the screen right after a zoom-out, which is where it broke', () => {
    // The engine places the layer at the cursor: the world point under the
    // pointer stays under it. This is the exact transform `zoomTo` writes.
    const screenW = 1600;
    const screenH = 1000;
    const px = 800;
    const py = 500;
    let zoom = 1;
    let layerX = -2400;
    let layerY = -1300;
    const wx = (px - layerX) / zoom;
    const wy = (py - layerY) / zoom;

    for (const target of [0.75, 0.5, 0.35, 0.25, 0.1]) {
      layerX = px - wx * target;
      layerY = py - wy * target;
      zoom = target;
      // A veil kept at the previous size is what a player saw as a dark
      // rectangle; the rectangle must be recomputed from the new transform.
      expectCovers(screenW, screenH, zoom, layerX, layerY);
    }
  });

  it('is exactly the viewport plus the documented margin', () => {
    const r = veilRect(1600, 1000, 2, -100, -50);
    const m = VEIL_MARGIN_PX / 2;
    expect(r.x).toBeCloseTo(50 - m, 10);
    expect(r.y).toBeCloseTo(25 - m, 10);
    expect(r.w).toBeCloseTo(800 + 2 * m, 10);
    expect(r.h).toBeCloseTo(500 + 2 * m, 10);
  });

  it('never grows without bound: a degenerate zoom is read as 1', () => {
    const r = veilRect(1600, 1000, 0, 0, 0);
    expect(Number.isFinite(r.w)).toBe(true);
    expect(r.w).toBe(1600 + VEIL_MARGIN_PX * 2);
  });
});
