/**
 * shaderOverlay.ts
 *
 * Runs a pixel shader (shaders.ts) over the whole game: a WebGL canvas laid
 * over the game's, which draws the game's canvas (and the letters layer over
 * it, letterLayer.ts) through the shader's fragment program. It covers the
 * game on whole device pixels as the scanlines do, and lets every tap
 * through. Where WebGL2 is not to be had, `show` says so and the caller falls
 * back to the plain scanlines.
 */

import { FRAGMENT_SOURCE, VERTEX_SOURCE } from './shaders.ts';

/** How long between pictures while the game is resting under Battery saver. */
const RESTING_INTERVAL_MS = 250;

interface Gpu {
  gl: WebGL2RenderingContext;
  program: WebGLProgram;
  game: WebGLTexture;
  letters: WebGLTexture;
  uniforms: Record<'game' | 'letters' | 'hasLetters' | 'gameSize' | 'preset', WebGLUniformLocation | null>;
}

export class ShaderOverlay {
  private readonly overlay = document.createElement('canvas');
  private gpu: Gpu | null = null;
  private failed = false;
  private preset = -1;
  private frame = 0;
  private last = 0;

  /**
   * `letters` gives the letters layer's canvas while it shows one; `resting` says whether the game has been put to
   * rest (Battery saver), when the picture is only refreshed now and then.
   */
  constructor(
    private readonly target: HTMLCanvasElement,
    private readonly letters: () => HTMLCanvasElement | null,
    private readonly resting: (time: number) => boolean,
    private readonly onLost: () => void,
  ) {
    // Over the game, under the virtual controller (z-index 10), and never in the way of a tap.
    this.overlay.style.cssText = 'position:absolute;z-index:1;pointer-events:none;display:none;';
    this.overlay.setAttribute('aria-hidden', 'true');
    target.after(this.overlay);
    new ResizeObserver(() => this.layout()).observe(target);
    window.addEventListener('resize', () => this.layout());
    this.overlay.addEventListener('webglcontextlost', (event) => {
      event.preventDefault();
      this.failed = true;
      this.hide();
      this.onLost();
    });
  }

  /** Whether WebGL2 has been tried and found wanting. */
  get unavailable(): boolean {
    return this.failed;
  }

  /** Show the picture through shader number `preset`; false, and nothing shown, where that cannot be done. */
  show(preset: number): boolean {
    if (this.failed) return false;
    this.gpu ??= this.start();
    if (!this.gpu) {
      this.failed = true;
      return false;
    }
    this.preset = preset;
    this.overlay.style.display = 'block';
    this.layout();
    if (!this.frame) this.frame = requestAnimationFrame(this.tick);
    return true;
  }

  hide(): void {
    this.preset = -1;
    this.overlay.style.display = 'none';
    if (this.frame) cancelAnimationFrame(this.frame);
    this.frame = 0;
  }

  private start(): Gpu | null {
    const gl = this.overlay.getContext('webgl2', { alpha: false, antialias: false, depth: false, stencil: false });
    if (!gl) return null;
    const program = gl.createProgram();
    const shaders = [this.compile(gl, gl.VERTEX_SHADER, VERTEX_SOURCE), this.compile(gl, gl.FRAGMENT_SHADER, FRAGMENT_SOURCE)];
    if (!program || shaders.some((s) => !s)) return null;
    for (const s of shaders) gl.attachShader(program, s!);
    gl.linkProgram(program);
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) return null;
    const game = this.texture(gl);
    const letters = this.texture(gl);
    if (!game || !letters) return null;
    gl.useProgram(program);
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true);
    const at = (name: string) => gl.getUniformLocation(program, name);
    const uniforms = {
      game: at('u_game'),
      letters: at('u_letters'),
      hasLetters: at('u_hasLetters'),
      gameSize: at('u_gameSize'),
      preset: at('u_preset'),
    };
    gl.uniform1i(uniforms.game, 0);
    gl.uniform1i(uniforms.letters, 1);
    return { gl, program, game, letters, uniforms };
  }

  private compile(gl: WebGL2RenderingContext, type: number, source: string): WebGLShader | null {
    const shader = gl.createShader(type);
    if (!shader) return null;
    gl.shaderSource(shader, source);
    gl.compileShader(shader);
    return gl.getShaderParameter(shader, gl.COMPILE_STATUS) ? shader : null;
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
    if (this.preset < 0) return;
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
    }
  }

  private readonly tick = (time: number): void => {
    this.frame = 0;
    if (this.preset < 0) return;
    if (time - this.last >= (this.resting(time) ? RESTING_INTERVAL_MS : 0)) {
      this.last = time;
      try {
        this.draw();
      } catch (e) {
        console.error('The screen shader stopped:', e);
        this.hide();
        this.onLost();
        return;
      }
    }
    this.frame = requestAnimationFrame(this.tick);
  };

  /** Put the game's canvas, and the letters over it, into their textures. */
  private upload(gpu: Gpu): HTMLCanvasElement | null {
    const { gl } = gpu;
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, gpu.game);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, this.target);
    const letters = this.letters();
    if (letters) {
      gl.activeTexture(gl.TEXTURE1);
      gl.bindTexture(gl.TEXTURE_2D, gpu.letters);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, letters);
    }
    return letters;
  }

  private draw(): void {
    const gpu = this.gpu;
    const o = this.overlay;
    if (!gpu || !o.width || !o.height) return;
    const { gl, uniforms } = gpu;
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.viewport(0, 0, o.width, o.height);
    gl.useProgram(gpu.program);
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true);
    const letters = this.upload(gpu);
    gl.uniform1f(uniforms.hasLetters, letters ? 1 : 0);
    gl.uniform2f(uniforms.gameSize, this.target.width, this.target.height);
    gl.uniform1i(uniforms.preset, this.preset);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  }
}
