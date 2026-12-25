/**
 * overlay.ts
 *
 * Runs one of the shaders (index.ts) over a game drawn on a 2D canvas: a
 * WebGL2 canvas laid exactly over the game's, on whole device pixels, which
 * draws the game's canvas (and a second canvas over it, such as text drawn
 * at screen size) through the shader. Taps go through it.
 *
 * It draws only when the picture changes: the drawing calls of the game's
 * 2D context (and the second canvas's) are watched, and the first one after
 * a picture asks for the next frame. A game standing still costs nothing.
 *
 * Where WebGL2 is not to be had, or a shader does not compile, `show` says so
 * and the caller shows something else; if the context is lost later,
 * `onLost` is called.
 */

import { VERTEX_SOURCE } from './common.ts';

/** The 2D context calls that change a canvas: any of them asks for a new picture. */
const DRAWING_CALLS = [
  'clearRect',
  'fillRect',
  'strokeRect',
  'fillText',
  'strokeText',
  'drawImage',
  'putImageData',
  'fill',
  'stroke',
  'reset',
];

/** Whom to tell when each watched 2D context draws. */
const watchers = new WeakMap<CanvasRenderingContext2D, Set<() => void>>();

/** Call `changed` whenever `ctx` draws, from now on. */
function watch(ctx: CanvasRenderingContext2D, changed: () => void): void {
  let set = watchers.get(ctx);
  if (!set) {
    const listeners = new Set<() => void>();
    set = listeners;
    watchers.set(ctx, listeners);
    const calls = ctx as unknown as Record<string, ((...args: unknown[]) => unknown) | undefined>;
    for (const name of DRAWING_CALLS) {
      const call = calls[name];
      if (typeof call !== 'function') continue;
      calls[name] = function (this: unknown, ...args: unknown[]) {
        for (const tell of listeners) tell();
        return call.apply(this, args);
      };
    }
  }
  set.add(changed);
}

/** The size the art was drawn at: scanlines and LCD cells follow it. */
export interface Grid {
  width: number;
  height: number;
}

export interface ShaderOverlayOptions {
  /** The second canvas laid over the game's while there is one (text at screen size), else null. */
  layer?: () => HTMLCanvasElement | null;
  /** The art's pixels; the game canvas's own size if not given. */
  grid?: Grid;
  /** Called when the GPU context is lost or a picture fails: the overlay has hidden itself. */
  onLost?: () => void;
}

interface Program {
  program: WebGLProgram;
  uniforms: Record<'game' | 'letters' | 'hasLetters' | 'gameSize' | 'grid', WebGLUniformLocation | null>;
}

interface Gpu {
  gl: WebGL2RenderingContext;
  vertex: WebGLShader;
  game: WebGLTexture;
  letters: WebGLTexture;
}

export class ShaderOverlay {
  private readonly overlay = document.createElement('canvas');
  private readonly layer: () => HTMLCanvasElement | null;
  private readonly onLost: () => void;
  private gpu: Gpu | null = null;
  private readonly programs = new Map<string, Program>();
  private failed = false;
  private source: string | null = null;
  private gridNow: Grid | null;
  private frame = 0;
  private lastLayer: HTMLCanvasElement | null = null;
  private readonly changed = (): void => this.invalidate();

  constructor(
    private readonly target: HTMLCanvasElement,
    options: ShaderOverlayOptions = {},
  ) {
    this.layer = options.layer ?? (() => null);
    this.onLost = options.onLost ?? (() => {});
    this.gridNow = options.grid ?? null;
    // Over the game, under anything the page puts above it at z-index 2 or more, and never in the way of a tap.
    this.overlay.style.cssText = 'position:absolute;z-index:1;pointer-events:none;display:none;';
    this.overlay.setAttribute('aria-hidden', 'true');
    target.after(this.overlay);
    new ResizeObserver(() => this.layout()).observe(target);
    window.addEventListener('resize', () => this.layout());
    this.overlay.addEventListener('webglcontextlost', (event) => {
      event.preventDefault();
      this.fail();
    });
  }

  /** Whether WebGL2 has been tried and found wanting (or was lost): shaders cannot be shown. */
  get unavailable(): boolean {
    return this.failed;
  }

  /** The art's pixels, which the shaders' lines and cells follow. */
  set grid(grid: Grid) {
    this.gridNow = grid;
    this.invalidate();
  }

  /** Show the game through the shader whose fragment program is `source`; false, and nothing shown, where that cannot be done. */
  show(source: string): boolean {
    if (this.failed) return false;
    this.gpu ??= this.start();
    if (!this.gpu || !this.program(source)) {
      this.failed = true;
      return false;
    }
    this.source = source;
    this.watchCanvas(this.target);
    this.overlay.style.display = 'block';
    this.layout();
    this.invalidate();
    return true;
  }

  hide(): void {
    this.source = null;
    this.overlay.style.display = 'none';
    if (this.frame) cancelAnimationFrame(this.frame);
    this.frame = 0;
  }

