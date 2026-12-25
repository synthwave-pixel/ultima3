/**
 * index.ts
 *
 * Screen shaders for a game drawn on a 2D canvas: the looks of old screens,
 * run on the GPU (WebGL2) over the whole picture. Self-contained: nothing
 * here knows the game it is in. See README.md for how to drop it into a game.
 */

import { APERTURE_GRILLE_SOURCE, CRT_SOURCE, SOFT_GLOW_SOURCE } from './basic.ts';
import { HYLLIAN_SOURCE } from './hyllian.ts';
import { SAMEBOY_LCD_SOURCE } from './sameboyLcd.ts';

/** Each shader by the name a menu shows, in the menu's order, with its fragment program. */
export const SHADERS = {
  'Hyllian CRT': HYLLIAN_SOURCE,
  CRT: CRT_SOURCE,
  'Aperture grille': APERTURE_GRILLE_SOURCE,
  'Soft glow': SOFT_GLOW_SOURCE,
  'Sameboy LCD': SAMEBOY_LCD_SOURCE,
} as const;

export type ShaderName = keyof typeof SHADERS;

export const SHADER_NAMES = Object.keys(SHADERS) as ShaderName[];

export { ShaderOverlay, type Grid, type ShaderOverlayOptions } from './overlay.ts';
export { VERTEX_SOURCE } from './common.ts';
