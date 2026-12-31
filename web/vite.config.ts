import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { defineConfig, type Plugin } from 'vite';
import { VitePWA } from 'vite-plugin-pwa';
import { landingManifest, pagesLanding } from './tools/landing.ts';

/** /debug in development: the development starts' index (debug.html, src/game/devStarts.ts), its query kept. Never built. */
function debugIndex(): Plugin {
  return {
    name: 'debug-index',
    configureServer(server) {
      server.middlewares.use((req, res, next) => {
        const m = /^\/debug\/?(\?.*)?$/.exec(req.url ?? '');
        if (!m) return next();
        res.statusCode = 302;
        res.setHeader('Location', `/debug.html${m[1] ?? ''}`);
        res.end();
      });
    },
  };
}

/**
 * The browser check (src/compat.js, ES5) written into the game's page as its first classic script, after the boot
 * screen and before the game's module runs: a browser that cannot run the game says so instead of showing the boot
 * screen alone.
 */
function compatCheck(): Plugin {
  const file = fileURLToPath(new URL('src/compat.js', import.meta.url));
  return {
    name: 'compat-check',
    transformIndexHtml(_html, ctx) {
      if (!ctx.filename.endsWith('index.html')) return;
      return [{ tag: 'script', children: readFileSync(file, 'utf8'), injectTo: 'body' }];
    },
  };
}

export default defineConfig({
  // VITE_BASE lets a deployment under a sub-path (GitHub Pages) prefix asset URLs.
  base: process.env.VITE_BASE ?? '/',
  plugins: [
    // The GitHub Pages build's landing page (VITE_LANDING=1 only; tools/landing.ts).
    pagesLanding(),
    debugIndex(),
    compatCheck(),
    // An installable app that works offline: every asset is cached on first
    // visit (the whole site is a few megabytes), and a new build is fetched in
    // the background and offered from the title menu ("Update: restart").
    VitePWA({
      registerType: 'prompt',
      manifest: {
        name: 'Ultima III',
        short_name: 'Ultima III',
        description: "LairWare's Macintosh Ultima III, in the browser",
        ...landingManifest(),
        display: 'standalone',
        orientation: 'landscape',
        background_color: '#000000',
        theme_color: '#000000',
        icons: [
          { src: 'pwa-192.png', sizes: '192x192', type: 'image/png' },
          { src: 'pwa-512.png', sizes: '512x512', type: 'image/png' },
          { src: 'pwa-maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
      },
      workbox: {
        globPatterns: ['**/*.{js,css,html,png,gif,jpg,wav,mp3,mov,json,webmanifest,ttf,otf}'],
        // The tile test page is for checking the sets in a browser, not part of the installed game; nor is a shared
        // link's picture (index.html's og:image), for the sites that show it.
        globIgnores: ['tiles.html', 'assets/tiles-*.js', 'share.jpg'],
        maximumFileSizeToCacheInBytes: 8 * 1024 * 1024,
        // The Flatpak repository under /flatpak/ is fetched by flatpak and Discover, and a browser that has the
        // worker must get those files too, not be handed the game instead.
        // The same for the tile test page, which is never precached (matched with or without its query).
        // And the atlas under /atlas/, its own pages beside the game.
        navigateFallbackDenylist: [/\/flatpak\//, /\/atlas\//, /\/tiles\.html(\?|$)/],
      },
    }),
  ],
  server: { port: 5173 },
  build: {
    target: 'es2022',
    // The game, and the tile test page (tiles.html), which nothing links to.
    rollupOptions: {
      input: {
        main: fileURLToPath(new URL('index.html', import.meta.url)),
        tiles: fileURLToPath(new URL('tiles.html', import.meta.url)),
      },
    },
  },
  test: {
    // Game logic is tested in Node; the renderer is exercised in the browser.
    environment: 'node',
    include: ['tests/**/*.test.ts'],
  },
});
