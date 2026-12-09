// Ship help (pirates.ts): a party on the coast with no ship near is sent a pirate it can fight from the shore; the
// ships outlast Sosaria's reset; no more than eight lie on it.
import { describe, expect, it } from 'vitest';
import { newWorld, FakeIO } from './helpers.ts';
import type { World } from '../src/game/world.ts';
import { MapValue } from '../src/game/tiles.ts';
import { MONSTER_SLOTS } from '../src/game/monsterTable.ts';
import { PlayerOffset } from '../src/game/player.ts';
import { checkAllDead } from '../src/game/death.ts';
import {
  limitShips,
  onCoast,
  pirateDue,
  PIRATE_REACH,
  PIRATE_WAIT,
  seaDistance,
  sendPirate,
  SHIP_LIMIT,
  shipsOnSosaria,
} from '../src/game/pirates.ts';

/** A party past the beginners' 150 hit points, standing on a stretch of Sosaria's coast with open sea beside it. */
function onTheCoast(): World {
  const world = newWorld();
  for (let m = 0; m < 4; m++) {
    if (world.party.memberSlot(m) < 0) continue;
    world.member(m).bytes[PlayerOffset.MaxHitPointsHi] = 3; // 768
  }
  for (let y = 0; y < 64; y++) {
    for (let x = 0; x < 64; x++) {
      if (world.getXYVal(x, y) !== MapValue.Grass) continue;
      world.x = x;
      world.y = y;
      if (!onCoast(world)) continue;
      // Open sea: water 12 squares out to the east or west.
      if (world.getXYVal(x + 12, y) === MapValue.Water || world.getXYVal(x - 12, y) === MapValue.Water) return world;
    }
  }
  throw new Error('no coast');
}

const pirates = (world: World) =>
  Array.from({ length: MONSTER_SLOTS }, (_, i) => i).filter((i) => world.monsters.type(i) === MapValue.Pirate);

