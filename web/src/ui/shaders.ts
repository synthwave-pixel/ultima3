/**
 * shaders.ts
 *
 * The Screen look setting: nothing, the 2D scanlines (scanlines.ts), or a
 * pixel shader run over the whole picture (shaderOverlay.ts). The shaders are
 * GLSL ES 3.00 for WebGL2, which every wrapper of the game (browser,
 * Electron, the Android web view) runs. Each reads the game's canvas, and the
 * letters layer over it, and writes the finished picture.
 *
 * The Hyllian CRT look is a port of Hyllian's CRT shader (crt-hyllian), under
 * the MIT licence below, with the aperture mask of hunterk's mask_weights
 * (public domain).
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

export const SCREEN_LOOKS = ['Off', 'Scanlines', 'Hyllian CRT', 'CRT', 'Aperture grille', 'Soft glow'] as const;
export type ScreenLook = (typeof SCREEN_LOOKS)[number];

/** The looks drawn by a shader, with the number the shader knows each by. */
export const SHADER_PRESETS: Partial<Record<ScreenLook, number>> = {
  CRT: 0,
  'Aperture grille': 1,
  'Soft glow': 2,
  'Hyllian CRT': 3,
};

/** The looks that need no WebGL. */
const PLAIN_LOOKS: readonly ScreenLook[] = ['Off', 'Scanlines'];

/** `value` if it names a look, else Off. */
export function validLook(value: unknown): ScreenLook {
  return SCREEN_LOOKS.find((name) => name === value) ?? 'Off';
}

/** The look remembered: the new setting, or the old Scanlines on/off it replaced. */
export function lookFromPrefs(saved: { look?: unknown; scanlines?: unknown }): ScreenLook {
  if (saved.look !== undefined) return validLook(saved.look);
  return saved.scanlines === true ? 'Scanlines' : 'Off';
}

/** The look after `look` in the menu's cycle, skipping the shader looks where WebGL is not to be had. */
export function nextLook(look: ScreenLook, shadersAvailable: boolean): ScreenLook {
  const list = shadersAvailable ? SCREEN_LOOKS : PLAIN_LOOKS;
  const i = list.indexOf(look);
  return list[(i + 1) % list.length];
}

export const VERTEX_SOURCE = `#version 300 es
out vec2 v_uv;
void main() {
  vec2 p = vec2(float((gl_VertexID << 1) & 2), float(gl_VertexID & 2));
  v_uv = p;
  gl_Position = vec4(p * 2.0 - 1.0, 0.0, 1.0);
}
`;

/** The Apple II's screen lines: the scanlines of every shader are one to a line. */
const LINES = '192.0';

export const FRAGMENT_SOURCE = `#version 300 es
precision highp float;
uniform sampler2D u_game;
uniform sampler2D u_letters;
uniform float u_hasLetters;
uniform vec2 u_gameSize;
uniform int u_preset;
in vec2 v_uv;
out vec4 o_color;

vec3 scene(vec2 uv) {
  vec3 c = texture(u_game, uv).rgb;
  if (u_hasLetters > 0.5) {
    vec4 l = texture(u_letters, uv);
    c = mix(c, l.rgb, l.a);
  }
  return c;
}

vec3 blurX(vec2 uv, float reach) {
  float t = reach / u_gameSize.x;
  return 0.25 * scene(uv - vec2(t, 0.0)) + 0.5 * scene(uv) + 0.25 * scene(uv + vec2(t, 0.0));
}

float beam(vec2 uv, float depth) {
  float line = (1.0 - uv.y) * ${LINES};
  float s = 0.5 + 0.5 * cos(6.2831853 * (fract(line) - 0.5));
  return mix(1.0 - depth, 1.0, s);
}

vec3 stripes(float x, float depth) {
  int i = int(mod(x, 3.0));
  vec3 m = vec3(1.0 - depth);
  m[i] = 1.0;
  return m;
}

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
  float q = 0.25 / ${LINES};
  return vec4(pow(0.5 * (scene(uv + vec2(0.0, q)) + scene(uv - vec2(0.0, q))), vec3(HY_GAMMA_IN)), 1.0);
}

vec3 hyllian(vec2 uv) {
  vec2 size = vec2(u_gameSize.x, ${LINES});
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
  return pow(color, vec3(1.0 / HY_GAMMA_OUT));
}

void main() {
  vec2 uv = v_uv;
  vec3 c;
  if (u_preset == 3) {
    c = hyllian(uv);
  } else if (u_preset == 0) {
    vec2 p = uv * 2.0 - 1.0;
    p *= 1.0 + vec2(p.y * p.y * 0.035, p.x * p.x * 0.05);
    uv = p * 0.5 + 0.5;
    vec2 edge = smoothstep(vec2(0.0), vec2(0.004), uv) * smoothstep(vec2(0.0), vec2(0.004), 1.0 - uv);
    c = blurX(uv, 0.5) * beam(uv, 0.45) * stripes(gl_FragCoord.x, 0.18) * 1.3;
    c *= 1.0 - 0.28 * dot(p, p) * 0.5;
    c *= edge.x * edge.y;
  } else if (u_preset == 1) {
    c = scene(uv) * beam(uv, 0.2) * stripes(gl_FragCoord.x, 0.35) * 1.4;
  } else if (u_preset == 2) {
    vec3 sharp = scene(uv);
    vec3 glow = 0.2 * (blurX(uv, 1.5) + blurX(uv + vec2(0.0, 1.0 / ${LINES}), 1.5) + blurX(uv - vec2(0.0, 1.0 / ${LINES}), 1.5)) + 0.4 * blurX(uv, 3.0);
    c = (sharp + 0.35 * glow) * beam(uv, 0.3) * 1.1;
  }
  o_color = vec4(clamp(c, 0.0, 1.0), 1.0);
}
`;
