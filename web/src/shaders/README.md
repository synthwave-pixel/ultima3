# Screen shaders

The looks of old screens, run on the GPU over a game drawn on a 2D canvas.
This folder is self-contained: nothing in it knows the game it is in, so it
can be copied whole into another game (the Ultima IV and V ports) and wired
up in a few lines.

| Shader          | What it looks like                                                           | Source and licence                                                                                                  |
| --------------- | ---------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------- |
| Hyllian CRT     | A CRT's scanlines and an aperture mask                                       | Port of Hyllian's crt-hyllian (MIT, notice in `hyllian.ts`) with hunterk's mask_weights (public domain), by Pat9496 |
| CRT             | A curved tube with scanlines and phosphor stripes; crops the picture's edges | Written for Ultima III by Pat9496 (MIT, the game's licence)                                                         |
| Aperture grille | A Trinitron's vertical stripes and scanlines                                 | Written for Ultima III by Pat9496 (MIT)                                                                             |
| Soft glow       | Scanlines with a halo round bright pixels                                    | Written for Ultima III by Pat9496 (MIT)                                                                             |
| Sameboy LCD     | A Game Boy Color's LCD: each art pixel a cell of red, green and blue stripes | Port of the SameBoy LCD shader by Lior Halphon, from libretro's slang-shaders (MIT, notice in `sameboyLcd.ts`)      |

Each is one pass of GLSL ES 3.00 for WebGL2, which every browser, Electron
and the Android web view run.

## Using it

```ts
import { ShaderOverlay, SHADERS, SHADER_NAMES, type ShaderName } from './shaders/index.ts';

const overlay = new ShaderOverlay(gameCanvas, {
  layer: () => textCanvas, // optional: a canvas laid over the game's (text drawn at screen size), or null
  grid: { width: 320, height: 192 }, // the art's pixels: scanlines and LCD cells follow it
  onLost: () => showPlainScanlines(), // the GPU context was lost: the overlay has hidden itself
});

if (!overlay.show(SHADERS['Hyllian CRT'])) showPlainScanlines(); // false: no WebGL2 here
overlay.hide();
```

- The overlay is a canvas placed right after the game's canvas
  (`position:absolute; z-index:1; pointer-events:none`), laid over it on
  whole device pixels. It follows the game canvas as the window changes.
  Put controls that must stay on top at z-index 2 or more.
- It draws only when the picture changes. It watches the drawing calls of
  the game canvas's 2D context (and the layer canvas's), and the first call
  after a picture asks for the next frame. A game that draws nothing costs
  nothing; one that draws 12 times a second is shaded 12 times a second.
  Call `overlay.invalidate()` after changing a canvas some other way.
- `overlay.unavailable` is true once WebGL2 has failed (or a shader would
  not compile); offer only the plain choices then.
- `overlay.grid = {...}` changes the art's pixel size.

## Adding a shader

Write a fragment program that starts with `FRAGMENT_HEAD` (`common.ts`),
which declares the inputs and `scene(uv)`, the picture to shade, and add it
to `SHADERS` in `index.ts`. Keep the original's licence notice in the file
it is ported into. A shader under the GPL cannot come in: the game is MIT.
