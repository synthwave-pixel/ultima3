/**
 * basic.ts
 *
 * Three looks of a screen written for Ultima III by Pat9496 (PR 43), under
 * the game's MIT licence: CRT (a curved tube), Aperture grille (a
 * Trinitron's stripes) and Soft glow (lines with a halo). Each is one pass
 * over the picture; the scanlines are one to each line of art (u_grid.y).
 */

import { FRAGMENT_HEAD } from './common.ts';

/** Helpers the three share: a sideways blur, the beam's line, the phosphor stripes. */
const HELPERS = `
vec3 blurX(vec2 uv, float reach) {
  float t = reach / u_gameSize.x;
  return 0.25 * scene(uv - vec2(t, 0.0)) + 0.5 * scene(uv) + 0.25 * scene(uv + vec2(t, 0.0));
}

float beam(vec2 uv, float depth) {
  float line = (1.0 - uv.y) * u_grid.y;
  float s = 0.5 + 0.5 * cos(6.2831853 * (fract(line) - 0.5));
  return mix(1.0 - depth, 1.0, s);
}

vec3 stripes(float x, float depth) {
  int i = int(mod(x, 3.0));
  vec3 m = vec3(1.0 - depth);
  m[i] = 1.0;
  return m;
}
`;

export const CRT_SOURCE = `${FRAGMENT_HEAD}${HELPERS}
void main() {
  vec2 p = v_uv * 2.0 - 1.0;
  p *= 1.0 + vec2(p.y * p.y * 0.035, p.x * p.x * 0.05);
  vec2 uv = p * 0.5 + 0.5;
  vec2 edge = smoothstep(vec2(0.0), vec2(0.004), uv) * smoothstep(vec2(0.0), vec2(0.004), 1.0 - uv);
  vec3 c = blurX(uv, 0.5) * beam(uv, 0.45) * stripes(gl_FragCoord.x, 0.18) * 1.3;
  c *= 1.0 - 0.28 * dot(p, p) * 0.5;
  c *= edge.x * edge.y;
  o_color = vec4(clamp(c, 0.0, 1.0), 1.0);
}
`;

export const APERTURE_GRILLE_SOURCE = `${FRAGMENT_HEAD}${HELPERS}
void main() {
  vec3 c = scene(v_uv) * beam(v_uv, 0.2) * stripes(gl_FragCoord.x, 0.35) * 1.4;
  o_color = vec4(clamp(c, 0.0, 1.0), 1.0);
}
`;

export const SOFT_GLOW_SOURCE = `${FRAGMENT_HEAD}${HELPERS}
void main() {
  vec2 uv = v_uv;
  float line = 1.0 / u_grid.y;
  vec3 sharp = scene(uv);
  vec3 glow = 0.2 * (blurX(uv, 1.5) + blurX(uv + vec2(0.0, line), 1.5) + blurX(uv - vec2(0.0, line), 1.5)) + 0.4 * blurX(uv, 3.0);
  vec3 c = (sharp + 0.35 * glow) * beam(uv, 0.3) * 1.1;
  o_color = vec4(clamp(c, 0.0, 1.0), 1.0);
}
`;
