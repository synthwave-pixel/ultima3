import { describe, it, expect } from 'vitest';
import { newWorld, FakeIO } from './helpers.ts';
import { ageChars, manaCap } from '../src/game/turn.ts';
import { PlayerOffset } from '../src/game/player.ts';

/** Member 0 made one of class `letter`, with the stats given and no mana. */
function caster(world: ReturnType<typeof newWorld>, letter: string, int: number, wis: number) {
  const p = world.member(0);
  p.bytes[PlayerOffset.Class] = letter.charCodeAt(0);
  p.bytes[PlayerOffset.Intelligence] = int;
  p.bytes[PlayerOffset.Wisdom] = wis;
  p.mana = 0;
  return p;
}

describe('mana regeneration', () => {
  it('gives a druid below both of its caps two a tick, as AgeChars() checks each half apart', async () => {
    const world = newWorld();
    const io = new FakeIO(world.resources);
    const p = caster(world, 'D', 40, 30);
    await ageChars(world, io);
    expect(p.mana).toBe(2);
  });

  it('gives a druid between its caps one a tick, up to the higher', async () => {
    const world = newWorld();
    const io = new FakeIO(world.resources);
    const p = caster(world, 'D', 40, 30);
    p.mana = 16; // past half Wis (15), short of half Int (20)
    await ageChars(world, io);
    expect(p.mana).toBe(17);
    expect(manaCap(world, p)).toBe(20);
  });

  it('gives a ranger one a tick, up to the lower of its caps', async () => {
    const world = newWorld();
    const io = new FakeIO(world.resources);
    const p = caster(world, 'R', 40, 30);
    await ageChars(world, io);
    expect(p.mana).toBe(1);
    expect(manaCap(world, p)).toBe(15);
  });
});
