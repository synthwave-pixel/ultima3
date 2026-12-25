/**
 * hyllian.ts
 *
 * Hyllian CRT: a port of Hyllian's CRT shader (crt-hyllian), with the
 * aperture mask of hunterk's mask_weights (public domain), by Pat9496 for
 * Ultima III (PR 43). One pass; the scanlines are one to each line of art
 * (u_grid.y), read across at the game canvas's full width.
 *
 *   Hyllian's CRT Shader
 *   Copyright (C) 2011-2020 Hyllian
 *
 *   Permission is hereby granted, free of charge, to any person obtaining a copy
 *   of this software and associated documentation files (the "Software"), to deal
 *   in the Software without restriction, including without limitation the rights
 *   to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
 *   copies of the Software, and to permit persons to whom the Software is
 *   furnished to do so, subject to the following conditions:
 *
 *   The above copyright notice and this permission notice shall be included in
 *   all copies or substantial portions of the Software.
 *
 *   THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
 *   IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
 *   FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
 *   AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
 *   LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
 *   OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN
 *   THE SOFTWARE.
 */

import { FRAGMENT_HEAD } from './common.ts';

export const HYLLIAN_SOURCE = `${FRAGMENT_HEAD}
const float HY_SHARPNESS = 0.9;
const float HY_B = 1.0 - HY_SHARPNESS;
const float HY_C = HY_SHARPNESS * 0.5;
const mat4 HY_INV_X = mat4(
  (-HY_B - 6.0 * HY_C) / 6.0, (12.0 - 9.0 * HY_B - 6.0 * HY_C) / 6.0, -(12.0 - 9.0 * HY_B - 6.0 * HY_C) / 6.0, (HY_B + 6.0 * HY_C) / 6.0,
  (3.0 * HY_B + 12.0 * HY_C) / 6.0, (-18.0 + 12.0 * HY_B + 6.0 * HY_C) / 6.0, (18.0 - 15.0 * HY_B - 12.0 * HY_C) / 6.0, -HY_C,
  (-3.0 * HY_B - 6.0 * HY_C) / 6.0, 0.0, (3.0 * HY_B + 6.0 * HY_C) / 6.0, 0.0,
  HY_B / 6.0, (6.0 - 2.0 * HY_B) / 6.0, HY_B / 6.0, 0.0);
const float HY_MIN_WIDTH = 0.86;
const float HY_MAX_WIDTH = 1.0;
const float HY_SCANLINES = 4.0 * 0.6;
const float HY_BOOST = 1.6;
const float HY_MASK = 0.5;
const float HY_GAMMA_IN = 2.4;
const float HY_GAMMA_OUT = 2.5;

vec4 hyTap(vec2 uv) {
  float q = 0.25 / u_grid.y;
  return vec4(pow(0.5 * (scene(uv + vec2(0.0, q)) + scene(uv - vec2(0.0, q))), vec3(HY_GAMMA_IN)), 1.0);
}

void main() {
  vec2 uv = v_uv;
  vec2 size = vec2(u_gameSize.x, u_grid.y);
  vec2 dx = vec2(1.0 / size.x, 0.0);
  vec2 dy = vec2(0.0, 1.0 / size.y);
  vec2 pix = uv * size + vec2(-0.5, 0.5);
  vec2 tc = (floor(pix) + vec2(0.5)) / size;
  vec2 fp = fract(pix);
  vec4 c01 = hyTap(tc - dy);
  vec4 c02 = hyTap(tc + dx - dy);
  vec4 c11 = hyTap(tc);
  vec4 c12 = hyTap(tc + dx);
  mat4 row0 = mat4(hyTap(tc - dx - dy), c01, c02, hyTap(tc + 2.0 * dx - dy));
  mat4 row1 = mat4(hyTap(tc - dx), c11, c12, hyTap(tc + 2.0 * dx));
  vec4 weights = HY_INV_X * vec4(fp.x * fp.x * fp.x, fp.x * fp.x, fp.x, 1.0);
  vec4 color0 = clamp(row0 * weights, min(c01, c02), max(c01, c02));
  vec4 color1 = clamp(row1 * weights, min(c11, c12), max(c11, c12));
  vec4 lum0 = mix(vec4(HY_MIN_WIDTH), vec4(HY_MAX_WIDTH), color0);
  vec4 lum1 = mix(vec4(HY_MIN_WIDTH), vec4(HY_MAX_WIDTH), color1);
  vec4 d0 = HY_SCANLINES * fp.y / (lum0 + 0.0000001);
  vec4 d1 = HY_SCANLINES * (1.0 - fp.y) / (lum1 + 0.0000001);
  vec3 color = HY_BOOST * (color0.rgb * exp(-d0.rgb * d0.rgb) + color1.rgb * exp(-d1.rgb * d1.rgb));
  float on = 1.0;
  float off = 1.0 - HY_MASK;
  color *= mix(vec3(on, off, on), vec3(off, on, off), floor(mod(gl_FragCoord.x, 2.0)));
  o_color = vec4(clamp(pow(color, vec3(1.0 / HY_GAMMA_OUT)), 0.0, 1.0), 1.0);
}
`;
