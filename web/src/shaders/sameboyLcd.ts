/**
 * sameboyLcd.ts
 *
 * Sameboy LCD: the look of a Game Boy Color's LCD, each art pixel (u_grid) a
 * cell of red, green and blue stripes with a faint line between rows. A port
 * to WebGL2 of the SameBoy LCD shader as libretro's slang-shaders have it
 * (handheld/shaders/sameboy-lcd.slang), with its default parameters. The
 * picture is read one colour to each art pixel, as the original reads a
 * console's own frame: the average of the four game pixels around the
 * cell's centre.
 *
 *   SameBoy LCD shader
 *   Author: LIJI32
 *   License: MIT
 *
 *   Copyright (c) 2015-2016 Lior Halphon
 *
 *   Permission is hereby granted, free of charge, to any person obtaining a copy
 *   of this software and associated documentation files (the "Software"), to deal
 *   in the Software without restriction, including without limitation the rights
 *   to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
 *   copies of the Software, and to permit persons to whom the Software is
 *   furnished to do so, subject to the following conditions:
 *
 *   The above copyright notice and this permission notice shall be included in all
 *   copies or substantial portions of the Software.
 *
 *   THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
 *   IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
 *   FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
 *   AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
 *   LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
 *   OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
 *   SOFTWARE.
 */

import { FRAGMENT_HEAD } from './common.ts';

export const SAMEBOY_LCD_SOURCE = `${FRAGMENT_HEAD}
const float COLOR_LOW = 0.8;
const float COLOR_HIGH = 1.0;
const float SCANLINE_DEPTH = 0.1;

// The art pixel at t (top-left origin, as the original's texture coordinates): one colour for the cell.
vec4 src(vec2 t) {
  vec2 cell = (floor(t * u_grid) + 0.5) / u_grid;
  vec2 q = 0.25 / u_grid;
  vec2 uv = vec2(cell.x, 1.0 - cell.y);
  vec3 c = 0.25 * (scene(uv + vec2(-q.x, -q.y)) + scene(uv + vec2(q.x, -q.y)) + scene(uv + vec2(-q.x, q.y)) + scene(uv + q));
  return vec4(c, 1.0);
}

void main() {
  vec2 t = vec2(v_uv.x, 1.0 - v_uv.y);
  vec2 one = 1.0 / u_grid;
  vec2 pos = fract(t * u_grid);
  vec2 sub_pos = fract(t * u_grid * 6.0);

  vec4 center = src(t);
  vec4 left = src(t - vec2(one.x, 0.0));
  vec4 right = src(t + vec2(one.x, 0.0));

  if (pos.y < 1.0 / 6.0) {
    center = mix(center, src(t + vec2(0.0, -one.y)), 0.5 - sub_pos.y / 2.0);
    left = mix(left, src(t + vec2(-one.x, -one.y)), 0.5 - sub_pos.y / 2.0);
    right = mix(right, src(t + vec2(one.x, -one.y)), 0.5 - sub_pos.y / 2.0);
    float k = sub_pos.y * SCANLINE_DEPTH + (1.0 - SCANLINE_DEPTH);
    center *= k;
    left *= k;
    right *= k;
  } else if (pos.y > 5.0 / 6.0) {
    center = mix(center, src(t + vec2(0.0, one.y)), sub_pos.y / 2.0);
    left = mix(left, src(t + vec2(-one.x, one.y)), sub_pos.y / 2.0);
    right = mix(right, src(t + vec2(one.x, one.y)), sub_pos.y / 2.0);
    float k = (1.0 - sub_pos.y) * SCANLINE_DEPTH + (1.0 - SCANLINE_DEPTH);
    center *= k;
    left *= k;
    right *= k;
  }

  vec4 midleft = mix(left, center, 0.5);
  vec4 midright = mix(right, center, 0.5);

  vec4 ret;
  if (pos.x < 1.0 / 6.0) {
    ret = mix(vec4(COLOR_HIGH * center.r, COLOR_LOW * center.g, COLOR_HIGH * left.b, 1.0),
              vec4(COLOR_HIGH * center.r, COLOR_LOW * center.g, COLOR_LOW * left.b, 1.0), sub_pos.x);
  } else if (pos.x < 2.0 / 6.0) {
    ret = mix(vec4(COLOR_HIGH * center.r, COLOR_LOW * center.g, COLOR_LOW * left.b, 1.0),
              vec4(COLOR_HIGH * center.r, COLOR_HIGH * center.g, COLOR_LOW * midleft.b, 1.0), sub_pos.x);
  } else if (pos.x < 3.0 / 6.0) {
    ret = mix(vec4(COLOR_HIGH * center.r, COLOR_HIGH * center.g, COLOR_LOW * midleft.b, 1.0),
              vec4(COLOR_LOW * midright.r, COLOR_HIGH * center.g, COLOR_LOW * center.b, 1.0), sub_pos.x);
  } else if (pos.x < 4.0 / 6.0) {
    ret = mix(vec4(COLOR_LOW * midright.r, COLOR_HIGH * center.g, COLOR_LOW * center.b, 1.0),
              vec4(COLOR_LOW * right.r, COLOR_HIGH * center.g, COLOR_HIGH * center.b, 1.0), sub_pos.x);
  } else if (pos.x < 5.0 / 6.0) {
    ret = mix(vec4(COLOR_LOW * right.r, COLOR_HIGH * center.g, COLOR_HIGH * center.b, 1.0),
              vec4(COLOR_LOW * right.r, COLOR_LOW * midright.g, COLOR_HIGH * center.b, 1.0), sub_pos.x);
  } else {
    ret = mix(vec4(COLOR_LOW * right.r, COLOR_LOW * midright.g, COLOR_HIGH * center.b, 1.0),
              vec4(COLOR_HIGH * right.r, COLOR_LOW * right.g, COLOR_HIGH * center.b, 1.0), sub_pos.x);
  }
  o_color = vec4(clamp(ret.rgb, 0.0, 1.0), 1.0);
}
`;
