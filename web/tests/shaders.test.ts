import { describe, expect, it } from 'vitest';
import { SHADER_NAMES, SHADERS, VERTEX_SOURCE } from '../src/shaders/index.ts';
import { TILE_SETS } from '../src/ui/help.ts';
import {
  defaultShader,
  nextShader,
  SHADER_CHOICES,
  shaderFromPrefs,
  TILE_SET_SHADERS,
  validShader,
  type ShaderChoice,
} from '../src/ui/shaderSetting.ts';

describe('screen shaders', () => {
  it('are GLSL ES 3.00 fragment programs with the inputs the overlay sets', () => {
    expect(VERTEX_SOURCE.startsWith('#version 300 es')).toBe(true);
    for (const name of SHADER_NAMES) {
      const source = SHADERS[name];
      expect(source.startsWith('#version 300 es'), name).toBe(true);
      for (const input of ['u_game', 'u_letters', 'u_hasLetters', 'u_gameSize', 'u_grid', 'o_color']) expect(source, name).toContain(input);
      expect(source, name).toMatch(/void main\(\)/);
    }
  });

  it('are offered in the menu in this order', () => {
    expect(SHADER_NAMES).toEqual(['Hyllian CRT', 'CRT', 'Aperture grille', 'Soft glow', 'Sameboy LCD']);
  });
});

describe('the Shader setting', () => {
  it('gives every tile set a shader of its own, Off or a shader there is', () => {
    expect(Object.keys(TILE_SET_SHADERS).sort()).toEqual([...TILE_SETS].sort());
    for (const set of TILE_SETS) expect(SHADER_CHOICES).toContain(defaultShader(set));
    expect(defaultShader('Apple II Color')).toBe('Hyllian CRT');
    expect(defaultShader('PC MCGA')).toBe('Hyllian CRT');
    expect(defaultShader('PC EGA')).toBe('Hyllian CRT');
    expect(defaultShader('Apple II Mono')).toBe('Aperture grille');
    expect(defaultShader('Commodore 64')).toBe('Aperture grille');
    expect(defaultShader('PC Ultima V')).toBe('Aperture grille');
    expect(defaultShader('PC VGA')).toBe('Aperture grille');
    expect(defaultShader('Nintendo')).toBe('Sameboy LCD');
    expect(defaultShader('PC CGA')).toBe('Sameboy LCD');
    for (const set of ['Lairware', 'Macintosh B&W', 'Remastered', 'Standard']) expect(defaultShader(set)).toBe('Off');
    expect(Object.values(TILE_SET_SHADERS)).not.toContain('CRT');
    expect(defaultShader('no such set')).toBe('Off');
  });

  it('remembers the choice saved, else Scanlines for a player who had them on, else the tile set’s own', () => {
    expect(shaderFromPrefs({ shader: 'Soft glow' }, 'PC EGA')).toBe('Soft glow');
    expect(shaderFromPrefs({ shader: 'Off', scanlines: true }, 'PC EGA')).toBe('Off');
    expect(shaderFromPrefs({ scanlines: true }, 'PC EGA')).toBe('Scanlines');
    expect(shaderFromPrefs({ scanlines: false }, 'PC EGA')).toBe('Hyllian CRT');
    expect(shaderFromPrefs({}, 'Remastered')).toBe('Off');
    expect(shaderFromPrefs({ shader: 'nonsense' }, 'Nintendo')).toBe('Sameboy LCD');
  });

  it('names only the choices there are', () => {
    for (const name of SHADER_CHOICES) expect(validShader(name)).toBe(name);
    expect(validShader(42)).toBeNull();
    expect(validShader('Screen look')).toBeNull();
  });

  it('cycles through every choice, or only the plain ones without WebGL', () => {
    const seen = new Set<string>();
    let choice: ShaderChoice = SHADER_CHOICES[0];
    for (let i = 0; i < SHADER_CHOICES.length; i++) {
      seen.add(choice);
      choice = nextShader(choice, true);
    }
    expect(seen.size).toBe(SHADER_CHOICES.length);
    expect(choice).toBe(SHADER_CHOICES[0]);
    expect(nextShader('Off', false)).toBe('Scanlines');
    expect(nextShader('Scanlines', false)).toBe('Off');
    expect(nextShader('Sameboy LCD', false)).toBe('Off');
  });
});
