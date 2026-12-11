import { describe, expect, it } from 'vitest';
import { COAST_STYLES, edgePixels, LAVA_CRUST, type EdgePixel } from '../src/ui/coast.ts';
import { Shape } from '../src/game/tiles.ts';

const water = COAST_STYLES.Remastered;
/** Neighbours: `north` above, the kind's own everywhere else. */
const northOf = (north: number, own: number) => (dx: number, dy: number) => (dx === 0 && dy === -1 ? north : own);
/** How many rows down column `px` the ground reaches. */
const depth = (pixels: EdgePixel[], px: number) => {
  let d = 0;
  while (d < 16 && pixels[d * 16 + px].ground !== null) d++;
  return d;
};

describe("Remastered's wandering edges", () => {
  it('leave open water and a lake of lava alone', () => {
    expect(edgePixels('water', 10, 10, () => Shape.Water, water)).toBeNull();
    expect(edgePixels('lava', 10, 10, () => Shape.Lava, LAVA_CRUST)).toBeNull();
  });

  it('let grass and woods reach over into the water, as grass, and wander along the shore', () => {
    for (const land of [Shape.Grass, Shape.Forest]) {
      const depths = new Set<number>();
      for (let x = 0; x < 8; x++) {
        const pixels = edgePixels('water', x, 20, northOf(land, Shape.Water), water)!;
        for (const p of pixels) if (p.ground !== null) expect(p.ground).toBe(Shape.Grass);
        for (let px = 0; px < 16; px++) {
          depths.add(depth(pixels, px));
          expect(depth(pixels, px)).toBeLessThanOrEqual(6);
        }
        expect(pixels.slice(10 * 16).every((p) => p.ground === null && p.colour === null)).toBe(true); // open water below
      }
      expect(depths.size).toBeGreaterThan(3); // not a straight line
    }
  });

  it('run on unbroken from one square to the next', () => {
    for (let x = 0; x < 20; x++) {
      const left = edgePixels('water', x, 5, northOf(Shape.Grass, Shape.Water), water)!;
      const right = edgePixels('water', x + 1, 5, northOf(Shape.Grass, Shape.Water), water)!;
      expect(Math.abs(depth(left, 15) - depth(right, 0))).toBeLessThanOrEqual(1);
    }
  });

  it('keep a mountain, a wall or a town on its square: only the sand, or the crust, along it', () => {
    const shore = edgePixels('water', 3, 3, northOf(Shape.Mountains, Shape.Water), water)!;
    expect(shore.every((p) => p.ground === null)).toBe(true);
    expect(shore.slice(0, 16).filter((p) => p.colour !== null).length).toBeGreaterThan(10); // the sand, speckled
    const crust = edgePixels('lava', 3, 3, northOf(Shape.Wall, Shape.Lava), LAVA_CRUST)!;
    expect(crust.every((p) => p.ground === null)).toBe(true);
    expect(crust.slice(0, 16).filter((p) => p.colour !== null).length).toBeGreaterThan(10);
  });

  it("let a castle's floor reach over the lava as floor", () => {
    let reached = 0;
    for (let x = 0; x < 8; x++) {
      const pixels = edgePixels('lava', x, 40, northOf(Shape.Floor, Shape.Lava), LAVA_CRUST)!;
      for (const p of pixels) {
        if (p.ground === null) continue;
        expect(p.ground).toBe(Shape.Floor);
        reached++;
      }
    }
    expect(reached).toBeGreaterThan(0);
  });
});
