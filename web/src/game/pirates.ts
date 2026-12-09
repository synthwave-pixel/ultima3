/**
 * pirates.ts
 *
 * Ship help (this port; a Gameplay setting, on under the Modern and Story rules, off under Classic). On the Apple II a
 * party that lost its ship - to Lord British's mercy, a new party, the whirlpool - had only the pirates to take one
 * from, and a pirate was about one wandering monster in forty, put anywhere on the map's water. With ship help:
 *
 * - A party on the coast with no ship near draws a pirate: the next wandering monster is a pirate, put on water it can
 *   sail in from, out of sight. Then none is sent for a while.
 * - With every slot of the monster table taken, the pirate takes the place of the creature farthest from the party.
 * - The ships left on Sosaria are kept when it is put back as it was (World.resetSosaria), and the one the party was
 *   aboard with them.
 * - No more than SHIP_LIMIT ships lie on Sosaria at once: past it, the one farthest from the party is gone.
 */

import type { World } from './world.ts';
import { Location } from './party.ts';
import { MapValue } from './tiles.ts';
import { MONSTER_SLOTS } from './monsterTable.ts';

/** The most ships left lying on Sosaria. */
export const SHIP_LIMIT = 8;
/** No ship within this many squares (three times the view's reach of 5, and a bit) before a pirate is sent. */
export const PIRATE_REACH = 16;
/** Turns on Sosaria between one pirate sent and the next. */
export const PIRATE_WAIT = 150;
/** A pirate sent is put this many moves of water from the party: past the view's edge, and not too far to come. */
const NEAREST = 7;
const FARTHEST = 12;

const SIZE = 64;
const STEPS: [number, number][] = [
  [-1, -1],
  [0, -1],
  [1, -1],
  [-1, 0],
  [1, 0],
  [-1, 1],
  [0, 1],
  [1, 1],
];

/** Squares between two points of Sosaria, which wraps at its edges; a diagonal step is one. */
export function seaDistance(ax: number, ay: number, bx: number, by: number): number {
  const dx = Math.abs(ax - bx) % SIZE;
  const dy = Math.abs(ay - by) % SIZE;
  return Math.max(Math.min(dx, SIZE - dx), Math.min(dy, SIZE - dy));
}

const wrap = (v: number) => ((v % SIZE) + SIZE) % SIZE;

/** A party on Sosaria, on foot or horseback, on land beside the sea. */
export function onCoast(world: World): boolean {
  if (world.party.location !== Location.Sosaria || world.party.shape === 0x16) return false;
  if (world.getXYVal(world.x, world.y) === MapValue.Water) return false;
  return STEPS.some(([dx, dy]) => world.getXYVal(world.x + dx, world.y + dy) === MapValue.Water);
}

/** The ships lying on Sosaria's map (not one the party is aboard). */
export function shipsOnSosaria(world: World): { x: number; y: number }[] {
  const tiles = world.surface.tiles;
  const out: { x: number; y: number }[] = [];
  for (let i = 0; i < tiles.length; i++) if (tiles[i] === MapValue.Frigate) out.push({ x: i % SIZE, y: Math.floor(i / SIZE) });
  return out;
}

/** Does the party have a ship: aboard one, or one lying anywhere on Sosaria? */
export function hasShip(world: World): boolean {
  return world.party.shape === 0x16 || shipsOnSosaria(world).length > 0;
}

/** A ship or a pirate within `reach` of the party. */
function shipNear(world: World, reach: number): boolean {
  if (shipsOnSosaria(world).some((s) => seaDistance(s.x, s.y, world.x, world.y) <= reach)) return true;
  const m = world.surface.monsters;
  for (let i = 0; i < MONSTER_SLOTS; i++) {
    if (m.type(i) === MapValue.Pirate && seaDistance(m.x(i), m.y(i), world.x, world.y) <= reach) return true;
  }
  return false;
}

/** Is a pirate owed the party now? Counts down the wait as it asks, once a turn on Sosaria. */
export function pirateDue(world: World): boolean {
  if (world.pirateWait > 0) world.pirateWait--;
  if (!world.shipHelp || world.pirateWait > 0 || !onCoast(world)) return false;
  // A party new to Sosaria meets no pirates, as ever: until someone's maximum passes 150, only the weakest come.
  if (world.members().every((p) => p.maxHitPoints <= 150)) return false;
  return !shipNear(world, PIRATE_REACH);
}

/**
 * The open water a pirate could sail in from: squares NEAREST to FARTHEST moves of water from the sea beside the party,
 * out of the view, with no creature on them.
 */
