/**
 * coast.ts
 *
 * Coastlines, for the Remastered, Standard and Nintendo tile sets: a water square
 * shows surf along whatever land is beside it, the way the NES game's
 * shores did, where the other sets keep the Apple II's plain water. The map
 * is unchanged; this only draws over the water.
 *
 * Each water square is drawn over by a piece chosen by which of its eight
 * neighbours are land (`coastMask`). The piece is worked out pixel by pixel
 * on the tiles' 16-pixel grid: how far each pixel is from the nearest land
 * (straight in from a side, round from a corner), and the set's style says
 * what that distance shows (`COAST_STYLES`): a speckled fringe of foam
 * thinning out over three pixels. The speckle is a fixed noise, so it holds
 * still from frame to frame, in four patterns that alternate across the map
 * so neighbouring shores do not repeat.
 */

import { Shape } from '../game/tiles.ts';

/**
 * A set's surf, in bands out from the land, a pixel wide each: in each, the speckle's noise (0 to 1) picks the first
 * colour whose share it is under, counted up through the list, and past the last the water shows.
 */
export type CoastStyle = [colour: string, upTo: number][][];

/** The sets with coastlines, and their surf. */
export const COAST_STYLES: Record<string, CoastStyle> = {
  // The Ultima V port's Remastered shore: a fringe of sand at the waterline (its SHORE_SAND), then its shallows' lighter blue.
  Remastered: [
    [
      ['#9c8452', 0.3],
      ['#8a7448', 0.6],
      ['#7a6640', 0.9],
    ],
    [
      ['#7a6640', 0.2],
      ['#34416f', 0.85],
    ],
    [['#34416f', 0.45]],
  ],
  // White foam, thinning into pale blues over our water.
  Standard: [[['#e4f6ff', 0.85]], [['#bfe9ff', 0.55]], [['#9fdcff', 0.22]]],
  // The NES palette's white and light blue, as Ultima: Exodus drew its surf.
  Nintendo: [
    [
      ['#fcfcfc', 0.8],
      ['#3cbcfc', 1],
    ],
    [
      ['#fcfcfc', 0.5],
      ['#3cbcfc', 0.8],
    ],
    [['#3cbcfc', 0.3]],
  ],
};

/** What a pixel `d` pixels from the land shows in `style`, `noise` deciding the speckle: a colour, or nothing. */
export function surfAt(style: CoastStyle, d: number, noise: number): string | null {
  const band = style[Math.floor(d)];
  return band?.find(([, upTo]) => noise < upTo)?.[0] ?? null;
}

/**
 * The sets whose shore runs only along the land itself, by the shapes that are (game/tiles.ts Shape): Remastered's,
 * as the Ultima V port draws its shore only by soft ground - not along a castle's moat, where the water meets paving
 * and walls. In every other set with coastlines all that is not water is land.
 */
const NATURAL_SHORES: Record<string, ReadonlySet<number>> = {
  Remastered: new Set([Shape.Grass, Shape.Brush, Shape.Forest, Shape.Mountains, Shape.Dungeon, Shape.Town, Shape.Castle]),
};

/** Whether a square of `shape` beside the water has a shore drawn along it in `setName` (water and the void never). */
export function shoreBy(setName: string, shape: number): boolean {
  if (shape === Shape.Water || shape === Shape.Void) return false;
  return NATURAL_SHORES[setName]?.has(shape) ?? true;
}

/** The neighbours as bits of a mask, clockwise from north. */
export const NORTH = 1;
export const NORTH_EAST = 2;
export const EAST = 4;
export const SOUTH_EAST = 8;
export const SOUTH = 16;
export const SOUTH_WEST = 32;
export const WEST = 64;
export const NORTH_WEST = 128;
const AROUND: [number, number, number][] = [
  [0, -1, NORTH],
  [1, -1, NORTH_EAST],
  [1, 0, EAST],
  [1, 1, SOUTH_EAST],
  [0, 1, SOUTH],
  [-1, 1, SOUTH_WEST],
  [-1, 0, WEST],
  [-1, -1, NORTH_WEST],
];

/** Which neighbours of a water square are land, `land(dx, dy)` saying of each: 0 for none, open sea. */
export function coastMask(land: (dx: number, dy: number) => boolean): number {
  let mask = 0;
  for (const [dx, dy, bit] of AROUND) if (land(dx, dy)) mask |= bit;
  return mask;
}

