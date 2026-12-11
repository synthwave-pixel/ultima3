// A step refused in a fight (a wall, a comrade, a diagonal) asks the same member again under Modern and Story, after
// the Ultima IV port; Classic spends the turn, as the Apple II did, and auto combat's own steps always do.
import { describe, expect, it } from 'vitest';
import { newWorld, FakeIO } from './helpers.ts';
import { loadArena, memberTurnForTest } from '../src/game/combat.ts';
import { BASERES } from '../src/data/resources.ts';
import { MapValue, Shape } from '../src/game/tiles.ts';
import { Key } from '../src/game/io.ts';
import type { Rules } from '../src/game/world.ts';

function arena(rules: Rules) {
  const world = newWorld(7);
  world.setDiagonalMoves(false);
  world.rules = rules;
  world.monsters.bytes.fill(0);
  const c = loadArena(world, BASERES + 4);
  c.tiles.fill(Shape.Grass);
  c.monsterShape = MapValue.Orc >> 1;
  for (const m of c.monsters) m.hp = 0;
  for (let i = 0; i < 4; i++) c.members[i].x = c.members[i].y = 255;
  c.members[0].x = c.members[0].y = 5;
  c.members[1].x = 6; // a comrade to the east
  c.members[1].y = 5;
  world.combat = c;
  return { world, c, io: new FakeIO(world.resources) };
}

describe('a blocked step in a fight', () => {
  it('asks the same member again under Modern and Story', async () => {
    for (const rules of ['modern', 'story'] as const) {
      const { world, c, io } = arena(rules);
      io.keys = [Key.Right, '9', Key.Down]; // into the comrade, a diagonal, then a step that goes
      await memberTurnForTest(world, io, 0);
      expect(io.keys).toEqual([]);
      expect(c.members[0]).toMatchObject({ x: 5, y: 6 });
    }
  });

  it('spends the turn under Classic, and on auto combat', async () => {
    const { world, c, io } = arena('classic');
    io.keys = [Key.Right, Key.Down];
    await memberTurnForTest(world, io, 0);
    expect(io.keys).toEqual([Key.Down]);
    expect(c.members[0]).toMatchObject({ x: 5, y: 5 });

    const auto = arena('modern');
    auto.c.tiles[5 * 11 + 4] = Shape.Mountains; // a wall west
    auto.world.autoCombat = true;
    auto.io.keys = []; // were the member asked again, the fake would run out of keys and throw
    auto.io.queueKeys = () => (auto.io.macro = [Key.Left]);
    await memberTurnForTest(auto.world, auto.io, 0);
    expect(auto.c.members[0]).toMatchObject({ x: 5, y: 5 });
  });
});
