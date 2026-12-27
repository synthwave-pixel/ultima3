// Quick fights (quickFights.ts), after the Ultima IV and V ports: a wandering monster's fight played out at once in a
// copy of the game by auto combat, kept only where the party came out of it whole.
import { describe, expect, it } from 'vitest';
import { FakeIO, newWorld, savedCopy } from './helpers.ts';
import { attackMonster } from '../src/game/combat.ts';
import { lastQuickWhy, mayFightQuickly, quickFight, trialWorld } from '../src/game/quickFights.ts';
import { MapValue } from '../src/game/tiles.ts';
import { Location } from '../src/game/party.ts';
import { PartyShape } from '../src/game/commands.ts';
import { restore } from '../src/game/save.ts';
import type { World } from '../src/game/world.ts';

/** A party on Sosaria's grass, an orc beside it; `strong`, a party any orc is no match for. */
function scene(strong: boolean): { world: World; io: FakeIO } {
  const world = newWorld(7);
  world.current.tiles.fill(MapValue.Grass);
  world.monsters.bytes.fill(0);
  world.x = world.y = 32;
  world.quickFights = true;
  for (let m = 0; m < 4; m++) {
    const p = world.member(m);
    p.bytes[28] = 0x01; // 400 hit points at most
    p.bytes[29] = 0x90;
    p.hitPoints = strong ? 400 : 40; // weak: any blow takes a member further under a quarter
    p.bytes[18] = p.bytes[19] = strong ? 99 : 1; // strength, dexterity
    p.bytes[48] = strong ? 6 : 0; // a sword, or bare hands
    p.bytes[54] = 1;
  }
  const m = world.monsters;
  m.setType(0, MapValue.Orc);
  m.setTileUnder(0, MapValue.Grass);
  m.setPosition(0, 33, 32);
  m.setHp(0, 0xc0);
  world.putXYVal(MapValue.Orc, 33, 32);
  return { world, io: new FakeIO(world.resources) };
}

describe('quick fights', () => {
  it('play a wandering monster out at once and keep it where the party came out whole', async () => {
    const { world, io } = scene(true);
    const xp = world.member(0).experience;
    await attackMonster(world, io, 0, true); // no key is ever asked: FakeIO would throw
    expect(lastQuickWhy).toBeNull();
    expect(io.output).toMatch(/Quick fight:\s+orc/i);
    expect(io.output).toMatch(/XP/);
    expect(world.member(0).experience).toBeGreaterThan(xp);
    expect(world.combat).toBeNull();
    expect(world.party.location).toBe(Location.Sosaria);
    expect(world.monsters.at(33, 32)).toBe(-1);
    expect(io.sounds).toContain('Hit');
  });

  it('tell the experience of a member it takes past a hundred', async () => {
    const { world, io } = scene(true);
    for (let m = 0; m < 4; m++) {
      const p = world.member(m);
      p.name = `Member${m}`;
      p.bytes[30] = m === 0 ? 1 : 3; // the first at 199, the least, so any kill takes them to 200; the rest at 350
      p.bytes[31] = m === 0 ? 99 : 50;
    }
    await attackMonster(world, io, 0, true);
    expect(lastQuickWhy).toBeNull();
    const gained = world.member(0).totalExperience - 199;
    expect(gained).toBeGreaterThan(0);
    // Told by name, or as what each earned where all earned the same.
    expect(io.output.replace(/\s+/g, ' ')).toMatch(new RegExp(`Member0 ${gained}\\b|${gained} XP each`));
  });

  it('leave the real game untouched where the party would come out hurt, and the fight to the field', async () => {
    const { world, io } = scene(false);
    const before = savedCopy(world);
    const roster = world.roster.bytes.slice();
    expect(await quickFight(world, io, MapValue.Dragon >> 1, 0, { x: 33, y: 32 })).toBe(false);
    expect(lastQuickWhy).toMatch(/hurt|fell|poisoned|given up/);
    expect(world.roster.bytes).toEqual(roster);
    expect(savedCopy(world).party).toBe(before.party);
    expect(world.combat).toBeNull();
    expect(io.output).not.toMatch(/Quick fight/);
  });

  it('give up a fight that goes on past their bound', async () => {
    const { world, io } = scene(true);
    expect(await quickFight(world, io, MapValue.Orc >> 1, 0, undefined, 5)).toBe(false);
    expect(lastQuickWhy).toBe('given up: bound');
  });

  it('are only where they may be: the setting on, on foot or horseback on Sosaria, or in a dungeon; never pirates', async () => {
    const { world, io } = scene(true);
    expect(mayFightQuickly(world)).toBe(true);
    world.party.shape = PartyShape.Horse;
    expect(mayFightQuickly(world)).toBe(true);
    world.party.shape = PartyShape.Frigate;
    expect(mayFightQuickly(world)).toBe(false);
    world.party.shape = PartyShape.OnFoot;
    world.party.location = Location.Town;
    expect(mayFightQuickly(world)).toBe(false);
    world.party.location = Location.Dungeon;
    expect(mayFightQuickly(world)).toBe(true);
    world.party.location = Location.Sosaria;
    world.quickFights = false;
    expect(mayFightQuickly(world)).toBe(false);
    world.quickFights = true;
    expect(await quickFight(world, io, 0x1e, 0)).toBe(false); // pirates: their ship is taken on the field
    expect(lastQuickWhy).toBe('not tried');
  });

  it("are never the Attack command's", async () => {
    const { world, io } = scene(true);
    io.keyProvider = () => ' ';
    io.redrawMap = () => world.combat?.monsters.forEach((m) => (m.hp = 0));
    await attackMonster(world, io, 0); // the field, as ever
    expect(io.output).not.toMatch(/Quick fight/);
    expect(io.sounds).toContain('CombatStart');
  });

  it('fight in a copy of the game that shares nothing it could change', () => {
    const { world } = scene(true);
    const trial = trialWorld(world);
    trial.member(0).hitPoints = 1;
    trial.current.tiles[0] = MapValue.Water;
    trial.monsters.setHp(0, 1);
    expect(world.member(0).hitPoints).toBe(400);
    expect(world.current.tiles[0]).toBe(MapValue.Grass);
    expect(world.monsters.hp(0)).toBe(0xc0);
    expect(trial.current).toBe(trial.surface); // what it shares within itself, kept
    expect(trial.roster.get(trial.party.memberSlot(0)).hitPoints).toBe(1); // the records still views of its roster
    expect(trial.autoCombat).toBe(true);
    expect(world.autoCombat).toBe(false);
  });

  it('go with the save, as the other rules do', () => {
    const { world } = scene(true);
    const other = newWorld();
    expect(other.quickFights).toBe(false);
    expect(restore(other, savedCopy(world))).toBe(true);
    expect(other.quickFights).toBe(true);
  });
});