/** The speckle's noise at a pixel of one of the four patterns: fixed, so the surf holds still. */
function noise(px: number, py: number, pattern: number): number {
  let h = (px * 374761393 + py * 668265263 + pattern * 2246822519) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

/** The pattern a map square uses, from its place: the four alternate across the map. */
export function coastPattern(x: number, y: number): number {
  return (((x * 7 + y * 13) % 4) + 4) % 4;
}

/** The 16x16 pixels of the piece for `mask`, row by row: a colour where there is surf, null where the water shows. */
export function coastPixels(mask: number, style: CoastStyle, pattern: number): (string | null)[] {
  const out: (string | null)[] = [];
  const has = (bit: number) => (mask & bit) !== 0;
  for (let py = 0; py < 16; py++) {
    for (let px = 0; px < 16; px++) {
      let d = Infinity;
      if (has(NORTH)) d = Math.min(d, py);
      if (has(SOUTH)) d = Math.min(d, 15 - py);
      if (has(WEST)) d = Math.min(d, px);
      if (has(EAST)) d = Math.min(d, 15 - px);
      // Round from a corner where only the diagonal is land, so the surf turns a point of land smoothly.
      const corner = (cx: number, cy: number) => Math.max(0, Math.hypot(px + 0.5 - cx, py + 0.5 - cy) - 0.5);
      if (has(NORTH_WEST)) d = Math.min(d, corner(0, 0));
      if (has(NORTH_EAST)) d = Math.min(d, corner(16, 0));
      if (has(SOUTH_WEST)) d = Math.min(d, corner(0, 16));
      if (has(SOUTH_EAST)) d = Math.min(d, corner(16, 16));
      out.push(d === Infinity ? null : surfAt(style, d, noise(px, py, pattern)));
    }
  }
  return out;
}

/** Draws the coast pieces for a tile set, each made once and kept. */
export class CoastPainter {
  private pieces = new Map<string, HTMLCanvasElement>();

  /** Whether `setName` has coastlines. */
  has(setName: string): boolean {
    return setName in COAST_STYLES;
  }

  /** Draw over the water square at (dx, dy), `size` pixels, the surf for `mask` in `setName`'s style. */
  draw(ctx: CanvasRenderingContext2D, setName: string, mask: number, pattern: number, dx: number, dy: number, size: number): void {
    const style = COAST_STYLES[setName];
    if (!style || mask === 0) return;
    const key = `${setName}:${mask}:${pattern}`;
    let piece = this.pieces.get(key);
    if (!piece) {
      piece = document.createElement('canvas');
      piece.width = piece.height = 16;
      const pctx = piece.getContext('2d')!;
      coastPixels(mask, style, pattern).forEach((colour, i) => {
        if (!colour) return;
        pctx.fillStyle = colour;
        pctx.fillRect(i % 16, Math.floor(i / 16), 1, 1);
      });
      this.pieces.set(key, piece);
    }
    const smoothing = ctx.imageSmoothingEnabled;
    ctx.imageSmoothingEnabled = false;
    ctx.drawImage(piece, dx, dy, size, size);
    ctx.imageSmoothingEnabled = smoothing;
  }
}

// ---------------------------------------------------------------------------
// Wandering edges (Remastered), after the Ultima IV and V ports' Remastered shores: where soft ground meets the water,
// or lava, the edge is not the square's but wanders by a noise of the world's own pixels, running on unbroken from
// square to square - the ground reaching over into the water's or the lava's square in little points and bulges, a
// wood's or a thicket's as the grass it grows in. Hard ground (a mountain, a wall, a town) keeps its square. Along the
// wandering edge, the water has the set's sand and shallows (COAST_STYLES), the lava a dark crust. All of it on the
// tiles' 16-pixel grid, as their own pixels are.
// ---------------------------------------------------------------------------

/** The squares whose edges wander: the water and the lava. */
export type EdgeKind = 'water' | 'lava';

/** The ground that reaches over a water or lava square's edge; any other land keeps its square. */
const SOFT: Record<EdgeKind, ReadonlySet<number>> = {
  water: new Set([Shape.Grass, Shape.Brush, Shape.Forest]),
  lava: new Set([Shape.Floor, Shape.Grass, Shape.Brush, Shape.Forest]),
};

/** How far, in the tiles' pixels, ground may reach over the edge at most. */
const REACH: Record<EdgeKind, number> = { water: 6, lava: 2.5 };

/** Lava's crust along its edge: near black at the ground, then a burnt red thinning into the flow. */
export const LAVA_CRUST: CoastStyle = [
  [
    ['#1a100c', 0.8],
    ['#3a1a10', 1],
  ],
  [
    ['#3a1a10', 0.55],
    ['#5c2410', 0.8],
  ],
  [['#5c2410', 0.3]],
];

/** Whether a square of `shape` beside one of `kind` makes an edge there (the void and its own kind never). */
export function edgeBy(kind: EdgeKind, shape: number): boolean {
  if (shape < 0 || shape === Shape.Void) return false;
  if (kind === 'water') return shoreBy('Remastered', shape);
  return shape !== Shape.Lava;
}

/** What a soft square shows where it reaches over: a floor its own, any other ground its grass. */
export function groundOf(shape: number): number {
  return shape === Shape.Floor ? Shape.Floor : Shape.Grass;
}

/** A fixed hash of a line and a place along it, 0 to 1. */
function hash(seed: number, i: number): number {
  let h = (seed * 1597334677 + i * 3812015801) | 0;
  h = Math.imul(h ^ (h >>> 15), 2246822519);
  h = Math.imul(h ^ (h >>> 13), 3266489917);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

/** The map's side in pixels of the tiles: the noise wraps with it, as the world map does. */
const WORLD_PX = 64 * 16;
/** How far apart the noise's points lie along a line, in pixels: a divisor of WORLD_PX. */
const STEP = 8;

/** A smooth noise along line `seed`, 0 to 1, rising and falling every STEP pixels or so, wrapping with the world. */
function along(seed: number, t: number): number {
  const points = WORLD_PX / STEP;
  const u = (((t % WORLD_PX) + WORLD_PX) % WORLD_PX) / STEP;
  const i = Math.floor(u);
  const f = u - i;
  const s = (1 - Math.cos(f * Math.PI)) / 2;
  return hash(seed, i) * (1 - s) + hash(seed, (i + 1) % points) * s;
}

/** A square's line index, wrapping with the world. */
const wrap = (n: number) => ((n % 64) + 64) % 64;

/** One pixel of a wandering edge's piece: the ground reaching over (its shape), a band's colour, or neither (the square shows). */
export interface EdgePixel {
  ground: number | null;
  colour: string | null;
}

/**
 * The 16x16 pixels of the piece over the `kind` square at map (x, y) - `around(dx, dy)` the shape of each neighbour,
 * or -1 where none is known - row by row. Null where the square has no edge at all.
 */
export function edgePixels(
  kind: EdgeKind,
  x: number,
  y: number,
  around: (dx: number, dy: number) => number,
  style: CoastStyle,
): EdgePixel[] | null {
  const soft = SOFT[kind];
  const reach = REACH[kind];
  // Each side: whether it is an edge, how far its ground reaches at each pixel along it, and the ground.
  // A side's line is shared with the square beyond, and named alike from both, so the edge runs on unbroken.
  type Side = { edge: boolean; ground: number | null; reachAt: (t: number) => number };
  const side = (dx: number, dy: number, seed: number): Side => {
    const shape = around(dx, dy);
    const edge = edgeBy(kind, shape);
    const isSoft = edge && soft.has(shape);
    return { edge, ground: isSoft ? groundOf(shape) : null, reachAt: (t) => (isSoft ? reach * along(seed, t) : 0) };
  };
  // Lines: horizontal ones by the row of squares below them, vertical ones by the column to their right; odd and even
  // seeds keep the two apart.
  const north = side(0, -1, wrap(y) * 2);
  const south = side(0, 1, wrap(y + 1) * 2);
  const west = side(-1, 0, wrap(x) * 2 + 1 + 4096);
  const east = side(1, 0, wrap(x + 1) * 2 + 1 + 4096);
  const corners = [
    { dx: -1, dy: -1, cx: 0, cy: 0 },
    { dx: 1, dy: -1, cx: 16, cy: 0 },
    { dx: -1, dy: 1, cx: 0, cy: 16 },
    { dx: 1, dy: 1, cx: 16, cy: 16 },
  ].map((c) => {
    const shape = around(c.dx, c.dy);
    const edge = edgeBy(kind, shape);
    const isSoft = edge && soft.has(shape);
    // A corner's point reaches by the noise at that corner of the world, so the two squares it touches agree.
    const r = isSoft ? reach * along(9973 + wrap(y + (c.cy >> 4)) * 131, (x + (c.cx >> 4)) * 16) : 0;
    return { ...c, edge, ground: isSoft ? groundOf(shape) : null, r };
  });
  if (![north, south, west, east].some((s) => s.edge) && !corners.some((c) => c.edge)) return null;

  const out: EdgePixel[] = [];
  for (let py = 0; py < 16; py++) {
    for (let px = 0; px < 16; px++) {
      const wx = x * 16 + px;
      const wy = y * 16 + py;
      // How far past each edge this pixel lies (below 0: the ground beyond reaches it), and whose ground.
      let d = Infinity;
      let ground: number | null = null;
      const take = (dist: number, g: number | null) => {
        if (dist < d) [d, ground] = [dist, g];
      };
      if (north.edge) take(py + 0.5 - north.reachAt(wx), north.ground);
      if (south.edge) take(15.5 - py - south.reachAt(wx), south.ground);
      if (west.edge) take(px + 0.5 - west.reachAt(wy), west.ground);
      if (east.edge) take(15.5 - px - east.reachAt(wy), east.ground);
      for (const c of corners) {
        if (!c.edge) continue;
        take(Math.hypot(px + 0.5 - c.cx, py + 0.5 - c.cy) - 0.5 - c.r, c.ground);
      }
      if (d < 0 && ground !== null) out.push({ ground, colour: null });
      else out.push({ ground: null, colour: d === Infinity ? null : surfAt(style, Math.max(0, d), noise(wx, wy, 0)) });
    }
  }
  return out;
}

/** What the wandering edges need of a tile set: its tiles drawn, and their size on the sheet. */
export interface EdgeTiles {
  readonly tileSize: number;
  drawShape(ctx: CanvasRenderingContext2D, shape: number, dx: number, dy: number, size: number): void;
}

/** Draws Remastered's wandering edges, each square's piece made once and kept (per map, place and neighbours). */
export class EdgePainter {
  private pieces = new Map<string, HTMLCanvasElement | null>();
  private grounds = new Map<number, HTMLCanvasElement>();

  /** Draw over the `kind` square at map (x, y), at (dx, dy) and `size` on screen. */
  draw(
    ctx: CanvasRenderingContext2D,
    tiles: EdgeTiles,
    kind: EdgeKind,
    x: number,
    y: number,
    around: (dx: number, dy: number) => number,
    dx: number,
    dy: number,
    size: number,
  ): void {
    const sig = [-1, 0, 1].flatMap((oy) => [-1, 0, 1].map((ox) => around(ox, oy))).join(',');
    const key = `${kind}:${wrap(x)},${wrap(y)}:${sig}`;
    let piece = this.pieces.get(key);
    if (piece === undefined) {
      if (this.pieces.size > 4000) this.pieces.clear(); // a long journey's worth; made again as they come into view
      piece = this.make(tiles, kind, x, y, around);
      this.pieces.set(key, piece);
    }
    if (!piece) return;
    const smoothing = ctx.imageSmoothingEnabled;
    ctx.imageSmoothingEnabled = false;
    ctx.drawImage(piece, dx, dy, size, size);
    ctx.imageSmoothingEnabled = smoothing;
  }

  private ground(tiles: EdgeTiles, shape: number): HTMLCanvasElement {
    let g = this.grounds.get(shape);
    if (!g) {
      g = document.createElement('canvas');
      g.width = g.height = tiles.tileSize;
      tiles.drawShape(g.getContext('2d')!, shape, 0, 0, tiles.tileSize);
      this.grounds.set(shape, g);
    }
    return g;
  }

  private make(
    tiles: EdgeTiles,
    kind: EdgeKind,
    x: number,
    y: number,
    around: (dx: number, dy: number) => number,
  ): HTMLCanvasElement | null {
    const style = kind === 'water' ? COAST_STYLES.Remastered : LAVA_CRUST;
    const pixels = edgePixels(kind, x, y, around, style);
    if (!pixels) return null;
    const n = tiles.tileSize;
    const hi = n / 16;
    const piece = document.createElement('canvas');
    piece.width = piece.height = n;
    const pctx = piece.getContext('2d')!;
    pixels.forEach((p, i) => {
      const [px, py] = [(i % 16) * hi, Math.floor(i / 16) * hi];
      if (p.ground !== null) pctx.drawImage(this.ground(tiles, p.ground), px, py, hi, hi, px, py, hi, hi);
      else if (p.colour) {
        pctx.fillStyle = p.colour;
        pctx.fillRect(px, py, hi, hi);
      }
    });
    return piece;
  }
}