describe('ship help', () => {
  it('sends a pirate to a party on the coast with no ship near, out of sight on water it can come from', () => {
    const world = onTheCoast();
    for (const i of pirates(world)) world.monsters.clear(i);
    expect(pirateDue(world)).toBe(true);
    expect(sendPirate(world)).toBe(true);
    const [p] = pirates(world);
    const [x, y] = [world.monsters.x(p), world.monsters.y(p)];
    expect(world.getXYVal(x, y)).toBe(MapValue.Pirate);
    expect(world.monsters.tileUnder(p)).toBe(MapValue.Water);
    expect(seaDistance(x, y, world.x, world.y)).toBeGreaterThan(5);
    expect(seaDistance(x, y, world.x, world.y)).toBeLessThanOrEqual(12);
    // Then none for a while, and none while that one is near.
    expect(world.pirateWait).toBe(PIRATE_WAIT);
    for (let t = 0; t < PIRATE_WAIT - 1; t++) expect(pirateDue(world)).toBe(false);
    world.monsters.clear(p);
    world.putXYVal(MapValue.Water, x, y);
    expect(pirateDue(world)).toBe(true);
  });

  it('sends none with a ship near, inland, to beginners, or without ship help', () => {
    const due = (change: (w: World) => void) => {
      const world = onTheCoast();
      for (const i of pirates(world)) world.monsters.clear(i);
      change(world);
      return pirateDue(world);
    };
    expect(due(() => {})).toBe(true);
    expect(due((w) => w.putXYVal(MapValue.Frigate, w.x + PIRATE_REACH, w.y))).toBe(false);
    expect(due((w) => w.putXYVal(MapValue.Frigate, w.x + PIRATE_REACH + 2, w.y))).toBe(true);
    expect(due((w) => (w.shipHelp = false))).toBe(false);
    expect(due((w) => (w.party.shape = 0x16))).toBe(false); // aboard a ship
    expect(
      due((w) => {
        for (let m = 0; m < 4; m++) if (w.party.memberSlot(m) >= 0) w.member(m).bytes[PlayerOffset.MaxHitPointsHi] = 0;
      }),
    ).toBe(false);
  });

  it('with every slot taken, the pirate takes the place of the creature farthest away', () => {
    const world = onTheCoast();
    const m = world.monsters;
    let far = -1;
    for (let i = 0; i < MONSTER_SLOTS; i++) {
      // Orcs on grass about the map, the one in slot 5 on the far side of it.
      const x = i === 5 ? (world.x + 32) & 63 : (world.x + (i % 8)) & 63;
      const y = i === 5 ? (world.y + 32) & 63 : (world.y + 3 + Math.floor(i / 8)) & 63;
      m.setType(i, MapValue.Orc);
      m.setTileUnder(i, MapValue.Grass);
      m.setPosition(i, x, y);
      if (i === 5) far = i;
    }
    const [fx, fy] = [m.x(far), m.y(far)];
    world.putXYVal(MapValue.Orc, fx, fy);
    expect(sendPirate(world)).toBe(true);
    expect(m.type(far)).toBe(MapValue.Pirate);
    expect(world.getXYVal(fx, fy)).toBe(MapValue.Grass); // the orc's ground given back
    expect(pirates(world)).toEqual([far]);
  });

  it('keeps no more than eight ships on Sosaria, the farthest from the party gone', () => {
    const world = newWorld();
    world.x = 10;
    world.y = 10;
    const water: { x: number; y: number }[] = [];
    for (let i = 0; i < 64 * 64 && water.length < SHIP_LIMIT + 3; i += 97) {
      const [x, y] = [i % 64, Math.floor(i / 64)];
      if (world.getXYVal(x, y) === MapValue.Water) water.push({ x, y });
    }
    for (const s of water) world.putXYVal(MapValue.Frigate, s.x, s.y);
    const before = shipsOnSosaria(world);
    limitShips(world);
    const after = shipsOnSosaria(world);
    expect(after.length).toBe(SHIP_LIMIT);
    const reach = (s: { x: number; y: number }) => seaDistance(s.x, s.y, 10, 10);
    const kept = Math.max(...after.map(reach));
    for (const gone of before.filter((s) => !after.some((a) => a.x === s.x && a.y === s.y))) {
      expect(reach(gone)).toBeGreaterThanOrEqual(kept);
    }
    world.shipHelp = false; // Classic: as many as there are
    for (const s of water) world.putXYVal(MapValue.Frigate, s.x, s.y);
    limitShips(world);
    expect(shipsOnSosaria(world).length).toBe(water.length);
  });

  it("keeps the party's ships through Lord British's mercy, the one it was aboard too; not under Classic", async () => {
    for (const help of [true, false]) {
      const world = onTheCoast();
      world.shipHelp = help;
      const io = new FakeIO(world.resources);
      // A ship parked by the coast, and the party aboard another at sea, when it falls.
      const parked = { x: (world.x + 20) & 63, y: world.y };
      let sea = { x: -1, y: -1 };
      for (let d = 1; d < 64 && sea.x < 0; d++) {
        for (const x of [world.x + d, world.x - d]) if (world.getXYVal(x, world.y) === MapValue.Water) sea = { x: x & 63, y: world.y };
      }
      expect(world.getXYVal(parked.x, parked.y)).toBe(MapValue.Water);
      world.putXYVal(MapValue.Frigate, parked.x, parked.y);
      world.x = sea.x;
      world.y = sea.y;
      world.party.shape = 0x16;
      for (let m = 0; m < 4; m++) if (world.party.memberSlot(m) >= 0) world.member(m).status = 'D';
      io.keys = [' '];
      await checkAllDead(world, io);
      expect(world.x).toBe(42); // at Lord British's castle
      const ships = shipsOnSosaria(world).map((s) => `${s.x},${s.y}`);
      if (help) expect(ships).toEqual(expect.arrayContaining([`${parked.x},${parked.y}`, `${sea.x},${sea.y}`]));
      else expect(ships).toEqual([]);
    }
  });
});
