/**
 * shaderSetting.ts
 *
 * The Shader setting (Visuals): Off, the 2D Scanlines (scanlines.ts), or one
 * of the screen shaders (../shaders), and the one each tile set starts with.
 * Choosing a tile set chooses its shader; another can be chosen after.
 */

import { SHADER_NAMES, type ShaderName } from '../shaders/index.ts';

export type ShaderChoice = 'Off' | 'Scanlines' | ShaderName;

/** The menu's cycle: the plain choices, then the shaders. */
export const SHADER_CHOICES: readonly ShaderChoice[] = ['Off', 'Scanlines', ...SHADER_NAMES];

/** The choices that need no WebGL. */
const PLAIN_CHOICES: readonly ShaderChoice[] = ['Off', 'Scanlines'];

/** The art's pixels for the shaders: one scanline to each of the Apple II's 192 lines, whatever the tile set. */
export const ART_GRID = { width: 320, height: 192 } as const;

/** The shader each tile set starts with (help.ts TILE_SETS). */
export const TILE_SET_SHADERS: Record<string, ShaderChoice> = {
  Remastered: 'Off',
  Standard: 'Off',
  Lairware: 'Off',
  'PC VGA': 'Aperture grille',
  Nintendo: 'Sameboy LCD',
  'PC Ultima V': 'Aperture grille',
  'PC MCGA': 'Hyllian CRT',
  'Apple II Color': 'Hyllian CRT',
  'Apple II Mono': 'Aperture grille',
  'Macintosh B&W': 'Off',
  'PC EGA': 'Hyllian CRT',
  'PC CGA': 'Sameboy LCD',
  'Commodore 64': 'Aperture grille',
};

/** The shader tile set `tiles` starts with; Off for one not listed. */
export function defaultShader(tiles: string): ShaderChoice {
  return TILE_SET_SHADERS[tiles] ?? 'Off';
}

/** `value` if it names a choice, else null. */
export function validShader(value: unknown): ShaderChoice | null {
  return SHADER_CHOICES.find((name) => name === value) ?? null;
}

/**
 * The shader remembered: the setting saved, else, for a player from before there was one, Scanlines if theirs were on
 * (they keep them), else the tile set's own.
 */
export function shaderFromPrefs(saved: { shader?: unknown; scanlines?: unknown }, tiles: string): ShaderChoice {
  const chosen = validShader(saved.shader);
  if (chosen) return chosen;
  return saved.scanlines === true ? 'Scanlines' : defaultShader(tiles);
}

/** The choice after `choice` in the menu's cycle, skipping the shaders where WebGL is not to be had. */
export function nextShader(choice: ShaderChoice, shadersAvailable: boolean): ShaderChoice {
  const list = shadersAvailable ? SHADER_CHOICES : PLAIN_CHOICES;
  const i = list.indexOf(choice);
  return list[(i + 1) % list.length];
}
