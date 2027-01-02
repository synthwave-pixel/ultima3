// Weighted loot (Gameplay): a chest a fight left holds more the harder the monster was to kill; a chest found in
// the world, and a theft from a shop's chest, are as they always were.
import { describe, expect, it } from 'vitest';
import { newWorld, savedCopy, FakeIO } from './helpers.ts';
import { getChest, lootGearRolls, lootGold } from '../src/game/actions.ts';
import { monsterHpRatio } from '../src/game/combat.ts';
import { restore } from '../src/game/save.ts';
import { MapValue } from '../src/game/tiles.ts';
import { MapId } from '../src/data/resources.ts';

/** A world with a chest underfoot and the dice loaded: 100 gold a roll, and a dagger at each gear roll. */
function chestWorld() {
  const world = newWorld();
  const io = new FakeIO(world.resources);
  world.rng.range = (_low, high) => (high === 100 ? 100 : 1); // the top gold roll, and a dagger at each gear roll
  world.chestTrapsArmed = false;
  world.putXYVal(MapValue.Chest, world.x, world.y);
  return { world, io, key: world.chestKey(world.x, world.y) };
}

describe('weighted loot', () => {
  it('is worth the monster hit points over the weakest, 1 up to 7.5', () => {
    expect(monsterHpRatio(0x00)).toBe(1); // 0x20 hit points
    expect(monsterHpRatio(0x04)).toBe(7.5); // 0xf0
    expect(monsterHpRatio(0x10)).toBe(1.5); // 0x30
  });

  it('raises the gold from the usual to three times it at the toughest, and no more than 300', () => {
    expect(lootGold(100, 1)).toBe(100);
    expect(lootGold(100, 4.25)).toBe(200); // halfway up the ratios, twice the gold
    expect(lootGold(100, 7.5)).toBe(300);
    expect(lootGold(30, 7.5)).toBe(90);
  });

  it('rolls the gear once, twice or three times, by the same line', () => {
    expect(lootGearRolls(1)).toBe(1);
    expect(lootGearRolls(2.5)).toBe(1); // 1.46 times
    expect(lootGearRolls(3)).toBe(2); // 1.62 times
    expect(lootGearRolls(5.5)).toBe(2); // 2.38 times
    expect(lootGearRolls(6)).toBe(3); // 2.54 times: 0xc0 hit points and up
    expect(lootGearRolls(7.5)).toBe(3);
  });

  it('pays more gold, and rolls the gear again, in a chest a fight left', async () => {
    const { world, io, key } = chestWorld();
    world.weightedLoot = true;
    world.monsterChests.set(key, 7.5); // the toughest, on the top roll
    const gold = world.party.gold;
    const daggers = world.party.gear(true, 1);
    await getChest(world, io, 0, 'spell');
    expect(world.party.gold).toBe(gold + 300);
    expect(world.party.gear(true, 1)).toBe(daggers + 3);
    expect(world.monsterChests.has(key)).toBe(false); // spent with the chest
  });

  it('leaves a world chest as it was, with the setting on', async () => {
    const { world, io } = chestWorld();
    world.weightedLoot = true;
    const gold = world.party.gold;
    const daggers = world.party.gear(true, 1);
    await getChest(world, io, 0, 'spell');
    expect(world.party.gold).toBe(gold + 100);
    expect(world.party.gear(true, 1)).toBe(daggers + 1);
  });

  it('leaves a fight chest as it was with the setting off', async () => {
    const { world, io, key } = chestWorld();
    world.monsterChests.set(key, 3);
    const gold = world.party.gold;
    await getChest(world, io, 0, 'spell');
    expect(world.party.gold).toBe(gold + 100);
    expect(world.monsterChests.has(key)).toBe(false);
  });

  it("is not used by Steal, which takes a shop's chest", async () => {
    const { world, io, key } = chestWorld();
    world.weightedLoot = true;
    world.monsterChests.set(key, 3);
    const gold = world.party.gold;
    await getChest(world, io, 0, 'steal');
    expect(world.party.gold).toBe(gold + 100);
    expect(world.monsterChests.get(key)).toBe(3);
  });

  it("keeps the surface's chests with the game, and the setting; a town's are not kept", () => {
    const world = newWorld();
    world.weightedLoot = true;
    world.monsterChests.set(`${MapId.Sosaria}:5:6`, 2.5);
    world.monsterChests.set('d3:1:1', 4);
    world.monsterChests.set('403:5:6', 4);
    const save = savedCopy(world);

    const device = newWorld();
    device.monsterChests.set(`${MapId.Sosaria}:9:9`, 7);
    expect(restore(device, save)).toBe(true);
    expect(device.weightedLoot).toBe(true);
    expect([...device.monsterChests]).toEqual([[`${MapId.Sosaria}:5:6`, 2.5]]);

    delete save.monsterChests; // a save from before them
    expect(restore(device, save)).toBe(true);
    expect(device.monsterChests.size).toBe(0);
  });

  it('forgets the chests of a place when it is loaded afresh', () => {
    const world = newWorld();
    world.monsterChests.set('403:5:6', 4);
    world.monsterChests.set(`${MapId.Sosaria}:5:6`, 4);
    world.monsterChests.set('d1:2:2', 4);
    world.enterMap(403);
    expect([...world.monsterChests.keys()]).toEqual([`${MapId.Sosaria}:5:6`, 'd1:2:2']);
  });
});
