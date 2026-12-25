/**
 * common.ts
 *
 * What every shader here starts with: the vertex program (one triangle over
 * the whole overlay), and the fragment program's head - its inputs and
 * `scene`, the picture to be shaded: the game's canvas with the letters
 * canvas, when there is one, laid over it.
 *
 * Inputs every fragment program has:
 *   u_game      the game's canvas, as a texture (linear filtering)
 *   u_letters   a second canvas laid over it (text drawn at screen size), or nothing
 *   u_hasLetters 1.0 while there is a second canvas, else 0.0
 *   u_gameSize  the game canvas's size in its own pixels
 *   u_grid      the picture's art pixels: the size the art was drawn at (320 x 192
 *               for a picture of the Apple II's 192 lines), which scanlines and
 *               LCD cells follow
 *   v_uv        where on the picture, 0 to 1 from the bottom left
 */

export const VERTEX_SOURCE = `#version 300 es
out vec2 v_uv;
void main() {
  vec2 p = vec2(float((gl_VertexID << 1) & 2), float(gl_VertexID & 2));
  v_uv = p;
  gl_Position = vec4(p * 2.0 - 1.0, 0.0, 1.0);
}
`;

export const FRAGMENT_HEAD = `#version 300 es
precision highp float;
uniform sampler2D u_game;
uniform sampler2D u_letters;
uniform float u_hasLetters;
uniform vec2 u_gameSize;
uniform vec2 u_grid;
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
`;