  /** Draw a new picture at the next frame (the game's drawing asks for one itself). */
  invalidate(): void {
    if (this.source === null || this.frame) return;
    this.frame = requestAnimationFrame(this.tick);
  }

  private fail(): void {
    this.failed = true;
    this.hide();
    this.onLost();
  }

  private watchCanvas(canvas: HTMLCanvasElement): void {
    // The canvas's own 2D context, made already by whoever draws on it: asked for again, the same one comes back.
    const ctx = canvas.getContext('2d');
    if (ctx) watch(ctx, this.changed);
  }

  private start(): Gpu | null {
    const gl = this.overlay.getContext('webgl2', { alpha: false, antialias: false, depth: false, stencil: false });
    if (!gl) return null;
    const vertex = this.compile(gl, gl.VERTEX_SHADER, VERTEX_SOURCE);
    const game = this.texture(gl);
    const letters = this.texture(gl);
    if (!vertex || !game || !letters) return null;
    return { gl, vertex, game, letters };
  }

  /** The program for `source`, linked the first time it is asked for; null if it will not compile. */
  private program(source: string): Program | null {
    const known = this.programs.get(source);
    if (known) return known;
    const gpu = this.gpu;
    if (!gpu) return null;
    const { gl } = gpu;
    const fragment = this.compile(gl, gl.FRAGMENT_SHADER, source);
    const program = gl.createProgram();
    if (!fragment || !program) return null;
    gl.attachShader(program, gpu.vertex);
    gl.attachShader(program, fragment);
    gl.linkProgram(program);
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
      console.error('A screen shader did not link:', gl.getProgramInfoLog(program));
      return null;
    }
    const at = (name: string) => gl.getUniformLocation(program, name);
    const linked: Program = {
      program,
      uniforms: {
        game: at('u_game'),
        letters: at('u_letters'),
        hasLetters: at('u_hasLetters'),
        gameSize: at('u_gameSize'),
        grid: at('u_grid'),
      },
    };
    gl.useProgram(program);
    gl.uniform1i(linked.uniforms.game, 0);
    gl.uniform1i(linked.uniforms.letters, 1);
    this.programs.set(source, linked);
    return linked;
  }

  private compile(gl: WebGL2RenderingContext, type: number, source: string): WebGLShader | null {
    const shader = gl.createShader(type);
    if (!shader) return null;
    gl.shaderSource(shader, source);
    gl.compileShader(shader);
    if (gl.getShaderParameter(shader, gl.COMPILE_STATUS)) return shader;
    console.error('A screen shader did not compile:', gl.getShaderInfoLog(shader));
    return null;
  }

  private texture(gl: WebGL2RenderingContext): WebGLTexture | null {
    const t = gl.createTexture();
    if (!t) return null;
    gl.bindTexture(gl.TEXTURE_2D, t);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    return t;
  }

  /** Cover the game canvas exactly, on whole device pixels. */
  private layout(): void {
    if (this.source === null) return;
    const dpr = window.devicePixelRatio || 1;
    const r = this.target.getBoundingClientRect();
    const left = Math.round((r.left + window.scrollX) * dpr);
    const top = Math.round((r.top + window.scrollY) * dpr);
    const width = Math.round(r.width * dpr);
    const height = Math.round(r.height * dpr);
    const o = this.overlay;
    o.style.left = `${left / dpr}px`;
    o.style.top = `${top / dpr}px`;
    o.style.width = `${width / dpr}px`;
    o.style.height = `${height / dpr}px`;
    if (o.width !== width || o.height !== height) {
      o.width = width;
      o.height = height;
      this.invalidate();
    }
  }

  private readonly tick = (): void => {
    this.frame = 0;
    if (this.source === null) return;
    try {
      this.draw(this.source);
    } catch (e) {
      console.error('The screen shader stopped:', e);
      this.fail();
    }
  };

  private draw(source: string): void {
    const gpu = this.gpu;
    const linked = this.programs.get(source);
    const o = this.overlay;
    if (!gpu || !linked || !o.width || !o.height) return;
    const { gl } = gpu;
    const { uniforms } = linked;
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.viewport(0, 0, o.width, o.height);
    gl.useProgram(linked.program);
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true);
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, gpu.game);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, this.target);
    const layer = this.layer();
    if (layer && layer !== this.lastLayer) this.watchCanvas(layer);
    this.lastLayer = layer;
    if (layer) {
      gl.activeTexture(gl.TEXTURE1);
      gl.bindTexture(gl.TEXTURE_2D, gpu.letters);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, layer);
    }
    const grid = this.gridNow ?? { width: this.target.width, height: this.target.height };
    gl.uniform1f(uniforms.hasLetters, layer ? 1 : 0);
    gl.uniform2f(uniforms.gameSize, this.target.width, this.target.height);
    gl.uniform2f(uniforms.grid, grid.width, grid.height);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  }
}