function pirateSpots(world: World): { x: number; y: number }[] {
  const tiles = world.surface.tiles;
  const water = (x: number, y: number) => tiles[wrap(y) * SIZE + wrap(x)] === MapValue.Water;
  const seen = new Map<number, number>();
  let edge: { x: number; y: number }[] = [];
  for (const [dx, dy] of STEPS) {
    const x = wrap(world.x + dx);
    const y = wrap(world.y + dy);
    if (water(x, y) && !seen.has(y * SIZE + x)) {
      seen.set(y * SIZE + x, 1);
      edge.push({ x, y });
    }
  }
  const spots: { x: number; y: number }[] = [];
  for (let moves = 1; moves < FARTHEST && edge.length; moves++) {
    const next: { x: number; y: number }[] = [];
    for (const { x, y } of edge) {
      for (const [dx, dy] of STEPS) {
        const nx = wrap(x + dx);
        const ny = wrap(y + dy);
        if (!water(nx, ny) || seen.has(ny * SIZE + nx)) continue;
        seen.set(ny * SIZE + nx, moves + 1);
        next.push({ x: nx, y: ny });
      }
    }
    edge = next;
    if (moves + 1 >= NEAREST) spots.push(...next);
  }
  const m = world.surface.monsters;
  return spots.filter((s) => seaDistance(s.x, s.y, world.x, world.y) > 5 && m.at(s.x, s.y) < 0);
}

/** A slot for the pirate: a free one, or the one of the creature farthest from the party (not a pirate), let go. */
function slotForPirate(world: World): number {
  const m = world.surface.monsters;
  const free = m.freeSlot();
  if (free >= 0) return free;
  let far = -1;
  let farthest = -1;
  for (let i = 0; i < MONSTER_SLOTS; i++) {
    if (m.type(i) === MapValue.Pirate) continue;
    const d = seaDistance(m.x(i), m.y(i), world.x, world.y);
    if (d > farthest) {
      farthest = d;
      far = i;
    }
  }
  if (far < 0) return -1;
  world.putXYVal(m.tileUnder(far), m.x(far), m.y(far));
  m.clear(far);
  return far;
}

/** Send the party a pirate, if there is water it could come from. Returns whether one came. */
export function sendPirate(world: World): boolean {
  const spots = pirateSpots(world);
  if (spots.length === 0) return false;
  const slot = slotForPirate(world);
  if (slot < 0) return false;
  const { x, y } = spots[world.rng.range(0, spots.length - 1)];
  const m = world.surface.monsters;
  m.setType(slot, MapValue.Pirate);
  m.setTileUnder(slot, MapValue.Water);
  m.setPosition(slot, x, y);
  m.setHp(slot, 0xc0); // comes for the party, after Exodus too, as pirates do
  m.setVariant(slot, 0);
  world.putXYVal(MapValue.Pirate, x, y);
  world.pirateWait = PIRATE_WAIT;
  return true;
}

/** With ship help, past SHIP_LIMIT ships on Sosaria the farthest from the party sink, out of the way. */
export function limitShips(world: World): void {
  if (!world.shipHelp) return;
  const ships = shipsOnSosaria(world);
  if (ships.length <= SHIP_LIMIT) return;
  const tiles = world.surface.tiles;
  ships.sort((a, b) => seaDistance(b.x, b.y, world.x, world.y) - seaDistance(a.x, a.y, world.x, world.y));
  for (const s of ships.slice(0, ships.length - SHIP_LIMIT)) tiles[s.y * SIZE + s.x] = MapValue.Water;
}

/**
 * The ships to keep when Sosaria is put back as it was: the one the party is aboard and those lying on it, no more
 * than SHIP_LIMIT, the nearest the party first. Asked before the party is moved.
 */
export function shipsToKeep(world: World): { x: number; y: number }[] {
  if (!world.shipHelp) return [];
  const onSosaria = world.party.location === Location.Sosaria;
  const ships = shipsOnSosaria(world);
  // From elsewhere (a dungeon, a town) the party's way back to Sosaria is where it is measured from.
  const fromX = onSosaria ? world.x : world.party.surfaceX;
  const fromY = onSosaria ? world.y : world.party.surfaceY;
  ships.sort((a, b) => seaDistance(a.x, a.y, fromX, fromY) - seaDistance(b.x, b.y, fromX, fromY));
  if (onSosaria && world.party.shape === 0x16) ships.unshift({ x: world.x, y: world.y });
  return ships.slice(0, SHIP_LIMIT);
}
