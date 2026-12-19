// A game's own settings go with its save (save.ts SavedSettings), after the Ultima IV port: a Classic game stays
// Classic on another device. "Try again from last save" keeps the player's choices since.
import { describe, expect, it } from 'vitest';
import { newWorld, savedCopy } from './helpers.ts';
import { restore } from '../src/game/save.ts';

describe("a save's own settings", () => {
  it('are kept with it and taken up when it is resumed or imported', () => {
    const classic = newWorld();
    Object.assign(classic, {
      rules: 'classic',
      poisonKills: true,
      starvation: 'classic',
      balancedXp: false,
      shipHelp: false,
      timer: 'fast',
      weightedLoot: true,
    });
    const save = savedCopy(classic);

    const device = newWorld(); // Modern's settings
    let told = 0;
    device.onRulesChange = () => told++;
    expect(restore(device, save)).toBe(true);
    expect(device).toMatchObject({
      rules: 'classic',
      poisonKills: true,
      starvation: 'classic',
      balancedXp: false,
      shipHelp: false,
      timer: 'fast',
      weightedLoot: true,
    });
    expect(told).toBe(1); // so the page remembers them
  });

  it('are left as the player set them on Try again, and by a save from before them', () => {
    const classic = newWorld();
    classic.rules = 'classic';
    classic.poisonKills = true;
    const save = savedCopy(classic);

    const device = newWorld();
    expect(restore(device, save, false)).toBe(true);
    expect(device.rules).toBe('modern');
    expect(device.poisonKills).toBe(false);

    delete save.settings;
    expect(restore(device, save)).toBe(true);
    expect(device.rules).toBe('modern');

    save.settings = { rules: 'nonsense' as never, timer: 'off', snapTargets: 'yes' as never };
    expect(restore(device, save)).toBe(true);
    expect(device).toMatchObject({ rules: 'modern', timer: 'off', snapTargets: true });
  });
});
