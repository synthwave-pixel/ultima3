// Lists a player cannot see otherwise - the bag's weapons and armour, a book of spells, a shop's wares - are menus in
// either input mode: with keyboard prompts the original's letters were asked for with nothing on the screen to read
// them from.
import { describe, expect, it } from 'vitest';
import { newWorld, FakeIO } from './helpers.ts';
import { readyWeapon, wearArmour } from '../src/game/actions.ts';
import { cast } from '../src/game/spells.ts';
import { Key } from '../src/game/io.ts';

describe('lists shown with keyboard prompts', () => {
  it('shows the bag to Ready and Wear from, and the book to Cast from, and the letters still answer', async () => {
    const world = newWorld();
    const io = new FakeIO(world.resources);
    expect(io.showsMenus).toBe(false);
    const p = world.member(0);
    p.bytes[23] = 'F'.charCodeAt(0); // a fighter
    world.addGear(true, 2); // a mace
    io.keys = ['1', 'C'];
    await readyWeapon(world, io);
    expect(io.listed.at(-1)!.title).toBe('Weapon');
    expect(
      io.listed
        .at(-1)!
        .options.filter((o) => !o.hidden)
        .map((o) => o.label),
    ).toContain('C Mace x1');
    expect(p.bytes[48]).toBe(2);

    io.keys = ['1', Key.Escape];
    await wearArmour(world, io);
    expect(io.listed.at(-1)!.title).toBe('Armour');

    p.bytes[23] = 'W'.charCodeAt(0); // a wizard
    p.mana = 10;
    io.keys = [Key.Escape];
    await cast(world, io, 0);
    expect(io.listed.at(-1)!.title).toBe('Wizard spell');
    expect(io.listed.at(-1)!.options[0].label).toMatch(/^A /);
  });
});
