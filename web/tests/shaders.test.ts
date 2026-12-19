import { describe, expect, it } from 'vitest';
import { FRAGMENT_SOURCE, type ScreenLook, lookFromPrefs, nextLook, SCREEN_LOOKS, SHADER_PRESETS, validLook } from '../src/ui/shaders.ts';

describe('screen looks', () => {
  it('remember the old Scanlines setting as the look it became', () => {
    expect(lookFromPrefs({ scanlines: true })).toBe('Scanlines');
    expect(lookFromPrefs({ scanlines: false })).toBe('Off');
    expect(lookFromPrefs({})).toBe('Off');
    expect(lookFromPrefs({ look: 'CRT', scanlines: true })).toBe('CRT');
    expect(lookFromPrefs({ look: 'nonsense' })).toBe('Off');
  });

  it('name only the looks there are', () => {
    for (const name of SCREEN_LOOKS) expect(validLook(name)).toBe(name);
    expect(validLook(42)).toBe('Off');
  });

  it('cycle through every look, or only the plain ones without WebGL', () => {
    const seen = new Set<string>();
    let look: ScreenLook = SCREEN_LOOKS[0];
    for (let i = 0; i < SCREEN_LOOKS.length; i++) {
      seen.add(look);
      look = nextLook(look, true);
    }
    expect(seen.size).toBe(SCREEN_LOOKS.length);
    expect(look).toBe(SCREEN_LOOKS[0]);
    expect(nextLook('Off', false)).toBe('Scanlines');
    expect(nextLook('Scanlines', false)).toBe('Off');
  });

  it('give each shader look its own number, all of them known to the shader', () => {
    const numbers = Object.values(SHADER_PRESETS);
    expect(new Set(numbers).size).toBe(numbers.length);
    for (const n of numbers) expect(FRAGMENT_SOURCE).toContain(`u_preset == ${n}`);
  });
});
